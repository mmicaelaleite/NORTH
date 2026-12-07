import type { AgeOutcome, ChallengeRecord, ChallengeStore } from "@/server/age-verification";
import { getPool } from "@/server/db";

/**
 * Armazenamento dos desafios 18+ no Postgres (A3.2/A3.4): só pelas funções security definer
 * (o app não lê a tabela). Nenhum dado pessoal passa por aqui — só hashes, estado, método e motivo.
 */
export const pgChallengeStore: ChallengeStore = {
  async create(handleHash, method, ttlSeconds) {
    const { rows } = await getPool().query<{ e: Date }>(
      "select north_age_challenge_create($1, $2, $3) as e",
      [handleHash, method, ttlSeconds],
    );
    return rows[0].e;
  },
  async get(handleHash) {
    const { rows } = await getPool().query<{
      status: ChallengeRecord["status"];
      method: string;
      expires_at: Date;
      ticket_issued: boolean;
      review: "none" | "pending" | "decided";
    }>("select * from north_age_challenge_get($1)", [handleHash]);
    const r = rows[0];
    return r
      ? {
          status: r.status,
          method: r.method,
          expiresAt: r.expires_at,
          ticketIssued: r.ticket_issued,
          review: r.review,
        }
      : null;
  },
  async complete(handleHash, outcome: AgeOutcome, reason, ticketHash, ticketTtlSeconds) {
    const { rows } = await getPool().query<{ r: "done" | "not_pending" | "expired" | "not_found" }>(
      "select north_age_challenge_complete($1, $2, $3, $4, $5) as r",
      [handleHash, outcome, reason, ticketHash, ticketTtlSeconds],
    );
    return rows[0].r;
  },
  async issueTicket(handleHash, ticketHash, ticketTtlSeconds) {
    const { rows } = await getPool().query<{ ok: boolean }>(
      "select north_age_ticket_issue($1, $2, $3) as ok",
      [handleHash, ticketHash, ticketTtlSeconds],
    );
    return rows[0].ok;
  },
  async requestReview(handleHash) {
    const { rows } = await getPool().query<{
      r: "requested" | "already" | "not_found" | "not_allowed";
    }>("select north_age_review_request($1) as r", [handleHash]);
    return rows[0].r;
  },
};
