/**
 * A2.8 — Login com Google desligado até o 18+ cobrir o OAuth (A3.6 aprovada + A3.11).
 *
 * Mesmo com GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no .env, o Google só liga quando
 * GOOGLE_LOGIN_RELEASED for true. Isso é mudança de CÓDIGO (commit revisado na A3.11), não de
 * variável de ambiente: ninguém liga o Google sem passar pelo 18+ por engano de configuração.
 */
export const GOOGLE_LOGIN_RELEASED = false;

type Env = Record<string, string | undefined>;

export function googleLoginEnabled(
  env: Env = process.env,
  released: boolean = GOOGLE_LOGIN_RELEASED,
): boolean {
  const hasKeys = Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
  return released && hasKeys;
}
