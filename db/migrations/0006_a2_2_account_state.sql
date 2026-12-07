-- 0006 — A2.2: estado protegido da conta (ligado a north_profiles), com transições permitidas.
--
-- * account_status: active | locked | suspended | deletion_requested. "pending_email" NÃO é gravado:
--   vem de "user"."emailVerified" do Better Auth (DEC-017) e é aplicado pela guarda central (A2.4).
-- * age_status: os 7 estados do BL §4.2. A guarda só passa a exigir VERIFIED na A3.5 (DEC-019).
-- * Motivo de cada mudança é um CÓDIGO (snake_case, até 40 caracteres), nunca texto livre.
-- * O app (north_app) e o worker só LEEM o próprio estado (RLS). Ninguém do app grava: mudança só por
--   funções do servidor (security definer), que conferem a tabela de transições permitidas.
--   Nesta tarefa as funções não são liberadas ao north_app: quem chama hoje é o administrador do banco
--   (testes). A A4.2 (painel) e a A5.4 (pedido de exclusão) liberam com a regra de quem pode pedir.
-- * Ao ir para locked, suspended ou deletion_requested, ou ao revogar o 18+, todas as sessões da
--   conta são encerradas na mesma transação (A2.5, BL §8.1).
-- Tabela de transições documentada em docs/hermes-acesso/ESTADOS-DA-CONTA.md (o teste compara os dois).

create type public.north_account_status as enum ('active', 'locked', 'suspended', 'deletion_requested');
create type public.north_age_status as enum (
  'NOT_STARTED', 'PENDING', 'VERIFIED', 'NOT_ELIGIBLE', 'INCONCLUSIVE', 'EXPIRED', 'REVOKED'
);

create table public.north_account_state (
  user_id uuid primary key references public.north_profiles(user_id) on delete cascade,
  account_status public.north_account_status not null default 'active',
  account_status_reason text not null default 'signup'
    check (account_status_reason ~ '^[a-z][a-z0-9_]{0,39}$'),
  account_status_changed_at timestamptz not null default now(),
  age_status public.north_age_status not null default 'NOT_STARTED',
  age_status_reason text not null default 'signup'
    check (age_status_reason ~ '^[a-z][a-z0-9_]{0,39}$'),
  age_status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.north_account_state is
  'Estado protegido da conta (A2.2): status da conta e do 18+, com data e código de motivo. O app só lê o próprio; mudança só por north_account_set_status / north_age_set_status.';

create trigger north_account_state_updated_at
  before update on public.north_account_state
  for each row execute function public.set_updated_at();

alter table public.north_account_state enable row level security;
create policy north_account_state_read on public.north_account_state
  for select to north_app, north_worker
  using (user_id = public.north_uid());
grant select on public.north_account_state to north_app, north_worker;

-- ── Transições permitidas ────────────────────────────────────────────────
create table public.north_account_status_transitions (
  from_status public.north_account_status not null,
  to_status public.north_account_status not null,
  primary key (from_status, to_status)
);
insert into public.north_account_status_transitions values
  ('active', 'locked'), ('active', 'suspended'), ('active', 'deletion_requested'),
  ('locked', 'active'), ('locked', 'suspended'), ('locked', 'deletion_requested'),
  ('suspended', 'active'), ('suspended', 'locked'), ('suspended', 'deletion_requested');

create table public.north_age_status_transitions (
  from_status public.north_age_status not null,
  to_status public.north_age_status not null,
  primary key (from_status, to_status)
);
insert into public.north_age_status_transitions values
  ('NOT_STARTED', 'PENDING'), ('NOT_STARTED', 'VERIFIED'),
  ('PENDING', 'VERIFIED'), ('PENDING', 'NOT_ELIGIBLE'), ('PENDING', 'INCONCLUSIVE'), ('PENDING', 'EXPIRED'),
  ('INCONCLUSIVE', 'PENDING'), ('EXPIRED', 'PENDING'),
  ('VERIFIED', 'EXPIRED'), ('VERIFIED', 'REVOKED'),
  ('REVOKED', 'PENDING'), ('NOT_ELIGIBLE', 'PENDING');

comment on table public.north_account_status_transitions is 'Transições permitidas do status da conta (A2.2).';
comment on table public.north_age_status_transitions is 'Transições permitidas do estado do 18+ (A2.2, BL §4.2).';
grant select on public.north_account_status_transitions, public.north_age_status_transitions to north_app;

-- ── Funções de mudança (únicas portas de escrita) ────────────────────────
create or replace function public.north_account_set_status(
  p_user uuid, p_to public.north_account_status, p_reason text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.north_account_status;
begin
  select s.account_status into v_from
    from public.north_account_state s where s.user_id = p_user for update;
  if not found then
    raise exception 'north: conta sem estado' using errcode = 'P0002';
  end if;
  if v_from = p_to then
    return; -- já está no estado pedido
  end if;
  if not exists (
    select 1 from public.north_account_status_transitions t
    where t.from_status = v_from and t.to_status = p_to
  ) then
    raise exception 'north: transição de conta proibida (% -> %)', v_from, p_to using errcode = 'P0001';
  end if;
  update public.north_account_state
     set account_status = p_to, account_status_reason = p_reason, account_status_changed_at = now()
   where user_id = p_user;
  if p_to in ('locked', 'suspended', 'deletion_requested') then
    delete from public.session where "userId" = p_user; -- encerra todas as sessões (A2.5)
  end if;
end;
$$;

create or replace function public.north_age_set_status(
  p_user uuid, p_to public.north_age_status, p_reason text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.north_age_status;
begin
  select s.age_status into v_from
    from public.north_account_state s where s.user_id = p_user for update;
  if not found then
    raise exception 'north: conta sem estado' using errcode = 'P0002';
  end if;
  if v_from = p_to then
    return;
  end if;
  if not exists (
    select 1 from public.north_age_status_transitions t
    where t.from_status = v_from and t.to_status = p_to
  ) then
    raise exception 'north: transição de 18+ proibida (% -> %)', v_from, p_to using errcode = 'P0001';
  end if;
  update public.north_account_state
     set age_status = p_to, age_status_reason = p_reason, age_status_changed_at = now()
   where user_id = p_user;
  if p_to = 'REVOKED' then
    delete from public.session where "userId" = p_user; -- 18+ revogado: encerra as sessões (A2.5)
  end if;
end;
$$;

revoke all on function public.north_account_set_status(uuid, public.north_account_status, text) from public;
revoke all on function public.north_age_set_status(uuid, public.north_age_status, text) from public;

-- ── Estado criado junto com o perfil (à prova de falha, como o perfil) ───
create or replace function public.north_account_state_create_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into public.north_account_state (user_id) values (new.user_id) on conflict (user_id) do nothing;
  exception when others then
    -- Sem estado, a guarda central nega o acesso (falha segura). Nunca bloqueia o cadastro.
    raise warning 'north_account_state: estado NÃO criado para user_id % (sqlstate %)', new.user_id, sqlstate;
  end;
  return new;
end;
$$;
revoke all on function public.north_account_state_create_for_profile() from public;

create trigger north_account_state_on_profile_insert
  after insert on public.north_profiles
  for each row execute function public.north_account_state_create_for_profile();

-- Backfill (contas que já existam; hoje nenhuma, DEC-016).
insert into public.north_account_state (user_id)
select p.user_id from public.north_profiles p
on conflict (user_id) do nothing;
