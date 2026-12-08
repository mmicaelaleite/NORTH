import { useCallback, useEffect, useState } from "react";

import { FilePick } from "@/components/north/FilePick";
import { SelfieCamera } from "@/components/north/SelfieCamera";
import { AGE_SELFIE_REQUIRED } from "@/lib/age-policy";
import { isPdf, pdfFirstPageToImage, PdfReadError } from "@/lib/pdf-to-image";
import { cn } from "@/lib/utils";
import {
  AGE_STEP_TEXT,
  CAN_REVIEW,
  CAN_START,
  REVIEW_STORAGE_KEY,
  stepFromError,
  stepFromReviewStatus,
  stepFromStatus,
  type AgeStep,
} from "@/lib/age-step";

/**
 * Verificação 18+ antes do cadastro (A3.7). A evidência vai direto para o servidor e não é
 * guardada; o ticket volta num cookie HttpOnly que esta tela nunca lê (A3.4).
 * Métodos: os que o servidor disser em /api/auth-options (`ageMethods`). A tela só oferece
 * verificação real (CIN + selfie). O método "test" do servidor (só NORTH_ENV=local) fica
 * para os testes automáticos pela API e NUNCA aparece como botão: cadastro sem verificação
 * de verdade não passa pela tela, nem no ambiente local.
 */
type Props = {
  methods: string[];
  step: AgeStep;
  onStep: (step: AgeStep) => void;
  /** Cada imagem escolhida (ou problema) avisa a tela, para o eclipse e o pop-up reagirem. */
  onEvidence?: (event: EvidenceEvent) => void;
};

export type EvidenceEvent =
  | { kind: "document"; fromPdf: boolean }
  | { kind: "selfie" }
  | { kind: "reading_pdf" }
  | { kind: "problem"; text: string };

async function post(path: string, body: unknown) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, json };
}

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** Reduz a imagem (maior lado 2000 px, JPEG) só se passar do limite do servidor. */
async function fitImage(file: File): Promise<File> {
  if (file.size <= MAX_IMAGE_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob || blob.size > MAX_IMAGE_BYTES) throw new Error("imagem");
  return new File([blob], "imagem.jpg", { type: "image/jpeg" });
}

/** Lê a foto escolhida em memória (data URL); nada vai para armazenamento do navegador. */
function asDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const BUTTON =
  "w-full rounded-full bg-primary px-5 py-3 text-sm text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)] disabled:opacity-50";
const PDF_ERROR: Record<PdfReadError["reason"], string> = {
  password:
    "Esse PDF está protegido por senha. Gere o PDF de novo no app gov.br, ou envie um print ou foto do documento.",
  invalid:
    "Não consegui ler esse PDF. Tente gerar de novo no app gov.br, ou envie um print ou foto do documento.",
  too_big: "Esse PDF ficou pesado demais para ler. Envie um print ou foto do documento.",
};
const CHOICE =
  "rounded-2xl border px-3 py-3 text-xs leading-snug transition-colors disabled:opacity-50";
const CHOICE_ON = "border-primary/60 bg-primary/10 text-[#fbf3dc]";
const CHOICE_OFF = "border-border text-muted-foreground hover:text-foreground";
const SECONDARY =
  "w-full rounded-full border border-border bg-foreground/[0.04] px-5 py-3 text-sm text-foreground transition-colors hover:bg-foreground/[0.08] disabled:opacity-50";

