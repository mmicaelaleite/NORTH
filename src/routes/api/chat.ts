import { createFileRoute } from "@tanstack/react-router";

import { generateWithAI } from "@/lib/ai/ai-orchestrator";
import { sessionUser } from "@/server/auth";
import { createChatHandler } from "@/server/chat-handler";
import { withUser } from "@/server/db";

/** Conversa com a North (texto e voz). A lógica fica em `src/server/chat-handler.ts`. */
const handleChat = createChatHandler({ getUser: sessionUser, generate: generateWithAI, withUser });

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: ({ request }) => handleChat(request),
    },
  },
});
