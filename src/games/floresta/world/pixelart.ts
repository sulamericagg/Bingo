/* ============================================================
 *  MUNDO — MINIATURA DE PIXEL dos itens que não são bloco (ferramenta, comida, matéria, roupa).
 *  Um desenho nosso de 16×16 por FORMA; a cor vem da tabela de itens (ic.c / ic.c2), então
 *  madeira, pedra, cobre… é o mesmo machado com outra tinta e outro dano.
 *  A mesma miniatura serve para a barra, a mochila, o baú, o chão e a mão: `spriteGeo` dá a ela
 *  a espessura de 1 pixel.
 *  Letras: k contorno · d sombra · c cor · l luz | b e f = o mesmo da 2ª cor (sombra, cor, luz)
 *          g h i cabo de madeira · r cordão vermelho · w branco · x preto · . vazio
 * ============================================================ */
import * as THREE from 'three';
import { ITEM, type ItemDef } from './items';
import { iconCanvas } from './itemicons';

const N = 16;
/** linhas a partir de `y`; o que falta à direita é vazio */
type Art = { y: number; rows: string[]; base?: 'cabo' | 'graveto' | 'espada' | 'vara' | 'espeto'; top?: number };
const A = (y: number, s: string, base?: Art['base'], top?: number): Art => ({ y, rows: s.trim().split(/\s+/), base, top });

