# Agulha no Palheiro (nome provisório) — projeto

Pedido do dono (28/12, vídeo `001b585c-*`): "esse da agulha no palheiro tem como construir um mega sistema". Online até **6**, todo mundo
se ajudando; sozinho também funciona. Referência só de mecânica e nível de qualidade; nome, personagem, arte, textos e máquinas são nossos.

## Ideia em uma frase
Um celeiro com um palheiro gigante; dentro dele, agulhas e tesouros perdidos. Você começa com a mão, vende palha, compra ferramentas e
máquinas, e no fim uma fábrica maluca peneira o palheiro sozinha enquanto a turma procura a **Agulha Dourada** da vovó.

## Laço (segundos → minutos → horas)
1. Pegar um punhado → ver se tem agulha → jogar na esteira → moeda sobe com combo.
2. Encher balde/carrinho → despejar → comprar melhoria na árvore → o próximo punhado é maior.
3. Montar esteiras e máquinas → o palheiro diminui de verdade → etapa nova, palheiro novo e maior.

## Etapas (cada uma muda o jeito de jogar)
| # | Etapa | Ferramentas | Novidade |
|---|---|---|---|
| 1 | Mão | mão, pazinha, vassoura, balde | achar no olho; brilho rápido quando a luz bate no metal |
| 2 | Força | garfo de feno, pá, **carrinho de mão**, ímã na vara | física de despejar; rampa |
| 3 | Esteira | esteiras, plataforma de despejo, enfardadeira, rolo | montar a linha (encaixe em grade, prévia verde/vermelha) |
| 4 | Fábrica | garra, aspirador, peneira vibratória, scanner, separador por ímã, energia | palha vira produto: fardo, tijolo ecológico, papel, ração, chapéu |
| 5 | Loucura | drones, robô-galinha, tornado de bolso, mega-aspirador | palheiro do tamanho de uma montanha; final surpresa |

- Agulhas são coleção (24, com nome e história engraçada) num armário com vitrine; cada uma dá um bônus permanente.
- No meio da palha há mais coisas: meia, patinho, galinha dormindo, moeda antiga, ratinho, chave do baú. Nunca passa muito tempo sem achar algo.
- Dificuldade justa: "quente/frio" por som e vibração quando está perto; ninguém fica preso sem dinheiro.
- Recompensa com peso: preço cresce, mas sempre há algo comprável em 1–3 min.

## Juntos (até 6)
Dinheiro, palheiro, fábrica e árvore são do grupo. Funções que se completam: um cava, um leva, um despeja, um monta, um opera o scanner.
Carga pesada anda mais rápido a dois; gangorra/guindaste a dois; punhado passado de mão em mão; achou agulha → todo mundo vê e comemora.
Palheiro escala com o número de jogadores. Entrar no meio, sair e voltar com as mesmas coisas.

## Técnica
- Palheiro = campo de altura/densidade com contagem exata em número; a superfície é palha instanciada de verdade perto da câmera e textura
  com normal longe. Buraco aparece onde cavou, desmorona e escorre. Fios soltos com física limitada por nível de qualidade.
- Simulação em passo fixo, com estado pequeno (delta de células) para a rede; servidor/anfitrião decide quem achou a agulha.
- Metas: tablet velho 30 fps, até ~120 draw calls; contar palha por nível e medir.

## Segundo vídeo do dono (28/12, `bc11cb35-*`): o que aproveitar
- Detector com barra de sinal e telinha; a agulha não aparece de graça: cai no meio da palha, brilha, e dá para perder de novo (tensão boa).
- Achou: cartão de comemoração com a agulha girando, raridade e o bônus que ela dá; mostra quantas faltam.
- Garfo levanta um tufo que balança e solta fios; marca no monte onde cavou.
- Montar plataforma e escada em volta do monte com prévia vermelha/verde, preço e altura; subir para cavar o topo.
- Monte de vários metros, que ocupa o céu quando se olha de baixo.
