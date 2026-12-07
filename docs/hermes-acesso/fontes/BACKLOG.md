# Fonte: NORTH — Backlog completo do que falta (auditoria de 06/12/2026)

> Texto integral extraído de `material-de-apoio/NORTH_Backlog_Completo_Pendencias.docx` (fora do git, DEC-018). Tabelas aparecem com as células separadas por ` | `. Citado no plano como **BL §n**.

NORTH
Backlog completodo que falta
Auditoria do sistema existente e plano de evolução para autenticação 18+, segurança, privacidade e produção
Objetivo deste documento
Consolidar tudo o que ainda precisa ser decidido, desenvolvido, testado ou validado na NORTH, sem duplicar componentes já existentes. O documento distingue código encontrado, estado registrado nos arquivos de progresso e recomendações que ainda precisam de aprovação.
 | 
Identificação
 | Referência
 | Projeto
 | NORTH — companhia conversacional por texto e voz
 | Data da auditoria
 | 06/12/2026
 | Código analisado
 | NORTH-main (1).zip — arquivos do pacote datados de 05/12/2026
 | Planejamento analisado
 | Cadastro de usuário - Plano NORTH.docx e docs/hermes-banco/
 | Stack principal
 | TanStack Start · React · TypeScript · Node.js/Nitro · Better Auth · PostgreSQL 17 · Docker
 | Decisão de produto
 | Acesso exclusivo para maiores de 18 anos; sem conta de menor ou vínculo parental
 | 
Documento de planejamento técnico. Não é parecer jurídico, auditoria de segurança independente nem certificação de conformidade.

1. Resumo executivo
A NORTH já possui uma base funcional de autenticação, PostgreSQL próprio, isolamento de dados por usuário, histórico básico, memória básica e integração com a Claude API. O trabalho pendente não é reconstruir esses módulos: é completar o controle de acesso 18+, fechar o gerenciamento de contas, corrigir os caminhos que ainda permitem acesso anônimo à AI e concluir as fases de memória, privacidade e preparação para produção.
Conclusão central
Preservar Better Auth, PostgreSQL, RLS, withUser(), north_messages, north_memories e o AI Gateway existente. Evoluir a aplicação por migrations aditivas e alterações pontuais, evitando duplicar usuários, sessões ou históricos.
 | 
1.1. Prioridades
Prioridade
 | O que significa
 | Itens principais
 | P0 — Bloqueador
 | Impede liberar o produto com segurança.
 | Método 18+ definido; cadastro condicionado; bloqueio de visitante na AI; proteção de rotas privadas.
 | P1 — Essencial
 | Necessário para gestão segura de contas.
 | Status de conta; papéis e permissões; e-mail verificado; política de sessão; painel administrativo mínimo.
 | P2 — Conformidade
 | Necessário antes da operação pública.
 | LGPD, inventário, direitos do titular, RIPD/avaliação de risco, retenção, transferência internacional.
 | P3 — Evolução
 | Evolução do produto e operação.
 | Memória evolutiva F1–F16, observabilidade, backups, escala, planos e melhorias futuras.
 | 
1.2. Como interpretar os estados
Estado
 | Significado
 | Configurável / opcional
 | A funcionalidade existe, mas depende de variável de ambiente ou credencial.
 | Planejado
 | Está descrito em PLANO.md, README, roadmap ou documento de cadastro, mas não foi implementado no código atual.
 | Pendente de teste
 | Há código e evidência parcial, mas falta execução local, Docker ou aprovação humana.
 | Decisão pendente
 | A implementação depende de uma escolha técnica, operacional ou jurídica.
 | 
2. O que a NORTH já tem e deve preservar
2.1. Stack e infraestrutura
Camada
 | Encontrado no projeto
 | Situação
 | Infra local
 | Docker Compose para db, mailpit, migrate, worker e app.
 | Configurada; Gate F0 pendente
 | 
