# North — roadmap

## Tela de conversa
- [ ] Unificar falas de voz e texto no mesmo histórico, com blocos separados por pessoa
- [ ] Mostrar só o anel inicialmente; abrir histórico com “Ver conversa” e recolher o anel suavemente
- [ ] Manter a conversa guardada e abrir o histórico na última mensagem, com rolagem automática
- [ ] Atualizar convite para “Toque no anel para falar” e verificar a tela

## Feito
- [x] Personalidade real da North (escutar, organizar, priorizar, direcionar, acompanhar)
- [x] Seguir a direção emocional da pessoa, sem presumir sofrimento
- [x] Respostas variadas, com observação antes da pergunta
- [x] Uma única conversa contínua, com memória
- [x] Histórico e lembranças guardados na conta da pessoa
- [x] Remover o nome North do centro da tela
- [x] Abertura e digitação inicial mais rápidas
- [x] Apresentação "Eu sou a North" só na primeira interação
- [x] Entrada na conta (e-mail/senha e Google)

## Voz em tempo real (foco principal) + texto
- [x] Relé do servidor /api/live (relay, delegação, voz bossa, persona North)
- [x] Hook use-live-voice + adaptador Vite de dev
- [x] Ligar /api/live no servidor e no Vite
- [x] Repaginar o Hero: voz primeiro (anel como botão de chamada, legendas ao vivo), texto como apoio
- [x] Prompt mestre da voz em arquivo separado (src/lib/north-voice-persona.server.ts)
- [x] Voz mais calorosa e viva: energia média e ritmo mais ágil no prompt; timbre bossa (PT-BR feminino)
- [x] Abertura fixa "Oie, tudo bem? Como estão as coisas?" compartilhada pelo prompt e pela chamada
- [x] Reações naturais limitadas a uma por resposta, sem avisos falados de processamento
- [x] Conversas simples respondidas diretamente, reservando delegação para situações complexas
- [x] Relé testado: navegador → servidor → gateway respondendo
- [ ] Chamada de voz com áudio real: só dá para validar num navegador de verdade (o sandbox não tem microfone)

## Landing page mais clean (sem mudar paleta, fontes, anel dourado)
- [x] Abertura: anel com "NORTH" centralizado, bastante espaço
- [x] "Hoje eu tô...": 8 opções centralizadas sem números (Tristeza, Ansiedade, Cansaço, Confusão, Raiva, Esperança, Alegria, Paz)
- [x] Remover grade de 6 valores; manter só "Eu posso respirar aqui." centralizada
- [x] Módulos: só 3 cards (Desabafar, Respirar, Organizar pensamentos), ícones no mesmo estilo; remover "Organizar finanças"
- [x] "Acolher antes de aconselhar": corrigir quebra de linha ("de" sozinha); trocar "princípios estoicos" por "escuta profunda e inteligência emocional"
- [x] Manter seção laranja de apoio (CVV 188, cvv.org.br, SAMU 192) igual
- [x] Remover "O que essa casa te dá" do rodapé
- [x] Mais espaçamento vertical entre seções
- [x] Revisado no celular e no desktop (screenshots)
