import { Camera, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Câmera na própria página para a selfie da verificação 18+ (no computador, o campo de arquivo
 * só abre o Explorer). A imagem fica só na memória do navegador até a pessoa confirmar; a câmera
 * desliga ao fechar ou ao confirmar. Nada é gravado aqui.
 */
type State =
  | { kind: "starting" }
  | { kind: "live" }
  | { kind: "taken"; url: string; blob: Blob }
  | { kind: "error"; text: string };

const CAMERA_ERROR: Record<string, string> = {
  NotAllowedError:
    "A câmera não foi liberada. Libere o acesso à câmera no navegador (ícone ao lado do endereço) ou escolha uma foto.",
  NotFoundError: "Não encontrei uma câmera neste aparelho. Você pode escolher uma foto.",
  NotReadableError:
    "A câmera está sendo usada por outro programa. Feche o outro programa e tente de novo, ou escolha uma foto.",
};

export function SelfieCamera({
  open,
  onClose,
  onTake,
  onPickFile,
}: {
  open: boolean;
  onClose: () => void;
  onTake: (file: File) => void;
  /** alternativa: escolher uma foto do aparelho */
  onPickFile: (file: File | null) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: "starting" });

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  const start = useCallback(async () => {
    setState({ kind: "starting" });
    if (!navigator.mediaDevices?.getUserMedia) {
      return setState({
        kind: "error",
        text: "Este navegador não abre a câmera por aqui. Você pode escolher uma foto.",
      });
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      stream.current = media;
      if (video.current) {
        video.current.srcObject = media;
        await video.current.play().catch(() => {});
      }
      setState({ kind: "live" });
    } catch (error) {
      const name = (error as { name?: string } | null)?.name ?? "";
      setState({
        kind: "error",
        text:
          CAMERA_ERROR[name] ??
          "Não consegui abrir a câmera agora. Tente de novo ou escolha uma foto.",
      });
    }
  }, []);

  // Abre/fecha a câmera junto com a janela; trava a rolagem da página atrás.
  useEffect(() => {
    if (!open) return;
    void start();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      stop();
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, start, stop, onClose]);

  // Libera a prévia ao trocar ou sair.
  useEffect(() => {
    return () => {
      if (state.kind === "taken") URL.revokeObjectURL(state.url);
    };
  }, [state]);

  function take() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    // A foto sai como a câmera vê (sem espelho); só a prévia ao vivo é espelhada.
    canvas.getContext("2d")?.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stop();
        setState({ kind: "taken", url: URL.createObjectURL(blob), blob });
      },
      "image/jpeg",
      0.92,
    );
  }

  function confirm() {
    if (state.kind !== "taken") return;
    onTake(new File([state.blob], "selfie.jpg", { type: "image/jpeg" }));
    onClose();
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tirar selfie"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-3xl border border-[rgba(226,184,102,.18)] bg-background p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-light text-[#fbf3dc]">Tirar selfie</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-black">
          {state.kind === "taken" ? (
            <img src={state.url} alt="Sua selfie" className="h-full w-full object-cover" />
          ) : (
            <video
              ref={video}
              autoPlay
              playsInline
              muted
              className={cn(
                "h-full w-full -scale-x-100 object-cover transition-opacity duration-500",
                state.kind === "live" ? "opacity-100" : "opacity-0",
              )}
            />
          )}

          {(state.kind === "live" || state.kind === "starting") && (
            <div
              className="pointer-events-none absolute inset-0 grid place-items-center"
              aria-hidden="true"
            >
              <div className="h-[62%] w-[58%] rounded-[50%] border-2 border-dashed border-[#F2EFE8]/70 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
            </div>
          )}

          {state.kind === "starting" && (
            <p
              className="absolute inset-x-0 bottom-4 text-center text-xs text-[#F2EFE8]/80"
              role="status"
            >
              Abrindo a câmera…
            </p>
          )}

          {state.kind === "error" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <p role="alert" className="text-sm leading-relaxed text-[#fbf3dc]/90">
                {state.text}
              </p>
            </div>
          )}
        </div>

        <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
          {state.kind === "taken"
            ? "O rosto ficou nítido e inteiro? Se sim, use esta foto."
            : "Encaixe o rosto na moldura, de frente, em lugar claro. Sem óculos escuros, boné ou máscara."}
        </p>

        <div className="mt-4 flex flex-col gap-2">
          {state.kind === "live" && (
            <button
              type="button"
              onClick={take}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-medium text-[#1a1206] transition-shadow hover:shadow-[var(--shadow-glow)]"
            >
              <Camera className="h-4 w-4" /> Tirar foto
            </button>
          )}
          {state.kind === "taken" && (
            <>
              <button
                type="button"
                onClick={confirm}
                className="h-[52px] w-full rounded-full bg-primary text-[15px] font-medium text-[#1a1206] transition-shadow hover:shadow-[var(--shadow-glow)]"
              >
                Usar esta foto
              </button>
              <button
                type="button"
                onClick={() => void start()}
                className="flex h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[rgba(226,184,102,.25)] text-sm text-[#fbf3dc] transition-colors hover:bg-white/[0.04]"
              >
                <RotateCcw className="h-4 w-4" /> Tirar outra
              </button>
            </>
          )}
          {state.kind === "error" && (
            <button
              type="button"
              onClick={() => void start()}
              className="h-[46px] w-full rounded-full border border-[rgba(226,184,102,.25)] text-sm text-[#fbf3dc] transition-colors hover:bg-white/[0.04]"
            >
              Tentar a câmera de novo
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="rounded-full px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            Prefiro escolher uma foto do aparelho
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              if (!file) return;
              onPickFile(file);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
