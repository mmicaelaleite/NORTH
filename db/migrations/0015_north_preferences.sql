-- 0015 — Onboarding de preferências com perfil progressivo.
--
-- * Uma linha por pessoa, ligada a north_profiles (a âncora da North): excluir a conta apaga tudo.
-- * onboarding: 'pending' até a pessoa responder ('done') ou pular ('skipped'). A linha nasce no
--   primeiro uso da rota /api/account/preferences ou da conversa (upsert pelo app, sob RLS).
-- * tone/interests/custom: o que a pessoa escolheu na tela. interests guarda só ids do catálogo
--   (src/lib/preferences.ts); custom guarda até 3 textos curtos por categoria, já limpos pelo app.
-- * learned: o que a North percebe com o uso (votos de tom com decaimento, tom pedido na conversa e
--   gostos citados). Nunca guarda texto de conversa, nem crença.
-- * Crença (interests.crencas / custom.crencas) é dado pessoal sensível (LGPD art. 11): o app só
--   grava com o consentimento específico marcado na tela (beliefs_consent_at).

create table public.north_preferences (
  user_id uuid primary key references public.north_profiles(user_id) on delete cascade,
  onboarding text not null default 'pending' check (onboarding in ('pending', 'done', 'skipped')),
  onboarding_at timestamptz,
  tone text check (tone is null or tone in ('seria', 'calma', 'solta', 'bem_solta')),
  interests jsonb not null default '{}'::jsonb check (jsonb_typeof(interests) = 'object'),
  custom jsonb not null default '{}'::jsonb check (jsonb_typeof(custom) = 'object'),
  beliefs_consent_at timestamptz,
  learned jsonb not null default '{}'::jsonb check (jsonb_typeof(learned) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    beliefs_consent_at is not null
    or ((interests -> 'crencas') is null and (custom -> 'crencas') is null)
  )
);
comment on table public.north_preferences is
  'Preferências da pessoa: tom da conversa e gostos (onboarding opcional) + o que a North aprende com o uso. Liga-se a north_profiles.';
comment on column public.north_preferences.learned is
  'Aprendizado progressivo: {votes:{tom:peso}, requested:tom, likes:[texto curto]}. Sem texto de conversa e sem crença.';
comment on column public.north_preferences.beliefs_consent_at is
  'LGPD art. 11: quando a pessoa consentiu em informar a crença. Sem consentimento, não há crença gravada (check da tabela).';

create trigger north_preferences_updated_at
  before update on public.north_preferences
  for each row execute function public.set_updated_at();

alter table public.north_preferences enable row level security;

create policy north_preferences_owner on public.north_preferences
  for all to north_app, north_worker
  using (user_id = public.north_uid())
  with check (user_id = public.north_uid());

grant select, insert, update on public.north_preferences to north_app;
grant select on public.north_preferences to north_worker;
