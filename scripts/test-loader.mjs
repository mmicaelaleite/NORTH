// Carregador para os testes (node --test) com TypeScript nativo do Node:
// resolve imports relativos sem extensão (./modulo → ./modulo.ts) e o alias "@/" → src/.
// JavaScript puro, sem dependências. Uso: node --import ./scripts/test-loader.mjs --test ...
import { registerHooks } from "node:module";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const SRC = join(process.cwd(), "src");
const isFile = (path) => existsSync(path) && statSync(path).isFile();
const candidates = (path) => [path, `${path}.ts`, `${path}.tsx`, join(path, "index.ts")];

registerHooks({
  resolve(specifier, context, nextResolve) {
    let base = null;
    if (specifier.startsWith("@/")) base = join(SRC, specifier.slice(2));
    else if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:") &&
      !context.parentURL.includes("/node_modules/") // pacotes resolvem os próprios arquivos
    )
      base = fileURLToPath(new URL(specifier, context.parentURL));
    if (base) {
      const found = candidates(base).find(isFile);
      if (found) return nextResolve(pathToFileURL(found).href, context);
    }
    return nextResolve(specifier, context);
  },
});
