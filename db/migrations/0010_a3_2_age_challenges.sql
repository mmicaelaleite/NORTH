-- 0010 — A3.2: desafio temporário da verificação 18+ (antes de existir conta).
--
-- * Identificador aleatório entregue a quem abriu o desafio; aqui só o SHA-256 (handle_hash).
-- * Validade curta (o servidor passa: 60 s a 1 h), estado, código do método e código de motivo.
-- * NENHUM dado pessoal ou de documento (AGENTE regra 8): só estado, método, motivo e datas.
-- * Proteção contra repetição: só um desafio PENDENTE e no prazo pode ser concluído, uma vez.
-- * O app não lê a tabela: RLS sem política e sem grant; só as funções security definer abaixo.
-- * Limpeza diária (pg_cron) dos desafios encerrados há mais de 24 h — prazo configurável no
--   agendamento; o valor final depende do jurídico (A5.2). Também limpa aparelhos (A2.13) sem uso
--   há 90 dias e sem bloqueio em curso.

create table public.north_age_challenges (
  handle_hash text primary key check (handle_hash ~ '^[0-9a-f]{64}$'),
  method text not null check (method ~ '^[a-z][a-z0-9_]{0,39}$'),
  status public.north_age_status not null default 'PENDING'
    check (status in ('PENDING', 'VERIFIED', 'NOT_ELIGIBLE', 'INCONCLUSIVE', 'EXPIRED')),
  reason text not null default 'started' check (reason ~ '^[a-z][a-z0-9_]{0,39}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  completed_at timestamptz
);
comment on table public.north_age_challenges is
  'A3.2: desafios da verificação 18+. Sem dado pessoal nem de documento; identificador só como hash.';
create index north_age_challenges_expires_idx on public.north_age_challenges (expires_at);
alter table public.north_age_challenges enable row level security;
revoke all on public.north_age_challenges from north_app, north_worker;

create or replace function public.north_age_challenge_create(p_hash text, p_method text, p_ttl_seconds integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expires timestamptz;
begin
  if p_ttl_seconds is null or p_ttl_seconds < 60 or p_ttl_seconds > 3600 then
    raise exception 'north: validade do desafio fora do intervalo' using errcode = '22023';
  end if;
  insert into public.north_age_challenges (handle_hash, method, expires_at)
  values (p_hash, p_method, now() + make_interval(secs => p_ttl_seconds))
  returning expires_at into v_expires;
  return v_expires;
end;
$$;

create or replace function public.north_age_challenge_get(p_hash text)
returns table (status public.north_age_status, method text, expires_at timestamptz, ticket_issued boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.status, c.method, c.expires_at, false
    from public.north_age_challenges c
   where c.handle_hash = p_hash
$$;

-- Conclui uma vez: 'done' | 'not_found' | 'not_pending' | 'expired'.
create or replace function public.north_age_challenge_complete(
  p_hash text, p_outcome public.north_age_status, p_reason text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.north_age_challenges%rowtype;
begin
  if p_outcome not in ('VERIFIED', 'NOT_ELIGIBLE', 'INCONCLUSIVE') then
    raise exception 'north: resultado inválido' using errcode = '22023';
  end if;
  select * into c from public.north_age_challenges where handle_hash = p_hash for update;
  if not found then return 'not_found'; end if;
  if c.status <> 'PENDING' then return 'not_pending'; end if;
  if c.expires_at <= now() then
    update public.north_age_challenges set status = 'EXPIRED', reason = 'challenge_expired', completed_at = now()
     where handle_hash = p_hash;
    return 'expired';
  end if;
  update public.north_age_challenges
     set status = p_outcome, reason = p_reason, completed_at = now()
   where handle_hash = p_hash;
  return 'done';
end;
$$;

-- Limpeza: desafios encerrados (ou vencidos) há mais de p_keep; aparelhos parados há 90 dias.
create or replace function public.north_age_cleanup(p_keep interval)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.north_age_challenges
   where greatest(expires_at, coalesce(completed_at, expires_at)) < now() - p_keep;
  get diagnostics n = row_count;
  delete from public.north_login_devices
   where updated_at < now() - interval '90 days'
     and (suspended_until is null or suspended_until < now());
  return n;
end;
$$;

revoke all on function public.north_age_challenge_create(text, text, integer) from public;
revoke all on function public.north_age_challenge_get(text) from public;
revoke all on function public.north_age_challenge_complete(text, public.north_age_status, text) from public;
revoke all on function public.north_age_cleanup(interval) from public;
grant execute on function public.north_age_challenge_create(text, text, integer) to north_app;
grant execute on function public.north_age_challenge_get(text) to north_app;
grant execute on function public.north_age_challenge_complete(text, public.north_age_status, text) to north_app;

-- Agendamento diário (03:15 em Brasília = 06:15 UTC). Prazo de guarda: 24 h (configurável aqui).
select cron.unschedule(jobid) from cron.job where jobname = 'north-age-cleanup';
select cron.schedule('north-age-cleanup', '15 6 * * *', $$select public.north_age_cleanup(interval '24 hours')$$);
