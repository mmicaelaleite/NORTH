// Testes de aceite da migration 0004_f0_fundacao (F0.7) contra o Postgres LOCAL.
// Uso (de dentro do container do agente):
//   E2E_DB_HOST=host.docker.internal node --test tests/db/f0-fundacao.test.mjs
// No Windows: node --test tests/db/f0-fundacao.test.mjs
// Lê MIGRATION_DATABASE_URL e DATABASE_URL do .env; nunca imprime senha.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import pg from "pg";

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
  return u.href;
};

const admin = new pg.Client({ connectionString: withHost(fileEnv.MIGRATION_DATABASE_URL) });
const app = new pg.Client({ connectionString: withHost(fileEnv.DATABASE_URL) });
await admin.connect();
await app.connect();
after(async () => {
  await admin.end();
  await app.end();
});

const one = async (client, sql, params) => (await client.query(sql, params)).rows[0];

test("migration 0004 registrada", async () => {
  const r = await one(
    admin,
    "select count(*)::int n from north_meta.schema_migrations where version = '0004_f0_fundacao.sql'",
  );
  assert.equal(r.n, 1);
});

test("extensões pg_cron e pg_partman instaladas", async () => {
  const { rows } = await admin.query(
    "select extname, n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where extname in ('pg_cron','pg_partman') order by 1",
  );
  assert.deepEqual(
    rows.map((r) => r.extname),
    ["pg_cron", "pg_partman"],
  );
  assert.equal(rows.find((r) => r.extname === "pg_partman").nspname, "partman");
});

test("uuid_generate_v7(): 10.000 valores únicos, versão 7, variante RFC, em ordem crescente de tempo", async () => {
  // Gerados em sequência (ordinality = ordem de geração), como o papel do app.
  // (função volátil na lista de seleção = uma chamada por linha, na ordem de i)
  const { rows } = await app.query(`
    select i, public.uuid_generate_v7()::text as u
    from generate_series(1, 10000) as i
    order by i`);
  assert.equal(rows.length, 10000);
  assert.equal(new Set(rows.map((r) => r.u)).size, 10000, "valores repetidos");
  let prevMs = -1n;
  let prevTs = -1n;
  let crescentes = 0;
  for (let k = 0; k < rows.length; k++) {
    const hex = rows[k].u.replaceAll("-", "");
    assert.equal(hex[12], "7", `versão != 7 em ${k}`);
    assert.ok("89ab".includes(hex[16]), `variante inválida em ${k}`);
    const ms = BigInt("0x" + hex.slice(0, 12));
    const sub = BigInt("0x" + hex.slice(13, 16)); // fração de ms (12 bits)
    const ts = (ms << 12n) | sub;
    assert.ok(ms >= prevMs, `tempo em ms decresceu na posição ${k}`);
    assert.ok(ts >= prevTs, `tempo (ms + fração) decresceu na posição ${k}`);
    if (k > 0 && rows[k].u > rows[k - 1].u) crescentes++;
    prevMs = ms;
    prevTs = ts;
  }
  // O timestamp embutido bate com o relógio do banco (±5 min).
  const lastMs = Number(BigInt("0x" + rows.at(-1).u.replaceAll("-", "").slice(0, 12)));
  const now = Number((await one(app, "select (extract(epoch from clock_timestamp()) * 1000)::bigint ms")).ms);
  assert.ok(Math.abs(now - lastMs) < 300_000, "timestamp fora do relógio do banco");
  // Ordenar pelo próprio uuid preserva a ordem de tempo (é o que importa para índices).
  const ordenados = await app.query(`
    with g as (select public.uuid_generate_v7() u from generate_series(1, 10000))
    select bool_and(ts >= lag_ts or lag_ts is null) ok from (
      select ('x' || substr(replace(u::text,'-',''),1,12))::bit(48)::bigint ts,
             lag(('x' || substr(replace(u::text,'-',''),1,12))::bit(48)::bigint) over (order by u) lag_ts
      from g) t`);
  assert.equal(ordenados.rows[0].ok, true);
  console.log(`# uuid v7: pares consecutivos estritamente crescentes na ordem de geração: ${crescentes}/9999`);
});

