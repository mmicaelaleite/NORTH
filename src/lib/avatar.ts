/**
 * Foto de perfil: regras compartilhadas por navegador e servidor.
 * O navegador reduz para 256×256 (sem metadados); o servidor confere os bytes de novo.
 */
export const AVATAR_SIZE = 256;
export const AVATAR_MAX_BYTES = 300 * 1024;
export const AVATAR_MIN_BYTES = 64;
/** Arquivo original aceito na escolha (antes da redução no navegador). */
export const AVATAR_PICK_MAX_BYTES = 15 * 1024 * 1024;

export type AvatarMime = "image/webp" | "image/png" | "image/jpeg";

/** Tipo real da imagem pelos bytes iniciais (nunca pelo nome ou pelo cabeçalho enviado). */
export function sniffImage(bytes: Uint8Array): AvatarMime | null {
  const at = (i: number, ...values: number[]) => values.every((v, k) => bytes[i + k] === v);
  if (bytes.length >= 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) {
    return "image/webp";
  }
  if (bytes.length >= 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return "image/png";
  if (bytes.length >= 3 && at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  return null;
}
