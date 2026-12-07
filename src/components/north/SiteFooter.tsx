import { Logo } from "./Logo";
import { Wordmark } from "./Wordmark";

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden px-6 py-20">
      <div className="relative mx-auto max-w-6xl">
        <div className="flex flex-col items-center gap-8 text-center">
          <Logo size={48} showWordmark={false} />
          <p className="font-title max-w-md text-2xl leading-snug text-foreground">
            Mais do que um aplicativo. Um espaço seguro para quem está cansado de carregar tudo
            sozinho.
          </p>
          <div className="h-px w-24 bg-border" />
          <p className="font-tech pl-[0.35em] text-xs text-muted-foreground">
            <Wordmark /> · {new Date().getFullYear()}
          </p>
        </div>
      </div>
    </footer>
  );
}
