import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createAccessGuard, type AccountState, type SessionAccount } from "./access";
import type { ChatDeps } from "./chat-handler";
import { createChatHandler } from "./chat-handler";
import { createHistoryHandler } from "./history-handler";

/**
 * A1.1 — Visitante não chega à IA nem ao histórico (BL §3, §8.2; matriz do MAPA-ROTAS linhas 1–4 e 6).
 * Os handlers recebem dependências falsas: nenhum banco, login ou provedor de IA de verdade é usado.
 */

const USER: SessionAccount = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "pessoa-a@teste.local",
  name: "pessoa-a",
  emailVerified: true,
};
const ACTIVE: AccountState = {
  displayName: "Ana",
  accountStatus: "active",
  ageStatus: "NOT_STARTED",
  role: "user",
};

type Query = { sql: string; params: unknown[] | undefined; userId: string };

function fakes(
  user: SessionAccount | null,
  rows: Record<string, unknown[]> = {},
  account: AccountState | null = ACTIVE,
  guardOptions: { emailRequired?: boolean; requireAge?: boolean } = {},
) {
  const ai: { task: string; messages: unknown[] }[] = [];
  const queries: Query[] = [];
  const sessionLookups: Request[] = [];
  const deps: ChatDeps = {
    access: createAccessGuard({
      getUser: async (request) => {
        sessionLookups.push(request);
        return user;
      },
      loadAccount: async () => account,
      emailVerificationRequired: () => guardOptions.emailRequired ?? false,
      requireAgeVerified: guardOptions.requireAge ?? false,
    }),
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
  it("visitante recebe 401 e a IA não é chamada", async () => {
    const f = fakes(null);
    const res = await createChatHandler(f.deps)(chatRequest({ message: "oi", history: FORGED }));
    assert.equal(res.status, 401);
    assert.equal(f.ai.length, 0, "generateWithAI foi chamado para um visitante");
    assert.equal(f.queries.length, 0, "o banco foi consultado para um visitante");
  });

  it("visitante pela voz (voice: true) também recebe 401 sem IA", async () => {
    const f = fakes(null);
    const res = await createChatHandler(f.deps)(chatRequest({ message: "oi", voice: true }));
    assert.equal(res.status, 401);
    assert.equal(f.ai.length, 0);
  });

  it("a sessão é conferida antes do corpo: visitante com corpo inválido recebe 401, não 400", async () => {
    const f = fakes(null);
    const res = await createChatHandler(f.deps)(chatRequest("isto não é json"));
    assert.equal(res.status, 401);
    assert.equal(f.ai.length, 0);
  });

  it("a resposta de recusa é curta e não traz dado de usuário", async () => {
    const f = fakes(null);
    const res = await createChatHandler(f.deps)(chatRequest({ message: "oi" }));
    const body = (await res.json()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(body), ["error"]);
    assert.equal(res.headers.get("cache-control"), "no-store");
  });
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

  it("perfil progressivo: a troca vira voto de tom, gostos e pedido de tom, na própria conta", async () => {
    const f = fakes(USER);
    const learnedFrom = (voice: boolean) => {
      const deps: ChatDeps = {
        ...f.deps,
        generate: (async (input: { task: string }) => ({
          text:
            input.task === "memory"
              ? '{"memories":[],"gostos":["fotografia"],"pedido_tom":"seria"}'
              : "resposta da North",
          provider: "openai",
          fallbackUsed: false,
        })) as unknown as ChatDeps["generate"],
      };
      return createChatHandler(deps)(chatRequest({ message: "kkkk mds que dia 😂", voice }));
    };

    await learnedFrom(false);
    const update = f.queries.find((q) => q.sql.startsWith("update north_preferences set learned"));
    assert.ok(update, "o aprendizado não foi gravado");
    assert.equal(update.userId, USER.id);
    assert.equal(update.params?.[0], USER.id);
    assert.deepEqual(update.params?.[1], {
      votes: { bem_solta: 1 },
      likes: ["fotografia"],
      requested: "seria",
    });

    // Pela voz a fala chega transcrita: gostos e pedido valem, mas não há voto de tom.
    f.queries.length = 0;
    await learnedFrom(true);
    const voiceUpdate = f.queries.find((q) =>
      q.sql.startsWith("update north_preferences set learned"),
    );
    assert.deepEqual(voiceUpdate?.params?.[1], { likes: ["fotografia"], requested: "seria" });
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

  it("visitante recebe 401 e o banco não é consultado", async () => {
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
    const body = (await res.json()) as { account: string; name: string; messages: unknown[] };
    assert.equal(body.account, USER.email);
    assert.equal(body.name, "Ana");
    assert.equal(body.messages.length, 1);
    assert.ok(f.queries.every((q) => q.userId === USER.id));
  });
});

describe("A2.4 guarda central em /api/chat e /api/history (matriz A0.3, colunas SUS/S18)", () => {
  const negados: [string, SessionAccount, AccountState | null, { emailRequired?: boolean }][] = [
    ["sem perfil", USER, null, {}],
    ["conta locked", USER, { ...ACTIVE, accountStatus: "locked" }, {}],
    ["conta suspended", USER, { ...ACTIVE, accountStatus: "suspended" }, {}],
    ["conta deletion_requested", USER, { ...ACTIVE, accountStatus: "deletion_requested" }, {}],
    [
      "e-mail não confirmado quando exigido",
      { ...USER, emailVerified: false },
      ACTIVE,
      { emailRequired: true },
    ],
  ];
  for (const [label, user, account, opts] of negados) {
    it(`${label}: 403 no chat (texto e voz) e no histórico, sem IA e sem banco`, async () => {
      for (const body of [{ message: "oi" }, { message: "oi", voice: true }]) {
        const f = fakes(user, {}, account, opts);
        const res = await createChatHandler(f.deps)(chatRequest(body));
        assert.equal(res.status, 403, label);
        assert.equal(f.ai.length, 0, `${label}: generateWithAI foi chamado`);
        assert.equal(f.queries.length, 0, `${label}: o banco foi consultado`);
      }
      const f = fakes(user, {}, account, opts);
      const res = await createHistoryHandler(f.deps)(new Request("http://north.test/api/history"));
      assert.equal(res.status, 403);
      assert.equal(f.queries.length, 0);
    });
  }

  it("DEC-019: até a A3.5, conta ativa sem 18+ conversa (o 18+ ainda não é exigido)", async () => {
    for (const ageStatus of ["NOT_STARTED", "PENDING", "INCONCLUSIVE", "EXPIRED"] as const) {
      const f = fakes(USER, {}, { ...ACTIVE, ageStatus });
      const res = await createChatHandler(f.deps)(chatRequest({ message: "oi" }));
      assert.equal(res.status, 200, ageStatus);
    }
  });

  it("quando o 18+ for exigido (A3.5), só VERIFIED chega à IA", async () => {
    const negado = fakes(USER, {}, { ...ACTIVE, ageStatus: "NOT_STARTED" }, { requireAge: true });
    assert.equal(
      (await createChatHandler(negado.deps)(chatRequest({ message: "oi" }))).status,
      403,
    );
    assert.equal(negado.ai.length, 0);
    const liberado = fakes(USER, {}, { ...ACTIVE, ageStatus: "VERIFIED" }, { requireAge: true });
    assert.equal(
      (await createChatHandler(liberado.deps)(chatRequest({ message: "oi" }))).status,
      200,
    );
    assert.ok(liberado.ai.length > 0);
  });

  it("papéis support e admin conversam como usuário (só a própria conta)", async () => {
    for (const role of ["support", "admin"] as const) {
      const f = fakes(USER, {}, { ...ACTIVE, role });
      const res = await createChatHandler(f.deps)(chatRequest({ message: "oi" }));
      assert.equal(res.status, 200);
      assert.ok(f.queries.every((q) => q.userId === USER.id));
    }
  });
});
