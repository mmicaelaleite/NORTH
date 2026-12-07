import type { Tone } from "@/lib/preferences";

/**
 * Saudações da North (F1.1). Com nome, usam o `display_name` do perfil; sem nome, ficam neutras.
 * Nunca usam nome fixo nem derivado do e-mail.
 *
 * Perfil progressivo: a primeira fala já sai no tom da pessoa (escolhido no onboarding ou
 * aprendido nas conversas). Sem tom conhecido, vale o jeito calmo de sempre. `hook` é um gosto
 * da pessoa (ex.: "Fotografia") para a apresentação puxar assunto.
 */
function hello(name: string | null | undefined, tone: Tone): string {
  const clean = name?.trim();
  if (tone === "seria") return clean ? `Olá, ${clean}.` : "Olá.";
  if (tone === "bem_solta") return clean ? `Ooi, ${clean}!!` : "Ooi!!";
  if (tone === "solta") return clean ? `Oi, ${clean}!` : "Oi!";
  return clean ? `Oi, ${clean}.` : "Oi.";
}

function hookLine(hook: string | undefined, tone: Tone): string | null {
  const raw = hook?.trim();
  if (!raw) return null;
  // "Fotografia" → "fotografia", mas siglas e nomes ("MPB", "K-pop") ficam como estão.
  const like = /^\p{Lu}\p{Ll}/u.test(raw) ? raw[0].toLocaleLowerCase("pt-BR") + raw.slice(1) : raw;
  if (tone === "seria")
    return `Vi que ${like} faz parte da sua vida. Em algum momento, gostaria de saber mais.`;
  if (tone === "bem_solta")
    return `E vi que você curte ${like}, hein 👀 depois quero saber tudo kkkk`;
  if (tone === "solta") return `Vi que você curte ${like}. Depois quero saber mais disso 🙂`;
  return `Vi que você gosta de ${like}. Uma hora quero saber mais disso.`;
}

/** apresentação — só na primeira vez que a pessoa chega */
export function welcomeFirst(
  name: string | null | undefined,
  tone: Tone = "calma",
  hook?: string,
): string[] {
  const lines: Record<Tone, string[]> = {
    seria: [
      `${hello(name, tone)} Eu sou a North.`,
      "Estou aqui para pensar as coisas com você, com calma e no seu tempo.",
      "Como tem sido o seu dia?",
    ],
    calma: [
      `${hello(name, tone)} Eu sou a North.`,
      "Fico por aqui pra pensar as coisas junto com você.",
      "Como tá sendo o seu dia?",
    ],
    solta: [
      `${hello(name, tone)} Eu sou a North 🙂`,
      "Tô por aqui pra pensar as coisas junto com você, de boa.",
      "E aí, como tá sendo o seu dia?",
    ],
    bem_solta: [
      `${hello(name, tone)} Eu sou a North ✨`,
      "Tô aqui pra tudo: do desabafo à resenha kkkk",
      "Me conta, como tá o dia hoje? 👀",
    ],
  };
  const out = lines[tone];
  const extra = hookLine(hook, tone);
  return extra ? [out[0], out[1], extra, out[2]] : out;
}

/** quando já existe história entre vocês */
export function welcomeBack(name: string | null | undefined, tone: Tone = "calma"): string[] {
  const lines: Record<Tone, string[]> = {
    seria: [`${hello(name, tone)} É bom falar com você novamente.`, "Como você está hoje?"],
    calma: [`${hello(name, tone)} Que bom te ver de novo.`, "Como você tá hoje?"],
    solta: [`${hello(name, tone)} Que bom te ver de novo 🙂`, "Como cê tá hoje?"],
    bem_solta: [`${hello(name, tone)} Voltou, que alegria 😄`, "E aí, como tão as coisas hoje?"],
  };
  return lines[tone];
}
