/**
 * Lê o PDF da CIN digital (exportado pelo app gov.br) no PRÓPRIO navegador e transforma a
 * primeira página em imagem JPEG, que segue o mesmo caminho da foto/print do documento.
 * O PDF não vai para o servidor e não é guardado: só a imagem gerada é enviada, uma vez,
 * para a verificação 18+ (que também não guarda nada).
 *
 * A biblioteca (pdf.js, da Mozilla) só é baixada quando alguém escolhe um PDF. Os arquivos de
 * apoio dela (decodificadores de imagem JPEG 2000/JBIG2, perfis de cor, fontes padrão e mapas
 * de caracteres, comuns em PDFs oficiais) ficam em public/pdfjs/, copiados do pdfjs-dist.
 */
export type PdfFailure = "password" | "invalid" | "too_big";

export class PdfReadError extends Error {
  /**
   * `code`: etapa + tipo do erro (ex.: "abrir:InvalidPDFException"), só para diagnóstico.
   * Nunca leva conteúdo do documento.
   */
  constructor(
    readonly reason: PdfFailure,
    readonly code: string = reason,
  ) {
    super(reason);
  }
}

/** Maior lado da imagem gerada (px): nítida para a leitura da data e do rosto. */
const MAX_SIDE = 2200;
/** Limite do servidor por imagem (4 MB); fica uma folga. */
const MAX_BYTES = 3.8 * 1024 * 1024;
/** Arquivos de apoio do pdf.js (mesma versão do pacote; ver public/pdfjs/LEIA-ME.md). */
const ASSETS = "/pdfjs/";

function codeOf(stage: string, error: unknown): string {
  const e = error as { name?: unknown } | null;
  const name = typeof e?.name === "string" && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : "Erro";
  return `${stage}:${name}`;
}

export async function pdfFirstPageToImage(file: File): Promise<File> {
  let pdfjs: typeof import("pdfjs-dist/legacy/build/pdf.mjs");
  try {
    // Versão "legacy": a moderna exige recursos de JavaScript que muitos navegadores não têm.
    const [lib, worker] = await Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    ]);
    pdfjs = lib;
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  } catch (error) {
    throw fail("invalid", "carregar", error);
  }

  const data = new Uint8Array(await file.arrayBuffer());
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
  try {
    // Só desenha a página: o pdf.js não executa scripts do PDF fora do visualizador dele.
    doc = await pdfjs.getDocument({
      data,
      wasmUrl: `${ASSETS}wasm/`,
      iccUrl: `${ASSETS}iccs/`,
      cMapUrl: `${ASSETS}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${ASSETS}standard_fonts/`,
    }).promise;
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    throw fail(name === "PasswordException" ? "password" : "invalid", "abrir", error);
  }

  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(5, MAX_SIDE / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PdfReadError("invalid", "desenhar:SemCanvas");
    // Fundo branco: PDFs com fundo transparente viram preto no JPEG.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;

    let blob: Blob | null = null;
    for (const quality of [0.92, 0.85, 0.75, 0.6]) {
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob && blob.size <= MAX_BYTES) break;
    }
    canvas.width = 0;
    canvas.height = 0;
    if (!blob || blob.size > MAX_BYTES) throw new PdfReadError("too_big", "salvar:Grande");
    return new File([blob], "cin-digital.jpg", { type: "image/jpeg" });
  } catch (error) {
    if (error instanceof PdfReadError) throw error;
    throw fail("invalid", "desenhar", error);
  } finally {
    void doc.destroy();
  }
}

function fail(reason: PdfFailure, stage: string, error: unknown): PdfReadError {
  const code = codeOf(stage, error);
  // Só a etapa e o tipo do erro (nunca o conteúdo do documento), para diagnóstico.
  console.warn(`[north] PDF: ${code}`, (error as { message?: string } | null)?.message ?? "");
  return new PdfReadError(reason, code);
}

export function isPdf(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}
