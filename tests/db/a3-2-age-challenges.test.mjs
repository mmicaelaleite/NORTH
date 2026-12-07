// Testes de aceite da A3.2 (migration 0010): desafio temporário do 18+.
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a3-2-age-challenges.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { adminClient, appClient } from "../helpers/db.mjs";

const admin = await adminClient();
const app = await appClient();
const hashes = [];
const newHash = () => {
  const h = createHash("sha256").update(randomBytes(32)).digest("hex");
  hashes.push(h);
  return h;
};
after(async () => {
  await admin
    .query("delete from north_age_challenges where handle_hash = any($1)", [hashes])
    .catch(() => {});
  await admin.end();
  await app.end();
});
const create = async (h, ttl = 900, method = "test") =>
  (await app.query("select north_age_challenge_create($1, $2, $3) e", [h, method, ttl])).rows[0].e;
const get = async (h) =>
  (await app.query("select * from north_age_challenge_get($1)", [h])).rows[0];
// 0012 (A3.4): a conclusão recebe o hash do ticket (só para VERIFIED) e a validade dele
const complete = async (h, outcome, reason = "test_ok") =>
  (
    await app.query("select north_age_challenge_complete($1, $2, $3, $4, 600) r", [
      h,
      outcome,
      reason,
      outcome === "VERIFIED" ? newHash() : null,
    ])
  ).rows[0].r;

test("migration 0010 registrada e limpeza diária agendada", async () => {
  const r = await admin.query(
    "select count(*)::int n from north_meta.schema_migrations where version = '0010_a3_2_age_challenges.sql'",
  );
  assert.equal(r.rows[0].n, 1);
  const job = (
    await admin.query("select schedule, command from cron.job where jobname = 'north-age-cleanup'")
  ).rows;
  assert.equal(job.length, 1);
  assert.equal(job[0].schedule, "15 6 * * *");
  assert.match(job[0].command, /north_age_cleanup\(interval '24 hours'\)/);
});

test("a tabela não tem nenhuma coluna para dado pessoal ou de documento", async () => {
  const cols = (
    await admin.query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'north_age_challenges' order by ordinal_position",
    )
  ).rows.map((r) => r.column_name);
  assert.deepEqual(cols, [
    "handle_hash",
    "method",
    "status",
    "reason",
    "created_at",
    "expires_at",
    "completed_at",
  ]);
});

test("north_app não lê a tabela direto; só pelas funções", async () => {
  await assert.rejects(app.query("select * from north_age_challenges"), /permission denied/);
  await assert.rejects(
    app.query("select north_age_cleanup(interval '1 day')"),
    /permission denied/,
  );
});

test("desafio nasce PENDENTE com validade curta; só o hash é aceito como identificador", async () => {
  const h = newHash();
  const e = await create(h, 900);
  const g = await get(h);
  assert.equal(g.status, "PENDING");
  assert.equal(g.method, "test");
  assert.ok(Math.abs(e.getTime() - Date.now() - 900_000) < 60_000);
  await assert.rejects(create("identificador-em-claro", 900), /check constraint/);
  await assert.rejects(create(newHash(), 30), /validade/);
  await assert.rejects(create(newHash(), 7200), /validade/);
});

test("conclui uma vez só (proteção contra repetição)", async () => {
  const h = newHash();
  await create(h);
  assert.equal(await complete(h, "VERIFIED"), "done");
  assert.equal((await get(h)).status, "VERIFIED");
  assert.equal(await complete(h, "NOT_ELIGIBLE"), "not_pending");
  assert.equal((await get(h)).status, "VERIFIED");
  assert.equal(await complete(newHash(), "VERIFIED"), "not_found");
  await assert.rejects(complete(h, "REVOKED"), /resultado inválido/);
});

test("desafio vencido não conclui e vira EXPIRED", async () => {
  const h = newHash();
  await create(h);
  await admin.query(
    "update north_age_challenges set expires_at = now() - interval '1 second' where handle_hash = $1",
    [h],
  );
  assert.equal(await complete(h, "VERIFIED"), "expired");
  assert.equal((await get(h)).status, "EXPIRED");
});

test("limpeza remove só os encerrados há mais do prazo", async () => {
  const velho = newHash();
  const novo = newHash();
  await create(velho);
  await create(novo);
  await admin.query(
    "update north_age_challenges set expires_at = now() - interval '2 days' where handle_hash = $1",
    [velho],
  );
  await admin.query("select north_age_cleanup(interval '24 hours')");
  assert.equal(await get(velho), undefined);
  assert.ok(await get(novo));
});
