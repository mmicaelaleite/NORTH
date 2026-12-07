// Decodificador de imagem para TESTES e MEDIÇÃO (A3.6), sem dependência nova: usa o ffmpeg do
// ambiente por pipes — a imagem entra pelo stdin e o RGB sai pelo stdout, nada vai para o disco.
// Em produção o app usa o sharp (src/server/age-cin/runtime.ts).
import { spawn } from "node:child_process";

export function ffmpegAvailable() {
  return new Promise((res) => {
    const p = spawn("ffmpeg", ["-version"], { stdio: "ignore" });
    p.on("error", () => res(false));
    p.on("exit", (code) => res(code === 0));
  });
}

/** Buffer (JPEG/PNG) → { width, height, data: RGB }. */
export function decodeWithFfmpeg(image) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "info",
      "-i",
      "pipe:0",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "pipe:1",
    ]);
    const out = [];
    let err = "";
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("exit", (code) => {
      const m = /Video: [^\n]*?, (\d{2,5})x(\d{2,5})/.exec(err);
      if (code !== 0 || !m) return reject(new Error("decodificação falhou"));
      const width = Number(m[1]);
      const height = Number(m[2]);
      const data = Buffer.concat(out);
      if (data.length !== width * height * 3) return reject(new Error("tamanho inesperado"));
      resolve({ width, height, data });
    });
    p.stdin.on("error", () => {});
    p.stdin.end(image);
  });
}
