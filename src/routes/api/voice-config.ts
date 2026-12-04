import { createFileRoute } from "@tanstack/react-router";

import { NORTH_VOICE_OPENING } from "@/lib/north-voice-persona.server";

/**
 * Configuração da chamada de voz para o navegador.
 * A abertura vem do módulo editável de persona de voz (fonte única das instruções de fala).
 */
export const Route = createFileRoute("/api/voice-config")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { opening: NORTH_VOICE_OPENING },
          { headers: { "cache-control": "no-store" } },
        ),
    },
  },
});
