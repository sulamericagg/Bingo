# GFX — módulo gráfico compartilhado (`src/3d/gfx/`)

Céu com dispersão atmosférica, nuvens, luz e névoa coerentes, materiais PBR procedurais, partículas de
GPU, pós-processamento (bloom, FXAA, perspectiva aérea, motion blur), geometria procedural e água.
Tudo é orçado por **nível de qualidade** (`Tier` 0–3 de `src/core/quality.ts`): o nível 0 roda em
WebView de tablet velho com um passe só; o nível 3 liga tudo. Sem dependência nova (só `three`).

- Página de demonstração: `dev-gfx.html` (só no servidor de dev: `npx vite --port 5401`).
  `?tier=0..3&hour=13&weather=storm&view=sky|eye|mats|matsClose|lava|geo|fx|water|shore|all&mb=0|1&spin=1&ui=0`
  (também `view=volcano`) e, para testar caminhos alternativos, `&gfxnofloat` (sem alvo meio-float) e `&gfxno3d` (sem textura 3D).
- Teste: `QA_URL=http://127.0.0.1:5401/ node scripts/qa/gfx.mjs [níveis] [grupos]`
  (grupos: `sky,clouds,mats,geo,fx,water,post,alt`). Tira os prints, monta as folhas, mede desenhos/triângulos/
  texturas/passes, confere transição de clima e de hora sem salto e vazamento no `dispose`.
- Desastres 3D antes/depois: `node scripts/qa/gfx-disaster.mjs <prefixo> [nível] [casos]` — **use `vite preview`
  com build novo** (com o servidor de dev o navegador do teste pode servir o pacote antigo pelo service worker).

## Uso em um jogo (o caminho curto)

```ts
import { createEnvironment } from '../../3d/gfx';

const env = createEnvironment(renderer, scene, camera, {
  quality: gov.tier,            // 0..3 (ou gfxQ(tier, { ...ajustes }))
  preset: 'day',                // day | morning | sunset | night | overcast | storm | desert | snow | volcano | ocean
  sun, hemi,                    // opcional: luzes que o jogo já tem (o env passa a comandar cor/força/posição)
});

// por quadro
env.update(dt);                 // hora, clima, luzes, névoa, partículas de clima, mapa de ambiente
env.render();                   // nuvens → cena → pós (no lugar de renderer.render)

env.setTime(18.2, 20);          // vai para 18h12 em 20 s
env.setWeather('storm', 8);     // fecha o tempo em 8 s — nada muda de repente
env.setWeather({ cover: 0.7, rain: 0.4 }, 3);   // estado parcial também vale
env.sky.flash(1);               // clarão de raio

env.particles.burst('debris', pos, { count: 12, color: 0x8a6a4a });
const chamine = env.particles.emitter('smoke', { rate: 14 }); chamine.pos.set(x, y, z);

env.stats();                    // { calls, triangles, passes, textures, post, clouds, particles... }
env.dispose();                  // devolve fog/background/environment da cena
```

Regras que evitam surpresa:

- Chame `env.render()` e **não** `renderer.render()`: nos níveis 2–3 a cena vai para um alvo HDR e o tom
  (ACES) é aplicado no último passe. O `env` lê o tamanho e o pixel ratio do renderer sozinho.
- Trocou de nível no meio do jogo? Descarte o `env` e crie outro; materiais de água feitos com o céu antigo
  precisam de `rebindWaterSky(mat, env.sky)` / `water.setSky(env.sky)` (o Desastres faz isso em `Env3D.initGfx`).
- A névoa é `scene.fog` (FogExp2). Com pós, ela é misturada num espaço que dá a mesma aparência do caminho
  sem pós: a cor base é igual nos quatro níveis.
- Ao sair do jogo: `env.dispose()` e, se ninguém mais usa o gfx, `disposeGfxCaches()` (texturas PBR, ruídos,
  atlas de partículas, normais da água).

- Debaixo de céu fechado quase não sobra luz direta (`sky.minSun = 0.12`): se o jogo precisa ler volume em
  tempestade (casas, árvores), suba para ~0,4 logo depois de criar o ambiente.

## Peças (todas exportadas por `src/3d/gfx/index.ts`)

