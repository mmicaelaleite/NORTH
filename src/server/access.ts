/**
 * Respostas de acesso negado das rotas privadas (classe "privada" do MAPA-ROTAS, DEC-019).
 * Curtas, acolhedoras, sem motivo técnico e sem dado de usuário (AGENTE regra 11).
 * A guarda central da A2.4 vai reaproveitar estas respostas.
 */
export const SIGN_IN_REQUIRED = "Para conversar com a North, entre na sua conta.";

/** 401: não há sessão válida. */
export function signInRequired(): Response {
  return new Response(JSON.stringify({ error: SIGN_IN_REQUIRED }), {
    status: 401,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
