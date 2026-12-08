# NORTH — Cuidado emocional em modo silencioso

A **North** é uma companhia de conversa por voz e texto que ajuda a transformar confusão em clareza. Ela escuta, organiza pensamentos e ajuda a pessoa a encontrar o próprio próximo passo — sempre com o princípio **"Entender antes de orientar."**

A North **não depende de nenhuma plataforma externa de app**: o banco é **Postgres puro**, o login roda no próprio servidor (**Better Auth** sobre o mesmo Postgres) e a IA passa por uma camada **multi-provedor** (hoje Claude), trocável por configuração.

---

## Stack

| Camada | Tecnologia |
|---|---|
| Aplicação | TanStack Start v1, React 19, TypeScript, Vite 8, Tailwind CSS v4 |
| Servidor | Node.js (build via Nitro → `.output/server/index.mjs`) |
| Banco | PostgreSQL 17 + pgvector, pg_cron, pg_partman, pgcrypto, pg_trgm, unaccent |
| Segurança dos dados | RLS (Row Level Security) por usuário via `app.user_id`; papel `north_app` sem privilégio de dono |
| Login | Better Auth: e-mail/senha, nova senha por e-mail, confirmação de e-mail opcional, Google opcional |
| E-mail | SMTP (dev: Mailpit; produção: Brevo ou Resend, planos gratuitos) |
| IA | `generateWithAI()` → cadeia de provedores (`AI_PROVIDERS`): `claude`, `openai_compat` |
| Voz | No navegador: transcrição do navegador ou Whisper local → `/api/chat` → fala do navegador |

## Rodando localmente

Pré-requisito: **Docker Desktop**. No ambiente local tudo roda no Docker (DEC-013): banco, Mailpit, migrations, worker e app. Node.js no Windows só é preciso para o modo de desenvolvimento com recarga (mais abaixo).

```powershell
copy .env.example .env               # e preencha (ANTHROPIC_API_KEY, BETTER_AUTH_SECRET, senhas)
docker compose up -d --build         # = npm.cmd run docker:up
docker compose ps -a                 # db/mail/worker/app "Up" (db e app "healthy"); migrate "Exited (0)"
```

O que sobe, na ordem:

| Serviço | Container | O que faz | Endereço |
|---|---|---|---|
| `db` | `north-postgres` | Postgres 17 + extensões | `localhost:55432` |
| `mail` | `north-mailpit` | Recebe os e-mails de desenvolvimento | http://localhost:8025 |
| `migrate` | `north-migrate` | Espera o banco, aplica `db/migrations`, define as senhas de `north_app`/`north_worker` e **sai com código 0** | — |
| `worker` | `north-worker` | Processos de segundo plano (papel `north_worker`, sujeito ao RLS); só sobe depois do `migrate` | — |
| `app` | `north-app` | Build de produção da North; só sobe depois do `migrate` | http://localhost:8080 |

O `app` lê as variáveis do `.env`, com os endereços trocados para os nomes de serviço (banco `db:5432`, SMTP `mailpit:1025`); ele não recebe a credencial de admin do banco. O `.env` nunca entra nas imagens.

| Comando | O que faz |
|---|---|
| `docker compose up -d --build` (`npm.cmd run docker:up`) | Constrói e sobe tudo (aplica migrations novas a cada subida) |
| `docker compose down` (`npm.cmd run docker:down`) | Para tudo; os dados ficam no volume `north_pgdata` |
| `docker compose down -v` | Para tudo e **apaga o banco local** (o próximo `up` recria do zero) |
| `docker compose run --rm migrate` (`npm.cmd run docker:migrate`) | Aplica migrations novas sem reiniciar o resto |
| `docker logs north-migrate` | Resultado das migrations (`aplicada: …` ou `Nenhuma migration pendente.`) |
| `docker logs -f north-worker` | Logs do worker (`[north-worker] pronto papel=north_worker …`) |
| `docker logs -f north-app` | Logs do app |
| `docker compose stop worker` | Para o worker com SIGTERM (termina limpo, código 0) |

Desenvolvimento com recarga (opcional; exige `npm.cmd install` no Windows):

```powershell
docker compose stop app              # libera a porta 8080, se o app do Docker estiver no ar
npm.cmd run db:up                    # db + mail + migrate + worker (sem o app)
npm.cmd run dev                      # http://localhost:8080
```

| Comando | O que faz |
|---|---|
| `npm.cmd run db:up` / `db:down` | Sobe tudo menos o app / para tudo |
| `npm.cmd run db:migrate` / `db:status` | Aplica / lista as migrations a partir do Windows |
| `npm.cmd test` | Testes unitários (`node --test`) |
| `node tests/e2e/login-chat.e2e.mjs` | Teste ponta a ponta: login, conversa, RLS, nova senha, exclusão (app no ar, no Docker ou no `dev`) |

## Arquitetura

