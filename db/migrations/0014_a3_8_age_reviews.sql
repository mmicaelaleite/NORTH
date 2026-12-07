-- 0014 — A3.8: pedido de revisão da verificação 18+ (sem anexar documento).
--
-- Quem teve resultado INCONCLUSIVE ou NOT_ELIGIBLE pode pedir que uma pessoa da equipe revise.
-- O pedido NÃO leva documento, imagem, texto ou data: só a referência ao desafio. Fica numa fila
-- que o painel (A4.3) mostra a um administrador, que decide com código de motivo (registro mínimo:
-- quem decidiu, quando, decisão e motivo). Aprovado → o desafio vira VERIFIED e quem tem o
-- identificador recebe o ticket na próxima consulta de status (uma vez, A3.4).
-- O app não lê a tabela; só as funções. Desafio com revisão pendente não é apagado pela limpeza.

create table public.north_age_reviews (
  review_id uuid primary key default gen_random_uuid(),
  challenge_hash text not null unique
    references public.north_age_challenges (handle_hash) on delete cascade,
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decision public.north_age_status check (decision in ('VERIFIED', 'NOT_ELIGIBLE')),
  decided_by uuid references public.north_profiles (user_id) on delete set null,
  reason text check (reason ~ '^[a-z][a-z0-9_]{0,39}$'),
  check ((decided_at is null) = (decision is null)),
  check ((decided_at is null) = (reason is null))
);
comment on table public.north_age_reviews is
  'A3.8: fila de revisão do 18+. Sem documento nem dado da pessoa; só referência ao desafio e a decisão.';
alter table public.north_age_reviews enable row level security;
revoke all on public.north_age_reviews from north_app, north_worker;

-- Pedido: 'requested' | 'already' | 'not_found' | 'not_allowed'.
create or replace function public.north_age_review_request(p_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.north_age_status;
begin
  select c.status into v_status from public.north_age_challenges c where c.handle_hash = p_hash for update;
  if not found then return 'not_found'; end if;
  if v_status not in ('INCONCLUSIVE', 'NOT_ELIGIBLE') then return 'not_allowed'; end if;
  insert into public.north_age_reviews (challenge_hash) values (p_hash)
  on conflict (challenge_hash) do nothing;
  if not found then return 'already'; end if;
  return 'requested';
end;
$$;

-- A consulta do desafio passa a dizer se há revisão: 'none' | 'pending' | 'decided'.
drop function public.north_age_challenge_get(text);
create function public.north_age_challenge_get(p_hash text)
returns table (
  status public.north_age_status, method text, expires_at timestamptz, ticket_issued boolean, review text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.status, c.method, c.expires_at,
         exists (select 1 from public.north_age_tickets t where t.challenge_hash = c.handle_hash),
         coalesce((select case when r.decided_at is null then 'pending' else 'decided' end
                     from public.north_age_reviews r where r.challenge_hash = c.handle_hash), 'none')
    from public.north_age_challenges c
   where c.handle_hash = p_hash
$$;

create or replace function public.north_is_admin(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.north_account_state s
     where s.user_id = p_user and s.role = 'admin' and s.account_status = 'active'
  )
$$;

-- Fila (A4.3): só para administrador ativo. Nada da pessoa: método, resultado, motivo, datas.
create or replace function public.north_age_review_queue(p_operator uuid)
returns table (review_id uuid, method text, status public.north_age_status, reason text, requested_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.north_is_admin(p_operator) then
    raise exception 'north: só administrador vê a fila de revisão' using errcode = '42501';
  end if;
  return query
    select r.review_id, c.method, c.status, c.reason, r.requested_at
      from public.north_age_reviews r
      join public.north_age_challenges c on c.handle_hash = r.challenge_hash
     where r.decided_at is null
     order by r.requested_at;
end;
$$;

-- Decisão (A4.3): só administrador ativo; uma vez; com código de motivo.
create or replace function public.north_age_review_decide(
  p_review uuid, p_operator uuid, p_decision public.north_age_status, p_reason text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.north_age_reviews%rowtype;
begin
  if not public.north_is_admin(p_operator) then
    raise exception 'north: só administrador decide revisão' using errcode = '42501';
  end if;
  if p_decision not in ('VERIFIED', 'NOT_ELIGIBLE') then
    raise exception 'north: decisão inválida' using errcode = '22023';
  end if;
  if p_reason is null or p_reason !~ '^[a-z][a-z0-9_]{0,39}$' then
    raise exception 'north: código de motivo inválido' using errcode = '22023';
  end if;
  select * into r from public.north_age_reviews where review_id = p_review for update;
  if not found or r.decided_at is not null then return false; end if;
  update public.north_age_reviews
     set decided_at = now(), decision = p_decision, decided_by = p_operator, reason = p_reason
   where review_id = p_review;
  update public.north_age_challenges
     set status = p_decision, reason = 'review_' || lower(p_decision::text), completed_at = now()
   where handle_hash = r.challenge_hash;
  return true;
end;
$$;

-- Limpeza: preserva desafios com revisão pendente ou decidida há menos do prazo.
create or replace function public.north_age_cleanup(p_keep interval)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.north_age_challenges c
   where greatest(c.expires_at, coalesce(c.completed_at, c.expires_at)) < now() - p_keep
     and not exists (
       select 1 from public.north_age_reviews r
        where r.challenge_hash = c.handle_hash
          and (r.decided_at is null or r.decided_at > now() - p_keep)
     );
  get diagnostics n = row_count;
  delete from public.north_login_devices
   where updated_at < now() - interval '90 days'
     and (suspended_until is null or suspended_until < now());
  delete from public.north_rate_limits where window_start < now() - interval '1 day';
  return n;
end;
$$;

revoke all on function public.north_age_review_request(text) from public;
revoke all on function public.north_age_challenge_get(text) from public;
revoke all on function public.north_is_admin(uuid) from public;
revoke all on function public.north_age_review_queue(uuid) from public;
revoke all on function public.north_age_review_decide(uuid, uuid, public.north_age_status, text) from public;
grant execute on function public.north_age_review_request(text) to north_app;
grant execute on function public.north_age_challenge_get(text) to north_app;
grant execute on function public.north_age_review_queue(uuid) to north_app;
grant execute on function public.north_age_review_decide(uuid, uuid, public.north_age_status, text) to north_app;
