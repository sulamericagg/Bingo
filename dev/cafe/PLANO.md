# Capítulo 6: CAFÉ (sala N)

Pedido do dono do jogo: fase GRANDE como Poppy Playtime, puzzles antes do chefe, e o chefe é uma perseguição de barco num rio de chocolate com café, com arpão, frenética no espírito da luta do lago de Resident Evil 4. Inspiração de ritmo apenas: bicho, cenário, falas e mecânica são nossos.

Referências em `dev/cafe/ref/` (`fase.txt` tem o roteiro de puzzles; as imagens são direção de arte; a planta é proposta). Onde `fase.txt` e este plano discordarem, vale este plano: **a fuga é de barco, não de vagão** (o vagão vai para a Massa original, capítulo 7).

## Espaço (planta x 155 a 185 para a torrefação, rio seguindo para y negativo ou onde couber sem encostar em outra sala)
1. Chegada pela câmara fria da menta: corredor curto que esquenta (porta fecha atrás, não volta).
2. Torrefação central: salão redondo com três torradores gigantes, anel em +0 e +4 m, passarelas, trilhos, sacas, janelas altas com mata seca. É a praça: o jogador volta a ela e ela muda a cada puzzle. Dois níveis bastam; três só se o celular aguentar.
3. Salas ligadas: pesagem de grãos, separação por peso (balancim), galeria dos torradores, doca do rio.
4. Rio subterrâneo em circuito (cais de tijolo de um lado, rocha do outro, pilares, correia, lâmpadas): arena da perseguição.

## Puzzles (pista sempre visível no cenário, resposta sorteada)
- P1 Pesagem: cestos com pesos gravados; puxar com o gancho o que fecha a conta do balancim.
- P2 Torra: três tambores, três cartões de cor de torra (um cartão caiu atrás do tambor: a marca só aparece na lente). Girar até a cor do grão bater com o cartão.
- P3 Bandejas: deslizar na direção do fluxo gravado para abrir a passagem do anel de cima.
- P4 Comporta da doca: nível do rio na faixa do visor, solta o barco.
Entre eles, batidas metálicas lentas que param quando o jogador para. O bicho se finge de tambor imóvel: um dos tambores do salão muda de lugar entre uma visita e outra. Só um susto grande antes do rio.

## O bicho
Massa de café e chocolate que mora dentro de um tambor de torra rachado: couraça de chapa rebitada, brasa e vapor nas frestas, braços de grão e melaço, três válvulas de alívio em latão nas costas. Ouve ruído e a pulsação das máquinas. Em terra rola e se apoia nos braços; no rio só as costas aparecem. Nada de peixe, nada parecido com a criatura do outro jogo.

## A perseguição de barco (o coração do capítulo)
Barco de serviço de metal com manche e farol (ver `massa_rio.jpg`). A corrente de carga do barco engata na couraça e **ele reboca o barco**.
- Jogador controla: leme para os lados (analógico ou A/D), olhar livre, **segurar para erguer o arpão, soltar para arremessar**. Arpão de carga preso em corda: volta à mão em 1,5 s. Arco fino de mira mostra a queda.
- Ciclo: (a) rebocando, desviar de pilares, boias e sacas; (b) ele afunda, a corda afrouxa, silêncio, a onda crescendo mostra de que lado vem; (c) emerge e vem de frente, boca de tambor aberta com brasa: acertar o arpão na válvula acesa o faz virar; errar ou não atirar, o barco leva a pancada. Três válvulas, cada volta mais rápida, com destroços novos.
- Fim: com as três válvulas abertas ele perde pressão. Último arremesso de perto prende a corda na comporta de exaustão; ela desce e o isola do outro lado. A corda enrola no pé do jogador por dois segundos (soltar apertando o botão) e o barco encosta. Não mostrar que morreu.
- Sem barra de vida, sem número na tela. Erro: barco aguenta 3/2/1 pancadas conforme a dificuldade e volta ao início da volta em que estava.
- Difícil é mais esperto (finge de um lado e vem do outro), não mais injusto: aviso mínimo de 0,9 s, sempre com um lado livre.

## Água (tem que ficar linda e leve)
Soma de 4 ondas de Gerstner mais a onda do bicho, **a mesma função em JS e no vertex shader**, para o barco ler a altura na CPU sem ler nada da GPU. Barco com 4 pontos de flutuação: sobe, inclina e empina. Malha radial em volta do barco com mais triângulos perto. Duas camadas de normal correndo. Espuma por compressão da onda (Jacobiano), no casco e nas pilastras (distância na planta). Rastro em V do barco. Cor de chocolate com brilho grosso, translucidez só na crista fina. Respingos instanciados. Nada de FFT nem de ler textura da GPU.

## Item e saída
Ficha do café e fusível de comando. Próximo capítulo: Massa original (7); enquanto ela não existe, o café leva ao escritório (8).

## Falas (voz provisória; o dono vai dublar)
"Essas batidas vêm dos tambores." / "Tinha três tambores aqui. Agora são quatro." / "O rio é a única saída." / "Ele tá puxando o barco!" Passeio: "A torrefação agradece sua visita." Nada pode revelar de quem é a voz do passeio. Sem palavrão.
