import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createDeviceGuard, readLimit, type DeviceStore } from "./device-guard";

/** Banco falso com a mesma regra das funções SQL (contador por chave, bloqueio no limite). */
function fakeStore() {
  const rows = new Map<string, { failures: number; until: Date | null }>();
  const store: DeviceStore = {
    blockedUntil: async (keys) => {
      const until = keys
        .map((k) => rows.get(k)?.until)
        .filter((d): d is Date => !!d && d.getTime() > Date.now());
      return until.length ? until[0] : null;
    },
    failed: async (cookieKey, ipKey, cookieLimit, ipLimit) => {
      let left: number | null = null;
      let blockedUntil: Date | null = null;
      for (const [key, limit] of [
        [cookieKey, cookieLimit],
        [ipKey, ipLimit],
      ] as const) {
        if (!key) continue;
        const row = rows.get(key) ?? { failures: 0, until: null };
        row.failures += 1;
        if (row.failures >= limit) {
          row.failures = 0;
          row.until = new Date(Date.now() + 32 * 3600e3);
          blockedUntil = row.until;
          left ??= 0;
        }
        left ??= limit - row.failures;
        rows.set(key, row);
      }
      return { attemptsLeft: left ?? 0, blockedUntil };
    },
    succeeded: async (keys) => {
      for (const k of keys) {
        const row = rows.get(k);
        if (row) row.failures = 0;
      }
    },
  };
  return { store, rows };
}

const ok = async () => new Response(JSON.stringify({ token: "x" }), { status: 200 });
const wrong = async () =>
  new Response(JSON.stringify({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid" }), {
    status: 401,
    headers: { "content-type": "application/json" },
  });
const suspended = async () =>
  new Response(JSON.stringify({ code: "ACCOUNT_SUSPENDED" }), { status: 403 });

function setup(ip: string | null = "203.0.113.7") {
  const f = fakeStore();
  let n = 0;
  const guard = createDeviceGuard({
    store: f.store,
    secret: "segredo-de-teste",
    getIp: () => ip,
    cookieLimit: 10,
    ipLimit: 30,
    secureCookie: false,
    newDeviceId: () => `aparelho-de-teste-${String(++n).padStart(20, "0")}`,
  });
  return { guard, ...f };
}
const req = (cookie?: string) =>
  new Request("http://north.test/api/auth/sign-in/email", {
    method: "POST",
    headers: cookie ? { cookie } : {},
  });
const deviceCookie = (res: Response) =>
  /north_device=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];

describe("A2.13 limite por aparelho", () => {
  it("primeira tentativa cria o cookie do aparelho (httpOnly, só em /api/auth)", async () => {
    const { guard } = setup();
    const res = await guard(req(), ok);
    const sc = res.headers.get("set-cookie") ?? "";
    assert.match(sc, /north_device=/);
    assert.match(sc, /HttpOnly/);
    assert.match(sc, /Path=\/api\/auth/);
  });

  it("guarda só HMAC das chaves (nunca o cookie nem o IP)", async () => {
    const { guard, rows } = setup("203.0.113.9");
    await guard(req(), wrong);
    for (const key of rows.keys()) {
      assert.match(key, /^[0-9a-f]{64}$/);
      assert.ok(!key.includes("203.0.113.9"));
    }
  });

  it("avisa quantas tentativas restam quando faltam 5 ou menos", async () => {
    const { guard } = setup();
    const first = await guard(req(), wrong);
    const id = deviceCookie(first);
    assert.equal(((await first.json()) as { attemptsLeft?: number }).attemptsLeft, undefined);
    let last: Response = first;
    for (let i = 2; i <= 5; i++) last = await guard(req(`north_device=${id}`), wrong);
    const body = (await last.json()) as { attemptsLeft?: number; code: string };
    assert.equal(body.code, "INVALID_EMAIL_OR_PASSWORD");
    assert.equal(body.attemptsLeft, 5);
  });

  it("10 falhas seguidas bloqueiam o aparelho, inclusive com a senha certa", async () => {
    const { guard } = setup();
    const id = deviceCookie(await guard(req(), wrong));
    let res: Response = new Response();
    for (let i = 2; i <= 10; i++) res = await guard(req(`north_device=${id}`), wrong);
    assert.equal(res.status, 429);
    const body = (await res.json()) as { code: string; blockedUntil: string; message: string };
    assert.equal(body.code, "DEVICE_BLOCKED");
    assert.ok(new Date(body.blockedUntil).getTime() > Date.now());
    const comSenhaCerta = await guard(req(`north_device=${id}`), ok);
    assert.equal(comSenhaCerta.status, 429);
  });

  it("um acerto zera as falhas seguidas", async () => {
    const { guard } = setup();
    const id = deviceCookie(await guard(req(), wrong));
    for (let i = 0; i < 8; i++) await guard(req(`north_device=${id}`), wrong);
    await guard(req(`north_device=${id}`), ok);
    const res = await guard(req(`north_device=${id}`), wrong);
    assert.equal(res.status, 401);
    assert.equal(((await res.json()) as { attemptsLeft?: number }).attemptsLeft, undefined);
  });

  it("senha certa de conta pausada (403) também zera; outras respostas não contam", async () => {
    const { guard, rows } = setup();
    const id = deviceCookie(await guard(req(), wrong));
    await guard(req(`north_device=${id}`), suspended);
    assert.ok([...rows.values()].every((r) => r.failures === 0));
    await guard(req(`north_device=${id}`), async () => new Response("{}", { status: 429 }));
    assert.ok([...rows.values()].every((r) => r.failures === 0));
  });

  it("sem cookie (robô que apaga cookies): conta pelo IP, com limite maior", async () => {
    const { guard } = setup("203.0.113.50");
    let res: Response = new Response();
    for (let i = 1; i <= 29; i++) res = await guard(req(), wrong);
    assert.equal(res.status, 401);
    res = await guard(req(), wrong);
    assert.equal(res.status, 429);
  });

  it("cookie inválido é trocado por um novo", async () => {
    const { guard } = setup();
    const res = await guard(req("north_device=../../etc"), ok);
    assert.match(deviceCookie(res) ?? "", /^aparelho-de-teste-/);
  });

  it("limites configuráveis só aceitam inteiros razoáveis", () => {
    assert.equal(readLimit("15", 10), 15);
    for (const raw of [undefined, "", "0", "-1", "abc", "2.5", "100000"])
      assert.equal(readLimit(raw, 10), 10);
  });
});
