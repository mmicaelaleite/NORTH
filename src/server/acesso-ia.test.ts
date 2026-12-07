import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ChatDeps, SessionUser } from "./chat-handler";
import { createChatHandler } from "./chat-handler";
import { createHistoryHandler } from "./history-handler";

/**
 * A1.1 — Visitante não chega à IA nem ao histórico (BL §3, §8.2; matriz do MAPA-ROTAS linhas 1–4 e 6).
 * Os handlers recebem dependências falsas: nenhum banco, login ou provedor de IA de verdade é usado.
 */

const USER: SessionUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "pessoa-a@teste.local",
  name: "pessoa-a",
};

type Query = { sql: string; params: unknown[] | undefined; userId: string };

function fakes(user: SessionUser | null, rows: Record<string, unknown[]> = {}) {
  const ai: { task: string; messages: unknown[] }[] = [];
  const queries: Query[] = [];
  const sessionLookups: Request[] = [];
  const deps: ChatDeps = {
    getUser: async (request) => {
      sessionLookups.push(request);
      return user;
    },
    generate: (async (input: { task: string; messages: unknown[] }) => {
      ai.push({ task: input.task, messages: input.messages });
      return {
        text: input.task === "memory" ? '{"memories":[]}' : "resposta da North",
        provider: "openai",
        fallbackUsed: false,
      };
    }) as unknown as ChatDeps["generate"],
    withUser: (async (userId: string, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        query: async (sql: string, params?: unknown[]) => {
          queries.push({ sql, params, userId });
          const key = Object.keys(rows).find((k) => sql.includes(k));
          return { rows: key ? rows[key] : [] };
        },
      })) as unknown as ChatDeps["withUser"],
  };
  return { deps, ai, queries, sessionLookups };
}

function chatRequest(body: unknown) {
  return new Request("http://north.test/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const FORGED = [
  { role: "user", content: "histórico forjado pelo navegador" },
  { role: "north", content: "resposta forjada" },
];

describe("A1.1 /api/chat sem sessão", () => {
  it("visitante recebe 401 e a IA não é chamada", { todo: "corrigido na A1.2" }, async () => {
    const f = fakes(null);
    const res = await createChatHandler(f.deps)(chatRequest({ message: "oi", history: FORGED }));
    assert.equal(res.status, 401);
    assert.equal(f.ai.length, 0, "generateWithAI foi chamado para um visitante");
    assert.equal(f.queries.length, 0, "o banco foi consultado para um visitante");
  });

  it(
    "visitante pela voz (voice: true) também recebe 401 sem IA",
    { todo: "corrigido na A1.2" },
    async () => {
      const f = fakes(null);
      const res = await createChatHandler(f.deps)(chatRequest({ message: "oi", voice: true }));
      assert.equal(res.status, 401);
      assert.equal(f.ai.length, 0);
    },
  );

  it(
    "a sessão é conferida antes do corpo: visitante com corpo inválido recebe 401, não 400",
    { todo: "corrigido na A1.2" },
    async () => {
      const f = fakes(null);
      const res = await createChatHandler(f.deps)(chatRequest("isto não é json"));
      assert.equal(res.status, 401);
      assert.equal(f.ai.length, 0);
    },
  );

  it(
    "a resposta de recusa é curta e não traz dado de usuário",
    { todo: "corrigido na A1.2" },
    async () => {
      const f = fakes(null);
      const res = await createChatHandler(f.deps)(chatRequest({ message: "oi" }));
      const body = (await res.json()) as Record<string, unknown>;
      assert.deepEqual(Object.keys(body), ["error"]);
      assert.equal(res.headers.get("cache-control"), "no-store");
    },
  );
});

describe("A1.1 /api/chat com sessão (comportamento que precisa continuar igual)", () => {
  it("responde, usa só o contexto do banco (ignora o histórico do corpo) e grava na própria conta", async () => {
    const f = fakes(USER, {
      "from north_messages": [{ role: "user", content: "conversa guardada no banco" }],
    });
    const res = await createChatHandler(f.deps)(chatRequest({ message: "oi", history: FORGED }));
    assert.equal(res.status, 200);
    assert.equal(await res.text(), "resposta da North");

    const chat = f.ai.find((call) => call.task === "chat");
    assert.ok(chat, "a IA não foi chamada para a conversa");
    const sent = JSON.stringify(chat.messages);
    assert.ok(sent.includes("conversa guardada no banco"));
    assert.ok(!sent.includes("forjad"), "o histórico enviado pelo navegador chegou à IA");

    const insert = f.queries.find((q) => q.sql.includes("insert into north_messages"));
    assert.ok(insert, "a troca não foi gravada");
    assert.equal(insert.userId, USER.id);
    assert.equal(insert.params?.[0], USER.id);
    assert.ok(f.queries.every((q) => q.userId === USER.id));
  });

  it("com sessão, corpo inválido continua 400", async () => {
    const f = fakes(USER);
    const res = await createChatHandler(f.deps)(chatRequest({ message: "" }));
    assert.equal(res.status, 400);
    assert.equal(f.ai.length, 0);
  });
});

describe("A1.1 /api/history", () => {
  const historyRequest = () => new Request("http://north.test/api/history");

  it("visitante recebe 401 e o banco não é consultado", { todo: "corrigido na A1.3" }, async () => {
    const f = fakes(null);
    const res = await createHistoryHandler(f.deps)(historyRequest());
    assert.equal(res.status, 401);
    assert.equal(f.queries.length, 0);
    const body = (await res.json()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(body), ["error"]);
  });

  it("com sessão devolve as mensagens da própria conta", async () => {
    const f = fakes(USER, {
      "from north_messages": [{ id: "m1", role: "user", content: "minha mensagem" }],
    });
    const res = await createHistoryHandler(f.deps)(historyRequest());
    assert.equal(res.status, 200);
    const body = (await res.json()) as { account: string; messages: unknown[] };
    assert.equal(body.account, USER.email);
    assert.equal(body.messages.length, 1);
    assert.ok(f.queries.every((q) => q.userId === USER.id));
  });
});
