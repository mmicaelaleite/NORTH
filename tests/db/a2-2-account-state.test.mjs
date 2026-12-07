// Testes de aceite da A2.2 (migration 0006_a2_2_account_state): estado protegido da conta.
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a2-2-account-state.test.mjs
// Banco LOCAL apenas. Cria contas de teste @north.local e apaga no fim.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { adminClient, withAppUser } from "../helpers/db.mjs";

const admin = await adminClient();
const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;
const emails = [];
const one = async (sql, params) => (await admin.query(sql, params)).rows[0];

async function newUser(label) {
  const email = `teste.a22${label}.${stamp}@north.local`;
  emails.push(email);
  return (await one(`insert into "user" (name, email) values ('Teste', $1) returning id`, [email]))
    .id;
}
const state = (id) => one("select * from north_account_state where user_id = $1", [id]);

let A;
let B;
before(async () => {
  A = await newUser("a");
  B = await newUser("b");
});
after(async () => {
  await admin.query(`delete from "user" where email = any($1::text[])`, [emails]);
  await admin.end();
});

/** Lê as tabelas "De | Para" de docs/hermes-acesso/ESTADOS-DA-CONTA.md (na ordem: conta, 18+). */
function documentedTransitions() {
  const md = readFileSync(
    new URL("../../docs/hermes-acesso/ESTADOS-DA-CONTA.md", import.meta.url),
    "utf8",
  );
  const blocks = md.split("| De | Para |").slice(1);
  return blocks.map((b) =>
    b
      .split("\n")
      .filter((l) => /^\| [A-Za-z_]+ \| [A-Za-z_]+ \|$/.test(l.trim()))
      .map((l) =>
        l
          .split("|")
          .slice(1, 3)
          .map((x) => x.trim())
          .join("->"),
      )
      .sort(),
  );
}

test("migration 0006 registrada", async () => {
  const r = await one(
    "select count(*)::int n from north_meta.schema_migrations where version = '0006_a2_2_account_state.sql'",
  );
  assert.equal(r.n, 1);
});

test("conta nova nasce active e NOT_STARTED, com motivo 'signup'", async () => {
  const s = await state(A);
  assert.equal(s.account_status, "active");
  assert.equal(s.age_status, "NOT_STARTED");
  assert.equal(s.account_status_reason, "signup");
});

test("as transições do banco são exatamente as documentadas em ESTADOS-DA-CONTA.md", async () => {
  const [conta, idade] = documentedTransitions();
  const db = async (t) =>
    (await admin.query(`select from_status || '->' || to_status t from ${t}`)).rows
      .map((r) => r.t)
      .sort();
  assert.deepEqual(await db("north_account_status_transitions"), conta);
  assert.deepEqual(await db("north_age_status_transitions"), idade);
  assert.equal(conta.length, 9);
  assert.equal(idade.length, 12);
});

test("north_app lê só o próprio estado; sem contexto, nenhum", async () => {
  const rows = await withAppUser(
    B,
    async (c) => (await c.query("select user_id from north_account_state")).rows,
  );
  assert.deepEqual(
    rows.map((r) => r.user_id),
    [B],
  );
  const n = await withAppUser(
    null,
    async (c) => (await c.query("select count(*)::int n from north_account_state")).rows[0].n,
  );
  assert.equal(n, 0);
});

test("north_app não altera, não cria e não apaga estado (nem o próprio)", async () => {
  const tentativas = [
    ["update north_account_state set account_status = 'active' where user_id = $1", [B]],
    ["update north_account_state set age_status = 'VERIFIED' where user_id = $1", [B]],
    ["insert into north_account_state (user_id) values ($1)", [B]],
    ["delete from north_account_state where user_id = $1", [B]],
    ["insert into north_age_status_transitions values ('NOT_STARTED', 'REVOKED')", []],
  ];
  for (const [sql, params] of tentativas) {
    await assert.rejects(
      withAppUser(B, (c) => c.query(sql, params)),
      /permission denied/,
      sql,
    );
  }
});

test("north_app não executa as funções de mudança (liberadas só na A4.2/A5.4)", async () => {
  await assert.rejects(
    withAppUser(B, (c) =>
      c.query("select north_account_set_status($1, 'suspended', 'teste')", [B]),
    ),
    /permission denied/,
  );
  await assert.rejects(
    withAppUser(B, (c) => c.query("select north_age_set_status($1, 'VERIFIED', 'teste')", [B])),
    /permission denied/,
  );
});

test("transição permitida muda o estado, a data e o código de motivo", async () => {
  // (desde a A2.11 a suspensão é só pela escada: aqui usa-se o bloqueio, que segue a tabela)
  const antes = await state(A);
  await admin.query("select north_account_set_status($1, 'locked', 'security_lock')", [A]);
  const depois = await state(A);
  assert.equal(depois.account_status, "locked");
  assert.equal(depois.account_status_reason, "security_lock");
  assert.ok(depois.account_status_changed_at > antes.account_status_changed_at);
  await admin.query("select north_account_set_status($1, 'active', 'admin_unlock')", [A]);
  assert.equal((await state(A)).account_status, "active");
});

test("transição proibida é recusada e nada muda", async () => {
  const C = await newUser("c");
  await admin.query("select north_account_set_status($1, 'deletion_requested', 'user_request')", [
    C,
  ]);
  await assert.rejects(
    admin.query("select north_account_set_status($1, 'active', 'teste')", [C]),
    /proibida/,
  );
  assert.equal((await state(C)).account_status, "deletion_requested");
  await assert.rejects(
    admin.query("select north_age_set_status($1, 'REVOKED', 'teste')", [C]),
    /proibida/,
  );
  assert.equal((await state(C)).age_status, "NOT_STARTED");
});

test("motivo precisa ser código (sem texto livre)", async () => {
  await assert.rejects(
    admin.query("select north_account_set_status($1, 'locked', 'a pessoa me xingou')", [B]),
    /check constraint/,
  );
  assert.equal((await state(B)).account_status, "active");
});

test("ir para suspended/locked/deletion_requested ou revogar o 18+ encerra as sessões da conta", async () => {
  for (const [label, ...steps] of [
    ["suspended", "select north_account_suspend($1, 'admin_suspend')"],
    ["locked", "select north_account_set_status($1, 'locked', 'security_lock')"],
    [
      "deletion_requested",
      "select north_account_set_status($1, 'deletion_requested', 'user_request')",
    ],
    [
      "REVOKED",
      "select north_age_set_status($1, 'VERIFIED', 'teste')",
      "select north_age_set_status($1, 'REVOKED', 'teste')",
    ],
  ]) {
    const D = await newUser(label.toLowerCase().replace(/_/g, ""));
    await admin.query(
      `insert into session ("expiresAt", token, "userId") values (now() + interval '1 day', $1, $2), (now() + interval '1 day', $3, $2)`,
      [randomBytes(16).toString("hex"), D, randomBytes(16).toString("hex")],
    );
    for (const sql of steps) await admin.query(sql, [D]);
    const n = (await one(`select count(*)::int n from session where "userId" = $1`, [D])).n;
    assert.equal(n, 0, label);
  }
});

test("excluir a conta apaga o estado em cascata", async () => {
  const E = await newUser("e");
  await admin.query(`delete from "user" where id = $1`, [E]);
  assert.equal(
    (await one("select count(*)::int n from north_account_state where user_id = $1", [E])).n,
    0,
  );
});
