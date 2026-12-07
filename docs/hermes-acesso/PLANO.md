# Plano do agente `northacesso` — Acesso 18+, contas e segurança

> Origem: `fontes/BACKLOG.md` (auditoria de 06/12/2026), citado como **BL §n**. Regras de trabalho: `AGENTE.md`.
> 7 fases (A0–A6), 44 tarefas, 9 paradas 🛑 (7 gates de fase + as decisões A2.0 e A3.0). Ordem obrigatória: a de BL §10, com uma troca: a conta e a guarda central (A2) vêm antes do motor 18+ (A3), porque o motor grava o resultado no estado da conta criado na A2.2. A decisão do método (A3.0) é pedida já no Gate A1, para o humano e o jurídico terem tempo.
> 🧪 = a prova exige o Docker rodando (só o humano liga). 👤 = depende de ação ou decisão do humano.

## Ponto de partida (verificado em 06/12/2026, commit `d8cff95`)

- `src/routes/api/chat.ts` chama `generateWithAI()` mesmo sem sessão e, nesse caso, usa o `history` enviado pelo navegador (BL §3).
- `src/routes/api/history.ts` responde 200 com `account: null` para visitante.
- `tests/e2e/login-chat.e2e.mjs`, passo 5, considera **sucesso** o visitante conversar sem gravar nada (BL §3.1). Essa expectativa será invertida.
- Rotas de API existentes: `auth/$`, `auth-options`, `chat`, `history`, `voice-config`.
- Google entra sozinho quando `GOOGLE_CLIENT_ID/SECRET` existem; verificação de e-mail depende de `AUTH_REQUIRE_EMAIL_VERIFICATION`.
- Migrations aplicadas: `0001`–`0004`. `north_profiles` (F1.1) **ainda não existe**.
- Gate F0 do `northdb` ainda não foi aprovado (falta o roteiro Docker do humano). **Decidido (DEC-018): roda antes da A0.1.**
- Decisões de 07/12 que valem para todo o plano: `NORTH_ENV` (DEC-015), contas antigas descartadas e contas só com ticket (DEC-016), `pending_email` vindo do Better Auth (DEC-017).

## Fora do escopo (BL §12)

Conta de menor, de responsável ou modo infantil · reconstruir login, cadastro, sessão ou recuperação · Supabase ou autenticação externa · guardar documento, selfie ou biometria · chat anônimo, mesmo sem gravar · cobrança e planos pagos (só a referência `plan` preparada, se aprovada) · implantação em produção · as fases de memória F1–F17 do `northdb` (exceto a F1.1, se o humano decidir em A2.0).

---

## A0 — Linha de base e mapa de acesso (BL §10 passo 0)

**A0.1 Linha de base.** Sem alterar código: registrar `git log --oneline -5`, `git status`, `migrate.mjs --status`, estado do `docs/hermes-banco/PROGRESSO.md` (o que o `northdb` deixou pela metade) e o resultado atual de `npm test`, `test:db`, `tsc` e e2e 🧪.
*Aceite:* tudo registrado no `PROGRESSO.md` com o resultado real, inclusive o que falhar.

**A0.2 Mapa de rotas.** Criar `docs/hermes-acesso/MAPA-ROTAS.md`: toda rota de página e de API, o que ela faz, se lê ou grava dado de usuário, se chama IA, e a classificação proposta: **pública**, **privada** (sessão + conta ativa + 18+) ou **administrativa** (privada + papel + MFA). Incluir a proposta para `/api/voice-config` (BL §3, §3.2) e para `/` (separar apresentação pública da área da conversa).
*Aceite:* nenhuma rota de `src/routes/` fica sem classificação; cada proposta tem motivo.

**A0.3 Matriz de testes de acesso.** No mesmo arquivo, a matriz rota × estado (visitante, sessão sem 18+, conta suspensa, conta ativa 18+, outra conta, admin sem MFA, admin com MFA) com o resultado esperado de cada célula (BL §8.1, §8.2). Ela vira o roteiro da A6.1.

🛑 **Gate A0** — o humano aprova a classificação das rotas (inclusive a voz). O Gate F0 do `northdb` é rodado antes da A0.1 (DEC-018).

## A1 — Fechar o acesso anônimo à IA (P0 — BL §3, §3.1, §8.2, §10 passo 2)

