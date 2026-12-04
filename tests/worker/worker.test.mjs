// Testes de integração do north-worker (F0.6) contra o Postgres LOCAL.
// Uso (de dentro do container do agente):
//   E2E_DB_HOST=host.docker.internal node --import ./scripts/test-loader.mjs --test tests/worker/worker.test.mjs
// No Windows: node --import ./scripts/test-loader.mjs --test tests/worker/worker.test.mjs
// Lê MIGRATION_DATABASE_URL, DATABASE_URL e NORTH_WORKER_DB_PASSWORD do .env; nunca imprime senha.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import pg from "pg";
import { startWorker } from "../../src/worker/main.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fileEnv = Object.fromEntries(
  readFileSync(join(ROOT, ".env"), "utf8")
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]),
);
const withHost = (raw) => {
  const u = new URL(raw);
  if (process.env.E2E_DB_HOST) u.hostname = process.env.E2E_DB_HOST;
  return u;
};
const ADMIN_URL = withHost(fileEnv.MIGRATION_DATABASE_URL).href;
const workerUrl = withHost(fileEnv.DATABASE_URL);
workerUrl.username = "north_worker";
workerUrl.password = fileEnv.NORTH_WORKER_DB_PASSWORD;
const WORKER_URL = workerUrl.href;
// A senha do admin local é "postgres" (igual ao nome do papel, que aparece no log); só entra se for outra.
const SECRETS = [fileEnv.NORTH_WORKER_DB_PASSWORD, new URL(ADMIN_URL).password].filter(
  (s) => s && s.length >= 6 && s !== "postgres",
);

const admin = new pg.Client({ connectionString: ADMIN_URL });
await admin.connect();
after(() => admin.end());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms).unref());
async function waitFor(fn, ms = 15_000, step = 100) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn()) return true;
    await sleep(step);
  }
  return false;
}
// Conexões "north-worker" que já existiam antes do teste (ex.: o container north-worker no ar)
// ficam de fora das contagens e nunca são derrubadas pelo teste.
const PREEXISTING = (
  await admin.query("select coalesce(array_agg(pid), '{}') pids from pg_stat_activity where application_name = 'north-worker'")
).rows[0].pids;
const workerConns = async () =>
  (
    await admin.query(
      "select count(*)::int n from pg_stat_activity where usename = 'north_worker' and application_name = 'north-worker' and not (pid = any($1::int[]))",
      [PREEXISTING],
    )
  ).rows[0].n;

/** Sobe o worker como processo separado, exatamente como o container faz. */
function spawnWorker(env) {
  const child = spawn(
    process.execPath,
    ["--import", "./scripts/test-loader.mjs", "src/worker/main.ts"],
    { cwd: ROOT, env: { PATH: process.env.PATH, ...env }, stdio: ["ignore", "pipe", "pipe"] },
  );
  const proc = { child, out: "", code: undefined };
  child.stdout.on("data", (d) => (proc.out += d));
  child.stderr.on("data", (d) => (proc.out += d));
  proc.exited = new Promise((res) =>
    child.on("exit", (code, signal) => {
      proc.code = code;
      res({ code, signal });
    }),
  );
  return proc;
}

test("processo: sobe como north_worker, registra 'pronto', recebe NOTIFY e encerra limpo com SIGTERM", async () => {
  assert.equal(await workerConns(), 0, "não deveria haver worker conectado antes do teste");
  const w = spawnWorker({ WORKER_DATABASE_URL: WORKER_URL, WORKER_POLL_MS: "500" });
  try {
    assert.ok(await waitFor(() => w.out.includes("pronto")), `não ficou pronto:\n${w.out}`);
    assert.match(w.out, /pronto papel=north_worker canal=north_jobs polling_ms=500/);
    assert.equal(await workerConns(), 1);
    const listening = (
      await admin.query(
        "select count(*)::int n from pg_stat_activity where application_name = 'north-worker' and query ilike 'listen north_jobs%' and not (pid = any($1::int[]))",
        [PREEXISTING],
      )
    ).rows[0].n;
    assert.equal(listening, 1, "a última instrução da conexão do worker deve ser o LISTEN");

    await admin.query("notify north_jobs, 'teste'");
    assert.ok(await waitFor(() => w.out.includes("sinal recebido canal=north_jobs")), w.out);
    assert.ok(!w.out.includes("teste"), "o conteúdo do NOTIFY não vai para o log");

    w.child.kill("SIGTERM");
    const { code } = await Promise.race([w.exited, sleep(12_000).then(() => ({ code: "timeout" }))]);
    assert.equal(code, 0, `saída inesperada:\n${w.out}`);
    assert.match(w.out, /sinal de parada sinal=SIGTERM[\s\S]*encerrando[\s\S]*encerrado/);
    assert.ok(await waitFor(async () => (await workerConns()) === 0, 5_000), "conexão não foi fechada");
    for (const s of SECRETS) assert.ok(!w.out.includes(s), "o log não pode conter senha");
  } finally {
    if (w.code === undefined) w.child.kill("SIGKILL");
  }
});

