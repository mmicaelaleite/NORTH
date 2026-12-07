import { createFileRoute } from "@tanstack/react-router";

import { sessionUser } from "@/server/auth";
import { createVoiceConfigHandler } from "@/server/voice-config-handler";

/**
 * Configuração da chamada de voz para o navegador (só com sessão, DEC-019).
 * A lógica fica em `src/server/voice-config-handler.ts`; a abertura vem do módulo de persona de voz.
 */
const handleVoiceConfig = createVoiceConfigHandler({ getUser: sessionUser });

export const Route = createFileRoute("/api/voice-config")({
  server: {
    handlers: {
      GET: ({ request }) => handleVoiceConfig(request),
    },
  },
});
