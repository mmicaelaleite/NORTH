import { useId } from "react";

import type { EclipseMood } from "@/lib/login-feedback";
import { cn } from "@/lib/utils";

interface ReactiveEclipseProps {
  /** Humor atual: idle, attn (digitando e-mail), shy (senha), think (enviando), read (verificando),
   * err (não deu), wait (bloqueio por tempo), ok (entrou). */
  mood: EclipseMood;
  /** Para onde o eclipse "olha" (-1..1 em cada eixo) — ponteiro ou campo em foco. */
  look?: { x: number; y: number };
  /** Contador: cada mudança faz uma onda na borda (uma tecla digitada). */
  pulse?: number;
  /** Contador: cada mudança refaz o tremor de erro, mesmo se o humor já era "err". */
  shake?: number;
  size?: number;
  className?: string;
}

/**
 * Eclipse do login — o mesmo desenho do Logo do chat (coroa, disco, borda), mas vivo:
 * respira, tem uma luz que orbita a borda, segue o ponteiro e reage a cada fase do login.
 * O Logo do chat continua intocado; este é só para as telas de entrada.
 */
export function ReactiveEclipse({
  mood,
  look = { x: 0, y: 0 },
  pulse = 0,
  shake = 0,
  size = 176,
  className,
}: ReactiveEclipseProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  // Duas classes com keyframes idênticos se alternam: a animação reinicia sem remontar o SVG.
  const ripple = pulse === 0 ? "" : pulse % 2 ? "nx-rip1" : "nx-rip0";
  const tremor = shake === 0 ? "" : shake % 2 ? "nx-sk1" : "nx-sk0";

  return (
    <div
      className={cn("relative", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <div className={cn("nx-ec relative z-[1] h-full w-full", `nx-m-${mood}`, ripple, tremor)}>
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" overflow="visible">
          <defs>
            <radialGradient id={`${id}c`} cx="50%" cy="50%" r="50%">
              <stop offset="42%" stopColor="oklch(0.99 0.06 88)" stopOpacity="0" />
              <stop offset="50%" stopColor="oklch(0.99 0.06 88)" stopOpacity="0.65" />
              <stop offset="62%" stopColor="oklch(0.86 0.16 78)" stopOpacity="0.24" />
              <stop offset="82%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0.07" />
              <stop offset="100%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${id}d`} cx="42%" cy="40%" r="70%">
              <stop offset="0%" stopColor="oklch(0.16 0.04 40)" />
              <stop offset="100%" stopColor="oklch(0.06 0.01 40)" />
            </radialGradient>
            <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="oklch(0.99 0.06 88)" stopOpacity="1" />
              <stop offset="45%" stopColor="oklch(0.90 0.14 80)" stopOpacity="0.38" />
              <stop offset="100%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id={`${id}r2`} x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="oklch(0.94 0.10 84)" stopOpacity="0.55" />
              <stop offset="60%" stopColor="oklch(0.82 0.12 72)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`${id}o`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="oklch(0.99 0.06 88)" stopOpacity="0.95" />
              <stop offset="100%" stopColor="oklch(0.86 0.16 78)" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* clarão de sucesso */}
          <circle
            className="nx-flash"
            cx="32"
            cy="32"
            r="20"
            fill="none"
            stroke="#f2c46a"
            strokeWidth="0.6"
          />

          <g className="nx-shake">
            {/* coroa — desliza um pouco ao contrário do disco (profundidade) */}
            <g
              className="nx-look"
              style={{ transform: `translate(${-look.x * 1.1}px, ${-look.y * 1.1}px)` }}
            >
              <g className="nx-cor">
                <g className="nx-b1">
                  <circle cx="32" cy="32" r="31" fill={`url(#${id}c)`} />
                </g>
                <g className="nx-b2">
                  <circle cx="32" cy="32" r="29" fill={`url(#${id}c)`} opacity="0.6" />
                </g>
              </g>
            </g>

            {/* onda de cada tecla */}
            <circle
              className="nx-rip"
              cx="32"
              cy="32"
              r="20"
              fill="none"
              stroke="#f2c46a"
              strokeWidth="0.5"
            />

            <g className="nx-drift">
              <g
                className="nx-look"
                style={{ transform: `translate(${look.x * 2.4}px, ${look.y * 2.4}px)` }}
              >
                <circle className="nx-disc" cx="32" cy="32" r="19.5" fill={`url(#${id}d)`} />
                <g className="nx-rim">
                  <circle
                    cx="32"
                    cy="32"
                    r="19.5"
                    fill="none"
                    stroke={`url(#${id}r2)`}
                    strokeWidth="1.5"
                    opacity="0.8"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="19.5"
                    fill="none"
                    stroke={`url(#${id}r)`}
                    strokeWidth="1.5"
                    opacity="0.95"
                  />
                </g>
                <g className="nx-orb">
                  <circle cx="32" cy="12.5" r="2.6" fill={`url(#${id}o)`} />
                  <circle cx="32" cy="12.5" r="0.8" fill="oklch(0.99 0.06 88)" />
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>
      <div className="nx-halo">
        <i />
      </div>
    </div>
  );
}
