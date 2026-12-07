// Testes de aceite da conta (A2.x) contra o app e o banco LOCAIS (pelo endpoint, sem passar pela tela).
// Uso (de dentro do container do agente):
//   E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal \
//     node --test tests/acesso/conta.test.mjs
// Contas de teste @north.local, apagadas no fim. Nunca imprime senha nem dado pessoal.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { adminClient } from "../helpers/db.mjs";
import { authRequest, browser, assertAppUp } from "../helpers/users.mjs";
import { setRole } from "../../scripts/admin/papel.mjs";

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

/** Cadastra pela API do login, como o navegador. Devolve { b, email, res, id }. */
async function signUp(label, name) {
  const email = `teste.conta${label}.${stamp}@north.local`;
  emails.push(email);
  const b = browser();
  const password = `t-${randomBytes(12).toString("base64url")}`;
  const res = await authRequest(b, "/api/auth/sign-up/email", {
    method: "POST",
    body: { email, password, name },
  });
  await res.text();
  const id = (await admin.query(`select id from "user" where email = $1`, [email])).rows[0]?.id;
  return { b, email, res, id, password };
}

const profileName = async (id) =>
  (await admin.query("select display_name from north_profiles where user_id = $1", [id])).rows[0]
    ?.display_name;

test("A2.1 cadastro grava o nome digitado (sem espaços sobrando) em north_profiles.display_name", async () => {
  const u = await signUp("nome", "  Ana   Paula  ");
  assert.equal(u.res.status, 200);
  assert.ok(u.id, "a conta deveria existir");
  assert.equal(await profileName(u.id), "Ana Paula");
});

test("A2.1 cadastro sem nome, só com espaços ou com nome longo demais é recusado e não cria conta", async () => {
  for (const [label, name] of [
    ["vazio", ""],
    ["branco", "    "],
    ["longo", "x".repeat(81)],
  ]) {
    const u = await signUp(label, name);
    assert.ok(u.res.status >= 400 && u.res.status < 500, `${label}: HTTP ${u.res.status}`);
    assert.equal(u.id, undefined, `${label}: a conta não deveria existir`);
  }
});

test("A2.1 o nome não é derivado do e-mail", async () => {
  const u = await signUp("email", "Nome Escolhido");
  const name = await profileName(u.id);
  assert.equal(name, "Nome Escolhido");
  assert.ok(!u.email.startsWith(name));
});

test("A2.2 o navegador não muda estado da conta, 18+ nem papel pelo update-user do login", async () => {
  const u = await signUp("campos", "Campos Teste");
  const antes = (await admin.query("select * from north_account_state where user_id = $1", [u.id]))
    .rows[0];
  assert.ok(antes, "a conta nova deveria ter estado");
  const r = await u.b.request("/api/auth/update-user", {
    method: "POST",
    body: {
      name: "Novo Nome",
      account_status: "suspended",
      accountStatus: "suspended",
      age_status: "VERIFIED",
      ageStatus: "VERIFIED",
      adult_verified: true,
      role: "admin",
      emailVerified: true,
    },
  });
  await r.text();
  const depois = (await admin.query("select * from north_account_state where user_id = $1", [u.id]))
    .rows[0];
  assert.equal(depois.account_status, antes.account_status);
  assert.equal(depois.age_status, antes.age_status);
  assert.equal(depois.updated_at.getTime(), antes.updated_at.getTime());
  const conta = (await admin.query(`select "emailVerified" from "user" where id = $1`, [u.id]))
    .rows[0];
  assert.equal(conta.emailVerified, false, "emailVerified não pode vir do navegador");
  // o nome de exibição continua o do perfil (fonte única), mesmo se o name do login mudar
  assert.equal(await profileName(u.id), "Campos Teste");
});

test("A2.3 rota administrativa por chamada direta: visitante 401, user e support 403, admin 200", async () => {
  const visitante = await browser().request("/api/admin/status");
  assert.equal(visitante.status, 401);
  await visitante.text();

  const u = await signUp("papel", "Papel Teste");
  const comoUser = await u.b.request("/api/admin/status");
  assert.equal(comoUser.status, 403);
  const corpo = await comoUser.json();
  assert.deepEqual(Object.keys(corpo), ["error"]);

  await setRole(admin, u.email, "support");
  const comoSupport = await u.b.request("/api/admin/status");
  assert.equal(comoSupport.status, 403);
  await comoSupport.text();

  await setRole(admin, u.email, "admin");
  const comoAdmin = await u.b.request("/api/admin/status");
  assert.equal(comoAdmin.status, 200);
  assert.deepEqual(await comoAdmin.json(), { ok: true });

  // papel admin não vale com a conta suspensa (e a suspensão encerra a sessão)
  await admin.query("select north_account_suspend($1, 'admin_suspend')", [u.id]);
  const suspenso = await u.b.request("/api/admin/status");
  assert.equal(suspenso.status, 401);
  await suspenso.text();
});