test("FTS public.north_pt ignora acentos: 'Ação' = 'acao'", async () => {
  const r = await one(
    app,
    "select to_tsvector('public.north_pt','Ação') = to_tsvector('public.north_pt','acao') igual, to_tsvector('public.north_pt','Ação')::text v, to_tsquery('public.north_pt','coracao') @@ to_tsvector('public.north_pt','Meu coração está apertado') bate",
  );
  assert.equal(r.igual, true, `vetor: ${r.v}`);
  assert.equal(r.bate, true);
});

test("north_unaccent(): imutável e utilizável em coluna gerada", async () => {
  const r = await one(
    app,
    "select public.north_unaccent('Ação, Coração, São Paulo') s, p.provolatile v from pg_proc p where p.oid = 'public.north_unaccent(text)'::regprocedure",
  );
  assert.equal(r.s, "Acao, Coracao, Sao Paulo");
  assert.equal(r.v, "i");
  await admin.query("begin");
  try {
    await admin.query(
      "create temp table t_gen (txt text, n text generated always as (public.north_unaccent(txt)) stored)",
    );
    await admin.query("insert into t_gen(txt) values ('Ação')");
    assert.equal((await one(admin, "select n from t_gen")).n, "Acao");
  } finally {
    await admin.query("rollback");
  }
});

test("north_uid() devolve app.user_id (D13) e é nulo sem contexto", async () => {
  const id = "0190a3c2-0000-7000-8000-000000000001";
  await app.query("begin");
  try {
    assert.equal((await one(app, "select public.north_uid() u")).u, null);
    await app.query("select set_config('app.user_id', $1, true)", [id]);
    assert.equal((await one(app, "select public.north_uid() u")).u, id);
    assert.equal((await one(app, "select public.north_uid() = public.north_current_user_id() ok")).ok, true);
  } finally {
    await app.query("rollback");
  }
  const def = await one(
    admin,
    "select prosecdef, provolatile from pg_proc where oid = 'public.north_uid()'::regprocedure",
  );
  assert.equal(def.prosecdef, false, "north_uid deve ser security invoker");
  assert.equal(def.provolatile, "s");
});

test("enums com os valores do plano", async () => {
  const esperado = {
    north_lifecycle: ["ACTIVE", "NEEDS_REVIEW", "SUPERSEDED", "ARCHIVED"],
    north_sensitivity: ["normal", "personal", "sensitive"],
    north_channel: ["text", "voice_browser", "voice_live"],
    north_volatility: ["EPHEMERAL", "SHORT_TERM", "MEDIUM_TERM", "LONG_TERM", "PERMANENT"],
    north_source_authority: [
      "PRIMARY_DOCUMENT",
      "DIRECT_STATEMENT",
      "INFERENCE_HYPOTHESIS",
      "AI_ASSUMPTION",
    ],
  };
  for (const [tipo, valores] of Object.entries(esperado)) {
    const r = await one(app, `select enum_range(null::public.${tipo})::text[] v`);
    assert.deepEqual(r.v, valores, tipo);
  }
});

test("pg_cron: um agendamento de teste funciona e é removido", async () => {
  const nome = `north_f0_7_teste_${process.pid}`;
  const id = (
    await one(admin, "select cron.schedule($1, '0 6 * * *', 'select 1') id", [nome])
  ).id;
  try {
    const job = await one(admin, "select schedule, command, database, active from cron.job where jobid = $1", [id]);
    assert.equal(job.schedule, "0 6 * * *");
    assert.equal(job.command, "select 1");
    assert.equal(job.database, "north");
    assert.equal(job.active, true);
  } finally {
    assert.equal((await one(admin, "select cron.unschedule($1) ok", [nome])).ok, true);
  }
  assert.equal((await one(admin, "select count(*)::int n from cron.job where jobname = $1", [nome])).n, 0);
});

test("papéis do app e do worker não acessam o schema cron nem partman", async () => {
  for (const schema of ["cron", "partman"]) {
    const r = await one(admin, "select has_schema_privilege('north_app', $1, 'usage') a, has_schema_privilege('north_worker', $1, 'usage') w", [schema]);
    assert.equal(r.a, false, `north_app com usage em ${schema}`);
    assert.equal(r.w, false, `north_worker com usage em ${schema}`);
  }
});
