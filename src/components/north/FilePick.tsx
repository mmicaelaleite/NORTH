import { Camera, Check, IdCard } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Cartão de envio de imagem (no lugar do campo de arquivo nativo do navegador).
 * A imagem escolhida aparece só como miniatura local (URL temporária do navegador); nada é
 * enviado nem guardado aqui.
 */
export function FilePick({
  icon,
  title,
  hint,
  file,
  accept,
  capture,
  disabled,
  onPick,
  onOpen,
}: {
  icon: "document" | "selfie";
  title: string;
  hint: string;
  file: File | null;
  accept: string;
  capture?: "user" | "environment";
  disabled?: boolean;
  onPick: (file: File | null) => void;
  /** Quando dado, o cartão vira um botão que chama isto (ex.: abrir a câmera na página). */
  onOpen?: () => void;
}) {
  const id = useId();
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const Icon = icon === "selfie" ? Camera : IdCard;
  const chosen = Boolean(file);

  const Root = onOpen ? "button" : "label";
  const rootProps = onOpen
    ? { type: "button" as const, onClick: onOpen, disabled }
    : { htmlFor: id };

  return (
    <Root
      {...rootProps}
      className={cn(
        "w-full focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary/60",
        "group flex cursor-pointer items-center gap-4 rounded-2xl border px-4 py-3.5 text-left transition-[border-color,background-color,box-shadow] duration-300",
        "has-[input:focus-visible]:outline has-[input:focus-visible]:outline-1 has-[input:focus-visible]:outline-primary/60",
        chosen
          ? "border-primary/50 bg-primary/[0.07]"
          : "border-dashed border-[rgba(226,184,102,.35)] bg-white/[0.02] hover:border-primary/60 hover:bg-white/[0.04] hover:shadow-[var(--shadow-glow)]",
        disabled && "pointer-events-none opacity-50",
      )}
    >
      <span
        className={cn(
          "relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border",
          chosen ? "border-primary/40" : "border-[rgba(226,184,102,.2)] bg-primary/[0.06]",
        )}
        aria-hidden="true"
      >
        {preview ? (
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <Icon className="h-6 w-6 text-primary/85" strokeWidth={1.5} />
        )}
        {chosen && (
          <span className="absolute right-0.5 bottom-0.5 grid h-4 w-4 place-items-center rounded-full bg-primary text-[#1a1206]">
            <Check className="h-3 w-3" strokeWidth={2.5} />
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-sm text-[#fbf3dc]">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {chosen ? "Pronto. Toque para trocar." : hint}
        </span>
      </span>

      <span
        className={cn(
          "shrink-0 rounded-full px-3.5 py-1.5 text-xs transition-colors",
          chosen ? "text-primary/90" : "bg-primary/15 text-[#fbf3dc] group-hover:bg-primary/25",
        )}
        aria-hidden="true"
      >
        {chosen ? "Trocar" : icon === "selfie" ? "Tirar" : "Escolher"}
      </span>

      {!onOpen && (
        <input
          id={id}
          type="file"
          accept={accept}
          capture={capture}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            onPick(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      )}
    </Root>
  );
}
