/**
 * Rosto (A3.6, DEC-022): detecção YuNet + reconhecimento SFace (modelos ONNX do OpenCV Zoo,
 * rodando local com onnxruntime-node). Tudo em memória: a imagem decodificada, o recorte do rosto
 * e o vetor facial existem só durante a chamada e nunca são gravados, registrados ou devolvidos.
 *
 * As partes puras (decodificação da saída do YuNet, alinhamento e comparação) ficam aqui para
 * serem testadas sem modelo; a sessão ONNX é injetada.
 */
export type RgbImage = { width: number; height: number; data: Uint8Array | Buffer };

export type Face = {
  score: number;
  box: [number, number, number, number]; // x, y, w, h (pixels da imagem original)
  /** olho direito, olho esquerdo, nariz, canto direito da boca, canto esquerdo da boca */
  landmarks: Array<[number, number]>;
};

export const YUNET_SIZE = 640;
const STRIDES = [8, 16, 32] as const;

/** Saídas do YuNet (2023mar) por nome: cls_8, obj_8, bbox_8, kps_8, … */
export type YunetOutputs = Record<string, Float32Array>;

/** Decodifica as saídas do YuNet (mesma conta do FaceDetectorYN do OpenCV) e aplica NMS. */
export function decodeYunet(
  out: YunetOutputs,
  scale: number,
  { scoreThreshold = 0.6, nmsThreshold = 0.3 } = {},
): Face[] {
  const faces: Face[] = [];
  for (const stride of STRIDES) {
    const cols = YUNET_SIZE / stride;
    const rows = YUNET_SIZE / stride;
    const cls = out[`cls_${stride}`];
    const obj = out[`obj_${stride}`];
    const bbox = out[`bbox_${stride}`];
    const kps = out[`kps_${stride}`];
    if (!cls || !obj || !bbox || !kps) continue;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const clsScore = Math.min(Math.max(cls[i], 0), 1);
        const objScore = Math.min(Math.max(obj[i], 0), 1);
        const score = Math.sqrt(clsScore * objScore);
        if (score < scoreThreshold) continue;
        const cx = (c + bbox[i * 4]) * stride;
        const cy = (r + bbox[i * 4 + 1]) * stride;
        const w = Math.exp(bbox[i * 4 + 2]) * stride;
        const h = Math.exp(bbox[i * 4 + 3]) * stride;
        const landmarks: Array<[number, number]> = [];
        for (let n = 0; n < 5; n++) {
          landmarks.push([
            ((kps[i * 10 + 2 * n] + c) * stride) / scale,
            ((kps[i * 10 + 2 * n + 1] + r) * stride) / scale,
          ]);
        }
        faces.push({
          score,
          box: [(cx - w / 2) / scale, (cy - h / 2) / scale, w / scale, h / scale],
          landmarks,
        });
      }
    }
  }
  faces.sort((a, b) => b.score - a.score);
  const kept: Face[] = [];
  for (const f of faces) {
    if (kept.every((k) => iou(k.box, f.box) <= nmsThreshold)) kept.push(f);
  }
  return kept;
}

function iou(a: Face["box"], b: Face["box"]): number {
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]);
  const y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a[2] * a[3] + b[2] * b[3] - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Entrada do YuNet: imagem reduzida (sem distorcer) para caber em 640×640, encostada no canto
 * superior esquerdo, em BGR 0–255, formato NCHW. Devolve também a escala usada.
 */
export function yunetInput(img: RgbImage): { tensor: Float32Array; scale: number } {
  const scale = YUNET_SIZE / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const plane = YUNET_SIZE * YUNET_SIZE;
  const tensor = new Float32Array(3 * plane);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = sample(img, (x + 0.5) / scale - 0.5, (y + 0.5) / scale - 0.5);
      const o = y * YUNET_SIZE + x;
      tensor[o] = b;
      tensor[plane + o] = g;
      tensor[2 * plane + o] = r;
    }
  }
  return { tensor, scale };
}

/** Pontos de referência do rosto alinhado do SFace (112×112), na mesma ordem dos landmarks. */
export const SFACE_TEMPLATE: ReadonlyArray<[number, number]> = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

