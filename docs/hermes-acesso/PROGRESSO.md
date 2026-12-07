# Progresso — atualizado pelo agente `northacesso`

> Atualize ao fim de CADA tarefa: marque `[x]`, preencha **Evidência** (comandos de teste + resultado real) e **Commit** (hash curto + arquivos alterados).
> Nunca marque `[x]` sem o teste da tarefa passando. Falhas e pulos ficam registrados aqui, não escondidos.
> Arquivos compartilhados com o `northdb` que você alterar: liste na tarefa (AGENTE §3.2).

## Pedidos ao humano

- ~~(07/12) Antes da A0.1: rodar o roteiro Docker do Gate F0 do `northdb` (DEC-018) e fechar o Word para mover o `.docx` da raiz para `material-de-apoio/`.~~ Resolvido: Gate F0 aprovado (`aa2b1e9`), confirmado pelo humano em 07/12; git limpo.

- (07/12, A1.2) **Para saber, sem urgência:** o vigia monta a imagem do app a partir da pasta de trabalho, então, se ele rodar enquanto um agente está no meio de uma tarefa, o Docker sobe com código ainda sem commit (aconteceu com a `703706f`, que subiu com a A1.2). Também vi uma trava `logs/.north-sync.lock` de 02:40 que segurou o vigia por ~10 min até vencer. Não mexi em `scripts/sync/`. Se quiser evitar, a opção é o vigia construir a partir do commit (ex.: `git stash`/`git worktree` temporário) ou pular a reconstrução quando a pasta estiver suja; é mudança em `scripts/sync/`, fora do meu escopo.

- (07/12, A2.3) **Quando quiser ter um administrador** (não é urgente; nenhuma tarefa da A2 depende disso): depois de criar a sua conta pelo app, rode no Windows, na pasta do projeto: `node scripts/admin/promover-admin.mjs --email SEU-EMAIL --papel admin` (só mostra) e depois o mesmo comando com `--sim` no fim (confirma). O script só aceita o banco local.

## Decisões já tomadas antes do início (07/12/2026)

DEC-015 (`NORTH_ENV`), DEC-016 (contas antigas descartadas; contas só com ticket), DEC-017 (`pending_email` vem do Better Auth), DEC-018 (Gate F0 antes; Word fora do git). A2.0 decidida em 07/12/2026: opção (a).

## A0 — Linha de base e mapa de acesso
- [x] **A0.1** Linha de base
  Evidência (07/12/2026, sem alterar código; tudo rodado de dentro do container contra o Docker do humano):
    - `git status` → `On branch main`, `up to date with 'origin/main'`, `nothing to commit, working tree clean` (o git pediu `safe.directory`; rodado `git config --global --add safe.directory /workspace/north`, AGENTE regra 19).
    - `git log --oneline -5` → `aa2b1e9 Gate F0 aprovado (06/12)…`, `b4af4ca docs: DEC-015 a DEC-018…`, `659fe83 docs(hermes-acesso): comando simples…`, `b3a9f23 docs: pacote do agente northacesso…`, `d8cff95 Desativa o agente de marketing…`.
    - `migrate.mjs --status` → `0001_fundacao`, `0002_auth`, `0003_north_base`, `0004_f0_fundacao`: todas `aplicada` (exit 0). Última migration em `db/migrations`: `0004` → a próxima minha será `0005_aX_y_…`.
    - Estado do `northdb` (`docs/hermes-banco/PROGRESSO.md`): F0.1–F0.8 + DEC-013 `[x]`; **Gate F0 aprovado em 06/12/2026** (commit `aa2b1e9`); FL (FL.4b, 5b, 7b, 9b, 12b) e F1–F17 abertas; **nada pela metade** (sem alteração sem commit; F1 não começou; F1.1 `north_profiles` não existe, depende da A2.0). `northdb` parado por ordem do humano.
    - Serviços: `GET http://host.docker.internal:8080/api/auth-options` → 200; Mailpit `:8025` → 200. Hosts no `.env` (só os nomes, sem valores): `localhost` ×5, `host.docker.internal` ×1; **nenhum endereço de produção**.
    - Banco antes dos testes: 0 contas, 0 sessões, 0 mensagens, 0 lembranças (banco recriado no Gate F0).
    - `npm test` → **21/21** (exit 0). `npm run test:db` → **9/9**. `npm run test:fixtures` (`E2E_APP_URL`/`E2E_DB_HOST` locais) → **6/6**. `npm run test:worker` (extra, com o container no ar) → **5/5**. `tsc --noEmit` → **exit 0** (~25 s). `git-ready-check` → OK (174 arquivos, 1,09 MB).
    - e2e 🧪 (`tests/e2e/login-chat.e2e.mjs` contra o `north-app`) → **21/21** (exit 0). Atenção: a verificação **"visitante sem login conversa sem gravar nada" PASSOU**, ou seja, **hoje um visitante sem conta recebe resposta da IA** (falha P0 do BL §3, confirmada na prática; corrigida na A1).
    - Banco depois dos testes: 0 contas, 0 sessões, 0 mensagens, 0 lembranças (os testes limpam o que criam).
    - Sondagens sem sessão (só leitura, nenhuma chamada à IA): `GET /api/history` → 200 `{"account":null,"messages":[]}`; `GET /api/voice-config` → 200; `GET /api/auth/get-session` → 200 (`null`); `GET /api/auth/list-sessions` → 401; `POST /api/auth/delete-user` → 401; `POST /api/chat` com corpo inválido → 400 (o corpo é validado **antes** da sessão); `GET /api/chat` → 200 com a casca HTML do app (rota só tem POST; sem dado, mas o código deveria ser 404/405).
    - Observação: o e2e imprime no terminal o texto da resposta da IA e da lembrança extraída (dados sintéticos do teste, não de usuário). Contraria o espírito da regra 5; proposta de ajuste na A1.6 (não alterado agora: A0.1 não muda código).
    Falhas: nenhuma nos testes. A única "falha" é de produto: o visitante conversa com a IA (esperado nesta linha de base).
    Commit: `3456038` · arquivos: `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`
- [x] **A0.2** Mapa de rotas
  Evidência (07/12/2026): criado `docs/hermes-acesso/MAPA-ROTAS.md` com as 3 páginas (`/`, `/auth`, `/sitemap.xml`), a casca `__root.tsx`, os estáticos e as 5 rotas de API (`/api/chat`, `/api/history`, `/api/voice-config`, `/api/auth-options`, `/api/auth/*`), mais os 30 endpoints do Better Auth 1.7.29 instalado (lidos do pacote), agrupados, e as rotas previstas no plano. Cada linha diz o que a rota faz, se lê/grava dado de usuário, se chama a IA, a classe proposta e o motivo.
    - Classes: pública, privada, administrativa (do plano) + **conta** (detalhamento meu: rotas de sessão do Better Auth que precisam funcionar mesmo com conta suspensa ou sem 18+, como sair e trocar a senha; não chamam IA nem leem memória) + **desligado** (`delete-user`, `change-email`, Google). Vai ao Gate A0.
    - `/` → apresentação **pública** (com a faixa CVV/SAMU) + área da conversa **privada**; recomendação: mesma URL, conversa só aparece para quem pode.
    - `/api/voice-config` → recomendação **privada**, com 4 motivos (seção "Decisão da voz"); efeito nulo para quem está logado (conferido: `VoiceCall` → `voice.start(opening?)` aceita abertura ausente, `src/hooks/use-backup-voice.ts:313`).
    - Achados registrados: `/api/chat` valida o corpo antes da sessão; `GET /api/chat` devolve a casca HTML com 200; `delete-user` e `change-email` estão desligados (`deleteUser.enabled`/`changeEmail.enabled` ausentes em `auth.ts`) e `delete-user` precisa continuar assim (regra 13); e2e imprime texto de resposta da IA.
    - Conferência automática nova: `tests/acesso/mapa-rotas.test.mjs` (lê `src/routes/` e `src/routeTree.gen.ts` e exige uma linha com classe no mapa para cada rota).
      Prova de que pega falha: antes do mapa existir → 1/3 (ENOENT); com uma cópia do mapa sem a linha da voz (`MAPA_ROTAS_FILE=…`) → falha `rotas sem classificação no mapa: /api/voice-config`; com o mapa → **3/3**.
    - Regressão: `npm test` → 21/21; `tsc --noEmit` → exit 0; `git-ready-check` → OK. Código do app não mudou (só documento e um teste em `tests/`), então o e2e não foi repetido: vale o 21/21 da A0.1.
    Commit: `d02b3f8` · arquivos: `docs/hermes-acesso/MAPA-ROTAS.md`, `tests/acesso/mapa-rotas.test.mjs` (novos); `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md` (alterados). Arquivos compartilhados com o `northdb`: nenhum.
