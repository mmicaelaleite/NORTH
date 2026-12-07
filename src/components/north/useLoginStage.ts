import { useCallback, useEffect, useRef, useState } from "react";

import type { ToastState } from "@/components/north/LoginToast";
import {
  type EclipseMood,
  type Feedback,
  feedbackFromError,
  OFFLINE_FEEDBACK,
  SLOW_AFTER_MS,
  SLOW_FEEDBACK,
} from "@/lib/login-feedback";

/** Humores de repouso — vêm do foco nos campos. Os outros são passageiros (reação). */
type RestMood = "idle" | "attn" | "shy";

const TOAST_MS: Record<ToastState["kind"], number> = {
  err: 4200,
  info: 6500,
  wait: 7000,
  ok: 3200,
};
/** Quanto tempo cada reação segura o eclipse antes de ele voltar ao humor de repouso. */
const HOLD_MS: Partial<Record<EclipseMood, number>> = { err: 1800, wait: 5200 };

/**
 * Palco das telas de entrada: junta o eclipse (humor, olhar, ondas, tremor) e o pop-up,
 * e protege o envio (sem clique duplo, aviso de resposta lenta, aviso de sem internet).
 */
export function useLoginStage() {
  const [rest, setRest] = useState<RestMood>("idle");
  const [reaction, setReaction] = useState<EclipseMood | null>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [pulse, setPulse] = useState(0);
  const [shake, setShake] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [busy, setBusy] = useState(false);

  const busyRef = useRef(false);
  const focusLook = useRef<{ x: number; y: number } | null>(null);
  const timers = useRef<{ toast?: number; leave?: number; hold?: number }>({});
  const seq = useRef(0);

  const clear = (k: keyof typeof timers.current) => {
    window.clearTimeout(timers.current[k]);
    timers.current[k] = undefined;
  };

  const dismiss = useCallback(() => {
    clear("toast");
    setToast((t) => (t && !t.leaving ? { ...t, leaving: true } : t));
    clear("leave");
    timers.current.leave = window.setTimeout(() => setToast(null), 300);
  }, []);

  /** Mostra um pop-up e faz o eclipse reagir. */
  const show = useCallback(
    (f: Feedback) => {
      clear("leave");
      clear("toast");
      seq.current += 1;
      setToast({ id: seq.current, kind: f.kind, text: f.text });
      timers.current.toast = window.setTimeout(dismiss, TOAST_MS[f.kind]);

      setReaction(f.mood);
      if (f.mood === "err") setShake((n) => n + 1);
      clear("hold");
      // think/read/ok ficam até quem chamou trocar; o resto volta ao repouso sozinho.
      const sticky = f.mood === "think" || f.mood === "read" || f.mood === "ok";
      const hold = HOLD_MS[f.mood] ?? (sticky ? undefined : 2500);
      if (hold) timers.current.hold = window.setTimeout(() => setReaction(null), hold);
    },
    [dismiss],
  );

  /** Reação sem pop-up (ex.: "read" enquanto verifica a idade, "ok" ao entrar). */
  const react = useCallback((mood: EclipseMood | null) => {
    clear("hold");
    setReaction(mood);
  }, []);

  /** Cada tecla: uma onda na borda; e o eclipse sai da reação de erro (a pessoa já está corrigindo). */
  const keystroke = useCallback(() => {
    setPulse((n) => n + 1);
    setReaction((r) => (r === "err" ? null : r));
  }, []);

  /** Foco num campo: muda o repouso e o eclipse "olha" para o formulário. */
  const focusField = useCallback((mood: RestMood, toward = { x: 0, y: 0.9 }) => {
    setRest(mood);
    focusLook.current = mood === "idle" ? null : toward;
    setLook(focusLook.current ?? { x: 0, y: 0 });
  }, []);

  /** Envio protegido: sem clique duplo, "pensando" enquanto espera, pop-up se demorar ou cair. */
  const run = useCallback(
    async (task: () => Promise<void>) => {
      if (busyRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        show(OFFLINE_FEEDBACK);
        return;
      }
      busyRef.current = true;
      setBusy(true);
      react("think");
      const slow = window.setTimeout(() => show(SLOW_FEEDBACK), SLOW_AFTER_MS);
      try {
        await task();
      } catch (error) {
        show(feedbackFromError(error));
      } finally {
        window.clearTimeout(slow);
        busyRef.current = false;
        setBusy(false);
        setReaction((r) => (r === "think" ? null : r));
      }
    },
    [react, show],
  );

  // Ponteiro → olhar (um quadro por vez). Com campo em foco, o olhar fica no formulário.
  useEffect(() => {
    let frame = 0;
    let last = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      last = {
        x: Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1)),
        y: Math.max(-1, Math.min(1, (e.clientY / window.innerHeight) * 2 - 1)),
      };
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (!focusLook.current) setLook(last);
      });
    };
    const onOffline = () => show(OFFLINE_FEEDBACK);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("offline", onOffline);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [show]);

  useEffect(() => {
    const t = timers.current;
    return () => {
      window.clearTimeout(t.toast);
      window.clearTimeout(t.leave);
      window.clearTimeout(t.hold);
    };
  }, []);

  return {
    mood: reaction ?? rest,
    look,
    pulse,
    shake,
    toast,
    busy,
    show,
    react,
    dismiss,
    keystroke,
    focusField,
    run,
  };
}
