// A2.8 — Google desligado: a opção não aparece e o login/callback do Google recusam (pelo endpoint).
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/google.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { adminClient } from "../helpers/db.mjs";
import { authRequest, browser, assertAppUp } from "../helpers/users.mjs";

await assertAppUp();
const admin = await adminClient();
after(() => admin.end());
const contar = async () =>
  (
    await admin.query(
      `select (select count(*) from account where "providerId" = 'google')::int g, (select count(*) from session)::int s`,
    )
  ).rows[0];

test("a tela de login é informada de que o Google está desligado", async () => {
  const r = await browser().request("/api/auth-options");
  assert.equal(r.status, 200);
  // desde a A3.7 a resposta também lista os métodos 18+ (ageMethods)
  assert.equal((await r.json()).google, false);
});

test("login pelo Google é recusado e não cria conta nem sessão", async () => {
  const antes = await contar();
  const r = await authRequest(browser(), "/api/auth/sign-in/social", {
    method: "POST",
    body: { provider: "google", callbackURL: "/" },
  });
  const body = await r.json().catch(() => ({}));
  assert.ok(r.status >= 400 && r.status < 500, `HTTP ${r.status}`);
  assert.ok(!body.url, "não pode devolver endereço do Google para redirecionar");
  assert.deepEqual(await contar(), antes);
});

test("retorno (callback) do Google é recusado e não cria conta nem sessão", async () => {
  const antes = await contar();
  for (const method of ["GET", "POST"]) {
    const r = await browser().request("/api/auth/callback/google?code=falso&state=falso", {
      method,
      redirect: "manual",
    });
    await r.text();
    const sessao =
      (r.headers.get("set-cookie") ?? "").includes("session_token=") &&
      !/session_token=;/.test(r.headers.get("set-cookie") ?? "");
    assert.ok(!sessao, `${method}: abriu sessão`);
    assert.ok(r.status >= 300, `${method}: HTTP ${r.status}`);
    let destino = r.headers.get("location") ?? "";
    // POST (form_post do OAuth): o Better Auth repassa para o GET do mesmo callback; segue-se esse passo.
    if (method === "POST" && /\/callback\/google/.test(destino)) {
      const seguinte = await browser().request(
        new URL(destino).pathname + new URL(destino).search,
        {
          redirect: "manual",
        },
      );
      await seguinte.text();
      destino = seguinte.headers.get("location") ?? "";
    }
    if (r.status >= 300 && r.status < 400) assert.match(destino, /error/i, `${method}: ${destino}`);
  }
  assert.deepEqual(await contar(), antes);
});
