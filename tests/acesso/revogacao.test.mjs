// A3.9 — revogação do 18+: REVOKED encerra todas as sessões e bloqueia as rotas privadas na chamada seguinte.
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/revogacao.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { adminClient } from "../helpers/db.mjs";
import { authRequest, browser, createTestUsers } from "../helpers/users.mjs";

const admin = await adminClient();
const users = createTestUsers();
after(async () => {
  await users.cleanup();
  await admin.end();
});

const sessions = async (id) =>
  (await admin.query(`select count(*)::int n from session where "userId" = $1`, [id])).rows[0].n;

test("REVOKED pela função oficial: todas as sessões (2 aparelhos) caem e a próxima chamada é recusada", async () => {
  const u = await users.create("revoga");
  const b2 = browser(); // segundo aparelho: outra sessão da mesma conta
  const r2 = await authRequest(b2, "/api/auth/sign-in/email", {
    method: "POST",
    body: { email: u.email, password: u.password },
  });
  assert.equal(r2.status, 200);
  assert.equal(await sessions(u.id), 2);
  assert.equal((await u.request("/api/history")).status, 200);
  assert.equal((await b2.request("/api/history")).status, 200);

  await admin.query("select north_age_set_status($1, 'REVOKED', 'admin_revoked')", [u.id]);

  assert.equal(await sessions(u.id), 0);
  for (const b of [u.browser, b2]) {
    assert.equal((await b.request("/api/history")).status, 401);
    assert.equal(
      (await b.request("/api/chat", { method: "POST", body: { message: "oi" } })).status,
      401,
    );
    assert.equal((await b.request("/api/voice-config")).status, 401);
  }
});

test("REVOKED mesmo com sessão ainda aberta: a guarda recusa (403) na chamada seguinte", async () => {
  const u = await users.create("revoga2");
  assert.equal((await u.request("/api/history")).status, 200);
  // muda só o estado (sem passar pela função que apaga as sessões): a guarda sozinha tem de barrar
  await admin.query("update north_account_state set age_status = 'REVOKED' where user_id = $1", [
    u.id,
  ]);
  assert.equal(await sessions(u.id), 1);
  assert.equal((await u.request("/api/history")).status, 403);
  assert.equal(
    (await u.request("/api/chat", { method: "POST", body: { message: "oi" } })).status,
    403,
  );
  assert.equal((await u.request("/api/voice-config")).status, 403);
});

test("conta revogada que entra de novo continua sem acesso à IA", async () => {
  const u = await users.create("revoga3");
  await admin.query("select north_age_set_status($1, 'REVOKED', 'admin_revoked')", [u.id]);
  const r = await u.signIn();
  assert.equal(r.status, 200, "o login em si não é recusado (a conta não está suspensa)");
  assert.equal((await u.request("/api/history")).status, 403);
  const me = await (await u.request("/api/account/me")).json();
  assert.equal(me.ageStatus, "REVOKED");
});
