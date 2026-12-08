import { createFileRoute } from "@tanstack/react-router";

import { withUser } from "@/server/db";
import { createProfileHandler } from "@/server/profile-handler";
import { requireAccess } from "@/server/require-access";

/** Foto de perfil da própria pessoa. Lógica em `src/server/profile-handler.ts`. */
const handlers = createProfileHandler({ access: (request) => requireAccess(request), withUser });

export const Route = createFileRoute("/api/account/avatar")({
  server: {
    handlers: {
      GET: ({ request }) => handlers.getAvatar(request),
      POST: ({ request }) => handlers.postAvatar(request),
      DELETE: ({ request }) => handlers.deleteAvatar(request),
    },
  },
});
