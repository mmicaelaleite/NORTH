import type { withUser } from "@/server/db";
import type { SessionUser } from "@/server/chat-handler";

/**
 * Lógica do GET /api/history, separada da rota para ser testada sem banco e sem login (A1.1).
 * Devolve as 200 mensagens MAIS RECENTES do usuário logado, em ordem cronológica (RLS por usuário).
 */
export type HistoryDeps = {
  getUser: (request: Request) => Promise<SessionUser | null>;
  withUser: typeof withUser;
};

export function createHistoryHandler(deps: HistoryDeps) {
  return async function handleHistory(request: Request): Promise<Response> {
    const user = await deps.getUser(request);
    if (!user) {
      return Response.json(
        { account: null, messages: [] },
        { headers: { "cache-control": "no-store" } },
      );
    }
    const rows = await deps.withUser(user.id, async (tx) => {
      const { rows } = await tx.query<{ id: string; role: "user" | "north"; content: string }>(
        `select id, role, content from (
           select id, role, content, created_at from north_messages
           order by created_at desc limit 200
         ) recent order by created_at asc`,
      );
      return rows;
    });
    return Response.json(
      { account: user.email, messages: rows },
      { headers: { "cache-control": "no-store" } },
    );
  };
}
