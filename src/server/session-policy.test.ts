import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SESSION_POLICY } from "./session-policy";

describe("A2.5 política de sessão (proposta DEC-021)", () => {
  it("vence após 7 dias sem uso e renova no máximo uma vez por dia", () => {
    assert.equal(SESSION_POLICY.expiresIn, 7 * 24 * 60 * 60);
    assert.equal(SESSION_POLICY.updateAge, 24 * 60 * 60);
  });

  it("sem cache de sessão no cookie (revogação vale na chamada seguinte)", () => {
    assert.equal(SESSION_POLICY.cookieCache.enabled, false);
  });
});
