-- 0008 — A2.11 (DEC-024 item 2): escada de suspensão com data de término.
--
-- * 1ª suspensão 32 horas, 2ª 48 horas, 3ª 7 dias, 4ª e seguintes 30 dias (contador por conta).
-- * Suspender só por north_account_suspend() (calcula o prazo e encerra as sessões);
--   north_account_set_status passa a recusar 'suspended' e a saída antecipada de 'suspended'.
-- * Ao vencer, a conta volta a 'active' sozinha: north_account_lift_expired_suspension(), que o app
--   chama para a própria conta (north_uid()) antes de ler o estado.
-- * Liberação antes do prazo: só north_account_release_suspension(), que exige um ator com papel
--   'admin' e grava quem liberou (account_status_actor) e o código de motivo. Não liberada ao app;
--   o painel (A4.2) vai chamá-la. O registro geral das ações administrativas é a A4.4.

alter table public.north_account_state
  add column suspension_count integer not null default 0 check (suspension_count >= 0),
  add column suspended_until timestamptz,
  add column account_status_actor uuid references public.north_profiles(user_id) on delete set null;

alter table public.north_account_state
  add constraint north_account_state_suspension_has_end
  check (account_status <> 'suspended' or suspended_until is not null);

comment on column public.north_account_state.suspension_count is 'Quantas suspensões a conta já teve (escada da DEC-024).';
comment on column public.north_account_state.suspended_until is 'Fim da suspensão atual (nulo se não suspensa).';
comment on column public.north_account_state.account_status_actor is 'Quem fez a última mudança manual de status (admin), quando houver.';

create or replace function public.north_suspension_duration(p_count integer)
returns interval
language sql
immutable
set search_path = ''
as $$
  select case
    when p_count <= 1 then interval '32 hours'
    when p_count = 2 then interval '48 hours'
    when p_count = 3 then interval '7 days'
    else interval '30 days'
  end
$$;
comment on function public.north_suspension_duration(integer) is
  'Escada de suspensão (DEC-024): 1ª 32 h, 2ª 48 h, 3ª 7 dias, 4ª em diante 30 dias.';
grant execute on function public.north_suspension_duration(integer) to north_app;

-- Suspende pela escada. Devolve o fim da suspensão.
create or replace function public.north_account_suspend(p_user uuid, p_reason text, p_actor uuid default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.north_account_state%rowtype;
  v_count integer;
  v_until timestamptz;
begin
  select * into s from public.north_account_state where user_id = p_user for update;
  if not found then
    raise exception 'north: conta sem estado' using errcode = 'P0002';
  end if;
  if s.account_status = 'suspended' and s.suspended_until > now() then
    raise exception 'north: conta já suspensa' using errcode = 'P0001';
  end if;
  if s.account_status = 'deletion_requested' then
    raise exception 'north: transição de conta proibida (deletion_requested -> suspended)' using errcode = 'P0001';
  end if;
  v_count := s.suspension_count + 1;
  v_until := now() + public.north_suspension_duration(v_count);
  update public.north_account_state
     set account_status = 'suspended', account_status_reason = p_reason,
         account_status_changed_at = now(), account_status_actor = p_actor,
         suspension_count = v_count, suspended_until = v_until
   where user_id = p_user;
  delete from public.session where "userId" = p_user; -- encerra todas as sessões (A2.5)
  return v_until;
end;
$$;
revoke all on function public.north_account_suspend(uuid, text, uuid) from public;

-- Libera antes do prazo: só com um ator que seja admin; fica registrado quem liberou.
create or replace function public.north_account_release_suspension(p_user uuid, p_actor uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_actor is null or not exists (
    select 1 from public.north_account_state a
    where a.user_id = p_actor and a.role = 'admin' and a.account_status = 'active'
  ) then
    raise exception 'north: liberação antecipada exige administrador' using errcode = 'P0001';
  end if;
  update public.north_account_state
     set account_status = 'active', account_status_reason = p_reason,
         account_status_changed_at = now(), account_status_actor = p_actor, suspended_until = null
   where user_id = p_user and account_status = 'suspended';
  if not found then
    raise exception 'north: conta não está suspensa' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function public.north_account_release_suspension(uuid, uuid, text) from public;

-- Suspensão vencida volta a 'active'. O app chama para a própria conta (north_uid()).
create or replace function public.north_account_lift_expired_suspension()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.north_account_state
     set account_status = 'active', account_status_reason = 'suspension_expired',
         account_status_changed_at = now(), account_status_actor = null, suspended_until = null
   where user_id = public.north_uid()
     and account_status = 'suspended'
     and suspended_until <= now();
end;
$$;
revoke all on function public.north_account_lift_expired_suspension() from public;
grant execute on function public.north_account_lift_expired_suspension() to north_app;

-- north_account_set_status: suspensão só pela escada; sair da suspensão só por prazo ou admin.
create or replace function public.north_account_set_status(
  p_user uuid, p_to public.north_account_status, p_reason text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.north_account_status;
  v_until timestamptz;
begin
  select s.account_status, s.suspended_until into v_from, v_until
    from public.north_account_state s where s.user_id = p_user for update;
  if not found then
    raise exception 'north: conta sem estado' using errcode = 'P0002';
  end if;
  if v_from = p_to then
    return;
  end if;
  if p_to = 'suspended' then
    raise exception 'north: suspensão só pela escada (north_account_suspend)' using errcode = 'P0001';
  end if;
  if v_from = 'suspended' and p_to = 'active' and v_until > now() then
    raise exception 'north: liberação antecipada só por administrador (north_account_release_suspension)'
      using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.north_account_status_transitions t
    where t.from_status = v_from and t.to_status = p_to
  ) then
    raise exception 'north: transição de conta proibida (% -> %)', v_from, p_to using errcode = 'P0001';
  end if;
  update public.north_account_state
     set account_status = p_to, account_status_reason = p_reason, account_status_changed_at = now(),
         account_status_actor = null,
         suspended_until = case when p_to = 'suspended' then suspended_until else null end
   where user_id = p_user;
  if p_to in ('locked', 'suspended', 'deletion_requested') then
    delete from public.session where "userId" = p_user; -- encerra todas as sessões (A2.5)
  end if;
end;
$$;