**A1.1 Testes primeiro.** Teste que chama o handler de `/api/chat` sem sessão e prova: resposta 401 e `generateWithAI()` **não chamado** (espião ou injeção mínima de dependência, sem mudar a camada de IA). O mesmo para `/api/history` (401). Mostrar que os dois falham antes da correção.

**A1.2 `/api/chat` exige sessão.** Sem sessão válida, 401 antes de qualquer outra coisa. Remover o caminho anônimo: o campo `history` do corpo deixa de ser usado (com login ele já era ignorado — F1.6; manter assim). A checagem de conta ativa e 18+ entra na A2.4, pela guarda central.
*Aceite:* A1.1 passa; com login, a conversa continua igual e grava no usuário certo (e2e 🧪).

**A1.3 `/api/history` privado.** Sem sessão → 401 (contrato de API privada). Ajustar o cliente para tratar 401 mostrando a entrada, sem erro na tela.

**A1.4 Página pública separada da conversa.** Visitante em `/` vê a apresentação e o caminho para entrar; os componentes da conversa (texto e voz) só carregam com sessão. Mínimo necessário, no estilo atual.
*Aceite:* visitante não vê a caixa de conversa nem o botão de voz; nenhuma chamada a `/api/chat` sai do navegador dele.

**A1.5 Voz conforme o Gate A0.** Aplicar a classificação aprovada a `/api/voice-config` e a qualquer outro caminho de voz, sem mudar o comportamento de voz (AGENTE regra 12).

**A1.6 Inverter o e2e.** O passo 5 de `tests/e2e/login-chat.e2e.mjs` passa a exigir: visitante recebe 401/403 em `/api/chat` e `/api/history`, e nenhuma mensagem é gravada. 🧪
*Aceite:* e2e completo passando contra o `north-app` reconstruído.

🛑 **Gate A1** — demonstração ao humano: visitante não conversa; usuário logado conversa normalmente. Junto, o agente entrega o documento de opções da A3.0 (método 18+), para o humano levar ao jurídico enquanto a A2 é feita.

## A2 — Conta, papéis e guarda central (P1 — BL §2.2, §5.1, §6.2, §10 passos 4 e 5)

**A2.0 Quem faz a `north_profiles` (F1.1)** 👤. A A2 depende dela (BL §9, "Dependência entre os planos"). Opções: (a) o `northacesso` faz a F1.1 exatamente como está no `docs/hermes-banco/PLANO.md` e marca no progresso do `northdb`; (b) pausar aqui e o `northdb` faz a F1.1. Recomendação: (a), porque o `northdb` está parado no Gate F0 e a F1.1 já está especificada.
🛑 o humano escolhe.

**A2.1 Nome de exibição.** O cadastro pede o nome (campo `display_name` da `north_profiles`); parar de derivar o nome do prefixo do e-mail. Não há contas antigas a preservar (DEC-016).
*Aceite:* cadastro novo grava o nome digitado.

**A2.2 Estado da conta.** Migration com o estado protegido da conta, ligado a `north_profiles(user_id)`: `account_status` (`pending_email`, `active`, `locked`, `suspended`, `deletion_requested`), `age_status` (`NOT_STARTED`, `PENDING`, `VERIFIED`, `NOT_ELIGIBLE`, `INCONCLUSIVE`, `EXPIRED`, `REVOKED`), datas de mudança e código de motivo (sem texto livre). O usuário só **lê** o próprio estado; mudança só por funções do servidor. Tabela de transições permitidas documentada e testada.
*Aceite:* o navegador não consegue alterar nenhum desses campos, nem pela API nem pelo papel `north_app` direto no banco (teste com RLS); transição proibida é recusada.
**Contas já existentes:** não há (DEC-016): o banco é recriado no Gate F0 e nenhuma conta anterior ao 18+ é considerada. `pending_email` não é gravado: vem de `"user"."emailVerified"` (DEC-017).

**A2.3 Papéis (RBAC).** Papéis `user`, `support`, `admin`, ligados a `north_profiles`. Ninguém se promove: o primeiro admin é criado por script que só o humano roda (`scripts/admin/promover-admin.mjs`). Permissões checadas no servidor.
*Aceite:* teste prova que `user` e `support` não alcançam rota administrativa por chamada direta.