| Arquivo | O que tem |
| --- | --- |
| `quality.ts` | `gfxQ(tier, over?)` (tabela de orçamento `GfxQ`), `gfxCaps(renderer)`. |
| `prefs.ts` | `motionBlurPref()`, `setMotionBlurPref(on)`, `onMotionBlurPref(f)` — sem `three`, usado pelos Ajustes. |
| `atmosphere.ts` | Tabela 32×32 do céu (Rayleigh + Mie + ozônio) calculada na CPU, com acabamento de desenho (crepúsculo, azul fundo de dia). |
| `sky.ts` | `Sky`: céu em triângulo de tela cheia, sol, lua, estrelas, camada de nuvens 2D, `WEATHER` (clear, fair, cloudy, overcast, rain, storm, snow, fog, sandstorm, ash), `setTime`, `setWeather`, `flash`, `setGround`, `light` (cores e forças já suavizadas), `applyLights`. |
| `clouds.ts` | `Clouds`: nuvens volumétricas por raymarch em alvo de baixa resolução com reprojeção temporal (níveis 2–3). Cai para a camada 2D sem textura 3D. |
| `pbr.ts` | `pbrMaterial(kind, opts)` para `grass dirt sand rock wood planks metal rust concrete asphalt brick tile fabric snow paint` (`paint` = tinta/esmalte/louça: a cor vem de `color` ou do vértice) (albedo + normal + ORM gerados e guardados em cache; nos níveis 0–1 vira Lambert com uma textura). `lavaMaterial`, `lavaTexture`, `LAVA_GLSL`. |
| `particles.ts` | `GpuParticles`: quads instanciados, simulação no vertex shader, uma chamada de desenho para o pool. Tipos: `smoke fire sparks ember dust splash foam leaves debris steam snowpuff flash`. Clima: `setWeather({ rain, snow, dust, leaves, embers, wind })`. |
| `post.ts` | `Post`: cena HDR + profundidade, partículas suaves (meia resolução), motion blur de câmera, bloom, FXAA, perspectiva aérea, ACES, vinheta, resolução dinâmica. |
| `procgeo.ts` | `volcanoGeometry` (encosta com barrancos, cratera, lago e rios de lava), `rockGeometry`, `cliffGeometry`, `bevelBox`, `lathe`, `sweep`, `tube`, `fuselage`, `extrudeShape`, `circleShape`, `mergeColored`, `smoothNormals`, `bakeAO`, `makeLOD`/`disposeLOD`. |
| `water.ts` | `Water.ocean / lake / river` (ondas de Gerstner, espuma na margem por mapa de profundidade, reflexo do céu e das nuvens), `fluidMaterial` + `setFluidLook` + `syncWater` para malhas do jogo (enchente, lava, lama, neve), `FLUIDS`. |
| `env.ts` | `createEnvironment` (acima). |
| `fade.ts` | `nearFade(material, perto, longe)`: o que encosta na câmera (copa, toldo) some em pontilhado em vez de tapar a tela. |
| `noise.ts` | Ruídos determinísticos (`fbm2/3`, `worley2`, `ridged3`), textura de nuvens, jitter. |

### Água e fluidos em malhas do jogo

```ts
const mar = Water.ocean(env.quality, env.sky, { look: 'sea' });
scene.add(mar.mesh);
mar.setCalm(0, 0, raioDaIlha, raioDaIlha + 24);          // mar manso na praia
mar.setDepth((x, z) => nivelDoMar - alturaDoChao(x, z), rect);  // raso + espuma na beira
mar.depthOffset = quantoOMarSubiu;                        // maré/enchente sem reassar o mapa
mar.update(dt, camera);

const mat = fluidMaterial(env.quality, env.sky, { waves: 4 });   // malha sua, ondas no shader
setFluidLook(mat, 'lava');                                       // água → lava → lama sem recompilar
syncWater(mat, env.sky, tempo);                                   // por quadro
```

Cor por vértice do `fluidMaterial`: **R** = espuma (na lava: brasa), **G** = sumir (borda da malha),
**B** = parede d'água (0 no pé … 1 na crista; 0 = superfície comum). É o que desenha a frente do tsunami.

### Uma água para todos os jogos (resumo)

| Preciso de… | Use | Custo |
|---|---|---|
| mar, lago, rio fixos | `Water.ocean / lake / river` | 1 desenho; 20 k a 52 k triângulos no mar (Mínimo → Alto) |
| água que escoa pelo chão, empoça, enche buraco | `ShallowWater` (shallow.ts) | 1 desenho só quando há água; simulação 0,25 ms (Mínimo, 96²) a 1,0 ms (Alto, 140²) por passo no PC de teste |
| jangada/barco sem água por cima nem por dentro | `mar.addDeckMask` (planta em grade) ou `mar.addHullMask` (casco) | 0 desenho; 1 textura de 8 bits por convés |
| cabine, submarino, abrigo seco | `mar.addHullMask` + `mar.dryAt(x, y, z)` | 0 desenho |
| praia: a onda sobe, molha e volta | `mar.setBeach(0.24, 7)` + `beachWet(matAreia, mar)` | 1 leitura de textura por vértice do mar |
| chão/grama que reagem à lâmina | `shallowWet(matChao, lamina)`, `SHALLOW_GLSL` | 2 leituras de textura por pixel |
| queda n'água, hélice, esteira | `mar.splash / rotorWash / disturb / setWakes` | partículas do `env` |
| de dentro d'água | `Underwater` (underwater.ts) | 2 a 3 desenhos só submerso |

