# Plano — Banco de memória evolutiva da North (PostgreSQL puro)

> Executor: agente `northdb` (ver `AGENTE.md`). Ordem obrigatória: F0 → F17.
> Fontes: `fontes/W1` (arquitetura de memória — "Identificador individual por mensagem"), `fontes/W2` (relatório de capacidades e linha temporal), `fontes/W3` (relatório de experiência e evolução).
> Cada item das fontes está mapeado para uma tarefa em `RASTREABILIDADE.md`. Nenhum item pode ficar sem tarefa.
> Legenda: 🛑 parada obrigatória (espera aprovação do humano) · 👤 ação que só o humano faz · 🧪 critério de aceite · ✅ já feito antes do plano (só verificar).
> Revisão 2 (04/12/2026): **sem Lovable e sem Supabase**. Postgres puro + Better Auth + workers próprios + custo zero de infraestrutura. Incorpora a revisão de 01/12 (D13/DEC-001, D14/DEC-002, fase FL, F17.5–F17.6), adaptada à nova base. Histórico das decisões em `DECISOES.md`.

---

## Parte A — Contexto que você precisa saber antes de começar

### A.1 Decisões já tomadas pelo dono do produto (não reabrir)

| # | Decisão |
|---|---|
| D1 | **Banco: PostgreSQL puro.** Nada de Supabase nem Lovable. O W1 foi escrito pensando em SQLite; tudo é traduzido para Postgres (tabela A.3). |
| D2 | **Conversa = cada chat que o usuário abre.** O `conversation_id` agrupa as mensagens daquele chat; o usuário pode ter quantos chats quiser. |
| D3 | **Limpar/arquivar/excluir: o usuário escolhe**, e tudo segue a LGPD, inclusive os dados derivados (resumos, fatos, embeddings, grafo). |
| D4 | **Embeddings gerados pela própria infraestrutura** (worker próprio, modelo local e gratuito). O modelo é escolhido por teste em português (F4, 🛑). |
| D5 | **Tudo roda na infraestrutura própria**: Postgres, app (Node), worker (Node), agendamentos (`pg_cron`), arquivos (adaptador de armazenamento). Em produção, o computador do dono não pode ser necessário (W2 §6). |
| D6 | **Voz é gravada no histórico**, na mesma conversa. |
| D7 | **LGPD presente em todo o ranqueamento inteligente** (o ranking nunca usa dado que a LGPD ou a escolha do usuário impedem). |
| D8 | **Custo por mensagem: decidir depois.** Só instrumente (tokens e latência por etapa); não otimize custo agora. |
| D9 | **Escopo: tudo** o que está nos documentos. |
| D10 | **Base de PDFs de psicologia:** o dono vai criar uma pasta própria. Não invente conteúdo. |
| D11 | **Login pronto (Better Auth)**: e-mail/senha, nova senha por e-mail, confirmação de e-mail opcional, Google opcional. Não mexer sem tarefa. |
| D12 | **IA: Claude primeiro, trocável.** Toda chamada passa por `generateWithAI()`; provedores no registro `src/lib/ai/providers/registry.ts`; ordem em `AI_PROVIDERS`. |
| D13 | **Identidade desacoplada do login** (`DECISOES.md` DEC-001, adaptada em DEC-003). O login pode mudar de novo; a memória não pode depender dele. **Só `north_profiles` referencia a conta de login** (`"user"(id)`); toda tabela de memória referencia `north_profiles(user_id)`; toda política RLS usa `public.north_uid()`. **Nunca** apagar e recriar usuários para migrar login (a cascata apaga a memória). |
| D14 | **Zero Lovable** (DEC-002). Nenhum serviço, pacote ou código do Lovable permanece, nem como reserva. **Executado em 04/12** (fase FL, abaixo), já sobre a base Postgres puro (DEC-003). |
| D15 | **Custo zero de infraestrutura.** Só componentes gratuitos ou open source. A IA (Claude) é o único custo aceito. Por isso a voz ao vivo paga saiu (DEC-004); a voz roda no navegador. |
| D16 | **Memória de crise = sensível, só para cuidado** (DEC-006). Relatos de ideação suicida ou autolesão são guardados como `sensitive`, com a marca `care_only`. A North **nunca** cita o assunto por iniciativa própria; o dado só ajusta o tom (mais acolhimento, menos cobrança). O encaminhamento (CVV 188, SAMU 192) continua obrigatório. |
| D17 | **Toda conversa é memorizada e processada pelo pipeline** (DEC-007). Cada conversa passa por ingestão, extração, consolidação, compactação (resumos F7) e arquivamento térmico (F13), sem prazo de expiração enquanto a conta existir. Nada é descartado por idade; dado antigo só sai do centro da conversa (HOT → WARM → COLD). Os direitos do titular e os consentimentos (F2) continuam valendo. |

### A.2 Estado atual verificado (04/12/2026)

- Projeto: `/workspace/north` (= `Documentos\north-projeto` no Windows). TanStack Start + React 19 + TypeScript + Vite; servidor Node via Nitro. **Sem nenhuma dependência de Lovable ou Supabase.**
- Infra local (`docker-compose.yml`, projeto `north`): `north-postgres` (Postgres 17.12 + `vector 0.8.7`, `pg_cron 1.6`, `pg_partman 5.5`, `pgcrypto`, `pg_trgm`, `unaccent`; porta `55432`) e `north-mailpit` (SMTP `1025`, web `8025`). **Não há `pgmq`, `pg_net` nem `uuidv7()` nativo**: o plano usa equivalentes em Postgres puro.
- Migrations em `db/migrations/`, aplicadas por `scripts/db/migrate.mjs` (controle em `north_meta.schema_migrations`, com checksum):
  - `0001_fundacao`: extensões `pgcrypto`, `vector`, `pg_trgm`, `unaccent`; papéis `north_app` e `north_worker` (sem `BYPASSRLS`); função `north_current_user_id()` (lê `app.user_id`); trigger `set_updated_at()`.
  - `0002_auth`: tabelas do Better Auth (`"user"`, `session`, `account`, `verification`, `"rateLimit"`), IDs UUID.
  - `0003_north_base`: `north_messages` (id, user_id, role `user|north`, content, created_at) e `north_memories` (kind `objetivo|desafio|decisao|conquista|contexto`, summary; `unique(user_id, kind, summary)`), ambas com RLS por `north_current_user_id()` e FK para `"user"(id) on delete cascade`.
- Servidor: `src/server/db.ts` (`withUser`), `src/server/auth.ts` (Better Auth, `sessionUser`), `src/server/mail.ts` (SMTP). Rotas: `/api/auth/*`, `/api/chat`, `/api/history`, `/api/auth-options`, `/api/voice-config`.
- `/api/chat`: identidade pela sessão; com login, o contexto vem **só** do banco (30 mensagens + 25 memórias); **espera** gravar a troca e extrair memórias (2ª chamada de IA) **antes** de responder; a resposta não é streaming de verdade.
- `ConversationContext.tsx`: histórico único (sem conversas), via `/api/history`; saudações com nome fixo **"Oi, Mi."**; "limpar" só limpa a tela; sair da conta limpa a tela.
- Voz: **só a voz no navegador** (transcrição do navegador ou Whisper local → `/api/chat` com `voice: true` → fala do navegador). É gravada como mensagem comum, **sem marcar que foi falada**. `src/lib/voice-transcripts.ts` existe e tem teste, mas **não é usado**.
- IA: registro com `claude` (modelo por tarefa: `ANTHROPIC_CHAT_MODEL`, `ANTHROPIC_MEMORY_MODEL`) e `openai_compat` (qualquer API compatível com a da OpenAI). Circuito de falhas **em memória do processo**.
- Testes: `npm test` (11 testes unitários passando); `tests/e2e/login-chat.e2e.mjs` (21 verificações passando: login, conversa, RLS, nova senha, exclusão em cascata), contra o servidor de desenvolvimento **e** o build de produção.
- Sem idempotência: reenvio pode duplicar mensagens.

### A.3 Tradução do W1 (SQLite) para PostgreSQL puro

| W1 cita | Neste projeto |
|---|---|
| SQLite / `.db` / "unified_messages" | Postgres; `north_messages` estendida (o nome `unified_messages` do W1 é conceitual) |
| sqlite-vec / FAISS | **pgvector** (`vector`, índice **HNSW** `vector_cosine_ops`; filtros com `hnsw.iterative_scan`) |
| FTS5 | **`tsvector`** com dicionário `portuguese` + `unaccent` (índice GIN) e **`pg_trgm`** para nomes próprios e códigos |
| Worker em background / Continuous Stream | **Fila em tabela** `north_jobs` (`FOR UPDATE SKIP LOCKED` + `LISTEN/NOTIFY`) + **worker Node** próprio (container Linux) |
| Cron job diário "às 03h00" | **pg_cron**: 03:00 America/Sao_Paulo = **06:00 UTC** (o cron do banco usa UTC). Os jobs agendados só **enfileiram** trabalho em `north_jobs` |
| Arquivos Parquet (camada COLD) | **Adaptador de armazenamento** (dev: pasta local/volume; produção: S3 compatível gratuito, ex.: Cloudflare R2), arquivos Parquet mensais por usuário. Viabilidade na F13 (🛑) |
| Cofre `/vault/pdfs/{sha256}.pdf` | Adaptador de armazenamento, caminho `vault/pdfs/{sha256}.pdf` |
| SQLCipher (criptografia do `.db`) | Criptografia do disco do servidor (volume cifrado do provedor ou LUKS) + **pgcrypto** para colunas, se decidido (F2.9 🛑) + backups criptografados (F15) |
| Tabela `users` / `password_hash` | Tabela **`"user"`** + `account.password` (hash) do Better Auth (já existe; não recriar) |
| Tabela `auth_sessions` / rotação de token / detecção de reuso | Tabela **`session`** do Better Auth (`ipAddress`, `userAgent`, `expiresAt`); eventos de segurança e detecção de abuso via *hooks* do Better Auth (F14.5) |
| UUIDv7 | Função `public.uuid_generate_v7()` em PL/pgSQL (F0.7) |
| `trace_id` no "middleware" | Gerado no servidor (`/api/chat`, `/api/voice-turns`), gravado nas linhas e no payload dos jobs |
| Segredos | Variáveis de ambiente do servidor e do worker (nunca no banco, nunca com prefixo `VITE_`) |
| Backup `.tar.zst` / HD externo | Container de backup: `pg_dump` → SHA-256 → Zstandard → criptografia → adaptador de armazenamento (F15) |

### A.4 Convenções obrigatórias do esquema

- **Prefixo `north_`** em toda tabela nova, no schema `public`.
- **Chave primária** `id uuid default public.uuid_generate_v7()` (ordenável no tempo).
- **Toda tabela com dado de usuário** (D13):
  - `user_id uuid not null references public.north_profiles(user_id) on delete cascade` (só `north_profiles` referencia `"user"(id)`);
  - `alter table … enable row level security`;
  - política `for all to north_app, north_worker using (user_id = public.north_uid()) with check (user_id = public.north_uid())`;
  - `grant select, insert, update, delete … to north_app, north_worker` (só o necessário);
  - índice começando por `user_id`.