const ART: Record<string, Art> = {
  axe: A(0, '.......kkk ......kwlk .....kwllk ....kwllcck ....kkldcck ......kkkcr .........r', 'cabo', 2),
  pick: A(1, '....kkkkkk ...kllccccck ...kkkkdcccckk ......kkkdcclk .........kdcclk ..........kdclk ..........kkdck ...........kdck ...........kdck ............kck ............kk', 'cabo', 4),
  shovel: A(0, '..........kkkkkk .........kllccck ........klccccdk ........klcccddk ........kcccddk ........kccddk ........rkkkk', 'cabo', 6),
  hoe: A(1, '......kkkkkk .....kllccccrk ....klcdkkkdck ....kcdk..kkk ....kdk .....k', 'cabo', 3),
  hammer: A(0, '.......kkk ......klcckk .....klccccckk ......kkcccccck ........kkcccdk ..........kkddk ............kk', 'cabo', 4),
  sword: A(0, '.', 'espada'),
  rod: A(0, '.', 'vara'),
  stick: A(0, '.', 'graveto', 2),
  sling: A(1, '.kk.........kk kck.........kck kcdeeeeeeeeekcdk .kck..bfb..kcdk .kcdk.....kcdk ..kcdk...kcdk ...kcdkkkcdk ....kcdcdck .....kcccdk ......kcdk ......rrrr ......kcdk ......kcdk ......kddk .......kk'),
  boomerang: A(2, '..kkkkkkk .kllccccckkk .kcceecccccdk ..kkkkkkcccedk .........kccedk ..........kccdk ..........kccdk ...........kcdk ...........kcck ...........kecdk ...........kecdk ...........kccdk ............kkk'),
  fiber: A(1, '...k......k ..kck....klk.k ..kck.k..kck.klk ...kckck.kdkkck ...kdklk.kckkck ....kckckckkck ....kdkckcklk .....kckckckk .....kdckcdk ......kcccdk ......rrrrr .....kcdcdck ....kck.k.kck ....k.......k'),
  leaf: A(1, '...........kkkk ........kkkcllk ......kkcccdclk .....kcclcdcck ....kcclcdccck ...kcclcdccck ...kclcdcccck ..kccccdccck ..kccdccddk ..kcdccddk ..kdccdkk ..kkkkk .kdk .kk'),
  peixe: A(4, '.....kkkkkk ...kkcddddckk.kk ..kclcccccdckkck .kxwclccccccdcck .kccclccccccccck ..kfffccccdckkck ...kkfffffkk.kck .....kkkkk....kk'),
  rope: A(2, '....kkkkkkk ..kkcldcldckk .kcdkkkkkkkdck .kdk.......kdk .kcldcldcldclk .kdkkkkkkkkkck .kclk.....kldk .kdcldcldcldck ..kkkkkkkkkdck ..........kcdk .........kcdk ........kdck ........kkk'),
  cloth: A(2, '...kkkkkkkkkk ..kllccccccdkk ..klceeeeeecdck ..kceccccccecdk ..kceccccccecdk ..kccccccccccdk ..kceccccccecdk ..kceccccccecdk ..kcceeeeeecdck ..kddddddddddck ...kkkkkkkkkkkk'),
  ore: A(3, '.....kkkkk ...kkcllcdkk ..kcclccccddk .kccccdccclcdk .kcldccccllcdk .kclcccdcccccdk .kcccddccccdddk ..kccccclccddk ..kkddcccdddk ....kkkkkkkk'),
  gem: A(2, '.....kkkkkk ....kllflcck ...kllfllcccdk ..kllfllccccddk ..kkkkkkkkkkkkk ..kclflccccdddk ...kclflcccddk ....kclfcccdk .....kclccdk ......kccdk .......kdk ........k'),
  ingot: A(4, '.....kkkkkkkk ....klllllllck ...klfllllllcdk ..klllllllllcddk .kkkkkkkkkkkcddk .kcccccccccdkdk .kccddddddddkk .kkkkkkkkkkkk'),
  blob: A(4, '......kkkk ....kkllcckk ...kllfccccdk ..kllccccccddk ..klccccccccdk .kcccccccccccdk .kccccdccccdcdk .kddcdddcddddk ..kkkkkkkkkkk'),
  feather: A(1, '............kkk ..........kkllk .........kllwck ........kllwcck .......kllwccdk ......kllwccdk ......klwccdk .....kkwccdk ....kkwcddk ....kwkkkk ...kwk ..kwk ..kk'),
  wool: A(3, '....kkk.kkk ...kllckllckk ..kllcccccccck .kclccdccclccdk .kcccdlccccdccdk .kccclccdcccccdk ..kcccccdlcccdk .kccdcccccccddk ..kddcddcdddkk ...kkkkkkkkk'),
  shell: A(2, '......kkkk ....kkcllckk ...kcdclcdcck ..kccdclcdccck ..kcdcclccdcdk .kccdcclccdccdk .kcdcccccccdcdk .kcdccdcdccdcdk ..kdccdcdccddk ...kkcdcdckk .....kkekk ......kkk'),
  dust: A(6, '.......l ....f...k...l ......kkckk .....klcccck.f ...kkccflcccdk ..klcccccfccddk .kccfccccccdcddk .kkkkkkkkkkkkkkk'),
  spike: A(1, '............kk ..........kklk .........klcck ........klccdk .......klccdk ......klcccdk .....klcccdk ....klccccdk ...klccccddk ..kcccccddk ..kccccddk ...kkkddk ......kk'),
  drop: A(1, '.......kk .......kck ......klck .....klcck .....klccck ....klcccck ...klccccccdk ...klfccccccdk ..klffccccccdk ..klfcccccccdk ..kcccccccccdk ...kcccccccdk ....kddddddk .....kkkkkk'),
  gear: A(1, '......kkkk ..kk..klck..kk .kcckkklckkkcck .kclccccccccck ..kcclkkkkccdk ..kclk....kcdk kkkck......kckkk kccck......kccdk kkkck......kckkk ..kcck....kcdk ..kcccckkccddk .kccccccccccdck .kckkkkcdkkkkck ..k...kddk..k ......kkkk'),
  seed: A(3, '........kk .......klck .......kcdk ...kk...kk..kk ..klck.....klck ..kcdk.kk..kcdk ...kk.klck..kk ......kcdk ..kk...kk..kk .klck.....klck .kcdk.....kcdk ..kk.......kk'),
  pebble: A(5, '........kkkk .......kllcck ..kkk..klcccdk .kllckkkcccddk .klcccdkkkkkk .kcccddk.kkkk ..kkkkk.klccdk ........kccddk .........kkkk'),
  fruit: A(1, '.........bb ........bfe.bb .......kbb.beeb ...kkkkkgkkkbb ..kcllccgccck .kcllccccccccdk .kclfccccccccdk .kclccccccccddk .kcccccccccccdk .kcccccccccddk ..kcccccccddk ..kdccddcddk ...kkkkkkkk'),
  berry: A(1, '.......bb .....bbeeb ....beebbeeb ....bb.b..bb ...kkkk.kkkk ..klccckllcck .klfccdklfccdk .klccccklccccdk .kcccddkcccddk ..kkkkklckkkk ....klfcccdk ....klccccdk ....kcccddk .....kkkkk'),
  mush: A(2, '.....kkkkkk ...kkllccccck ..kllcwwccccdk .kllccwwccwwcdk .klcccccccwwcdk .kcwwccccccccddk .kccccdddccccddk ..kkkkkffbkkkkk ......bffeb ......bfeeb ......bfeeb .....bffeeeb .....bbbbbbb'),
  egg: A(2, '......kkkk .....kllcck ....kllccccdk ...klfcccccdk ...klfccceccdk ..klccccccccdk ..klcceccccccdk ..kcccccccecddk ..kccccccccccdk ...kccecccccdk ...kdccccccddk ....kkddddkk ......kkkk'),
  ovo_frito: A(4, '....kkkkkk ..kkwwwwwwkk .kwwwwwwwwwwkk .kwwwffeewwwwwk kwwwfwfeeewwwwk kwwweffeeebwwwwk .kwwweeeebwwwwk .kwwwwbbbwwwkk ..kkwwwwwwkk ....kkkkkk'),
  wheat: A(1, '..........kk.kk .........klckck .......kkkclkkk ......klckkclck .....kkkclkkkk ....klckkclck ....kkclkkkk .....kkclck .....bekkk ....be ...be ..be .be'),
  bread: A(4, '......kkkkkk ....kkllllcckk ...klleclecleck ..klleclecleccdk .kllcccccccccddk .klcccccccccddk .kccccccccdddk .kkddddddddkk ...kkkkkkkk'),
  potato: A(4, '.......kkkkk .....kkllccck ....kllccdcccdk ...klccccccccdk ..klcdcccccdcdk ..kcccccdccccdk ..kcccccccccdk ..kdcdcccccddk ...kdccccddkk ....kkkkkkk'),
  carrot: A(1, '...........be.b ..........bebeb .........b.bebee .......kkkkbbbb ......kllcckbb .....kllcccdk ....klldcccdk ....klcccddk ...klcccddk ..klccdcdk ..kcccddk .kccddk .kcdkk .kkk'),
  corn: A(1, '..........kkk ........kklclk .......klclcldk ......klclclcdk ..bbbklclclcdk .beffkclclcdkbb .beefklclcdkeeb ..beekclcdkeeb ..beefkcdkeeb ...beeekkeeb ....beeeeeb .....bbebb ......beb .......b'),
  popcorn: A(1, '....kkk.kkk ..kkffekffekk .kffefffefffek .kefffeffeffek ..kffefffeffk ..kkkkkkkkkkk ..kcwwccwwcck ..kcwwccwwcck ...kcwccwwck ...kcwccwwck ...kcwccwwck ...kdwwdwwdk ....kkkkkkk'),
  pie: A(5, '....kkkkkkkk ..kkcleclecckk .klcecclccecldk .kcleccecclecdk .kkcccleccccdkk .kdkkkkkkkkkkdk ..kdcdcdcdcddk ...kddddddddk ....kkkkkkkk'),
  bowl: A(5, '....kkkkkkkk ..kkeefeeefekk .keefweeeeffeek .kdkkkkkkkkkkdk .kclcccccccccdk ..kcccccccccdk ...kccccccddk ....kkddddkk ......kkkk'),
  salad: A(2, '......kk..kk ...kkkllkkdlk ..klccdclclckkk ..kcclrrdlccrrk .kclccrrlclcrrk .kkcclccclccckk .kgkkkkkkkkkkgk .kihhhhhhhhhhgk ..khhhhhhhhhgk ...khhhhhhggk ....kkggggkk ......kkkk'),
  cup: A(2, '...........rr ..........rr ...kkkkkkkrkk ...kwwwwwrwwk ...kwcccclcwk ...kwlccccdwk ...kwlccccdwk ....klccccdk ....klccccdk ....klccccdk ....klcccddk .....kkkkkk'),
  cake: A(2, '.......r ...r..kfk..r ..kfkkfffkkfk .kfffffffffffk .kfeffefffefek .keceeceeceeck .kcccccccccccdk .kfffffffffffbk .kcccccccccccdk .kccccccccccddk ..kkkkkkkkkkkk'),
  skewer: A(2, '..........kkk .........klcck ........klccdk ........kccdk ......kkkkkk .....kfeeek .....keeebk ....kkkkkk ...klcck ...kccdk ....kkk', 'espeto'),
  helmet: A(3, '....kkkkkkkk ..kkllcccccckk .kllfcccccccccdk .klfccccccccccdk .klccccccccccddk .kcccccccccccddk .kceeeeeeeeeebdk .kcckkkkkkkkcddk .kcdk......kcddk .kcdk......kcddk ..kk........kkk'),
  vest: A(1, '..kkk......kkk .klcck....kccdk .klcccckkccccdk .klccccccccccdk .klccclccccccdk .kkcclccccccdkk ..kclcceccccdk ..kclceeecccdk ..kcccceccccdk ..kcccccccccdk ..keeeeeeeeebk ..kccccccccddk ..kdcccccccddk ...kkkkkkkkkk'),
  pants: A(1, '...kkkkkkkkkk ..keeeeeeeeebk ..klccccccccdk ..klccccccccdk ..klcccddcccdk ..klccdkkcccdk ..klccdk.kccdk ..klccdk.kccdk ..klccdk.kccdk ..klccdk.kccdk ..klccdk.kccdk ..keeebk.keebk ..kkkkkk.kkkkk'),
  boots: A(4, '..kkkk....kkkk ..keebk..keebk ..klcdk..klcdk ..klcdk..klcdk ..klcdk..klcdk .kklcdk..klcdkk kllccdk..klcccdk kcccddk..kcccddk kkkkkkk..kkkkkkk'),
  flower: A(2, '.....kkkkk ....kllclck ..kkklccckkkk .kllckkkkkclck .klcckefekcccdk .kccckeeekcccdk ..kkkkbbbkkkkk ...klckkkccdk ...kcccccccdk ....kkddddkk ......kkkk'),
};
/** id com desenho próprio ou com cores fixas */
const BY_ID: Record<string, { a: string; c?: string; c2?: string }> = {
  peixe: { a: 'peixe' },
  peixe_assado: { a: 'peixe' },
  ovo_frito: { a: 'ovo_frito', c: '#d8d0c8', c2: '#ffb02e' },
  pipoca: { a: 'popcorn', c: '#e8425a', c2: '#ffeaa0' },
  carvao: { a: 'ore', c: '#4a4654' },
};

