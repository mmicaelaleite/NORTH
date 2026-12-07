// Fixture de usuários para testes (F0.8): cria e autentica contas de teste pela API do login
// (Better Auth em /api/auth/*), como o e2e, e as remove ao final.
//
//   import { createTestUsers } from "../helpers/users.mjs";
//   const users = createTestUsers();          // um "lote" por arquivo de teste
//   after(() => users.cleanup());
//   const a = await users.create("a");        // cadastro + sessão aberta
//   await a.signIn();                         // login de novo (senha certa)
//   const r = await a.request("/api/history");
//
// Contas de teste: e-mail "teste.<rótulo>.<carimbo>@north.local" e senha aleatória por execução
// (nunca impressa). cleanup() apaga SÓ as contas criadas por este lote, e só se o e-mail for
// @north.local; a exclusão da conta leva junto tudo o que é do usuário (cascata).
//
// Variáveis: E2E_APP_URL (padrão http://localhost:8080). Banco: ver tests/helpers/db.mjs.
import { randomBytes } from "node:crypto";
import { adminClient } from "./db.mjs";

export const APP_URL = process.env.E2E_APP_URL || "http://localhost:8080";
const TEST_DOMAIN = "@north.local";

/** Cliente HTTP com "pote" de cookies, como um navegador (mesma lógica do e2e). */
export function browser(app = APP_URL) {
  const jar = new Map();
  return {
    jar,
    async request(path, { method = "GET", body, redirect = "follow" } = {}) {
      const res = await fetch(app + path, {
        method,
        redirect,
        headers: {
          origin: app,
          ...(body ? { "content-type": "application/json" } : {}),
          ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      for (const c of res.headers.getSetCookie()) {
        const [pair] = c.split(";");
        const i = pair.indexOf("=");
        const k = pair.slice(0, i);
        const v = pair.slice(i + 1);
        if (v === "" || /max-age=0/i.test(c)) jar.delete(k);
        else jar.set(k, v);
      }
      return res;
    },
  };
}

/**
 * A3.5 (DEC-016): o cadastro exige ticket 18+. Faz a verificação pelo adaptador de TESTE (só
 * existe com NORTH_ENV=local) e guarda o ticket (cookie HttpOnly `north_age_ticket`) no pote de
 * cookies do "navegador" `b`. Cada chamada usa um IP de teste próprio (198.18.0.0/15, faixa de
 * testes) para não esgotar o limite de tentativas por IP das rotas do 18+.
 * Devolve { status } do desafio (VERIFIED, NOT_ELIGIBLE ou INCONCLUSIVE).
 */
export async function ageTicket(b, { outcome = "VERIFIED", app = APP_URL } = {}) {
  const ip = `198.${18 + (randomBytes(1)[0] & 1)}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 254)}`;
  const post = async (path, body) => {
    const res = await fetch(app + path, {
      method: "POST",
      headers: { origin: app, "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      if (pair.slice(0, i) === "north_age_ticket") b.jar.set("north_age_ticket", pair.slice(i + 1));
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(`verificação 18+ de teste falhou (HTTP ${res.status} ${json.code ?? ""}).`);
    return json;
  };
  const c = await post("/api/age-verification/challenge", { method: "test" });
  const r = await post("/api/age-verification/complete", {
    challengeId: c.challengeId,
    evidence: { testOutcome: outcome },
  });
  return { status: r.status };
}

/**
 * Pedido às rotas do login respeitando o limitador do Better Auth (cadastro/login: 3 pedidos por
 * 10 s por IP). Em 429, espera o X-Retry-After (ou 2 s) e tenta de novo, até ~60 s no total.
 * O limite continua valendo no app; só o teste espera a vez.
 * Cadastro (`/api/auth/sign-up/email`): obtém antes o ticket 18+ de teste (A3.5), a não ser que
 * `ageTicket: false`.
 */
export async function authRequest(
  b,
  path,
  opts,
  { maxWaitMs = 60_000, ageTicket: withTicket = true } = {},
) {
  // A3.5: cadastro de teste passa antes pela verificação 18+ (ageTicket: false para testar a recusa)
  if (withTicket && path === "/api/auth/sign-up/email" && !b.jar?.has("north_age_ticket")) {
    await ageTicket(b);
  }
  const t0 = Date.now();
  for (;;) {
    const r = await b.request(path, opts);
    if (r.status !== 429 || Date.now() - t0 > maxWaitMs) return r;
    const s = Number(r.headers.get("x-retry-after") ?? r.headers.get("retry-after"));
    await new Promise((res) => setTimeout(res, (Number.isFinite(s) && s > 0 ? s : 2) * 1000 + 250));
  }
}

/** Confere se o app está no ar antes de criar contas (mensagem clara em vez de erro de rede). */
export async function assertAppUp(app = APP_URL) {
  try {
    await fetch(app + "/api/auth-options");
  } catch {
    throw new Error(`app fora do ar em ${app} (o humano precisa rodar npm.cmd run dev).`);
  }
}

export function createTestUsers({ app = APP_URL } = {}) {
  const created = [];
  const stamp = `${Date.now()}${randomBytes(2).toString("hex")}`;

  async function create(label = String(created.length + 1)) {
    if (!/^[a-z0-9]+$/.test(label)) throw new Error("rótulo do usuário de teste: só [a-z0-9].");
    await assertAppUp(app);
    const user = {
      label,
      email: `teste.${label}.${stamp}${TEST_DOMAIN}`,
      password: `t-${randomBytes(12).toString("base64url")}`,
      name: `Teste ${label.toUpperCase()}`,
      id: undefined,
      browser: browser(app),
    };
    // Registra antes de cadastrar: se algo falhar no meio, cleanup() ainda procura pelo e-mail.
    created.push(user);
    const r = await authRequest(user.browser, "/api/auth/sign-up/email", {
      method: "POST",
      body: { email: user.email, password: user.password, name: user.name },
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`cadastro do usuário de teste falhou (HTTP ${r.status}).`);
    user.id = body?.user?.id;
    if (!user.id) {
      const admin = await adminClient();
      try {
        user.id = (
          await admin.query('select id from "user" where email = $1', [user.email])
        ).rows[0]?.id;
      } finally {
        await admin.end();
      }
    }
    return Object.assign(user, {
      request: (path, opts) => user.browser.request(path, opts),
      /** Faz login (senha certa por padrão) e devolve a resposta. */
      signIn: (password = user.password) =>
        authRequest(user.browser, "/api/auth/sign-in/email", {
          method: "POST",
          body: { email: user.email, password },
        }),
      signOut: () => authRequest(user.browser, "/api/auth/sign-out", { method: "POST", body: {} }),
    });
  }

  /** Apaga as contas criadas por este lote (cascata). Devolve quantas foram removidas. */
  async function cleanup() {
    const emails = created.map((u) => u.email).filter((e) => e.endsWith(TEST_DOMAIN));
    if (!emails.length) return 0;
    const admin = await adminClient();
    try {
      const r = await admin.query(
        `delete from "user" where email = any($1::text[]) and email like '%' || $2`,
        [emails, TEST_DOMAIN],
      );
      created.length = 0;
      return r.rowCount;
    } finally {
      await admin.end();
    }
  }

  return { create, cleanup, created };
}
