import { createFileRoute } from "@tanstack/react-router";

import { auth } from "@/server/auth";
import { guardSignIn } from "@/server/login-devices";

/** Todas as rotas do login (Better Auth): /api/auth/sign-in/email, /api/auth/sign-out, … */
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      // A2.13: o login por senha passa pelo limite por aparelho (nunca pela conta).
      POST: ({ request }) =>
        new URL(request.url).pathname.endsWith("/sign-in/email")
          ? guardSignIn(request, (r) => auth.handler(r))
          : auth.handler(request),
    },
  },
});
