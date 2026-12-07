// A3.3–A3.5, A3.7–A3.9 — verificação 18+ pelo endpoint, contra app e banco LOCAIS (adaptador de teste).
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/idade.test.mjs
// Cada teste usa um IP próprio (x-forwarded-for) para não somar no limite de tentativas dos outros.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient } from "../helpers/db.mjs";
import { APP_URL, assertAppUp } from "../helpers/users.mjs";

await assertAppUp();
const admin = await adminClient();
after(() => admin.end());
const ip = () => `198.51.100.${1 + Math.floor(Math.random() * 250)}`;

async function call(path, body, { from = ip(), cookie } = {}) {
  const headers = { "content-type": "application/json", origin: APP_URL, "x-forwarded-for": from };
  if (cookie) headers.cookie = cookie;
  const r = await fetch(`${APP_URL}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return {
    status: r.status,
    body: await r.json().catch(() => ({})),
    setCookie: r.headers.get("set-cookie") ?? "",
  };
}

test("A3.3 desafio pelo método de teste: abre, conclui uma vez e consulta", async () => {
  const from = ip();
  const c = await call("/api/age-verification/challenge", { method: "test" }, { from });
  assert.equal(c.status, 201);
  assert.match(c.body.challengeId, /^[A-Za-z0-9_-]{43}$/);
  const id = c.body.challengeId;
  const pendente = await call("/api/age-verification/status", { challengeId: id }, { from });
  assert.equal(pendente.body.status, "PENDING");
  const r = await call(
    "/api/age-verification/complete",
    { challengeId: id, evidence: { testOutcome: "VERIFIED" } },
    { from },
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "VERIFIED");
  const repetido = await call(
    "/api/age-verification/complete",
    { challengeId: id, evidence: { testOutcome: "VERIFIED" } },
    { from },
  );
  assert.equal(repetido.status, 409);
  const st = await call("/api/age-verification/status", { challengeId: id }, { from });
  assert.equal(st.body.status, "VERIFIED");
  // no banco, só o hash do identificador
  const n = (
    await admin.query("select count(*)::int n from north_age_challenges where handle_hash = $1", [
      id,
    ])
  ).rows[0].n;
  assert.equal(n, 0);
});

test("A3.3 método indisponível, identificador desconhecido e GET não suportado", async () => {
  const ind = await call("/api/age-verification/challenge", { method: "cin_ocr_face" });
  assert.equal(ind.status, 400);
  assert.equal(ind.body.code, "METHOD_UNAVAILABLE");
  const desc = await call("/api/age-verification/status", {
    challengeId: randomBytes(32).toString("base64url"),
  });
  assert.equal(desc.status, 404);
  const get = await fetch(`${APP_URL}/api/age-verification/status?challengeId=x`);
  assert.notEqual(get.status, 200);
  await get.text();
});

test("A3.3 limite de tentativas por IP na abertura de desafios", async () => {
  const from = ip();
  let last;
  for (let i = 0; i < 31; i++)
    last = await call("/api/age-verification/challenge", { method: "test" }, { from });
  assert.equal(last.status, 429);
  assert.equal(last.body.code, "TOO_MANY_ATTEMPTS");
  const outro = await call("/api/age-verification/challenge", { method: "test" });
  assert.equal(outro.status, 201);
});
