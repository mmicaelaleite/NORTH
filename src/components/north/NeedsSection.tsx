import { useCallback, useState } from "react";
import { MessageCircle, Wind, Brain } from "lucide-react";

import { BreathingPause } from "@/components/north/BreathingPause";
import { useConversation } from "@/components/north/ConversationContext";
import { AFTER_BREATH_MESSAGE } from "@/lib/breathing";

/**
 * Os três módulos da North. Não são sistemas à parte: são portas para a mesma conversa, que segue
 * o método da persona (entender → organizar → priorizar → direcionar → acompanhar).
 * - Desabafar e Organizar abrem a conversa com o pedido (a North conduz; precisa de conta).
 * - Respirar é a pausa guiada de 1 minuto, aberta a todos (só no navegador, nada é gravado).
 * Sem conta (ou com a conta fechada), o card leva até a entrada / ao aviso do estado da conta.
 */
type Module = "desabafar" | "respirar" | "organizar";

const needs: {
  id: Module;
  icon: typeof MessageCircle;
  title: string;
  body: string;
  /** o que vai para a conversa (mesmas frases dos atalhos da conversa) */
  message?: string;
}[] = [
  {
    id: "desabafar",
    icon: MessageCircle,
    title: "Desabafar",
    body: "Coloca pra fora, sem censura. Eu escuto antes de qualquer coisa.",
    message: "Desabafar um pouco",
  },
  {
    id: "respirar",
    icon: Wind,
    title: "Respirar",
    body: "Uma pausa guiada de 1 minuto pra o corpo voltar pro presente.",
  },
  {
    id: "organizar",
    icon: Brain,
    title: "Organizar pensamentos",
    body: "Quando tudo gira na cabeça, a gente separa em pedaços menores.",
    message: "Organizar a cabeça",
  },
];

function goToConversation() {
  document.getElementById("hero")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function NeedsSection() {
  const { access, send } = useConversation();
  const [breathing, setBreathing] = useState(false);

  const open = useCallback(
    (id: Module, message?: string) => {
      if (id === "respirar") return setBreathing(true);
      goToConversation();
      // Só envia com a conversa aberta; senão a página mostra entrar/criar conta ou o estado da conta.
      if (access === "open" && message) window.setTimeout(() => send(message), 450);
    },
    [access, send],
  );

  const closeBreathing = useCallback(() => setBreathing(false), []);
  const continueAfterBreathing = useCallback(() => {
    setBreathing(false);
    goToConversation();
    window.setTimeout(() => send(AFTER_BREATH_MESSAGE), 450);
  }, [send]);

  const hint = (id: Module) =>
    id === "respirar"
      ? "Começar"
      : access === "closed"
        ? "Entrar para começar"
        : access === "blocked"
          ? "Ver minha conta"
          : "Começar";

  return (
    <section id="precisa" className="relative overflow-hidden px-6 py-32 sm:py-44">
      <div className="relative mx-auto max-w-5xl">
        <div className="mb-16 text-center">
          <h2 className="font-title text-3xl leading-[1.12] text-foreground sm:text-4xl md:text-5xl">
            O que você precisa agora?
          </h2>
          <p className="mx-auto mt-5 max-w-md text-sm text-muted-foreground">
            Não é uma ferramenta. É um convite.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {needs.map(({ id, icon: Icon, title, body, message }) => (
            <button
              key={id}
              type="button"
              onClick={() => open(id, message)}
              className="panel group flex flex-col gap-3 rounded-2xl p-7 text-left transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-glow)] focus-visible:-translate-y-1 focus-visible:shadow-[var(--shadow-glow)] focus-visible:outline-none active:translate-y-0 active:scale-[0.99]"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-foreground/70 transition-all group-hover:bg-primary group-hover:text-primary-foreground group-focus-visible:bg-primary group-focus-visible:text-primary-foreground">
                <Icon className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <h3 className="font-title text-xl text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
              <span className="font-tech mt-2 inline-flex items-center gap-2 text-[0.58rem] text-muted-foreground transition-colors group-hover:text-foreground">
                {hint(id)}
                <span className="h-px w-6 bg-current transition-all group-hover:w-10" />
              </span>
            </button>
          ))}
        </div>
      </div>

      {breathing && (
        <BreathingPause
          access={access}
          onClose={closeBreathing}
          onContinue={continueAfterBreathing}
        />
      )}
    </section>
  );
}
