// Fixture de banco para testes (F0.8): conexões com o Postgres LOCAL da North.
//
//   import { adminClient, appClient, withAppUser } from "../helpers/db.mjs";
//
// - adminClient(): papel administrador (MIGRATION_DATABASE_URL) — só para preparar/conferir/limpar.
// - appClient() / workerClient(): papéis restritos north_app / north_worker (sujeitos ao RLS).
// - withAppUser(userId, fn, { commit, role }): transação com app.user_id = userId, como o withUser()
//   do servidor (src/server/db.ts). Por padrão desfaz tudo no fim (rollback); { commit: true } grava.
//
// Variáveis: lê MIGRATION_DATABASE_URL, DATABASE_URL e NORTH_WORKER_DB_PASSWORD do ambiente ou do
// .env. E2E_DB_HOST troca só o host (ex.: host.docker.internal, de dentro do container do agente).
// Segurança: recusa qualquer host que não seja host.docker.internal, localhost ou 127.0.0.1
// (nunca produção) e nunca imprime senha.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const ALLOWED_HOSTS = new Set(["host.docker.internal", "localhost", "127.0.0.1"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function loadEnv() {
  const env = {};
  for (const file of [".env", ".env.local"]) {
    const path = join(ROOT, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return { ...env, ...process.env };
}
const env = loadEnv();

/** Monta a URL local (troca o host por E2E_DB_HOST) e recusa host fora da lista. */
export function localUrl(raw, { user, password } = {}) {
  if (!raw) throw new Error("URL do banco não definida (veja .env.example).");
  const u = new URL(raw);
  for (const p of ["host", "hostaddr"]) {
    if (u.searchParams.has(p)) throw new Error(`parâmetro "${p}" na URL do banco não é permitido.`);
  }
  // Confere o host de origem (.env) E o final (E2E_DB_HOST): um endereço de produção no .env
  // falha alto, mesmo que E2E_DB_HOST fosse redirecionar a conexão.
  const hosts = [u.hostname];
  if (process.env.E2E_DB_HOST) hosts.push((u.hostname = process.env.E2E_DB_HOST));
  for (const h of hosts) {
    if (!ALLOWED_HOSTS.has(h)) throw new Error(`host "${h}" recusado: os testes só usam o banco LOCAL.`);
  }
  if (user) u.username = user;
  if (password !== undefined) u.password = password; // o setter de URL já codifica
  return u.href;
}

export const urls = {
  get admin() {
    return localUrl(env.MIGRATION_DATABASE_URL);
  },
  get app() {
    return localUrl(env.DATABASE_URL);
  },
  get worker() {
    if (!env.NORTH_WORKER_DB_PASSWORD) throw new Error("NORTH_WORKER_DB_PASSWORD não definida.");
    return localUrl(env.DATABASE_URL, {
      user: "north_worker",
      password: env.NORTH_WORKER_DB_PASSWORD,
    });
  },
};

async function connect(connectionString, name) {
  const client = new pg.Client({ connectionString, application_name: `north-test-${name}` });
  try {
    await client.connect();
  } catch (error) {
    // Só o código do erro: a mensagem do driver pode conter dados da conexão.
    throw new Error(`não foi possível conectar como ${name} (código ${error.code ?? "?"}).`);
  }
  return client;
}

/** Cliente administrador (dono das tabelas; ignora RLS). Feche com .end(). */
export const adminClient = () => connect(urls.admin, "admin");
/** Cliente north_app (papel do servidor; sujeito ao RLS). Feche com .end(). */
export const appClient = () => connect(urls.app, "north_app");
/** Cliente north_worker (papel do worker; sujeito ao RLS). Feche com .end(). */
export const workerClient = () => connect(urls.worker, "north_worker");

/**
 * Executa fn(client) numa transação do papel restrito com app.user_id = userId (RLS ativo).
 * @param {string|null} userId  UUID do usuário; null = sem contexto (o RLS não libera nada)
 * @param {(c: pg.Client) => Promise<any>} fn
 * @param {{ commit?: boolean, role?: "app" | "worker", client?: pg.Client }} [opts]
 */
export async function withAppUser(userId, fn, { commit = false, role = "app", client } = {}) {
  if (userId !== null && !UUID.test(String(userId))) throw new Error("userId inválido.");
  const c = client ?? (role === "worker" ? await workerClient() : await appClient());
  try {
    await c.query("begin");
    if (userId !== null) await c.query("select set_config('app.user_id', $1, true)", [userId]);
    const result = await fn(c);
    await c.query(commit ? "commit" : "rollback");
    return result;
  } catch (error) {
    await c.query("rollback").catch(() => {});
    throw error;
  } finally {
    if (!client) await c.end();
  }
}
