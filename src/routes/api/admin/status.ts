import { createFileRoute } from "@tanstack/react-router";

import { requireAccess } from "@/server/require-access";

/**
 * Porta da área administrativa (A2.3). Só papel `admin` passa (guarda central, no servidor).
 * Não devolve nenhum dado de usuário. O segundo fator (MFA) passa a ser exigido aqui na A4.1;
 * as ações sobre contas entram na A4.2.
 */
export const Route = createFileRoute("/api/admin/status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const access = await requireAccess(request, { role: "admin" });
        if (!access.ok) return access.response;
        return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
