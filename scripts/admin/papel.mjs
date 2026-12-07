// Papel de uma conta (A2.3). Usado pelo script promover-admin.mjs (que só o humano roda) e pelos testes.
// Recebe um cliente pg JÁ conectado como administrador do banco; nunca imprime e-mail nem senha.
export const ROLES = ["user", "support", "admin"];
const REASON = /^[a-z][a-z0-9_]{0,39}$/;

/**
 * Define o papel da conta com este e-mail. Devolve { userId, from, to } ou null se a conta não existe.
 * @param {import("pg").Client} client  conexão de administrador
 * @param {string} email
 * @param {"user"|"support"|"admin"} role
 * @param {{ dryRun?: boolean, reason?: string }} [opts]
 */
export async function setRole(
  client,
  email,
  role,
  { dryRun = false, reason = "operator_script" } = {},
) {
  if (!ROLES.includes(role)) throw new Error(`papel inválido (use: ${ROLES.join(", ")}).`);
  if (!REASON.test(reason)) throw new Error("motivo precisa ser um código (snake_case).");
  const row = (
    await client.query(
      `select u.id, s.role from "user" u join north_account_state s on s.user_id = u.id
       where lower(u.email) = lower($1)`,
      [String(email).trim()],
    )
  ).rows[0];
  if (!row) return null;
  if (dryRun) return { userId: row.id, from: row.role, to: role, dryRun: true };
  const from = (
    await client.query("select north_set_role($1, $2, $3) as previous", [row.id, role, reason])
  ).rows[0].previous;
  return { userId: row.id, from, to: role, dryRun: false };
}
