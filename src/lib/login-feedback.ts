import { DISPLAY_NAME_MAX } from "@/lib/display-name";
import {
  accountSuspendedMessage,
  attemptsLeftMessage,
  deviceBlockedMessage,
} from "@/lib/login-block-messages";

/**
 * Front do login: todo erro vira um pop-up, e cada pop-up tem uma reação do eclipse.
 * Os textos são os mesmos que a tela já usava (tom da North, sem detalhe técnico, sem revelar
 * se um e-mail tem conta). Só o servidor decide o que é erro; aqui só se traduz.
 */

/** Humores do eclipse do login (ver ReactiveEclipse). */
export type EclipseMood = "idle" | "attn" | "shy" | "think" | "read" | "err" | "wait" | "ok";

/** Tipo de pop-up: erro que a pessoa resolve, espera por tempo, informação, ou deu certo. */
export type ToastKind = "err" | "wait" | "info" | "ok";

export type Feedback = { kind: ToastKind; mood: EclipseMood; text: string };

export const MIN_PASSWORD = 6;

type AuthErrorLike = {
  code?: string;
  message?: string;
  status?: number;
  suspendedUntil?: unknown;
  blockedUntil?: unknown;
  attemptsLeft?: unknown;
};

/** Traduz qualquer erro do login (Better Auth, rede, link de senha) em pop-up + humor. */
export function feedbackFromError(error: unknown): Feedback {
  const e = (error ?? {}) as AuthErrorLike;
  const text = `${e.code ?? ""} ${e.message ?? ""}`.toLowerCase();
  const err = (t: string): Feedback => ({ kind: "err", mood: "err", text: t });
  const wait = (t: string): Feedback => ({ kind: "wait", mood: "wait", text: t });

  if (e.code === "ACCOUNT_SUSPENDED") return wait(accountSuspendedMessage(e.suspendedUntil));
  if (e.code === "DEVICE_BLOCKED") return wait(deviceBlockedMessage(e.blockedUntil));
  if (text.includes("invalid_email_or_password") || text.includes("invalid email or password")) {
    const left = attemptsLeftMessage(e.attemptsLeft);
    return err(`E-mail ou senha não conferem. Confere e tenta de novo?${left ? ` ${left}` : ""}`);
  }
  if (text.includes("email_not_verified") || text.includes("email not verified"))
    return {
      kind: "info",
      mood: "wait",
      text: "Falta confirmar o seu e-mail. Procura a mensagem que eu te mandei (vale olhar o spam).",
    };
  if (text.includes("user_already_exists") || text.includes("already exists"))
    return err("Esse e-mail já tem conta. É só entrar — ou recuperar a senha, se precisar.");
  if (text.includes("invalid_name") || text.includes("nome inválido"))
    return err(`Me conta como você quer que eu te chame (até ${DISPLAY_NAME_MAX} caracteres).`);
  // Perfil: troca de e-mail ou senha conferida pela senha atual.
  if (text.includes("invalid_password") || text.includes("senha incorreta"))
    return err("A senha atual não confere. Confere e tenta de novo?");
  if (text.includes("email is the same")) return err("Esse já é o seu e-mail.");
  if (text.includes("password_too_long") || text.includes("too long"))
    return err("Essa senha ficou longa demais. Tenta uma um pouco menor?");
  if (text.includes("password_too_short") || text.includes("too short"))
    return err(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);
  if (text.includes("invalid_token") || text.includes("invalid token"))
    return err("Esse link de nova senha expirou ou já foi usado. Peça outro, por favor.");
  if (e.status === 429 || text.includes("too many"))
    return wait("Muitas tentativas em pouco tempo. Espera um minutinho e tenta de novo.");
  if (text.includes("failed to fetch") || text.includes("network"))
    return wait("Não consegui falar com o servidor agora. Confere a internet e tenta de novo?");
  return err("Não consegui completar agora. Tenta de novo?");
}

/** Conferência antes de enviar: campo vazio ou e-mail incompleto (nada vai ao servidor). */
export function feedbackBeforeSubmit(fields: {
  email?: string;
  password?: string;
  name?: string;
}): Feedback | null {
  const err = (t: string): Feedback => ({ kind: "err", mood: "err", text: t });
  if (fields.name !== undefined && !fields.name.trim())
    return err("Me conta como você quer que eu te chame.");
  if (fields.email !== undefined) {
    const email = fields.email.trim();
    if (!email) return err("Faltou o seu e-mail.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return err("Esse e-mail parece incompleto. Confere?");
  }
  if (fields.password !== undefined) {
    if (!fields.password) return err("Faltou a senha.");
    if (fields.password.length < MIN_PASSWORD)
      return err(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);
  }
  return null;
}

/** Depois de quanto tempo uma resposta lenta vira o pop-up "está demorando". */
export const SLOW_AFTER_MS = 8000;

export const SLOW_FEEDBACK: Feedback = {
  kind: "wait",
  mood: "think",
  text: "Está demorando um pouco mais que o normal. Continuo tentando…",
};

/** Para onde o link de confirmação de e-mail leva depois de confirmar (ou falhar). */
export const VERIFY_CALLBACK = "/auth?modo=email-confirmado";

/** Quanto tempo esperar antes de deixar reenviar o e-mail de confirmação de novo. */
export const RESEND_COOLDOWN_S = 60;

export const RESENT_FEEDBACK: Feedback = {
  kind: "ok",
  mood: "attn",
  text: "Se esse e-mail tiver conta esperando confirmação, um novo link chega em instantes.",
};

export const VERIFIED_FEEDBACK: Feedback = {
  kind: "ok",
  mood: "ok",
  text: "E-mail confirmado. Abrindo a sua conversa…",
};

/** Erro que o link de confirmação devolve na URL (?error=…) → pop-up. Nunca revela se a conta existe. */
export function feedbackFromVerifyError(code: string): Feedback {
  if (code.toUpperCase() === "TOKEN_EXPIRED")
    return {
      kind: "err",
      mood: "err",
      text: "Esse link de confirmação expirou. Digite o seu e-mail abaixo e peça um novo.",
    };
  return {
    kind: "err",
    mood: "err",
    text: "Não consegui confirmar com esse link. Digite o seu e-mail abaixo e peça um novo.",
  };
}

/** Google ainda travado no servidor (A2.8): o espaço existe, a liberação vem depois. */
export const GOOGLE_SOON_FEEDBACK: Feedback = {
  kind: "info",
  mood: "attn",
  text: "Entrar com o Google ainda não está liberado. Por enquanto, siga com o seu e-mail — logo ele chega.",
};

export const OFFLINE_FEEDBACK: Feedback = {
  kind: "wait",
  mood: "wait",
  text: "Parece que você está sem internet. Assim que voltar, é só tentar de novo.",
};
