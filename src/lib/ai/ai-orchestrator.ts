import { runWithFallback } from "./fallback/fallback-engine";
import type { AiGenerationInput, AiGenerationResult, ProviderName } from "./types";

/**
 * Ponto único de entrada para qualquer geração de texto da North.
 * Quem responde é decidido pela cadeia AI_PROVIDERS (ver fallback-config.ts);
 * `preferredProvider` permite repetir o provedor que acabou de responder (ex.: extração de memória).
 */
export function generateWithAI(
  input: AiGenerationInput,
  preferredProvider?: ProviderName,
): Promise<AiGenerationResult> {
  return runWithFallback(input, preferredProvider);
}
