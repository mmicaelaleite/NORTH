import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { NORTH_VOICE_OPENING } from "@/lib/north-voice-persona.server";

import type { SessionUser } from "./chat-handler";
import { createVoiceConfigHandler } from "./voice-config-handler";

/** A1.5 — /api/voice-config exige sessão (DEC-019; matriz do MAPA-ROTAS linha 7). */
const USER: SessionUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "pessoa-b@teste.local",
  name: "pessoa-b",
};

const request = () => new Request("http://north.test/api/voice-config");

describe("A1.5 /api/voice-config", () => {
  it("visitante recebe 401 sem a frase de abertura", async () => {
    const res = await createVoiceConfigHandler({ getUser: async () => null })(request());
    assert.equal(res.status, 401);
    const body = (await res.json()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(body), ["error"]);
    assert.equal(res.headers.get("cache-control"), "no-store");
  });

  it("com sessão devolve a mesma abertura do módulo de persona de voz", async () => {
    const res = await createVoiceConfigHandler({ getUser: async () => USER })(request());
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { opening: NORTH_VOICE_OPENING });
  });
});
