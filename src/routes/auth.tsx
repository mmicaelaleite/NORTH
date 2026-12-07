import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AgeCheck } from "@/components/north/AgeCheck";
import { Logo } from "@/components/north/Logo";
import { REVIEW_STORAGE_KEY, stepFromSignUpError, type AgeStep } from "@/lib/age-step";
import { authClient } from "@/lib/auth-client";
import { DISPLAY_NAME_MAX, normalizeDisplayName } from "@/lib/display-name";
import {
  accountSuspendedMessage,
  attemptsLeftMessage,
  deviceBlockedMessage,
} from "@/lib/login-block-messages";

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

type Mode = "entrar" | "criar" | "recuperar" | "nova-senha";

const MIN_PASSWORD = 6;

type AuthError = { code?: string; message?: string; status?: number } | null | undefined;

/** Traduz os erros do login para o tom da North. */
function friendlyAuthError(error: AuthError | unknown): string {
  const e = (error ?? {}) as {
    code?: string;
    message?: string;
    status?: number;
    suspendedUntil?: unknown;
    blockedUntil?: unknown;
    attemptsLeft?: unknown;
  };
  const text = `${e.code ?? ""} ${e.message ?? ""}`.toLowerCase();
  if (e.code === "ACCOUNT_SUSPENDED") return accountSuspendedMessage(e.suspendedUntil);
  if (e.code === "DEVICE_BLOCKED") return deviceBlockedMessage(e.blockedUntil);
  const left = attemptsLeftMessage(e.attemptsLeft);
  if (text.includes("invalid_email_or_password") || text.includes("invalid email or password"))
    return `E-mail ou senha não conferem. Confere e tenta de novo?${left ? ` ${left}` : ""}`;
  if (text.includes("email_not_verified") || text.includes("email not verified"))
    return "Falta confirmar o seu e-mail. Procura a mensagem que eu te mandei (vale olhar o spam).";
  if (text.includes("user_already_exists") || text.includes("already exists"))
    return "Esse e-mail já tem conta. É só entrar — ou recuperar a senha, se precisar.";
  if (text.includes("invalid_name") || text.includes("nome inválido"))
    return `Me conta como você quer que eu te chame (até ${DISPLAY_NAME_MAX} caracteres).`;
  if (text.includes("password_too_short") || text.includes("too short"))
    return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (text.includes("invalid_token") || text.includes("invalid token"))
    return "Esse link de nova senha expirou ou já foi usado. Peça outro, por favor.";
  if (e.status === 429 || text.includes("too many"))
    return "Muitas tentativas em pouco tempo. Espera um minutinho e tenta de novo.";
  if (text.includes("failed to fetch") || text.includes("network"))
    return "Não consegui falar com o servidor agora. Confere a internet e tenta de novo?";
  return "Não consegui completar agora. Tenta de novo?";
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("entrar");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);
  // A3.7: verificação 18+ antes do cadastro (métodos vêm do servidor).
  const [ageMethods, setAgeMethods] = useState<string[]>([]);
  const [ageStep, setAgeStep] = useState<AgeStep>("start");

  useEffect(() => {
    // Quais formas de entrar estão ativas neste ambiente (o Google só aparece se estiver configurado).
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
  }, []);

  useEffect(() => {
    // O link do e-mail de nova senha volta para /auth?modo=nova-senha&token=… (ou &error=INVALID_TOKEN).
    const params = new URLSearchParams(window.location.search);
    if (params.get("modo") === "nova-senha") {
      setMode("nova-senha");
      setResetToken(params.get("token"));
      if (params.get("error")) setMessage(friendlyAuthError({ code: params.get("error") ?? "" }));
      return;
    }
    // A3.8: quem pediu revisão do 18+ volta direto para a tela da verificação.
    if (window.localStorage.getItem(REVIEW_STORAGE_KEY)) setMode("criar");
    void authClient.getSession().then(({ data }) => {
      if (data?.session) void navigate({ to: "/" });
    });
  }, [navigate]);

  function switchMode(next: Mode) {
    setMode(next);
    setMessage(null);
    setPassword("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);

    try {
      if (mode === "criar") {
        // A2.1: o nome é o que a pessoa digitou (nunca o começo do e-mail).
        const displayName = normalizeDisplayName(name);
        if (!displayName) throw { code: "INVALID_NAME" };
        const { data, error } = await authClient.signUp.email({
          email,
          password,
          name: displayName,
          callbackURL: "/",
        });
        if (error) throw error;
        if (data?.token) {
          // Sem confirmação de e-mail obrigatória: a conta já está ativa e a sessão aberta.
          void navigate({ to: "/" });
          return;
        }
        setMessage("Conta criada. Confirme o e-mail que acabei de te mandar para continuar.");
      } else if (mode === "entrar") {
        const { error } = await authClient.signIn.email({ email, password });
        if (error) throw error;
        void navigate({ to: "/" });
      } else if (mode === "recuperar") {
        const { error } = await authClient.requestPasswordReset({
          email,
          redirectTo: `${window.location.origin}/auth?modo=nova-senha`,
        });
        if (error) throw error;
        // Mesma resposta exista ou não a conta — não revela quais e-mails estão cadastrados.
        setMessage(
          "Se esse e-mail tiver conta, você vai receber um link para criar uma nova senha.",
        );
      } else {
        if (!resetToken) throw { code: "INVALID_TOKEN" };
        const { error } = await authClient.resetPassword({
          newPassword: password,
          token: resetToken,
        });
        if (error) throw error;
        setMessage("Senha atualizada. Agora é só entrar com a nova senha.");
        setTimeout(() => {
          window.history.replaceState(null, "", "/auth");
          switchMode("entrar");
        }, 1200);
      }
    } catch (error) {
      // A3.5/A3.7: cadastro recusado por falta de confirmação de idade → volta para a verificação.
      const ageStepAfter =
        mode === "criar" ? stepFromSignUpError((error as { code?: unknown } | null)?.code) : null;
      if (ageStepAfter) setAgeStep(ageStepAfter);
      else setMessage(friendlyAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    setMessage(null);
    const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
    if (error) {
      setBusy(false);
      setMessage("Não consegui entrar com o Google agora. Tenta pelo e-mail?");
    }
    // Sem erro: o navegador é redirecionado para o Google.
  }

  // A3.7: no cadastro, o formulário (e o Google) só aparecem depois da maioridade confirmada.
  const ageGate = mode === "criar" && ageStep !== "verified";
  const showPassword = mode !== "recuperar";
  const showEmail = mode !== "nova-senha";
  const intro: Record<Mode, string> = {
    entrar: "Entre para que a sua conversa e a sua jornada fiquem guardadas só para você.",
    criar: "Crie sua conta para que a North lembre do que importa — e só para você.",
    recuperar: "Me diz o seu e-mail e eu te mando um link para criar uma nova senha.",
    "nova-senha": "Escolha uma nova senha para a sua conta.",
  };
  const submitLabel: Record<Mode, string> = {
    entrar: "Entrar",
    criar: "Criar minha conta",
    recuperar: "Enviar link",
    "nova-senha": "Salvar nova senha",
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="panel w-full max-w-sm rounded-3xl px-7 py-9">
        <div className="mb-7 flex flex-col items-center gap-4 text-center">
          <Logo size={44} showWordmark={false} />
          <p className="text-sm leading-relaxed text-muted-foreground">{intro[mode]}</p>
        </div>

        {ageGate && <AgeCheck methods={ageMethods} step={ageStep} onStep={setAgeStep} />}

        {googleEnabled && !ageGate && (mode === "entrar" || mode === "criar") && (
          <>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="mb-5 w-full rounded-full border border-border bg-foreground/[0.04] px-5 py-3 text-sm text-foreground transition-colors hover:bg-foreground/[0.08] disabled:opacity-50"
            >
              Continuar com o Google
            </button>

            <div className="mb-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              ou com e-mail
              <span className="h-px flex-1 bg-border" />
            </div>
          </>
        )}

        {mode === "criar" && ageStep === "verified" && (
          <p
            className="mb-3 text-center text-xs leading-relaxed text-muted-foreground"
            data-age-step="verified"
          >
            Pronto, maioridade confirmada. Agora é só criar a sua conta.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-3" hidden={ageGate}>
          {mode === "criar" && (
            <input
              type="text"
              required
              maxLength={DISPLAY_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Como você quer que eu te chame?"
              autoComplete="nickname"
              className="w-full rounded-2xl border border-border bg-transparent px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:shadow-[var(--shadow-glow)]"
            />
          )}
          {showEmail && (
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Seu e-mail"
              autoComplete="email"
              className="w-full rounded-2xl border border-border bg-transparent px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:shadow-[var(--shadow-glow)]"
            />
          )}
          {showPassword && (
            <input
              type="password"
              required
              minLength={MIN_PASSWORD}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "nova-senha" ? "Nova senha" : "Sua senha"}
              autoComplete={mode === "entrar" ? "current-password" : "new-password"}
              className="w-full rounded-2xl border border-border bg-transparent px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:shadow-[var(--shadow-glow)]"
            />
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-primary px-5 py-3 text-sm text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)] disabled:opacity-50"
          >
            {submitLabel[mode]}
          </button>
        </form>

        {message && (
          <p
            role="status"
            aria-live="polite"
            className="mt-4 text-center text-xs leading-relaxed text-muted-foreground"
          >
            {message}
          </p>
        )}

        <div className="mt-6 flex flex-col items-center gap-2 text-xs text-muted-foreground">
          {mode === "entrar" && (
            <>
              <button
                type="button"
                onClick={() => switchMode("recuperar")}
                className="transition-colors hover:text-foreground"
              >
                Esqueci minha senha
              </button>
              <button
                type="button"
                onClick={() => switchMode("criar")}
                className="transition-colors hover:text-foreground"
              >
                Ainda não tenho conta
              </button>
            </>
          )}
          {(mode === "criar" || mode === "recuperar" || mode === "nova-senha") && (
            <button
              type="button"
              onClick={() => {
                window.history.replaceState(null, "", "/auth");
                switchMode("entrar");
              }}
              className="transition-colors hover:text-foreground"
            >
              Já tenho conta
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
