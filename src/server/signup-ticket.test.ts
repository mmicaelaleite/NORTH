import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { tokenHash } from "./age-verification";
import {
  SignupTicketError,
  createSignupTicketGate,
  ticketFromContext,
  type TicketConsumeResult,
} from "./signup-ticket";

const TICKET = "A".repeat(43);
const ctx = (cookie?: string) => ({ headers: new Headers(cookie ? { cookie } : {}) });

function setup(result: TicketConsumeResult = "ok", bindOk = true) {
  const consumed: string[] = [];
  const bound: Array<[string, string]> = [];
  const failed: string[] = [];
  const gate = createSignupTicketGate({
    consume: async (h) => {
      consumed.push(h);
      return result;
    },
    bind: async (h, u) => {
      bound.push([h, u]);
      return bindOk;
    },
    onBindFailed: (u) => failed.push(u),
  });
  return { gate, consumed, bound, failed };
}

describe("A3.5 cadastro exige ticket", () => {
  it("o ticket só vem do cookie north_age_ticket, e só no formato certo", () => {
    assert.equal(ticketFromContext(ctx(`a=1; north_age_ticket=${TICKET}; b=2`)), TICKET);
    assert.equal(ticketFromContext(ctx("north_age_ticket=curto")), null);
    assert.equal(ticketFromContext(ctx()), null);
    assert.equal(ticketFromContext(undefined), null);
    assert.equal(
      ticketFromContext({
        request: new Request("http://x", { headers: { cookie: `north_age_ticket=${TICKET}` } }),
      }),
      TICKET,
    );
  });

  it("sem ticket: recusa sem consultar o banco", async () => {
    const { gate, consumed } = setup();
    await assert.rejects(
      gate.before(ctx()),
      (e: unknown) => e instanceof SignupTicketError && e.code === "AGE_VERIFICATION_REQUIRED",
    );
    assert.equal(consumed.length, 0);
  });

  for (const r of ["used", "expired", "not_found"] as const) {
    it(`ticket ${r}: recusa`, async () => {
      const { gate } = setup(r);
      await assert.rejects(
        gate.before(ctx(`north_age_ticket=${TICKET}`)),
        (e: unknown) => e instanceof SignupTicketError && e.code === "AGE_VERIFICATION_EXPIRED",
      );
    });
  }

  it("ticket válido: consome só o hash; depois liga à conta nova", async () => {
    const { gate, consumed, bound } = setup();
    await gate.before(ctx(`north_age_ticket=${TICKET}`));
    assert.deepEqual(consumed, [tokenHash(TICKET)]);
    assert.equal(await gate.after("u1", ctx(`north_age_ticket=${TICKET}`)), true);
    assert.deepEqual(bound, [[tokenHash(TICKET), "u1"]]);
  });

  it("falha ao ligar não quebra o cadastro, mas é registrada (a conta fica sem 18+)", async () => {
    const { gate, failed } = setup("ok", false);
    assert.equal(await gate.after("u2", ctx(`north_age_ticket=${TICKET}`)), false);
    assert.deepEqual(failed, ["u2"]);
  });
});
