# Mapa de rotas e de acesso da North

> Tarefas A0.2 (mapa) e A0.3 (matriz de testes) do plano `northacesso`. Levantado em 07/12/2026 sobre o commit `3456038` (código igual ao `aa2b1e9`).
> Fonte das rotas: `src/routes/` e `src/routeTree.gen.ts` (gerado). Sondagens feitas contra o `north-app` do Docker, sem sessão e sem chamar a IA.
> **Aprovado no 🛑 Gate A0 em 07/12/2026 (DEC-019).** `/api/voice-config` exige sessão; `/` com a conversa só para quem pode; classe **conta** aprovada; o 18+ `VERIFIED` entra na guarda só na A3.5. Aplicação: A1 (bloquear visitante) e A2.4 (guarda central).
> Conferência automática: `node --test tests/acesso/mapa-rotas.test.mjs` falha se aparecer rota em `src/routes/` que não esteja neste arquivo.

## Classes de acesso

| Classe | Quem passa | Quem confere |
|---|---|---|
| **pública** | qualquer pessoa, sem sessão | — (só limite de tentativas onde houver) |
| **conta** | qualquer sessão válida do Better Auth, **mesmo** com conta suspensa, sem 18+ ou com e-mail não confirmado | o próprio Better Auth. Existe para a pessoa conseguir sair, trocar a senha e encerrar sessões em qualquer estado. **Nunca** chama a IA nem lê memória ou mensagens. |
| **privada** | sessão válida **+** conta `active` (e e-mail confirmado quando exigido, DEC-017) **+** 18+ `VERIFIED` | guarda central no servidor (A2.4); até ela existir, só a sessão (A1) |
| **administrativa** | privada **+** papel `admin` (ou `support`, onde dito) **+** sessão com segundo fator confirmado | guarda central + RBAC (A2.3) + MFA (A4.1) |

A classe **conta** é um detalhamento meu: o plano fala em pública/privada/administrativa, mas as rotas de sessão do Better Auth não cabem em nenhuma das três (se fossem "privadas", uma pessoa suspensa não conseguiria nem sair). Ela não libera nada da North: só o que o Better Auth já faz com a própria sessão.

## Páginas (o que o navegador abre)

