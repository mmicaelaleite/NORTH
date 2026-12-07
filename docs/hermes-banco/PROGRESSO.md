# Progresso — atualizado pelo agente `northdb`

> Atualize ao fim de CADA tarefa: marque `[x]`, preencha **Evidência** (comandos de teste + resultado real) e **Commit** (sem git, DEC-008: `snapshot: <arquivo>` + arquivos alterados).
> Nunca marque `[x]` sem o teste da tarefa passando. Falhas e pulos ficam registrados aqui, não escondidos.
> Itens com ✅ foram feitos antes do agente começar (04/12): só verificar e registrar a evidência.


## F0 — Preparação do ambiente

- [x] **F0.1** Projeto montado no container do Hermes 👤✅  
  Evidência: 04/12/2026 — `ls -la /workspace/north/package.json` → arquivo existe (3399 bytes). Projeto montado e gravável pelo agente (via terminal; as ferramentas write_file/patch do Hermes só escrevem em /opt/data, então edições são feitas pelo terminal).
    Commit: snapshot: F0.1-20261204T192039Z.tgz · arquivos: nenhum (só verificação)
- [x] **F0.2** Pronto para o git, sem git (DEC-008)  
  Evidência: 04/12/2026 — (a) `.gitignore` já cobria `.env`, `.env.*` (com `!.env.example`), `node_modules`, `.output`, `data/pdfs/`, `data/origem/`, `data/storage/`, `*.zip`, `*.parquet`, `backups/`. Acrescentados `marketing/` e `/*.pdf` (DEC-010, provisório, aguarda o humano).
    (b) `scripts/git-ready-check.mjs` (Node puro): respeita `.gitignore` (raiz e subpastas, negação, `**`), falha com `.env` real, arquivo > 50 MB, PDF/zip, `sk-ant-…`, chave PEM, URL Postgres com senha que não seja marcador (`postgres`, `SENHA_*`, `***`…); nunca imprime o segredo.
    Antes do ajuste do `.gitignore`: FALHOU com 3 problemas (PDF da raiz + 2 PDFs em `marketing/`), 1040 arquivos / 407 MB.
    Depois: `node scripts/git-ready-check.mjs` → "Seriam versionados: 144 arquivos, 0.90 MB … OK" (exit 0).
    Teste negativo: `node --test tests/tools/git-ready-check.test.mjs` → 6/6 passando (limpo, .env real, > 50 MB, PDF/zip, segredos sem vazar valor, negação + .gitignore em subpasta).
    (c) Snapshots em `/opt/data/backups/northdb/snapshots/` (F0.1: 338 KB). Nenhum `.git` criado.
    Commit: snapshot: F0.2-20261204T192043Z.tgz · arquivos: `scripts/git-ready-check.mjs` (novo), `tests/tools/git-ready-check.test.mjs` (novo), `.gitignore` (alterado)
- [x] **F0.3** Acesso ao banco ✅  
  Evidência: 04/12/2026 — `MIGRATION_DATABASE_URL=postgresql://postgres:postgres@host.docker.internal:55432/north node scripts/db/migrate.mjs --status` → `aplicada 0001_fundacao.sql`, `aplicada 0002_auth.sql`, `aplicada 0003_north_base.sql` (exit 0).
    Criado `scripts/db/sql.mjs` (usa `pg` do projeto; transação somente leitura por padrão, `--write` para escrita; `--app` = papel north_app; `--as-user <uuid>` define `app.user_id`; `--host` troca o host; recusa host fora de host.docker.internal/localhost/127.0.0.1 e parâmetros `host`/`hostaddr` na URL; não imprime senha).
    `node scripts/db/sql.mjs --host host.docker.internal "select 1"` → `1` (exit 0).
    Host externo: `--url postgresql://…@db.exemplo.com…` → "host "db.exemplo.com" recusado. Só é permitido o banco LOCAL…" (exit 2); `--host 192.168.0.10` → recusado (exit 2); `?host=10.0.0.5` → "parâmetro "host" … não é permitido" (exit 2).
    Somente leitura: `create table x(a int)` → "cannot execute CREATE TABLE in a read-only transaction" (exit 1).
    `--app "select current_user, count(*) from north_messages"` → north_app, 0 linhas visíveis sem `app.user_id` (RLS).
    Observação: de dentro do container, `localhost:55432` não responde (ECONNREFUSED); usar `--host host.docker.internal`.
    Commit: snapshot: F0.3-20261204T192310Z.tgz · arquivos: `scripts/db/sql.mjs` (novo)
- [x] **F0.4** Testes rodando ✅  
  Evidência: 04/12/2026 — `npm test` → `tests 11 · suites 3 · pass 11 · fail 0` (voice conversation rules 2, speech detector 5, continuous voice conversation 4). Número registrado: **11**.
    `node node_modules/typescript/bin/tsc --noEmit` → exit 0, sem erros (~33 s).
    Teste do checador (F0.2), fora do `npm test`: `node --test tests/tools/git-ready-check.test.mjs` → 6/6.
    Commit: snapshot: F0.4-20261204T192355Z.tgz · arquivos: nenhum (só verificação)
