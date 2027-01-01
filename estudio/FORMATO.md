# Formato do projeto do ChoccoFun Estúdio

Versão 1. Cada cena é um `.zip` (itens guardados sem compressão) com `projeto.json` na raiz e as gravações em pastas.

## Medidas

Posições em metros na planta do jogo: `x` leste, `y` norte, `z` altura. Para o three.js: `(x, z, -y)`.
Giro `a` em radianos: 0 olha para o norte e cresce para o leste. Tempos em segundos desde o começo da cena.
Giros da câmera, da cabeça e dos ossos são quaternions `[x, y, z, w]` já nos eixos do three.js.

## Itens do zip

Só valem `projeto.json` e nomes que casam com
`(cameras|audios|videos|rostos|fotos)/[a-z0-9]{4,24}.(json|bin|webm|mp4|m4a|mp3|ogg|wav|jpg|png|webp)`.
Quem lê deve ignorar o resto e nunca usar esses nomes para criar arquivos fora da pasta escolhida.

| Item | Conteúdo |
|---|---|
| `cameras/<tomada>.json` | `{versao, modo, amostras:[[t, x,y,z, qx,qy,qz,qw, fov], …]}`. `t` conta do começo da tomada; `fov` vertical em graus. `modo`: `arcore` (andou de verdade), `giro`, `toque` |
| `audios/<captura>.*` | a voz, sem tratamento |
| `videos/<captura>.*` | o vídeo da câmera da frente (opcional) |
| `rostos/<captura>.json` | `{versao, canais, t, b, r, p, rec, neutro, video}`, um item por quadro rastreado |
| `rostos/<captura>p.bin` | os pontos do rosto |
| `rostos/<captura>q.bin` | o recorte do rosto, quadro a quadro |
| `fotos/<objeto>.jpg` | foto posta em cena |

Rosto: `canais` são os nomes das expressões do MediaPipe (iguais aos do ARKit: `jawOpen`, `eyeLookInLeft`, `browInnerUp`…), `b[i]` os valores de 0 a 1 na mesma ordem, `t[i]` o instante, `r[i]` o giro da cabeça em relação ao descanso (`neutro`), `p[i]` a posição em centímetros diante da câmera, `rec[i]` o recorte `[x, y, lado]` em pixels do vídeo de tamanho `video`.
Esquerda e direita são as da pessoa filmada.

`…p.bin`: `uint32` 0x31544643 ("CFT1"), `uint32` n, depois n × 478 × 3 `int16`. Dividir por 32767 dá x e y dentro do recorte (0 a 1) e z na mesma escala.
`…q.bin`: `uint32` 0x31514643 ("CFQ1"), `uint32` n, n × `uint32` com os tamanhos, depois n JPEG em fila (320 × 320). Tudo em little-endian.

## projeto.json

| Campo | Conteúdo |
|---|---|
| `formato`, `versao` | `"choccofun-estudio"`, `1` |
| `id`, `titulo`, `momento`, `obs` | identificação, onde entra no jogo, observações |
| `criado`, `alterado`, `capa` | datas em milissegundos e miniatura (data URL) |
| `palco` | `{id, lampadas, ceu, lanterna, claridade}`. `id` é uma sala do jogo (`A` a `F`) ou um palco provisório (`capsulas`, `escritorio`, `fachada`, `rua`, `cozinha`, `ambulancia`, `corredor`, `vazio`) |
| `objetos[]` | `{id, tipo: caixa\|foto, nome, x,y,z, l,c,h, a, cor, arquivo}` |
| `elenco[]` | `{id, quem, rosto: video\|boneco, chaves[]}`. `quem` é a chave do personagem, não o nome: `protagonista`, `fundador`, `esposa`, `filho`, `guia`, `comprador`, `outro`, `cacau`, `chiclete`, `wafer` |
| `elenco[].chaves[]` | `{id, t, x,y,z, a, jeito, pose, olhar}`. `jeito` diz como se chega até ali: `suave`, `andar`, `correr`, `seco`. `pose`: `{q:{osso: quaternion}, qd:[quadril], mE, mD}`, mãos `solta`, `aberta`, `fechada`, `aponta`. `olhar` é um ponto da planta ou `null` |
| `planos[]` | `{id, nome, ini, dur, entra, tomada, tomadas[]}`. `tomada` é a que vale; `entra` é onde ela começa a ser usada. Tomada: `{id, nome, criada, dur, modo, suave, arquivo}` |
| `capturas[]` | `{id, quem, dur, criada, uso: guia\|final, origem: gravado\|importado, audio, video, rosto, pontos, quadros, fps, ajuste, volume}`. `ajuste` em milissegundos atrasa o rosto em relação à voz; `volume` é `{fps, v[]}` de 0 a 1 |
| `falas[]` | `{id, quem, ator, texto, ini, dur, entra, captura, porcima}`. Duas vozes só se cruzam quando uma tem `porcima` |
| `legendas[]` | `{id, quem, texto, ini, dur, fala}` |
| `eventos[]` | `{id, t, dur, acao, texto, pos, alvo, para, som, forca}`. `acao`: `texto`, `abre`, `fecha`, `apaga`, `acende`, `pisca`, `fumaca`, `treme`, `move`. `alvo` é uma peça do palco ou um objeto |
| `notas[]` | `{id, t, texto}` |

Mudança que quebre a leitura sobe `versao`. O aplicativo e o conversor recusam versões mais novas que a deles.

## Do zip para o jogo

`python3 tools/cena_importa.py cena.zip --saida PASTA [--mp3] [--guia]` confere tudo e grava `PASTA/<id>/cena.json` com os áudios ao lado.
Nele cada plano já traz `camera` com o movimento suavizado, 30 amostras por segundo, `t` contado do começo do plano, só da tomada que vale.
`capturas` vira um mapa por id com o rosto dentro. `--guia` leva também vídeos, pontos e fotos, para reconstruir a cena.

`estudio/js/toca_cena.js` toca o resultado e não depende de nada:

```js
const cena = await (await fetch('…/cena.json')).json();
const tc = new TocaCena(cena, {
  ator: a => ({ poe(corpo, t) {}, rosto(r) {} }),      // corpo: x,y,z,a, q (ossos), olhar; rosto: b (expressões), cabeca
  legenda: (quem, texto, dur) => {}, toca: (fala, atraso) => {}, evento: e => {}, efeitos: r => {} });
// a cada quadro
if (!tc.passo(dt, camera)) fim();
```

Os nomes dos personagens vêm de `jogo/js/nomes.js`. `paraFilme(cena)` devolve os planos no formato de `jogo/js/filme.js`, sem inclinação lateral nem zoom dentro do plano.
