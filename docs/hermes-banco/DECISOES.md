# Decisões — banco de memória da North

> Formato: contexto, opções, decisão, consequências. Decisões aprovadas pelo humano não são reabertas sem pedido dele.

## DEC-001 — Identidade desacoplada do login (D13)

- **Data:** 01/12/2026 · **Status:** aprovada pelo humano · **Fase afetada:** F0.7, F1.1 (e toda tabela de usuário a partir daí)

**Contexto.** O humano pode mudar a estrutura de login no futuro. Pelo plano original, toda tabela de memória teria FK direta para `auth.users` e RLS por `auth.uid()`. Isso amarraria a memória inteira ao Supabase Auth.

**Opções.**
1. *FK direta para `auth.users` e `auth.uid()` em toda política.* É mais simples. Trocar o provedor de login exigiria alterar FKs e políticas de todas as tabelas.
2. *Indireção leve (escolhida).* `north_profiles(user_id)` é a única tabela ligada a `auth.users`; as demais referenciam `north_profiles`. O RLS usa `public.north_uid()`, que hoje é só `auth.uid()`.

**Decisão.** Opção 2.

**Consequências.**
- Mudanças **dentro** do Supabase Auth (tela, fluxo, provedores, Google, MFA, magic link, OTP) não afetam a memória: o `user_id` continua o mesmo.
- Para **sair** do Supabase Auth (Clerk, Auth0, Firebase etc., via "third-party auth" do Supabase), muda só o corpo de `north_uid()` (ex.: ler `auth.jwt()->>'sub'` ou mapear para o UUID existente) e o vínculo de `north_profiles`. Os UUIDs de usuário são preservados por mapeamento; as tabelas de memória não mudam.
- A exclusão LGPD continua em cascata: `auth.users → north_profiles → tabelas`.
- Custo: um trigger em `auth.users` para criar o perfil, que precisa ser à prova de falha para nunca bloquear o cadastro, e um backfill dos usuários existentes.

**Regras que decorrem disso.**
- **Nunca** apagar e recriar usuários para migrar login: a cascata apaga toda a memória.
- Contas duplicadas da mesma pessoa (e-mail e Google sem vínculo de identidades) viram usuários distintos. Prefira o *identity linking* do Supabase. Mesclar contas exige uma tarefa própria, com 🛑.

## DEC-002 — Zero Lovable (D14)

- **Data:** 01/12/2026 · **Status:** aprovada pelo humano · **Fases afetadas:** FL (nova, entre F0 e F1), F6.5, F17; revisa D11 e D12

**Contexto.** O projeto depende do Lovable no build, na IA de texto e de memória, na voz ao vivo, no login Google, no Supabase de produção (Lovable Cloud), nos e-mails, no cron, nos segredos, no relato de erros e na hospedagem. Primeiro se cogitou manter o Lovable só como reserva. O dono decidiu **remover o Lovable por completo** e construir o backend equivalente.

**Decisão.** Nenhum serviço, pacote ou código do Lovable permanece, nem como reserva. Substitutos:

| Lovable | Substituto |
|---|---|
| Lovable Cloud (Supabase gerenciado) | Projeto Supabase próprio (F17.5) |
| Gateway de IA (texto e memória) | Claude direto + reserva direta a decidir (FL.4 🛑) |
| Gateway de voz ao vivo | API de voz em tempo real direta (FL.5 🛑) → voz de reserva já existente |
| Broker de login Google | Google OAuth nativo do Supabase (FL.6) |
| E-mails de Auth | SMTP próprio (FL.7 🛑) |
| Cron do Lovable | `pg_cron` + Vault (F3.3) |
| Segredos no Lovable | Variáveis da hospedagem + Supabase Vault (FL.8) |
| Relato de erros do editor | `error-reporting.ts` + `north_client_errors` (FL.9) |
| `@lovable.dev/vite-tanstack-config` + hospedagem | Vite configurado à mão + hospedagem própria (FL.2, FL.10 🛑) |
| Sincronização pelo Lovable | Git local; remoto e deploy feitos pelo humano (FL.11, F17.2) |

**Consequências.**
- Banco não tem "fallback" entre provedores: a saída do Lovable Cloud é uma **migração** com corte planejado (F17.5), preservando os `id` de usuário (DEC-001).
- O dono passa a operar e pagar diretamente Supabase, provedores de IA e voz, SMTP e hospedagem. Cada um entra no inventário LGPD como operador.
- Login por e-mail/senha não muda. A migração das senhas depende do que o Lovable Cloud deixa exportar (🛑 na F17.5).
- Edições pelo editor do Lovable deixam de ser o fluxo de trabalho. Mudanças feitas lá depois da FL criam divergência e precisam ser trazidas à mão.

**Pendências do humano** (viram 🛑 nas tarefas): reserva de IA (FL.4), provedor e chave de voz ao vivo (FL.5), cliente OAuth do Google (FL.6), SMTP e domínio de envio (FL.7), hospedagem (FL.10), exportação do Lovable Cloud (F17.5).

## DEC-003 — PostgreSQL puro, sem Supabase; login no Better Auth

- **Data:** 04/12/2026 · **Status:** aprovada pelo humano ("Postgres puro, sem Supabase"; "não terá mais nada do Lovable"; "fazer tudo de graça") · **Executada por:** Claude, antes do agente começar · **Revisa:** DEC-002 (o substituto do Lovable Cloud deixa de ser "Supabase próprio") e D11

**Contexto.** O dono decidiu sair do Lovable por completo e manter o banco "100% no Postgres", com custo zero de infraestrutura.

**Decisão.**
- Banco: Postgres 17 próprio (`docker-compose.yml`: imagem `pgvector/pgvector:pg17` + `pg_cron` + `pg_partman`), migrations em `db/migrations/` aplicadas por `scripts/db/migrate.mjs`.
- Segurança: o app conecta como `north_app` (não é dono das tabelas, sem `BYPASSRLS`); dado de usuário só dentro de `withUser()`, que define `app.user_id`; RLS por `north_current_user_id()` (e `north_uid()` a partir da F0.7).
- Login: Better Auth (e-mail/senha, nova senha por e-mail, confirmação opcional, Google opcional), tabelas `"user"`, `session`, `account`, `verification`, `"rateLimit"` com IDs UUID.
- E-mail: SMTP (dev: Mailpit).
- Sem `pgmq`, `pg_net`, Edge Functions, Storage nem Vault do Supabase: fila em tabela + worker Node, adaptador de armazenamento próprio, segredos em variáveis de ambiente (ver PLANO A.3).

**Consequências.**
- DEC-001 continua valendo e fica mais importante: o login acabou de mudar (Supabase Auth → Better Auth). `north_profiles` passa a referenciar `"user"(id)`; `north_uid()` substitui `auth.uid()`.
- Os usuários de teste do Supabase local foram descartados (não havia usuários reais).
- Validação: e2e 21/21 (login, conversa, RLS no banco, histórico forjado ignorado, visitante não grava, nova senha por e-mail, sessões revogadas, sair, exclusão em cascata), no servidor de desenvolvimento e no build de produção.

## DEC-004 — Voz em tempo real removida; voz no navegador é a principal

- **Data:** 04/12/2026 · **Status:** implementada; **a confirmar pelo humano** (FL.5b) · **Revisa:** DEC-002 (linha "gateway de voz ao vivo")

