# Lote 3 do dono — testou o 1.3.10 no celular (28/12, 17h40–20h40 UTC)

Resumo dele: "Todos os jogos eu condenei." "Eu tô buscando realismo em tudo." "Todos os modelos vão ter que passar por aquela melhoria drástica" (o nível é o do caminhão). "No próximo APK tem que vir todas as correções que eu pedi." "Se chama game design: tu bate o olho e sabe o que é e o que fazer."

Fotos e vídeos: `U=/root/.claude/uploads/e54d9133-8537-568e-8e68-c111f8896d63/`. Folhas de quadros dos vídeos: `Q=/tmp/claude-0/s/987691710419/scratchpad/dono-1800/<id>.jpg`. **Abra as do seu jogo antes de começar.**
Aparelho dele: Samsung topo de linha, com barra de 3 botões. Deveria estar no Ultra.
Item só vira ✅ com print ou teste automático que prove. Não apague itens: marque.

## 0. Vale para TODOS os jogos
- [ ] G1 Botão do jogo embaixo dos botões do Android e da barra de cima (`6f61c6b1`, `6e21cc0f`). "Corrigir em tudo que é jogo pra nunca acontecer."
- [ ] G2 Um botão em cima do outro: Jangada (`c2f00e3f` pular/mergulhar/fechar), Garimpo (`64502cbe` relógio sobre martelo; `cb1b63da` rótulos empilhados), Noites (`b92ef33f` baú sobre relógio). "Erro gravíssimo que não pode acontecer."
- [ ] G3 Sair pelo botão do meio e voltar: tem que voltar NO JOGO pausado, não no menu.
- [ ] G4 Áudio engasga, estoura e morre (Jangada, Pink).
- [ ] G5 Legenda de abertura pequena embaixo, como em filme. Aberturas rodam deitadas se o celular está deitado; nada de "tudo em pé".
- [ ] G6 Tocar de novo no item selecionado guarda o item (mão vazia).
- [ ] G7 Tela limpa: aviso pequeno no canto, nunca no meio; ação = ícone que se entende num olhar.
- [ ] G8 Som de passo por piso: areia, grama, pedra, madeira, água (chapinha e arrasto).
- [ ] G9 Colisão em tudo: poste, carro, mesa, cadeira, pedra. Nada entra em parede ou chão.
- [ ] G10 Pedra poligonal, grama de "fotinha", arbusto e flor de bola, palmeira ruim (`8b73262c`, Q `8cb7f7f2`, `a0bd1829`). Encontro de pedra com terra em corte seco (`b4839fa3`, `bae6f542`).
- [ ] G11 Água: "cada jogo tu faz uma água diferente". Uma água só, que escoa para o baixo e junta lá, some a grama, sem repetição visível. Casco fechado não tem água dentro (barco, submarino, bunker). Referência de comportamento: vídeo `0724f93f` (Q): rastro na areia, onda na praia que molha e volta, fumaça e poeira que reagem.
- [ ] G12 Menu do hub e dos jogos treme, trava, muda a paleta; o anúncio de baixo achata o menu (`7864742b`, `ee84b4be`, `010d0ae3`).
- [ ] G13 Capas dos jogos feias (Vôlei: "um pau com uma linha"). Capa = cena real do jogo.
- [ ] G14 Tirar do ar: Cava & Fala e Caça. Os melhores jogos aparecem primeiro.
- [ ] G15 Árvore nasce na cara, sombra some no fundo (Garimpo, Q `208e3443`).
- [ ] G16 Todo sistema é módulo que o Estúdio também usa.
- [ ] G17 APK de teste com tudo liberado e dinheiro cheio.

## 1. Noites (`b3046384`, `4467f209`, `db65a840`, `3b0d6099`, `4bc9d4c7`, `b92ef33f`)
- [ ] Ônibus, barracas, comida e bichos da abertura e do jogo mal feitos. Comida com alto detalhe.
- [ ] Toco e tora não têm a madeira da árvore cortada. Corte da machadada: amassado que afunda onde bate, muda a textura, acumula no ponto; a árvore pende e cai para o lado do corte.
- [ ] Baú feio; efeito de brilho feio; machado de caixas na mão.
- [ ] Galho de árvore caída dobra ao encostar no chão, não atravessa.
## 2. Jangada (`c2f00e3f`, `711bec54`, Q `8cb7f7f2` `a0bd1829` `2b36102d`)
- [ ] Água passa por cima e por dentro da jangada a toda hora. A água tem que AFUNDAR onde está o casco.
- [ ] Parede só encaixa no meio; tem que encaixar nas quinas/bordas, com giro. Paredes juntas piscam.
- [ ] Preso dentro da madeira ao cair na quina. Coisas boiando atravessam o casco: devem bater e desviar.
- [ ] Tempestade: a jangada inclina inteira, corta a onda; o jogador e a câmera acompanham o chão.
- [ ] Caranguejo, macaco (tem que ficar na árvore jogando coisa), tubarão que entrou na terra, pinheiro com neve em ilha, "domo" de caverna, palmeiras, pedras em que não se sobe.
- [ ] Onda na praia sem colisão, transparente.
- [ ] Ilhas todas iguais e pequenas, sem vontade de explorar. Ele quer: ilhas diferentes, abrigo com código para descobrir, peça de motor, montar barco/helicóptero, planta que só tem em certas ilhas, medo de atravessar (risco real), abrigo submerso seco por dentro.
- [ ] Pescaria: lançar, fisgar, peixe foge para um lado e o jogador puxa para o outro, não recolher enquanto ele puxa; anzol P/M/G; tolerância por dificuldade.
## 3. Bloop Pink e Mercadinho (`6e21cc0f` `69ae16f8` `c50aeea5` `3184cad0` `81e4ad8a` `3e7d6507` `bd896396` `11de4b14` `937555bc` `8ba9f97e` `fd3c7ade` `6c9520d2` `d67e76b8` `f2a42392` `9c724f30` `970de2dd` `a2f9fb2c` `619a060e`, Q `e525331a` `876259c3` `dd3d43c2`)
- [ ] Mercadinho é OUTRO jogo: fora do menu do Pink, cores próprias, nada rosa. Fábrica também com entrada própria.
- [ ] Vassoura não aparece na mão, sem efeito. Saco de lixo flutua: física, assenta no chão, rola. Pegar 2 (duas mãos). Lixeira feia.
- [ ] Reformar parede é MANUAL (esfregão, rolo, animação), começa caindo aos pedaços e melhora aos poucos. Tirar o botão que paga e pinta metade.
- [ ] Buraco na parede com pixel à mostra: relevo de verdade.
- [ ] Móvel entra na parede ao posicionar. Mostrar no chão a área livre e onde fica o atendente e o cliente.
- [ ] Travas: gastar tudo sem comprar caixa; sem mercadoria; sem troco (moeda de 0,05 não existe e o troco fica negativo). Nunca pode ficar impossível.
- [ ] Tela do monitor torta e solta. Loja fechada não fecha a porta. Dia acaba rápido demais.
- [ ] Casa do dono horrível (cama, porta, corredor, escada). Elevador. Lençol de tecido.
- [ ] Hall pintado de fundo: usar interior com profundidade (cubemap).
- [ ] Caminhão de entrega feio; uma caixa por maçã: agrupar. Carregar pilha de caixas. Caixa abre as abas com animação (osso), por dentro sem estampa, um lado abre torto. Botão de descartar.
- [ ] Café entrou no hortifrúti e não sai: cada móvel aceita seu tipo; dá para tirar. Preços confusos: nome, preço, recomendado.
- [ ] Produtos piscam/somem na prateleira (Q `dd3d43c2`).
- [ ] Caixa registradora em 3D: passar o item no leitor, bip; painel não tapa a tela. Cartão velho passa na máquina, Pix mira o QR (minijogos). Preso no caixa; ladrão rouba. Fechar o caixa com cliente não existe.
- [ ] Ladrão comemora depois de roubar. Gerador com combustível, tomada, interruptor, estoque.
## 4. Garimpo (`64502cbe` `b4839fa3` `28ac9db5` `7b444512` `ff991de7` `bae6f542` `b97b0b4e` `974d0690` `cb1b63da`, Q `208e3443` `80334123` `26dcfa49` `89e9dc59` `1404bfb0` `0402726f`)
- [ ] Abertura: não entendeu a história, bolas de luz feias, água branca, barco sem afundar a água.
- [ ] SEM BOTÃO DE PULAR. Sem corrida ao empurrar o direcional até o fim (trava de corrida).
- [ ] Cai na água e não sai, não nada, perdeu o save. Água vazia por baixo.
- [ ] Sem mapa. "Vizinho pediu ajuda" e não acha nem entende. Começo perdido, chuva e incêndio no 1º dia.
- [ ] Rótulos do comprador empilhados e no meio da tela; carrinho puxado do além; ícone que não corresponde.
- [ ] Barco, cais, tendinha, barraca com frestas, fogueira: refazer.
- [ ] Barranco com textura esticada e quadriculada; ladeira quebrada.
- [ ] Água na mão: não sai do lugar certo (saiu por cima), não junta no buraco, não escorre; sem mira no centro. Balde e carrinho levam mais. Mão com água não pode travar a pá.
- [ ] "Guardar, dividir": dividir com quem? Explicar pelo desenho.
- [ ] "O caminhão ficou tão bom que dá pra fazer um Euro Truck."
## 5. Mundo (`1ba6d137` `b0a65537` `d8834eff` `8b73262c`, Q `e6e6e5eb` `e939faa0`)
- [ ] Grama BRANCA. Nave de bolas. Pedra poligonal que não quebra. Tronco cortado com outra textura. Textura borrada. Ferramenta de papel.
- [ ] Quer mundo REDONDO e realista (terreno suave por baixo da grade), como a primeira versão; não cubos.
- [ ] Miniaturas de item em 3D. Bichos próprios no lugar dos fantasmas. Água que enche, represa e vaza. Mundo plano, semente, pacífico, regras, códigos.
- [ ] Construir veículos com peças (mesmo kit do Garimpo/Noites). Árvore cai e quebra galho nos blocos.
- [ ] Criativo: dois toques no pular = voar (pular sobe, agachar desce, dois toques pousa). Botão de AGACHAR em seta para baixo, em todos os jogos 3D.
- [ ] Servidores como no Minecraft: criar o seu, endereço/código, regras, modos, capa bonita.
## 6. Vôlei (`010d0ae3`, `91fa3dba`)
- [ ] Muita coisa na tela: não vê a bola nem onde cai. Avisos gigantes no meio.
- [ ] Bola passou por cima do teto do ginásio. Câmera de TV não acompanha quem joga atrás.
- [ ] Toque curto no saque não pode passar a bola: tocar cancela, pouca força erra.
- [ ] Torcida gritando, placar no ginásio, juiz na cadeira que levanta a mão, bem modelados. Som do tênis ruim. Replay para todos. Gostou: cor que muda do outro lado, câmera de TV.
## 7. Desastres: ver as duas fotos no lote 2 e `DESASTRES-3.md`.
## 8. Voo (`6f61c6b1`), Monta & Leva ("muito fácil").
## 9. Jogo novo: transportadora com caminhões
Referência SÓ de funções e nível (Truck Simulator Ultimate): prints `5a76a7b6` … `a6abb62c`, `7f054e11` `6a49eb8e` `466b092a` `16579170` `4d9f3d5a` `5cfce3a1` `129cc58e`; vídeos `c09e1933` `1ce742d7` `8d4fceb1` (folhas em `scratchpad/dono-2100/c09.jpg 1ce.jpg 8d4.jpg`). Nome, marcas, logotipos, caminhões, mapa, textos e interface são NOSSOS.
O que ele mostrou, em ordem:
- [ ] Lavagem: lavadora na mão, jato até o ponto mirado, sujeira que sai onde a água bate, porcentagem limpa, caminhão molhado e chão refletindo.
- [ ] Garagem com vitrine: caminhão numa plataforma, gira com o dedo, piso que reflete, barras de potência, torque e tanque, fila de caminhões embaixo.
- [ ] Mural de fretes: carga com desenho, de onde, para onde, distância, valor, botão pegar. Prancheta com três itens marcados ao entregar.
- [ ] Cabine: mãos no volante, painel aceso, para-brisa com gotas e limpador que limpa de verdade, retrovisor que funciona, rádio, luzes por dentro à noite.
- [ ] Estrada: asfalto molhado com reflexo e spray dos pneus, guard-rail, postes, placas, campos plantados, fábricas, trânsito, pedágio com cancela, posto, oficina.
- [ ] Carga especial (barco na prancha, locomotiva, colheitadeira) com carro de escolta de luz girando.
- [ ] Estacionar de ré na doca com linha guia e nota.
- [ ] Empresa: escritório visto de cima, pobre no começo, com salas para comprar e móveis; contratar motorista e secretária; números da empresa.
- [ ] Online: servidores, comboio (sala que espera os outros com contagem), nome sobre o caminhão, conversa.
Tela dele: volante transparente à esquerda, pedais à direita, câmbio, painel de baixo com mapa pequeno no meio.