- [x] **F0.5** Acesso ao app  
  Evidência: 04/12/2026 — **concluída** depois que o humano acrescentou `BETTER_AUTH_TRUSTED_ORIGINS` ao `.env` (conferido sem imprimir o valor: contém `host.docker.internal:8080`; hosts do `.env` só `localhost`) e subiu `npm.cmd run dev`.
    `curl http://host.docker.internal:8080/` → **HTTP 200**. Mailpit `:8025` → 200.
    `E2E_APP_URL=http://host.docker.internal:8080 E2E_MAILPIT_URL=http://host.docker.internal:8025 E2E_DB_HOST=host.docker.internal node tests/e2e/login-chat.e2e.mjs` → **21/21 verificações passaram** (exit 0): cadastro, senha errada 401, login, resposta da IA, gravação, histórico, isolamento A/B (API), RLS sem contexto/leitura/escrita, histórico forjado ignorado, visitante não grava, nova senha por e-mail (link reescrito para `host.docker.internal`), sessões revogadas, sair, exclusão em cascata.
    Antes (mesmo dia, app fora do ar): `curl` → HTTP 000; ajustes preventivos de DEC-011: `server.allowedHosts: ["host.docker.internal"]` em `vite.config.ts` (Vite 8.3.8 bloqueia outros hosts), `BETTER_AUTH_TRUSTED_ORIGINS` documentada no `.env.example` (Better Auth 1.7.29 recusa a origem com 403), e2e reescreve o link de nova senha para `E2E_APP_URL`. Regressão após os ajustes: `tsc --noEmit` exit 0; `npm test` 11/11; `git-ready-check` OK.
    Commit: snapshot: F0.5-20261204T192440Z.tgz · arquivos: `vite.config.ts`, `.env.example`, `tests/e2e/login-chat.e2e.mjs` (alterados)
- [x] **F0.6** Esqueleto do worker  
  Evidência: **CONCLUÍDA em 07/12/2026 (UTC; 06/12 23:07 no Windows)** — 🧪 do container verificado no roteiro Docker do Gate F0 (DEC-013), executado pelo humano em `C:\dev\north`. Saídas coladas pelo humano:
    - `docker compose down -v --remove-orphans` → containers, volume `north_north_pgdata` e rede removidos (backup do banco antigo feito antes pelo humano em `backups/antes-gate-f0-20261206-230716.sql`, pasta ignorada pelo git e pelo `.dockerignore`; o agente não leu o conteúdo).
    - `docker compose up -d --build` → 4 imagens construídas (`north-postgres:17`, `north-migrate:dev`, `north-worker:dev`, `north-app:dev`); ordem: postgres Healthy → migrate Exited → worker e app Started.
    - `docker compose ps -a` → app `Up (healthy)`, mailpit `Up (healthy)`, migrate `Exited (0)`, postgres `Up (healthy)`, worker `Up`; portas só em 127.0.0.1.
    - `docker logs north-migrate` → `aplicada: 0001_fundacao.sql` … `aplicada: 0004_f0_fundacao.sql`, `4 migration(s) aplicada(s).` (banco vazio, recriado do zero).
    - `docker logs north-worker` → `[north-worker] pronto papel=north_worker canal=north_jobs polling_ms=15000`, sem reconexões.
    - `curl.exe …/api/auth-options` → `{"google":false}` HTTP 200.
    - `docker compose stop worker` → logs `sinal de parada sinal=SIGTERM`, `encerrando`, `encerrado` (4 ms); `docker inspect … ExitCode` → **0**; `docker compose start worker` → Up (o migrate rodou de novo e saiu, sem pendências).
    Conferência do agente, de dentro do container, com tudo no Docker (sem `npm run dev`), 07/12/2026:
    - `migrate.mjs --status` → 0001–0004 `aplicada`; `GET http://host.docker.internal:8080/api/auth-options` → 200 (servido pelo `north-app`).
    - `pg_stat_activity` antes e depois dos testes → 1 conexão `north_worker`/`north-worker` `idle` em `listen north_jobs` (o container; os testes não a derrubaram).
    - `npm test` → **21/21** (os 14 anteriores + 7 de `src/lib/voice-speech.test.ts`, arquivo novo criado fora desta tarefa em 04/12 22:41, não pelo agente); `npm run test:db` → **9/9**; `npm run test:fixtures` → **6/6**; `npm run test:worker` → **5/5** com o container no ar.
    - e2e contra o `north-app` (build de produção no Docker) → **21/21** em 11 s (login, IA, RLS, Mailpit/nova senha, cascata); depois: 0 contas `@north.local`, 0 contas e 0 mensagens (banco novo; os testes limparam o que criaram).
    - `tsc --noEmit` → exit 0; `git-ready-check` → OK (174 arquivos, 1,08 MB).
    Commit (verificação): snapshot: F0.6-20261207T020903Z.tgz · arquivos: só `docs/hermes-banco/PROGRESSO.md` e `RASTREABILIDADE.md`.
    Histórico (04/12): (DEC-013: o worker só sobe depois do serviço `migrate` terminar com código 0.) **PARCIAL — código pronto e testado; faltava o 🧪 do container (só o humano tem Docker)** (04/12/2026).
    Criados: `src/worker/config.ts` (lê `WORKER_DATABASE_URL`/`WORKER_POLL_MS`, erros sem a senha), `src/worker/main.ts` (`startWorker`: conecta como `north_worker`, recusa superusuário/`BYPASSRLS`, `LISTEN north_jobs`, polling de segurança, trabalho serializado, reconexão com espera crescente até 30 s, SIGTERM/SIGINT → termina o trabalho, `UNLISTEN`, fecha a conexão, exit 0; `onWake` vazio até a F3), `docker/worker/Dockerfile` (`node:26-slim`, `npm ci --omit=dev` na imagem, `node --import ./scripts/test-loader.mjs src/worker/main.ts`), `.dockerignore`, serviço `worker` no `docker-compose.yml` (DEC-012), `WORKER_DATABASE_URL`/`WORKER_POLL_MS` no `.env.example`, scripts `worker` e `test:worker` no `package.json`.
    Testes:
    - `npm test` → **14/14** (11 anteriores + 3 de `src/worker/config.test.ts`).
    - `E2E_DB_HOST=host.docker.internal npm run test:worker` → **5/5**: processo sobe como `north_worker`, loga `pronto papel=north_worker canal=north_jobs polling_ms=500`, 1 conexão em `pg_stat_activity` com `LISTEN north_jobs`, recebe `NOTIFY` (conteúdo não vai ao log), SIGTERM → exit 0 e conexão fechada; sem URL → exit 1 com mensagem clara; com o admin (superusuário) → `recusado`, exit 1; senha errada (simula banco sem migrations) → tenta de novo (`28P01`) sem sair, SIGTERM → exit 0; API: ≥ 3 *polls*, `onWake` nunca em paralelo, `pg_terminate_backend` → reconecta e fica `pronto` de novo. Nenhuma senha nos logs.
    - Simulação da imagem sem Docker: pasta de rascunho fora do projeto só com `package.json`, `package-lock.json`, `scripts/test-loader.mjs` e `src/` + `npm ci --omit=dev` no Linux (ok, 2m35s, ~760 MB; npm pulou os *install scripts* de `onnxruntime-node`/`protobufjs`, ver DEC-012) → `node --import ./scripts/test-loader.mjs src/worker/main.ts` com `NODE_ENV=production`: `pronto` → `sinal recebido` → SIGTERM → `encerrando` → `encerrado`, **exit 0 em 16 ms**, senha fora do log.
    - Regressão: `tsc --noEmit` exit 0; `git-ready-check` OK (163 arquivos, 1,13 MB; pegou 2 URLs com senha na 1ª versão — compose com `${VAR:-padrão}` e o teste de config — corrigidas); `tests/tools/git-ready-check.test.mjs` 6/6; e2e **21/21**.
    Falta: o humano rodar `npm.cmd run db:up` e confirmar o container (pedido abaixo).
    **Autorização do humano (04/12/2026):** seguir com F0.7 e F0.8 agora; a verificação do container do worker (🧪 da F0.6) fica para o **Gate F0**, junto com a recriação do banco. F0.6 continua `[ ]` até a verificação real.
    **Ajuste no teste (04/12, preparando o Gate):** `tests/worker/worker.test.mjs` contava toda conexão `north-worker` e exigia 0 antes de começar; com o container no ar (estado normal a partir do Gate) falharia sempre, e o `pg_terminate_backend` derrubaria a conexão do container. Agora ignora as conexões `north-worker` que já existiam antes do teste (contagem, LISTEN e terminate). Prova: worker de segundo plano no ar (pid 13956, `pronto … polling_ms=15000`) → `npm run test:worker` **5/5**, o mesmo pid continua conectado depois, e o pré-existente encerrou com exit 0. Sem ele: 5/5. Snapshot antes do ajuste: `F0.6-ajuste-teste-20261204T205902Z.tgz` · arquivo: `tests/worker/worker.test.mjs` (alterado).
    Commit: snapshot: F0.6-20261204T202049Z.tgz · arquivos: `src/worker/config.ts`, `src/worker/config.test.ts`, `src/worker/main.ts`, `tests/worker/worker.test.mjs`, `docker/worker/Dockerfile`, `.dockerignore` (novos); `docker-compose.yml`, `.env.example`, `package.json`, `docs/hermes-banco/DECISOES.md` (alterados)
