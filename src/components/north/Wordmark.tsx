import { cn } from "@/lib/utils";

/**
 * O nome da marca, sempre igual (regras de identidade, marketing/99-somente-claude/regras/02):
 * "NORTH" em maiúsculas, letter-spacing 0,35em (lê-se N O R T H), off-white da lua (#F2EFE8),
 * abaixo ou ao lado do símbolo — nunca dentro do ícone.
 * `centered`: soma o mesmo 0,35em à esquerda para compensar o espaço depois do "H" e
 * centralizar de verdade (quando o nome fica embaixo do símbolo).
 */
export function Wordmark({
  className,
  centered = false,
  as: Tag = "span",
}: {
  className?: string;
  centered?: boolean;
  as?: "span" | "p";
}) {
  return (
    <Tag
      className={cn(
        "font-tech select-none tracking-[0.35em] text-[#F2EFE8]",
        centered && "pl-[0.35em]",
        className,
      )}
    >
      NORTH
    </Tag>
  );
}