### Ouro Truck: ordens do dono de 28/12 à noite (a mais nova vale sobre a antiga)
**Fluidez e peso (primeiro)**
- [ ] Viagem só para a frente; estrada montada em fatias, estoque fixo de malhas, zero travadinha. Prova: 10 min a 90 km/h com média, p95, p99, pior quadro e quantos passaram de 33 ms.
- [ ] Limite de trás: placas de PARE fechando a pista ~1 km atrás, sempre seguindo, nunca vistas em viagem (nem no retrovisor), só de quem dirige (não vão para a rede), batida macia.
- [ ] Peso de verdade: torque por rotação, marchas, inércia, freio motor, carga, suspensão por eixo, cabine e carreta que balançam, passo fixo com desenho interpolado.
- [ ] Câmbio automático (padrão), sequencial ou em H, com embreagem opcional. Piloto automático, limite por trecho com placa, multa.

**A. Erros que ele apontou (valem também para o frete do Garimpo)**
- [ ] Lona só se puxa a pé, parado, ao lado da carreta; assenta por cima sem furar carga nem lateral.
- [ ] Asfalto sem padrão repetido a 100 m; granulado, trilha de pneu, remendo raro e irregular; olho de gato que acende com o farol.
- [ ] Nada em cima de nada nem duplicado: cada estado (menu, a pé, dirigindo, chegada) mostra só os seus controles; `toque.mjs` em cada um.
- [ ] Pedais pequenos no canto direito, volante à esquerda, câmbio, piloto e faróis pequenos na borda, como nos vídeos dele; desenho nosso.

**B. Combustível**
- [ ] Consumo por peso, giro e subida; aviso na reserva.
- [ ] Acabou: chama socorro; caminhonete nossa com tanque liga a mangueira e põe até o próximo posto + 15% (conta com a carga e o relevo do trecho). Parado esperando = fantasma.
- [ ] Posto: paga com dinheiro do jogo ou anúncio opcional, tela escurece e volta cheio; minijogo de dosar opcional; bomba atende um por vez, com reserva no servidor e tempo limite.

**C. Rede sem tranco**
- [ ] Caminhão dos outros nunca volta para trás por correção; velocidade da batida é a suavizada; impulso com teto; rede ruim = fantasma; correção nunca cria sobreposição sólida.
- [ ] Composições longas: cavalo + ângulo de cada engate. Testes com rede ruim simulada; tritrem 10 min sem dobrar nem tremer.
- [ ] Perto da base o outro é fantasma; adiante colide; quem tranca a pista vira fantasma sozinho (decisão no servidor).

**Caminhão**
- [ ] Um só chassi + peças em pontos de encaixe (antena, buzina, milha, para-choque, defletor, escape, tanque, saia, retrovisor, roda, pneu, climatizador), a mesma peça em vários caminhões.

### Regras do dono para o jogo de caminhão (28/12, ~21h UTC)
- Nome: **Ouro Truck** (id `ouro`). Caminhão DOURADO bem chamativo na capa e na abertura.
- 3D realista; o foco é a ESTRADA: prédios em volta, posto, saídas, parar onde quiser.
- **Mundo contínuo**: no de referência o mapa vem em pedaços, dá uma travada ao carregar e não deixa voltar. No nosso NÃO: carrega adiante sem travar e dá para dar meia-volta sempre.
- **MUDANÇA (21h50): só para a frente, de propósito.** Não tem volta; o trecho de trás some para o cenário ficar leve. O que não pode é a travadinha. Vale sobre a linha de cima. Limite de trás: ~1 km atrás, placas de PARE que vêm seguindo, nunca visíveis para quem segue viagem, e só valem para o próprio jogador (sem aviso na tela).
- **Física e fluidez**: sente-se o peso; suspensão perfeita, torque, câmbio manual e automático, piloto automático de velocidade, limite de velocidade; imagem lisa como 60 quadros.
- **Caminhão completo por peças** que servem em vários (antena, pneu, tudo), aproveitando os chassis e modelos prontos.
- **Asfalto** com granulado, linhas e olho de gato que brilha à noite no farol.
- **Lona** só a pé, com o caminhão parado, e sem atravessar a carga. **Asfalto** sem padrão repetido. **Pedais e botões** no arranjo e tamanho do jogo de referência; nada sobreposto nem duplicado.
- **Combustível**: acabou no meio do caminho → caminhonete de socorro com tanque, mangueira ligada, põe até o próximo posto e mais um pouco. No posto: pagar ou ver anúncio; tela escurece e volta cheio; minijogo de dosar é opcional; uma pessoa por bomba.
- **Rede ruim**: ninguém fica pulando para a frente e para trás, e encostar em quem está lagado não joga longe. Tritrem estável.
- **Trânsito online**: perto da base o caminhão do amigo é fantasma; adiante tem colisão; quem trancar a pista parado vira fantasma e os outros passam.
- **Online desde o começo** (no outro precisa jogar 3 viagens antes). Personagens são os nossos Bloops; quem não tem nome aparece "Anônimo 1234".
- Botões nos tamanhos certos como no de referência: pequenos, nas bordas, nada gigante, "bate o olho e entende". O visual da tela pode ser muito melhor.
- Usar tudo que já temos: nuvem volumétrica, água, reflexo, frota.
- [ ] Conta: joga e ganha tudo sem login (fica salvo no celular; apagou o app, perdeu, e isso é avisado). Login obrigatório para comprar com dinheiro de verdade, receber presente e não perder o save.
- [ ] Proteção contra trapaça (dinheiro mexido, app modificado): o servidor confere o que vale para ranking, mercado e presentes.
- [ ] **Mundo está atrás do Garimpo e da Jangada em textura, nuvem e água: "é módulos, usou num, reutiliza em todos".**

### Pedido de ~21h20 (28/12)
- [ ] Texturas e modelos no máximo DESDE o começo: "tu gasta meus créditos fazendo caminhão low poly e depois refaz". Menos peças, cada uma já no padrão final; o nível de qualidade baixa em aparelho fraco.
- [ ] Personalização completa do caminhão: costura e cor do banco, volante, espelhos, cor dos números do painel, pneu, roda, motor, potência, ar-condicionado (tempo para desembaçar), acessórios. Estética à venda; mecânica só com dinheiro do jogo.
- [ ] Loja e **passe dos caminhões**.

## 10. Estúdio de criação
Todas as peças dos jogos viram módulos com regras (mundo procedural, loja, veículo, água, bola). "A ideia do jogo é que ele não morra, não dependa só de mim."

---
## Como as frentes trabalham neste lote
1. Primeiro salve o que está solto no seu ramo (commit WIP), depois `git merge` da principal (`git -C /home/user/Bingo rev-parse HEAD`).
2. Ordem: o que IMPEDE de jogar → o que o dono fotografou → resto. Commits pequenos que já entram em APK; avise com hash a cada bloco, em 5 linhas no máximo.
3. Régua visual: `docs/PADRAO-VISUAL.md` e o caminhão do Garimpo. Antes de avisar, abra cada print em tamanho cheio, na mesma posição da foto dele, e compare lado a lado. Se ele reprovaria, você reprova.
4. Economia: a cota é dividida entre todas as frentes. Leia só o necessário, um navegador por vez, prints em folha única, sem relatório longo, sem documentação além de marcar os itens aqui.
5. Tela: use `src/ui/hud3d` e `src/ui/touch`; nada encostado na borda direita ou de baixo sem as variáveis de área segura (`--edge-t --edge-r --edge-b --edge-l`). O teste `scripts/qa/toque.mjs` (botão sobre botão, botão na área do sistema) tem que passar no seu jogo em pé, deitado e tablet.
6. Dono de cada módulo comum (os outros USAM, não copiam):
   - água, fluido, fogo, fumaça, molhado: frente gfx (`src/3d/gfx`)
   - pedra, grama, arbusto, flor, árvore, palmeira, galho que dobra: frente natureza (`src/3d/nature`)
   - bichos com osso e tentáculo, objetos de acampamento, baú, comida: frente modelos (`src/3d/creature`, `src/3d/model`)
   - caminhada, pulo, nado, corrida, som de passo, mira: `src/3d/fpkit` (frente garimpo2 melhora; os outros adotam)
   - parede, porta, tecido, interior com profundidade: frente pink (`src/3d/surface`, `src/3d/model/build.ts`)
   - derrubar, rachar, amassar, furar: frente desastres (`src/3d/break`)
   - Android, área segura, menus, capas, legendas, áudio, hub: principal
7. Nada de marca, personagem ou jogo alheio copiado; referência é só de função e nível.

## 12. Publicar no Estúdio (pedido de ~21h45): prioridade alta, "liberdade total para criar"
**Capa da criação**
- [ ] Modo foto dentro do mapa: câmera voando livre, tempo parado, pontos de luz que o criador coloca e move, lente (zoom, foco), esconder a tela de botões.
- [ ] Editor de foto básico nosso: cortar, girar, brilho, contraste, cor, vinheta, texto e adesivos.
- [ ] Ou enviar do aparelho. Tamanho fora do padrão: a pessoa escolhe **cortar** (move e aproxima) ou **esticar**.
- [ ] Padrão decidido: capa **16:9** (1920×1080, obrigatória) e ícone **1:1** (512×512, sai do corte da capa e pode ser trocado). Mesmos formatos das capas do lobby.

**Aprovação (dono e ADM)**
- [ ] Toda criação e toda atualização tem código e entra na fila de aprovação; a versão aprovada anterior continua no ar enquanto isso.
- [ ] O ADM abre qualquer código e JOGA, mesmo privado, pendente ou reprovado. Para os outros jogadores, código sem permissão responde "Não encontrado ou expirado", sem revelar que existe.
- [ ] Versões V1, V2, V3...: o ADM joga cada uma, compara, aprova uma delas ou volta para uma anterior ("a V1 segue, a V2 não").
- [ ] Reprovar com motivo escrito + foto e vídeo anexados; print direto de dentro do teste, com risco e seta por cima.
- [ ] O criador recebe no próprio app (sino + aviso), abre, vê motivo, foto e vídeo, toca OK, corrige e envia outra versão. Sem e-mail.
- [ ] Conteúdo proibido (+18, violência real, ofensa, dado pessoal): imagem e texto passam por filtro antes da fila; nada aparece em público sem aprovação.
- [ ] Regras checadas no SERVIDOR (papel de ADM, dono da criação, versão), nunca só na tela.

## 11. Lobby, deitado e Tubo (pedido de ~21h20)
- [ ] **Lobby no lugar do menu atual** ("uma reconstrução"): deitado, o Bloop em cena no centro, abas em cima (Jogar, Passe, Loja, Garagem, Amigos), jogo escolhido + JOGAR no canto, e descendo aparecem os jogos em fileiras de capas. Organização como nos lobbies modernos; desenho, nomes e cores nossos.
- [ ] **Os jogos são deitados.** Em pé só o do dedo (Orbit). O app abre deitado; em pé continua funcionando, sem ser o foco.
- [ ] **Tubo**: pouco fluido, rachaduras à vista na roda que gira, difícil de entender. Refazer: malha sem fresta, giro com inércia, regra que se entende em 5 segundos, bem modelado.

- [ ] **Tamanho dos botões em TODOS os jogos** (21h30, com a foto do Noites): pequenos e nas bordas, pela medida dos vídeos dele. Régua em `src/ui/touch/ergo.ts` (HUD_DRAW); `scripts/qa/toque.mjs` reprova quem passar.
- [ ] **Todos os animais de todos os jogos** com a modelagem nova (tubarão, kraken, peixes de pescaria, vaca, coelho, tudo). Uma base de ossos por tipo, com níveis de detalhe.
- [ ] **Mundo: comida ao alcance.** O coelho fugia para sempre; tem que dar para pegar. Animais mansos, arbusto com frutinhas e pesca perto do início.
- **Ritmo** (22h20): todas as frentes ligadas até o fim do limite de uso; cada parte pronta entra logo na principal e no APK.

### Ouro Truck: sistema visto nos vídeos dele, quadro a quadro (28/12, 22h10) — VALE SOBRE O QUE ESTIVER ACIMA
Ele quer o MESMO sistema e a MESMA arrumação de tela. Nomes de empresa, marcas, logotipos, caminhões, textos e desenhos são NOSSOS. Quadros em `scratchpad/tref/S*.png`.

