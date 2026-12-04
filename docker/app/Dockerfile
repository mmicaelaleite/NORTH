# north-app — servidor de produção da North (build do Vite/Nitro → .output/server/index.mjs).
# DEC-013: no ambiente local tudo roda no Docker. As dependências são instaladas DENTRO da imagem
# (npm ci em Linux); o node_modules do Windows nunca entra (.dockerignore). Nenhum segredo entra na
# imagem: o .env fica fora do contexto e as variáveis chegam só em tempo de execução (compose).
# Contexto do build: raiz do projeto. Subido pelo serviço "app" do docker-compose.yml.

# 1) Build: dependências completas (inclui as de desenvolvimento: vite, nitro, typescript…).
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2) Execução: só a saída do Nitro (o servidor já leva as dependências que usa em .output/server).
FROM node:26-slim
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080
WORKDIR /app
COPY --from=build /app/.output ./.output
USER node
EXPOSE 8080
STOPSIGNAL SIGTERM
CMD ["node", ".output/server/index.mjs"]