**Contexto.** A voz ao vivo usava o gateway do Lovable. A DEC-002 previa trocá-lo por uma API de voz em tempo real direta (paga). Em 04/12 o dono pediu custo zero de infraestrutura.

**Decisão.** A voz ao vivo saiu. A voz da North roda no navegador: transcrição do navegador (ou Whisper local) → `/api/chat` (mesma conversa, memória e fallback de IA do texto) → fala do navegador. A abertura vem do módulo de persona de voz (`/api/voice-config`). O canal `voice_live` fica reservado para um provedor de tempo real no futuro (FL.5b).

**Consequências.** Sem custo de voz. A latência e a naturalidade são menores que as de uma voz em tempo real. Se o dono quiser voz em tempo real, ela entra como camada opcional e paga, caindo na voz do navegador em falha.

## DEC-005 — Camada de IA trocável por configuração

- **Data:** 04/12/2026 · **Status:** aprovada pelo humano ("Claude de início, mas tudo escalonável para as mudanças de IA") · **Revisa:** FL.4

**Decisão.** Toda geração passa por `generateWithAI()`. Provedores ficam no registro `src/lib/ai/providers/registry.ts`; a ordem de tentativa vem de `AI_PROVIDERS` (ex.: `claude` ou `claude,openai_compat`). Provedores atuais: `claude` (modelo por tarefa: `ANTHROPIC_CHAT_MODEL`, `ANTHROPIC_MEMORY_MODEL`) e `openai_compat` (qualquer API compatível com a da OpenAI: OpenAI, Groq, OpenRouter, Ollama, Gemini compatível). Mantidos: regras de fallback, timeout e circuito.

**Consequências.** Trocar de modelo ou provedor compatível é só configuração; um provedor de outro tipo exige um adaptador novo e o registro. A reserva de produção ainda não foi escolhida (FL.4b 🛑).

## DEC-006 — Memória de crise: sensível, só para cuidado (D16)

- **Data:** 04/12/2026 · **Status:** aprovada pelo humano ("Guardar como sensível, só para cuidado: nunca citar espontaneamente, só usar para ajustar o tom") · **Fases:** F2.4, F6.3, F6, F16.4

**Contexto.** O plano garantia o encaminhamento em crise (CVV/SAMU), mas não dizia o que acontece depois com a memória desse relato.

**Opções avaliadas.** (a) não guardar; (b) guardar e poder retomar com cuidado; (c) **guardar como sensível, só para cuidado**; (d) decidir com profissional de saúde mental.

**Decisão.** (c). Relatos de ideação suicida ou autolesão são classificados como `sensitive` com a marca `care_only`.

**Regras.**
- A North **nunca** cita o assunto por iniciativa própria, nem como lembrança, pergunta ou exemplo.
- O item não entra como texto no contexto da IA; o Context Injection recebe só um sinal de tom (mais acolhimento, menos cobrança).
- Se a própria pessoa retomar o assunto, a North acolhe normalmente e mantém o encaminhamento.
- Exige o consentimento `sensitive_memory`. Sem ele, nada é derivado; o encaminhamento continua.
- Leitura de item `care_only` gera `READ_SENSITIVE` na auditoria (F14).

**Consequências.** Mais cuidado e menos risco de a North soar invasiva; a classificação de crise precisa de teste com falsos negativos baixos (F2.4).

## DEC-007 — Toda conversa é memorizada e processada pelo pipeline (D17)

- **Data:** 04/12/2026 · **Status:** aprovada pelo humano ("Todas as conversas serão geradas e memorizadas, compiladas e compactadas conforme os planejamentos do banco de dados") · **Fases:** F2.1, F4, F5, F6.3, F7, F12, F13

**Decisão.** Toda conversa passa pelo pipeline completo: ingestão (F4), extração de fatos (F5), consolidação e resumos (F7), revisão e esquecimento inteligente (F12/F13.5) e arquivamento térmico HOT → WARM → COLD (F13). **Não há prazo de expiração por idade** para dados de conversa enquanto a conta existir; dado antigo deixa o centro da conversa, mas continua recuperável no modo histórico.

**Limites (LGPD, não negociáveis).** Continuam valendo: os consentimentos da F2.2 (sem `memory_long_term` não há memória de longo prazo; sem `sensitive_memory` não há dado sensível), as preferências de assunto (F2.3), ocultar/arquivar/excluir (D3), a exportação (F2.6) e a exclusão completa da conta, incluindo a camada fria (F2.5, F13.6). Logs técnicos mantêm prazos próprios (ex.: erros da interface 30 dias, auditoria 90 dias no banco + arquivo).

**Consequências.** O volume cresce sem teto; a F4.9 (medição de espaço) e a F17.1 (hospedagem gratuita) precisam considerar isso, com a F13 tirando o texto bruto antigo do banco.

## DEC-008 — Execução local sem git; projeto pronto para o git

- **Data:** 04/12/2026 · **Status:** aprovada pelo humano ("o projeto ainda não será executado em git, pode focar somente na parte local [...] Deixe tudo pronto para ser lançado no git assim que possível") · **Revisa:** F0.2, regra 15 e passo 7 do `AGENTE.md`/`SOUL.md`

**Decisão.** O agente trabalha sem `.git`. O commit por tarefa é substituído por um **snapshot `.tgz` antes de cada tarefa** em `/opt/data/backups/northdb/snapshots/` (fora do projeto, sem `node_modules`, `data`, `.output` e `marketing`), mais a lista de arquivos alterados no `PROGRESSO.md`. O projeto fica sempre pronto para o git: `.gitignore` completo e `scripts/git-ready-check.mjs` passando.

**Consequências.** Sem diff linha a linha nem histórico navegável; desfazer = restaurar snapshot (só com aprovação). Os snapshots ocupam disco (C: tem ~45 GB livres; cada um deve ficar abaixo de ~5 MB). O lançamento no git segue `GIT-LANCAMENTO.md`.

## DEC-009 — Base de PDFs de psicologia (D10)

- **Data:** 04/12/2026 · **Status:** pasta criada; **direito de uso pendente** · **Fases:** F11

31 PDFs extraídos em `data/pdfs/`, com manifesto em `data/pdfs-manifesto.json`. A maioria são livros comerciais com direito autoral (um vindo de acervo não autorizado). A ingestão (F11.3+) só usa PDFs com `direito_de_uso = CONFIRMADO` pelo humano. O currículo `ccv_ppgpsico_dr_Maria_SJL.pdf` fica fora (dado pessoal de terceiro).

## DEC-010 — `marketing/` e PDFs da raiz fora do git (provisório)

- **Data:** 04/12/2026 · **Status:** **`marketing/`: aprovada pelo humano** ("O marketing é uma pasta à parte de todo o projeto solicitado"); PDF da raiz: provisório · **Tarefa:** F0.2 · **Relaciona:** DEC-008, `GIT-LANCAMENTO.md` ("Antes", item 3)

**Contexto.** O `scripts/git-ready-check.mjs` falhou em 3 pontos: o PDF `North-relatorio-experiencia-evolucao-final.docx.pdf` na raiz (fonte do W3, cujo texto já está em `fontes/W3`) e 2 PDFs em `marketing/`. `marketing/` tem ~670 MB (imagens, HTML, PDFs; os zips já eram ignorados por `*.zip`). Sem ela, o que seria versionado cai de 407 MB para ~0,9 MB. O destino de `marketing/` é decisão do humano (`GIT-LANCAMENTO.md`).

