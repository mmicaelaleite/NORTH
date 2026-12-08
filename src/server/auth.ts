import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";

import { normalizeDisplayName } from "@/lib/display-name";

import { getPool, withUser } from "./db";
import { emailVerificationRequired } from "./env";
import { googleLoginEnabled } from "./google-login";
import {
  PASSWORD_GATED_PATHS,
  SENSITIVE_RATE_LIMIT,
  checkCurrentPassword,
} from "./login-change-guard";
import { escapeHtml, sendMail } from "./mail";
import { SESSION_POLICY, capSessionExpiry, sessionWithinMaxAge } from "./session-policy";
import {
  SIGNUP_TICKET_MESSAGES,
  SignupTicketError,
  createSignupTicketGate,
  type TicketConsumeResult,
} from "./signup-ticket";

/**
 * Login da North (Better Auth) sobre o próprio Postgres — tabelas em db/migrations/0002_auth.sql.
 * - E-mail e senha, com redefinição de senha por e-mail.
 * - Confirmação de e-mail: SEMPRE em produção (NORTH_ENV, DEC-015/A2.6); no local, segue
 *   AUTH_REQUIRE_EMAIL_VERIFICATION.
 * - Google: DESLIGADO até o 18+ cobrir o OAuth (A2.8/A3.11), mesmo com as chaves no .env.
 * - Sessão em cookie httpOnly; o servidor valida com `auth.api.getSession({ headers })`.
 */
const env = (name: string) => process.env[name]?.trim() || undefined;

/** A2.8: liberação no código (google-login.ts) E chaves no ambiente. Hoje: false. */
export const googleEnabled = googleLoginEnabled();

function emailLayout(title: string, body: string, url: string, cta: string) {
  const safeUrl = escapeHtml(url);
  return {
    text: `${title}\n\n${body}\n\n${url}\n\nSe não foi você, ignore este e-mail.`,
    html: `<p style="font-family:sans-serif;font-size:15px">${escapeHtml(body)}</p>
<p><a href="${safeUrl}" style="font-family:sans-serif">${escapeHtml(cta)}</a></p>
<p style="font-family:sans-serif;font-size:12px;color:#777">Se não foi você, ignore este e-mail.</p>`,
  };
}

/** A3.5: o cadastro exige ticket 18+ (src/server/signup-ticket.ts). */
const signupTicket = createSignupTicketGate({
  consume: async (ticketHash) => {
    const { rows } = await getPool().query<{ r: TicketConsumeResult }>(
      "select north_age_ticket_consume($1) as r",
      [ticketHash],
    );
    return rows[0].r;
  },
  bind: async (ticketHash, userId) => {
    const { rows } = await getPool().query<{ ok: boolean }>(
      "select north_age_ticket_bind($1, $2) as ok",
      [ticketHash, userId],
    );
    return rows[0].ok;
  },
  onBindFailed: (userId) =>
    console.error(`[north-age] ticket não ligado à conta nova user_id=${userId} (fica sem 18+)`),
});

