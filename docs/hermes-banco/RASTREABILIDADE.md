# Rastreabilidade — cada item dos documentos → tarefa do plano

> Regra: **nenhum item pode ficar sem tarefa nem ser marcado "Feito" sem o teste da tarefa passando.**
> Ao concluir uma tarefa, atualize a coluna **Status** (`Pendente` → `Feito (commit abc123)` ou `Decidido: …`).
> Linhas = itens das fontes, na ordem em que aparecem. Fontes em `fontes/`.

## W1 — "Identificador individual por mensagem" (arquitetura de memória)

| ID | Item da fonte | Tarefa(s) | Status |
|---|---|---|---|
| W1-01 | Já temos: identificador individual por mensagem | Base existente; F1.4 mantém | Existente |
| W1-02 | Já temos: associação com usuário | Base; A.4 (toda tabela) | Existente |
| W1-03 | Já temos: data e horário | Base; F1.4 | Existente |
| W1-04 | Já temos: restrição dos papéis permitidos | Base; F1.4 mantém o `check` | Existente |
| W1-05 | Já temos: índice por usuário e data | Base; F1.4 acrescenta conversa | Existente |
| W1-06 | Já temos: exclusão automática ao excluir a conta | Base; A.4 (`on delete cascade` em tudo) | Existente |
| W1-07 | Não temos: separação por assunto (trabalho, relacionamento, família, objetivos, outro dia) | F1.2, F1.3, F4.3 (assunto no chunk), F4.5 (`topic_hint`) | Pendente |
| W1-08 | Não temos: identificador de sessão ou conversa | F1.2, F1.3, F1.4 | Pendente |
| W1-09 | Não temos: mecanismo de arquivamento | F1.11, F13 | Pendente |
| W1-10 | Histórico cresce indefinidamente; sem política de retenção | F2.1, F13.3, F13.5 | Pendente |
| W1-11 | Não existe idempotência (requisição processada 2× duplica) | F1.5 | Pendente |
| W1-12 | Já implementado em memórias: categorias, usuário, ID, unicidade exata, índice, trigger `updated_at` | Base; F5.12 migra para fatos | Existente |
| W1-13 | Falta: evolução temporal (exemplo emprego jan→abr) | F5.3, F5.7, F9.2 | Pendente |
| W1-14 | Falta: prioridade das memórias | F4.4, F5.10, F6.2 | Pendente |
| W1-15 | Falta: confiança e origem (declarado, inferido, quando confirmado, desatualizado, corrigido pelo usuário) | F5.1–F5.4, F5.11, F2.7 | Pendente |
| W1-16 | Falta: esquecimento inteligente (expirar, consolidar, revisar, excluir) | F12.2, F7, F12, F2.5, F13.5 | Pendente |
| W1-17 | Falta: memória semântica (embeddings / busca vetorial) | F4.1, F4.2, F4.6 | Pendente |
| W1-18 | Estrutura de embeddings com busca vetorial (Fazer) | F4 | Pendente |
| W1-19 | Busca lexical (sincronização: nomes próprios, códigos, dados específicos) | F4.2 (`tsv` + trigram), F4.6 | Pendente |
| W1-20 | Fact Extraction junto com a busca e os embeddings | F5.5, F5.1 (`embedding`), F4.2 (`kind fact`) | Pendente |
| W1-21 | RAPTOR Nível 1: últimas ~15 mensagens | F7.1 | Pendente |
| W1-22 | RAPTOR Nível 2: diário consolidado de ~200 palavras, com links (IDs) para as mensagens brutas | F7.3 | Pendente |
| W1-23 | RAPTOR Nível 3: a cada 7 dias, resumo semanal (padrões, projetos ativos, marcos) | F7.4 | Pendente |
| W1-24 | RAPTOR Nível 4: Core Memory de 500–1000 tokens sempre no system prompt | F7.5, F6.6 | Pendente |
| W1-25 | GraphRAG — lugares e referências; usar para os usuários e o material de psicologia | F10, F10.4, F10.6, F11 | Pendente |
| W1-26 | Ranking dinâmico com busca híbrida (vetor + FTS): importância do usuário, filtro de peso, Core Memory / regras fixas | F4.6, F6.2, F7.5 | Pendente |
| W1-27 | Ranking 1: recência com decaimento exponencial; lembrar reforça e reseta parte do decaimento | F6.2 | Pendente |
| W1-28 | Ranking 2: importância intrínseca 1–10 na ingestão ("bom dia" = 1 → arquivo frio; decisões e marcos = 9–10) | F4.4, F6.2 | Pendente |
| W1-29 | Ranking 3: relevância semântica | F4.6, F6.2 | Pendente |
| W1-30 | Chunking inteligente (blocos pequenos, sem perder nada, qualidade e rapidez) | F4.3 | Pendente |
| W1-31 | Context Injection — ensinar a LLM o resultado que deu certo | F6.1, F6.6 | Pendente |
| W1-32 | RRF (Reciprocal Rank Fusion) | F4.6 | Pendente |
| W1-33 | Metadata Filtering | F4.6, F8.2 | Pendente |
| W1-34 | Knowledge Base (PDF – Psicologia) + GraphRAG | F11, F10.6 | Pendente |
| W1-35 | Arquitetura: Ingestion Engine (assuntos, entidades, possíveis fatos) | F4.5 | Pendente |
| W1-36 | Arquitetura: Intelligent Chunking (continuidade e referências) | F4.3 | Pendente |
| W1-37 | Arquitetura: RAPTOR Memory Tree (conversas, assuntos, projetos) | F7 | Pendente |
| W1-38 | Arquitetura: MemGPT Memory Manager (ativa, longo prazo, sob demanda) | F6.5 | Pendente |
| W1-39 | Arquitetura: Hybrid Retrieval Engine (embeddings + lexical + metadados + RRF) | F4.6 | Pendente |
| W1-40 | Arquitetura: Memory Ranking Engine (recência, importância, confiança, relevância) | F6.2 | Pendente |
| W1-41 | Arquitetura: Context Injection Engine (ESTUDAR ANTES DE EXECUTAR) | F6.1 🛑, F6.6 | Pendente |
| W1-42 | Atenção: RAPTOR e MemGPT não podem ser dois sistemas independentes modificando as mesmas informações | A.5, F3.6, F6.5, F7.5 | Pendente |
| W1-43 | Resolvido pela arquitetura: histórico único → `north_conversations` + sessões | F1.2, F1.3 | Pendente |
| W1-44 | Resolvido: separação por assunto → chunking inteligente | F4.3 | Pendente |
| W1-45 | Resolvido: perda de contexto entre conversas → RAPTOR + recuperação contextual | F7, F6 | Pendente |
| W1-46 | Resolvido: limite do histórico enviado à IA → MemGPT + recuperação sob demanda | F6.5 | Pendente |
| W1-47 | Resolvido: ausência de busca semântica → embeddings | F4 | Pendente |
| W1-48 | Resolvido: busca textual limitada → busca lexical | F4.2, F4.6 | Pendente |
| W1-49 | Resolvido: informações antigas difíceis de achar → busca híbrida + RRF | F4.6, F13.4 | Pendente |
| W1-50 | Resolvido: resumos sem hierarquia → árvore RAPTOR | F7 | Pendente |
| W1-51 | Resolvido: falta de visão geral dos projetos → resumos hierárquicos + Core Memory | F7.4, F7.5, F9 | Pendente |
| W1-52 | Resolvido: decisões antigas → chunks com referência às mensagens originais | F4.2 (`north_chunk_sources`) | Pendente |
| W1-53 | Resolvido: continuidade dos projetos → memória de continuidade | F7, F9 | Pendente |
| W1-54 | A acrescentar: idempotência (chaves únicas por interação, controle de repetição) | F1.5, F3.4, F5.5, F7.2, F8.3, F11.2 | Pendente |
| W1-55 | A acrescentar: evolução temporal (eventos de memória, histórico de versões) | F5.3, F5.7 | Pendente |
| W1-56 | A acrescentar: prioridade (ranking dinâmico) | F6.2 | Pendente |
| W1-57 | A acrescentar: confiança (proveniência, confiança, confirmação) | F5.2, F5.4, F12.5 | Pendente |
| W1-58 | A acrescentar: informações desatualizadas (validade temporal e revisão) | F5.1, F5.9, F12 | Pendente |
| W1-59 | A acrescentar: esquecimento inteligente (expiração, consolidação, exclusão controlada) | F12.2, F7, F2.5, F13.5 | Pendente |
| W1-60 | A acrescentar: duplicação semântica (detecção de fatos equivalentes) | F5.6, F5.7 | Pendente |
| W1-61 | A acrescentar: objetivos em andamento (entidade com estados e marcos) | F9.1, F9.2 | Pendente |
| W1-62 | A acrescentar: relações entre entidades (Knowledge Graph) | F10 | Pendente |
| W1-63 | A acrescentar: arquivamento (políticas de retenção e armazenamento) | F13, F13.1 | Pendente |
| W1-64 | A acrescentar: auditoria (logs e rastreabilidade) | F14, F14.1 | Pendente |
| W1-65 | Continuous Stream (analisar para usar como scheduled) | F3.3 (decisão registrada) | Pendente |
| W1-66 | Idempotência em: Chat, PDFs, Fatos/Grafo, Agenda (Criação), Agenda (Aviso) | F1.5; F11.2; F5.5, F10.3; F8.3 (`creation_key`); F8.3 (`north_event_notices`) | Pendente |
| W1-67 | Bi-Temporalidade (a verdade muda com o tempo) | F5.1, F8.5 | Pendente |
| W1-68 | State Machine 1: projetos e milestones (Ideação → Prototipagem → Produção; tempo travado ajusta o tom) | F9.3 | Pendente |
| W1-69 | State Machine 2: rotinas e padrões cíclicos (sem 365 agendamentos; quebra após 4 dias úteis) | F9.4 | Pendente |
| W1-70 | State Machine 3: contagem regressiva de metas (`[Meta | Prazo | Ritmo]`) | F9.5, F6.6 | Pendente |
| W1-71 | Ancoragem relativa: "semana passada…", "depois que eu terminar essa etapa do banco…", "lembra daquela época…" | F8.1, F8.4 | Pendente |
| W1-72 | Gatilhos condicionais (`trigger_condition` lógico, não só datetime) | F8.3, F8.4 | Pendente |
| W1-73 | Janela de contexto dinâmica ("há uns dois meses" → now-75d até now-45d, restringindo a busca vetorial) | F8.1, F8.2 | Pendente |
| W1-74 | Narrativa evolutiva (o conto atrás de cada evento) | F7.6 | Pendente |
| W1-75 | Gatilhos condicionais (lembretes por conquistas e etapas, não só pelo relógio) | F8.4 | Pendente |
| W1-76 | Deltas narrativos (visão macro da jornada ao longo dos meses) | F7.6 | Pendente |
| W1-77 | Source Authority 0.95–1.00 (fonte primária/documental, regras explícitas) | F5.4, F11.3 | Pendente |
| W1-78 | Source Authority 0.80–0.90 (fato declarativo direto) | F5.4 | Pendente |
| W1-79 | Source Authority 0.50–0.70 (inferência ou hipótese) | F5.4 | Pendente |
| W1-80 | Source Authority 0.20–0.40 (suposição da IA) | F5.4, F10.5 | Pendente |
| W1-81 | Modalidade linguística (análise de certeza na fala; extração de triplas) | F5.5 | Pendente |
| W1-82 | Corroboração (consenso multifonte; mostrar as fontes) | F5.2 (`evidence_count`), F11.5 | Pendente |
| W1-83 | Feedback loop (avaliação negativa pesa menos; absoluto só em casos graves) | F5.11 | Pendente |
| W1-84 | Ciclo de vida `lifecycle_status`, sem DELETE: ACTIVE, NEEDS_REVIEW, SUPERSEDED, ARCHIVED e transições | F5.8, A.4, AGENTE §2.7 | Pendente |
| W1-85 | ACTIVE: verdade atual, entra nas buscas | F5.8, F6.4 | Pendente |
| W1-86 | NEEDS_REVIEW: usado com ressalva ou validado na próxima conversa | F5.8, F6.4, F12.4 | Pendente |
| W1-87 | SUPERSEDED: oculto nas buscas padrão, acessível sobre o passado | F5.8, F6.4 | Pendente |
| W1-88 | ARCHIVED: só no armazenamento frio | F5.8, F13 | Pendente |
| W1-89 | Query Guardrails (filtro volátil para eventos) | F6.4 | Pendente |
| W1-90 | Modo Histórico/Arqueologia (remove o filtro ACTIVE, inclui SUPERSEDED e ARCHIVED, ordena por data) | F6.4 | Pendente |
| W1-91 | Gatilho 1 na entrada (mesma entidade e relação, ou similaridade > 0.88 → LLM atualiza/contradiz/complementa → SUPERSEDED + `valid_until` + `superseded_by`; novo ACTIVE + `valid_from`) | F5.7, F12.1 | Pendente |
| W1-92 | Gatilho 2 no tempo (cron diário 03:00; EPHEMERAL 24 h → ARCHIVED; SHORT/MEDIUM → NEEDS_REVIEW e confiança −20%) | F12.2 | Pendente |
| W1-93 | Gatilho 3 no uso (Toque-para-Renovar: concordou sem corrigir → +60 dias e confiança restaurada) | F12.3 | Pendente |
| W1-94 | Fila de revisão contextual (injeção silenciosa, uma pendência, texto "[PENDÊNCIA DE REVISÃO OPCIONAL]…") | F12.4 | Pendente |
| W1-95 | Consolidação da resposta ("sim" → ACTIVE +60 dias; "não, agora…" → SUPERSEDED + novo) | F12.5 | Pendente |
| W1-96 | Comando `/revisar` (5 fatos mais antigos em NEEDS_REVIEW) | F12.6 | Pendente |
| W1-97 | NLI (julgar mudanças; não julgar a mesma circunstância com o mesmo peso) | F5.7 | Pendente |
| W1-98 | Dedup: embedding do fato novo; Top 3 ACTIVE por cosseno | F5.6 | Pendente |
| W1-99 | Dedup ≥ 0.94: não chama o LLM; descarta; `evidence_count++`; `last_confirmed_at`; anexa `source_msg_id` | F5.6 | Pendente |
| W1-100 | Dedup < 0.78: insere direto, sem processamento extra | F5.6 | Pendente |
| W1-101 | Dedup zona cinzenta 0.78–0.94 → Camada 2 | F5.6, F5.7 | Pendente |
| W1-102 | Máquina de estados dos objetivos (o worker move os estados sem formulários) | F9.2 | Pendente |
| W1-103 | Taxonomia fechada e extensível (~12–15 predicados; evitar 50 verbos) | F10.1 | Pendente |
| W1-104 | Predicados estruturais: USA, DEPENDE_DE, FAZ_PARTE_DE, SUBSTITUI | F10.1 | Pendente |
| W1-105 | Predicados de causalidade: CAUSA, RESOLVE, BLOQUEIA, OTIMIZA | F10.1 | Pendente |
| W1-106 | Predicados de ação: TRABALHA_EM, CRIOU, CONHECE, DECIDIU | F10.1 | Pendente |
| W1-107 | Predicados temporais/documentais: REFERENCIA, CONTRADIZ, PRECEDE | F10.1 | Pendente |
| W1-108 | Knowledge Graph (alternativa de gerenciamento) | F10 | Pendente |
| W1-109 | Data Lifecycle: mensagens > 365 dias → Parquet mensal + SHA-256; texto bruto → ponteiro (mantém `msg_id`, timestamp, FTS leve) | F13.2 🛑, F13.3 | Pendente |
| W1-110 | PDFs: versionamento imutável; cofre `/vault/pdfs/{sha256}.pdf`; versão antiga → WARM (SUPERSEDED) | F11.2, F11.4 | Pendente |
| W1-111 | Eventos de agenda e objetivos concluídos: 30 dias depois de COMPLETED → WARM | F9.6 | Pendente |
| W1-112 | Resgate transparente (waterfall retrieval) | F13.4 | Pendente |
| W1-113 | Backup e integridade (blindagem contra perda física) | F15 | Pendente |
| W1-114 | Checksums de auditoria: SHA-256 de cada arquivo frio em `archive_manifest` | F13.3, F15.4 | Pendente |
| W1-115 | Snapshot atômico (backup) | F15.2 | Pendente |
| W1-116 | Separação entre dados mutáveis e imutáveis; pacote diário; cofre estático incremental | F15.2, F15.3 | Pendente |
| W1-117 | Compactação com Zstandard (pacote diário) | F15.2, F13.2 | Pendente |
| W1-118 | SHA-256 antes de compactar (restaurar com certeza anos depois) | F15.2 | Pendente |
| W1-119 | Multi-tenancy: `user_id` obrigatório em todas as tabelas (`unified_messages`, `atomic_facts`, `graph_nodes`, `scheduled_events`, `goals`) | A.4; F1.4, F5.1, F10.2, F8.3, F9.1 | Pendente |
| W1-120 | Tabelas de identidade e acesso: `users` (id, username, email, hash Argon2id/bcrypt, role, is_active) | A.3 → `"user"` + `account` do Better Auth (migration 0002); `north_profiles` F1.1 (âncora de identidade); `north_uid()` F0.7 | Existente (Better Auth); `north_uid()` feito (F0.7, 04/12); `north_profiles` pendente (F1.1) |
| W1-121 | `auth_sessions` (session_id, user_id, token_hash, device_info, ip, created/expires/revoked) | A.3 → tabela `session` (Better Auth); hash do token e eventos em F14.5 | Parcial (Better Auth) |
| W1-122 | ExecutionContext (`user_id`, `session_id` ou `SYSTEM_WORKER`, `trace_id`) em toda requisição | F3.1 | Pendente |
| W1-123 | Rastreabilidade por `trace_id` (exemplo `trc_9981`: mensagem → 2 fatos, 1 objetivo, 1 evento; `SELECT … WHERE trace_id`) | F3.1, F14.3 | Pendente |
| W1-124 | Retenção dos logs de auditoria (90 dias no banco; job semanal → `audit_YYYY_MM.parquet` + Zstandard) | F14.6 | Pendente |
| W1-125 | Context propagation com `trace_id` e `correlation_id` (UUIDv7; middleware; viaja no payload da fila; uma query reconstrói a causalidade) | F0.7, F3.1, F14.3 | Parcial (F0.7, 04/12: `uuid_generate_v7()` testado; `trace_id` pendente F3.1) |
| W1-126 | Isolamento estrito por tenant (`user_id` do token, nunca do JSON) | AGENTE §2.6; F1.6; F4.6 | Pendente |
| W1-127 | Segregação na busca vetorial (`user_id` como partição lógica antes da similaridade) | F4.6 | Pendente |
| W1-128 | Snapshot diffing (JSON Diff RFC 6902; rollback) | F14.2 | Pendente |
| W1-129 | Token rotation e device fingerprinting; reuso de token revogado → revoga todas as sessões + `SECURITY_TOKEN_REUSE_DETECTED` | F14.5 (hooks do Better Auth) | Pendente |
| W1-130 | Rate limiting comportamental | F14.5 | Pendente |
| W1-131 | Auditoria de leitura sensível (PDFs originais, exportação de backups, histórico frio) | F14.4 | Pendente |
| W1-132 | Sanitização (PII masking) nos logs (sem senhas, tokens ou conteúdo; só IDs) | F2.8, AGENTE §2.5 | Pendente |
| W1-133 | Data-at-rest (SQLCipher AES-256) | A.3 (disco cifrado + pgcrypto); F2.9 🛑 | Pendente |
| W1-134 | Backups criptografados antes de enviar para a nuvem (age ou AES-GCM) | F15.2 | Pendente |

