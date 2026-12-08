# Plano do agente `northfront` — Front do login

> Pedido do humano (07/12/2026): front do login em **Tailwind CSS e JavaScript**; **o eclipse e toda a identidade do chat permanecem**; **todas as fases reativas, naturais, que não pareçam IA, com pop-ups e sem efeitos parados**; **fases sem travamentos nem nada quebradiço**; **todo erro como pop-up**; **o eclipse reage com animação ao que acontece no login**.
> Regras: `AGENTE.md`. 6 fases (L0–L5), 24 tarefas, 4 paradas 🛑 (Gate L0, L2, L3 e final).

## Ponto de partida (verificado em 07/12/2026)

- **Telas:** `src/routes/auth.tsx` (343 linhas) concentra entrar, criar, recuperar e nova senha; `src/components/north/AgeCheck.tsx` (245 linhas) é a verificação 18+ antes do cadastro (passos em `src/lib/age-step.ts`).
- **Eclipse:** `src/components/north/Logo.tsx` — SVG com coroa (`animate-siri-a`, `animate-siri-c`), disco e aro (`animate-breathe`, `animate-rim`, `animate-rim2`) e o modo `lively` usado quando a North fala. Na tela de login ele aparece com 44 px e **não reage a nada**.
- **Erros:** hoje são um parágrafo de texto parado embaixo do formulário (`message`), trocado de uma vez, sem movimento.
- **Pop-ups:** o `sonner` (avisos) e o `Dialog` do shadcn/ui já estão instalados; o `<Toaster>` (`src/components/ui/sonner.tsx`) **não está montado** em lugar nenhum.
- **Troca de fase:** entrar ↔ criar ↔ recuperar troca o conteúdo de uma vez (sem transição); a verificação 18+ some e o formulário aparece no mesmo instante.
- **Identidade:** tokens em `src/styles.css` (fundo preto, dourado, Figtree/Outfit, `--ease-soft`, `.panel`, `--shadow-glow`) e as animações `ring-pulse`, `ring-spin`, `light-rise`, `veil-out`, `fade-up`, `scan`, `siri-*`.
- **Linguagem atual:** TypeScript (`.tsx`), React 19, TanStack Start, Tailwind 4.

## Fora do escopo

Regras de acesso e servidor (do `northacesso`) · painel do administrador (A4 do `northacesso`) · página inicial, chat e voz (só se provar que **não** mudaram) · novas bibliotecas · produção.

---

## L0 — Linha de base e roteiro do movimento

**L0.1 JavaScript ou TypeScript** 👤. O humano pediu JavaScript. O projeto inteiro é TypeScript, que **é JavaScript com uma checagem a mais**: o navegador recebe o mesmo JavaScript e a pessoa vê exatamente o mesmo resultado. Registrar em `DECISOES.md` as duas opções: (a) manter `.tsx` — a checagem de tipos (`tsc`) continua protegendo a tela mais sensível do produto; (b) escrever o front do login em `.jsx` — perde essa proteção só nesses arquivos e exige ajustar a configuração. **Recomendação: (a).** Em qualquer opção, o estilo é 100% Tailwind e o movimento é CSS + JavaScript do navegador.

**L0.2 Retrato de hoje.** Capturas (computador e celular, 390 px) de **cada fase e cada erro** possíveis hoje: entrar, criar (cada passo do 18+), recuperar, nova senha, link vencido, e-mail não confirmado, senha errada, excesso de tentativas, conta suspensa (com data), conta não liberada, falha de rede. Lista completa em `docs/hermes-front/ESTADOS.md`: fase, gatilho, mensagem atual, de onde ela vem (`friendlyAuthError`, `age-step.ts`, servidor).
*Aceite:* nenhum código de erro conhecido do login fica fora da lista.

**L0.3 Roteiro do movimento** (`docs/hermes-front/ROTEIRO.md`). Para cada fase e cada estado da lista, descrever em palavras simples: o que o eclipse faz, como a tela entra e sai, qual pop-up aparece e com que texto. Inclui o mapa de humores do eclipse:

| Humor | Quando | O que a pessoa vê (proposta) |
|---|---|---|
| repouso | tela parada | respiração lenta da coroa (o de hoje, mais vivo) |
| atento | campo em foco, digitando | a coroa acompanha o ritmo da digitação, de leve |
| pensando | enviando, verificando | o aro gira mais rápido e a coroa pulsa |
| lendo | OCR da CIN e rosto (18+) | um feixe de luz percorre o aro, como o `scan` |
| acolhe | deu certo (entrou, conta criada, maioridade confirmada) | a coroa se abre num anel de luz e a tela seguinte surge de dentro dela |
| hesita | erro que a pessoa resolve (senha errada, campo faltando) | um recuo curto e suave do disco, a coroa esfria e volta |
| espera | limite de tentativas, revisão em andamento, suspensão | a coroa diminui e respira devagar, com a contagem no pop-up |
| fecha | não elegível, conta bloqueada | o eclipse se fecha com calma, sem tremor nem vermelho forte |

*Aceite:* todo estado de L0.2 tem humor, transição e pop-up definidos; nenhum é "parado".

🛑 **Gate L0** — o humano escolhe L0.1 e aprova o roteiro (pode pedir mudanças em qualquer humor).

## L1 — Base de movimento e pop-ups

**L1.1 Tokens de movimento** em `src/styles.css`: durações (rápida, média, lenta), curvas (`--ease-soft` e uma com leve "mola"), e as regras de `prefers-reduced-motion`. Classes Tailwind para entrar/sair de fase.

