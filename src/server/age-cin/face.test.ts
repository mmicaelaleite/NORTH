import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  SFACE_TEMPLATE,
  alignedFace,
  cosine,
  decodeYunet,
  similarityTransform,
  yunetInput,
  type YunetOutputs,
} from "./face";

function emptyOutputs(): YunetOutputs {
  const out: YunetOutputs = {};
  for (const s of [8, 16, 32]) {
    const n = (640 / s) ** 2;
    out[`cls_${s}`] = new Float32Array(n);
    out[`obj_${s}`] = new Float32Array(n);
    out[`bbox_${s}`] = new Float32Array(n * 4);
    out[`kps_${s}`] = new Float32Array(n * 10);
  }
  return out;
}

describe("A3.6 rosto (partes sem modelo)", () => {
  it("decodifica a saída do YuNet como o OpenCV (posição, tamanho, pontos) e volta à escala original", () => {
    const out = emptyOutputs();
    const cols = 640 / 32;
    const i = 5 * cols + 7; // linha 5, coluna 7 no passo 32
    out.cls_32[i] = 0.95;
    out.obj_32[i] = 0.95;
    out.bbox_32.set([0.5, 0.5, Math.log(4), Math.log(5)], i * 4);
    out.kps_32.set([0.2, 0.3, 0.8, 0.3, 0.5, 0.5, 0.3, 0.8, 0.7, 0.8], i * 10);
    const [face, ...rest] = decodeYunet(out, 2);
    assert.equal(rest.length, 0);
    assert.ok(Math.abs(face.score - 0.95) < 1e-6);
    // centro (7.5·32, 5.5·32) = (240, 176); tamanho 128×160; escala 2 → metade
    assert.deepEqual(
      face.box.map((v) => Math.round(v)),
      [88, 48, 64, 80],
    );
    assert.deepEqual(
      face.landmarks[0].map((v) => Math.round(v * 10) / 10),
      [115.2, 84.8],
    );
  });

  it("descarta pontuação baixa e sobreposição (NMS)", () => {
    const out = emptyOutputs();
    const cols = 640 / 8;
    for (const [i, sc] of [
      [10 * cols + 10, 0.9],
      [10 * cols + 11, 0.85],
      [40 * cols + 40, 0.3],
    ] as const) {
      out.cls_8[i] = sc;
      out.obj_8[i] = sc;
      out.bbox_8.set([0, 0, Math.log(4), Math.log(4)], i * 4);
    }
    assert.equal(decodeYunet(out, 1).length, 1);
  });

  it("entrada do YuNet: 640×640, BGR, sem distorcer a imagem", () => {
    const img = { width: 2, height: 1, data: new Uint8Array([10, 20, 30, 40, 50, 60]) };
    const { tensor, scale } = yunetInput(img);
    assert.equal(scale, 320);
    assert.equal(tensor.length, 3 * 640 * 640);
    assert.equal(tensor[0], 30); // B do primeiro pixel
    assert.equal(tensor[640 * 640 * 2], 10); // R
    assert.equal(tensor[400 * 640], 0); // abaixo da imagem: vazio
  });

  it("alinhamento: a transformação leva os pontos do rosto aos do modelo", () => {
    const src = SFACE_TEMPLATE.map(([x, y]) => [x * 2 + 30, y * 2 + 10] as [number, number]);
    const [a, b, tx, c, d, ty] = similarityTransform(src, SFACE_TEMPLATE);
    for (let k = 0; k < 5; k++) {
      const [x, y] = src[k];
      assert.ok(Math.abs(a * x + b * y + tx - SFACE_TEMPLATE[k][0]) < 1e-6);
      assert.ok(Math.abs(c * x + d * y + ty - SFACE_TEMPLATE[k][1]) < 1e-6);
    }
    const img = { width: 300, height: 300, data: new Uint8Array(300 * 300 * 3).fill(100) };
    const face = {
      score: 1,
      box: [0, 0, 1, 1] as [number, number, number, number],
      landmarks: src,
    };
    const crop = alignedFace(img, face);
    assert.equal(crop.length, 3 * 112 * 112);
    assert.equal(crop[56 * 112 + 56], 100);
  });

  it("cosseno", () => {
    assert.equal(cosine(new Float32Array([1, 0]), new Float32Array([1, 0])), 1);
    assert.equal(cosine(new Float32Array([1, 0]), new Float32Array([0, 1])), 0);
    assert.equal(cosine(new Float32Array([0, 0]), new Float32Array([1, 1])), 0);
  });
});