## W2 — Relatório de capacidades, banco de dados e linha temporal

| ID | Item da fonte | Tarefa(s) | Status |
|---|---|---|---|
| W2-01 | §2 Princípios do produto (escutar, refletir sem presumir, organizar, continuidade, voz/texto, limites e crise) | AGENTE §5; F16 | Pendente |
| W2-02 | §2 Limites: não é serviço de saúde, sem diagnóstico, incentivar ajuda humana | F11.5, F16.4 | Pendente |
| W2-03 | §3.2 Fallback não cobre a voz | Resolvido em 04/12: voz no navegador usa `/api/chat` (mesmo fallback de IA do texto) (DEC-004); voz em tempo real opcional: FL.5b 🛑; F1.9 | Existente |
| W2-04 | §3.2 Circuit breaker em memória do processo (não compartilhado) | F3.5 (tabela `north_provider_health`) | Pendente |
| W2-05 | §3.3 Service role vazia → sem persistência | Resolvido: Postgres próprio, `withUser()` + RLS (e2e 21/21) | Existente |
| W2-06 | §4.2 Sem `conversation_id` | F1.2–F1.4 | Pendente |
| W2-07 | §4.2 Sem sessões/dias/assuntos separados | F1.3, F4.3, F7.3 | Pendente |
| W2-08 | §4.2 Sem versionamento temporal dos fatos | F5.3 | Pendente |
| W2-09 | §4.2 Sem origem, confiança, confirmação, importância, validade, revisão | F5.1–F5.4, F4.4, F12 | Pendente |
| W2-10 | §4.2 Sem embeddings, busca vetorial, híbrida, Knowledge Graph | F4, F10 | Pendente |
| W2-11 | §4.2 Sem entidades para objetivos, marcos, eventos condicionais, documentos indexados, tarefas de processamento | F9, F8.3, F11, F3.2 | Pendente |
| W2-12 | §4.2 Sem retenção, arquivamento frio, exclusão coordenada de derivados, auditoria ponta a ponta | F13, F2.5, F14 | Pendente |
| W2-13 | §4.2 "Limpar" não apaga do banco | F1.11 | Pendente |
| W2-14 | §5.1 Persistência depois da resposta (uma interrupção pode deixar a interação sem gravar) | F1.5 (a mensagem do usuário é gravada ao chegar) | Pendente |
| W2-15 | §5.2 Consulta do histórico trazia as 200 mais antigas | Resolvido em 01/12 (200 mais recentes); F1.7 por conversa | Existente |
| W2-16 | §5.2 Sessão/autenticação condiciona a associação à conta | Resolvido (login completo); F1.6 | Existente |
| W2-17 | §6 Decisão 17/11: banco oficial na nuvem; computador não necessário | Revisto em 04/12: Postgres puro em infraestrutura própria e gratuita (D1, D5, D13); F3, F17 | Pendente |
| W2-18 | §7 Capacidade: processamento com o PC desligado | F3 (worker próprio + `north_jobs`), F7.8, F12.2, F17.1 | Pendente |
| W2-19 | §9 Gerações 1–4 (conversa → continuidade → memória organizada → contínua e cloud-first) | Ordem F1 → F17 | Pendente |
| W2-20 | §10.1 Restabelecer e testar a persistência real | Resolvido no local (e2e 21/21, inclusive no build de produção); F17.1 para produção | Existente |
| W2-21 | §10.2 Corrigir a recuperação do histórico recente | Resolvido; F1.7 | Existente |
| W2-22 | §10.3 `conversation_id` antes de mecanismos avançados | F1 antes de F4+ | Pendente |
| W2-23 | §10.4 Limpar, arquivar e excluir também no banco | F1.11, F2.5 | Pendente |
| W2-24 | §10.5 Primeira camada da memória evolutiva mantendo as mensagens originais como referência | F4.2 (fontes), F5.2 | Pendente |
| W2-25 | §10.6 Busca híbrida e ranking depois da organização e da proveniência | F4 após F1–F3; F6 após F5 | Pendente |
| W2-26 | §10.7 Por último: processamento cloud independente e gatilhos automáticos, com retomada segura | F3 (filas, DLQ, retentativa), F8.4, F12.2 | Pendente |