```text
db/migrations/                 # SQL versionado (imutável depois de aplicado)
docker/postgres/Dockerfile     # Postgres 17 + extensões
docker/app/Dockerfile          # app (build de produção)
docker/worker/Dockerfile       # worker (src/worker/main.ts)
docker/migrate/Dockerfile      # migrations (one-shot)
scripts/db/migrate.mjs         # executor de migrations (serviço migrate e npm run db:migrate)
src/
├── server/                    # SÓ servidor (protegido contra importação no navegador)
│   ├── db.ts                  # pool pg + withUser(): transação com app.user_id (RLS)
│   ├── auth.ts                # Better Auth + sessionUser(request)
│   └── mail.ts                # SMTP
├── routes/
│   ├── api/auth/$.ts          # rotas do login (/api/auth/*)
│   ├── api/chat.ts            # conversa: sessão → contexto do banco → IA → grava
│   ├── api/history.ts         # 200 mensagens mais recentes do usuário
│   ├── api/auth-options.ts    # formas de login ativas (ex.: Google)
│   ├── api/voice-config.ts    # abertura da voz (do módulo de persona)
│   └── auth.tsx               # tela de entrar / criar conta / nova senha
├── lib/
│   ├── ai/                    # orquestrador, registro de provedores, fallback, circuito
│   ├── auth-client.ts         # cliente de login do navegador
│   ├── north-persona.server.ts
│   └── north-voice-persona.server.ts
└── components/north/          # interface da North
```

### Regras de segurança

- O navegador **nunca** acessa o banco: tudo passa pelo servidor.
- Dado de usuário só é lido/gravado dentro de `withUser(userId, …)`; o `userId` vem **sempre** da sessão validada no servidor, nunca do corpo da requisição. O RLS do Postgres bloqueia o resto (testado no e2e).
- Segredos (`ANTHROPIC_API_KEY`, `BETTER_AUTH_SECRET`, senhas, SMTP) só no servidor — nunca com prefixo `VITE_`. `.env` não é versionado.
- Excluir a conta (`delete from "user"`) apaga mensagens e memórias em cascata.

### Trocar ou adicionar provedor de IA

1. Para qualquer API compatível com a da OpenAI (OpenAI, Groq, OpenRouter, Ollama, Gemini compatível): preencha `OPENAI_COMPAT_*` no `.env` e inclua `openai_compat` em `AI_PROVIDERS`. Sem código.
2. Para outro tipo de API: crie `src/lib/ai/providers/<nome>.provider.ts` (contrato `ProviderAdapter`), registre em `registry.ts` e inclua o nome em `AI_PROVIDERS`.

A ordem em `AI_PROVIDERS` é a ordem de tentativa: o primeiro responde; se falhar por erro recuperável (timeout, rede, 429, 5xx…), o próximo assume. O circuito pausa um provedor que falha repetidamente.

## Personalidade e cuidado

A personalidade está em `src/lib/north-persona.server.ts` (texto) e `src/lib/north-voice-persona.server.ts` (voz) e vale para qualquer provedor de IA.

- Escutar antes de orientar; refletir a emoção sem presumir; organizar antes de sugerir.
- A North é uma companhia de conversa, **não um serviço de saúde**: não faz diagnóstico nem substitui profissionais.
- Em crise, incentivar ajuda humana imediata. No Brasil: **CVV 188** (24h, gratuito) e **SAMU 192**.

## Git e sincronização entre Windows e Mac

O repositório roda a North no Docker em dois computadores, **um de cada vez**, e se atualiza sozinho (DEC-014).

| Quando | O que acontece sozinho |
|---|---|
| Commit numa máquina | O gancho `post-commit` envia ao GitHub e reconstrói o Docker dessa máquina |
| A outra máquina está ligada | O vigia (a cada 1 minuto) baixa o commit novo e reconstrói o Docker |
| A outra máquina estava desligada | Ao entrar na conta, o vigia baixa o que mudou e reconstrói o Docker |
| Alterações sem commit, ou commits nas duas máquinas | O vigia **não mexe em nada** e registra em `logs/north-sync.log` |

**Instalação (uma vez por máquina):**

- Windows (projeto fora do OneDrive, ex.: `C:\Users\paulo\Documents\North-projeto`): `powershell -ExecutionPolicy Bypass -File scripts\setup\instalar-windows.ps1`
- Mac (projeto fora do iCloud/OneDrive, ex.: `~/dev/north`): `git clone <link do repositório> ~/dev/north && cd ~/dev/north && sh scripts/setup/instalar-mac.sh`

O script ativa os ganchos (`.githooks/`), confere o `.env`, registra o vigia (Agendador de Tarefas "North Sync" no Windows; `launchd` `com.north.sync` no Mac) e sobe a North.

**Não vai para o git:** o `.env` (copie uma vez para a outra máquina por um meio seguro, como um gerenciador de senhas), o banco (cada máquina tem o seu; as migrations deixam a estrutura igual), `data/pdfs/`, `backups/` e `logs/`.

**Antes de trocar de máquina:** faça commit. Para desligar a automação numa máquina: Windows `Unregister-ScheduledTask "North Sync"`; Mac `launchctl unload ~/Library/LaunchAgents/com.north.sync.plist`; e `git config --unset core.hooksPath`.

## Próximos passos

O plano completo da memória evolutiva (conversas, fatos, busca híbrida, ranking com LGPD, RAPTOR, grafo, auditoria, backup) está em `docs/hermes-banco/`.
