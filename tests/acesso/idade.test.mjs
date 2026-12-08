// A3.3–A3.5, A3.7–A3.9 — verificação 18+ pelo endpoint, contra app e banco LOCAIS (adaptador de teste).
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/idade.test.mjs
// Cada teste usa um IP próprio (x-forwarded-for) para não somar no limite de tentativas dos outros.
import { fileURLToPath } from "node:url";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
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
  const ind = await call("/api/age-verification/challenge", { method: "metodo_inexistente" });
  assert.equal(ind.status, 400);
  assert.equal(ind.body.code, "METHOD_UNAVAILABLE");
  const desc = await call("/api/age-verification/status", {
    challengeId: randomBytes(32).toString("base64url"),
  });
  assert.equal(desc.status, 404);
  // GET não é atendido pela API: o TanStack devolve a página HTML comum (o mesmo ocorre com
  // método não suportado em qualquer rota de API); nenhum dado de desafio sai por GET.
  const get = await fetch(`${APP_URL}/api/age-verification/status?challengeId=x`);
  assert.match(get.headers.get("content-type") ?? "", /text\/html/);
  assert.ok(!(await get.text()).includes('"status"'));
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

const sha = (v) => createHash("sha256").update(v).digest("hex");
async function verifiedTicket(outcome = "VERIFIED") {
  const from = ip();
  const c = await call("/api/age-verification/challenge", { method: "test" }, { from });
  const r = await call(
    "/api/age-verification/complete",
    { challengeId: c.body.challengeId, evidence: { testOutcome: outcome } },
    { from },
  );
  return { r, ticket: /north_age_ticket=([^;]+)/.exec(r.setCookie)?.[1] ?? null };
}

test("A3.4 VERIFIED entrega ticket só em cookie HttpOnly para /api/auth; no banco só o hash", async () => {
  const { r, ticket } = await verifiedTicket();
  assert.equal(r.body.ticketIssued, true);
  assert.match(ticket ?? "", /^[A-Za-z0-9_-]{43}$/);
  assert.match(r.setCookie, /HttpOnly/);
  assert.match(r.setCookie, /Path=\/api\/auth/);
  assert.ok(!JSON.stringify(r.body).includes(ticket));
  const emClaro = (
    await admin.query("select count(*)::int n from north_age_tickets where ticket_hash = $1", [
      ticket,
    ])
  ).rows[0].n;
  const hash = (
    await admin.query("select count(*)::int n from north_age_tickets where ticket_hash = $1", [
      sha(ticket),
    ])
  ).rows[0].n;
  assert.equal(emClaro, 0);
  assert.equal(hash, 1);
});

test("A3.4 não elegível e inconclusivo não recebem ticket", async () => {
  for (const outcome of ["NOT_ELIGIBLE", "INCONCLUSIVE"]) {
    const { r, ticket } = await verifiedTicket(outcome);
    assert.equal(r.body.status, outcome);
    assert.equal(ticket, null);
  }
});

test("A3.7 a tela sabe quais métodos 18+ existem (local: só o de teste)", async () => {
  const r = await fetch(`${APP_URL}/api/auth-options`);
  const body = await r.json();
  // A3.6: com os modelos em data/models (volume do Docker local), o método da DEC-022 também aparece
  assert.deepEqual(body.ageMethods, ["test", "cin_ocr_face"]);
});

