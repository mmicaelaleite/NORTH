import { createFileRoute } from "@tanstack/react-router";

import { requireAccess } from "@/server/require-access";
import { createVoiceConfigHandler } from "@/server/voice-config-handler";

/**
 * Configuração da chamada de voz para o navegador (só com sessão, DEC-019).
 * A lógica fica em `src/server/voice-config-handler.ts`; a abertura vem do módulo de persona de voz.
 */
const handleVoiceConfig = createVoiceConfigHandler({ access: (request) => requireAccess(request) });

export const Route = createFileRoute("/api/voice-config")({
  server: {
    handlers: {
      GET: ({ request }) => handleVoiceConfig(request),
    },
  },
});