**Opções.** (1) `marketing/` e `/*.pdf` no `.gitignore` (**aplicada**, reversível: basta apagar as 2 linhas); (2) repositório separado para `marketing/`; (3) Git LFS (cotas gratuitas pequenas, ~1 GB); (4) versionar junto (estoura o tamanho razoável e não passa no checador por causa dos PDFs).

**Decisão do humano (04/12).** `marketing/` **não faz parte do projeto da North** deste plano: fica fora do git de forma definitiva, o agente não lê, não altera e não usa nada dela, e os snapshots continuam excluindo a pasta. Se um dia ela tiver histórico, será em repositório próprio. O PDF da raiz segue fora do git (o texto já está em `fontes/W3`).

**Recomendação original.** (1) agora; quando o git for liberado, (2) se o marketing precisar de histórico. Não muda nada para o usuário da North. Os arquivos continuam no disco; os snapshots do agente já excluem `marketing/`.

## DEC-011 — Acesso do agente ao app local: `allowedHosts` no Vite e origem confiável por variável

- **Data:** 04/12/2026 · **Status:** aplicada (só desenvolvimento); a variável no `.env` depende do humano · **Tarefa:** F0.5

**Contexto.** O agente acessa o app por `http://host.docker.internal:8080`. O Vite 8 bloqueia hosts que não sejam `localhost`/IP; o Better Auth recusa (403) POST com cookie e URLs de retorno vindos de origem fora de `BETTER_AUTH_URL`.

**Opções.** (1) `trustedOrigins` fixo no `src/server/auth.ts` — exige mexer no login (regra 8); (2) **variável `BETTER_AUTH_TRUSTED_ORIGINS`**, já lida pelo Better Auth, sem mudar código — escolhida; (3) `disableOriginCheck` — descartada (desliga a proteção CSRF).

**Consequências.** `vite.config.ts` ganha `server.allowedHosts: ["host.docker.internal"]` (vale só para o servidor de desenvolvimento). `.env.example` documenta a variável. Em produção a variável fica vazia (F17.1). O e2e reescreve o link de nova senha para o endereço do app em teste.

## DEC-012 — Serviço `worker` no `docker-compose.yml` (F0.6)

- **Data:** 04/12/2026 · **Status:** aplicada (é a única mudança no compose permitida pela F0.6); verificação do container depende do humano · **Tarefa:** F0.6

**O que mudou no compose.** Só foi **acrescentado** o serviço `worker` (container `north-worker`, imagem `north-worker:dev`, build `docker/worker/Dockerfile` com contexto na raiz, `depends_on: db (healthy)`, `restart: unless-stopped`, `stop_grace_period: 15s`). `db` e `mail` não mudaram. `npm.cmd run db:up` (`docker compose up -d --build`) passa a construir e subir o worker.

**Escolhas e motivos.**
- **Conexão:** `WORKER_DATABASE_URL=postgresql://north_worker:${NORTH_WORKER_DB_PASSWORD}@db:5432/north`, interpolada pelo compose a partir do `.env` (a senha não fica no arquivo versionado; o checador aceita `${VAR}` como marcador). Sem valor padrão de propósito: `${VAR:-x}` seria tratado como segredo pelo checador. Se a variável faltar, o compose avisa e o worker fica tentando (não derruba `db`/`mail`). A senha atual é segura para URL; se um dia tiver `@ : / ? # %`, precisa ser codificada.
- **Imagem:** `node:26-slim` (LTS em dez/2026; mesma versão maior com que os testes rodaram no container do agente, v26.12.1). `npm ci --omit=dev` **dentro da imagem**; o `node_modules` do Windows nunca entra (`.dockerignore` novo, que também exclui `.env*`, `data`, `marketing`, `docs`, `tests`, PDFs e zips).
- **TypeScript:** roda direto no Node com o carregador existente `scripts/test-loader.mjs` (reaproveitado, não copiado: o mesmo arquivo serve testes e worker). O código do worker evita sintaxe que a remoção de tipos não aceita (enum, namespace, parameter properties).
- **Segurança:** o worker recusa rodar como superusuário ou com `BYPASSRLS` (sai com código 1 e não reinicia o laço); logs só têm eventos, códigos de erro e IDs — nem o conteúdo do `NOTIFY`, nem a mensagem completa de erro de conexão.

**Observação para a F4 (embeddings).** Na simulação da imagem (`npm ci --omit=dev` em Linux, pasta de rascunho fora do projeto) o npm **não executou** os scripts de instalação de `onnxruntime-node` e `protobufjs` (o npm novo exige aprovação de *install scripts*). O worker de hoje não usa esses pacotes. Quando a F4 precisar do modelo local, decidir entre aprovar esses scripts no `package.json`/`.npmrc` ou outra forma de instalar o runtime — decisão a registrar na F4.1. A instalação de produção ficou com ~760 MB (puxada pelo `@huggingface/transformers`); a imagem pode ser enxugada depois (dependências separadas por serviço), sem urgência.

## DEC-013 — Ambiente local inteiramente no Docker (banco, Mailpit, migrations, worker e app)

- **Data:** 04/12/2026 · **Status:** **aprovada pelo humano** ("Pode fazer o que falta e tudo rodará no Docker por hora") · **Tarefas:** F0.6 (verificação do container), Gate F0 · **Revisa:** DEC-012 (compose), regras 1, 3, 4 e 16 do `AGENTE.md`/`SOUL.md`

**Contexto.** Até aqui o banco, o Mailpit e o worker rodavam no Docker, mas as migrations eram aplicadas pelo Windows (`npm.cmd run db:migrate`) e o app rodava no `npm.cmd run dev`. O worker subia antes das migrations e ficava tentando. O humano decidiu que, por enquanto, tudo roda no Docker.

**O que mudou.**
- `docker-compose.yml`: novo serviço one-shot **`migrate`** (container `north-migrate`, `docker/migrate/Dockerfile`, mesmo `scripts/db/migrate.mjs`, `depends_on: db healthy`, `restart: "no"`; admin local do compose `postgres@db:5432` e senhas dos papéis vindas do `.env` por interpolação). Novo serviço **`app`** (container `north-app`, `docker/app/Dockerfile`, porta `127.0.0.1:8080`, `env_file: .env` + troca de host: `DATABASE_URL` → `north_app@db:5432`, `SMTP_HOST=mailpit`, `SMTP_PORT=1025`; o app **não recebe** `MIGRATION_DATABASE_URL`, `WORKER_DATABASE_URL` nem as senhas dos papéis; *healthcheck* em `/api/auth-options`; `stop_grace_period: 40s`). `worker` e `app` dependem de `migrate: service_completed_successfully`. O `mail` ganhou o apelido de rede `mailpit` (o nome do serviço continua `mail`, para não deixar container órfão nem mudar comandos antigos). *Healthcheck* do `db` passou a usar `-h 127.0.0.1` + `start_period: 10s`: na 1ª subida o Postgres roda um servidor temporário só no socket, e o `pg_isready` pelo socket dava "healthy" cedo demais para o `migrate`.
- `docker/app/Dockerfile` (2 estágios): `npm ci` completo + `npm run build` no estágio de build; a imagem final leva **só `.output/`** (o Nitro já empacota o que o servidor usa), `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=8080`, usuário `node`.
- `docker/migrate/Dockerfile`: as 5 primeiras instruções são idênticas às do worker de propósito (o Docker reaproveita a camada de dependências).
- `.dockerignore`: também exclui `.claude` e `north-projeto`.
- `package.json`: `db:up` = `docker compose up -d --build db mail migrate worker` (tudo **menos o app**, para o `npm.cmd run dev` continuar usando a porta 8080); novos `docker:up` (`docker compose up -d --build`, tudo), `docker:down`, `docker:migrate` (`docker compose run --rm migrate`), `docker:logs`. `db:migrate`/`db:status` pelo Windows continuam funcionando.
- `.env.example` e `README.md` (seção "Rodando localmente") com o fluxo Docker. O `.env` real **não foi editado**. Login, camada de IA e código do app **não foram alterados**.
- `tests/e2e/login-chat.e2e.mjs`: rotas `/api/auth/*` passam pelo `authRequest()` da fixture (espera o `X-Retry-After` em 429).

