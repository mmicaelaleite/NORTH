import { createFileRoute } from "@tanstack/react-router";

import { googleEnabled } from "@/server/auth";

/** Diz à tela de login quais formas de entrar estão ativas neste ambiente (sem expor segredos). */
export const Route = createFileRoute("/api/auth-options")({
  server: {
    handlers: {
      GET: () =>
        new Response(JSON.stringify({ google: googleEnabled }), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          },
        }),
    },
  },
});
