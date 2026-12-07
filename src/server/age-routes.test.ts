import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createAgeRoutes, ticketCookie, withTicketCookie, type AgeRoutesDeps } from "./age-routes";
import {
  createAgeVerificationService,
  createTestAdapter,
  type ChallengeRecord,
  type ChallengeStore,
} from "./age-verification";

function memoryStore(): ChallengeStore {
  const rows = new Map<string, ChallengeRecord>();
  return {
    async create(h, method, ttl) {
      const expiresAt = new Date(Date.now() + ttl * 1000);
      rows.set(h, { status: "PENDING", method, expiresAt, ticketIssued: false });
      return expiresAt;
    },
    async get(h) {
      return rows.get(h) ?? null;
    },
    async complete(h, outcome, _reason, ticketHash) {
      const r = rows.get(h);
      if (!r) return "not_found";
      if (r.status !== "PENDING") return "not_pending";
      Object.assign(r, { status: outcome, ticketIssued: !!ticketHash });
      return "done";
    },
    async requestReview(h) {
      const r = rows.get(h);
      if (!r) return "not_found";
      if (r.status !== "INCONCLUSIVE" && r.status !== "NOT_ELIGIBLE") return "not_allowed";
      if (r.review === "pending") return "already";
      r.review = "pending";
      return "requested";
    },
    async issueTicket() {
      return false;
    },
  };
}

