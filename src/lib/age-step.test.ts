import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  AGE_STEP_TEXT,
  CAN_REVIEW,
  CAN_START,
  stepFromError,
  stepFromReviewStatus,
  stepFromSignUpError,
  stepFromStatus,
} from "./age-step";

describe("A3.7 telas do 18+", () => {
  it("cada estado do servidor tem a sua tela", () => {
    assert.equal(stepFromStatus("VERIFIED"), "verified");
    assert.equal(stepFromStatus("NOT_ELIGIBLE"), "not_eligible");
    assert.equal(stepFromStatus("INCONCLUSIVE"), "inconclusive");
    assert.equal(stepFromStatus("EXPIRED"), "expired");
    assert.equal(stepFromStatus("PENDING"), "pending");
    assert.equal(stepFromStatus("QUALQUER"), "unavailable");
  });

  it("erros e recusas do cadastro levam à tela certa", () => {
    assert.equal(stepFromError(410, "CHALLENGE_EXPIRED"), "expired");
    assert.equal(stepFromError(404, "CHALLENGE_NOT_FOUND"), "expired");
    assert.equal(stepFromError(429, "TOO_MANY_ATTEMPTS"), "unavailable");
    assert.equal(stepFromSignUpError("AGE_VERIFICATION_REQUIRED"), "start");
    assert.equal(stepFromSignUpError("AGE_VERIFICATION_EXPIRED"), "expired");
    assert.equal(stepFromSignUpError("USER_ALREADY_EXISTS"), null);
  });

  it("não elegível não oferece nova tentativa imediata; os outros oferecem", () => {
    assert.equal(CAN_START.has("not_eligible"), false);
    assert.equal(CAN_START.has("verified"), false);
    for (const s of ["start", "inconclusive", "expired", "unavailable"] as const)
      assert.ok(CAN_START.has(s));
  });

  it("textos sem culpa e sem detalhe técnico", () => {
    const proibidas =
      /\b(erro|error|ocr|biometria|ticket|token|status|http|reprovad|menor de idade|culpa)\b/i;
    for (const [step, text] of Object.entries(AGE_STEP_TEXT)) {
      assert.ok(!proibidas.test(text), `${step}: ${text}`);
      assert.ok(text.length > 10);
    }
  });
});

describe("A3.8 revisão na tela", () => {
  it("só inconclusivo e não elegível oferecem revisão", () => {
    assert.deepEqual([...CAN_REVIEW].sort(), ["inconclusive", "not_eligible"]);
  });
  it("revisão pendente mostra 'em andamento'; decidida mostra o resultado", () => {
    assert.equal(stepFromReviewStatus("INCONCLUSIVE", "pending"), "pending");
    assert.equal(stepFromReviewStatus("VERIFIED", "decided"), "verified");
    assert.equal(stepFromReviewStatus("NOT_ELIGIBLE", "decided"), "not_eligible");
  });
});
