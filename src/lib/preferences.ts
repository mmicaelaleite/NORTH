import { z } from "zod";

/**
 * Preferências da pessoa (onboarding + perfil progressivo).
 *
 * - O onboarding é opcional: a pessoa escolhe o tom da conversa e o que gosta, ou pula.
 * - Com o uso, a North aprende aos poucos: o jeito como a pessoa escreve vira "votos" de tom
 *   (sem custo de IA, `toneSignal`), e a extração de lembranças já existente devolve gostos novos
 *   e pedidos explícitos de tom ("pode falar mais sério").
 * - Crença é dado sensível (LGPD art. 11): só entra com consentimento marcado na tela e NUNCA é
 *   aprendida pela conversa.
 *
 * Arquivo compartilhado por navegador e servidor (sem segredo, sem banco).
 */

// ── Tom da conversa ──────────────────────────────────────────────────────────
export const TONES = ["seria", "calma", "solta", "bem_solta"] as const;
export type Tone = (typeof TONES)[number];

export const TONE_OPTIONS: { id: Tone; title: string; text: string; sample: string }[] = [
  {
    id: "seria",
    title: "Conversa séria",
    text: "Linguagem totalmente formal.",
    sample: "Compreendo. Parece que essa situação tem exigido muito de você.",
  },
  {
    id: "calma",
    title: "Conversa calma",
    text: "Linguagem do dia a dia, tranquila e cuidadosa.",
    sample: "Entendi. Parece que isso tem pesado bastante no seu dia.",
  },
  {
    id: "solta",
    title: "Conversa solta",
    text: "Algumas gírias, um emoji aqui e ali.",
    sample: "Poxa, entendi. Tá pesado mesmo, né? Bora entender isso com calma 🙂",
  },
  {
    id: "bem_solta",
    title: "Conversa completamente solta",
    text: "Gírias, brincadeiras, risadas e emojis com reação.",
    sample: "Kkkk eu te entendo demais 😂 mas pera, me conta direito essa história 👀",
  },
];

/** Tom de quem ainda não escolheu nem deu sinais: o jeito padrão da North. */
export const DEFAULT_TONE: Tone = "calma";

// ── Gostos ───────────────────────────────────────────────────────────────────
export const INTEREST_CATEGORIES = ["hobbies", "musica", "livros", "filmes", "crencas"] as const;
export type InterestCategory = (typeof INTEREST_CATEGORIES)[number];

type Option = { id: string; label: string };
const opts = (pairs: [string, string][]): Option[] => pairs.map(([id, label]) => ({ id, label }));

export const INTEREST_CATALOG: Record<
  InterestCategory,
  { title: string; question: string; options: Option[]; max: number }
