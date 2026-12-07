import { createFileRoute } from "@tanstack/react-router";

import { ageRoutes } from "@/server/age-service";

/** Verificação 18+ (A3.3, classe "pública" com limite de tentativas). Lógica em `src/server/age-routes.ts`. */
export const Route = createFileRoute("/api/age-verification/challenge")({
  server: {
    handlers: {
      POST: ({ request }) => ageRoutes.challenge(request),
    },
  },
});
