# Progresso — atualizado pelo agente `northacesso`

> Atualize ao fim de CADA tarefa: marque `[x]`, preencha **Evidência** (comandos de teste + resultado real) e **Commit** (hash curto + arquivos alterados).
> Nunca marque `[x]` sem o teste da tarefa passando. Falhas e pulos ficam registrados aqui, não escondidos.
> Arquivos compartilhados com o `northdb` que você alterar: liste na tarefa (AGENTE §3.2).

## Pedidos ao humano

- (07/12) Antes da A0.1: rodar o roteiro Docker do Gate F0 do `northdb` (DEC-018) e fechar o Word para mover o `.docx` da raiz para `material-de-apoio/`.

## Decisões já tomadas antes do início (07/12/2026)

DEC-015 (`NORTH_ENV`), DEC-016 (contas antigas descartadas; contas só com ticket), DEC-017 (`pending_email` vem do Better Auth), DEC-018 (Gate F0 antes; Word fora do git). A2.0 continua aberta.

## A0 — Linha de base e mapa de acesso
- [ ] **A0.1** Linha de base
- [ ] **A0.2** Mapa de rotas
- [ ] **A0.3** Matriz de testes de acesso
- [ ] 🛑 **Gate A0** — aprovado pelo humano em: —

## A1 — Fechar o acesso anônimo à IA
- [ ] **A1.1** Testes primeiro
- [ ] **A1.2** `/api/chat` exige sessão
- [ ] **A1.3** `/api/history` privado
- [ ] **A1.4** Página pública separada da conversa
- [ ] **A1.5** Voz conforme o Gate A0
- [ ] **A1.6** Inverter o e2e 🧪
- [ ] 🛑 **Gate A1** (+ opções da A3.0 entregues) — aprovado pelo humano em: —

## A2 — Conta, papéis e guarda central
- [ ] 🛑 **A2.0** Quem faz a `north_profiles` (F1.1) — decidido pelo humano em: —
- [ ] **A2.1** Nome de exibição
- [ ] **A2.2** Estado da conta
- [ ] **A2.3** Papéis (RBAC)
- [ ] **A2.4** Guarda central de acesso
- [ ] **A2.5** Política de sessão
- [ ] **A2.6** E-mail confirmado em produção 🧪
- [ ] **A2.7** Recuperação de senha e limite de tentativas
- [ ] **A2.8** Google desligado até o 18+ cobrir OAuth
- [ ] **A2.9** `GET /api/account/me`
- [ ] 🛑 **Gate A2** — aprovado pelo humano em: —

## A3 — Motor de verificação 18+
- [ ] 🛑 **A3.0** Método de aferição — decidido pelo humano em: —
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
