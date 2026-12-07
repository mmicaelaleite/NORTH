// Aceite da F0.8: as fixtures criam 2 usuários pela API, fazem login e provam que um não lê
// os dados do outro (API e banco); ao final, as contas e os dados somem.
// Pré-requisitos: banco com migrations e app no ar (npm.cmd run dev). Não chama a IA.
// Uso (de dentro do container do agente):
//   E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//     node --test tests/helpers/fixtures.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { adminClient, appClient, withAppUser, localUrl } from "./db.mjs";
import { createTestUsers, browser } from "./users.mjs";

const users = createTestUsers();
let admin;
let A;
let B;

before(async () => {
  admin = await adminClient();
});
after(async () => {
  await users.cleanup();
  await admin.end();
});

const count = async (c, sql, params) => (await c.query(sql, params)).rows[0].n;

test("db.mjs recusa banco que não seja local", () => {
  assert.throws(
    () => localUrl("postgresql://u:***@db.exemplo.com:5432/north"),
    /recusado/,
  );
  assert.throws(
    () => localUrl("postgresql://u:***@localhost:5432/north?host=10.0.0.5"),
    /não é permitido/,
  );
  // Com E2E_DB_HOST definido, o host vira o permitido; sem ele, localhost passa.
  assert.ok(localUrl("postgresql://u:***@localhost:5432/north").includes(":5432/north"));
});

test("cria 2 usuários pela API (cadastro abre sessão) com ids UUID no banco", async () => {
  A = await users.create("a");
  B = await users.create("b");
  for (const u of [A, B]) {
    assert.match(u.id, /^[0-9a-f-]{36}$/);
    assert.ok(u.email.endsWith("@north.local"));
    const row = (await admin.query('select email from "user" where id = $1', [u.id])).rows[0];
    assert.equal(row?.email, u.email);
    const h = await (await u.request("/api/history")).json();
    assert.equal(h.account, u.email, "cadastro deveria abrir sessão");
  }
});

test("login: senha errada 401, senha certa 200, sair encerra a sessão", async () => {
  assert.equal((await A.signIn("senha-errada-000")).status, 401);
  assert.equal((await A.signOut()).ok, true);
  // Sem sessão, /api/history é 401 (A1.3, rota privada).
  assert.equal((await A.request("/api/history")).status, 401);
  const r = await A.signIn();
  assert.equal(r.status, 200);
  assert.equal((await (await A.request("/api/history")).json()).account, A.email);
  assert.equal((await B.signIn()).status, 200);
});

test("um usuário não lê dados do outro — banco (RLS como north_app)", async () => {
  // A grava 2 mensagens pela própria sessão de banco (como o withUser do servidor).
  await withAppUser(
    A.id,
    async (c) => {
      await c.query(
        "insert into north_messages (user_id, role, content) values ($1,'user','[teste F0.8] mensagem de A'), ($1,'north','[teste F0.8] resposta para A')",
        [A.id],
      );
    },
    { commit: true },
  );
  assert.equal(await count(admin, "select count(*)::int n from north_messages where user_id = $1", [A.id]), 2);

  // A vê as próprias 2; B não vê nenhuma de A; sem contexto ninguém vê nada.
  assert.equal(await withAppUser(A.id, (c) => count(c, "select count(*)::int n from north_messages")), 2);
  assert.equal(await withAppUser(B.id, (c) => count(c, "select count(*)::int n from north_messages")), 0);
  assert.equal(
    await withAppUser(B.id, (c) => count(c, "select count(*)::int n from north_messages where user_id = $1", [A.id])),
    0,
  );
  const app = await appClient();
  try {
    assert.equal(await count(app, "select count(*)::int n from north_messages"), 0);
  } finally {
    await app.end();
  }

  // B não grava em nome de A, nem altera/apaga as linhas de A.
  await assert.rejects(
    withAppUser(B.id, (c) =>
      c.query("insert into north_messages (user_id, role, content) values ($1,'user','x')", [A.id]),
    ),
    /row-level security/,
  );
  const mexidas = await withAppUser(
    B.id,
    async (c) =>
      (await c.query("update north_messages set content = 'x' where user_id = $1", [A.id])).rowCount +
      (await c.query("delete from north_messages where user_id = $1", [A.id])).rowCount,
    { commit: true },
  );
  assert.equal(mexidas, 0);
  assert.equal(await count(admin, "select count(*)::int n from north_messages where user_id = $1", [A.id]), 2);
});

test("um usuário não lê dados do outro — API (/api/history)", async () => {
  const hA = await (await A.request("/api/history")).json();
  const hB = await (await B.request("/api/history")).json();
  assert.equal(hA.account, A.email);
  assert.equal(hA.messages.length, 2);
  assert.equal(hB.account, B.email);
  assert.equal(hB.messages.length, 0);
  // Visitante sem sessão: 401 e nenhum dado (A1.3).
  const anonRes = await browser().request("/api/history");
  assert.equal(anonRes.status, 401);
  const anon = await anonRes.json();
  assert.equal(anon.account, undefined);
  assert.equal(anon.messages, undefined);
});

test("cleanup() remove só as contas do lote e, em cascata, os dados delas", async () => {
  const ids = [A.id, B.id];
  const removidas = await users.cleanup();
  assert.equal(removidas, 2);
  assert.equal(await count(admin, 'select count(*)::int n from "user" where id = any($1)', [ids]), 0);
  assert.equal(await count(admin, "select count(*)::int n from north_messages where user_id = any($1)", [ids]), 0);
  assert.equal(await count(admin, "select count(*)::int n from session where \"userId\" = any($1)", [ids]), 0);
  assert.equal(await users.cleanup(), 0, "segunda limpeza não tem o que apagar");
});
