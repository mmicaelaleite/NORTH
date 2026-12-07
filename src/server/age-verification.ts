import { createHash, randomBytes } from "node:crypto";

import type { AgeStatus } from "@/server/access";

/**
 * Motor de verificação 18+ (A3.1, BL §4.2–§4.3). Separado da tela e do Better Auth.
 *
 * - Um DESAFIO (A3.2) é criado antes de existir conta; quem o abriu recebe um identificador
 *   aleatório (só ele consulta e conclui). No banco fica só o hash desse identificador.
 * - Cada método de aferição é um ADAPTADOR com a mesma interface. A evidência (documento, selfie,
 *   texto de OCR, data de nascimento…) existe SÓ em memória durante `verify` e nunca é gravada,
 *   registrada em log nem devolvida (AGENTE regra 8, DEC-022). Fica só o resultado + código de motivo.
 * - Resultado VERIFIED gera um TICKET de cadastro opaco, de uso único e curto (A3.4).
 */
export type ChallengeStatus = Extract<
  AgeStatus,
  "PENDING" | "VERIFIED" | "NOT_ELIGIBLE" | "INCONCLUSIVE" | "EXPIRED"
>;
export type AgeOutcome = Extract<AgeStatus, "VERIFIED" | "NOT_ELIGIBLE" | "INCONCLUSIVE">;

/** Transições do 18+ (as mesmas da tabela do banco e de docs/hermes-acesso/ESTADOS-DA-CONTA.md). */
export const AGE_TRANSITIONS: Readonly<Record<AgeStatus, readonly AgeStatus[]>> = {
  NOT_STARTED: ["PENDING", "VERIFIED"],
  PENDING: ["VERIFIED", "NOT_ELIGIBLE", "INCONCLUSIVE", "EXPIRED"],
  INCONCLUSIVE: ["PENDING"],
  EXPIRED: ["PENDING"],
  VERIFIED: ["EXPIRED", "REVOKED"],
  REVOKED: ["PENDING"],
  NOT_ELIGIBLE: ["PENDING"],
};

export function canTransition(from: AgeStatus, to: AgeStatus): boolean {
  return AGE_TRANSITIONS[from].includes(to);
}

/** Código de motivo: snake_case curto, nunca texto livre nem dado da evidência. */
export const REASON = /^[a-z][a-z0-9_]{0,39}$/;

export type AdapterResult = { outcome: AgeOutcome; reason: string };

export interface AgeAdapter {
  /** código do método (vai para o banco), ex.: "test", "cin_ocr_face" */
  readonly method: string;
  /** o método pode ser usado neste ambiente? */
  available(): boolean;
  /** Avalia a evidência SÓ em memória. Não grava, não registra, não devolve a evidência. */
  verify(evidence: unknown): Promise<AdapterResult>;
}

export type ChallengeRecord = {
  status: ChallengeStatus;
  method: string;
  expiresAt: Date;
  /** já foi emitido ticket para este desafio? */
  ticketIssued: boolean;
  /** A3.8: pedido de revisão (sem documento) */
  review?: ReviewState;
};

export type ReviewState = "none" | "pending" | "decided";

export interface ChallengeStore {
  create(handleHash: string, method: string, ttlSeconds: number): Promise<Date>;
  get(handleHash: string): Promise<ChallengeRecord | null>;
  /** Conclui um desafio PENDENTE e no prazo; com VERIFIED, grava o hash do ticket. */
  complete(
    handleHash: string,
    outcome: AgeOutcome,
    reason: string,
    ticketHash: string | null,
    ticketTtlSeconds: number,
  ): Promise<"done" | "not_pending" | "expired" | "not_found">;
  /** Ticket de desafio aprovado depois (revisão, A3.8) e ainda sem ticket. */
  issueTicket(handleHash: string, ticketHash: string, ticketTtlSeconds: number): Promise<boolean>;
  /** A3.8: pede revisão de um desafio INCONCLUSIVE ou NOT_ELIGIBLE (sem anexar nada). */
  requestReview(handleHash: string): Promise<"requested" | "already" | "not_found" | "not_allowed">;
}

export type AgeServiceDeps = {
  adapters: AgeAdapter[];
  store: ChallengeStore;
  /** validade do desafio (segundos) — curta */
  challengeTtlSeconds: number;
  /** validade do ticket de cadastro (segundos) — curta */
  ticketTtlSeconds: number;
  randomToken?: () => string;
};

export type AgeVerificationErrorCode =
  | "METHOD_UNAVAILABLE"
  | "CHALLENGE_NOT_FOUND"
  | "CHALLENGE_NOT_PENDING"
  | "CHALLENGE_EXPIRED"
  | "REVIEW_NOT_ALLOWED"
  | "ADAPTER_FAILED";

export class AgeVerificationError extends Error {
  readonly code: AgeVerificationErrorCode;
  constructor(code: AgeVerificationErrorCode) {
    super(code);
    this.code = code;
  }
}

/** Hash usado no banco para identificadores e tickets (o valor em si nunca é gravado). */
export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const isToken = (value: unknown): value is string =>
  typeof value === "string" && TOKEN.test(value);

