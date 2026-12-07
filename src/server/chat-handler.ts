import { z } from "zod";

import type { generateWithAI } from "@/lib/ai/ai-orchestrator";
import { isProviderError, publicProviderErrorMessage } from "@/lib/ai/errors";
import type { AiMessage, ProviderName } from "@/lib/ai/types";
import { MEMORY_SYSTEM_PROMPT, NORTH_SYSTEM_PROMPT } from "@/lib/north-persona.server";
import { preferencesPrompt } from "@/lib/north-preferences.server";
import { NORTH_VOICE_REPLY_CONTEXT } from "@/lib/north-voice-persona.server";
import { EMPTY_PREFERENCES, toneSignal, TONES, type Preferences } from "@/lib/preferences";
import type { AccessResult } from "@/server/access";
import type { withUser } from "@/server/db";
import { applyLesson, readPreferences, type Lesson } from "@/server/preferences-store";

/**
 * Lógica do POST /api/chat, separada da rota para poder ser testada sem banco, sem login e sem IA
 * de verdade (A1.1). A rota `src/routes/api/chat.ts` só liga as dependências reais.
 */
export type ChatDeps = {
  /** Guarda central (A2.4): sessão validada no servidor + conta liberada. Nunca vem do corpo. */
  access: (request: Request) => Promise<AccessResult>;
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
        preferences: await readPreferences(tx),
      };
    });
  } catch (error) {
    console.error("[north] não consegui carregar o contexto salvo:", (error as Error).message);
    return { history: [] as Turn[], memories: [] as string[], preferences: EMPTY_PREFERENCES };
  }
}

function buildSystemPrompt(memories: string[], voice: boolean, preferences: Preferences) {
  const base = voice
    ? `${NORTH_SYSTEM_PROMPT}\n\n${NORTH_VOICE_REPLY_CONTEXT}`
    : NORTH_SYSTEM_PROMPT;
  // Perfil progressivo: tom e gostos da pessoa (com ou sem onboarding, a North se adapta).
  const withStyle = `${base}\n\n${preferencesPrompt(preferences, voice)}`;
  if (memories.length === 0) return withStyle;
  return `${withStyle}\n\nLEMBRANÇAS DA JORNADA DESTA PESSOA (use com naturalidade, sem listar):\n${memories.join("\n")}`;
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
      // Perfil progressivo (opcionais: o formato antigo continua válido).
      gostos: z.array(z.string().trim().min(2).max(60)).max(3).optional().catch([]),
      pedido_tom: z.enum(TONES).nullable().optional().catch(null),
    })
    .safeParse(JSON.parse(cleaned));
}

/** Lembranças + o que a troca ensinou sobre a pessoa (gostos e pedido de tom). */
async function extractMemories(
  deps: ChatDeps,
  userId: string,
  message: string,
  reply: string,
  preferredProvider: ProviderName,
  signal: AbortSignal,
): Promise<Pick<Lesson, "likes" | "requested">> {
  const none = { likes: [] as string[], requested: null };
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
      return none;
    }
    if (!parsed.success) return none;
    const lesson = { likes: parsed.data.gostos ?? [], requested: parsed.data.pedido_tom ?? null };
    if (parsed.data.memories.length === 0) return lesson;

    await deps.withUser(userId, async (tx) => {
      for (const memory of parsed.data.memories) {
        await tx.query(
          `insert into north_memories (user_id, kind, summary) values ($1, $2, $3)
           on conflict (user_id, kind, summary) do update set updated_at = now()`,
          [userId, memory.kind, memory.summary],
        );
      }
    });
    return lesson;
  } catch (error) {
    if (isProviderError(error) && error.code === "client_aborted") return none;
    console.error("[north] extração de lembranças falhou:", (error as Error).message);
    return none;
  }
}

/** Perfil progressivo: grava o que a troca ensinou (voto de tom sem IA + gostos/pedido). */
async function learnFromExchange(deps: ChatDeps, userId: string, lesson: Lesson) {
  try {
    await deps.withUser(userId, (tx) => applyLesson(tx, userId, lesson));
  } catch (error) {
    console.error("[north] aprendizado do perfil falhou:", (error as Error).message);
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

export function createChatHandler(deps: ChatDeps) {
  return async function handleChat(request: Request): Promise<Response> {
    // A1.2/A2.4: a guarda central é a primeira coisa (sessão → perfil → conta ativa → e-mail;
    // 18+ a partir da A3.5). Sem passar, nada de corpo, banco ou IA.
    // A identidade vem SEMPRE da sessão validada no servidor (cookie), nunca do corpo.
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const user = access.user;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: "Não consegui entender essa mensagem." }, 400);
    }

    const { message, voice } = parsed.data;
    try {
      const stored = await loadContext(deps, user.id);
      const history = stored.history;
      const generated = await deps.generate({
        systemPrompt: buildSystemPrompt(stored.memories, voice, stored.preferences),
        messages: toAiMessages(history.slice(-24), message),
        maxTokens: voice ? 400 : 700,
        task: "chat",
        signal: request.signal,
      });

      // Persiste só a resposta final, depois de o fallback entre provedores terminar.
      await persistExchange(deps, user.id, message, generated.text);
      const learned = await extractMemories(
        deps,
        user.id,
        message,
        generated.text,
        generated.provider,
        request.signal,
      );
      // A voz chega transcrita (sem emoji nem pontuação da pessoa): não vira voto de tom.
      await learnFromExchange(deps, user.id, {
        vote: voice ? null : toneSignal(message),
        ...learned,
      });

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
