# Rastreabilidade — backlog de 06/12/2026 → tarefas do `northacesso`

> Cada item do `fontes/BACKLOG.md` (BL §n) ligado à tarefa que o implementa ou ao motivo de não estar neste plano.
> O agente marca a coluna **Feito** com o hash do commit quando a tarefa fecha.

| BL | Item | Tarefa | Feito |
|---|---|---|---|
| §1, §6.1 | Preservar Better Auth, Postgres, RLS, `withUser()`, `north_messages`, `north_memories`, AI Gateway; evoluir por migrations aditivas | AGENTE regras 6, 10, 20 (vale para todas) | — |
| §1.1 P0 | Método 18+ definido | A3.0 | DEC-020 (opções) → **DEC-022** (escolhido, depende do jurídico) |
| §1.1 P0 | Cadastro condicionado | A3.4, A3.5 | A3.4 `40a7a06`; A3.5 `45e7547` |
| §1.1 P0 | Bloqueio de visitante na IA | A1.1, A1.2 | A1.1 `703706f`; A1.2 `f68f429` |
| §1.1 P0 | Proteção de rotas privadas | A0.2, A1.3, A2.4 | A0.2 `d02b3f8` (mapa); A2.4 `56646aa` |
| §1.1 P1 | Status de conta | A2.2 | A2.2 `144c22d` |
| §1.1 P1 | Papéis e permissões | A2.3 | A2.3 `d522391` |
| §1.1 P1 | E-mail verificado | A2.6 | A2.6 `60f5c32` (modo produção ponta a ponta pendente) |
| §1.1 P1 | Política de sessão | A2.5 | A2.5 `fe52d30` (DEC-021 aguarda Gate A2) |
| §1.1 P1 | Painel administrativo mínimo | A4.1–A4.5 | |
| §1.1 P2 | LGPD, inventário, direitos, RIPD, retenção, transferência | A5.1, A5.2 (rascunhos); execução da F2 é do `northdb` | |
| §1.1 P3 | Memória F1–F16, observabilidade, backups, escala | Fora: plano do `northdb` | — |
| §2.1 | Gate F0 pendente | Fora (é do `northdb`); A0.1 registra (Gate F0 aprovado em 06/12, `aa2b1e9`; DEC-018 tirou a pergunta do Gate A0) | A0.1 `3456038` |
| §2.2 | Recuperação de senha: expiração, uso único, mensagens | A2.7 | A2.7 `532e525` (testes) |
| §2.2 | Confirmação de e-mail obrigatória em produção | A2.6 | A2.6 `60f5c32` |
| §2.2 | Google desligado ou sob o 18+ | A2.8, A3.11 | A2.8 `faa8ecb`; A3.11 `191c2af` (mesmo gancho da A3.5 no 1º login social, 5/5; Google segue desligado) |
| §2.2 | Sessão: expiração, revogação, dispositivos | A2.5, A2.10 (DEC-024) | A2.5 `fe52d30`; A2.10 `3c328ca` + `e92a063`; tela de dispositivos fora do plano (DEC-021) |
| §2.2 | Limite de tentativas para produção | A2.7, A2.13 (DEC-024: por aparelho) | A2.7 `532e525` (por IP); A2.13 `37b489b` (por aparelho) |
| §2.2 | Campo `display_name` próprio | A2.1 | A2.1 `f2a6218` |
| §2.2 nota | Não criar segundo hash de senha | AGENTE regra 10 | — |
| §2.3 | Não criar `users`/`user_sessions`/`password_resets` | AGENTE regra 10 | — |
| §2.4 | `north_uid()` nas novas políticas; `north_memories` até a F5.12 | AGENTE regra 6 | — |
| §2.5 | Bloqueio antes do orquestrador; chave só no servidor | A1.2, A2.4 | A1.2 `f68f429`; A2.4 `56646aa` |
| §3 | `/api/chat` sem caminho anônimo | A1.2 | A1.2 `f68f429` |
| §3 | `/api/history` 401 | A1.3 | A1.3 `f33352e` |
| §3, §3.2 | Decidir `/api/voice-config` | A0.2, Gate A0, A1.5 | A0.2 `d02b3f8`; Gate A0: exige sessão (DEC-019); A1.5 `44b74b9` |
| §3 | Fluxo 18+ no `/auth` | A3.7 | A3.7 `4a8a227` (telas; demonstração no PROGRESSO) |
| §3 | Separar `/` público da área da IA | A1.4 | A1.4 `3f2d72e` |
| §3.1 | Inverter o e2e do visitante | A1.6 | A1.6 `2a34c85` |
| §3.2 | Todas as rotas privadas validam sessão, status, autorização e propriedade | A0.3 (matriz = roteiro), A2.4, A6.1 | A0.3 `1071754` (matriz); A2.10–A2.13 (ver PROGRESSO); A3.5 `45e7547` (cadastro, 7/7); A3.9 `955e616` (revogação, 3/3) |
| §3.2 | A interface não é a única barreira | AGENTE regra 7, A6.1 | |
| §3.2 | Histórico do navegador ignorado com login | A1.2 (mantém F1.6) | A1.2 `f68f429`: campo `history` removido do servidor e do cliente |
| §4 decisão | Sem conta de menor/responsável | Fora do escopo (PLANO) | — |
| §4.1 | Método, CIN, titularidade, inconclusivo, momento | A3.0 | DEC-022 (método); itens 1–6 da DEC-020 ainda abertos para o jurídico |
| §4.2 | 7 estados | A2.2, A3.1 | A2.2 `144c22d` (estados e transições); A3.1 `fd8731c` (serviço) |
| §4.3 | `AgeVerificationService` separado | A3.1 | A3.1 `fd8731c` |
| §4.3 | Desafio temporário, aleatório, curto, anti-repetição | A3.2 | A3.2 `7204a5d` |
| §4.3 | OCR/autodeclaração/estimativa não aprovam | AGENTE regra 8, A3.6 | Exceção DEC-022: OCR (duas leituras) + rosto, A3.6 `e3a0c7d`…`9b9e8dc` (no Docker ainda bloqueado pelo empacotamento do OCR); medição em `A3.6-MEDICAO.md` |
| §4.3 | Ticket opaco, uso único, sem dados pessoais | A3.4 | A3.4 `40a7a06` |
| §4.3 | Ticket consumido no servidor; `adult_verified` do navegador ignorado | A3.5 | A3.5 `45e7547` (DEC-025) |
| §4.3 | Não guardar documentos em lugar nenhum | AGENTE regra 8, A3.10 | A3.10 (sentinela: banco, `logs/`, `data/` limpos; containers com o humano) |
| §4.3 | Revisão/contestação | A3.8, A4.3 | A3.8 `e27d1e7` (pedido, fila e decisão no banco; painel na A4.3) |
| §4.3 | Registro mínimo após validação jurídica | A3.2 (prazo configurável), A5.2 | A3.2 `7204a5d` (24 h, configurável) |
| §4.4 | Motor próprio não cria fonte oficial | A3.0 | registrado na DEC-020 (M3 não viável sem especificação oficial) |
| §5.1 | Nome, status, autorização 18+, último acesso, papel, plano | A2.1, A2.2, A2.3; último acesso e plano: propostas em `DECISOES.md` na A2.2 | |
| §5.2 | Listar, ativar/suspender/bloquear/encerrar, revogar sessões | A2.11 (escada de suspensão, DEC-024), A2.12, A4.2 | A2.11 `1b077d5`; A2.12 `bcc8b86` |
| §5.2 | Aprovar verificação por operador autorizado | A4.3 | |
| §5.2 | Indicadores sem expor conversas | A4.2 (proibição), proposta em `DECISOES.md` | |
| §5.2 | MFA obrigatório para admin; opcional para usuário | A4.1 | |
| §5.2 | Confirmação, menor privilégio, auditoria sem conteúdo | A4.2, A4.4 | |
| §5.3 | Suporte sem acesso automático | A4.6 | |
| §6.2 | `north_profiles` | A2.0 (F1.1) | F1.1 feita pelo `northacesso`, `d8c7e3c` |
| §6.2 | `north_messages` e `north_memories` (F1.4, F5.12) | Fora: `northdb` | — |
| §6.2 | Permissões, 18+ mínimo, auditoria | A2.3, A2.2/A3.2, A4.4 | |
| §6.3 | Endpoints 18+, conta, admin, IA | A3.3, A2.9, A5.4, A4.2, A2.4 | A2.4 `56646aa` (IA); A2.9 `a6e8765` (`GET /api/account/me`); A3.3 `4a5a2a4` (endpoints 18+) |
| §7 | Inventário, bases legais, transparência, consentimentos, direitos, sensíveis, minimização, retenção, logs, incidentes, RIPD, transferência | A5.1, A5.2, A5.3, A5.4; consentimentos e exportação/correção: F2 do `northdb` | |
| §7.1 | Referências legais e pontos jurídicos | A5.2 (`PERGUNTAS-JURIDICAS.md`) | |
| §8.1 | Testes de autenticação e maioridade | A0.3 (matriz), A2.5, A2.10–A2.13, A2.6, A2.7, A3.5, A3.9, A5.4, A6.1 | A0.3 `1071754` (matriz); A2.10–A2.13 (ver PROGRESSO); A3.5 `45e7547` (cadastro, 7/7); A3.9 `955e616` (revogação, 3/3) |
| §8.2 | Testes de IA e isolamento | A0.3 (matriz), A1.1, A1.6, A2.4, A6.1 | A0.3 `1071754` (matriz); A1.1 `703706f`; A1.6 `2a34c85` |
| §8.3 | Evidências de conclusão | A3.10, A6.1, A6.2, A6.3; Docker/worker/Gate F0 e backup: `northdb` | |
| §9 | Fases F0–F17 | Fora: `northdb` (só a F1.1, se A2.0 = a) | — |
| §10 | Ordem de execução (passos 0–5) | A0 → A1 → A2 → A3 → A4 → A5 → A6 (A2 antes de A3: ver PLANO, cabeçalho); passo 0 = A0.1 | passo 0: A0.1 `3456038` |
| §10 passos 6–8 | F1/F2, F3–F16, F17 e lançamento | Fora: `northdb` e humano | — |
| §10.1 | Regras de coordenação | AGENTE §3 e regras 14, 19, 20; A2.8 | — |
| §11 | Definição de pronto (13 itens) | A6.3 | |
| §12 | Fora do escopo | PLANO "Fora do escopo" | — |