**1. Tela da empresa (deitada).** Topo: rosto e caminhão do jogador, roleta de prêmio, abas `Fretes · Oficina · Empresa · Online`, loja e dinheiro. Esquerda: nome da empresa, nível, cartão de objetivo com barra e prêmio (comprar escritório, completar rotas, comprar veículo), que alterna com cartão de evento. Atrás, o caminhão dele em 3D. Rodapé: faixa correndo com números da empresa (motoristas, rotas dos motoristas, veículos, km, tempo). Canto: ver anúncio e ganhar dinheiro.
**2. Mural de fretes.** Linhas baixas que rolam: desenho da carga no palete, empresa, carga, km, origem → destino, valor, `Pegar`. Valor cresce com km e tipo de carga. De curtas (13 a 21 km) a muito longas (3.600 km). Linha dourada = carga especial que paga o dobro. Linha com bonequinhos e número = comboio, quantos já esperam.
**3. LEILÃO.** Abaixo dos fretes diretos: linhas com relógio (bolinha vermelha com segundos), etiqueta vermelha com quem ganha agora e o lance, botão azul `Dar lance`. Outras transportadoras (robôs, e amigos no online) cobrem o lance; no fim do relógio, quem ficou na frente leva. É para disputar pela empresa: ganhou o leilão, o frete é seu ou de um motorista seu.
**4. Antes de sair.** Janela Clima: hora (dia/noite/aleatória) e tempo (sol/chuva/aleatório), `Jogar`. No comboio: sala com carga, destino, km e ganho à esquerda; à direita jogadores com empresa e caminhão; contagem de 45 s e `Cancelar`.
**5. Funcionários.** Contratar motorista (rosto, nome, nível, salário, qualidade), dar caminhão e frete; ele faz a rota sozinho, inclusive com o jogo fechado (conta por horário, teto de 8 h), traz dinheiro, às vezes atrasa, multa ou avaria. Sobe de nível. Escritório maior = mais vagas. Secretária aumenta o que rende.
**6. Tela de dirigir.** Esquerda em cima, coluna de botões pequenos: pausa, câmera, trocar vista, motorista, carga (foto ao lado da pausa quando fora da cabine). Volante transparente embaixo à esquerda. Direita, de cima para baixo: espelho, câmbio (R/N/D deslizante), engate da carreta, e em arco freio de mão, piloto, retardador; pedais no canto, freio largo e baixo, acelerador alto e fino, cinza transparentes. Centro embaixo: régua pequena (setas, limpador, farol) que abre num painel com mapa e rota laranja, km restantes, velocidade, música, ar, pisca-alerta e combustível. Volta a fechar sozinha.
**7. Estradas ("imagens das estradas"):** pista dupla com canteiro, guard-rail, meio-fio pintado, postes, pórticos de placa, cabines de pedágio com cobertura, pátio de carga molhado, oficina, trevo; asfalto molhado que reflete céu e farol, névoa, spray dos pneus. Folha de prints da estrada para ele ver.
**8. Vidros (ordem nova, "realista demais"):** gota que bate, junta, escorre com a gravidade e com o vento da velocidade; vidro embaça por dentro com chuva/frio e o ar limpa aos poucos de baixo para cima; limpador varre de verdade e deixa filete; **vidro da porta sobe e desce**: a borracha tira os pingos grossos da parte que entrou na porta, sobra umidade fina em degradê, e a chuva vai pingando de novo por cima. Vidro aberto = som de fora mais alto e chuva entrando de leve. Para-sol que abaixa.
**9. Espelhos** funcionando (dois laterais, e o botão que mostra o espelho na tela). Tudo com nível de qualidade: precisa correr em Android comum.
**10. Mundo procedural e leve:** cidades, estradas, milharal, postes e morros gerados, sem modelar terreno à mão, como a linha reta do Lenhadores. Tráfego inteligente: pisca, troca de faixa, freia, para no sinal e no pedágio.
**11. Celular no painel (ideia dele).** O telefone preso no painel funciona: mostra o mapa da rota e avisa como um app de trânsito, com nome e desenho nossos. Perto de radar: dois apitinhos, desenho do radar crescendo no celular, limite e distância contando (`500 m`); fica vermelho se passar do limite. Também avisa acidente, obra, buraco, polícia, posto e pedágio. **Radar de verdade na pista:** poste com câmera, placa antes, faixa no chão, flash e multa pequena se passar acima do limite (a multa sai do frete). Fora da cabine, o mesmo aviso aparece pequeno ao lado do painel. Toque no celular: liga, desliga ou muda o som.
**12. Distância.** `1 por 2` nos fretes curtos: 20 km no papel = 10 km dirigidos. Nos longos a conta encurta mais (teto de uns 35 a 40 min de direção), com viagem salva em qualquer ponto.
**13. Cargas "várias e legais".** Comuns (leite, frutas, móveis, madeira, tubos, carros na cegonha…) e ESPECIAIS na prancha: iate, máquinas do Garimpo, locomotiva, colheitadeira, turbina. A especial leva **carro de alerta atrás** com luz girando, às vezes viatura na frente; anda mais devagar e paga o dobro.
**14. Menu e sala iguais à arrumação do vídeo:** jogadores entrando um a um com rosto, empresa e caminhão, contagem em cima, carga grande à esquerda.

---

# Retorno do dono de 28/12 à noite (jogou o APK 1.3.11/1.3.12)

Só marcar ✅ com print ou teste. Regra dele para tudo: fino, pequeno, na borda, nada em cima de nada, e objetos seguindo o chão.

## Comum a todos os jogos
- [ ] C1 (zona reduzida em 2d44d5b; botões do Pink com a equipe) Zona do controle de andar grande demais: rouba o toque dos botões redondos ao lado da barra. Botão sempre ganha do controle.
- [ ] C2 (avisos comuns menores em 2d44d5b; falta o rótulo da ilha e os do mundo) Avisos menores, mais finos e mais altos (o "Ilha tropical" ficou gigante). Rótulos do mundo também.
- [ ] C3 Barras de vida/fome/sede bem mais finas. Ícone do item sempre tirado do modelo 3D.
- [ ] C4 Terceira pessoa igual em todos os jogos; o boneco não pode ficar atrás do HUD. Referência de movimento: a Fábrica do Bloop Pink ("melhor que dos outros").
- [ ] C5 Correr empurrando e travando o controle para a frente.
- ✅ C6 Botão de amigos atrapalha e muda de lugar: fixo, pequeno, na borda. **(posição medida jogando a Jangada: muda uma vez do menu para o jogo e não sai mais)**
- [ ] C7 Tudo que fica no chão segue a inclinação do terreno (caranguejo, baú, flor, grama, objetos), e as patas pisam no lugar certo.
- [ ] C8 Tocar de novo no item escolhido esvazia a mão: ele não gostou na Jangada. Não esvaziar no segundo toque.

## Lobby
- ✅ L1 O anúncio cobre o rodapé e a última fileira (vídeo b0751157): a lista precisa de espaço embaixo do tamanho do anúncio. **(2d44d5b: print com anúncio falso de 60 px; ao rolar o anúncio sai)**
- [ ] L2 Capas que faltam: mostrar a miniatura do jogo, nunca um desenho genérico.
- ✅ L3 Primeira tela do apelido: botão verde cobre as sugestões. **(2d44d5b: duas colunas deitado, print 915x412 e 412x915)**

## Bloop Pink e Mercadinho
- [ ] P1 Loja de móveis no tablet: 3 colunas; a última é um painel fixo com o item em 3D (girar e dar zoom), Comprar embaixo e "ver em tela cheia" com voltar. Mesmo esquema do painel de fabricar da Jangada, em 3D.
- [ ] P2 Cofre não encaixa na grade verde/vermelha.
- [ ] P3 Lixeira de reciclagem: refazer o modelo, está flutuando; pode ficar fora da loja; poder mudar de lugar.
- [ ] P4 Prateleira com lugares fixos e prévia de onde o produto vai ficar (pesquisar como o gênero faz).
- [ ] P5 Tropeçou e a caixa atravessou a parede: item nunca atravessa; se cair no vazio, volta na frente do jogador. 200 caixas têm de rodar leve. Produto no lixo por engano: desfazer.
- [ ] P6 Segurar o dedo num móvel: mover, girar, editar, guardar. Caixa virado errado faz o cliente ir para trás da parede: avisar e não deixar.
- [ ] P7 Atender ainda está ruim: refazer.
- [ ] P8 Cena de abertura da Fábrica é fraca.

## Jangada
- [ ] J1 Areia da praia piscando com a água e borda serrilhada em quadradinhos (vídeo ba17a752).
- [ ] J2 Fundo do mar com algas e plantas 3D bonitas; naufrágio: mergulhar empurra para cima e não deixa pegar nada.
- [ ] J3 Base das árvores da ilha e palmeiras: usar as novas.
- [ ] J4 Rei caranguejo: dá para entrar dentro dele, não anda, afunda ao virar. Bater nele começa luta de chefe e perde o comerciante.
- [ ] J5 Barco cheio de água por dentro. "Barco de montar" refeito do zero, peça por peça.
- [ ] J6 Purificador e todos os objetos de colocar: refazer; os atuais viram versão de longe.
- [ ] J7 Morrer na jangada: itens num baú marcado, encaixado na jangada ou boiando do lado; depois de uns 10 minutos enche de água e afunda, e só mergulhando.

## Desastres (gostou: tornado, lava, destruição, cidade, rajadas de areia, tijolo por dentro)
- [ ] D1 Tornado piora de perto. Abertura antiga fraca. Tela preta longa depois do desastre.
  - 29/12: feito e visto em print: tornado e abertura novos; montar a Cidade caiu de 11,1 s para 2,2–2,5 s. Falta medir a troca de rodada no aparelho.
- [ ] D2 Escada difícil de subir e dá para subir por trás de cabeçada; vão entre o 1º e o 2º andar; texturas piscando entre prédios; galho entrando em prédio; cortina com textura de parede e sofá de concreto; vigas com vão.
  - 29/12: feito: faces piscando de 179 para 25 m² na Cidade, copa afastada de parede, vão embaixo das escadas fechado. Prova das subidas passou em Cidade, Vila e Deserto. Falta procurar vão entre vigas e galho em prédio em todos os mapas.
- [x] ✅ D3 Impacto abre cratera no chão, sem mancha preta flutuando.
- [x] ✅ D4 Fonte de "Próximos Desastres" e ícones de escolha feios. Mapa do deserto é o mais feio.
- [x] ✅ D5 Lava queima e derruba árvore e madeira.
- [x] ✅ D6 Terremoto: abre fenda (cair dentro, ou lava embaixo) ou objeto cai em cima. Nunca morrer só pelo tremor.
- [x] ✅ D7 Cabeça no teto/veículo faz atravessar o piso; veículo em piso que cai sumiu: tem de cair e esmagar.
- [ ] D8 Deserto: miragem de calor, vento dobrando todas as plantas, areia acumulando e cobrindo, menos visibilidade fora. Cinza parece neve.
  - 29/12: deserto e tempestade novos vistos em print. Falta ver em tela a miragem, o vento nas plantas e a cinza do vulcão.
- [x] ✅ D9 Tsunami: parte de trás sem textura, pisca, atravessa telhado; tem de empurrar o jogador. No fim parecia travado.
- [ ] D10 Raio atravessou 3 ou 4 estruturas: bloquear e quebrar aos poucos. Dá para atravessar janela de vidro. Boneco mole ao cair.
  - 29/12: raio, meteoro e laser param na primeira estrutura (teste). Falta ver em tela o boneco mole e testar a janela.

## Ouro Truck (prioridade 1: "tem que investir bastante nesse jogo")
- [ ] O1 (pronto em wip/viagem, viagem inteira por toque repetida por mim; falta juntar e celular real) Caminhão não dirige sozinho: automático só de VELOCIDADE, com + e −.
- [ ] O2 (pronto em wip/viagem, viagem inteira por toque repetida por mim; falta juntar e celular real) Física: suspensão e cabine mexendo, peso, ré que funciona. Montanha é sólida.
- [ ] O3 Batida amassa; dano pesado chama guincho (pago ou por anúncio), senão acaba a viagem.
- [ ] O4 Som de motor de verdade, com licença livre (anotar a origem).
- [ ] O5 (pronto em wip/viagem, viagem inteira por toque repetida por mim; falta juntar e celular real) No destino caía no vazio: chegar num galpão com lugar para estacionar.
- [ ] O6 (pronto em wip/viagem, viagem inteira por toque repetida por mim; falta juntar e celular real) Posto alcançável, com pátio de asfalto ou bloquete elevado; tudo assentado no chão.
- [ ] O7 Animações de carregar do Garimpo, melhoradas. Sozinho: pega o caminhão, engata a carreta. Online: todos nascem lado a lado, carregados e engatados, sem um dentro do outro.

## Garimpo
- [ ] G1 Loja: ao rolar, texto e preço viram fantasma por cima; textos borrados; botão de amigos em cima dos cartões (vídeo 00b403a7).

## Voo
- ✅ V1 Avião não obedece (esquerda, direita, subir, descer); a primeira versão funcionava. **(2d44d5b: teste voo-longo seção 6, quatro sentidos com comandante, automático e na mão; falta celular real)**

---

# Retorno do dono de 29/12 (madrugada)

## Vale para TODOS os jogos
- [ ] T1 "Não é só Jangada": todos os objetos, itens, ícones e menus de todos os jogos refeitos no mesmo nível, com os módulos comuns. Nada de objeto de papel, ícone chapado ou menu diferente em cada jogo.

## Mundo ("o pato feio", "tá um lixo", "graça nenhuma"; ele diria para excluir) — REFAZER
- [ ] M1 Tirar o carrinho do começo (item vermelho na barra de quem entra). Veículo só depois de construir, com o kit comum.
- [ ] M2 Chão é um tapete verde liso e borrado: relevo suave, capim, pedra, terra, trilha, água, nuvem e luz dos módulos comuns (src/3d/gfx, nature, surface).
- [ ] M3 Ferramentas, mão, itens e ícones em 3D (machado e picareta de papel saem).
- [ ] M4 Tela de jogar e menus iguais ao padrão novo: menor, nas bordas, sem desenho grosso.
- [ ] M5 Ter graça: objetivo claro nos primeiros 5 minutos, descobertas perto, perigo, construção gostosa e recompensa.
- [ ] M6 Bichos, comida perto, água que enche e vaza (listas antigas da seção 5 continuam valendo).


