-- 0007 — A2.3: papéis (RBAC) ligados à conta da North: user | support | admin.
--
-- * O papel fica no estado protegido da conta (north_account_state → north_profiles), com data e
--   código de motivo. O app só LÊ o próprio papel (mesma RLS da A2.2); ninguém se promove.
-- * Mudança só por north_set_role(), que o app não pode executar. O primeiro admin é criado pelo
--   script scripts/admin/promover-admin.mjs, que só o humano roda (conexão de administrador do banco).
-- * As permissões são checadas no servidor pela guarda central (src/server/access.ts).

create type public.north_role as enum ('user', 'support', 'admin');

alter table public.north_account_state
  add column role public.north_role not null default 'user',
  add column role_reason text not null default 'signup'
    check (role_reason ~ '^[a-z][a-z0-9_]{0,39}$'),
  add column role_changed_at timestamptz not null default now();

comment on column public.north_account_state.role is
  'Papel da conta (A2.3): user | support | admin. Só muda por north_set_role (script do humano / painel A4).';

create or replace function public.north_set_role(p_user uuid, p_role public.north_role, p_reason text)
returns public.north_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.north_role;
begin
  select s.role into v_from from public.north_account_state s where s.user_id = p_user for update;
  if not found then
    raise exception 'north: conta sem estado' using errcode = 'P0002';
  end if;
  if v_from <> p_role then
    update public.north_account_state
       set role = p_role, role_reason = p_reason, role_changed_at = now()
     where user_id = p_user;
  end if;
  return v_from; -- papel anterior
end;
$$;
comment on function public.north_set_role(uuid, public.north_role, text) is
  'Muda o papel da conta (A2.3). Não liberada ao app: só o administrador do banco (script do humano).';
revoke all on function public.north_set_role(uuid, public.north_role, text) from public;