**A2.4 Guarda central de acesso.** Uma única função no servidor (ex.: `requireAccess(request, { nivel })`) que faz, nesta ordem: sessão válida → perfil → `account_status = active` → `age_status = VERIFIED` → papel, quando pedido. Devolve o `userId` da sessão. Toda rota privada da A0.2 passa a usá-la, inclusive `/api/chat` e `/api/history`.
*Aceite:* para cada estado da matriz A0.3, a resposta é a esperada; `generateWithAI()` só é chamado no caso "conta ativa 18+".

**A2.5 Política de sessão.** Duração, renovação e revogação definidas na configuração do Better Auth; revogar todas as sessões ao suspender, bloquear, revogar o 18+ ou pedir exclusão. Proposta de valores em `DECISOES.md`.
*Aceite:* conta suspensa com sessão aberta recebe 401/403 na chamada seguinte (BL §8.1).

**A2.6 E-mail confirmado em produção.** Confirmação de e-mail obrigatória quando o ambiente é de produção, independentemente da variável; no local continua configurável. Testar o fluxo com o Mailpit 🧪.

**A2.7 Recuperação de senha e limite de tentativas.** Testes de expiração e uso único do link de recuperação, mensagens que não revelam se o e-mail existe, e bloqueio consistente por excesso de tentativas (BL §2.2, §8.1). Corrigir só o que falhar.

**A2.8 Google desligado até o 18+ cobrir OAuth.** O login Google só pode ligar quando a A3.6 estiver aprovada, mesmo que as chaves existam no `.env` (BL §10.1). Teste prova que, sem a liberação, a opção não aparece e o callback recusa.

**A2.9 `GET /api/account/me`.** Devolve só dados da própria conta: nome, e-mail, estado da conta e do 18+. Nada de outra conta, nada de dado interno.

🛑 **Gate A2** — o humano aprova: política de sessão e a demonstração dos estados da conta (contas antigas: DEC-016). *(Aprovado em 07/12/2026 com os ajustes da DEC-024, tarefas A2.10–A2.13 abaixo.)*

**Ajustes do Gate A2 (DEC-024)** — feitos antes da A3, um commit por tarefa, com teste que falha antes.

**A2.10 Sessão com máximo absoluto.** Além dos 7 dias sem uso, nenhuma sessão passa de 30 dias desde o login, mesmo com uso: a renovação do Better Auth não estende além disso e a guarda recusa sessão mais antiga.
*Aceite:* sessão com mais de 30 dias → 401 nas rotas privadas e `get-session` nulo; renovação nunca passa do limite.

**A2.11 Escada de suspensão.** Suspensão sempre com data de término, pela escada 32 h → 48 h → 7 dias → 30 dias (4ª em diante); contador por conta. Ao vencer, a conta volta sozinha a `active`. Liberação antes do prazo só por função de administrador, com registro de quem liberou e código de motivo. Suspender sem a escada é recusado.
*Aceite:* as 4 durações calculadas no banco; suspensão vencida libera; liberação antecipada só pela função de admin (o app não executa).

**A2.12 Login de conta suspensa recusado.** O login (todos os caminhos que criam sessão) é recusado enquanto a suspensão durar, com mensagem acolhedora com a data de término e orientação de esperar ou falar com o suporte, sem detalhe técnico.
*Aceite:* login de conta suspensa → recusado, nenhuma sessão criada, resposta com a data de término; depois do prazo, o login funciona.

**A2.13 Limite por aparelho.** Falhas de senha contadas por aparelho (cookie próprio + IP, só como hash; definição e limitações na DEC-024), nunca pela conta alvo. A tela informa quantas tentativas restam antes do bloqueio. Com 10 falhas seguidas no cookie (30 no IP; configurável), o aparelho é suspenso pela escada da A2.11; um acerto zera o contador do aparelho.
*Aceite:* 10 falhas → aparelho bloqueado com data de término, inclusive com a senha certa e para outras contas; a conta alvo continua entrando de outro aparelho; acerto zera.

## A3 — Motor de verificação 18+ (P0 — BL §4, §6.3, §8.1, §10 passo 3)