export function AgeCheck({ methods, step, onStep, onEvidence }: Props) {
  const [busy, setBusy] = useState(false);
  const [challengeId, setChallengeId] = useState<string | null>(null);

  // A3.8: quem pediu revisão volta depois e confere aqui (o identificador fica só neste navegador).
  async function checkReview(id: string) {
    setBusy(true);
    try {
      const r = await post("/api/age-verification/status", { challengeId: id });
      if (!r.ok) {
        window.localStorage.removeItem(REVIEW_STORAGE_KEY);
        return onStep(stepFromError(r.status, r.json.code));
      }
      const next = stepFromReviewStatus(r.json.status, r.json.review);
      if (next !== "pending") window.localStorage.removeItem(REVIEW_STORAGE_KEY);
      setChallengeId(id);
      onStep(next);
    } catch {
      onStep("unavailable");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const saved = window.localStorage.getItem(REVIEW_STORAGE_KEY);
    if (saved) void checkReview(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function requestReview() {
    if (!challengeId) return;
    setBusy(true);
    try {
      const r = await post("/api/age-verification/review", { challengeId });
      if (r.ok) {
        window.localStorage.setItem(REVIEW_STORAGE_KEY, challengeId);
        onStep("pending");
      } else onStep(stepFromError(r.status, r.json.code));
    } catch {
      onStep("unavailable");
    } finally {
      setBusy(false);
    }
  }

  async function run(method: string, evidence: unknown) {
    setBusy(true);
    onStep("checking");
    try {
      const c = await post("/api/age-verification/challenge", { method });
      if (!c.ok) return onStep(stepFromError(c.status, c.json.code));
      setChallengeId(typeof c.json.challengeId === "string" ? c.json.challengeId : null);
      const r = await post("/api/age-verification/complete", {
        challengeId: c.json.challengeId,
        evidence,
      });
      onStep(r.ok ? stepFromStatus(r.json.status) : stepFromError(r.status, r.json.code));
    } catch {
      onStep("unavailable");
    } finally {
      setBusy(false);
    }
  }

  // A3.6 (DEC-022): foto da CIN + selfie, lidas só em memória e enviadas uma única vez.
  const cinMode = methods.includes("cin_ocr_face");
  const [cinFile, setCinFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  /** Documento físico (foto) ou só a CIN digital do app gov.br (print do PDF exportado). */
  const [docKind, setDocKind] = useState<"fisica" | "digital" | null>(null);

  const [readingPdf, setReadingPdf] = useState(false);
  /** Selfie pela câmera na própria página (no computador o campo de arquivo só abre o Explorer). */
  const [cameraOpen, setCameraOpen] = useState(false);
  const closeCamera = useCallback(() => setCameraOpen(false), []);

  /** Documento: foto, print ou o PDF do app gov.br (lido aqui no navegador e virado imagem). */
  async function pickDocument(file: File | null) {
    setFileNote(null);
    if (!file) return;
    if (!isPdf(file)) {
      setCinFile(file);
      onEvidence?.({ kind: "document", fromPdf: false });
      return;
    }
    setCinFile(null);
    setReadingPdf(true);
    onEvidence?.({ kind: "reading_pdf" });
    try {
      setCinFile(await pdfFirstPageToImage(file));
      onEvidence?.({ kind: "document", fromPdf: true });
    } catch (error) {
      const reason = error instanceof PdfReadError ? error.reason : "invalid";
      const code = error instanceof PdfReadError ? error.code : "desconhecido";
      setFileNote(`${PDF_ERROR[reason]} (código técnico: ${code})`);
      onEvidence?.({ kind: "problem", text: PDF_ERROR[reason] });
    } finally {
      setReadingPdf(false);
    }
  }

  function pickSelfie(file: File | null) {
    if (!file) return;
    setSelfieFile(file);
    onEvidence?.({ kind: "selfie" });
  }

  async function sendCin() {
    // Falta alguma imagem: diz qual, em vez de deixar o botão mudo.
    // Por enquanto basta o documento (src/lib/age-policy.ts); a selfie só é pedida se a regra mudar.
    const needSelfie = AGE_SELFIE_REQUIRED && !selfieFile;
    const missing =
      !cinFile && needSelfie
        ? "o documento e a selfie"
        : !cinFile
          ? "o documento"
          : needSelfie
            ? "a selfie"
            : null;
    if (missing || !cinFile) {
      const text = `Falta ${missing}. Depois é só confirmar.`;
      setFileNote(text);
      onEvidence?.({ kind: "problem", text });
      return;
    }
    setFileNote(null);
    let docImage: File;
    let selfieImage: File | null = null;
    try {
      // Fotos grandes de celular são reduzidas aqui (o servidor aceita até 4 MB por imagem).
      docImage = await fitImage(cinFile);
      if (AGE_SELFIE_REQUIRED && selfieFile) selfieImage = await fitImage(selfieFile);
    } catch {
      const text = "Não consegui abrir uma das imagens. Tenta outra foto?";
      setFileNote(text);
      onEvidence?.({ kind: "problem", text });
      return;
    }
    const document = await asDataUrl(docImage);
    const selfie = selfieImage ? await asDataUrl(selfieImage) : undefined;
    setCinFile(null);
    setSelfieFile(null);
    await run("cin_ocr_face", selfie ? { document, selfie } : { document });
  }
  const start = CAN_START.has(step);
  /**
   * Atalho SÓ DE TESTE: o servidor só oferece o método "test" com NORTH_ENV=local e o recusa em
   * produção, então este botão nunca aparece (nem funciona) para quem usa a North de verdade.
   */
  const testMode = methods.includes("test");

  return (
    <div className="space-y-3" data-age-step={step}>
      <p
        role="status"
        aria-live="polite"
        className="text-center text-sm leading-relaxed text-foreground"
      >
        {AGE_STEP_TEXT[step]}
      </p>

      {start && !cinMode && step !== "unavailable" && (
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          {AGE_STEP_TEXT.unavailable}
        </p>
      )}

      {CAN_REVIEW.has(step) && challengeId && (
        <button type="button" disabled={busy} className={SECONDARY} onClick={requestReview}>
          Pedir revisão por uma pessoa da equipe
        </button>
      )}

      {step === "pending" && challengeId && (
        <button
          type="button"
          disabled={busy}
          className={SECONDARY}
          onClick={() => checkReview(challengeId)}
        >
          Ver se já tem resposta
        </button>
      )}

      {start && testMode && (
        <div
          className="rounded-2xl border border-dashed border-[#c0392b]/50 px-4 py-3 text-center"
          data-age-method="test"
        >
          <p className="text-xs leading-relaxed text-muted-foreground">
            Ambiente de teste: dá para pular a confirmação de idade. Isto não existe em produção.
          </p>
          <button
            type="button"
            disabled={busy || readingPdf}
            onClick={() => void run("test", { testOutcome: "VERIFIED" })}
            className="mt-2 rounded-full px-4 py-2 text-xs text-[#fbf3dc] underline-offset-4 transition-colors hover:bg-white/[0.04] hover:underline disabled:opacity-50"
          >
            Pular verificação (só teste)
          </button>
        </div>
      )}

      {start && cinMode && (
        <div className="space-y-4" data-age-method="cin_ocr_face">
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            {AGE_SELFIE_REQUIRED
              ? "Preciso de uma imagem da sua Carteira de Identidade (CIN) e de uma selfie. Elas servem só para esta confirmação e são descartadas logo em seguida — nada fica guardado."
              : "Preciso só de uma imagem da sua Carteira de Identidade (CIN), para ler a data de nascimento. Ela serve só para esta confirmação e é descartada logo em seguida — nada fica guardado."}
          </p>

          <div
            role="radiogroup"
            aria-label="Qual documento você tem?"
            className="grid grid-cols-2 gap-2"
          >
            {(
              [
                ["fisica", "Tenho a CIN em mãos"],
                ["digital", "Só tenho a CIN digital"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={docKind === id}
                disabled={busy}
                onClick={() => {
                  setDocKind(id);
                  setFileNote(null);
                }}
                className={cn(CHOICE, docKind === id ? CHOICE_ON : CHOICE_OFF)}
              >
                {label}
              </button>
            ))}
          </div>

          {docKind === "fisica" && (
            <p className="rounded-2xl bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              Fotografe a <strong className="font-medium text-foreground/90">frente</strong> do
              documento num lugar claro, sem reflexo, com o documento inteiro aparecendo e a data de
              nascimento legível.
            </p>
          )}

          {docKind === "digital" && (
            <div className="rounded-2xl bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              <p className="text-foreground/90">Envie o PDF da CIN que o app gov.br gera:</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                <li>No app gov.br, abra a aba Carteira e toque na sua Carteira de Identidade.</li>
                <li>Use a opção de compartilhar o documento e escolha PDF. Salve no celular.</li>
                <li>Escolha esse PDF no campo abaixo. Eu leio o arquivo direto, sem print.</li>
              </ol>
              <p className="mt-2">
                Também vale um print ou uma foto do documento. A CIN só aparece no app para contas
                gov.br nível prata ou ouro.
              </p>
            </div>
          )}

          {docKind && (
            <>
              <FilePick
                icon="document"
                title={
                  docKind === "digital" ? "PDF ou print da CIN digital" : "Foto da CIN (frente)"
                }
                hint={
                  readingPdf
                    ? "Lendo o PDF…"
                    : docKind === "digital"
                      ? "O PDF do app gov.br, ou um print/foto do documento."
                      : "Documento inteiro, em lugar claro e sem reflexo."
                }
                file={cinFile}
                accept="image/jpeg,image/png,image/webp,application/pdf"
                disabled={busy || readingPdf}
                onPick={(file) => void pickDocument(file)}
              />
              {AGE_SELFIE_REQUIRED && (
                <>
                  <FilePick
                    icon="selfie"
                    title="Selfie"
                    hint="Rosto de frente, em lugar claro, sem óculos escuros, boné ou máscara."
                    file={selfieFile}
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onPick={pickSelfie}
                    onOpen={() => setCameraOpen(true)}
                  />
                  <SelfieCamera
                    open={cameraOpen}
                    onClose={closeCamera}
                    onTake={pickSelfie}
                    onPickFile={pickSelfie}
                  />
                </>
              )}
              {fileNote && (
                <p role="alert" className="text-center text-xs leading-relaxed text-[#fbf3dc]/90">
                  {fileNote}
                </p>
              )}
              <button
                type="button"
                disabled={busy || readingPdf}
                className={BUTTON}
                onClick={sendCin}
              >
                {step === "start" ? "Confirmar minha idade" : "Tentar de novo"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
