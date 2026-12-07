// Testes de aceite da A2.13 (migration 0009): bloqueio por aparelho (DEC-024 item 4).
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a2-13-login-devices.test.mjs
// Usa chaves de teste aleatórias (64 hex); apaga só as suas no fim.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient, appClient } from "../helpers/db.mjs";

const admin = await adminClient();
const app = await appClient();
const keys = [];
const key = () => {
  const k = randomBytes(32).toString("hex");
  keys.push(k);
  return k;
};
after(async () => {
  await admin
    .query("delete from north_login_devices where key_hash = any($1)", [keys])
    .catch(() => {});
  await admin.end();
  await app.end();
});
const fail = async (c, i, cl = 10, il = 30) =>
  (await app.query("select * from north_login_device_failed($1, $2, $3, $4)", [c, i, cl, il]))
    .rows[0];
const blocked = async (ks) =>
  (await app.query("select north_login_device_blocked_until($1::text[]) u", [ks])).rows[0].u;
const hours = (d) => Math.round((d.getTime() - Date.now()) / 36e5);

test("migration 0009 registrada", async () => {
  const r = await admin.query(
    "select count(*)::int n from north_meta.schema_migrations where version = '0009_a2_13_login_devices.sql'",
  );
  assert.equal(r.rows[0].n, 1);
});

test("north_app não lê nem altera a tabela direto; só pelas funções", async () => {
  await assert.rejects(app.query("select * from north_login_devices"), /permission denied/);
  await assert.rejects(app.query("delete from north_login_devices"), /permission denied/);
});

test("10 falhas seguidas no cookie bloqueiam o aparelho por 32 h; tentativas restantes contadas", async () => {
  const c = key();
  const i = key();
  for (let n = 1; n <= 9; n++) {
    const r = await fail(c, i);
    assert.equal(r.attempts_left, 10 - n);
    assert.equal(r.blocked_until, null);
  }
  const r = await fail(c, i);
  assert.equal(r.attempts_left, 0);
  assert.equal(hours(r.blocked_until), 32);
  assert.equal(hours(await blocked([c])), 32);
  assert.equal(await blocked([i]), null, "o IP (limite 30) ainda não foi bloqueado");
});

test("a escada vale para o aparelho: 32 h, 48 h, 7 dias, 30 dias", async () => {
  const c = key();
  for (const h of [32, 48, 168, 720]) {
    let r;
    for (let n = 0; n < 10; n++) r = await fail(c, null);
    assert.equal(hours(r.blocked_until), h);
    await admin.query(
      "update north_login_devices set suspended_until = now() - interval '1 minute' where key_hash = $1",
      [c],
    );
    assert.equal(await blocked([c]), null, "bloqueio vencido não vale mais");
  }
});

test("sem cookie: o IP é bloqueado com 30 falhas", async () => {
  const i = key();
  let r;
  for (let n = 0; n < 29; n++) r = await fail(null, i);
  assert.equal(r.blocked_until, null);
  r = await fail(null, i);
  assert.equal(hours(r.blocked_until), 32);
});

test("acerto zera as falhas seguidas, sem tirar bloqueio em curso", async () => {
  const c = key();
  for (let n = 0; n < 9; n++) await fail(c, null);
  await app.query("select north_login_device_succeeded($1::text[])", [[c]]);
  assert.equal((await fail(c, null)).attempts_left, 9);
  const b = key();
  for (let n = 0; n < 10; n++) await fail(b, null);
  await app.query("select north_login_device_succeeded($1::text[])", [[b]]);
  assert.ok(await blocked([b]), "o bloqueio continua");
});

test("chaves fora do formato (não-HMAC) são recusadas", async () => {
  await assert.rejects(fail("203.0.113.7", null), /check constraint/);
});
