/**
 * Ambiente da North (DEC-015). ÚNICO lugar que lê `NORTH_ENV`.
 * - `local`: só quando a variável diz exatamente isso (sem diferenciar maiúsculas).
 * - Qualquer outro valor, inclusive ausente ou com erro de digitação = `production` (falha segura:
 *   esquecer a variável nunca libera modo de teste).
 * `NODE_ENV` não é usado para decisão de segurança.
 */
export type NorthEnv = "local" | "production";

type Env = Record<string, string | undefined>;

export function northEnv(env: Env = process.env): NorthEnv {
  return env.NORTH_ENV?.trim().toLowerCase() === "local" ? "local" : "production";
}

export function isProduction(env: Env = process.env): boolean {
  return northEnv(env) === "production";
}

const ON = ["1", "true", "yes", "on"];

/**
 * A2.6: confirmação de e-mail obrigatória? Em produção, SEMPRE (a variável não desliga).
 * No local, segue AUTH_REQUIRE_EMAIL_VERIFICATION.
 */
export function emailVerificationRequired(env: Env = process.env): boolean {
  if (isProduction(env)) return true;
  return ON.includes((env.AUTH_REQUIRE_EMAIL_VERIFICATION ?? "").trim().toLowerCase());
}