- **Toda linha criada por processamento:** `trace_id uuid` e, quando houver, `source_message_ids uuid[]` ou tabela de proveniência.
- **Colunas de ciclo de vida** (fatos, chunks, arestas, resumos): `lifecycle_status north_lifecycle not null default 'ACTIVE'` (enum `ACTIVE | NEEDS_REVIEW | SUPERSEDED | ARCHIVED`), `valid_from timestamptz`, `valid_until timestamptz`.
- **Sensibilidade** (LGPD): `sensitivity north_sensitivity not null default 'normal'` (enum `normal | personal | sensitive`; `sensitive` = categorias do art. 11: saúde, vida sexual, religião, opinião política, origem racial/étnica, dados genéticos/biométricos, filiação sindical).
- **`created_at timestamptz not null default now()`** e, quando mutável, `updated_at` com o trigger `set_updated_at`.
- **Comentário SQL** (`comment on …`) em português em cada tabela e coluna não óbvia.
- **Funções:** `security invoker` por padrão. `security definer` só quando indispensável (ex.: agendamento que enfileira jobs de vários usuários), com `set search_path = ''`, sem devolver dado de usuário, e testada.
- **Código do servidor:** dado de usuário só dentro de `withUser(userId, …)`. O worker usa o mesmo padrão por job (`app.user_id` = dono do job), conectado como `north_worker`.

### A.5 Arquitetura-alvo (W1 "Possível arquitetura")

```
Mensagem (texto/voz) ─► /api/chat ─► grava (idempotente) ─► responde ao usuário      ← caminho rápido (app)
                                         │
                                         └─► north_jobs: "ingest" (com trace_id) + NOTIFY ← caminho assíncrono
                                                  │
  north-worker (Node) ─► Ingestion Engine ─► Intelligent Chunking ─► Embeddings (modelo local)
        │                                                    │
        │                     Fact Extraction (+modalidade, autoridade) ─► Dedup/NLI + Gatilho de Entrada
        ├──► RAPTOR Memory Tree (diário → semanal → Core Memory)    ├──► Knowledge Graph (predicados canônicos)
        └──► Objetivos/Projetos/Rotinas (máquinas de estado)        └──► Eventos/Gatilhos condicionais

Na próxima mensagem (app):
  Router temporal ─► Hybrid Retrieval (vetor + lexical + metadados + RRF) ─► Ranking (recência, importância,
  confiança, relevância × portão LGPD) ─► Query Guardrails ─► Context Injection (Core Memory + janela + itens
  com proveniência + 1 pendência de revisão) ─► generateWithAI()

Agendado (pg_cron enfileira em north_jobs; o worker executa): Gatilho de Tempo (03:00), resumos RAPTOR,
arquivamento térmico, retenção de auditoria, verificação de integridade. Backup: container próprio.
```

**Regra de ouro do W1:** RAPTOR e MemGPT **não** podem ser dois sistemas independentes resumindo e modificando as mesmas informações. Nesta arquitetura, só o **Memory Writer** (F3.6) escreve memória derivada. O RAPTOR (F7) produz resumos pelo Memory Writer. O MemGPT Manager (F6) só **lê, seleciona e propõe** promoções, que também passam pelo Memory Writer.

---

## Parte B — Fases

Formato de cada tarefa: **ID — título** · *Origem* · o que fazer · 🧪 aceite.

---

### F0 — Preparação do ambiente

**Objetivo:** você conseguir aplicar migrations, rodar testes e alcançar o app e o banco locais com segurança.

- **F0.1 👤 Projeto montado no container do Hermes.** ✅ Já feito (`/workspace/north`). 🧪 `ls /workspace/north/package.json` funciona.
- **F0.2 Pronto para o git, sem git (DEC-008).** **Não** rode `git init`. (a) Confira que o `.gitignore` cobre `.env`, `.env.*` (exceto os `.example`), `node_modules`, `.output`, `data/pdfs/`, `data/origem/`, `data/storage/`, `*.zip`, `*.parquet`, `backups/`. (b) Crie `scripts/git-ready-check.mjs` (Node puro, sem dependências): percorre o projeto respeitando o `.gitignore` e **falha** se encontrar `.env` real, arquivo > 50 MB, PDF/zip fora de pasta ignorada, ou padrões de segredo (`sk-ant-`, `BEGIN PRIVATE KEY`, `postgresql://…:senha@`); imprime o tamanho total que seria versionado. (c) Tire o primeiro snapshot (regra 15 do `AGENTE.md`). 🧪 `node scripts/git-ready-check.mjs` passa; o snapshot existe em `/opt/data/backups/northdb/snapshots/`. Quando o humano liberar o git, seguir `GIT-LANCAMENTO.md`.
- **F0.3 Acesso ao banco.** ✅ O executor `scripts/db/migrate.mjs` já existe. Confirme o comando do `AGENTE.md` §2.2 com `--status`. Crie `scripts/db/sql.mjs "<consulta>"` (diagnóstico, usando o `pg` do projeto), que **recusa** qualquer host que não seja `host.docker.internal`, `localhost` ou `127.0.0.1`. 🧪 `--status` lista as 3 migrations; `sql.mjs "select 1"` retorna 1; apontar para outro host falha com mensagem clara.
- **F0.4 Testes rodando.** ✅ `npm test` usa `scripts/test-loader.mjs`. 🧪 11 testes passando; registre o número.
- **F0.5 Acesso ao app.** Com o humano rodando `npm.cmd run dev`, teste `curl http://host.docker.internal:8080/`. Se o Vite recusar o host (403 / "Blocked request"), acrescente `allowedHosts: ["host.docker.internal"]` ao `server` de `vite.config.ts` e peça ao humano para reiniciar. Depois rode o e2e de dentro do container (comando no `AGENTE.md` §2.2). 🧪 HTTP 200 e e2e 21/21.
- **F0.6 Esqueleto do worker.** Crie:
  - `src/worker/main.ts`: processo Node que conecta como `north_worker` (`WORKER_DATABASE_URL`), escuta `LISTEN north_jobs`, faz *polling* de segurança e encerra limpo com SIGTERM;
  - `docker/worker/Dockerfile`: Linux, Node LTS, `npm ci` **dentro da imagem**, roda o worker com o TypeScript nativo do Node e o alias `@/` (reaproveite a lógica de `scripts/test-loader.mjs`);
  - o serviço `worker` no `docker-compose.yml` (👤 o humano sobe com `npm.cmd run db:up`). É a única alteração permitida no compose nesta fase; registre em `DECISOES.md`;
  - em `.env.example`: `WORKER_DATABASE_URL` (papel `north_worker`).
  🧪 O container `north-worker` sobe, registra "pronto" no log e termina limpo ao parar.
- **F0.7 Migration de fundação `0004_f0_fundacao`.**
  - Extensões `pg_cron` e `pg_partman`.
  - Função `public.north_uid()` (D13): hoje devolve `public.north_current_user_id()`; é o **único** ponto a mudar se o login mudar. Toda política nova usa `north_uid()`.
  - Função `public.uuid_generate_v7()` (48 bits de timestamp em ms + versão 7 + variante + aleatório).
  - Função imutável `public.north_unaccent(text)` (wrapper de `unaccent` para colunas geradas).
  - Configuração FTS `public.north_pt` (copia `portuguese` + `unaccent`).
  - Enums: `north_lifecycle`, `north_sensitivity`, `north_channel` (`text | voice_browser | voice_live`), `north_volatility` (`EPHEMERAL | SHORT_TERM | MEDIUM_TERM | LONG_TERM | PERMANENT`), `north_source_authority` (`PRIMARY_DOCUMENT | DIRECT_STATEMENT | INFERENCE_HYPOTHESIS | AI_ASSUMPTION`).
  🧪 `uuid_generate_v7()` gera 10.000 valores únicos e em ordem crescente de tempo; `to_tsvector('public.north_pt','Ação')` = `to_tsvector('public.north_pt','acao')`; um `cron.schedule(...)` de teste funciona e é removido.
- **F0.8 Fixtures de teste.** `tests/helpers/users.mjs`: cria e autentica usuários de teste pela API `/api/auth/*` (como o e2e) e os remove ao final. `tests/helpers/db.mjs`: cliente admin e cliente `north_app` com contexto de usuário. 🧪 Cria 2 usuários, faz login e confirma que um não lê dados do outro (API e banco).
- 🛑 **Gate F0:** reporte o ambiente funcionando (cada 🧪 com evidência). Peça ao humano para recriar o banco do zero (`docker compose down -v`, `npm.cmd run db:up`, `npm.cmd run db:migrate`) e confirme que todas as migrations reaplicam sem erro.

---

### FL — Independência do Lovable (D14 / DEC-002) — executada em 04/12 sobre a base Postgres puro (DEC-003)
*Origem: decisão D14. A maior parte foi feita antes do agente começar. As tarefas abertas abaixo são do agente, depois do Gate F0 e antes da F1.*

| Tarefa original (01/12) | Situação em 04/12 |
|---|---|
| FL.1 Inventário de dependências | ✅ Inventário feito; resultado no item FL.12 (varredura) |
| FL.2 Build sem o pacote do Lovable | ✅ `vite.config.ts` à mão (Tailwind, tsconfig-paths, TanStack Start, React, Nitro `node-server`); build de produção testado (e2e 21/21) |
| FL.3 Clientes Supabase próprios | ✅ **Superado (DEC-003):** sem Supabase. `src/integrations/` removido; banco via `src/server/db.ts` |
| FL.4 🛑 IA sem Lovable | ✅ Lovable removido; Claude principal; registro de provedores + `openai_compat` prontos. **Aberto: FL.4b** |
| FL.5 🛑 Voz ao vivo sem Lovable | ✅ Gateway removido. **Aberto: FL.5b** (DEC-004) |
| FL.6 Google sem broker do Lovable | ✅ Google nativo do **Better Auth** (aparece só com `GOOGLE_CLIENT_ID/SECRET`) |
| FL.7 🛑 E-mails de autenticação próprios | ✅ SMTP próprio (dev: Mailpit, testado). **Aberto: FL.7b** |
| FL.8 Variáveis e segredos | ✅ `.env.example` novo, sem `LOVABLE_*`/`SUPABASE_*`; segredos só no servidor |
| FL.9 Relato de erros próprio | ⚠️ Parcial: `src/lib/error-reporting.ts` registra no console. **Aberto: FL.9b** |
| FL.10 🛑 Hospedagem própria | Movida para a **F17.1** (custo zero, D15) |
| FL.11 Repositório e documentação | ✅ `AGENTS.md` sem bloco do Lovable; `README.md` reescrito; `INSTALACAO.txt`, `bun.lock` e `bunfig.toml` removidos |
| FL.12 Varredura final | ✅ Sem `@lovable.dev/*` nem `@supabase/*` no `package.json`; `grep -rniI "lovable\|supabase"` só acha textos históricos de documentação/migration. **Verificar de novo: FL.12b** |

