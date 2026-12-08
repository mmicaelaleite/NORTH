-- 0016 — Foto de perfil.
--
-- * Uma foto por pessoa, ligada a north_profiles: excluir a conta apaga a foto (cascata).
-- * O navegador reduz a imagem para 256×256 antes de enviar (o que também tira os metadados,
--   como localização); o servidor só aceita WebP, PNG ou JPEG conferidos pelos bytes iniciais
--   e com até 300 KB. Nunca SVG (poderia levar script).
-- * É a foto que a pessoa escolheu para o perfil. Não tem relação com a verificação 18+ (a
--   selfie e a CIN daquela etapa continuam nunca sendo guardadas).

create table public.north_avatars (
  user_id uuid primary key references public.north_profiles(user_id) on delete cascade,
  mime text not null check (mime in ('image/webp', 'image/png', 'image/jpeg')),
  bytes bytea not null check (octet_length(bytes) between 64 and 307200),
  updated_at timestamptz not null default now()
);
comment on table public.north_avatars is
  'Foto de perfil escolhida pela pessoa (até 300 KB, WebP/PNG/JPEG). Sem relação com a verificação 18+.';

create trigger north_avatars_updated_at
  before update on public.north_avatars
  for each row execute function public.set_updated_at();

alter table public.north_avatars enable row level security;

create policy north_avatars_owner on public.north_avatars
  for all to north_app, north_worker
  using (user_id = public.north_uid())
  with check (user_id = public.north_uid());

grant select, insert, update, delete on public.north_avatars to north_app;