test("A2.4 guarda central pelo endpoint: conta não ativa com sessão ainda aberta → 403 em chat, histórico e voz, nada gravado", async () => {
  const u = await signUp("guarda", "Guarda Teste");
  // logada e ativa: histórico e voz liberados
  const ok = await u.b.request("/api/history");
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).name, "Guarda Teste");
  const total = async () =>
    (await admin.query("select count(*)::int n from north_messages where user_id = $1", [u.id]))
      .rows[0].n;
  for (const status of ["locked", "suspended", "deletion_requested"]) {
    // muda direto no banco, SEM encerrar a sessão, para provar a segunda barreira (a guarda);
    // pelo caminho normal (north_account_set_status) a sessão já cairia (A2.5).
    await admin.query(
      "update north_account_state set account_status = $2::north_account_status, suspended_until = case when $2::north_account_status = 'suspended' then now() + interval '1 day' end where user_id = $1",
      [u.id, status],
    );
    for (const [path, opts] of [
      ["/api/chat", { method: "POST", body: { message: "Oi" } }],
      ["/api/chat", { method: "POST", body: { message: "Oi", voice: true } }],
      ["/api/history", {}],
      ["/api/voice-config", {}],
    ]) {
      const r = await u.b.request(path, opts);
      assert.equal(r.status, 403, `${status} ${path}`);
      const body = await r.json();
      assert.deepEqual(Object.keys(body), ["error"]);
    }
    assert.equal(await total(), 0, `${status}: nada pode ser gravado`);
  }
  // sem estado/perfil (falha do trigger simulada): 403, não 500
  await admin.query(
    "update north_account_state set account_status = 'active', suspended_until = null where user_id = $1",
    [u.id],
  );
  await admin.query("delete from north_account_state where user_id = $1", [u.id]);
  const semEstado = await u.b.request("/api/history");
  assert.equal(semEstado.status, 403);
  await semEstado.text();
});

test("A2.5 sessão dura 7 dias sem uso (cookie e banco)", async () => {
  const u = await signUp("sessao", "Sessao Teste");
  const r = await authRequest(u.b, "/api/auth/sign-in/email", {
    method: "POST",
    body: { email: u.email, password: u.password },
  });
  const cookie = r.headers.get("set-cookie") ?? "";
  await r.text();
  const maxAge = Number(/session_token=[^;]*;[^,]*?Max-Age=(\d+)/i.exec(cookie)?.[1]);
  assert.equal(maxAge, 7 * 24 * 60 * 60);
  const { rows } = await admin.query(
    `select extract(epoch from ("expiresAt" - now()))::int s from session where "userId" = $1`,
    [u.id],
  );
  assert.ok(rows.length >= 1);
  for (const row of rows) assert.ok(Math.abs(row.s - 7 * 24 * 60 * 60) < 120, String(row.s));
});

test("A2.5 suspender, bloquear, pedir exclusão ou revogar o 18+ derruba TODAS as sessões na chamada seguinte (BL §8.1)", async () => {
  for (const [label, steps] of [
    ["suspended", ["select north_account_suspend($1, 'admin_suspend')"]],
    ["locked", ["select north_account_set_status($1, 'locked', 'security_lock')"]],
    ["deletion", ["select north_account_set_status($1, 'deletion_requested', 'user_request')"]],
    [
      "revoked",
      [
        "select north_age_set_status($1, 'VERIFIED', 'teste')",
        "select north_age_set_status($1, 'REVOKED', 'teste')",
      ],
    ],
  ]) {
    const u = await signUp(`rev${label}`, "Revoga Teste");
    // segundo aparelho
    const outro = browser();
    const r = await authRequest(outro, "/api/auth/sign-in/email", {
      method: "POST",
      body: { email: u.email, password: u.password },
    });
    await r.text();
    for (const b of [u.b, outro]) {
      const ok = await b.request("/api/history");
      assert.equal(ok.status, 200, `${label}: antes`);
      await ok.text();
    }
    for (const sql of steps) await admin.query(sql, [u.id]);
    for (const b of [u.b, outro]) {
      for (const path of ["/api/history", "/api/voice-config"]) {
        const depois = await b.request(path);
        assert.equal(depois.status, 401, `${label}: ${path} depois`);
        await depois.text();
      }
      const chat = await b.request("/api/chat", { method: "POST", body: { message: "Oi" } });
      assert.equal(chat.status, 401, `${label}: chat depois`);
      await chat.text();
    }
    const n = (await admin.query(`select count(*)::int n from session where "userId" = $1`, [u.id]))
      .rows[0].n;
    assert.equal(n, 0, `${label}: sessões no banco`);
  }
});

test("A2.9 GET /api/account/me: visitante 401; conta logada vê só os próprios dados, em qualquer estado", async () => {
  const visitante = await browser().request("/api/account/me");
  assert.equal(visitante.status, 401);
  await visitante.text();

  const a = await signUp("mea", "Ana Me");
  const b = await signUp("meb", "Bia Me");
  const r = await a.b.request("/api/account/me");
  assert.equal(r.status, 200);
  const me = await r.json();
  assert.deepEqual(me, {
    name: "Ana Me",
    email: a.email,
    emailVerified: false,
    accountStatus: "active",
    ageStatus: "VERIFIED", // desde a A3.5 a conta nasce com o ticket 18+
  });
  assert.ok(!JSON.stringify(me).includes(b.email), "nunca dados de outra conta");

  // ?user_id= de outra conta é ignorado: o id vem só da sessão
  const tentativa = await a.b.request(
    `/api/account/me?user_id=${b.id}&email=${encodeURIComponent(b.email)}`,
  );
  assert.equal((await tentativa.json()).email, a.email);

  // classe "conta": com a conta suspensa e a sessão ainda aberta, continua respondendo (com o estado)
  await admin.query(
    "update north_account_state set account_status = 'suspended', suspended_until = now() + interval '1 day' where user_id = $1",
    [a.id],
  );
  const suspensa = await a.b.request("/api/account/me");
  assert.equal(suspensa.status, 200);
  assert.equal((await suspensa.json()).accountStatus, "suspended");
});
