// A2.7 — Recuperação de senha e limite de tentativas (BL §2.2, §8.1), pelo endpoint do login.
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_MAILPIT_URL=http://host.docker.internal:8025 \
//        E2E_DB_HOST=host.docker.internal node --test tests/acesso/senha.test.mjs
// Leva ~1 min: o Better Auth limita pedidos de nova senha a 3 por minuto e login a 3 por 10 s (por IP);
// authRequest() espera a vez quando recebe 429. Nunca imprime senha nem token.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient } from "../helpers/db.mjs";
import { authRequest, browser, assertAppUp } from "../helpers/users.mjs";

const MAILPIT = process.env.E2E_MAILPIT_URL || "http://localhost:8025";
await assertAppUp();
const admin = await adminClient();
const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;
const email = `teste.senha.${stamp}@north.local`;
const ninguem = `ninguem.${stamp}@north.local`;
let password = `t-${randomBytes(12).toString("base64url")}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  const r = await authRequest(browser(), "/api/auth/sign-up/email", {
    method: "POST",
    body: { email, password, name: "Senha Teste" },
  });
  assert.equal(r.status, 200);
  await r.text();
});
after(async () => {
  await admin.query(`delete from "user" where email = $1 and email like '%@north.local'`, [email]);
  await admin.end();
});

/** Pede nova senha e devolve { status, body }. */
async function askReset(to) {
  const r = await authRequest(browser(), "/api/auth/request-password-reset", {
    method: "POST",
    body: { email: to, redirectTo: "/auth?modo=nova-senha" },
  });
  return { status: r.status, body: await r.json() };
}

/** Token do e-mail de nova senha mais recente para `to` (lido do Mailpit, nunca impresso). */
async function latestResetToken(to, notIn = []) {
  for (let i = 0; i < 20; i++) {
    const box = await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)
    ).json();
    for (const m of box.messages ?? []) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json();
      const token = msg.Text?.match(/reset-password\/([A-Za-z0-9_-]+)/)?.[1];
      if (token && !notIn.includes(token)) return token;
    }
    await sleep(500);
  }
  return null;
}

async function resetWith(token, newPassword) {
  const r = await authRequest(browser(), "/api/auth/reset-password", {
    method: "POST",
    body: { token, newPassword },
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function signIn(to, pass) {
  const r = await authRequest(browser(), "/api/auth/sign-in/email", {
    method: "POST",
    body: { email: to, password: pass },
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

const used = [];

test("pedido de nova senha: mesma resposta para e-mail com e sem conta (não revela quem tem conta)", async () => {
  const comConta = await askReset(email);
  const semConta = await askReset(ninguem);
  assert.equal(comConta.status, 200);
  assert.equal(semConta.status, comConta.status);
  assert.deepEqual(semConta.body, comConta.body);
});

test("link de nova senha vale 1 hora e só pode ser usado uma vez", async () => {
  const token = await latestResetToken(email);
  assert.ok(token, "o e-mail de nova senha não chegou");
  used.push(token);
  const v = (
    await admin.query(
      `select extract(epoch from ("expiresAt" - now()))::int s from verification where identifier = $1`,
      [`reset-password:${token}`],
    )
  ).rows[0];
  assert.ok(v && v.s > 3500 && v.s <= 3600, `validade: ${v?.s}s`);

  const nova = `t-${randomBytes(12).toString("base64url")}`;
  assert.equal((await resetWith(token, nova)).status, 200);
  const deNovo = await resetWith(token, `t-${randomBytes(12).toString("base64url")}`);
  assert.equal(deNovo.status, 400);
  assert.equal(deNovo.body.code, "INVALID_TOKEN");
  assert.equal((await signIn(email, password)).status, 401, "a senha antiga não pode mais entrar");
  assert.equal((await signIn(email, nova)).status, 200);
  password = nova;
});

test("link de nova senha vencido é recusado (no formulário e no link do e-mail)", async () => {
  assert.equal((await askReset(email)).status, 200);
  const token = await latestResetToken(email, used);
  assert.ok(token, "o segundo e-mail de nova senha não chegou");
  used.push(token);
  await admin.query(
    `update verification set "expiresAt" = now() - interval '1 minute' where identifier = $1`,
    [`reset-password:${token}`],
  );
  const r = await resetWith(token, `t-${randomBytes(12).toString("base64url")}`);
  assert.equal(r.status, 400);
  assert.equal(r.body.code, "INVALID_TOKEN");
  const link = await browser().request(`/api/auth/reset-password/${token}?callbackURL=/auth`, {
    redirect: "manual",
  });
  assert.equal(link.status, 302);
  assert.match(link.headers.get("location") ?? "", /error=INVALID_TOKEN/);
  assert.equal((await signIn(email, password)).status, 200, "a senha atual continua valendo");
});

test("login errado: mesma resposta para senha errada e para e-mail sem conta", async () => {
  const senhaErrada = await signIn(email, "senha-errada-123");
  const semConta = await signIn(ninguem, "senha-errada-123");
  assert.equal(senhaErrada.status, 401);
  assert.equal(semConta.status, 401);
  assert.deepEqual(semConta.body, senhaErrada.body);
});

test("excesso de tentativas de login: 429 igual para conta existente e inexistente; depois da janela, volta a responder", async () => {
  await sleep(11_000); // janela limpa (3 por 10 s)
  const tentar = async (to) => {
    const r = await browser().request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: to, password: "senha-errada-123" },
    });
    return {
      status: r.status,
      body: await r.json().catch(() => ({})),
      retry: r.headers.get("x-retry-after"),
    };
  };
  const respostas = [];
  for (let i = 0; i < 4; i++) respostas.push(await tentar(email));
  const bloqueadaComConta = respostas.find((r) => r.status === 429);
  assert.ok(bloqueadaComConta, `nenhum 429 em 4 tentativas: ${respostas.map((r) => r.status)}`);
  const bloqueadaSemConta = await tentar(ninguem);
  assert.equal(bloqueadaSemConta.status, 429);
  assert.deepEqual(bloqueadaSemConta.body, bloqueadaComConta.body);
  assert.ok(Number(bloqueadaComConta.retry) > 0, "sem X-Retry-After");
  await sleep(11_000);
  assert.equal((await tentar(email)).status, 401);
});