**A3.0 Método de aferição** 👤. *(Exceção à ordem: preparada e entregue no Gate A1.)* Preparar em `DECISOES.md` as opções de BL §4.1 (papel da CIN e leitura do QR, verificação assistida por operador, serviço externo especializado, comprovação de que quem pede é o titular, tratamento do inconclusivo, momento da verificação), com custo, dado coletado, risco e o que depende de parecer jurídico. **Não escolher.**
🛑 o humano (com o jurídico) escolhe o método. Enquanto isso, A3.1–A3.5 e A3.7–A3.9 podem ser construídas com o adaptador de teste; só a A3.6 (método real) espera a decisão.

**A3.1 `AgeVerificationService`.** Serviço no servidor, separado da tela e do Better Auth, com a máquina dos 7 estados de BL §4.2 e as transições permitidas. Cada método de aferição é um **adaptador** com a mesma interface. Um adaptador de teste só funciona fora de produção e com variável explícita (recusa em produção, com teste).

**A3.2 Desafio temporário.** Migration da tabela de desafios: identificador aleatório, validade curta, proteção contra repetição, estado, código do método. **Nenhum dado pessoal ou de documento.** Como o desafio existe antes da conta, o acesso é só por funções `security definer` mínimas; `north_app` não lê a tabela direto. Rotina de limpeza dos vencidos (prazo configurável; o valor final depende do jurídico).

**A3.3 Endpoints.** `POST /api/age-verification/challenge`, `POST /api/age-verification/complete`, `GET /api/age-verification/status` (só o próprio processo), com limite de tentativas. Nomes podem mudar para se encaixar no Better Auth instalado, sem criar um segundo caminho de cadastro (BL §6.3).

**A3.4 Ticket de cadastro.** Opaco, de uso único, curto, guardado só como hash, ligado ao desafio, sem data de nascimento, CPF ou documento.
*Aceite:* ticket vencido, repetido ou alterado é recusado.

**A3.5 Cadastro exige ticket.** Gancho de criação de usuário do Better Auth (vale para **todos** os caminhos de cadastro): sem ticket válido, nenhuma conta é criada; o ticket é consumido na mesma transação; `adult_verified` ou qualquer campo de idade enviado pelo navegador é ignorado.
*Aceite (BL §8.1):* cadastro sem ticket, com ticket vencido, usado ou forjado → recusado e nenhuma linha criada; menor confirmado → cadastro e IA bloqueados.

**A3.6 Adaptador do método aprovado** 👤. Implementar o método escolhido na A3.0. **Escolhido (DEC-022):** OCR da CIN + comparação facial, sem prova de vida, processamento só em memória; medir limiar e taxas de erro e registrar. Se ele exigir dependência nova ou contrato com terceiro, pedir ao humano e parar.

**A3.7 Telas dos estados.** No `/auth`: verificação antes do cadastro, "em andamento", "não foi possível confirmar" (inconclusivo, com nova tentativa e pedido de revisão), "acesso não disponível" (não elegível) e "expirou". Tom acolhedor da North, sem culpa e sem detalhe técnico.

**A3.8 Revisão e contestação.** Pedido de revisão sem anexar documento; fica na fila do painel (A4.3) para operador autorizado decidir, com registro mínimo.

**A3.9 Revogação.** Mudar para `REVOKED` revoga todas as sessões e bloqueia as rotas privadas na chamada seguinte.

**A3.10 Prova de que nada fica guardado.** Teste que passa um valor-sentinela pela verificação (adaptador de teste) e procura esse valor depois em todas as tabelas, em `logs/`, `data/` e na saída dos containers 🧪. Nada pode aparecer (BL §8.3).

**A3.11 Google sob a mesma regra.** O gancho da A3.5 vale também para o primeiro login pelo Google; teste prova. Religar o Google é decisão do humano.

🛑 **Gate A3** — demonstração ao humano de cada estado do 18+, e decisão de religar ou não o Google.

## A4 — Painel administrativo mínimo (P1 — BL §5.2, §5.3)

**A4.1 Dois fatores (MFA) para admin.** Plugin de dois fatores do próprio Better Auth (já incluso no pacote), com a migration do schema que ele exige. Rota administrativa exige papel `admin` **e** sessão com o segundo fator confirmado. MFA opcional para usuários fica registrado como proposta em `DECISOES.md`.

**A4.2 Ações sobre contas.** `/api/admin/users/*`: listar e buscar (e-mail, estado, data de criação), ativar, suspender, bloquear, encerrar, revogar uma ou todas as sessões. Ação crítica exige confirmação explícita no pedido. **Nenhuma rota administrativa lê mensagens, memórias ou conversas.**

