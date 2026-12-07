import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { MAIN, PRIMARY, QUIET, TITLE } from "@/components/north/login-ui";
import { LoginToast } from "@/components/north/LoginToast";
import { ReactiveEclipse } from "@/components/north/ReactiveEclipse";
import { useLoginStage } from "@/components/north/useLoginStage";
import { Wordmark } from "@/components/north/Wordmark";
import {
  CUSTOM_LEN,
  CUSTOM_MAX,
  cleanCustom,
  INTEREST_CATALOG,
  TONE_OPTIONS,
  type InterestCategory,
  type Interests,
  type SavePreferences,
  type Tone,
} from "@/lib/preferences";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/boas-vindas")({
  head: () => ({
    meta: [
      { title: "Boas-vindas à North" },
      { name: "description", content: "Conte como você gosta de conversar e do que gosta." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BoasVindasPage,
});

type Step = "intro" | "tom" | InterestCategory | "pronto";
const QUESTIONS: Step[] = ["tom", "hobbies", "musica", "livros", "filmes", "crencas"];
const FLOW: Step[] = ["intro", ...QUESTIONS, "pronto"];
const LEAVE_MS = 1100;

const CHIP =
  "rounded-full border px-4 py-2 text-sm transition-[color,background-color,border-color] duration-300 focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary/60";
const CHIP_ON = "border-primary/60 bg-primary/15 text-[#fbf3dc]";
const CHIP_OFF =
  "border-[rgba(226,184,102,.14)] text-muted-foreground hover:border-primary/30 hover:text-foreground";

type Loaded = {
  onboarding: "pending" | "done" | "skipped";
  tone: Tone | null;
  interests: Interests;
  custom: Interests;
  learned: { likes?: string[] };
};

function BoasVindasPage() {
  const navigate = useNavigate();
  const stage = useLoginStage();
  const { show, run, keystroke, react } = stage;
  const [ready, setReady] = useState(false);
  const [revisit, setRevisit] = useState(false);
  const [index, setIndex] = useState(0);
  const [tone, setTone] = useState<Tone | null>(null);
  const [interests, setInterests] = useState<Interests>({});
  const [custom, setCustom] = useState<Interests>({});
  const [draft, setDraft] = useState("");
  const [beliefsConsent, setBeliefsConsent] = useState(false);
  const [beliefsDeclined, setBeliefsDeclined] = useState(false);
  const [learnedLikes, setLearnedLikes] = useState<string[]>([]);
  const [leaving, setLeaving] = useState(false);

  const step = FLOW[index];

  useEffect(() => {
    void fetch("/api/account/preferences", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return void navigate({ to: "/auth" });
        // Conta sem acesso à conversa: a página inicial mostra o estado da conta.
        if (!res.ok) return void navigate({ to: "/" });
        const prefs = (await res.json()) as Loaded;
        setTone(prefs.tone);
        setInterests(prefs.interests ?? {});
        setCustom(prefs.custom ?? {});
        setBeliefsConsent(
          Boolean(prefs.interests?.crencas?.length || prefs.custom?.crencas?.length),
        );
        setLearnedLikes(prefs.learned?.likes ?? []);
        // Quem já passou por aqui volta direto às perguntas, com o que escolheu antes.
        if (prefs.onboarding !== "pending") {
          setRevisit(true);
          setIndex(1);
        }
        setReady(true);
      })
      .catch(() => {
        show({
          kind: "wait",
          mood: "wait",
          text: "Não consegui abrir as suas preferências agora. Tenta de novo daqui a pouco?",
        });
        setReady(true);
      });
  }, [navigate, show]);

  const anyChoice =
    tone !== null ||
    Object.values(interests).some((l) => l?.length) ||
    Object.values(custom).some((l) => l?.length);
  const hasBeliefs = Boolean(interests.crencas?.length || custom.crencas?.length);

  function go(next: number) {
    setDraft("");
    setIndex(Math.max(0, Math.min(FLOW.length - 1, next)));
  }

  function leave(feedback: Parameters<typeof show>[0]) {
    setLeaving(true);
    show(feedback);
    window.setTimeout(() => void navigate({ to: "/" }), LEAVE_MS);
  }

  async function post(body: SavePreferences) {
    const res = await fetch("/api/account/preferences", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      void navigate({ to: "/auth" });
      return false;
    }
    if (!res.ok) throw new Error(`preferences ${res.status}`);
    return true;
  }

  function choices(): SavePreferences {
    return {
      action: "save",
      tone,
      interests,
      custom,
      beliefsConsent: hasBeliefs && beliefsConsent,
    };
  }

  function save(after: "finish" | "skip-rest") {
    if (hasBeliefs && !beliefsConsent) {
      setIndex(FLOW.indexOf("crencas"));
      return show(BELIEFS_CONSENT_NEEDED);
    }
    void run(async () => {
      if (!(await post(choices()))) return;
      react("ok");
      leave({
        kind: "ok",
        mood: "ok",
        text:
          after === "finish"
            ? revisit
              ? "Preferências salvas. A North segue do seu jeito."
              : "Pronto. A North já sabe por onde começar."
            : "Guardei o que você escolheu. O resto a North aprende com as conversas.",
      });
    });
  }

  function skipAll() {
    // Revendo as preferências: sair não muda nada do que já estava guardado.
    if (revisit) return void navigate({ to: "/" });
    if (anyChoice) return save("skip-rest");
    void run(async () => {
      if (!(await post({ action: "skip" }))) return;
      leave({
        kind: "info",
        mood: "attn",
        text: "Tudo bem. A North vai conhecer o seu jeito pelas conversas. Dá para voltar aqui quando quiser, em Preferências.",
      });
    });
  }

  function forgetLearned() {
    void run(async () => {
      if (!(await post({ action: "forget_learned" }))) return;
      setLearnedLikes([]);
      show({
        kind: "ok",
        mood: "attn",
        text: "Apaguei o que a North tinha percebido nas conversas.",
      });
    });
  }

  function toggle(category: InterestCategory, id: string) {
    const list = interests[category] ?? [];
    const on = list.includes(id);
    const { max } = INTEREST_CATALOG[category];
    if (!on && list.length >= max) {
      return show({ kind: "info", mood: "attn", text: `Dá para escolher até ${max} aqui.` });
    }
    if (category === "crencas") setBeliefsDeclined(false);
    setInterests({ ...interests, [category]: on ? list.filter((x) => x !== id) : [...list, id] });
    keystroke();
  }

  function addCustom(category: InterestCategory) {
    const text = cleanCustom(draft);
    const list = custom[category] ?? [];
    if (text.length < 2) return;
    if (list.length >= CUSTOM_MAX) {
      return show({ kind: "info", mood: "attn", text: `Dá para escrever até ${CUSTOM_MAX} aqui.` });
    }
    if (!list.some((t) => t.toLocaleLowerCase("pt-BR") === text.toLocaleLowerCase("pt-BR"))) {
      setCustom({ ...custom, [category]: [...list, text] });
      if (category === "crencas") setBeliefsDeclined(false);
    }
    setDraft("");
    keystroke();
  }

  function removeCustom(category: InterestCategory, text: string) {
    setCustom({ ...custom, [category]: (custom[category] ?? []).filter((t) => t !== text) });
  }

  function declineBeliefs() {
    setInterests({ ...interests, crencas: [] });
    setCustom({ ...custom, crencas: [] });
    setBeliefsConsent(false);
    setBeliefsDeclined(true);
    keystroke();
  }

  function next() {
    if (step === "crencas" && hasBeliefs && !beliefsConsent) return show(BELIEFS_CONSENT_NEEDED);
    go(index + 1);
  }

  const questionNumber = QUESTIONS.indexOf(step) + 1;
  const locked = stage.busy || leaving;
  const stepHasChoice =
    step === "tom"
      ? tone !== null
      : step !== "intro" && step !== "pronto"
        ? Boolean(interests[step]?.length || custom[step]?.length) ||
          (step === "crencas" && beliefsDeclined)
        : false;

  return (
    <main className={MAIN}>
      <LoginToast toast={stage.toast} onClose={stage.dismiss} />

      <ReactiveEclipse
        mood={stage.mood}
        look={stage.look}
        pulse={stage.pulse}
        shake={stage.shake}
        size={step === "intro" ? 160 : 112}
      />
      <Wordmark as="p" centered className="mt-6 text-sm" />

      {!ready ? (
        <p className="mt-10 text-sm text-muted-foreground" role="status">
          Um instante…
        </p>
      ) : (
        <section key={step} className="nx-phase mt-8 w-full max-w-xl">
          {questionNumber > 0 && (
            <div className="mb-6 flex items-center justify-between gap-4">
              <div
                className="flex flex-1 gap-1.5"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={QUESTIONS.length}
                aria-valuenow={questionNumber}
                aria-label={`Pergunta ${questionNumber} de ${QUESTIONS.length}`}
              >
                {QUESTIONS.map((q, i) => (
                  <span
                    key={q}
                    className={cn(
                      "h-[3px] flex-1 rounded-full transition-colors duration-500",
                      i < questionNumber ? "bg-primary/70" : "bg-white/10",
                    )}
                  />
                ))}
              </div>
              <button type="button" onClick={skipAll} disabled={locked} className={QUIET}>
                {revisit ? "Sair sem mudar" : "Pular o resto"}
              </button>
            </div>
          )}

          {step === "intro" && (
            <div className="mx-auto max-w-sm text-center">
              <h1 className={TITLE}>Antes de começar, quero conhecer você um pouco.</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                São 6 perguntas rápidas sobre como você gosta de conversar e do que você gosta.
                Assim a North já começa do seu jeito, desde a primeira mensagem.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#fbf3dc]/85">
                Dá para pular, mas a sua experiência fica bem melhor com elas.
              </p>
              <div className="mt-8 space-y-3">
                <button type="button" onClick={() => go(1)} className={PRIMARY}>
                  Vamos lá
                </button>
                <button type="button" onClick={skipAll} disabled={locked} className={QUIET}>
                  Pular por agora
                </button>
                <p className="text-xs text-muted-foreground/70">
                  Sem isso, a North aprende o seu jeito com o tempo. Você pode mudar tudo depois.
                </p>
              </div>
            </div>
          )}

          {step === "tom" && (
            <>
              <Heading
                title="Como você prefere que a North converse com você?"
                text="Com o tempo ela também percebe o seu jeito e se ajusta."
              />
              <div
                role="radiogroup"
                aria-label="Jeito de conversar"
                className="grid gap-3 sm:grid-cols-2"
              >
                {TONE_OPTIONS.map((option) => {
                  const on = tone === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setTone(on ? null : option.id);
                        keystroke();
                      }}
                      className={cn(
                        "rounded-2xl border p-4 text-left transition-[border-color,background-color,box-shadow] duration-300 focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary/60",
                        on
                          ? "border-primary/60 bg-primary/10 shadow-[var(--shadow-glow)]"
                          : "border-[rgba(226,184,102,.14)] bg-white/[0.02] hover:border-primary/30",
                      )}
                    >
                      <span className="block font-display text-base text-[#fbf3dc]">
                        {option.title}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {option.text}
                      </span>
                      <span className="mt-3 block rounded-xl rounded-tl-sm bg-white/[0.04] px-3 py-2 text-[13px] leading-relaxed text-foreground/90">
                        {option.sample}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step !== "intro" && step !== "tom" && step !== "pronto" && (
            <>
              <Heading
                title={INTEREST_CATALOG[step].question}
                text={
                  step === "crencas"
                    ? "Totalmente opcional. A North só usa isso para respeitar a sua visão de mundo, nunca para julgar ou pregar."
                    : `Escolha quantas quiser (até ${INTEREST_CATALOG[step].max}).`
                }
              />
              <div className="flex flex-wrap justify-center gap-2">
                {INTEREST_CATALOG[step].options.map((option) => {
                  const on = interests[step]?.includes(option.id) ?? false;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(step, option.id)}
                      className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)}
                    >
                      {option.label}
                    </button>
                  );
                })}
                {(custom[step] ?? []).map((text) => (
                  <button
                    key={`c-${text}`}
                    type="button"
                    onClick={() => removeCustom(step, text)}
                    aria-label={`Tirar ${text}`}
                    className={cn(CHIP, CHIP_ON)}
                  >
                    {text} <span aria-hidden="true">×</span>
                  </button>
                ))}
                {step === "crencas" && (
                  <button
                    type="button"
                    aria-pressed={beliefsDeclined}
                    onClick={declineBeliefs}
                    className={cn(CHIP, beliefsDeclined ? CHIP_ON : CHIP_OFF)}
                  >
                    Prefiro não dizer
                  </button>
                )}
              </div>

              <form
                className="mx-auto mt-5 flex max-w-sm gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addCustom(step);
                }}
              >
                <label htmlFor="bv-outro" className="sr-only">
                  Outro
                </label>
                <input
                  id="bv-outro"
                  value={draft}
                  maxLength={CUSTOM_LEN}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Outro? Escreva aqui"
                  className="h-11 flex-1 rounded-full border border-[rgba(226,184,102,.12)] bg-white/[0.02] px-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/45"
                />
                <button
                  type="submit"
                  disabled={cleanCustom(draft).length < 2}
                  className="h-11 rounded-full border border-[rgba(226,184,102,.25)] px-4 text-sm text-[#fbf3dc] transition-colors hover:bg-white/[0.04] disabled:opacity-40"
                >
                  Adicionar
                </button>
              </form>

              {step === "crencas" && hasBeliefs && (
                <label className="mx-auto mt-5 flex max-w-sm cursor-pointer items-start gap-3 rounded-2xl border border-[rgba(226,184,102,.14)] p-4 text-left text-xs leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={beliefsConsent}
                    onChange={(e) => setBeliefsConsent(e.target.checked)}
                    className="mt-0.5 accent-[oklch(0.86_0.12_74)]"
                  />
                  <span>
                    Autorizo a North a guardar essa informação e usar só para conversar comigo do
                    meu jeito. Ela não é compartilhada e posso apagar quando quiser.
                  </span>
                </label>
              )}
            </>
          )}

          {step === "pronto" && (
            <div className="mx-auto max-w-md text-center">
              <h1 className={TITLE}>{revisit ? "Suas preferências" : "Tudo pronto."}</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {anyChoice
                  ? "É com isso que a North começa. Daqui pra frente ela vai ajustando com as conversas."
                  : "Você não escolheu nada, tudo bem. A North vai conhecer o seu jeito pelas conversas."}
              </p>
              <Summary tone={tone} interests={interests} custom={custom} />

              {learnedLikes.length > 0 && (
                <div className="mt-6 rounded-2xl border border-[rgba(226,184,102,.14)] p-4 text-left">
                  <p className="text-xs tracking-wide text-muted-foreground">
                    O que a North percebeu nas conversas
                  </p>
                  <p className="mt-2 text-sm text-foreground/90">{learnedLikes.join(" · ")}</p>
                  <button
                    type="button"
                    onClick={forgetLearned}
                    disabled={locked}
                    className={cn(QUIET, "mt-2 -ml-3")}
                  >
                    Apagar o que foi percebido
                  </button>
                </div>
              )}

              <div className="mt-8 space-y-3">
                <button
                  type="button"
                  onClick={() => save("finish")}
                  disabled={locked}
                  aria-busy={stage.busy}
                  className={PRIMARY}
                >
                  {stage.busy ? "Um instante…" : revisit ? "Salvar" : "Começar a conversa"}
                </button>
                <button
                  type="button"
                  onClick={() => go(index - 1)}
                  disabled={locked}
                  className={QUIET}
                >
                  Voltar
                </button>
              </div>
            </div>
          )}

          {questionNumber > 0 && (
            <div className="mx-auto mt-8 flex max-w-sm items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => go(index - 1)}
                disabled={locked || (revisit && index <= 1)}
                className={cn(QUIET, revisit && index <= 1 && "invisible")}
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={next}
                disabled={locked}
                className={cn(PRIMARY, "w-auto px-8")}
              >
                {stepHasChoice ? "Continuar" : "Pular esta"}
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

const BELIEFS_CONSENT_NEEDED = {
  kind: "info" as const,
  mood: "attn" as const,
  text: "Para guardar a sua crença, marque a autorização. Ou escolha “Prefiro não dizer”.",
};

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <header className="mb-6 text-center">
      <h1 className={TITLE}>{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{text}</p>
    </header>
  );
}

function Summary({
  tone,
  interests,
  custom,
}: {
  tone: Tone | null;
  interests: Interests;
  custom: Interests;
}) {
  const rows = (Object.keys(INTEREST_CATALOG) as InterestCategory[])
    .map((category) => {
      const labels = [
        ...(interests[category] ?? []).map(
          (id) => INTEREST_CATALOG[category].options.find((o) => o.id === id)?.label ?? id,
        ),
        ...(custom[category] ?? []),
      ];
      return { title: INTEREST_CATALOG[category].title, labels };
    })
    .filter((r) => r.labels.length > 0);
  const toneTitle = TONE_OPTIONS.find((o) => o.id === tone)?.title;
  if (!toneTitle && rows.length === 0) return null;
  return (
    <dl className="mt-6 space-y-3 rounded-2xl border border-[rgba(226,184,102,.14)] p-4 text-left text-sm">
      {toneTitle && (
        <div>
          <dt className="text-xs tracking-wide text-muted-foreground">Jeito de conversar</dt>
          <dd className="mt-0.5 text-foreground/90">{toneTitle}</dd>
        </div>
      )}
      {rows.map((r) => (
        <div key={r.title}>
          <dt className="text-xs tracking-wide text-muted-foreground">{r.title}</dt>
          <dd className="mt-0.5 text-foreground/90">{r.labels.join(" · ")}</dd>
        </div>
      ))}
    </dl>
  );
}