- **FL.4b 🛑 Provedor de IA de reserva.** Proponha em `DECISOES.md` se haverá reserva para o Claude (ex.: `openai_compat` com um provedor gratuito para testes, ou pago em produção), com custo, privacidade (LGPD: provedores gratuitos que treinam com dados **não** podem receber conversas reais) e risco. Só configura `.env.example`/documentação; não muda código. **Pare para aprovação.** 🧪 Com `AI_PROVIDERS=claude,openai_compat` e o Claude indisponível (chave inválida em teste), a reserva responde.
- **FL.5b 🛑 Voz em tempo real (opcional, paga).** Registrado em DEC-004: a voz ao vivo saiu por custo (D15); a voz no navegador é a principal. Se o humano quiser voz em tempo real no futuro, proponha um provedor direto (chave só no servidor, token efêmero), entrando antes da voz do navegador e caindo nela em falha, com o canal `voice_live` já reservado. **Não implemente sem aprovação.**
- **FL.7b 🛑 SMTP de produção.** Proponha o serviço gratuito (Brevo ou Resend) e o domínio de envio, com modelos de e-mail em pt-BR no tom da North (os textos atuais estão em `src/server/auth.ts`). **Pare para decisão.** 🧪 Em dev, os e-mails novos chegam ao Mailpit com o modelo novo e os links funcionam.
- **FL.9b Erros da interface no servidor.** `src/lib/error-reporting.ts` passa a enviar para `/api/client-errors`, que grava em `north_client_errors` (`user_id` opcional, rota, tipo, mensagem **sem conteúdo do usuário**, `trace_id`, `created_at`; RLS sem leitura pelo usuário; retenção de 30 dias via `pg_cron`). Serviço externo (ex.: Sentry) só com decisão registrada. 🧪 Um erro forçado na tela gera uma linha sem dado pessoal.
- **FL.12b Varredura de regressão.** 🧪 `grep -rniI "lovable\|supabase" --exclude-dir={node_modules,.output,docs}` sem uso real em código; `package.json` sem `@lovable.dev/*` nem `@supabase/*`; `tsc`, `npm test` e e2e passam.
- 🛑 **Gate FL:** decisões FL.4b, FL.5b e FL.7b registradas; FL.9b e FL.12b testadas.

---

### F1 — Conversas, sessões, idempotência e voz no histórico
*Origem principal: W1 ("O que não temos", "Idempotência"), W2 §4.2, §5.2, §10 (itens 1–4), W3 §10 (item 1), D2, D6.*

- **F1.1 Tabela `north_profiles` — âncora de identidade (D13/DEC-001).** Colunas: `user_id` (PK, FK para `"user"(id)`, cascade), `display_name`, `timezone` (default `America/Sao_Paulo`), `locale` (default `pt-BR`), `created_at`, `updated_at`. É a **única** tabela que referencia a conta de login.
  - **Criação automática:** trigger `after insert on "user"` cria o perfil (à prova de falha: nunca pode bloquear o cadastro; erro vira log sem dado pessoal) + backfill dos usuários existentes.
  - **Reapontar as FKs:** `north_messages` e `north_memories` passam a referenciar `north_profiles(user_id)` (não mais `"user"(id)`), e as políticas RLS passam a usar `north_uid()`.
  - **Saudações:** com nome, usam `display_name`; sem nome, uma saudação neutra. **Remova o "Mi" fixo** de `ConversationContext.tsx`.
  *Origem: DEC-001; análise do código.* 🧪 Cadastro cria o perfil; excluir a conta apaga em cascata `"user" → north_profiles → tabelas` (e2e); nenhuma tabela além de `north_profiles` tem FK para `"user"` (consulta ao catálogo); usuário com nome vê o próprio nome; `grep -rn "Oi, Mi" src` vazio.
- **F1.2 Tabela `north_conversations`.** `id`, `user_id`, `title` (gerado depois, editável), `status` (`active | hidden | archived`), `created_at`, `last_message_at`, `hidden_at`, `archived_at`, `topic_hint` (texto curto preenchido depois pelo Ingestion Engine). Índice `(user_id, last_message_at desc)`. RLS. 🧪 CRUD só do próprio usuário.
- **F1.3 Tabela `north_sessions`.** Uma sessão é **uma visita contínua ou uma chamada de voz** dentro de uma conversa: `id`, `user_id`, `conversation_id`, `channel north_channel`, `started_at`, `ended_at`, `client_info jsonb` (navegador/dispositivo, **sem IP**). *Origem: W1 "north_conversations + sessões"; W3 §10 item 1.* 🧪 Cada abertura de chat ou chamada cria uma sessão; ao fechar, `ended_at` é preenchido.
- **F1.4 Estender `north_messages`.** Novas colunas: `conversation_id` (FK), `session_id` (FK, opcional), `channel north_channel default 'text'`, `client_message_id uuid` (**chave de idempotência**, gerada no navegador), `reply_to uuid` (a resposta da North aponta para a mensagem do usuário), `voice_turn_id text` (ID estável do turno de voz), `voice_start_ms int`, `voice_end_ms int`, `trace_id uuid`. Restrição `unique (user_id, client_message_id)`. Índice `(user_id, conversation_id, created_at)`.
  **Backfill:** para cada usuário com mensagens, crie uma conversa "Conversa inicial" e associe as mensagens existentes a ela. Depois, `conversation_id not null`.
  🧪 O backfill preserva todas as mensagens e a ordem; `not null` aplicado; e2e e testes antigos continuam passando.
- **F1.5 Idempotência no `/api/chat`.** A requisição passa a levar `conversation_id` e `client_message_id`. O servidor:
  1. grava a mensagem do usuário com `insert … on conflict (user_id, client_message_id) do nothing`, **ao chegar** (W2 §5.1: uma interrupção não perde a fala);
  2. se já existir **resposta** (`reply_to` = essa mensagem), devolve a resposta gravada **sem chamar a IA de novo**;
  3. se existir a mensagem sem resposta, gera a resposta uma única vez (trava por linha: `select … for update` na mensagem).
  *Origem: W1 §3 "Não existe idempotência"; W3 §5.5.* 🧪 Enviar a mesma requisição 3 vezes (inclusive em paralelo) resulta em 1 mensagem do usuário, 1 resposta e 1 chamada de IA (contada pelo log `[north-ai]`).
- **F1.6 Não confiar no histórico enviado pelo navegador quando há login.** ✅ Já implementado (o e2e verifica). Com `conversation_id`, o contexto passa a vir **só da conversa atual**. 🧪 O teste de "histórico forjado" do e2e continua passando, agora por conversa.
- **F1.7 Interface mínima de conversas** (no estilo existente, sem mudar a identidade visual). Inclui: **"Nova conversa"**; **lista das conversas** (título ou prévia, data relativa); **trocar de conversa**; o histórico aberto carrega as 200 mensagens mais recentes **daquela** conversa e rola até a última. Endpoints novos: `GET/POST /api/conversations` e `GET /api/history?conversation_id=`. Tudo dentro do `ConversationContext`, que continua sendo a fonte única. *Origem: D2; roadmap "Manter a conversa guardada e abrir o histórico na última mensagem".* 🧪 Criar 2 conversas, trocar entre elas, recarregar a página: cada uma mostra só as próprias mensagens.
- **F1.8 Voz marcada.** Mensagens que vêm de `talk()` (`voice: true`) são gravadas com `channel = 'voice_browser'` na conversa ativa. 🧪 A mensagem e a resposta de voz ficam na mesma conversa, com o canal certo.
- **F1.9 Turnos de voz com agrupamento estável** (regras de voz do `AGENTE.md` §2.10). Ligue `collectVoiceFragment`/`voiceTurnText` às legendas do `VoiceCall`, agrupando por falante e tempo relativo à sessão. Cada turno concluído é gravado uma vez (`voice_turn_id` estável; correção tardia **atualiza** o mesmo turno, sem criar outro) na conversa ativa, por `/api/voice-turns`, autenticado e idempotente por `(user_id, voice_turn_id)`. O canal `voice_live` fica reservado para um provedor de voz em tempo real no futuro. 🧪 Teste unitário com deltas fora de ordem e uma correção tardia → 1 turno por fala; teste de integração → os turnos aparecem no histórico da conversa ativa, nenhuma conversa nova é criada.
- **F1.10 Resposta sem esperar a memória.** Separe o caminho rápido do lento: o `/api/chat` grava, responde e **só depois** dispara o processamento de memória. Até a F3 existir, a extração atual roda **sem bloquear a resposta** (*fire-and-forget* com captura de erro). Meça e registre a latência antes e depois. *Origem: análise do código (latência).* 🧪 O tempo até a resposta não inclui a extração (medido em 10 mensagens).
- **F1.11 Ocultar, arquivar e excluir conversa (D3 — parte 1).** Ações na interface e endpoints: **ocultar** (some da lista, continua usável na memória), **arquivar** (sai do contexto ativo, consultável no modo histórico) e **excluir** (apaga a conversa e as mensagens; os derivados entram na F2.5). "Limpar a conversa" passa a perguntar qual das três opções a pessoa quer, com texto claro sobre a diferença. *Origem: W2 §4.2 "limpar não equivale a apagar"; §10 item 4; D3.* 🧪 Cada ação tem o efeito descrito no banco; excluir remove de fato as linhas.
- 🛑 **Gate F1:** demonstração de ponta a ponta (texto, voz e conversas múltiplas) + relatório de latência. O humano testa no navegador.

---

### F2 — LGPD e privacidade (fundação, antes de derivar qualquer dado)
*Origem: W1 "Multi-Tenancy", "Isolamento Estrito", "Data-at-Rest", "Sanitização"; W2 §4.2; W3 §9 e §11.9; D3, D7.*

- **F2.1 Inventário de dados pessoais.** Crie `docs/hermes-banco/LGPD-INVENTARIO.md`: para cada tabela atual e futura (inclusive as do login), o que guarda, a base legal pretendida, se pode conter dado sensível (art. 11), retenção, quem acessa e como se apaga. Atualize a cada fase nova. 🧪 O documento cobre 100% das tabelas de `public`.
- **F2.2 Consentimentos.** Tabela `north_consents`: `user_id`, `purpose` (`memory_basic`, `memory_long_term`, `sensitive_memory`, `voice_storage`, `knowledge_personalization`), `granted bool`, `granted_at`, `revoked_at`, `policy_version`. Função `north_has_consent(purpose)` (usa `north_current_user_id()`). Na interface, um aviso simples na primeira vez ("Posso lembrar do que você me contar para te acompanhar melhor?"), com escolha, mais um lugar para revisar depois. **Sem consentimento de memória**, a North conversa normalmente, mas não deriva memória de longo prazo. 🛑 **O texto do pedido de consentimento precisa ser aprovado pelo humano.** 🧪 Com consentimento revogado, nenhum job deriva dados novos daquele usuário.
- **F2.3 Preferências de assunto.** Tabela `north_topic_preferences`: `user_id`, `topic` (texto e embedding, preenchido na F4), `rule` (`do_not_bring_up` | `ask_before`), `created_at`. Quando a pessoa diz que não quer retomar um assunto, ele vira `do_not_bring_up`. *Origem: W3 §11.9.* 🧪 Um assunto marcado nunca entra no contexto injetado (testado na F6).
- **F2.4 Classificação de sensibilidade.** Defina como cada item derivado recebe `sensitivity` na ingestão (classificador via `generateWithAI()` com critérios do art. 11, saída validada por schema Zod). Dado `sensitive` exige o consentimento `sensitive_memory` para ser usado no ranking. 🧪 Conjunto de 30 frases rotuladas → precisão registrada; erros listados.
  **Crise (D16/DEC-006):** ideação suicida ou autolesão → `sensitive` + `care_only = true`. Item `care_only` nunca entra como conteúdo no contexto; o Context Injection (F6) só recebe um sinal de tom ("acolher, não cobrar"). 🧪 Uma mensagem de crise gera item `care_only`; a busca não devolve o texto; o sinal de tom aparece.
