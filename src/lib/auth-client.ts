import { createAuthClient } from "better-auth/react";

/** Cliente de login no navegador. Fala com /api/auth/* no mesmo domínio (cookie de sessão httpOnly). */
export const authClient = createAuthClient();
