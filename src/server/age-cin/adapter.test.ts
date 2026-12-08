import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CIN_FACE_METHOD, createCinFaceAdapter, readEvidence, type CinFaceDeps } from "./adapter";
import type { FaceModels, RgbImage, YunetOutputs } from "./face";

const HOJE = { year: 2026, month: 12, day: 7 };
const b64 = (s: string) => Buffer.from(s).toString("base64");
const SENTINELA = "SENTINELA-A36-9f1c";

/** Modelos falsos: um rosto no centro; o "vetor" depende do 1º byte da imagem (pessoa). */
function fakeModels(faces = true): FaceModels {
  let last = 0;
  return {
    async detect(input) {
      last = input[0] || input[640 * 640 * 2] || 0;
      const out: YunetOutputs = {};
      for (const s of [8, 16, 32]) {
        const n = (640 / s) ** 2;
        out[`cls_${s}`] = new Float32Array(n);
        out[`obj_${s}`] = new Float32Array(n);
        out[`bbox_${s}`] = new Float32Array(n * 4);
        out[`kps_${s}`] = new Float32Array(n * 10);
      }
      if (faces) {
        const i = 10 * 20 + 10;
        out.cls_32[i] = 1;
        out.obj_32[i] = 1;
        out.bbox_32.set([0, 0, 1, 1], i * 4);
        out.kps_32.set([-0.3, -0.2, 0.3, -0.2, 0, 0, -0.2, 0.3, 0.2, 0.3], i * 10);
      }
      return out;
    },
    async embed() {
      return last > 128 ? new Float32Array([1, 0, 0]) : new Float32Array([0, 1, 0]);
    },
  };
}

type Calls = { decoded: RgbImage[]; ocrInputs: Buffer[] };
function setup(over: Partial<CinFaceDeps> = {}, text = ["Data de Nascimento 15/03/1990"]) {
  const calls: Calls = { decoded: [], ocrInputs: [] };
  const adapter = createCinFaceAdapter({
    available: () => true,
    ocr: async (img) => {
      calls.ocrInputs.push(img);
      return text;
    },
    decode: async (img) => {
      const r = { width: 640, height: 640, data: new Uint8Array(640 * 640 * 3).fill(img[0]) };
      calls.decoded.push(r);
      return r;
    },
    models: async () => fakeModels(),
    threshold: 0.363,
    maxImageBytes: 1024,
    today: () => HOJE,
    ...over,
  });
  return { adapter, calls };
}
// "pessoa" = 1º byte: 200 → vetor A; 10 → vetor B
const ev = (doc = 200, selfie = 200) => ({
  document: Buffer.from([doc, 1, 2, 3]).toString("base64"),
  selfie: Buffer.from([selfie, 4, 5, 6]).toString("base64"),
  sentinela: SENTINELA,
});