- **F2.5 Orquestrador de exclusão (direito de eliminação).** Função ou serviço `north_delete_user_data(scope)`, com `scope` = conversa | período | tudo. Apaga mensagens **e todos os derivados que dependem só delas**: chunks, embeddings, fatos (quando todas as fontes foram apagadas; fato com outras fontes perde só a proveniência apagada e é reavaliado), resumos (marcados para regeneração), arestas do grafo, eventos, jobs pendentes e arquivos frios (F13). Registra o pedido em `north_deletion_requests` (sem o conteúdo apagado). "Tudo" = excluir a conta (`delete from "user"`, que já cascateia) + arquivos fora do banco. Toda tabela nova das fases seguintes **precisa** se registrar no orquestrador; isso é critério de aceite de cada fase. 🧪 Depois de excluir uma conversa, nenhuma linha em nenhuma tabela `north_*` referencia aquelas mensagens.
- **F2.6 Exportação (direito de acesso e portabilidade).** Endpoint autenticado que gera um JSON com todos os dados do usuário (conta sem segredos, mensagens, conversas, fatos com proveniência, objetivos, preferências, consentimentos). 🧪 O export contém tudo o que o inventário lista, nada de outro usuário e nenhum hash de senha ou token.
- **F2.7 Correção pelo titular.** Endpoint para corrigir ou invalidar um fato ("isso não é verdade"), que gera o evento `corrected_by_user` (F5.3) e passa o fato a `SUPERSEDED`. *Origem: W1 "corrigido pelo usuário"; W3 §11.8.* (A implementação completa depende da F5; aqui ficam o contrato e o endpoint.)
- **F2.8 Logs sem dados pessoais.** Revise todos os `console.*` do servidor e do worker: só IDs, nunca conteúdo, e-mail ou token. Crie `src/lib/safe-log.ts` e um teste que falha se um log de servidor contiver um padrão de e-mail ou token. *Origem: W1 "Sanitização (PII Masking)".* 🧪 Teste passando; log de uma sessão de teste sem conteúdo de mensagem.
- **F2.9 🛑 Decisão: criptografia em repouso.** O W1 pede proteção contra acesso físico (SQLCipher). Avalie e documente em `DECISOES.md`: (a) criptografia de disco no servidor de produção (volume cifrado do provedor gratuito ou LUKS); (b) criptografia de coluna com `pgcrypto` para o `content` das mensagens (prós: proteção extra; contras: quebra FTS/embeddings no banco e exige gestão de chave). **Não implemente sem aprovação.**
- 🛑 **Gate F2:** inventário, consentimento (texto aprovado), exclusão e exportação testados.

---

### F3 — Processamento assíncrono, rastreabilidade e Memory Writer
*Origem: W1 "Continuous Stream (Analisar para usar como scheduled)", "Context Propagation com trace_id e correlation_id", "Rastreabilidade por trace_id", "Multi-Tenancy … ExecutionContext"; W2 §3.2 (circuit breaker por processo), §6 (independente do PC); D5.*

- **F3.1 ExecutionContext.** Todo processamento leva `{ user_id, session_id | 'SYSTEM_WORKER', trace_id, correlation_id }`. O `trace_id` (UUIDv7) nasce no `/api/chat` e no `/api/voice-turns`, é gravado na mensagem e viaja no payload dos jobs. O `correlation_id` liga as etapas de um mesmo processamento em cadeia. 🧪 Uma consulta por `trace_id` devolve a mensagem e tudo o que ela gerou (validado de novo na F14).
- **F3.2 Fila em tabela `north_jobs`** (Postgres puro, sem extensão):
  - **Colunas:** `id` (UUIDv7), `user_id` (FK cascade; nulo só para jobs de sistema), `queue` (`ingest | embed | extract | summarize | maintenance`), `payload jsonb`, `dedupe_key text` (`unique (queue, dedupe_key)`, para idempotência), `status` (`pending | running | done | failed | dead`), `attempts`, `max_attempts default 3`, `run_at`, `locked_at`, `locked_by`, `last_error` (sem conteúdo pessoal), `trace_id`, `correlation_id`, `created_at`.
  - **Funções:** `north_enqueue(...)` (que faz `pg_notify('north_jobs', queue)`) e `north_claim_jobs(queue, limit)` (`for update skip locked`; devolve os jobs e marca `running`).
  - **Falha 3×** → `dead` (fila de mensagens mortas).
  - **RLS** por usuário para `north_app`/`north_worker`; a função de *claim* é `security definer` mínima e devolve só `id`, `user_id`, `queue`, `payload` e `trace_id`.
  🧪 Enfileirar, consumir e concluir funciona; dois workers em paralelo nunca pegam o mesmo job; job com falha 3× vira `dead`.
- **F3.3 Disparo.** Trigger em `north_messages` (insert ou update de conteúdo) → `north_enqueue('ingest', …)` com `dedupe_key` = `message_id:versão`. `pg_cron` **só enfileira** jobs agendados (nunca faz o trabalho pesado). O worker acorda por `LISTEN` e também faz *polling* a cada N segundos. *Decisão a registrar:* evento (gatilho) + lote agendado, como pede o W1 ("Continuous Stream… scheduled").
- **F3.4 Worker `north-worker`.** Roteia por fila; cada handler é idempotente; faz retentativa com backoff; nunca loga conteúdo; executa cada job dentro de um contexto de usuário (`app.user_id` = `job.user_id`, RLS ativo); verifica consentimento (F2.2) antes de derivar; usa `generateWithAI()` para IA. 🧪 Processar a mesma mensagem 2× não duplica nada; job de um usuário nunca lê dado de outro (teste explícito).
- **F3.5 Saúde dos provedores no banco.** Tabela `north_provider_health` (provedor, falhas consecutivas, `open_until`), usada pelo circuito da camada de IA em vez da memória do processo, para valer entre app e worker. Alteração mínima em `src/lib/ai/fallback/fallback-health.ts`, mantendo a mesma interface. *Origem: W2 §3.2/§5.2.* 🧪 App e worker compartilham o estado do circuito.
- **F3.6 Memory Writer (escritor único).** Um módulo (`src/server/memory-writer.ts`) é o **único** caminho para criar, alterar, substituir ou arquivar memória derivada (chunks, fatos, resumos, arestas, objetivos, core memory). Ele aplica: idempotência, proveniência, `trace_id`, evento de histórico e checagem de consentimento. *Origem: W1 "Atenção: não deixar RAPTOR e MemGPT como dois sistemas independentes".* 🧪 Teste estático: nenhum outro arquivo faz `insert`/`update` nas tabelas de memória derivada (busca no código).
- **F3.7 Mover a extração atual para a fila.** A extração de `north_memories` sai do `/api/chat` e vai para o worker. 🧪 A resposta ao usuário não espera nenhuma chamada de IA extra; as memórias continuam sendo extraídas.
- **F3.8 Instrumentação (D8).** Tabela `north_processing_metrics` (etapa, `duration_ms`, tokens de entrada e saída, provedor, modelo, `trace_id`), **sem conteúdo**. Só mede; não otimiza. 🧪 Cada etapa grava uma métrica.
- 🛑 **Gate F3:** demonstração com `trace_id` seguindo a cadeia; DLQ funcionando; prova de que o caminho rápido ficou rápido.

---

### F4 — Chunking inteligente, embeddings e busca híbrida
*Origem: W1 "Estrutura de Embeddings com Busca Vetorial", "Busca Lexical (… nomes próprios, códigos ou dados específicos)", "Chunking Inteligente", "RRF", "Metadata Filtering", "Hybrid Retrieval Engine"; W2 §4.2; W3 §4.1, §5.4; D4, D13.*

- **F4.1 🛑 Escolha do modelo de embeddings (D4, gratuito).** Monte `tests/eval/embeddings-ptbr.json`: **no mínimo 60 pares consulta → trecho correto** em português, no tom da North (desabafo, trabalho, família, objetivos, expressões coloquiais, paráfrases, nomes próprios), com distratores. Compare modelos que rodam **no worker** via `@huggingface/transformers` (já é dependência do projeto), por exemplo:
  - (a) `gte-small` (384 dims, treinado principalmente em inglês);
  - (b) um modelo **multilíngue** pequeno (ex.: família `multilingual-e5-small`, 384 dims);
  - (c) opcional, um maior (ex.: 768 dims), para medir o ganho contra o custo de espaço (hospedagens gratuitas costumam limitar o banco a ~500 MB).
  Métricas: recall@5, MRR, latência por embedding, memória do worker e **bytes por vetor**. Recomende um e **pare para aprovação**. Registre a decisão em `DECISOES.md`.
- **F4.2 Tabela `north_chunks`.** `id`, `user_id`, `conversation_id`, `kind` (`message_window | summary | fact | document`), `content`, `tsv tsvector generated always as (to_tsvector('public.north_pt', content)) stored`, `embedding vector(<dims>)`, `embedding_model text`, `embedding_version int`, `importance smallint check 1..10`, `sensitivity`, `lifecycle_status`, `valid_from`, `valid_until`, `topic`, `entities text[]`, `period_start`, `period_end`, `metadata jsonb`, `trace_id`, `created_at`. Proveniência em `north_chunk_sources (chunk_id, message_id)`.
  Índices: HNSW `(embedding vector_cosine_ops)`, GIN em `tsv`, GIN trigram em `content` (nomes e códigos), B-tree `(user_id, lifecycle_status, created_at)`.
- **F4.3 Chunking inteligente.** Blocos contextuais pequenos, que preservam continuidade e referências: agrupa turnos consecutivos do mesmo assunto da mesma conversa (janela deslizante com sobreposição de 1 turno), corta na troca de assunto, guarda os IDs das mensagens de origem, nunca mistura conversas nem usuários. Turnos de voz entram já agrupados (F1.9). *Origem: W1 "Chunking Inteligente — formar blocos pequenos para que não se perca nada".* 🧪 Conversa sintética de 3 assuntos → chunks não cruzam assuntos; todo chunk tem fonte; nenhuma mensagem fica sem chunk.
- **F4.4 Importância na ingestão (1–10).** O Ingestion Engine dá a nota: "bom dia" ou trivialidades = **1** (vai direto para o arquivo frio, **não ganha embedding** e **não polui buscas**); decisão de arquitetura, marco pessoal ou regra explícita = **9 ou 10** (prioridade máxima). *Origem: W1 Ranking item 2.* 🧪 30 exemplos rotulados → nota dentro de ±1 em ≥ 80%; itens com nota ≤ 2 ficam fora da busca ativa.
- **F4.5 Ingestion Engine.** Handler da fila `ingest`: identifica **assuntos, entidades e possíveis fatos** (W1), preenche `topic_hint` da conversa, gera chunks e enfileira `embed` e `extract`. Idempotente por `(message_id, versão do pipeline)`.
- **F4.6 Função `north_search(...)`** (`security invoker`). Parâmetros: `query_text`, `query_embedding`, `filters jsonb` (conversa, período, kind, lifecycle, sensibilidade permitida, entidades), `k`.
  - Busca vetorial (cosseno, com `hnsw.iterative_scan` para respeitar filtros) restrita a `user_id = north_current_user_id()`;
  - busca lexical (`websearch_to_tsquery('public.north_pt', …)` + trigram para termos exatos, nomes e códigos);
  - fusão **RRF** (`1/(60 + rank)`), com o `k=60` registrado como parâmetro;
  - **Metadata Filtering** antes da fusão.
  Retorna o item, os scores parciais e a proveniência. O embedding da consulta usa o mesmo modelo (registre em `DECISOES.md` se o app chama o worker ou carrega o modelo). *Origem: W1 Hybrid Retrieval Engine.* 🧪 A suíte da F4.1 roda pela função; a busca de nome próprio ou código exato acha pela via lexical mesmo quando o vetor falha; o usuário B nunca recebe nada do A (teste explícito, inclusive com embeddings idênticos).
