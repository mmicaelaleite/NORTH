import type { ToastKind } from "@/lib/login-feedback";
import { cn } from "@/lib/utils";

export type ToastState = { id: number; kind: ToastKind; text: string; leaving?: boolean };

const DOT: Record<ToastKind, string> = {
  err: "#e8955a",
  wait: "#b9a98a",
  info: "#d9cfb8",
  ok: "#e2b866",
};

const BORDER: Record<ToastKind, string> = {
  err: "rgba(232,149,90,.32)",
  wait: "rgba(185,169,138,.28)",
  info: "rgba(217,207,184,.24)",
  ok: "rgba(226,184,102,.36)",
};

/** Pop-up único do login: aparece no topo, some sozinho, pode ser fechado. Lido por leitor de tela. */
export function LoginToast({ toast, onClose }: { toast: ToastState | null; onClose: () => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))]"
      aria-live={toast?.kind === "err" ? "assertive" : "polite"}
      role="status"
    >
      {toast && (
        <div
          key={toast.id}
          data-kind={toast.kind}
          data-leaving={toast.leaving ? "" : undefined}
          className={cn(
            "nx-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[18px] border px-4 py-3",
            "bg-[#0d0c0a]/95 text-[0.9rem] leading-snug text-[#fbf3dc] shadow-[0_18px_50px_-20px_rgba(0,0,0,.9)] backdrop-blur",
          )}
          style={{ borderColor: BORDER[toast.kind] }}
        >
          <span
            className="mt-[0.4rem] h-2 w-2 shrink-0 rounded-full"
            style={{ background: DOT[toast.kind], boxShadow: `0 0 10px ${DOT[toast.kind]}` }}
          />
          <p className="flex-1">{toast.text}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar aviso"
            className="-mr-1 -mt-0.5 rounded-full px-2 text-lg leading-none text-[#9a9488] transition-colors hover:text-[#fbf3dc] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#e2b866]"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
