import { useEffect, useState } from "react";

import { Wordmark } from "@/components/north/Wordmark";

/**
 * Abertura em eclipse total: a escuridão domina, a coroa dourada
 * irrompe atrás do disco e a luz se dissolve na página.
 */
export function LightIntro() {
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDone(true), 1700);
    return () => clearTimeout(t);
  }, []);

  if (done) return null;

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden"
      style={{
        background: "oklch(0 0 0)",
        animation: "veil-out 1.7s var(--ease-soft) forwards",
      }}
    >
      <div className="relative flex flex-col items-center animate-light-rise">
        <svg width="200" height="200" viewBox="0 0 64 64" fill="none">
          <defs>
            <radialGradient id="intro-corona" cx="50%" cy="50%" r="50%">
              <stop offset="42%" stopColor="oklch(0.99 0.06 88)" stopOpacity="0" />
              <stop offset="50%" stopColor="oklch(0.99 0.06 88)" stopOpacity="0.6" />
              <stop offset="62%" stopColor="oklch(0.86 0.16 78)" stopOpacity="0.22" />
              <stop offset="82%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0.06" />
              <stop offset="100%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g className="animate-siri-a" style={{ transformOrigin: "50% 50%" }}>
            <circle cx="32" cy="32" r="31" fill="url(#intro-corona)" />
          </g>
          <g className="animate-siri-c" style={{ transformOrigin: "50% 50%" }}>
            <circle cx="32" cy="32" r="29" fill="url(#intro-corona)" opacity="0.5" />
          </g>
          <circle cx="32" cy="32" r="19.5" fill="oklch(0 0 0)" />
          <circle
            cx="32"
            cy="32"
            r="19.5"
            fill="none"
            stroke="oklch(0.99 0.06 88)"
            strokeWidth="1.1"
            opacity="0.7"
          />
          <circle cx="18.5" cy="26" r="2.6" fill="oklch(0.99 0.05 88)" opacity="0.75" />
        </svg>
        {/* Regra da marca: o nome fica embaixo do símbolo, nunca dentro do disco. */}
        <Wordmark centered className="mt-6 text-sm" />
      </div>
    </div>
  );
}
