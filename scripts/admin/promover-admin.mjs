#!/usr/bin/env node
// PROMOVER ADMIN (A2.3) — SÓ O HUMANO RODA ESTE SCRIPT.
//
// Define o papel de uma conta da North: user | support | admin. Ninguém se promove pelo app.
//
//   node scripts/admin/promover-admin.mjs --email voce@exemplo.com --papel admin          (mostra, não muda)
//   node scripts/admin/promover-admin.mjs --email voce@exemplo.com --papel admin --sim    (muda)
//
// Usa MIGRATION_DATABASE_URL (conexão de administrador do banco) do ambiente ou do .env.
// Só aceita banco LOCAL (localhost, 127.0.0.1, host.docker.internal), a menos que se passe
// --banco-remoto-confirmado (para o dia da produção, com o humano presente).
// Imprime só o id da conta e os papéis; nunca o e-mail nem a senha.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { ROLES, setRole } from "./papel.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
for (const file of [".env.local", ".env"]) {
  const path = join(root, file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const email = arg("--email");
const papel = arg("--papel") ?? "admin";
const confirmar = args.includes("--sim");
const remotoOk = args.includes("--banco-remoto-confirmado");

if (!email || !ROLES.includes(papel)) {
  console.error(
    `Uso: node scripts/admin/promover-admin.mjs --email <e-mail> --papel <${ROLES.join("|")}> [--sim]`,
  );
  process.exit(2);
}
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error("MIGRATION_DATABASE_URL não definida (veja .env.example).");
  process.exit(2);
}
const host = new URL(url).hostname;
if (!["localhost", "127.0.0.1", "host.docker.internal"].includes(host) && !remotoOk) {
  console.error(
    `Banco "${host}" não é local. Para usar mesmo assim, acrescente --banco-remoto-confirmado.`,
  );
  process.exit(2);
}

const client = new pg.Client({ connectionString: url, application_name: "north-promover-admin" });
try {
  await client.connect();
} catch (error) {
  console.error(`Não consegui conectar ao banco (código ${error.code ?? "?"}).`);
  process.exit(1);
}
try {
  const r = await setRole(client, email, papel, { dryRun: !confirmar, reason: "operator_script" });
  if (!r) {
    console.error("Nenhuma conta com esse e-mail.");
    process.exitCode = 1;
  } else if (r.dryRun) {
    console.log(
      `Conta ${r.userId}: papel atual "${r.from}" → seria "${r.to}". Nada mudou. Repita com --sim para confirmar.`,
    );
  } else {
    console.log(`Conta ${r.userId}: papel "${r.from}" → "${r.to}". Feito.`);
  }
} finally {
  await client.end();
}