export const auth = betterAuth({
  database: getPool(),
  secret: env("BETTER_AUTH_SECRET"),
  baseURL: env("BETTER_AUTH_URL"),
  advanced: {
    database: { generateId: "uuid" },
  },
  // A2.5: política de sessão (proposta DEC-021): 7 dias sem uso, renovação diária, sem cache.
  session: {
    expiresIn: SESSION_POLICY.expiresIn,
    updateAge: SESSION_POLICY.updateAge,
    cookieCache: { enabled: SESSION_POLICY.cookieCache.enabled },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    requireEmailVerification: emailVerificationRequired(),
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword({ user, url }) {
      const mail = emailLayout(
        "Criar uma nova senha",
        "Recebemos um pedido para criar uma nova senha na sua conta da North.",
        url,
        "Criar nova senha",
      );
      await sendMail({ to: user.email, subject: "North — criar uma nova senha", ...mail });
    },
  },
  emailVerification: {
    sendOnSignUp: emailVerificationRequired(),
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      const mail = emailLayout(
        "Confirme seu e-mail",
        "Confirme seu e-mail para guardar sua conversa com a North.",
        url,
        "Confirmar e-mail",
      );
      await sendMail({ to: user.email, subject: "North — confirme seu e-mail", ...mail });
    },
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: env("GOOGLE_CLIENT_ID")!,
          clientSecret: env("GOOGLE_CLIENT_SECRET")!,
        },
      }
    : {},
  rateLimit: {
    enabled: true,
    storage: "database",
    // Perfil: trocar e-mail ou senha erra a senha atual poucas vezes antes de esperar.
    customRules: {
      "/change-email": SENSITIVE_RATE_LIMIT,
      "/change-password": SENSITIVE_RATE_LIMIT,
    },
  },
  // Perfil: troca de e-mail ligada, mas só com a senha atual (gancho abaixo) E confirmação por
  // e-mail. Nunca troca direto. Com o e-mail atual confirmado, o primeiro link vai para ele;
  // depois, o link final vai para o e-mail novo.
  user: {
    changeEmail: {
      enabled: true,
      updateEmailWithoutVerification: false,
      async sendChangeEmailConfirmation({ user, newEmail, url }) {
        const mail = emailLayout(
          "Confirmar a troca de e-mail",
          `Recebemos um pedido para trocar o e-mail da sua conta da North para ${newEmail}. Se foi você, confirme pelo link. Depois, vamos mandar um último link para o e-mail novo.`,
          url,
          "Confirmar a troca",
        );
        await sendMail({ to: user.email, subject: "North — confirmar a troca de e-mail", ...mail });
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (!PASSWORD_GATED_PATHS.has(ctx.path)) return;
      const session = await getSessionFromCtx(ctx);
      if (!session) return; // a própria rota responde 401
      const accounts = await ctx.context.internalAdapter.findAccounts(session.user.id);
      const ok = await checkCurrentPassword(
        (ctx.body as Record<string, unknown> | undefined)?.currentPassword,
        accounts,
        (hash, password) => ctx.context.password.verify({ hash, password }),
      );
      if (!ok) {
        throw new APIError("BAD_REQUEST", {
          message: "Senha incorreta.",
          code: "INVALID_PASSWORD",
        });
      }
    }),
  },
  databaseHooks: {
    session: {
      create: {
        // A2.12 (DEC-024): conta suspensa não abre sessão por nenhum caminho (senha, e-mail, Google).
        async before(session) {
          const until = await suspendedUntil(session.userId);
          if (until) {
            throw new APIError("FORBIDDEN", {
              message: "Conta pausada.",
              code: "ACCOUNT_SUSPENDED",
              suspendedUntil: until,
            });
          }
        },
      },
      update: {
        // A2.10 (DEC-024): a renovação da sessão nunca passa de 30 dias desde o login.
        async before(data, context) {
          const current = (
            context?.context as { session?: { session?: { createdAt?: Date } } } | undefined
          )?.session?.session;
          if (!(data.expiresAt instanceof Date) || !current?.createdAt) return;
          const expiresAt = capSessionExpiry(new Date(current.createdAt), data.expiresAt);
          if (expiresAt.getTime() <= Date.now()) return false; // já passou do limite: não renova
          return { data: { ...data, expiresAt } };
        },
      },
    },
    user: {
      create: {
        // A2.1: o nome digitado no cadastro é obrigatório e vira north_profiles.display_name
        // (trigger da F1.1). Validado aqui, no servidor, para qualquer caminho de cadastro.
        // A3.5: e só com ticket 18+ válido (cookie da verificação), consumido antes de a conta
        // existir. Vale para todos os caminhos de cadastro (e-mail e Google).
        async before(user, context) {
          const name = normalizeDisplayName(user.name);
          if (!name) {
            throw new APIError("BAD_REQUEST", { message: "Nome inválido.", code: "INVALID_NAME" });
          }
          try {
            await signupTicket.before(context);
          } catch (error) {
            if (!(error instanceof SignupTicketError)) throw error;
            throw new APIError("FORBIDDEN", {
              message: SIGNUP_TICKET_MESSAGES[error.code],
              code: error.code,
            });
          }
          return { data: { ...user, name } };
        },
        // A3.5: liga o ticket à conta nova e marca o 18+ como VERIFIED.
        async after(user, context) {
          await signupTicket.after(user.id, context);
        },
      },
    },
  },
});

/**
 * A2.12: fim da suspensão (ISO) se a conta estiver suspensa agora; null se não estiver.
 * Lê como a própria conta (RLS) e antes libera a suspensão que já venceu (A2.11).
 */
async function suspendedUntil(userId: string): Promise<string | null> {
  return withUser(userId, async (tx) => {
    await tx.query("select north_account_lift_expired_suspension()");
    const { rows } = await tx.query<{ account_status: string; suspended_until: Date | null }>(
      "select account_status, suspended_until from north_account_state where user_id = $1",
      [userId],
    );
    const row = rows[0];
    return row?.account_status === "suspended" && row.suspended_until
      ? row.suspended_until.toISOString()
      : null;
  });
}

/**
 * Lê a sessão no Better Auth. Recusa do próprio Better Auth (ex.: sessão que passou do limite e
 * não pôde ser renovada, A2.10) vira "sem sessão" (401), nunca erro sem tratamento.
 */
async function readSession(request: Request) {
  try {
    return await auth.api.getSession({ headers: request.headers });
  } catch (error) {
    if (isAPIError(error)) return null;
    throw error;
  }
}

/** Conta da sessão atual (validada no servidor), com o e-mail confirmado ou não; null sem sessão. */
export async function sessionAccount(request: Request): Promise<{
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
} | null> {
  const session = await readSession(request);
  if (!session?.user) return null;
  // A2.10: sessão com mais de 30 dias desde o login não vale, mesmo que ainda não tenha vencido.
  if (!sessionWithinMaxAge(new Date(session.session.createdAt))) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    emailVerified: Boolean(session.user.emailVerified),
  };
}

/** Usuário da sessão atual (validada no servidor) ou null. */
export async function sessionUser(
  request: Request,
): Promise<{ id: string; email: string; name: string } | null> {
  const session = await readSession(request);
  if (!session?.user || !sessionWithinMaxAge(new Date(session.session.createdAt))) return null;
  return { id: session.user.id, email: session.user.email, name: session.user.name };
}
