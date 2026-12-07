/**
 * Telas da verificação 18+ no /auth (A3.7). Só textos e a tradução de respostas do servidor em
 * "passo" da tela — a regra de verdade está no servidor (rotas /api/age-verification/* e o gancho
 * de cadastro, A3.3–A3.5). Tom da North: acolhedor, sem culpa e sem detalhe técnico.
 */
export type AgeStep =
  | "start"
  | "checking"
  | "pending"
  | "verified"
  | "inconclusive"
  | "not_eligible"
  | "expired"
  | "unavailable";

export const AGE_STEP_TEXT: Record<AgeStep, string> = {
  start:
    "Antes de criar a sua conta, preciso confirmar que você tem 18 anos ou mais. É rápido, e nada do que você mostrar fica guardado.",
  checking: "Estou confirmando… só um instante.",
  pending:
    "Recebi o seu pedido. A confirmação está em andamento — assim que tiver uma resposta, você consegue seguir por aqui.",
  verified:
    "Pronto, maioridade confirmada. Agora é só criar a sua conta — essa confirmação vale por alguns minutos.",
  inconclusive:
    "Não consegui confirmar desta vez. Isso acontece, às vezes por causa da luz ou do foco da imagem. Você pode tentar de novo ou pedir que uma pessoa da nossa equipe revise.",
  not_eligible:
    "Por enquanto, a North não está disponível para você: ela é feita só para pessoas com 18 anos ou mais. Se achar que houve um engano, você pode pedir uma revisão.",
  expired: "A confirmação expirou. Vamos fazer de novo? Leva só um instante.",
  unavailable:
    "A confirmação de idade não está disponível agora. Tenta de novo um pouco mais tarde?",
};

/** Estado do desafio (servidor) → passo da tela. */
export function stepFromStatus(status: unknown): AgeStep {
  switch (status) {
    case "VERIFIED":
      return "verified";
    case "NOT_ELIGIBLE":
      return "not_eligible";
    case "INCONCLUSIVE":
      return "inconclusive";
    case "EXPIRED":
      return "expired";
    case "PENDING":
      return "pending";
    default:
      return "unavailable";
  }
}

/** Erro das rotas do 18+ (código HTTP + código) → passo da tela. */
export function stepFromError(httpStatus: number, code: unknown): AgeStep {
  if (code === "CHALLENGE_EXPIRED" || httpStatus === 410) return "expired";
  if (code === "CHALLENGE_NOT_FOUND" || httpStatus === 404) return "expired";
  return "unavailable";
}

/** Recusa do cadastro por falta de ticket (A3.5) → passo da tela; null se não for o caso. */
export function stepFromSignUpError(code: unknown): AgeStep | null {
  if (code === "AGE_VERIFICATION_REQUIRED") return "start";
  if (code === "AGE_VERIFICATION_EXPIRED") return "expired";
  return null;
}

/** A3.8: passos em que dá para pedir que uma pessoa da equipe revise (sem anexar nada). */
export const CAN_REVIEW: ReadonlySet<AgeStep> = new Set<AgeStep>(["inconclusive", "not_eligible"]);

/** A3.8: onde a tela guarda o identificador do desafio com revisão pedida (só no navegador). */
export const REVIEW_STORAGE_KEY = "north_age_review";

/** Resposta do status de um desafio com revisão pedida → passo da tela. */
export function stepFromReviewStatus(status: unknown, review: unknown): AgeStep {
  if (review === "pending") return "pending";
  return stepFromStatus(status);
}

/** Passos em que dá para começar (de novo) a verificação. */
export const CAN_START: ReadonlySet<AgeStep> = new Set<AgeStep>([
  "start",
  "inconclusive",
  "expired",
  "unavailable",
]);
