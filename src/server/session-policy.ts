/**
 * Política de sessão da North (A2.5) — PROPOSTA da DEC-021, a aprovar no Gate A2.
 *
 * - A sessão vence depois de 7 dias SEM USO (o Better Auth estende o prazo quando a pessoa usa
 *   a North, no máximo uma vez por dia).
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
  /** sem cache no cookie: a revogação vale na chamada seguinte */
  cookieCache: { enabled: false },
} as const;
