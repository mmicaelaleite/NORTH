import { createFileRoute } from "@tanstack/react-router";

import { auth } from "@/server/auth";

/** Todas as rotas do login (Better Auth): /api/auth/sign-in/email, /api/auth/sign-out, … */
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: ({ request }) => auth.handler(request),
    },
  },
});