**Opções consideradas.**
1. *Imagem única para app, worker e migrate.* Menos builds, mas a imagem do app carregaria `node_modules` de produção inteiro (~760 MB) e o worker o `.output`. Descartada.
2. *`migrate` usando a imagem do worker com outro comando.* Duas definições do mesmo `image:` com e sem `build:` fazem o Compose tentar baixar a imagem antes de construir. Descartada.
3. *Três Dockerfiles, camada de dependências compartilhada por cache* — **escolhida**.
4. *Renomear o serviço `mail` para `mailpit`.* Deixaria o container antigo `north-mailpit` órfão e com conflito de nome no próximo `up`. Trocado por apelido de rede.

**Consequências.**
- Um único `docker compose up -d --build` sobe banco → migrations → worker e app. Migrations novas são aplicadas a cada `up` (ou com `docker compose run --rm migrate`). Se uma migration falhar, `migrate` sai ≠ 0 e **worker e app não sobem** (o erro aparece em `docker logs north-migrate`).
- O app no Docker é **build de produção** (sem recarga automática). Para desenvolver com recarga: `docker compose stop app` + `npm.cmd run db:up` + `npm.cmd run dev`.
- `BETTER_AUTH_URL` continua `http://localhost:8080` (endereço do navegador no Windows; a porta é publicada); o agente segue usando `http://host.docker.internal:8080` (a origem já está em `BETTER_AUTH_TRUSTED_ORIGINS`).
- **Medido no ensaio:** depois do SIGTERM o servidor fecha na hora, mas o processo só termina quando expiram as conexões ociosas do pool (`idleTimeoutMillis: 30_000` em `src/server/db.ts`): **exit 0 em 30,0 s**. Por isso `stop_grace_period: 40s` (com 15 s o Docker mataria com SIGKILL, exit 137). Melhoria futura (fora deste escopo, mexe no servidor): fechar o pool no SIGTERM.
- O `npm ci` da imagem bloqueia os *install scripts* de `onnxruntime-node`/`protobufjs` (já registrado na DEC-012); o build e o app não precisam deles hoje. Decisão fica para a F4.1.
- Senhas com `@ : / ? # %` precisam ser codificadas, porque o compose monta as URLs por interpolação (as atuais são seguras; conferido sem imprimir).

## DEC-014 — Repositório git com sincronização automática entre Windows e Mac

- **Data:** 04/12/2026 · **Status:** aprovada pelo humano ("o git rode o sistema do Docker em um computador Windows e um sistema do Mac, onde se atualiza sozinho a cada commit [...] os dois não vão mexer simultaneamente"; "Mover para C:\dev\north") · **Encerra:** DEC-008 · **Revisa:** regra 15 e passo 7 do `AGENTE.md`/`SOUL.md`

**Decisão.**
- O projeto saiu do OneDrive: agora fica em `C:\dev\north` (no Windows) e é um repositório git, branch `main`, com remoto privado no GitHub configurado pelo humano. A cópia antiga em `OneDrive\Documentos\north-projeto` fica só como backup; a pasta `marketing/` continua lá (DEC-010). No container do Hermes o caminho continua `/workspace/north`.
- **Ganchos** (`.githooks/`, ativados com `git config core.hooksPath .githooks` pelo script de instalação): `post-commit` envia ao GitHub e reconstrói o Docker da máquina; `post-merge` reconstrói o Docker depois de baixar commits. Dentro de containers não fazem nada.
- **Vigia** (`scripts/sync/north-sync.sh`, a cada minuto: Agendador de Tarefas "North Sync" no Windows, `launchd` `com.north.sync` no Mac): baixa commits novos quando a máquina está limpa; envia commits locais ainda não enviados (inclusive os do agente) e atualiza o Docker; com alterações sem commit ou commits divergentes, não mexe em nada e registra em `logs/north-sync.log`.
- **Instalação** por máquina: `scripts/setup/instalar-windows.ps1` e `scripts/setup/instalar-mac.sh` (detecta chip Apple ou Intel).
- `.gitattributes` fixa fim de linha LF (o mesmo código roda no Windows, no Mac e no Linux dos containers).
- **O agente** volta a fazer um commit por tarefa, mas nunca `push`/`pull`; o vigia do Windows envia os commits dele.

**Fica fora do git, por máquina:** `.env` (segredos; copiado uma vez por meio seguro), o banco (cada máquina tem o seu Postgres; as migrations mantêm a estrutura igual; dados de conversa nunca vão para o git), `data/pdfs/`, `backups/`, `logs/`.

**Consequências.** Uso de uma máquina por vez: antes de trocar, fazer commit. Os snapshots `.tgz` da DEC-008 deixam de ser necessários (podem ser apagados depois do primeiro envio). Rodar `npm.cmd run dev` com o app do Docker no ar dá conflito na porta 8080: pare o app (`docker compose stop app`) antes; um commit ou sincronização sobe o app de novo.


## DEC-015 — Ambiente da North por variável própria (`NORTH_ENV`), separado do `NODE_ENV`

- **Data:** 07/12/2026 · **Status:** proposta aprovada pelo humano ("Pode propor"); implementação pelo `northacesso` na primeira tarefa que precisar dela (A2.6 ou A3.1) · **Relaciona:** DEC-013, PLANO do `northacesso` A2.6, A3.1

**Contexto.** As imagens Docker do app, do migrate e do worker fixam `NODE_ENV=production` (é o modo de build/execução do Node, não o ambiente do negócio). As tarefas A2.6 (e-mail confirmado obrigatório em produção) e A3.1 (adaptador de teste do 18+ recusado em produção) dependem de saber se o ambiente é produção. Se usassem `NODE_ENV`, o app local no Docker seria tratado como produção: o adaptador de teste não funcionaria e não daria para cadastrar ninguém nem rodar o e2e até existir o método 18+ real (que depende do jurídico).

**Decisão.** Criar a variável `NORTH_ENV` com os valores `local` e `production`.
- Valor ausente ou desconhecido = **`production`** (falha segura: esquecer a variável nunca libera o modo de teste).
- O `docker-compose.yml` local define `NORTH_ENV=local` para o app (e para o worker/migrate se vierem a usar). **O humano autoriza** esta mudança pontual no compose quando o `northacesso` chegar à tarefa (AGENTE regra 10).
- `NODE_ENV` continua como está e não é usado para decisão de segurança.
- Uma função única no servidor (ex.: `isProduction()` em `src/server/`) lê a variável; nenhum outro arquivo lê `NORTH_ENV` direto. Teste prova: ausente → produção; `production` → adaptador de teste recusa e e-mail confirmado é obrigatório.

