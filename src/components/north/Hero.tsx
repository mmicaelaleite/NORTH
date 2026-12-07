import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUp, Wind, PencilLine, Sparkle } from "lucide-react";
import { AccountStateNotice } from "@/components/north/AccountStateNotice";
import { useConversation } from "@/components/north/ConversationContext";
import { VoiceCall } from "@/components/north/VoiceCall";
import { cn } from "@/lib/utils";

const suggestions = [
  { icon: Wind, label: "Respirar comigo" },
  { icon: PencilLine, label: "Desabafar um pouco" },
  { icon: Sparkle, label: "Organizar a cabeça" },
];

const STATUS = ["North está refletindo…", "Organizando seus pensamentos…", "Buscando clareza…"];

export function Hero() {
  const {
    value,
    setValue,
    messages,
    thinking,
    engaged,
    access,
    send,
    signOut,
    sessionEnded,
    endSession,
  } = useConversation();
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [statusIndex, setStatusIndex] = useState(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, thinking]);

  useEffect(() => {
    if (!thinking) return;
    setStatusIndex(0);
    const id = setInterval(() => setStatusIndex((i) => (i + 1) % STATUS.length), 2600);
    return () => clearInterval(id);
  }, [thinking]);

  const empty = !thinking && !messages.some((m) => m.role === "user");

  return (
    <section
      id="hero"
      className="relative isolate flex min-h-[92vh] flex-col items-center px-6 pt-28 pb-20"
    >
      <div className="relative z-10 flex w-full max-w-2xl flex-1 flex-col justify-center">
        <h1 className="sr-only">North — clareza para dar o próximo passo</h1>

        {/* A1.4: a conversa (voz, texto e atalhos) só aparece com sessão. O visitante vê a
            apresentação, a faixa de apoio e o caminho para entrar. A barreira de verdade é a API. */}
        {access === "open" && (
          <>
            {/* voz em tempo real — o coração da experiência */}
            <VoiceCall />

            {/* conversa por texto — apoio discreto */}
            <div className="mt-16">
              <p className="mb-6 text-center text-xs tracking-wide text-muted-foreground/70">
                Ou escreva, se preferir
              </p>

              <div
                className={cn(
                  "space-y-4 transition-all duration-[1200ms] ease-[var(--ease-soft)]",
                  engaged ? "min-h-[120px]" : "min-h-[80px]",
                )}
                role="log"
                aria-live="polite"
              >
                {messages.map((m) =>
                  m.role === "user" ? (
                    <div key={m.id} className="animate-fade-up flex justify-end">
                      <p className="max-w-[80%] rounded-3xl rounded-br-lg bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground">
                        {m.text}
                      </p>
                    </div>
                  ) : (
                    <p
                      key={m.id}
                      className="animate-fade-up max-w-[92%] px-2 text-left text-sm leading-relaxed text-foreground/90"
                    >
                      {m.text}
                    </p>
                  ),
                )}

                {thinking && (
                  <div className="animate-fade-up flex items-center gap-3 px-2 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span className="typing-dot" />
                      <span className="typing-dot" style={{ animationDelay: "180ms" }} />
                      <span className="typing-dot" style={{ animationDelay: "360ms" }} />
                    </span>
                    <span className="shimmer-text">{STATUS[statusIndex]}</span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(value);
                }}
                className="animate-fade-up panel mt-6 flex items-center gap-3 rounded-full px-4 py-2.5 transition-all duration-[1200ms] ease-[var(--ease-soft)] focus-within:shadow-[var(--shadow-glow)]"
                style={{ animationDelay: "120ms" }}
              >
                <input
                  ref={inputRef}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Me conta como foi o dia…"
                  className="min-w-0 flex-1 bg-transparent py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
                <button
                  type="submit"
                  aria-label="Enviar"
                  disabled={!value.trim()}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)] disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" strokeWidth={2} />
                </button>
              </form>

              {empty && (
                <ul className="animate-fade-up mt-6 space-y-1" style={{ animationDelay: "260ms" }}>
                  {suggestions.map((s) => (
                    <li key={s.label}>
                      <button
                        type="button"
                        onClick={() => send(s.label)}
                        className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
                      >
                        <s.icon className="h-4 w-4" strokeWidth={1.5} />
                        {s.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {access === "closed" && (
          <div className="animate-fade-up text-center">
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              {sessionEnded
                ? "Sua sessão terminou — por segurança, ela vence depois de um tempo. Entre de novo para continuar a conversa."
                : "Para conversar com a North, entre na sua conta — ou crie a sua."}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Link
                to="/criar-conta"
                className="font-tech inline-block rounded-full bg-primary px-5 py-2 text-xs text-primary-foreground transition-all hover:shadow-[var(--shadow-glow)]"
              >
                Criar conta
              </Link>
              <Link
                to="/auth"
                className="font-tech inline-block rounded-full border border-border bg-background/60 px-5 py-2 text-xs text-foreground backdrop-blur-sm transition-all hover:shadow-[var(--shadow-glow)]"
              >
                Entrar
              </Link>
            </div>
          </div>
        )}

        {/* A3.7: há sessão, mas a conversa não abre — a tela diz o porquê e o próximo passo. */}
        {access === "blocked" && (
          <AccountStateNotice onSignOut={() => void signOut()} onSessionEnded={endSession} />
        )}
      </div>
    </section>
  );
}
