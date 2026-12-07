/**
 * Mensagens de recusa de entrada por tempo (A2.12 conta suspensa; A2.13 aparelho bloqueado).
 * Tom da North: acolhedor, sem culpa, sem detalhe técnico, com a data em horário de Brasília.
 */
const FORMAT = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

/** "9 de dezembro às 11:15" (ou null se a data for inválida). */
export function formatUntil(iso: unknown): string | null {
  if (typeof iso !== "string") return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return FORMAT.format(date).replace(", ", " às ");
}

export function accountSuspendedMessage(until: unknown): string {
  const when = formatUntil(until);
  return when
    ? `Sua conta está pausada até ${when}. Você pode esperar até lá ou falar com o nosso suporte.`
    : "Sua conta está pausada por um tempo. Você pode esperar ou falar com o nosso suporte.";
}

export function deviceBlockedMessage(until: unknown): string {
  const when = formatUntil(until);
  return when
    ? `Por segurança, as entradas por este aparelho estão pausadas até ${when}, depois de muitas tentativas sem acerto. Se precisar, fale com o nosso suporte.`
    : "Por segurança, as entradas por este aparelho estão pausadas por um tempo, depois de muitas tentativas sem acerto. Se precisar, fale com o nosso suporte.";
}

export function attemptsLeftMessage(left: unknown): string | null {
  if (typeof left !== "number" || !Number.isFinite(left) || left < 1) return null;
  return left === 1
    ? "Falta 1 tentativa antes de as entradas por este aparelho serem pausadas por um tempo."
    : `Faltam ${left} tentativas antes de as entradas por este aparelho serem pausadas por um tempo.`;
}