Tudo vale do Mínimo ao Alto; o que muda por nível é a malha do mar, o número de ondas desenhadas e o
tamanho da grade da lâmina. Nenhuma dessas peças usa passe extra de tela.

```ts
// JANGADA montada peça a peça: a planta é uma grade (qualquer formato, com buraco no meio)
const conves = mar.addDeckMask({ cols: 16, rows: 16, cell: 1.5, bottom: -0.6, top: 1.5, sink: -0.1 });
conves.setCells((c, r) => temPiso(c, r));     // só quando monta/tira peça
conves.matrix.copy(jangada.matrixWorld);       // todo quadro
// `sink`: a água em volta desce até essa altura (espaço da jangada) → a onda não lava o piso.
// `bottom`…`top`: dentro da planta a superfície não é desenhada nessa faixa → nunca passa por dentro.
// Jangada afundando: suba `sink`/`bottom` aos poucos, ou `enabled = false` para a água entrar.

// CASCO de barco (analítico): agora também afunda a água em volta
const m = mar.addHullMask({ half: [1.1, 0.6, 2.5], power: 3, taper: [0.6, 0.1], sink: 0.35, reach: 1.2 });

// VOLUME SECO fechado (cabine abaixo da linha d'água, submarino, abrigo): caixa = power alto
const seco = mar.addHullMask({ half: [1.45, 1.2, 2.95], power: 16 });
seco.matrix.copy(abrigo.matrixWorld);
if (mar.dryAt(cam.x, cam.y, cam.z)) { /* câmera no seco: não ligue o efeito submerso nem o som abafado */ }

// LÂMINA QUE ESCOA (Garimpo, Mundo): desce a ladeira, junta no baixo, transborda
const lamina = new ShallowWater(env.quality, env.sky, { rect, ground: (x, z) => alturaDoChao(x, z), cell: 0.5, silt: 0.3 });
scene.add(lamina.mesh);
lamina.add(x, z, 0.012, 0.3);                  // balde de 12 litros despejado
const fonte = lamina.addSource(x, z, 0.05);    // nascente/cano: 50 L/s até fonte.remove()
lamina.rain = 0.0001;                          // chuva empoçando
lamina.rebake(x0, z0, x1, z1);                 // cavou/aterrou: a água escoa para o novo baixo
const litros = lamina.take(x, z, 0.012) * 1000; // encher o balde
lamina.depthAt(x, z); lamina.surfaceAt(x, z); lamina.flowAt(x, z, v2); lamina.wetAt(x, z);
lamina.update(dt, camera);
shallowWet(materialDoTerreno, lamina);         // chão escurece e brilha molhado; seca em ~40 s
// grama some debaixo d'água: no shader da grama inclua SHALLOW_GLSL, passe lamina.uniforms e
//   if (gfxShallow(raizDaFolha.xz).x > 0.03) descarte/encolha a folha

// PRAIA
mar.setDepth((x, z) => nivelDoMar - alturaDoChao(x, z), rect);
mar.setBeach(0.24, 7);                         // sobe 24 cm a cada 7 s, fase diferente ao longo da praia
beachWet(materialDaAreia, mar);                // areia úmida até onde a onda chega, espelhada atrás da lâmina que recua
```

- **Grade da lâmina por nível:** lado maior no máximo 96 / 128 / 176 / 224 células (Mínimo → Alto); se a área
  pedir mais, a célula cresce sozinha. Só a caixa com água é processada; sem água o custo é zero e a malha
  não é desenhada. Passo fixo de 1/60 s, no máximo 3 por quadro.
- **Margem sem quadrado:** nas células secas vizinhas a textura guarda o nível da água ao lado, então a
  margem é o encontro do plano d'água com o chão de verdade. O chão que você passa em `ground` precisa ser
  o mesmo que a malha do terreno desenha.
- **Espuma com teto:** a crista decide onde há espuma e o ruído decide a forma (renda); a cor da espuma e o
  brilho do sol têm teto para o bloom não fazer deles um clarão branco.

### Pista e piso: sem repetição, molhado, retrorrefletor (`surface.ts`)