export function createAgeVerificationService(deps: AgeServiceDeps) {
  const random = deps.randomToken ?? (() => randomBytes(32).toString("base64url"));
  const adapter = (method: string) =>
    deps.adapters.find((a) => a.method === method && a.available()) ?? null;

  async function find(challengeId: unknown) {
    if (!isToken(challengeId)) throw new AgeVerificationError("CHALLENGE_NOT_FOUND");
    const hash = tokenHash(challengeId);
    const record = await deps.store.get(hash);
    if (!record) throw new AgeVerificationError("CHALLENGE_NOT_FOUND");
    return { hash, record };
  }

  return {
    /** Métodos disponíveis neste ambiente. */
    methods(): string[] {
      return deps.adapters.filter((a) => a.available()).map((a) => a.method);
    },

    async start(
      method: unknown,
    ): Promise<{ challengeId: string; expiresAt: Date; method: string }> {
      const chosen = typeof method === "string" ? adapter(method) : null;
      if (!chosen) throw new AgeVerificationError("METHOD_UNAVAILABLE");
      const challengeId = random();
      const expiresAt = await deps.store.create(
        tokenHash(challengeId),
        chosen.method,
        deps.challengeTtlSeconds,
      );
      return { challengeId, expiresAt, method: chosen.method };
    },

    async complete(
      challengeId: unknown,
      evidence: unknown,
    ): Promise<{ status: ChallengeStatus; ticket?: string }> {
      const { hash, record } = await find(challengeId);
      if (record.status !== "PENDING") throw new AgeVerificationError("CHALLENGE_NOT_PENDING");
      if (record.expiresAt.getTime() <= Date.now()) {
        throw new AgeVerificationError("CHALLENGE_EXPIRED");
      }
      const chosen = adapter(record.method);
      if (!chosen) throw new AgeVerificationError("METHOD_UNAVAILABLE");

      let result: AdapterResult;
      try {
        result = await chosen.verify(evidence);
      } catch {
        // falha técnica do método: inconclusivo (nada da evidência vai para o log)
        result = { outcome: "INCONCLUSIVE", reason: "adapter_error" };
      }
      const reason = REASON.test(result.reason) ? result.reason : "unspecified";
      const ticket = result.outcome === "VERIFIED" ? random() : null;
      const done = await deps.store.complete(
        hash,
        result.outcome,
        reason,
        ticket ? tokenHash(ticket) : null,
        deps.ticketTtlSeconds,
      );
      if (done === "expired") throw new AgeVerificationError("CHALLENGE_EXPIRED");
      if (done !== "done") throw new AgeVerificationError("CHALLENGE_NOT_PENDING");
      return ticket ? { status: result.outcome, ticket } : { status: result.outcome };
    },

    /** A3.8: pedido de revisão (só para INCONCLUSIVE ou NOT_ELIGIBLE; nenhum anexo). */
    async requestReview(challengeId: unknown): Promise<{ review: ReviewState }> {
      const { hash } = await find(challengeId);
      const r = await deps.store.requestReview(hash);
      if (r === "not_found") throw new AgeVerificationError("CHALLENGE_NOT_FOUND");
      if (r === "not_allowed") throw new AgeVerificationError("REVIEW_NOT_ALLOWED");
      return { review: "pending" };
    },

    async status(
      challengeId: unknown,
    ): Promise<{ status: ChallengeStatus; expiresAt: Date; review: ReviewState; ticket?: string }> {
      const { hash, record } = await find(challengeId);
      const status: ChallengeStatus =
        record.status === "PENDING" && record.expiresAt.getTime() <= Date.now()
          ? "EXPIRED"
          : record.status;
      if (status === "VERIFIED" && !record.ticketIssued) {
        // aprovado na revisão (A3.8): o ticket sai uma única vez, para quem tem o identificador
        const ticket = random();
        if (await deps.store.issueTicket(hash, tokenHash(ticket), deps.ticketTtlSeconds)) {
          return { status, expiresAt: record.expiresAt, review: record.review ?? "none", ticket };
        }
      }
      return { status, expiresAt: record.expiresAt, review: record.review ?? "none" };
    },
  };
}

export type AgeVerificationService = ReturnType<typeof createAgeVerificationService>;

/**
 * Adaptador de TESTE (A3.1): só funciona fora de produção (NORTH_ENV=local, DEC-015 — a variável
 * explícita; ausente = produção). Recebe `{ testOutcome: "VERIFIED" | "NOT_ELIGIBLE" | "INCONCLUSIVE" }`.
 * Qualquer outro campo da evidência (ex.: valor-sentinela da A3.10) é ignorado e descartado.
 */
export function createTestAdapter(isProduction: () => boolean): AgeAdapter {
  return {
    method: "test",
    available: () => !isProduction(),
    async verify(evidence) {
      if (isProduction()) throw new Error("adaptador de teste recusado em produção");
      const outcome = (evidence as { testOutcome?: unknown } | null)?.testOutcome;
      if (outcome === "VERIFIED" || outcome === "NOT_ELIGIBLE" || outcome === "INCONCLUSIVE") {
        return { outcome, reason: `test_${outcome.toLowerCase()}` };
      }
      return { outcome: "INCONCLUSIVE", reason: "test_invalid_evidence" };
    },
  };
}
