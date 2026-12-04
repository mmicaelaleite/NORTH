// Aplica as migrations de db/migrations em ordem, uma vez cada, em transação.
//
// Uso: node scripts/db/migrate.mjs            aplica as pendentes
//      node scripts/db/migrate.mjs --status   lista aplicadas e pendentes
//
// Variáveis (lidas do ambiente ou de .env / .env.local):
//   MIGRATION_DATABASE_URL  conexão com papel administrador (cria tabelas, papéis, políticas)
//   NORTH_APP_DB_PASSWORD   senha do papel north_app (usado pelo app)
//   NORTH_WORKER_DB_PASSWORD senha do papel north_worker (usado pelos workers)
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
for (const file of [".env.local", ".env"]) {
  const path = join(root, file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error("MIGRATION_DATABASE_URL não definida (veja .env.example).");
  process.exit(1);
}

const dir = join(root, "db", "migrations");
const files = readdirSync(dir)
  .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
  .sort();
const client = new pg.Client({ connectionString: url });
await client.connect();

await client.query(`
  create schema if not exists north_meta;
  create table if not exists north_meta.schema_migrations (
    version text primary key,
    checksum text not null,
    applied_at timestamptz not null default now()
  );
`);

const applied = new Map(
  (await client.query("select version, checksum from north_meta.schema_migrations")).rows.map(
    (r) => [r.version, r.checksum],
  ),
);

if (process.argv.includes("--status")) {
  for (const f of files) console.log(`${applied.has(f) ? "aplicada " : "PENDENTE "} ${f}`);
  await client.end();
  process.exit(0);
}

let count = 0;
for (const file of files) {
  const sql = readFileSync(join(dir, file), "utf8");
  const checksum = createHash("sha256").update(sql).digest("hex");
  if (applied.has(file)) {
    if (applied.get(file) !== checksum) {
      console.error(
        `ERRO: ${file} foi alterada depois de aplicada. Migrations são imutáveis: crie uma nova.`,
      );
      process.exit(1);
    }
    continue;
  }
  try {
    await client.query("begin");
    await client.query(sql);
    await client.query(
      "insert into north_meta.schema_migrations (version, checksum) values ($1, $2)",
      [file, checksum],
    );
    await client.query("commit");
    console.log(`aplicada: ${file}`);
    count++;
  } catch (error) {
    await client.query("rollback");
    console.error(`FALHOU: ${file}\n${error.message}`);
    process.exit(1);
  }
}

// Senhas dos papéis de acesso (fora das migrations para não versionar segredo).
for (const [role, envName] of [
  ["north_app", "NORTH_APP_DB_PASSWORD"],
  ["north_worker", "NORTH_WORKER_DB_PASSWORD"],
]) {
  const password = process.env[envName];
  const exists = (await client.query("select 1 from pg_roles where rolname = $1", [role])).rowCount;
  if (exists && password) {
    await client.query(`alter role ${role} with login password ${client.escapeLiteral(password)}`);
  }
}

console.log(count ? `${count} migration(s) aplicada(s).` : "Nenhuma migration pendente.");
await client.end();