- [x] **F0.7** Migration de fundação `0004_f0_fundacao`  
  Evidência: 04/12/2026 — `db/migrations/0004_f0_fundacao.sql`: extensões `pg_cron` (schema `cron`) e `pg_partman` 5.5.1 (schema `partman`), `revoke all` desses schemas para `north_app`/`north_worker`; `public.north_uid()` (sql, stable, security invoker; hoje = `north_current_user_id()`, único ponto a mudar se o login mudar); `public.uuid_generate_v7()` (plpgsql, `set search_path = ''`: 48 bits de ms + versão 7 + 12 bits de fração do ms + variante RFC + 62 bits aleatórios de `gen_random_uuid()`); `public.north_unaccent(text)` imutável; configuração FTS `public.north_pt` (cópia de `portuguese` + `unaccent` antes do stem); enums `north_lifecycle`, `north_sensitivity`, `north_channel`, `north_volatility`, `north_source_authority`; comentários em português; `execute`/`usage` para `north_app`/`north_worker`.
    Antes de aplicar: teste RED (`tests/db/f0-fundacao.test.mjs` → 0/9) e ensaio da migration em transação com rollback (1ª versão falhou: `pg_catalog.overlay(... placing ...)` não aceita qualificação → corrigido antes de aplicar; a migration aplicada é a corrigida).
    `MIGRATION_DATABASE_URL=postgresql://postgres:***@host.docker.internal:55432/north node scripts/db/migrate.mjs` → `aplicada: 0004_f0_fundacao.sql`; `--status` → 0001–0004 aplicadas.
    `E2E_DB_HOST=host.docker.internal npm run test:db` → **9/9**: migration registrada; extensões instaladas (partman em `partman`); **uuid v7: 10.000 únicos, versão 7, variante RFC, tempo (ms e ms+fração) nunca decresce na ordem de geração, 9999/9999 pares estritamente crescentes, ordenar pelo uuid preserva a ordem de tempo, timestamp bate com o relógio do banco**; **`to_tsvector('public.north_pt','Ação') = to_tsvector('public.north_pt','acao')`** (ambos `'aca':1`) e `coracao` casa com “coração”; `north_unaccent` imutável e aceito em coluna gerada; `north_uid()` nulo sem contexto e = `app.user_id` com contexto; enums com os valores do plano; **`cron.schedule('…','0 6 * * *','select 1')` criou o job (banco `north`, ativo) e `cron.unschedule` removeu (0 restantes)**; app/worker sem `usage` em `cron`/`partman`.
    (1ª execução do teste do uuid falhou por erro do próprio teste — `lateral (select f())` sem referência externa é avaliado 1 vez → 1 valor; consulta corrigida para a função na lista de seleção.)
    Regressão: `npm test` 14/14; `npm run test:worker` 5/5; `tests/tools/git-ready-check.test.mjs` 6/6; `git-ready-check` OK (165 arquivos, 1,15 MB); `tsc --noEmit` exit 0; e2e **21/21**.
    Commit: snapshot: F0.7-20261204T204904Z.tgz · arquivos: `db/migrations/0004_f0_fundacao.sql`, `tests/db/f0-fundacao.test.mjs` (novos); `package.json` (script `test:db`), `docs/hermes-banco/RASTREABILIDADE.md` (alterados)
