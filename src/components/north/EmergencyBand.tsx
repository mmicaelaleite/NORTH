const contacts = [
  { label: "CVV", value: "188", note: "Gratuito · sigiloso · 24h" },
  { label: "Chat CVV", value: "cvv.org.br", note: "Disponível 24h" },
  { label: "SAMU", value: "192", note: "Emergência médica" },
  { label: "NA", value: "0800 887 3711", note: "Dependência química" },
];

export function EmergencyBand() {
  return (
    <section
      id="ajuda"
      className="relative bg-primary px-6 py-24 text-primary-foreground"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-14 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-tech mb-5 text-xs opacity-70">
              Se a dor for grande agora
            </p>
            <h2 className="font-title text-4xl leading-[1.08] sm:text-5xl">
              Existe alguém
              <br />
              do outro lado.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed opacity-80">
            Ligar para um desses números é um gesto de cuidado consigo. Você não
            precisa explicar nada antes — só dizer "oi".
          </p>
        </div>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-primary-foreground/20 sm:grid-cols-2 lg:grid-cols-4">
          {contacts.map((c) => (
            <div key={c.label} className="bg-primary p-8">
              <p className="font-tech mb-4 text-[0.58rem] opacity-70">{c.label}</p>
              <p className="font-title mb-2 text-3xl">{c.value}</p>
              <p className="text-xs opacity-70">{c.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
