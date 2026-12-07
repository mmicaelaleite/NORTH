import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createAccessGuard,
  type AccessDeps,
  type AccountState,
  type DenyReason,
  type SessionAccount,
} from "./access";

/** A2.3/A2.4 — guarda central: cada estado da matriz A0.3 com dependências falsas. */
const USER: SessionAccount = {
  id: "33333333-3333-4333-8333-333333333333",
  email: "pessoa@teste.local",
  name: "Pessoa",
  emailVerified: true,
};
const ACTIVE: AccountState = {
  displayName: "Pessoa",
  accountStatus: "active",
  ageStatus: "NOT_STARTED",
  role: "user",
};

function guard(
  session: SessionAccount | null,
  account: AccountState | null,
  extra: Partial<AccessDeps> = {},
) {
  const denied: { reason: DenyReason; userId: string | null }[] = [];
  const loaded: string[] = [];
  const requireAccess = createAccessGuard({
    getUser: async () => session,
    loadAccount: async (id) => {
      loaded.push(id);
      return account;
    },
    emailVerificationRequired: () => false,
    requireAgeVerified: false,
    logDenied: (reason, userId) => denied.push({ reason, userId }),
    ...extra,
  });
  return { requireAccess, denied, loaded };
}
const req = () => new Request("http://north.test/api/x");

describe("guarda central de acesso", () => {
  it("sem sessão: 401, motivo no_session, nem consulta a conta", async () => {
    const g = guard(null, ACTIVE);
    const r = await g.requireAccess(req());
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.response.status, 401);
    assert.equal(r.reason, "no_session");
    assert.deepEqual(g.loaded, []);
  });

  it("conta ativa: liberada, com o id da sessão", async () => {
    const g = guard(USER, ACTIVE);
    const r = await g.requireAccess(req());
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.user.id, USER.id);
    assert.deepEqual(g.loaded, [USER.id]);
  });

  it("sem perfil/estado: 403 (falha segura)", async () => {
    const r = await guard(USER, null).requireAccess(req());
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.response.status, 403);
    assert.equal(r.reason, "no_profile");
  });

  for (const status of ["locked", "suspended", "deletion_requested"] as const) {
    it(`conta ${status}: 403`, async () => {
      const g = guard(USER, { ...ACTIVE, accountStatus: status });
      const r = await g.requireAccess(req());
      assert.equal(r.ok, false);
      if (r.ok) return;
      assert.equal(r.response.status, 403);
      assert.equal(r.reason, "account_not_active");
      assert.deepEqual(g.denied, [{ reason: "account_not_active", userId: USER.id }]);
    });
  }

  it("a recusa 403 é curta e sem motivo técnico", async () => {
    const r = await guard(USER, { ...ACTIVE, accountStatus: "suspended" }).requireAccess(req());
    if (r.ok) throw new Error("deveria negar");
    const body = (await r.response.json()) as Record<string, string>;
    assert.deepEqual(Object.keys(body), ["error"]);
    assert.ok(!/suspen|status|locked|role/i.test(body.error));
    assert.equal(r.response.headers.get("cache-control"), "no-store");
  });

  it("e-mail não confirmado: liberado quando não é exigido; 403 pending_email quando é", async () => {
    const naoConfirmado = { ...USER, emailVerified: false };
    assert.equal((await guard(naoConfirmado, ACTIVE).requireAccess(req())).ok, true);
    const r = await guard(naoConfirmado, ACTIVE, {
      emailVerificationRequired: () => true,
    }).requireAccess(req());
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.reason, "pending_email");
    assert.equal(r.response.status, 403);
  });

  it("DEC-019: sem exigir 18+, qualquer estado do 18+ passa; exigindo, só VERIFIED", async () => {
    const estados = [
      "NOT_STARTED",
      "PENDING",
      "NOT_ELIGIBLE",
      "INCONCLUSIVE",
      "EXPIRED",
      "REVOKED",
    ] as const;
    for (const ageStatus of estados) {
      assert.equal((await guard(USER, { ...ACTIVE, ageStatus }).requireAccess(req())).ok, true);
      const r = await guard(
        USER,
        { ...ACTIVE, ageStatus },
        { requireAgeVerified: true },
      ).requireAccess(req());
      assert.equal(r.ok, false, ageStatus);
      if (!r.ok) assert.equal(r.reason, "age_not_verified");
    }
    const ok = await guard(
      USER,
      { ...ACTIVE, ageStatus: "VERIFIED" },
      { requireAgeVerified: true },
    ).requireAccess(req());
    assert.equal(ok.ok, true);
  });

  it("papel: rota admin só para admin; rota support para support e admin", async () => {
    const casos = [
      ["user", "admin", false],
      ["support", "admin", false],
      ["admin", "admin", true],
      ["user", "support", false],
      ["support", "support", true],
      ["admin", "support", true],
    ] as const;
    for (const [role, needed, expected] of casos) {
      const r = await guard(USER, { ...ACTIVE, role }).requireAccess(req(), { role: needed });
      assert.equal(r.ok, expected, `${role} → ${needed}`);
      if (!r.ok) {
        assert.equal(r.reason, "role_insufficient");
        assert.equal(r.response.status, 403);
      }
    }
  });

  it("papel admin não supera conta suspensa", async () => {
    const r = await guard(USER, {
      ...ACTIVE,
      role: "admin",
      accountStatus: "suspended",
    }).requireAccess(req(), { role: "admin" });
    assert.equal(r.ok, false);
  });
});
