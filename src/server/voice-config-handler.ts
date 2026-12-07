import type { AccessResult } from "@/server/access";
import { NORTH_VOICE_OPENING } from "@/lib/north-voice-persona.server";

/**
 * Lógica do GET /api/voice-config (A1.5, DEC-019): rota privada pela guarda central (A2.4);
 * visitante recebe 401, conta não liberada 403.
 * A abertura continua vindo do módulo editável de persona de voz (fonte única das instruções de fala).
 */
export type VoiceConfigDeps = {
  access: (request: Request) => Promise<AccessResult>;
};

export function createVoiceConfigHandler(deps: VoiceConfigDeps) {
  return async function handleVoiceConfig(request: Request): Promise<Response> {
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    return Response.json(
      { opening: NORTH_VOICE_OPENING },
      { headers: { "cache-control": "no-store" } },
    );
  };
}
