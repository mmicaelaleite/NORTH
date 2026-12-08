/** Textos da tela de perfil (sem dependência de navegador; testáveis). */

const DAY = 24 * 60 * 60 * 1000;

/** "7 de dezembro de 2026" */
export function longDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

/** "7 de dez., 14:32" */
export function shortDateTime(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

/** Há quanto tempo o perfil existe: "hoje", "há 1 dia", "há 3 meses", "há 2 anos". */
export function sinceText(iso: string, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now - new Date(iso).getTime()) / DAY));
  if (days === 0) return "hoje";
  if (days < 30) return days === 1 ? "há 1 dia" : `há ${days} dias`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return months <= 1 ? "há 1 mês" : `há ${months} meses`;
  const years = Math.floor(days / 365.25);
  return years <= 1 ? "há 1 ano" : `há ${years} anos`;
}

/** Nome do aparelho a partir do navegador: "Chrome no Windows", "Safari no iPhone". */
export function deviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  if (!ua) return "Aparelho desconhecido";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /SamsungBrowser\//.test(ua)
          ? "Samsung Internet"
          : /Chrome\/|CriOS\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Navegador";
  const system = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  return system ? `${browser} no ${system}` : browser;
}

/** Primeira letra para o círculo sem foto. */
export function initialOf(name: string | null | undefined): string {
  const first = name?.trim().match(/\p{L}|\p{N}/u)?.[0];
  return first ? first.toLocaleUpperCase("pt-BR") : "•";
}
