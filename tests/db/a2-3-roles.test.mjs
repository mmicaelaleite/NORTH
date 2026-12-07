// Testes de aceite da A2.3 (migration 0007_a2_3_roles): papéis user | support | admin.
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a2-3-roles.test.mjs
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient, withAppUser } from "../helpers/db.mjs";
import { setRole } from "../../scripts/admin/papel.mjs";

const admin = await adminClient();
const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;
const emails = [];
const one = async (sql, params) => (await admin.query(sql, params)).rows[0];

async function newUser(label) {
  const email = `teste.a23${label}.${stamp}@north.local`;
  emails.push(email);
  const id = (
    await one(`insert into "user" (name, email) values ('Teste', $1) returning id`, [email])
  ).id;
  return { id, email };
}
const role = async (id) =>
  await one("select role, role_reason from north_account_state where user_id = $1", [id]);

let A;
before(async () => {
  A = await newUser("a");
});
after(async () => {
  await admin.query(`delete from "user" where email = any($1::text[])`, [emails]);
  await admin.end();
});

test("migration 0007 registrada", async () => {
  const r = await one(
    "select count(*)::int n from north_meta.schema_migrations where version = '0007_a2_3_roles.sql'",
  );
  assert.equal(r.n, 1);
});

test("conta nova nasce com papel user", async () => {
  assert.deepEqual(await role(A.id), { role: "user", role_reason: "signup" });
});

test("ninguém se promove: north_app não altera o papel nem executa north_set_role", async () => {
  await assert.rejects(
    withAppUser(A.id, (c) =>
      c.query("update north_account_state set role = 'admin' where user_id = $1", [A.id]),
    ),
    /permission denied/,
  );
  await assert.rejects(
    withAppUser(A.id, (c) => c.query("select north_set_role($1, 'admin', 'teste')", [A.id])),
    /permission denied/,
  );
  assert.equal((await role(A.id)).role, "user");
});

test("north_app lê o próprio papel", async () => {
  const r = await withAppUser(
    A.id,
    async (c) => (await c.query("select role from north_account_state")).rows,
  );
  assert.deepEqual(r, [{ role: "user" }]);
});

test("script (setRole): sem confirmação não muda; com confirmação muda e registra o código de motivo", async () => {
  const B = await newUser("b");
  const seco = await setRole(admin, B.email.toUpperCase(), "admin", { dryRun: true });
  assert.deepEqual(seco, { userId: B.id, from: "user", to: "admin", dryRun: true });
  assert.equal((await role(B.id)).role, "user");
  const feito = await setRole(admin, B.email, "admin");
  assert.deepEqual(feito, { userId: B.id, from: "user", to: "admin", dryRun: false });
  assert.deepEqual(await role(B.id), { role: "admin", role_reason: "operator_script" });
  assert.equal((await setRole(admin, B.email, "support")).from, "admin");
});

test("script (setRole): papel inválido, motivo em texto livre e e-mail inexistente", async () => {
  await assert.rejects(setRole(admin, A.email, "dono"), /papel inválido/);
  await assert.rejects(setRole(admin, A.email, "admin", { reason: "porque sim" }), /código/);
  assert.equal(await setRole(admin, `ninguem.${stamp}@north.local`, "admin"), null);
  assert.equal((await role(A.id)).role, "user");
});
