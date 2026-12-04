# Postgres da North: Postgres 17 + pgvector (imagem oficial do pgvector)
# + pg_cron (agendamentos) + pg_partman (partições da auditoria).
# Contrib já incluído na imagem: pgcrypto, pg_trgm, unaccent.
FROM pgvector/pgvector:pg17

RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-17-cron postgresql-17-partman \
 && rm -rf /var/lib/apt/lists/*
