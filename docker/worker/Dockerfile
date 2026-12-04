# north-worker — processo de segundo plano da North (F0.6).
# Linux + Node LTS. As dependências são instaladas DENTRO da imagem (npm ci), nunca copiadas do
# node_modules do Windows. O TypeScript roda direto no Node (remoção de tipos nativa), com o mesmo
# carregador dos testes (scripts/test-loader.mjs: imports sem extensão e alias "@/" → src/).
# Contexto do build: raiz do projeto (veja .dockerignore). Subido pelo serviço "worker" do docker-compose.yml.
FROM node:26-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY scripts/test-loader.mjs ./scripts/test-loader.mjs
COPY src ./src

USER node
STOPSIGNAL SIGTERM
CMD ["node", "--import", "./scripts/test-loader.mjs", "src/worker/main.ts"]
