import { createFileRoute } from "@tanstack/react-router";

import { createAccountMeHandler } from "@/server/account-me-handler";
import { sessionAccount } from "@/server/auth";
import { emailVerificationRequired } from "@/server/env";
import { loadAccount } from "@/server/require-access";

/** Dados da própria conta (A2.9, classe "conta"). A lógica fica em `src/server/account-me-handler.ts`. */
const handleAccountMe = createAccountMeHandler({
  getUser: sessionAccount,
  loadAccount,
  emailVerificationRequired: () => emailVerificationRequired(),
});

export const Route = createFileRoute("/api/account/me")({
  server: {
    handlers: {
      GET: ({ request }) => handleAccountMe(request),
    },
  },
});
