import { createFileRoute } from "@tanstack/react-router";

import { sessionUser } from "@/server/auth";
import { withUser } from "@/server/db";

/**
 * Histórico da conversa do usuário logado: as 200 mensagens MAIS RECENTES, em ordem cronológica.
 * O navegador não acessa o banco diretamente — tudo passa pelo servidor, com RLS por usuário.
 */
export const Route = createFileRoute("/api/history")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await sessionUser(request);
        if (!user) {
          return Response.json(
            { account: null, messages: [] },
            { headers: { "cache-control": "no-store" } },
          );
        }
        const rows = await withUser(user.id, async (tx) => {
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
      },
    },
  },
});