2.2. Autenticação existente
Arquivos principais: src/server/auth.ts, src/lib/auth-client.ts, src/routes/auth.tsx e src/routes/api/auth/$.ts.
Funcionalidade
 | Estado observado
 | Ajuste necessário
 | Recuperação de senha
 | Existe por token enviado por e-mail.
 | Testar expiração, uso único e mensagens.
 | Confirmação de e-mail
 | Opcional por AUTH_REQUIRE_EMAIL_VERIFICATION.
 | Tornar obrigatória no ambiente de produção.
 | Login Google
 | Opcional quando GOOGLE_CLIENT_ID/SECRET existem.
 | Desabilitar no primeiro corte ou proteger o callback com o mesmo fluxo 18+.
 | Sessão
 | Cookie HttpOnly e validação server-side.
 | Definir expiração, revogação, duração e política de dispositivos.
 | Limite de tentativas
 | Better Auth com armazenamento no banco.
 | Revisar limites para produção e testar bloqueios.
 | Nome no cadastro
 | Atualmente derivado do prefixo do e-mail.
 | Adicionar campo próprio display_name.
 | 
Nota técnica: o Better Auth usa o mecanismo de hash de senha da própria biblioteca (Scrypt por padrão na configuração/versão observada). Não implementar um segundo hash em paralelo sem projeto de migração; primeiro validar parâmetros, atualização da biblioteca e compatibilidade.
2.3. Banco de dados de autenticação
Tabela existente
 | Papel atual
 | public."user"
 | Conta, e-mail, nome e estado de verificação de e-mail.
 | public.session
 | Sessões de autenticação.
 | public.account
 | Credenciais e provedores vinculados.
 | public.verification
 | Tokens temporários para verificação e recuperação.
 | public."rateLimit"
 | Contadores de limitação de tentativas.
 | 
Não criar novas tabelas users, user_sessions ou password_resets sem necessidade. A estrutura Better Auth já existe. A nova modelagem deve estender o domínio atual de forma aditiva.
2.4. Conversas, memória e isolamento
Componente
 | Estado observado
 | Diretriz
 | north_messages
 | Histórico básico com user_id, role, content e created_at.
 | Preservar; evoluir na F1.
 | north_memories
 | Lembranças resumidas por tipo.
 | Preservar até a migração planejada para north_facts.
 | withUser()
 | Transação PostgreSQL que define app.user_id.
 | Manter como caminho obrigatório para dados pessoais.
 | RLS
 | Políticas de propriedade em mensagens e memórias.
 | Manter e expandir usando north_uid() conforme D13.
 | north_uid()
 | Função criada pela migration 0004 como ponto de desacoplamento.
 | Usar em todas as novas políticas de memória.
 | 
2.5. Integração com a AI
A integração com Claude já passa por generateWithAI() e pelo registro de provedores. O bloqueio de acesso deve ocorrer antes da chamada ao orquestrador. A autenticação não deve ser delegada à Anthropic e a chave da API permanece somente no servidor.
3. Lacunas críticas encontradas no código
Bloqueador P0 — conversa anônima
src/routes/api/chat.ts chama generateWithAI() mesmo quando sessionUser(request) retorna null. Nesse caso, o endpoint aceita history enviado pelo navegador e permite conversar sem conta. Isso contraria a política NORTH 18+ e pode gerar uso não autorizado da Claude API.
 | 
Rota / arquivo
 | Comportamento observado
 | Trabalho pendente
 | /api/chat — src/routes/api/chat.ts
 | Visitante sem sessão recebe contexto vazio, mas a IA ainda é chamada com history do corpo.
 | Exigir sessão válida + conta ativa + autorização 18+ antes de qualquer chamada a generateWithAI(). Remover caminho anônimo.
 | /api/history — src/routes/api/history.ts
 | Visitante recebe 200 com account:null e messages:[]
 | Definir contrato de API privada: retornar 401 sem sessão e validar conta autorizada.
 | /api/voice-config — src/routes/api/voice-config.ts
 | GET público devolve a abertura de voz.
 | Decidir se a configuração pode ser pública; proteger se revelar recurso exclusivo ou conteúdo interno.
 | /auth — src/routes/auth.tsx
 | Tela oferece criar conta, login, recuperação e botão Google quando habilitado.
 | Incluir fluxo 18+ antes do cadastro e estados de aprovação/inconclusão.
 | / — src/routes/index.tsx
 | Página principal também carrega componentes de conversa.
 | Separar apresentação pública da área autenticada da AI.
 | 
