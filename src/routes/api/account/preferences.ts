import { createFileRoute } from "@tanstack/react-router";

import { withUser } from "@/server/db";
import { createPreferencesHandler } from "@/server/preferences-handler";
import { requireAccess } from "@/server/require-access";

/** Preferências da conversa (onboarding + perfil progressivo). Lógica em `src/server/preferences-handler.ts`. */
const handlers = createPreferencesHandler({
  access: (request) => requireAccess(request),
  withUser,
});

export const Route = createFileRoute("/api/account/preferences")({
  server: {
    handlers: {
      GET: ({ request }) => handlers.get(request),
      POST: ({ request }) => handlers.post(request),
    },
  },
});
