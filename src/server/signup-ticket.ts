import { TICKET_COOKIE } from "@/server/age-routes";
import { isToken, tokenHash } from "@/server/age-verification";

/**
 * A3.5 — o cadastro exige ticket 18+ (BL §4.3, §6.3). Usado pelos ganchos `user.create` do
 * Better Auth, que valem para TODOS os caminhos de cadastro (e-mail e Google, A3.11).
 *
 * - O ticket vem SÓ do cookie HttpOnly emitido pela verificação (A3.4). Campos do corpo como
 *   `adult_verified`, `ageStatus` ou data de nascimento são ignorados: o servidor nunca os lê.
 * - `before`: consome o ticket (uso único) antes de a conta existir; sem ticket válido, recusa.
 * - `after`: liga o ticket à conta nova e marca o 18+ como VERIFIED. Falha aqui deixa a conta
 *   em NOT_STARTED, e a guarda recusa (falha fechada).
 */
export type TicketConsumeResult = "ok" | "used" | "expired" | "not_found";

export type SignupTicketDeps = {
  consume: (ticketHash: string) => Promise<TicketConsumeResult>;
  bind: (ticketHash: string, userId: string) => Promise<boolean>;
  onBindFailed?: (userId: string) => void;
};

export class SignupTicketError extends Error {
  readonly code: "AGE_VERIFICATION_REQUIRED" | "AGE_VERIFICATION_EXPIRED";
  constructor(code: SignupTicketError["code"]) {
    super(code);
    this.code = code;
  }
}

export const SIGNUP_TICKET_MESSAGES: Record<SignupTicketError["code"], string> = {
  AGE_VERIFICATION_REQUIRED:
    "Antes de criar a conta, precisamos confirmar que você tem 18 anos ou mais.",
  AGE_VERIFICATION_EXPIRED:
    "A confirmação de maioridade expirou ou já foi usada. Vamos fazer de novo? Leva só um instante.",
};

type HookContext = { headers?: Headers | null; request?: Request | null } | null | undefined;

/** Lê o ticket do cookie da requisição (nunca do corpo). */
export function ticketFromContext(context: HookContext): string | null {
  const header = context?.headers?.get("cookie") ?? context?.request?.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === TICKET_COOKIE) {
      const value = v.join("=");
      return isToken(value) ? value : null;
    }
  }
  return null;
}

export function createSignupTicketGate(deps: SignupTicketDeps) {
  return {
    /** Antes de criar a conta. Lança SignupTicketError se não houver ticket válido. */
    async before(context: HookContext): Promise<void> {
      const ticket = ticketFromContext(context);
      if (!ticket) throw new SignupTicketError("AGE_VERIFICATION_REQUIRED");
      const result = await deps.consume(tokenHash(ticket));
      if (result !== "ok") throw new SignupTicketError("AGE_VERIFICATION_EXPIRED");
    },

    /** Depois de criada: liga o ticket e marca VERIFIED. Nunca lança (falha fechada). */
    async after(userId: string, context: HookContext): Promise<boolean> {
      const ticket = ticketFromContext(context);
      let ok = false;
      try {
        ok = ticket ? await deps.bind(tokenHash(ticket), userId) : false;
      } catch {
        ok = false;
      }
      if (!ok) deps.onBindFailed?.(userId);
      return ok;
    },
  };
}
