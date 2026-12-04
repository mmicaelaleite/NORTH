import { ProviderError, isProviderError } from "../errors";
import { getProvider } from "../providers/registry";
import type { AiGenerationInput, AiGenerationResult, ProviderName } from "../types";
import { describeFailure, shouldTriggerFallback } from "./fallback-rules";
import { providerChain } from "./fallback-config";
import { isCircuitOpen, recordProviderFailure, recordProviderSuccess } from "./fallback-health";

async function attempt(
  providerName: ProviderName,
  input: AiGenerationInput,
): Promise<{ text: string; model: string }> {
  const provider = getProvider(providerName);
  if (!provider || !provider.isConfigured()) {
    throw new ProviderError({
      provider: providerName,
      code: "not_configured",
      message: provider
        ? `${providerName} não está configurado.`
        : `Provedor desconhecido em AI_PROVIDERS: ${providerName}.`,
      retryable: true,
    });
  }

  if (isCircuitOpen(providerName)) {
    throw new ProviderError({
      provider: providerName,
      code: "circuit_open",
      message: `O circuito de ${providerName} está temporariamente aberto.`,
      retryable: true,
    });
  }

  try {
    const result = await provider.generate(input);
    recordProviderSuccess(providerName);
    return result;
  } catch (error) {
    if (
      isProviderError(error) &&
      error.code !== "client_aborted" &&
      error.code !== "not_configured"
    ) {
      recordProviderFailure(providerName, { status: error.status, code: describeFailure(error) });
    }
    throw error;
  }
}

/**
 * Tenta os provedores em ordem (o preferido primeiro, depois a cadeia de AI_PROVIDERS)
 * e só passa ao próximo quando a regra de fallback permite.
 */
export async function runWithFallback(
  input: AiGenerationInput,
  preferredProvider?: ProviderName,
): Promise<AiGenerationResult> {
  const chain = providerChain();
  const order = preferredProvider
    ? [preferredProvider, ...chain.filter((name) => name !== preferredProvider)]
    : chain;

  let lastError: unknown;
  for (const [index, name] of order.entries()) {
    try {
      const result = await attempt(name, input);
      if (index > 0) console.warn(`[north-ai] fallback executado: ${order[0]} -> ${name}.`);
      return { text: result.text, provider: name, model: result.model, fallbackUsed: index > 0 };
    } catch (error) {
      if (isProviderError(error) && error.code === "client_aborted") throw error;
      lastError = error;
      console.warn(`[north-ai] provedor ${name} falhou (${describeFailure(error)}).`);
      const hasNext = index < order.length - 1;
      if (!hasNext || !shouldTriggerFallback(error)) break;
    }
  }

  console.error(`[north-ai] nenhum provedor respondeu (${order.join(" → ")}).`);
  throw lastError;
}