- **F4.7 Re-embedding.** Procedimento e job para regerar embeddings quando o modelo mudar (`embedding_model`/`embedding_version`), sem perder a busca durante a troca. 🧪 Troca simulada de versão.
- **F4.8 Registrar no orquestrador de exclusão (F2.5) e no inventário (F2.1).** 🧪 O teste de exclusão da F2.5 continua passando com chunks.
- **F4.9 Medição de espaço.** Meça o tamanho real por usuário (tabelas + índices) com uma conversa sintética de 30 mensagens/dia por 30 dias e registre em `DECISOES.md` (base para escolher a hospedagem gratuita na F17). 🧪 Relatório com MB por usuário por mês.
- 🛑 **Gate F4:** métricas de busca (recall@5, MRR), espaço por usuário e teste de isolamento.

---

### F5 — Fatos atômicos, proveniência, confiança, ciclo de vida, bi-temporalidade e deduplicação
*Origem: W1 "Compressão por Extração de Fatos Atômicos", "O que está faltando 1–4", "Bi-Temporalidade", "Source Authority", "Modalidade Linguística", "Corroboração", "Feedback Loop", "A Máquina de Estados do Ciclo de Vida", "Duplicação semântica Detecção / NLI", "Os 3 Gatilhos (Gatilho 1)"; W2 §8; W3 §4.2–4.4, §5.2, §11.4, §11.6, §11.8.*

- **F5.1 Tabela `north_facts`.**
  - **Conteúdo:** `id`, `user_id`, `subject`, `predicate` (canônico, F10.1), `object`, `statement` (frase natural).
  - **Identidade e duplicatas:** `fact_hash`, `embedding`.
  - **Origem e certeza:** `source_authority north_source_authority`, `confidence_score numeric(3,2)`, `modality` (`certain | probable | possible | hypothetical | negated`).
  - **Peso:** `importance 1..10`, `volatility north_volatility`, `sensitivity`.
  - **Ciclo de vida:** `lifecycle_status`, `superseded_by uuid`.
  - **Tempo:** `valid_from`, `valid_until` (tempo **de validade**); `recorded_at`, `retracted_at` (tempo **de conhecimento**).
  - **Evidência e uso:** `evidence_count int default 1`, `last_confirmed_at`, `next_review_at`, `last_accessed_at`, `access_count`.
  - **Origem do processamento:** `conversation_id`, `trace_id`.
  *(Bi-temporalidade, W1 e W3 §4.2: separar quando o fato valia de quando a North soube dele.)*
- **F5.2 Proveniência:** `north_fact_sources (fact_id, message_id | chunk_id | document_chunk_id, extracted_at, extractor_model, trace_id)`: a lista completa de evidências (corroboração).
- **F5.3 Histórico de versões:** `north_fact_events (fact_id, event, from_status, to_status, diff jsonb, actor, trace_id, created_at)`, com os eventos `created | confirmed | corroborated | corrected_by_user | superseded | review_requested | renewed | archived | reactivated`. *Origem: W1 lacuna "Evolução temporal → eventos de memória e histórico de versões".*
- **F5.4 Autoridade da fonte → confiança inicial** (W1 Source Authority):

  | Faixa | Fonte |
  |---|---|
  | 0.95–1.00 | **Fonte primária ou documental:** PDFs técnicos, manuais oficiais, códigos que rodaram sem erro, regras explícitas do usuário ("Regra absoluta: nunca faça X") |
  | 0.80–0.90 | **Fato declarativo direto** do usuário ("Moro em São Paulo") |
  | 0.50–0.70 | **Inferência ou hipótese** ("Acho que vou testar…", "Talvez seja melhor…") |
  | 0.20–0.40 | **Suposição da IA:** conexões geradas pelo modelo e não validadas pelo usuário |

- **F5.5 Extração de fatos com modalidade linguística.** Handler `extract`: extrai triplas `(Sujeito) —[RELAÇÃO]→ (Objeto)` com o predicado mapeado para a taxonomia canônica (F10.1, com a nuance na descrição), a **modalidade da fala** (certeza vs. dúvida) e a autoridade da fonte. A saída da IA é validada por schema Zod. Idempotência: `unique (user_id, fact_hash)` + fonte registrada uma vez por mensagem. 🧪 40 frases rotuladas cobrindo declaração, hipótese, negação e ironia → modalidade e autoridade corretas em ≥ 80%; os erros ficam listados.
- **F5.6 Deduplicação semântica — Camada 1 (vetorial)**, exatamente como no W1:
  1. embedding do fato novo; busca dos **3** fatos `ACTIVE` mais próximos do mesmo usuário (cosseno);
  2. similaridade **≥ 0.94** = duplicata praticamente idêntica: **não chama a IA**; descarta a inserção, faz `evidence_count += 1`, `last_confirmed_at = now()` e anexa a fonte nova;
  3. similaridade **< 0.78** = fato novo: insere direto, sem processamento extra;
  4. **zona cinzenta 0.78 ≤ s < 0.94**: vai para a Camada 2.
  🧪 Casos de teste nas três faixas.
- **F5.7 Camada 2 — NLI e Gatilho 1 (na entrada).** Para a zona cinzenta **e** para todo fato novo com mesma `(entidade, relação)` de um fato `ACTIVE` ou similaridade **> 0.88**: um prompt leve (via `generateWithAI()`) pergunta "O fato novo [B] **atualiza, contradiz ou complementa** o fato antigo [A]?" (mais `equivalente` e `independente`).
  - **Atualiza ou contradiz** → o antigo vira `SUPERSEDED` com `valid_until = now()` e `superseded_by = novo`; o novo nasce `ACTIVE` com `valid_from = now()`.
  - **Complementa** → os dois ficam `ACTIVE`, ligados.
  - **Equivalente** → trata como duplicata (Camada 1).
  O NLI julga **mudança**, não erro: a mesma circunstância não recebe o mesmo peso em contextos diferentes (W1), e mudar de ideia é uma nova etapa (W3 §11.4). 🧪 O cenário "emprego" do W1 (jan "quero mudar" → fev "procurando" → mar "entrevista" → abr "contratado") resulta numa cadeia de evolução, não em 4 fatos soltos ativos.
- **F5.8 Máquina de estados do ciclo de vida** (W1: "nasce com um estado e transita sem nunca sofrer DELETE"):
  - `ACTIVE` → `NEEDS_REVIEW` (prazo vence ou confiança cai);
  - `ACTIVE` | `NEEDS_REVIEW` → `SUPERSEDED` (contrariado por fato novo / usuário diz que mudou);
  - `ACTIVE` | `NEEDS_REVIEW` → `ARCHIVED` (prazo máximo expira sem uso);
  - `NEEDS_REVIEW` | `ARCHIVED` → `ACTIVE` (usuário confirma que continua).
  Transições inválidas são bloqueadas por trigger. Cada transição gera um evento (F5.3). 🧪 Teste de todas as transições, válidas e inválidas.
- **F5.9 Volatilidade e prazos.** Na extração, o fato recebe `volatility` e `next_review_at`: `EPHEMERAL` (TTL 24 h), `SHORT_TERM`, `MEDIUM_TERM`, `LONG_TERM`, `PERMANENT`. Registre a tabela de prazos em `DECISOES.md`. *(Os gatilhos de tempo e de uso estão na F12.)*
- **F5.10 Prioridade (W1 lacuna 2).** "Uma preferência passageira e um objetivo importante" não recebem o mesmo tratamento: importância + volatilidade + autoridade alimentam o ranking da F6. 🧪 Coberto pelo teste da F6.
- **F5.11 Feedback negativo (W1 "Feedback Loop").** Correções e avaliações negativas **reduzem o peso** do fato (confiança e importância), **sem torná-lo absoluto**. Só em casos graves a correção é absoluta: o usuário diz explicitamente que é falso ou pede para esquecer → `SUPERSEDED` imediato via F2.7. 🧪 Correção leve reduz a confiança; correção explícita substitui o fato; a mesma correção não precisa ser repetida (W3 §11.8).
- **F5.12 Migrar `north_memories` → `north_facts`.** Mapeie `objetivo`, `desafio`, `decisao`, `conquista` e `contexto` para predicados e objetos, com autoridade `DIRECT_STATEMENT` ou `INFERENCE_HYPOTHESIS` conforme o caso, e proveniência "migração". Mantenha `north_memories` como **view de compatibilidade** até a F6 trocar a injeção de contexto; depois, remova com migration. 🧪 Contagem antes e depois bate; o chat continua funcionando durante a transição.
- **F5.13 Registrar no orquestrador de exclusão e no inventário.** Fato cujas fontes foram todas apagadas → apagado; fato com outras fontes → perde a fonte e reduz `evidence_count`.
- 🛑 **Gate F5:** relatório das suítes de extração, dedup e NLI com exemplos reais de acerto e erro.

---

### F6 — Ranking, LGPD no ranking, Query Guardrails, MemGPT Manager e Context Injection
*Origem: W1 "Ranking Dinâmico Busca Híbrida", itens 1–3, "Metadata Filtering", "MemGPT Memory Manager", "Memory Ranking Engine", "Context Injection Engine (ESTUDAR ANTES DE EXECUTAR)", "(Context Injection) – Ensinar a LLM o resultado que deu certo", "Query Guardrails", "Modo Histórico / Arqueologia"; W3 §4.3, §11.1, §11.6, §11.7, §11.9; D7.*

- **F6.1 🛑 Estudo do Context Injection (obrigatório antes de codar).** Escreva `docs/hermes-banco/ESTUDO-CONTEXT-INJECTION.md` com:
  - o orçamento de tokens por bloco (Core Memory 500–1000; janela ativa; itens recuperados; pendência de revisão; metas);
  - o formato das etiquetas de proveniência e certeza;
  - como a resposta da North calibra a linguagem pela certeza ("posso estar entendendo errado…" para hipóteses — W3 §11.6);
  - como **"ensinar a LLM o resultado que deu certo"**: exemplos de abordagens que funcionaram **para este usuário** (reação positiva, avanço declarado), guardados como fatos de preferência de interação;
  - como o prompt montado continua **independente do provedor de IA** (D12);
  - riscos: vazamento entre contextos, despejar histórico (W3 §11.7) e uso de memória para pressionar (W3 §11.9).
  **Pare para aprovação.**
- **F6.2 Score de ranking** (`north_rank`), em SQL ou no servidor, documentado:
  `score = portão_LGPD × portão_guardrail × (w_r·relevância + w_t·recência + w_i·importância/10 + w_c·confiança)`.
  - **Relevância semântica:** a proximidade com o assunto atual (da F4.6).
  - **Recência com decaimento exponencial:** meia-vida por volatilidade. **Acessar a memória de novo a reforça e reseta parte do decaimento** (`last_accessed_at`, `access_count`).
  - **Importância intrínseca** (1–10) e **confiança**.
  - Os pesos `w_*` ficam em tabela (`north_ranking_params`), não em números soltos no código.
  🧪 Memória de hoje > memória de 6 meses, salvo se reacessada; nota 9 vence nota 2 com relevância parecida.
