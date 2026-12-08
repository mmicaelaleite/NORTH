// A3.10 — prova de que nada da evidência fica guardado (BL §8.3, AGENTE regra 8).
// Passa um valor-sentinela por TODOS os campos que a verificação 18+ e o cadastro recebem e depois
// procura esse valor (em claro e em base64) em todas as tabelas do banco e em logs/ e data/.
// A saída dos containers só o humano consegue ler (comando em docs/hermes-acesso/PROGRESSO.md, A3.10).
// Uso: E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//        node --test tests/acesso/sentinela.test.mjs
import { fileURLToPath } from "node:url";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { adminClient } from "../helpers/db.mjs";
import { APP_URL, authRequest, browser, createTestUsers } from "../helpers/users.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const S = `NORTHSENTINELA${randomBytes(8).toString("hex").toUpperCase()}`;
const admin = await adminClient();
const users = createTestUsers();
after(async () => {
  await users.cleanup();
  await admin.end();
});

const ip = () => `198.51.100.${1 + Math.floor(Math.random() * 250)}`;
async function call(path, body, from) {
  const r = await fetch(`${APP_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP_URL, "x-forwarded-for": from },
    body: JSON.stringify(body),
  });
  return { status: r.status, text: await r.text() };
}

/** Formas em que o sentinela poderia aparecer: em claro e em base64 (3 alinhamentos). */
function needles() {
  const out = [Buffer.from(S)];
  for (let k = 0; k < 3; k++) {
    const b64 = Buffer.from("x".repeat(k) + S).toString("base64");
    out.push(Buffer.from(b64.slice(Math.ceil((k * 4) / 3) + 2, b64.length - 4)));
  }
  return out;
}

function* walk(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const full = join(dir, name);
    const st = statSync(full, { throwIfNoEntry: false });
    if (!st) continue;
    if (st.isDirectory()) yield* walk(full);
    else if (st.isFile()) yield full;
  }
}

test("A3.10 o sentinela passa por todos os campos e as respostas não o devolvem", async () => {
  const from = ip();
  const evidence = {
    testOutcome: "VERIFIED",
    documento: S,
    dataNascimento: S,
    cpf: S,
    selfie: Buffer.from(S).toString("base64"),
  };
  const c = await call("/api/age-verification/challenge", { method: "test", extra: S }, from);
  assert.equal(c.status, 201);
  const id = JSON.parse(c.text).challengeId;
  const done = await call("/api/age-verification/complete", { challengeId: id, evidence }, from);
  assert.equal(done.status, 200);
  assert.ok(!done.text.includes(S));
  const st = await call("/api/age-verification/status", { challengeId: id, extra: S }, from);
  assert.ok(!st.text.includes(S));

  // inconclusivo + pedido de revisão com "anexo" (ignorado)
  const c2 = JSON.parse(
    (await call("/api/age-verification/challenge", { method: "test" }, from)).text,
  );
  await call(
    "/api/age-verification/complete",
    { challengeId: c2.challengeId, evidence: { testOutcome: "INCONCLUSIVE", documento: S } },
    from,
  );
  const rev = await call(
    "/api/age-verification/review",
    { challengeId: c2.challengeId, documento: S, anexo: S },
    from,
  );
  assert.equal(rev.status, 200);

  // método real (DEC-022) com "imagens" que são só o sentinela
  const c3 = await call("/api/age-verification/challenge", { method: "cin_ocr_face" }, from);
  if (c3.status === 201) {
    const r3 = await call(
      "/api/age-verification/complete",
      {
        challengeId: JSON.parse(c3.text).challengeId,
        evidence: {
          document: Buffer.from(S).toString("base64"),
          selfie: Buffer.from(S).toString("base64"),
          texto: S,
        },
      },
      from,
    );
    assert.ok(!r3.text.includes(S));
  }

  // cadastro com campos de idade/documento no corpo (ignorados)
  const b = browser();
  const email = `teste.sentinela.${Date.now()}@north.local`;
  users.created.push({ email });
  const r = await authRequest(b, "/api/auth/sign-up/email", {
    method: "POST",
    body: {
      email,
      password: `t-${randomBytes(12).toString("base64url")}`,
      name: "Sentinela",
      birthDate: S,
      cpf: S,
      adult_verified: S,
    },
  });
  assert.equal(r.status, 200);
  assert.ok(!(await r.text()).includes(S));
});

test("A3.10 o sentinela não aparece em nenhuma tabela do banco", async () => {
  const tables = (
    await admin.query(
      `select table_schema s, table_name t from information_schema.tables
        where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema')`,
    )
  ).rows;
  assert.ok(tables.length >= 15, `tabelas encontradas: ${tables.length}`);
  const achados = [];
  for (const { s, t } of tables) {
    for (const n of needles()) {
      const q = await admin.query(
        `select count(*)::int n from "${s}"."${t}" x where x::text like $1`,
        [`%${n.toString()}%`],
      );
      if (q.rows[0].n) achados.push(`${s}.${t}`);
    }
  }
  assert.deepEqual(achados, [], "tabelas com o sentinela");
  // controle positivo: a mesma busca encontra um valor que sabidamente está no banco (o e-mail do cadastro)
  const email = users.created.at(-1)?.email;
  const ctrl = await admin.query(
    `select count(*)::int n from "public"."user" x where x::text like $1`,
    [`%${email}%`],
  );
  assert.equal(ctrl.rows[0].n, 1, "controle: a busca acha o e-mail do cadastro");
});

test("A3.10 o sentinela não aparece em logs/ nem em data/", () => {
  const ns = needles();
  const achados = [];
  let arquivos = 0;
  for (const dir of ["logs", "data"]) {
    for (const file of walk(join(ROOT, dir))) {
      arquivos++;
      const buf = readFileSync(file);
      if (ns.some((n) => buf.includes(n))) achados.push(file.slice(ROOT.length));
    }
  }
  assert.ok(arquivos > 0);
  assert.deepEqual(achados, [], "arquivos com o sentinela");
  // controle positivo: a mesma busca acha um texto que sabidamente está nos logs do vigia
  const log = readFileSync(join(ROOT, "logs", "north-sync.log"));
  assert.ok(
    log.includes(Buffer.from("docker: atualizado para")),
    "controle: a busca acha texto conhecido",
  );
});
