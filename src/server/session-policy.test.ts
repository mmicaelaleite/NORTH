import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  SESSION_POLICY,
  capSessionExpiry,
  sessionHardLimit,
  sessionWithinMaxAge,
} from "./session-policy";

const DAY = 24 * 60 * 60 * 1000;

describe("A2.5 política de sessão (DEC-021 opção A)", () => {
  it("vence após 7 dias sem uso e renova no máximo uma vez por dia", () => {
    assert.equal(SESSION_POLICY.expiresIn, 7 * 24 * 60 * 60);
    assert.equal(SESSION_POLICY.updateAge, 24 * 60 * 60);
  });

  it("sem cache de sessão no cookie (revogação vale na chamada seguinte)", () => {
    assert.equal(SESSION_POLICY.cookieCache.enabled, false);
  });
});

describe("A2.10 máximo absoluto de 30 dias (DEC-024)", () => {
  const created = new Date("2026-01-01T00:00:00Z");

  it("o limite é 30 dias depois do login", () => {
    assert.equal(SESSION_POLICY.maxAge, 30 * 24 * 60 * 60);
    assert.equal(sessionHardLimit(created).getTime() - created.getTime(), 30 * DAY);
  });

  it("a renovação não passa do limite; antes dele, fica como proposta", () => {
    const tarde = new Date(created.getTime() + 35 * DAY);
    assert.equal(capSessionExpiry(created, tarde).getTime(), created.getTime() + 30 * DAY);
    const cedo = new Date(created.getTime() + 8 * DAY);
    assert.equal(capSessionExpiry(created, cedo).getTime(), cedo.getTime());
  });

  it("sessão vale até o limite e não depois", () => {
    assert.equal(sessionWithinMaxAge(created, new Date(created.getTime() + 29 * DAY)), true);
    assert.equal(sessionWithinMaxAge(created, new Date(created.getTime() + 30 * DAY)), false);
    assert.equal(sessionWithinMaxAge(created, new Date(created.getTime() + 31 * DAY)), false);
  });
});
