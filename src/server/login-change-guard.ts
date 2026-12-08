/**
 * Mudanças no login (e-mail e senha) só com a senha atual.
 *
 * - Senha: o próprio Better Auth já exige `currentPassword` em /change-password.
 * - E-mail: o /change-email do Better Auth não pede senha; o gancho em src/server/auth.ts usa
 *   `checkCurrentPassword` antes de deixar o pedido seguir. Além da senha, a troca só vale
 *   depois da confirmação por e-mail (nunca troca direto: updateEmailWithoutVerification=false).
 *
 * Sem banco e sem Better Auth aqui (testável com dependências falsas).
 */
export const PASSWORD_GATED_PATHS: ReadonlySet<string> = new Set(["/change-email"]);

/** Limite de tentativas por IP nas rotas sensíveis do login (janela em segundos). */
export const SENSITIVE_RATE_LIMIT = { window: 600, max: 5 };

type Account = { providerId: string; password?: string | null };

/**
 * true só se `password` for texto e bater com a senha da conta de e-mail e senha da pessoa.
 * Conta sem senha (ex.: só Google) nunca passa: não há o que conferir.
 */
export async function checkCurrentPassword(
  password: unknown,
  accounts: Account[],
  verify: (hash: string, password: string) => Promise<boolean>,
): Promise<boolean> {
  if (typeof password !== "string" || password.length === 0 || password.length > 256) return false;
  const credential = accounts.find((a) => a.providerId === "credential" && a.password);
  if (!credential?.password) return false;
  try {
    return await verify(credential.password, password);
  } catch {
    return false;
  }
}