## DEC-016 — Contas antigas descartadas; contas (inclusive de teste) só nascem com ticket 18+

- **Data:** 07/12/2026 · **Status:** aprovada pelo humano ("pode apagar todas as contas existentes"; "Nenhuma conta antiga antes desse processo será considerada"; testes "somente com tickets para ser rastreável") · **Relaciona:** PLANO do `northacesso` A2.1, A2.2, A3.5; DEC-018

**Decisão.**
- **Nenhuma conta criada antes do módulo 18+ é migrada.** Não existe regra de transição para contas antigas (resolve a pendência da A2.2 e a do nome da A2.1: não há nome antigo a preservar). Não é preciso criar o caminho "verificar a idade com a conta já aberta" para elas.
- **Como apagar:** o roteiro do Gate F0 (`docker compose down -v`) recria o banco vazio, o que já remove todas as contas e os dados ligados a elas. Por isso não se faz nenhum `DELETE` à parte (AGENTE regra 13). O humano autorizou a perda desses dados, que são de teste.
- **Toda conta, inclusive de teste, só nasce com ticket 18+ válido**, para ser rastreável. A partir da A3.5, fixtures (`test:fixtures`) e o e2e obtêm o ticket pelo adaptador de teste (só com `NORTH_ENV=local`, DEC-015) e passam pelo mesmo cadastro do app. Nenhum atalho que insira usuário direto no banco. Até a A3.5 existir, os testes atuais continuam como estão e são convertidos na própria A3.5 (faz parte do aceite dela).

## DEC-017 — E-mail confirmado: fonte única é o Better Auth

- **Data:** 07/12/2026 · **Status:** aprovada pelo humano ("Pode") · **Relaciona:** PLANO do `northacesso` A2.2, A2.6

**Decisão.** O estado `pending_email` **não é gravado** no estado da conta da A2.2. Ele é derivado de `"user"."emailVerified"` do Better Auth (conta `active` com e-mail não confirmado, quando a confirmação é exigida, é tratada como `pending_email` pela guarda central A2.4). Assim os dois nunca se contradizem. Os estados gravados ficam: `active`, `locked`, `suspended`, `deletion_requested`.

## DEC-018 — Ordem: Gate F0 antes do `northacesso`; Word pessoal fora do git

- **Data:** 07/12/2026 · **Status:** aprovada pelo humano ("Pode rodar de acordo com sua recomendação"; "esses Words são orientações pessoais. Pode até pôr em pasta de arquivados (Material de apoio)") · **Relaciona:** Gate F0 do `northdb`, Gate A0 do `northacesso`, DEC-010

**Decisão.**
- O humano roda o roteiro Docker do **Gate F0** (o `down -v` apaga o banco, DEC-016) **antes** de o `northacesso` começar a A0.1. Assim nada do que o `northacesso` criar no banco é apagado depois, e a pergunta do Gate A0 "a A1 pode seguir antes do Gate F0?" deixa de existir.
- Arquivos Word pessoais do humano ficam em `material-de-apoio/` na raiz, **fora do git** (`.gitignore`: `material-de-apoio/`, `/*.docx`, `~$*`). O texto do backlog continua versionado em `docs/hermes-acesso/fontes/BACKLOG.md`.

## DEC-019 — Gate A0 do `northacesso`: classes de acesso, voz, página inicial e ordem do 18+

- **Data:** 07/12/2026 · **Status:** aprovada pelo humano no 🛑 Gate A0 · **Relaciona:** PLANO do `northacesso` A1.1–A1.6, A2.4, A3.5; `docs/hermes-acesso/MAPA-ROTAS.md` (commits `d02b3f8`, `1071754`)

**Decisão.**
1. **`/api/voice-config` exige autenticação:** disponível para toda sessão válida; visitante recebe 401. (A guarda central da A2.4 pode acrescentar as regras de conta depois, como em toda rota privada.)
2. **Página `/`:** mesma URL. A apresentação e a faixa de apoio (CVV 188, SAMU 192) continuam públicas; a conversa (texto, voz e atalhos de sentimento) só aparece para quem pode.
3. **Classes de acesso:** pública, **conta**, privada, administrativa (+ `desligado` para endpoints do Better Auth que ficam fora de uso: `delete-user`, `change-email` e Google até a A3). A classe **conta** cobre só as rotas de sessão do Better Auth (sair, listar e revogar sessões, trocar a senha, atualizar `name`/`image`) e as futuras `GET /api/account/me` e `POST /api/account/deletion`; funciona em qualquer estado da conta e nunca chama a IA nem lê memória ou mensagens.
4. **Janela A2.4 → A3.5:** a guarda central nasce conferindo sessão, conta ativa e papel; a exigência de 18+ `VERIFIED` é ligada na A3.5, junto com a conversão dos testes para o ticket (DEC-016).
5. **Propostas menores aprovadas:** script `test:acesso` no `package.json` na A1.1 (os testes de `tests/acesso/` ficam fora do `npm test`); o e2e deixa de imprimir texto da IA e de lembranças na A1.6 (só tamanhos e contagens, AGENTE regra 5); commit pequeno de documentação para registrar o hash da última tarefa (o vigia da DEC-014 não envia com alteração pendente).

**Consequências.** A1.5 aplica o item 1; A1.4 aplica o item 2; a matriz do `MAPA-ROTAS.md` (linha 7 e colunas S18) vale com o item 4: até a A3.5, a coluna S18 só se aplica às regras de conta, não ao 18+.


## DEC-020 — A3.0: método de aferição de idade 18+ (opções para o humano e o jurídico)

- **Data:** 07/12/2026 · **Status:** 🛑 **ABERTA — aguardando decisão do humano com o jurídico.** O `northacesso` **não escolhe** (PLANO A3.0). · **Relaciona:** BL §4, §4.1–§4.4, §7, §7.1; PLANO A3.0–A3.11; AGENTE regras 8 e 9; DEC-015, DEC-016
- **RASCUNHO — depende de validação jurídica.** Este texto é material de trabalho para o jurídico; não é parecer nem define base legal.

**O que já está decidido e não muda com o método** (BL §4.3, AGENTE regra 8):
- Só pessoas com 18 anos ou mais; sem conta de menor ou de responsável (BL §4, decisão de produto).
- Nenhum documento, foto, selfie, biometria, CPF, data de nascimento ou cópia de evidência é guardado pela North em banco, arquivo, log, backup, analytics ou pasta temporária persistente. Fica só o **estado mínimo**: estado do 18+, código do método, data, validade e quem decidiu (id do operador ou do provedor), sem dado pessoal do documento.
- **Autodeclaração, OCR de foto do documento e estimativa facial simples não aprovam a maioridade** (BL §4.3). Podem, no máximo, servir de triagem antes de um método que aprove.
- Toda conta nasce com ticket 18+ de uso único (DEC-016), consumido no servidor antes da criação da conta (A3.5).
- Qualquer método entra como um **adaptador** do `AgeVerificationService` (A3.1). Por isso a A3.1–A3.5 e a A3.7–A3.9 avançam com o adaptador de teste (só com `NORTH_ENV=local`); **só a A3.6 espera esta decisão**.

