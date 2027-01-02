# Como usar a cabeça e as mãos do Victor

- Origem da cabeça: centro do colarinho. No `victor_corpo.glb` ela vai em (0, 1,590, 0,005); conferido montado, o pescoço entra no colarinho sem encostar. Topo do cabelo em +0,30 m, queixo em +0,057 m, a pele do pescoço desce até cerca de -0,09 m, para dentro da camisa.
- As texturas são arquivos ao lado do GLB (`victor_*.jpg` e `.png`). Carregue o GLB pela URL, não por blob.
- Versão seca: troque no material `pele` o `map` por `victor_rosto_cor_seco.jpg` e o `roughnessMap`/`metalnessMap` por `victor_rosto_rug_seco.jpg` (`flipY = false`, cor em sRGB) e esconda o nó `gel`. O cabelo seco, com os fios grisalhos, já está nessa cor; as mechas soltas (`fios`) são as mesmas.
- `rosto` e `cabelo` têm duas partes cada (pele e fios). No three.js viram um grupo com duas malhas: aplique a expressão em todas as malhas com `morphTargetDictionary`, inclusive `dentes_baixo`, `lingua` e `gel`.
- `olho_e` e `olho_d` giram em volta da própria origem. Esquerda e direita são as do personagem (esquerda = +x).
- Fios: `alphaToCoverage = true` com antialias deixa a borda mais macia.
- Mãos: origem no pulso, dedos para -y, polegar para +z, dorso para fora. Abrem com os dedos retos e juntos, como na prancha 40; `skeleton.pose()` volta à pose aberta em que a malha foi presa. Presas como filhas de `mao_e` e `mao_d` do corpo, gire cada uma com `quaternion.setFromUnitVectors((0,-1,0), (±0.10,-0.96,0.25) normalizado)`, sinal + na esquerda: a palma fica para baixo na pose T. Ossos `pulso`, `polegar_1..3`, `indicador_1..3`, `medio_1..3`, `anelar_1..3`, `minimo_1..3`, com `_e` ou `_d`.

Brilho do gel: no modo transparente comum o three.js apaga o reflexo junto com a transparência. Isto mantém o reflexo:

```js
material.onBeforeCompile = h => { h.fragmentShader = h.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
  float la = clamp(max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)), 0., 1.);
  gl_FragColor.a = clamp(opacity + la, 0., 1.);
  gl_FragColor.rgb = mix(totalDiffuse, outgoingLight, la);`); };
```
