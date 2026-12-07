import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type AccountMe, accountView, GENERIC_BLOCKED } from "./account-state";

const base: AccountMe = {
  name: "Ana",
  email: "ana@x.com",
  emailVerified: true,
  accountStatus: "active",
  ageStatus: "VERIFIED",
};

describe("telas de estado da conta (A3.7)", () => {
  it("e-mail pendente oferece reenviar a confirmação", () => {
    const v = accountView({ ...base, accountStatus: "pending_email", emailVerified: false });
    assert.equal(v.action, "resend_email");
    assert.match(v.text, /ana@x\.com/);
  });

  it("conta pausada mostra a data em Brasília", () => {
    const v = accountView({
      ...base,
      accountStatus: "suspended",
      suspendedUntil: "2026-12-09T14:15:00Z",
    });
    assert.match(v.text, /9 de dezembro às 11:15/);
    assert.equal(v.action, null);
  });

  it("bloqueio, exclusão e cada estado do 18+ têm frase própria", () => {
    const texts = new Set(
      [
        accountView({ ...base, accountStatus: "locked" }),
        accountView({ ...base, accountStatus: "deletion_requested" }),
        accountView({ ...base, ageStatus: "PENDING" }),
        accountView({ ...base, ageStatus: "NOT_ELIGIBLE" }),
        accountView({ ...base, ageStatus: "REVOKED" }),
      ].map((v) => v.title),
    );
    assert.equal(texts.size, 5);
  });

  it("sem resposta ou estado desconhecido cai no aviso genérico", () => {
    assert.deepEqual(accountView(null), GENERIC_BLOCKED);
    assert.deepEqual(
      accountView({ ...base, accountStatus: "outro" as AccountMe["accountStatus"] }),
      GENERIC_BLOCKED,
    );
  });
});
