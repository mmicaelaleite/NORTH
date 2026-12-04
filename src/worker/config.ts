/**
 * Configuração do worker da North (`north-worker`), lida das variáveis de ambiente.
 *
 * - WORKER_DATABASE_URL  conexão como o papel `north_worker` (sem BYPASSRLS, não é dono de tabelas).
 * - WORKER_POLL_MS       intervalo do polling de segurança (padrão 15000; mín. 100, máx. 600000).
 *
 * Nunca devolve nem imprime a senha: erros citam só o nome da variável.
 */
export const WORKER_CHANNEL = "north_jobs";
export const DEFAULT_POLL_MS = 15_000;

export interface WorkerConfig {
  connectionString: string;
  pollMs: number;
  channel: string;
}

export class WorkerConfigError extends Error {}

export function readWorkerConfig(env: Record<string, string | undefined>): WorkerConfig {
  const connectionString = (env["WORKER_DATABASE_URL"] ?? "").trim();
  if (!connectionString) {
    throw new WorkerConfigError(
      "WORKER_DATABASE_URL não definida (conexão do papel north_worker; veja .env.example).",
    );
  }
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new WorkerConfigError("WORKER_DATABASE_URL inválida (esperado postgresql://...).");
  }
  if (!/^postgres(ql)?:$/.test(url.protocol)) {
    throw new WorkerConfigError("WORKER_DATABASE_URL precisa começar com postgresql://.");
  }

  const rawPoll = (env["WORKER_POLL_MS"] ?? "").trim();
  let pollMs = DEFAULT_POLL_MS;
  if (rawPoll) {
    pollMs = Number(rawPoll);
    if (!Number.isInteger(pollMs) || pollMs < 100 || pollMs > 600_000) {
      throw new WorkerConfigError("WORKER_POLL_MS precisa ser um inteiro entre 100 e 600000.");
    }
  }
  return { connectionString, pollMs, channel: WORKER_CHANNEL };
}
