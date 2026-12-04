// Consulta de diagnóstico no Postgres LOCAL da North (usa o `pg` do projeto).
//
// Uso:
//   node scripts/db/sql.mjs [opções] "<consulta>"
//
// Opções:
//   --url <conexão>     conexão explícita (senão: SQL_DATABASE_URL; senão MIGRATION_DATABASE_URL,
//                       ou DATABASE_URL com --app), lidas do ambiente ou de .env/.env.local
//   --app               usa DATABASE_URL (papel north_app, sujeito ao RLS)
//   --host <host>       troca o host da conexão (ex.: host.docker.internal, de dentro do container)
//   --as-user <uuid>    define app.user_id na transação (simula a sessão de um usuário no RLS)
//   --write             permite escrita (o padrão é transação SOMENTE LEITURA)
//   --json              imprime as linhas em JSON
//
// Segurança: RECUSA qualquer host que não seja host.docker.internal, localhost ou 127.0.0.1
// (nunca produção). Nunca imprime a senha da conexão.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const ALLOWED_HOSTS = new Set(["host.docker.internal", "localhost", "127.0.0.1"]);

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
for (const file of [".env.local", ".env"]) {
  const path = join(root, file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function fail(message) {
  console.error(`sql.mjs: ${message}`);
  process.exit(2);
}

const argv = process.argv.slice(2);
const opts = { app: false, write: false, json: false };
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--app") opts.app = true;
  else if (a === "--write") opts.write = true;
  else if (a === "--json") opts.json = true;
  else if (a === "--url" || a === "--host" || a === "--as-user") {
    if (i + 1 >= argv.length) fail(`${a} precisa de um valor.`);
    opts[a.slice(2).replace("-u", "U")] = argv[++i];
  } else positional.push(a);
}
if (positional.length !== 1) fail('informe exatamente uma consulta entre aspas. Ex.: node scripts/db/sql.mjs "select 1"');
const query = positional[0];

const raw =
  opts.url ??
  process.env.SQL_DATABASE_URL ??
  (opts.app ? process.env.DATABASE_URL : process.env.MIGRATION_DATABASE_URL);
if (!raw) fail("nenhuma conexão definida (use --url, SQL_DATABASE_URL, MIGRATION_DATABASE_URL ou DATABASE_URL).");

let url;
try {
  url = new URL(raw);
} catch {
  fail("conexão inválida (esperado postgresql://usuario:senha@host:porta/banco).");
}
if (!/^postgres(ql)?:$/.test(url.protocol)) fail("a conexão precisa ser postgresql://.");
if (opts.host) url.hostname = opts.host;
const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
// Parâmetros que trocariam o destino por fora do host da URL também são recusados.
for (const p of ["host", "hostaddr"]) {
  if (url.searchParams.has(p)) fail(`parâmetro "${p}" na conexão não é permitido.`);
}
if (!ALLOWED_HOSTS.has(host)) {
  fail(
    `host "${host || "(vazio)"}" recusado. Só é permitido o banco LOCAL: ${[...ALLOWED_HOSTS].join(", ")}.`,
  );
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if (opts.asUser !== undefined && !UUID.test(opts.asUser)) fail("--as-user precisa ser um UUID.");

const client = new pg.Client({ connectionString: url.toString() });
try {
  await client.connect();
  await client.query(opts.write ? "begin" : "begin read only");
  if (opts.asUser) await client.query("select set_config('app.user_id', $1, true)", [opts.asUser]);
  const results = [].concat(await client.query(query));
  await client.query("commit");
  for (const r of results) {
    if (!r.fields?.length) {
      console.log(`${r.command ?? "OK"}${r.rowCount != null ? ` ${r.rowCount}` : ""}`);
    } else if (opts.json) console.log(JSON.stringify(r.rows, null, 2));
    else if (r.rows.length === 1 && r.fields.length === 1) console.log(String(r.rows[0][r.fields[0].name]));
    else {
      console.table(r.rows);
      console.log(`(${r.rowCount} linha${r.rowCount === 1 ? "" : "s"})`);
    }
  }
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(`ERRO: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