test("A3.8 revisão: pedido sem anexo → em análise; administrador aprova → ticket → cadastro com 18+ VERIFIED", async () => {
  const { createTestUsers, browser, authRequest } = await import("../helpers/users.mjs");
  const users = createTestUsers();
  try {
    const adm = await users.create("revadm");
    await admin.query("update north_account_state set role = 'admin' where user_id = $1", [adm.id]);
    const from = ip();
    const b = browser();
    const c = await call("/api/age-verification/challenge", { method: "test" }, { from });
    const id = c.body.challengeId;
    await call(
      "/api/age-verification/complete",
      { challengeId: id, evidence: { testOutcome: "INCONCLUSIVE" } },
      { from },
    );
    const pedido = await call(
      "/api/age-verification/review",
      { challengeId: id, documento: "nao-deve-ser-lido" },
      { from },
    );
    assert.equal(pedido.status, 200);
    assert.equal(pedido.body.review, "pending");
    const st1 = await call("/api/age-verification/status", { challengeId: id }, { from });
    assert.deepEqual(
      [st1.body.status, st1.body.review, st1.body.ticketIssued],
      ["INCONCLUSIVE", "pending", false],
    );
    const { review_id } = (
      await admin.query("select review_id from north_age_reviews where challenge_hash = $1", [
        sha(id),
      ])
    ).rows[0];
    await admin.query("select north_age_review_decide($1, $2, 'VERIFIED', 'revisao_aprovada')", [
      review_id,
      adm.id,
    ]);
    const st2 = await call("/api/age-verification/status", { challengeId: id }, { from });
    assert.deepEqual(
      [st2.body.status, st2.body.review, st2.body.ticketIssued],
      ["VERIFIED", "decided", true],
    );
    const ticket = /north_age_ticket=([^;]+)/.exec(st2.setCookie)?.[1];
    assert.match(ticket ?? "", /^[A-Za-z0-9_-]{43}$/);
    const st3 = await call("/api/age-verification/status", { challengeId: id }, { from });
    assert.equal(st3.body.ticketIssued, false, "o ticket sai uma única vez");
    b.jar.set("north_age_ticket", ticket);
    const email = `teste.revok.${Date.now()}@north.local`;
    users.created.push({ email });
    const r = await authRequest(b, "/api/auth/sign-up/email", {
      method: "POST",
      body: { email, password: `t-${randomBytes(12).toString("base64url")}`, name: "Revisada" },
    });
    assert.equal(r.status, 200);
    const age = (
      await admin.query(
        `select s.age_status from north_account_state s join "user" u on u.id = s.user_id where u.email = $1`,
        [email],
      )
    ).rows[0].age_status;
    assert.equal(age, "VERIFIED");
  } finally {
    await users.cleanup();
  }
});

test("A3.8 revisão recusada para quem já foi aprovado", async () => {
  const from = ip();
  const c = await call("/api/age-verification/challenge", { method: "test" }, { from });
  await call(
    "/api/age-verification/complete",
    { challengeId: c.body.challengeId, evidence: { testOutcome: "VERIFIED" } },
    { from },
  );
  const r = await call(
    "/api/age-verification/review",
    { challengeId: c.body.challengeId },
    { from },
  );
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "REVIEW_NOT_ALLOWED");
});

// A3.6 — método da DEC-022 pelo endpoint, com CIN SINTÉTICA (espécime oficial + rosto público do
// LFW; scripts/age/gerar-cin-sintetica.py). Só roda se os dados de teste existirem nesta máquina.
test("A3.6 cin_ocr_face: própria pessoa adulta → VERIFIED com ticket; impostor segue a regra da selfie; nada da evidência volta", async (t) => {
  const { existsSync, readFileSync } = await import("node:fs");
  const root = fileURLToPath(new URL("../../", import.meta.url)).replaceAll("\\", "/");
  const dir = `${root}data/datasets/cin-sintetico`;
  if (!existsSync(`${dir}/manifesto.json`))
    return t.skip("sem CINs sintéticas (rode scripts/age/gerar-cin-sintetica.py)");
  const man = JSON.parse(readFileSync(`${dir}/manifesto.json`, "utf8"));
  const it =
    man.itens.find((x) => x.maior && x.cin === "000-cin.jpg") ?? man.itens.find((x) => x.maior);
  const lfw = `${root}data/datasets/lfw/lfw`;
  const document = readFileSync(`${dir}/${it.cin}`).toString("base64");
  const run = async (selfiePath) => {
    const from = ip();
    const c = await call("/api/age-verification/challenge", { method: "cin_ocr_face" }, { from });
    assert.equal(c.status, 201);
    const selfie = readFileSync(`${lfw}/${selfiePath}`).toString("base64");
    return call(
      "/api/age-verification/complete",
      { challengeId: c.body.challengeId, evidence: { document, selfie } },
      { from },
    );
  };
  const own = await run(it.selfie);
  assert.equal(own.status, 200);
  assert.equal(own.body.status, "VERIFIED");
  assert.match(own.setCookie, /north_age_ticket=/);
  assert.deepEqual(Object.keys(own.body).sort(), ["status", "ticketIssued"]);
  // Impostor = documento verdadeiro + rosto de outra pessoa. O resultado segue a regra vigente
  // (src/lib/age-policy.ts): com a selfie exigida, os rostos não conferem → INCONCLUSIVE; sem ela
  // (decisão do humano em 07/12/2026), a selfie é ignorada e só o documento conta → VERIFIED.
  const selfieRequired = /AGE_SELFIE_REQUIRED\s*=\s*true/.test(
    readFileSync(`${root}src/lib/age-policy.ts`, "utf8"),
  );
  const imp = await run(it.impostor);
  assert.equal(imp.body.status, selfieRequired ? "INCONCLUSIVE" : "VERIFIED");
  assert.equal(imp.setCookie.includes("north_age_ticket="), !selfieRequired);
  assert.deepEqual(Object.keys(imp.body).sort(), ["status", "ticketIssued"]);
});
