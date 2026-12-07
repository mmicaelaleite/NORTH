import { createFileRoute } from "@tanstack/react-router";

import { generateWithAI } from "@/lib/ai/ai-orchestrator";
import { createChatHandler } from "@/server/chat-handler";
import { withUser } from "@/server/db";
import { requireAccess } from "@/server/require-access";

/** Conversa com a North (texto e voz). A lógica fica em `src/server/chat-handler.ts`. */
const handleChat = createChatHandler({
  access: (request) => requireAccess(request),
  generate: generateWithAI,
  withUser,
});

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: ({ request }) => handleChat(request),
    },
  },
});