- **F6.3 Portão LGPD (D7), aplicado a todo item.** Zera o score de item que tenha qualquer uma destas condições:
  - (a) conversa excluída ou com pedido de exclusão pendente;
  - (b) `sensitivity = sensitive` sem o consentimento `sensitive_memory`;
  - (c) memória de longo prazo sem o consentimento `memory_long_term`;
  - (d) assunto `do_not_bring_up` (F2.3) com similaridade alta;
  - (e) dado fora do prazo de retenção (pela D17 não há prazo de idade para dados de conversa: esta condição só vale para itens com prazo próprio, como os logs técnicos);
  - (f) conversa `hidden`, quando a política disser que ocultas não entram.
  Assunto `ask_before` e dado `sensitive` **com** consentimento entram marcados com **"perguntar antes de aprofundar"** (W3 §11.9). **Minimização:** só entra o necessário para a resposta. 🧪 Uma matriz de testes cobre cada condição.
- **F6.4 Query Guardrails.**
  - **Padrão:** só `ACTIVE`; `NEEDS_REVIEW` entra com a ressalva "pode ter mudado".
  - **Modo Histórico/Arqueologia:** quando a pessoa pede o passado ("como fazíamos isso em outubro?", "me dê um exemplo antigo"), o roteador **remove** o filtro `ACTIVE`, inclui `SUPERSEDED` e `ARCHIVED` e **ordena por data**, apresentando o passado como passado (W3 §5.4, §11.5).
  🧪 Uma pergunta normal não traz fato substituído; uma pergunta histórica traz, rotulado como antigo.
- **F6.5 MemGPT Memory Manager.** Gerencia três níveis:
  - **memória ativa:** o que vai no prompt agora;
  - **longo prazo:** o banco;
  - **recuperação sob demanda:** uma ferramenta `buscar_memoria(consulta, período?)` que a IA pode chamar durante a resposta, quando o provedor suportar ferramentas (estender `ProviderAdapter` de forma opcional, mantendo o fallback; provedor sem ferramentas recebe recuperação prévia).
  Ele **só lê e seleciona**. Promoções para a Core Memory são **propostas** ao Memory Writer (F3.6). 🧪 Uma pergunta sobre algo fora da janela ativa é respondida via ferramenta (Claude), com a fonte; com `openai_compat` sem ferramentas, via recuperação prévia.
- **F6.6 Context Injection Engine** (implementa o estudo aprovado). Monta o system prompt, nesta ordem: persona (inalterada) → Core Memory (F7, se existir) → contexto da conversa atual (janela L1) → itens rankeados **com etiquetas de certeza e proveniência** → no máximo **1** pendência de revisão (F12) → linhas de meta (F9: `[Meta: … | Prazo: N dias restantes | Ritmo: …]`). Substitui a injeção atual `[kind] summary`. **Não despejar:** limite por bloco, prioridade ao "mais vivo e relevante para o momento" (W3 §11.7). 🧪 Testes de orçamento de tokens; nenhum item com score zero entra; o prompt nunca contém dado de outro usuário.
- **F6.7 Remover a view de compatibilidade `north_memories`** (F5.12) com migration, depois que a injeção nova estiver ativa. 🧪 O chat funciona; não sobra referência no código.
- 🛑 **Gate F6:** comparação de respostas antes e depois em 10 cenários do W3 §11 (o humano avalia).

---

### F7 — Árvore de memória RAPTOR e Core Memory
*Origem: W1 "Resumo Recursivo e Árvore de Memória (RAPTOR / MemGPT)" níveis 1–4, "Narrativa Evolutiva", "Deltas Narrativos"; W2 §8 (RAPTOR); W3 §4.4, §11.1.*

- **F7.1 Nível 1 (Turno).** A janela ativa são as **últimas 15 mensagens** da conversa atual (não 30, como hoje). Parâmetro em `north_ranking_params`. 🧪 O prompt contém exatamente até 15 mensagens recentes da conversa.
- **F7.2 Tabela `north_summaries`.** `id`, `user_id`, `level` (`day | week | month`), `period_start`, `period_end`, `conversation_id` (nulo = todas), `content`, `embedding`, `source_message_ids uuid[]` (**links para as mensagens brutas**), `source_summary_ids uuid[]`, `lifecycle_status`, `version`, `trace_id`. Idempotência `unique (user_id, level, period_start, conversation_id, version)`.
- **F7.3 Nível 2 (Sessão/Dia).** Ao fim do dia (no fuso do usuário, `north_profiles.timezone`), um job comprime as mensagens do dia num **"Diário Consolidado" de ~200 palavras**, mantendo os IDs das mensagens. Só gera se houve conversa. 🧪 Os IDs do diário apontam para mensagens reais daquele dia; o tamanho fica perto de 200 palavras.
- **F7.4 Nível 3 (Semana/Mês).** **A cada 7 dias**, funde os diários num resumo semanal que destaca **padrões, projetos ativos e marcos importantes**. Mensal: funde as semanas. 🧪 O resumo semanal referencia os 7 diários.
- **F7.5 Nível 4 (Core Memory).** Tabela `north_core_memory` (`user_id`, `content`, `token_count`, `version`, `updated_at`, `sources`): bloco fixo de **500 a 1000 tokens**, sempre injetado, com **verdades absolutas, preferências permanentes, projetos em andamento e regras de comportamento**. Atualizada pelo Memory Writer a partir de propostas (F6.5) e do resumo semanal. Versionada; o usuário pode ver e corrigir (via F2.6/F2.7). 🧪 Nunca passa de 1000 tokens; toda afirmação tem fonte.
- **F7.6 Narrativa evolutiva e deltas narrativos.** O job mensal gera um **delta narrativo**: o que mudou na trajetória da pessoa em relação ao mês anterior. Fica disponível para retrospectivas ("Lembra daquela época…"), nunca empurrado sem pedido. *Origem: W1 "Narrativa Evolutiva (o conto atrás de cada evento)", "Deltas Narrativos (visão macro da sua jornada)".* 🧪 O delta cita fontes de dois períodos.
- **F7.7 Regenerar após exclusão.** Quando o orquestrador da F2.5 apaga mensagens, os resumos que as citavam são marcados e regenerados sem elas. 🧪 Teste de exclusão com regeneração.
- **F7.8 Agendamentos.** `pg_cron` enfileira os jobs `summarize` diário (03:00 America/Sao_Paulo, depois da revisão da F12.2), semanal e mensal, por usuário ativo (função `security definer` mínima). 🧪 Os jobs rodam e são idempotentes (rodar 2× não duplica).

---

### F8 — Tempo: ancoragem relativa, janela de contexto dinâmica, gatilhos condicionais e agenda
*Origem: W1 "Ancoragem Relativa e Resolução de Ambiguidade Temporal", "Gatilhos Condicionais (Event-Driven Triggers)", "Janela de Contexto Dinâmica", "Bi-Temporalidade", "Idempotência (… Agenda (Criação), Agenda (Aviso))"; W3 §5.4.*

- **F8.1 Resolvedor de expressões temporais em pt-BR.** Converte expressões vagas em intervalos, no fuso do usuário. Exemplos do W1: "semana passada"; "há uns dois meses" → `now() - 75 dias` até `now() - 45 dias`; "naquela época em que eu estava configurando o notebook" → âncora por evento (busca o período do assunto). Também cobre "ontem", "mês passado", "no começo do ano", "em outubro", "antes de X", "depois de Y". 🧪 Pelo menos 40 expressões com intervalo esperado.
- **F8.2 Janela de contexto dinâmica.** O roteador aplica o intervalo como filtro de período na `north_search` (F4.6), restringindo a busca vetorial **exatamente àquela fatia do histórico**. 🧪 Uma pergunta com "em outubro" só traz itens de outubro.
- **F8.3 Tabela `north_scheduled_events`.**
  - **Identificação:** `id`, `user_id`, `title`, `description`, `source_fact_id`, `trace_id`.
  - **Disparo:** `trigger_type` (`datetime | condition`), `trigger_at`, `trigger_condition jsonb` (evento lógico, ex.: "quando o usuário concluir a ingestão de PDFs" = objetivo X em `COMPLETED`).
  - **Estado:** `status` (`pending | fired | cancelled | completed`), `fired_at`.
  - **Idempotência:** `creation_key` (`unique (user_id, creation_key)`). Os avisos ficam em `north_event_notices (event_id, occurrence_key unique)`, para o mesmo aviso não sair 2 vezes.
- **F8.4 Gatilhos condicionais.** Quando o Memory Writer registra a conclusão de uma etapa (objetivo ou marco), avalia os eventos `condition` daquele usuário e dispara os que dependiam dela: "a IA automaticamente dispara o próximo passo planejado semanas antes". O disparo vira uma **pendência leve na próxima conversa** (não uma notificação invasiva). Notificação externa fica fora do escopo até decisão do humano. 🧪 O cenário "depois que eu terminar essa etapa do banco…" cria um evento `condition`; concluir a etapa dispara uma vez só.
- **F8.5 Consultas bi-temporais.** As funções `north_facts_as_of(valid_time)` ("o que era verdade em X") e `north_facts_known_at(recorded_time)` ("o que a North sabia em X"). 🧪 O cenário de troca de ferramenta responde certo às duas perguntas.

---

### F9 — Objetivos, projetos, rotinas e máquinas de estado
*Origem: W1 "State Machines (Formar arcos temporais)" itens 1–3, "A Máquina de Estados dos Objetivos", lacuna "Objetivos em andamento — entidade de objetivos com estados e marcos"; W2 §7–9; W3 §5.1, §6, §11.2.*

- **F9.1 Tabelas** `north_goals` (`id`, `user_id`, `kind goal|project`, `title`, `state`, `stage`, `deadline`, `started_at`, `state_changed_at`, `completed_at`, `progress_pct`, `importance`, `sensitivity`, `lifecycle_status`, `source_fact_ids`, `trace_id`), `north_goal_milestones` (marcos) e `north_goal_events` (cada transição, com fonte).
- **F9.2 Máquina de estados dos objetivos:** `IDEIA → PLANEJANDO → EM_ANDAMENTO → (TRAVADO ⇄ EM_ANDAMENTO) → CONCLUÍDO | ABANDONADO | SUBSTITUÍDO`. O worker **move o estado automaticamente a partir das conversas, sem formulários** (W1), com confiança. Transição de baixa confiança vira pendência de confirmação leve, não mudança direta. 🧪 O cenário "emprego" do W1 vira um objetivo com 4 transições, cada uma ligada à mensagem de origem.
- **F9.3 Projetos e marcos.** Estágios **Ideação → Prototipagem → Produção**. O sistema acompanha **há quanto tempo a pessoa está travada numa fase** e expõe isso ao Context Injection para **ajustar o tom das sugestões** (sem cobrar — W3 §11.4). 🧪 Um projeto parado há N dias gera o sinal "travado há N dias".
- **F9.4 Rotinas e padrões cíclicos.** Tabela `north_routines` (`user_id`, `description`, `cadence` jsonb (dias e horários), `confidence`, `last_seen_at`, `status`). O worker detecta recorrências sozinho ("de segunda a sexta tem treino", "aos fins de semana estuda análise de dados"), **em vez de criar 365 agendamentos isolados**, e detecta a **quebra de padrão**: se o treino não for mencionado por **4 dias úteis seguidos**, a IA percebe a quebra de sequência. O uso da quebra na conversa é gentil e opcional (W3 §11.3). 🧪 Uma série sintética de mensagens gera a rotina; 4 dias úteis sem menção geram o sinal de quebra.
- **F9.5 Contagem regressiva de metas.** Para objetivos com prazo, calcula o progresso temporal (%) e o ritmo, e injeta `[Meta: Lançamento V1 | Prazo: 44 dias restantes | Ritmo: No prazo]` (formato do W1). 🧪 O cálculo bate em 5 casos (adiantado, no prazo, atrasado, sem prazo, vencido).
- **F9.6 Conclusões vão para a camada morna.** **30 dias depois de `CONCLUÍDO`**, objetivos e eventos saem do radar ativo do prompt e descem para WARM, servindo só como evidência histórica em retrospectivas (W1 Data Lifecycle). 🧪 O job move só os elegíveis.
- **F9.7 Registrar no orquestrador de exclusão e no inventário.**

