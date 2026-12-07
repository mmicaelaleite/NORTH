import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { NORTH_VOICE_OPENING } from "@/lib/north-voice-persona.server";

import { createAccessGuard, type AccountState, type SessionAccount } from "./access";
import { createVoiceConfigHandler } from "./voice-config-handler";

/** A1.5 — /api/voice-config exige sessão (DEC-019; matriz do MAPA-ROTAS linha 7). */
const USER: SessionAccount = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "pessoa-b@teste.local",
  name: "pessoa-b",
  emailVerified: true,
};
const ACTIVE: AccountState = {
  displayName: "B",
  accountStatus: "active",
  ageStatus: "NOT_STARTED",
  role: "user",
};
const access = (user: SessionAccount | null, account: AccountState | null = ACTIVE) =>
  createAccessGuard({
    getUser: async () => user,
    loadAccount: async () => account,
    emailVerificationRequired: () => false,
    requireAgeVerified: false,
  });

const request = () => new Request("http://north.test/api/voice-config");

describe("A1.5 /api/voice-config", () => {
  it("visitante recebe 401 sem a frase de abertura", async () => {
    const res = await createVoiceConfigHandler({ access: access(null) })(request());
    assert.equal(res.status, 401);
    const body = (await res.json()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(body), ["error"]);
    assert.equal(res.headers.get("cache-control"), "no-store");
  });

  it("com sessão devolve a mesma abertura do módulo de persona de voz", async () => {
    const res = await createVoiceConfigHandler({ access: access(USER) })(request());
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { opening: NORTH_VOICE_OPENING });
  });

  it("A2.4: conta suspensa com sessão ainda aberta recebe 403", async () => {
    const res = await createVoiceConfigHandler({
      access: access(USER, { ...ACTIVE, accountStatus: "suspended" }),
    })(request());
    assert.equal(res.status, 403);
  });
});