## W3 — Relatório de experiência e evolução

| ID | Item da fonte | Tarefa(s) | Status |
|---|---|---|---|
| W3-01 | §1.1 Menos repetição; coerência com a fase de vida; cuidado com o antigo/incerto; acompanhamento sem formulário; voltar ao passado; diferenciar hipótese de confirmado | F6, F7, F9, F12, F5.4 | Pendente |
| W3-02 | §4.1 De histórico para capítulos (organização nos bastidores, sem obrigar categorias) | F1.2, F4.3, F4.5 | Pendente |
| W3-03 | §4.2 Memória viva (quando surgiu, como foi confirmada, se vale, o que a substituiu, relações) | F5.1–F5.3, F10 | Pendente |
| W3-04 | §4.3 Confiança responsável (confirmar sem interromper) | F5.4, F6.6, F12.4 | Pendente |
| W3-05 | §4.4 Revisão cuidadosa (sair do contexto ativo sem sumir) | F12, F13.5 | Pendente |
| W3-06 | §5.1 Objetivo que evolui | F5.7, F9.2, F16.1 | Pendente |
| W3-07 | §5.2 Informação que mudou (sem apagar a história) | F5.7, F16.1 | Pendente |
| W3-08 | §5.3 Lembrança que precisa de confirmação | F12.4, F12.5, F16.1 | Pendente |
| W3-09 | §5.4 Pergunta sobre o passado (por tema, significado e período) | F6.4, F8.2, F16.1 | Pendente |
| W3-10 | §5.5 Mensagem repetida (uma ocorrência) | F1.5, F16.1 | Pendente |
| W3-11 | §6 Projetos com etapas; rotinas como padrões; metas com progresso; documentos de apoio; relações | F9, F11, F10 | Pendente |
| W3-12 | §6 Regra de cuidado (interpretação como possibilidade) | F10.5, F6.6 | Pendente |
| W3-13 | §8 Tabela "já existe / definido / a construir" | Plano inteiro | Pendente |
| W3-14 | §9 Princípios 1–9 (direcionamento atemporal) | AGENTE §5; F16.3 | Pendente |
| W3-15 | §10 Ordem: conversas/sessões/repetições → memória evolutiva → busca → objetivos/relações sem sistemas contraditórios → revisão/arquivamento/auditoria com testes de privacidade | Ordem das fases; F3.6 | Pendente |
| W3-16 | §11.1 Quando a pessoa voltar depois de algum tempo | F7.5, F6.6, F16.1 | Pendente |
| W3-17 | §11.2 Objetivo evoluindo | F9, F16.1 | Pendente |
| W3-18 | §11.3 Informação desatualizada | F12, F16.1 | Pendente |
| W3-19 | §11.4 Contradição ou mudança de ideia (não é incoerência) | F5.7, F9.3, F16.1 | Pendente |
| W3-20 | §11.5 Entender o passado (referência, não sentença) | F6.4, F7.6, F16.1 | Pendente |
| W3-21 | §11.6 Memória que é só possibilidade | F5.4, F6.6, F16.1 | Pendente |
| W3-22 | §11.7 Muitas informações ao mesmo tempo (não despejar) | F6.6, F16.1 | Pendente |
| W3-23 | §11.8 Quando a pessoa corrigir a North | F2.7, F5.11, F16.1 | Pendente |
| W3-24 | §11.9 Vulnerabilidade (perguntar antes, sem detalhes íntimos fora de contexto, permitir "não quero retomar", foco em autonomia) | F2.3, F6.3, F16.1, F16.4 | Pendente |
| W3-25 | §11.10 Experiência final (tabela "não fará / fará") | F16.1 rubrica | Pendente |

