-- 0002 — Tabelas do login (Better Auth), com IDs UUID gerados pelo Postgres.
-- Nomes de colunas em camelCase porque são os nomes de campo que o Better Auth usa.
-- Estas tabelas são acessadas só pelo servidor (north_app); não ficam expostas ao navegador.

create table public."user" (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
comment on table public."user" is 'Contas de usuário (Better Auth). Excluir aqui apaga em cascata todos os dados da North do usuário.';

create table public.session (
  id uuid primary key default gen_random_uuid(),
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references public."user"(id) on delete cascade
);
create index session_user_idx on public.session ("userId");
comment on table public.session is 'Sessões de login ativas (Better Auth).';

create table public.account (
  id uuid primary key default gen_random_uuid(),
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references public."user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index account_user_idx on public.account ("userId");
comment on table public.account is 'Formas de login de cada usuário: senha (hash) e provedores como o Google (Better Auth).';

create table public.verification (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index verification_identifier_idx on public.verification (identifier);
comment on table public.verification is 'Tokens temporários: confirmação de e-mail e redefinição de senha (Better Auth).';

create table public."rateLimit" (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  count integer not null,
  "lastRequest" bigint not null
);
comment on table public."rateLimit" is 'Contadores de limite de tentativas do login (Better Auth), compartilhados entre instâncias.';

grant select, insert, update, delete on public."user", public.session, public.account,
  public.verification, public."rateLimit" to north_app;