3.1. Teste ponta a ponta que precisa mudar
O arquivo tests/e2e/login-chat.e2e.mjs contém uma verificação que considera sucesso quando o visitante sem login conversa e não grava histórico. Essa expectativa deverá ser invertida: o visitante deve receber 401/403 e a IA não pode ser chamada. O PROGRESSO.md registra 21/21 verificações no snapshot de 04/12/2026; essa evidência é histórica e não foi reexecutada nesta auditoria.
3.2. Outros pontos que precisam ser revistos
A rota de voz deve ser tratada conforme a classificação de recurso público ou privado; não assumir que toda configuração precisa ser protegida, mas documentar a decisão.
Todas as rotas de histórico, memória, conversas, upload, voz e configurações pessoais precisam validar sessão, status da conta, autorização e propriedade do recurso no servidor.
A interface não pode ser a única barreira: chamadas diretas aos endpoints devem receber as mesmas regras de autorização.
O histórico fornecido pelo navegador já é ignorado quando existe login; preservar esse comportamento e remover o uso de histórico forjado por visitantes quando o chat anônimo for desativado.
4. O que falta para o acesso exclusivo 18+
Decisão de produto
A NORTH permitirá cadastro e uso da AI somente a pessoas com 18 anos ou mais. Não haverá conta de menor, conta de responsável, vínculo parental ou experiência infantil. A política comercial 18+ não substitui a avaliação jurídica sobre o enquadramento do serviço e o acesso provável por menores.
 | 

4.1. Decisões ainda necessárias
Decisão
 | Por que falta
 | Saída esperada
 | Método de aferição
 | Não contém motor 18+ nem integração oficial automatizada.
 | Método documentado, confiável, proporcional e testável.
 | Papel da CIN
 | O app oficial permite verificação por leitura do QR, mas não foi localizada API pública pronta no pacote.
 | Definir se será piloto manual assistido; não tratar OCR/foto como prova automática.
 | Comprovação do titular
 | Validar o documento não basta se não se comprova que o solicitante é seu titular.
 | Procedimento de vinculação da pessoa ao documento sem coleta excessiva.
 | Tratamento inconclusivo
 | Não há fluxo no produto.
 | Negar acesso, orientar nova tentativa e oferecer contestação adequada.
 | Momento de verificação
 | Depende da classificação jurídica do serviço e das exigências aplicáveis.
 | Parecer jurídico sobre cadastro e eventual revalidação em cada acesso.
 | 
4.2. Estados que o módulo deve tratar
Estado
 | Significado
 | Comportamento
 | NOT_STARTED
 | Verificação ainda não iniciada.
 | Não cria conta autorizada nem libera AI.
 | PENDING
 | Verificação em andamento.
 | Acesso à AI negado.
 | VERIFIED
 | Maioridade comprovada por método aprovado.
 | Pode receber ticket de cadastro ou autorização conforme fluxo.
 | NOT_ELIGIBLE
 | Evidência indica não atendimento à idade mínima.
 | Bloquear cadastro e AI.
 | INCONCLUSIVE
 | Evidência insuficiente ou falha técnica.
 | Bloquear; permitir novo procedimento/contestação.
 | EXPIRED
 | Desafio/ticket perdeu validade.
 | Iniciar novo fluxo.
 | REVOKED
 | Autorização invalidada por procedimento legítimo.
 | Revogar sessões e bloquear recursos protegidos.
 | 
