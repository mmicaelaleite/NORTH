-- 0013 — A3.5: o cadastro exige ticket 18+.
--
-- O gancho de criação de usuário do Better Auth (vale para todos os caminhos de cadastro):
--   1. ANTES de criar a linha em "user": consome o ticket (north_age_ticket_consume, uso único).
--      Sem ticket válido, nenhuma conta é criada.
--   2. DEPOIS de criada: north_age_ticket_bind liga o ticket consumido à conta nova e muda o
--      18+ dela de NOT_STARTED para VERIFIED. Só funciona com ticket consumido há pouco e ainda
--      não ligado, e só para conta recém-criada em NOT_STARTED — o app não tem outro caminho
--      para marcar VERIFIED. Se este passo falhar, a conta fica NOT_STARTED e a guarda recusa
--      (falha fechada).
-- Nenhum dado pessoal: o ticket continua sem user_id; guarda só "ligado = sim".

alter table public.north_age_tickets add column bound boolean not null default false;

create or replace function public.north_age_ticket_bind(p_ticket text, p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.north_age_tickets%rowtype;
begin
  select * into t from public.north_age_tickets where ticket_hash = p_ticket for update;
  if not found or t.used_at is null or t.bound or t.used_at < now() - interval '10 minutes' then
    return false;
  end if;
  if not exists (
    select 1
      from public.north_account_state s
      join public."user" u on u.id = s.user_id
     where s.user_id = p_user
       and s.age_status = 'NOT_STARTED'
       and u."createdAt" > now() - interval '10 minutes'
  ) then
    return false;
  end if;
  update public.north_age_tickets set bound = true where ticket_hash = p_ticket;
  perform public.north_age_set_status(p_user, 'VERIFIED', 'signup_ticket');
  return true;
end;
$$;
revoke all on function public.north_age_ticket_bind(text, uuid) from public;
grant execute on function public.north_age_ticket_bind(text, uuid) to north_app;
