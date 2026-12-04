/**
 * Prepara a resposta da North para ser LIDA em voz alta pelo navegador.
 * A legenda e o histórico continuam com o texto original; só a fala usa esta versão.
 */
export function spokenText(text: string): string {
  return (
    text
      // links: o único permitido é o chat do CVV; o resto não é lido
      .replace(/https?:\/\/(www\.)?cvv\.org\.br\S*/gi, "cvv ponto org ponto br")
      .replace(/\bcvv\.org\.br\b/gi, "cvv ponto org ponto br")
      .replace(/https?:\/\/\S+/gi, "")
      // marcações de formatação (markdown) que o navegador leria como símbolos
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
      .replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g, "$2")
      .replace(/[*#`~|<>[\]{}\\]/g, " ")
      // números de emergência ditos dígito a dígito ("um, oito, oito"), como se fala no Brasil
      .replace(/\b188\b/g, "1 8 8")
      .replace(/\b192\b/g, "1 9 2")
      // emojis
      .replace(/\p{Extended_Pictographic}️?/gu, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\s*\n+\s*/g, ". ")
      .replace(/\.\s*\./g, ".")
      .trim()
  );
}
