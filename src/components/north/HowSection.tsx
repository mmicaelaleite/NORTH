const pillars = [
  {
    n: "I",
    title: "Chat emocional",
    body: "Uma presença calma que acolhe antes de perguntar. Uma pergunta de cada vez, no seu tempo, até a raiz aparecer sozinha.",
  },
  {
    n: "II",
    title: "Organização mental",
    body: "Transforma o turbilhão em prioridades pequenas. O foco volta para o presente — e o que pesa fica menor.",
  },
  {
    n: "III",
    title: "Autocuidado real",
    body: "Sugestões simples: dormir melhor, respirar, sair pra tomar sol. Música, leituras, pequenas práticas que devolvem o corpo a você.",
  },
  {
    n: "IV",
    title: "Quando precisar de mais",
    body: "NORTH não substitui terapia — abre caminho. Indicações de psicólogos, CAPS e contatos de emergência sempre à mão.",
  },
];

export function HowSection() {
  return (
    <section id="como" className="relative px-6 py-32 sm:py-44">
      <div className="mx-auto max-w-6xl">
        <div className="mb-20 grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-tech mb-6 text-xs text-muted-foreground">
              Como o NORTH te acompanha
            </p>
            <h2 className="font-title text-4xl leading-[1.08] text-foreground sm:text-5xl">
              Acolher antes de
              <br />
              aconselhar.
            </h2>
          </div>
          <p className="self-end leading-relaxed text-muted-foreground md:col-span-6 md:col-start-7">
            NORTH une acolhimento humano, escuta profunda e inteligência
            emocional. Sem moralismo, sem pressa — apenas presença lúcida
            enquanto você atravessa.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-border md:grid-cols-2">
          {pillars.map((p) => (
            <article
              key={p.n}
              className="bg-surface p-10 transition-colors hover:bg-surface-2 md:p-12"
            >
              <div className="mb-5 flex items-start gap-6">
                <span className="font-mono mt-1.5 text-xs text-muted-foreground">
                  {p.n}
                </span>
                <h3 className="font-title text-2xl text-foreground">{p.title}</h3>
              </div>
              <p className="ml-12 leading-relaxed text-muted-foreground">{p.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