> = {
  hobbies: {
    title: "Hobbies",
    question: "O que você gosta de fazer no seu tempo?",
    max: 10,
    options: opts([
      ["ler", "Ler"],
      ["escrever", "Escrever"],
      ["desenhar", "Desenhar e pintar"],
      ["fotografia", "Fotografia"],
      ["tocar", "Tocar um instrumento"],
      ["cantar", "Cantar"],
      ["cozinhar", "Cozinhar"],
      ["plantas", "Plantas e jardinagem"],
      ["academia", "Academia"],
      ["correr", "Correr ou caminhar"],
      ["futebol", "Futebol"],
      ["esportes", "Outros esportes"],
      ["danca", "Dançar"],
      ["meditar", "Yoga e meditação"],
      ["games", "Games"],
      ["series", "Maratonar séries"],
      ["viajar", "Viajar"],
      ["natureza", "Natureza e trilhas"],
      ["artesanato", "Artesanato"],
      ["tecnologia", "Tecnologia"],
      ["pets", "Cuidar de pets"],
      ["idiomas", "Aprender idiomas"],
      ["voluntariado", "Voluntariado"],
      ["moda", "Moda e beleza"],
    ]),
  },
  musica: {
    title: "Música",
    question: "Que tipo de música toca na sua vida?",
    max: 8,
    options: opts([
      ["mpb", "MPB"],
      ["sertanejo", "Sertanejo"],
      ["samba_pagode", "Samba e pagode"],
      ["funk", "Funk"],
      ["forro", "Forró e piseiro"],
      ["axe", "Axé"],
      ["rock", "Rock"],
      ["pop", "Pop"],
      ["rap", "Rap e hip-hop"],
      ["trap", "Trap"],
      ["eletronica", "Eletrônica"],
      ["gospel", "Gospel"],
      ["jazz_blues", "Jazz e blues"],
      ["classica", "Clássica"],
      ["indie", "Indie"],
      ["reggae", "Reggae"],
      ["kpop", "K-pop"],
      ["lofi", "Lo-fi"],
    ]),
  },
  livros: {
    title: "Livros",
    question: "E nos livros, o que te prende?",
    max: 8,
    options: opts([
      ["romance", "Romance"],
      ["ficcao_cientifica", "Ficção científica"],
      ["fantasia", "Fantasia"],
      ["suspense", "Suspense e policial"],
      ["terror", "Terror"],
      ["autoconhecimento", "Autoconhecimento"],
      ["biografias", "Biografias"],
      ["historia", "História"],
      ["filosofia", "Filosofia"],
      ["poesia", "Poesia"],
      ["espiritualidade", "Espiritualidade"],
      ["negocios", "Negócios e carreira"],
      ["hq_manga", "HQ e mangá"],
      ["classicos", "Clássicos"],
    ]),
  },
  filmes: {
    title: "Filmes e séries",
    question: "O que você gosta de assistir?",
    max: 8,
    options: opts([
      ["comedia", "Comédia"],
      ["drama", "Drama"],
      ["acao", "Ação"],
      ["romance", "Romance"],
      ["terror", "Terror"],
      ["suspense", "Suspense"],
      ["ficcao_cientifica", "Ficção científica"],
      ["fantasia", "Fantasia"],
      ["animacao", "Animação"],
      ["anime", "Anime"],
      ["documentario", "Documentário"],
      ["true_crime", "True crime"],
      ["novela", "Novelas"],
      ["reality", "Reality shows"],
      ["musical", "Musicais"],
    ]),
  },
  crencas: {
    title: "Crenças",
    question: "Existe alguma fé ou visão de mundo que é importante para você?",
    max: 3,
    options: opts([
      ["catolica", "Católica"],
      ["evangelica", "Evangélica"],
      ["espirita", "Espírita"],
      ["matriz_africana", "Umbanda ou Candomblé"],
      ["judaica", "Judaica"],
      ["islamica", "Islâmica"],
      ["budista", "Budista"],
      ["espiritualidade", "Espiritualidade sem religião"],
      ["agnostica", "Agnóstica"],
      ["ateia", "Ateia"],
    ]),
  },
};

/** Quantos itens livres ("Outro: …") cada categoria aceita, e o tamanho de cada um. */
export const CUSTOM_MAX = 3;
export const CUSTOM_LEN = 40;