const _c = new THREE.Color();
const _m = new THREE.Color();
const mix = (c: string, k: number, to: string): number => _c.set(c).lerp(_m.set(to), k).getHex();
function inks(c: string, c2: string): Record<string, number> {
  return {
    k: mix(c, 0.8, '#140a22'), d: mix(c, 0.42, '#3a2348'), c: mix(c, 0.06, '#3a2348'), l: mix(c, 0.45, '#ffffff'),
    b: mix(c2, 0.55, '#24123a'), e: mix(c2, 0.04, '#24123a'), f: mix(c2, 0.45, '#ffffff'),
    g: 0x3f2413, h: 0x8a5a30, i: 0xb98248, r: 0xc93a44, w: 0xfaf6ee, x: 0x18101e,
  };
}
const cache = new Map<string, Int32Array>();

/** cores (0xrrggbb, −1 vazio) da miniatura, linha a linha de cima para baixo */
export function spritePixels(it: ItemDef): Int32Array {
  let px = cache.get(it.id);
  if (px) return px;
  px = new Int32Array(N * N).fill(-1);
  const own = BY_ID[it.id];
  const a = ART[own?.a ?? it.ic.s];
  if (a) {
    const pal = inks(own?.c ?? it.ic.c, own?.c2 ?? it.ic.c2 ?? it.ic.c);
    const put = (x: number, y: number, ch: string): void => {
      if (x >= 0 && y >= 0 && x < N && y < N && ch !== '.') px![y * N + x] = pal[ch] ?? -1;
    };
    // cabo na diagonal, de baixo à esquerda para cima à direita: contorno, claro/escuro alternados, cordão no punho
    if (a.base === 'cabo' || a.base === 'graveto')
      for (let y = a.top ?? 2; y <= 14; y++) {
        const x = 15 - y;
        const punho = a.base === 'cabo' && y >= 11 && y <= 13;
        put(x - 1, y, 'g'), put(x, y, punho ? 'r' : y % 3 ? 'h' : 'i'), put(x + 1, y, 'g');
      }
    else if (a.base === 'espada') {
      for (let y = 1; y <= 10; y++) [...'klcdk'].forEach((ch, i) => put(13 - y + i, y, ch));
      put(13, 0, 'k'), put(14, 0, 'k'), put(15, 0, 'k'), put(15, 1, 'k'), put(14, 1, 'l');
      for (let y = 11; y <= 13; y++) put(14 - y, y, 'g'), put(15 - y, y, 'r'), put(16 - y, y, 'g');
      for (let k = 0; k < 6; k++) put(2 + k, 8 + k, 'b'), put(3 + k, 8 + k, 'e'), put(4 + k, 8 + k, 'b');
      put(0, 14, 'b'), put(1, 14, 'e'), put(2, 14, 'b'), put(0, 15, 'b'), put(1, 15, 'b');
    } else if (a.base === 'vara') {
      for (let y = 1; y <= 14; y++) put(14 - y, y, 'g'), put(15 - y, y, y > 10 ? 'r' : 'i');
      for (let y = 2; y <= 10; y++) put(14, y, 'w');
      put(14, 11, 'e'), put(13, 11, 'e'), put(14, 12, 'w'), put(13, 12, 'e'), put(13, 13, 'k');
    } else if (a.base === 'espeto') for (let y = 1; y <= 14; y++) put(15 - y, y, 'i'), put(16 - y, y, 'g');
    a.rows.forEach((r, i) => [...r].forEach((ch, x) => put(x, a.y + i, ch)));
  } else {
    // forma sem desenho de pixel (peça guardada para depois): reduz o desenho antigo
    const cv = iconCanvas(it.id);
    const d = cv?.getContext('2d')?.getImageData(0, 0, 64, 64).data;
    if (d)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const o = ((y * 4 + 2) * 64 + x * 4 + 2) * 4;
          if (d[o + 3] > 120) px[y * N + x] = ((d[o] & 0xf0) << 16) | ((d[o + 1] & 0xf0) << 8) | (d[o + 2] & 0xf0);
        }
  }
  cache.set(it.id, px);
  return px;
}

