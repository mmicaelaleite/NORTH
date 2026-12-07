import { getIP } from "better-auth/api";

import { cinFaceAdapter } from "@/server/age-cin/runtime";
import { createAgeRoutes, withTicketCookie } from "@/server/age-routes";
import { pgChallengeStore } from "@/server/age-store";
import { createAgeVerificationService, createTestAdapter } from "@/server/age-verification";
import { auth } from "@/server/auth";
import { getPool } from "@/server/db";
import { isProduction } from "@/server/env";
import { readLimit } from "@/server/device-guard";

/**
 * Ligação real do motor 18+ (A3.1–A3.4): adaptadores disponíveis, banco e limites.
 * Métodos: "test" (só NORTH_ENV=local) e "cin_ocr_face" (DEC-022, A3.6: OCR da CIN + rosto; hoje
 * também só no local e só com os modelos em data/models).
 */
const TICKET_TTL_SECONDS = readLimit(process.env.AGE_TICKET_TTL_SECONDS, 600);

export const ageService = createAgeVerificationService({
  adapters: [createTestAdapter(() => isProduction()), cinFaceAdapter],
  store: pgChallengeStore,
  challengeTtlSeconds: readLimit(process.env.AGE_CHALLENGE_TTL_SECONDS, 900),
  ticketTtlSeconds: TICKET_TTL_SECONDS,
});

export const ageRoutes = createAgeRoutes({
  service: ageService,
  rateHit: async (key, windowSeconds, max) => {
    const { rows } = await getPool().query<{ ok: boolean }>(
      "select north_rate_hit($1, $2, $3) as ok",
      [key, windowSeconds, max],
    );
    return rows[0].ok;
  },
  getIp: (request) => getIP(request, auth.options),
  secret: process.env.BETTER_AUTH_SECRET?.trim() || "north-sem-segredo",
  limits: {
    challenge: { windowSeconds: 600, max: readLimit(process.env.AGE_RATE_CHALLENGE, 30) },
    complete: { windowSeconds: 600, max: readLimit(process.env.AGE_RATE_COMPLETE, 30) },
    status: { windowSeconds: 600, max: readLimit(process.env.AGE_RATE_STATUS, 120) },
    review: { windowSeconds: 600, max: readLimit(process.env.AGE_RATE_REVIEW, 10) },
  },
  maxBodyBytes: 10 * 1024 * 1024,
  deliverTicket: withTicketCookie(TICKET_TTL_SECONDS, isProduction()),
});