## Mundo: TUDO o que um jogo de blocos tem, e mais (dono, 29/12)
Lista de assuntos lida em 29/12 na wiki pública do gênero (categoria "Gameplay"), em /home/user/ref-mundo/assuntos.txt. Fazemos o TIPO de sistema; nunca nome, criatura, textura, som, texto, receita ou interface de outro jogo.
- [ ] M9 Textura sem repetição, por conta com X, Y e Z: cada bloco natural (grama, terra, areia, pedra, cascalho, neve, folha) gira 0/90/180/270 e espelha conforme a posição, sempre igual ao voltar e igual para todos no online, sem salvar nada. Tábua, tijolo e bloco com direção não giram. Sem costura entre vizinhos. A mesma conta desloca planta e pedrinha e varia o tamanho.
- [ ] M10 Corpo: andar, correr, agachar (não cai da beira), rastejar, pular, nadar, escalar, sentar, deitar, voar no criativo, montar, terceira pessoa.
- [ ] M11 Vida e comida: coração, fome, cura, dano por tipo (queda, fogo, afogar, frio), itens guardados onde caiu, dificuldade e modo pacífico.
- [ ] M12 Luta: tempo de golpe, arco, escudo que bloqueia, empurrão, duas mãos, armadura por material, durabilidade e conserto.
- [ ] M13 Fabricar: mochila, bancada, livro de receitas, forno (fundir e cozinhar), ferraria, bancada por profissão, níveis de material.
- [ ] M14 Magia nossa: experiência, encantar com níveis, poções e efeitos com tempo.
- [ ] M15 Roça e bicho: plantar, irrigar, colher, criar, amansar, montar, pescar; escavar ruína.
- [ ] M16 Energia e máquinas: fio, alavanca, botão, placa, porta, pistão, sensor, trilho com carrinho, funil; circuito que funciona de verdade.
- [ ] M17 Mundo vivo: luz por bloco, dia e noite, clima com raio, água e lava que correm, neve que junta, metal que oxida, explosão, fogo que espalha.
- [ ] M18 Criaturas: surgem conforme luz e bioma, fogem, brigam entre si, viram outra, aparecem equipadas; patrulha, ataque à vila em ondas, chefes com barra.
- [ ] M19 Vila: moradores com profissão, troca, defesa, reputação; baús com achado por raridade.
- [ ] M20 Outras dimensões com portal nosso, estruturas, câmaras de desafio, mapa com pessoas, conquistas com aviso.
- [ ] M21 Mundo e amigos: criar com regras, semente, servidor próprio, proteção do início, lista de servidores, emotes, placar.
- [ ] M22 Pacotes de textura e roupa, kits de construção (publicar pelo Estúdio, com aprovação).
- [ ] M23 O "muito mais": veículo montado peça por peça, oficina, relevo macio, água com volume, construção por projeto. É o que só o nosso tem.
## Ouro Truck
- [ ] O8 Mural VIVO: fretes somem quando alguém pega ou vence o prazo, entram novos, lances e contagem mudam na hora, sem recarregar. No online é o mesmo mural para todos, vindo do servidor.
- [ ] O9 Sala de espera: entra no frete, fica na sala vendo os jogadores entrarem um a um; encheu (6, como no vídeo dele), começa na hora; se não encher, começa no fim da contagem de 45 s. É o padrão online de todos os jogos.
- [ ] O10 Lavar o caminhão (jato na mão, sujeira sai onde a água bate, % limpo) e o resto que aparece nos vídeos.
- [ ] O11 O jogo abre na tela da empresa. O caminhão nunca começa de ré nem anda sozinho: começa em D, parado, com setas verdes até a carreta.

## Ordens da mesma madrugada (29/12, segunda leva)
- ✅ O12 Desfoque de movimento borrava a cabine, o GPS e as mãos: agora só o mundo de fora borra (`Post.still`), e por fora do veículo não borra nada. Vale para Ouro Truck e Garimpo. **(repetido na velocidade, qualidade Alta, antes e depois; falta celular real)**
- [ ] O13 Botões finos, achatados e apertados: "Abastecer" e a barra de velocidade grandes demais. Medida do vídeo dele: barra fechada = 16% da largura e 6% da altura (a nossa tem 33% e 17%); piloto = um botão redondo só. A área de toque pode ser maior que o desenho.
- [ ] O14 Cabine com função para tudo: tocar no painel, chave, rádio, ar, vidro, limpador, luz e GPS faz acontecer; interior no nível dos vídeos.
- [ ] C9 Câmera 360 comum a todos os jogos: gira para qualquer lado, macia, com peso, encosta nas coisas e nunca entra nelas (o melhor do vídeo dele).
- [ ] M7 Reutilizar: um machado só, o 3D que já existe (`src/3d/model/camp.ts`), mudando textura e dano por material. O mesmo para toda ferramenta, em todos os jogos. Nada de criar outro.
- [ ] M8 Nado do Mundo refeito com o módulo comum de água.
### Som (S)
- [ ] S1 Música só em tela de início, menu, sala e abertura; cada jogo com a sua. Durante o jogo: nenhuma música. Exceção: Banda, que é jogo de música.
- [ ] S2 Rádio do veículo ligado: a música do jogo para.
- [ ] S3 Efeitos gravados, com licença livre: motor, pneu, freada, seta, carro passando, cidade, gente conversando sem se entender, vento, chuva, água, bichos.
- [ ] S4 Som inteligente: dentro da cabine, casa ou caverna abafa o de fora; vidro aberto deixa entrar; eco conforme o lugar; embaixo da água, surdo.
- [ ] S5 Passos refeitos com gravação, por piso (grama, terra, areia, pedra, madeira, metal, neve, água rasa, funda): "dá nos nervos".
- [ ] S6 Quebrar, colocar e bater em bloco, por material; sons de menu, de animação e de câmera.

## Ouro Truck: APLICATIVO PRÓPRIO (ordem de 29/12). Continua também dentro do Bloop World, em versão menor
- [ ] A1 APK só do Ouro Truck, instalado ao lado do Bloop World (`com.teamross.ourotruck`), com nome, ícone, abertura e lobby próprios, sem nada do Bloop. APK de teste assim que rodar.
- [ ] A2 Personagens REALISTAS e nossos: caminhoneiro "tiozão", outros motoristas (homens e mulheres, idades e tons variados), secretária, mecânico, frentista, cliente. No Bloop World continuam os Bloops.
- [ ] A3 O personagem aparece ao lado do menu, com o caminhão; retrato de cada motorista na lista, na sala e na contratação.
- [ ] A4 Escritórios: do pobre ao grande, com salas, móveis e gente trabalhando.
- [ ] A5 Modo CARREIRA que funciona inteiro sem internet: nível, objetivos, frota, funcionários, escritório. Online é opção.
- [ ] O15 Direção melhor; GPS no painel ao lado do volante, como no vídeo; botões sem sombra; faixa de distância apertada e transparente.
- [ ] P10 Pink: abrir a caixa fica escondido atrás da barra de itens. Trazer para o meio da tela, com mãos, fita e abas. (2ª cobrança)

## Ouro Truck: O BRASIL (ordem de 29/12). Só no aplicativo próprio; o do Bloop World fica como demonstração
- [ ] B1 Mapa do Brasil com o desenho do país. Primeiras cidades: Santana do Livramento (fronteira), Rosário do Sul, Santa Maria, Porto Alegre; depois as 27 capitais.
- [ ] B2 Dá para sair da fronteira e subir até o Acre. Mostrar os quilômetros da viagem.
- [ ] B3 Estradas reconstruídas por nós, com as curvas e o relevo das de verdade como base (dado aberto, com crédito).
- [ ] B4 Cada bioma com a sua cara: Pampa, Mata Atlântica, Cerrado, Pantanal, Caatinga, Amazônia.
- [ ] B5 Não se entra na cidade: passa-se na frente. Placa, trevo e, no meio do trevo, o NOME DA CIDADE em letras 3D; casas geradas ao fundo e um ponto de referência que a pessoa reconheça ("nossa, que legal").
- [ ] B6 Casas e cidades geradas por regra, ao estilo de um simulador de voo, visto da estrada.
- [ ] B7 Todo tipo de caminhão; 10 modelos de volante; cor de tudo por paleta (fosca, metálica, perolada, com segunda cor no reflexo), inclusive por dentro.
- [ ] B8 Caminhão limpo tem de valer alguma coisa (proposta em docs/OURO-BRASIL.md).
- [ ] B9 Multa sem pagar: não sai do estado (posto fiscal na divisa).
- [ ] B10 A mega viagem também online, em comboio; e viagem aleatória.
- [ ] B11 A viagem gigante cruza o Brasil PELO MEIO, da fronteira (Santana do Livramento) até Boa Vista, nunca costeando nem saindo do país. Medido pelas BRs: uns 7.307 km.
- [ ] B12 Só as BRs famosas, não todas as estradas: uma rede que liga todas as capitais; atalho é escolha nossa. No Rio, passar pela beira do mar (Copacabana).
- [ ] B13 Mural sempre com 5 fretes de tamanhos misturados: 2 grandes e 3 menores (média, pequena e bem pequena, como a de 21 km do vídeo dele), trocando em tempo real.
- [ ] B14 Frete com coleta em mais de um lugar: sai de Livramento, em Palmas pega a segunda parte (vira bitrem) e segue até Boa Vista.
- [ ] B15 Transamazônica: barral com a física de lama do Garimpo. Temporal atola e enche; esperar a água baixar ou arriscar; reduzida; guincho em árvore ou em outro caminhão; online, um puxa o outro; sozinho, dá para sair tentando.
- [ ] A6 Escolher o personagem entre muitos PRONTOS (sem montar peça por peça). O escolhido nunca aparece como funcionário para contratar.
- [ ] A7 Funcionário faz a viagem pela pessoa: leva o DOBRO do tempo dela, corre com o celular desligado e, ao voltar, está concluída ou mostra quanto falta. Vários ao mesmo tempo, mas cada um precisa de um caminhão livre: 10 funcionários e 2 caminhões = 2 viagens. É para isso que servem os escritórios.

## Ouro Truck: a SERRA, a mecânica e o PX (ordem de 29/12; fotos de referência 832d9339, 554e704c, a305ece2, 4915afcf, 12421814, 604e0979)
- [ ] S7 Subida pesa: carregado, o caminhão perde velocidade e pede marcha; hoje sobe a serra correndo demais.
- [ ] S8 Descida: freio esquenta, solta fumaça, perde força e pode falhar; freio motor e marcha baixa seguram. Caminhão velho com supercarga é arriscado, e o jogo avisa antes.
- [ ] S9 Área de escape: só funciona como tal quando o caminhão está mesmo sem freio. Entra na caixa de brita, afunda, fumaça, câmera de cinema; o guincho tira, troca pneu, conserta, e a viagem segue.
- [ ] S10 Temperatura do motor: água do radiador e óleo gastam na viagem longa; abrir o capô e completar com o galão, vendo o motor.
- [ ] S11 Tela de diagnóstico: caminhão de lado com o capô aberto, bolinhas nas peças, estado e níveis de cada uma.
- [ ] S12 PX (rádio) no lugar do bate-papo por voz: botão com o desenho do PX, só duas opções, Próximos e Geral (sem limite). Longe não abaixa: falha e chia até sobrar só o chiado. Dá para desligar ou aumentar a potência.
- [ ] S13 Pedágio, túnel, serra e placas como nas fotos.

## Jangada: barco furado
- [ ] J8 Tiro, pedra ou bicho abre buraco no casco no ponto certo; a água entra por ali e enche; tábua e martelo tapam; balde joga a água fora; cheio demais, afunda.

## Capas (ordem de 29/12)
- [ ] L3 11 capas do dono, sem gerar versão nova: fabrica, rally, orbit, tycoon, band, floresta, cor, lugar, desenho, studio, cinema. 16:9 Full HD, título e botões por cima como peças separadas, sem cortar. AS IMAGENS NÃO CHEGARAM: nesta mensagem vieram só as 6 fotos do caminhão. Pedidas de novo.

## Retorno do dono sobre a cabine (29/12, print c-1.jpg): REPROVADA
- [ ] O16 Braços e pulsos quebrados na direção: refazer com mão, pulso e braço em linha, ou esconder os braços.
- [ ] O17 GPS feio: refazer como aparelho de verdade, limpo e nítido.
- [ ] O14 (mudou) A cabine NÃO é interativa: a pessoa toca só nos botões da tela; o painel apenas acompanha.
- Uso do chat em 93%: equipes salvaram e pausaram, menos viagem e aplicativo próprio. Retomar por SendMessage; cada uma anotou o próximo passo no seu documento.
- [ ] S14 Segredo do trânsito (dono, 29/12): carros mudam de cor e nunca têm cor chamativa, para ninguém ver repetição nem defeito. Feito em src/3d/road (fleetColor, repinta ao voltar); falta ver rodando na estrada. Vale também para casas, roupas e caminhões parados.