const urls = new Map<string, string>();
/** a miniatura como imagem (pixels nítidos em qualquer tamanho) */
export function spriteURL(id: string): string {
  let u = urls.get(id);
  if (u !== undefined) return u;
  const it = ITEM.get(id);
  if (!it) return '';
  const px = spritePixels(it);
  const K = 8;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N * K;
  const x = cv.getContext('2d')!;
  for (let i = 0; i < px.length; i++) {
    if (px[i] < 0) continue;
    x.fillStyle = '#' + px[i].toString(16).padStart(6, '0');
    x.fillRect((i % N) * K, ((i / N) | 0) * K, K, K);
  }
  u = cv.toDataURL();
  urls.set(id, u);
  return u;
}

/** a miniatura com 1 pixel de espessura: 1 unidade = 1 pixel, centro em (0,0,0), y para cima */
export function spriteGeo(it: ItemDef): THREE.BufferGeometry {
  const px = spritePixels(it);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : px[y * N + x]);
  // quadrado: canto (x,y,z), lados u e v, normal n (u × v = n)
  const quad = (o: number[], u: number[], v: number[], n: number[], hex: number, k: number): void => {
    c.setHex(hex).multiplyScalar(k);
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      pos.push(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b);
      nor.push(n[0], n[1], n[2]);
      col.push(c.r, c.g, c.b);
    }
  };
  const H = N / 2;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const p = at(x, y);
      if (p < 0) continue;
      const X = x - H;
      const Y = H - 1 - y;
      if (at(x - 1, y) !== p) {
        // corrida da mesma cor: um quadrado só na frente e atrás
        let w = 1;
        while (at(x + w, y) === p) w++;
        quad([X, Y, 0.5], [w, 0, 0], [0, 1, 0], [0, 0, 1], p, 1);
        quad([X + w, Y, -0.5], [-w, 0, 0], [0, 1, 0], [0, 0, -1], p, 1);
      }
      if (at(x - 1, y) < 0) quad([X, Y, -0.5], [0, 0, 1], [0, 1, 0], [-1, 0, 0], p, 0.78);
      if (at(x + 1, y) < 0) quad([X + 1, Y, 0.5], [0, 0, -1], [0, 1, 0], [1, 0, 0], p, 0.78);
      if (at(x, y - 1) < 0) quad([X, Y + 1, 0.5], [1, 0, 0], [0, 0, -1], [0, 1, 0], p, 1);
      if (at(x, y + 1) < 0) quad([X, Y, -0.5], [1, 0, 0], [0, 0, 1], [0, -1, 0], p, 0.62);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
