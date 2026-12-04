/**
 * north-worker — processo de segundo plano da North (esqueleto da F0.6).
 *
 * - Conecta como o papel `north_worker` (WORKER_DATABASE_URL) e RECUSA rodar como superusuário
 *   ou com BYPASSRLS (o isolamento por usuário depende do RLS).
 * - Escuta `LISTEN north_jobs` e faz um polling de segurança (WORKER_POLL_MS), porque NOTIFY
 *   se perde se o worker estiver desconectado.
 * - Reconecta sozinho se o banco cair (ex.: banco ainda subindo, migrations ainda não aplicadas).
 * - Encerra limpo com SIGTERM/SIGINT: termina o trabalho em andamento, faz UNLISTEN e fecha a conexão.
 *
 * A fila `north_jobs` e o processamento de jobs chegam na F3 (F3.2/F3.4); por enquanto `onWake`
 * não faz nada. Cada job rodará numa transação com `app.user_id` = dono do job (mesmo padrão de
 * `withUser`). Logs só levam eventos e IDs, nunca conteúdo de usuário nem segredos.
 *
 * Execução: node --import ./scripts/test-loader.mjs src/worker/main.ts
 */
import pg from "pg";
import { pathToFileURL } from "node:url";
import { WorkerConfigError, readWorkerConfig } from "./config";
import type { WorkerConfig } from "./config";

export type WakeReason = "start" | "notify" | "poll";
export type WorkerLog = (event: string, fields?: Record<string, string | number | boolean>) => void;

export interface WorkerOptions extends WorkerConfig {
  log?: WorkerLog;
  /** Chamado quando há sinal de trabalho. Nunca roda em paralelo consigo mesmo. */
  onWake?: (reason: WakeReason) => Promise<void>;
  /** Espera inicial antes de reconectar (dobra a cada falha, até 30 s). */
  reconnectMs?: number;
}

export interface RunningWorker {
  stop(): Promise<void>;
  /** Resolve quando o worker para; rejeita em erro fatal (ex.: papel inseguro). */
  done: Promise<void>;
}

export class UnsafeRoleError extends Error {}

export const defaultLog: WorkerLog = (event, fields = {}) => {
  const extra = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
  console.log(`${new Date().toISOString()} [north-worker] ${event}${extra ? " " + extra : ""}`);
};

const MAX_RECONNECT_MS = 30_000;

export function startWorker(options: WorkerOptions): RunningWorker {
  const log = options.log ?? defaultLog;
  const onWake = options.onWake ?? (async () => {});
  const baseReconnect = options.reconnectMs ?? 1_000;
  const channel = options.channel;
  if (!/^[a-z_][a-z0-9_]*$/.test(channel)) throw new Error("canal inválido");

  let stopping = false;
  let client: pg.Client | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectDelay = baseReconnect;
  let running: Promise<void> | null = null;
  let pending = false;
  let resolveDone!: () => void;
  let rejectDone!: (error: unknown) => void;
  const done = new Promise<void>((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  /** Serializa as chamadas de onWake: se chegar sinal durante o trabalho, roda mais uma vez depois. */
  function wake(reason: WakeReason): void {
    if (stopping) return;
    if (running) {
      pending = true;
      return;
    }
    running = (async () => {
      let next: WakeReason | null = reason;
      while (next && !stopping) {
        pending = false;
        try {
          await onWake(next);
        } catch (error) {
          log("erro no processamento", { reason: next, error: errorName(error) });
        }
        next = pending ? "notify" : null;
      }
    })().finally(() => {
      running = null;
    });
  }

  function clearTimers(): void {
    if (pollTimer) clearInterval(pollTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    pollTimer = null;
    reconnectTimer = null;
  }

  function scheduleReconnect(why: string): void {
    if (stopping || reconnectTimer) return;
    clearTimers();
    const old = client;
    client = null;
    old?.removeAllListeners();
    old?.on("error", () => {}); // evita erro não tratado do cliente antigo
    old?.end().catch(() => {});
    log("conexão indisponível; nova tentativa", { motivo: why, em_ms: reconnectDelay });
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connect();
    }, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_MS);
  }

  async function connect(): Promise<void> {
    if (stopping) return;
    const c = new pg.Client({
      connectionString: options.connectionString,
      application_name: "north-worker",
    });
    c.on("error", (error) => scheduleReconnect(errorName(error)));
    c.on("end", () => {
      if (!stopping && client === c) scheduleReconnect("conexão encerrada pelo servidor");
    });
    try {
      await c.connect();
      const role = (
        await c.query<{ role: string; rolsuper: boolean; rolbypassrls: boolean }>(
          "select current_user as role, r.rolsuper, r.rolbypassrls from pg_roles r where r.rolname = current_user",
        )
      ).rows[0];
      if (!role || role.rolsuper || role.rolbypassrls) {
        await c.end().catch(() => {});
        throw new UnsafeRoleError(
          `papel "${role?.role ?? "?"}" recusado: o worker não pode rodar como superusuário nem com BYPASSRLS.`,
        );
      }
      await c.query(`listen ${channel}`);
      if (stopping) {
        await c.end().catch(() => {});
        return;
      }
      client = c;
      reconnectDelay = baseReconnect;
      c.on("notification", (msg) => {
        if (msg.channel === channel) {
          log("sinal recebido", { canal: channel });
          wake("notify");
        }
      });
      pollTimer = setInterval(() => wake("poll"), options.pollMs);
      log("pronto", { papel: role.role, canal: channel, polling_ms: options.pollMs });
      wake("start"); // pega o que chegou enquanto estava fora
    } catch (error) {
      if (error instanceof UnsafeRoleError) {
        stopping = true;
        clearTimers();
        log("recusado", { motivo: error.message });
        rejectDone(error);
        return;
      }
      client = c;
      scheduleReconnect(errorName(error));
    }
  }

  async function stop(): Promise<void> {
    if (stopping) return done.catch(() => {});
    stopping = true;
    log("encerrando");
    clearTimers();
    if (running) await running;
    const c = client;
    client = null;
    if (c) {
      c.removeAllListeners("end");
      await c.query(`unlisten ${channel}`).catch(() => {});
      await c.end().catch(() => {});
    }
    log("encerrado");
    resolveDone();
  }

  void connect();
  return { stop, done };
}

/** Só o tipo/código do erro, nunca a mensagem completa (pode conter dados da conexão). */
function errorName(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; name?: unknown };
    if (typeof e.code === "string") return e.code;
    if (typeof e.name === "string") return e.name;
  }
  return "erro";
}

async function main(): Promise<void> {
  let config: WorkerConfig;
  try {
    config = readWorkerConfig(process.env);
  } catch (error) {
    if (error instanceof WorkerConfigError) {
      console.error(`[north-worker] configuração inválida: ${error.message}`);
      process.exit(1);
    }
    throw error;
  }
  const worker = startWorker(config);
  let signals = 0;
  const shutdown = (signal: string) => {
    if (++signals > 1) return;
    defaultLog("sinal de parada", { sinal: signal });
    const timeout = setTimeout(() => {
      console.error("[north-worker] encerramento passou de 10 s; saindo à força.");
      process.exit(1);
    }, 10_000);
    timeout.unref();
    void worker.stop().then(() => process.exit(0));
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  worker.done.catch(() => process.exit(1));
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  void main();
}
