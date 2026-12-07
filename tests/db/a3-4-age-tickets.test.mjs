// Testes de aceite da A3.4 (migration 0012): ticket de cadastro do 18+.
// Uso: E2E_DB_HOST=host.docker.internal node --test tests/db/a3-4-age-tickets.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { adminClient, appClient } from "../helpers/db.mjs";

const admin = await adminClient();
const app = await appClient();
const hashes = [];
const h = () => {
  const v = createHash("sha256").update(randomBytes(32)).digest("hex");
  hashes.push(v);
  return v;
};
after(async () => {
  await admin
    .query("delete from north_age_challenges where handle_hash = any($1)", [hashes])
    .catch(() => {});
  await admin.end();
  await app.end();
});

async function verified(ttl = 600) {
  const c = h();
  const t = h();
  await app.query("select north_age_challenge_create($1, 'test', 900)", [c]);
  const r = await app.query(
    "select north_age_challenge_complete($1, 'VERIFIED', 'test_verified', $2, $3) r",
    [c, t, ttl],
  );
  assert.equal(r.rows[0].r, "done");
  return { c, t };
}
const consume = async (t) =>
  (await app.query("select north_age_ticket_consume($1) r", [t])).rows[0].r;

test("migration 0012 registrada; tabela só com hashes e datas; north_app sem acesso direto", async () => {
  const r = await admin.query(
    "select count(*)::int n from north_meta.schema_migrations where version = '0012_a3_4_age_tickets.sql'",
  );
  assert.equal(r.rows[0].n, 1);
  const cols = (
    await admin.query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'north_age_tickets' order by ordinal_position",
    )
  ).rows.map((x) => x.column_name);
  // "bound" entrou na 0013 (A3.5): só sim/não, sem user_id
  assert.deepEqual(cols, ["ticket_hash", "challenge_hash", "created_at", "expires_at", "used_at", "bound"]);
  await assert.rejects(app.query("select * from north_age_tickets"), /permission denied/);
  await assert.rejects(
    app.query("select north_age_ticket_insert($1, $2, 600)", [h(), h()]),
    /permission denied/,
  );
});

test("VERIFIED emite ticket ligado ao desafio; outros resultados não podem emitir", async () => {
  const { c } = await verified();
  assert.equal(
    (await app.query("select ticket_issued from north_age_challenge_get($1)", [c])).rows[0]
      .ticket_issued,
    true,
  );
  const c2 = h();
  await app.query("select north_age_challenge_create($1, 'test', 900)", [c2]);
  await assert.rejects(
    app.query("select north_age_challenge_complete($1, 'NOT_ELIGIBLE', 'x', $2, 600)", [c2, h()]),
    /ticket só para VERIFIED/,
  );
  assert.equal(
    (
      await app.query(
        "select north_age_challenge_complete($1, 'NOT_ELIGIBLE', 'test_not_eligible', null, 600) r",
        [c2],
      )
    ).rows[0].r,
    "done",
  );
  assert.equal(
    (await app.query("select ticket_issued from north_age_challenge_get($1)", [c2])).rows[0]
      .ticket_issued,
    false,
  );
});

test("ticket válido é aceito uma vez; repetido é recusado", async () => {
  const { t } = await verified();
  assert.equal(await consume(t), "ok");
  assert.equal(await consume(t), "used");
});

test("ticket vencido é recusado", async () => {
  const { t } = await verified();
  await admin.query(
    "update north_age_tickets set expires_at = now() - interval '1 second' where ticket_hash = $1",
    [t],
  );
  assert.equal(await consume(t), "expired");
});

test("ticket alterado ou forjado é recusado", async () => {
  const { t } = await verified();
  const alterado = (t[0] === "a" ? "b" : "a") + t.slice(1);
  assert.equal(await consume(alterado), "not_found");
  assert.equal(await consume("ticket-em-claro"), "not_found");
  assert.equal(await consume(null), "not_found");
  assert.equal(await consume(t), "ok");
});

test("ticket de revisão sai uma única vez e só para desafio VERIFIED", async () => {
  const c = h();
  await app.query("select north_age_challenge_create($1, 'test', 900)", [c]);
  await app.query(
    "select north_age_challenge_complete($1, 'INCONCLUSIVE', 'test_inconclusive', null, 600)",
    [c],
  );
  assert.equal(
    (await app.query("select north_age_ticket_issue($1, $2, 600) ok", [c, h()])).rows[0].ok,
    false,
  );
  await admin.query("update north_age_challenges set status = 'VERIFIED' where handle_hash = $1", [
    c,
  ]);
  assert.equal(
    (await app.query("select north_age_ticket_issue($1, $2, 600) ok", [c, h()])).rows[0].ok,
    true,
  );
  assert.equal(
    (await app.query("select north_age_ticket_issue($1, $2, 600) ok", [c, h()])).rows[0].ok,
    false,
  );
});

test("a limpeza do desafio leva o ticket junto", async () => {
  const { c, t } = await verified();
  await admin.query(
    "update north_age_challenges set expires_at = now() - interval '3 days', completed_at = now() - interval '3 days' where handle_hash = $1",
    [c],
  );
  await admin.query("select north_age_cleanup(interval '24 hours')");
  assert.equal(
    (await admin.query("select count(*)::int n from north_age_tickets where ticket_hash = $1", [t]))
      .rows[0].n,
    0,
  );
});