**Termos do Decreto nº 12.880/2026 (art. 2º), para a conversa com o jurídico:** *aferição de idade* é o termo geral (verificar, estimar ou inferir a idade, por análise documental, biométrica, de padrões de uso etc.); *verificação de idade* é a aferição "de alto grau de confiabilidade, nos termos estabelecidos pela ANPD", que confere a veracidade do atributo etário. A pergunta central é **qual dos dois a North precisa e com que método**.

### Opções de método

| | **M1. Verificação assistida por operador, com a CIN** (piloto manual) | **M2. Serviço externo especializado** (documento + prova de vida, ou atestado de idade) | **M3. Leitura automática do QR da CIN pela própria North** | **M4. Atestado de idade de uma credencial digital** (ex.: carteira digital/gov.br, "sinal de idade" do Decreto) |
|---|---|---|---|---|
| **Como funciona** | A pessoa inicia o desafio na North e faz uma chamada de vídeo curta, ao vivo, com um operador autorizado. O operador valida a CIN com o **aplicativo oficial** (leitura do QR) e confere, olhando ao vivo, que quem está na chamada é a pessoa da foto. Ele marca no painel "18+ confirmado", "não elegível" ou "inconclusivo". Nada é gravado. | A North abre a sessão no provedor; a pessoa envia o documento e faz a prova de vida **no provedor**; a North recebe só o resultado ("maior de 18: sim/não/inconclusivo") por retorno assinado, com um id de transação. | A North lê o QR da CIN no navegador e confere a assinatura digital do conteúdo sem intervenção humana. | A pessoa autoriza uma credencial digital oficial a informar à North **só** "tem 18 anos ou mais". |
| **Situação hoje** | Viável já: não precisa de API nem de contrato. | Viável com contrato; há fornecedores no Brasil e fora. | **Não viável hoje:** o backlog não achou API pública nem especificação pública para validar o QR (BL §4.1). Sem isso, seria "foto/OCR", que não aprova. | **A investigar:** não sei se existe hoje um caminho aberto a empresa privada. Não assumo que exista. |
| **Custo** | Sem licença. Custo de **tempo de operador** por pessoa (a medir no piloto), mais treinamento e escala de horário. | **Cobrança por verificação** (a cotar com 2–3 fornecedores) + contrato. Pode exigir chave de API e endereço de retorno público. | Desenvolvimento próprio; depende de existir a especificação oficial. | A levantar. |
| **Dado que passa pela North** | Imagem ao vivo na tela do operador (nome, foto, data de nascimento) — **visto por uma pessoa, não guardado**. Guardado: estado, método, data, id do operador. | Nenhum dado do documento chega à North; só o resultado e o id da transação. **O provedor** coleta documento e biometria (dado sensível, LGPD art. 11) e os retém pelo prazo dele. | Conteúdo do QR no navegador ou no servidor, só durante a checagem. | Só o atributo "18+", se a credencial permitir isso. |
| **Comprovação de que é o titular** | Comparação ao vivo pelo operador (procedimento a escrever). | Prova de vida do provedor. | **Não resolve sozinho:** precisa de outro passo. | Depende da credencial (login da própria pessoa). |
| **Riscos** | Não escala; erro humano; uma pessoa vê dados do documento (exige papel restrito, MFA e registro de quem decidiu, A4.1/A4.4); horário e acessibilidade; risco de alguém gravar a tela. | Terceiro processa biometria; possível **transferência internacional** (Res. ANPD 19/2024); dependência e custo por uso; falha do provedor = cadastro parado. | Falsificação, se a assinatura não puder ser conferida; sem titularidade. | Disponibilidade e cobertura incertas. |
| **Esforço técnico (A3.6)** | Baixo: tela do operador na fila de revisão (A3.8/A4.3) + adaptador "operador". Nenhuma dependência nova. | Médio: adaptador HTTP + retorno assinado + segredo no `.env`. Em geral sem pacote novo; se o fornecedor exigir SDK, peço antes (regra 3). | Alto e incerto. | Desconhecido. |
| **Depende do jurídico** | Se conta como "verificação" de alto grau de confiabilidade; base legal; se o operador pode ver a data de nascimento; roteiro e registro da chamada. | Contrato de operador (LGPD art. 39), local do processamento, biometria (art. 11), transferência internacional, retenção no provedor. | Se a leitura do QR, sem titularidade, basta. | Se o atributo basta como "sinal de idade". |

M1 e M2 não se excluem: dá para começar com M1 em piloto e trocar ou somar M2 depois, porque cada método é um adaptador.

### Decisões que acompanham o método (BL §4.1)

1. **Papel da CIN:** (a) única via aceita no piloto; (b) uma entre outras (CNH, passaporte ou RG antigo via provedor); (c) não usar a CIN.
2. **Comprovação do titular:** (a) conferência ao vivo pelo operador; (b) prova de vida do provedor; (c) outra indicada pelo jurídico. Sem isso, validar o documento não basta (BL §4.1).
3. **Inconclusivo** (falha técnica ou evidência insuficiente): (a) nova tentativa imediata, até N vezes, e depois revisão humana (A3.8); (b) direto para revisão humana. Nos dois casos: acesso negado enquanto isso, mensagem acolhedora, contestação sem anexar documento.
4. **Momento da verificação:** (a) só no cadastro, refazendo se o 18+ for revogado; (b) no cadastro + revalidação periódica (prazo a definir); (c) em cada acesso em situações específicas, se a classificação jurídica exigir.
5. **Registro mínimo e prazo:** o que fica (proposta técnica: estado, método, data, validade, id do operador ou da transação do provedor; **nada** do documento) e por quanto tempo. Desafios e tickets vencidos são apagados pela rotina da A3.2 (prazo configurável).
6. **Não elegível (menor confirmado):** o que dizer à pessoa (sem culpa, com indicação de apoio) e se o bloqueio vale para novas tentativas do mesmo aparelho ou e-mail (cuidado: isso exige guardar algo; decidir com o jurídico).

### Perguntas para o jurídico (BL §7.1)
- A North (conversa emocional por IA, 18+) está no alcance do ECA Digital (Lei 15.211/2025) como serviço "de acesso provável" por menores ou impróprio para eles? Isso exige *verificação* (alto grau) ou basta *aferição*?
- Qual método é aceitável à luz das orientações da ANPD (orientações preliminares de 20/03/2026 e guia de fornecedores de 28/10/2026) e do Decreto 12.880/2026?
- Base legal da verificação, do registro mínimo e do prazo de guarda.
- Se M1: o operador pode ver a data de nascimento? A chamada precisa de aviso ou termo? Como registrar a decisão sem guardar evidência?
- Se M2: contrato de operador, local do processamento, transferência internacional, retenção da biometria no provedor.
- Revalidação: é obrigatória? Com que frequência?
- Texto de recusa (não elegível e inconclusivo) e canal de contestação.

**Referências** (para o jurídico conferir; não interpretei o conteúdo além das definições citadas):
- Decreto nº 12.880/2026: https://www.in.gov.br/web/dou/-/decreto-n-12.880-de-18-de-marco-de-2026-693683613
- ANPD, "Mecanismos confiáveis de aferição de idade: orientações preliminares": https://www.gov.br/anpd/pt-br/assuntos/eca-digital
- ANPD, guia "Fornecedores de produtos ou serviços de tecnologia da informação: escopo e obrigações gerais do ECA Digital".
- LGPD (Lei 13.709/2018), ECA (Lei 8.069/1990), ECA Digital (Lei 15.211/2025), Resolução CD/ANPD 19/2024.

