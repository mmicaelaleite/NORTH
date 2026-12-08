import type { AdapterResult, AgeAdapter } from "@/server/age-verification";

import { ageOn, birthDateFromText, todayInBrazil, type BirthDate } from "./birth-date";
import { cosine, faceEmbedding, type FaceModels, type RgbImage } from "./face";

/**
 * Adaptador "cin_ocr_face" (A3.6, DEC-022): a pessoa envia a foto da CIN e uma selfie.
 *   1. OCR da CIN em DUAS leituras (modos diferentes do tesseract) → a data de nascimento só vale
 *      se as duas lerem a mesma data (medido na A3.6: uma leitura só chegou a ler errado) → idade.
 *   2. Rosto da selfie × rosto da foto da CIN (SFace, similaridade de cosseno ≥ limiar).
 * Resultado: VERIFIED (≥ 18 e rosto confere), NOT_ELIGIBLE (< 18 e rosto confere: o documento é
 * da própria pessoa) ou INCONCLUSIVE (qualquer outra coisa). Sem prova de vida (decisão do humano).
 *
 * Com `requireSelfie: false` (src/lib/age-policy.ts) basta o passo 1: 18+ lido no documento →
 * VERIFIED. A selfie não é pedida; se vier mesmo assim, é zerada sem ser lida. Menor de idade sem
 * rosto conferido fica INCONCLUSIVE (não dá para dizer que o documento é da própria pessoa).
 *
 * REGRA 8 (exceção da DEC-022): imagens, texto do OCR, data e vetores faciais existem só durante
 * a chamada; os buffers são zerados no fim; nada vai para banco, arquivo, log ou resposta. Só o
 * resultado e um código de motivo saem daqui.
 */
export const CIN_FACE_METHOD = "cin_ocr_face";

export type CinFaceDeps = {
  available: () => boolean;
  /** uma ou mais leituras do mesmo documento; a data precisa ser igual em todas */
  ocr: (image: Buffer) => Promise<string[]>;
  decode: (image: Buffer) => Promise<RgbImage>;
  models: () => Promise<FaceModels>;
  /** limiar de similaridade facial (medido na A3.6; ver docs/hermes-acesso/A3.6-MEDICAO.md) */
  threshold: number;
  /** maior arquivo aceito, em bytes (cada imagem) */
  maxImageBytes: number;
  /** exige selfie com rosto igual ao do documento (padrão: sim) */
  requireSelfie?: boolean;
  today?: () => BirthDate;
};

const DATA_URL = /^data:image\/(?:jpeg|jpg|png|webp);base64,/i;

/**
 * Evidência: { document, selfie } em base64 (com ou sem prefixo data:). Null se inválida.
 * Com `requireSelfie: false` só o documento é lido; a selfie volta vazia (nunca decodificada).
 */
export function readEvidence(
  evidence: unknown,
  maxBytes: number,
  requireSelfie = true,
): { document: Buffer; selfie: Buffer } | null {
  const e = evidence as { document?: unknown; selfie?: unknown } | null;
  if (!e || typeof e.document !== "string") return null;
  const decode = (s: string) => {
    const b64 = s.replace(DATA_URL, "");
    if (!/^[A-Za-z0-9+/=\s]+$/.test(b64)) return null;
    const buf = Buffer.from(b64, "base64");
    return buf.length > 0 && buf.length <= maxBytes ? buf : null;
  };
  const document = decode(e.document);
  if (!requireSelfie) return document ? { document, selfie: Buffer.alloc(0) } : null;
  const selfie = typeof e.selfie === "string" ? decode(e.selfie) : null;
  if (!document || !selfie) {
    document?.fill(0);
    selfie?.fill(0);
    return null;
  }
  return { document, selfie };
}

