import { createFileRoute } from "@tanstack/react-router";

import { ageService } from "@/server/age-service";
import { googleEnabled } from "@/server/auth";

/**
 * Diz à tela de login quais formas de entrar estão ativas neste ambiente (sem expor segredos) e,
 * desde a A3.7, quais métodos de verificação 18+ existem (`ageMethods`; "test" só no local).
 */
export const Route = createFileRoute("/api/auth-options")({
  server: {
    handlers: {
      GET: () =>
        new Response(JSON.stringify({ google: googleEnabled, ageMethods: ageService.methods() }), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          },
        }),
    },
  },
});