**A4.3 Fila de revisão 18+.** O operador autorizado vê os pedidos de revisão (A3.8) e decide, com código de motivo.

**A4.4 Registro das ações administrativas.** Quem fez, o quê, em qual conta, quando e o código de motivo, sem conteúdo de conversa. Desenhado para ser absorvido pela auditoria geral F14 do `northdb` (registrar em `DECISOES.md`).

**A4.5 Tela `/admin`.** Mínima, no estilo atual, só aparece para admin com MFA.

**A4.6 Suporte sem acesso automático.** Teste prova que `support` não lê mensagens, memórias nem dado sensível, nem pela API nem pelo banco. Acesso assistido excepcional fica só como proposta em `DECISOES.md` (depende do jurídico — BL §5.3).

🛑 **Gate A4** — o humano cria o primeiro admin com o script, ativa o MFA e testa o painel.

## A5 — Privacidade do módulo de acesso (P2 — BL §7, em coordenação com a F2 do `northdb`)

**A5.1 Inventário.** Acrescentar ao `docs/hermes-banco/LGPD-INVENTARIO.md` (criar com a estrutura da F2.1, se ainda não existir) os dados de conta, sessão, 18+, papéis e registro administrativo: finalidade, onde fica, quem acessa, retenção proposta.

**A5.2 Rascunhos para o jurídico.** Em `docs/juridico/`: `RASCUNHO-politica-de-privacidade.md`, `RASCUNHO-termos-de-uso-18.md` e `PERGUNTAS-JURIDICAS.md` (os pontos de BL §7 e §7.1, inclusive transferência internacional para a Anthropic). Tudo marcado **RASCUNHO — depende de validação jurídica**; nada publicado no app.

**A5.3 Logs sem dado pessoal.** Teste que varre os logs gerados pelos fluxos de cadastro, login, 18+ e painel e prova que não há e-mail, token, ticket, senha ou conteúdo.

**A5.4 Pedido de exclusão da conta.** `POST /api/account/deletion` (classe "conta"), com o **tipo** escolhido pela pessoa (DEC-024 item 5):
- **normal:** marca `deletion_requested`, revoga as sessões, recusa o login por **6 meses** (prazo **RASCUNHO — depende de validação jurídica**) e registra a data prevista da exclusão;
- **imediata:** mesma marcação e revogação, com exclusão prevista para já.
O pedido (tipo, data do pedido, data prevista, sem texto livre) fica registrado para o orquestrador F2.5 do `northdb`, que faz a exclusão total e manda o **e-mail confirmando a exclusão de todos os dados** (o `northacesso` deixa o texto do e-mail pronto). Se a F2.5 já existir, aciona-a; se não, anota em `DECISOES.md`. Desistência durante os 6 meses: **não definida, não implementar**. Nenhum `DELETE` de memória aqui (AGENTE regra 13).

🛑 **Gate A5** — o humano leva os rascunhos ao jurídico; o plano segue sem esperar a resposta, mas os itens jurídicos ficam pendentes no checklist final.

## A6 — Fechamento e prova completa (BL §8, §11)

**A6.1 Suíte de invasão.** Executar toda a matriz da A0.3 por chamadas diretas: cada rota × cada estado; usuário A tentando ler recurso de B pela API (403/404 sem revelar conteúdo) e direto no PostgreSQL com RLS; RLS sem contexto não lê nada.

**A6.2 Migrations do zero e sobre o existente** 👤🧪. Pedir ao humano o roteiro (com backup antes): banco limpo aplica `0001` em diante sem erro; banco atual aplica só as novas. **Também (DEC-024 item 6):** testar o app em modo produção (`NORTH_ENV=production`) ponta a ponta — cadastro sem sessão até confirmar o e-mail, adaptador de teste do 18+ recusado, Google desligado — sem Docker se possível (servidor em porta própria); se exigir Docker, pedir o comando ao humano.

**A6.3 Checklist da definição de pronto.** Preencher em `PROGRESSO.md` os 13 itens de BL §11, cada um com a evidência ou com o motivo de estar pendente (ex.: método 18+ aguardando jurídico, Gate F0/FL, produção na F17).

🛑 **Gate final** — o humano aprova o módulo de acesso. Implantação em produção continua fora do escopo.
