import { createFileRoute } from "@tanstack/react-router";

import { ageRoutes } from "@/server/age-service";

/** Pedido de revisão do 18+ (A3.8, classe "pública" com limite). Lógica em `src/server/age-routes.ts`. */
export const Route = createFileRoute("/api/age-verification/review")({
  server: {
    handlers: {
      POST: ({ request }) => ageRoutes.review(request),
    },
  },
});
