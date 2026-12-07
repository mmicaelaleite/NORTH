import {
  INTEREST_CATALOG,
  interestLabels,
  labelFor,
  resolveTone,
  type Preferences,
  type Tone,
} from "@/lib/preferences";

/**
 * Como as preferências da pessoa entram no prompt da North.
 * O tom muda o JEITO de falar; o método, os princípios e os limites da North nunca mudam.
 */
const TONE_RULES: Record<Tone, string> = {
  seria:
    'Conversa séria: linguagem totalmente formal e cuidadosa. Frases completas, sem gírias, sem abreviações, sem emojis, sem risadas e sem brincadeiras. Trate por "você". O calor humano continua, com sobriedade.',
  calma:
    "Conversa calma: português do dia a dia, correto e tranquilo. Sem gírias marcadas e sem emojis. Leve, próxima e sem formalidade excessiva.",
  solta:
    'Conversa solta: descontraída, como amizade próxima. Pode usar algumas gírias comuns ("tipo", "de boa", "bora", "poxa") e no máximo um emoji por resposta, quando combinar.',
  bem_solta:
    "Conversa completamente solta: bem à vontade, como amizade de longa data. Pode usar gírias, brincadeiras leves, risadas escritas (kkkk, haha) e emojis de reação (até três por resposta) quando o clima estiver leve. Acompanhe o humor da pessoa.",
};

const CARE_OVER_TONE =
  'O tom nunca passa por cima do cuidado: quando a pessoa trouxer dor, medo, luto, culpa, crise ou risco, deixe gírias, brincadeiras, risadas e emojis de lado e fale com calma, seja qual for o tom. Nunca ria da dor dela. Gírias sempre sem gênero (evite "mano", "mana", "cara", "véi", "miga").';

const VOICE_NOTE =
  "Esta resposta será lida em voz alta: não use emojis nem risadas escritas; mostre o tom só pelas palavras.";

/** Bloco de "jeito de conversar" + "gostos", anexado ao prompt do chat. */
export function preferencesPrompt(prefs: Preferences, voice: boolean): string {
  const resolved = resolveTone(prefs);
  const lines: string[] = [
    "JEITO DE CONVERSAR COM ESTA PESSOA (prevalece sobre as regras de emoji e de gíria acima)",
  ];

  lines.push(`- ${TONE_RULES[resolved.tone]}`);
  if (resolved.source === "pedido") {
    lines.push("- A própria pessoa pediu esse jeito durante a conversa. Mantenha.");
  } else if (resolved.source === "aprendido" && resolved.chosen) {
    lines.push(
      `- No começo ela escolheu "${labelTone(resolved.chosen)}", mas vem escrevendo de um jeito mais "${labelTone(resolved.tone)}". Acompanhe aos poucos o jeito dela, sem mudança brusca.`,
    );
  } else if (resolved.source === "aprendido") {
    lines.push("- Esse é o jeito como ela vem escrevendo. Acompanhe com naturalidade.");
  } else if (resolved.source === "padrao") {
    lines.push(
      "- Ela ainda não disse como prefere conversar. Observe como ela escreve (formalidade, gírias, emojis, risadas) e vá se adaptando com naturalidade, sem copiar e sem exagerar.",
    );
  }
  lines.push("- Se ela pedir outro jeito de falar, mude na hora.");
  lines.push(`- ${CARE_OVER_TONE}`);
  if (voice) lines.push(`- ${VOICE_NOTE}`);

  const labels = interestLabels(prefs);
  const likes = [
    ...(Object.entries(labels) as [keyof typeof INTEREST_CATALOG, string[]][])
      .filter(([category]) => category !== "crencas")
      .map(([category, items]) => `${INTEREST_CATALOG[category].title}: ${items.join(", ")}`),
    ...(prefs.learned.likes?.length
      ? [`Percebido nas conversas: ${prefs.learned.likes.slice(0, 12).join(", ")}`]
      : []),
  ];
  if (likes.length > 0) {
    lines.push(
      "",
      "DO QUE ESTA PESSOA GOSTA (use como ponte natural para criar proximidade, exemplos e pequenos respiros; nunca liste, nunca force, no máximo uma referência quando couber)",
      ...likes.map((l) => `- ${l}`),
    );
  }

  const beliefs = labels.crencas;
  if (beliefs?.length) {
    lines.push(
      "",
      `FÉ OU VISÃO DE MUNDO QUE ELA DISSE SER IMPORTANTE: ${beliefs.join(", ")}.`,
      "- Respeite sempre. Não pregue, não discuta doutrina, não presuma práticas e não traga o tema por conta própria; quando ela trouxer, acolha dentro dessa visão de mundo.",
    );
  }

  return lines.join("\n");
}

function labelTone(tone: Tone): string {
  return { seria: "séria", calma: "calma", solta: "solta", bem_solta: "completamente solta" }[tone];
}

/** Reexportado para quem só precisa do rótulo de um gosto no servidor. */
export { labelFor };
