// A0.2 — Toda rota de src/routes/ precisa estar classificada em docs/hermes-acesso/MAPA-ROTAS.md.
// Roda com: node --test tests/acesso/mapa-rotas.test.mjs
// Não acessa rede nem banco: só lê arquivos do repositório.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ROUTES = join(ROOT, "src", "routes");
const MAPA = process.env.MAPA_ROTAS_FILE ?? join(ROOT, "docs", "hermes-acesso", "MAPA-ROTAS.md");
const CLASSES = /\*\*(pública|privada|administrativa|conta|desligado)\*\*/;

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

/** Converte o arquivo de rota do TanStack em URL (index → /, [.] → ., $ final → *). */
export function fileToUrl(file) {
  const rel = relative(ROUTES, file).split(sep).join("/");
  if (!/\.(tsx?|jsx?)$/.test(rel)) return null; // README.md e afins não são rota
  if (rel.startsWith("__root.")) return null; // casca, sem URL própria (classificada à parte)
  let path = "/" + rel.replace(/\.(tsx?|jsx?)$/, "");
  path = path.replace(/\[\.\]/g, ".").replace(/\/index$/, "") || "/";
  return path.replace(/\/\$$/, "/*");
}

function routesFromFiles() {
  return listFiles(ROUTES).map(fileToUrl).filter(Boolean);
}

function routesFromTree() {
  const tree = readFileSync(join(ROOT, "src", "routeTree.gen.ts"), "utf8");
  const paths = [...tree.matchAll(/fullPath:\s*'([^']+)'/g)].map((m) => m[1]);
  return paths.map((p) => p.replace(/\/\$$/, "/*"));
}

/** Linhas de tabela do mapa que citam a rota entre crases (com ou sem método antes). */
function rowsFor(mapa, url) {
  const esc = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("`(?:(?:GET|POST|PUT|PATCH|DELETE) )?" + esc + "`");
  return mapa.split("\n").filter((line) => line.startsWith("|") && re.test(line));
}

test("o conversor de arquivo para URL segue a convenção do TanStack", () => {
  assert.equal(fileToUrl(join(ROUTES, "index.tsx")), "/");
  assert.equal(fileToUrl(join(ROUTES, "sitemap[.]xml.ts")), "/sitemap.xml");
  assert.equal(fileToUrl(join(ROUTES, "api", "auth", "$.ts")), "/api/auth/*");
  assert.equal(fileToUrl(join(ROUTES, "api", "chat.ts")), "/api/chat");
  assert.equal(fileToUrl(join(ROUTES, "README.md")), null);
  assert.equal(fileToUrl(join(ROUTES, "__root.tsx")), null);
});

test("toda rota de src/routes/ (arquivos e routeTree.gen.ts) está classificada no MAPA-ROTAS.md", () => {
  const mapa = readFileSync(MAPA, "utf8");
  const urls = [...new Set([...routesFromFiles(), ...routesFromTree()])].sort();
  assert.ok(urls.length >= 8, `esperava ao menos 8 rotas, achei ${urls.length}`);
  const semClasse = urls.filter((url) => !rowsFor(mapa, url).some((row) => CLASSES.test(row)));
  assert.deepEqual(semClasse, [], `rotas sem classificação no mapa: ${semClasse.join(", ")}`);
});

test("a casca __root.tsx também está no mapa", () => {
  const mapa = readFileSync(MAPA, "utf8");
  assert.match(mapa, /`src\/routes\/__root\.tsx`.*\*\*pública\*\*/);
});
