# Como montar um capítulo

Padrão a copiar: sala em `tools/caramelo.py` (letra G), peças prontas em `tools/kit.py` e `tools/geo.py`, cálculo em `tools/testes/calcula_sala.sh`,
capítulo em `jogo/js/cap4.js` (exporta `cria(c)` e `CP4`), criatura em `jogo/js/caramelo.js`, falas em `jogo/js/falas.js`, ligação em `jogo.js`
(procure `cria4`), `motor.js` (caixa da sala, procure `G:{min`), `capitulos.js`, `tools/assa.py`, `tools/cena.py`, `tools/ambiente.py`. Testes: `tools/testes/robo4.cjs`.

Coordenadas: planta em metros, x leste, y norte, z altura; no three é (x, z, -y). Passo de teste sempre 1/30 s.

## Regras do dono do jogo
- O cenário nunca é um plano nem uma caixa: curvas, desnível, escada, passarela, arcos, teto com vigas e canos, cantos que escondem caminho. Parece grande mesmo sendo pequeno.
- Nada flutua. Cano, corrimão, cabo e prateleira têm presilha, flange ou pé. Cano que entra na parede tem colar e mancha em volta. Nada atravessa nada.
- Nada a seco: toda junção tem sujeira, rejunte, escorrido ou mistura de textura. Relevo de verdade (mapa `_h.jpg`) em tijolo, piso, máquina e engrenagem.
- Máquina tem parafuso, relevo, placa, medidor, cabo, graxa. Nunca cilindro liso. Cada setor tem um piso diferente.
- Banco e cadeira viram para a sala. Pallet com carga apoiada. Placa inteira, sem corte.
- Primeiro os quebra-cabeças, depois a criatura. Ela se forma numa cena com câmera, sem sombra adiantada. No máximo um susto grande a cada 5 a 10 minutos.
- As soluções são sorteadas a cada partida. A pista está sempre no cenário: o jogador olha e entende onde apontar a lente do celular (marca de sujeira, tinta riscada). A lente só mostra símbolos e marcas.
- Som que manda mais que a imagem: passos pesados, pó, tremor de câmera.
- Mão sempre agarra nos pontos `ima_*`. Nada de dedo atravessando.
- Morte com cena própria, sem palavrão, sem sangue além do que já existe. Modo difícil mais esperto, nunca injusto. Sem emoji.
- Não mostrar o rosto do Nathan. Não revelar de quem é a voz do passeio. Não falar em fundador vivo antes do escritório.
- Legenda curta e séria, em português do Brasil. Uma fala por vez.
- Salva em pontos de controle. Porta fecha atrás, sem voltar.
- Nada tirado de outros jogos, filmes ou pessoas reais. Textura de fora só CC0 (Poly Haven), anotando o nome para `jogo/LICENCAS.txt`.
- Nenhuma senha ou chave. Nenhum nome de modelo de IA em arquivo.
- Meta: 30 quadros por segundo num Samsung A32. Triângulos, texturas e chamadas de desenho perto da sala G.
- Criatura com pernas usa `jogo/js/pes.js`: cada pé acha a altura do piso, o quadril desce e o pé acompanha a rampa.

## Segundo exemplo: capítulo 5 (sala M, menta)
Sala em `tools/menta.py`, texturas, placas e sons em `tools/menta_arte.py`, criatura com pernas em `tools/menta_bicho.py`, jogo em `jogo/js/cap5.js` e `jogo/js/menta.js`.
Testes que servem de molde: `rascunho.sh` (geometria e luz rápida), `folha5.cjs` (vários ângulos em uma foto), `conta.cjs` (triângulos e chamadas de desenho de qualquer capítulo), `bicho5.cjs` (a criatura é justa?) e `robo5.cjs` (joga tudo).
Luz da sala M: o canal `lamp` são as lâmpadas da fábrica e o canal `ceu` é o verde e o azul que vêm de trás dos ventiladores. Refletor que acende e apaga usa a luz viva (`uPp` e `uPc`), uma por vez.
