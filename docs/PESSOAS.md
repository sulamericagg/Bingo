# Gente realista (Ouro Truck)

Estado do trabalho: `docs/OURO-GENTE.md`. 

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

Braços na cabine, em primeira pessoa (mesma malha, só camisa, braço e mão; pele contínua do antebraço à mão):

```ts
const a = await CabArms.make(TIOZAO);  // uma vez, na carga
cabine.add(a.root);                    // o nó em que `at` e `eye` foram medidos
a.fit(cockpit.socket());               // e de novo quando trocar o volante; `grip: (a) => gripAt(modelo, a, r)` faz a mão seguir aro que não é redondo
a.update(dt, giro);                    // a cada quadro; rad, + = direita
a.reach(1, ponto, k);                  // leva a mão direita a um ponto (k de 0 a 1 e de volta a 0)
a.show(liga);
```

- Pega 9h15. Cada mão acompanha o aro até perto de 90 graus, solta, volta por fora e pega de novo, uma por vez.
- A mão gira em volta do aro até alinhar com o antebraço, por isso o pulso quase não dobra (`a.bend` diz quanto, em rad).
- Cada dedo fecha até encostar no aro, medido pela grossura do aro e do dedo de cada pessoa. O resultado fica guardado.
- O olho do caminhão fica longe do volante: os ombros chegam para a frente e a camisa do tronco escorrega para trás do olho.
- `Cloth.roll` dobra a manga (0 no cotovelo, 1 no pulso) em qualquer pessoa.

| Arquivo | O que faz |
|---|---|
| `look.ts` | quem é a pessoa |
| `data.ts` | abre os dados: `base.bin` (corpo e rosto) e um arquivo por roupa ou cabelo, só de quem aparece. Peça que ninguém do elenco veste fica fora do aplicativo (duas listas no arquivo) |
| `cast.ts` | elenco fixo: `DRIVERS`, `driverOf(n)`, `driverById(id)`, `hireable(meuId)`. Gente nova só no fim |
| `portrait.ts` | `portrait(id, look?)`: retrato pronto em `retratos/` ou fotografado na hora e guardado |
| `host.ts` | `realCast(base)`: veste o `Cast` do jogo com as pessoas realistas; `myDriver`, `pickDriver` |
| `limb.ts` | sol, veia, nó de dedo e pelo no braço, só no desenho |
| `shape.ts` | corpo, roupa que veste em qualquer corpo, ossos, expressões |
| `beard.ts`, `cap.ts` | bigode e barba em mechas presas à pele; boné medido na cabeça |
| `paint.ts` | junta pele, pano e detalhes num desenho só |
| `skin.ts` | material de pele, olho, pano e fio |
| `person.ts` | a pessoa pronta, com três níveis de detalhe |
| `cab.ts` | braços na cabine |
| `pose.ts`, `motion.ts` | mãos e pés por cinemática inversa; movimentos, piscar, olhar, fala |

## De onde vêm as peças (tudo CC0, conferido em 29/12/2026)

Todas as pessoas são criações nossas, feitas de misturas de números. Nenhuma copia alguém real.

| O que | Origem | Licença conferida em |
|---|---|---|
| Malha base, ajustes de corpo e rosto, expressões, pesos dos ossos | `github.com/makehumancommunity/makehuman`, pasta `makehuman/data`, versão `a8bc2d5` | `LICENSE.md` parte C e `LICENSE.ASSETS.md` do repositório: recursos em CC0 1.0. Também em `static.makehumancommunity.org/about/license.html` |
| Camisa polo, suéter, botas, armação de óculos e coque (pacotes `shirts01`, `shoes01`, `glasses01`, `hair01`) | páginas dos pacotes em `static.makehumancommunity.org/assets/assetpacks/` | a própria página marca "CC0" em cada item |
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

`recipes.py` diz o que entra. Fotos de teste: `scripts/people/foto.mjs` com `dev-gente.html`. Mudou alguém do elenco: `scripts/people/retratos.mjs` refaz os retratos.
