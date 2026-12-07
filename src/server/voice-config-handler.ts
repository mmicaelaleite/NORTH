import type { SessionUser } from "@/server/chat-handler";
import { signInRequired } from "@/server/access";
import { NORTH_VOICE_OPENING } from "@/lib/north-voice-persona.server";

/**
 * Lógica do GET /api/voice-config (A1.5, DEC-019): só para sessão válida; visitante recebe 401.
 * A abertura continua vindo do módulo editável de persona de voz (fonte única das instruções de fala).
 */
export type VoiceConfigDeps = {
  getUser: (request: Request) => Promise<SessionUser | null>;
};

export function createVoiceConfigHandler(deps: VoiceConfigDeps) {
  return async function handleVoiceConfig(request: Request): Promise<Response> {
    const user = await deps.getUser(request);
    if (!user) return signInRequired();
    return Response.json(
      { opening: NORTH_VOICE_OPENING },
      { headers: { "cache-control": "no-store" } },
    );
  };
}
