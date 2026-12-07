/**
 * Acesso às rotas da North (classes do MAPA-ROTAS, DEC-019).
 *
 * - Respostas de acesso negado: curtas, acolhedoras, sem motivo técnico e sem dado de usuário
 *   (AGENTE regra 11). O motivo fica só no log, como código, junto do user_id.
 * - Guarda central (A2.3/A2.4): `createAccessGuard(deps)` devolve `requireAccess(request, opções)`,
 *   que confere, NESTA ORDEM: sessão válida → perfil e estado da conta → conta `active` →
 *   e-mail confirmado (quando exigido, DEC-017/A2.6) → 18+ `VERIFIED` (só a partir da A3.5,
 *   DEC-019) → papel, quando pedido. O userId vem sempre da sessão validada no servidor.
 *
 * Este módulo não importa o login nem o banco (testável com dependências falsas). A ligação com
 * o Better Auth e o Postgres fica em `src/server/require-access.ts`.
 */
export const SIGN_IN_REQUIRED = "Para conversar com a North, entre na sua conta.";
export const ACCESS_UNAVAILABLE = "Este espaço não está disponível para a sua conta agora.";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

/** 401: não há sessão válida. */
export function signInRequired(): Response {
  return new Response(JSON.stringify({ error: SIGN_IN_REQUIRED }), {
    status: 401,
    headers: JSON_HEADERS,
  });
}

/** 403: há sessão, mas a conta não pode usar esta rota agora (estado, e-mail, 18+ ou papel). */
export function accessUnavailable(): Response {
  return new Response(JSON.stringify({ error: ACCESS_UNAVAILABLE }), {
    status: 403,
    headers: JSON_HEADERS,
  });
}

export type Role = "user" | "support" | "admin";
export type AccountStatus = "active" | "locked" | "suspended" | "deletion_requested";
export type AgeStatus =
  "NOT_STARTED" | "PENDING" | "VERIFIED" | "NOT_ELIGIBLE" | "INCONCLUSIVE" | "EXPIRED" | "REVOKED";

export type SessionAccount = { id: string; email: string; name: string; emailVerified: boolean };

/** Perfil + estado protegido da conta (north_profiles + north_account_state). */
export type AccountState = {
  displayName: string | null;
  accountStatus: AccountStatus;
  /** fim da suspensão atual (ISO), quando suspensa (A2.11) */
  suspendedUntil?: string | null;
  ageStatus: AgeStatus;
  role: Role;
};

export type DenyReason =
  | "no_session"
  | "no_profile"
  | "account_not_active"
  | "pending_email"
  | "age_not_verified"
  | "role_insufficient";

export type AccessDeps = {
  getUser: (request: Request) => Promise<SessionAccount | null>;
  /** Lê perfil e estado da conta como o próprio usuário (withUser/RLS); null se não houver. */
  loadAccount: (userId: string) => Promise<AccountState | null>;
  /** A2.6: e-mail confirmado é exigido neste ambiente? */
  emailVerificationRequired: () => boolean;
  /** DEC-019: o 18+ VERIFIED só é exigido a partir da A3.5. */
  requireAgeVerified: boolean;
  /** Registro da recusa: só código e id (nunca dado pessoal). */
  logDenied?: (reason: DenyReason, userId: string | null) => void;
};

export type AccessOptions = {
  /** Papel mínimo: "support" aceita support e admin; "admin" só admin. */
  role?: Exclude<Role, "user">;
};

export type AccessResult =
  | { ok: true; user: SessionAccount; account: AccountState }
  | { ok: false; reason: DenyReason; response: Response };

const ROLE_RANK: Record<Role, number> = { user: 0, support: 1, admin: 2 };

export function roleAllows(role: Role, needed: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[needed];
}

export function createAccessGuard(deps: AccessDeps) {
  const deny = (reason: DenyReason, userId: string | null): AccessResult => {
    deps.logDenied?.(reason, userId);
    const response = reason === "no_session" ? signInRequired() : accessUnavailable();
    return { ok: false, reason, response };
  };

  return async function requireAccess(
    request: Request,
    options: AccessOptions = {},
  ): Promise<AccessResult> {
    const user = await deps.getUser(request);
    if (!user) return deny("no_session", null);

    const account = await deps.loadAccount(user.id);
    if (!account) return deny("no_profile", user.id);
    if (account.accountStatus !== "active") return deny("account_not_active", user.id);
    if (deps.emailVerificationRequired() && !user.emailVerified) {
      return deny("pending_email", user.id);
    }
    if (deps.requireAgeVerified && account.ageStatus !== "VERIFIED") {
      return deny("age_not_verified", user.id);
    }
    if (options.role && !roleAllows(account.role, options.role)) {
      return deny("role_insufficient", user.id);
    }
    return { ok: true, user, account };
  };
}

export type RequireAccess = ReturnType<typeof createAccessGuard>;