**O que o humano precisa devolver para a A3.6:** o método (M1, M2, combinação ou outro), as respostas aos itens 1 a 6 e o prazo de guarda do registro mínimo. Até lá, sigo a A2 e a A3 (exceto a A3.6) com o adaptador de teste.


## DEC-021 — Política de sessão (A2.5)

- **Data:** 07/12/2026 · **Status:** 🛑 **proposta, aguardando o humano no Gate A2** (já aplicada no código com os valores recomendados, que são os mesmos que o Better Auth usava sem configuração; trocar é mudar `src/server/session-policy.ts`) · **Relaciona:** PLANO do `northacesso` A2.5; BL §2.2, §8.1; migration 0006

**O que já vale, qualquer que seja a escolha abaixo:**
- Cada pedido confere a sessão no banco (sem cache no cookie). Encerrar uma sessão vale na chamada seguinte.
- Encerram **todas** as sessões da conta: suspender, bloquear, pedir exclusão, revogar o 18+ (no banco, migration 0006) e trocar a senha pelo link do e-mail (Better Auth).
- "Sair" encerra a sessão daquele aparelho. A pessoa pode listar e encerrar as próprias sessões pelas rotas do Better Auth (classe "conta"); a tela para isso não está no plano.

**Duração (escolha do humano):**

| Opção | Vence após | Renovação | Para quem usa | Risco |
|---|---|---|---|---|
| **A (recomendada)** | 7 dias **sem uso** | quando a pessoa usa, no máximo 1×/dia | entra de novo só se ficar 1 semana sem abrir | aparelho compartilhado ou perdido fica aberto até 7 dias (dá para encerrar pelas outras sessões ou trocando a senha) |
| B | 1 dia sem uso | a cada hora de uso | entra quase todo dia | menos exposição; mais atrito para quem conversa com frequência |
| C | 30 dias sem uso | 1×/dia | quase nunca entra de novo | exposição maior para conteúdo íntimo |

**Recomendação: A.** Equilibra o cuidado com conteúdo íntimo e a experiência de companhia diária. Pontos para depois, fora da A2: limite máximo absoluto de sessão (ex.: 30 dias mesmo com uso), aviso de "entrou em um novo aparelho" e tela para ver e encerrar sessões.


## DEC-022 — Método 18+ escolhido pelo humano: OCR da CIN + comparação facial, sem prova de vida (A3.0)

- **Data:** 07/12/2026 · **Status:** **escolhido pelo humano** ("Faça um software de autenticação com OCR e aprovação por reconhecimento"; "Autorizo"; "prova de vida não é necessária") · **construção autorizada só no ambiente local**; **RASCUNHO — depende de validação jurídica** antes de qualquer uso real · **Tarefas:** A3.0 (decidida), A3.6 (adaptador), A3.10 (prova de que nada fica guardado) · **Relaciona:** DEC-020 (opções), AGENTE regra 8, BL §4.1, §4.3

**Decisão.**
- Novo método **M5**: a pessoa envia a foto da CIN e uma selfie; o servidor (1) lê o documento por **OCR** para obter a data de nascimento e (2) **compara o rosto** da selfie com a foto do documento. Aprova se a idade calculada for ≥ 18 **e** a comparação facial passar do limiar configurado; senão, `INCONCLUSIVE` ou `NOT_ELIGIBLE` conforme o caso (fluxos da A3.7/A3.8).
- **Sem prova de vida** (decisão do humano).
- Implementado como **adaptador** do `AgeVerificationService` (A3.1), na A3.6, **depois** da A3.1–A3.5 (ordem do plano mantida). Ferramentas gratuitas e locais (nenhum envio de imagem a terceiros). Dependência nova → pedido ao humano com o comando exato (AGENTE regra 3).
- **Exceção à AGENTE regra 8, autorizada pelo humano:** OCR + comparação facial pode aprovar maioridade **neste método**. Todo o resto da regra 8 continua: imagem do documento, selfie, vetores faciais, texto do OCR e data de nascimento são processados **só em memória**, descartados ao fim da requisição e **nunca** gravados em banco, arquivo, log, backup, analytics ou pasta temporária persistente. Fica só o estado mínimo (resultado, código do método, código de motivo). A A3.10 prova isso com valor-sentinela.

**Riscos registrados (para o jurídico e para revisão futura).**
1. **Sem prova de vida, a selfie pode ser uma foto de outra pessoa** (inclusive a foto do próprio titular do documento). Um menor com a CIN e uma foto de um adulto consegue passar. A prova de vida pode ser acrescentada depois no mesmo adaptador, sem refazer o resto.
2. **OCR não prova que o documento é autêntico**: documento adulterado ou de terceiro com foto compatível passa. O backlog (BL §4.3) diz que OCR isolado não aprova; aqui ele vem junto da comparação facial, mas a autenticidade continua não verificada.
3. **Biometria facial é dado pessoal sensível** (LGPD art. 11): exige base legal, RIPD e transparência; o Decreto 12.880/2026 trata de aferição de idade. Entra nos rascunhos da A5.2 (`PERGUNTAS-JURIDICAS.md`) e no inventário da A5.1.
4. Precisão de OCR e de comparação facial varia com a qualidade da foto: limiar, taxa de falsos positivos/negativos e fila de revisão (A3.8/A4.3) devem ser medidos e registrados na A3.6.

**Consequências.** A3.0 marcada como decidida; a A3.6 passa a ter especificação. Nada disso vai para produção sem o parecer jurídico (fora do escopo deste plano, BL §12).

## DEC-023 — Vigia: Docker só a partir de commit e trava própria

- **Data:** 07/12/2026 · **Status:** aprovada pelo humano ("Corrija") · **Revisa:** DEC-014 · **Arquivos:** `scripts/sync/north-sync.sh`, `.githooks/north-common.sh`, `AGENTS.md`

**Problemas (apontados pelo `northacesso` no Gate A1).** (1) O vigia reconstruía o Docker a partir da pasta, então o app podia subir com código ainda sem commit. (2) A trava `logs/.north-sync.lock` ficava para trás e o vigia só voltava a rodar ~10 min depois. **Causa de (2):** o vigia guardava a trava na variável `lock`, e `north_docker_update` (em `north-common.sh`) usa uma variável global com o mesmo nome; quando havia reconstrução, o `trap` de saída apagava a trava errada.

**Correção.** Variáveis próprias (`sync_lock`, `docker_lock`); trava do vigia considerada abandonada após 5 min. A reconstrução é **adiada** se a pasta tiver alteração sem commit (inclusive arquivo novo fora do `.gitignore`), com um aviso `docker: adiado` por commit no log; a cada minuto o vigia confere se o Docker já está no commit atual (`logs/.docker-built`) e, com a pasta limpa, reconstrói. Reconstrução que falhou não é repetida até um commit novo (`logs/.docker-failed`). O processo da reconstrução não prende mais a saída do vigia.

**Prova.** Repositório de ensaio com remoto local e `docker` simulado: em dia sem marcador → reconstrói; commit com pasta limpa → envia e reconstrói; commit com pasta suja → envia e registra `adiado` uma vez (2 rodadas); pasta limpa → reconstrói; falha → não insiste em 3 rodadas; commit novo → tenta de novo; nenhuma trava sobrando. Não testado no Windows real (só o humano tem): conferir no `logs/north-sync.log` depois do primeiro commit.

