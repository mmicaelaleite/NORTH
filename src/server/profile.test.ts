import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createAccessGuard, type AccountState, type SessionAccount } from "./access";
import { checkCurrentPassword, PASSWORD_GATED_PATHS } from "./login-change-guard";
import { createProfileHandler, type ProfileDeps } from "./profile-handler";

const USER: SessionAccount = {
  id: "77777777-7777-4777-8777-777777777777",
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
const PROFILE_ROW = {
  display_name: "Ana",
  created_at: new Date("2026-12-07T19:17:51Z"),
  avatar_at: null,
  onboarding: "done",
};

function fakes(user: SessionAccount | null, account: AccountState = ACTIVE) {
  const queries: { sql: string; params?: unknown[]; userId: string }[] = [];
  const deps: ProfileDeps = {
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
          return { rows: sql.includes("from north_profiles p") ? [PROFILE_ROW] : [] };
        },
      })) as unknown as ProfileDeps["withUser"],
  };
  return { h: createProfileHandler(deps), queries };
}

const req = (path: string, init?: RequestInit) => new Request(`http://north.test${path}`, init);
const png = new Uint8Array([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
  ...new Array(120).fill(1),
]);

describe("perfil (classe privada)", () => {
  it("sem sessão: 401 em tudo, sem tocar no banco", async () => {
    const f = fakes(null);
    for (const res of [
      await f.h.getProfile(req("/api/account/profile")),
      await f.h.postProfile(req("/api/account/profile", { method: "POST", body: '{"name":"x"}' })),
      await f.h.getAvatar(req("/api/account/avatar")),
      await f.h.postAvatar(req("/api/account/avatar", { method: "POST", body: png })),
      await f.h.deleteAvatar(req("/api/account/avatar", { method: "DELETE" })),
    ])
      assert.equal(res.status, 401);
    assert.equal(f.queries.length, 0);
  });

  it("conta sem 18+ confirmado: 403", async () => {
    const f = fakes(USER, { ...ACTIVE, ageStatus: "NOT_STARTED" });
    assert.equal((await f.h.getProfile(req("/api/account/profile"))).status, 403);
  });

  it("mostra nome, e-mail da sessão, desde quando e onboarding", async () => {
    const res = await fakes(USER).h.getProfile(req("/api/account/profile"));
    assert.deepEqual(await res.json(), {
      name: "Ana",
      email: USER.email,
      emailVerified: true,
      createdAt: "2026-12-07T19:17:51.000Z",
      avatar: null,
      onboarding: "done",
    });
  });

  it("troca o nome só da própria conta e recusa nome inválido", async () => {
    const f = fakes(USER);
    const ok = await f.h.postProfile(
      req("/api/account/profile", {
        method: "POST",
        body: JSON.stringify({ name: "  Bia  ", user_id: "x" }),
      }),
    );
    assert.equal(ok.status, 200);
    const update = f.queries.find((q) => q.sql.startsWith("update north_profiles"));
    assert.deepEqual(update?.params, [USER.id, "Bia"]);
    const bad = await f.h.postProfile(
      req("/api/account/profile", { method: "POST", body: '{"name":"   "}' }),
    );
    assert.equal(bad.status, 400);
  });

  it("foto: aceita imagem real, recusa SVG/HTML e arquivo grande demais", async () => {
    const f = fakes(USER);
    assert.equal(
      (await f.h.postAvatar(req("/api/account/avatar", { method: "POST", body: png }))).status,
      200,
    );
    const write = f.queries.find((q) => q.sql.includes("insert into north_avatars"));
    assert.equal(write?.params?.[0], USER.id);
    assert.equal(write?.params?.[1], "image/png");
    const svg = new TextEncoder().encode("<svg><script>alert(1)</script></svg>".padEnd(200, " "));
    assert.equal(
      (await f.h.postAvatar(req("/api/account/avatar", { method: "POST", body: svg }))).status,
      415,
    );
    const big = new Uint8Array(400 * 1024);
    big.set(png);
    assert.equal(
      (await f.h.postAvatar(req("/api/account/avatar", { method: "POST", body: big }))).status,
      413,
    );
  });
});

describe("mudanças no login pedem a senha atual", () => {
  const verify = async (hash: string, password: string) => hash === `hash:${password}`;
  const accounts = [{ providerId: "credential", password: "hash:certa" }];
  it("a troca de e-mail passa pela trava de senha", () => {
    assert.ok(PASSWORD_GATED_PATHS.has("/change-email"));
  });
  it("só passa com a senha certa", async () => {
    assert.equal(await checkCurrentPassword("certa", accounts, verify), true);
    assert.equal(await checkCurrentPassword("errada", accounts, verify), false);
    assert.equal(await checkCurrentPassword(undefined, accounts, verify), false);
    assert.equal(await checkCurrentPassword("", accounts, verify), false);
  });
  it("conta sem senha (só Google) nunca passa; erro na conferência também não", async () => {
    assert.equal(await checkCurrentPassword("certa", [{ providerId: "google" }], verify), false);
    const boom = async () => {
      throw new Error("x");
    };
    assert.equal(await checkCurrentPassword("certa", accounts, boom), false);
  });
});