test("processo: sem WORKER_DATABASE_URL sai com erro claro (exit 1)", async () => {
  const w = spawnWorker({});
  const { code } = await w.exited;
  assert.equal(code, 1);
  assert.match(w.out, /WORKER_DATABASE_URL não definida/);
});

test("processo: recusa rodar como superusuário (o RLS precisa valer)", async () => {
  const w = spawnWorker({ WORKER_DATABASE_URL: ADMIN_URL, WORKER_POLL_MS: "500" });
  const { code } = await Promise.race([w.exited, sleep(12_000).then(() => ({ code: "timeout" }))]);
  if (w.code === undefined) w.child.kill("SIGKILL");
  assert.equal(code, 1, w.out);
  assert.match(w.out, /recusado .*superusuário nem com BYPASSRLS/);
  assert.ok(!w.out.includes("pronto"));
  for (const s of SECRETS) assert.ok(!w.out.includes(s), "o log não pode conter senha");
});

test("processo: com o banco recusando a conexão (ex.: migrations ainda não aplicadas), espera, tenta de novo e para limpo", async () => {
  const bad = new URL(WORKER_URL);
  bad.password = "SENHA_ERRADA_DE_TESTE";
  const w = spawnWorker({ WORKER_DATABASE_URL: bad.href, WORKER_POLL_MS: "500" });
  try {
    assert.ok(
      await waitFor(() => (w.out.match(/conexão indisponível; nova tentativa motivo=28P01/g) ?? []).length >= 2, 10_000),
      w.out,
    );
    assert.ok(!w.out.includes("pronto"));
    assert.equal(w.code, undefined, "não pode sair sozinho: o banco pode estar só subindo");
    w.child.kill("SIGTERM");
    const { code } = await Promise.race([w.exited, sleep(12_000).then(() => ({ code: "timeout" }))]);
    assert.equal(code, 0, w.out);
    assert.ok(!w.out.includes("SENHA_ERRADA_DE_TESTE"));
  } finally {
    if (w.code === undefined) w.child.kill("SIGKILL");
  }
});

test("API: polling de segurança, trabalho serializado e reconexão quando o banco derruba a conexão", async () => {
  const events = [];
  const wakes = [];
  let concurrent = 0;
  let maxConcurrent = 0;
  const w = startWorker({
    connectionString: WORKER_URL,
    channel: "north_jobs",
    pollMs: 150,
    reconnectMs: 200,
    log: (event) => events.push(event),
    onWake: async (reason) => {
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      wakes.push(reason);
      await sleep(50);
      concurrent--;
    },
  });
  try {
    assert.ok(await waitFor(() => events.includes("pronto")));
    assert.ok(await waitFor(() => wakes.filter((r) => r === "poll").length >= 3, 5_000), "polling");
    assert.equal(maxConcurrent, 1, "onWake nunca roda em paralelo consigo mesmo");

    await admin.query(
      "select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'north-worker' and not (pid = any($1::int[]))",
      [PREEXISTING],
    );
    assert.ok(
      await waitFor(() => events.includes("conexão indisponível; nova tentativa"), 5_000),
      events.join(","),
    );
    assert.ok(
      await waitFor(() => events.filter((e) => e === "pronto").length >= 2, 10_000),
      `não reconectou: ${events.join(",")}`,
    );
  } finally {
    await w.stop();
  }
  await w.done;
  assert.equal(events.at(-1), "encerrado");
  assert.ok(await waitFor(async () => (await workerConns()) === 0, 5_000));
});
