import { useEffect, useState } from "react";

import { LoginToast } from "@/components/north/LoginToast";
import { ReactiveEclipse } from "@/components/north/ReactiveEclipse";
import { useLoginStage } from "@/components/north/useLoginStage";
import { useResendVerification } from "@/components/north/useResendVerification";
import { type AccountMe, type AccountView, accountView } from "@/lib/account-state";

/**
 * Tela de estado da conta na página inicial (A3.7): há sessão, mas a conversa não abre.
 * Pergunta ao servidor (GET /api/account/me) o estado da PRÓPRIA conta e mostra a frase certa:
 * e-mail pendente (com "reenviar"), pausada (com a data), bloqueada, exclusão em andamento ou 18+.
 */
export function AccountStateNotice({
  onSignOut,
  onSessionEnded,
}: {
  onSignOut: () => void;
  /** A sessão acabou no meio do caminho (401): a página volta para "entrar". */
  onSessionEnded: () => void;
}) {
  const stage = useLoginStage();
  const verify = useResendVerification(stage);
  const [me, setMe] = useState<AccountMe | null>(null);
  const [view, setView] = useState<AccountView | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account/me", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return onSessionEnded();
        const data = res.ok ? ((await res.json()) as AccountMe) : null;
        if (cancelled) return;
        setMe(data);
        setView(accountView(data));
      })
      .catch(() => !cancelled && setView(accountView(null)));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!view) return null;

  return (
    <div className="animate-fade-up flex flex-col items-center text-center">
      <LoginToast toast={stage.toast} onClose={stage.dismiss} />
      <ReactiveEclipse
        size={120}
        mood={stage.mood === "idle" ? "wait" : stage.mood}
        look={stage.look}
        pulse={stage.pulse}
        shake={stage.shake}
      />
      <h2 className="font-display mt-8 text-xl font-light text-[#fbf3dc]">{view.title}</h2>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        {view.text}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {view.action === "resend_email" && me && (
          <button
            type="button"
            onClick={() => verify.resend(me.email)}
            disabled={stage.busy || verify.cooldown > 0}
            className="font-tech rounded-full bg-primary px-5 py-2 text-xs text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)] disabled:opacity-60"
          >
            {verify.label}
          </button>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="font-tech rounded-full border border-border bg-background/60 px-5 py-2 text-xs text-foreground backdrop-blur-sm transition-all hover:shadow-[var(--shadow-glow)]"
        >
          Sair
        </button>
      </div>
    </div>
  );
}