- [x] **F0.8** Fixtures de teste  
  Evidência: 04/12/2026 — `tests/helpers/db.mjs`: `adminClient()`, `appClient()` (north_app), `workerClient()` (north_worker), `withAppUser(userId, fn, {commit, role})` (transação com `app.user_id`, como o `withUser()`; rollback por padrão), `localUrl()` recusa host fora de host.docker.internal/localhost/127.0.0.1 (confere o host do `.env` **e** o de `E2E_DB_HOST`) e parâmetros `host`/`hostaddr`; erros de conexão só com o código (sem senha). `tests/helpers/users.mjs`: `createTestUsers()` → `create(rótulo)` cadastra pela API `/api/auth/sign-up/email` (sessão aberta, senha aleatória nunca impressa, e-mail `teste.<rótulo>.<carimbo>@north.local`), `signIn()`, `signOut()`, `request()`; `cleanup()` apaga **só** as contas do lote e só `@north.local` (cascata); `authRequest()` respeita o limitador do Better Auth (429 → espera `X-Retry-After`, teto 60 s).
    `E2E_APP_URL=http://host.docker.internal:8080 E2E_DB_HOST=host.docker.internal npm run test:fixtures` → **6/6**: recusa banco não local; cria 2 usuários pela API (ids UUID no banco, sessão aberta); login: senha errada 401, sair encerra, senha certa 200; **banco (north_app/RLS): A vê as próprias 2 mensagens, B vê 0 (inclusive filtrando por `user_id` de A), sem contexto 0, B não insere em nome de A (`row-level security`), update/delete de B nas linhas de A afetam 0**; **API: `/api/history` de A = 2 mensagens, de B = 0, visitante = nada**; `cleanup()` remove as 2 contas, mensagens e sessões (0 sobras) e a 2ª limpeza não apaga nada. Não chama a IA.
    Prova de que o teste pega vazamento (mutação em cópia temporária, já apagada): `withAppUser` sempre com o id de A → o teste do banco **falhou** (`actual: 2, expected: 0`); limpeza rodou mesmo com falha (0 contas `teste.%@north.local` sobrando).
    Falha real encontrada e tratada: rodando seguido de outro teste de login, o cadastro levou **HTTP 429** (Better Auth: 3 pedidos/10 s por IP em cadastro/login). O limite continua no app; a fixture passou a esperar a vez (`authRequest`). Depois: 4 execuções seguidas 6/6 (5–12 s cada). O e2e antigo (não alterado) também cai no limite se rodar colado em outro (19/21: `senha errada`/`login` → 429); após 20 s de pausa: **21/21**. Recomendação para depois: o e2e usar `authRequest` (não feito: fora do escopo da F0.8).
    Regressão: `npm test` 14/14; `npm run test:db` 9/9; `npm run test:worker` 5/5; `tests/tools/git-ready-check.test.mjs` 6/6; `git-ready-check` OK (168 arquivos, 1,17 MB; pegou URLs de exemplo `u:p@` no teste → trocadas por `u:***@`); `tsc --noEmit` exit 0; e2e 21/21; 0 contas de teste sobrando no banco.
    Commit: snapshot: F0.8-20261204T205208Z.tgz · arquivos: `tests/helpers/db.mjs`, `tests/helpers/users.mjs`, `tests/helpers/fixtures.test.mjs` (novos); `package.json` (script `test:fixtures`) (alterado)