- [x] **A0.3** Matriz de testes de acesso
  Evidência (07/12/2026): seção "Matriz de testes de acesso (A0.3)" no `docs/hermes-acesso/MAPA-ROTAS.md`:
    - **Matriz principal**: 31 linhas (todas as rotas de página e de API de hoje, os grupos do Better Auth e as rotas previstas: conta, exclusão, 18+, admin, fila de revisão, `/admin`, rotas futuras do `northdb`) × os 7 estados (V, S18, SUS, OK, B→A, ADM, ADM+MFA), com o resultado esperado em cada célula (código HTTP, se a IA é chamada, se grava) e uma coluna "Hoje (07/12)" com o comportamento medido.
    - **Banco direto** (linhas 32–36: RLS sem contexto, B→A, campos protegidos, tabela de desafios, valor-sentinela); **estados extras** (`locked`, `deletion_requested`, e-mail não confirmado em produção, os outros estados do 18+, papel `support`, excesso de tentativas); **origem de cada célula** (tarefa que entrega e tarefa que prova) para virar o roteiro da A6.1.
    - Pontos que a matriz deixa para decisão em tarefa futura (marcados nas células): login de conta suspensa abre sessão ou não (linha 15, A2.5); papel exato da fila de revisão (linha 29, A4.3).
    - Teste ampliado: `tests/acesso/mapa-rotas.test.mjs` ganhou 2 verificações (cabeçalho com os 7 estados e nenhuma célula vazia; toda rota de API existente tem linha na matriz).
      Prova de que pega falha: com o teste novo e o mapa ainda sem a matriz → 3/5 (as 2 novas falharam); com a matriz → **5/5**.
    - Regressão: `npm test` → 21/21; `tsc --noEmit` → exit 0; `git-ready-check` → OK. Código do app não mudou; e2e não repetido (vale o 21/21 da A0.1).
    Commit: `1071754` · arquivos: `docs/hermes-acesso/MAPA-ROTAS.md`, `tests/acesso/mapa-rotas.test.mjs`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md` (alterados). Arquivos compartilhados com o `northdb`: nenhum.
- [x] 🛑 **Gate A0** — aprovado pelo humano em: 07/12/2026 (DEC-019: voz exige sessão; `/` com conversa só para quem pode; classe "conta" aprovada; 18+ `VERIFIED` ligado na A3.5; `test:acesso`, e2e sem texto da IA e commit de hash aprovados)
  Entregue ao humano em 07/12/2026. Decisões pedidas (detalhe e motivos no `MAPA-ROTAS.md`):
    1. Classificação das rotas, incluindo a classe nova **conta** (rotas de sessão do Better Auth que funcionam em qualquer estado da conta). Recomendação: aprovar.
    2. `/api/voice-config`: **privada** (recomendação) ou pública.
    3. `/`: conversa na mesma URL, aparecendo só para quem pode (recomendação), ou rota nova `/conversa`.
    4. Como os testes conversam com a IA entre a A2.4 (guarda exige 18+ `VERIFIED`) e a A3.5 (primeira forma de obter o 18+): ver "Dúvidas para o Gate A0" abaixo.
  Registrado como DEC-019 em `docs/hermes-banco/DECISOES.md` (arquivo compartilhado com o `northdb`: só acrescentei a DEC-019 no fim).

### Dúvidas para o Gate A0 (encontradas na leitura do plano)
- **Janela A2.4 → A3.5.** A guarda central (A2.4) exige 18+ `VERIFIED`, mas a primeira forma de chegar a `VERIFIED` (adaptador de teste + ticket) só existe na A3.1–A3.5. Entre as duas, nenhuma conta conversa com a IA: o e2e e os testes de conversa quebrariam, e o humano não conseguiria usar a North localmente. Opções: (a) nos testes da A2, marcar `VERIFIED` pela mesma função de servidor que a A3 vai usar, chamada pela conexão de teste, e trocar isso pelo ticket na A3.5 (DEC-016 já manda converter os testes na A3.5); (b) na A2.4, ligar a checagem do 18+ só na A3.5 (a guarda nasce com sessão + conta ativa + papel); (c) trazer A3.1–A3.5 para antes da A2.4. Recomendação: **(b)**, porque não cria atalho no banco e não muda a ordem do plano; a matriz já diz qual célula passa a valer em cada tarefa.
- **Classe "conta".** O plano só tem pública/privada/administrativa; sem a classe "conta", uma pessoa suspensa não conseguiria sair nem trocar a senha.
- **`"user".name` x `display_name`.** O Better Auth deixa o navegador mudar `"user".name` (`update-user`). Quando a A2.1 levar o nome para `north_profiles.display_name`, os dois podem divergir. Decidir na A2.1 qual é a fonte (recomendação: `display_name`, e o `name` do Better Auth só espelha).
- **Estados do 18+ na conta.** Com a DEC-016, toda conta nasce `VERIFIED`; `PENDING`, `INCONCLUSIVE` e `NOT_ELIGIBLE` acontecem antes de existir conta (no desafio da A3.2). Na A2.2 o campo da conta só precisa, na prática, de `VERIFIED`, `EXPIRED` e `REVOKED`; manter os 7 valores (como o plano pede) não atrapalha, só registro.
- **Hash do commit no PROGRESSO.** O AGENTE §3.1 aceita deixar o `PROGRESSO.md` sem commit, mas o vigia (DEC-014) não envia nada enquanto houver alteração sem commit. Por isso registro o hash da última tarefa num commit pequeno de documentação, para não travar o envio nem a reconstrução do Docker.
- **Testes de `tests/acesso/` fora do `npm test`.** O `npm test` só roda `src/**/*.test.ts`. Proposta: criar o script `test:acesso` na A1.1 (ou na A6.1), sem mudar os scripts que já existem.
- **e2e imprime texto da IA** (regra 5): ajustar na A1.6, que já mexe nesse arquivo.
- **`PLANO.md`, "Ponto de partida"**, ainda diz que o Gate F0 não foi aprovado; está superado pela DEC-018 e pelo `aa2b1e9`. Não editei o plano.

## A1 — Fechar o acesso anônimo à IA
- [x] **A1.1** Testes primeiro
  Evidência (07/12/2026):
    - Para testar sem banco, login ou IA de verdade, a lógica das rotas saiu do arquivo da rota para o servidor, **sem mudar comportamento** e sem tocar na camada de IA: `src/server/chat-handler.ts` (`createChatHandler({ getUser, generate, withUser })`) e `src/server/history-handler.ts` (`createHistoryHandler({ getUser, withUser })`). As rotas `src/routes/api/chat.ts` e `src/routes/api/history.ts` só ligam as dependências reais (`sessionUser`, `generateWithAI`, `withUser`). Injeção mínima de dependência, como o plano permite.
    - Testes novos em `src/server/acesso-ia.test.ts` (entram no `npm test`), com um espião no lugar de `generateWithAI` e um `withUser` falso que registra as consultas:
      visitante → `/api/chat` 401 e IA não chamada; voz (`voice: true`) idem; sessão conferida antes do corpo (corpo inválido → 401, não 400); recusa só com `{error}` e `no-store`; visitante → `/api/history` 401 sem consultar o banco. Com sessão (precisa continuar igual): resposta 200, contexto só do banco (histórico forjado no corpo não chega à IA), gravação com o `user_id` da sessão; corpo inválido → 400; histórico da própria conta.
    - **Prova de que falham antes da correção** (`node --import ./scripts/test-loader.mjs --test src/server/acesso-ia.test.ts`, código atual): **3 passam, 5 falham** — chat visitante `actual: 200, expected: 401`; voz `200 ≠ 401`; corpo inválido `400 ≠ 401`; recusa: a resposta é o texto da IA ("não é JSON"); history visitante `200 ≠ 401`.
    - Para o commit não ficar vermelho, os 5 estão marcados `todo` ("corrigido na A1.2"/"A1.3"): rodam e aparecem como pendentes, sem derrubar a suíte. A A1.2 e a A1.3 tiram a marca.
    - `package.json`: script novo `test:acesso` (`node --test tests/acesso/*.test.mjs`), aprovado na DEC-019. Nenhum script existente mudou.
    - Regressão: `npm test` → 29 testes: **24 pass, 0 fail, 5 todo**; `npm run test:acesso` → 5/5; `tsc --noEmit` → exit 0; prettier aplicado aos arquivos novos; `git-ready-check` → OK. e2e depois da reconstrução do Docker: registrado na A1.2.
    Commit: `703706f` · arquivos: `src/server/chat-handler.ts`, `src/server/history-handler.ts`, `src/server/acesso-ia.test.ts` (novos); `src/routes/api/chat.ts` (**compartilhado com o `northdb`**: a lógica foi movida, não alterada), `src/routes/api/history.ts`, `package.json`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`.
- [x] **A1.2** `/api/chat` exige sessão
  Evidência (07/12/2026):
    - `src/server/chat-handler.ts`: a sessão é a **primeira** coisa; sem ela → 401 `{"error":"Para conversar com a North, entre na sua conta."}` (no-store), antes de ler o corpo, o banco ou a IA. Caminho anônimo removido: o campo `history` saiu do esquema do corpo (o zod descarta qualquer `history` enviado; o contexto vem só do banco, F1.6 mantida). Conta ativa/papel: A2.4; 18+: A3.5 (DEC-019).
    - `src/components/north/ConversationContext.tsx`: o navegador deixa de enviar o histórico (`body: { message, voice }`); nada mais muda na tela nem na voz (a transcrição continua sendo a do `ConversationContext`, regra 12). Com a sessão vencida, a pessoa vê a frase acima como resposta, em vez de erro técnico.
    - Testes: os 4 testes de chat da A1.1 perderam a marca `todo` e passam. `npm test` → 29: **28 pass, 0 fail, 1 todo** (o de `/api/history`, A1.3). `tsc --noEmit` → exit 0. ESLint nos arquivos tocados: 0 erros (1 aviso antigo de `react-refresh` em `ConversationContext.tsx`, já existia).
    - Sondagem no Docker: `POST /api/chat` sem sessão, corpo `{}` → **401**; corpo `{"message":"oi"}` → **401** (antes: 400 e 200).
    - e2e 🧪 → **20/21**: todo o caminho com login passa (conversa, gravação na conta certa, lembranças, histórico isolado entre A e B, RLS, "lembra pelo banco e ignora histórico forjado", senha, sair, exclusão em cascata). A única falha é **esperada**: "visitante sem login conversa sem gravar nada", que ainda exige o comportamento antigo; a A1.6 inverte essa verificação.
    - ⚠️ **Achado sobre o Docker:** o vigia reconstruiu o app "para `703706f`" enquanto eu já tinha as mudanças da A1.2 na pasta, sem commit, e a imagem saiu **com elas** (o `401` acima foi medido nesse momento). Ou seja, o build usa a pasta de trabalho, não o commit. Consequência para mim: só valem como prova os e2e rodados com a pasta limpa depois do commit. **Repetido com a pasta limpa, Docker em `f68f429`: 20/21, a mesma única falha esperada.** Pedido ao humano registrado.
    Commit: `f68f429` · arquivos: `src/server/chat-handler.ts`, `src/server/acesso-ia.test.ts`, `src/components/north/ConversationContext.tsx`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Arquivos compartilhados com o `northdb`: nenhum nesta tarefa (a rota `src/routes/api/chat.ts` não mudou de novo).
- [x] **A1.3** `/api/history` privado
  Evidência (07/12/2026):
    - `src/server/access.ts` (novo): resposta única de acesso negado `signInRequired()` → 401 `{"error":"Para conversar com a North, entre na sua conta."}`, no-store. Usada por `/api/chat` e `/api/history`; a guarda central da A2.4 vai partir daqui.
    - `src/server/history-handler.ts`: sem sessão → 401 sem tocar no banco (antes: 200 `{"account":null,"messages":[]}`).
    - Cliente: `src/lib/conversation-access.ts` (novo) traduz a resposta do `/api/history` em acesso à conversa: só 200 abre; 401 **e qualquer outra falha** fecham (falha segura). `ConversationContext` ganhou o estado `access` (`checking` → `open`/`closed`); com `closed` a North não dá boas-vindas nem marca "já se conheceram", e não aparece erro na tela. Sair → `closed`. A tela que usa isso é a A1.4.
    - Testes: o teste de `/api/history` da A1.1 perdeu a marca `todo` e passa; novo `src/lib/conversation-access.test.ts` (3 casos). `npm test` → **32/32, 0 todo**. `tsc` → exit 0. ESLint: 0 erros.
    - Testes que dependiam do 200 sem sessão foram ajustados para esperar 401 (sem mudar o que verificam): `tests/helpers/fixtures.test.mjs` (2 pontos: "sair encerra a sessão" e "visitante não recebe nada") e `tests/e2e/login-chat.e2e.mjs` (2 pontos: "sessões antigas encerradas após trocar a senha" e "sair encerra a sessão"). **Ambos os arquivos são compartilhados com o `northdb`** (o fixtures é da F0.x dele): só essas 4 verificações mudaram.
    - Docker em `f33352e` (pasta limpa): `GET /api/history` sem sessão → **401**; `npm run test:fixtures` → **6/6**; e2e → **20/21**, a mesma única falha esperada (visitante, A1.6).
    Commit: `f33352e` · arquivos: `src/server/access.ts`, `src/lib/conversation-access.ts`, `src/lib/conversation-access.test.ts` (novos); `src/server/chat-handler.ts`, `src/server/history-handler.ts`, `src/server/acesso-ia.test.ts`, `src/components/north/ConversationContext.tsx`, `tests/helpers/fixtures.test.mjs`, `tests/e2e/login-chat.e2e.mjs`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`.
- [x] **A1.4** Página pública separada da conversa
  Evidência (07/12/2026), mesma URL `/` (DEC-019):
    - `src/components/north/Hero.tsx`: o anel de voz (`VoiceCall`), a caixa de texto, as mensagens e as sugestões só montam com `access === "open"`. Com `closed`, o visitante vê "Para conversar com a North, entre na sua conta." e o botão "Entrar" (mesmo estilo do botão do `Nav`). Enquanto confere a sessão (`checking`), não mostra nem um nem outro (a abertura `LightIntro` cobre esse instante). Saiu o convite antigo "Entre na sua conta para eu guardar a nossa conversa…", que só fazia sentido quando o visitante podia conversar.
    - `src/components/north/CheckIn.tsx`: os atalhos de sentimento ("Hoje eu tô…") só aparecem com a conversa aberta. `src/components/north/Nav.tsx`: o link "Estado" (que leva aos atalhos) some para o visitante; "Módulos", "Suporte" e "Entrar"/"Sair" ficam.
    - Apresentação, seções, manifesto, **faixa de apoio CVV 188 / SAMU 192** e rodapé continuam para todos. Paleta, fontes, anel e textos de acolhimento não mudaram (só o bloco da conversa foi embrulhado na condição; o diff do `Hero` é quase todo indentação).
    - Linha de base no navegador (Docker em `f33352e`, antes desta mudança), visitante: caixa de texto **visível**, atalhos **visíveis**, anel **visível**; chamadas do navegador à API: `/api/history`.
    - `tsc` → exit 0; ESLint nos 3 arquivos → 0 problemas; `npm test` → 32/32.
    - **Prova no navegador** (Docker em `3f2d72e`, pasta limpa, sem cookie): caixa de texto **ausente**, "Ou escreva" **ausente**, atalhos (`#check-in`) **ausentes**; convite "Para conversar com a North, entre na sua conta." e botão "Entrar" **presentes**; faixa de apoio com 188 e 192 **presente**. Chamadas do navegador à API (fetch interceptado): só `/api/history` (que responde 401); **nenhuma** a `/api/chat` nem a `/api/voice-config`. Captura de tela vista: só o convite e o botão no lugar da conversa. O lado logado está na A1.6.
    Commit: `3f2d72e` · arquivos: `src/components/north/Hero.tsx`, `src/components/north/CheckIn.tsx`, `src/components/north/Nav.tsx`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`.
- [x] **A1.5** Voz conforme o Gate A0
  Evidência (07/12/2026):
    - `src/server/voice-config-handler.ts` (novo): `GET /api/voice-config` sem sessão → 401 (mesma resposta de `src/server/access.ts`); com sessão → 200 com a mesma abertura do módulo de persona de voz. `src/routes/api/voice-config.ts` só liga `sessionUser`. Comportamento da voz para quem está logado: igual (regra 12 intacta; `north-voice-persona.server.ts`, `ConversationContext` e `voice-transcripts.ts` não mudaram).
    - Os outros caminhos de voz: a resposta falada passa por `POST /api/chat` com `voice: true` (fechado na A1.2, com teste); o anel de voz só monta com a conversa aberta (A1.4), então o visitante nem chega a pedir a abertura nem carrega o Whisper.
    - Antes (Docker em `3f2d72e`): `GET /api/voice-config` sem sessão → **200** com a frase. Testes novos `src/server/voice-config.test.ts` (2): visitante 401 só com `{error}`; logado 200 com `NORTH_VOICE_OPENING`.
    - `npm test` → **34/34**; `tsc` → exit 0; ESLint em `src/server` e `src/routes/api` → 0 problemas. `MAPA-ROTAS.md` atualizado (linha da voz e linha 7 da matriz: privada, DEC-019).
    - Docker em `44b74b9` (pasta limpa): `GET /api/voice-config` sem sessão → **401**. No navegador, com uma conta de teste temporária (criada pelo cadastro do app, sem conversar com a IA): `fetch("/api/voice-config")` → **200**; a página mostra o anel dourado ("Toque no anel para falar"), a caixa "Ou escreva", os atalhos e o botão "Sair"; o convite de entrada **não** aparece. Depois de sair: a conversa some e o convite volta. A conta de teste foi removida em seguida pelo mesmo procedimento de limpeza do e2e (0 mensagens; banco voltou a 0 contas).
    Commit: `44b74b9` · arquivos: `src/server/voice-config-handler.ts`, `src/server/voice-config.test.ts` (novos); `src/routes/api/voice-config.ts`, `docs/hermes-acesso/MAPA-ROTAS.md`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`.
- [x] **A1.6** Inverter o e2e 🧪
  Evidência (07/12/2026), `tests/e2e/login-chat.e2e.mjs` (**compartilhado com o `northdb`**):
    - Passo 5 invertido: o visitante (sem cookie) agora precisa receber **401** em `POST /api/chat` (com histórico forjado no corpo), em `POST /api/chat` com `voice: true`, em `GET /api/history` e em `GET /api/voice-config`, e **nenhuma** mensagem pode ser gravada. Novo no passo 2: o usuário logado recebe a configuração da voz (200).
    - Regra 5 (DEC-019): o e2e não imprime mais o texto da IA nem das lembranças; só tamanho da resposta e contagem/tipo das lembranças. Cabeçalho atualizado (2 conversas reais com a IA, não 3: o visitante não chega mais à IA).
    - Rodado contra o `north-app` em `44b74b9` (pasta limpa; a mudança é só no teste): **26/26 verificações** (eram 21; saiu 1 e entraram 6). Antes desta inversão, nos builds `f68f429`, `f33352e` e `44b74b9`, o e2e antigo dava 20/21 (só a verificação antiga do visitante falhava, como esperado).
    - Regressão completa (Docker em `44b74b9`): `npm test` → **34/34**; `npm run test:db` → **9/9**; `npm run test:fixtures` → **6/6**; `npm run test:worker` → **5/5**; `npm run test:acesso` → **5/5**; `tsc --noEmit` → exit 0; `git-ready-check` → OK. Banco ao final: 0 contas, 0 mensagens, 0 lembranças.
    - ESLint: os arquivos que criei ou mudei não têm erro novo. Restam erros de formatação (prettier) **antigos** em arquivos que não toquei (`ConversationMessage`, `EmergencyBand`, `HowSection`, `Logo`, `Manifesto`, `SiteFooter`), no `STATUS` do `Hero` (mantive a formatação original de propósito) e 1 numa linha antiga do e2e (eram 2 antes). Não corrigi para não mexer em arquivos fora da tarefa.
    - O `AGENTS.md` da raiz ainda fala em "21 verificações" do e2e; agora são 26. Não alterei o `AGENTS.md` (fora da lista de arquivos que posso mudar sem pedir).
    Commit: `2a34c85` · arquivos: `tests/e2e/login-chat.e2e.mjs`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`.
- [x] 🛑 **Gate A1** (+ opções da A3.0 entregues) — aprovado pelo humano em: 07/12/2026 ("Aprovado"). A3.0 (DEC-020) segue com o humano e o jurídico, sem decisão. Próximo: 🛑 A2.0 (quem faz a F1.1), aguardando o humano.
  Entregue ao humano em 07/12/2026:
    - Demonstração (feita por mim; o humano pode repetir no navegador): visitante em `http://localhost:8080/` vê a apresentação, a faixa CVV 188 / SAMU 192 e "Para conversar com a North, entre na sua conta." + "Entrar"; não vê caixa de texto, anel de voz nem atalhos; chamadas diretas a `/api/chat`, `/api/history` e `/api/voice-config` → 401. Logado: conversa, voz e histórico como antes (e2e 26/26).
    - **A3.0 entregue** como **DEC-020** em `docs/hermes-banco/DECISOES.md` (opções M1–M4, decisões que acompanham o método, perguntas para o jurídico; **sem escolher**; marcado RASCUNHO). Arquivo compartilhado com o `northdb`: só acrescentei a DEC-020 no fim.
    - Pendências e pontos para o humano: ver "Pedidos ao humano" (vigia do Docker) e o relatório do Gate A1.

## A2 — Conta, papéis e guarda central
- [x] 🛑 **A2.0** Quem faz a `north_profiles` (F1.1) — decidido pelo humano em: 07/12/2026, opção **(a)**: o `northacesso` faz a F1.1 exatamente como no `docs/hermes-banco/PLANO.md` e marca no progresso do `northdb`. (Decisão de execução, sem mudar o que o usuário vê nem o que é guardado além do previsto na F1.1; registrada aqui, sem DEC nova.)
  **F1.1 feita** (07/12/2026) — migration `db/migrations/0005_f1_1_north_profiles.sql`:
    - `north_profiles` (`user_id` PK → `"user"(id)` on delete cascade, `display_name` 1–80 caracteres ou nulo, `timezone` = `America/Sao_Paulo`, `locale` = `pt-BR`, `created_at`, `updated_at` + trigger `set_updated_at`), RLS ligado, política `north_profiles_owner` com `north_uid()`. Permissões: `north_app`/`north_worker` só **leem** o próprio perfil; `north_app` altera só `display_name`, `timezone`, `locale`. Ninguém do app cria nem apaga perfil.
    - Trigger `after insert on "user"` → `north_profiles_create_for_user()` (`security definer`, `search_path = ''`): cria o perfil com o nome do cadastro; se o nome violar a regra, tenta sem nome; qualquer erro vira `warning` só com `user_id` e `sqlstate`. **Nunca bloqueia o cadastro.** (A única mudança em tabela do Better Auth é este trigger, exigido pela F1.1.)
    - Backfill dos usuários existentes (hoje 0, DEC-016). FKs de `north_messages` e `north_memories` reapontadas para `north_profiles(user_id)` com cascata; políticas das duas recriadas com `north_uid()`.
    - Saudações: `src/lib/greetings.ts` (novo) — com nome, "Oi, {display_name}."; sem nome, "Oi." (neutra). `ConversationContext.tsx` usa o nome que `/api/history` passou a devolver (`name`, lido de `north_profiles`); o "Mi" fixo saiu (`grep -rn "Oi, Mi" src` → vazio, exit 1). Sair limpa o nome.
  Evidência:
    - **Teste antes da migration** (`E2E_DB_HOST=host.docker.internal node --test tests/db/f1-1-profiles.test.mjs`): **0/10** (todos falham: tabela não existe). Migration aplicada (`migrate.mjs` → `aplicada: 0005_f1_1_north_profiles.sql`). Depois: **10/10** — registro da migration; perfil criado com nome e padrões; trigger à prova de falha (nome de 200 caracteres e nome em branco → conta criada, perfil sem nome); catálogo: só `north_profiles` referencia `"user"` (fora `session`/`account` do Better Auth); FKs de mensagens/lembranças → `north_profiles` com cascata; políticas com `north_uid()`; RLS (B só vê o próprio perfil, sem contexto 0; B não altera o de A; altera o próprio nome); `north_app` não cria nem apaga perfil (`permission denied`); excluir a conta apaga perfil, mensagens e lembranças.
    - `npm test` → **37/37** (3 novos de saudação); `npm run test:db` → **19/19**; `tsc` → exit 0; ESLint nos arquivos novos → 0 erros.
    - e2e (Docker em `d8c7e3c`, pasta limpa): **29/29**, com as 3 verificações novas passando ("saudação usa o nome do perfil", "cadastro cria o perfil com o nome digitado", "excluir a conta apaga o perfil").
    Arquivos: `db/migrations/0005_f1_1_north_profiles.sql`, `tests/db/f1-1-profiles.test.mjs`, `src/lib/greetings.ts`, `src/lib/greetings.test.ts` (novos); `src/server/history-handler.ts`, `src/components/north/ConversationContext.tsx`, `tests/e2e/login-chat.e2e.mjs` (**compartilhado**), `docs/hermes-banco/PROGRESSO.md` (**compartilhado**: só a linha da F1.1), `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `d8c7e3c`.
- [x] **A2.1** Nome de exibição
  Evidência (07/12/2026):
    - `src/lib/display-name.ts` (novo): `normalizeDisplayName` junta espaços, tira as pontas, recusa vazio, só espaços, caracteres de controle e mais de 80 caracteres (o mesmo limite do `check` da `north_profiles`).
    - Servidor (`src/server/auth.ts`): gancho do Better Auth `databaseHooks.user.create.before` valida e normaliza o nome em **todo** cadastro (inclusive pela API direta); nome inválido → 400 `INVALID_NAME`, nenhuma conta criada. O trigger da F1.1 copia o nome para `north_profiles.display_name`.
    - Tela (`src/routes/auth.tsx`): no modo "criar", campo novo "Como você quer que eu te chame?" (mesmo estilo dos outros campos), enviado como nome. **Saiu** o `email.split("@")[0]`. Mensagem de erro acolhedora para nome inválido.
    - Fonte única do nome: `north_profiles.display_name` (o `"user".name` do Better Auth só registra o cadastro; se a pessoa mudar `name` pelo `update-user`, as saudações continuam com o `display_name`).
    - **Teste antes** (`tests/acesso/conta.test.mjs`, Docker em `d8c7e3c`): **1/3** — nome guardado com espaços (`'Ana   Paula'`); cadastro com nome vazio aceito (`HTTP 200`).
    - `npm test` → **40/40** (3 novos); `tsc` → exit 0; ESLint nos arquivos tocados → 0 problemas.
    - **Depois** (Docker em `f2a6218`, pasta limpa): `tests/acesso/conta.test.mjs` → **3/3** (nome normalizado `Ana Paula`; vazio, só espaços e 81 caracteres → 4xx sem conta criada; nome não vem do e-mail); e2e → **29/29**.
    Arquivos: `src/lib/display-name.ts`, `src/lib/display-name.test.ts`, `tests/acesso/conta.test.mjs` (novos); `src/server/auth.ts`, `src/routes/auth.tsx`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `f2a6218`.
- [x] **A2.2** Estado da conta
  Evidência (07/12/2026) — migration `db/migrations/0006_a2_2_account_state.sql`, regra em `docs/hermes-acesso/ESTADOS-DA-CONTA.md` (novo):
    - Tipos `north_account_status` (`active`, `locked`, `suspended`, `deletion_requested`; **sem** `pending_email`, que vem de `"user"."emailVerified"`, DEC-017) e `north_age_status` (os 7 do BL §4.2).
    - Tabela `north_account_state` (uma linha por conta, → `north_profiles(user_id)` com cascata): status da conta e do 18+, data de cada mudança e **código** de motivo (`check` `^[a-z][a-z0-9_]{0,39}$`, sem texto livre). RLS: `north_app`/`north_worker` só **leem** a própria linha; nenhuma permissão de escrita.
    - Tabelas de transição permitidas (9 da conta, 12 do 18+) e funções `north_account_set_status` / `north_age_set_status` (`security definer`, `search_path = ''`), que recusam transição fora da tabela e encerram as sessões ao ir para `locked`/`suspended`/`deletion_requested` ou `REVOKED` (adianto da A2.5, no mesmo lugar, para não haver mudança de estado sem revogação). As funções **não** são liberadas ao `north_app` nesta tarefa (só o administrador do banco); A4.2 e A5.4 liberam com a regra de quem pode pedir.
    - Estado criado junto com o perfil (trigger à prova de falha em `north_profiles`; sem estado, a guarda nega) + backfill.
    - **Antes da migration**: `tests/db/a2-2-account-state.test.mjs` → **0/11**; `conta.test.mjs` → 3/4 (o novo teste do `update-user` falhou: a conta não tinha estado). **Depois**: **11/11** — registro; conta nova `active`/`NOT_STARTED`/`signup`; transições do banco = as do documento (o teste lê o `.md`); `north_app` lê só a própria linha; `north_app` não faz `update`/`insert`/`delete` nem altera a tabela de transições (`permission denied`); `north_app` não executa as funções; transição permitida muda estado, data e código; transição proibida (`deletion_requested → active`, `NOT_STARTED → REVOKED`) recusada e nada muda; motivo em texto livre recusado; as 4 mudanças que encerram sessões encerram; cascata.
    - API (`tests/acesso/conta.test.mjs`, app em `f2a6218`): `POST /api/auth/update-user` com `account_status`, `age_status`, `adult_verified`, `role`, `emailVerified` → estado igual, `updated_at` igual, `emailVerified` continua `false`, nome de exibição igual → **4/4**.
    - `npm run test:db` → **30/30**; `npm test` → 40/40; `tsc` → exit 0. Prettier aplicado aos meus testes (inclusive `tests/acesso/mapa-rotas.test.mjs`, da A0). O `tests/db/f0-fundacao.test.mjs` (do `northdb`) tem erros de formatação antigos; não mexi.
    Arquivos: `db/migrations/0006_a2_2_account_state.sql`, `docs/hermes-acesso/ESTADOS-DA-CONTA.md`, `tests/db/a2-2-account-state.test.mjs` (novos); `tests/acesso/conta.test.mjs`, `tests/acesso/mapa-rotas.test.mjs` (só formatação), `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `144c22d` (Docker reconstruído: e2e 29/29, fixtures 6/6).
- [x] **A2.3** Papéis (RBAC)
  Evidência (07/12/2026):
    - Migration `db/migrations/0007_a2_3_roles.sql`: tipo `north_role` (`user`, `support`, `admin`); colunas `role` (padrão `user`), `role_reason` (código) e `role_changed_at` no estado protegido da conta (`north_account_state` → `north_profiles`). O app só lê o próprio papel (mesma RLS da A2.2). Mudança só por `north_set_role()` (`security definer`), **não liberada ao `north_app`**.
    - Script do humano: `scripts/admin/promover-admin.mjs --email <e-mail> --papel admin` mostra o que faria sem mudar; com `--sim` muda. Só aceita banco local, a menos de `--banco-remoto-confirmado`. Imprime só o id da conta e os papéis. A lógica fica em `scripts/admin/papel.mjs` (`setRole`), usada pelos testes. **Eu não rodei o script (CLI)**; os testes chamam só a função, em contas de teste.
    - Guarda central criada nesta tarefa (usada já pela rota administrativa; a A2.4 liga as rotas privadas): `src/server/access.ts` → `createAccessGuard` (sessão → perfil/estado → conta `active` → e-mail quando exigido → 18+ quando exigido → papel; 401 sem sessão, 403 com recusa curta; log só com código e `user_id`). Ligação real em `src/server/require-access.ts` (Better Auth + `withUser`); `src/server/auth.ts` ganhou `sessionAccount()` (inclui `emailVerified`). `REQUIRE_AGE_VERIFIED = false` (DEC-019, ligado na A3.5).
    - Rota nova `GET /api/admin/status` (`src/routes/api/admin/status.ts`): só `admin`; responde `{"ok":true}`, sem dado de usuário. MFA entra na A4.1. Classificada no `MAPA-ROTAS.md` (administrativa; linha 27 da matriz). `src/routeTree.gen.ts` atualizado à mão no formato do gerador (não posso rodar o `vite`; o build do Docker regenera o arquivo).
    - **Antes**: `tests/db/a2-3-roles.test.mjs` → **0/6** (sem migration); `conta.test.mjs` A2.3 → falha (`GET /api/admin/status` = 404). **Depois** (migration aplicada): **6/6** — registro; conta nova `user`; `north_app` não altera o papel nem executa `north_set_role` (`permission denied`); lê o próprio papel; `setRole` sem confirmação não muda, com confirmação muda e grava `operator_script`; papel inválido, motivo em texto livre e e-mail inexistente recusados.
    - Unitários `src/server/access.test.ts` (11): sem sessão 401 sem consultar a conta; ativa liberada com o id da sessão; sem perfil 403; `locked`/`suspended`/`deletion_requested` 403; recusa sem motivo técnico; e-mail exigido/não exigido; 18+ ligado/desligado; papéis (`user`/`support` não entram em rota admin; `support` entra em rota de suporte); admin suspenso negado. `npm test` → **51/51**; `test:db` → ver A2.4; `tsc` → exit 0; ESLint → 0 problemas; `test:acesso` (mapa) → 5/5.
    - **Pela API** (Docker em `d522391`): `tests/acesso/conta.test.mjs` A2.3 → passa: `GET /api/admin/status` visitante **401**; `user` **403** (só `{error}`); `support` **403**; `admin` **200** `{"ok":true}`; depois de suspensa pela função, a mesma sessão → **401** (sessão encerrada).
    Arquivos: `db/migrations/0007_a2_3_roles.sql`, `scripts/admin/promover-admin.mjs`, `scripts/admin/papel.mjs`, `src/server/require-access.ts`, `src/server/access.test.ts`, `src/routes/api/admin/status.ts`, `tests/db/a2-3-roles.test.mjs` (novos); `src/server/access.ts`, `src/server/auth.ts`, `src/routeTree.gen.ts`, `tests/acesso/conta.test.mjs`, `docs/hermes-acesso/MAPA-ROTAS.md`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `d522391`.
- [x] **A2.4** Guarda central de acesso
  Evidência (07/12/2026):
    - `requireAccess` (`src/server/access.ts` + `src/server/require-access.ts`, criados na A2.3) agora protege **todas** as rotas privadas do mapa: `POST /api/chat` (texto e voz), `GET /api/history`, `GET /api/voice-config` (`src/server/chat-handler.ts`, `history-handler.ts`, `voice-config-handler.ts` recebem `access` em vez de `getUser`; as rotas só ligam `requireAccess`). Ordem: sessão → perfil e estado → conta `active` → e-mail (A2.6) → 18+ (desligado até a A3.5, DEC-019) → papel. Devolve o `userId` da sessão.
    - O histórico usa o nome que a guarda já leu (`display_name`), sem segunda consulta.
    - Tela: `conversation-access.ts` ganhou o estado `blocked` (403). Com ele, `Hero.tsx` mostra "Sua conta não está liberada para conversar agora. Se precisar, fale com a gente." e um botão "Sair" (mesmo estilo), sem caixa de conversa. O motivo detalhado de cada estado é a tela da A3.7. (O prettier também juntou numa linha o `STATUS` do `Hero`, que o ESLint apontava.)
    - **Antes** (Docker em `d522391`): `conta.test.mjs` A2.4 → **falha**: conta `locked` com sessão aberta recebia **200** em `/api/chat`.
    - Unitários: `acesso-ia.test.ts` (+8) — para "sem perfil", `locked`, `suspended`, `deletion_requested` e "e-mail não confirmado quando exigido": 403 no chat (texto e voz) e no histórico, **sem chamar o espião do `generateWithAI`** e sem consultar o banco; até a A3.5, conta ativa sem 18+ conversa; com o 18+ ligado, só `VERIFIED` chega à IA; `support`/`admin` conversam só na própria conta. `voice-config.test.ts` (+1): suspensa → 403. `conversation-access.test.ts`: 403 → `blocked`. `npm test` → **61/61**; `tsc` → exit 0; ESLint → 0 problemas.
    - **Pela API depois** (Docker em `56646aa`): `conta.test.mjs` A2.4 → passa: com a conta mudada direto no banco para `locked`, `suspended` e `deletion_requested` **sem** encerrar a sessão, `/api/chat` (texto e voz), `/api/history` e `/api/voice-config` → **403** só com `{error}`, nenhuma mensagem gravada; conta sem estado (trigger falho simulado) → **403**, não 500. e2e **29/29**; fixtures **6/6**.
    Arquivos: `src/server/chat-handler.ts`, `src/server/history-handler.ts`, `src/server/voice-config-handler.ts`, `src/routes/api/chat.ts` (**compartilhado**), `src/routes/api/history.ts`, `src/routes/api/voice-config.ts`, `src/lib/conversation-access.ts`, `src/lib/conversation-access.test.ts`, `src/components/north/Hero.tsx`, `src/server/acesso-ia.test.ts`, `src/server/voice-config.test.ts`, `tests/acesso/conta.test.mjs`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `56646aa`.
- [x] **A2.5** Política de sessão (valores aguardam o Gate A2: DEC-021)
  Evidência (07/12/2026):
    - Proposta registrada como **DEC-021** em `docs/hermes-banco/DECISOES.md` (opções A 7 dias / B 1 dia / C 30 dias sem uso; recomendação A). Aplicada a opção A em `src/server/session-policy.ts` (novo) e ligada em `src/server/auth.ts` (`session.expiresIn` 7 dias, `updateAge` 1 dia, `cookieCache` desligado). **São os mesmos valores que o Better Auth já usava por padrão**: a mudança deixa a política explícita e testada, sem mudar o comportamento.
    - Revogação: já entregue na A2.2 (no banco, na mesma transação da mudança de estado) + troca de senha (Better Auth). Por isso **não houve teste vermelho nesta tarefa**: os testes novos passaram já contra o build `56646aa`; o vermelho dessa regra está registrado na A2.2 (0/11 antes da migration).
    - Testes: `session-policy.test.ts` (2) → passa. `conta.test.mjs` A2.5 (2): cookie de sessão com `Max-Age=604800` e `expiresAt` no banco ≈ agora + 7 dias; para `suspended`, `locked`, `deletion_requested` e 18+ `REVOKED`, a conta com **duas sessões** (dois "aparelhos") recebe **401** nas duas, em `/api/history`, `/api/voice-config` e `/api/chat`, e fica com 0 sessões no banco (BL §8.1: "conta suspensa com sessão aberta recebe 401/403 na chamada seguinte"). `npm test` → **63/63**; `tsc` → exit 0.
    Arquivos: `src/server/session-policy.ts`, `src/server/session-policy.test.ts` (novos); `src/server/auth.ts`, `tests/acesso/conta.test.mjs`, `docs/hermes-banco/DECISOES.md` (**compartilhado**: só acrescentei a DEC-021), `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `fe52d30` (Docker reconstruído sem problema).
- [x] **A2.6** E-mail confirmado em produção 🧪 (prova ponta a ponta do modo produção: pendente, ver abaixo)
  Evidência (07/12/2026):
    - DEC-015 implementada: `src/server/env.ts` (novo) é o **único** lugar que lê `NORTH_ENV`. `local` só quando a variável diz exatamente isso; ausente, vazia ou qualquer outro valor = `production`. `NODE_ENV` não decide nada.
    - `emailVerificationRequired()`: em produção **sempre** `true` (a variável `AUTH_REQUIRE_EMAIL_VERIFICATION` não desliga); no local segue a variável. Usada pelo Better Auth (`requireEmailVerification` e `sendOnSignUp` em `src/server/auth.ts`) **e** pela guarda central (`src/server/require-access.ts`: conta `active` com e-mail não confirmado → 403 `pending_email`, DEC-017).
    - `docker-compose.yml`: só o serviço `app` ganhou `NORTH_ENV: local` (mudança autorizada pela DEC-015; conferida com `js-yaml`: só `app` tem a variável). `.env.example`: `NORTH_ENV=local` com explicação. **Não** mexi no `.env`.
    - **Antes**: `src/server/env.test.ts` → falha (`ERR_MODULE_NOT_FOUND`, `env.ts` não existia). **Depois**: 5 testes passam (ausente/erro de digitação → produção; `LOCAL` → local; `NODE_ENV` ignorado; produção exige e-mail mesmo com a variável `false`; local segue a variável). A regra da guarda para `pending_email` já está provada em `access.test.ts` e `acesso-ia.test.ts` (A2.3/A2.4).
    - 🧪 Mailpit (`tests/acesso/email.test.mjs`, novo; Docker em `fe52d30`): cadastro → `emailVerified = false`; `POST /api/auth/send-verification-email` → 200; o e-mail "North — confirme seu e-mail" chega ao Mailpit; o link marca `emailVerified = true` → **2/2** (inclui: link adulterado não confirma nada). Este caminho já funcionava antes (é do Better Auth); o teste fica como regressão.
    - `npm test` → **68/68**; `tsc` → exit 0; ESLint → 0 problemas.
    - **Não testado ponta a ponta**: o app rodando com `NORTH_ENV=production` (cadastro sem sessão até confirmar; login recusado sem confirmação). Exige subir o app em modo produção, o que só o humano faz; está coberto pelos testes unitários. Proposta: fazer na A6.2 (migrations do zero) com o humano.
    - Docker em `60f5c32` (compose novo aplicado pelo vigia): e2e **29/29**. Como o cadastro abriu sessão sem confirmar o e-mail, o app está de fato em `NORTH_ENV=local` (em produção o cadastro não abriria sessão).
    Arquivos: `src/server/env.ts`, `src/server/env.test.ts`, `tests/acesso/email.test.mjs` (novos); `src/server/auth.ts`, `src/server/require-access.ts`, `docker-compose.yml` (DEC-015), `.env.example`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `60f5c32`.
- [x] **A2.7** Recuperação de senha e limite de tentativas
  Evidência (07/12/2026) — `tests/acesso/senha.test.mjs` (novo), pelo endpoint, Docker em `60f5c32`, **5/5** (~85 s, por causa dos limites de tentativas):
    - pedido de nova senha: e-mail **com** e **sem** conta → mesmo status (200) e **mesmo corpo**;
    - link de nova senha: validade de **1 hora** (`expiresAt` no banco ≈ agora + 3600 s); usado uma vez → 200; **segunda vez → 400 `INVALID_TOKEN`**; a senha antiga deixa de entrar, a nova entra;
    - link **vencido** (validade movida para o passado no banco): formulário → 400 `INVALID_TOKEN`; link do e-mail → 302 para a tela com `error=INVALID_TOKEN`; a senha atual continua valendo;
    - login errado: senha errada e e-mail sem conta → mesmo 401 e **mesmo corpo**;
    - excesso de tentativas: 4 logins seguidos → **429** com `X-Retry-After`; o 429 de um e-mail sem conta tem o **mesmo corpo**; depois da janela de 10 s volta a responder 401.
    - **Nada falhou, então não corrigi nada** (o plano manda corrigir só o que falhar). Regras em vigor (Better Auth 1.7.29, por IP): login/cadastro/troca de senha 3 a cada 10 s; pedido de nova senha e de confirmação de e-mail 3 por minuto; tela já traduz o 429 ("Muitas tentativas em pouco tempo…").
    - Achados para o Gate A2 (não são falhas destes testes): (1) o limite é **por IP**, não por conta — alguém com muitos IPs poderia tentar senhas de uma conta sem ser bloqueado; bloqueio automático por conta tem o risco oposto (qualquer um trava a conta de outra pessoa). (2) No ambiente local, cadastrar um e-mail que já tem conta responde "já existe" (revela quem tem conta); **em produção não**, porque com a confirmação de e-mail obrigatória (A2.6) o Better Auth devolve resposta genérica (`sign-up.mjs`: `shouldReturnGenericDuplicateResponse`). A partir da A3.5 o cadastro exige ticket 18+, o que também dificulta a varredura.
    - Regressão: `npm test` 68/68 (sem mudança de código nesta tarefa).
    Arquivos: `tests/acesso/senha.test.mjs` (novo), `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `532e525`.
- [x] **A2.8** Google desligado até o 18+ cobrir OAuth
  Evidência (07/12/2026):
    - `src/server/google-login.ts` (novo): `GOOGLE_LOGIN_RELEASED = false` e `googleLoginEnabled()` = liberação **e** chaves. A liberação é **mudança de código** (commit revisado na A3.11), não de variável: colocar as chaves no `.env` não liga o Google. `src/server/auth.ts`: `googleEnabled = googleLoginEnabled()` (antes: bastavam as chaves); `/api/auth-options` e o provedor do Better Auth seguem esse valor.
    - Hoje o `.env` não tem chaves do Google (conferido só se a linha tem valor, sem ler o valor), então o comportamento atual já era "desligado"; a mudança protege contra alguém pôr as chaves antes da A3.6.
    - **Antes**: `src/server/google-login.test.ts` → falha (`ERR_MODULE_NOT_FOUND`). **Depois**: 3/3 — não liberado hoje; **com as chaves no ambiente e sem liberação → desligado**; só liga com liberação e chaves.
    - Pelo endpoint (`tests/acesso/google.test.mjs`, novo; Docker em `532e525`): `GET /api/auth-options` → `{"google":false}` (a tela de login só mostra o botão quando é `true`); `POST /api/auth/sign-in/social` com `google` → 4xx sem endereço de redirecionamento; callback do Google (GET e POST) → redireciona com `error`, sem abrir sessão; nenhuma conta Google nem sessão criada → **3/3**. (Ajuste no meu teste durante a tarefa: o POST do callback repassa para o GET; o teste segue esse passo.)
    - `npm test` → **71/71**; `tsc` → exit 0; ESLint → 0 problemas.
    Arquivos: `src/server/google-login.ts`, `src/server/google-login.test.ts`, `tests/acesso/google.test.mjs` (novos); `src/server/auth.ts`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `faa8ecb` (Docker reconstruído: `google.test.mjs` 3/3).
- [x] **A2.9** `GET /api/account/me`
  Evidência (07/12/2026):
    - `src/server/account-me-handler.ts` (novo) + rota `src/routes/api/account/me.ts` (classe **conta**, DEC-019): sem sessão 401; sem perfil/estado 403; senão 200 com **só** `name` (`display_name`), `email`, `emailVerified`, `accountStatus` (com `pending_email` derivado quando a confirmação é exigida, DEC-017) e `ageStatus`. Sem id, papel, motivos nem datas. Responde em qualquer estado da conta (a tela da A3.7 vai usar). `loadAccount` passou a ser exportado de `require-access.ts` (mesma leitura com RLS da guarda). `src/routeTree.gen.ts` atualizado à mão; rota classificada no `MAPA-ROTAS.md` (linha 23 da matriz já previa).
    - **Antes** (Docker em `faa8ecb`): `conta.test.mjs` A2.9 → falha (rota não existia: 404 em vez de 401).
    - Unitários `src/server/account-me.test.ts` (5): 401 sem consultar; exatamente os 5 campos; responde com `locked`/`suspended`/`deletion_requested`; `pending_email` derivado; sem perfil 403. `npm test` → **76/76**; `tsc` → exit 0; ESLint → 0; mapa 5/5.
    - **Pela API depois** (Docker em `a6e8765`): sem sessão → 401; `conta.test.mjs` A2.9 → passa (exatamente os 5 campos; e-mail de outra conta nunca aparece; `?user_id=`/`?email=` de outra conta ignorados; com a conta suspensa e a sessão aberta, continua respondendo com `"accountStatus":"suspended"`).
    Arquivos: `src/server/account-me-handler.ts`, `src/server/account-me.test.ts`, `src/routes/api/account/me.ts` (novos); `src/server/require-access.ts`, `src/routeTree.gen.ts`, `tests/acesso/conta.test.mjs`, `docs/hermes-acesso/MAPA-ROTAS.md`, `docs/hermes-acesso/PROGRESSO.md`, `docs/hermes-acesso/RASTREABILIDADE.md`. Commit: `a6e8765`.
- [x] 🛑 **Gate A2** — aprovado pelo humano em: 07/12/2026, com os ajustes da **DEC-024** (sessão 7 dias sem uso + máximo de 30 dias; escada de suspensão 32 h/48 h/7 d/30 d; login de conta suspensa recusado com data; limite por aparelho com suspensão do aparelho; exclusão normal 6 meses ou imediata, na A5.4; teste em modo produção na A6.2).
- [x] **A2.10** Sessão com máximo absoluto de 30 dias
  Evidência (07/12/2026):
    - `src/server/session-policy.ts`: `maxAge` 30 dias + `sessionHardLimit`, `capSessionExpiry`, `sessionWithinMaxAge`. `src/server/auth.ts`: gancho `databaseHooks.session.update.before` limita a renovação do Better Auth a 30 dias desde o login (e não renova se já passou: o Better Auth então encerra a sessão e apaga o cookie); `sessionAccount()` recusa sessão com mais de 30 dias (segunda barreira, usada pela guarda e por `/api/account/me`).
    - **Antes** (`tests/acesso/sessao.test.mjs`, novo; Docker em `d3520f9`): **1/3** — sessão de 31 dias recebia **200** em `/api/history`; a renovação levou a sessão a **36,5 dias** desde o login.
    - Unitários (`session-policy.test.ts`, +3): limite de 30 dias; renovação limitada; vale até o limite e não depois. `npm test` → **79/79**; `tsc` → exit 0; ESLint → 0.
    - Depois (API): registrado na A2.11.
    Arquivos: `tests/acesso/sessao.test.mjs` (novo); `src/server/session-policy.ts`, `src/server/session-policy.test.ts`, `src/server/auth.ts`, `docs/hermes-acesso/PROGRESSO.md`. Commit: hash registrado na A2.11.
- [ ] **A2.11** Escada de suspensão
- [ ] **A2.12** Login de conta suspensa recusado
- [ ] **A2.13** Limite por aparelho
  Entregue ao humano em 07/12/2026.
  **Regressão completa** (Docker em `a6e8765`, pasta limpa): `npm test` **76/76**; `npm run test:db` **36/36**; `npm run test:fixtures` **6/6**; `npm run test:worker` **5/5**; `npm run test:acesso` **24/24** (mapa 5, conta 10, e-mail 2, senha 5, Google 3 — exigem app, Mailpit e banco locais); e2e **29/29**; `tsc` exit 0; `git-ready-check` OK. Banco ao final: 0 contas, 0 sessões, 0 perfis.
  **Demonstração dos estados** (navegador, conta temporária "Demo Gate", apagada no fim): ativa → saudação "Oi, Demo Gate. Eu sou a North." e conversa aberta; `/api/account/me` → `active`/`NOT_STARTED`. Bloqueada direto no banco **sem** encerrar a sessão → a página troca a conversa por "Sua conta não está liberada para conversar agora. Se precisar, fale com a gente." + "Sair"; `/api/account/me` → `locked`; `/api/chat` → 403. Suspensa pelo caminho normal (função) → 0 sessões; a página volta ao convite de entrada; `/api/account/me` → 401.
  **Decisões pedidas no Gate A2:**
    1. Política de sessão (DEC-021): A 7 dias sem uso (recomendada, já aplicada) / B 1 dia / C 30 dias.
    2. Conta suspensa ou bloqueada que faz login de novo: hoje o login abre sessão e a pessoa vê o aviso de "não liberada" (as rotas privadas dão 403). Alternativa: recusar o próprio login. Recomendação: manter (a pessoa entende o que aconteceu e consegue pedir ajuda ou exclusão; nada privado é liberado).
    3. Pedido de exclusão (`deletion_requested`) sem volta. Alternativa: permitir cancelar dentro de um prazo, antes do orquestrador F2.5 apagar. Recomendação: decidir junto com a F2.5/A5.4 (prazo é questão de política de retenção); por enquanto sem volta.
    4. Limite de tentativas só por IP (A2.7). Opções: manter; ou somar um limite por conta (ex.: 10 erros em 15 min → espera, sem bloquear a conta). Recomendação: somar o limite por conta na A6 (prova de invasão), sem bloqueio automático da conta.
    5. Confirmar o teste ponta a ponta do modo produção (`NORTH_ENV=production`) na A6.2, com o humano subindo o app nesse modo.

## A3 — Motor de verificação 18+
- [x] 🛑 **A3.0** Método de aferição — decidido pelo humano em: 07/12/2026 → **DEC-022** (OCR da CIN + comparação facial, sem prova de vida; só local, RASCUNHO até o parecer jurídico). Opções entregues no Gate A1 como DEC-020. Registrado pelo Hermes (perfil default), commit no `git log` ("DEC-022/DEC-023").
- [ ] **A3.1** `AgeVerificationService`
- [ ] **A3.2** Desafio temporário
- [ ] **A3.3** Endpoints
- [ ] **A3.4** Ticket de cadastro
- [ ] **A3.5** Cadastro exige ticket
- [ ] **A3.6** Adaptador do método aprovado 👤
- [ ] **A3.7** Telas dos estados
- [ ] **A3.8** Revisão e contestação
- [ ] **A3.9** Revogação
- [ ] **A3.10** Prova de que nada fica guardado 🧪
- [ ] **A3.11** Google sob a mesma regra
- [ ] 🛑 **Gate A3** — aprovado pelo humano em: —

## A4 — Painel administrativo mínimo
- [ ] **A4.1** Dois fatores (MFA) para admin
- [ ] **A4.2** Ações sobre contas
- [ ] **A4.3** Fila de revisão 18+
- [ ] **A4.4** Registro das ações administrativas
- [ ] **A4.5** Tela `/admin`
- [ ] **A4.6** Suporte sem acesso automático
- [ ] 🛑 **Gate A4** — aprovado pelo humano em: —

## A5 — Privacidade do módulo de acesso
- [ ] **A5.1** Inventário
- [ ] **A5.2** Rascunhos para o jurídico
- [ ] **A5.3** Logs sem dado pessoal
- [ ] **A5.4** Pedido de exclusão da conta
- [ ] 🛑 **Gate A5** — aprovado pelo humano em: —

## A6 — Fechamento e prova completa
- [ ] **A6.1** Suíte de invasão
- [ ] **A6.2** Migrations do zero e sobre o existente 👤🧪
- [ ] **A6.3** Checklist da definição de pronto (BL §11)
- [ ] 🛑 **Gate final** — aprovado pelo humano em: —