describe("A3.6 adaptador cin_ocr_face", () => {
  it("adulto e rosto confere → VERIFIED", async () => {
    const { adapter } = setup();
    assert.equal(adapter.method, CIN_FACE_METHOD);
    assert.deepEqual(await adapter.verify(ev()), { outcome: "VERIFIED", reason: "cin_face_adult" });
  });

  it("menor e rosto confere → NOT_ELIGIBLE", async () => {
    const { adapter } = setup({}, ["Data de Nascimento 08/12/2008"]);
    assert.deepEqual(await adapter.verify(ev()), {
      outcome: "NOT_ELIGIBLE",
      reason: "cin_face_under_18",
    });
  });

  it("rosto não confere → INCONCLUSIVE (nunca aprova, nem nega)", async () => {
    const { adapter } = setup();
    assert.deepEqual(await adapter.verify(ev(200, 10)), {
      outcome: "INCONCLUSIVE",
      reason: "face_mismatch",
    });
  });

  it("as duas leituras do OCR precisam concordar", async () => {
    const dif = setup({}, ["Nascimento 15/03/1990", "Nascimento 15/03/1996"]).adapter;
    assert.equal((await dif.verify(ev())).reason, "birth_date_uncertain");
    const meia = setup({}, ["Nascimento 15/03/1990", "sem data"]).adapter;
    assert.equal((await meia.verify(ev())).reason, "birth_date_uncertain");
    const nada = setup({}, ["sem data", "nada"]).adapter;
    assert.equal((await nada.verify(ev())).reason, "birth_date_not_found");
    const iguais = setup({}, ["Nascimento 15/03/1990", "Nascimento 15 / 03 / 1990"]).adapter;
    assert.equal((await iguais.verify(ev())).outcome, "VERIFIED");
  });

  it("sem rosto no documento ou na selfie → INCONCLUSIVE", async () => {
    const { adapter } = setup({ models: async () => fakeModels(false) });
    assert.deepEqual(await adapter.verify(ev()), {
      outcome: "INCONCLUSIVE",
      reason: "document_face_not_found",
    });
  });

  it("evidência inválida, grande demais ou imagem ilegível → INCONCLUSIVE", async () => {
    const { adapter } = setup();
    assert.equal((await adapter.verify(null)).reason, "evidence_invalid");
    assert.equal((await adapter.verify({ document: "x" })).reason, "evidence_invalid");
    assert.equal(
      (await adapter.verify({ document: "!!!", selfie: "!!!" })).reason,
      "evidence_invalid",
    );
    assert.equal(
      (await adapter.verify({ document: b64("a".repeat(2000)), selfie: b64("b") })).reason,
      "evidence_invalid",
    );
    const quebra = setup({ decode: async () => Promise.reject(new Error("x")) }).adapter;
    assert.equal((await quebra.verify(ev())).reason, "image_invalid");
    const semOcr = setup({ ocr: async () => Promise.reject(new Error("x")) }).adapter;
    const err = console.error;
    console.error = () => {};
    assert.match((await semOcr.verify(ev())).reason, /^ocr_failed/);
    console.error = err;
  });

  it("sem exigir selfie: basta o documento 18+ (selfie nem é lida)", async () => {
    const { adapter, calls } = setup({ requireSelfie: false });
    const doc = { document: Buffer.from([200, 1, 2, 3]).toString("base64") };
    assert.deepEqual(await adapter.verify(doc), {
      outcome: "VERIFIED",
      reason: "cin_document_adult",
    });
    // rosto diferente na selfie não importa: ela não é decodificada
    assert.equal((await adapter.verify(ev(200, 10))).outcome, "VERIFIED");
    assert.equal(calls.decoded.length, 0);
  });

  it("sem exigir selfie: menor ou data incerta nunca aprova", async () => {
    const menor = setup({ requireSelfie: false }, ["Data de Nascimento 08/12/2008"]).adapter;
    assert.deepEqual(await menor.verify(ev()), {
      outcome: "INCONCLUSIVE",
      reason: "document_under_18",
    });
    const incerta = setup({ requireSelfie: false }, ["Nasc 15/03/1990", "Nasc 15/03/1996"]).adapter;
    assert.equal((await incerta.verify(ev())).reason, "birth_date_uncertain");
    assert.equal(
      (await setup({ requireSelfie: false }).adapter.verify({ selfie: b64("x") })).reason,
      "evidence_invalid",
    );
  });

  it("aceita o prefixo data:image/…;base64, do navegador", () => {
    const r = readEvidence(
      { document: `data:image/jpeg;base64,${b64("doc")}`, selfie: b64("self") },
      100,
    );
    assert.equal(r?.document.toString(), "doc");
  });

  it("regra 8: o resultado só tem resultado e código; buffers e imagens zerados no fim", async () => {
    const { adapter, calls } = setup();
    const r = await adapter.verify(ev());
    assert.deepEqual(Object.keys(r).sort(), ["outcome", "reason"]);
    assert.ok(!JSON.stringify(r).includes(SENTINELA));
    for (const img of calls.ocrInputs)
      assert.ok(
        img.every((x) => x === 0),
        "documento zerado",
      );
    for (const img of calls.decoded)
      assert.ok(
        img.data.every((x) => x === 0),
        "imagem decodificada zerada",
      );
  });
});
