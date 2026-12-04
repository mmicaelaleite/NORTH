import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_POLL_MS, WORKER_CHANNEL, WorkerConfigError, readWorkerConfig } from "./config";

const URL_OK = "postgresql://north_worker:SENHA_DE_TESTE@db:5432/north";

describe("worker config", () => {
  it("lê a conexão e usa o polling padrão no canal north_jobs", () => {
    const c = readWorkerConfig({ WORKER_DATABASE_URL: URL_OK });
    assert.equal(c.connectionString, URL_OK);
    assert.equal(c.pollMs, DEFAULT_POLL_MS);
    assert.equal(c.channel, WORKER_CHANNEL);
    assert.equal(WORKER_CHANNEL, "north_jobs");
  });

  it("aceita WORKER_POLL_MS válido e recusa valores fora da faixa", () => {
    assert.equal(readWorkerConfig({ WORKER_DATABASE_URL: URL_OK, WORKER_POLL_MS: "500" }).pollMs, 500);
    for (const bad of ["0", "99", "abc", "1.5", "600001"]) {
      assert.throws(
        () => readWorkerConfig({ WORKER_DATABASE_URL: URL_OK, WORKER_POLL_MS: bad }),
        WorkerConfigError,
      );
    }
  });

  it("exige a conexão e nunca cita a senha no erro", () => {
    assert.throws(() => readWorkerConfig({}), /WORKER_DATABASE_URL não definida/);
    for (const bad of ["nao-e-url", "mysql://north_worker:SENHA_DE_TESTE@db/north"]) {
      try {
        readWorkerConfig({ WORKER_DATABASE_URL: bad });
        assert.fail("deveria recusar");
      } catch (error) {
        assert.ok(error instanceof WorkerConfigError);
        assert.ok(!String((error as Error).message).includes("SENHA_DE_TESTE"));
      }
    }
  });
});
