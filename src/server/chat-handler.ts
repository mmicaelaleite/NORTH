import { z } from "zod";

import type { generateWithAI } from "@/lib/ai/ai-orchestrator";
import { isProviderError, publicProviderErrorMessage } from "@/lib/ai/errors";
import type { AiMessage, ProviderName } from "@/lib/ai/types";
import { MEMORY_SYSTEM_PROMPT, NORTH_SYSTEM_PROMPT } from "@/lib/north-persona.server";
import { NORTH_VOICE_REPLY_CONTEXT } from "@/lib/north-voice-persona.server";
import type { withUser } from "@/server/db";

/**
 * Lógica do POST /api/chat, separada da rota para poder ser testada sem banco, sem login e sem IA
 * de verdade (A1.1). A rota `src/routes/api/chat.ts` só liga as dependências reais.
 */
export type SessionUser = { id: string; email: string; name: string };

export type ChatDeps = {
  /** Usuário da sessão validada no servidor (cookie), ou null. Nunca vem do corpo. */
  getUser: (request: Request) => Promise<SessionUser | null>;
  generate: typeof generateWithAI;
  withUser: typeof withUser;
};

type Turn = { role: "user" | "north"; content: string };

/**
 * O corpo traz só a mensagem nova. O contexto da conversa vem sempre do banco (F1.6); um campo
 * `history` enviado pelo navegador é descartado pelo zod e nunca chega à IA (A1.2).
 */
const bodySchema = z.object({
  message: z.string().trim().min(1).max(4000),
  /** true quando a fala veio da voz: a resposta será lida em voz alta */
  voice: z.boolean().optional().default(false),
});

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Contexto salvo do usuário (RLS garante que só vêm linhas dele). */
async function loadContext(deps: ChatDeps, userId: string) {
  try {
    return await deps.withUser(userId, async (tx) => {
      const messages = await tx.query<Turn>(
        `select role, content from (
           select role, content, created_at from north_messages order by created_at desc limit 30
         ) recent order by created_at asc`,
      );
      const memories = await tx.query<{ kind: string; summary: string }>(
        "select kind, summary from north_memories order by updated_at desc limit 25",
      );
      return {
        history: messages.rows,
        memories: memories.rows.map((memory) => `[${memory.kind}] ${memory.summary}`),
      };
    });
  } catch (error) {
    console.error("[north] não consegui carregar o contexto salvo:", (error as Error).message);
    return { history: [] as Turn[], memories: [] as string[] };
  }
}

function buildSystemPrompt(memories: string[], voice: boolean) {
  const base = voice
    ? `${NORTH_SYSTEM_PROMPT}\n\n${NORTH_VOICE_REPLY_CONTEXT}`
    : NORTH_SYSTEM_PROMPT;
  if (memories.length === 0) return base;
  return `${base}\n\nLEMBRANÇAS DA JORNADA DESTA PESSOA (use com naturalidade, sem listar):\n${memories.join("\n")}`;
}

function toAiMessages(history: Turn[], message: string): AiMessage[] {
  return [
    ...history.map((turn) => ({
      role: turn.role === "user" ? ("user" as const) : ("assistant" as const),
      content: turn.content,
    })),
    { role: "user", content: message },
  ];
}

function parseMemoryPayload(raw: string) {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return z
    .object({
      memories: z
        .array(
          z.object({
            kind: z.enum(["objetivo", "desafio", "decisao", "conquista", "contexto"]),
            summary: z.string().trim().min(3).max(140),
          }),
        )
        .max(4),
    })
    .safeParse(JSON.parse(cleaned));
}

async function extractMemories(
  deps: ChatDeps,
  userId: string,
  message: string,
  reply: string,
  preferredProvider: ProviderName,
  signal: AbortSignal,
) {
  try {
    const generated = await deps.generate(
      {
        systemPrompt: MEMORY_SYSTEM_PROMPT,
        messages: [{ role: "user", content: `Pessoa: ${message}\n\nNorth: ${reply}` }],
        maxTokens: 500,
        task: "memory",
        signal,
      },
      preferredProvider,
    );

    let parsed: ReturnType<typeof parseMemoryPayload>;
    try {
      parsed = parseMemoryPayload(generated.text);
    } catch {
      console.warn(
        `[north] o provedor ${generated.provider} retornou memórias em formato inválido.`,
      );
      return;
    }
    if (!parsed.success || parsed.data.memories.length === 0) return;

    await deps.withUser(userId, async (tx) => {
      for (const memory of parsed.data.memories) {
        await tx.query(
          `insert into north_memories (user_id, kind, summary) values ($1, $2, $3)
           on conflict (user_id, kind, summary) do update set updated_at = now()`,
          [userId, memory.kind, memory.summary],
        );
      }
    });
  } catch (error) {
    if (isProviderError(error) && error.code === "client_aborted") return;
    console.error("[north] extração de lembranças falhou:", (error as Error).message);
  }
}

async function persistExchange(deps: ChatDeps, userId: string, message: string, reply: string) {
  try {
    await deps.withUser(userId, async (tx) => {
      await tx.query(
        `insert into north_messages (user_id, role, content, created_at) values
           ($1, 'user', $2, clock_timestamp()),
           ($1, 'north', $3, clock_timestamp() + interval '1 millisecond')`,
        [userId, message, reply],
      );
    });
  } catch (error) {
    console.error("[north] salvar conversa:", (error as Error).message);
  }
}

/** Recusa de quem não está com a sessão aberta: curta, acolhedora, sem motivo técnico. */
export const SIGN_IN_REQUIRED = "Para conversar com a North, entre na sua conta.";

export function createChatHandler(deps: ChatDeps) {
  return async function handleChat(request: Request): Promise<Response> {
    // A1.2: a sessão é a primeira coisa. Sem ela, nada de corpo, banco ou IA.
    // A identidade vem SEMPRE da sessão validada no servidor (cookie), nunca do corpo.
    // (A checagem de conta ativa e papel entra na A2.4, pela guarda central; o 18+, na A3.5.)
    const user = await deps.getUser(request);
    if (!user) return json({ error: SIGN_IN_REQUIRED }, 401);

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: "Não consegui entender essa mensagem." }, 400);
    }

    const { message, voice } = parsed.data;
    try {
      const stored = await loadContext(deps, user.id);
      const history = stored.history;
      const generated = await deps.generate({
        systemPrompt: buildSystemPrompt(stored.memories, voice),
        messages: toAiMessages(history.slice(-24), message),
        maxTokens: voice ? 400 : 700,
        task: "chat",
        signal: request.signal,
      });

      // Persiste só a resposta final, depois de o fallback entre provedores terminar.
      await persistExchange(deps, user.id, message, generated.text);
      await extractMemories(
        deps,
        user.id,
        message,
        generated.text,
        generated.provider,
        request.signal,
      );

      console.info(
        `[north-ai] resposta concluída (provider=${generated.provider}, fallback=${generated.fallbackUsed}).`,
      );

      return new Response(generated.text, {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        },
      });
    } catch (error) {
      if (isProviderError(error) && error.code === "client_aborted") {
        return new Response(null, { status: 499 });
      }
      console.error("[north] falha final da conversa:", (error as Error).message);
      return json({ error: publicProviderErrorMessage() }, 503);
    }
  };
}
