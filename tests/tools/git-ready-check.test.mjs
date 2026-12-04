// Testes do scripts/git-ready-check.mjs com projetos temporários.
// Uso: node --test tests/tools/git-ready-check.test.mjs
// Os "segredos" de teste são montados em tempo de execução para este arquivo não conter nenhum.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, truncateSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "git-ready-check.mjs");

function project(files) {
  const root = mkdtempSync(join(tmpdir(), "grc-"));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    if (typeof content === "number") {
      writeFileSync(join(root, rel), "");
      truncateSync(join(root, rel), content); // arquivo esparso: não ocupa disco
    } else writeFileSync(join(root, rel), content);
  }
  return root;
}
function check(root) {
  const r = spawnSync(process.execPath, [SCRIPT, "--root", root, "--quiet"], { encoding: "utf8" });
  rmSync(root, { recursive: true, force: true });
  return { code: r.status, out: r.stdout + r.stderr };
}
const GITIGNORE = ".env\n.env.*\n!.env.example\nnode_modules\ndata/pdfs/\n*.zip\n.tanstack/**\n";

test("projeto limpo passa e informa o tamanho", () => {
  const { code, out } = check(
    project({
      ".gitignore": GITIGNORE,
      ".env": "DATABASE_URL=postgresql://north_app:" + "Abc123XyzReal" + "@localhost/north\n",
      ".env.example": "DATABASE_URL=postgresql://north_app:SENHA_DO_APP@localhost/north\nX=postgresql://postgres:postgres@localhost/north\n",
      "src/a.ts": "export const a = 1;\n",
      "data/pdfs/livro.pdf": "%PDF",
      "node_modules/x/index.js": "sk-ant-" + "a".repeat(30),
      "pacote.zip": "PK",
      ".tanstack/tmp/x.txt": "x",
    }),
  );
  assert.equal(code, 0, out);
  assert.match(out, /Seriam versionados: 3 arquivos/);
});

test("falha com .env real fora do .gitignore", () => {
  const { code, out } = check(project({ ".gitignore": "node_modules\n", ".env.local": "A=1\n" }));
  assert.equal(code, 1);
  assert.match(out, /\.env\.local: arquivo \.env real/);
});

test("falha com arquivo > 50 MB", () => {
  const { code, out } = check(project({ ".gitignore": "", "grande.bin": 51 * 1024 * 1024 }));
  assert.equal(code, 1);
  assert.match(out, /grande\.bin: 51\.0 MB/);
});

test("falha com PDF ou zip fora de pasta ignorada", () => {
  const { code, out } = check(project({ ".gitignore": "data/pdfs/\n", "docs/x.pdf": "%PDF", "y.zip": "PK" }));
  assert.equal(code, 1);
  assert.match(out, /docs\/x\.pdf: PDF\/zip/);
  assert.match(out, /y\.zip: PDF\/zip/);
});

test("falha com segredos e não imprime o valor", () => {
  const key = "sk-ant-" + "api03-" + "Q".repeat(40);
  const pem = "-----BEGIN " + "RSA PRIVATE KEY-----";
  const url = "postgresql://north_app:" + "S3nhaR3alMuitoLonga" + "@db.exemplo.com/north";
  const { code, out } = check(
    project({ ".gitignore": "", "src/config.ts": `const k = "${key}";\n${pem}\nconst u = "${url}";\n` }),
  );
  assert.equal(code, 1);
  assert.match(out, /src\/config\.ts:1: possível segredo \(chave da Anthropic/);
  assert.match(out, /src\/config\.ts:2: possível segredo \(chave privada PEM\)/);
  assert.match(out, /src\/config\.ts:3: possível segredo \(URL de Postgres com senha\)/);
  assert.doesNotMatch(out, /QQQQ|S3nhaR3al/);
});

test("respeita negação e .gitignore em subpasta", () => {
  const { code, out } = check(
    project({
      ".gitignore": "*.pdf\n!manual/ok.pdf\n",
      "manual/ok.pdf": "%PDF",
      "sub/.gitignore": "segredo.txt\n",
      "sub/segredo.txt": "sk-ant-" + "b".repeat(30),
    }),
  );
  assert.equal(code, 1);
  assert.match(out, /manual\/ok\.pdf: PDF\/zip/);
  assert.doesNotMatch(out, /segredo\.txt/);
});
