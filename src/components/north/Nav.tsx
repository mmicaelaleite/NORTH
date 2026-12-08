import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { useConversation } from "@/components/north/ConversationContext";
import { cn } from "@/lib/utils";

const links = [
  { label: "Estado", href: "#check-in" },
  { label: "Módulos", href: "#precisa" },
  { label: "Suporte", href: "#ajuda" },
];

export function Nav() {
  const { engaged, account, access, signOut } = useConversation();
  // Foto e nome para o atalho do perfil (só com a conversa aberta).
  const [me, setMe] = useState<{ avatar: string | null; name: string | null } | null>(null);
  useEffect(() => {
    if (!account) return setMe(null);
    void fetch("/api/account/profile", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(setMe)
      .catch(() => setMe(null));
  }, [account]);
  // "Estado" leva aos atalhos de sentimento, que só existem com a conversa aberta (A1.4).
  const visibleLinks = access === "open" ? links : links.filter((l) => l.href !== "#check-in");

  return (
    <header
      className={cn(
        "absolute top-0 right-0 left-0 z-20 transition-all duration-1000 ease-[var(--ease-soft)]",
        engaged ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-3 opacity-0",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-7">
        <Logo size={34} />
        <nav className="hidden items-center gap-9 md:flex">
          {visibleLinks.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="font-tech text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
        </nav>
        {account ? (
          <div className="flex items-center gap-4">
            <Link
              to="/perfil"
              aria-label="Seu perfil"
              className="rounded-full transition-shadow hover:shadow-[var(--shadow-glow)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary/60"
            >
              <Avatar version={me?.avatar ?? null} name={me?.name ?? null} size={34} />
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="font-tech rounded-full border border-border bg-background/60 px-5 py-2 text-xs text-foreground backdrop-blur-sm transition-all hover:shadow-[var(--shadow-glow)]"
            >
              Sair
            </button>
          </div>
        ) : (
          <Link
            to="/auth"
            className="font-tech rounded-full border border-border bg-background/60 px-5 py-2 text-xs text-foreground backdrop-blur-sm transition-all hover:shadow-[var(--shadow-glow)]"
          >
            Entrar
          </Link>
        )}
      </div>
    </header>
  );
}
