# Projeto: banco de memória evolutiva da North — como entregar ao Hermes

Esta pasta é o pacote completo para o Hermes (agente `northdb`) implementar **todo** o banco descrito nos documentos da North, fase por fase, sem pular etapas. A base é **PostgreSQL puro**, sem Lovable e sem Supabase (revisão de 04/12/2026).

| Arquivo | Para quê |
|---|---|
| `AGENTE.md` | A "alma" do agente: quem ele é, as regras invioláveis e como trabalha e reporta |
| `PLANO.md` | O projeto: 19 fases (F0, FL e F1–F17), 131 tarefas, critérios de aceite e 10 paradas 🛑 para sua aprovação |
| `RASTREABILIDADE.md` | Cada item dos três documentos e de cada decisão (204 itens) ligado à tarefa que o implementa |
| `PROGRESSO.md` | Checklist que o agente atualiza com a prova de cada tarefa |
| `DECISOES.md` | Decisões aprovadas (DEC-001 a DEC-005) e as que o agente registrar |
| `fontes/` | Texto integral dos três documentos originais (W1, W2, W3) |

O agente também vai criar, durante o trabalho: `LGPD-INVENTARIO.md`, `ESTUDO-CONTEXT-INJECTION.md` e `RESTAURACAO.md`.

---

## Passo a passo

### 1. Deixar o ambiente no ar (no Windows, no cmd)

```
cd C:\Users\paulo\OneDrive\Documentos\north-projeto
npm.cmd run db:up
npm.cmd run db:migrate
npm.cmd run dev
```

O Docker Desktop precisa estar aberto, e o Hermes (`hermes`) também precisa estar rodando. Deixe a janela do `npm.cmd run dev` aberta enquanto o agente trabalha.

### 2. Acesso do Hermes ao projeto (tarefa F0.1)

✅ Já feito: a pasta aparece para ele como `/workspace/north`.

### 3. Atualizar a alma do agente `northdb`

O perfil `northdb` já existe. Sempre que o `AGENTE.md` mudar (ele mudou em 04/12), copie de novo, no cmd:

```
docker exec -u hermes hermes sh -c "P=$(hermes profile show northdb | sed -n 's/^Path: *//p'); cp /workspace/north/docs/hermes-banco/AGENTE.md $P/SOUL.md && echo copiado para $P"
```

### 4. Mandar o agente começar

Abra o painel do Hermes (http://localhost:9119), aba **Chat**, escolha o perfil **northdb** e a pasta de trabalho **/workspace/north**. Cole:

> Você é o agente `northdb`. O plano foi revisado em 04/12: agora é Postgres puro, sem Supabase e sem Lovable. Leia por completo, nesta ordem: `docs/hermes-banco/AGENTE.md`, `PLANO.md`, `DECISOES.md`, `RASTREABILIDADE.md`, `PROGRESSO.md` e os três arquivos de `docs/hermes-banco/fontes/`.
> Depois, me responda **antes de executar qualquer coisa**: (1) um resumo de até 15 linhas do que vai construir; (2) as regras invioláveis que você entendeu; (3) qualquer contradição ou dúvida que encontrou no plano.
> Só depois da minha confirmação comece pela **F0.2** e siga o ciclo de trabalho do `AGENTE.md`, tarefa por tarefa, parando em cada 🛑.

### 5. Acompanhar

- O agente para nos pontos 🛑 e explica o que precisa ser decidido. Nada avança sem sua resposta nesses pontos.
- `PROGRESSO.md` mostra o que foi feito, com a prova de cada item.
- Quando ele pedir um comando no Windows (ex.: recriar o banco ou subir o worker), rode e devolva o resultado.

---

## As paradas em que sua decisão é necessária

| Onde | O que você decide |
|---|---|
| Gate F0 | Ambiente pronto (inclui o worker) |
| FL.4b | Se haverá IA de reserva para o Claude, e qual (respeitando a LGPD) |
| FL.5b | Se quer voz em tempo real no futuro (paga, opcional) |
| FL.7b / Gate FL | Serviço de e-mail de produção (Brevo ou Resend, gratuitos) e domínio de envio |
| F2.2 / Gate F2 | **Texto do pedido de consentimento** da memória (LGPD) |
| F2.9 | Criptografia em repouso (disco e, se quiser, por coluna) |
| F4.1 / Gate F4 | Qual modelo de embeddings usar (teste em português) e espaço por usuário |
| F6.1 / Gate F6 | O estudo de como a memória entra nas respostas da North |
| F13.2 | Formato do arquivo frio (Parquet ou alternativa) |
| F15.1 | Estratégia e destino do backup (gratuito) |
| Gates F1, F3, F5, F16 | Demonstrações e qualidade do comportamento da North |
| F17.1, F17.5 | Hospedagem gratuita de produção; o que fazer com o projeto antigo no Lovable Cloud |
| Gate final (F17) | Documentos de implantação. **A implantação em produção é sua** |

## O que o agente nunca faz

Usar qualquer endereço de produção; rodar `npm install` ou `vite` dentro do container; apagar memória com `DELETE` (exceto pedido de exclusão do titular); alterar o login, a camada de IA, o `docker-compose.yml` ou a identidade visual sem tarefa; chamar IA fora do `generateWithAI()`; reintroduzir Lovable ou Supabase; enviar código para fora (push); registrar conteúdo de conversas em logs.
