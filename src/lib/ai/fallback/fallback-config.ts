import type { ProviderName } from "../types";

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function isEnabled(value: string | undefined, fallback: boolean) {
  if (value === undefined || value.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

/**
 * Ordem de tentativa dos provedores (AI_PROVIDERS="claude,openai_compat").
 * O primeiro é o principal; os seguintes entram em fallback, na ordem.
 */
export function providerChain(): ProviderName[] {
  const raw = process.env["AI_PROVIDERS"] ?? "claude";
  const names = raw
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  return names.length > 0 ? [...new Set(names)] : ["claude"];
}

/** Lido a cada uso: mudar o ambiente não exige mudar código. */
export const fallbackConfig = {
  get timeoutMs() {
    return positiveInteger(process.env["AI_TIMEOUT_MS"], 20_000);
  },
  get failureThreshold() {
    return positiveInteger(process.env["AI_CIRCUIT_FAILURE_THRESHOLD"], 3);
  },
  get cooldownMs() {
    return positiveInteger(process.env["AI_CIRCUIT_COOLDOWN_MS"], 30_000);
  },
  get fallbackOnAuthError() {
    return isEnabled(process.env["AI_FALLBACK_ON_AUTH_ERROR"], false);
  },
};
