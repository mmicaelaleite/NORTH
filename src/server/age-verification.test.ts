import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  AGE_TRANSITIONS,
  AgeVerificationError,
  canTransition,
  createAgeVerificationService,
  createTestAdapter,
  tokenHash,
  type AgeAdapter,
  type ChallengeRecord,
  type ChallengeStore,
} from "./age-verification";

/** Banco falso com a mesma regra das funções SQL (A3.2/A3.4). */
function memoryStore() {
  const rows = new Map<string, ChallengeRecord & { ticketHash: string | null; reason?: string }>();
  const store: ChallengeStore = {
    async create(hash, method, ttl) {
      const expiresAt = new Date(Date.now() + ttl * 1000);
      rows.set(hash, {
        status: "PENDING",
        method,
        expiresAt,
        ticketIssued: false,
        ticketHash: null,
      });
      return expiresAt;
    },
    async get(hash) {
      const r = rows.get(hash);
      return r
        ? {
            status: r.status,
            method: r.method,
            expiresAt: r.expiresAt,
            ticketIssued: r.ticketIssued,
            review: r.review,
          }
        : null;
    },
    async complete(hash, outcome, reason, ticketHash) {
      const r = rows.get(hash);
      if (!r) return "not_found";
      if (r.status !== "PENDING") return "not_pending";
      if (r.expiresAt.getTime() <= Date.now()) return "expired";
      Object.assign(r, { status: outcome, reason, ticketHash, ticketIssued: !!ticketHash });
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
    async issueTicket(hash, ticketHash) {
      const r = rows.get(hash);
      if (!r || r.status !== "VERIFIED" || r.ticketIssued) return false;
      Object.assign(r, { ticketHash, ticketIssued: true });
      return true;
    },
  };
  return { store, rows };
}

function setup(prod = false, extra: AgeAdapter[] = []) {
  const m = memoryStore();
  const service = createAgeVerificationService({
    adapters: [createTestAdapter(() => prod), ...extra],
    store: m.store,
    challengeTtlSeconds: 900,
    ticketTtlSeconds: 600,
  });
  return { service, ...m };
}

describe("A3.1 máquina dos 7 estados", () => {
  it("as transições são as mesmas do documento ESTADOS-DA-CONTA.md (e do banco)", () => {
    const md = readFileSync(
      new URL("../../docs/hermes-acesso/ESTADOS-DA-CONTA.md", import.meta.url),
      "utf8",
    );
    const bloco = md.split("| De | Para |")[2] ?? "";
    const doc = bloco
      .split("\n")
      .filter((l) => /^\| [A-Z_]+ \| [A-Z_]+ \|$/.test(l.trim()))
      .map((l) =>
        l
          .split("|")
          .slice(1, 3)
          .map((x) => x.trim())
          .join("->"),
      )
      .sort();
    const code = Object.entries(AGE_TRANSITIONS)
      .flatMap(([from, tos]) => tos.map((to) => `${from}->${to}`))
      .sort();
    assert.equal(doc.length, 12);
    assert.deepEqual(code, doc);
  });

  it("transição proibida é recusada", () => {
    assert.equal(canTransition("NOT_STARTED", "REVOKED"), false);
    assert.equal(canTransition("NOT_ELIGIBLE", "VERIFIED"), false);
    assert.equal(canTransition("PENDING", "VERIFIED"), true);
  });
});

describe("A3.1 AgeVerificationService com o adaptador de teste", () => {
  it("o identificador do desafio é aleatório e no banco fica só o hash", async () => {
    const { service, rows } = setup();
    const a = await service.start("test");
    const b = await service.start("test");
    assert.notEqual(a.challengeId, b.challengeId);
    assert.match(a.challengeId, /^[A-Za-z0-9_-]{43}$/);
    assert.ok(rows.has(tokenHash(a.challengeId)));
    assert.ok(![...rows.keys()].includes(a.challengeId));
  });

  it("VERIFIED emite ticket (só o hash vai ao banco); NOT_ELIGIBLE e INCONCLUSIVE não", async () => {
    const { service, rows } = setup();
    const v = await service.start("test");
    const ok = await service.complete(v.challengeId, { testOutcome: "VERIFIED" });
    assert.equal(ok.status, "VERIFIED");
    assert.match(ok.ticket ?? "", /^[A-Za-z0-9_-]{43}$/);
    assert.equal(rows.get(tokenHash(v.challengeId))?.ticketHash, tokenHash(ok.ticket!));
    for (const outcome of ["NOT_ELIGIBLE", "INCONCLUSIVE"] as const) {
      const c = await service.start("test");
      const r = await service.complete(c.challengeId, { testOutcome: outcome });
      assert.equal(r.status, outcome);
      assert.equal(r.ticket, undefined);
    }
  });

  it("desafio só é concluído uma vez (proteção contra repetição)", async () => {
    const { service } = setup();
    const c = await service.start("test");
    await service.complete(c.challengeId, { testOutcome: "VERIFIED" });
    await assert.rejects(
      service.complete(c.challengeId, { testOutcome: "VERIFIED" }),
      (e: unknown) => e instanceof AgeVerificationError && e.code === "CHALLENGE_NOT_PENDING",
    );
  });

  it("desafio vencido não conclui e aparece como EXPIRED", async () => {
    const { service, rows } = setup();
    const c = await service.start("test");
    rows.get(tokenHash(c.challengeId))!.expiresAt = new Date(Date.now() - 1000);
    await assert.rejects(
      service.complete(c.challengeId, { testOutcome: "VERIFIED" }),
      (e: unknown) => e instanceof AgeVerificationError && e.code === "CHALLENGE_EXPIRED",
    );
    assert.equal((await service.status(c.challengeId)).status, "EXPIRED");
  });

  it("identificador inexistente ou fora do formato: não encontrado", async () => {
    const { service } = setup();
    for (const id of ["x".repeat(43), "curto", 42, null]) {
      await assert.rejects(
        service.status(id),
        (e: unknown) => e instanceof AgeVerificationError && e.code === "CHALLENGE_NOT_FOUND",
      );
    }
  });

  it("evidência inválida vira INCONCLUSIVE; falha do método também (sem quebrar)", async () => {
    const quebra: AgeAdapter = {
      method: "quebra",
      available: () => true,
      verify: async () => {
        throw new Error("falha técnica");
      },
    };
    const { service } = setup(false, [quebra]);
    const a = await service.start("test");
    assert.equal((await service.complete(a.challengeId, { nada: 1 })).status, "INCONCLUSIVE");
    const b = await service.start("quebra");
    assert.equal((await service.complete(b.challengeId, {})).status, "INCONCLUSIVE");
  });

  it("aprovado depois (revisão): o status entrega o ticket uma única vez", async () => {
    const { service, rows } = setup();
    const c = await service.start("test");
    await service.complete(c.challengeId, { testOutcome: "INCONCLUSIVE" });
    Object.assign(rows.get(tokenHash(c.challengeId))!, { status: "VERIFIED" });
    const first = await service.status(c.challengeId);
    assert.ok(first.ticket);
    const second = await service.status(c.challengeId);
    assert.equal(second.ticket, undefined);
  });
});

describe("A3.1 adaptador de teste recusado em produção", () => {
  it("em produção o método de teste não aparece e não abre desafio", async () => {
    const { service } = setup(true);
    assert.deepEqual(service.methods(), []);
    await assert.rejects(
      service.start("test"),
      (e: unknown) => e instanceof AgeVerificationError && e.code === "METHOD_UNAVAILABLE",
    );
  });

  it("mesmo chamado direto, o adaptador recusa em produção", async () => {
    await assert.rejects(
      createTestAdapter(() => true).verify({ testOutcome: "VERIFIED" }),
      /produção/,
    );
  });

  it("fora de produção ele aparece", () => {
    assert.deepEqual(setup(false).service.methods(), ["test"]);
  });
});

describe("A3.8 revisão no serviço", () => {
  it("pede revisão de inconclusivo e não elegível; recusa para os outros", async () => {
    const { service } = setup();
    for (const outcome of ["INCONCLUSIVE", "NOT_ELIGIBLE"] as const) {
      const c = await service.start("test");
      await service.complete(c.challengeId, { testOutcome: outcome });
      assert.deepEqual(await service.requestReview(c.challengeId), { review: "pending" });
      assert.equal((await service.status(c.challengeId)).review, "pending");
    }
    const v = await service.start("test");
    await service.complete(v.challengeId, { testOutcome: "VERIFIED" });
    await assert.rejects(
      service.requestReview(v.challengeId),
      (e: unknown) => e instanceof AgeVerificationError && e.code === "REVIEW_NOT_ALLOWED",
    );
  });
});
