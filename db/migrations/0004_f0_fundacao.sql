-- 0004 — Fundação da memória (F0.7): extensões de agendamento/partição, identidade desacoplada
-- do login (D13/DEC-001), UUIDv7, busca textual em português sem acento e tipos comuns.
--
-- Nada aqui cria tabela de usuário. As próximas migrations usam:
--   * public.north_uid()          em TODA política RLS nova (único ponto a mudar se o login mudar);
--   * public.uuid_generate_v7()   como default de toda chave primária nova (ordenável no tempo);
--   * public.north_pt             como configuração de texto (tsvector) em português sem acento;
--   * os enums north_*            para ciclo de vida, sensibilidade (LGPD), canal, volatilidade e autoridade.

-- ── Extensões ─────────────────────────────────────────────────────────────
-- pg_cron: precisa de shared_preload_libraries=pg_cron e cron.database_name=north (docker-compose.yml).
-- Os agendamentos rodam em UTC (03:00 America/Sao_Paulo = 06:00 UTC) e só ENFILEIRAM trabalho.
create extension if not exists pg_cron;
-- pg_partman 5.x: em schema próprio, como recomenda a documentação da extensão.
create schema if not exists partman;
create extension if not exists pg_partman schema partman;

comment on schema partman is
  'Extensão pg_partman (partições por tempo, ex.: auditoria F14). Só o administrador usa.';

-- Os papéis do app e do worker não usam cron nem partman diretamente.
revoke all on schema cron from north_app, north_worker;
revoke all on schema partman from north_app, north_worker;

-- ── Identidade desacoplada do login (D13 / DEC-001 / DEC-003) ─────────────
create or replace function public.north_uid()
returns uuid
language sql
stable
security invoker
as $$
  select public.north_current_user_id()
$$;
comment on function public.north_uid() is
  'Usuário da memória na transação atual. Hoje = north_current_user_id() (app.user_id definido por withUser a partir da sessão do Better Auth). ÚNICO ponto a mudar se o login mudar (D13). Toda política RLS nova usa esta função.';

-- ── UUIDv7 (RFC 9562) ─────────────────────────────────────────────────────
-- 48 bits: milissegundos desde 1970 (Unix) | 4 bits: versão 7 |
-- 12 bits: fração do milissegundo (resolução de ~0,25 µs, a partir dos µs do relógio; como no
--          uuidv7() nativo do Postgres 18) | 2 bits: variante RFC (10) | 62 bits: aleatórios.
-- A ordem dos valores segue a ordem do tempo; dentro do mesmo microssegundo, a parte aleatória decide.
create or replace function public.uuid_generate_v7()
returns uuid
language plpgsql
volatile
parallel safe
security invoker
set search_path = ''
as $$
declare
  us bigint := floor(extract(epoch from clock_timestamp()) * 1000000)::bigint;
  ms bigint := us / 1000;
  sub int := ((us % 1000) * 4096 / 1000)::int;
  b bytea := pg_catalog.uuid_send(pg_catalog.gen_random_uuid());
begin
  -- overlay/substring com sintaxe SQL padrão (já resolvem em pg_catalog; não aceitam qualificação).
  b := overlay(b placing substring(pg_catalog.int8send(ms) from 3 for 6) from 1 for 6);
  b := pg_catalog.set_byte(b, 6, 112 | (sub >> 8));              -- 0111 xxxx: versão 7 + 4 bits da fração
  b := pg_catalog.set_byte(b, 7, sub & 255);                     -- 8 bits restantes da fração
  b := pg_catalog.set_byte(b, 8, (pg_catalog.get_byte(b, 8) & 63) | 128); -- variante 10xx xxxx
  return pg_catalog.encode(b, 'hex')::uuid;
end;
$$;
comment on function public.uuid_generate_v7() is
  'UUID versão 7 (RFC 9562): 48 bits de tempo em ms + versão + 12 bits de fração do ms + variante + aleatório. Default das chaves primárias novas (A.4); ordenável no tempo.';

-- ── Texto em português sem acento ─────────────────────────────────────────
-- unaccent() é STABLE (depende do search_path); este wrapper fixa o dicionário e o schema,
-- e por isso pode ser IMMUTABLE e usado em colunas geradas e índices.
create or replace function public.north_unaccent(text)
returns text
language sql
immutable
strict
parallel safe
security invoker
as $$
  select public.unaccent('public.unaccent'::regdictionary, $1)
$$;
comment on function public.north_unaccent(text) is
  'unaccent imutável (dicionário public.unaccent fixo) para colunas geradas e índices de busca.';

create text search configuration public.north_pt (copy = pg_catalog.portuguese);
alter text search configuration public.north_pt
  alter mapping for hword, hword_part, word
  with public.unaccent, pg_catalog.portuguese_stem;
comment on text search configuration public.north_pt is
  'Português (stemming de pg_catalog.portuguese) sem acentos (unaccent). Busca lexical da memória (F4): ''Ação'' = ''acao''.';

-- ── Tipos comuns ──────────────────────────────────────────────────────────
create type public.north_lifecycle as enum ('ACTIVE', 'NEEDS_REVIEW', 'SUPERSEDED', 'ARCHIVED');
comment on type public.north_lifecycle is
  'Ciclo de vida de fatos, chunks, arestas e resumos (W1). "Esquecer" = mudar o status, nunca DELETE (exceto exclusão LGPD do titular).';

create type public.north_sensitivity as enum ('normal', 'personal', 'sensitive');
comment on type public.north_sensitivity is
  'Sensibilidade LGPD: normal | personal (dado pessoal) | sensitive (art. 11: saúde, vida sexual, religião, opinião política, origem racial/étnica, genético/biométrico, filiação sindical).';

create type public.north_channel as enum ('text', 'voice_browser', 'voice_live');
comment on type public.north_channel is
  'Canal da mensagem: texto, voz no navegador (DEC-004) ou voz em tempo real (reservado, FL.5b).';

create type public.north_volatility as enum ('EPHEMERAL', 'SHORT_TERM', 'MEDIUM_TERM', 'LONG_TERM', 'PERMANENT');
comment on type public.north_volatility is
  'Volatilidade de um fato: define prazos de revisão (F5.9).';

create type public.north_source_authority as enum ('PRIMARY_DOCUMENT', 'DIRECT_STATEMENT', 'INFERENCE_HYPOTHESIS', 'AI_ASSUMPTION');
comment on type public.north_source_authority is
  'Autoridade da fonte de um fato → confiança inicial (F5.4): documento primário > fala direta > hipótese inferida > suposição da IA.';

-- ── Permissões ────────────────────────────────────────────────────────────
grant execute on function public.north_uid() to north_app, north_worker;
grant execute on function public.uuid_generate_v7() to north_app, north_worker;
grant execute on function public.north_unaccent(text) to north_app, north_worker;
grant usage on type public.north_lifecycle, public.north_sensitivity, public.north_channel,
  public.north_volatility, public.north_source_authority to north_app, north_worker;
