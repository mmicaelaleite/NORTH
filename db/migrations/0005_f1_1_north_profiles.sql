-- 0005 — F1.1 (feita pelo northacesso por decisão do humano na A2.0, 07/12/2026):
-- north_profiles, a âncora de identidade da North (D13 / DEC-001).
--
-- * É a ÚNICA tabela da North que referencia a conta de login ("user"). Todas as outras tabelas
--   com dado de usuário referenciam north_profiles(user_id) on delete cascade.
-- * O perfil nasce sozinho quando o Better Auth cria a conta (trigger à prova de falha: um erro
--   aqui nunca bloqueia o cadastro; vira aviso no log só com o id e o código do erro).
-- * Backfill dos usuários existentes (hoje 0, DEC-016) e reapontamento das FKs de north_messages
--   e north_memories, cujas políticas RLS passam a usar north_uid().
-- * Excluir a conta continua apagando tudo: "user" → north_profiles → north_messages/north_memories.

create table public.north_profiles (
  user_id uuid primary key references public."user"(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  timezone text not null default 'America/Sao_Paulo',
  locale text not null default 'pt-BR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.north_profiles is
  'Âncora de identidade da North (D13/DEC-001): única tabela que referencia a conta de login. Toda tabela com dado de usuário referencia north_profiles(user_id).';
comment on column public.north_profiles.display_name is
  'Como a pessoa quer ser chamada (fonte única do nome nas saudações; o name do Better Auth só espelha o cadastro).';

create trigger north_profiles_updated_at
  before update on public.north_profiles
  for each row execute function public.set_updated_at();

alter table public.north_profiles enable row level security;

create policy north_profiles_owner on public.north_profiles
  for all to north_app, north_worker
  using (user_id = public.north_uid())
  with check (user_id = public.north_uid());

-- O servidor lê o próprio perfil e altera só nome, fuso e idioma. Quem cria é o trigger;
-- quem apaga é a cascata da exclusão da conta.
grant select on public.north_profiles to north_app, north_worker;
grant update (display_name, timezone, locale) on public.north_profiles to north_app;

-- ── Criação automática do perfil (à prova de falha) ───────────────────────
create or replace function public.north_profiles_create_for_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into public.north_profiles (user_id, display_name)
    values (new.id, nullif(pg_catalog.btrim(new.name), ''))
    on conflict (user_id) do nothing;
  exception when others then
    -- Nome fora da regra (ou outro erro): tenta sem o nome. Nunca bloqueia o cadastro.
    raise warning 'north_profiles: perfil sem nome para user_id % (sqlstate %)', new.id, sqlstate;
    begin
      insert into public.north_profiles (user_id) values (new.id) on conflict (user_id) do nothing;
    exception when others then
      raise warning 'north_profiles: perfil NÃO criado para user_id % (sqlstate %)', new.id, sqlstate;
    end;
  end;
  return new;
end;
$$;
comment on function public.north_profiles_create_for_user() is
  'Trigger after insert on "user": cria o perfil da North. Nunca bloqueia o cadastro; erro vira aviso com id e sqlstate (sem dado pessoal).';
revoke all on function public.north_profiles_create_for_user() from public;

create trigger north_profiles_on_user_insert
  after insert on public."user"
  for each row execute function public.north_profiles_create_for_user();

-- ── Backfill (contas que já existam) ──────────────────────────────────────
insert into public.north_profiles (user_id, display_name)
select u.id,
       case when char_length(pg_catalog.btrim(u.name)) between 1 and 80
            then pg_catalog.btrim(u.name) end
from public."user" u
on conflict (user_id) do nothing;

-- ── Reapontar as FKs para north_profiles ──────────────────────────────────
alter table public.north_messages drop constraint north_messages_user_id_fkey;
alter table public.north_messages
  add constraint north_messages_user_id_fkey
  foreign key (user_id) references public.north_profiles(user_id) on delete cascade;

alter table public.north_memories drop constraint north_memories_user_id_fkey;
alter table public.north_memories
  add constraint north_memories_user_id_fkey
  foreign key (user_id) references public.north_profiles(user_id) on delete cascade;

-- ── Políticas RLS com north_uid() ─────────────────────────────────────────
drop policy north_messages_owner on public.north_messages;
create policy north_messages_owner on public.north_messages
  for all to north_app, north_worker
  using (user_id = public.north_uid())
  with check (user_id = public.north_uid());

drop policy north_memories_owner on public.north_memories;
create policy north_memories_owner on public.north_memories
  for all to north_app, north_worker
  using (user_id = public.north_uid())
  with check (user_id = public.north_uid());
