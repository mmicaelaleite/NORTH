import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { GoogleButton } from "@/components/north/GoogleButton";
import { FIELD, LABEL, MAIN, PRIMARY, QUIET, TITLE } from "@/components/north/login-ui";
import { LoginToast } from "@/components/north/LoginToast";
import { Wordmark } from "@/components/north/Wordmark";
import { ReactiveEclipse } from "@/components/north/ReactiveEclipse";
import { useLoginStage } from "@/components/north/useLoginStage";
import { useResendVerification } from "@/components/north/useResendVerification";
import { REVIEW_STORAGE_KEY } from "@/lib/age-step";
import { authClient } from "@/lib/auth-client";
import {
  feedbackBeforeSubmit,
  feedbackFromError,
  feedbackFromVerifyError,
  GOOGLE_SOON_FEEDBACK,
  MIN_PASSWORD,
  VERIFIED_FEEDBACK,
} from "@/lib/login-feedback";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar na North — sua conversa continua com você" },
      {
        name: "description",
        content:
          "Entre na North para que sua conversa e sua jornada fiquem guardadas com segurança e continuem de onde pararam.",
      },
      { property: "og:title", content: "Entrar na North" },
      {
        property: "og:description",
        content: "Sua conversa com a North, guardada com segurança e sempre por perto.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

/** Fases do /auth. O cadastro (com a verificação 18+) fica em /criar-conta. */
type Mode = "entrar" | "recuperar" | "nova-senha" | "dentro";

/** Tempo para o eclipse "abrir" antes de levar a pessoa para a conversa. */
const ENTER_DELAY_MS = 850;

const INTRO: Record<Mode, { title: string; text: string }> = {
  entrar: { title: "Bom te ver.", text: "Entre para continuar a conversa." },
  recuperar: {
    title: "Vamos recuperar.",
    text: "Me diz o seu e-mail e eu te mando um link para criar uma nova senha.",
  },
  "nova-senha": { title: "Senha nova.", text: "Escolha uma nova senha para a sua conta." },
  dentro: {
    title: "Que bom ter você aqui.",
    text: "A conversa abre em seguida, do ponto em que você parou.",
  },
};

const SUBMIT: Record<Exclude<Mode, "dentro">, string> = {
  entrar: "Entrar",
  recuperar: "Enviar link",
  "nova-senha": "Salvar nova senha",
};

function AuthPage() {
  const navigate = useNavigate();
  const stage = useLoginStage();
  const { show, run, keystroke, focusField } = stage;
  const [mode, setMode] = useState<Mode>("entrar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invalid, setInvalid] = useState<"email" | "password" | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [needsVerify, setNeedsVerify] = useState(false);
  const verify = useResendVerification(stage);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Quais formas de entrar estão ativas neste ambiente (o Google só aparece se estiver configurado).
    void fetch("/api/auth-options", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { google: false }))
      .then((options: { google?: boolean }) => setGoogleEnabled(Boolean(options.google)))
      .catch(() => setGoogleEnabled(false));
  }, []);

  useEffect(() => {
    // O link do e-mail de nova senha volta para /auth?modo=nova-senha&token=… (ou &error=INVALID_TOKEN).
    const params = new URLSearchParams(window.location.search);
    if (params.get("modo") === "nova-senha") {
      setMode("nova-senha");
      setResetToken(params.get("token"));
      if (params.get("error")) show(feedbackFromError({ code: params.get("error") ?? "" }));
      return;
    }
    // O link de confirmação de e-mail volta para /auth?modo=email-confirmado (ou &error=…).
    if (params.get("modo") === "email-confirmado") {
      window.history.replaceState(null, "", "/auth");
      const error = params.get("error");
      if (error) {
        setNeedsVerify(true);
        show(feedbackFromVerifyError(error));
        return;
      }
      void authClient.getSession().then(({ data }) => {
        if (!data?.session) {
          show({ kind: "ok", mood: "attn", text: "E-mail confirmado. Agora é só entrar." });
          return;
        }
        setMode("dentro");
        show(VERIFIED_FEEDBACK);
        window.setTimeout(() => void navigate({ to: "/" }), ENTER_DELAY_MS);
      });
      return;
    }
    // A3.8: quem pediu revisão do 18+ volta direto para a verificação (agora no /criar-conta).
    if (window.localStorage.getItem(REVIEW_STORAGE_KEY)) {
      void navigate({ to: "/criar-conta" });
      return;
    }
    void authClient.getSession().then(({ data }) => {
      if (data?.session) void navigate({ to: "/" });
    });
  }, [navigate, show]);

  function switchMode(next: Mode) {
    setMode(next);
    setPassword("");
    setInvalid(null);
    focusField("idle");
  }

  function backToEntrar() {
    window.history.replaceState(null, "", "/auth");
    switchMode("entrar");
  }

  /** Entrou: o eclipse abre (clarão), um pop-up confirma e a conversa abre logo depois. */
  function enter() {
    setMode("dentro");
    show({ kind: "ok", mood: "ok", text: "Tudo certo. Abrindo a sua conversa…" });
    window.setTimeout(() => void navigate({ to: "/" }), ENTER_DELAY_MS);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (mode === "dentro") return;

    // Conferência local primeiro: campo vazio ou e-mail incompleto nem vai ao servidor.
    const check = feedbackBeforeSubmit({
      email: mode === "nova-senha" ? undefined : email,
      password: mode === "recuperar" ? undefined : password,
    });
    if (check) {
      const field = /e-mail/i.test(check.text) ? "email" : "password";
      setInvalid(field);
      show(check);
      (field === "email" ? emailRef : passwordRef).current?.focus();
      return;
    }
    setInvalid(null);

    void run(async () => {
      if (mode === "entrar") {
        const { error } = await authClient.signIn.email({ email: email.trim(), password });
        if (error) {
          setPassword("");
          const feedback = feedbackFromError(error);
          // Conta esperando confirmação: aparece o "reenviar" logo abaixo.
          if (feedback.kind === "info") setNeedsVerify(true);
          show(feedback);
          return;
        }
        enter();
      } else if (mode === "recuperar") {
        const { error } = await authClient.requestPasswordReset({
          email: email.trim(),
          redirectTo: `${window.location.origin}/auth?modo=nova-senha`,
        });
        if (error) return show(feedbackFromError(error));
        // Mesma resposta exista ou não a conta — não revela quais e-mails estão cadastrados.
        show({
          kind: "ok",
          mood: "attn",
          text: "Se esse e-mail tiver conta, você vai receber um link para criar uma nova senha.",
        });
        backToEntrar();
      } else {
        if (!resetToken) return show(feedbackFromError({ code: "INVALID_TOKEN" }));
        const { error } = await authClient.resetPassword({
          newPassword: password,
          token: resetToken,
        });
        if (error) return show(feedbackFromError(error));
        show({
          kind: "ok",
          mood: "attn",
          text: "Senha atualizada. Agora é só entrar com a nova senha.",
        });
        backToEntrar();
      }
    });
  }

  function handleGoogle() {
    if (!googleEnabled) return show(GOOGLE_SOON_FEEDBACK);
    void run(async () => {
      const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
      if (error)
        show({
          kind: "err",
          mood: "err",
          text: "Não consegui entrar com o Google agora. Tenta pelo e-mail?",
        });
      // Sem erro: o navegador é redirecionado para o Google.
    });
  }

  const intro = INTRO[mode];
  const locked = stage.busy || mode === "dentro";

  return (
    <main className={MAIN}>
      <LoginToast toast={stage.toast} onClose={stage.dismiss} />

      <ReactiveEclipse
        mood={stage.mood}
        look={stage.look}
        pulse={stage.pulse}
        shake={stage.shake}
      />

      <Wordmark as="p" centered className="mt-7 text-sm" />

      <section key={mode} className="nx-phase mt-8 w-full max-w-sm">
        <header className="mb-8 text-center">
          <h1 className={TITLE}>{intro.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{intro.text}</p>
        </header>

        {mode !== "dentro" && (
          <>
            {mode === "entrar" && (
              <GoogleButton onClick={handleGoogle} disabled={locked} available={googleEnabled} />
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode !== "nova-senha" && (
                <div>
                  <label htmlFor="auth-email" className={LABEL}>
                    E-mail
                  </label>
                  <input
                    ref={emailRef}
                    id="auth-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="voce@exemplo.com"
                    value={email}
                    aria-invalid={invalid === "email"}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (invalid === "email") setInvalid(null);
                      keystroke();
                    }}
                    onFocus={() => focusField("attn")}
                    onBlur={() => focusField("idle")}
                    className={FIELD}
                  />
                </div>
              )}
              {mode !== "recuperar" && (
                <div>
                  <label htmlFor="auth-password" className={LABEL}>
                    {mode === "nova-senha" ? "Nova senha" : "Senha"}
                  </label>
                  <input
                    ref={passwordRef}
                    id="auth-password"
                    type="password"
                    autoComplete={mode === "entrar" ? "current-password" : "new-password"}
                    minLength={MIN_PASSWORD}
                    value={password}
                    aria-invalid={invalid === "password"}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (invalid === "password") setInvalid(null);
                      keystroke();
                    }}
                    onFocus={() => focusField("shy")}
                    onBlur={() => focusField("idle")}
                    className={FIELD}
                  />
                </div>
              )}
              <div className="pt-2">
                <button type="submit" disabled={locked} aria-busy={stage.busy} className={PRIMARY}>
                  {stage.busy ? "Um instante…" : SUBMIT[mode]}
                </button>
              </div>
            </form>

            <div className="mt-6 flex flex-col items-center gap-1">
              {mode === "entrar" ? (
                <>
                  {needsVerify && (
                    <button
                      type="button"
                      onClick={() => verify.resend(email)}
                      disabled={stage.busy || verify.cooldown > 0}
                      className={`${QUIET} nx-phase mb-1 text-primary hover:text-[#fbf3dc] disabled:text-muted-foreground`}
                    >
                      {verify.label}
                    </button>
                  )}
                  <button type="button" onClick={() => switchMode("recuperar")} className={QUIET}>
                    Esqueci minha senha
                  </button>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Ainda não tem conta?{" "}
                    <Link
                      to="/criar-conta"
                      className="font-medium text-primary underline-offset-4 transition-colors hover:text-[#fbf3dc] hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                      Criar conta
                    </Link>
                  </p>
                </>
              ) : (
                <button type="button" onClick={backToEntrar} className={QUIET}>
                  Voltar para entrar
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
