/**
 * Nome de exibição (A2.1): como a pessoa quer ser chamada. Usado no cadastro (navegador e servidor)
 * e gravado em north_profiles.display_name pelo trigger da F1.1. Nunca é derivado do e-mail.
 */
export const DISPLAY_NAME_MAX = 80;

/** Junta espaços, tira as pontas e recusa vazio, longo demais ou caracteres de controle. */
export function normalizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  const clean = raw.replace(/\s+/g, " ").trim();
  if (clean.length === 0 || [...clean].length > DISPLAY_NAME_MAX) return null;
  return clean;
}
