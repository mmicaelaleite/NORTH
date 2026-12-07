-- 0011 — A3.3: limite de tentativas das rotas da verificação 18+ (por IP, só como HMAC).
--
-- Janela fixa por chave: north_rate_hit(chave, janela_s, máximo) devolve true se ainda pode.
-- O app não lê a tabela (RLS sem política, sem grant); só a função. A limpeza diária (0010)
-- passa a remover janelas antigas.

create table public.north_rate_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null default now(),
  hits integer not null default 0 check (hits >= 0)
);
comment on table public.north_rate_limits is 'A3.3: contadores de limite por janela (chave = HMAC de ação + IP). Sem dado de conta.';
alter table public.north_rate_limits enable row level security;
revoke all on public.north_rate_limits from north_app, north_worker;

create or replace function public.north_rate_hit(p_key text, p_window_seconds integer, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits integer;
begin
  insert into public.north_rate_limits as r (key_hash, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key_hash) do update
    set hits = case when r.window_start <= now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start <= now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_max;
end;
$$;
revoke all on function public.north_rate_hit(text, integer, integer) from public;
grant execute on function public.north_rate_hit(text, integer, integer) to north_app;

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
  delete from public.north_rate_limits where window_start < now() - interval '1 day';
  return n;
end;
$$;