## Mapa completo de verdade (dono, 29/12)
- [ ] B16 Mapa do Brasil inteiro rodável. O dono mandou um mod de mapa do ETS2 como base: NÃO usar (modelos e texturas de terceiros); reconstruir com dados abertos e modelos nossos.
- [ ] B17 Nada de cena só para vídeo: "anuncio lá o negócio, chega na hora é uma merda". O que o anúncio mostrar tem de ser o jogo todo.
- [ ] B18 Muito bioma, cada um com cara própria, e muita coisa acontecendo em cada região.
- [ ] B19 Nuvem volumétrica e todos os efeitos do módulo comum no Ouro Truck.
- [ ] O16 (reprovado 2x) Punho na direção. Braços atuais saem do jogo; voltam os do tiozão (src/3d/people), só depois de conferidos ampliados.
- [ ] O18 Volante feio: refazer como volante de caminhão de verdade.

## Caminhão arqueado, skins e editor (dono, 29/12; fotos em scratchpad/gts, só referência)
- [ ] K1 Suspensão arqueada: traseira alta, frente alta, baixo; a pessoa monta e regula por eixo. Muda a física (centro de gravidade, freio, tombamento) e a blitz.
- [ ] K2 Caminhões do tipo das fotos, com desenho e nome nossos: cara-chata moderno, cara-chata antigo, bicudo redondo antigo, bicudo quadrado; carroceria de madeira, caçamba, baú, graneleiro com lona, prancha com trator.
- [ ] K3 Para-barro (a faixa de trás com coisa escrita): várias opções prontas e personalizado.
- [ ] K4 Editor tipo editor de foto: camadas de texto, emoji, adesivo, faixa, degradê e textura no baú, cabine, para-barro, para-brisa e tampa traseira. Sem importar foto.
- [ ] K5 Pacotes de textura (skins): biblioteca nossa, salvar, trocar por código com amigo e loja. Conteúdo dos outros passa por filtro e aprovação.
- [ ] K6 Lavar no posto, num canto, com a lavadora de pressão, amigos em volta a pé.
- [ ] K7 Avaliação de jogador de outro jogo: retrovisor nítido; abrir o mapa e ver as empresas por perto; frete salvo ao sair e voltar (o nosso já guarda a viagem; provar no aparelho).
- [ ] K8 Mercado de frutas tipo CEASA, posto com calçada de pedra, ponte de madeira, restaurante de beira de estrada.

## Carreira, oficina, concessionária e escritório (dono, 29/12, 4 vídeos e 2 fotos; quadros em /home/user/ref-ouro, só referência)
Mesmo sistema e mesma arrumação; marcas, nomes, logotipos, caminhões, textos, sons e desenhos NOSSOS.
- [ ] E1 Começo da carreira: criar empresa → estado e cidade da sede (as nossas cidades) → escolher o motorista pelo rosto → logotipo e cor → nome. O nome e o logotipo aparecem na fachada, no caminhão e na lista online. Continuar carreira salva.
- [ ] E2 Oficina no pátio, com o caminhão real girando no dedo e a câmera indo à peça escolhida: rodas (roda, pneu, porca, cor), pintura (prontas e cor nova), para-choque e quebra-mato, luzes, skins, acessórios da cabine (caneca, óculos, dados, chaveiro, bonecos, rádio), GPS (modelos), bancos, mãos e pulseiras do motorista, buzina, som do motor, placa com texto. Tudo com preço, `Comprar` / `Usar`, e a peça aparece na hora no caminhão.
- [ ] E3 Concessionária: salão grande de dois andares, vidro, piso que reflete, portão, escada, sofás com cliente, balcão, refletor no chão, caminhão no tablado com farol aceso. Ficha com barras (potência, torque, tanque, consumo), preço, fileira de caminhões embaixo, foto e girar. Mercado de usados.
- [ ] E4 Escritório visto de cima, em corte, sem telhado, com o pátio e o caminhão dele do lado de fora: recepção, sala do chefe, sala de trabalho, copa, banheiro. Começa pobre, com parede manchada e pneu velho no canto. Tocar numa sala abre os móveis (mesa, máquina de bebida, sofá, piso, parede); comprar melhora conforto e rendimento e muda a sala na hora. Funcionários reais andando e trabalhando. Vários escritórios, um por cidade.
- [ ] E5 Licenças para carga especial (explosivo, líquido e gás inflamável, corrosivo, pesada, veículo longo, gado): compra-se com dinheiro do jogo e libera fretes que pagam mais.
- [ ] E6 Contratar por cargo (motorista, contador, assistente), com salário e vantagem de cada um; contabilidade simples (renda, despesa, saldo, valor da empresa).
- [ ] E7 Prancheta "Detalhes do trabalho" ao pegar o frete, com carga, trecho, km e prazo, e depois hora e clima.
- [ ] E8 Pausa: Continuar, Configurações, Menu principal, Salvar e sair.
- [ ] E9 Engatar a carreta no pátio: cantos verdes no chão, seta na carreta certa, dá ré e engata.
- [ ] E10 Ajustes da cabine nos botões da tela: altura do banco, espelho esquerdo e direito, luz interna.
Melhor do que a referência: noite legível; nada trancado por VIP; aviso curto em vez de janela que cobre a tela; propaganda só própria para criança (nunca aposta) e nunca durante a direção.

## LANÇAMENTO (29/12, vale mais que o resto da lista)
Ordem do dono: lançar já o Bloop World e o Ouro Truck como versão final. O que tem começo, meio e fim fica; o que não estiver bom sai do menu até a atualização.
- [ ] L1 Orbit: tocar sem querer no começo não acaba mais a corrida; linha verde mostra a hora de pular.
- [ ] L2 Tubo: 10 biomas com cara própria, mudando no caminho e acelerando sempre.
- [ ] L3 Mundo fica ligado se o ciclo inteiro funcionar. Bloco é bloco; ferramenta e item são miniatura 2D.
- [ ] L4 Estúdio funcionando de ponta a ponta e cheio de coisa: modelos prontos, configuração, kit de terror, estilos realista, anime, infantil e low poly.
- [ ] L5 Vitrine do Estúdio: aba Team Ross e aba dos jogadores, Top 10 mais jogados, quem fez, idade indicada, busca por nome ou código na mesma barra.
- [ ] L6 Desenhar e virar objeto funcionando.
- [ ] L7 Jangada, Garimpo e Noites (com os bichos) do começo ao fim.
- [ ] L8 Anomalias: aviso "Olhe para ele!" pequeno no topo, entre a pausa e o relógio; ícones com cara de terror; gritos e sustos; Recepção (atendimento) e Corredor (procurar) no 3D novo.
- [ ] L9 Ouro Truck: todos os caminhões, os grandes inteiros e os menores, numa foto só para ele ver.
- [ ] L10 Versão sem modo de teste, sem anúncio nem compra de mentira, APK e AAB dos dois.

## OURO TRUCK: lote do dono de 29/12 à tarde (Bloop pausado até a semana que vem)
Ordem: APK final do Ouro Truck nesta semana, sem falha, para ele gravar vídeos. 3 estados bons e a Transamazônica; o resto do mapa vem depois. Item só recebe ✅ com prova.
**T1. Arqueamento**
- [ ] Cavalo com carreta: quem arqueia é a carreta, nas últimas rodas; o cavalo fica reto. Caminhão inteiro (baú, boiadeiro, caçamba): arqueia ele mesmo, na traseira. Bitrem e tritrem não arqueiam.
- [ ] Mangueiras espirais atrás da cabine: hoje flutuam em varetas. Com carreta, ligam na carreta e balançam; sem carreta, ficam presas no suporte.
**T2. Estrada**
- [ ] Rodovia de mão dupla (uma vai, uma vem) na maior parte; trechos de duas e três faixas, lenta à direita e rápida à esquerda.
- [ ] Faixa amarela pela visão: subida e curva sem visão, contínua dos dois lados; visão só de um lado, contínua de um e pontilhada do outro; reta, pontilhada só. Placas de proibido ultrapassar combinando.
- [ ] Acostamento usável, com brita; entrar rápido nele tira um pouco do controle.
- [ ] Ponte em obra; barreira visível no fim do caminho aberto.
**T3. Trânsito**
- [ ] Bem variado, com ônibus. Seta com antecedência; se você ocupa a faixa, ele desiste. Farol alto atrás: o da frente abre passagem. Trancou o trânsito: buzinam. De noite, quem vem baixa o farol e sobe depois; se você não baixar, dá sinal de luz.
- [ ] Ultrapassam pela regra. Às vezes um erra e volta para o acostamento, ou bate.
- [ ] Comboio: carros não se metem entre caminhões do mesmo comboio.
- [ ] Nada some nem aparece dentro da visão, nem virando a câmera.
**T4. Sinistros** (evento raro, lugar escolhido, sem repetir)
- [ ] Batida ou tombamento com fumaça; quem vem atrás liga o alerta e forma fila; PRF; pare e siga, um lado por vez; meia pista ou, muito raro, pista toda. Espera de no máximo uns 5 minutos. No mapa aparece o aviso, com foto por um tempo.
- [ ] Carro ou ônibus quebrado no acostamento com triângulo e alerta. Parou ou passou: botão "comunicar", rádio chiado com legenda de BR e km. Se esperar, o guincho de prancha chega, guarda o triângulo, carrega e vai embora.
- [ ] Tombado: guindaste destomba, guincho leva.
- [ ] Visão do helicóptero em estilo telejornal: manchete, letreiro, hora e tempo. Sai sozinha quando a pista libera.
**T5. Vida na estrada**
- [ ] Descer do caminhão só no posto. Área de alimentação, amigos, lavar o caminhão, cadeiras, fogueira.
- [ ] Cozinha na caixa lateral: torrada em minijogo (pão, manteiga, alface, tomate), ponto certo rende mais, queimada rende pouco e dá sede. Comida boa dá energia, porcaria dá cansaço. Servir amigo. Não custa nada.
- [ ] Compra no posto: menu, paga, animação do vidro baixando e a mão entregando a sacola; a pé, sininho da porta e itens na mochila.
- [ ] Dormir: olhos fechando; todos dormindo no online, o dia adianta; senão é soneca.
- [ ] Postos e lancherias com nome e fala de cada estado, em paródia própria (sem copiar nome nem logo).
**T6. Dano**
- [ ] Bater a carga baixa o valor dela e derrama um pouco (areia no chão). Roda empenada rende menos até o borracheiro. Amigo encostando em amigo não dá dano.
**T7. Online**
- [ ] Caiu a internet na curva: quando volta, o caminhão refaz o caminho pela pista, não corta reto. Ping no canto. Batida e evento na mesma hora para todos. Trânsito mais leve no online.
**T8. Abertura e aplicativo**
- [x] Abertura: pista realista, TEAM ROSS pintado no asfalto, a câmera foca, o nome sai do chão; escurece e vem a logo do Ouro Truck, em 3D, com carregamento animado. Logo no clima de jogo de caminhão, nossa (sem copiar marca).
- [x] Sem tela de carregamento no meio da viagem.
- [ ] Vídeo com prêmio pronto para ligar; conta por e-mail e senha guardando o progresso; presente por código; ajustes à distância sem esperar a loja.

