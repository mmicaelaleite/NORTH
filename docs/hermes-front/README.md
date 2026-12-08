# Novo agente do Hermes: `northfront` — front do login

Pacote para o Hermes refazer o **front do login** da North como pedido em 07/12/2026: Tailwind e JavaScript, eclipse e identidade do chat mantidos, fases reativas e naturais, sem travamentos, todo erro como pop-up e o eclipse reagindo ao login.

| Arquivo | Para quê |
|---|---|
| `AGENTE.md` | A alma do agente: o pedido, as regras invioláveis (identidade, acesso, movimento) e como reporta |
| `PLANO.md` | 6 fases (L0–L5), 24 tarefas, 4 paradas 🛑 |
| `PROGRESSO.md` | Checklist com a prova de cada tarefa |

O agente vai criar `ESTADOS.md` (todas as fases e erros do login) e `ROTEIRO.md` (o que o eclipse e a tela fazem em cada um).

## Passo a passo (só depois da sua autorização)

1. **Um agente por vez.** O `northacesso` está parado no Gate A3; enquanto o `northfront` trabalhar, não mande o `northacesso` seguir.
2. Criar o perfil (uma vez):
   ```
   docker exec -u hermes hermes hermes profile create northfront --clone-from northacesso --description "Front do login da North: Tailwind, eclipse reativo, pop-ups (docs/hermes-front)."
   ```
3. Dar a alma (repita se o `AGENTE.md` mudar):
   ```
   docker exec -u hermes hermes cp /workspace/north/docs/hermes-front/AGENTE.md /opt/data/profiles/northfront/SOUL.md
   ```
4. Painel do Hermes (http://localhost:9119) → **Chat** → perfil **northfront**, pasta **/workspace/north**. Cole:

> Você é o agente `northfront`. Leia por completo: `docs/hermes-front/AGENTE.md`, `PLANO.md`, `PROGRESSO.md`, e também `docs/hermes-acesso/AGENTE.md` (regras de acesso que você não pode quebrar) e `docs/hermes-banco/DECISOES.md`.
> Depois, me responda **antes de executar qualquer coisa**: (1) um resumo de até 10 linhas do que vai construir; (2) as regras que você entendeu, principalmente sobre o eclipse, o chat e os pop-ups; (3) dúvidas ou contradições.
> Só depois da minha confirmação comece pela **L0.1** e pare em cada 🛑.

## Suas decisões

| Onde | O que você decide |
|---|---|
| Gate L0 | JavaScript ou TypeScript (L0.1) e o roteiro: como o eclipse reage em cada momento |
| Gate L2 | Vê cada reação do eclipse numa página de ensaio e aprova ou pede ajuste |
| Gate L3 | Vê todas as fases e todos os pop-ups de erro, no computador e no celular |
| Gate final | Aprova o front do login |
