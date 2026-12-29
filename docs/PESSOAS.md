# Gente realista (Ouro Truck)

Estado do trabalho: `docs/OURO-GENTE.md`. Os movimentos ainda não foram conferidos em imagem.

Módulo: `src/3d/people/`. Uma pessoa inteira nasce de poucos números (`look.ts`): sexo, idade, altura, peso, força, traços do rosto,
tom de pele, cabelo, barba, boné, óculos e roupa.

```ts
import { makePerson, Actor, TIOZAO } from '../3d/people';
const p = await makePerson(TIOZAO, { size: 2048 }); // 2048 menu e retrato · 1024 cena · 512 multidão
scene.add(p.root);
const a = new Actor(p);
a.play('acenar');              // parado, cintura, andar, sentar, dirigir, acenar, falar, celular, digitar
a.update(dt);                  // a cada quadro
p.setLevel(0 | 1 | 2);         // perto · médio · longe
p.dispose();
```

| Arquivo | O que faz |
|---|---|
| `look.ts` | quem é a pessoa |
| `data.ts` | abre o pacote de dados (só quando alguém pede uma pessoa) |
| `shape.ts` | corpo, roupa que veste em qualquer corpo, ossos, expressões |
| `beard.ts`, `cap.ts` | bigode e barba em mechas presas à pele; boné medido na cabeça |
| `paint.ts` | junta pele, pano e detalhes num desenho só |
| `skin.ts` | material de pele, olho, pano e fio |
| `person.ts` | a pessoa pronta, com três níveis de detalhe |
| `pose.ts`, `motion.ts` | mãos e pés por cinemática inversa; movimentos, piscar, olhar, fala |

## De onde vêm as peças (tudo CC0, conferido em 29/12/2026)

Todas as pessoas são criações nossas, feitas de misturas de números. Nenhuma copia alguém real.

| O que | Origem | Licença conferida em |
|---|---|---|
| Malha base, ajustes de corpo e rosto, expressões, pesos dos ossos | `github.com/makehumancommunity/makehuman`, pasta `makehuman/data`, versão `a8bc2d5` | `LICENSE.md` parte C e `LICENSE.ASSETS.md` do repositório: recursos em CC0 1.0. Também em `static.makehumancommunity.org/about/license.html` |
| Peles, olhos, dentes, cílios, sobrancelhas, cabelos, roupas e sapatos do pacote de sistema | `static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html` | a própria página marca "CC0" em cada item |

- O **programa** MakeHuman é AGPL. Nada dele foi usado nem copiado: `scripts/people/` foi escrito por nós e lê só os recursos.
- Ficou de fora, de propósito: tudo que é CC-BY, o pacote de rosto sem licença escrita, o tênis com marca famosa na textura, as camisetas com logotipo e o boné com frase política. O boné e o bordado são desenho nosso.
- Peça nova: conferir "CC0" na página do item, olhar a textura inteira atrás de marca, somar a linha aqui.

## Refazer o pacote

As fontes não ficam no repositório (cerca de 300 MB). Baixar o repositório acima em `<fontes>/repo` e abrir cada pacote em `<fontes>/as/<nome>`.

```
npm i meshoptimizer@1    # numa pasta à parte
MESHOPT=<pasta>/node_modules/meshoptimizer/index.js python3 -I scripts/people/pack.py <fontes> src/3d/people/data
```

`recipes.py` diz o que entra. Fotos de teste: `scripts/people/foto.mjs` com `dev-gente.html`.
