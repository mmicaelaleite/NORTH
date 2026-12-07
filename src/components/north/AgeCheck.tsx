import { useEffect, useState } from "react";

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
 * Métodos: os que o servidor disser em /api/auth-options (`ageMethods`). O método "test" só
 * existe no ambiente local e aparece com o aviso "ambiente de teste".
 */
type Props = {
  methods: string[];
  step: AgeStep;
  onStep: (step: AgeStep) => void;
};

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
const SECONDARY =
  "w-full rounded-full border border-border bg-foreground/[0.04] px-5 py-3 text-sm text-foreground transition-colors hover:bg-foreground/[0.08] disabled:opacity-50";

export function AgeCheck({ methods, step, onStep }: Props) {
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

  const testMode = methods.includes("test");
  // A3.6 (DEC-022): foto da CIN + selfie, lidas só em memória e enviadas uma única vez.
  const cinMode = methods.includes("cin_ocr_face");
  const [cinFile, setCinFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);

  async function sendCin() {
    if (!cinFile || !selfieFile) return;
    if (cinFile.size > MAX_IMAGE_BYTES || selfieFile.size > MAX_IMAGE_BYTES) {
      setFileNote("Cada foto pode ter até 4 MB. Tenta uma foto menor?");
      return;
    }
    setFileNote(null);
    const [document, selfie] = await Promise.all([asDataUrl(cinFile), asDataUrl(selfieFile)]);
    setCinFile(null);
    setSelfieFile(null);
    await run("cin_ocr_face", { document, selfie });
  }
  const start = CAN_START.has(step);

  return (
    <div className="space-y-3" data-age-step={step}>
      <p
        role="status"
        aria-live="polite"
        className="text-center text-sm leading-relaxed text-foreground"
      >
        {AGE_STEP_TEXT[step]}
      </p>

      {start && methods.length === 0 && step !== "unavailable" && (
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

      {start && cinMode && (
        <div className="space-y-2" data-age-method="cin_ocr_face">
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            Envie uma foto da frente da sua Carteira de Identidade (CIN) e uma selfie. As imagens
            servem só para esta confirmação e são descartadas logo em seguida — nada fica guardado.
          </p>
          <label className="block text-xs text-muted-foreground">
            Foto da CIN (frente)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => setCinFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-xs text-foreground"
            />
          </label>
          <label className="block text-xs text-muted-foreground">
            Selfie
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="user"
              disabled={busy}
              onChange={(e) => setSelfieFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-xs text-foreground"
            />
          </label>
          {fileNote && <p className="text-center text-xs text-muted-foreground">{fileNote}</p>}
          <button
            type="button"
            disabled={busy || !cinFile || !selfieFile}
            className={BUTTON}
            onClick={sendCin}
          >
            {step === "start" ? "Confirmar minha idade" : "Tentar de novo"}
          </button>
        </div>
      )}

      {start && testMode && (
        <div className="space-y-2 rounded-2xl border border-dashed border-border px-4 py-3">
          <p className="text-center text-xs text-muted-foreground">
            Ambiente de teste — simular o resultado da verificação:
          </p>
          <button
            type="button"
            disabled={busy}
            className={BUTTON}
            onClick={() => run("test", { testOutcome: "VERIFIED" })}
          >
            {step === "start" ? "Confirmar minha idade" : "Tentar de novo"} (maior de idade)
          </button>
          <button
            type="button"
            disabled={busy}
            className={SECONDARY}
            onClick={() => run("test", { testOutcome: "INCONCLUSIVE" })}
          >
            Simular: não deu para confirmar
          </button>
          <button
            type="button"
            disabled={busy}
            className={SECONDARY}
            onClick={() => run("test", { testOutcome: "NOT_ELIGIBLE" })}
          >
            Simular: menor de 18
          </button>
        </div>
      )}
    </div>
  );
}