### Ouro Truck: cidades de verdade (29/12, 16h)
- **T9** O dono mandou 9 fotos de Rosário do Sul: o nosso trevo era o mesmo desenho repetido em toda cidade. Regra daqui em diante: nenhuma cidade entra no mapa sem o traçado real (OpenStreetMap) da entrada dela, comparado de cima com o satélite, e sem os marcos conhecidos (ponte, viaduto, letreiro, silos). Faixas, preferência e velocidade seguem o Código de Trânsito. Fotos em /home/user/ref-ouro/rosario. Frente: wip/cidade.
- **T10** Nada atravessa o chão nem outra peça (pá da escavadeira). Teste automático no cenário e nas cargas.
- **T11** Pórtico com placas por cima da pista: feito (portico.ts).
- **T12** Lavagem refeita: "que horrível essa lavagem, poluição, cenário todo cagado, as mãos não são nem do motorista". Lavar no POSTO, tela limpa (só a barra e um botão), mãos do motorista escolhido.
- **T13** T5 passa para a frente da fila: posto, comida, compra, dormir, animações. Vai no APK final.
- **T14** Universo compartilhado: caminhões do trânsito, outdoors, fretes e lojas com os nossos jogos (Bloop Pink, a Fábrica, Mercadinho, Bloop World). Depois: cartão no menu para baixar o outro jogo (só com o Bloop World na loja).
- **T15** TODAS as cidades abertas (31: 22 no Sul, 9 na Transamazônica) com a entrada real, letreiro e marco próprio, não só Rosário.
- **T16** É na entrada da cidade, no trevo, que se para com o caminhão: posto (descer, comer, lavar, dormir, abastecer) e galpão de carga quando é origem ou destino. Não se entra no miolo da cidade (B5).
- **T17** O frete é sorteado entre quaisquer cidades: toda cidade carrega e descarrega na entrada, chegando dos dois lados; o pátio combina com a carga.
- **T18** Nunca frete de uma cidade para ela mesma (teste scripts/dev/fretes.ts). O pátio onde se descarrega numa cidade é o MESMO lugar de onde se sai na viagem seguinte.
- **T19** Cidade: só a frente (trevo real, pátio, posto, letreiro, um ou dois marcos, primeira fila de casas). O resto ao longe é imagem leve. "Basicão, e deu."
- **T20** Vegetação NUNCA aparecendo na frente do jogador: vai até o horizonte (matagal fechado onde é mata; no Pampa, campo com capim, capão e coxilha).
- **T21** Terreno em camadas nos cortes de serra e barrancos em volta da estrada, com a técnica do Garimpo (src/games/garimpo/strata.ts).
- **T22** Céu e luz no nível de shader: nuvem volumétrica, lua, raio de sol, reflexo no asfalto molhado. Por nível de aparelho.
- **T23** (corrige T21) O terreno está legal: NÃO refazer. Só a textura do Garimpo nas paredes de corte e barranco. Cada região com terreno e água próprios (Transamazônica: água suja).
- **T24** Nada de corte seco entre texturas (água com água, sujeira, terra, grama, asfalto): sempre mistura gradual.
- **T25** Clima por região: névoa forte de madrugada (e em alguns dias) na Campanha, bem feita; luz alta na névoa piora, baixa e milha ajudam. Chuva forte com alerta de tempestade; rápido demais na água, risco de aquaplanagem com física de verdade.
- **T26** Bitrem, rodotrem e tritrem (o maior). Os reboques da frente terminam em quinta roda, como a traseira do cavalo; o último termina normal, sem encaixe. Tamanhos reais.
- **T27** Carga agrícola: colheitadeira, plantadeira, pulverizador, na prancha com escolta.
- **T28** Caixa de cozinha na carreta como nas 5 fotos (/home/user/ref-ouro/cozinha): baú preto embaixo da carga, tampa que desce por corrente e vira mesa, armário de madeira, fogareiro de duas bocas, panelas, geladeira de caminhão, garrafa térmica, tonel de água, banquinho.
- **T29** Triângulo de verdade (faixa larga vermelha, borda refletiva), porta-malas aberto, capô levantado, pisca-alerta.
- **T30** Lavoura ao longe não pode ser faixa verde lisa de borda reta. Rio correndo para um lado, com espuma, onda e esteira nos pilares. Ponte com sujeira, limo, escorrido, ferrugem e pichação leve.
- **T31** Tudo que é sinalização é refletivo como na vida real: placa, pintura da pista, olho de gato, balizador, faixa de carreta, placa de carro, cone, triângulo e colete acendem quando o farol (qualquer farol) bate, e apagam fora dele.
- **T32** Caminhão tombado refeito: parte de baixo toda detalhada, baú amassado e rasgado, portas de trás abertas por onde a carga saiu, vidro quebrado, peças no chão. Viatura azul com faixa amarela e giroflex, ambulância de resgate, moto, policial de colete (fotos em /home/user/ref-ouro/acidente).
- **T33** O dono autorizou publicar o servidor do comboio (condição: teste do Bloop World passar). Comboio tem que ter chat e voz: "quero tudo, senão não adianta lançar o jogo incompleto".
- **T34** Gente da estrada (polícia, socorro, motorista, posto) no nível da folha /home/user/ref-ouro/npc.png; boneco simples só bem longe. No carro quebrado o motorista MEXE no motor, capô e porta-malas abertos. O dono quer fotos novas sempre, mostrando o jogo funcionando.
- **T35** SOM em alta: cada caminhão e cada motor com o seu som (mais pesado = mais grave), aceleração, turbina, freio-motor, freio a ar; corrente, cabo esticando, lata raspando, cada estilhaço. Equalizador interno nosso para ir mexendo. Referência: `/home/user/ref-ouro/destomba` (vídeo real; só para escutar e medir, nunca usar o áudio dele no jogo).
- **T36** DESTOMBAMENTO animado: guinchos pesados, cabo e corrente puxando o caminhão de volta para as rodas, depois liberam a pista: gente correndo, recolhendo os cones, tudo rápido. O dono quer VÍDEO em time-lapse.
- **T37** Visão do HELICÓPTERO filmando o acidente, no jogo e no vídeo.
- **T38** Motorista do jogador nunca aparece como gente da estrada (elenco separado).
- **T39** Ônibus do trânsito refeito (e revisão de perto de todos os veículos do trânsito).
- **T40** Placas: nunca duas coladas nem a mesma repetida em seguida (as antigas e as novas saíam em dobro).
- **T41** (fotos em /home/user/ref-ouro/marcas2) Mão da lavagem: dedo atravessa o cabo e o ar. Mão que segura alguma coisa nunca atravessa.
- **T42** Caminhão bicudo, baú e empilhadeira do pátio estão quadrados: refazer no nível dos nossos. Conveniência do posto: vitrine de verdade, porta, parede, banheiro.
- **T43** Totem do posto com preço de verdade: diesel S10, diesel S500, gasolina, etanol, em REAIS, conforme a região (preço médio pesquisado, ANP). O jogo todo em real (R$), nada de cifrão de dólar. O dono muda os preços pelo painel no site.
- **T44** Dedos com osso e colisão próprios (src/3d/people/dedos.ts), um sistema só para volante, jato, copo, comida: encostou, cede.
- **T45** Placa verde com canto arredondado de verdade.
- **T46** Vida na paisagem: bicho, passarada, avião com rastro, máquina trabalhando na lavoura, fumaça, chuva ao longe; INCÊNDIO no mato ao longe com bombeiro e helicóptero que desce, enche o balde no rio da ponte e joga no fogo. "Nem que ele vire só uma foto, mas que tenha… tem que ser negócio foda."
- **T47** Acidente causado pelo JOGADOR também tranca a pista e também é resgatado (guincho com cabo e gancho pela frente, gente tirando os cacos), rápido. Caminhão grande tombado tapa a pista toda. Guard-rail e ponte seguram de verdade: nada voa por cima, atravessa nem cai pela ponte.
- **T48** Barcos e pescadores nos rios; tudo coerente com tempo e hora (temporal sem incêndio nem pescador).
- **T49** Bitrem: suporte da mangueira do reboque da frente está solto no ar; mangueira conecta nos dois lados. Comida no posto: agente próprio, prioridade.
- **T50** Balanço e suspensão no nível do vídeo `/home/user/ref-ouro/balanco` (só referência): um eixo de cada vez no quebra-molas, pneu que amassa, chassi que torce, cabine que balança depois, aceleração que empina, som junto de cada eixo. Quebra-molas na entrada das cidades.
- **T51** Ônibus no nível das fotos `/home/user/ref-ouro/onibus` (exemplo de tipo, sem marca nem nome): frente com para-brisa em duas peças, quatro faróis redondos, grade, porta que abre com degrau de alumínio e corrimão, cabine com motorista, reflexo e pista molhada. Mais modelos: urbano, rodoviário, escolar.
- **T52** Ônibus estragado na beira da estrada: a porta abre e os passageiros descem um atrás do outro (base de movimento: `video.jpg` da mesma pasta) e ficam esperando no acostamento.
- **T53** Bateu no ônibus da frente: ele joga para o acostamento, a porta abre e uns 10 passageiros, todos diferentes, descem e ficam fora, bravos (braço cruzado, apontando, se coçando, filmando). Versão de humor leve por causa da classificação livre.
- **T54** Caixa-cozinha fica na LATERAL da carreta (embaixo da carga, entre o pé e as rodas), nunca atrás da cabine: tampa que cai presa em corrente, fogareiro, panela, banquinho. O motorista come ali, sem desengatar. Fotos: `/home/user/ref-ouro/cozinha/lateral-1.png` e `lateral-2.png`. Prioridade sobre o restaurante.
- **T55** Líquido bonito (referência `/home/user/ref-ouro/liquido/video.jpg`, só movimento).
- **T56** ACAMPAMENTO na lateral da carreta, montado como peça de encaixe: mira na caixa, abre, tira o banquinho (contorno verde onde pode pôr, vermelho perto demais do caminhão), senta DE VERDADE nele (mãos na perna), guarda de volta mirando na caixa (fica verde o lugar dele). O mesmo com fogareiro, panela, garrafa.
- **T57** Almoço do comboio: um cozinha para todos; cada amigo pega um banquinho, senta em volta e come; a panela tem porções que vão acabando; acabou, cozinha de novo com receita rápida. Tudo aparece para todos no online.
- **T58** Preços de comida reais: restaurante é CARO (R$ 150 a 200 conforme o lugar); cozinhar na caixa é barato; besteira é barata e dá pouca energia, comida boa custa mais e dá mais.
- **T59** No posto basta PARAR (velocidade zero na área certa) para as opções aparecerem, com a carreta engatada. Nunca exigir desengate.
- **T60** Postos no lugar REAL de cada rodovia: tirar do mapa aberto (OSM, amenity=fuel a até 60 m da rota), não do Google. Hoje são colocados por distância fixa (`paradas()` em estrada.ts).
- **T61** Foto/vídeo do motorista caminhando com outra pessoa ao lado e do motorista sentado no banquinho.
- **T62** Pode sair e DEIXAR as coisas: banco esquecido fica para trás; tampa ou frigobar aberto na viagem = copos, pratos e potes caem e voam. Na próxima parada aquilo falta. Reposição se compra na oficina (aba Acessórios).
- **T63** Acessórios de acampamento na oficina: banquinho de ripa, banco bonito, cadeira de abrir e fechar, com cores por listra (combinações de cores de time, sem escudo nem nome) e adesivo do próprio jogador.
- **T64** Quem senta no banquinho pega o prato: UMA MÃO SEGURA O PRATO, a outra come. Não precisa comer na tampa. Vale para os amigos em volta.
- **T65** Editor de montar logo com formas (já existe o de adesivos): o jogo não traz escudo de clube; desenho do jogador precisa de denúncia e remoção (regra da loja e marca do clube continua valendo).
- **T66** FRIGOBAR que abre (referência `/home/user/ref-ouro/cozinha/frigobar.png`): prateleira de arame, latas deitadas em cima, garrafinhas, potes de iogurte e pudim, caixinhas, porta com garrafa e sucos. Marcas FICTÍCIAS com rótulo (Uvita, Laranjeta...), nunca lata lisa.
- **T67** O frigobar e a caixa são o INVENTÁRIO do caminhão (não do motorista), dividido com quem está no comboio: cada item que toma ou come some dali. Arruma antes de cada viagem, tipo a bolsa.
- **T68** Comprar antes da viagem sai bem mais barato que na estrada.
- **T69** VALIDADE: fruta e fresco vencem depressa, enlatado dura. Durante a viagem não vence; ao preparar a próxima, o vencido fica travado e não pode ser levado. Conta o tempo do jogo e o tempo fora do jogo.
- **T70** TELA INICIAL: sem "Jogar" separado de "save". São 3 vagas de empresa; cada cartão mostra nome da empresa, dia em que criou, último dia que jogou, e três botões: play, editar, excluir. Vaga vazia = criar do zero ou "trazer da nuvem".
- **T71** LOGIN bonito, com nuvem: limite de 3 empresas também na conta. Em celular novo: puxar uma empresa da nuvem (substitui a da vaga escolhida, avisando que perde aquele save) ou subir a daqui no lugar de uma das 3 de lá.
- **T72** Link com QR para os amigos baixarem o teste (página /ouro/ no servidor).
- **T73** Arquivo automático dos erros dos jogadores, com ranking no painel (feito em código: src/ouro-app/erros.ts, server/ouro-erros.ts).
- **T74** NADA SE PERDE ao atualizar, em jogo nenhum (docs/SAVES.md; prova scripts/dev/saves.ts, rodar antes de todo APK).
- **T75** ONLINE vale para a carreira: entra com a empresa, precisa de login; anônimo joga mas não ganha nada; ao fazer login depois, escolhe puxar a empresa da conta ou pôr a do anônimo no lugar.
- **T76** Torradeira de chapa (sanduicheira) na caixa: fotos `chapa-*.png` em `/home/user/ref-ouro/cozinha/`. Minijogo de fazer o lanche: monta (pão, queijo, presunto), abre a chapa, põe, fecha, tosta no ponto, tira e come. Serve também hambúrguer.
- **T77** Dedão que segura o prato parece uma salsicha: unha, dobra e pega de verdade na borda.
- **T78** Próxima atualização: ambulância e resgate de cada estado (cores e uniforme próprios; sem copiar marca oficial).
- **T79** ONLINE É SERVIDOR ABERTO: lista Servidor 1, 2, 3… (cada um com limite, cheio abre outro). Entra com a empresa, todos veem o MESMO mural de fretes, pega um frete e quem quiser entra na mesma carga. Código de sala é só para chamar amigo.
- **T80** Som na abertura: motor acelerando, batida em cada letra e na logo, vinheta (feito: logo/som.ts; falta o ouvido do dono).
- **T81** Torrada se pega com UMA mão (dedão em cima, dedos embaixo) e a outra pega o suco; vai revezando mordida e gole. Dedo nunca aparece pela mordida. Fotos `pega-*.png` em `/home/user/ref-ouro/cozinha/`.
- **T82** 50 motoristas para escolher (25 homens, 25 mulheres), do bem magro ao gordo e ao musculoso; a foto de perfil é a do motorista dela, também para os outros online.
- **T83** Torrada montada por toque (ingrediente vai para o prato), pão de cima opcional: sem ele o recheio queima mais rápido; suco opcional.
- **T84** Fatias moles (física de pano): queijo e presunto pendem pelo peso, pão cru dobra um pouco, tostado fica firme.
- **T85** Pátio (foto `/home/user/ref-ouro/marcado-patio-marcas-predio.jpg`): marca de pneu e mancha parecem adesivo solto. Precisam de ponta e beirada em gradiente, falha no meio e textura do asfalto por baixo. Prédio liso: normal map, janela com moldura e fundo, sujeira de baixo para cima. Normal map em TODO material de perto.
- **T86** Luz forte com efeito na lente (clarão, raios e manchas) ao olhar contra sol, farol e refletor; reflexo no chão molhado e no piso liso. Barato no nível leve.
- **T87** Criar empresa: a moldura da cor escolhida tem de ser redonda (foto `/home/user/ref-ouro/marcado-bolinha-quadrada.jpg`).
- **T88** Logotipos: centenas de combinações para não repetir, e a pessoa poder criar o próprio.
- **T89** Online cheio sem travar: 20 caminhões juntos. Perto em qualidade alta; mais longe, versões mais leves com textura reaproveitada (sem perder a qualidade do mapa); movimento suavizado, ninguém teleporta; meta 60 FPS no celular dele. Medir com 20 antes de dizer que está pronto.
- **T90** DIREÇÃO (urgente): a bolinha amarela do volante tem de ficar exatamente embaixo do dedo, por qualquer caminho, até por baixo; e opção de dirigir por BOTÕES (esquerda/direita).
- **T91** Saiu no meio da viagem (salvar e fechar): ao voltar, uma tela caprichada com CONTINUAR A VIAGEM ou ABANDONAR; nunca cair direto na estrada.
- **T92** Tela de carregamento: tirar o bloco preto de baixo que tapa a estrada andando; só um degradê.
- **T93** Carreta solta: o cavalo não sai de perto; barreira com placa PARE só para ele e aviso "volte".
- **T94** Bateu em placa, poste fino, balizador: a peça tomba com física. Poste grosso segura.
- **T95** Guincho PAGO conserta de verdade: vidro, lataria e luzes novos, com o conserto aparecendo antes de voltar à estrada.
- **T96** Trânsito: atravessar ônibus/carro nunca; quem ficou preso não arranca em disparada; carro fechado que encosta: motorista desce, põe o triângulo e olha o capô.
- **T97** Vidro trincado (foto `/home/user/ref-ouro/marcado-vidro-trincado-feio.jpg`): hoje são riscos brancos e uma bola branca. Precisa de rachadura de verdade: impacto miúdo, linhas finas de largura variável, brilho e refração.
- **T98** Carros mantêm distância; pista tapada pelo jogador: fila com pisca-alerta dos dois lados.
- **T99** Câmera de fora livre de verdade: 360°, desce até perto do chão, sobe até por cima, zoom de dois dedos; fica onde a pessoa deixou.
- **T100** Sons com cara de falsos (respiro do ar, motor, Transamazônica): refazer com camadas de gravação licenciada (CC0), não síntese pura.
- **T101** Suspensão: a cabine e a carga ficam ESTÁVEIS; quem trabalha são rodas, eixos e bolsas. No buraco hoje treme demais.
- **T102** Transamazônica: barral de verdade no começo e visível logo; hoje parece seco.
- **T103** Capim na beira do barro vermelho fica sujo de poeira/barro vermelho, mais forte perto da pista; idem folha, cerca, placa e tronco baixo.
- **T104** Volante de duas voltas (padrão), com escolha 2, 1 ou ½ nos Ajustes.
- **T105** Fumaça do motor não entra na cabine: sai do capô, bate no vidro por fora e sobe por cima do teto.
- **T106** Câmera: dedo para baixo desce (padrão), com opção de inverter e regulagem de sensibilidade.
- **T107** Câmera do retrovisor no canto da tela: presa na cabine (treme, tomba e dobra junto), sem o caminhão entrar nela; retrovisor de verdade continua útil depois da batida (ou cai/entorta de um jeito que se entende).
- **T108** Rádio PX funcionando no jogo (wip/empresa 4d99a02 tem o começo).

