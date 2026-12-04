/**
 * Nome de um provedor registrado em providers/registry.ts (ex.: "claude", "openai_compat").
 * É texto livre de propósito: um provedor novo entra registrando um adaptador, sem mudar tipos.
 */
export type ProviderName = string;
export type AiRole = "user" | "assistant";

/** Tarefa da geração — cada provedor escolhe o modelo adequado por tarefa (ex.: chat vs memória). */
export type AiTask = "chat" | "memory";

export type AiMessage = {
  role: AiRole;
  content: string;
};

export type AiGenerationInput = {
  systemPrompt: string;
  messages: AiMessage[];
  maxTokens?: number;
  task?: AiTask;
  signal?: AbortSignal;
};

export type AiGenerationResult = {
  text: string;
  provider: ProviderName;
  model: string;
  fallbackUsed: boolean;
};

/** Contrato que todo provedor de IA implementa. */
export type ProviderAdapter = {
  name: ProviderName;
  isConfigured(): boolean;
  generate(input: AiGenerationInput): Promise<{ text: string; model: string }>;
};
