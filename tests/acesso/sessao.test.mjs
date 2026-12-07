// Testes de sessão e de bloqueio (A2.10–A2.13, DEC-024), pelo endpoint, contra app e banco LOCAIS.
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/sessao.test.mjs
// Contas de teste @north.local, apagadas no fim. Nunca imprime senha nem dado pessoal.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient } from "../helpers/db.mjs";
import { APP_URL, authRequest, browser, assertAppUp } from "../helpers/users.mjs";

await assertAppUp();
const admin = await adminClient();
const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;
const emails = [];
after(async () => {
  await admin.query(
    `delete from "user" where email = any($1::text[]) and email like '%@north.local'`,
    [emails],
  );
  await admin.end();
});
const DAY = 24 * 60 * 60 * 1000;

async function signUp(label) {
  const email = `teste.sessao${label}.${stamp}@north.local`;
  emails.push(email);
  const password = `t-${randomBytes(12).toString("base64url")}`;
  const b = browser();
  const r = await authRequest(b, "/api/auth/sign-up/email", {
    method: "POST",
    body: { email, password, name: "Sessao Teste" },
  });
  assert.equal(r.status, 200, `cadastro ${label}`);
  await r.text();
  const id = (await admin.query(`select id from "user" where email = $1`, [email])).rows[0].id;
  return { b, email, password, id };
}

test("A2.10 sessão com mais de 30 dias desde o login é recusada, mesmo usada todo dia", async () => {
  const u = await signUp("velha");
  // a sessão foi usada (expiresAt no futuro), mas nasceu há 31 dias
  await admin.query(
    `update session set "createdAt" = now() - interval '31 days', "expiresAt" = now() + interval '6 days' where "userId" = $1`,
    [u.id],
  );
  const hist = await u.b.request("/api/history");
  assert.equal(hist.status, 401);
  await hist.text();
  const me = await u.b.request("/api/account/me");
  assert.equal(me.status, 401);
  await me.text();
  // quando o Better Auth tenta renovar uma sessão que já passou do limite, ela é encerrada
  await admin.query(
    `update session set "expiresAt" = now() + interval '1 hour' where "userId" = $1`,
    [u.id],
  );
  const gs = await u.b.request("/api/auth/get-session");
  const body = await gs.json().catch(() => null);
  assert.ok(gs.status === 401 || body === null, `get-session: HTTP ${gs.status}`);
});

test("A2.10 a renovação da sessão nunca passa de 30 dias desde o login", async () => {
  const u = await signUp("renova");
  // nasceu há 29,5 dias e está perto de vencer: o próximo uso dispara a renovação do Better Auth
  await admin.query(
    `update session set "createdAt" = now() - interval '29 days 12 hours', "expiresAt" = now() + interval '1 hour' where "userId" = $1`,
    [u.id],
  );
  const gs = await u.b.request("/api/auth/get-session");
  assert.equal(gs.status, 200);
  await gs.text();
  const { rows } = await admin.query(
    `select extract(epoch from ("expiresAt" - "createdAt"))::int s from session where "userId" = $1`,
    [u.id],
  );
  assert.equal(rows.length, 1);
  assert.ok(rows[0].s <= 30 * 24 * 60 * 60, `sessão vai até ${rows[0].s / 86400} dias`);
  assert.ok(rows[0].s > 29 * 24 * 60 * 60, "a renovação deveria ter acontecido (até o limite)");
});

test("A2.10 sessão nova continua com 7 dias sem uso", async () => {
  const u = await signUp("nova");
  const { rows } = await admin.query(
    `select extract(epoch from ("expiresAt" - "createdAt"))::int s from session where "userId" = $1`,
    [u.id],
  );
  assert.ok(Math.abs(rows[0].s - (7 * DAY) / 1000) < 120);
});

test("A2.11 suspensão tem data de término e, vencida, a conta volta a funcionar sozinha", async () => {
  const u = await signUp("escada");
  const until = (await admin.query("select north_account_suspend($1, 'admin_suspend') u", [u.id]))
    .rows[0].u;
  const h = Math.round((until.getTime() - Date.now()) / 36e5);
  assert.equal(h, 32, "1ª suspensão: 32 horas");
  // o prazo vence
  await admin.query(
    "update north_account_state set suspended_until = now() - interval '1 minute' where user_id = $1",
    [u.id],
  );
  const r = await authRequest(u.b, "/api/auth/sign-in/email", {
    method: "POST",
    body: { email: u.email, password: u.password },
  });
  assert.equal(r.status, 200);
  await r.text();
  const hist = await u.b.request("/api/history");
  assert.equal(hist.status, 200);
  await hist.text();
  const s = (
    await admin.query(
      "select account_status, suspension_count from north_account_state where user_id = $1",
      [u.id],
    )
  ).rows[0];
  assert.deepEqual(s, { account_status: "active", suspension_count: 1 });
});

