/** Se a conversa (texto, voz e atalhos) pode aparecer para quem abriu a página (A1.3, A1.4). */
export type ConversationAccess = "checking" | "open" | "closed";

/**
 * Traduz a resposta de `/api/history` em acesso à conversa.
 * Só 200 abre. 401 (sem sessão) fecha e a página mostra o caminho para entrar.
 * Qualquer outra falha também fecha: na dúvida, a conversa não aparece (falha segura).
 * A tela não é a barreira — o servidor recusa de qualquer jeito —, isto só evita mostrar
 * uma caixa de conversa que não vai funcionar.
 */
export function accessFromHistoryStatus(status: number): Exclude<ConversationAccess, "checking"> {
  return status === 200 ? "open" : "closed";
}