/** Semelhança (escala + rotação + translação) por mínimos quadrados: src → dst. */
export function similarityTransform(
  src: ReadonlyArray<[number, number]>,
  dst: ReadonlyArray<[number, number]>,
): [number, number, number, number, number, number] {
  const n = src.length;
  let sx = 0,
    sy = 0,
    dx = 0,
    dy = 0;
  for (let i = 0; i < n; i++) {
    sx += src[i][0];
    sy += src[i][1];
    dx += dst[i][0];
    dy += dst[i][1];
  }
  sx /= n;
  sy /= n;
  dx /= n;
  dy /= n;
  let num1 = 0,
    num2 = 0,
    den = 0;
  for (let i = 0; i < n; i++) {
    const xs = src[i][0] - sx,
      ys = src[i][1] - sy;
    const xd = dst[i][0] - dx,
      yd = dst[i][1] - dy;
    num1 += xs * xd + ys * yd;
    num2 += xs * yd - ys * xd;
    den += xs * xs + ys * ys;
  }
  const a = den > 0 ? num1 / den : 1;
  const b = den > 0 ? num2 / den : 0;
  // x' = a·x − b·y + tx ;  y' = b·x + a·y + ty
  return [a, -b, dx - (a * sx - b * sy), b, a, dy - (b * sx + a * sy)];
}

function sample(img: RgbImage, x: number, y: number): [number, number, number] {
  const x0 = Math.floor(x),
    y0 = Math.floor(y);
  const fx = x - x0,
    fy = y - y0;
  const out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    let v = 0;
    for (const [ox, oy, wgt] of [
      [0, 0, (1 - fx) * (1 - fy)],
      [1, 0, fx * (1 - fy)],
      [0, 1, (1 - fx) * fy],
      [1, 1, fx * fy],
    ] as const) {
      const px = Math.min(Math.max(x0 + ox, 0), img.width - 1);
      const py = Math.min(Math.max(y0 + oy, 0), img.height - 1);
      v += img.data[(py * img.width + px) * 3 + k] * wgt;
    }
    out[k] = v;
  }
  return out;
}

/** Recorte alinhado 112×112 em RGB 0–255, NCHW (entrada do SFace). */
export function alignedFace(img: RgbImage, face: Face): Float32Array {
  const [a, b, tx, c, d, ty] = similarityTransform(face.landmarks, SFACE_TEMPLATE);
  const det = a * d - b * c;
  const plane = 112 * 112;
  const tensor = new Float32Array(3 * plane);
  for (let y = 0; y < 112; y++) {
    for (let x = 0; x < 112; x++) {
      // inversa da transformação: ponto do recorte → ponto da imagem original
      const u = x - tx,
        v = y - ty;
      const sxp = (d * u - b * v) / det;
      const syp = (-c * u + a * v) / det;
      const [r, g, bl] = sample(img, sxp, syp);
      const o = y * 112 + x;
      tensor[o] = r;
      tensor[plane + o] = g;
      tensor[2 * plane + o] = bl;
    }
  }
  return tensor;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na > 0 && nb > 0 ? dot / Math.sqrt(na * nb) : 0;
}

/** Sessões ONNX mínimas (injetadas: onnxruntime-node em produção, falsas nos testes). */
export type FaceModels = {
  detect: (input: Float32Array) => Promise<YunetOutputs>;
  embed: (input: Float32Array) => Promise<Float32Array>;
};

/** Maior rosto (o principal) da imagem, ou null. */
export async function mainFace(models: FaceModels, img: RgbImage, scoreThreshold = 0.6) {
  const { tensor, scale } = yunetInput(img);
  const faces = decodeYunet(await models.detect(tensor), scale, { scoreThreshold });
  tensor.fill(0);
  if (!faces.length) return null;
  return faces.reduce((best, f) => (f.box[2] * f.box[3] > best.box[2] * best.box[3] ? f : best));
}

/** Vetor facial do rosto principal (ou null se não houver rosto). */
export async function faceEmbedding(models: FaceModels, img: RgbImage, scoreThreshold = 0.6) {
  const face = await mainFace(models, img, scoreThreshold);
  if (!face) return null;
  const crop = alignedFace(img, face);
  const vector = await models.embed(crop);
  crop.fill(0);
  return vector;
}
