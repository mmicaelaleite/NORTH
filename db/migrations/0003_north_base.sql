-- 0003 — Tabelas atuais da North (histórico e lembranças), agora no Postgres puro.
-- Mesmo desenho da migration original do Supabase, com RLS baseado em app.user_id.

create table public.north_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public."user"(id) on delete cascade,
  role text not null check (role in ('user', 'north')),
  content text not null,
  created_at timestamptz not null default now()
);
create index north_messages_user_created_idx on public.north_messages (user_id, created_at);
comment on table public.north_messages is 'Histórico de conversa: falas do usuário e respostas da North.';

create table public.north_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public."user"(id) on delete cascade,
  kind text not null check (kind in ('objetivo', 'desafio', 'decisao', 'conquista', 'contexto')),
  summary text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, summary)
);
create index north_memories_user_idx on public.north_memories (user_id, updated_at desc);
comment on table public.north_memories is 'Lembranças resumidas por categoria (memória básica; será substituída por north_facts no plano).';

create trigger north_memories_updated_at
  before update on public.north_memories
  for each row execute function public.set_updated_at();

alter table public.north_messages enable row level security;
alter table public.north_memories enable row level security;

create policy north_messages_owner on public.north_messages
  for all to north_app, north_worker
  using (user_id = public.north_current_user_id())
  with check (user_id = public.north_current_user_id());

create policy north_memories_owner on public.north_memories
  for all to north_app, north_worker
  using (user_id = public.north_current_user_id())
  with check (user_id = public.north_current_user_id());

grant select, insert, update, delete on public.north_messages, public.north_memories to north_app, north_worker;
