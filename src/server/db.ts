import pg from "pg";

/**
 * Conexão do servidor com o Postgres, como o papel restrito `north_app`
 * (não é dono das tabelas e NÃO ignora RLS).
 *
 * Regra de ouro: dado de usuário só é lido/gravado dentro de `withUser`, que abre uma transação
 * e define `app.user_id` — as políticas RLS liberam apenas as linhas desse usuário.
 * O userId vem SEMPRE da sessão validada no servidor, nunca do corpo da requisição.
 */
let pool: pg.Pool | undefined;

export function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = process.env["DATABASE_URL"];
    if (!connectionString) throw new Error("DATABASE_URL não configurada no servidor.");
    pool = new pg.Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000 });
    pool.on("error", (error) => console.error("[north-db] erro no pool:", error.message));
  }
  return pool;
}

export type Tx = pg.PoolClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Executa `fn` numa transação em nome do usuário (RLS ativo para `userId`). */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(userId)) throw new Error("userId inválido.");
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query("select set_config('app.user_id', $1, true)", [userId]);
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
