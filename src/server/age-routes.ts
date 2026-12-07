import { createHmac } from "node:crypto";

import { AgeVerificationError, type AgeVerificationService } from "@/server/age-verification";

/**
 * Rotas da verificação 18+ (A3.3), classe "pública com limite de tentativas" (MAPA-ROTAS).
 * Existem ANTES da conta. Nunca devolvem a evidência nem a gravam; respostas curtas, sem detalhe técnico.
 *
 *   POST /api/age-verification/challenge  { method }                → 201 { challengeId, expiresAt, method }
 *   POST /api/age-verification/complete   { challengeId, evidence } → 200 { status }
 *   POST /api/age-verification/status     { challengeId }           → 200 { status, expiresAt, review }
 *   POST /api/age-verification/review     { challengeId }           → 200 { review: "pending" } (A3.8)
 *
 * `status` é POST (e não GET, como sugeria o plano) para o identificador — que funciona como
 * senha do desafio — não ir parar em endereço, histórico do navegador ou log de proxy.
 */
/** Cookie do ticket de cadastro (A3.4): HttpOnly (o JavaScript da página não lê), só vai para /api/auth. */
export const TICKET_COOKIE = "north_age_ticket";

export function ticketCookie(ticket: string, ttlSeconds: number, secure: boolean): string {
  return [
    `${TICKET_COOKIE}=${ticket}`,
    "Path=/api/auth",
    `Max-Age=${ttlSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function withTicketCookie(ttlSeconds: number, secure: boolean) {
  return (response: Response, ticket: string): Response => {
    const headers = new Headers(response.headers);
    headers.append("set-cookie", ticketCookie(ticket, ttlSeconds, secure));
    return new Response(response.body, { status: response.status, headers });
  };
}

export type RateLimiter = (key: string, windowSeconds: number, max: number) => Promise<boolean>;

export type AgeRoutesDeps = {
  service: AgeVerificationService;
  rateHit: RateLimiter;
  getIp: (request: Request) => string | null;
  secret: string;
  limits: Record<
    "challenge" | "complete" | "status" | "review",
    { windowSeconds: number; max: number }
  >;
  /** A3.4: chamado quando sai um ticket, para entregá-lo (cookie). */
  deliverTicket?: (response: Response, ticket: string) => Response;
  /** tamanho máximo do corpo (a evidência real, A3.6, inclui imagens) */
  maxBodyBytes: number;
};

const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: HEADERS });

const ERRORS: Record<AgeVerificationError["code"], { status: number; message: string }> = {
  METHOD_UNAVAILABLE: {
    status: 400,
    message: "Essa forma de verificação não está disponível agora.",
  },
  CHALLENGE_NOT_FOUND: {
    status: 404,
    message: "Não encontramos essa verificação. Vamos começar de novo?",
  },
  CHALLENGE_NOT_PENDING: { status: 409, message: "Essa verificação já foi concluída." },
  CHALLENGE_EXPIRED: { status: 410, message: "Essa verificação expirou. Vamos começar de novo?" },
  REVIEW_NOT_ALLOWED: { status: 409, message: "Essa verificação não precisa de revisão." },
  ADAPTER_FAILED: {
    status: 503,
    message: "Não consegui concluir a verificação agora. Tenta de novo?",
  },
};

export function createAgeRoutes(deps: AgeRoutesDeps) {
  const key = (action: string, request: Request) =>
    createHmac("sha256", deps.secret)
      .update(`age:${action}:${deps.getIp(request) ?? "sem-ip"}`)
      .digest("hex");

  async function guard(action: keyof AgeRoutesDeps["limits"], request: Request) {
    const { windowSeconds, max } = deps.limits[action];
    if (await deps.rateHit(key(action, request), windowSeconds, max)) return null;
    return reply(
      {
        code: "TOO_MANY_ATTEMPTS",
        error: "Muitas tentativas em pouco tempo. Espera um pouco e tenta de novo.",
      },
      429,
    );
  }

  async function body(request: Request): Promise<Record<string, unknown> | null> {
    const size = Number(request.headers.get("content-length") ?? "0");
    if (size > deps.maxBodyBytes) return null;
    const text = await request.text().catch(() => "");
    if (text.length > deps.maxBodyBytes) return null;
    try {
      const parsed = JSON.parse(text) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }

  const invalid = () =>
    reply({ code: "INVALID_REQUEST", error: "Não consegui entender o pedido." }, 400);
  const failure = (error: unknown) => {
    if (error instanceof AgeVerificationError) {
      const e = ERRORS[error.code];
      return reply({ code: error.code, error: e.message }, e.status);
    }
    console.error("[north-age] falha inesperada na verificação (sem detalhes da evidência)");
    return reply({ code: "UNAVAILABLE", error: ERRORS.ADAPTER_FAILED.message }, 503);
  };

  return {
    async challenge(request: Request): Promise<Response> {
      const limited = await guard("challenge", request);
      if (limited) return limited;
      const b = await body(request);
      if (!b) return invalid();
      try {
        const c = await deps.service.start(b.method);
        return reply(
          { challengeId: c.challengeId, expiresAt: c.expiresAt.toISOString(), method: c.method },
          201,
        );
      } catch (error) {
        return failure(error);
      }
    },

    async complete(request: Request): Promise<Response> {
      const limited = await guard("complete", request);
      if (limited) return limited;
      const b = await body(request);
      if (!b) return invalid();
      try {
        const r = await deps.service.complete(b.challengeId, b.evidence);
        const res = reply({
          status: r.status,
          ticketIssued: Boolean(r.ticket && deps.deliverTicket),
        });
        return r.ticket && deps.deliverTicket ? deps.deliverTicket(res, r.ticket) : res;
      } catch (error) {
        return failure(error);
      }
    },

    async status(request: Request): Promise<Response> {
      const limited = await guard("status", request);
      if (limited) return limited;
      const b = await body(request);
      if (!b) return invalid();
      try {
        const r = await deps.service.status(b.challengeId);
        const res = reply({
          status: r.status,
          expiresAt: r.expiresAt.toISOString(),
          review: r.review,
          ticketIssued: Boolean(r.ticket && deps.deliverTicket),
        });
        return r.ticket && deps.deliverTicket ? deps.deliverTicket(res, r.ticket) : res;
      } catch (error) {
        return failure(error);
      }
    },

    /** A3.8: pedido de revisão, sem anexar documento. */
    async review(request: Request): Promise<Response> {
      const limited = await guard("review", request);
      if (limited) return limited;
      const b = await body(request);
      if (!b) return invalid();
      try {
        return reply(await deps.service.requestReview(b.challengeId));
      } catch (error) {
        return failure(error);
      }
    },
  };
}

export type AgeRoutes = ReturnType<typeof createAgeRoutes>;
