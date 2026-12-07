import { sessionAccount } from "@/server/auth";
import { createAccessGuard, type AccountState } from "@/server/access";
import { withUser } from "@/server/db";
import { emailVerificationRequired } from "@/server/env";

/**
 * Guarda central ligada ao login (Better Auth) e ao Postgres (A2.3/A2.4).
 * Uso nas rotas: `const access = await requireAccess(request, { role: "admin" });`
 *                `if (!access.ok) return access.response;`
 */

/** DEC-019: desde a A3.5 a guarda exige 18+ VERIFIED (conta, privada e administrativa). */
export const REQUIRE_AGE_VERIFIED = true;

/** Perfil + estado da conta, lidos como o próprio usuário (RLS). */
export async function loadAccount(userId: string): Promise<AccountState | null> {
  return withUser(userId, async (tx) => {
    // A2.11: suspensão vencida volta a 'active' antes de qualquer leitura (só a própria conta).
    await tx.query("select north_account_lift_expired_suspension()");
    const { rows } = await tx.query<{
      display_name: string | null;
      account_status: AccountState["accountStatus"];
      age_status: AccountState["ageStatus"];
      role: AccountState["role"];
      suspended_until: Date | null;
    }>(
      `select p.display_name, s.account_status, s.age_status, s.role, s.suspended_until
         from north_profiles p
         join north_account_state s on s.user_id = p.user_id
        where p.user_id = $1`,
      [userId],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      displayName: row.display_name,
      accountStatus: row.account_status,
      ageStatus: row.age_status,
      role: row.role,
      suspendedUntil: row.suspended_until ? row.suspended_until.toISOString() : null,
    };
  });
}

export const requireAccess = createAccessGuard({
  getUser: sessionAccount,
  loadAccount,
  emailVerificationRequired: () => emailVerificationRequired(),
  requireAgeVerified: REQUIRE_AGE_VERIFIED,
  logDenied: (reason, userId) =>
    console.warn(`[north-access] acesso negado (motivo=${reason}, user_id=${userId ?? "-"})`),
});