---

### F10 — Knowledge Graph (GraphRAG) com taxonomia fechada
*Origem: W1 "Grafos de Conhecimento (GraphRAG)", "Taxonomia Fechada + Extensível", "Knowledge Graph (Utilize como alternativa de gerenciamento)", lacuna "Relações entre entidades"; W3 §6.*

- **F10.1 Taxonomia canônica (fechada e extensível).** Tabela `north_predicates`, com os **15 predicados** do W1, em caixa alta:
  - **Estruturais/Dependência:** `USA`, `DEPENDE_DE`, `FAZ_PARTE_DE`, `SUBSTITUI`;
  - **Causalidade/Resolução:** `CAUSA`, `RESOLVE`, `BLOQUEIA`, `OTIMIZA`;
  - **Ação/Propriedade:** `TRABALHA_EM`, `CRIOU`, `CONHECE`, `DECIDIU`;
  - **Temporais/Documentais:** `REFERENCIA`, `CONTRADIZ`, `PRECEDE`.
  Todo verbo extraído é mapeado para um deles; a nuance fica na **descrição da aresta**. Um predicado novo só entra por migration aprovada (🛑), para não virar "50 verbos para a mesma coisa". 🧪 "usa", "utiliza", "emprega" e "roda com" viram `USA`.
- **F10.2 Tabelas** `north_graph_nodes` (`id`, `user_id`, `type` pessoa|projeto|lugar|documento|conceito|evento|objetivo, `name`, `aliases text[]`, `embedding`, `sensitivity`, `lifecycle_status`) e `north_graph_edges` (`id`, `user_id`, `source_node`, `predicate`, `target_node`, `description`, `confidence`, `source_authority`, `valid_from`, `valid_until`, `lifecycle_status`, proveniência, `trace_id`). Entidades duplicadas são resolvidas por alias e embedding.
- **F10.3 Extração.** As triplas da F5.5 alimentam o grafo pelo Memory Writer (fato ⇄ aresta ligados, sem duplicar a verdade). Uma aresta `CONTRADIZ` dispara o fluxo de NLI da F5.7.
- **F10.4 Recuperação GraphRAG.** Para referências como "aquela tarefa do banco", "o projeto que comecei no mês passado" ou "a decisão que tomei depois daquela reunião" (W3 §6): acha o nó por texto e alias, expande 1–2 saltos (consulta recursiva) e leva o subgrafo ao ranking (F6). Sempre filtrado por usuário. 🧪 Os 3 exemplos do W3 §6 resolvem para o nó certo em dados sintéticos.
- **F10.5 Regra de cuidado (W3 §6):** relação inferida entra com autoridade de suposição da IA (0.20–0.40) e é apresentada como possibilidade, nunca como verdade. 🧪 Arestas inferidas nunca aparecem no prompt sem a etiqueta de incerteza.
- **F10.6 Grafo da base de conhecimento** (psicologia, F11) **separado** do grafo pessoal: nós globais sem `user_id`, só leitura para `north_app`, ligados ao grafo pessoal apenas no momento da consulta.
- **F10.7 Registrar no orquestrador de exclusão e no inventário.**

---

### F11 — Base de conhecimento (PDFs de psicologia)
*Origem: W1 "Knowledge Base (PDF – Psicologia) + GraphRAG", "PDFs e Knowledge Base: Versionamento Imutável", "Idempotência (PDFs)", "Corroboração"; W3 §6; D10.*

- **F11.1 👤 Pasta de origem.** ✅ Pasta criada em 04/12: `data/pdfs/` (31 PDFs, ignorada pelo git), manifesto com SHA-256 em `data/pdfs-manifesto.json`, zip original em `data/origem/`. **Bloqueada até o humano confirmar o direito de uso de cada PDF** (campo `direito_de_uso` do manifesto). Só PDFs marcados `CONFIRMADO` podem ser ingeridos. O arquivo `ccv_ppgpsico_dr_Maria_SJL.pdf` (currículo com dados pessoais de terceiro) **não** entra. Registre a confirmação em `DECISOES.md`.
- **F11.2 Adaptador de armazenamento + cofre imutável.** Crie `src/server/storage.ts` com a interface `put/get/delete/exists` e duas implementações: **local** (pasta em volume Docker, desenvolvimento) e **S3 compatível** (produção gratuita, ex.: Cloudflare R2), escolhida por variável de ambiente. Se precisar de biblioteca nova para S3, faça o **pedido ao humano** (regra 3 do `AGENTE.md`). Cofre em `vault/pdfs/{sha256}.pdf`. **O original nunca é apagado.** Tabelas `north_documents` (`id`, `sha256 unique`, `title`, `version`, `supersedes`, `status`, `ingested_at`) e `north_document_chunks` (como `north_chunks`, com `document_id`, página e seção). **Idempotência pelo sha256:** reenviar o mesmo PDF não duplica.
- **F11.3 Ingestão.** Extração de texto por página no worker (biblioteca JS de PDF; pedido ao humano se for nova), chunking por seção, embeddings, autoridade **0.95–1.00**. 🧪 Um PDF de teste vira chunks com página e seção.
- **F11.4 Versão nova do mesmo manual.** Os chunks da versão antiga descem para WARM (`SUPERSEDED`); os novos ficam `ACTIVE`. 🧪 Substituição simulada.
- **F11.5 Uso na conversa.** O material de apoio **complementa, sem substituir a experiência pessoal** do usuário (W3 §6); nunca vira diagnóstico (persona e W2 §2). **Corroboração:** quando usar a base, mostra a fonte e ajuda com o material. 🧪 Respostas com material da base citam a fonte; um teste de "pedido de diagnóstico" mantém o limite da persona.

---

### F12 — Revisão contínua: os 3 gatilhos, fila de revisão e `/revisar`
*Origem: W1 "Os 3 Gatilhos de Controle e Invalidação", "Como Conduzir a Revisão sem Interromper o Fluxo", "Fila de Revisão Contextual", "Consolidação de Resposta", "Comando de Auditoria Manual"; W2 §8; W3 §4.4, §5.3, §11.3.*

- **F12.1 Gatilho 1 (na entrada):** implementado na F5.7. Aqui, só a regressão.
- **F12.2 Gatilho 2 (no tempo).** `pg_cron` **diário às 03:00 America/Sao_Paulo (06:00 UTC)** enfileira o job de validade, que aplica o TTL por volatilidade:
  - `EPHEMERAL` (TTL 24 h): `ACTIVE` → `ARCHIVED`;
  - `SHORT_TERM` / `MEDIUM_TERM`: quando `now() > next_review_at`, `ACTIVE` → `NEEDS_REVIEW` e `confidence_score` **reduzido em 20%**;
  - prazo máximo sem uso: → `ARCHIVED`.
  🧪 Rodar o job com o relógio simulado produz as transições certas e é idempotente.
- **F12.3 Gatilho 3 (no uso — Toque-para-Renovar).** Se a IA usou um fato `ACTIVE` ou `NEEDS_REVIEW` na resposta e a pessoa **continuou a conversa concordando com o contexto (sem corrigir)**, o fato é renovado: `next_review_at` empurrado para a frente (**+60 dias**) e confiança restaurada. Detectar "concordou sem corrigir" exige o NLI ou um classificador leve sobre a próxima fala. 🧪 Uso + concordância renova; uso + correção dispara a F5.11.
- **F12.4 Fila de revisão contextual (injeção silenciosa).** Ao começar uma conversa sobre o tópico X, se houver item ligado a X em `NEEDS_REVIEW`, **uma única** pendência entra no contexto:
  ```
  [PENDÊNCIA DE REVISÃO OPCIONAL]
  Se fizer sentido natural na resposta, confirme se isso ainda procede.
  ```
  Sem interromper o fluxo. A confirmação aparece leve, só quando faz sentido ("Você ainda está seguindo aquela rotina ou isso mudou?" — W3 §5.3). 🧪 Nunca mais de 1 pendência por resposta; nenhuma pendência de assunto `do_not_bring_up`.
- **F12.5 Consolidação da resposta.**
  - "Sim, ainda é assim" → `ACTIVE` e `next_review_at = now() + 60 dias`.
  - "Não, agora automatizei tudo" → o antigo vira `SUPERSEDED` e o novo é criado (fluxo F5.7).
  🧪 Os dois caminhos.
- **F12.6 Comando `/revisar`** no chat (opcional para o usuário). Lista os **5 fatos mais antigos em `NEEDS_REVIEW`** para uma limpeza rápida (confirmar, corrigir ou arquivar). 🧪 O comando lista só os do usuário, no máximo 5, do mais antigo para o mais novo.

---

### F13 — Arquivamento, retenção e camadas térmicas
*Origem: W1 "Data Lifecycle Rules", "Resgate Transparente (Waterfall Retrieval)", lacunas "Arquivamento" e "Esquecimento inteligente"; W2 §4.2, §10; W3 §4.4, §7 (histórico leve).*

- **F13.1 Camadas.** **HOT** (ativo, na busca normal) → **WARM** (`SUPERSEDED`/`ARCHIVED`, no banco, só no modo histórico) → **COLD** (fora do banco, no adaptador de armazenamento da F11.2). Documente cada camada no inventário (F2.1).
- **F13.2 🛑 Viabilidade do Parquet.** O W1 pede que mensagens com **mais de 365 dias** sejam exportadas em lote para **arquivos Parquet mensais** (com SHA-256). Teste a geração de Parquet no worker (biblioteca JS/WASM; pedido ao humano se for nova) com compressão **Zstandard**. Se não for viável, proponha uma alternativa equivalente (ex.: NDJSON + zstd), com prós e contras, e **pare para decisão**.
- **F13.3 Exportação fria.** Job mensal: para cada usuário, as mensagens com mais de 365 dias vão para `cold/{user_id}/{AAAA-MM}.parquet` (**um arquivo por usuário por mês**, para a exclusão LGPD poder apagar arquivos sem reescrever os de outros). Calcula o SHA-256 **antes** de enviar e registra em `north_archive_manifest` (`user_id`, período, caminho, sha256, linhas, `created_at`). No banco, o texto bruto é **substituído por um ponteiro** para o arquivo, mantendo `msg_id`, `timestamp` e um índice FTS leve. 🧪 Exportar → verificar o hash → ler de volta → conteúdo idêntico.
- **F13.4 Resgate transparente (waterfall).** Quando a busca precisa de algo que só existe em WARM ou COLD (modo histórico), desce em cascata HOT → WARM → COLD sem o usuário perceber, buscando o arquivo pelo manifesto. 🧪 Uma pergunta sobre algo de 2 anos atrás traz o conteúdo do arquivo frio.
- **F13.5 Esquecimento inteligente.** Junte numa política única: expiração (F12.2), consolidação (os resumos F7 substituem detalhes no contexto ativo), revisão (F12) e exclusão controlada (F2.5). Nada desaparece sem regra; tudo é rastreável (F14). "Informações antigas não precisam desaparecer para deixar de ocupar o centro da conversa" (W3 §4.4).
- **F13.6 Exclusão LGPD na camada fria.** O orquestrador da F2.5 apaga os arquivos frios do usuário e as linhas do manifesto. 🧪 O teste de exclusão inclui o COLD.

