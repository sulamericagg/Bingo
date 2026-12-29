# Assets de terceiros — licenças

Os cenários 3D (cozinha, floresta, casa) **não usam nenhum arquivo de asset baixado**:
toda a geometria e todas as texturas são geradas em código no próprio dispositivo
(0 bytes adicionados ao APK).

| Asset | Origem | Licença |
|---|---|---|
| Geometria (móveis, panelas, árvores, toras, ingredientes) | procedural — `src/3d/common/geo.ts`, `src/games/cozinha/fps-*.ts`, `src/games/floresta/fps/models.ts`, `src/home3d/models.ts` | código do projeto |
| Texturas PBR (madeira, pedra, azulejo, inox escovado, casca, tecido + mapas de normais) | procedural em canvas — `src/3d/common/pbr.ts` | código do projeto |
| Mapa de ambiente para reflexos | `RoomEnvironment` de three.js (`three/examples/jsm`), gerado em tempo de execução via PMREM | MIT (three.js) |
| `RoundedBoxGeometry`, `mergeGeometries` | three.js `examples/jsm` (empacotados localmente) | MIT (three.js) |

Se no futuro algum modelo/textura externo for adicionado, usar **somente CC0**
(Poly Haven, Quaternius), registrar aqui: nome, URL de origem, licença e tamanho.

## Bloop Espelho (rastreamento de rosto, no aparelho)

| Asset | Origem | Licença | Tamanho |
|---|---|---|---|
| `public/mediapipe/face_landmarker.task` (Face Landmarker float16 v1, com blendshapes) | https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task | Apache-2.0 (Google MediaPipe) | 3,6 MB |
| `mediapipe/vision_wasm_internal.{js,wasm}` (copiados no build de `@mediapipe/tasks-vision@0.10.35` pelo `vite.config.ts`) | npm `@mediapipe/tasks-vision` | Apache-2.0 | 11,2 MB + 0,3 MB |

Tudo roda localmente; nenhuma imagem da câmera sai do aparelho.

## Ouro Truck, aplicativo próprio

| Asset | Origem | Licença | Tamanho |
|---|---|---|---|
| `src/ouro-app/fontes/*.woff2` (Barlow Semi Condensed 600, 700 e 800) | npm `@fontsource/barlow-semi-condensed`, versão 6.0.1 no arquivo; projeto https://github.com/jpt/barlow | SIL OFL 1.1 (texto em `src/ouro-app/fontes/OFL.txt`, vai dentro do aplicativo) | cerca de 100 KB |
| Ícone, abertura e foto do menu | fotografia do caminhão do próprio jogo (`scripts/ouro-app/arte.mjs`) | código do projeto | |

## Ouro Truck: editor de adesivos (`src/3d/vehicle/skin`)

| Asset | Origem | Licença | Tamanho |
|---|---|---|---|
| 12 letras em `skin/fonts/*.woff2` (Barlow Condensed, Alfa Slab One, Lobster, Shrikhand, Pacifico, Rye, Bungee, Black Ops One, Racing Sans One, Anton, Monoton, Knewave), arquivos sem alteração | npm `@fontsource/*` 5.3.1 (Google Fonts) | SIL Open Font License 1.1; donos e texto em `skin/fonts/OFL.txt` | 304 KB (só baixa a letra usada) |
| 64 emojis em traçado, `skin/emoji.ts` | Fluent Emoji Flat (Microsoft), via npm `@iconify-json/fluent-emoji-flat` 1.2.6, convertidos por `scripts/dev/adesivos-emoji.py` | MIT, Copyright (c) Microsoft Corporation | 64 KB |
| Adesivos, formas, faixas, texturas, frases e pacotes (`skin/stickers.ts`, `skin/lib.ts`, `games/ouro/skin/*`) | desenhados em código | código do projeto | |

## Ouro Truck, aplicativo próprio

| Asset | Origem | Licença | Tamanho |
|---|---|---|---|
| `src/ouro-app/fontes/*.woff2` (Barlow Semi Condensed 600, 700 e 800) | npm `@fontsource/barlow-semi-condensed`, versão 6.0.1 no arquivo; projeto https://github.com/jpt/barlow | SIL OFL 1.1 (texto em `src/ouro-app/fontes/OFL.txt`, vai dentro do aplicativo) | cerca de 100 KB |
| Ícone, abertura e foto do menu | fotografia do caminhão do próprio jogo (`scripts/ouro-app/arte.mjs`) | código do projeto | |
## Gente realista do Ouro Truck

| Asset | Origem | Licença | Tamanho |
|---|---|---|---|
| `src/3d/people/data/*` (corpo, rosto, peles, roupas e cabelos, reempacotados por `scripts/people/pack.py`) | recursos do projeto MakeHuman (repositório e pacote de sistema). Lista por item e onde a licença foi conferida: `docs/PESSOAS.md` | CC0 1.0 | 4,1 MB no repositório, 3,1 MB no aplicativo |
