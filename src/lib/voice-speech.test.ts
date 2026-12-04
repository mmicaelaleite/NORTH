import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { spokenText } from "./voice-speech";
import {
  NORTH_VOICE_CONDUCT,
  NORTH_VOICE_OPENING,
  NORTH_VOICE_REPLY_CONTEXT,
} from "./north-voice-persona.server";
import { NORTH_SYSTEM_PROMPT } from "./north-persona.server";

describe("spoken text", () => {
  it("says emergency numbers digit by digit", () => {
    assert.equal(
      spokenText("Liga pro CVV no 188 agora. Em risco imediato, SAMU 192."),
      "Liga pro CVV no 1 8 8 agora. Em risco imediato, SAMU 1 9 2.",
    );
  });

  it("keeps other numbers as they are", () => {
    assert.equal(spokenText("Faz 1880 dias e 18 meses."), "Faz 1880 dias e 18 meses.");
  });

  it("removes markdown, bullets and emojis instead of reading them aloud", () => {
    assert.equal(
      spokenText("## Título\n- **Primeiro** ponto 😊\n- _segundo_ ponto"),
      "Título. Primeiro ponto. segundo ponto",
    );
  });

  it("reads the CVV chat address and drops other links", () => {
    assert.equal(
      spokenText("Tem o chat em cvv.org.br, veja https://exemplo.com/x agora."),
      "Tem o chat em cvv ponto org ponto br, veja agora.",
    );
  });
});

describe("voice reply context", () => {
  it("brings the full voice conduct, including crisis with CVV 188 and SAMU 192", () => {
    assert.ok(NORTH_VOICE_REPLY_CONTEXT.includes(NORTH_VOICE_CONDUCT));
    assert.match(NORTH_VOICE_CONDUCT, /CVV \(ligar 188/);
    assert.match(NORTH_VOICE_CONDUCT, /SAMU \(192\)/);
  });

  it("does not ask to repeat the opening that the browser already said", () => {
    assert.ok(NORTH_VOICE_REPLY_CONTEXT.includes(NORTH_VOICE_OPENING));
    assert.match(NORTH_VOICE_REPLY_CONTEXT, /não repita saudação/);
    assert.doesNotMatch(NORTH_VOICE_REPLY_CONTEXT, /ao vivo/);
  });

  it("text persona also points to CVV 188 and SAMU 192", () => {
    assert.match(NORTH_SYSTEM_PROMPT, /CVV pelo telefone 188/);
    assert.match(NORTH_SYSTEM_PROMPT, /SAMU pelo 192/);
  });
});
