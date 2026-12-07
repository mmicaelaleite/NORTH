// A2.6 — Confirmação de e-mail pelo Mailpit (fluxo real do Better Auth, pelo endpoint).
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_MAILPIT_URL=http://host.docker.internal:8025 \
//        E2E_DB_HOST=host.docker.internal node --test tests/acesso/email.test.mjs
// No ambiente local a confirmação é opcional (NORTH_ENV=local); em produção ela é obrigatória
// (regra provada em src/server/env.test.ts e src/server/access.test.ts). Aqui se prova o caminho do e-mail.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient } from "../helpers/db.mjs";
import { APP_URL, authRequest, browser, assertAppUp } from "../helpers/users.mjs";

const MAILPIT = process.env.E2E_MAILPIT_URL || "http://localhost:8025";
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

async function waitMail(to, subject) {
  for (let i = 0; i < 20; i++) {
    const box = await (
      await fetch(
        `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to} subject:"${subject}"`)}`,
      )
    ).json();
    if (box.messages?.length)
      return (await fetch(`${MAILPIT}/api/v1/message/${box.messages[0].ID}`)).json();
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

test("A2.6 confirmação de e-mail: o link chega pelo Mailpit e marca o e-mail como confirmado", async () => {
  const email = `teste.email.${stamp}@north.local`;
  emails.push(email);
  const b = browser();
  const r = await authRequest(b, "/api/auth/sign-up/email", {
    method: "POST",
    body: { email, password: `t-${randomBytes(12).toString("base64url")}`, name: "Email Teste" },
  });
  assert.equal(r.status, 200);
  await r.text();
  const verified = async () =>
    (await admin.query(`select "emailVerified" v from "user" where email = $1`, [email])).rows[0].v;
  assert.equal(await verified(), false);

  const pedido = await authRequest(b, "/api/auth/send-verification-email", {
    method: "POST",
    body: { email, callbackURL: "/" },
  });
  assert.equal(pedido.status, 200);
  await pedido.text();

  const msg = await waitMail(email, "North — confirme seu e-mail");
  assert.ok(msg, "o e-mail de confirmação não chegou ao Mailpit");
  const raw = msg.Text?.match(/https?:\/\/\S+verify-email\S+/)?.[0];
  assert.ok(raw, "o e-mail não tem o link de confirmação");
  // o link usa BETTER_AUTH_URL (localhost do Windows); de dentro do container troca-se só o host
  const link = new URL(new URL(raw).pathname + new URL(raw).search, APP_URL).href;
  const res = await fetch(link, { redirect: "manual" });
  assert.ok([200, 302].includes(res.status), `HTTP ${res.status}`);
  await res.text();
  assert.equal(await verified(), true);
});

test("A2.6 link de confirmação adulterado não confirma nada", async () => {
  const email = `teste.email2.${stamp}@north.local`;
  emails.push(email);
  const b = browser();
  const r = await authRequest(b, "/api/auth/sign-up/email", {
    method: "POST",
    body: { email, password: `t-${randomBytes(12).toString("base64url")}`, name: "Email Teste" },
  });
  await r.text();
  const res = await fetch(`${APP_URL}/api/auth/verify-email?token=token-falso&callbackURL=/`, {
    redirect: "manual",
  });
  await res.text();
  const v = (await admin.query(`select "emailVerified" v from "user" where email = $1`, [email]))
    .rows[0].v;
  assert.equal(v, false);
});
