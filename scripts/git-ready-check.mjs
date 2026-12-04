// Verifica se o projeto está pronto para o git (DEC-008), SEM criar nem usar .git.
//
// Uso: node scripts/git-ready-check.mjs [--root <pasta>] [--quiet]
//
// Percorre o projeto respeitando os .gitignore (raiz e subpastas) e FALHA (código 1) se encontrar,
// entre os arquivos que seriam versionados:
//   * .env real (.env, .env.local, .env.production…; os *.example são permitidos);
//   * arquivo maior que 50 MB;
//   * PDF ou zip;
//   * padrões de segredo: chave da Anthropic (sk-ant-…), chave privada PEM,
//     URL de Postgres com senha que não seja um marcador de exemplo.
// Ao final imprime quantos arquivos e quantos bytes seriam versionados.
// Nunca imprime o valor de um segredo: só o arquivo, a linha e o tipo.
// JavaScript puro, sem dependências.
import { readFileSync, readdirSync, statSync, existsSync, openSync, readSync, closeSync } from "node:fs";
import { join, dirname, relative, sep, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 50 * 1024 * 1024;
const SCAN_LIMIT = 5 * 1024 * 1024; // conteúdo acima disso não é varrido (já cai na regra de tamanho se > 50 MB)

const args = process.argv.slice(2);
const rootArg = args.includes("--root") ? args[args.indexOf("--root") + 1] : null;
const quiet = args.includes("--quiet");
const ROOT = resolve(rootArg ?? join(dirname(fileURLToPath(import.meta.url)), ".."));

// ── .gitignore ────────────────────────────────────────────────────────────
function globToRegex(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        // "**/" = qualquer quantidade de pastas; "/**" no fim = tudo dentro
        if (glob[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 2;
        } else {
          re += ".*";
          i += 1;
        }
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "[") {
      const end = glob.indexOf("]", i + 1);
      if (end === -1) re += "\\[";
      else {
        re += "[" + glob.slice(i + 1, end).replace(/^!/, "^").replace(/\\/g, "\\\\") + "]";
        i = end;
      }
    } else if (c === "\\" && i + 1 < glob.length) re += "\\" + glob[++i];
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return re;
}

/** Lê um .gitignore e devolve regras { base, negate, dirOnly, regex }. */
function parseGitignore(file, base) {
  const rules = [];
  for (let line of readFileSync(file, "utf8").split(/\r?\n/)) {
    line = line.replace(/(?<!\\)\s+$/, "");
    if (!line || line.startsWith("#")) continue;
    let negate = false;
    if (line.startsWith("!")) {
      negate = true;
      line = line.slice(1);
    } else if (line.startsWith("\\!") || line.startsWith("\\#")) line = line.slice(1);
    let dirOnly = false;
    if (line.endsWith("/")) {
      dirOnly = true;
      line = line.slice(0, -1);
    }
    const anchored = line.includes("/");
    if (line.startsWith("/")) line = line.slice(1);
    const body = globToRegex(line);
    const regex = new RegExp(anchored ? `^${body}$` : `(?:^|/)${body}$`);
    rules.push({ base, negate, dirOnly, regex });
  }
  return rules;
}

/** Última regra que casa decide (como o git). `rel` usa "/" e é relativo à raiz. */
function isIgnored(rel, isDir, rules) {
  let ignored = false;
  for (const r of rules) {
    if (r.dirOnly && !isDir) continue;
    let target = rel;
    if (r.base) {
      if (!rel.startsWith(r.base + "/")) continue;
      target = rel.slice(r.base.length + 1);
    }
    if (r.regex.test(target)) ignored = !r.negate;
  }
  return ignored;
}

// ── Varredura ─────────────────────────────────────────────────────────────
function walk(dirAbs, rules, files) {
  const relDir = relative(ROOT, dirAbs).split(sep).join("/");
  const gi = join(dirAbs, ".gitignore");
  if (existsSync(gi)) rules = rules.concat(parseGitignore(gi, relDir));
  for (const entry of readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    const abs = join(dirAbs, entry.name);
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) continue; // o git guarda só o link; não seguimos
    if (entry.isDirectory()) {
      if (!isIgnored(rel, true, rules)) walk(abs, rules, files);
    } else if (entry.isFile()) {
      if (!isIgnored(rel, false, rules)) files.push({ rel, abs, size: statSync(abs).size });
    }
  }
}

function isBinary(abs) {
  const fd = openSync(abs, "r");
  try {
    const buf = Buffer.alloc(8000);
    const n = readSync(fd, buf, 0, buf.length, 0);
    return buf.subarray(0, n).includes(0);
  } finally {
    closeSync(fd);
  }
}

// Senhas aceitas em URLs de exemplo/documentação (nunca uma senha real).
const PLACEHOLDER_PASSWORD =
  /^(?:\*+|postgres|senha|password|changeme|x+|SENHA[A-Z0-9_]*|<[^>]*>|\$\{?[A-Z0-9_]+\}?|\.\.\.|…)$/i;
const SECRET_PATTERNS = [
  { kind: "chave da Anthropic (sk-ant-…)", regex: /sk-ant-[A-Za-z0-9_-]{10,}/ },
  { kind: "chave privada PEM", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    kind: "URL de Postgres com senha",
    regex: /postgres(?:ql)?:\/\/[^\s:@/'"`]+:([^\s@/'"`]+)@/g,
    accept: (m) => PLACEHOLDER_PASSWORD.test(m[1]),
  },
];

function run() {
  const files = [];
  walk(ROOT, [], files);
  const problems = [];
  let total = 0;
  for (const f of files) {
    total += f.size;
    const name = f.rel.split("/").pop();
    if (/^\.env(\..+)?$/.test(name) && !/\.example$/.test(name))
      problems.push(`${f.rel}: arquivo .env real (deve ficar fora do git)`);
    if (f.size > MAX_BYTES) problems.push(`${f.rel}: ${(f.size / 1048576).toFixed(1)} MB (> 50 MB)`);
    if (/\.(pdf|zip)$/i.test(name)) problems.push(`${f.rel}: PDF/zip fora de pasta ignorada`);
    if (f.size <= SCAN_LIMIT && !isBinary(f.abs)) {
      const lines = readFileSync(f.abs, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        for (const p of SECRET_PATTERNS) {
          if (p.regex.global) {
            for (const m of line.matchAll(p.regex)) {
              if (!p.accept?.(m)) problems.push(`${f.rel}:${i + 1}: possível segredo (${p.kind})`);
            }
          } else if (p.regex.test(line)) {
            problems.push(`${f.rel}:${i + 1}: possível segredo (${p.kind})`);
          }
        }
      });
    }
  }
  return { problems, count: files.length, total };
}

const { problems, count, total } = run();
if (!quiet) console.log(`Raiz: ${ROOT}`);
console.log(
  `Seriam versionados: ${count} arquivos, ${(total / 1048576).toFixed(2)} MB (${total} bytes).`,
);
if (problems.length) {
  console.error(`FALHOU: ${problems.length} problema(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log("OK: pronto para o git (sem .env real, sem arquivo > 50 MB, sem PDF/zip, sem segredo).");
