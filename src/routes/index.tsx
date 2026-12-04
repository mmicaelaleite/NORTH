import { createFileRoute } from "@tanstack/react-router";
import { ConversationProvider } from "@/components/north/ConversationContext";
import { LightIntro } from "@/components/north/LightIntro";
import { Nav } from "@/components/north/Nav";
import { Hero } from "@/components/north/Hero";
import { CheckIn } from "@/components/north/CheckIn";
import { FeelSection } from "@/components/north/FeelSection";
import { NeedsSection } from "@/components/north/NeedsSection";
import { HowSection } from "@/components/north/HowSection";
import { Manifesto } from "@/components/north/Manifesto";
import { EmergencyBand } from "@/components/north/EmergencyBand";
import { SiteFooter } from "@/components/north/SiteFooter";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NORTH Eclipse — Cuidado emocional em modo silencioso" },
      {
        name: "description",
        content:
          "NORTH Eclipse é um espaço de cuidado emocional: mesmo no escuro existe uma coroa de luz. Diga como você está e encontre o próximo passo possível.",
      },
      { property: "og:title", content: "NORTH Eclipse — Cuidado emocional em modo silencioso" },
      {
        property: "og:description",
        content:
          "Mesmo no escuro existe uma coroa de luz. Desabafe, respire e organize seus pensamentos — sem pressa, sem julgamento.",
      },

      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <ConversationProvider>
      <LightIntro />
      <Nav />
      <Hero />
      <CheckIn />
      <FeelSection />
      <NeedsSection />
      <HowSection />
      <Manifesto />
      <EmergencyBand />
      <SiteFooter />
    </ConversationProvider>
  );
}
