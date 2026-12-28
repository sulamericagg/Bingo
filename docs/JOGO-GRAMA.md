# Capim Gigante (nome provisório) — projeto

Pedido do dono (28/12, vídeo `f28cd6ad-*`): cortar grama, "tem vários métodos, é tipo um Tycoon, tu vai evoluindo e por isso é satisfatório".
Online até **4**, todo mundo se ajudando; sozinho também funciona. Referência só de mecânica e nível de qualidade; tudo original, sem marca.

## Ideia em uma frase
O Bloop herda uma casa engolida pelo capim mais alto que ele. Começa com uma **tesourinha sem ponta** e termina com um esquadrão de
máquinas; embaixo do capim há um mundo escondido (parquinho, lago, gnomos, caminho, um carro antigo) que vai aparecendo.

## Laço
1. Cortar → capim cai, voa e vira pilha → recolher → vender/compostar → comprar ferramenta melhor.
2. Limpar um trecho → revela coisa escondida → restaura → o quintal fica bonito e vale mais.
3. Terminar a casa → a vizinhança chama: casas de clientes com pedidos (praia, castelo, campo de futebol, zoológico, desenho no gramado).

## Ferramentas (cada uma corta, soa e vibra diferente)
tesourinha → tesoura de jardim → foice de brinquedo → roçadeira de fio → cortador de empurrar → cortador a motor → trator de cortar →
giro-zero → cabras/ovelhas → robôs → máquina gigante. Mais: soprador de folhas, rastelo, aparador de borda, regador, rolo que faz listras.
- Capim de tipos: macio, bambu, espinhento, brilhante à noite, que cresce de novo se deixar. Obstáculos: pedra, formigueiro, aspersor, toupeira.
- Porcentagem limpa por área, com varinha que mostra os fiapos que faltam (nunca ficar caçando o último fio).
- Capricho dá nota: listras retas, borda certinha, sem pilha esquecida.

## Juntos (até 4)
Dinheiro e quintal do grupo. Um corta, um sopra, um recolhe, um dirige o caminhão; lona carregada a dois; máquina grande com motorista e
operador do braço. Área e pedidos escalam com o número de jogadores. Entrar no meio, sair e voltar com as mesmas coisas.

## Técnica
- Capim instanciado por GPU com **mapa de corte** (textura de altura por célula): corta na forma exata da lâmina, dobra quando pisa, listra
  conforme a direção, balança no vento. Lâminas cortadas viram partículas de GPU e depois pilhas (campo de volume).
- O mapa de corte é o estado de rede (blocos comprimidos por diferença); quem cortou decide, o servidor junta.
- Metas: tablet velho 30 fps, até ~120 draw calls; densidade por nível, com chão texturizado que esconde a falta de lâmina.

## O segredo do vício (observação do dono)
"Parece que está fazendo muita coisa, mas está lentão e tu não percebe": ferramenta fraca com resposta forte. Cada toque responde na hora com
som, vibração leve, fiapo voando e número subindo; animação longa e fluida; barra sempre andando; próxima compra sempre à vista. Vale para a Agulha.
