import type { ProviderName } from "./types";

export type ProviderErrorCode =
  | "not_configured"
  | "timeout"
  | "network"
  | "http"
  | "stream_error"
  | "empty_response"
  | "circuit_open"
  | "client_aborted";

export class ProviderError extends Error {
  readonly provider: ProviderName;
  readonly code: ProviderErrorCode;
  readonly status?: number;
  readonly retryable: boolean;
  readonly detail?: string;

  constructor(options: {
    provider: ProviderName;
    code: ProviderErrorCode;
    message: string;
    retryable: boolean;
    status?: number;
    detail?: string;
  }) {
    super(options.message);
    this.name = "ProviderError";
    this.provider = options.provider;
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable;
    this.detail = options.detail;
  }
}

export function isProviderError(error: unknown): error is ProviderError {
  return error instanceof ProviderError;
}

export function publicProviderErrorMessage(): string {
  return "Não consegui me conectar às minhas inteligências agora. Tenta novamente em instantes?";
}