**L1.2 Ajudante de animação em JavaScript** (`src/lib/motion.ts` ou `.js` conforme L0.1): transições com a Web Animations API que **podem ser interrompidas** no meio (se a pessoa clica de novo, a animação muda de rumo sem pular), e que respeitam o modo de menos movimento.

**L1.3 Pop-ups montados.** `<Toaster>` no `__root.tsx`, com a cara da North: painel escuro, borda dourada sutil, Figtree, entrada que desliza e assenta (sem quicar demais), saída suave, empilhamento sem pulo, botão de fechar, leitura por leitor de tela (`aria-live`). Tipos: **erro** (dourado mais quente, nunca vermelho gritante), **aviso**, **sucesso** e **espera com contagem** (ex.: "tente de novo em 4:59").
*Aceite:* um pop-up de cada tipo, no computador e no celular, com e sem menos movimento; o chat continua igual.

**L1.4 Pop-up grande (diálogo)** com o `Dialog` já instalado, para momentos que pedem atenção: "enviamos um link para o seu e-mail", "conta criada", "pedido de revisão recebido", "conta suspensa até …". Mesma identidade, entrada de dentro para fora.

## L2 — O eclipse reativo

**L2.1 Humores no `Logo.tsx`** por uma propriedade opcional (`mood`). Sem ela, **nada muda** no chat, na voz e no site (teste que renderiza o eclipse sem `mood` e compara com hoje).

**L2.2 Transição entre humores sem salto.** Trocar de humor no meio de outro interpola o movimento (a coroa não "reinicia"). Só `transform`, `opacity` e as cores do próprio SVG.

**L2.3 Reação à digitação** (humor *atento*): a coroa responde ao ritmo das teclas, sem ler nem guardar o que é digitado (só o instante da tecla).

**L2.4 Página de ensaio só local** (`/ensaio-eclipse`, recusada fora do ambiente local), com botões para disparar cada humor, para o humano ver e aprovar.
*Aceite:* todos os humores do roteiro, em sequência e trocados no meio, sem salto; 60 quadros por segundo com o processador 4× mais lento no navegador de teste.

🛑 **Gate L2** — o humano vê a página de ensaio e aprova (ou ajusta) cada humor.

## L3 — Fases sem travamento

**L3.1 Fluxo como máquina de estados** na tela de login (entrar, criar → 18+ → formulário, recuperar, nova senha, confirmar e-mail), num único lugar, sem estados impossíveis (ex.: carregando e erro ao mesmo tempo).

**L3.2 Troca de fase animada**: a fase que sai e a que entra se cruzam; a altura do painel acompanha suavemente (sem pulo); o foco do teclado vai para o primeiro campo da fase nova.

**L3.3 Nada se perde**: o que a pessoa digitou fica ao trocar de fase e voltar; o botão "voltar" do navegador e os links (`?modo=nova-senha&token=…`) levam à fase certa.

**L3.4 Proteção contra clique duplo e rede lenta**: botão responde na hora (eclipse *pensando*), segundo clique não envia de novo, demora maior que 8 s vira pop-up "está demorando…" com tentar de novo; sem internet vira pop-up próprio.

**L3.5 Todo erro vira pop-up.** Remover o parágrafo de erro parado; cada erro de L0.2 aparece como pop-up (L1.3) junto com o humor do eclipse (L2). O campo com problema ganha só um brilho suave e o foco, sem texto vermelho parado.
*Aceite:* para cada erro da lista, captura do pop-up + eclipse; `npm test`, `test:acesso` e e2e verdes.

🛑 **Gate L3** — demonstração ao humano de todas as fases e erros, no computador e no celular.

## L4 — Verificação 18+ com a mesma linguagem

**L4.1 Passos da verificação animados**: começar → foto da CIN → selfie → *lendo* → resultado, com a mesma troca de fase da L3 e o eclipse em cada passo.

**L4.2 Câmera e envio naturais**: moldura que guia a foto, pré-visualização só em memória (AGENTE regra 12), troca de câmera no celular, pop-up claro se a câmera for negada.

**L4.3 Resultados como pop-up + humor**: confirmada (*acolhe* e o formulário surge), inconclusiva (*hesita*, com "tentar de novo" e "pedir revisão"), não elegível (*fecha*), expirou, revisão em andamento (*espera*). Manter os `data-age-step`.
*Aceite:* `idade.test.mjs`, `cadastro-18.test.mjs` e `age-step.test.ts` verdes; capturas de cada resultado.

## L5 — Natural e à prova

**L5.1 Revisão de "cara de IA"**: lista de conferência em `ROTEIRO.md` — sem brilhos genéricos, sem frases de robô ("Ops! Algo deu errado"), sem animação que repete igual como enfeite; textos curtos no tom da North; tempos levemente diferentes entre elementos, como coisas de verdade.

**L5.2 Acessibilidade**: tudo pelo teclado, foco visível, leitor de tela anuncia fases e pop-ups, contraste do dourado sobre o preto, menos movimento conferido em cada fase.

**L5.3 Desempenho**: no navegador de teste com processador 4× mais lento e rede lenta, cada troca de fase sem quadro perdido visível e sem tarefa > 50 ms; medir e registrar os números.

**L5.4 Regressão e prova do chat intacto**: `npm test`, `test:acesso`, `test:db`, e2e, `tsc`, ESLint; capturas do chat, da voz e do site antes/depois, iguais.

**L5.5 Vídeo curto ou sequência de capturas** de cada fase para o humano (em `logs/demo-front/`).

🛑 **Gate final** — o humano aprova o front do login.