```ts
// asfalto (ou calçada, terra batida, pedra): sem padrão repetido e com molhado/poça que espelha o céu
const asfalto = groundSurface(pbrMaterial('asphalt', env.quality), env.quality, env.sky, env.ground);
// terreno misturado: o remendo só vale onde a máscara GLSL manda (ex.: o `gRoad` da pista)
groundSurface(materialDoTerreno, env.quality, env.sky, env.ground, { mask: 'gRoad', puddles: 0.3 });
// env.ground.wet (0..1) sobe sozinho com a chuva do clima (~25 s) e seca em ~2 min; o jogo pode escrever nele
env.ground.wet.value = 1;

// faixa, placa, tacha, balizador, colete: devolvem o farol para quem ilumina (até 4 faróis na cena)
const placa = retro(new THREE.MeshLambertMaterial({ map }));        // ou retro(mat, 'trechoGLSL 0..1')
setRetroLight(0, posDoFarol, direcaoDoFacho, 1);                    // todo quadro; força 0 = apagado
```

| Nível | Custo do `groundSurface` |
|---|---|
| Mínimo | nenhuma leitura de textura a mais (variação larga por conta; poça lê a tabela do céu 32×32 só onde há poça) |
| Baixo–Alto | +1 leitura por mapa (cor; no Standard também normal e rugosidade) para tirar a repetição |

`retro` não usa luz do three: são ~20 operações por pixel do material, só nos objetos que o receberam.
`src/3d/road/retro.ts` (um farol) continua valendo; o do gfx é o mesmo cálculo com até 4 faróis.

### Vidro molhado e retrovisor (`glass.ts`) — para-brisa, porta, espelho

```ts
// malha do vidro com UV 0..1 no painel (v para cima). Um por vidro.
const parabrisa = createWetGlass(malha, {
  quality: env.quality, sky: env.sky, size: [2.3, 0.95],          // metros: gota redonda e arco certo
  wind: [0, 1],                                                    // para onde a velocidade empurra a água, em UV
  wipers: [{ pivot: [0.24, -0.05], r0: 0.14, r1: 0.9 }],           // até 2; raios em fração da ALTURA
});
const porta = createWetGlass(malhaPorta, { quality: env.quality, sky: env.sky, size: [0.92, 0.62], wind: [-1, 0] });

// por quadro
parabrisa.rain = chuva01; parabrisa.speed = metrosPorSegundo;
parabrisa.fog = 1; parabrisa.ac = arLigado ? 1 : 0;                // embaça por dentro; o ar limpa de baixo para cima
parabrisa.wiper(anguloDaPalheta, 0);                               // radianos no plano do vidro, a partir de +u
porta.window(aberto01);                                            // 0 fechado … 1 todo dentro da porta
parabrisa.update(dt, renderer); porta.update(dt, renderer);
env.render();
glassCapture(renderer, env.quality);                               // Médio/Alto: imagem que as gotas refratam

// retrovisores: um redesenhado por quadro, alternando
const espelhos = new Mirrors(env.quality);
const i = espelhos.add(malhaEspelho, { fov: 34, hide: [cabinePorDentro] });
createWetGlass(malhaEspelho, { quality: env.quality, sky: env.sky, back: espelhos.texture(i) });
espelhos.update(renderer, scene, camera);                          // antes de env.render()
```

O que acontece sozinho: a chuva carimba gotas no mapa de água; a gota que passa do que o vidro segura corre
(gravidade + vento da velocidade), engole as do caminho e deixa filme e contas; o limpador apaga o setor que a
palheta varreu, deixa filete no arco de fora e a linha de água onde para; o vidro da porta perde as gotas grossas
só na parte que entrou na porta e fica com umidade fina em degradê; tudo seca devagar (`dry` acelera).

| Nível | Mapa de água (para-brisa 2,4:1) | Gota | Espelho |
|---|---|---|---|
| Mínimo | 256×128 | desenhada (lente céu/chão), sem ler a tela, 3 leituras do mapa | desligado (`enabled = false`: mostra a última imagem) |
| Baixo | 256×128 | desenhada, 5 leituras | 256×128, 1 por quadro |
| Médio | 384×192 | refração da tela (quadro anterior) | 256×128, 1 por quadro |
| Alto | 512×256 | refração da tela | 384×192, 1 por quadro |

Custo fixo por vidro: 1 passe de simulação do tamanho do mapa a cada 1/20 s (não por quadro) e 1 desenho
transparente. `glassCapture` é 1 cópia da tela por quadro (só Médio/Alto). Página de teste: `dev-glass.html`;
QA: `scripts/qa/glass.mjs`. Limites: a água não passa de um vidro para o outro; a gota não tem sombra nem
desfoca o fundo; no Mínimo a gota não mostra a cena de verdade.

