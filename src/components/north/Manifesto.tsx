const beliefs = [
  "Respirar fundo já é um começo.",
  "Você não precisa resolver tudo hoje.",
  "A ansiedade passa — e você atravessa.",
  "Desacelerar não é fraqueza, é cuidado.",
  "Pensamentos não são fatos.",
  "Um passo de cada vez é suficiente.",
  "O silêncio também é um lugar seguro.",
  "Você merece descanso, sem culpa.",
];

export function Manifesto() {
  return (
    <section id="manifesto" className="relative overflow-hidden px-6 py-36">
      <div className="relative mx-auto max-w-3xl text-center">
        <p className="font-tech mb-10 text-xs text-muted-foreground">
          Respira, fica um pouco
        </p>
        <blockquote className="font-title text-3xl leading-[1.22] text-foreground sm:text-4xl md:text-5xl">
          "Quando a mente acelera, a gente esquece que é possível parar e
          respirar."
        </blockquote>

        <ul className="mx-auto mt-20 grid max-w-2xl gap-x-12 gap-y-4 text-left sm:grid-cols-2">
          {beliefs.map((b) => (
            <li
              key={b}
              className="flex items-baseline gap-3 text-sm leading-relaxed text-muted-foreground"
            >
              <span className="text-[0.55rem] text-primary/70">◦</span>
              {b}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
