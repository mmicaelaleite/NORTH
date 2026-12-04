import type { ProviderName } from "../types";
import { fallbackConfig } from "./fallback-config";

type ProviderHealth = {
  consecutiveFailures: number;
  openUntil: number;
  lastFailureAt: number | null;
  lastSuccessAt: number | null;
};

const health = new Map<ProviderName, ProviderHealth>();

function stateFor(provider: ProviderName): ProviderHealth {
  let state = health.get(provider);
  if (!state) {
    state = {
      consecutiveFailures: 0,
      openUntil: 0,
      lastFailureAt: null,
      lastSuccessAt: null,
    };
    health.set(provider, state);
  }
  return state;
}

export function isCircuitOpen(provider: ProviderName): boolean {
  const state = stateFor(provider);
  if (state.openUntil <= Date.now()) {
    state.openUntil = 0;
    return false;
  }
  return true;
}

export function recordProviderSuccess(provider: ProviderName): void {
  const state = stateFor(provider);
  state.consecutiveFailures = 0;
  state.openUntil = 0;
  state.lastSuccessAt = Date.now();
}

export function recordProviderFailure(
  provider: ProviderName,
  options: { status?: number; code: string },
): void {
  const state = stateFor(provider);
  state.consecutiveFailures += 1;
  state.lastFailureAt = Date.now();

  // Crédito esgotado e rate limit repetido dificilmente se resolvem na chamada seguinte.
  const shouldOpenImmediately = options.status === 402 || options.status === 429;
  if (shouldOpenImmediately || state.consecutiveFailures >= fallbackConfig.failureThreshold) {
    state.openUntil = Date.now() + fallbackConfig.cooldownMs;
    console.warn(
      `[north-ai] circuito ${provider} aberto por ${fallbackConfig.cooldownMs}ms (falhas=${state.consecutiveFailures}, causa=${options.code}).`,
    );
  }
}

/** Estado em memória do processo; reiniciar o servidor limpa o circuito. */
export function getProviderHealthSnapshot() {
  return Object.fromEntries(
    [...health.entries()].map(([provider, state]) => [
      provider,
      { ...state, circuitOpen: state.openUntil > Date.now() },
    ]),
  );
}
