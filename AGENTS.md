> [!IMPORTANT]
> A North não depende de nenhuma plataforma externa de app (sem Lovable, sem Supabase).
> Banco: Postgres puro (`db/migrations`, aplicado por `npm.cmd run db:migrate`). Login: Better Auth sobre o mesmo Postgres.
> Nunca reescreva histórico de git já publicado (force push, rebase/amend de commits enviados).

- Keep spoken delivery instructions in the editable voice persona module (`src/lib/north-voice-persona.server.ts`) and reuse them for every voice reply path so all of them retain the same voice style.
- Use ConversationContext as the single voice-and-text transcript source; persist completed voice turns to the existing user-scoped history so opening the transcript never creates a separate conversation.
- Group live transcript fragments by speaker and session-relative timing in voice-transcripts; preserve late corrections and stable turn IDs because deltas are not complete utterances.
- User data is only read or written inside `withUser()` (`src/server/db.ts`), so Postgres RLS scopes every query to the session's user. The user id always comes from the validated session, never from the request body.
- All AI calls go through `generateWithAI()` (`src/lib/ai`). New providers are added in `src/lib/ai/providers/registry.ts` and enabled via `AI_PROVIDERS`; no other code should call a model API directly.

## Para agentes de código (Codex, Claude Code e outros)

Leia também: `README.md`, `docs/hermes-banco/DECISOES.md` (DEC-013 e DEC-014) e as regras de `docs/hermes-banco/AGENTE.md`.

**Onde trabalhar.** Na pasta do projeto (Windows `C:\Users\paulo\Documents\North-projeto`, Mac `~/dev/north`), no branch `main`, em modo local. Não crie branch nem worktree: só commits no `main` são enviados e atualizam o Docker.

**Git (DEC-014).** Cada commit no `main` dispara `.githooks/post-commit`, que envia ao GitHub e reconstrói o Docker; o vigia (`scripts/sync/`, a cada minuto) cobre o que o gancho não conseguir. Portanto:
- não rode `git push`, `git pull` nem `docker compose up` para publicar;
- nunca use `--force`, `rebase`, `amend` ou `reset` em commits já feitos: para corrigir, faça um commit novo;
- um commit por mudança lógica, mensagem em português;
- o resultado fica em `logs/north-sync.log` (`push: enviado <hash>`, `docker: atualizado para <hash>` ou `FALHOU`).

**Antes de começar.** `git status`: se houver alterações sem commit que não são suas, pare e pergunte (podem ser do agente Hermes, que usa a mesma pasta no Windows; nunca trabalhe junto com ele). `git fetch origin`: se o `origin/main` estiver à frente, espere o vigia baixar (1 minuto) antes de mexer.

**Nunca.** Ler, imprimir, registrar em log ou commitar o `.env`, chaves, senhas ou tokens; registrar em log o conteúdo das conversas (só IDs); editar uma migration já aplicada (crie `db/migrations/NNNN_descricao.sql` com o próximo número); dar `BYPASSRLS` a `north_app`/`north_worker`; reintroduzir Lovable ou Supabase; adicionar `.zip`, PDFs ou arquivos acima de 50 MB.

**Sem pedido explícito, não altere:** o login (`src/server/auth.ts`, `src/routes/auth.tsx`, `src/lib/auth-client.ts`, `src/routes/api/auth/$.ts`), `docker-compose.yml`, `.githooks/`, `scripts/sync/`, `scripts/setup/`, `docs/hermes-banco/` (o plano é do agente Hermes) e a identidade da North (paleta, fontes, anel dourado, textos de acolhimento, faixa de apoio com CVV 188 e SAMU 192).

**Testes** (Windows: `npm.cmd`; Mac: `npm`). Antes do commit: `npm test`, `node node_modules/typescript/bin/tsc --noEmit`, `node scripts/git-ready-check.mjs` (precisa dar OK) e, se mexeu no banco, `npm run test:db`. Depois do commit, espere `docker: atualizado para <hash>` no log (com alteração sem commit na pasta o vigia escreve `docker: adiado` e só reconstrói quando a pasta estiver limpa) e rode `npm run test:fixtures` e `node tests/e2e/login-chat.e2e.mjs` (todas as verificações precisam passar; eram 29 em 07/12/2026). Nunca diga que funciona sem ter rodado.

**Ao terminar, informe:** arquivos e hashes dos commits; testes rodados com o resultado real; o que não deu para testar; e se a mudança afeta arquivos ou tarefas de `docs/hermes-banco/` (para o humano avisar o agente Hermes).
