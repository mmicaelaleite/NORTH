import { ProviderError } from "../errors";
import { fallbackConfig } from "../fallback/fallback-config";
import { withProviderTimeout } from "../timeout";
import type { AiGenerationInput, ProviderAdapter } from "../types";

/**
 * Provedor genérico para qualquer API compatível com a da OpenAI (/chat/completions):
 * OpenAI, Groq, OpenRouter, Ollama (http://localhost:11434/v1), endpoint compatível do Gemini etc.
 *
 * OPENAI_COMPAT_BASE_URL   ex.: https://api.groq.com/openai/v1
 * OPENAI_COMPAT_API_KEY    pode ficar vazio (ex.: Ollama local)
 * OPENAI_COMPAT_CHAT_MODEL / OPENAI_COMPAT_MEMORY_MODEL
 */
const NAME = "openai_compat";

const env = (name: string) => process.env[name]?.trim() || undefined;

function modelFor(task: AiGenerationInput["task"]) {
  return task === "memory"
    ? env("OPENAI_COMPAT_MEMORY_MODEL") || env("OPENAI_COMPAT_CHAT_MODEL")
    : env("OPENAI_COMPAT_CHAT_MODEL");
}

function isRetryableStatus(status: number) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

export const openAiCompatProvider: ProviderAdapter = {
  name: NAME,
  isConfigured: () => Boolean(env("OPENAI_COMPAT_BASE_URL") && env("OPENAI_COMPAT_CHAT_MODEL")),

  async generate(input: AiGenerationInput) {
    const baseUrl = env("OPENAI_COMPAT_BASE_URL");
    const model = modelFor(input.task);
    if (!baseUrl || !model) {
      throw new ProviderError({
        provider: NAME,
        code: "not_configured",
        message: "OPENAI_COMPAT_BASE_URL / OPENAI_COMPAT_CHAT_MODEL não configurados.",
        retryable: false,
      });
    }
    const apiKey = env("OPENAI_COMPAT_API_KEY");

    return withProviderTimeout({
      provider: NAME,
      timeoutMs: fallbackConfig.timeoutMs,
      parentSignal: input.signal,
      operation: async (signal) => {
        const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
          method: "POST",
          signal,
          headers: {
            "content-type": "application/json",
            ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            model,
            max_tokens: input.maxTokens ?? 700,
            messages: [
              { role: "system", content: input.systemPrompt },
              ...input.messages.map((message) => ({
                role: message.role,
                content: message.content,
              })),
            ],
          }),
        });

        if (!response.ok) {
          const detail = (await response.text().catch(() => "")).slice(0, 500);
          throw new ProviderError({
            provider: NAME,
            code: "http",
            message: `${NAME} retornou HTTP ${response.status}.`,
            status: response.status,
            retryable: isRetryableStatus(response.status),
            detail,
          });
        }

        const body = (await response.json()) as {
          model?: string;
          choices?: { message?: { content?: string | null } }[];
        };
        const text = body.choices?.[0]?.message?.content?.trim() ?? "";
        if (!text) {
          throw new ProviderError({
            provider: NAME,
            code: "empty_response",
            message: `${NAME} concluiu sem conteúdo de texto.`,
            retryable: true,
          });
        }
        return { text, model: body.model ?? model };
      },
    });
  },
};
