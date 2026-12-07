import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { breathAt, CYCLES, EXHALE_MS, INHALE_MS, TOTAL_MS } from "./breathing";

describe("pausa de respiração de 1 minuto", () => {
  it("dura exatamente 1 minuto, com expiração mais longa e sem prender o ar", () => {
    assert.equal(TOTAL_MS, 60_000);
    assert.ok(EXHALE_MS > INHALE_MS);
    assert.equal(CYCLES * (INHALE_MS + EXHALE_MS), TOTAL_MS);
  });

  it("alterna inspirar e soltar, ciclo a ciclo", () => {
    assert.equal(breathAt(0).phase, "inhale");
    assert.equal(breathAt(3999).phase, "inhale");
    assert.equal(breathAt(4000).phase, "exhale");
    assert.equal(breathAt(9999).phase, "exhale");
    assert.deepEqual([breathAt(10_000).phase, breathAt(10_000).cycle], ["inhale", 2]);
    assert.equal(breathAt(2000).phaseProgress, 0.5);
  });

  it("conta os segundos que faltam e termina em 'done'", () => {
    assert.equal(breathAt(0).secondsLeft, 60);
    assert.equal(breathAt(59_001).secondsLeft, 1);
    const end = breathAt(TOTAL_MS + 500);
    assert.deepEqual([end.phase, end.progress, end.secondsLeft], ["done", 1, 0]);
    assert.equal(breathAt(-50).phase, "inhale");
  });
});
