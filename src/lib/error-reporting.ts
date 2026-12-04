/**
 * Registro de erros da interface. Hoje: console do navegador.
 * Ponto único para ligar, no futuro, um serviço de monitoramento (ex.: Sentry gratuito)
 * — sem mandar conteúdo de conversa, só a mensagem técnica e a rota.
 */
export function reportError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const message =
    error instanceof Response
      ? `Response ${error.status}${error.url ? ` at ${error.url}` : ""}`
      : error instanceof Error
        ? error.message
        : String(error);
  console.error("[north] erro não tratado na interface:", message, {
    route: window.location.pathname,
    ...context,
  });
}