4.3. Requisitos técnicos do motor 18+
Criar serviço interno separado da tela e do Better Auth: AgeVerificationService.
Criar solicitação temporária com identificador aleatório, validade curta e proteção contra repetição.
Validar evidência por método com autenticidade e integridade demonstráveis; OCR isolado, autodeclaração ou estimativa facial simples não aprovam maioridade.
Emitir ticket opaco, de uso único, curto e vinculado ao fluxo de cadastro; não incluir data de nascimento, CPF ou documento no token.
Consumir o ticket no servidor antes da criação da conta e impedir que o navegador envie ou altere o atributo adult_verified.
Não salvar documentos em PostgreSQL, logs, backups, analytics ou diretórios temporários persistentes. Definir processamento transitório e eliminação alinhados ao Decreto 12.880/2026.
Criar caminho seguro de revisão/contestação para resultado inconclusivo ou contestado.
Registrar somente a informação mínima estritamente necessária para comprovar a autorização e operar o controle, depois de validação jurídica da retenção.
4.4. Limite da proposta gratuita
Desenvolver o código do motor próprio não exige licença paga, mas não cria automaticamente uma fonte confiável de dados nem uma API oficial de validação.
5. Gerenciamento de contas e permissões que falta
5.1. Campos e estados da conta
Necessidade
 | Implementação proposta
 | Observação
 | Nome de exibição
 | Adicionar display_name em north_profiles ou campo de perfil conforme D13.
 | Não continuar derivando nome do prefixo do e-mail.
 | Status da conta
 | Estados como pending_email, active, locked, suspended, deletion_requested.
 | Definir transições e quem pode alterá-las.
 | Autorização 18+
 | Estado de elegibilidade protegido pelo servidor.
 | Não permitir edição pelo cliente.
 | Último acesso
 | Definir se será last_login_at ou métrica equivalente.
 | Coletar apenas se houver finalidade e retenção definidas.
 | Papel
 | RBAC: admin, user, support.
 | Permissão no backend, não apenas na interface.
 | Plano
 | Preparar referência de plano/entitlement.
 | Cobrança fica fora do escopo inicial.
 | 
5.2. Funções administrativas
Listar e localizar contas com acesso restrito por papel administrativo.
Ativar, suspender, bloquear e encerrar contas conforme regras definidas.
Revogar uma ou todas as sessões de um usuário.
Aprovar ou encaminhar verificação somente por operador autorizado e com registro operacional mínimo.
Consultar indicadores operacionais sem expor automaticamente o conteúdo privado das conversas.
Aplicar MFA obrigatório para administradores; avaliar MFA opcional para usuários.
Proteger ações críticas com confirmação, princípio do menor privilégio e auditoria sem conteúdo das conversas.
5.3. Suporte
O perfil de suporte não deverá ter acesso automático a mensagens, memórias ou dados sensíveis. Caso haja necessidade excepcional de suporte assistido, definir autorização específica, escopo, prazo, justificativa e trilha de auditoria, após validação jurídica e de privacidade.
6. Evolução do PostgreSQL sem duplicar o que existe
6.1. Diretrizes obrigatórias
Preservar as tabelas do Better Auth: "user", session, account, verification e "rateLimit".
Não criar users/user_sessions/password_resets paralelas sem justificativa técnica.
Não editar migrations que já foram aplicadas; toda mudança deverá entrar em nova migration numerada e revisada.
Coordenar alterações com o agente responsável pelo banco para evitar duas migrations concorrentes.
Seguir D13: north_profiles será a única tabela de memória que referencia a conta de login; tabelas de memória referenciam north_profiles(user_id); novas políticas usam public.north_uid().
Manter RLS e withUser() como caminho obrigatório para ler/alterar dados pessoais da memória.
6.2. Alterações previstas
Elemento
 | Trabalho pendente
 | north_profiles
 | Criar âncora de identidade com display_name, timezone, locale, timestamps; trigger/backfill conforme F1.1.
 | north_messages
 | Migrar FK para north_profiles(user_id) e evoluir para conversation_id, session_id, channel, client_message_id, reply_to, voice_turn_id e trace_id conforme F1.4.
 | north_memories
 | Migrar FK para north_profiles(user_id) e, futuramente, migrar conteúdos para north_facts conforme F5.12.
 | Permissões
 | Criar modelo de roles/permissões ou tabelas equivalentes; definir grants e políticas.
 | Verificação 18+
 | Adicionar apenas estado mínimo necessário, com restrições para alteração apenas no servidor. Não persistir evidência documental.
 | Auditoria
 | Definir eventos de segurança e retenção; não gravar mensagens, documentos, tokens ou dados sensíveis nos logs.
 | 
