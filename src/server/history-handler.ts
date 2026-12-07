import { signInRequired } from "@/server/access";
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
    // A1.3: rota privada. Sem sessão → 401, sem tocar no banco.
    if (!user) return signInRequired();
    const { rows, name } = await deps.withUser(user.id, async (tx) => {
      const messages = await tx.query<{ id: string; role: "user" | "north"; content: string }>(
        `select id, role, content from (
           select id, role, content, created_at from north_messages
           order by created_at desc limit 200
         ) recent order by created_at asc`,
      );
      // F1.1: o nome das saudações vem do perfil (display_name), nunca do e-mail.
      const profile = await tx.query<{ display_name: string | null }>(
        "select display_name from north_profiles where user_id = $1",
        [user.id],
      );
      return { rows: messages.rows, name: profile.rows[0]?.display_name ?? null };
    });
    return Response.json(
      { account: user.email, name, messages: rows },
      { headers: { "cache-control": "no-store" } },
    );
  };
}
