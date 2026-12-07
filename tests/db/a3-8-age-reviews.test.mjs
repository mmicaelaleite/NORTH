// Testes de aceite da A3.8 (migration 0014): fila de revisão do 18+, sem anexo.
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a3-8-age-reviews.test.mjs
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

async function user(role = "user") {
  const id = randomUUID();
  users.push(id);
  await admin.query(
    `insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ($1, 'Op', $2, true, now(), now())`,
    [id, `teste.rev.${id}@north.local`],
  );
  await admin.query("update north_account_state set role = $2 where user_id = $1", [id, role]);
  return id;
}
async function challenge(outcome) {
  const c = h();
  await app.query("select north_age_challenge_create($1, 'test', 900)", [c]);
  await app.query("select north_age_challenge_complete($1, $2, 'test_x', $3, 600)", [
    c,
    outcome,
    outcome === "VERIFIED" ? h() : null,
  ]);
  return c;
}
const request = async (c) =>
  (await app.query("select north_age_review_request($1) r", [c])).rows[0].r;
const get = async (c) =>
  (await app.query("select * from north_age_challenge_get($1)", [c])).rows[0];

test("migration 0014 registrada; tabela sem nenhum campo para documento; app sem acesso direto", async () => {
  const r = await admin.query(
    "select count(*)::int n from north_meta.schema_migrations where version = '0014_a3_8_age_reviews.sql'",
  );
  assert.equal(r.rows[0].n, 1);
  const cols = (
    await admin.query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'north_age_reviews' order by ordinal_position",
    )
  ).rows.map((x) => x.column_name);
  assert.deepEqual(cols, [
    "review_id",
    "challenge_hash",
    "requested_at",
    "decided_at",
    "decision",
    "decided_by",
    "reason",
  ]);
  await assert.rejects(app.query("select * from north_age_reviews"), /permission denied/);
});

test("pedido só para INCONCLUSIVE ou NOT_ELIGIBLE, uma vez", async () => {
  const inc = await challenge("INCONCLUSIVE");
  assert.equal((await get(inc)).review, "none");
  assert.equal(await request(inc), "requested");
  assert.equal(await request(inc), "already");
  assert.equal((await get(inc)).review, "pending");
  assert.equal(await request(await challenge("NOT_ELIGIBLE")), "requested");
  assert.equal(await request(await challenge("VERIFIED")), "not_allowed");
  assert.equal(await request(h()), "not_found");
});

test("fila e decisão só para administrador ativo, com código de motivo", async () => {
  const comum = await user("user");
  const suporte = await user("support");
  const adm = await user("admin");
  await assert.rejects(
    app.query("select * from north_age_review_queue($1)", [comum]),
    /só administrador/,
  );
  await assert.rejects(
    app.query("select * from north_age_review_queue($1)", [suporte]),
    /só administrador/,
  );
  const c = await challenge("INCONCLUSIVE");
  await request(c);
  const fila = (await app.query("select * from north_age_review_queue($1)", [adm])).rows;
  const item = fila.find((x) => x.status === "INCONCLUSIVE" && x.method === "test");
  assert.ok(item?.review_id);
  assert.deepEqual(Object.keys(item).sort(), [
    "method",
    "reason",
    "requested_at",
    "review_id",
    "status",
  ]);
  await assert.rejects(
    app.query("select north_age_review_decide($1, $2, 'VERIFIED', 'ok')", [item.review_id, comum]),
    /só administrador/,
  );
  await assert.rejects(
    app.query("select north_age_review_decide($1, $2, 'VERIFIED', 'Texto Livre')", [
      item.review_id,
      adm,
    ]),
    /motivo inválido/,
  );
  await admin.query("update north_account_state set account_status = 'locked' where user_id = $1", [
    adm,
  ]);
  await assert.rejects(
    app.query("select north_age_review_decide($1, $2, 'VERIFIED', 'ok')", [item.review_id, adm]),
    /só administrador/,
  );
});

test("aprovada: desafio vira VERIFIED, ticket sai uma vez; decisão registrada e única", async () => {
  const adm = await user("admin");
  const c = await challenge("NOT_ELIGIBLE");
  await request(c);
  const { review_id } = (
    await admin.query("select review_id from north_age_reviews where challenge_hash = $1", [c])
  ).rows[0];
  const ok = await app.query(
    "select north_age_review_decide($1, $2, 'VERIFIED', 'documento_conferido') ok",
    [review_id, adm],
  );
  assert.equal(ok.rows[0].ok, true);
  const g = await get(c);
  assert.equal(g.status, "VERIFIED");
  assert.equal(g.review, "decided");
  const rec = (
    await admin.query(
      "select decision, decided_by, reason from north_age_reviews where review_id = $1",
      [review_id],
    )
  ).rows[0];
  assert.deepEqual(rec, { decision: "VERIFIED", decided_by: adm, reason: "documento_conferido" });
  assert.equal(
    (
      await app.query("select north_age_review_decide($1, $2, 'NOT_ELIGIBLE', 'x') ok", [
        review_id,
        adm,
      ])
    ).rows[0].ok,
    false,
  );
  assert.equal(
    (await app.query("select north_age_ticket_issue($1, $2, 600) ok", [c, h()])).rows[0].ok,
    true,
  );
});

test("limpeza não apaga desafio com revisão pendente", async () => {
  const c = await challenge("INCONCLUSIVE");
  await request(c);
  await admin.query(
    "update north_age_challenges set expires_at = now() - interval '3 days', completed_at = now() - interval '3 days' where handle_hash = $1",
    [c],
  );
  await admin.query("select north_age_cleanup(interval '24 hours')");
  assert.ok(await get(c));
});