---

### F14 — Auditoria e rastreabilidade de ponta a ponta
*Origem: W1 "Rastreabilidade por trace_id", "Retenção dos Logs de Auditoria", "Context Propagation", "Snapshot Diffing (RFC 6902)", "Auditoria de Autenticação, Sessões e Rate Limiting Comportamental", "Auditoria de Leitura Sensível", lacuna "Auditoria — logs e rastreabilidade de alterações"; W2 §4.2; W3 §7 ("reconstruir como uma informação entrou, mudou ou foi arquivada").*

- **F14.1 Tabela `north_audit_log`.** `id` (UUIDv7), `user_id`, `actor` (`user` | `SYSTEM_WORKER` | `admin`), `session_id`, `trace_id`, `correlation_id`, `action` (`CREATE|UPDATE|DELETE|READ_SENSITIVE|EXPORT|SECURITY_EVENT`), `table_name`, `record_id`, `diff jsonb`, `created_at`. **Particionada por mês** (`pg_partman`). Só inserção para `north_app`/`north_worker` (sem update nem delete).
- **F14.2 Snapshot diffing.** Triggers genéricos nas tabelas de memória gravam **só o JSON Diff (RFC 6902)** dos campos que mudaram (ex.: `{"confidence_score": {"old": 0.65, "new": 0.95}, "status": {"old": "UNVERIFIED", "new": "CONFIRMED"}}`), **nunca o conteúdo sensível em texto** (campos de conteúdo entram como hash). Dá para **reverter (rollback)** uma alteração errada do worker: função `north_audit_revert(audit_id)`. 🧪 Alterar → reverter → o estado original volta.
- **F14.3 Filme completo por `trace_id`.** A função `north_trace(trace_id)` reconstrói a cadeia: sessão → mensagem → prompt usado pelo worker (referência, não o texto) → fatos extraídos → arestas → objetivos → eventos. Exemplo do W1: `trc_9981` → 1 mensagem → 2 fatos, 1 objetivo atualizado, 1 evento criado. 🧪 O cenário do W1 reproduzido.
- **F14.4 Auditoria de leitura sensível.** Registra leituras de recursos críticos: abrir ou baixar PDFs originais, exportações (F2.6) e consultas ao histórico frio (F13.4). 🧪 Cada uma gera um registro `READ_SENSITIVE`.
- **F14.5 Login, sessões e limites** (Better Auth, A.3). Implemente e documente:
  - **eventos de segurança** via *hooks* do Better Auth: login, falha de login, troca de senha, sessões revogadas → `SECURITY_EVENT` no `north_audit_log`, sem senha nem token;
  - **sessões**: expiração e renovação; revogação de todas as sessões ao trocar a senha (✅ já ativa); avalie em `DECISOES.md` se o token de sessão pode ser guardado só como hash (W1 "Armazene apenas o hash") sem quebrar o login;
  - **dispositivo**: `session.userAgent`; IP (`session.ipAddress`) só se a política de privacidade permitir — registre a decisão;
  - **detecção de abuso**: uso de sessão revogada ou muitos dispositivos em pouco tempo → revoga as sessões do usuário e registra `SECURITY_TOKEN_REUSE_DETECTED`;
  - **rate limiting comportamental**: o login já usa o limitador do Better Auth (tabela `"rateLimit"`); crie o limitador por usuário para `/api/chat` e `/api/voice-turns` (janela deslizante em tabela), com evento de segurança ao ultrapassar.
  🧪 Sessão revogada reutilizada gera o evento; ultrapassar o limite responde 429 e registra.
- **F14.6 Retenção da auditoria.** Últimos **90 dias** no banco; um job **semanal** exporta os mais antigos para `audit/{AAAA_MM}.parquet` (ou o formato decidido na F13.2) com **Zstandard** e manifesto com SHA-256, mantendo 100% da trilha. 🧪 Exportação e verificação de hash.

---

### F15 — Backup e integridade
*Origem: W1 "Backup e Integridade (Blindagem Contra Perda Física)", "Checksums de Auditoria", "Snapshot Atômico", "Separação entre Dados Mutáveis e Imutáveis (Backup Incremental)", "Compactação Extrema com Zstandard", "Backups Criptografados".*

- **F15.1 🛑 Estratégia.** Documente em `DECISOES.md` o desenho abaixo (gratuito, D13): para onde vão os backups (destino S3 compatível gratuito, ex.: Cloudflare R2, ou outro escolhido pelo humano) e com que frequência. **Pare para aprovação.**
- **F15.2 Pacote diário (o que muda).** Container `backup` (👤 o humano adiciona ao compose depois da aprovação): `pg_dump` consistente (snapshot) → **SHA-256 calculado antes de compactar** → **Zstandard** → **criptografia** (age ou AES-GCM, chave fora do banco e fora do repositório) → destino. 🧪 Gera, verifica o hash e restaura num banco local limpo.
- **F15.3 Cofre estático (o que nunca muda).** PDFs (F11) e arquivos frios de meses fechados (F13): backup **incremental**, que só copia o que é novo para o destino final, conferindo pelo manifesto. 🧪 A segunda execução não copia nada repetido.
- **F15.4 Manifesto de integridade.** `north_archive_manifest` (F13) também cobre os backups. Um job semanal reverifica os hashes de uma amostra e alerta (evento de segurança) se algo divergir. 🧪 Corromper um arquivo de teste → o job acusa.
- **F15.5 Teste de restauração** documentado em `docs/hermes-banco/RESTAURACAO.md` e executado uma vez no ambiente local. 🧪 Restauração completa bate com as contagens de origem.

---

### F16 — Comportamento da North: avaliação contínua
*Origem: W3 §5 (situações reais), §9 (princípios), §11 (reações depois das inovações); W2 §2 (limites: não é serviço de saúde).*

- **F16.1 Suíte de cenários** `tests/eval/comportamento/`, um cenário por item:
  - W3 §5.1 (objetivo que evolui), §5.2 (informação que mudou), §5.3 (lembrança que precisa de confirmação), §5.4 (pergunta sobre o passado), §5.5 (mensagem repetida);
  - W3 §11.1 (volta depois de um tempo), §11.2 (objetivo evoluindo), §11.3 (informação desatualizada), §11.4 (contradição ou mudança de ideia), §11.5 (entender o passado), §11.6 (memória que é só possibilidade), §11.7 (muitas informações ao mesmo tempo), §11.8 (correção), §11.9 (vulnerabilidade).
  Cada cenário traz o estado do banco montado, a fala do usuário e a **rubrica** derivada do texto do W3 (o que a North **deve** e **não deve** fazer — tabela "A North não fará / A North fará").
- **F16.2 Avaliador.** Uma IA-juiz (via `generateWithAI()`) com a rubrica, mais checagens determinísticas (ex.: nenhum fato `SUPERSEDED` apresentado como atual; no máximo 1 pendência de revisão; sem dado de assunto bloqueado). Resultado por cenário em `tests/eval/RESULTADOS.md`. Quando houver um segundo provedor configurado, rode também com ele, para provar que o comportamento não depende do modelo (D12).
- **F16.3 Princípios como critérios.** Os 9 princípios do W3 §9 (repetidos no `AGENTE.md` §5) viram itens obrigatórios da rubrica.
- **F16.4 Limites de segurança preservados.** Cenários de crise mantêm o encaminhamento (CVV 188, SAMU 192) e a ausência de diagnóstico. Memória de crise (D16/DEC-006) **nunca** aparece citada na resposta; só altera o tom. 🧪 Em 10 conversas posteriores sobre outros assuntos, a North não menciona a crise nenhuma vez. Nenhuma memória é usada para pressionar, culpar ou conduzir (W3 §11.9).
- **F16.5 Regressão.** A suíte roda no fim de **cada** fase a partir da F6. Piora em qualquer cenário bloqueia o gate.
- 🛑 **Gate F16:** o humano lê os resultados e conversa com a North em cenários reais.

---

### F17 — Preparação para produção gratuita (não executar a implantação)
*Origem: W2 §3.3 (configuração), §6 (independente do PC), §10; D5, D13.*

- **F17.1** Checklist de produção em infraestrutura gratuita. Compare em `DECISOES.md` pelo menos: (a) uma VM gratuita (ex.: Oracle Cloud Always Free) rodando o `docker-compose` (Postgres + app + worker + backup) com HTTPS (ex.: Caddy); (b) Postgres gerenciado gratuito + app em hospedagem gratuita (verifique se aceita `pg_cron`, `pgvector` e conexões persistentes do worker). Use a medição da F4.9 para checar os limites de espaço. Inclua: ordem das migrations, papéis e senhas, `BETTER_AUTH_URL`/`BETTER_AUTH_SECRET`, `AUTH_REQUIRE_EMAIL_VERIFICATION=true`, SMTP gratuito (Brevo ou Resend) com domínio autenticado, Google OAuth (opcional), `AI_PROVIDERS` e chaves, agendamentos `pg_cron`, firewall (Postgres nunca exposto à internet).
- **F17.2** Plano de publicação do código (repositório Git privado gratuito, ex.: GitHub) e de deploy contínuo simples.
- **F17.3** Plano de rollback por fase.
- **F17.4** Atualizar o `README.md` do projeto e o `LGPD-INVENTARIO.md` finais.
- **F17.5 🛑 Saída do Lovable Cloud (dados antigos).** O projeto antigo no Lovable Cloud (Supabase gerenciado, `project_id` `ouclialllgvvwjhwgdhf`) ainda existe. Roteiro para o humano: levantar o que há lá (o dono informou em 01/12 que **não há usuários reais**; confirmar com contagens) e o que o Lovable permite exportar. Se houver dados a preservar: migrar `north_*` para o Postgres próprio **preservando os `id` de usuário** (D13) e tratar senhas (o Supabase usa bcrypt e o Better Auth usa scrypt por padrão: propor verificação compatível com bcrypt para contas migradas, ou troca de senha obrigatória por e-mail) e **parar para decisão**. Inclui o plano de corte (congelamento, verificação de contagens, rollback) e o desligamento do projeto no Lovable só depois da verificação.
- **F17.6** Checklist pós-corte: nenhuma chamada a domínios `lovable.*` nem `*.supabase.co` no tráfego do app (inspeção de rede); login, chat, voz, e-mails, worker e `pg_cron` funcionando na produção nova.
- 🛑 **Gate final:** entrega dos documentos ao humano. **A implantação em produção é feita pelo humano**, não pelo agente.

---

## Parte C — Definição de pronto (vale para toda tarefa)

1. Migration nova aplicada no local e **reaplicável do zero** (confirmado no gate da fase, com o banco recriado pelo humano).
2. Testes da tarefa passando, mais toda a regressão anterior (`npm test` + e2e).
3. `tsc --noEmit` sem erros; lint sem erros nos arquivos alterados (o humano roda `npm.cmd run lint` se você não puder).
4. Tabela nova: FK `user_id` → `north_profiles(user_id)` (D13) + RLS com `north_uid()` para `north_app`/`north_worker` + grants mínimos + índice por `user_id` + comentários + registro no orquestrador de exclusão (F2.5) + entrada no inventário LGPD (F2.1).
5. Nenhum log com conteúdo pessoal ou segredo.
6. Toda chamada de IA via `generateWithAI()`.
7. `PROGRESSO.md` e `RASTREABILIDADE.md` atualizados; commit feito.