### Consertos de 28/12 (o que cada jogo ganha e como liga)

- **Beira da praia lisa, sem piscar (J1).** Vale sozinho para quem chama `water.setDepth(...)`: a profundidade
  é guardada com sinal (até 2 m acima da água) em 16 bits, a onda morre no raso (shader e `heightAt` iguais) e
  a água some antes de encostar na areia. Para a areia molhar e a água subir e voltar: `water.setBeach(0.2)` +
  `beachWet(materialDaAreia, water)`.
- **Barco sem mar dentro, qualquer modelo (J5).** `const m = water.addHullMaskFor(grupoDoBarco)` mede o casco
  pelas faces do modelo (largura, comprimento, bico, quão quadrado) e cria o volume seco; `m.update()` a cada
  quadro, `m.remove()` quando o barco sai. A água em volta não passa da borda (`sink`). Cada `Water` aceita
  6 cascos ao mesmo tempo (`hulls` nas opções, até 8).
- **Miragem de calor (D8).** `env.post.mirage = 0..1` (deserto de dia, asfalto quente). Só no Médio e no Alto;
  nos níveis sem pós não faz nada e não custa nada. Custo: 1 leitura de profundidade no passe final.
- **Frente de onda com parte de trás (D9).** No Desastres o dorso da onda é água de verdade até o pé e a
  superfície de trás termina em degradê onde ele começa (antes as duas ficavam empilhadas e piscavam).

### Barcos: a mesma onda na física, casco sem mar dentro, água que reage

```ts
// empuxo: altura, normal e velocidade da água no ponto do mundo (já desfeito o deslocamento do Gerstner)
const s = mar.sampleAt(x, z, out);          // { y, nx, ny, nz, vx, vy, vz, foam }
const y = mar.heightAt(x, z);
// sem instância (servidor, outro jogador): função pura; no online todos usam o mesmo `time`
waveSample(x, z, mar.waveParams(), out);    // mar.time = relógioDaSala antes do update

// casco: o mar some DENTRO do volume (um por compartimento) e ganha espuma colada por fora
const m = mar.addHullMask({ half: [1.1, 0.6, 2.5], power: 3, taper: [0.6, 0.1], offset: [0, 0.2, 0] });
m.matrix.copy(casco.matrixWorld);           // todo quadro
m.enabled = false;                          // compartimento encheu até o nível de fora

mar.disturb(x, z, raio, força);             // anel de ondulação (casco, nadador, tiro)
const k = mar.splash(env.particles, x, z, massaKg, velocidade);   // "pleft": coroa, coluna, gotas, espuma, anel
mar.rotorWash(env.particles, x, z, alturaDoRotor, potência, dt);  // vento de hélice na água
rotorWashLand(env.particles, x, y, z, altura, potência, dt, { color, leaves: true });  // e na terra
```

- **Física igual em todo aparelho:** `sampleAt`/`heightAt` usam por padrão só as 3 ondas maiores (`PHYS_WAVES`),
  que todos os níveis desenham, sem depender da câmera. `sampleAt(x, z, out, true)` é o que ESTA tela desenha.
  Medido na demo (`waterCheck`): modo exato 0,0000 m de erro contra a soma do shader; modo de física até
  1,6 cm no Mínimo e 7,7 cm no Alto (as ondinhas que a física ignora de propósito).
- **Máscara de casco/convés:** teste no ponto da água (superelipse orientada ou campo de distância da
  planta), não na tela: vale de cima, de dentro do porão, por baixo e pela escotilha, sem stencil, em todos
  os níveis. Até 6 cascos e 2 convéses por água (os mais perto da câmera). `half[1]`/`top` é o limite de
  cima: onda que passa dele aparece entrando. O afundar é no vértice: perto da câmera a malha do mar tem
  0,3 a 0,6 m; longe ela é mais grossa e quem garante o seco é o recorte por pixel.
- **Água que reage:** `disturb` é a versão desenhada (anéis de espuma e brilho, até 8 vivos) em todos os
  níveis. Ainda NÃO há campo de altura com equação de onda, e os anéis não mudam a altura do empuxo.
- `setDepth(depthAt, rect, res, land)`: com `land > 0` o mapa guarda também o chão acima da água; aí
  `depthOffset` (maré, enchente) move a beira, o raso e a espuma, inclusive em volta de casas.
- `WATER_WAVES_GLSL`: a soma das ondas em GLSL (`gfxWaves`) para outro shader acompanhar o mar.

