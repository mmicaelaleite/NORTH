# Mapa de rotas e de acesso da North

> Tarefas A0.2 (mapa) e A0.3 (matriz de testes) do plano `northacesso`. Levantado em 07/12/2026 sobre o commit `3456038` (código igual ao `aa2b1e9`).
> Fonte das rotas: `src/routes/` e `src/routeTree.gen.ts` (gerado). Sondagens feitas contra o `north-app` do Docker, sem sessão e sem chamar a IA.
> **Proposta para o 🛑 Gate A0.** Nada aqui foi aplicado ao código ainda: a aplicação é a A1 (bloquear visitante) e a A2.4 (guarda central).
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
| `/auth` | `src/routes/auth.tsx` | Entrar, criar conta, pedir nova senha, criar a nova senha (`?modo=nova-senha&token=…`), botão Google quando ligado. Com sessão aberta, manda para `/`. | Só o que a pessoa digita, enviado ao Better Auth. Hoje o nome da conta é o prefixo do e-mail (A2.1 corrige). | Não. | **pública** | É a porta de entrada. Vai receber a verificação 18+ antes do cadastro e as telas de estado (A3.7). |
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
| `GET /api/voice-config` | `src/routes/api/voice-config.ts` | **200** para qualquer um: `{"opening": "<frase de abertura da voz>"}`, tirada do módulo de persona de voz. | Não. | Não. | **privada** (recomendação) | Ver a seção "Decisão da voz" abaixo. |
| `GET /api/auth-options` | `src/routes/api/auth-options.ts` | **200** `{"google": false}` (hoje sem Google). | Não. | Não. | **pública** | A tela de login precisa saber, antes de existir sessão, quais formas de entrar estão ligadas. Não expõe segredo. A partir da A2.8, só diz `true` quando o Google estiver liberado **e** sob o 18+. |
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
| `POST change-email` | Troca de e-mail. | **desligado** | Não configurado em `auth.ts` → o Better Auth recusa (`changeEmail.enabled` ausente). Manter assim salvo decisão. |
| `POST delete-user`, `GET delete-user/callback` | Apagar a conta. | **desligado** | Não configurado em `auth.ts` → o Better Auth recusa (`deleteUser.enabled` ausente; sem sessão: 401). **Precisa continuar desligado**: apagaria `"user"` e, em cascata, toda a memória, contra a AGENTE regra 13. O pedido de exclusão é `POST /api/account/deletion` (A5.4 → orquestrador F2.5). |
| `/api/auth/two-factor/*` (ainda não existe) | Segundo fator. | **conta** | Entra na A4.1 (plugin do próprio `better-auth`). |

## Rotas previstas no plano (ainda não existem)

| Rota | Tarefa | Classe proposta | Observação |
|---|---|---|---|
| `POST /api/age-verification/challenge` | A3.3 | **pública** com limite de tentativas | Existe antes da conta. Não recebe nem guarda documento (regra 8). |
| `POST /api/age-verification/complete` | A3.3 | **pública** com limite de tentativas | Devolve o ticket opaco de uso único (A3.4). |
| `GET /api/age-verification/status` | A3.3 | **pública**, mas só do próprio processo | Só com o identificador do próprio desafio; nunca lista outros. |
| `GET /api/account/me` | A2.9 | **conta** | Precisa responder mesmo sem 18+ ou com conta suspensa, para a tela mostrar o estado certo. Só dados da própria conta. |
| `POST /api/account/deletion` | A5.4 | **conta** | Pedir exclusão não pode depender de estar com o 18+ em dia (direito do titular). |
| `/api/admin/users/*` | A4.2 | **administrativa** | Nunca lê mensagens, memórias ou conversas. |
| fila de revisão 18+ (rota a definir) | A3.8, A4.3 | **administrativa** (operador autorizado) | Papel exato (`admin` ou `support`) decidido na A4.3. |
| `/admin` (página) | A4.5 | **administrativa** | Só aparece para admin com MFA; fora do `sitemap.xml`. |
| rotas do `northdb` (conversas, exportação, preferências…) | F1.7, F2.x | **privada** por padrão | Toda rota nova que ler ou gravar dado de usuário entra aqui como privada e passa pela guarda central. |

## Decisão da voz: `/api/voice-config`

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
