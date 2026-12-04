import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  NORTH_VOICE_OPENING,
  NORTH_VOICE_OPENING_INSTRUCTIONS,
  NORTH_VOICE_PROMPT,
  NORTH_VOICE_REPLY_CONTEXT,
} from "./north-voice-persona.server";

describe("voice conversation rules", () => {
  it("keeps the exact opening in the master prompt", () => {
    assert.equal(NORTH_VOICE_OPENING, "Oie, tudo bem? Como estão as coisas?");
    assert.ok(NORTH_VOICE_PROMPT.includes(NORTH_VOICE_OPENING_INSTRUCTIONS));
    assert.ok(new TextEncoder().encode(NORTH_VOICE_OPENING_INSTRUCTIONS).length <= 480);
  });

  it("exposes the spoken-reply context used by /api/chat for voice turns", () => {
    assert.ok(NORTH_VOICE_REPLY_CONTEXT.trim().length > 0);
  });
});