### Fogo (`fire.ts`)

```ts
const fogo = new Fire(env.quality, { scale: 1, size: 0.6, particles: env.particles, post: env.post });
fogo.object.position.set(x, yDoChao, z);
scene.add(fogo.object);                 // crie na carga: a luz entra na cena uma vez só
const lenha = fireLogs(env.quality, { scale: 1 });   // opcional: toras com brasa pulsando (1 chamada)
// por quadro
fogo.size = combustivel;                // 0 = só brasa … 1 = fogueirão
fogo.wind.set(ventoX, ventoZ);          // m/s: deita a chama, leva fumaça e faíscas, atiça a brasa
fogo.rain = chuva;                      // 0..1: abafa e fumega
fogo.update(dt, camera);
lenha.heat.value = 0.4 + 0.6 * fogo.level;
// fogo.glow (0..~1,2) já vem com a oscilação: use no som do crepitar ou para clarear o rosto de quem está perto
```

- **O que desenha:** labaredas (placas viradas para a câmera cujo contorno é ruído animado: sobem, se
  dividem, pedaços se soltam e somem), base azulada, faíscas no próprio shader, leito de brasa pulsando e
  clarão no chão. **2 chamadas de desenho em todos os níveis** (1 sem `embers`), sem geometria de chama:
  não existe triângulo, cone nem degrau de cor para aparecer. Vista de cima a placa deita para a câmera.
- **Por nível:** Mínimo = 2 camadas de chama e clarão no chão, sem luz; Baixo = + luz pontual que oscila;
  Médio = 3 camadas, brilho HDR no bloom; Alto = + ar tremendo (`post.heat`, sem passe extra).
- **Com `particles`:** fumaça fina e brasas soltas do pool do ambiente (somem sozinhas com o orçamento).
- **Receitas:** tocha `{ scale: 0.3, embers: false }` (filha da mão/poste; a chama sobe sempre no eixo do
  mundo); fogão a gás `{ scale: 0.14, blue: 1, embers: false, smoke: 0 }`; incêndio de casa
  `{ scale: 2, width: 3, billboard: false, embers: false }` (uma placa por parede ou janela, no plano XY do
  objeto); jangada: a fogueira normal, filha do convés.
- **Cuidado:** cada `Fire` com luz é uma luz pontual a mais para todos os materiais. Em cena com muitas
  tochas passe `light: false` na maioria e deixe a luz só nas 2 ou 3 mais perto.
- `post.heat(x, y, z, raio, força)` serve a qualquer fonte de calor (lava, escapamento): chame todo quadro;
  valem as 4 mais perto; fora do Alto não custa nada.

### De dentro d'água (`underwater.ts`) e marca de molhado (`wet.ts`)

```ts
const uw = new Underwater(scene, env.quality);
uw.setLook('#171d10', '#8a8e58');                        // fundo turvo e luz que entra
uw.update(dt, camera, superficie - camera.position.y, { flowX, flowZ });   // > 0 = dentro d'água

const molhado = wetState();
wetMark(paredeMat, molhado);                             // qualquer material embutido, com ou sem instâncias
molhado.front(nivel, xDaFrente, dir);  /* ou */  molhado.level(nivel);  /* sem água: */  molhado.dry(dt);
```

- `Underwater`: cascas em volta da câmera que escurecem com a distância (volume), raios de luz, bolhas
  (muitas logo depois do mergulho) e sujeira correndo com a correnteza. 2 desenhos no Mínimo, 3 nos outros,
  sem textura, sem depender do pós.
- `wetMark`: escurece e alisa até onde a água chegou, com faixa de lama na linha d'água e borda irregular.
- Na água: `uSilt`/`uSiltCol` (lodo: água barrenta e opaca fora do raso) e `uDrift` (x, y = sentido no plano,
  z = força: fios de espuma correndo) nos uniforms de `Water.material` e de `fluidMaterial`.

### Motion blur

Só existe no nível 3 (`motionBlurTaps > 0`) e obedece à chave **Ajustes > Gráficos > Desfoque de movimento**
(`localStorage` `bo-motionblur`, padrão ligado). É desfoque de câmera por reprojeção de profundidade, com
limite de comprimento e desligado em corte de câmera. Um jogo pode zerar com `env.post.motionBlur = 0`.

## Asfalto, poça com luzes e barro

Código: `surface.ts`, `mud.ts`, `pbr.ts`; pista de teste em `demo.ts`; grupos `road`, `mud`, `mirage` em `scripts/qa/gfx.mjs`.

