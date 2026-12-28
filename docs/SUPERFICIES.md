# Superfícies contínuas (`src/3d/surface`)

Sujeira, tinta, lama, neve, molhado e queimado são **uma máscara contínua no espaço do mundo**, nunca um valor por bloco (`PADRAO-VISUAL.md` §7).
Duas paredes que se encostam leem a mesma máscara; o canto e a emenda somem sozinhos. Já em uso na loja, no Mercadinho e na fábrica do Pink (`src/games/pink/pele.ts`).

## Receita
```ts
import { SurfaceMask, layerBlend } from '../../3d/surface';

// 1. um ambiente = uma textura pequena; cada parede/piso é um recorte (metros, eixos do mundo)
const mask = new SurfaceMask([
  { id: 'L', o: [-4, 0, 0], u: [0, 0, -1], v: [0, 1, 0], w: 8, h: 3 },   // parede esquerda
  { id: 'B', o: [-4, 0, -8], u: [1, 0, 0], v: [0, 1, 0], w: 8, h: 3 },   // parede do fundo
], 512);                                                                  // 256–384 no Mínimo
mask.wetCh = 1;                                                           // este canal seca sozinho (mask.dry segundos)

// 2. material com a segunda camada (sujeira, neve, lama…)
layerBlend(mat, { mask, ch: 0, wet: 1, over: { map: sujo, normal: sujoN, repeat: 0.4, cover: 0.8 } });

// 3. cada malha, já no lugar: grava em cada triângulo qual pedaço da máscara ele lê
mesh.updateMatrixWorld(true);
mask.bind(mesh);

// 4. uso
mask.paint(0, (p) => 0.8);                                    // estado inicial (função da posição)
mask.brush(ponto, { ch: 0, to: 0, amt: dt * 4, r: 0.35 });    // esfregão: borda macia e irregular; devolve m² mudados
mask.brush(ponto, { ch: 1, to: 1, r: 0.35 }); mask.drip(ponto); // molhado e escorrido
mask.settle(0, 0, ponto, 1.4);                                // o resto some em onda, a partir da mão
mask.update(dt);                                              // todo quadro: ondas, escorrido, secagem, envio à placa
```
- `raycast(ray)` diz onde a mão encostou; `mean`/`meanAt` dizem quanto falta limpar (meta do jogo).
- `encode`/`decode` guardam a máscara em texto curto (save e rede). No online, mande a **pincelada** (ponto, raio), não a textura.
- `inherit(antiga, canais)` ao refazer o ambiente (ampliou a sala): a sujeira continua onde estava.

## Outras peças
- `weldWall(pontos, { h, t, closed })`: parede com canto em meia-esquadria e 2 cm enterrados. Sem fresta, sem face dobrada.
- `terrainBlend(mat, camadas)`: terra, grama, areia e pedra pela altura da textura; o peso vai no atributo `aSplat` (vec4) do vértice.
- `SURFACE_GLSL` (`sfNoise`, `sfHeight`): para quem monta o próprio shader (terreno, água).

## Erros comuns
- **UV em metros pela posição no mundo.** UV por peça faz a textura recomeçar na emenda, e aí a máscara não salva.
- Uma face só por parede. Duas caixas no mesmo plano piscam (foi o "pontilhado" da fachada do Pink: a laje terminava no plano da parede).
- Não crie uma máscara por parede: o pincel só atravessa o canto dentro da mesma máscara.
- `bind` depois de mover a malha; malha fora do recorte (`slack`, 16 cm) não recebe máscara.

## Teste
`node scripts/dev/pink-parede.mjs <pasta> [nível] [shop|grocery]`: seis quadros limpando através do canto e um print a 1 m dele. Reprovado se aparecer linha reta entre sujo e limpo.
