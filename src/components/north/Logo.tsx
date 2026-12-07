import { Wordmark } from "@/components/north/Wordmark";
import { cn } from "@/lib/utils";

interface LogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  /** Movimento mais vivo — usado enquanto a North fala. */
  lively?: boolean;
}

/** Eclipse total — disco escuro com coroa dourada em volta. */
export function Logo({ size = 40, className, showWordmark = true, lively = false }: LogoProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={cn("shrink-0", lively && "logo-lively")}
      >
        <defs>
          <radialGradient id="ec-corona" cx="50%" cy="50%" r="50%">
            <stop offset="42%" stopColor="oklch(0.99 0.06 88)" stopOpacity="0" />
            <stop offset="50%" stopColor="oklch(0.99 0.06 88)" stopOpacity="0.65" />
            <stop offset="62%" stopColor="oklch(0.86 0.16 78)" stopOpacity="0.24" />
            <stop offset="82%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0.07" />
            <stop offset="100%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ec-disc" cx="42%" cy="40%" r="70%">
            <stop offset="0%" stopColor="oklch(0.16 0.04 40)" />
            <stop offset="100%" stopColor="oklch(0.06 0.01 40)" />
          </radialGradient>
          <linearGradient id="ec-rim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="oklch(0.99 0.06 88)" stopOpacity="1" />
            <stop offset="45%" stopColor="oklch(0.90 0.14 80)" stopOpacity="0.38" />
            <stop offset="100%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="ec-rim2" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.94 0.10 84)" stopOpacity="0.55" />
            <stop offset="60%" stopColor="oklch(0.82 0.12 72)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="oklch(0.70 0.14 60)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="animate-siri-a" style={{ transformOrigin: "50% 50%" }}>
          <circle cx="32" cy="32" r="31" fill="url(#ec-corona)" />
        </g>
        <g className="animate-siri-c" style={{ transformOrigin: "50% 50%" }}>
          <circle cx="32" cy="32" r="29" fill="url(#ec-corona)" opacity="0.6" />
        </g>
        <circle cx="32" cy="32" r="19.5" fill="url(#ec-disc)" />
        <g className="animate-breathe" style={{ transformOrigin: "50% 50%" }}>
          <g className="animate-rim2" style={{ transformOrigin: "50% 50%" }}>
            <circle
              cx="32"
              cy="32"
              r="19.5"
              fill="none"
              stroke="url(#ec-rim2)"
              strokeWidth="1.5"
              opacity="0.8"
            />
          </g>
          <g className="animate-rim" style={{ transformOrigin: "50% 50%" }}>
            <circle
              cx="32"
              cy="32"
              r="19.5"
              fill="none"
              stroke="url(#ec-rim)"
              strokeWidth="1.5"
              opacity="0.95"
            />
          </g>
        </g>
      </svg>
      {showWordmark && <Wordmark className="text-sm" />}
    </div>
  );
}
