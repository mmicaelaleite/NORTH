import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GOOGLE_LOGIN_RELEASED, googleLoginEnabled } from "./google-login";

const KEYS = { GOOGLE_CLIENT_ID: "id-de-teste", GOOGLE_CLIENT_SECRET: "segredo-de-teste" };

describe("A2.8 Google desligado até o 18+ cobrir o OAuth", () => {
  it("hoje não está liberado", () => {
    assert.equal(GOOGLE_LOGIN_RELEASED, false);
  });

  it("com as chaves no ambiente, mas sem liberação: desligado", () => {
    assert.equal(googleLoginEnabled(KEYS), false);
  });

  it("só liga com liberação E chaves", () => {
    assert.equal(googleLoginEnabled(KEYS, true), true);
    assert.equal(googleLoginEnabled({}, true), false);
    assert.equal(
      googleLoginEnabled({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: " " }, true),
      false,
    );
  });
});
