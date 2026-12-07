import { accountSuspendedMessage } from "@/lib/login-block-messages";

/**
 * Telas de estado da conta (A3.7): o que a pessoa logada vê quando a conversa não abre.
 * A resposta vem de GET /api/account/me (A2.9) — só da própria conta, sem motivo interno.
 * O servidor continua sendo a barreira; aqui só se escolhe a frase e o próximo passo.
 */
export type AccountMe = {
  name: string | null;
  email: string;
  emailVerified: boolean;
  accountStatus: "active" | "pending_email" | "locked" | "suspended" | "deletion_requested";
  ageStatus:
    | "NOT_STARTED"
    | "PENDING"
    | "VERIFIED"
    | "NOT_ELIGIBLE"
    | "INCONCLUSIVE"
    | "EXPIRED"
    | "REVOKED";
  suspendedUntil?: string;
};

/** Próximo passo que a tela oferece além de "Sair". */
export type AccountAction = "resend_email" | null;

export type AccountView = { title: string; text: string; action: AccountAction };

export const GENERIC_BLOCKED: AccountView = {
  title: "A conversa está fechada agora.",
  text: "Sua conta não está liberada para conversar neste momento. Se precisar, fale com o nosso suporte.",
  action: null,
};

/** Estado da conta → título, texto e ação. Desconhecido = aviso genérico (falha segura). */
export function accountView(me: AccountMe | null): AccountView {
  if (!me) return GENERIC_BLOCKED;
  const hi = me.name ? `${me.name}, ` : "";
  switch (me.accountStatus) {
    case "pending_email":
      return {
        title: "Falta confirmar o seu e-mail.",
        text: `${hi}mandei um link para ${me.email}. Abra a mensagem (vale olhar o spam) e a conversa se abre.`,
        action: "resend_email",
      };
    case "suspended":
      return {
        title: "Sua conta está pausada.",
        text: accountSuspendedMessage(me.suspendedUntil),
        action: null,
      };
    case "locked":
      return {
        title: "Sua conta está bloqueada.",
        text: "Por enquanto, a conversa não está disponível para esta conta. Se achar que houve um engano, fale com o nosso suporte.",
        action: null,
      };
    case "deletion_requested":
      return {
        title: "Exclusão em andamento.",
        text: "Você pediu para excluir a sua conta. Enquanto o pedido estiver em andamento, a conversa fica fechada.",
        action: null,
      };
    case "active":
      break;
    default:
      return GENERIC_BLOCKED;
  }
  switch (me.ageStatus) {
    case "VERIFIED":
      return GENERIC_BLOCKED;
    case "PENDING":
      return {
        title: "Sua confirmação de idade está em análise.",
        text: "Assim que tiver uma resposta, a conversa se abre por aqui. Não precisa fazer nada agora.",
        action: null,
      };
    case "NOT_ELIGIBLE":
      return {
        title: "A North é só para maiores de 18.",
        text: "Por enquanto, a North não está disponível para você. Se achar que houve um engano, fale com o nosso suporte.",
        action: null,
      };
    default:
      return {
        title: "Preciso confirmar a sua idade de novo.",
        text: "A confirmação de 18+ desta conta não vale mais. Em breve você vai poder refazer por aqui; se precisar antes, fale com o nosso suporte.",
        action: null,
      };
  }
}
