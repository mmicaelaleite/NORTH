import { MessageCircle, Wind, Brain } from "lucide-react";

const needs = [
  {
    icon: MessageCircle,
    title: "Desabafar",
    body: "Coloca pra fora, sem censura. Eu escuto antes de qualquer coisa.",
  },
  {
    icon: Wind,
    title: "Respirar",
    body: "Uma pausa guiada de 1 minuto pra o corpo voltar pro presente.",
  },
  {
    icon: Brain,
    title: "Organizar pensamentos",
    body: "Quando tudo gira na cabeça, a gente separa em pedaços menores.",
  },
];

export function NeedsSection() {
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
          {needs.map(({ icon: Icon, title, body }) => (
            <button
              key={title}
              type="button"
              className="panel group flex flex-col gap-3 rounded-2xl p-7 text-left transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-glow)]"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-foreground/70 transition-all group-hover:bg-primary group-hover:text-primary-foreground">
                <Icon className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <h3 className="font-title text-xl text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
              <span className="font-tech mt-2 inline-flex items-center gap-2 text-[0.58rem] text-muted-foreground transition-colors group-hover:text-foreground">
                Começar
                <span className="h-px w-6 bg-current transition-all group-hover:w-10" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