## Noite de 29/12 (o dono jogando uma versão ANTERIOR à 1.0.3; conferir cada um na versão nova)
Vídeos e fotos em /home/user/ref-ouro (videos/ 20261229_*). Regra do dono: ir anotando tudo; bateria de testes completa quando os créditos voltarem (04/01).
- **T109** Abastecer: não exigir encostar na bomba; área larga e aviso claro.
- **T110** Pessoas: braços independentes do corpo; mão na frente dos olhos diante de farol forte. Base de movimento (andar, agachar, pular, correr): vídeos do dono 213826, 213909 e 214016 (só pose e movimento, a pessoa é real).
- **T111** Abertura às vezes pula do DK/Team Ross direto para o menu.
- **T112** GRAVE: o jogo trava os toques (som continua, nada clica); preso na corrida, reabre e volta nela; "Seguir viagem" aparece do nada. Sempre dar para cancelar a viagem.
- **T113** Luz de poste é só figura: precisa iluminar de verdade o chão e quem passa.
- **T114** Automático derruba o gráfico até serrilhar: piso de qualidade; trocar gráfico sem recarregar; MUITAS opções gráficas.
- **T115** Volante da tela = volante do motorista, mesmas voltas e mesmo limite, 1 para 1.
- **T116** Brita na beira só em asfalto; nada de brita na Transamazônica.
- **T117** GPS feio, achatado e errado; ao girar o mapa ele acaba. Refazer com noção de mapa inteiro.
- **T118** Ícone de cubo na carga não diz nada: trocar por checklist.
- **T119** Toda placa pequena cai com animação ao bater; placa se ajeita no terreno (há placa enterrada no morro da Transamazônica); parede invisível com falhas no mato.
- **T120** Ônibus todos da mesma cor: variar pintura (o dono já mandou molde).
- **T121** Como pedir conserto: botão claro e sempre à mão para chamar socorro.
- **T122** Batida faz um apito: som de acidente de verdade.
- **T123** Guincho e tráfego sólidos: guincho espera se alguém está na frente, buzina e pisca até sair; não passa por carro nem pelo jogador; carro não fica dentro de pedra; animação do guincheiro, do dono do carro e da plataforma subindo inteira; não sumir de repente. O dono ADOROU o guincho vir buscar.
- **T124** Trevos, rotatórias e encontros de estrada malfeitos: ruas entrando umas nas outras e textura piscando. Percorrer TODOS (Uruará, Rosário do Sul).
- **T125** Tirar o traçado do caminho pintado no chão perto da chegada; traçado só no GPS.
- **T126** Uruará: caminhões nascendo dentro da vaga de entrega; entender e limpar o lugar; frente das casas levantada do chão.
- **T127** Câmera de cima não volta sozinha para a frente em manobra e ré.
- **T128** Chegada: botão de desengatar; não exigir parada exata; quanto mais precisa, mais dinheiro; várias docas para vários jogadores.
- **T129** Pausa: sem "Sair do jogo". "Menu principal" = tela das cargas (pergunta antes de abandonar); "Salvar e sair" = tela das empresas.
- **T130** Tudo com preço: oficina inteira era de graça na versão de teste. Feito: peças, caminhões, motor, pintura e adesivos pagos.
- **T131** Abertura não pula com toque; passa inteira. Feito.
- **T132** Nada de música do Bloop nem cara de 8 bits. Música desligada até o dono compor. Quando vier, entra em src/ouro-app/troca/musica.ts.
- **T133** Sons gravados de verdade (CC0). Fontes que o dono mandou: sfxmint.com (3 por dia), bigsoundbank.com (robô não pode baixar; o dono manda o zip), NOX Essentials (itch.io, o dono baixa). Seta (ID 3107) já entrou.
- **T134** Cabelo comprido com mola: balança na ponta, nunca entra na roupa. Primeira versão em person.ts `fios()`. Falta: mais penteados bem compridos.

- [ ] **T135** trevos feios e quebrados: refazer numa malha só, soldada
- [ ] **T136** "motor já era" só depois de várias batidas; motor quebrado fica mudo
- [ ] **T137** caminhão puxa para um lado depois da batida: o jogo explica e o conserto endireita
- [ ] **T138** câmera de dentro e de fora com o mesmo sentido (e uma chave para cada)
- [ ] **T139** acidente na pista com física: gente foge, cone voa, guincho é sólido
- [ ] **T140** volante piscava na ré
- [ ] **T141** placa de km azul, num poste só, fino
- [ ] **T142** cerca e placa caem quando o caminhão bate
- [ ] **T143** ninguém se mete entre o caminhão e os batedores; ultrapassar tem de ser possível; carro solto não dispara
- [ ] **T144** pneu branco na borracharia: tirar
- [ ] **T145** noite preta de verdade: só farol e olho de gato; na Transamazônica nem olho de gato
- [ ] **T146** louco de luz alta: cega; se der farol alto nele, ele baixa
- [ ] **T147** descer da cabine: a porta que abre é a do próprio caminhão (nada de bloco preto) e o braço não pode bugar
- [ ] **T148** andar a pé no posto tem de funcionar no celular
- [ ] **T149** comer: só descendo e indo até a lanchonete, que aparece no mapa; sem corte de cena; ensinar a mexer a mão; cabeça não levanta sozinha
- [ ] **T150** som gravado de verdade em tudo (comer, beber, passos, água, porta, batida, partida, chuva, vento)
- [ ] **T151** lavar a pé, no pátio, com o caminhão onde parou: mangueira com física saindo do posto, mira como num FPS; nada de galpão
- [ ] **T152** desceu do caminhão, o motor desliga; chave
- [ ] **T153** foto do motorista no canto da tela; cansaço, fome e sede à vista
- [ ] **T154** painel da viagem mostra 0 viagem e 0 km: contar de verdade e explicar cada número
- [ ] **T155** nome da carga errado (diz trator, é retroescavadeira); ficha da carga no lugar do bloco de texto
- [ ] **T156** batedor da frente (branco) acompanha: para junto, espera no acostamento sem trancar a pista, volta se o caminhão dá ré
- [ ] **T157** carga baixa afunda na carreta e as cordas ficam voando
- [ ] **T158** pneu com a barriga de peso onde encosta no chão; sombra/cor estranha em cima do pneu
- [ ] **T159** luz: dois fachos, um de cada farol; luz no lugar certo em todos os veículos; os outros carros também iluminam
- [ ] **T160** editor de logo: formas (bola, quadrado, triângulo…), botão de voltar/desselecionar, + e arrastar na lista de camadas, moldura mostrando onde a arte termina
- [ ] **T161** editor: modelos prontos aparecem na peça que está sendo pintada (na porta mostram a porta, não a traseira) e muito mais modelos
- [ ] **T162** animação por pontos que grudam: mão no pega-mão, pé no degrau, solta e vai para o próximo ponto
- [ ] **T163** pare e siga: o homem levanta o braço e GIRA a placa (hoje ela troca de cor do nada)
- [ ] **T164** falas gravadas do homem da placa e do policial ("vai", "siga em frente"…), várias frases, sempre a MESMA voz por pessoa
- [ ] **T165** gesto do policial mandando passar igual ao vídeo que o dono gravou
- [ ] **T166** gato: corre e pula para dentro da janela do caminhão (movimento do vídeo do gato do dono, 21h40 de 29/12)
- [ ] **T167** motorista abre a janela da cabine com a mão e pega o que entregam
- [ ] **T168** animação dele entrando e saindo do restaurante
- [ ] **T169** mercadinho no posto: anda dentro, pega os itens da prateleira e monta o lanche na caixa-cozinha do caminhão
- [ ] **T170** para-brisa: o limpador deixa o leque limpo; nas bordas, onde não chega, fica a sujeira (como vinheta), com a beirada marcada
- [ ] **T171** abertura e tela inicial (caminhão na lateral) em alta resolução, gráfico no máximo: hoje aparece pixelado
- [ ] **T172** tela de carregamento nova: logo na hora (nunca demora), bonita
- [ ] **T173** Online é uma ABA dentro da empresa (Fretes, Oficina, Empresa, Online): mesma tela dos fretes, tocar abre a janela dos servidores; apelido e empresa vêm do save; chamar amigos no cantinho dela; sem botão Online na tela inicial

## Mensagem grande de 30/12 à noite (jogou a 1.0.4 no A32)

