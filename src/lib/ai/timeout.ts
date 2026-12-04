import { ProviderError } from "./errors";
import type { ProviderName } from "./types";

/** Executa uma operação com timeout próprio e respeita o cancelamento do navegador. */
export async function withProviderTimeout<T>(options: {
  provider: ProviderName;
  timeoutMs: number;
  parentSignal?: AbortSignal;
  operation: (signal: AbortSignal) => Promise<T>;
}): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("Provider timeout"));
  }, options.timeoutMs);

  const abortFromParent = () => controller.abort(options.parentSignal?.reason);
  if (options.parentSignal?.aborted) abortFromParent();
  else options.parentSignal?.addEventListener("abort", abortFromParent, { once: true });

  try {
    return await options.operation(controller.signal);
  } catch (error) {
    if (options.parentSignal?.aborted) {
      throw new ProviderError({
        provider: options.provider,
        code: "client_aborted",
        message: "A solicitação foi cancelada pelo cliente.",
        retryable: false,
      });
    }

    if (timedOut) {
      throw new ProviderError({
        provider: options.provider,
        code: "timeout",
        message: `O provedor ${options.provider} excedeu o tempo limite.`,
        retryable: true,
      });
    }

    if (error instanceof ProviderError) throw error;

    throw new ProviderError({
      provider: options.provider,
      code: "network",
      message: `Falha de rede no provedor ${options.provider}.`,
      retryable: true,
      detail: error instanceof Error ? error.message.slice(0, 300) : undefined,
    });
  } finally {
    clearTimeout(timeout);
    options.parentSignal?.removeEventListener("abort", abortFromParent);
  }
}
