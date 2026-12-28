# Garimpo — A Grande Viagem (e os sistemas que ela empresta para os outros jogos)

Dono, 28/12: "longas viagens com caminhão, tipo SnowRunner… tem o barral, o cara tem que passar; trocar a marcha, 4x4, claro que tem o automático… tu pode levar uma escavadeira junto…
botar um bot pra te seguir, que nem a dupla que vai se seguindo… dá um problema, tu desce, entra na escavadeira, sai o bot e ele fica esperando o comando… tira o barro, põe terra em cima, mistura, faz secar com
areia… ou puxa na 4x4, troca os pneus… do garimpo até a refinaria… lá tem animação, as coisas girando… primeira pessoa… interfaces top… sistemas compartilhados."
Só a mecânica serve de referência; mapa, máquinas, nomes e visual são nossos.

## A viagem
Garimpo → estrada de terra → atoleiro → serra → balsa ou ponte → rodovia → cidade → **refinaria**. Rota escolhida no mapa: curta e braba, ou longa e mansa. 8 a 20 min cada, com pontos de parada que salvam.
O caminho é aberto (dá para sair da trilha), muda com a chuva e guarda o que você fez: atoleiro consertado continua consertado.

## Dirigir
- Automático por padrão (criança acelera e vira). Manual opcional: marcha H, reduzida, 4x4, bloqueio, calibragem. O jogo sugere com ícone e voz quando faz falta.
- Pneus: estrada, misto, lama, corrente. Troca com macaco e chave, em animação de mão, na oficina ou no meio do mato.
- Peso, altura da carga e lona contam: carga alta tomba, sem lona cai e molha.
- Primeira pessoa na cabine: volante, alavanca, painel vivo, retrovisor que mostra a carreta, limpador, vidro sujo, retrovisor com enfeite.

## Barro de verdade (compartilhado: `src/3d/ground/`)
Cada célula tem altura, **umidade**, **firmeza** e **material** (terra, barro, areia, brita, tora). Pneu e esteira afundam, abrem sulco, jogam barro e deixam marca. Chuva molha, sol e vento secam.
Consertar é física, não botão: tirar o barro mole com a escavadeira; jogar terra seca, areia ou brita e misturar (umidade cai, firmeza sobe); compactar passando por cima; deitar toras; abrir vala para escoar a água;
esperar secar. Um medidor de cor no chão mostra se passa: vermelho, amarelo, verde.
Outros jeitos: guincho em árvore ou veículo, corda puxando pelo 4x4, esvaziar pneu, aliviar carga, dar a volta. Nunca fica preso para sempre: resgate sempre existe, custando tempo ou moeda.

## Comboio e companheiro (compartilhado: `src/3d/buddy/`)
- Um Bloop parceiro dirige o segundo veículo (prancha com a escavadeira, 4x4 de resgate, pipa). **Desligado por padrão**, com quantidade, como os Ajudantes. No online, amigos ocupam os lugares.
- Segue pela trilha que você fez, guarda distância, para quando você para, desvia, avisa quando atola, e não atrapalha.
- Você chega na máquina e toca para entrar: ele desce, fica do lado e espera. Comandos numa rodinha de ícones: vem comigo, espera aqui, dirige esse, me puxa, descarrega, vigia.
- Vida própria: anda ao lado, olha para onde você olha, comemora, senta, aponta o problema. Nunca some da vista por teletransporte se a câmera está olhando.
- Descarregar a escavadeira: rampa da prancha, soltar correntes, descer de esteira, e o contrário.

## Refinaria (a chegada tem que ser um espetáculo)
Balança da portaria → tombador que levanta o caminhão → esteira → britador → moinho de bolas girando → peneiras vibrando → tanques com pás → centrífuga → forno → **ouro líquido na fôrma** → barra carimbada.
Tudo gira, vibra, brilha e faz som próprio. Dá para operar cada etapa num minijogo curto ou só assistir. Paga pelo teor, peso e capricho.

## Sistemas que saem daqui para os outros jogos
| Sistema | Lugar | Quem usa depois |
|---|---|---|
| Veículo (motor, marcha, tração, suspensão, reboque) | `src/3d/vehicle/` | Mundo, Capim (trator), Desastres, Voo (pista), Rally |
| Chão vivo (barro, areia, neve, sulco, cavar) | `src/3d/ground/` | Mundo, Jangada (ilha), Cava, Capim, neve do Noites |
| Companheiro e comboio | `src/3d/buddy/` | Noites, Mundo, Jangada, todos com Ajudantes |
| HUD de veículo e máquina | `src/ui/hud3d/` | todos com veículo |
| Modelagem, materiais e níveis de detalhe | `src/3d/model/`, `gfx/` | todos |
| Máquinas de fábrica (esteira, moinho, prensa) | `src/3d/machine/` | Agulha, Bloop Pink (fábrica), Mundo (redstone) |
| Água e barcos | `src/3d/gfx/`, `src/3d/boat/` | Jangada, Mundo, Desastres, Voo |
Regra: módulo comum não conhece jogo nenhum, tem guia de uma página, exemplo na vitrine e simulação em passo fixo igual para todos no online.
