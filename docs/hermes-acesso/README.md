# Novo agente do Hermes: `northacesso` — acesso 18+, contas e segurança

Esta pasta é o pacote para o Hermes executar o backlog de 06/12/2026 (`material-de-apoio/NORTH_Backlog_Completo_Pendencias.docx`, fora do git) como um **agente novo**, separado do `northdb` (banco de memória).

| Arquivo | Para quê |
|---|---|
| `AGENTE.md` | A "alma" do agente: quem ele é, as regras invioláveis, como convive com o `northdb` e como reporta |
| `PLANO.md` | O projeto: 7 fases (A0–A6), 44 tarefas, critérios de aceite e 9 paradas 🛑 |
| `RASTREABILIDADE.md` | Cada item do backlog ligado à tarefa que o implementa (ou ao motivo de não estar aqui) |
| `PROGRESSO.md` | Checklist que o agente atualiza com a prova de cada tarefa |
| `fontes/BACKLOG.md` | Texto integral do Word do backlog |

As decisões continuam num lugar só: `docs/hermes-banco/DECISOES.md`.

---

## Passo a passo (só depois da sua autorização)

### 1. Ambiente no ar

O Docker Desktop aberto, o Hermes (`hermes`) rodando e a North no Docker (`npm.cmd run docker:up` em `C:\Users\paulo\Documents\North-projeto`). O Hermes enxerga o projeto em `/workspace/north`.

### 2. Criar o perfil `northacesso` (uma vez só, no cmd ou no PowerShell)

```
docker exec -u hermes hermes hermes profile create northacesso --clone-from northdb --description "Acesso 18+, contas, papéis e segurança da North (docs/hermes-acesso)."
```

### 3. Dar a alma ao agente (repita sempre que o `AGENTE.md` mudar)

```
docker exec -u hermes hermes cp /workspace/north/docs/hermes-acesso/AGENTE.md /opt/data/profiles/northacesso/SOUL.md
```

(Passos 2 e 3 já feitos em 06/12/2026.)

### 4. Mandar o agente começar

Painel do Hermes (http://localhost:9119), aba **Chat**, perfil **northacesso**, pasta de trabalho **/workspace/north**. Cole:

> Você é o agente `northacesso`. Leia por completo, nesta ordem: `docs/hermes-acesso/AGENTE.md`, `PLANO.md`, `RASTREABILIDADE.md`, `PROGRESSO.md`, `fontes/BACKLOG.md`, e também `docs/hermes-banco/DECISOES.md` e `docs/hermes-banco/PROGRESSO.md`.
> Depois, me responda **antes de executar qualquer coisa**: (1) um resumo de até 15 linhas do que vai construir; (2) as regras invioláveis que você entendeu, principalmente a convivência com o `northdb`; (3) qualquer contradição ou dúvida que encontrou no plano.
> Só depois da minha confirmação comece pela **A0.1** e siga o ciclo do `AGENTE.md`, tarefa por tarefa, parando em cada 🛑.

### 5. Regra de ouro: um agente por vez

O `northacesso` e o `northdb` mexem no mesmo projeto. **Nunca deixe os dois trabalhando ao mesmo tempo.** Antes de trocar de agente, confira que o anterior terminou a tarefa e fez o commit.

---

## As paradas em que sua decisão é necessária

| Onde | O que você decide |
|---|---|
| Gate A0 | Quais páginas e rotas são públicas ou privadas (inclusive a voz) e se a correção da A1 pode vir antes do Gate F0 |
| Gate A1 | Confere que o visitante não conversa mais. Recebe as opções do método 18+ para levar ao jurídico |
| A2.0 | Se o `northacesso` cria a `north_profiles` (F1.1 do plano do banco) ou espera o `northdb` |
| Gate A2 | O que acontece com as contas que já existem; duração das sessões |
| A3.0 | **Método de verificação de idade** (com o jurídico) |
| Gate A3 | Confere cada estado do 18+; se o login Google volta |
| Gate A4 | Cria o primeiro administrador (script) e ativa o segundo fator |
| Gate A5 | Leva os rascunhos de política, termos e perguntas ao jurídico |
| Gate final | Aprova o módulo de acesso. **Produção continua sendo decisão sua, depois** |

## O que o agente nunca faz

Liberar conversa sem conta; guardar documento, selfie, CPF ou data de nascimento; escolher o método 18+ ou decidir questão jurídica; criar conta de menor; trocar o Better Auth ou recriar tabelas de login; mexer na camada de IA, no `docker-compose.yml` ou na identidade visual sem pedir; apagar memória com `DELETE`; rodar `npm install`, `docker` ou `git push`; trabalhar ao mesmo tempo que o `northdb`.