**Asfalto** (`pbrMaterial('asphalt')`): grão de poucos milímetros, sem pedra grande nem rachadura desenhada. O ladrilho é
pensado para 2 m: uv = metros × 0,5.

**Trilha de pneu, poça e luzes** — `groundSurface(mat, q, sky, estado, opções)`:

| opção | o que faz |
|---|---|
| `tracks: { lat, along, at, width }` | `lat`/`along` = expressões GLSL em metros (lado e distância na pista). No asfalto a trilha fica mais escura e lisa e junta água primeiro |
| `puddles`, `puddleSize` | fração do piso que vira poça quando encharcado e tamanho dela |
| `xz` | expressão GLSL do xz onde o ruído fica preso (padrão `vGsW.xz`); com origem que anda, some o deslocamento aqui |
| `mask` | 0..1 onde o remendo vale |

A poça reflete a tabela do céu com as nuvens (mesma camada 2D do céu barato, em todos os níveis), o disco do sol e as luzes
de `setGroundLight(i, pos, cor, força)` (até 4: farol de quem vem, poste), com risco comprido no molhado. O farol do
próprio veículo não entra: ele não reflete para quem dirige.

**Barro** (`mud.ts`) — estrada de terra medida NA PISTA (`s` = metros ao longo, `lat` = metros do eixo), sem nada preso no
mundo:

```ts
const mud = createMud(q, env.sky, { at: [-1.02, 1.02] });     // sulcos antigos; opções: width, rut, half, depth, cores
mud.patch(material, { lat: 'vRd.x', along: 'vRd.y', mask: '...', displace: tier >= 1 });   // ou mud.material({...})
mud.update(dt, chuva, sDoVeiculo);                             // molha em ~1 min, seca em ~8 min; a janela das marcas anda
const p = mud.roll(s, lat, larguraPneu, carga01, dt, out, patinando01, velocidade);        // por roda: lê e grava
mud.sample(s, lat, out);                                       // só ler
```

- `p.h` altura do barro (m; negativa no sulco, já com o que a roda afundou), `p.water` lâmina d'água, `p.wet` umidade local,
  `p.grip` aderência (0,68 na terra seca → ~0,22 no barral), `p.drag` resistência ao rolamento (0,03 → ~0,3), `p.soft`
  quanto o chão ainda cede. A conta é a mesma do shader (`mudProfile`): só senos e exponenciais.
- `state.wet` 0 = seco e claro; ~0,5 = escurece em manchas; de 0,5 a 1 a água sobe no sulco de baixo para cima; trechos de
  atoleiro e panelas ao longo da pista. Baixa quando seca.
- Marca da roda: `MudField`, textura RG8 de 204,8 m × 12,8 m que anda com o veículo (128×1024; 64×512 no Mínimo). R =
  afundado (fica), G = marca fresca com o desenho do pneu (apaga em ~40 s). Só é reenviada quando alguma roda gravou
  (no máximo 15 vezes por segundo).
- `along` pode chegar à GPU reduzido por múltiplos de `MUD_PERIOD` (1638,4 m): tudo que varia ao longo repete nesse período,
  para não perder precisão em viagem longa. Na CPU mande o `s` inteiro.
- `displace` desloca os vértices (malha com colunas a cada ~10 cm nos sulcos: `mudLateral(meiaLargura, at)`; y local para
  cima). Sem ele o sulco é só luz e cor, e a física lê a mesma altura.
- `wheelSpray(fx, roda, pos, dir, velocidade, wet, dt, { slip })`: poeira no seco, torrão de lama no molhado.
- Não feito: lama grudada no caminhão, rachadura de barro seco, sombra dentro do sulco (o material de sombra não é deslocado).

## Orla (surf.ts) — primeira versão, sem ajuste fino (parei aqui em 29/12)

`createSurf(q, sky, { line, y, seaPoint, promenade })`: uma malha só com calçadão em onda preta e branca, areia, faixa molhada,
espraiamento e arrebentação, medida na praia (c = metros para o mar, a = metros ao longo). `surf.update(dt)` por quadro.
Visto UMA vez em folha, só no Alto (`node scripts/qa/gfx.mjs 3 surf`): calçadão, areia, linha de espuma da onda quebrando,
renda de espuma na beira, raso turquesa e faixa úmida aparecem, sem erro de shader. Falta: ver no Mínimo, onda com mais
relevo, areia menos chapada, faixa molhada mais marcada, calçadão na escala certa, vista de dentro de um jogo.
O que já existia e foi visto: `water.setBeach` + `beachWet` (espuma sobe e recua na areia; a faixa molhada quase não
aparece e não há onda quebrando).
Também sem medir: custo do barro por nível (`node scripts/qa/gfx.mjs 3,2,1,0 mudcost`, grupo pronto, nunca rodado).