function setup(extra: Partial<AgeRoutesDeps> = {}) {
  const hits = new Map<string, number>();
  const logs: string[] = [];
  const service = createAgeVerificationService({
    adapters: [createTestAdapter(() => false)],
    store: memoryStore(),
    challengeTtlSeconds: 900,
    ticketTtlSeconds: 600,
  });
  const routes = createAgeRoutes({
    service,
    rateHit: async (key, _w, max) => {
      hits.set(key, (hits.get(key) ?? 0) + 1);
      return (hits.get(key) ?? 0) <= max;
    },
    getIp: (r) => r.headers.get("x-forwarded-for"),
    secret: "segredo-de-teste",
    limits: {
      challenge: { windowSeconds: 600, max: 3 },
      complete: { windowSeconds: 600, max: 30 },
      status: { windowSeconds: 600, max: 30 },
      review: { windowSeconds: 600, max: 30 },
    },
    maxBodyBytes: 2048,
    ...extra,
  });
  const origError = console.error;
  console.error = (...a: unknown[]) => logs.push(a.join(" "));
  return { routes, hits, logs, restore: () => (console.error = origError) };
}
const post = (body: unknown, ip = "203.0.113.1") =>
  new Request("http://north.test/api/age-verification/x", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("A3.3 rotas da verificação 18+", () => {
  it("abre desafio, conclui e consulta; a evidência nunca volta na resposta", async () => {
    const { routes, restore } = setup();
    const c = await routes.challenge(post({ method: "test" }));
    assert.equal(c.status, 201);
    const { challengeId, method } = (await c.json()) as { challengeId: string; method: string };
    assert.equal(method, "test");
    const done = await routes.complete(
      post({ challengeId, evidence: { testOutcome: "VERIFIED", sentinela: "SENTINELA-123" } }),
    );
    assert.equal(done.status, 200);
    const text = await done.text();
    assert.ok(!text.includes("SENTINELA-123"));
    assert.equal((JSON.parse(text) as { status: string }).status, "VERIFIED");
    const st = await routes.status(post({ challengeId }));
    assert.equal(((await st.json()) as { status: string }).status, "VERIFIED");
    restore();
  });

  it("respostas de erro com código e mensagem curta", async () => {
    const { routes, restore } = setup();
    const indisponivel = await routes.challenge(post({ method: "cin_ocr_face" }));
    assert.equal(indisponivel.status, 400);
    assert.equal(((await indisponivel.json()) as { code: string }).code, "METHOD_UNAVAILABLE");
    const nao = await routes.status(post({ challengeId: "x".repeat(43) }));
    assert.equal(nao.status, 404);
    const c = (await (await routes.challenge(post({ method: "test" }))).json()) as {
      challengeId: string;
    };
    await routes.complete(
      post({ challengeId: c.challengeId, evidence: { testOutcome: "INCONCLUSIVE" } }),
    );
    const repetido = await routes.complete(post({ challengeId: c.challengeId, evidence: {} }));
    assert.equal(repetido.status, 409);
    assert.equal((await routes.challenge(post("não é json", "203.0.113.9"))).status, 400);
    assert.equal((await routes.challenge(post([1, 2], "203.0.113.9"))).status, 400);
    restore();
  });

  it("corpo grande demais é recusado sem ler a evidência", async () => {
    const { routes, restore } = setup();
    const res = await routes.complete(post({ challengeId: "x", evidence: "a".repeat(5000) }));
    assert.equal(res.status, 400);
    restore();
  });

  it("limite de tentativas por IP (chave só como HMAC)", async () => {
    const { routes, hits, restore } = setup();
    for (let i = 0; i < 3; i++)
      assert.equal((await routes.challenge(post({ method: "test" }))).status, 201);
    const bloqueado = await routes.challenge(post({ method: "test" }));
    assert.equal(bloqueado.status, 429);
    assert.equal(
      (await routes.challenge(post({ method: "test" }, "203.0.113.2"))).status,
      201,
      "outro IP",
    );
    for (const k of hits.keys()) {
      assert.match(k, /^[0-9a-f]{64}$/);
      assert.ok(!k.includes("203.0.113"));
    }
    restore();
  });
});

describe("A3.4 entrega do ticket", () => {
  it("cookie HttpOnly, só para /api/auth, curto; Secure em produção", () => {
    const c = ticketCookie("T".repeat(43), 600, false);
    assert.match(
      c,
      /^north_age_ticket=T{43}; Path=\/api\/auth; Max-Age=600; HttpOnly; SameSite=Lax$/,
    );
    assert.match(ticketCookie("x", 600, true), /; Secure$/);
  });

  it("VERIFIED entrega o ticket só no cookie (nunca no corpo); outros resultados não entregam", async () => {
    const { routes, restore } = setup({ deliverTicket: withTicketCookie(600, false) });
    const open = async () =>
      (
        (await (await routes.challenge(post({ method: "test" }, "203.0.113.50"))).json()) as {
          challengeId: string;
        }
      ).challengeId;
    const ok = await routes.complete(
      post({ challengeId: await open(), evidence: { testOutcome: "VERIFIED" } }),
    );
    const cookie = ok.headers.get("set-cookie") ?? "";
    const ticket = /north_age_ticket=([^;]+)/.exec(cookie)?.[1] ?? "";
    assert.match(ticket, /^[A-Za-z0-9_-]{43}$/);
    const body = await ok.text();
    assert.ok(!body.includes(ticket));
    assert.deepEqual(JSON.parse(body), { status: "VERIFIED", ticketIssued: true });
    const no = await routes.complete(
      post({ challengeId: await open(), evidence: { testOutcome: "NOT_ELIGIBLE" } }),
    );
    assert.equal(no.headers.get("set-cookie"), null);
    restore();
  });
});

describe("A3.8 pedido de revisão", () => {
  it("só para inconclusivo ou não elegível; sem anexo; aparece no status", async () => {
    const { routes, restore } = setup();
    const from = "203.0.113.80";
    const open = async (outcome: string) => {
      const c = (await (await routes.challenge(post({ method: "test" }, from))).json()) as {
        challengeId: string;
      };
      await routes.complete(
        post({ challengeId: c.challengeId, evidence: { testOutcome: outcome } }, from),
      );
      return c.challengeId;
    };
    const inc = await open("INCONCLUSIVE");
    const r = await routes.review(post({ challengeId: inc }, from));
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { review: "pending" });
    const st = (await (await routes.status(post({ challengeId: inc }, from))).json()) as {
      review: string;
    };
    assert.equal(st.review, "pending");
    const ok = await open("VERIFIED");
    const recusa = await routes.review(post({ challengeId: ok }, from));
    assert.equal(recusa.status, 409);
    assert.equal(((await recusa.json()) as { code: string }).code, "REVIEW_NOT_ALLOWED");
    assert.equal((await routes.review(post({ challengeId: "y".repeat(43) }, from))).status, 404);
    restore();
  });
});