- [x] **DEC-013** (pedido do humano, 04/12, fora da lista do PLANO) Ambiente local inteiramente no Docker + e2e sem 429  
  Evidência: 04/12/2026 —
    (1) `docker-compose.yml`: serviços novos `migrate` (one-shot, `docker/migrate/Dockerfile`) e `app` (`north-app`, `docker/app/Dockerfile`, `127.0.0.1:8080`, `.env` com hosts trocados para `db`/`mailpit`); `worker` e `app` dependem de `migrate` concluído com sucesso; `mail` com apelido de rede `mailpit`; *healthcheck* do `db` por TCP. `package.json`: `db:up` (tudo menos o app), `docker:up|down|migrate|logs`. `.dockerignore`, `.env.example`, `README.md` ("Rodando localmente"). Detalhes e motivos: DEC-013.
    (2) e2e: as 8 chamadas a `/api/auth/*` passam pelo `authRequest()` da fixture. Prova: `test:fixtures` (6/6) seguido na hora de **2 e2e colados** → **21/21 e 21/21** (30 s e 17 s; antes do ajuste o 2º teste colado dava 19/21 com 429).
    (3) Validação sem Docker:
    - `docker compose config`: o container tem o cliente `docker` mas não o plugin Compose e não tem daemon. Baixado o binário oficial do Compose **v2.32.4** para a pasta de rascunho (sha256 conferido com o publicado) → `docker-compose config --quiet` **exit 0** (com interpolação do `.env`); estrutura conferida sem imprimir segredos: serviços `db, mail, migrate, worker, app`; dependências `migrate→db healthy`, `worker→db healthy + migrate completed`, `app→db healthy + mail started + migrate completed`; portas só em `127.0.0.1` (55432, 8025, 1025, 8080); senha da URL do app = `NORTH_APP_DB_PASSWORD` e do worker = `NORTH_WORKER_DB_PASSWORD` (True/True), senhas seguras para URL; no app, `MIGRATION_DATABASE_URL`/`WORKER_DATABASE_URL`/senhas dos papéis vazias; única variável do app ainda com `localhost`: `BETTER_AUTH_URL` (correto: endereço do navegador). Nenhum host de produção no `.env`.
    - **Ensaio do build da imagem do app** (cópia do contexto respeitando o `.dockerignore`, 138 arquivos / ~1 MB, sem `.env` nem `node_modules`, na pasta de rascunho): `npm ci` (479 pacotes, 5 min; *install scripts* de `onnxruntime-node`/`protobufjs` bloqueados, sem efeito no build) + `npm run build` (vite 8.3.8 + nitro) → **OK**. Estágio final simulado: pasta só com `.output/` (**32 MB, sem `node_modules`**), `NODE_ENV=production`, `PORT=8090`, banco/SMTP com host trocado → `Listening … (all interfaces)`; comando do *healthcheck* → HTTP 200 / exit 0; `GET /` 200; **`test:fixtures` 6/6 e e2e 21/21 contra o build de produção** (IA, Mailpit, RLS, nova senha, cascata). SIGTERM → `Server closed success`, **exit 0 em 30,0 s** (pool ocioso de 30 s) → `stop_grace_period: 40s` no `app`.
    - **Ensaio do `migrate`**: pasta só com `scripts/db/migrate.mjs` + `db/migrations` + dependências de produção, ambiente limpo (`env -i`) como no container → `Nenhuma migration pendente.` exit 0. `--status` pelo caminho de sempre → 0001–0004 aplicadas.
    - Regressão: `tsc --noEmit` exit 0; `npm test` 14/14; `npm run test:db` 9/9; `npm run test:worker` 5/5; `test:fixtures` 6/6; e2e 21/21 (dev, 3 execuções) e 21/21 (build de produção); `tests/tools/git-ready-check.test.mjs` 6/6; `git-ready-check` OK (170 arquivos, 1,18 MB).
    Não verificado (exige Docker, fica para o Gate F0): build real das 3 imagens, ordem de subida, `migrate` num banco vazio (não ensaiado aqui porque o `pg_cron` só pode ser criado no banco `north`, então um banco temporário não serve), container do worker (F0.6) e do app.
    Commit: snapshot: DEC-013-20261204T212748Z.tgz · arquivos: `docker/app/Dockerfile`, `docker/migrate/Dockerfile` (novos); `docker-compose.yml`, `.dockerignore`, `.env.example`, `package.json`, `README.md`, `tests/e2e/login-chat.e2e.mjs`, `docs/hermes-banco/AGENTE.md` (+ `/opt/data/profiles/northdb/SOUL.md`, idêntico), `docs/hermes-banco/DECISOES.md`, `docs/hermes-banco/RASTREABILIDADE.md`, `docs/hermes-banco/PROGRESSO.md` (alterados)
- [x] 🛑 **Gate F0** — aprovado pelo humano em: **06/12/2026**  
  **Aprovação registrada em 07/12/2026 (UTC).** Decisão do humano junto com a aprovação: **a F1 NÃO começa agora.** Quem trabalha em seguida é o agente `northacesso` (`docs/hermes-acesso/`), a partir da A0, para fechar primeiro o acesso anônimo à IA. A **F1.1 (`north_profiles`) fica em aberto**, dependendo da decisão A2.0 do plano do `northacesso`. O `northdb` está parado até nova ordem do humano.
  Commit (git, DEC-014): a verificação da F0.6 e o registro do Gate entram juntos num commit "Gate F0 aprovado" (ver `git log`); antes disso a F0.6 tinha o snapshot F0.6-20261207T020903Z.tgz.
  **07/12/2026: todas as tarefas da F0 concluídas (F0.1–F0.8 + DEC-013); roteiro Docker do Gate executado pelo humano e conferido pelo agente (evidência na F0.6). Aguardando a aprovação do humano para marcar o Gate e começar a F1.**
  Situação (04/12/2026, atualizada após a DEC-013): F0.1–F0.5, F0.7, F0.8 e DEC-013 concluídas com evidência; F0.6 com código e testes prontos, falta o 🧪 do container. **Roteiro único do Gate (só Docker) entregue ao humano em 04/12** (substitui o anterior): recriar do zero (`docker compose down -v --remove-orphans`), subir tudo (`docker compose up -d --build`), conferir `docker compose ps -a`, logs do `north-migrate` (0001–0004 aplicadas), do `north-worker` (pronto; SIGTERM → exit 0) e o app (`/api/auth-options` 200). Depois o agente confere de dentro do container (`--status`, `test:db`, `test:fixtures`, `npm test`, `test:worker` com o container no ar, e2e contra o `north-app`, `git-ready-check`) e só então marca F0.6 e pede a aprovação do Gate.

## FL — Independência do Lovable (D14 / DEC-002) — executada em 04/12 sobre a base Postgres puro (DEC-003)

- [ ] **FL.4b** Provedor de IA de reserva 🛑  
  Evidência: —  · Commit: —
- [ ] **FL.5b** Voz em tempo real (opcional, paga) 🛑  
  Evidência: —  · Commit: —
- [ ] **FL.7b** SMTP de produção 🛑  
  Evidência: —  · Commit: —
- [ ] **FL.9b** Erros da interface no servidor  
  Evidência: —  · Commit: —
- [ ] **FL.12b** Varredura de regressão  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate FL** — aprovado pelo humano em: —

## F1 — Conversas, sessões, idempotência e voz no histórico

