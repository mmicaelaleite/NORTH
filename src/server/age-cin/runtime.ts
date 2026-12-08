import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

import { AGE_SELFIE_REQUIRED } from "@/lib/age-policy";
import { isProduction } from "@/server/env";

import { CIN_FACE_METHOD, createCinFaceAdapter } from "./adapter";
import type { FaceModels, RgbImage, YunetOutputs } from "./face";

/**
 * Ligação real do adaptador "cin_ocr_face" (A3.6): tesseract.js (OCR em português), YuNet e SFace
 * (onnxruntime-node) e sharp (decodificar e corrigir a orientação da foto). Tudo local; nenhuma
 * imagem sai do servidor. Modelos em AGE_MODELS_DIR (padrão: data/models, fora do git).
 *
 * DEC-022: construção autorizada só no ambiente local — em NORTH_ENV=production o método não
 * aparece até o parecer jurídico (decisão do humano no Gate A3).
 */
export const MODELS_DIR = resolve(
  process.env.AGE_MODELS_DIR?.trim() || join(process.cwd(), "data", "models"),
);
const FILES = {
  ocr: "por.traineddata",
  detect: "face_detection_yunet_2023mar.onnx",
  embed: "face_recognition_sface_2021dec.onnx",
};

export function modelsPresent(dir = MODELS_DIR): boolean {
  return Object.values(FILES).every((f) => existsSync(join(dir, f)));
}

/** Limiar medido na A3.6 (docs/hermes-acesso/A3.6-MEDICAO.md); ajustável por AGE_FACE_THRESHOLD. */
export const FACE_THRESHOLD = (() => {
  const n = Number(process.env.AGE_FACE_THRESHOLD);
  return Number.isFinite(n) && n > 0 && n < 1 ? n : 0.4; // LFW: 0 de 3.000 impostores aceitos
})();

let modelsPromise: Promise<FaceModels> | null = null;
export async function loadFaceModels(dir = MODELS_DIR): Promise<FaceModels> {
  modelsPromise ??= (async () => {
    const ort = await import("onnxruntime-node");
    const opts = { logSeverityLevel: 3 as const };
    const det = await ort.InferenceSession.create(join(dir, FILES.detect), opts);
    const rec = await ort.InferenceSession.create(join(dir, FILES.embed), opts);
    return {
      async detect(input) {
        const out = await det.run({
          [det.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, 640, 640]),
        });
        const result: YunetOutputs = {};
        for (const [name, t] of Object.entries(out)) result[name] = t.data as Float32Array;
        return result;
      },
      async embed(input) {
        const out = await rec.run({
          [rec.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, 112, 112]),
        });
        return Float32Array.from(out[rec.outputNames[0]].data as Float32Array);
      },
    };
  })();
  return modelsPromise;
}

/**
 * OCR em memória, em duas leituras do mesmo documento (modo automático e modo "texto esparso" do
 * tesseract): a data só vale se as duas concordarem. A imagem vai como Buffer; sem cache em disco.
 */
export async function ocrPortuguese(image: Buffer, dir = MODELS_DIR): Promise<string[]> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("por", 1, {
    // No servidor empacotado (Nitro), o caminho padrão do worker do tesseract (relativo ao
    // __dirname do pacote) não existe; resolver aqui faz o empacotador levar o arquivo junto.
    workerPath: createRequire(import.meta.url).resolve(
      "tesseract.js/src/worker-script/node/index.js",
    ),
    langPath: dir,
    gzip: false,
    cacheMethod: "none",
    logger: () => {},
    errorHandler: () => {},
  });
  try {
    const texts: string[] = [];
    for (const mode of ["3", "11"]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode as never });
      texts.push((await worker.recognize(image)).data.text);
    }
    return texts;
  } finally {
    await worker.terminate();
  }
}

/** Decodifica (JPEG/PNG/WebP), corrige a orientação do celular e devolve RGB cru (sharp). */
export async function decodeWithSharp(image: Buffer): Promise<RgbImage> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(image, { limitInputPixels: 40_000_000 })
    .rotate()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) throw new Error("canais inesperados");
  return { width: info.width, height: info.height, data };
}

/** Adaptador real; `decode` trocável só para medição e testes (fora do app). */
export function createRuntimeCinFaceAdapter(decode = decodeWithSharp) {
  return createCinFaceAdapter({
    available: () => !isProduction() && modelsPresent(),
    ocr: (image) => ocrPortuguese(image),
    decode,
    models: () => loadFaceModels(),
    threshold: FACE_THRESHOLD,
    maxImageBytes: 4 * 1024 * 1024,
    requireSelfie: AGE_SELFIE_REQUIRED,
  });
}

export const cinFaceAdapter = createRuntimeCinFaceAdapter();

export { CIN_FACE_METHOD };