/** Falha técnica de uma etapa: registra só a etapa e o tipo do erro (nunca dado da evidência). */
function stageFailed(stage: string, error: unknown): AdapterResult {
  const e = error as { name?: unknown; code?: unknown } | null;
  const kind = [e?.name, e?.code].filter((x) => typeof x === "string").join("/") || "erro";
  console.error(`[north-age] cin_ocr_face: falha técnica na etapa ${stage} (${kind})`);
  // o código técnico (ex.: err_module_not_found) entra no motivo para diagnóstico, sem nada da evidência
  const raw =
    typeof error === "string"
      ? error
      : typeof e?.code === "string"
        ? e.code
        : (error as { message?: unknown } | null)?.message;
  const code =
    typeof raw === "string"
      ? raw
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "")
      : "";
  return {
    outcome: "INCONCLUSIVE",
    reason: `${stage}_failed${code ? `_${code}` : ""}`.slice(0, 40),
  };
}

export function createCinFaceAdapter(deps: CinFaceDeps): AgeAdapter {
  return {
    method: CIN_FACE_METHOD,
    available: deps.available,
    async verify(evidence): Promise<AdapterResult> {
      const requireSelfie = deps.requireSelfie ?? true;
      const input = readEvidence(evidence, deps.maxImageBytes, requireSelfie);
      if (!input) return { outcome: "INCONCLUSIVE", reason: "evidence_invalid" };
      let texts: string[] = [];
      const images: RgbImage[] = [];
      const vectors: Float32Array[] = [];
      try {
        try {
          texts = await deps.ocr(input.document);
        } catch (error) {
          return stageFailed("ocr", error);
        }
        const today = deps.today?.() ?? todayInBrazil();
        const dates = texts.map((t) => birthDateFromText(t, today));
        texts = [];
        if (!dates.length || dates.every((d) => !d)) {
          return { outcome: "INCONCLUSIVE", reason: "birth_date_not_found" };
        }
        const birth = dates[0];
        const agree = dates.every(
          (d) =>
            d && birth && d.year === birth.year && d.month === birth.month && d.day === birth.day,
        );
        if (!birth || !agree) return { outcome: "INCONCLUSIVE", reason: "birth_date_uncertain" };
        const adult = ageOn(birth, today) >= 18;
        if (!requireSelfie) {
          return adult
            ? { outcome: "VERIFIED", reason: "cin_document_adult" }
            : { outcome: "INCONCLUSIVE", reason: "document_under_18" };
        }

        let doc: RgbImage;
        let self: RgbImage;
        try {
          doc = await deps.decode(input.document);
          images.push(doc);
          self = await deps.decode(input.selfie);
          images.push(self);
        } catch (error) {
          // imagem que não decodifica é "inválida"; módulo de decodificação ausente é falha técnica
          const code = (error as { code?: unknown } | null)?.code;
          if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND") {
            return stageFailed("decode", error);
          }
          return { outcome: "INCONCLUSIVE", reason: "image_invalid" };
        }
        let models: FaceModels;
        try {
          models = await deps.models();
        } catch (error) {
          return stageFailed("models", error);
        }
        let docFace: Float32Array | null;
        let selfieFace: Float32Array | null;
        try {
          docFace = await faceEmbedding(models, doc, 0.5);
          if (docFace) vectors.push(docFace);
          selfieFace = docFace ? await faceEmbedding(models, self, 0.6) : null;
          if (selfieFace) vectors.push(selfieFace);
        } catch (error) {
          return stageFailed("face", error);
        }
        if (!docFace) return { outcome: "INCONCLUSIVE", reason: "document_face_not_found" };
        if (!selfieFace) return { outcome: "INCONCLUSIVE", reason: "selfie_face_not_found" };
        if (cosine(docFace, selfieFace) < deps.threshold) {
          return { outcome: "INCONCLUSIVE", reason: "face_mismatch" };
        }
        return adult
          ? { outcome: "VERIFIED", reason: "cin_face_adult" }
          : { outcome: "NOT_ELIGIBLE", reason: "cin_face_under_18" };
      } finally {
        texts = [];
        input.document.fill(0);
        input.selfie.fill(0);
        for (const img of images) img.data.fill(0);
        for (const v of vectors) v.fill(0);
      }
    },
  };
}
