import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { AccountState, SessionAccount } from "./access";
import { createAccountMeHandler } from "./account-me-handler";

const USER: SessionAccount = {
  id: "44444444-4444-4444-8444-444444444444",
  email: "pessoa@teste.local",
  name: "nome-do-login",
  emailVerified: false,
};
const ACTIVE: AccountState = {
  displayName: "Ana",
  accountStatus: "active",
  ageStatus: "NOT_STARTED",
  role: "admin",
};
const req = () => new Request("http://north.test/api/account/me");

function handler(user: SessionAccount | null, account: AccountState | null, emailRequired = false) {
  const loaded: string[] = [];
  const h = createAccountMeHandler({
    getUser: async () => user,
    loadAccount: async (id) => {
      loaded.push(id);
      return account;
    },
    emailVerificationRequired: () => emailRequired,
  });
  return { h, loaded };
}

describe("A2.9 GET /api/account/me", () => {
  it("sem sessão: 401 sem consultar a conta", async () => {
    const { h, loaded } = handler(null, ACTIVE);
    assert.equal((await h(req())).status, 401);
    assert.deepEqual(loaded, []);
  });

  it("devolve só nome de exibição, e-mail, e-mail confirmado e os dois estados (nada interno)", async () => {
    const { h, loaded } = handler(USER, ACTIVE);
    const res = await h(req());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(await res.json(), {
      name: "Ana",
      email: USER.email,
      emailVerified: false,
      accountStatus: "active",
      ageStatus: "NOT_STARTED",
    });
    assert.deepEqual(loaded, [USER.id]);
  });

  it("responde em qualquer estado da conta (classe conta)", async () => {
    for (const accountStatus of ["locked", "suspended", "deletion_requested"] as const) {
      const res = await handler(USER, { ...ACTIVE, accountStatus }).h(req());
      assert.equal(res.status, 200);
      assert.equal(((await res.json()) as { accountStatus: string }).accountStatus, accountStatus);
    }
  });

  it("conta suspensa mostra até quando (A2.11)", async () => {
    const until = "2026-12-09T03:00:00.000Z";
    const res = await handler(USER, {
      ...ACTIVE,
      accountStatus: "suspended",
      suspendedUntil: until,
    }).h(req());
    const body = (await res.json()) as { suspendedUntil?: string };
    assert.equal(body.suspendedUntil, until);
    const ativa = (await (await handler(USER, ACTIVE).h(req())).json()) as Record<string, unknown>;
    assert.equal("suspendedUntil" in ativa, false);
  });

  it("pending_email é derivado quando a confirmação é exigida (DEC-017)", async () => {
    const res = await handler(USER, ACTIVE, true).h(req());
    assert.equal(((await res.json()) as { accountStatus: string }).accountStatus, "pending_email");
    const ok = await handler({ ...USER, emailVerified: true }, ACTIVE, true).h(req());
    assert.equal(((await ok.json()) as { accountStatus: string }).accountStatus, "active");
  });

  it("sem perfil/estado: 403 (falha segura)", async () => {
    assert.equal((await handler(USER, null).h(req())).status, 403);
  });
});
