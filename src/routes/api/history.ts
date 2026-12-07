import { createFileRoute } from "@tanstack/react-router";

import { withUser } from "@/server/db";
import { createHistoryHandler } from "@/server/history-handler";
import { requireAccess } from "@/server/require-access";

/**
 * Histórico da conversa do usuário logado. A lógica fica em `src/server/history-handler.ts`.
 * O navegador não acessa o banco diretamente — tudo passa pelo servidor, com RLS por usuário.
 */
const handleHistory = createHistoryHandler({
  access: (request) => requireAccess(request),
  withUser,
});

export const Route = createFileRoute("/api/history")({
  server: {
    handlers: {
      GET: ({ request }) => handleHistory(request),
    },
  },
});
