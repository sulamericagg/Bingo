/* OURO TRUCK — o escritório visto de cima, sem telhado: pobre no começo e cada vez maior (figurinha da aba Empresa). */
import { S, type Surf } from '../../../3d/model/mats';
import type { Mb } from '../../../3d/model/mb';
import { defineThumbs, itemThumb } from '../../../ui/itemthumb';
import { one } from './cargo3d';
import { drawPic } from './furniture';
import { swatch } from './house';
import type { ItemId, Side } from './premises';

const SOFT: Surf = [0.85, 0, 0, 0];
/** mesa com cadeira, tela acesa e papéis; a pessoa senta do lado +z */
function desk(b: Mb, x: number, z: number, wood: number, chair: number, two = false): void {
  b.at(x, 0, z, () => {
    b.use(S.wood, wood).box(1.5, 0.07, 0.75, 0, 0.72, 0, 0.02).box(0.4, 0.68, 0.66, 0.5, 0.36, 0, 0.02).box(0.07, 0.7, 0.66, -0.68, 0.35, 0, 0.01);
    for (const s of two ? [-0.32, 0.32] : [0]) {
      b.use(S.plastic, 0x1d2226).box(0.56, 0.36, 0.05, s, 1.02, -0.18, 0.015).box(0.08, 0.14, 0.08, s, 0.82, -0.2, 0.01);
      b.use([0.3, 0, 0, 0], 0x49b4f2, 0.8).box(0.5, 0.3, 0.012, s, 1.02, -0.15, 0);
    }
    b.use(S.plastic, 0x30373d).box(0.42, 0.025, 0.15, 0, 0.77, 0.12, 0.005);
    b.use(SOFT, 0xffffff).box(0.22, 0.03, 0.3, 0.55, 0.77, 0.05, 0);
    b.use(S.leather, chair).box(0.5, 0.12, 0.5, 0, 0.5, 0.75, 0.05).box(0.5, 0.6, 0.1, 0, 0.85, 1.0, 0.05);
    b.use(S.steel, 0x8b9197).cyl(0.04, 0.4, 'y', 0, 0.24, 0.75, 10);
    b.use(S.plastic, 0x1d2226).cyl(0.26, 0.05, 'y', 0, 0.04, 0.75, 14);
  });
}
function plant(b: Mb, x: number, z: number): void {
  b.use(SOFT, 0xd9793f).cyl(0.17, 0.34, 'y', x, 0.17, z, 16, 0.02);
  for (let i = 0; i < 7; i++) b.at(x, 0.36, z, () => b.use(SOFT, i % 2 ? 0x2f9b46 : 0x3fb85a).box(0.09, 0.72, 0.03, 0, 0.32, 0.1, 0.01), 0.38, i * 0.9);
}
function files(b: Mb, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) {
    b.use(S.paint, 0x7f93a3).box(0.46, 1.15, 0.5, x + i * 0.5, 0.575, z, 0.02);
    for (let k = 0; k < 3; k++) b.use(S.steel, 0xdfe6ea).box(0.16, 0.04, 0.03, x + i * 0.5, 0.28 + k * 0.36, z + 0.26, 0.005);
  }
}
function sofa(b: Mb, x: number, z: number, c: number): void {
  b.use(S.leather, c).box(1.7, 0.36, 0.75, x, 0.22, z, 0.08).box(1.7, 0.75, 0.22, x, 0.45, z - 0.32, 0.08).box(0.22, 0.56, 0.75, x - 0.8, 0.3, z, 0.07).box(0.22, 0.56, 0.75, x + 0.8, 0.3, z, 0.07);
}
/** sala: chão com piso e as duas paredes do fundo */
function room(b: Mb, x: number, z: number, w: number, d: number, floor: number, wall: number, tile: boolean): void {
  b.use(S.concrete, 0x77706a).box(w + 0.24, 0.16, d + 0.24, x, -0.09, z, 0.02);
  const n = tile ? Math.round(w / 0.75) : Math.round(d / 0.3);
  if (tile) {
    const m = Math.round(d / 0.75);
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) b.use(S.paintMatte, (i + k) % 2 ? floor : 0xf2f4f5).box(w / n, 0.02, d / m, x - w / 2 + (i + 0.5) * (w / n), 0, z - d / 2 + (k + 0.5) * (d / m), 0);
  } else for (let i = 0; i < n; i++) b.use(S.wood, i % 2 ? floor : floor - 0x0a0806).box(w, 0.02, d / n - 0.012, x, 0, z - d / 2 + (i + 0.5) * (d / n), 0);
  b.use(S.paintMatte, wall).box(w + 0.24, 1.9, 0.12, x, 0.95, z - d / 2 - 0.06, 0.01).box(0.12, 1.9, d + 0.12, x - w / 2 - 0.06, 0.95, z, 0.01);
  b.use(S.paintMatte, 0xffffff).box(w + 0.26, 0.06, 0.16, x, 1.92, z - d / 2 - 0.06, 0.01).box(0.16, 0.06, d + 0.14, x - w / 2 - 0.06, 1.92, z, 0.01);
}
const glassWin = (b: Mb, x: number, z: number) => {
  b.use(S.paintMatte, 0xffffff).box(1.1, 0.9, 0.05, x, 1.15, z, 0.01);
  b.use([0.1, 0.1, 0, 0], 0x9adcf5, 0.35).box(0.98, 0.78, 0.03, x, 1.15, z + 0.03, 0);
};
const HOUSE: ((b: Mb) => void)[] = [
  (b) => {
    room(b, 0, 0, 3, 2.6, 0x9b8a78, 0xb8ab98, false);
    desk(b, 0.1, -0.3, 0x8a6238, 0x5b6770);
    b.use(SOFT, 0xc99a5e).box(0.5, 0.4, 0.45, 1.05, 0.2, 0.85, 0.01).box(0.42, 0.34, 0.4, 1.05, 0.57, 0.83, 0.01);
    b.use(S.steel, 0x7a8086).cyl(0.17, 0.4, 'y', -1.2, 0.2, 0.9, 14);
  },
  (b) => {
    room(b, 0, 0, 4.6, 3.2, 0xa9713c, 0xdcd2bd, false);
    glassWin(b, 0.9, -1.58);
    desk(b, -1.2, -0.5, 0xa06a34, 0x2b6ca3);
    desk(b, 1, -0.5, 0xa06a34, 0x2b6ca3);
    files(b, -0.35, -1.3, 1);
    plant(b, 2, 1.2);
    b.use(SOFT, 0xc24a34).box(1.6, 0.02, 0.9, 0, 0.02, 1.05, 0);
  },
  (b) => {
    room(b, 0, 0, 5.8, 4, 0x6d9fc2, 0xe9eef1, true);
    glassWin(b, -1.2, -1.98);
    glassWin(b, 1.4, -1.98);
    for (const x of [-1.8, 0, 1.8]) desk(b, x, -0.9, 0xc58c4e, 0x2b6ca3);
    files(b, 1.9, 1.5, 2);
    sofa(b, -1.4, 1.3, 0xd98a24);
    plant(b, 0.3, 1.5);
    plant(b, -2.55, -1.6);
  },
  (b) => {
    room(b, 0, 0, 7.2, 4.6, 0x3f6f93, 0xf2f4f5, true);
    for (const x of [-2.2, 0, 2.2]) glassWin(b, x, -2.28);
    for (const x of [-2.4, -0.4, 1.6]) desk(b, x, -1.1, 0xd9a05c, 0x24465e, true);
    b.use([0.1, 0.1, 0, 0], 0xbfe6f2).box(0.05, 1.3, 2, 0.9, 0.66, 1.2, 0.01);
    b.use(S.wood, 0x7a4a22).cyl(0.75, 0.08, 'y', 2.3, 0.74, 1.3, 30, 0.02).cyl(0.1, 0.7, 'y', 2.3, 0.37, 1.3, 12);
    for (let i = 0; i < 4; i++) b.use(S.leather, 0xd98a24).cyl(0.24, 0.42, 'y', 2.3 + Math.cos(i * 1.57 + 0.78) * 1.1, 0.22, 1.3 + Math.sin(i * 1.57 + 0.78) * 0.8, 18, 0.04);
    sofa(b, -1.9, 1.4, 0x2b6ca3);
    plant(b, 0.3, 1.8);
    plant(b, -3.2, -1.9);
  },
  (b) => {
    room(b, 0, 0, 8.4, 5.4, 0x2a2f36, 0xf6f0df, true);
    for (const x of [-2.8, 0, 2.8]) glassWin(b, x, -2.68);
    for (const x of [-3, -1, 1, 3]) desk(b, x, -1.5, 0x5a3416, 0x1d2226, true);
    b.use(S.paint, 0xd9a01c).box(8.4, 0.09, 0.05, 0, 0.12, -2.68, 0).box(0.05, 0.09, 5.4, -4.18, 0.12, 0, 0);
    b.use(SOFT, 0xa3241c).box(3, 0.025, 2, -2.3, 0.02, 1.4, 0);
    sofa(b, -2.4, 1, 0x8a1c16);
    b.use(S.wood, 0x5a3416).box(1.1, 0.34, 0.5, -2.4, 0.17, 1.95, 0.03);
    b.use(S.wood, 0x5a3416).box(2.4, 0.09, 1.1, 1.9, 0.74, 1.3, 0.05).box(0.3, 0.7, 0.7, 1.9, 0.36, 1.3, 0.02);
    for (const x of [1.2, 1.9, 2.6]) for (const s of [-1, 1]) b.use(S.leather, 0x1d2226).box(0.44, 0.5, 0.4, x, 0.27, 1.3 + s * 0.9, 0.07);
    // troféu dourado
    b.use(S.wood, 0x3a2210).box(0.5, 0.7, 0.5, 0.1, 0.35, 0.5, 0.03);
    b.use(S.chrome, 0xffc93f).cyl(0.17, 0.05, 'y', 0.1, 0.74, 0.5, 18).cyl(0.05, 0.26, 'y', 0.1, 0.88, 0.5, 12).cyl(0.18, 0.28, 'y', 0.1, 1.12, 0.5, 20, 0.05);
    plant(b, 3.9, 2.3);
    plant(b, -3.85, 2.3);
  },
];
defineThumbs('ouro-casa', 1, (id) => (HOUSE[Number(id)] ? one(HOUSE[Number(id)], 0) : null));
export const housePic = (n: number, size: number): string => itemThumb('ouro-casa', String(n), size);
/** móvel no nível pedido */
defineThumbs('ouro-movel', 1, (id) => {
  const [i, l] = id.split(':');
  return one((b) => drawPic(b, i as ItemId, Number(l)), 0);
});
export const itemPic = (i: ItemId, l: number, size: number): string => itemThumb('ouro-movel', `${i}:${l}`, size);
/** livro-caixa, calculadora e moedas */
defineThumbs('ouro-contas', 1, () =>
  one((b) => {
    b.use(S.leather, 0x28465c).box(0.62, 0.09, 0.82, -0.05, 0.05, 0, 0.02);
    b.use(SOFT, 0xefe9d8).box(0.58, 0.06, 0.79, -0.035, 0.05, 0, 0.004);
    b.use(S.plastic, 0x2b3136).box(0.34, 0.06, 0.52, 0.02, 0.125, 0.06, 0.02);
    b.use([0.3, 0, 0, 0], 0xa9c7b4, 0.2).box(0.27, 0.01, 0.1, 0.02, 0.157, -0.12, 0.003);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) b.use(S.plastic, c === 3 ? 0xc08a3a : 0xd9dcdd).box(0.05, 0.02, 0.05, -0.085 + c * 0.07, 0.16, 0.0 + r * 0.08, 0.008);
    for (let i = 0; i < 5; i++) b.use(S.chrome, 0xd9a63a).cyl(0.11, 0.03, 'y', 0.44 + (i % 2) * 0.012, 0.016 + i * 0.031, 0.22, 26, 0.006);
    for (let i = 0; i < 3; i++) b.use(S.chrome, 0xd9a63a).cyl(0.11, 0.03, 'y', 0.46, 0.016 + i * 0.031, -0.06, 26, 0.006);
  }, 0),
);
export const bookPic = (size: number): string => itemThumb('ouro-contas', 'livro', size);
/** amostra de piso ou de parede */
export const stylePic = (k: Side, n: number, wet: boolean): string => `<span class="oe-smp" style="background-image:url(${swatch(k, n, wet)})"></span>`;
