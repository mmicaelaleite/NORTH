import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { ReactiveEclipse } from "@/components/north/ReactiveEclipse";
import type { ConversationAccess } from "@/lib/conversation-access";
import {
  BREATH_TEXT,
  type BreathState,
  breathAt,
  EXHALE_MS,
  INHALE_MS,
  TOTAL_MS,
} from "@/lib/breathing";

const SCALE = { inhale: 1.22, exhale: 0.86, done: 1 } as const;

/**
 * Pausa guiada de 1 minuto (módulo "Respirar"). O eclipse da North cresce ao inspirar e recolhe
 * ao soltar; a frase acompanha. Esc ou "Encerrar" saem a qualquer momento. Com movimento reduzido,
 * o eclipse fica parado e só as frases guiam. Nada é gravado; nada vai para a IA.
 */
export function BreathingPause({
  access,
  onClose,
  onContinue,
}: {
  access: ConversationAccess;
  onClose: () => void;
  /** Voltar para a conversa (só quando ela está aberta). */
  onContinue: () => void;
}) {
  const [state, setState] = useState<BreathState>(() => breathAt(0));
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  // Relógio por quadro (sem acumular atraso); só re-renderiza quando muda fase ou segundo.
  useEffect(() => {
    const start = performance.now();
    setState(breathAt(0));
    let frame = 0;
    const tick = () => {
      const next = breathAt(performance.now() - start);
      setState((prev) =>
        prev.phase === next.phase && prev.secondsLeft === next.secondsLeft ? prev : next,
      );
      if (next.phase !== "done") frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const kick = requestAnimationFrame(() => setStarted(true));
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(kick);
    };
  }, [round]);

  // Esc fecha; a página por trás não rola; o foco entra na pausa e volta depois.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [onClose]);

  const done = state.phase === "done";
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const scale = started ? SCALE[state.phase] : 0.92;
  const duration =
    state.phase === "inhale" ? INHALE_MS : state.phase === "exhale" ? EXHALE_MS : 1200;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pausa de respiração de 1 minuto"
      className="nx-phase fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/95 px-6 backdrop-blur-sm"
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="font-tech absolute right-5 top-5 rounded-full px-4 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary/60"
      >
        {done ? "Fechar" : "Encerrar"}
      </button>

      <div
        className="nx-breath"
        style={{
          transform: `scale(${scale})`,
          transitionDuration: `${duration}ms`,
        }}
      >
        <ReactiveEclipse
          mood={done ? "ok" : state.phase === "inhale" ? "attn" : "idle"}
          size={200}
        />
      </div>

      <p
        key={state.phase + state.cycle}
        aria-live="polite"
        className="nx-phase font-display mt-14 text-2xl font-light text-[#F2EFE8] sm:text-3xl"
      >
        {BREATH_TEXT[state.phase]}
      </p>

      {!done ? (
        <p
          className="font-tech mt-4 text-xs tracking-[0.2em] text-muted-foreground"
          aria-hidden="true"
        >
          {state.secondsLeft}s
        </p>
      ) : (
        <div
          ref={doneRef}
          tabIndex={-1}
          className="nx-phase mt-6 flex flex-col items-center outline-none"
        >
          <p className="max-w-sm text-center text-sm leading-relaxed text-muted-foreground">
            Repara como o corpo está agora. Se quiser, a gente continua daqui.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {access === "open" && (
              <button
                type="button"
                onClick={onContinue}
                className="font-tech rounded-full bg-primary px-5 py-2.5 text-xs text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)]"
              >
                Contar para a North como foi
              </button>
            )}
            {access === "closed" && (
              <>
                <Link
                  to="/criar-conta"
                  className="font-tech rounded-full bg-primary px-5 py-2.5 text-xs text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)]"
                >
                  Criar conta para conversar
                </Link>
                <Link
                  to="/auth"
                  className="font-tech rounded-full border border-border px-5 py-2.5 text-xs text-foreground transition-all hover:shadow-[var(--shadow-glow)]"
                >
                  Entrar
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => setRound((r) => r + 1)}
              className="font-tech rounded-full border border-border px-5 py-2.5 text-xs text-foreground transition-all hover:shadow-[var(--shadow-glow)]"
            >
              Mais um minuto
            </button>
          </div>
        </div>
      )}

      {/* linha do minuto */}
      <div className="absolute inset-x-0 bottom-0 h-px bg-white/5" aria-hidden="true">
        <div
          className="h-full bg-primary/60"
          style={{ width: `${state.progress * 100}%`, transition: "width 1s linear" }}
        />
      </div>
      <span className="sr-only">Duração total: {TOTAL_MS / 1000} segundos.</span>
    </div>
  );
}