6.3. Endpoints propostos (ainda não implementados)
Grupo
 | Endpoint sugerido
 | Objetivo
 | Verificação
 | POST /api/age-verification/challenge
 | Iniciar uma tentativa controlada.
 | Verificação
 | POST /api/age-verification/complete
 | Concluir/registrar o resultado autorizado.
 | Verificação
 | GET /api/age-verification/status
 | Consultar somente o estado do próprio processo.
 | Cadastro
 | Better Auth sign-up + hook/plugin
 | Exigir ticket válido antes de criar a conta.
 | Conta
 | GET /api/account/me
 | Retornar dados próprios e estado da conta.
 | Conta
 | POST /api/account/deletion
 | Solicitar encerramento/exclusão conforme orquestrador LGPD.
 | Admin
 | /api/admin/users/*
 | Gerenciar contas com RBAC e MFA.
 | AI
 | /api/chat e rotas privadas
 | Exigir sessão, status ativo, autorização 18+ e propriedade.
 | 
Os nomes acima são sugestões de contrato de API. A implementação deverá respeitar os endpoints e hooks reais do Better Auth instalado, evitando expor um segundo caminho de cadastro que contorne a validação.
7. Privacidade, segurança e conformidade brasileira
O objetivo é construir a NORTH com controles compatíveis com a LGPD e avaliar o enquadramento no ECA Digital. Este documento não define uma base legal definitiva nem substitui parecer jurídico. As bases legais, o enquadramento do serviço conversacional e a forma de aferição de idade precisam ser validados por profissional especializado antes da publicação.
Tema
 | O que falta
 | Inventário de dados
 | Mapear dados de conta, autenticação, mensagens, memórias, voz, documentos, logs, telemetria e dados enviados à Anthropic.
 | Base legal por finalidade
 | Documentar hipótese legal para cadastro, segurança, verificação de idade, memória, voz, analytics e atendimento.
 | Transparência
 | Publicar Política de Privacidade e Termos de Uso 18+ em linguagem clara.
 | Consentimentos
 | Separar consentimentos quando forem a base legal; registrar versão, finalidade e revogação. Não usar aceite genérico para tudo.
 | Direitos do titular
 | Implementar acesso, correção, exportação, exclusão e informações sobre tratamento, conforme aplicável.
 | Dados sensíveis
 | Classificar mensagens/memórias que possam revelar saúde e outros dados sensíveis; restringir uso e acesso.
 | Minimização etária
 | Limitar dados de aferição; não reutilizar para marketing, perfilamento ou treinamento da AI.
 | Retenção e exclusão
 | Definir prazos, cascata e eliminação de derivados: mensagens, memórias, embeddings, chunks, grafo, arquivos e backups.
 | Logs
 | Registrar segurança sem armazenar texto de conversa, documento, token, senha ou conteúdo sensível.
 | Incidentes
 | Criar processo de detecção, resposta, contenção, documentação e comunicação conforme LGPD e regulamentação aplicável.
 | RIPD e riscos
 | Preparar relatório de impacto e avaliação de riscos do processamento e do agente conversacional, conforme aplicável.
 | Transferência internacional
 | Mapear dados enviados à Anthropic e definir mecanismo contratual/legal conforme LGPD e Resolução ANPD 19/2024.
 | 
7.1. Referências legais para validação
Lei nº 13.709/2018 — Lei Geral de Proteção de Dados Pessoais (LGPD).
Lei nº 8.069/1990 — Estatuto da Criança e do Adolescente (ECA).
Lei nº 15.211/2025 — ECA Digital.
Decreto nº 12.880/2026 — regulamentação do ECA Digital, inclusive regras relacionadas à aferição de idade e agentes conversacionais.
Resolução CD/ANPD nº 19/2024 — transferências internacionais de dados pessoais.
Pontos jurídicos a fechar: se o serviço/funções da NORTH se enquadram em conteúdo ou serviço impróprio para menores; como tratar acesso provável apesar da restrição 18+; se há obrigação de aferição em cada acesso em cenários específicos; método de verificação; contestação; retenção de evidência mínima; papéis de controlador/operador e transferência internacional.
8. Testes e critérios de aceite
8.1. Testes de autenticação e maioridade
Teste
 | Resultado esperado
 | Cadastro sem ticket de verificação
 | Recusado no servidor.
 | Ticket expirado ou usado
 | Recusado; não cria conta.
 | Menor confirmado
 | Cadastro e acesso à AI bloqueados.
 | Resultado inconclusivo
 | Não libera conta; oferece fluxo de contestação/revisão.
 | Campo adult_verified enviado pelo navegador
 | Ignorado ou rejeitado; somente backend altera.
 | E-mail não confirmado em produção
 | Login/acesso restrito conforme política.
 | Conta suspensa
 | Sessão revogada e endpoints privados bloqueados.
 | Muitas tentativas
 | Rate limit consistente e resposta segura.
 | Conta excluída
 | Sessões revogadas e cascata/orquestrador executado.
 | 
8.2. Testes de AI e isolamento
Teste
 | Resultado esperado
 | POST /api/chat sem sessão
 | 401/403 e nenhuma chamada ao generateWithAI().
 | POST /api/chat com conta sem 18+
 | 403 e nenhuma chamada ao modelo.
 | Conta ativa e autorizada
 | A conversa funciona e persiste no usuário correto.
 | Histórico forjado no corpo
 | Ignorado quando autenticado; visitante não recebe serviço.
 | Usuário A consulta recurso de B
 | 403/404 sem revelar conteúdo.
 | /api/history sem sessão
 | Negado segundo contrato privado definido.
 | Voz e rotas privadas
 | Mesma regra de autorização antes de qualquer processamento protegido.
 | RLS sem contexto
 | Nenhuma leitura/escrita de dados do usuário.
 | 
8.3. Evidências de conclusão
Testes unitários, integração e E2E atualizados e passando em execução recente.
Teste específico demonstra que o visitante não alcança generateWithAI().
Teste de propriedade prova isolamento entre duas contas pela API e diretamente no PostgreSQL com RLS.
Teste prova que o documento/imagem não aparece em banco, arquivos, logs, analytics ou backups após o processamento.
Migrations aplicam em banco limpo e em banco existente sem alterar migrations já aplicadas.
Docker Compose sobe db, migrate, worker e app; worker encerra limpo com SIGTERM; Gate F0 aprovado pelo responsável humano.
Restauração de backup testada; política de retenção e exclusão validada ponta a ponta.
9. Pendências do planejamento maior de memória evolutiva
Esta seção não é parte do login em si. Ela registra pendências que já existem no plano docs/hermes-banco/ e que precisam ser preservadas para a evolução completa da NORTH. O documento de cadastro não substitui esse plano; a identidade e a LGPD precisam ser integradas a ele.
Fase
 | Estado no PROGRESSO.md do ZIP
 | Escopo pendente principal
 | F0 — Fundação
 | Parcial; Gate F0 não aprovado. F0.6 tem código, falta teste real do container.
 | Conferir imagens, ordem de subida, migrations em banco vazio, worker, app e aprovar Gate.
 | FL — Independência do Lovable
 | Parcial; Gate FL não aprovado.
 | Decidir provedor reserva (FL.4b), voz ao vivo opcional (FL.5b), SMTP produção (FL.7b); concluir error reporting (FL.9b) e varredura (FL.12b).
 | F1 — Conversas e sessões
 | Pendente; F1.6 está marcado como comportamento concluído.
 | north_profiles, conversations, sessions, mensagem com metadados, idempotência, UI de conversas, voz marcada, resposta sem esperar memória, arquivar/ocultar/excluir.
 | F2 — LGPD e privacidade
 | Pendente.
 | Inventário, consentimentos, preferências, sensibilidade, orquestrador de exclusão, exportação, correção, logs sem dados pessoais e decisão de criptografia em repouso.
 | F3 — Processamento assíncrono
 | Pendente; worker básico de F0 não equivale ao pipeline F3.
 | ExecutionContext, fila north_jobs, disparo, worker funcional, saúde dos provedores, Memory Writer, extração assíncrona e instrumentação.
 | F4 — Busca híbrida
 | Pendente.
 | Escolher embeddings locais/gratuitos, chunks, chunking, importância, Ingestion Engine, north_search, re-embedding e medição de espaço.
 | F5 — Fatos e proveniência
 | Pendente.
 | north_facts, origem, versões, confiança, modalidade, deduplicação, NLI, ciclo de vida, volatilidade, feedback e migração de north_memories.
 | F6 — Ranking e Context Injection
 | Pendente.
 | Estudo prévio, ranking, portão LGPD, Query Guardrails, MemGPT Manager, Context Injection e remoção da compatibilidade antiga.
 | F7 — RAPTOR e Core Memory
 | Pendente.
 | Resumos por turno/sessão/dia/semana/mês, Core Memory, deltas narrativos, regeneração após exclusão e agendamentos.
 | F8 — Tempo e gatilhos
 | Pendente.
 | Resolver expressões temporais, janela dinâmica, eventos agendados, gatilhos e consultas bi-temporais.
 | F9 — Objetivos e projetos
 | Pendente.
 | Tabelas, estados de objetivos, projetos/marcos, rotinas, contagem regressiva e integração com exclusão/inventário.
 | F10 — GraphRAG
 | Pendente.
 | Taxonomia, tabelas, extração, recuperação, regras de cuidado, grafo de conhecimento e integração LGPD.
 | F11 — Base de PDFs
 | Pendente; pasta de origem depende do humano.
 | Pasta, storage, cofre, ingestão, versionamento e utilização na conversa.
 | F12 — Revisão contínua
 | Pendente.
 | Três gatilhos, fila de revisão contextual, consolidação e comando /revisar.
 | F13 — Arquivamento
 | Pendente.
 | Camadas HOT/WARM/COLD, viabilidade Parquet, exportação fria, resgate, esquecimento e exclusão na camada fria.
 | F14 — Auditoria
 | Pendente.
 | north_audit_log, snapshot diffing, trace_id, auditoria de leitura sensível, login/sessões/limites e retenção.
 | F15 — Backup
 | Pendente; estratégia depende de decisão.
 | Pacote diário, cofre estático, integridade, manifesto, verificação e teste de restauração.
 | F16 — Avaliação comportamental
 | Pendente.
 | Suíte de cenários, avaliador, princípios como critérios, testes de segurança e regressão contínua.
 | F17 — Preparação para produção gratuita
 | Pendente; plano não manda executar implantação nesta fase.
 | Comparar infraestrutura, deploy, rollback, atualizar README/inventário LGPD, decidir saída de dados antigos do Lovable e checklist pós-corte.
 | 
Dependência entre os planos
A F1.1 (north_profiles) é especialmente importante para a autenticação: ela desacopla a identidade da memória do usuário de login. Implementar a verificação 18+ não deve contrariar D13 nem criar FKs de tabelas de memória diretamente para public."user".
 | 
10. Plano de execução recomendado
Ordem
 | Entrega
 | Dependência / saída
 | 0
 | Congelar baseline e confirmar estado Git/Docker.
 | Confirmar quais agentes/commits/migrations estão em andamento; não sobrescrever alterações.
 | 1
 | Fechar desenho jurídico-operacional do 18+.
 | Método confiável, fluxo inconclusivo, contestação, retenção e enquadramento ECA Digital.
 | 2
 | Bloquear acesso anônimo à AI.
 | Corrigir /api/chat e atualizar E2E; não requer esperar o painel administrativo.
 | 3
 | Integrar verificação ao Better Auth.
 | Ticket de uso único, hook de cadastro e conta só após aprovação.
 | 4
 | Proteger todas as rotas e UI privada.
 | Middleware de sessão/status/18+ e testes de bypass.
 | 5
 | Completar perfil e permissões.
 | north_profiles coordenado com F1; roles, status e admin mínimo.
 | 6
 | Concluir F1 e F2 em coordenação.
 | Conversas/sessões e base de privacidade antes de derivar mais memórias.
 | 7
 | Executar F3–F16 conforme gates.
 | Pipeline de memória, busca, fatos, ranking, RAPTOR, graph, arquivo, auditoria e backup.
 | 8
 | Fechar F17 e lançamento.
 | Infra gratuita avaliada, SMTP, HTTPS, backups, rollback, testes e aprovação humana.
 | 
10.1. Regras de coordenação do código
Não alterar migrations já aplicadas; usar uma nova migration sequencial e registrar no plano/progresso.
Antes de editar, verificar git status, branches, commits recentes e arquivos sob trabalho de outro agente.
Fazer commits pequenos por entrega e atualizar docs/hermes-banco/PROGRESSO.md, DECISOES.md e RASTREABILIDADE.md quando aplicável.
Não executar migrations destrutivas nem docker compose down -v sem autorização explícita e backup confirmado.
Não trocar Better Auth nem PostgreSQL por Supabase; a decisão do projeto é Postgres puro + Better Auth.
Não implementar login Google antes de fechar o bloqueio 18+ para todos os caminhos de OAuth.
11. Definição de pronto para o módulo de autenticação 18+
☐ O visitante não consegue acessar /api/chat nem acionar generateWithAI().
☐ Nenhuma conta é criada sem autorização 18+ válida, obtida por método aprovado.
☐ O ticket de cadastro é temporário, de uso único, opaco e validado no servidor.
☐ OAuth/Google, se habilitado, respeita a mesma política de idade e aprovação.
☐ A conta é confirmada por e-mail conforme política de produção.
☐ Sessões podem expirar, ser revogadas e ser encerradas após suspensão ou exclusão.
☐ Todas as rotas privadas aplicam sessão, status, 18+ e propriedade dos recursos no servidor.
☐ RLS continua isolando dados; north_uid() e north_profiles seguem D13.
☐ Não são armazenados documentos, imagens, cópias, selfies, biometria ou dados extras de idade sem necessidade/base legal comprovada.
☐ Política de privacidade, termos 18+, inventário, bases legais, retenção, direitos do titular e resposta a incidentes foram validados.
☐ Testes de cadastro, login, bypass, menor, inconclusivo, ticket repetido, RLS e exclusão passam.
☐ Gate F0, Gate FL e os gates das fases relevantes são aprovados com evidências.
☐ Hospedagem, HTTPS, SMTP, backups e restauração estão definidos e testados antes de produção.
12. Itens explicitamente fora do escopo
Não criar conta de menor, conta de responsável, vínculo parental ou modo infantil.
Não reconstruir cadastro, login, recuperação e sessão que o Better Auth já oferece.
Não introduzir Supabase ou serviço externo de autenticação; o projeto determina PostgreSQL puro + Better Auth.
Não guardar cópias de documentos, selfies ou biometria como atalho para a verificação.
Não liberar chat anônimo, nem mesmo sem persistir histórico.
Não implementar cobrança/plano pago no MVP; apenas preparar a estrutura se aprovada.
Não executar implantação de produção enquanto F17 e os gates de segurança/privacidade não estiverem concluídos.
13. Fontes internas analisadas
Cadastro de usuário - Plano NORTH.docx — planejamento de cadastro, perfis, tabelas e etapas.
NORTH-main (1).zip — snapshot do código e documentos do projeto datados de 05/12/2026.
README.md — stack, execução local, arquitetura, rotas e regras de segurança.
AGENTS.md — decisões do projeto, incluindo Postgres puro e Better Auth.
src/server/auth.ts e src/routes/auth.tsx — configuração atual do Better Auth e interface de autenticação.
src/routes/api/chat.ts, history.ts e voice-config.ts — comportamento dos endpoints da AI/histórico/voz.
src/server/db.ts e db/migrations/0001–0004 — conexão, RLS, autenticação e fundação da memória.
docs/hermes-banco/PLANO.md, PROGRESSO.md, DECISOES.md e RASTREABILIDADE.md — planejamento e estado das fases F0–F17.
Limite desta auditoria
Os estados “existe no código” foram identificados por inspeção dos arquivos. Os resultados de testes mencionados são os registrados em PROGRESSO.md no snapshot de 04/12/2026; não foram reexecutados durante a elaboração deste documento. A conformidade legal e a suficiência do método de aferição 18+ permanecem dependentes de validação especializada.
 | 
