/**
 * Pausa de respiração da North ("Uma pausa guiada de 1 minuto pra o corpo voltar pro presente").
 * Ritmo calmo e seguro para quem está com ansiedade: inspirar 4 s, soltar 6 s (expiração mais
 * longa que a inspiração desacelera o corpo), sem prender o ar. 6 ciclos de 10 s = 1 minuto.
 * Roda só no navegador: nada é gravado e nada vai para a IA.
 */
export const INHALE_MS = 4000;
export const EXHALE_MS = 6000;
export const CYCLE_MS = INHALE_MS + EXHALE_MS;
export const CYCLES = 6;
export const TOTAL_MS = CYCLE_MS * CYCLES;

export type BreathPhase = "inhale" | "exhale" | "done";

export type BreathState = {
  phase: BreathPhase;
  /** 0..1 dentro da fase atual */
  phaseProgress: number;
  /** 0..1 do minuto inteiro */
  progress: number;
  /** segundos que faltam, arredondados para cima */
  secondsLeft: number;
  /** ciclo atual, começando em 1 */
  cycle: number;
};

/** Onde a pausa está depois de `elapsed` ms. */
export function breathAt(elapsed: number): BreathState {
  const t = Math.max(0, elapsed);
  if (t >= TOTAL_MS)
    return { phase: "done", phaseProgress: 1, progress: 1, secondsLeft: 0, cycle: CYCLES };
  const inCycle = t % CYCLE_MS;
  const inhale = inCycle < INHALE_MS;
  return {
    phase: inhale ? "inhale" : "exhale",
    phaseProgress: inhale ? inCycle / INHALE_MS : (inCycle - INHALE_MS) / EXHALE_MS,
    progress: t / TOTAL_MS,
    secondsLeft: Math.ceil((TOTAL_MS - t) / 1000),
    cycle: Math.floor(t / CYCLE_MS) + 1,
  };
}

/** Frases da pausa, no tom da North (sem gênero, sem ordem dura). */
export const BREATH_TEXT: Record<BreathPhase, string> = {
  inhale: "Inspira devagar…",
  exhale: "E solta, sem pressa…",
  done: "Pronto. Um minuto só seu.",
};

/** O que vai para a conversa quando a pessoa volta da pausa (a North segue daí). */
export const AFTER_BREATH_MESSAGE = "Acabei de fazer a pausa de respiração de 1 minuto.";
