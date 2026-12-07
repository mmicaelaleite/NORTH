-- 0009 — A2.13 (DEC-024 item 4): limite de tentativas de senha por APARELHO, nunca pela conta.
--
-- * "Aparelho" = duas chaves, guardadas só como HMAC (o servidor nunca grava o cookie nem o IP):
--   'cookie' (identificador aleatório em cookie httpOnly) e 'ip' (o IP que o login enxerga).
-- * Cada falha de senha soma nas duas chaves; um acerto zera as duas (falhas "seguidas").
-- * Ao chegar ao limite (cookie 10, IP 30; o servidor passa os limites), a chave é suspensa pela
--   mesma escada das contas (north_suspension_duration: 32 h, 48 h, 7 d, 30 d) e o contador zera.
-- * Não é dado de conta: não há user_id. RLS ligado sem política e sem grant de tabela: o app só
--   usa as três funções abaixo (security definer).

create table public.north_login_devices (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('cookie', 'ip')),
  failures integer not null default 0 check (failures >= 0),
  suspension_count integer not null default 0 check (suspension_count >= 0),
  suspended_until timestamptz,
  updated_at timestamptz not null default now()
);
comment on table public.north_login_devices is
  'A2.13: falhas de senha e bloqueio por aparelho (cookie e IP, só como HMAC). Sem ligação com conta.';
alter table public.north_login_devices enable row level security;
revoke all on public.north_login_devices from north_app, north_worker;
create index north_login_devices_updated_idx on public.north_login_devices (updated_at);

-- Fim do bloqueio mais longo entre as chaves (null se nenhuma estiver bloqueada agora).
create or replace function public.north_login_device_blocked_until(p_keys text[])
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(d.suspended_until)
    from public.north_login_devices d
   where d.key_hash = any(p_keys) and d.suspended_until > now()
$$;

-- Registra uma falha. Devolve tentativas restantes antes do bloqueio (pela chave do cookie, ou do IP
-- se não houver cookie) e o fim do bloqueio, se esta falha bloqueou.
create or replace function public.north_login_device_failed(
  p_cookie_key text, p_ip_key text, p_cookie_limit integer, p_ip_limit integer
) returns table (attempts_left integer, blocked_until timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  k record;
  v_left integer;
  v_until timestamptz;
  v_failures integer;
  v_count integer;
  v_limit integer;
begin
  for k in
    select * from (values (p_cookie_key, 'cookie', p_cookie_limit), (p_ip_key, 'ip', p_ip_limit)) as t(key_hash, kind, lim)
    where t.key_hash is not null
  loop
    insert into public.north_login_devices as d (key_hash, kind, failures)
    values (k.key_hash, k.kind, 1)
    on conflict (key_hash) do update
      set failures = case when d.suspended_until is not null and d.suspended_until <= now()
                          then 1 else d.failures + 1 end,
          suspended_until = case when d.suspended_until <= now() then null else d.suspended_until end,
          updated_at = now()
    returning failures, suspension_count into v_failures, v_count;
    v_limit := greatest(k.lim, 1);
    if v_failures >= v_limit then
      update public.north_login_devices
         set failures = 0, suspension_count = v_count + 1,
             suspended_until = now() + public.north_suspension_duration(v_count + 1), updated_at = now()
       where key_hash = k.key_hash
      returning suspended_until into v_until;
      blocked_until := greatest(blocked_until, v_until);
    end if;
    if v_left is null then
      v_left := greatest(v_limit - (case when v_failures >= v_limit then v_limit else v_failures end), 0);
    end if;
  end loop;
  attempts_left := coalesce(v_left, 0);
  return next;
end;
$$;

-- Acerto de senha: zera as falhas das chaves (não mexe em bloqueio em curso).
create or replace function public.north_login_device_succeeded(p_keys text[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.north_login_devices set failures = 0, updated_at = now()
   where key_hash = any(p_keys) and failures > 0
$$;

revoke all on function public.north_login_device_blocked_until(text[]) from public;
revoke all on function public.north_login_device_failed(text, text, integer, integer) from public;
revoke all on function public.north_login_device_succeeded(text[]) from public;
grant execute on function public.north_login_device_blocked_until(text[]) to north_app;
grant execute on function public.north_login_device_failed(text, text, integer, integer) to north_app;
grant execute on function public.north_login_device_succeeded(text[]) to north_app;