- [ ] **T174** online: mesmos fretes, todos com várias pessoas; muitos fretes, inclusive bem curtos (21 km) e bem pagos
- [ ] **T175** carga "Trator" é uma máquina de esteira: nome, símbolo e modelo têm que bater (trator de roça)
- [ ] **T176** paradas: nunca a mesma; entrada e saída de verdade, canteiro, cobertura, loja, lavagem, troca de óleo, borracharia, totem
- [ ] **T177** helicóptero vai embora; botão da câmera da TV aparece; só quando a pista fecha inteira; fila gigantesca
- [ ] **T178** A32: engasga e serrilhado; liso e com qualidade; sombra com defeito (quadrado no pneu)
- [ ] **T179** mato pula na cara: versão simples de longe que vira a de perto sem pular
- [ ] **T180** sofá e outras cargas mal modeladas; cordas no lugar errado; revisar todas
- [ ] **T181** lista de jogadores no online: um embaixo do outro
- [ ] **T182** cidades todas iguais: saída e chegada separadas, sem o mesmo pavilhão azul, sem nome gigante em todas, dá para passar reto
- [ ] **T183** traçado de verdade do mapa: curvas reais, trevos com lados diferentes, pontes, túneis, beira-mar
- [ ] **T184** marca de freada aparece e some aos poucos, com falhas; caminhão também marca
- [ ] **T185** batida: interior e boneco acompanham o amassado; trinca do vidro onde bateu; pneu estoura e roda no aro
- [ ] **T186** sensação de velocidade mais forte
- [ ] **T187** rádio PX: botão de falar e chat à vista; sem rádio não ouve nem fala; a pé é por distância, com eco
- [ ] **T188** caminhão encosta em gente a pé no posto: o que acontece
- [ ] **T189** Transamazônica com barro de verdade; rio sem começo e fim à vista
- [ ] **T190** GPS em todo nível de gráfico; GPS do menu de baixo com combustível por cima; fome e sede escondidas embaixo do volante
- [ ] **T191** buzina ao lado do botão da câmera, com o símbolo; eco
- [ ] **T192** faixa tracejada e ultrapassagem em curva: errado
- [ ] **T193** radares dos dois lados, placa antes, vários modelos; o de painel que mostra a velocidade (verde, amarelo, vermelho); contramão multa
- [ ] **T194** ET: enfeite de cabine
- [ ] **T195** uns 14 tipos de caminhão, mais cavalos, carretas, interiores, carros brasileiros, viaturas e posto policial
- [ ] **T196** modelos dos links (Sketchfab, Drive): só com licença de uso comercial e baixados pelo dono

### Vídeos de referência lidos por texto (30/12)
- **T197 freio que some na serra**: pé direto esquenta o tambor e freia menos; reduzir antes, marcha certa, freio-motor, pisar e soltar.
- **T198 corda afrouxa** (batata/tomate em saco): a carga assenta nos primeiros 28–40 km; parar e reapertar logo no começo; conferir no retrovisor; menos velocidade na curva; carga tomba se não cuidar.
- **T199 eixo que levanta**: vazio anda no ar (poupa pneu), carregado desce; com ele no ar cada pneu leva +38 % e esquenta; balança com pesagem obrigatória; 8,5 t por eixo.
- **T200 radar**: desconta 7 km/h até 107; radar de 60 → 67 medido passa; quem freia em cima causa batida.
- **T201 sinais de luz**: farol alto piscando = atenção à frente; seta esquerda do caminhão da frente = não passe / direita = pode (informal, não garante); pisca-alerta = trânsito parado; agradecimento varia.
- **T202 ré**: caminhão toco vira para o lado que quer; carreta ao contrário; bitrem volta ao normal; rodotrem ao contrário de novo; mostrar o ângulo da dobra (passou de 60° trava).
- **T203 carga de 540 t**: muitos eixos que sobem e descem sozinhos, ponte medida, madrugada, rodovia fechada.
- **T204 vida na cabine**: dormir no banco de trás com horas, café (menos sono), água (sede), cigarro (calma), sair pela porta do passageiro, recibo do mecânico, painel do caminhão com relatório de danos.
- **T205 carros brasileiros de verdade** no trânsito (modelos CC-BY passados na régua do jogo; links sem licença comercial só servem de referência para modelar do zero): Uno, Gol, Polo, Golf, Toro, Punto, BMW.
- **T206 frota de caminhões** com vários modelos: parte muito importante para o dono.
- [x] **T207** Uno com escada (firma de internet): aparece de vez em quando, ultrapassa todo mundo; na batida a escada cai
- [x] **T208** vidro estilhaça e some, nunca entorta (carros do trânsito)
- [ ] **T209** rodovia de referência (link do dono, modelo pago): pista dupla, guard-rail dos dois lados, postes de luz, pórtico, árvores com sombra na pista. Modelar do zero
- [x] **T210** marca do limpador no meio do para-brisa: tirar. Vidro começa limpo, suja com a viagem só na beirada, umas mosquinhas; lavar tira tudo
- [x] **T211** dois GPS na cabine: de dentro só o do painel, de fora o da tela
- [ ] **T212** PRIORIDADE 1: frota de caminhões brasileiros, vários modelos (toco, truck, bitruck, cavalo, 3/4, antigos), várias cargas, com a versão de carroceria de MADEIRA
- [ ] **T213** troca de marcha como na vida real: neutro e engate em movimento, ré andando devagar dá tranco na caixa, ré correndo arranha e não entra, banguela na descida
- [ ] **T214** câmbio MANUAL opcional com o desenho das marchas; número de marchas conforme o modelo do caminhão, igual aos de verdade
- [ ] **T215** configurações: tudo ali (gráfico, marcha auto/manual). Gráfico troca na hora, sem recarregar. TESTAR = 30 s com relógio, volta sozinho se travar/fechar/acabar; APLICAR = fica
- [ ] **T216** preparar para PC e controle de Xbox/PlayStation
- [ ] **T217** interação com amigos: roda de emotes (aperto de mão em dupla, chamar, acenar, joinha, dançar…), a pé e buzina/pisca no caminhão
- [ ] **T218** ônibus com passageiros dentro; depois da batida descem e ficam no acostamento
- [ ] **T219** música do dono na tela de início e menus em looping; várias faixas revezam
- [ ] **T220** vídeos longos do dono revistos (30/12): galpão da chegada atravessado a 30 km/h, guincho/resgate/batedor sem corpo, campo sem segurar o caminhão, trevo sem função (refazer)
- [ ] **T221** REGRA: todo modelo sorteia cor, roda, adesivo, carga, sujeira; pessoa sorteia roupa, corpo, cabelo. Vale para carros, frota, ônibus, passageiros
- [ ] **T222** sombra dos veículos pintada direto no material do chão (não folha por cima), beira em degradê conforme a força do sol. 1.0.5: folha colada no chão + degradê pelo sol; pintar no material = próxima
- [ ] **T223** trevos de verdade: traçado real das alças por cidade (OpenStreetMap, crédito ODbL), no lugar da rotatória igual para todas
- [ ] **T224** corpo x mureta/defesa: nenhum veículo atravessa (ônibus com a traseira para fora da ponte); amassado no ônibus dos dois lados da batida; concreto da ponte com textura de verdade
- [ ] **T225** configurações em abas (Jogo, Direção, Câmera, Gráficos, Som, Controles, Interface, Online), com todas as principais que os simuladores de caminhão têm, mesmo formato de lista: nome à esquerda, controle à direita, explicação embaixo
- [ ] **T212b** frota: brasileiros são a base (bicudo antigo, cara-chata, 113, toco, truck, bitruck, 3/4), MAS também americanos de bico: "é pra ter de tudo e mais um pouco"
- [ ] **T226** trânsito com variedade: caminhões de vários modelos e cargas, vans, furgões, picapes, carretas, tudo com cor e detalhe sorteado (T221)
- [ ] **T227** relevo (normal map) em tudo: auditoria por material, do que tem ao que falta
- [ ] **T228** sujeira no trânsito: cada veículo com poeira/barro sorteado; chuva lava o de cima e piora a barra de baixo; pneu joga água e barro; no barral sobe mais
- [ ] **T229** helicóptero como carga especial na prancha (3 fotos: inteiro sem pás, militar cinza, carcaça velha descascada), amarrado, com escolta; sem marca real
- [ ] **T230** fuselagem de avião na prancha comprida (6 fotos: branca com faixa, nariz para trás, sem asas, estrutura verde aparecendo na ponta cortada, pneus de calço, cintas amarelas, escolta e cones); sem marca real
- [ ] **T231** toras: finas, monte alto, fueiro verde de ponta amarela, cinta laranja, grade na frente; carrega no meio do eucalipto (pilhas enormes em volta, terra vermelha com marca de pneu/esteira, máquina de garra); também bitrem/tritrem de tora no trânsito
- [ ] **T232** refazer TODAS as cargas ("lixo"): ração, fruta, sofá, remédio, tijolo, caixote, brinquedo, geladeira, com textura de foto
- [ ] **T233** caminhão com MUNCK (guindaste atrás da cabine, patolas): comprar e carregar palete sozinho; no trânsito também. Tijolo em carroceria de grade alta e carreta carga seca, dois andares, cintas brancas; carga nova: bloco de concreto (furo em arco). Mais fotos: tijolo filmado em plástico, ripa por cima e corda amarrada em zigue-zague; garfo de palete pendurado no munck; motorista em pé na alavanca
- [ ] **T234** acidente com caminhão de tijolo tombado: carroceria de madeira quebrada, centenas de tijolos esparramados na pista e no capim; os soltos têm física simples (pulam e rolam quando a roda pega). Sem complicar: o caminhão do jogador não capota
- [ ] **T235** carreta certa para cada carga: FLORESTAL (chassi próprio com fueiros/arcos, nada de prancha) para tora; BAÚ de alumínio ondulado (trapezoidal) para brinquedo, remédio, sofá, geladeira e palete fechado; CARGA SECA/grade para tijolo, saco, fruta, caixote; prancha laranja com rampa só para máquina e carga especial
- [ ] **T236** tijolo com furo DE VERDADE (borda + fundo afundado) nas faces de fora + relevo na lateral; cintas desenhadas certinho (uma por fileira de palete, catraca, gancho na beira), sofá tinha cinta de menos
- [ ] **T237** batida reage: cerca quebra (hoje atravessa), árvore quebra e desmancha, animal cai de lado com ragdoll na hora (ou foge antes de chegar perto)
- [ ] **T238** campo vivo: bicho anda, levanta a cabeça, pasta; raças por região (Angus, Brangus, Hereford no Sul, Nelore no Centro/Norte, etc.) com várias cores; peão campereando a cavalo, cavalos soltos, milharal, colheitadeira trabalhando com poeira, açude com gente pescando
  - T235 detalhe (5 fotos): ondas do baú DEITADAS (passo ~8 cm), alumínio; também baú liso branco no toco/VUC; portas traseiras de duas folhas que abrem 270° e encostam na lateral; fecho de VARÃO que gira (alavanca embaixo, came em cima e embaixo); por dentro ripas de madeira deitadas na parede para prender corda, teto claro com travessas; para-choque zebrado; proteção lateral de duas barras. Carrega pela porta de trás. Vale para carreta e para caminhão inteiro (truck/toco)
- [ ] **T239** CD (centro de distribuição): galpão comprido claro, fileira de docas numeradas com vedação preta e nivelador, gente com paleteira e esteira de rolo com caixa, porta-palete; o baú encosta de ré e carrega/descarrega pela doca
- [ ] **T240** container: buscar no PORTO (navio cargueiro, pilhas, pórtico), carreta porta-container (esqueleto com travas nos cantos), container fechado, várias cores; bitrem de dois containers
- [ ] **T241** empilhadeira gigante e braço do operador esticado → tamanho real (~2,8 m), operador proporcional
- [ ] **T242** tora flutuando no pórtico → carregar com máquina de garra, feixe por feixe, garra fechada na tora
- [ ] **T243** manchas de sombra enormes no campo sem árvore em cima
- [ ] **T244** carga seca: tampas de madeira são portas (dois lados + traseira), dobradiça embaixo, baixam para a empilhadeira e fecham antes da cinta; alta qualidade
- [ ] **T245** transporte de VIDRO, dois modelos (12 fotos): (a) carroceria de madeira com CAVALETE em A de ferro azul/preto, chapas verdes em pé dos dois lados, cinta e papelão na quina, com ou sem munck; (b) carreta INLOADER fechada: oca, sem eixo no meio, roda independente em cada lateral, teto em cumeeira, porta traseira inteira; dá ré por cima do cavalete em A que está no chão, abaixa a suspensão, braços apertam o vidro, levanta. Minijogo: acertar a ré com o vidro no meio (raspou = trinca). Também no trânsito. Marca só nossa
- [ ] **T246** tirar da tela o ícone verde de engate (só visual) e a alavanca com seta que não mostra efeito nenhum
- [ ] **T247** botão da carga = silhueta de PRANCHETA (não cubo)
- [ ] **T248** mandar print da câmera do helicóptero / plantão de notícia no acidente
- [ ] **T249** freio-motor continua MANUAL (desafio), ícone de motor ao lado do piloto automático, nome e explicação; usar errado (giro alto) gasta o motor
- [ ] **T250** dano igual Euro Truck: cada batida mostra quanto deu (+3%) e o total; acumula; só para no 100%. Socorro tira do canto e põe na estrada; guincho não fica se oferecendo antes
- [ ] **T251** empilhadeira leva UM palete por vez (uma máquina de cada lado na carga seca; no baú uma de cada vez subindo por rampa de aço); operador = pessoa de verdade do jogo sentada, não o boneco de palito
- [ ] **T250b** condição do caminhão ao contrário: começa VERDE em 100% e baixa até 0 (amarelo na metade, vermelho no fim); só para no 0
- [ ] **T252** emenda feia do concreto liso com o asfalto no pátio: transição de verdade (borda, sujeira, junta)
- [ ] **T253** máquina assenta no chão: esteira/roda nunca enterrada nem no ar; mede a altura e a inclinação debaixo dela (vale para tudo que é posto no chão)
- [ ] **T254** empilhadeira: painel e acabamento novos (o de agora parece sucata)
- [ ] **T255** EFEITOS fracos: fumaça do escapamento (partida, aceleração, subida), das máquinas e do trânsito; avião passando; mosquinhas/insetos; chuva que aparece de verdade nas viagens
