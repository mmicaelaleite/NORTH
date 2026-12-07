// Testes de aceite da A3.5 (migration 0013): ligar o ticket à conta nova.
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a3-5-signup-ticket.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { adminClient, appClient } from "../helpers/db.mjs";

const admin = await adminClient();
const app = await appClient();
const hashes = [];
const users = [];
const h = () => {
  const v = createHash("sha256").update(randomBytes(32)).digest("hex");
  hashes.push(v);
  return v;
};
after(async () => {
  await admin
    .query("delete from north_age_challenges where handle_hash = any($1)", [hashes])
    .catch(() => {});
  await admin.query(`delete from "user" where id = any($1::uuid[])`, [users]).catch(() => {});
  await admin.end();
  await app.end();
});

async function newUser({ old = false } = {}) {
  const id = randomUUID();
  users.push(id);
  await admin.query(
    `insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
     values ($1, 'Teste Bind', $2, true, now() - $3::interval, now())`,
    [id, `teste.bind.${id}@north.local`, old ? "1 day" : "0 seconds"],
  );
  return id;
}
async function consumedTicket() {
  const c = h();
  const t = h();
  await app.query("select north_age_challenge_create($1, 'test', 900)", [c]);
  await app.query("select north_age_challenge_complete($1, 'VERIFIED', 'test_verified', $2, 600)", [
    c,
    t,
  ]);
  assert.equal((await app.query("select north_age_ticket_consume($1) r", [t])).rows[0].r, "ok");
  return t;
}
const bind = async (t, u) =>
  (await app.query("select north_age_ticket_bind($1, $2) ok", [t, u])).rows[0].ok;
const age = async (u) =>
  (await admin.query("select age_status from north_account_state where user_id = $1", [u])).rows[0]
    .age_status;

test("migration 0013 registrada", async () => {
  const r = await admin.query(
    "select count(*)::int n from north_meta.schema_migrations where version = '0013_a3_5_signup_ticket.sql'",
  );
  assert.equal(r.rows[0].n, 1);
});

test("ticket consumido liga a conta nova e marca VERIFIED, uma única vez", async () => {
  const t = await consumedTicket();
  const u = await newUser();
  assert.equal(await age(u), "NOT_STARTED");
  assert.equal(await bind(t, u), true);
  assert.equal(await age(u), "VERIFIED");
  const u2 = await newUser();
  assert.equal(await bind(t, u2), false, "o mesmo ticket não serve para outra conta");
  assert.equal(await age(u2), "NOT_STARTED");
});

test("ticket não consumido, inexistente ou velho não liga", async () => {
  const c = h();
  const naoConsumido = h();
  await app.query("select north_age_challenge_create($1, 'test', 900)", [c]);
  await app.query("select north_age_challenge_complete($1, 'VERIFIED', 'test_verified', $2, 600)", [
    c,
    naoConsumido,
  ]);
  const u = await newUser();
  assert.equal(await bind(naoConsumido, u), false);
  assert.equal(await bind(h(), u), false);
  const velho = await consumedTicket();
  await admin.query(
    "update north_age_tickets set used_at = now() - interval '11 minutes' where ticket_hash = $1",
    [velho],
  );
  assert.equal(await bind(velho, u), false);
  assert.equal(await age(u), "NOT_STARTED");
});

test("não serve para conta antiga nem para conta que já tem outro estado de 18+", async () => {
  const antiga = await newUser({ old: true });
  assert.equal(await bind(await consumedTicket(), antiga), false);
  const negada = await newUser();
  await admin.query(
    "update north_account_state set age_status = 'NOT_ELIGIBLE' where user_id = $1",
    [negada],
  );
  assert.equal(await bind(await consumedTicket(), negada), false);
  assert.equal(await age(negada), "NOT_ELIGIBLE");
});
