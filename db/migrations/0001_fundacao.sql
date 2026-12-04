-- 0001 — Fundação do banco da North (Postgres puro).
--
-- Modelo de segurança:
--   * "postgres" (admin) só aplica migrations.
--   * "north_app" é o papel do servidor da aplicação. NÃO é dono das tabelas e NÃO ignora RLS.
--     Em cada requisição autenticada o servidor abre uma transação e executa
--       select set_config('app.user_id', '<uuid do usuário da sessão>', true);
--     e as políticas RLS só liberam linhas desse usuário.
--   * "north_worker" é o papel dos processamentos em segundo plano (definido nas próximas fases).

create extension if not exists pgcrypto;
create extension if not exists vector;
create extension if not exists pg_trgm;
create extension if not exists unaccent;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'north_app') then
    create role north_app nologin nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'north_worker') then
    create role north_worker nologin nobypassrls;
  end if;
end $$;

grant usage on schema public to north_app, north_worker;

-- Usuário da requisição atual (definido pelo servidor). Nulo = nenhum usuário → RLS não libera nada.
create or replace function public.north_current_user_id()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;
comment on function public.north_current_user_id() is
  'UUID do usuário autenticado da transação atual (app.user_id). Base de todas as políticas RLS.';

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

grant execute on function public.north_current_user_id() to north_app, north_worker;