**Consequências.** Na primeira rodada depois desta mudança o Docker é reconstruído uma vez (ainda não existe `logs/.docker-built`). Um arquivo solto fora do `.gitignore` na pasta segura a reconstrução até ser commitado ou apagado (o log avisa).


## DEC-024 — Gate A2 do `northacesso`: sessão, escada de suspensão, login de conta suspensa, limite por aparelho, exclusão e modo produção

- **Data:** 07/12/2026 · **Status:** aprovada pelo humano no 🛑 Gate A2 · **Revisa:** DEC-021 (sessão) · **Relaciona:** PLANO do `northacesso` A2.10–A2.13 (novas), A5.4, A6.2; DEC-016, DEC-017, DEC-019; AGENTE regra 13

**Decisões do humano.**
1. **Sessão:** vence após **7 dias sem uso** (DEC-021, opção A) **e** tem **máximo absoluto de 30 dias** desde o login, mesmo com uso. → tarefa **A2.10**.
2. **Escada de suspensão:** 1ª suspensão **32 horas**, 2ª **48 horas**, 3ª **7 dias**, 4ª (e seguintes) **30 dias**. A suspensão passa a ter **data de término**; ao vencer, a conta volta a funcionar sozinha. Só autorização interna (papel `admin`, com registro de quem liberou) libera antes do prazo. → tarefa **A2.11**.
3. **Conta suspensa tentando entrar:** o login é **recusado** (substitui a recomendação do Gate A2), com mensagem acolhedora que mostra **até quando** vai a suspensão e orienta a esperar ou falar com o suporte. Sem detalhe técnico. → tarefa **A2.12**.
4. **Excesso de tentativas de senha:** informar e fazer esperar **por aparelho**, independentemente da conta. Depois de **10 tentativas falhas seguidas** (valor configurável), o **aparelho** — nunca a conta alvo — é suspenso pela escada do item 2. → tarefa **A2.13**. Definição de "aparelho" e limitações: abaixo.
5. **Exclusão** (especificada na A5.4; execução de fato pelo orquestrador F2.5 do `northdb`, AGENTE regra 13):
   - (a) **pedido normal:** conta `deletion_requested`, sessões revogadas, login bloqueado por **6 meses**; ao fim, exclusão total e e-mail confirmando a exclusão de todos os dados;
   - (b) **exclusão total imediata**, se a pessoa pedir;
   - desistência durante os 6 meses: **não definida** (não implementar);
   - o prazo de 6 meses é **RASCUNHO — depende de validação jurídica** (LGPD art. 18, VI: eliminação a pedido do titular; art. 16: conservação só nas hipóteses legais).
6. **Modo produção:** o `northacesso` pode testar o app em modo produção sem Docker (servidor com `NORTH_ENV=production` em porta própria, sem instalar nada); se exigir Docker, pede o comando. O humano só usa normalmente depois da aprovação final. → entra na **A6.2**.

**"Aparelho" (item 4) — definição honesta.** Não existe identificação perfeita de aparelho na web. A North usa duas chaves, guardadas só como hash:
- **cookie do aparelho**: identificador aleatório em cookie `httpOnly` (1 ano), criado na primeira tentativa de login. Conta as falhas daquele navegador. Limite: **10** falhas seguidas.
- **IP** (o mesmo que o Better Auth enxerga): pega quem apaga o cookie a cada tentativa (robôs). Limite **mais alto (30)**, porque várias pessoas podem dividir o mesmo IP (casa, empresa, operadora de celular).
- Um acerto de senha zera o contador daquele aparelho (são falhas **seguidas**, como decidido).
**Limitações registradas:** (1) quem apaga cookies **e** troca de IP (rede móvel, VPN) não é contido por aparelho — continua o limite do Better Auth por IP (3 a cada 10 s); (2) pessoas atrás do mesmo IP podem ser bloqueadas juntas quando alguém erra 30 vezes; (3) em produção, o IP só é confiável atrás de um proxy que reescreva `x-forwarded-for` (configurar `trustedProxies` na F17); sem proxy, um robô pode forjar o cabeçalho; (4) quem tem conta própria pode intercalar um acerto a cada 9 erros e zerar o contador do aparelho (efeito de "seguidas"); o limite por IP do Better Auth continua valendo; (5) o cookie e o IP são dados pessoais (LGPD) — guardados só como hash, sem ligação com conta; entram no inventário da A5.1.


## DEC-025 — Como o ticket 18+ chega ao cadastro (A3.3–A3.5)

- **Data:** 07/12/2026 · **Status:** proposta do `northacesso`, implementada; para confirmação no 🛑 Gate A3 · **Relaciona:** PLANO do `northacesso` A3.3–A3.5, A3.11; DEC-015, DEC-016, DEC-019, DEC-022; AGENTE regra 8

**Contexto.** O plano pede: ticket opaco, de uso único, "consumido na mesma transação" da criação da conta, e `GET /api/age-verification/status`. O Better Auth grava a conta pela conexão dele; os ganchos `user.create` rodam fora dessa transação (o `after` é enfileirado para depois do commit). Não dá para consumir o ticket literalmente na mesma transação sem alterar as tabelas do Better Auth (proibido, AGENTE regra 10) ou o pacote.

**Opções.** (A) consumir no gancho `before` (antes de a conta existir) e ligar no `after`; (B) trigger em `"user"` que consome o ticket — exigiria passar o ticket para a conexão do Better Auth (não há como) ou mexer na tabela dele; (C) consumir só no `after` — a conta já existiria quando o ticket fosse recusado.

**Escolha: (A), em dois passos, com falha sempre fechada.**
1. `before`: lê o ticket **só do cookie HttpOnly** `north_age_ticket` (o corpo da requisição é ignorado: `adult_verified`, data de nascimento etc. nunca são lidos) e o consome no banco (uso único, atômico). Sem ticket válido, o Better Auth não cria nenhuma linha.
2. `after`: `north_age_ticket_bind` liga o ticket consumido (há menos de 10 min, ainda não ligado) à conta **recém-criada** em `NOT_STARTED` e a marca `VERIFIED`. É o único caminho do app para `VERIFIED`.
- Se o cadastro falhar entre os dois passos, o ticket é perdido e a pessoa refaz a verificação (incômodo raro, seguro). Se o passo 2 falhar, a conta fica `NOT_STARTED` e a guarda recusa a IA (registro só com `user_id`).

**Outras escolhas desta etapa.**
- **Ticket em cookie HttpOnly** (`Path=/api/auth`, 10 min, `Secure` em produção), nunca no corpo da resposta: o JavaScript da página não o vê e o navegador o manda sozinho no cadastro e no retorno do Google (A3.11).
- **`status` por POST**, não GET: o identificador do desafio funciona como senha e não deve ir para endereço, histórico ou log de proxy.
- **Adaptador de teste** ligado só com `NORTH_ENV=local` (a variável explícita da DEC-015; ausente = produção), sem criar outra variável — o que exigiria mudar de novo o compose ou o `.env`.
- **Testes** (DEC-016): o ajudante `authRequest` de `tests/helpers/users.mjs` (compartilhado com o `northdb`) passa pela verificação de teste antes de cada cadastro; `ageTicket: false` testa a recusa. Fixtures e e2e não mudaram de outra forma.

**Consequência para o `northdb`.** Qualquer teste ou script que crie conta precisa do ticket (usar `createTestUsers`/`authRequest`, que já cuidam disso). Inserir direto em `"user"` cria conta sem 18+, que a guarda recusa.

