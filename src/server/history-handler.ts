import type { AccessResult } from "@/server/access";
import type { withUser } from "@/server/db";

/**
 * Lógica do GET /api/history, separada da rota para ser testada sem banco e sem login (A1.1).
 * Devolve as 200 mensagens MAIS RECENTES do usuário logado, em ordem cronológica (RLS por usuário).
 */
export type HistoryDeps = {
  access: (request: Request) => Promise<AccessResult>;
  withUser: typeof withUser;
};

export function createHistoryHandler(deps: HistoryDeps) {
  return async function handleHistory(request: Request): Promise<Response> {
    // A1.3/A2.4: rota privada pela guarda central. Sem sessão → 401; conta não liberada → 403.
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const user = access.user;
    // F1.1: o nome das saudações vem do perfil (display_name), lido pela própria guarda.
    const name = access.account.displayName;
    const rows = await deps.withUser(user.id, async (tx) => {
      const messages = await tx.query<{ id: string; role: "user" | "north"; content: string }>(
        `select id, role, content from (
           select id, role, content, created_at from north_messages
           order by created_at desc limit 200
         ) recent order by created_at asc`,
      );
      return messages.rows;
    });
    return Response.json(
      { account: user.email, name, messages: rows },
      { headers: { "cache-control": "no-store" } },
    );
  };
}