test("A2.12 conta suspensa: o login é recusado, sem criar sessão, com a data de término", async () => {
  const u = await signUp("suspensa");
  const until = (await admin.query("select north_account_suspend($1, 'admin_suspend') u", [u.id]))
    .rows[0].u;
  const b = browser();
  const r = await authRequest(b, "/api/auth/sign-in/email", {
    method: "POST",
    body: { email: u.email, password: u.password },
  });
  const body = await r.json();
  assert.equal(r.status, 403);
  assert.equal(body.code, "ACCOUNT_SUSPENDED");
  assert.equal(new Date(body.suspendedUntil).getTime(), until.getTime());
  assert.ok(!/admin_suspend|motivo|reason/i.test(JSON.stringify(body)), "sem detalhe interno");
  assert.equal(
    (await admin.query(`select count(*)::int n from session where "userId" = $1`, [u.id])).rows[0]
      .n,
    0,
  );
  const hist = await b.request("/api/history");
  assert.equal(hist.status, 401);
  await hist.text();
});

test("A2.12 senha errada de conta suspensa continua a resposta comum (não revela a suspensão)", async () => {
  const u = await signUp("suspensa2");
  await admin.query("select north_account_suspend($1, 'admin_suspend')", [u.id]);
  const r = await authRequest(browser(), "/api/auth/sign-in/email", {
    method: "POST",
    body: { email: u.email, password: "senha-errada-123" },
  });
  assert.equal(r.status, 401);
  assert.equal((await r.json()).code, "INVALID_EMAIL_OR_PASSWORD");
});

/** Login direto, com cookie do aparelho e IP escolhidos (x-forwarded-for, aceito pelo login local). */
async function loginFrom({ device, ip }, email, password) {
  const headers = { "content-type": "application/json", origin: APP_URL, "x-forwarded-for": ip };
  if (device) headers.cookie = `north_device=${device}`;
  const r = await fetch(`${APP_URL}/api/auth/sign-in/email`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password }),
  });
  const set = /north_device=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1];
  return { status: r.status, body: await r.json().catch(() => ({})), device: set ?? device };
}
const ipDeTeste = () => `198.51.100.${1 + Math.floor(Math.random() * 250)}`;

test("A2.13 10 falhas seguidas bloqueiam o APARELHO (não a conta), com aviso de tentativas restantes", async () => {
  const alvo = await signUp("alvo");
  const outra = await signUp("outra");
  // cada tentativa vem de um IP diferente: só o cookie do aparelho acumula (e o limite de 3 por
  // 10 s do Better Auth, por IP, não interfere)
  let r = await loginFrom({ ip: ipDeTeste() }, alvo.email, "senha-errada-123");
  assert.equal(r.status, 401);
  assert.ok(r.device, "o login cria o cookie do aparelho");
  const device = r.device;
  const avisos = [];
  for (let n = 2; n <= 9; n++) {
    r = await loginFrom({ device, ip: ipDeTeste() }, alvo.email, "senha-errada-123");
    assert.equal(r.status, 401, `tentativa ${n}`);
    assert.equal(r.body.code, "INVALID_EMAIL_OR_PASSWORD");
    avisos.push(r.body.attemptsLeft);
  }
  assert.deepEqual(avisos, [undefined, undefined, undefined, 5, 4, 3, 2, 1]);
  r = await loginFrom({ device, ip: ipDeTeste() }, alvo.email, "senha-errada-123");
  assert.equal(r.status, 429);
  assert.equal(r.body.code, "DEVICE_BLOCKED");
  const horas = Math.round((new Date(r.body.blockedUntil).getTime() - Date.now()) / 36e5);
  assert.equal(horas, 32);

  // o aparelho bloqueado não entra nem com a senha certa, nem em outra conta
  for (const u of [alvo, outra]) {
    const x = await loginFrom({ device, ip: ipDeTeste() }, u.email, u.password);
    assert.equal(x.status, 429);
    assert.equal(x.body.code, "DEVICE_BLOCKED");
  }
  // a conta alvo NÃO é suspensa: entra de outro aparelho
  const outroAparelho = await loginFrom({ ip: ipDeTeste() }, alvo.email, alvo.password);
  assert.equal(outroAparelho.status, 200);
  const estado = (
    await admin.query("select account_status from north_account_state where user_id = $1", [
      alvo.id,
    ])
  ).rows[0].account_status;
  assert.equal(estado, "active");
});

test("A2.13 um acerto zera as falhas seguidas do aparelho", async () => {
  const u = await signUp("zera");
  let r = await loginFrom({ ip: ipDeTeste() }, u.email, "senha-errada-123");
  const device = r.device;
  for (let n = 0; n < 7; n++)
    r = await loginFrom({ device, ip: ipDeTeste() }, u.email, "senha-errada-123");
  assert.equal(r.body.attemptsLeft, 2);
  r = await loginFrom({ device, ip: ipDeTeste() }, u.email, u.password);
  assert.equal(r.status, 200);
  r = await loginFrom({ device, ip: ipDeTeste() }, u.email, "senha-errada-123");
  assert.equal(r.status, 401);
  assert.equal(r.body.attemptsLeft, undefined, "o contador recomeçou");
});