- [x] **F1.1** Tabela `north_profiles` — âncora de identidade (D13/DEC-001)  
  **Feito por `northacesso`** (decisão A2.0 do humano, 07/12/2026), commit: ver `docs/hermes-acesso/PROGRESSO.md` (A2.0/F1.1). Evidência: migration `0005_f1_1_north_profiles.sql`; `tests/db/f1-1-profiles.test.mjs` 10/10 (0/10 antes da migration); `grep -rn "Oi, Mi" src` vazio; e2e com perfil criado no cadastro e apagado na exclusão.
- [ ] **F1.2** Tabela `north_conversations`  
  Evidência: —  · Commit: —
- [ ] **F1.3** Tabela `north_sessions`  
  Evidência: —  · Commit: —
- [ ] **F1.4** Estender `north_messages`  
  Evidência: —  · Commit: —
- [ ] **F1.5** Idempotência no `/api/chat`  
  Evidência: —  · Commit: —
- [ ] **F1.6** Não confiar no histórico enviado pelo navegador quando há login ✅  
  Evidência: —  · Commit: —
- [ ] **F1.7** Interface mínima de conversas  
  Evidência: —  · Commit: —
- [ ] **F1.8** Voz marcada  
  Evidência: —  · Commit: —
- [ ] **F1.9** Turnos de voz com agrupamento estável  
  Evidência: —  · Commit: —
- [ ] **F1.10** Resposta sem esperar a memória  
  Evidência: —  · Commit: —
- [ ] **F1.11** Ocultar, arquivar e excluir conversa (D3 — parte 1)  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate F1** — aprovado pelo humano em: —

## F2 — LGPD e privacidade (fundação, antes de derivar qualquer dado)

- [ ] **F2.1** Inventário de dados pessoais  
  Evidência: —  · Commit: —
- [ ] **F2.2** Consentimentos 🛑  
  Evidência: —  · Commit: —
- [ ] **F2.3** Preferências de assunto  
  Evidência: —  · Commit: —
- [ ] **F2.4** Classificação de sensibilidade  
  Evidência: —  · Commit: —
- [ ] **F2.5** Orquestrador de exclusão (direito de eliminação)  
  Evidência: —  · Commit: —
- [ ] **F2.6** Exportação (direito de acesso e portabilidade)  
  Evidência: —  · Commit: —
- [ ] **F2.7** Correção pelo titular  
  Evidência: —  · Commit: —
- [ ] **F2.8** Logs sem dados pessoais  
  Evidência: —  · Commit: —
- [ ] **F2.9** Decisão: criptografia em repouso 🛑  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate F2** — aprovado pelo humano em: —

## F3 — Processamento assíncrono, rastreabilidade e Memory Writer

- [ ] **F3.1** ExecutionContext  
  Evidência: —  · Commit: —
- [ ] **F3.2** Fila em tabela `north_jobs`  
  Evidência: —  · Commit: —
- [ ] **F3.3** Disparo  
  Evidência: —  · Commit: —
- [ ] **F3.4** Worker `north-worker`  
  Evidência: —  · Commit: —
- [ ] **F3.5** Saúde dos provedores no banco  
  Evidência: —  · Commit: —
- [ ] **F3.6** Memory Writer (escritor único)  
  Evidência: —  · Commit: —
- [ ] **F3.7** Mover a extração atual para a fila  
  Evidência: —  · Commit: —
- [ ] **F3.8** Instrumentação (D8)  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate F3** — aprovado pelo humano em: —

## F4 — Chunking inteligente, embeddings e busca híbrida

- [ ] **F4.1** Escolha do modelo de embeddings (D4, gratuito) 🛑  
  Evidência: —  · Commit: —
- [ ] **F4.2** Tabela `north_chunks`  
  Evidência: —  · Commit: —
- [ ] **F4.3** Chunking inteligente  
  Evidência: —  · Commit: —
- [ ] **F4.4** Importância na ingestão (1–10)  
  Evidência: —  · Commit: —
- [ ] **F4.5** Ingestion Engine  
  Evidência: —  · Commit: —
- [ ] **F4.6** Função `north_search(...)`  
  Evidência: —  · Commit: —
- [ ] **F4.7** Re-embedding  
  Evidência: —  · Commit: —
- [ ] **F4.8** Registrar no orquestrador de exclusão (F2.5) e no inventário (F2.1)  
  Evidência: —  · Commit: —
- [ ] **F4.9** Medição de espaço  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate F4** — aprovado pelo humano em: —

## F5 — Fatos atômicos, proveniência, confiança, ciclo de vida, bi-temporalidade e deduplicação

- [ ] **F5.1** Tabela `north_facts`  
  Evidência: —  · Commit: —
- [ ] **F5.2** Proveniência:  
  Evidência: —  · Commit: —
- [ ] **F5.3** Histórico de versões:  
  Evidência: —  · Commit: —
- [ ] **F5.4** Autoridade da fonte → confiança inicial  
  Evidência: —  · Commit: —
- [ ] **F5.5** Extração de fatos com modalidade linguística  
  Evidência: —  · Commit: —
- [ ] **F5.6** Deduplicação semântica — Camada 1 (vetorial)  
  Evidência: —  · Commit: —
- [ ] **F5.7** Camada 2 — NLI e Gatilho 1 (na entrada)  
  Evidência: —  · Commit: —
- [ ] **F5.8** Máquina de estados do ciclo de vida  
  Evidência: —  · Commit: —
- [ ] **F5.9** Volatilidade e prazos  
  Evidência: —  · Commit: —
- [ ] **F5.10** Prioridade (W1 lacuna 2)  
  Evidência: —  · Commit: —
- [ ] **F5.11** Feedback negativo (W1 "Feedback Loop")  
  Evidência: —  · Commit: —
- [ ] **F5.12** Migrar `north_memories` → `north_facts`  
  Evidência: —  · Commit: —
- [ ] **F5.13** Registrar no orquestrador de exclusão e no inventário  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate F5** — aprovado pelo humano em: —

