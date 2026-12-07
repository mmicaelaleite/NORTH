import { useConversation } from "@/components/north/ConversationContext";

const feelings = [
  "Tristeza",
  "Ansiedade",
  "Cansaço",
  "Confusão",
  "Raiva",
  "Esperança",
  "Alegria",
  "Paz",
];

/** abre a conversa com o clima que a pessoa escolheu — a North responde de verdade */
const openings: Record<string, string> = {
  Tristeza: "Hoje eu tô sentindo tristeza.",
  Ansiedade: "Hoje eu tô com ansiedade.",
  Cansaço: "Hoje eu tô sentindo cansaço.",
  Confusão: "Hoje eu tô com a cabeça confusa.",
  Raiva: "Hoje eu tô com raiva.",
  Esperança: "Hoje eu tô com esperança.",
  Alegria: "Hoje eu tô alegre.",
  Paz: "Hoje eu tô em paz.",
};

export function CheckIn() {
  const { send, access } = useConversation();

  function handleFeeling(word: string) {
    const hero = document.getElementById("hero");
    if (hero) {
      hero.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    send(openings[word] ?? `Hoje eu tô sentindo ${word.toLowerCase()}.`);
  }

  // A1.4: os atalhos de sentimento abrem uma conversa; só aparecem com sessão.
  if (access !== "open") return null;

  return (
    <section id="check-in" className="relative px-6 py-32 sm:py-44">
      <div className="mx-auto max-w-3xl">
        <div className="mb-14 text-center">
          <h2 className="font-title text-3xl leading-[1.12] text-foreground sm:text-4xl md:text-5xl">
            Hoje eu tô…
          </h2>
          <p className="mx-auto mt-5 max-w-md text-sm text-muted-foreground">
            Escolhe a palavra que mais combina. A gente conversa a partir daí.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {feelings.map((word) => (
            <button
              key={word}
              type="button"
              onClick={() => handleFeeling(word)}
              className="panel rounded-full px-6 py-2.5 text-sm text-foreground/85 transition-all hover:-translate-y-0.5 hover:text-foreground hover:shadow-[var(--shadow-glow)]"
            >
              {word}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