## Decisões do dono do produto (PLANO A.1)

| ID | Decisão | Tarefa(s) | Status |
|---|---|---|---|
| D-03 | Limpar/arquivar/excluir à escolha do usuário + LGPD em tudo | F1.11, F2.5, F2.6, F7.7, F13.6 | Pendente |
| D-01 | Postgres puro, sem Supabase e sem Lovable | Feito em 04/12 (migrations 0001–0003, Better Auth); A.3 | Existente |
| D-04 | Embeddings no worker próprio (modelo local gratuito), escolhido por teste | F4.1 🛑, F4.7, F4.9 | Pendente |
| D-06 | Voz gravada no histórico | F1.8, F1.9 | Pendente |
| D-07 | LGPD em todo o ranking | F2.2, F2.3, F2.4, F6.3 | Pendente |
| D-08 | Custo depois; só instrumentar | F3.8 | Pendente |
| D-10 | Pasta de PDFs criada pelo dono | F11.1 👤 | Pendente |
| D-12 | IA: Claude primeiro, trocável por configuração | Feito em 04/12 (registro de provedores, `AI_PROVIDERS`); F3.5, F6.5, F16.2 | Existente |
| D-15 | Custo zero de infraestrutura (DEC-004) | F0.6, F4.1, F4.9, F11.2, F15.1, F17.1, FL.5b | Pendente |
| D-13 | Identidade desacoplada do login (DEC-001, adaptada em DEC-003) | F0.7, F1.1 | Parcial (F0.7, 04/12: `north_uid()` criada e testada; `north_profiles` pendente F1.1) |
| D-08b | Sem git, pronto para o git (DEC-008) | F0.2, regra 15 | Feito (F0.2, 04/12: `git-ready-check` OK; snapshots por tarefa) |
| D-16 | Memória de crise sensível, só para cuidado (DEC-006) | F2.4, F6.3, F16.4 | Pendente |
| D-17 | Toda conversa memorizada e processada pelo pipeline, sem prazo por idade (DEC-007) | F2.1, F6.3, F7, F13 | Pendente |
| D-14 | Zero Lovable (DEC-002) | FL executada em 04/12; abertas FL.4b, FL.5b, FL.7b, FL.9b, FL.12b; F17.2, F17.5, F17.6 | Parcial |
| D-18 | Ambiente local inteiramente no Docker: banco, Mailpit, migrations (one-shot), worker e app (DEC-013) | F0.6, Gate F0; `docker-compose.yml`, `docker/app`, `docker/migrate` | Feito (07/12: recriado do zero e subido pelo humano; migrate exit 0 com 0001–0004 em banco vazio; worker pronto e SIGTERM → exit 0; app healthy; e2e 21/21 contra o `north-app`) |

## Achados da análise do código (01/12/2026)

| ID | Achado | Tarefa | Status |
|---|---|---|---|
| C-01 | Resposta espera gravar e extrair memória (latência) | F1.10, F3.7 | Pendente |
| C-02 | Nome "Mi" fixo nas saudações | F1.1 | Pendente |
| C-03 | Servidor confiava no histórico enviado pelo navegador | Resolvido em 04/12 (e2e verifica); F1.6 por conversa | Existente |
| C-04 | Voz ao vivo não grava; `voice-transcripts.ts` sem uso | F1.9 | Pendente |
| C-05 | Voz gravada sem marcar o canal | F1.8 | Pendente |
| C-06 | Testes não rodam (falta carregador) | Resolvido em 04/12 (`npm test`, 11/11); F0.4 verifica | Verificado (F0.4, 04/12: 11/11) |
| C-07 | Sem `uuidv7()` no PG 17 | F0.7 | Feito (F0.7, 04/12: `public.uuid_generate_v7()`, 10.000 únicos e em ordem) |
| C-08 | Projeto sem controle de versão | F0.2 | Feito (F0.2: pronto para o git, sem git — DEC-008/DEC-010) |