## F6 — Ranking, LGPD no ranking, Query Guardrails, MemGPT Manager e Context Injection

- [ ] **F6.1** Estudo do Context Injection (obrigatório antes de codar) 🛑  
  Evidência: —  · Commit: —
- [ ] **F6.2** Score de ranking  
  Evidência: —  · Commit: —
- [ ] **F6.3** Portão LGPD (D7), aplicado a todo item  
  Evidência: —  · Commit: —
- [ ] **F6.4** Query Guardrails  
  Evidência: —  · Commit: —
- [ ] **F6.5** MemGPT Memory Manager  
  Evidência: —  · Commit: —
- [ ] **F6.6** Context Injection Engine  
  Evidência: —  · Commit: —
- [ ] **F6.7** Remover a view de compatibilidade `north_memories`  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate F6** — aprovado pelo humano em: —

## F7 — Árvore de memória RAPTOR e Core Memory

- [ ] **F7.1** Nível 1 (Turno)  
  Evidência: —  · Commit: —
- [ ] **F7.2** Tabela `north_summaries`  
  Evidência: —  · Commit: —
- [ ] **F7.3** Nível 2 (Sessão/Dia)  
  Evidência: —  · Commit: —
- [ ] **F7.4** Nível 3 (Semana/Mês)  
  Evidência: —  · Commit: —
- [ ] **F7.5** Nível 4 (Core Memory)  
  Evidência: —  · Commit: —
- [ ] **F7.6** Narrativa evolutiva e deltas narrativos  
  Evidência: —  · Commit: —
- [ ] **F7.7** Regenerar após exclusão  
  Evidência: —  · Commit: —
- [ ] **F7.8** Agendamentos  
  Evidência: —  · Commit: —

## F8 — Tempo: ancoragem relativa, janela de contexto dinâmica, gatilhos condicionais e agenda

- [ ] **F8.1** Resolvedor de expressões temporais em pt-BR  
  Evidência: —  · Commit: —
- [ ] **F8.2** Janela de contexto dinâmica  
  Evidência: —  · Commit: —
- [ ] **F8.3** Tabela `north_scheduled_events`  
  Evidência: —  · Commit: —
- [ ] **F8.4** Gatilhos condicionais  
  Evidência: —  · Commit: —
- [ ] **F8.5** Consultas bi-temporais  
  Evidência: —  · Commit: —

## F9 — Objetivos, projetos, rotinas e máquinas de estado

- [ ] **F9.1** Tabelas  
  Evidência: —  · Commit: —
- [ ] **F9.2** Máquina de estados dos objetivos:  
  Evidência: —  · Commit: —
- [ ] **F9.3** Projetos e marcos  
  Evidência: —  · Commit: —
- [ ] **F9.4** Rotinas e padrões cíclicos  
  Evidência: —  · Commit: —
- [ ] **F9.5** Contagem regressiva de metas  
  Evidência: —  · Commit: —
- [ ] **F9.6** Conclusões vão para a camada morna  
  Evidência: —  · Commit: —
- [ ] **F9.7** Registrar no orquestrador de exclusão e no inventário  
  Evidência: —  · Commit: —

## F10 — Knowledge Graph (GraphRAG) com taxonomia fechada

- [ ] **F10.1** Taxonomia canônica (fechada e extensível)  
  Evidência: —  · Commit: —
- [ ] **F10.2** Tabelas  
  Evidência: —  · Commit: —
- [ ] **F10.3** Extração  
  Evidência: —  · Commit: —
- [ ] **F10.4** Recuperação GraphRAG  
  Evidência: —  · Commit: —
- [ ] **F10.5** Regra de cuidado (W3 §6):  
  Evidência: —  · Commit: —
- [ ] **F10.6** Grafo da base de conhecimento  
  Evidência: —  · Commit: —
- [ ] **F10.7** Registrar no orquestrador de exclusão e no inventário  
  Evidência: —  · Commit: —

## F11 — Base de conhecimento (PDFs de psicologia)

- [ ] **F11.1** Pasta de origem 👤  
  Evidência: —  · Commit: —
- [ ] **F11.2** Adaptador de armazenamento + cofre imutável  
  Evidência: —  · Commit: —
- [ ] **F11.3** Ingestão  
  Evidência: —  · Commit: —
- [ ] **F11.4** Versão nova do mesmo manual  
  Evidência: —  · Commit: —
- [ ] **F11.5** Uso na conversa  
  Evidência: —  · Commit: —

## F12 — Revisão contínua: os 3 gatilhos, fila de revisão e `/revisar`

- [ ] **F12.1** Gatilho 1 (na entrada):  
  Evidência: —  · Commit: —
- [ ] **F12.2** Gatilho 2 (no tempo)  
  Evidência: —  · Commit: —
- [ ] **F12.3** Gatilho 3 (no uso — Toque-para-Renovar)  
  Evidência: —  · Commit: —
- [ ] **F12.4** Fila de revisão contextual (injeção silenciosa)  
  Evidência: —  · Commit: —
- [ ] **F12.5** Consolidação da resposta  
  Evidência: —  · Commit: —
- [ ] **F12.6** Comando `/revisar`  
  Evidência: —  · Commit: —

## F13 — Arquivamento, retenção e camadas térmicas

- [ ] **F13.1** Camadas  
  Evidência: —  · Commit: —
- [ ] **F13.2** Viabilidade do Parquet 🛑  
  Evidência: —  · Commit: —
- [ ] **F13.3** Exportação fria  
  Evidência: —  · Commit: —
- [ ] **F13.4** Resgate transparente (waterfall)  
  Evidência: —  · Commit: —
- [ ] **F13.5** Esquecimento inteligente  
  Evidência: —  · Commit: —
- [ ] **F13.6** Exclusão LGPD na camada fria  
  Evidência: —  · Commit: —

