# Estados da conta e do 18+ (A2.2)

> Fonte da regra: BL §4.2 e §5.1; DEC-016, DEC-017, DEC-019. Banco: `db/migrations/0006_a2_2_account_state.sql`.
> O teste `tests/db/a2-2-account-state.test.mjs` compara as duas tabelas de transição abaixo com as do banco: se uma mudar sem a outra, ele falha.

## Onde fica e quem mexe

- Tabela `north_account_state`, uma linha por conta, ligada a `north_profiles(user_id)` (apagada em cascata com a conta). Criada sozinha junto com o perfil (trigger à prova de falha).
- O app (`north_app`) e o worker **só leem** a linha da própria conta (RLS com `north_uid()`). Não há permissão de `insert`, `update` nem `delete` para eles.
- Mudança só por `north_account_set_status(user, novo, motivo)` e `north_age_set_status(user, novo, motivo)`, que recusam transição fora das tabelas abaixo. Hoje só o administrador do banco executa essas funções; o painel (A4.2) e o pedido de exclusão (A5.4) vão liberá-las com a regra de quem pode pedir.
- O motivo é um **código** (`snake_case`, até 40 caracteres, ex.: `signup`, `admin_suspend`, `user_request`), nunca texto livre.
- Pedir para ir ao estado em que a conta já está não faz nada (não é erro).

## Status da conta

| Estado | Significado | Acesso às rotas privadas (guarda A2.4) |
|---|---|---|
| `active` | conta em uso | liberado (se o e-mail estiver confirmado quando exigido, A2.6) |
| `locked` | bloqueio de segurança (ex.: excesso de tentativas, suspeita) | negado; sessões encerradas |
| `suspended` | suspensão por decisão administrativa | negado; sessões encerradas |
| `deletion_requested` | a pessoa pediu a exclusão (A5.4); a exclusão de verdade é do orquestrador F2.5 | negado; sessões encerradas |
| `pending_email` | **não é gravado** (DEC-017): é `active` com `"user"."emailVerified" = false` quando a confirmação é exigida | negado |

Transições permitidas da conta:

| De | Para |
|---|---|
| active | locked |
| active | suspended |
| active | deletion_requested |
| locked | active |
| locked | suspended |
| locked | deletion_requested |
| suspended | active |
| suspended | locked |
| suspended | deletion_requested |

`deletion_requested` não volta (DEC-024: desistência não definida; pedido normal bloqueia por 6 meses, A5.4).

### Suspensão: escada e prazo (A2.11, DEC-024)

- Toda suspensão tem **data de término** (`suspended_until`) e segue a escada pelo número de suspensões da conta (`suspension_count`): **1ª 32 horas, 2ª 48 horas, 3ª 7 dias, 4ª e seguintes 30 dias**.
- Suspender só por `north_account_suspend(user, motivo, ator)`; `north_account_set_status` recusa ir para `suspended` e recusa sair de `suspended` para `active` antes do prazo.
- Ao vencer, a conta volta sozinha para `active` (motivo `suspension_expired`) na próxima vez que o app olha o estado dela.
- Antes do prazo, só `north_account_release_suspension(user, ator, motivo)`, que exige ator com papel `admin` e grava quem liberou (`account_status_actor`). A liberação não volta a escada ao começo.
- Login de conta suspensa: recusado com a data de término (A2.12).

## Estado do 18+

| Estado | Significado (BL §4.2) |
|---|---|
| `NOT_STARTED` | verificação não iniciada |
| `PENDING` | verificação em andamento |
| `VERIFIED` | maioridade comprovada por método aprovado |
| `NOT_ELIGIBLE` | evidência indica menos de 18 anos |
| `INCONCLUSIVE` | evidência insuficiente ou falha técnica |
| `EXPIRED` | validade vencida (revalidação, se o jurídico pedir) |
| `REVOKED` | autorização invalidada por procedimento legítimo; sessões encerradas |

A guarda central só passa a exigir `VERIFIED` na A3.5 (DEC-019). Com a DEC-016, a partir da A3.5 toda conta nasce já `VERIFIED` (ticket consumido no cadastro), por isso existe `NOT_STARTED → VERIFIED`.

Transições permitidas do 18+:

| De | Para |
|---|---|
| NOT_STARTED | PENDING |
| NOT_STARTED | VERIFIED |
| PENDING | VERIFIED |
| PENDING | NOT_ELIGIBLE |
| PENDING | INCONCLUSIVE |
| PENDING | EXPIRED |
| INCONCLUSIVE | PENDING |
| EXPIRED | PENDING |
| VERIFIED | EXPIRED |
| VERIFIED | REVOKED |
| REVOKED | PENDING |
| NOT_ELIGIBLE | PENDING |

`NOT_ELIGIBLE → PENDING` e `REVOKED → PENDING` existem só para a revisão/contestação (A3.8); quem pode pedir é decidido lá.
