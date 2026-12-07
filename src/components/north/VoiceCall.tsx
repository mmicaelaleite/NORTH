import { useCallback, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff } from "lucide-react";

import { useBackupVoice } from "@/hooks/use-backup-voice";
import { useConversation } from "@/components/north/ConversationContext";
import { Logo } from "@/components/north/Logo";
import { Wordmark } from "@/components/north/Wordmark";
import { cn } from "@/lib/utils";

type Caption = { id: number; role: "user" | "north"; text: string };

const STATUS_LABEL: Record<string, string> = {
  idle: "Toque no anel para falar",
  closed: "Toque no anel para falar",
  preparing: "Preparando a escuta…",
  listening: "Estou te ouvindo",
  thinking: "North está refletindo…",
  speaking: "North está falando… toque no anel para interromper",
};

/** Frase de abertura definida no módulo de persona de voz (servidor). */
async function voiceOpening(): Promise<string | undefined> {
  try {
    const res = await fetch("/api/voice-config", {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { opening?: unknown };
    return typeof body.opening === "string" ? body.opening : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Conversa por voz da North, 100% no navegador e sem custo de voz:
 * a fala vira texto (transcrição do navegador ou Whisper local), a resposta vem do /api/chat
 * (mesma conversa e mesma memória do texto) e o navegador lê a resposta em voz alta.
 */
export function VoiceCall() {
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [checking, setChecking] = useState(false);
  const captionId = useRef(0);
  const { talk } = useConversation();

  const addCaption = useCallback((role: Caption["role"], text: string) => {
    setCaptions((prev) => [...prev, { id: ++captionId.current, role, text }].slice(-6));
  }, []);

  const voice = useBackupVoice({ talk, onCaption: addCaption });
  const active = voice.status !== "idle" && voice.status !== "closed";
  const canStart = !active && !checking;
  const canInterrupt = voice.status === "speaking";

  const startCall = async () => {
    setChecking(true);
    const opening = await voiceOpening();
    setChecking(false);
    voice.start(opening);
  };

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={() => {
          if (canStart) void startCall();
          else if (canInterrupt) voice.interrupt();
        }}
        disabled={!canStart && !canInterrupt}
        aria-label={
          canStart
            ? "Iniciar conversa por voz com a North"
            : canInterrupt
              ? "Interromper a North e falar"
              : "Conversa por voz em andamento"
        }
        className={cn(
          "group relative grid place-items-center rounded-full outline-none transition-transform duration-700 ease-[var(--ease-soft)]",
          (canStart || canInterrupt) &&
            "cursor-pointer hover:scale-[1.03] focus-visible:scale-[1.03]",
          active && "scale-[1.06]",
        )}
      >
        <span
          className={cn(
            "absolute inset-0 rounded-full transition-opacity duration-1000",
            active ? "opacity-100" : "opacity-0 group-hover:opacity-60",
          )}
          style={{ background: "var(--gradient-ring)", transform: "scale(1.6)" }}
          aria-hidden="true"
        />
        <span
          className={cn(
            "relative transition-all duration-700",
            active && "drop-shadow-[0_0_28px_oklch(0.86_0.12_74/0.25)]",
          )}
        >
          <Logo size={148} showWordmark={false} lively={active} />
        </span>
      </button>

      {canStart && <Wordmark as="p" centered className="mt-8 text-sm" />}

      <p
        role="status"
        className={cn(
          "mt-6 text-sm transition-colors duration-700",
          active ? "text-foreground/90" : "text-muted-foreground",
        )}
      >
        {STATUS_LABEL[voice.status] ?? STATUS_LABEL.idle}
      </p>

      {voice.status === "preparing" && voice.progress !== null && (
        <p className="mt-2 text-xs text-muted-foreground/80">
          {`Baixando a escuta local: ${voice.progress}% (só na primeira vez)`}
        </p>
      )}

      {voice.error && (
        <p role="alert" className="mt-3 max-w-sm text-center text-sm text-muted-foreground">
          {friendlyError(voice.error)}
        </p>
      )}

      {captions.length > 0 && (
        <div className="mt-8 w-full max-w-md space-y-3" role="log" aria-live="polite">
          {captions.map((c) =>
            c.role === "user" ? (
              <p key={c.id} className="text-right text-sm leading-relaxed text-muted-foreground">
                {c.text}
              </p>
            ) : (
              <p key={c.id} className="text-left text-sm leading-relaxed text-foreground/95">
                {c.text}
              </p>
            ),
          )}
        </div>
      )}

      {active && (
        <div className="animate-fade-up mt-8 flex items-center gap-3">
          <button
            type="button"
            onClick={() => voice.setMuted(!voice.muted)}
            aria-label={voice.muted ? "Ativar microfone" : "Silenciar microfone"}
            className="panel grid h-11 w-11 place-items-center rounded-full text-foreground transition-shadow hover:shadow-[var(--shadow-glow)]"
          >
            {voice.muted ? (
              <MicOff className="h-4.5 w-4.5" strokeWidth={1.6} />
            ) : (
              <Mic className="h-4.5 w-4.5" strokeWidth={1.6} />
            )}
          </button>
          <button
            type="button"
            onClick={voice.stop}
            aria-label="Encerrar conversa por voz"
            className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)]"
          >
            <PhoneOff className="h-4.5 w-4.5" strokeWidth={1.6} />
          </button>
        </div>
      )}
    </div>
  );
}

/** traduz os avisos técnicos da chamada para algo que a pessoa entenda */
function friendlyError(message: string) {
  const m = message.toLowerCase();
  if (m === "unsupported")
    return "Este navegador não tem conversa por voz. Atualize o navegador ou converse comigo por texto aqui embaixo.";
  if (m.includes("local transcription"))
    return "Não consegui preparar a escuta. Confira sua internet (ela é baixada só na primeira vez) ou converse comigo por texto aqui embaixo.";
  if (m.includes("permission") || m.includes("notallowed") || m.includes("microphone"))
    return "Não consegui acessar seu microfone. Libere o microfone no navegador e toque no anel de novo.";
  if (m.includes("network") || m.includes("connection"))
    return "A conexão não conseguiu se firmar. Confira sua internet e toque no anel de novo.";
  return "Não consegui começar a conversa por voz agora. Toque no anel de novo daqui a pouco.";
}
