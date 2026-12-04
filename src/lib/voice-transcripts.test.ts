import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { collectVoiceFragment, voiceTurnText, type VoiceTurn } from "./voice-transcripts";

describe("continuous voice conversation", () => {
  it("keeps the person's speech and North's answer in separate turns", () => {
    let turns: VoiceTurn[] = [];
    turns = collectVoiceFragment(turns, "user", { text: "Meu dia foi bom.", start: 0, end: 1000 }, "user-1");
    turns = collectVoiceFragment(turns, "north", { text: "Que bom!", start: 1500, end: 2000 }, "north-1");
    assert.deepEqual(turns.map(t => [t.role, voiceTurnText(t)]), [["user", "Meu dia foi bom."], ["north", "Que bom!"]]);
  });
  it("does not duplicate a replayed fragment, and accepts corrections", () => {
    const original = collectVoiceFragment([], "user", { text: "Oi", start: 0, end: 100 }, "1");
    const replay = collectVoiceFragment(original, "user", { text: "Oi", start: 0, end: 100 }, "2");
    assert.equal(replay.length, 1);
    assert.equal(voiceTurnText(replay[0]), "Oi");
    const corrected = collectVoiceFragment(replay, "user", { text: "Oie", start: 0, end: 100 }, "3");
    assert.equal(voiceTurnText(corrected[0]), "Oie");
  });
  it("places late fragments in the original user turn, not in North's answer", () => {
    let turns = collectVoiceFragment([], "user", { text: "Estou", start: 0, end: 500 }, "u");
    turns = collectVoiceFragment(turns, "north", { text: "Conta pra mim.", start: 2000, end: 2500 }, "n");
    turns = collectVoiceFragment(turns, "user", { text: " bem.", start: 500, end: 1000 }, "late");
    assert.equal(turns.length, 2);
    assert.equal(voiceTurnText(turns[0]), "Estou bem.");
    assert.equal(voiceTurnText(turns[1]), "Conta pra mim.");
  });
  it("keeps separate utterances by the same speaker after a pause", () => {
    let turns = collectVoiceFragment([], "user", { text: "Sim.", start: 0, end: 200 }, "first");
    turns = collectVoiceFragment(turns, "user", { text: "Sim.", start: 4000, end: 4200 }, "second");
    assert.deepEqual(turns.map(t => t.id), ["first", "second"]);
  });
});