import { createFileRoute } from "@tanstack/react-router";

import { withUser } from "@/server/db";
import { createProfileHandler } from "@/server/profile-handler";
import { requireAccess } from "@/server/require-access";

/** Perfil da própria pessoa. Lógica em `src/server/profile-handler.ts`. */
const handlers = createProfileHandler({ access: (request) => requireAccess(request), withUser });

export const Route = createFileRoute("/api/account/profile")({
  server: {
    handlers: {
      GET: ({ request }) => handlers.getProfile(request),
      POST: ({ request }) => handlers.postProfile(request),
    },
  },
});
