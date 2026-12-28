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
| `pbr.ts` | `pbrMaterial(kind, opts)` para `grass dirt sand rock wood planks metal rust concrete asphalt brick tile fabric snow` (albedo + normal + ORM gerados e guardados em cache; nos níveis 0–1 vira Lambert com uma textura). `lavaMaterial`, `lavaTexture`, `LAVA_GLSL`. |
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

### Motion blur

Só existe no nível 3 (`motionBlurTaps > 0`) e obedece à chave **Ajustes > Gráficos > Desfoque de movimento**
(`localStorage` `bo-motionblur`, padrão ligado). É desfoque de câmera por reprojeção de profundidade, com
limite de comprimento e desligado em corte de câmera. Um jogo pode zerar com `env.post.motionBlur = 0`.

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

- Com a câmera girando rápido as nuvens volumétricas ficam mais macias (a reprojeção amostra o histórico
  com filtro bilinear).
- O motion blur é só de câmera (objetos que se movem sozinhos não deixam rastro).
- A lava e a água não recebem sombra projetada.
- `lavaMaterial`/fluido de lava não recebem luz da cena: a cor é a emissão (HDR para o bloom nos níveis 2–3).
- Nada aqui foi medido em aparelho real: os números acima são contagens, não tempo de quadro.
