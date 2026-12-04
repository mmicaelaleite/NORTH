import { isProviderError } from "../errors";
import { fallbackConfig } from "./fallback-config";

/**
 * Falhas recuperáveis que justificam trocar de provedor.
 * 401/403 e erros 4xx de validação não fazem fallback por padrão:
 * normalmente indicam credencial/configuração incorreta ou requisição inválida.
 */
export function shouldTriggerFallback(error: unknown): boolean {
  if (!isProviderError(error)) return false;
  if (error.code === "client_aborted") return false;
  if (error.code === "not_configured" || error.code === "circuit_open") return true;
  if (
    error.code === "timeout" ||
    error.code === "network" ||
    error.code === "stream_error" ||
    error.code === "empty_response"
  ) {
    return true;
  }
  if (error.code === "http") {
    if (error.status === 401 || error.status === 403) {
      return fallbackConfig.fallbackOnAuthError;
    }
    return (
      error.status === 402 ||
      error.status === 408 ||
      error.status === 425 ||
      error.status === 429 ||
      error.status === 529 ||
      (error.status !== undefined && error.status >= 500)
    );
  }
  return error.retryable;
}

export function describeFailure(error: unknown): string {
  if (!isProviderError(error)) return "unknown_error";
  if (error.status) return `http_${error.status}`;
  return error.code;
}
