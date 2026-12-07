// A3.11 — o primeiro login pelo Google passa pelo mesmo gancho da A3.5 (cadastro exige ticket 18+).
//
// O Google continua DESLIGADO no app (A2.8; religar é decisão do humano). Para provar a regra sem
// falar com o Google, este teste monta, no próprio processo, um Better Auth com os MESMOS ganchos do
// app (`auth.options.databaseHooks`, src/server/auth.ts) e um provedor Google cujo token é aceito
// sem rede (verifyIdToken/getUserInfo de teste). O banco é o local, o mesmo do app; o ticket vem da
// verificação 18+ de verdade (adaptador de teste do app no Docker).
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/google-18.test.mjs
import "../../scripts/test-loader.mjs";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient, urls } from "../helpers/db.mjs";
import { ageTicket, browser } from "../helpers/users.mjs";

process.env.DATABASE_URL = urls.app; // north_app no Postgres local (mesmo papel do app)
const { betterAuth } = await import("better-auth");
const { auth } = await import("../../src/server/auth.ts");
const { getPool } = await import("../../src/server/db.ts");

const admin = await adminClient();
const emails = [];
after(async () => {
  await admin.query(`delete from "user" where email = any($1) and email like '%@north.local'`, [
    emails,
  ]);
  await admin.end();
  await getPool().end();
});

function googleDeTeste(email, hooks = auth.options.databaseHooks) {
  const sub = `google-teste-${randomBytes(6).toString("hex")}`;
  return betterAuth({
    database: getPool(),
    baseURL: "http://localhost:8080",
    secret: randomBytes(32).toString("hex"),
    advanced: { database: { generateId: "uuid" } },
    socialProviders: {
      google: {
        clientId: "cliente-de-teste",
        clientSecret: "segredo-de-teste",
        verifyIdToken: async () => true,
        getUserInfo: async () => ({
          user: { id: sub, email, name: "Google Teste", emailVerified: true, image: undefined },
          data: { sub },
        }),
      },
    },
    databaseHooks: hooks, // por padrão, os MESMOS ganchos do app
  });
}

async function primeiroLoginGoogle(cookie, hooks) {
  const email = `teste.google18.${Date.now()}${randomBytes(2).toString("hex")}@north.local`;
  emails.push(email);
  const res = await googleDeTeste(email, hooks).api.signInSocial({
    body: { provider: "google", idToken: { token: "token-de-teste" } },
    headers: new Headers(cookie ? { cookie } : {}),
    asResponse: true,
  });
  const body = await res.json().catch(() => ({}));
  const rows = (
    await admin.query(
      `select u.id, s.age_status, s.age_status_reason,
              (select count(*)::int from account a where a."userId" = u.id and a."providerId" = 'google') google
         from "user" u left join north_account_state s on s.user_id = u.id where u.email = $1`,
      [email],
    )
  ).rows;
  return { status: res.status, body, rows };
}

test("os ganchos usados aqui são os do app (cadastro e sessão)", () => {
  assert.equal(typeof auth.options.databaseHooks?.user?.create?.before, "function");
  assert.equal(typeof auth.options.databaseHooks?.user?.create?.after, "function");
});

test("primeiro login pelo Google SEM ticket 18+: recusado e nenhuma conta criada", async () => {
  const r = await primeiroLoginGoogle(null);
  assert.ok(r.status >= 400, `HTTP ${r.status}`);
  assert.equal(r.rows.length, 0);
});

test("primeiro login pelo Google com ticket forjado: recusado e nenhuma conta criada", async () => {
  const r = await primeiroLoginGoogle(`north_age_ticket=${randomBytes(32).toString("base64url")}`);
  assert.ok(r.status >= 400, `HTTP ${r.status}`);
  assert.equal(r.rows.length, 0);
});

test("primeiro login pelo Google COM ticket 18+ válido: conta criada com 18+ VERIFIED; o ticket não serve de novo", async () => {
  const b = browser();
  await ageTicket(b);
  const cookie = `north_age_ticket=${b.jar.get("north_age_ticket")}`;
  const r = await primeiroLoginGoogle(cookie);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.equal(r.rows.length, 1);
  assert.deepEqual(
    { age: r.rows[0].age_status, reason: r.rows[0].age_status_reason, google: r.rows[0].google },
    { age: "VERIFIED", reason: "signup_ticket", google: 1 },
  );
  const de_novo = await primeiroLoginGoogle(cookie);
  assert.ok(de_novo.status >= 400);
  assert.equal(de_novo.rows.length, 0);
});

test("controle: sem os ganchos da North, o mesmo login sem ticket CRIARIA a conta (o teste enxerga a falha)", async () => {
  const r = await primeiroLoginGoogle(null, {});
  assert.equal(r.status, 200);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].age_status, "NOT_STARTED", "e ela nasceria sem 18+");
});
