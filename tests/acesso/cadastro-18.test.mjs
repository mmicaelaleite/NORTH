// A3.5 — o cadastro exige ticket 18+, chamado direto no endpoint (sem a tela), contra app e banco LOCAIS.
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/cadastro-18.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient } from "../helpers/db.mjs";
import { ageTicket, assertAppUp, authRequest, browser } from "../helpers/users.mjs";

await assertAppUp();
const admin = await adminClient();
const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;
const emails = [];
after(async () => {
  await admin.query(`delete from "user" where email = any($1) and email like '%@north.local'`, [
    emails,
  ]);
  await admin.end();
});

let n = 0;
async function signUp(b, extra = {}) {
  const email = `teste.c18${++n}.${stamp}@north.local`;
  emails.push(email);
  const r = await authRequest(
    b,
    "/api/auth/sign-up/email",
    {
      method: "POST",
      body: {
        email,
        password: `t-${randomBytes(12).toString("base64url")}`,
        name: "Teste Idade",
        ...extra,
      },
    },
    { ageTicket: false },
  );
  const body = await r.json().catch(() => ({}));
  const rows = (await admin.query(`select id from "user" where email = $1`, [email])).rows;
  return { status: r.status, code: body.code, rows, email };
}

test("sem ticket: recusado e nenhuma linha criada", async () => {
  const r = await signUp(browser());
  assert.equal(r.status, 403);
  assert.equal(r.code, "AGE_VERIFICATION_REQUIRED");
  assert.equal(r.rows.length, 0);
});

test("campos de idade enviados pelo navegador são ignorados (adult_verified, ageStatus, nascimento)", async () => {
  const r = await signUp(browser(), {
    adult_verified: true,
    adultVerified: true,
    ageStatus: "VERIFIED",
    birthDate: "1990-01-01",
  });
  assert.equal(r.status, 403);
  assert.equal(r.rows.length, 0);
});

test("ticket forjado: recusado e nenhuma linha criada", async () => {
  const b = browser();
  b.jar.set("north_age_ticket", randomBytes(32).toString("base64url"));
  const r = await signUp(b);
  assert.equal(r.status, 403);
  assert.equal(r.code, "AGE_VERIFICATION_EXPIRED");
  assert.equal(r.rows.length, 0);
});

test("ticket vencido: recusado e nenhuma linha criada", async () => {
  const b = browser();
  await ageTicket(b);
  await admin.query(
    "update north_age_tickets set expires_at = now() - interval '1 second' where used_at is null and created_at > now() - interval '1 minute'",
  );
  const r = await signUp(b);
  assert.equal(r.status, 403);
  assert.equal(r.rows.length, 0);
});

test("não elegível (menor confirmado): não recebe ticket e o cadastro é recusado", async () => {
  const b = browser();
  const v = await ageTicket(b, { outcome: "NOT_ELIGIBLE" });
  assert.equal(v.status, "NOT_ELIGIBLE");
  assert.equal(b.jar.has("north_age_ticket"), false);
  const r = await signUp(b);
  assert.equal(r.status, 403);
  assert.equal(r.rows.length, 0);
});

test("ticket válido: cria a conta com 18+ VERIFIED; o mesmo ticket não cria uma segunda", async () => {
  const b = browser();
  await ageTicket(b);
  const ticket = b.jar.get("north_age_ticket");
  const r = await signUp(b, { adult_verified: false });
  assert.equal(r.status, 200);
  assert.equal(r.rows.length, 1);
  const st = (
    await admin.query(
      "select age_status, age_status_reason from north_account_state where user_id = $1",
      [r.rows[0].id],
    )
  ).rows[0];
  assert.deepEqual(st, { age_status: "VERIFIED", age_status_reason: "signup_ticket" });
  assert.equal((await b.request("/api/history")).status, 200, "a conta nova conversa");
  const outro = browser();
  outro.jar.set("north_age_ticket", ticket);
  const repetido = await signUp(outro);
  assert.equal(repetido.status, 403);
  assert.equal(repetido.rows.length, 0);
});

test("conta sem 18+ VERIFIED não chega à IA (guarda central, DEC-019)", async () => {
  const b = browser();
  await ageTicket(b);
  const r = await signUp(b);
  assert.equal(r.status, 200);
  for (const age of ["NOT_STARTED", "PENDING", "INCONCLUSIVE", "NOT_ELIGIBLE", "EXPIRED"]) {
    await admin.query("update north_account_state set age_status = $2 where user_id = $1", [
      r.rows[0].id,
      age,
    ]);
    const chat = await b.request("/api/chat", { method: "POST", body: { message: "oi" } });
    assert.equal(chat.status, 403, `chat com 18+ ${age}`);
    assert.equal((await b.request("/api/history")).status, 403, `history com 18+ ${age}`);
  }
});
