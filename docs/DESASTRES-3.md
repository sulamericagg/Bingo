# Desastres 3: cenários refeitos

Pedido do dono (28/12): "Todo o cenário tem que ser praticamente refeito. O cara bate a cabeça e não consegue subir
em cima da casa pra fugir de um tsunami. É muito fácil de escapar. Não é que nem o do Roblox, que vai aquelas torres,
pode cair, pode isso e pode aquilo."

Os lugares e nomes são criação nossa. Não reproduzir mapa, nome ou arte de jogo existente.

## 1. Defeito provado: a escada
- `d3/prefab.ts`: a laje passa 0,2 m das paredes (`rx0 = x0 - 0.2`) e não tem abertura; a escada (`d3/game3d.ts`,
  `lx = x0 - 0.15`) fica embaixo dela. A cabeça bate na laje.
- Regra nova: toda subida tem vão livre no topo (abertura na laje ou escada afastada, com corrimão e patamar).
- Prova obrigatória: um robô sobe TODA escada, rampa e degrau de TODO mapa, nas duas câmeras, sem ajuda. Falhou uma, o
  mapa não entra. A mesma prova roda com os Ajudantes.

## 2. Cada mapa tem uma estrutura grande e um caminho para cima
Mapa = lugar com história, uma estrutura principal alta (15 a 40 m) e duas ou três menores, todas com interior.
Subir é um percurso com escolha: rápido e perigoso, ou longo e seguro.

| Mapa | Estrutura principal | O que cai ou muda |
|---|---|---|
| Vila da praia | farol com escada em caracol + sobrados | telhado, varanda, píer |
| Prédio em obra | esqueleto de 8 andares, andaime, grua | andaime, laje, braço da grua, carga pendurada |
| Parque de diversões | roda-gigante, montanha-russa, torre | cabines, trilho, roda que solta |
| Porto | navio cargueiro, pilhas de contêiner, guindaste | pilhas, navio que inclina e boia |
| Usina e represa | muro da represa, torres, passarelas | muro rompe, passarela |
| Vila no vulcão | templo em terraços, ponte de corda | ponte, terraços, fendas de lava |
| Estação de neve | teleférico, hotel, torre | cabine, avalanche, gelo que quebra |
| Centro da cidade | dois arranha-céus com passarela no alto | vidros, passarela, torre que tomba |

## 3. Não existe lugar seguro para sempre
- Cada desastre muda qual lugar é bom: tsunami pede altura, terremoto pede chão aberto, raio castiga o ponto mais alto,
  tornado arranca topo, incêndio sobe de andar em andar, lava toma o chão.
- Estrutura tem saúde e apoio: pilar perdido faz ranger, rachar, inclinar e só então cair. Sempre há aviso legível.
- A água sobe por andar e empurra; quem está no telhado baixo é alcançado. A altura exigida varia por rodada.
- Dois desastres juntos nas estrelas altas (terremoto e depois tsunami; tornado com incêndio).
- Meta de dificuldade, medida com robôs em 200 rodadas por par mapa/desastre: ★ 65–80% sobrevivem, ★★ 45–60%,
  ★★★ 25–40%. Robô parado no melhor lugar fixo sobrevive a no máximo 35% das rodadas.
- Cair dói e pode eliminar; eliminado vira ragdoll, assiste e volta na próxima rodada. Sem sangue.

## 4. Visual (PADRAO-VISUAL vale inteiro)
- Casa com espessura, fundação, beiral, calha, janela com moldura e vidro, porta com batente, telhado de telha com
  volume; por dentro, cômodos com móveis, que boiam e batem.
- Nada de placa de cor lisa. Caixa de correio, placa, muro e poste são modelos, não cubos.
- Coqueiro e árvores de `src/3d/nature`; água, lava, fumaça e fogo de `src/3d/gfx`.
- O que quebra mostra o miolo (tijolo, viga, ferro) com borda irregular e deixa entulho que se pode subir.

## 5. Desempenho e rede
- Peças em instâncias; só o que está solto simula. Mapa ≤120 desenhos no Mínimo.
- Desabamento sai da mesma semente em todos os aparelhos, com o anfitrião decidindo; quem entra no meio recebe o estado.

## 6. Onde parou (29/12, ramo `wip/desastres3`)
Provas que passaram: `scripts/qa/desastres-d.mjs vila,cidade 2` (D5, D6, D7, D9, D10); 55 desabamentos sem peça no ar.
Rodaram antes dos últimos ajustes de escada, porta, pilar e garagem: repetir.

**Próximo passo: `scripts/qa/subidas3d.mjs` (URL do disaster.html de desenvolvimento) `cidade,vila,deserto 1`.** Última
medida: falharam 14 de 24 na Cidade, 26 de 36 na Vila e 26 de 36 no Deserto. Reto, todos os sobrados passam; faltavam a
torre espelhada e o mirante (o corrimão do telhado tapava a chegada). Depois disso o corrimão mudou de lado e o robô passou
a corrigir a mira quando fica preso; nada disso foi medido. Se ainda falhar torto, ver se é defeito do mapa ou do robô.

Mudou nas subidas, falta print: armário embaixo da escada, pilar ao lado da porta da torre (estava na frente dela), pilar
do sobrado fora da chegada da escada, faixas de subida trocadas nas torres espelhadas (o robô errava o lance), pilares da
garagem mais para fora, sofá afastado da porta.

Falta também:
- medir a dificuldade com robôs (★ 65–80%, ★★ 45–60%, ★★★ 25–40%, parado até 35%): a correção das torres muda o resultado;
- conferir dois carros do 3º andar da garagem que terminaram marcados como quebrados na prova do desabamento;
- ver em tela: miragem, vento nas plantas, cinza do vulcão, boneco mole, cartão entre rodadas inteiro, qualidade Mínima;
- medir FPS e testar online; juntar `wip/gfx` (cbd05f1, beira da praia); `src/3d/break` nos outros jogos.
