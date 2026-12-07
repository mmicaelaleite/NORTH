// Testes de aceite da A2.11 (migration 0008): escada de suspensão (DEC-024 item 2).
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a2-11-suspension.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient, withAppUser } from "../helpers/db.mjs";

const admin = await adminClient();
const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;
const emails = [];
const one = async (sql, params) => (await admin.query(sql, params)).rows[0];
after(async () => {
  await admin.query(`delete from "user" where email = any($1::text[])`, [emails]);
  await admin.end();
});
async function newUser(label) {
  const email = `teste.a211${label}.${stamp}@north.local`;
  emails.push(email);
  return (await one(`insert into "user" (name, email) values ('Teste', $1) returning id`, [email]))
    .id;
}
const state = (id) => one("select * from north_account_state where user_id = $1", [id]);
const hours = (a, b) => Math.round((a.getTime() - b.getTime()) / 36e5);
const expire = (id) =>
  admin.query(
    "update north_account_state set suspended_until = now() - interval '1 minute' where user_id = $1",
    [id],
  );
const lift = (id) =>
  withAppUser(id, (c) => c.query("select north_account_lift_expired_suspension()"), {
    commit: true,
  });

test("migration 0008 registrada", async () => {
  const r = await one(
    "select count(*)::int n from north_meta.schema_migrations where version = '0008_a2_11_suspension_ladder.sql'",
  );
  assert.equal(r.n, 1);
});

test("durações da escada: 32 h, 48 h, 7 dias, 30 dias (e 30 dias dali em diante)", async () => {
  const { rows } = await admin.query(
    "select n, extract(epoch from north_suspension_duration(n))::int / 3600 h from generate_series(1, 6) n order by n",
  );
  assert.deepEqual(
    rows.map((r) => r.h),
    [32, 48, 168, 720, 720, 720],
  );
});

test("escada completa: cada suspensão tem data de término, encerra as sessões e só volta sozinha depois do prazo", async () => {
  const A = await newUser("a");
  const esperado = [32, 48, 168, 720, 720];
  for (const [i, h] of esperado.entries()) {
    await admin.query(
      `insert into session ("expiresAt", token, "userId") values (now() + interval '1 day', $1, $2)`,
      [randomBytes(16).toString("hex"), A],
    );
    const until = (await one("select north_account_suspend($1, 'admin_suspend') u", [A])).u;
    const s = await state(A);
    assert.equal(s.account_status, "suspended");
    assert.equal(s.suspension_count, i + 1);
    assert.equal(hours(s.suspended_until, new Date()), h, `suspensão ${i + 1}`);
    assert.equal(until.getTime(), s.suspended_until.getTime());
    assert.equal((await one(`select count(*)::int n from session where "userId" = $1`, [A])).n, 0);
    // antes do prazo, nada a liberar
    await lift(A);
    assert.equal((await state(A)).account_status, "suspended");
    await assert.rejects(
      admin.query("select north_account_suspend($1, 'admin_suspend')", [A]),
      /já suspensa/,
    );
    // vencida: volta sozinha
    await expire(A);
    await lift(A);
    const depois = await state(A);
    assert.equal(depois.account_status, "active");
    assert.equal(depois.account_status_reason, "suspension_expired");
    assert.equal(depois.suspended_until, null);
  }
});

test("suspender sem a escada e sair da suspensão antes do prazo pelo caminho comum são recusados", async () => {
  const B = await newUser("b");
  await assert.rejects(
    admin.query("select north_account_set_status($1, 'suspended', 'teste')", [B]),
    /escada/,
  );
  await admin.query("select north_account_suspend($1, 'admin_suspend')", [B]);
  await assert.rejects(
    admin.query("select north_account_set_status($1, 'active', 'teste')", [B]),
    /administrador/,
  );
  await assert.rejects(
    admin.query("update north_account_state set suspended_until = null where user_id = $1", [B]),
    /north_account_state_suspension_has_end/,
  );
  assert.equal((await state(B)).account_status, "suspended");
});

test("liberação antecipada só por administrador, com registro de quem liberou", async () => {
  const C = await newUser("c");
  const naoAdmin = await newUser("d");
  const adm = await newUser("e");
  await admin.query("select north_set_role($1, 'admin', 'teste')", [adm]);
  await admin.query("select north_account_suspend($1, 'admin_suspend')", [C]);
  await assert.rejects(
    admin.query("select north_account_release_suspension($1, $2, 'admin_release')", [C, naoAdmin]),
    /administrador/,
  );
  await assert.rejects(
    admin.query("select north_account_release_suspension($1, null, 'admin_release')", [C]),
    /administrador/,
  );
  await admin.query("select north_account_release_suspension($1, $2, 'admin_release')", [C, adm]);
  const s = await state(C);
  assert.equal(s.account_status, "active");
  assert.equal(s.account_status_actor, adm);
  assert.equal(s.account_status_reason, "admin_release");
  assert.equal(s.suspension_count, 1, "a escada não volta ao começo com a liberação");
});

test("north_app não suspende nem libera; só aciona a liberação vencida da própria conta", async () => {
  const D = await newUser("f");
  const E = await newUser("g");
  for (const sql of [
    "select north_account_suspend($1, 'teste')",
    "select north_account_release_suspension($1, $1, 'teste')",
  ]) {
    await assert.rejects(
      withAppUser(D, (c) => c.query(sql, [D])),
      /permission denied/,
      sql,
    );
  }
  await admin.query("select north_account_suspend($1, 'admin_suspend')", [E]);
  await expire(E);
  await lift(D); // D tenta liberar: só mexe na própria conta (que não está suspensa)
  assert.equal((await state(E)).account_status, "suspended");
});
