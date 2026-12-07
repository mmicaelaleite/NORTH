-- 0012 — A3.4: ticket de cadastro do 18+.
--
-- Opaco (32 bytes aleatórios entregues só a quem concluiu o desafio), de uso único, curto
-- (o servidor passa 60 s a 1 h), guardado SÓ como SHA-256 e ligado ao desafio. Nenhum dado
-- pessoal, de documento ou de data de nascimento. O app não lê a tabela; só as funções.
-- Ticket vencido, usado ou alterado (hash que não existe) é recusado por north_age_ticket_consume.

create table public.north_age_tickets (
  ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$'),
  challenge_hash text not null unique
    references public.north_age_challenges (handle_hash) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
comment on table public.north_age_tickets is
  'A3.4: tickets de cadastro 18+ (só hash, uso único, curto). Sem dado pessoal nem de documento.';
alter table public.north_age_tickets enable row level security;
revoke all on public.north_age_tickets from north_app, north_worker;

create or replace function public.north_age_ticket_insert(p_challenge text, p_ticket text, p_ttl_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_ttl_seconds is null or p_ttl_seconds < 60 or p_ttl_seconds > 3600 then
    raise exception 'north: validade do ticket fora do intervalo' using errcode = '22023';
  end if;
  insert into public.north_age_tickets (ticket_hash, challenge_hash, expires_at)
  values (p_ticket, p_challenge, now() + make_interval(secs => p_ttl_seconds));
end;
$$;
revoke all on function public.north_age_ticket_insert(text, text, integer) from public;

-- A conclusão passa a emitir o ticket na mesma transação (substitui a versão de 3 argumentos).
drop function public.north_age_challenge_complete(text, public.north_age_status, text);
create function public.north_age_challenge_complete(
  p_hash text, p_outcome public.north_age_status, p_reason text, p_ticket text, p_ticket_ttl integer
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
  if (p_outcome = 'VERIFIED') <> (p_ticket is not null) then
    raise exception 'north: ticket só para VERIFIED' using errcode = '22023';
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
  if p_ticket is not null then
    perform public.north_age_ticket_insert(p_hash, p_ticket, p_ticket_ttl);
  end if;
  return 'done';
end;
$$;
revoke all on function public.north_age_challenge_complete(text, public.north_age_status, text, text, integer) from public;
grant execute on function public.north_age_challenge_complete(text, public.north_age_status, text, text, integer) to north_app;

create or replace function public.north_age_challenge_get(p_hash text)
returns table (status public.north_age_status, method text, expires_at timestamptz, ticket_issued boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.status, c.method, c.expires_at,
         exists (select 1 from public.north_age_tickets t where t.challenge_hash = c.handle_hash)
    from public.north_age_challenges c
   where c.handle_hash = p_hash
$$;

-- Ticket de desafio aprovado depois (revisão, A3.8): uma única vez.
create or replace function public.north_age_ticket_issue(p_hash text, p_ticket text, p_ttl_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.north_age_challenges c
   where c.handle_hash = p_hash and c.status = 'VERIFIED' for update;
  if not found then return false; end if;
  if exists (select 1 from public.north_age_tickets t where t.challenge_hash = p_hash) then return false; end if;
  perform public.north_age_ticket_insert(p_hash, p_ticket, p_ttl_seconds);
  return true;
end;
$$;
revoke all on function public.north_age_ticket_issue(text, text, integer) from public;
grant execute on function public.north_age_ticket_issue(text, text, integer) to north_app;

-- Consome (uso único): 'ok' | 'not_found' (inexistente ou alterado) | 'used' | 'expired'.
create or replace function public.north_age_ticket_consume(p_ticket text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.north_age_tickets%rowtype;
begin
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then return 'not_found'; end if;
  select * into t from public.north_age_tickets where ticket_hash = p_ticket for update;
  if not found then return 'not_found'; end if;
  if t.used_at is not null then return 'used'; end if;
  if t.expires_at <= now() then return 'expired'; end if;
  update public.north_age_tickets set used_at = now() where ticket_hash = p_ticket;
  return 'ok';
end;
$$;
revoke all on function public.north_age_ticket_consume(text) from public;
grant execute on function public.north_age_ticket_consume(text) to north_app;
