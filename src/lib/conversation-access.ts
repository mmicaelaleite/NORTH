/**
 * Se a conversa (texto, voz e atalhos) pode aparecer para quem abriu a página (A1.3, A1.4, A2.4).
 * "closed" = sem sessão (mostra a entrada); "blocked" = há sessão, mas a conta não está liberada
 * agora (mostra um aviso acolhedor e a saída; o motivo detalhado é a tela da A3.7).
 */
export type ConversationAccess = "checking" | "open" | "closed" | "blocked";

/**
 * Traduz a resposta de `/api/history` em acesso à conversa.
 * Só 200 abre. 401 (sem sessão) fecha e a página mostra o caminho para entrar.
 * 403 (conta não liberada pela guarda central) bloqueia: há sessão, mas sem conversa.
 * Qualquer outra falha também fecha: na dúvida, a conversa não aparece (falha segura).
 * A tela não é a barreira — o servidor recusa de qualquer jeito —, isto só evita mostrar
 * uma caixa de conversa que não vai funcionar.
 */
export function accessFromHistoryStatus(status: number): Exclude<ConversationAccess, "checking"> {
  if (status === 200) return "open";
  if (status === 403) return "blocked";
  return "closed";
}