/** Texto livre seguro para ir ao prompt: uma linha, sem marcação, curto. */
export function cleanCustom(text: string): string {
  return text
    .replace(/[\p{Cc}<>`{}[\]#*_|\\]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, CUSTOM_LEN);
}

export function labelFor(category: InterestCategory, id: string): string | null {
  return INTEREST_CATALOG[category].options.find((o) => o.id === id)?.label ?? null;
}

// ── O que é gravado ──────────────────────────────────────────────────────────
export type Interests = Partial<Record<InterestCategory, string[]>>;

export type Learned = {
  /** votos de tom (com decaimento): como a pessoa vem escrevendo */
  votes?: Partial<Record<Tone, number>>;
  /** tom pedido explicitamente na conversa (o mais recente vale) */
  requested?: Tone;
  /** gostos que apareceram nas conversas (mais recentes primeiro) */
  likes?: string[];
};

export type OnboardingStatus = "pending" | "done" | "skipped";

export type Preferences = {
  onboarding: OnboardingStatus;
  tone: Tone | null;
  interests: Interests;
  custom: Interests;
  learned: Learned;
};

export const EMPTY_PREFERENCES: Preferences = {
  onboarding: "pending",
  tone: null,
  interests: {},
  custom: {},
  learned: {},
};

/** Corpo do POST /api/account/preferences (o servidor confere tudo de novo). */
const listOf = (category: InterestCategory) =>
  z
    .array(z.string())
    .max(INTEREST_CATALOG[category].max)
    .transform((ids) => [
      ...new Set(ids.filter((id) => INTEREST_CATALOG[category].options.some((o) => o.id === id))),
    ]);

const customOf = z
  .array(z.string().max(200))
  .max(CUSTOM_MAX)
  .transform((items) => [...new Set(items.map(cleanCustom).filter((t) => t.length >= 2))]);

export const savePreferencesSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("skip") }),
  z.object({ action: z.literal("forget_learned") }),
  z
    .object({
      action: z.literal("save"),
      tone: z.enum(TONES).nullable(),
      interests: z
        .object({
          hobbies: listOf("hobbies").optional(),
          musica: listOf("musica").optional(),
          livros: listOf("livros").optional(),
          filmes: listOf("filmes").optional(),
          crencas: listOf("crencas").optional(),
        })
        .default({}),
      custom: z
        .object({
          hobbies: customOf.optional(),
          musica: customOf.optional(),
          livros: customOf.optional(),
          filmes: customOf.optional(),
          crencas: customOf.optional(),
        })
        .default({}),
      /** LGPD art. 11: crença só é gravada com consentimento específico marcado na tela */
      beliefsConsent: z.boolean().default(false),
    })
    .transform((body) => {
      // Listas vazias somem; crença só fica com consentimento E com algo escolhido.
      const compact = (record: Interests) =>
        Object.fromEntries(
          Object.entries(record).filter(([, list]) => Array.isArray(list) && list.length > 0),
        ) as Interests;
      const interests = compact(body.interests);
      const custom = compact(body.custom);
      const hasBeliefs = Boolean(interests.crencas || custom.crencas);
      if (body.beliefsConsent && hasBeliefs) return { ...body, interests, custom };
      delete interests.crencas;
      delete custom.crencas;
      return { ...body, interests, custom, beliefsConsent: false };
    }),
]);
export type SavePreferences = z.input<typeof savePreferencesSchema>;

// ── Aprendizado progressivo ──────────────────────────────────────────────────
const EMOJI = /\p{Extended_Pictographic}/gu;
const LAUGH = /\b(k{3,}|(?:ha){2,}h?|(?:he){2,}|rs(?:rs)+|rs|kkk\w*|hahah\w*)\b/i;
const SLANG =
  /\b(tipo assim|tá ligad[oa]|ta ligad[oa]|mds|slk|sla|pfv|pdp|vc|vcs|tb|tbm|blz|mt|mto|q nada|n sei|top demais|de boa|bagulho|zoeira|zoando|tmj|vlw|valeu|bora|partiu|treta|rolê|mó|pô|caraca|eita|aff|oxe|vish|uai|bah)(?![\p{L}])/iu;
const FORMAL =
  /\b(prezad[oa]s?|por gentileza|gostaria de|poderia|cordialmente|atenciosamente|senhor|senhora|solicito|agrade[cç]o|obrigad[oa] pela aten[cç][aã]o|grat[oa] desde j[aá])(?![\p{L}])/iu;

/**
 * Sinal de tom de UMA fala da pessoa, sem IA. Devolve null quando a fala não diz nada
 * (curta ou neutra demais): só falas com marca clara viram voto.
 */
export function toneSignal(message: string): Tone | null {
  const text = message.trim();
  if (text.length < 4) return null;
  const emojis = text.match(EMOJI)?.length ?? 0;
  const laugh = LAUGH.test(text);
  const slang = SLANG.test(text);
  const formal = FORMAL.test(text);

  if ((laugh && (emojis > 0 || slang)) || emojis >= 3) return "bem_solta";
  if (laugh || emojis > 0 || slang) return "solta";
  if (formal) return "seria";
  // frase longa, pontuada e sem abreviação: escrita cuidadosa do dia a dia
  if (text.length >= 60 && /[.!?]$/.test(text) && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(text)) return "calma";
  return null;
}

/** Peso do passado a cada voto novo: os votos recentes contam mais. */
const DECAY = 0.9;
const LIKES_MAX = 30;

export function addToneVote(learned: Learned, tone: Tone | null): Learned {
  if (!tone) return learned;
  const votes: Partial<Record<Tone, number>> = {};
  for (const t of TONES) {
    const v = (learned.votes?.[t] ?? 0) * DECAY + (t === tone ? 1 : 0);
    if (v >= 0.01) votes[t] = Math.round(v * 1000) / 1000;
  }
  return { ...learned, votes };
}

export function addLikes(learned: Learned, likes: string[]): Learned {
  const fresh = likes.map(cleanCustom).filter((t) => t.length >= 2);
  if (fresh.length === 0) return learned;
  const seen = new Set<string>();
  const merged = [...fresh, ...(learned.likes ?? [])].filter((t) => {
    const key = t.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...learned, likes: merged.slice(0, LIKES_MAX) };
}

/** Votos mínimos (já com decaimento) para o jeito de escrever passar a pesar. */
const LEARN_MIN = 3;
/** Fatia mínima dos votos para um tom ser "o jeito" da pessoa. */
const LEARN_SHARE = 0.6;

export type ToneSource = "pedido" | "aprendido" | "escolha" | "padrao";

export type ResolvedTone = {
  tone: Tone;
  source: ToneSource;
  /** tom escolhido no onboarding, quando o aprendido diverge dele */
  chosen?: Tone;
};

/** Tom aprendido com segurança (ou null se ainda há pouca conversa ou sinais misturados). */
export function learnedTone(learned: Learned): Tone | null {
  const entries = TONES.map((t) => [t, learned.votes?.[t] ?? 0] as const);
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  if (total < LEARN_MIN) return null;
  const [top, value] = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
  return value / total >= LEARN_SHARE ? top : null;
}

/**
 * Tom que a North usa agora. Ordem: pedido explícito na conversa → jeito aprendido (quando
 * diverge da escolha, a escolha fica como referência) → escolha do onboarding → padrão.
 */
export function resolveTone(prefs: Pick<Preferences, "tone" | "learned">): ResolvedTone {
  if (prefs.learned.requested) return { tone: prefs.learned.requested, source: "pedido" };
  const learned = learnedTone(prefs.learned);
  if (learned && learned !== prefs.tone) {
    return prefs.tone
      ? { tone: learned, source: "aprendido", chosen: prefs.tone }
      : { tone: learned, source: "aprendido" };
  }
  if (prefs.tone) return { tone: prefs.tone, source: "escolha" };
  return { tone: DEFAULT_TONE, source: "padrao" };
}

/** Rótulos legíveis dos gostos escolhidos e aprendidos, sem crença (essa vai à parte). */
export function interestLabels(prefs: Pick<Preferences, "interests" | "custom">) {
  const out: Partial<Record<InterestCategory, string[]>> = {};
  for (const category of INTEREST_CATEGORIES) {
    const chosen = (prefs.interests[category] ?? [])
      .map((id) => labelFor(category, id))
      .filter((l): l is string => Boolean(l));
    const custom = (prefs.custom[category] ?? []).map(cleanCustom).filter(Boolean);
    const all = [...chosen, ...custom];
    if (all.length > 0) out[category] = all;
  }
  return out;
}

// ── Começo da conversa ───────────────────────────────────────────────────────
export type ConversationStyle = { onboarding: OnboardingStatus; tone: Tone; hook?: string };

/**
 * Lê a resposta do GET /api/account/preferences para o começo da conversa: se o onboarding
 * ainda está pendente, o tom atual e um gosto para puxar assunto (nunca crença).
 * Resposta estranha → null (a conversa segue no jeito padrão, sem travar).
 */
export function styleFromResponse(body: unknown): ConversationStyle | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Partial<Preferences> & { current?: { tone?: unknown } };
  const onboarding = b.onboarding;
  if (onboarding !== "pending" && onboarding !== "done" && onboarding !== "skipped") return null;
  const tone = TONES.find((t) => t === b.current?.tone) ?? DEFAULT_TONE;
  const labels = interestLabels({ interests: b.interests ?? {}, custom: b.custom ?? {} });
  const hook =
    labels.hobbies?.[0] ?? labels.musica?.[0] ?? labels.filmes?.[0] ?? b.learned?.likes?.[0];
  return hook ? { onboarding, tone, hook } : { onboarding, tone };
}