## F14 — Auditoria e rastreabilidade de ponta a ponta

- [ ] **F14.1** Tabela `north_audit_log`  
  Evidência: —  · Commit: —
- [ ] **F14.2** Snapshot diffing  
  Evidência: —  · Commit: —
- [ ] **F14.3** Filme completo por `trace_id`  
  Evidência: —  · Commit: —
- [ ] **F14.4** Auditoria de leitura sensível  
  Evidência: —  · Commit: —
- [ ] **F14.5** Login, sessões e limites  
  Evidência: —  · Commit: —
- [ ] **F14.6** Retenção da auditoria  
  Evidência: —  · Commit: —

## F15 — Backup e integridade

- [ ] **F15.1** Estratégia 🛑  
  Evidência: —  · Commit: —
- [ ] **F15.2** Pacote diário (o que muda) 👤  
  Evidência: —  · Commit: —
- [ ] **F15.3** Cofre estático (o que nunca muda)  
  Evidência: —  · Commit: —
- [ ] **F15.4** Manifesto de integridade  
  Evidência: —  · Commit: —
- [ ] **F15.5** Teste de restauração  
  Evidência: —  · Commit: —

## F16 — Comportamento da North: avaliação contínua

- [ ] **F16.1** Suíte de cenários  
  Evidência: —  · Commit: —
- [ ] **F16.2** Avaliador  
  Evidência: —  · Commit: —
- [ ] **F16.3** Princípios como critérios  
  Evidência: —  · Commit: —
- [ ] **F16.4** Limites de segurança preservados  
  Evidência: —  · Commit: —
- [ ] **F16.5** Regressão  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate F16** — aprovado pelo humano em: —

## F17 — Preparação para produção gratuita (não executar a implantação)

- [ ] **F17.5** Saída do Lovable Cloud (dados antigos) 🛑  
  Evidência: —  · Commit: —
- [ ] 🛑 **Gate final** — aprovado pelo humano em: —

## Pedidos ao humano

| Data | Pedido | Motivo | Resolvido |
|---|---|---|---|
| 04/12/2026 | (1) Acrescentar ao `.env` a linha `BETTER_AUTH_TRUSTED_ORIGINS=http://host.docker.internal:8080`. (2) No Windows: `npm.cmd run dev` (se já estiver rodando, parar e iniciar de novo para ler o `vite.config.ts` e o `.env` novos). (3) Avisar o agente. | F0.5: o agente (container) precisa alcançar o app; o Vite bloqueia o host e o login recusa a origem sem esses ajustes. O agente não edita o `.env` (segredos). | sim (04/12: variável no `.env` e app no ar; e2e 21/21) |
| 04/12/2026 | F0.6 — no Windows, na pasta do projeto: (1) `npm.cmd run db:up` (constrói a imagem `north-worker:dev`; o 1º build baixa as dependências, alguns minutos). (2) `docker logs north-worker` — esperado: linha `[north-worker] pronto papel=north_worker canal=north_jobs polling_ms=15000`. (3) `docker compose stop worker` e depois `docker logs north-worker` (esperado: `sinal de parada sinal=SIGTERM`, `encerrando`, `encerrado`) e `docker inspect north-worker --format "{{.State.ExitCode}}"` (esperado: `0`). (4) Colar ao agente a saída de (2) e (3) (não contém segredo) e `docker compose start worker` para religar. Se o build falhar, colar o erro. | 🧪 da F0.6 exige o container; o agente não tem Docker (regra 4). | substituído pelo roteiro do Gate F0 (linha abaixo) |
| 04/12/2026 | **Gate F0** — roteiro único numerado entregue na conversa de 04/12 (recriar o banco com `docker compose down -v`, `npm.cmd run db:up`, `npm.cmd run db:migrate`, `db:status`; logs do `north-worker` antes/depois das migrations; parar/religar o worker com exit 0; `npm.cmd run dev`; colar as saídas ao agente). | 🛑 Gate F0 + 🧪 do container da F0.6 (autorização do humano de 04/12). | substituído pelo roteiro Docker (DEC-013, linha abaixo) |
| 04/12/2026 | **Gate F0 — roteiro Docker (DEC-013)**, entregue na conversa de 04/12: (1) parar o `npm.cmd run dev`; (2) `docker compose down -v --remove-orphans`; (3) `docker compose up -d --build`; (4) `docker compose ps -a`; (5) `docker logs north-migrate`; (6) `docker logs north-worker`; (7) `curl.exe` em `http://localhost:8080/api/auth-options`; (8) `docker compose stop worker` + logs + `docker inspect … ExitCode` + `docker compose start worker`; (9) colar as saídas ao agente. | 🛑 Gate F0 + 🧪 do container da F0.6, agora com tudo no Docker. | **sim — executado pelo humano em 06/12 23:07 (Windows); saídas conferidas pelo agente em 07/12 (evidência na F0.6)** |

## Bloqueios

| Data | Tarefa | O que bloqueia | Próximo passo |
|---|---|---|---|
| 04/12/2026 | F0.5 (e, pela ordem, F0.6–F0.8 e o Gate F0) | App não está no ar (`curl http://host.docker.internal:8080/` → conexão recusada) | Humano executa o pedido de 04/12; o agente roda o curl e o e2e e segue para F0.6 — **resolvido em 04/12** |
| 04/12/2026 | F0.6 (e, pela ordem, F0.7, F0.8 e o Gate F0) | 🧪 "o container `north-worker` sobe, registra pronto e termina limpo" só pode ser verificado com Docker (humano) | Humano autorizou (04/12) seguir com F0.7/F0.8 e verificar o container no Gate F0. F0.7 e F0.8 feitas; o 🧪 da F0.6 aguardava o roteiro do Gate — **resolvido em 07/12** (roteiro Docker executado; F0.6 concluída) |
