// Testes de aceite da F1.1 (migration 0005_f1_1_north_profiles), feita pelo northacesso (A2.0).
// Uso (de dentro do container do agente):
//   E2E_DB_HOST=host.docker.internal node --test tests/db/f1-1-profiles.test.mjs
// Banco LOCAL apenas (helpers/db.mjs recusa outro host). Cria contas de teste @north.local e apaga no fim.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient, withAppUser } from "../helpers/db.mjs";

const admin = await adminClient();
const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;
const emails = [];
const one = async (sql, params) => (await admin.query(sql, params)).rows[0];

async function newUser(label, name) {
  const email = `teste.f11${label}.${stamp}@north.local`;
  emails.push(email);
  return (await one(`insert into "user" (name, email) values ($1, $2) returning id`, [name, email]))
    .id;
}

let A;
let B;
before(async () => {
  A = await newUser("a", "Ana Teste");
  B = await newUser("b", "Bia Teste");
});
after(async () => {
  await admin.query(`delete from "user" where email = any($1::text[])`, [emails]);
  await admin.end();
});

test("migration 0005 registrada", async () => {
  const r = await one(
    "select count(*)::int n from north_meta.schema_migrations where version = '0005_f1_1_north_profiles.sql'",
  );
  assert.equal(r.n, 1);
});

test("criar a conta cria o perfil com o nome e os padrões de fuso e idioma", async () => {
  const p = await one("select * from north_profiles where user_id = $1", [A]);
  assert.equal(p.display_name, "Ana Teste");
  assert.equal(p.timezone, "America/Sao_Paulo");
  assert.equal(p.locale, "pt-BR");
});

test("trigger à prova de falha: nome fora da regra não bloqueia o cadastro (perfil sem nome)", async () => {
  const longo = await newUser("c", "x".repeat(200));
  const branco = await newUser("d", "   ");
  for (const id of [longo, branco]) {
    assert.ok(await one(`select id from "user" where id = $1`, [id]), "a conta deveria existir");
    const p = await one("select display_name from north_profiles where user_id = $1", [id]);
    assert.ok(p, "o perfil deveria existir");
    assert.equal(p.display_name, null);
  }
});

test("só north_profiles referencia a conta de login (fora as tabelas do próprio Better Auth)", async () => {
  const { rows } = await admin.query(`
    select c.conrelid::regclass::text as tabela
    from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'public."user"'::regclass
    order by 1`);
  const north = rows.map((r) => r.tabela).filter((t) => !["session", "account"].includes(t));
  assert.deepEqual(north, ["north_profiles"]);
});

test("north_messages e north_memories referenciam north_profiles(user_id) com cascata", async () => {
  const { rows } = await admin.query(`
    select c.conrelid::regclass::text as tabela, c.confrelid::regclass::text as alvo, c.confdeltype
    from pg_constraint c
    where c.contype = 'f' and c.conrelid in ('public.north_messages'::regclass, 'public.north_memories'::regclass)
    order by 1`);
  assert.deepEqual(rows, [
    { tabela: "north_memories", alvo: "north_profiles", confdeltype: "c" },
    { tabela: "north_messages", alvo: "north_profiles", confdeltype: "c" },
  ]);
});

test("políticas RLS de perfis, mensagens e lembranças usam north_uid()", async () => {
  const { rows } = await admin.query(`
    select tablename, qual, with_check from pg_policies
    where schemaname = 'public' and tablename in ('north_profiles', 'north_messages', 'north_memories')
    order by 1`);
  assert.equal(rows.length, 3);
  for (const r of rows) {
    assert.match(r.qual, /north_uid\(\)/, r.tablename);
    assert.match(r.with_check, /north_uid\(\)/, r.tablename);
  }
});

test("RLS: cada um só vê o próprio perfil; sem contexto não vê nenhum", async () => {
  const vistos = await withAppUser(
    B,
    async (c) => (await c.query("select user_id from north_profiles")).rows,
  );
  assert.deepEqual(
    vistos.map((r) => r.user_id),
    [B],
  );
  const semContexto = await withAppUser(
    null,
    async (c) => (await c.query("select count(*)::int n from north_profiles")).rows[0].n,
  );
  assert.equal(semContexto, 0);
});

test("RLS: B não altera o perfil de A; altera o próprio nome", async () => {
  const mexidas = await withAppUser(
    B,
    async (c) =>
      (await c.query("update north_profiles set display_name = 'invasão' where user_id = $1", [A]))
        .rowCount,
  );
  assert.equal(mexidas, 0);
  const proprias = await withAppUser(
    B,
    async (c) =>
      (await c.query("update north_profiles set display_name = 'Bia' where user_id = $1", [B]))
        .rowCount,
  );
  assert.equal(proprias, 1); // (desfeito: withAppUser faz rollback)
});

test("north_app não cria nem apaga perfil (só o trigger cria; só a cascata apaga)", async () => {
  await assert.rejects(
    withAppUser(B, (c) => c.query("insert into north_profiles (user_id) values ($1)", [B])),
    /permission denied/,
  );
  await assert.rejects(
    withAppUser(B, (c) => c.query("delete from north_profiles where user_id = $1", [B])),
    /permission denied/,
  );
});

test("excluir a conta apaga em cascata: user → north_profiles → mensagens e lembranças", async () => {
  const C = await newUser("e", "Cascata Teste");
  await admin.query(
    `insert into north_messages (user_id, role, content) values ($1, 'user', 'x')`,
    [C],
  );
  await admin.query(
    `insert into north_memories (user_id, kind, summary) values ($1, 'contexto', 'teste')`,
    [C],
  );
  await admin.query(`delete from "user" where id = $1`, [C]);
  const sobras = await one(
    `select (select count(*) from north_profiles where user_id = $1)::int p,
            (select count(*) from north_messages where user_id = $1)::int m,
            (select count(*) from north_memories where user_id = $1)::int l`,
    [C],
  );
  assert.deepEqual(sobras, { p: 0, m: 0, l: 0 });
});