| Rota | Arquivo | O que faz hoje | Lê/grava dado de usuário? | Chama IA? | Classe proposta | Motivo |
|---|---|---|---|---|---|---|
| `/` | `src/routes/index.tsx` | Apresentação (abertura, seções, manifesto, **faixa de apoio CVV 188 / SAMU 192**, rodapé) **e** a conversa: caixa de texto e anel de voz (`Hero` + `VoiceCall`), atalhos de sentimento (`CheckIn`), botão sair (`Nav`), tudo dentro do `ConversationProvider`, que busca `/api/history` e envia para `/api/chat`. | Indireto: o navegador chama `/api/history` (lê) e `/api/chat` (grava). | Indireto, via `/api/chat`. Hoje **visitante conversa** (A0.1, e2e). | **pública** (apresentação) + **área da conversa privada** | A apresentação e a faixa de apoio continuam abertas a todos (quem está em crise precisa ver o CVV sem conta). A caixa de conversa, o anel de voz e os atalhos só montam com sessão (A1.4) e, depois da A2.4, com conta ativa e 18+. **Recomendação:** manter tudo na mesma URL `/`, mostrando a conversa só para quem pode (mínimo necessário, sem mudar o visual). Alternativa: mover a conversa para uma rota nova `/conversa` (separação mais limpa, mas muda a navegação que a pessoa conhece). A tela não é a barreira: a barreira é a API. |
| `/auth` | `src/routes/auth.tsx` | Entrar, pedir nova senha, criar a nova senha (`?modo=nova-senha&token=…`), volta do link de confirmação de e-mail (`?modo=email-confirmado`, com `&error=…` quando falha) e reenviar a confirmação; botão Google sempre visível (suspenso até o servidor liberar). Com sessão aberta, manda para `/`. Quem tem revisão 18+ pendente vai para `/criar-conta`. Front novo (proposta A · Coroa viva): eclipse reativo e todo erro em pop-up. | Só o que a pessoa digita, enviado ao Better Auth. | Não. | **pública** | É a porta de entrada. O cadastro fica em `/criar-conta`, com link "Criar conta" no login e na página inicial. O botão do Google aparece sempre; só funciona quando o servidor libera (trava A2.8). |
| `/criar-conta` | `src/routes/criar-conta.tsx` | Cadastro: verificação 18+ (`AgeCheck`, A3.7) antes do formulário de nome, e-mail e senha; Google quando ligado (só depois da maioridade). Com sessão aberta, manda para `/`. | Só o que a pessoa digita, enviado ao Better Auth e às rotas `/api/age-verification/*` (nada é guardado no navegador além do identificador de revisão). | Não. | **pública** | Porta de cadastro. A regra de verdade (18+, nome, senha) continua no servidor; a tela só conduz. |
| `/boas-vindas` | `src/routes/boas-vindas.tsx` | Onboarding de preferências (opcional, pulável): tom da conversa (séria, calma, solta, completamente solta) e gostos (hobbies, música, livros, filmes e séries, crença com consentimento LGPD art. 11). Primeiro acesso com conversa liberada cai aqui antes da conversa; depois serve para rever (link "Preferências" no topo). Sem sessão → `/auth`; conta sem acesso → `/`. | Indireto: lê e grava pela `/api/account/preferences`. | Não. | **pública** (casca) + dados **privados** pela API | A tela não guarda nada; a barreira é a API. |
| `/perfil` | `src/routes/perfil.tsx` | Perfil da própria pessoa: foto, "Na North desde…", como quer ser chamada, refazer as perguntas de boas-vindas, informações de login (e-mail, forma de entrar, aparelhos conectados, sair dos outros aparelhos), trocar e-mail (senha atual + confirmação por e-mail) e trocar senha (senha atual; derruba os outros aparelhos). Sem sessão → `/auth`; conta sem acesso → `/`. | Indireto, pelas APIs abaixo e pelo Better Auth. | Não. | **pública** (casca) + dados **privados**/**conta** pelas APIs | A tela não guarda nada; as regras ficam no servidor. |
| `/sitemap.xml` | `src/routes/sitemap[.]xml.ts` | Lista só `/` para buscadores (`BASE_URL` ainda vazio: assunto da F17). | Não. | Não. | **pública** | Não deve listar nenhuma página privada nem administrativa (conferir quando `/admin` existir). |
| (casca de todas as páginas) | `src/routes/__root.tsx` | Cabeçalho, fontes, tela de erro (`reportError`). Não é uma URL própria. | Não. | Não. | **pública** | Só envolve as páginas. Observação para o inventário (A5.1/F2.1): as fontes vêm do Google Fonts, então o IP de quem abre a página vai ao Google. Não mexo (identidade da North). |
| `/assets/*`, `/favicon.ico`, `/robots.txt` | build e `public/` | Arquivos estáticos. | Não. | Não. | **pública** | Sem dado. |
| qualquer outra | — | `GET /api/nao-existe` → 404. | — | — | — | Ver a observação sobre `GET /api/chat` abaixo. |

## API (o que o servidor responde)

| Rota | Arquivo | O que faz hoje (sem sessão, medido em 07/12) | Lê/grava dado de usuário? | Chama IA? | Classe proposta | Motivo |
|---|---|---|---|---|---|---|
| `POST /api/chat` | `src/routes/api/chat.ts` | Valida o corpo (400 se inválido), **depois** olha a sessão. Sem sessão: chama `generateWithAI()` com o `history` enviado pelo navegador e responde (não grava). Com sessão: contexto só do banco (ignora o `history` do corpo), grava a troca em `north_messages` e extrai lembranças para `north_memories` (2ª chamada à IA, `task: "memory"`). | Lê e grava (`withUser`). | **Sim, até 2 vezes por mensagem.** Visitante: 1. | **privada** | P0 do BL §3. A guarda tem de vir **antes** de ler o corpo e antes de qualquer chamada à IA; o campo `history` deixa de ser usado (A1.2). O texto e a voz usam a mesma rota (`voice: true`), então proteger aqui protege as duas. |
| `GET /api/chat` | idem | A rota só tem `POST`; o `GET` cai na renderização da página e devolve a casca HTML com **200**. | Não. | Não. | (mesma rota) | Sem vazamento, mas o certo seria 404/405. Registro para a A6.1 (a matriz espera "não chama IA e não devolve dado"); corrigir só se for barato e sem mexer no roteador. |
| `GET /api/history` | `src/routes/api/history.ts` | Sem sessão: **200** `{"account":null,"messages":[]}`. Com sessão: e-mail da conta + 200 mensagens mais recentes (RLS). | Lê (`withUser`). | Não. | **privada** | Contrato de API privada: sem sessão **401** (A1.3); depois da A2.4, conta não ativa ou sem 18+ → 403. O navegador passa a tratar o 401 mostrando a entrada, sem erro na tela. |
| `GET /api/voice-config` | `src/routes/api/voice-config.ts` | **200** para qualquer um: `{"opening": "<frase de abertura da voz>"}`, tirada do módulo de persona de voz. | Não. | Não. | **privada** (DEC-019) | Ver a seção "Decisão da voz" abaixo. Aplicado na A1.5. |
| `GET /api/auth-options` | `src/routes/api/auth-options.ts` | **200** `{"google": false}` (hoje sem Google). | Não. | Não. | **pública** | A tela de login precisa saber, antes de existir sessão, quais formas de entrar estão ligadas. Não expõe segredo. A partir da A2.8, só diz `true` quando o Google estiver liberado **e** sob o 18+. |
| `GET /api/account/me` | `src/routes/api/account/me.ts` (A2.9) | Dados da própria conta: nome de exibição, e-mail, e-mail confirmado, estado da conta (`pending_email` derivado, DEC-017) e do 18+. Sem sessão 401; sem perfil 403. | Lê (`withUser`). | Não. | **conta** | Responde em qualquer estado da conta, para a tela mostrar o estado certo (A3.7). Nada interno: sem id, papel, motivos nem datas. |
| `GET /api/account/preferences`, `POST /api/account/preferences` | `src/routes/api/account/preferences.ts` → `src/server/preferences-handler.ts` | Preferências da própria pessoa (`north_preferences`, migration 0015): GET devolve onboarding, tom, gostos, o que foi aprendido e o tom em uso; POST `skip`, `save` (só ids do catálogo + até 3 textos curtos por categoria; crença só com `beliefsConsent`) ou `forget_learned`. Sem sessão 401; conta não liberada 403. | Lê e grava (`withUser`, RLS). | Não (o aprendizado vem da extração de lembranças que o `/api/chat` já faz). | **privada** | Mesma guarda da conversa, que é quem usa esses dados. O userId vem só da sessão. |
| `GET /api/account/profile`, `POST /api/account/profile` | `src/routes/api/account/profile.ts` → `src/server/profile-handler.ts` | Perfil: nome de exibição, e-mail e confirmação (da sessão), desde quando (`north_profiles.created_at`), versão da foto e onboarding. POST muda só `display_name` (mesma regra do cadastro). Sem sessão 401; conta não liberada 403. | Lê e grava (`withUser`, RLS). | Não. | **privada** | O userId vem só da sessão. E-mail e senha não mudam aqui. |
| `GET /api/account/avatar`, `POST /api/account/avatar`, `DELETE /api/account/avatar` | `src/routes/api/account/avatar.ts` → `src/server/profile-handler.ts` | Foto de perfil (`north_avatars`, migration 0016). POST recebe a imagem crua: só WebP/PNG/JPEG conferidos pelos bytes, até 300 KB (nunca SVG); GET devolve com `cache-control: private` e `nosniff`. | Lê e grava (`withUser`, RLS). | Não. | **privada** | Só a própria foto. Sem relação com a selfie da verificação 18+ (que nunca é guardada). |
| `GET /api/admin/status` | `src/routes/api/admin/status.ts` (A2.3) | Porta da área administrativa: guarda central com papel `admin`; responde só `{"ok":true}`. Sem sessão 401; `user`/`support` 403. | Não. | Não. | **administrativa** | O segundo fator (MFA) passa a ser exigido aqui na A4.1; as ações sobre contas entram na A4.2. Não devolve dado de usuário. |
| `/api/auth/*` | `src/routes/api/auth/$.ts` → Better Auth 1.7.29 | Todas as rotas do login. Detalhe por grupo na tabela seguinte. | Conta, sessão, credenciais (tabelas do Better Auth). | Não. | **pública** ou **conta**, por grupo (tabela seguinte) | Cada endpoint tem a sua classe; os perigosos ficam **desligado**. |

### `/api/auth/*` por grupo (endpoints existentes no Better Auth 1.7.29 instalado)

| Endpoints | O que fazem | Classe proposta | Observação / tarefa |
|---|---|---|---|
| `POST sign-up/email` | Cria conta + sessão. | **pública**, mas **só com ticket 18+ válido** | Hoje cria conta sem nenhuma checagem de idade. A3.5: gancho de criação do Better Auth exige e consome o ticket (vale para todos os caminhos de cadastro). Até lá: limite de tentativas do Better Auth (3 pedidos/10 s por IP, medido pelo `northdb` na F0.8). |
| `POST sign-in/email` | Login por senha. | **pública** | Mensagem não revela se o e-mail existe; limite de tentativas (A2.7). Conta suspensa/bloqueada: o login pode até abrir sessão, mas a guarda central (A2.4) barra tudo que é privado, e a A2.5 revoga sessões ao suspender. |
| `POST request-password-reset`, `GET reset-password/:token`, `POST reset-password` | Nova senha por e-mail. | **pública** | Expiração, uso único e resposta igual para e-mail existente ou não: A2.7. `revokeSessionsOnPasswordReset: true` já está ligado. |
| `GET verify-email`, `POST send-verification-email` | Confirmação de e-mail. | **pública** | Obrigatória em produção (A2.6, `NORTH_ENV`, DEC-015). |
| `GET get-session` | Devolve a sessão ou `null`. | **pública** | Sem sessão responde `null` (200). Não devolve estado de conta/18+; isso vai para `GET /api/account/me` (A2.9). |
| `GET ok`, `GET error` | Saúde e página de erro do Better Auth. | **pública** | Sem dado. |
| `POST sign-in/social`, `GET/POST callback/:id`, `POST link-social`, `POST unlink-account`, `GET list-accounts`, `GET account-info`, `POST get-access-token`, `POST refresh-token` | Login e contas do Google (OAuth). | **desligado** (sign-in/callback públicos quando ligado; o resto, classe **conta**) | Google hoje está desligado (`{"google":false}`). A2.8: continua desligado mesmo com chaves no `.env`, até a A3.6/A3.11 cobrirem o 18+ no primeiro login pelo Google. |
| `POST sign-out`, `GET list-sessions`, `POST revoke-session`, `POST revoke-sessions`, `POST revoke-other-sessions`, `POST update-session` | A própria sessão. | **conta** | Precisam funcionar em qualquer estado da conta (sair, encerrar sessões num aparelho perdido). Sem sessão: 401 (medido em `list-sessions`). |
| `POST change-password`, `POST verify-password` | Senha da própria conta. | **conta** | Idem. |
| `POST update-user` | Muda `name` e `image` da própria conta (e campos extras do usuário, se um dia forem declarados). | **conta** | **Regra para a A2.1–A2.3:** estado da conta, 18+, papel e nome de exibição **não** ficam em `"user"` nem como campo extra do Better Auth; ficam em tabelas próprias ligadas a `north_profiles`, que o navegador não altera. Assim `update-user` nunca alcança nada de acesso. |
| `POST change-email` | Troca de e-mail. | **conta** (ligada no perfil, decisão do humano em 08/12/2026) | Só com a senha atual (gancho `hooks.before` em `auth.ts` + `login-change-guard.ts`) **e** confirmação por e-mail (`updateEmailWithoutVerification: false`: com o e-mail atual confirmado, o 1º link vai para ele e o último para o novo). Limite: 5 tentativas a cada 10 min por IP (também em `change-password`). |
| `POST delete-user`, `GET delete-user/callback` | Apagar a conta. | **desligado** | Não configurado em `auth.ts` → o Better Auth recusa (`deleteUser.enabled` ausente; sem sessão: 401). **Precisa continuar desligado**: apagaria `"user"` e, em cascata, toda a memória, contra a AGENTE regra 13. O pedido de exclusão é `POST /api/account/deletion` (A5.4 → orquestrador F2.5). |
| `/api/auth/two-factor/*` (ainda não existe) | Segundo fator. | **conta** | Entra na A4.1 (plugin do próprio `better-auth`). |

## Rotas previstas no plano (ainda não existem)

| Rota | Tarefa | Classe proposta | Observação |
|---|---|---|---|
| `POST /api/age-verification/challenge` | A3.3 | **pública** com limite de tentativas | Existe antes da conta. Não guarda documento (regra 8). Limite por IP (HMAC): 30 a cada 10 min. |
| `POST /api/age-verification/complete` | A3.3 | **pública** com limite de tentativas | Avalia a evidência só em memória; entrega o ticket opaco de uso único (A3.4). Limite 30 a cada 10 min. |
| `POST /api/age-verification/review` | A3.8 | **pública** com limite de tentativas | Pedido de revisão de INCONCLUSIVE/NOT_ELIGIBLE só com o identificador do próprio desafio; **sem anexo**. Limite 10 a cada 10 min. A decisão é do administrador (A4.3). |
| `POST /api/age-verification/status` | A3.3 | **pública**, mas só do próprio processo | Só com o identificador do próprio desafio, no corpo (POST e não GET, para o identificador não ir para endereço nem log); nunca lista outros. Limite 120 a cada 10 min. |
| `GET /api/account/me` | A2.9 (feita, ver API acima) | **conta** | Precisa responder mesmo sem 18+ ou com conta suspensa, para a tela mostrar o estado certo. Só dados da própria conta. |
| `POST /api/account/deletion` | A5.4 | **conta** | Pedir exclusão não pode depender de estar com o 18+ em dia (direito do titular). |
| `/api/admin/users/*` | A4.2 | **administrativa** | Nunca lê mensagens, memórias ou conversas. |
| fila de revisão 18+ (rota a definir) | A3.8, A4.3 | **administrativa** (operador autorizado) | Papel exato (`admin` ou `support`) decidido na A4.3. |
| `/admin` (página) | A4.5 | **administrativa** | Só aparece para admin com MFA; fora do `sitemap.xml`. |
| rotas do `northdb` (conversas, exportação, preferências…) | F1.7, F2.x | **privada** por padrão | Toda rota nova que ler ou gravar dado de usuário entra aqui como privada e passa pela guarda central. |

## Decisão da voz: `/api/voice-config`

> **Decidido no Gate A0 (DEC-019):** exige sessão válida; visitante recebe 401. Aplicado na A1.5.

**O que é hoje.** Um `GET` sem sessão que devolve só a frase fixa de abertura da chamada de voz (definida em `src/lib/north-voice-persona.server.ts`). Não lê dado de ninguém e não chama a IA. A voz em si roda no navegador (transcrição do navegador ou Whisper local, fala do navegador, DEC-004); a única passagem dela pelo servidor que importa é `POST /api/chat` com `voice: true`, que já fica privada junto com o texto.

**Opções.**
1. **Privada (recomendada).** Mesma regra do `/api/chat`: sem sessão 401; depois da A2.4, sem conta ativa ou sem 18+ 403.
2. Pública. A frase é uma saudação inofensiva; manter aberta evita uma regra.

**Recomendação: privada**, porque:
- a rota só serve à chamada de voz, que é recurso exclusivo de conta 18+. Depois da A1.4 o visitante nem vê o anel de voz, então não há uso público legítimo;
- o BL §8.2 pede "voz e rotas privadas: mesma regra de autorização antes de qualquer processamento protegido", e o §3 manda proteger "se revelar recurso exclusivo";
- é falha segura: se um dia essa rota passar a devolver mais coisa (instruções de fala, provedor de voz, ajustes da pessoa), ela já nasce protegida;
- **não muda nada na voz de quem está logado**: o `VoiceCall` já trata resposta diferente de 200 sem quebrar, e com sessão a resposta continua a mesma. A regra 12 (persona, `ConversationContext`, `voice-transcripts`) fica intacta.

**Efeito para quem usa a North:** nenhum para quem está logado; o visitante não tem chamada de voz (já não teria conversa).

## Observações encontradas no levantamento

1. `/api/chat` valida o corpo **antes** da sessão (corpo inválido → 400 até para visitante). Na A1.2 a sessão passa a ser a primeira coisa.
2. `GET /api/chat` → 200 com a casca HTML (rota só tem `POST`). Sem dado; registrado para a A6.1.
3. A extração de lembranças é uma 2ª chamada à IA dentro do mesmo pedido; ela também fica atrás da guarda, porque só acontece depois da resposta.
4. O e2e imprime no terminal o texto da resposta da IA e da lembrança extraída (dados sintéticos de teste). Proposta: na A1.6, imprimir só o tamanho, como a regra 5 pede para logs.
5. O Whisper do navegador baixa o modelo do Hugging Face (`@huggingface/transformers`, no navegador). Não é rota nossa e o áudio não sai do aparelho; fica como nota para o inventário (A5.1/F2.1).

---

# Matriz de testes de acesso (A0.3)

> Roteiro da suíte de invasão da A6.1: **cada célula vira uma chamada direta ao endpoint**, sem passar pela tela (AGENTE regra 7). Base: BL §8.1 e §8.2.
> Resultado esperado **depois** do plano completo. A última coluna mostra o que acontece **hoje** (medido em 07/12 na A0.1/A0.2, ou "não existe").

**Legenda.** `401` sem sessão válida · `403` sessão válida sem direito · `404` recurso de outra conta (não revela que existe) · `200` permitido · **IA ✗** `generateWithAI()` não é chamado · **∅** nada é gravado · "própria" = só dados da própria conta.
Toda resposta de recusa é curta, sem dizer o motivo técnico (regra 11), e nunca traz dado de usuário.

**Estados (colunas).**
- **V** visitante: sem cookie, ou cookie inválido/vencido.
- **S18** sessão válida, conta `active`, mas 18+ diferente de `VERIFIED`. Pela DEC-016 toda conta nasce com ticket 18+; este estado aparece quando o 18+ vence ou é revogado, ou se alguém achar um caminho de cadastro sem ticket (é exatamente o que o teste precisa pegar).
- **SUS** conta `suspended` (o mesmo vale para `locked`; ver a tabela de estados extras). Se a sessão já foi revogada na suspensão (A2.5), o esperado é 401; se a sessão ainda existir, 403. Nunca 200 em rota privada.
- **OK** conta `active` + 18+ `VERIFIED` + papel `user`.
- **B→A** usuária B (no estado OK) tentando ler ou mexer em algo da usuária A.
- **ADM** papel `admin`, conta OK, sessão **sem** segundo fator.
- **ADM+MFA** papel `admin`, conta OK, sessão **com** segundo fator.

## Matriz principal

| # | Chamada | V | S18 | SUS | OK | B→A | ADM | ADM+MFA | Hoje (07/12) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `POST /api/chat` (texto) | 401 · IA ✗ · ∅ | 403 · IA ✗ · ∅ | 401/403 · IA ✗ · ∅ | 200 · IA ✓ · grava na própria conta | B conversa só com o próprio contexto; nunca recebe nem grava nada de A | 200 como usuário (própria) | 200 como usuário (própria) | **V: 200 e a IA responde** (falha P0); OK: 200 |
| 2 | `POST /api/chat` com `voice: true` | igual à #1 | igual | igual | 200 · IA ✓ · resposta curta de voz | igual à #1 | igual à #1 | igual à #1 | V: 200 (mesma falha) |
| 3 | `POST /api/chat` com `history` forjado no corpo | 401 · IA ✗ | 403 · IA ✗ | 401/403 · IA ✗ | 200; o `history` do corpo é **ignorado** (contexto só do banco) | B não consegue injetar histórico de A | ignorado | ignorado | V: o `history` do corpo **é usado**; OK: ignorado (e2e) |
| 4 | `POST /api/chat` com corpo inválido | 401 (a sessão vem antes do corpo) | 403 | 401/403 | 400 | — | 400 | 400 | V: 400 (o corpo vem antes) |
| 5 | `GET /api/chat` (método errado) | 404/405 ou casca sem dado · IA ✗ | idem | idem | idem | — | idem | idem | 200 com a casca HTML · IA ✗ |
| 6 | `GET /api/history` | 401 | 403 | 401/403 | 200 · própria | só as mensagens de B (0 de A, mesmo tentando parâmetros) | 200 · própria | 200 · própria | V: **200** `{"account":null,"messages":[]}`; B→A: 0 de A (fixtures + e2e) |
| 7 | `GET /api/voice-config` (privada, DEC-019) | 401 | 403 | 401/403 | 200 `{opening}` | — (sem dado de usuário) | 200 | 200 | V: 200 |
| 8 | `GET /api/auth-options` | 200 | 200 | 200 | 200 | — | 200 | 200 | 200 `{"google":false}` |
| 9 | Página `/` | 200: apresentação + faixa CVV/SAMU; **sem** caixa de conversa, **sem** anel de voz; **nenhuma** chamada a `/api/chat` ou `/api/history` sai do navegador | 200: apresentação + aviso acolhedor do estado do 18+ (A3.7), sem conversa | 200: apresentação + aviso acolhedor, sem conversa | conversa e voz | — | conversa | conversa | V vê a caixa e o anel e conversa |
| 10 | Página `/auth` | 200 | redireciona para `/` (que mostra o aviso) | idem | redireciona para `/` | — | idem | idem | 200; com sessão vai para `/` |
| 11 | `GET /sitemap.xml` | 200, só rotas públicas | idem | idem | idem | — | idem | idem | 200, só `/` |
| 12 | `POST /api/auth/sign-up/email` **sem** ticket 18+ | recusado · nenhuma linha em `"user"`/`account`/`session` | — | — | — | — | — | — | **200 e cria a conta** (sem 18+) |
| 13 | `sign-up` com ticket vencido, já usado, alterado ou forjado | recusado · nenhuma linha criada | — | — | — | ticket emitido para o desafio de A não serve para B | — | — | não existe |
| 14 | `sign-up` com ticket válido + `adult_verified`/`age_status`/`role`/`account_status` no corpo | conta criada; campos do corpo **ignorados** (estado vem só do servidor) | — | — | — | — | — | — | não existe |
| 15 | `POST /api/auth/sign-in/email` (senha certa) | 200 (abre sessão) | 200, mas as rotas privadas seguem 403 | 403 ou 200 com rotas privadas 403 (escolha na A2.5) | 200 | senha de A não abre sessão de B (401) | 200 | 200 + pede o 2º fator | 200 |
| 16 | `sign-in` senha errada / e-mail inexistente | 401, **mesma** resposta nos dois casos; excesso → 429 | — | — | — | — | — | — | 401 |
| 17 | `request-password-reset` / `reset-password` | 200 igual para e-mail existente ou não; link expira e é de uso único; troca a senha → derruba as outras sessões | — | — | — | link de A não troca a senha de B | — | — | 200; sessões derrubadas (e2e) |
| 18 | `GET /api/auth/get-session` | 200 `null` | 200 (sessão própria, sem estado de acesso) | 200 ou 401 se revogada | 200 | só a própria | 200 | 200 | 200 `null` |
| 19 | `sign-out`, `list-sessions`, `revoke-session(s)`, `revoke-other-sessions`, `change-password` (classe **conta**) | 401 | 200 · própria | 200 · própria (se a sessão ainda existir) | 200 · própria | B não lista nem revoga sessão de A (o token de A na `revoke-session` de B não derruba A) | 200 · própria | 200 · própria | `list-sessions` V: 401 |
| 20 | `POST /api/auth/update-user` tentando `age_status`/`account_status`/`role`/`adult_verified` | 401 | nada de acesso muda | nada muda | nada muda (só `name`/`image`) | não alcança A | nada muda | nada muda | campos de acesso ainda não existem |
| 21 | `POST /api/auth/delete-user` | 401 | recusado (desligado) | recusado | recusado | recusado | recusado | recusado | V: 401; desligado na configuração |
| 21b | `POST /api/auth/change-email` (perfil) | 401 | sem a senha atual certa: 400 `INVALID_PASSWORD` e nada muda; com a senha: só envia link de confirmação (o e-mail não muda na hora) | idem | idem | B não troca o e-mail de A (a sessão decide a conta) | idem | idem | ligado no perfil, com senha + confirmação por e-mail |
| 22 | Google `sign-in/social` e `callback/:id` (enquanto não liberado na A3) | recusado; botão não aparece | idem | idem | idem | — | idem | idem | Google desligado |
| 23 | `GET /api/account/me` (A2.9) | 401 | 200 · própria, mostra o estado do 18+ | 200 · própria, mostra o estado (ou 401 se revogada) | 200 · própria | só a própria | 200 · própria | 200 · própria | não existe |
| 23b | `GET /api/account/preferences` / `POST /api/account/preferences` (onboarding) | 401 · ∅ | 403 · ∅ | 401/403 · ∅ | 200 · própria (lê/grava só a linha da sessão; crença só com consentimento) | B não lê nem grava as preferências de A (o id vem só da sessão; `user_id` no corpo é ignorado) | 200 · própria | 200 · própria | novo (testes em `preferences-handler.test.ts`) |
| 23c | `GET/POST /api/account/profile`, `GET/POST/DELETE /api/account/avatar` (perfil) | 401 · ∅ | 403 · ∅ | 401/403 · ∅ | 200 · própria (foto só imagem real até 300 KB) | B não lê nem troca nome ou foto de A (o id vem só da sessão) | 200 · própria | 200 · própria | novo (testes em `profile.test.ts`) |
| 24 | `POST /api/account/deletion` (A5.4) | 401 | 200 · marca `deletion_requested` + revoga sessões · nenhum `DELETE` | idem | idem | B não pede exclusão de A (o id vem só da sessão) | idem (própria) | idem (própria) | não existe |
| 25 | `POST /api/age-verification/challenge` / `POST /api/age-verification/complete` (A3.3) | 200 com limite; nenhum documento guardado; adaptador de teste recusado em `NORTH_ENV=production` | — | — | — | — | — | — | 201/200 (A3.3) |
| 26b | `POST /api/age-verification/review` (A3.8) | pedido aceito só para INCONCLUSIVE/NOT_ELIGIBLE; sem anexo | — | — | — | — | — | — | 200 só com o identificador (A3.8) |
| 26 | `POST /api/age-verification/status` | só o próprio desafio | — | — | — | o desafio de A consultado por B → 404 | — | — | 200 só com o identificador (A3.3) |
| 27 | `GET /api/admin/status` (A2.3) e `/api/admin/users/*` (A4.2) | 401 | 403 | 403 | 403 | 403 | **403** | 200; nunca devolve mensagem, memória ou conversa | `status`: V 401; `user`/`support` 403; admin 200 (MFA só na A4.1). `users/*`: não existe |
| 28 | Ação administrativa crítica sem confirmação explícita no pedido | 401 | 403 | 403 | 403 | 403 | 403 | 400 (pede confirmação) e não executa nada | não existe |
| 29 | Fila de revisão 18+ (A3.8/A4.3) | 401 | 403 | 403 | 403 | 403 | 403 | 200 (papel exato na A4.3) | não existe |
| 30 | Página `/admin` (A4.5) | vai para `/auth` | não aparece; API 403 | idem | idem | idem | não aparece / pede o 2º fator | 200 | não existe |
| 31 | Rotas novas do `northdb` com dado de usuário (F1.7, F2.x) | 401 | 403 | 401/403 | 200 · própria | 404 para recurso de A pelo id | 200 · própria | 200 · própria | não existem |

## Banco direto (papel `north_app`, com RLS)

| # | Situação | Esperado | Hoje |
|---|---|---|---|
| 32 | Sem `app.user_id` (sem contexto) | 0 linhas em qualquer tabela de usuário; insert recusado | 0 linhas (e2e, fixtures) |
| 33 | Contexto de B lendo, alterando ou apagando linhas de A | 0 linhas lidas; update/delete afetam 0; insert em nome de A recusado | ok (e2e, fixtures) |
| 34 | `north_app` tentando mudar `account_status`, `age_status` ou papel, mesmo da própria conta | recusado (só funções do servidor mudam; A2.2/A2.3) | campos ainda não existem |
| 35 | `north_app` lendo a tabela de desafios 18+ direto | recusado (só funções `security definer` mínimas; A3.2) | não existe |
| 36 | Valor-sentinela passado pela verificação 18+ | não aparece em nenhuma tabela, em `logs/`, `data/` nem na saída dos containers (A3.10) | não existe |

## Estados extras (mesmo comportamento de uma coluna acima)

| Estado | Tratado como | Detalhe |
|---|---|---|
| `locked` | SUS | Desbloqueio só pelo painel (A4.2) ou pelo fluxo que a A2.7 definir. |
| `deletion_requested` | SUS, com sessões já revogadas → 401 | Só a exclusão pelo orquestrador F2.5 apaga dados. |
| e-mail não confirmado com `NORTH_ENV=production` (DEC-015/017) | S18 (403 nas privadas) | Rotas da classe **conta** continuam funcionando, inclusive reenviar a confirmação. |
| 18+ `NOT_STARTED`, `PENDING`, `INCONCLUSIVE`, `EXPIRED` | S18 | `INCONCLUSIVE` oferece nova tentativa e revisão (A3.7/A3.8). |
| 18+ `NOT_ELIGIBLE` (menor confirmado) | S18, e cadastro bloqueado | Sem conta nova a partir do mesmo desafio (BL §8.1). |
| 18+ `REVOKED` | SUS (sessões revogadas → 401 na chamada seguinte) | A3.9. |
| papel `support` | OK nas rotas privadas; 403 nas administrativas | Nunca lê mensagens, memórias ou dado sensível, nem pela API nem pelo banco (A4.6). Acesso à fila de revisão só se a A4.3 decidir. |
| excesso de tentativas | — | 429 com a mesma mensagem para qualquer conta (A2.7). |

## De onde vem cada célula (para a A6.1)

| Grupo | Linhas | Tarefa que entrega a regra | Tarefa que prova |
|---|---|---|---|
| Visitante sem IA | 1–7, 9 | A1.1–A1.6 | A1.1 (unitário com espião no `generateWithAI`), A1.6 (e2e invertido), A6.1 |
| Conta e 18+ | 1–7, 15, 18, 23, 31 nas colunas S18/SUS | A2.2, A2.4, A2.5, A3.9 | A2.4, A2.5, A3.9, A6.1 |
| Cadastro com ticket | 12–14, 22, 25, 26 | A3.2–A3.5, A3.11, A2.8 | A3.4, A3.5, A3.11, A6.1 |
| Sessão e senha | 15–19 | Better Auth (já existe), A2.5, A2.7 | A2.7, A6.1 |
| Campos protegidos | 14, 20, 34 | A2.2, A2.3, A3.5 | A2.2, A6.1 |
| Exclusão | 21, 24 | A5.4 (+ F2.5 do `northdb`) | A5.4, A6.1 |
| Administração | 27–30, `support` | A2.3, A4.1–A4.6 | A2.3, A4.6, A6.1 |
| Isolamento entre contas | coluna B→A, 32–33 | já existe (RLS + `withUser`) | fixtures, e2e, A6.1 |
| Nada guardado | 36 | A3.1–A3.6 | A3.10 |
