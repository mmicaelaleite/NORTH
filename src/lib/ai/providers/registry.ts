import type { ProviderAdapter, ProviderName } from "../types";
import { claudeProvider } from "./claude.provider";
import { openAiCompatProvider } from "./openai-compat.provider";

/**
 * Registro de provedores de IA.
 * Para adicionar um provedor novo:
 *   1. crie providers/<nome>.provider.ts implementando ProviderAdapter;
 *   2. registre aqui;
 *   3. inclua o nome em AI_PROVIDERS no ambiente.
 * Nenhuma outra parte do sistema precisa mudar.
 */
const providers = new Map<ProviderName, ProviderAdapter>();

export function registerProvider(adapter: ProviderAdapter) {
  providers.set(adapter.name, adapter);
}

export function getProvider(name: ProviderName): ProviderAdapter | undefined {
  return providers.get(name);
}

export function registeredProviders(): ProviderName[] {
  return [...providers.keys()];
}

registerProvider(claudeProvider);
registerProvider(openAiCompatProvider);
