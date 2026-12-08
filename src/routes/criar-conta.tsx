import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { AgeCheck, type EvidenceEvent } from "@/components/north/AgeCheck";
import { GoogleButton } from "@/components/north/GoogleButton";
import { FIELD, LABEL, MAIN, PRIMARY, TITLE } from "@/components/north/login-ui";
import { LoginToast } from "@/components/north/LoginToast";
import { Wordmark } from "@/components/north/Wordmark";
import { ReactiveEclipse } from "@/components/north/ReactiveEclipse";
import { useLoginStage } from "@/components/north/useLoginStage";
import { useResendVerification } from "@/components/north/useResendVerification";
import { AGE_STEP_TEXT, stepFromSignUpError, type AgeStep } from "@/lib/age-step";
import { authClient } from "@/lib/auth-client";
import { DISPLAY_NAME_MAX, normalizeDisplayName } from "@/lib/display-name";
import {
  feedbackBeforeSubmit,
  feedbackFromError,
  GOOGLE_SOON_FEEDBACK,
  MIN_PASSWORD,
  VERIFY_CALLBACK,
} from "@/lib/login-feedback";

export const Route = createFileRoute("/criar-conta")({
  head: () => ({
    meta: [
      { title: "Criar conta na North" },
      {
        name: "description",
        content: "Crie a sua conta para que a North lembre do que importa — e só para você.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CriarContaPage,
});

/** Tempo para o eclipse "abrir" antes de levar a pessoa para a conversa. */
const ENTER_DELAY_MS = 850;

type Phase = "form" | "confirmar" | "dentro";

function CriarContaPage() {
  const navigate = useNavigate();
  const stage = useLoginStage();
  const { show, react, run, keystroke, focusField } = stage;
  const verify = useResendVerification(stage);
  const [phase, setPhase] = useState<Phase>("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invalid, setInvalid] = useState<"name" | "email" | "password" | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  // A3.7: verificação 18+ antes do cadastro (métodos vêm do servidor).
  const [ageMethods, setAgeMethods] = useState<string[]>([]);
  const [ageStep, setAgeStep] = useState<AgeStep>("start");
  const refs = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
  };

  useEffect(() => {
    void fetch("/api/auth-options", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { google: false }))
      .then((options: { google?: boolean; ageMethods?: unknown }) => {
        setGoogleEnabled(Boolean(options.google));
        setAgeMethods(
          Array.isArray(options.ageMethods)
            ? options.ageMethods.filter((m): m is string => typeof m === "string")
            : [],
        );
      })
      .catch(() => setGoogleEnabled(false));
    void authClient.getSession().then(({ data }) => {
      if (data?.session) void navigate({ to: "/" });
    });
  }, [navigate]);

  /** Cada passo da verificação 18+ também move o eclipse (e erros puros viram pop-up). */
  function onAgeStep(step: AgeStep) {
    setAgeStep(step);
    if (step === "checking") react("read");
    else if (step === "verified")
      show({
        kind: "ok",
        mood: "attn",
        text: "Maioridade confirmada. Agora é só criar a sua conta.",
      });
    else if (step === "expired" || step === "unavailable")
      show({
        kind: step === "expired" ? "info" : "wait",
        mood: step === "expired" ? "err" : "wait",
        text: AGE_STEP_TEXT[step],
      });
    else if (step === "inconclusive" || step === "not_eligible" || step === "pending")
      react("wait");
    else react(null);
  }

  /** Cada imagem da verificação faz o eclipse reagir e diz o que falta. */
  function onEvidence(event: EvidenceEvent) {
    keystroke();
    if (event.kind === "reading_pdf") return react("read");
    if (event.kind === "problem") return show({ kind: "info", mood: "err", text: event.text });
    const has =
      event.kind === "selfie"
        ? "Selfie pronta."
        : event.fromPdf
          ? "PDF lido."
          : "Documento pronto.";
    show({ kind: "ok", mood: "attn", text: has });
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (phase !== "form") return;

    const check = feedbackBeforeSubmit({ name, email, password });
    if (check) {
      const field = /chame/.test(check.text)
        ? "name"
        : /e-mail/i.test(check.text)
          ? "email"
          : "password";
      setInvalid(field);
      show(check);
      refs[field].current?.focus();
      return;
    }
    // A2.1: o nome é o que a pessoa digitou (nunca o começo do e-mail).
    const displayName = normalizeDisplayName(name);
    if (!displayName) {
      setInvalid("name");
      show(feedbackFromError({ code: "INVALID_NAME" }));
      refs.name.current?.focus();
      return;
    }
    setInvalid(null);

    void run(async () => {
      const { data, error } = await authClient.signUp.email({
        email: email.trim(),
        password,
        name: displayName,
        // O link do e-mail de confirmação volta para o /auth, que mostra o resultado em pop-up.
        callbackURL: VERIFY_CALLBACK,
      });
      if (error) {
        // A3.5/A3.7: cadastro recusado por falta de confirmação de idade → volta para a verificação.
        const back = stepFromSignUpError((error as { code?: unknown }).code);
        if (back) {
          setAgeStep(back);
          show({
            kind: "info",
            mood: "wait",
            text:
              back === "expired" ? AGE_STEP_TEXT.expired : "Antes, preciso confirmar a sua idade.",
          });
          return;
        }
        show(feedbackFromError(error));
        return;
      }
      if (data?.token) {
        // Sem confirmação de e-mail obrigatória: a conta já está ativa e a sessão aberta.
        setPhase("dentro");
        show({ kind: "ok", mood: "ok", text: "Conta criada. Agora, um pouco sobre você…" });
        // Primeiro acesso: o onboarding de preferências vem antes da conversa (dá para pular).
        window.setTimeout(() => void navigate({ to: "/boas-vindas" }), ENTER_DELAY_MS);
        return;
      }
      setPhase("confirmar");
      show({ kind: "ok", mood: "attn", text: "Conta criada. Falta só confirmar o seu e-mail." });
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
          text: "Não consegui seguir com o Google agora. Tenta pelo e-mail?",
        });
    });
  }

  // A3.7: o formulário (e o Google) só aparecem depois da maioridade confirmada.
  const ageGate = ageStep !== "verified";
  const locked = stage.busy || phase !== "form";
  const view = phase !== "form" ? phase : ageGate ? "idade" : "form";
  const intro = {
    idade: { title: "Antes de começar.", text: "Uma confirmação rápida, e a conversa é sua." },
    form: {
      title: "Vamos criar a sua conta.",
      text: "Para que a North lembre do que importa — e só para você.",
    },
    confirmar: {
      title: "Quase lá.",
      text: "Mandei uma mensagem para o seu e-mail. Confirme por lá e depois é só entrar.",
    },
    dentro: { title: "Que bom ter você aqui.", text: "A conversa abre em seguida." },
  }[view];

  const field = (key: "name" | "email" | "password", value: string, set: (v: string) => void) => ({
    ref: refs[key],
    value,
    "aria-invalid": invalid === key,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      set(e.target.value);
      if (invalid === key) setInvalid(null);
      keystroke();
    },
    onBlur: () => focusField("idle"),
    className: FIELD,
  });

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

      <section key={view} className="nx-phase mt-8 w-full max-w-sm">
        <header className="mb-8 text-center">
          <h1 className={TITLE}>{intro.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{intro.text}</p>
        </header>

        {view === "idade" && (
          <AgeCheck
            methods={ageMethods}
            step={ageStep}
            onStep={onAgeStep}
            onEvidence={onEvidence}
          />
        )}

        {view === "form" && (
          <>
            <p className="sr-only" data-age-step="verified">
              Maioridade confirmada.
            </p>

            {/* A3.7: o Google só aparece depois da maioridade confirmada (como o formulário). */}
            <GoogleButton onClick={handleGoogle} disabled={locked} available={googleEnabled} />

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="cc-name" className={LABEL}>
                  Como você quer que eu te chame?
                </label>
                <input
                  id="cc-name"
                  type="text"
                  autoComplete="nickname"
                  maxLength={DISPLAY_NAME_MAX}
                  onFocus={() => focusField("attn")}
                  {...field("name", name, setName)}
                />
              </div>
              <div>
                <label htmlFor="cc-email" className={LABEL}>
                  E-mail
                </label>
                <input
                  id="cc-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  onFocus={() => focusField("attn")}
                  {...field("email", email, setEmail)}
                />
              </div>
              <div>
                <label htmlFor="cc-password" className={LABEL}>
                  Senha <span className="text-muted-foreground/60">(mínimo {MIN_PASSWORD})</span>
                </label>
                <input
                  id="cc-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD}
                  onFocus={() => focusField("shy")}
                  {...field("password", password, setPassword)}
                />
              </div>
              <div className="pt-2">
                <button type="submit" disabled={locked} aria-busy={stage.busy} className={PRIMARY}>
                  {stage.busy ? "Um instante…" : "Criar minha conta"}
                </button>
              </div>
            </form>
          </>
        )}

        {view === "confirmar" && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => verify.resend(email)}
              disabled={stage.busy || verify.cooldown > 0}
              className="h-[46px] rounded-full border border-[rgba(226,184,102,.25)] px-6 text-sm text-[#fbf3dc] transition-colors hover:bg-white/[0.04] disabled:opacity-60"
            >
              {verify.label}
            </button>
          </div>
        )}

        {view !== "dentro" && (
          <p className="mt-7 text-center text-sm text-muted-foreground">
            {view === "confirmar" ? "Confirmou o e-mail? " : "Já tem conta? "}
            <Link
              to="/auth"
              className="font-medium text-primary underline-offset-4 transition-colors hover:text-[#fbf3dc] hover:underline focus-visible:underline focus-visible:outline-none"
            >
              Entrar
            </Link>
          </p>
        )}
      </section>
    </main>
  );
}
