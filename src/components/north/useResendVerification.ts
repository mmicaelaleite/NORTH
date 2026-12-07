import { useCallback, useEffect, useState } from "react";

import type { useLoginStage } from "@/components/north/useLoginStage";
import { authClient } from "@/lib/auth-client";
import {
  feedbackBeforeSubmit,
  feedbackFromError,
  RESEND_COOLDOWN_S,
  RESENT_FEEDBACK,
  VERIFY_CALLBACK,
} from "@/lib/login-feedback";

/**
 * Reenvio do e-mail de confirmação (Better Auth /send-verification-email). A resposta é a mesma
 * exista ou não a conta (o servidor também iguala o tempo), então a tela nunca revela cadastros.
 * Depois de cada envio, o botão espera RESEND_COOLDOWN_S segundos (o servidor ainda limita).
 */
export function useResendVerification(stage: ReturnType<typeof useLoginStage>) {
  const { show, run } = stage;
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const resend = useCallback(
    (email: string) => {
      if (cooldown > 0) return;
      const check = feedbackBeforeSubmit({ email });
      if (check) return show(check);
      void run(async () => {
        const { error } = await authClient.sendVerificationEmail({
          email: email.trim(),
          callbackURL: VERIFY_CALLBACK,
        });
        if (error) return show(feedbackFromError(error));
        show(RESENT_FEEDBACK);
        setCooldown(RESEND_COOLDOWN_S);
      });
    },
    [cooldown, run, show],
  );

  const label = cooldown > 0 ? `Reenviar em ${cooldown}s` : "Reenviar e-mail de confirmação";
  return { resend, cooldown, label };
}
