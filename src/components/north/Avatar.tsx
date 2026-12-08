import { useState } from "react";

import { initialOf } from "@/lib/profile-format";
import { cn } from "@/lib/utils";

/**
 * Foto de perfil (ou a inicial do nome, num círculo com a coroa dourada da North).
 * `version` muda a cada troca de foto, para o navegador não mostrar a antiga.
 */
export function Avatar({
  version,
  name,
  size = 36,
  className,
}: {
  version: string | null;
  name: string | null;
  size?: number;
  className?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const showPhoto = version && broken !== version;
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-primary/40 bg-[radial-gradient(circle_at_40%_35%,oklch(0.16_0.04_40),oklch(0.06_0.01_40))] text-[#F2EFE8] shadow-[0_0_0_3px_oklch(0.86_0.12_74/0.08)]",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {showPhoto ? (
        <img
          src={`/api/account/avatar?v=${encodeURIComponent(version)}`}
          alt=""
          width={size}
          height={size}
          className="h-full w-full object-cover"
          onError={() => setBroken(version)}
        />
      ) : (
        <span className="font-display font-light">{initialOf(name)}</span>
      )}
    </span>
  );
}
