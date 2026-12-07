/**
 * Política de sessão da North (A2.5 + A2.10; DEC-021 opção A e DEC-024 item 1).
 *
 * - A sessão vence depois de 7 dias SEM USO (o Better Auth estende o prazo quando a pessoa usa
 *   a North, no máximo uma vez por dia).
 * - Máximo absoluto: nenhuma sessão passa de 30 dias desde o login, mesmo com uso (a renovação é
 *   limitada em auth.ts e a sessão mais antiga é recusada em sessionAccount()).
 * - Sem cache de sessão no cookie: cada pedido confere a sessão no banco, então encerrar uma
 *   sessão (sair, trocar a senha, suspender, bloquear, pedir exclusão, revogar o 18+) vale na
 *   chamada seguinte.
 * - Trocar a senha pelo link do e-mail encerra todas as sessões (revokeSessionsOnPasswordReset).
 * - Mudanças de estado da conta encerram as sessões no próprio banco (north_account_set_status,
 *   north_age_set_status — migration 0006).
 */
const DAY = 60 * 60 * 24;

export const SESSION_POLICY = {
  /** segundos sem uso até a sessão vencer */
  expiresIn: 7 * DAY,
  /** de quanto em quanto tempo (no máximo) o prazo é renovado quando a pessoa usa */
  updateAge: 1 * DAY,
  /** A2.10: máximo absoluto, em segundos, desde o login */
  maxAge: 30 * DAY,
  /** sem cache no cookie: a revogação vale na chamada seguinte */
  cookieCache: { enabled: false },
} as const;

/** Último instante em que uma sessão criada em `createdAt` pode valer. */
export function sessionHardLimit(createdAt: Date): Date {
  return new Date(createdAt.getTime() + SESSION_POLICY.maxAge * 1000);
}

/** Limita a nova validade proposta pela renovação ao máximo absoluto. */
export function capSessionExpiry(createdAt: Date, proposed: Date): Date {
  const limit = sessionHardLimit(createdAt);
  return proposed.getTime() > limit.getTime() ? limit : proposed;
}

/** A sessão ainda está dentro do máximo absoluto? */
export function sessionWithinMaxAge(createdAt: Date, now: Date = new Date()): boolean {
  return now.getTime() < sessionHardLimit(createdAt).getTime();
}
