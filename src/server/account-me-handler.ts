import type { AccountState, AgeStatus, SessionAccount } from "@/server/access";
import { accessUnavailable, signInRequired } from "@/server/access";

/**
 * Lógica do GET /api/account/me (A2.9) — classe "conta" (DEC-019): responde em QUALQUER estado da
 * conta, para a tela mostrar o estado certo. Só dados da própria conta (id da sessão, RLS):
 * nome de exibição, e-mail, estado da conta e do 18+. Nada interno (sem id, papel, motivos, datas).
 */
export type AccountMeDeps = {
  getUser: (request: Request) => Promise<SessionAccount | null>;
  loadAccount: (userId: string) => Promise<AccountState | null>;
  emailVerificationRequired: () => boolean;
};

export type AccountMe = {
  name: string | null;
  email: string;
  emailVerified: boolean;
  /** "pending_email" é derivado (DEC-017): conta ativa com e-mail não confirmado quando exigido. */
  accountStatus: AccountState["accountStatus"] | "pending_email";
  ageStatus: AgeStatus;
  /** fim da suspensão (ISO), só quando a conta está suspensa (A2.11) */
  suspendedUntil?: string;
};

export function createAccountMeHandler(deps: AccountMeDeps) {
  return async function handleAccountMe(request: Request): Promise<Response> {
    const user = await deps.getUser(request);
    if (!user) return signInRequired();
    const account = await deps.loadAccount(user.id);
    if (!account) return accessUnavailable();
    const pendingEmail =
      account.accountStatus === "active" && deps.emailVerificationRequired() && !user.emailVerified;
    const me: AccountMe = {
      name: account.displayName,
      email: user.email,
      emailVerified: user.emailVerified,
      accountStatus: pendingEmail ? "pending_email" : account.accountStatus,
      ageStatus: account.ageStatus,
      ...(account.accountStatus === "suspended" && account.suspendedUntil
        ? { suspendedUntil: account.suspendedUntil }
        : {}),
    };
    return Response.json(me, { headers: { "cache-control": "no-store" } });
  };
}
