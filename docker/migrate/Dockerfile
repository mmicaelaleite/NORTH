# north-migrate — aplica db/migrations e sai (serviço one-shot "migrate" do docker-compose.yml, DEC-013).
# Mesmo executor do npm run db:migrate (scripts/db/migrate.mjs): cada migration uma vez, em
# transação, recusando arquivo alterado depois de aplicado; depois define as senhas dos papéis
# north_app/north_worker a partir do ambiente (nunca gravadas na imagem).
# As 5 primeiras instruções são idênticas às de docker/worker/Dockerfile de propósito: o Docker
# reaproveita a mesma camada de dependências (sem baixar nem ocupar disco duas vezes).
FROM node:26-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY scripts/db/migrate.mjs ./scripts/db/migrate.mjs
COPY db/migrations ./db/migrations

USER node
CMD ["node", "scripts/db/migrate.mjs"]
