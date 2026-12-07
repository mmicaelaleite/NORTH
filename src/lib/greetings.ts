/**
 * Saudações da North (F1.1). Com nome, usam o `display_name` do perfil; sem nome, ficam neutras.
 * Nunca usam nome fixo nem derivado do e-mail.
 */
function hello(name: string | null | undefined): string {
  const clean = name?.trim();
  return clean ? `Oi, ${clean}.` : "Oi.";
}

/** apresentação — só na primeira vez que a pessoa chega */
export function welcomeFirst(name: string | null | undefined): string[] {
  return [
    `${hello(name)} Eu sou a North.`,
    "Fico por aqui pra pensar as coisas junto com você.",
    "Como tá sendo o seu dia?",
  ];
}

/** quando já existe história entre vocês */
export function welcomeBack(name: string | null | undefined): string[] {
  return [`${hello(name)} Que bom te ver de novo.`, "Como você tá hoje?"];
}
