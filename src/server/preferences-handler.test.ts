import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createAccessGuard, type AccountState, type SessionAccount } from "./access";
import { createPreferencesHandler, type PreferencesDeps } from "./preferences-handler";

const USER: SessionAccount = {
  id: "55555555-5555-4555-8555-555555555555",
  email: "pessoa@teste.local",
  name: "x",
  emailVerified: true,
};
const ACTIVE: AccountState = {
  displayName: "Ana",
  accountStatus: "active",
  ageStatus: "VERIFIED",
  role: "user",
};

function fakes(user: SessionAccount | null, account: AccountState | null = ACTIVE, row?: object) {
  const queries: { sql: string; params?: unknown[]; userId: string }[] = [];
  const deps: PreferencesDeps = {
    access: createAccessGuard({
      getUser: async () => user,
      loadAccount: async () => account,
      emailVerificationRequired: () => false,
      requireAgeVerified: true,
    }),
    withUser: (async (userId: string, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        query: async (sql: string, params?: unknown[]) => {
          queries.push({ sql, params, userId });
          return { rows: sql.startsWith("select onboarding") && row ? [row] : [] };
        },
      })) as unknown as PreferencesDeps["withUser"],
  };
  return { h: createPreferencesHandler(deps), queries };
}

const get = () => new Request("http://north.test/api/account/preferences");
const post = (body: unknown) =>
  new Request("http://north.test/api/account/preferences", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("/api/account/preferences (classe privada)", () => {
  it("sem sessão: 401 sem tocar no banco (GET e POST)", async () => {
    const f = fakes(null);
    assert.equal((await f.h.get(get())).status, 401);
    assert.equal((await f.h.post(post({ action: "skip" }))).status, 401);
    assert.equal(f.queries.length, 0);
  });

  it("conta sem 18+ ou suspensa: 403 sem tocar no banco", async () => {
    for (const account of [
      { ...ACTIVE, ageStatus: "NOT_STARTED" as const },
      { ...ACTIVE, accountStatus: "suspended" as const },
    ]) {
      const f = fakes(USER, account);
      assert.equal((await f.h.get(get())).status, 403);
      assert.equal(f.queries.length, 0);
    }
  });

  it("primeiro acesso: sem linha ainda, o onboarding está pendente", async () => {
    const res = await fakes(USER).h.get(get());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const body = (await res.json()) as { onboarding: string; current: { tone: string } };
    assert.equal(body.onboarding, "pending");
    assert.deepEqual(body.current, { tone: "calma", source: "padrao" });
  });

  it("corpo inválido: 400; a guarda vem antes do corpo", async () => {
    assert.equal((await fakes(USER).h.post(post("nada"))).status, 400);
    assert.equal((await fakes(null).h.post(post("nada"))).status, 401);
  });

  it("grava sempre com o id da sessão, nunca com um id do corpo", async () => {
    const f = fakes(USER);
    const res = await f.h.post(
      post({
        action: "save",
        tone: "seria",
        interests: { hobbies: ["ler"] },
        user_id: "66666666-6666-4666-8666-666666666666",
      }),
    );
    assert.equal(res.status, 200);
    const write = f.queries.find((q) => q.sql.includes("insert into north_preferences"));
    assert.ok(write);
    assert.equal(write.userId, USER.id);
    assert.equal(write.params?.[0], USER.id);
    assert.ok(!JSON.stringify(f.queries).includes("66666666"));
  });

  it("pular marca o onboarding sem apagar o que já foi feito", async () => {
    const f = fakes(USER);
    await f.h.post(post({ action: "skip" }));
    const write = f.queries.find((q) => q.sql.includes("'skipped'"));
    assert.ok(write);
    assert.match(write.sql, /when north_preferences.onboarding = 'done' then 'done'/);
  });
});