## Custo por nível

Medido com `scripts/qa/gfx.mjs` na página de demonstração a 844×390 (chromium headless, renderização por
software: **FPS não vale**, só as contagens). A cena da demo tem ilha, mar, lago, rio, 14 materiais, lava,
rochas com LOD, avião e três emissores de partículas.

| | 0 Mínimo | 1 Baixo | 2 Médio | 3 Alto |
| --- | --- | --- | --- | --- |
| Passes por quadro | 1 | 1 | 8 | 12 |
| Chamadas de desenho (somadas nos passes) | 22–63 | 22–63 | 80–137 | 83–140 |
| Triângulos (somados) | 20–26 mil | 35–47 mil | 63–90 mil | 94–145 mil |
| Texturas na GPU | 22 | 22 | 62 | 65 |
| Programas de shader | 11–12 | 11–12 | 28–29 | 29–30 |
| Nuvens | camada 2D (2 oitavas) | camada 2D (3 oitavas) | volume, alvo 0,33× (279×129), 14 passos | volume, alvo 0,5× (422×195), 22 passos |
| Materiais | Lambert, 1 textura de 128 px | Lambert, 1 textura de 128 px | PBR 256 px (3 mapas) | PBR 512 px (3 mapas) |
| Mapa de ambiente | cubo de 32 px (só metais) | cubo de 32 px (só metais) | PMREM 64 px a cada 6 s | PMREM 128 px a cada 2,5 s |
| Partículas (pool / clima) | 256 / 350 | 512 / 700 | 1024 / 1200 | 2048 / 2000 |
| Pós | — | — | bloom 3 níveis, FXAA, aérea | + bloom 4 níveis, partículas suaves, motion blur |
| Resolução dinâmica (mínimo) | — | — | 0,70× | 0,75× |
| Assar texturas PBR (uma vez, 14 materiais) | ~0,3 s | ~0,3 s | ~1,0 s | ~2,5–3,2 s |

Alvos de render no nível 3 a 844×390 com escala 0,75 (medido no Desastres): cena HDR + profundidade 2,2 MB,
partículas 0,37 MB, motion blur 1,5 MB, bloom 0,49 MB (4 níveis) — cerca de 4,6 MB além das nuvens.
Em tela de 1280×720 multiplique por ~2,8.

Desastres 3D (844×390, nível 3, somado nos passes): 84–104 chamadas de desenho, 140–185 mil triângulos,
11 passes, 35–38 texturas.

O que cada nível **não** paga:

- **0 e 1**: nenhum alvo de render (um passe direto na tela), nenhuma textura 3D, nada de meio-float.
  O céu é um triângulo com 2–3 leituras de textura; as partículas são uma chamada de desenho.
- **2**: sem motion blur e sem partículas suaves.
- Sem suporte a alvo meio-float o pós usa RGBA8; sem textura 3D as nuvens caem para a camada 2D. Os dois
  caminhos são testados pelo grupo `alt` do teste.

## Limites conhecidos

- Ainda não existem no módulo: refração de tela na água (a transparência no raso é por alfa e profundidade
  assada), oclusão ambiente de tela, profundidade de campo, campo de ondulação por equação de onda.
- Lâmina que escoa (`ShallowWater`): não empurra objetos, não erode o chão e não troca água com o mar/lago
  (`Water`); em queda muito íngreme a superfície sai em degraus do tamanho da célula. A grama só some se o
  shader da grama ler `SHALLOW_GLSL` (trabalho da frente natureza).
- Convés/casco: `heightAt`/`sampleAt` (empuxo) NÃO sabem do afundar; o que boia encostado na jangada pode
  ficar alguns centímetros acima da água desenhada. O afundar longe da câmera é grosso (malha do mar).
- Praia: a subida é do NÍVEL (a água avança na rampa); não há onda quebrando com tubo. Em costa íngreme o
  avanço é pequeno, como na vida real.
- O ar tremendo (`post.heat`) não confere profundidade: uma fonte atrás de um muro ainda treme a imagem.

- Com a câmera girando rápido as nuvens volumétricas ficam mais macias (a reprojeção amostra o histórico
  com filtro bilinear).
- O motion blur é só de câmera (objetos que se movem sozinhos não deixam rastro).
- A lava e a água não recebem sombra projetada.
- `lavaMaterial`/fluido de lava não recebem luz da cena: a cor é a emissão (HDR para o bloom nos níveis 2–3).
- Nada aqui foi medido em aparelho real: os números acima são contagens, não tempo de quadro.
