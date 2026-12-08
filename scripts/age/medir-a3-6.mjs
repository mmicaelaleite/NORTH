// A3.6 — medição do método da DEC-022 (OCR da CIN + comparação facial), só no ambiente local.
//
//   node --import ./scripts/test-loader.mjs scripts/age/medir-a3-6.mjs [dobras-do-LFW=10]
//
// Parte 1 — rosto: pares oficiais do LFW (data/datasets/lfw/pairs.txt; metade mesma pessoa, metade
//   pessoas diferentes). Mede, para vários limiares, a taxa de falsa aceitação (FAR: pessoas
//   diferentes aceitas) e de falsa rejeição (FRR: mesma pessoa recusada).
// Parte 2 — fluxo completo com CINs SINTÉTICAS (scripts/age/gerar-cin-sintetica.py): resultado do
//   adaptador para a selfie da própria pessoa e para a de um impostor.
//
// Imprime SÓ números agregados (nenhum nome, data ou vetor). Imagens decodificadas pelo ffmpeg via
// pipe (tests/helpers/ffmpeg-decode.mjs); nada é gravado.
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeWithFfmpeg } from "../../tests/helpers/ffmpeg-decode.mjs";
import { cosine, faceEmbedding } from "../../src/server/age-cin/face.ts";
import { birthDateFromText } from "../../src/server/age-cin/birth-date.ts";
import { createCinFaceAdapter } from "../../src/server/age-cin/adapter.ts";
import { loadFaceModels, ocrPortuguese } from "../../src/server/age-cin/runtime.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const LFW = join(ROOT, "data/datasets/lfw/lfw");
const SINT = join(ROOT, "data/datasets/cin-sintetico");
const folds = Number(process.argv[2] ?? 10);
const models = await loadFaceModels();
const t0 = Date.now();

// ---------- Parte 1: LFW
const lines = readFileSync(join(ROOT, "data/datasets/lfw/pairs.txt"), "utf8")
  .trim()
  .split("\n")
  .slice(1);
const pairs = [];
for (let f = 0; f < folds; f++) {
  const chunk = lines.slice(f * 600, f * 600 + 600).map((l) => l.trim().split(/\s+/));
  for (const p of chunk) {
    const file = (name, n) => join(LFW, name, `${name}_${String(n).padStart(4, "0")}.jpg`);
    pairs.push(
      p.length === 3
        ? { same: true, a: file(p[0], p[1]), b: file(p[0], p[2]) }
        : { same: false, a: file(p[0], p[1]), b: file(p[2], p[3]) },
    );
  }
}
const cache = new Map();
let semRosto = 0;
async function emb(path) {
  if (!cache.has(path)) {
    const v = await faceEmbedding(models, await decodeWithFfmpeg(readFileSync(path)), 0.6);
    if (!v) semRosto++;
    cache.set(path, v);
  }
  return cache.get(path);
}
const scores = [];
for (const p of pairs) {
  const a = await emb(p.a);
  const b = await emb(p.b);
  scores.push({ same: p.same, s: a && b ? cosine(a, b) : null });
}
const thresholds = [0.3, 0.33, 0.363, 0.4, 0.45, 0.5, 0.55];
const same = scores.filter((x) => x.same);
const diff = scores.filter((x) => !x.same);
const pct = (n, d) => ((100 * n) / d).toFixed(2) + "%";
console.log(
  `LFW: ${pairs.length} pares (${same.length} mesma pessoa, ${diff.length} diferentes), ${cache.size} imagens, sem rosto detectado: ${semRosto}`,
);
console.log("limiar | FAR (diferentes aceitos) | FRR (mesma pessoa recusada, inclui sem rosto)");
for (const t of thresholds) {
  const far = diff.filter((x) => x.s !== null && x.s >= t).length;
  const frr = same.filter((x) => x.s === null || x.s < t).length;
  console.log(
    `${t.toFixed(3)} | ${pct(far, diff.length)} (${far}) | ${pct(frr, same.length)} (${frr})`,
  );
}
cache.clear();

// ---------- Parte 2: CIN sintética, fluxo completo
const man = JSON.parse(readFileSync(join(SINT, "manifesto.json"), "utf8"));
const [hy, hm, hd] = man.hoje.split("-").map(Number);
const today = () => ({ year: hy, month: hm, day: hd });
const results = {};
const count = (k) => (results[k] = (results[k] ?? 0) + 1);
let ocrOk = 0;
let ocrErrado = 0;
let consensoOk = 0;
let consensoErrado = 0;
for (const t of [0.363]) {
  const adapter = createCinFaceAdapter({
    available: () => true,
    ocr: (img) => ocrPortuguese(img),
    decode: decodeWithFfmpeg,
    models: async () => models,
    threshold: t,
    maxImageBytes: 4 * 1024 * 1024,
    today,
  });
  for (const it of man.itens) {
    const cin = readFileSync(join(SINT, it.cin));
    const fmt = (d) =>
      d ? `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` : null;
    const lidas = (await ocrPortuguese(cin)).map((t) => fmt(birthDateFromText(t, today())));
    if (lidas[0] === it.nascimento) ocrOk++;
    else if (lidas[0]) ocrErrado++;
    if (lidas.every((x) => x === lidas[0]) && lidas[0]) {
      if (lidas[0] === it.nascimento) consensoOk++;
      else consensoErrado++;
    }
    const esperado = it.maior ? "VERIFIED" : "NOT_ELIGIBLE";
    const own = await adapter.verify({
      document: cin.toString("base64"),
      selfie: readFileSync(join(LFW, it.selfie)).toString("base64"),
    });
    count(
      `própria pessoa (${it.maior ? "maior" : "menor"}) → ${own.outcome}${own.outcome === esperado ? " ✔" : ` (${own.reason})`}`,
    );
    const imp = await adapter.verify({
      document: readFileSync(join(SINT, it.cin)).toString("base64"),
      selfie: readFileSync(join(LFW, it.impostor)).toString("base64"),
    });
    count(`impostor → ${imp.outcome}${imp.outcome === "INCONCLUSIVE" ? " ✔" : ""} (${imp.reason})`);
  }
}
console.log(
  `CIN sintética: ${man.itens.length} documentos; 1 leitura: data certa ${ocrOk}, ERRADA ${ocrErrado}; duas leituras concordando: certa ${consensoOk}, ERRADA ${consensoErrado}`,
);
for (const [k, v] of Object.entries(results).sort()) console.log(`  ${k}: ${v}`);
console.log(`tempo total: ${Math.round((Date.now() - t0) / 1000)} s`);
