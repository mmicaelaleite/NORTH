import Anthropic from "@anthropic-ai/sdk";

import { ProviderError } from "../errors";
import { fallbackConfig } from "../fallback/fallback-config";
import type { AiGenerationInput, ProviderAdapter } from "../types";
import { withProviderTimeout } from "../timeout";

const DEFAULT_CHAT_MODEL = "claude-sonnet-5-5";

/** Modelo por tarefa: conversa (ANTHROPIC_CHAT_MODEL) e extração de memória (ANTHROPIC_MEMORY_MODEL). */
function modelFor(task: AiGenerationInput["task"]) {
  const chat =
    process.env["ANTHROPIC_CHAT_MODEL"] || process.env["ANTHROPIC_MODEL"] || DEFAULT_CHAT_MODEL;
  return task === "memory" ? process.env["ANTHROPIC_MEMORY_MODEL"] || chat : chat;
}

function isRetryableStatus(status: number) {
  return status === 408 || status === 425 || status === 429 || status === 529 || status >= 500;
}

let client: Anthropic | undefined;
let clientKey: string | undefined;

/** Cliente oficial da Anthropic; recriado só se a chave mudar. */
function anthropicClient(apiKey: string) {
  if (!client || clientKey !== apiKey) {
    // Sem retentativas internas: quem decide trocar de provedor é o motor de fallback.
    client = new Anthropic({ apiKey, maxRetries: 0 });
    clientKey = apiKey;
  }
  return client;
}

export const claudeProvider: ProviderAdapter = {
  name: "claude",
  isConfigured: () => Boolean(process.env["ANTHROPIC_API_KEY"]),

  async generate(input: AiGenerationInput) {
    const apiKey = process.env["ANTHROPIC_API_KEY"];
    if (!apiKey) {
      throw new ProviderError({
        provider: "claude",
        code: "not_configured",
        message: "ANTHROPIC_API_KEY não configurada.",
        retryable: false,
      });
    }

    const model = modelFor(input.task);
    const anthropic = anthropicClient(apiKey);

    return withProviderTimeout({
      provider: "claude",
      timeoutMs: fallbackConfig.timeoutMs,
      parentSignal: input.signal,
      operation: async (signal) => {
        try {
          const stream = anthropic.beta.messages.stream(
            {
              model,
              // O pensamento adaptativo usa parte deste limite; o tamanho da fala é guiado pelo prompt.
              max_tokens: Math.max(input.maxTokens ?? 700, 8_000),
              system: input.systemPrompt,
              messages: input.messages.map((message) => ({
                role: message.role,
                content: message.content,
              })),
              // Conversa acolhedora não precisa de raciocínio longo; mantém a resposta rápida.
              output_config: { effort: "low" },
              // Se o modelo recusar por política, a própria API tenta outro modelo Claude.
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default",
            },
            { signal },
          );
          const message = await stream.finalMessage();

          if (message.stop_reason === "refusal") {
            throw new ProviderError({
              provider: "claude",
              code: "stream_error",
              message: "Claude recusou a resposta.",
              retryable: true,
            });
          }

          const text = message.content
            .flatMap((block) => (block.type === "text" ? [block.text] : []))
            .join("")
            .trim();

          if (!text) {
            throw new ProviderError({
              provider: "claude",
              code: "empty_response",
              message: "Claude concluiu sem conteúdo de texto.",
              retryable: true,
            });
          }

          return { text, model: message.model };
        } catch (error) {
          if (error instanceof ProviderError || error instanceof Anthropic.APIUserAbortError)
            throw error;
          if (error instanceof Anthropic.APIConnectionError) {
            throw new ProviderError({
              provider: "claude",
              code: "network",
              message: "Falha de rede no provedor claude.",
              retryable: true,
              detail: error.message.slice(0, 300),
            });
          }
          if (error instanceof Anthropic.APIError && typeof error.status === "number") {
            throw new ProviderError({
              provider: "claude",
              code: "http",
              message: `Claude retornou HTTP ${error.status}.`,
              status: error.status,
              retryable: isRetryableStatus(error.status),
              detail: error.message.slice(0, 500),
            });
          }
          throw error;
        }
      },
    });
  },
};
