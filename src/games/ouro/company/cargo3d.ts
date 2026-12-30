/* OURO TRUCK — desenho 3D de cada carga no palete (vira a figurinha do mural, da sala e da prancheta). */
import * as THREE from 'three';
import { S, type Surf } from '../../../3d/model/mats';
import { Mb, rpoly, type P3 } from '../../../3d/model/mb';
import { clod, mound } from '../../../3d/model/parts';
import { t } from '../../../i18n';
import { defineThumbs, itemThumb } from '../../../ui/itemthumb';
import { CARGO, type Cargo, type Leva } from '../freight';

const SOFT: Surf = [0.85, 0, 0, 0];
const WOOD = 0xc08a4e;
/** palete de tábuas, topo em y = 0 */
function pallet(b: Mb, w = 1.3, d = 1.1): void {
  for (let i = 0; i < 6; i++) b.use(S.wood, i % 2 ? WOOD : 0xb27c42).box(w, 0.035, d / 6 - 0.03, 0, -0.02, -d / 2 + (d / 6) * (i + 0.5), 0.008);
  for (const x of [-1, 0, 1]) b.use(S.wood, 0x9a6a36).box(0.11, 0.1, d, x * (w / 2 - 0.06), -0.09, 0, 0.01);
  for (const z of [-1, 0, 1]) b.use(S.wood, WOOD).box(w, 0.03, 0.1, 0, -0.155, z * (d / 2 - 0.06), 0.006);
}
function sack(b: Mb, x: number, y: number, z: number, c: number, ry = 0): void {
  b.at(x, y, z, () => {
    b.use(SOFT, c).surf((u, v) => {
      const a = u * Math.PI * 2;
      const p = v * Math.PI;
      const q = (k: number, e: number) => Math.sign(k) * Math.abs(k) ** e;
      return [q(Math.cos(a), 0.55) * Math.sin(p) ** 0.45 * 0.3, 0.13 - Math.cos(p) * 0.13, q(Math.sin(a), 0.55) * Math.sin(p) ** 0.45 * 0.2];
    }, 26, 14, { crease: 60, flip: true });
    b.use(SOFT, 0xffffff).box(0.26, 0.01, 0.18, 0, 0.262, 0, 0);
  }, 0, ry);
}
const sacks = (b: Mb, c: number) => {
  for (let l = 0; l < 3; l++) for (let i = 0; i < 4; i++) sack(b, (i % 2 ? 0.31 : -0.31) + (l % 2) * 0.03, l * 0.245, i < 2 ? -0.23 : 0.23, c, (l + i) % 2 ? 0.08 : -0.06);
};
const heap = (b: Mb, c: number, clods: number) => {
  for (const s of [1, -1]) {
    b.use(S.wood, WOOD).box(1.3, 0.34, 0.05, 0, 0.17, s * 0.52, 0.01).box(0.05, 0.34, 1.1, s * 0.63, 0.17, 0, 0.01);
  }
  b.at(0, 0.25, 0, () => mound(b, 0.58, 0.47, 0.42, { color: c, clods, skirt: 0.1, seed: 3 }));
};
function tractor(b: Mb): void {
  const G = 0x2f9b3f;
  b.use(S.paint, G).box(0.5, 0.42, 1.1, 0, 0.86, 0.62, 0.08).box(0.3, 0.3, 1.7, 0, 0.6, 0.1, 0.03);
  b.use(S.plastic, 0x1d2022).box(0.4, 0.3, 0.03, 0, 0.86, 1.18, 0.01);
  b.use([0.2, 0, 0, 0], 0xfff2c8, 0.5).box(0.1, 0.07, 0.02, 0.15, 1.0, 1.19, 0.01).box(0.1, 0.07, 0.02, -0.15, 1.0, 1.19, 0.01);
  b.use(S.paint, G).box(0.96, 0.07, 1.0, 0, 1.78, -0.35, 0.03);
  for (const x of [-0.42, 0.42]) for (const z of [-0.78, 0.1]) b.use(S.paint, 0x1d2022).box(0.06, 1.0, 0.06, x, 1.3, z, 0.01);
  b.use([0.1, 0.1, 0, 0], 0x9fd0e0).box(0.8, 0.7, 0.02, 0, 1.38, 0.1, 0).box(0.02, 0.7, 0.8, 0.42, 1.38, -0.34, 0).box(0.02, 0.7, 0.8, -0.42, 1.38, -0.34, 0);
  b.use(S.chrome, 0xc9ced2).cyl(0.035, 0.7, 'y', 0.2, 1.4, 0.7, 12);
  for (const s of [1, -1]) {
    wheel(b, s * 0.62, 0.72, -0.42, 0.72, 0.4, 0xf0c21c);
    wheel(b, s * 0.52, 0.42, 0.85, 0.42, 0.26, 0xf0c21c);
    b.use(S.paint, G).box(0.42, 0.06, 0.9, s * 0.62, 1.5, -0.42, 0.03);
  }
}
function wheel(b: Mb, x: number, y: number, z: number, r: number, w: number, c: number): void {
  b.use(S.rubber, 0x1c1d1f).lathe([[r * 0.55, -w / 2], [r * 0.92, -w / 2], [r, -w * 0.35], [r, w * 0.35], [r * 0.92, w / 2], [r * 0.55, w / 2]], 'x', x, y, z, 28);
  b.use(S.paint, c).cyl(r * 0.56, w * 0.7, 'x', x, y, z, 24, 0.02);
  b.use(S.steel, 0xb9bec2).cyl(r * 0.18, w * 0.86, 'x', x, y, z, 14, 0.02);
}
/** motor de caminhão em pé no palete */
export function engine(b: Mb, stage = 1): void {
  b.use(S.iron, 0x5d6b78).box(0.5, 0.52, 0.86, 0, 0.36, 0, 0.04).box(0.4, 0.14, 0.74, 0, 0.06, 0, 0.03);
  b.use(S.paint, [0x3d4246, 0xe8a01c, 0xc2261c, 0x6a3fc0][stage]).box(0.42, 0.14, 0.86, 0, 0.7, 0, 0.05);
  for (let i = 0; i < 6; i++) b.use(S.chrome, 0xd8dcdf).cyl(0.03, 0.06, 'y', 0, 0.79, -0.34 + i * 0.136, 10);
  for (let i = 0; i < 6; i++) b.use(S.steel, 0xb0b6bb).tube([[0.24, 0.52, -0.34 + i * 0.136], [0.36, 0.52, -0.34 + i * 0.136], [0.38, 0.44, -0.2 + i * 0.07]], 0.03, 8, 4);
  b.use(S.chrome, 0xc9ced2).lathe([[0, -0.1], [0.15, -0.09], [0.17, 0], [0.1, 0.08], [0, 0.1]], 'z', 0.42, 0.42, 0.2, 22);
  b.use(S.rubber, 0x17181a).cyl(0.17, 0.05, 'z', 0, 0.28, 0.47, 24).cyl(0.09, 0.05, 'z', 0.16, 0.56, 0.47, 18);
  b.use(S.steel, 0xaab0b5).cyl(0.11, 0.04, 'z', 0, 0.28, 0.5, 20);
  b.use(S.paint, 0xe8a01c);
  for (let i = 0; i < 5; i++) b.at(0, 0.56, 0.5, () => b.box(0.07, 0.24, 0.012, 0, 0.13, 0, 0), 0, 0, (i / 5) * Math.PI * 2);
  if (stage > 1) for (const z of [-0.2, 0.2]) b.use(S.chrome, 0xe6e9ec).lathe([[0, 0], [0.09, 0], [0.12, 0.16], [0.1, 0.17], [0.07, 0.05], [0, 0.05]], 'y', -0.16, 0.78, z, 18);
}
const DRAWS: Record<Cargo | Leva, (b: Mb) => void> = {
  // caixas de papelão fechadas com fita
  embalagem: (b) => {
    for (const [x, y, z, w] of [[-0.3, 0.21, 0, 0.56], [0.3, 0.21, 0, 0.56], [-0.05, 0.62, 0, 0.66]]) b.use(SOFT, 0xc79a63).box(w, 0.4, 0.8, x, y, z, 0.012).use(SOFT, 0xe6d3a8).box(0.09, 0.405, 0.805, x, y, z, 0.004);
  },
  // caixas cor-de-rosa com três frascos em cima
  cosmetico: (b) => {
    for (const x of [-0.29, 0.29]) b.use(SOFT, 0xff8cc0).box(0.55, 0.4, 0.8, x, 0.21, 0, 0.02).use(SOFT, 0xfff4f8).box(0.555, 0.12, 0.805, x, 0.21, 0, 0.004);
    for (const [x, h, k] of [[-0.3, 0.42, 0xff5fa2], [0.02, 0.32, 0xffd3e6], [0.32, 0.5, 0xd63384]]) b.use([0.25, 0, 0, 0], k).cyl(0.12, h, 'y', x, 0.42 + h / 2, 0.08, 20, 0.03).use([0.3, 0.6, 0, 0], 0xe8b86a).cyl(0.07, 0.12, 'y', x, 0.48 + h, 0.08, 16, 0.015);
  },
  graos: (b) => sacks(b, 0xd9a441),
  racao: (b) => sacks(b, 0xb0743a),
  adubo: (b) => sacks(b, 0x5aa050),
  cafe: (b) => {
    sacks(b, 0xa9825a);
    b.use(SOFT, 0x4a2a16);
    for (let i = 0; i < 26; i++) b.ball(0.045, Math.sin(i * 2.4) * 0.03 * Math.sqrt(i) * 1.6, 0.78 - i * 0.002, Math.cos(i * 2.4) * 0.03 * Math.sqrt(i) * 1.4, 8, 1, 0.7, 0.75);
  },
  areia: (b) => heap(b, 0xd9bd84, 0),
  brita: (b) => heap(b, 0x8d9094, 26),
  minerio: (b) => {
    heap(b, 0x8a5a2c, 16);
    b.use([0.25, 1, 0, 0], 0xffc83a);
    for (let i = 0; i < 16; i++) clod(b, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i), 0.66 - i * 0.017, Math.cos(i * 2.4) * 0.08 * Math.sqrt(i), 0.07, i + 1);
  },
  leite: (b) => {
    for (const [x, z] of [[-0.36, 0.22], [0.02, 0.22], [0.4, 0.22], [-0.17, -0.2], [0.21, -0.2]]) {
      b.use(SOFT, 0xffffff).box(0.32, 0.56, 0.32, x, 0.28, z, 0.01);
      b.use(SOFT, 0x2f6fd0).box(0.326, 0.2, 0.326, x, 0.22, z, 0.01);
      b.use(SOFT, 0xf4f7fa).loft([[[x - 0.16, 0.56, z - 0.16], [x + 0.16, 0.56, z - 0.16], [x + 0.16, 0.56, z + 0.16], [x - 0.16, 0.56, z + 0.16]], [[x - 0.16, 0.76, z - 0.015], [x + 0.16, 0.76, z - 0.015], [x + 0.16, 0.76, z + 0.015], [x - 0.16, 0.76, z + 0.015]]] as P3[][], 20);
      b.use(SOFT, 0x2f6fd0).box(0.32, 0.07, 0.03, x, 0.79, z, 0);
    }
  },
  fruta: (b) => {
    for (const x of [-0.32, 0.32]) {
      for (const y of [0.07, 0.22, 0.37]) for (const s of [1, -1]) b.use(S.wood, 0xd7a562).box(0.6, 0.11, 0.025, x, y, s * 0.44, 0.005).box(0.025, 0.11, 0.88, x + s * 0.29, y, 0, 0.005);
      for (let i = 0; i < 24; i++) b.use([0.4, 0, 0, 0], x < 0 ? [0xe2572c, 0xf07a1c][i % 2] : [0xc8261e, 0x7fbf3a][i % 3 ? 0 : 1]).ball(0.085, x - 0.2 + (i % 4) * 0.135, 0.46 + (Math.floor(i / 4) % 2) * 0.03, -0.35 + Math.floor(i / 4) * 0.14, 14);
    }
  },
  tijolo: (b) => {
    for (let l = 0; l < 6; l++) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) b.use(S.concrete, [0xb5532f, 0xa84a2a, 0xc05c36][(l + i * 2 + k) % 3]).box(0.285, 0.11, 0.235, -0.45 + i * 0.3, 0.06 + l * 0.12, -0.37 + k * 0.247, 0.008);
    b.use(S.plastic, 0x1d2022).box(1.21, 0.012, 0.03, 0, 0.73, 0.12, 0).box(0.03, 0.74, 0.012, 0.3, 0.37, 0.5, 0);
  },
  madeira: (b) => {
    for (const [x, y] of [[-0.44, 0.15], [-0.15, 0.15], [0.15, 0.15], [0.44, 0.15], [-0.3, 0.4], [0, 0.4], [0.3, 0.4], [-0.15, 0.65], [0.15, 0.65]]) {
      b.use(S.wood, 0x6b4526).cyl(0.145, 1.5, 'z', x, y, 0, 16, 0.01);
      b.use(S.wood, 0xe0b06e).cyl(0.12, 1.515, 'z', x, y, 0, 16, 0);
      b.use(S.wood, 0xb07c40).cyl(0.05, 1.52, 'z', x, y, 0, 12, 0);
    }
  },
  brinquedo: (b) => {
    b.use(SOFT, 0xb98a54).box(1.1, 0.42, 0.8, 0, 0.21, 0, 0.01);
    b.use(SOFT, 0xffb02e).box(1.11, 0.12, 0.81, 0, 0.24, 0, 0);
    const F = 0xc98a4a;
    b.use(SOFT, F).ball(0.2, -0.2, 0.62, 0, 18, 1, 1.05, 0.9).ball(0.17, -0.2, 0.93, 0.02, 18).ball(0.06, -0.33, 1.06, 0, 12).ball(0.06, -0.07, 1.06, 0, 12).ball(0.07, -0.4, 0.68, 0.08, 12).ball(0.07, 0, 0.68, 0.08, 12).ball(0.09, -0.32, 0.47, 0.17, 12).ball(0.09, -0.08, 0.47, 0.17, 12);
    b.use(SOFT, 0xf0d2a4).ball(0.075, -0.2, 0.89, 0.16, 12, 1, 0.8, 0.7);
    b.use([0.2, 0, 0, 0], 0x17181a).ball(0.022, -0.26, 0.98, 0.17, 8).ball(0.022, -0.14, 0.98, 0.17, 8).ball(0.026, -0.2, 0.92, 0.215, 8);
    b.use([0.35, 0, 0, 0], 0xe23b3b).ball(0.2, 0.3, 0.62, 0.1, 22);
    b.use([0.35, 0, 0, 0], 0xffffff).lathe([[0.196, -0.045], [0.204, 0], [0.196, 0.045]], 'y', 0.3, 0.62, 0.1, 26);
  },
  movel: (b) => {
    b.use(SOFT, 0xd0573a).box(1.2, 0.26, 0.6, 0, 0.24, 0.05, 0.07).box(1.2, 0.5, 0.18, 0, 0.56, -0.24, 0.07);
    for (const s of [1, -1]) b.use(SOFT, 0xc04c30).box(0.17, 0.44, 0.62, s * 0.56, 0.33, 0.05, 0.06), b.use(SOFT, 0xe4694a).box(0.46, 0.13, 0.44, s * 0.235, 0.42, 0.12, 0.05);
    for (const x of [-0.5, 0.5]) for (const z of [-0.2, 0.3]) b.use(S.wood, 0x5a3820).cyl(0.03, 0.12, 'y', x, 0.06, z, 10);
    b.use(SOFT, 0xf2d27a).box(0.26, 0.24, 0.09, -0.36, 0.58, 0, 0.04);
  },
  geladeira: (b) => {
    for (const [x, c] of [[-0.3, 0xe9edf0], [0.33, 0xb9c2ca]] as const) {
      b.use(S.paint, c).box(0.56, 1.3, 0.56, x, 0.65, 0, 0.04);
      b.use(S.plastic, 0x2a2e32).box(0.565, 0.012, 0.02, x, 0.86, 0.275, 0);
      b.use(S.chrome, 0xc9ced2).box(0.03, 0.3, 0.04, x - 0.2, 0.62, 0.3, 0.01).box(0.03, 0.2, 0.04, x - 0.2, 1.02, 0.3, 0.01);
    }
  },
  vidro: (b) => {
    for (const s of [1, -1]) {
      for (const x of [-0.5, 0.5]) b.use(S.wood, WOOD).bar([x, 0, s * 0.4], [x, 1.1, s * 0.05], 0.035, 6);
      for (let i = 0; i < 3; i++) b.at(0, 0.54, s * (0.3 + i * 0.035), () => b.use([0.05, 0.25, 0, 0], [0x9fd4dc, 0x7fc0cc, 0xb7e4ea][i]).box(1.15 - i * 0.08, 0.98 - i * 0.05, 0.018, 0, 0, 0, 0.004), -s * 0.31);
    }
    b.use(S.wood, WOOD).box(1.2, 0.07, 0.12, 0, 1.12, 0, 0.01);
    b.use(SOFT, 0xe23b2c).box(0.24, 0.16, 0.004, 0.2, 0.7, 0.36, 0);
  },
  tubo: (b) => {
    for (const [x, y, i] of [[-0.42, 0.16, 0], [-0.14, 0.16, 1], [0.14, 0.16, 0], [0.42, 0.16, 1], [-0.28, 0.4, 1], [0, 0.4, 0], [0.28, 0.4, 1], [-0.14, 0.64, 0], [0.14, 0.64, 1]]) b.use(S.paint, i ? 0x2f7fc0 : 0x4f9bd8).pipe(0.138, 0.112, 1.6, 'z', x, y, 0, 22);
  },
  remedio: (b) => {
    for (const [x, y, z, w] of [[-0.3, 0.2, 0, 0.56], [0.3, 0.2, 0, 0.56], [0, 0.6, 0, 0.6]]) {
      b.use(SOFT, 0xffffff).box(w, 0.38, 0.8, x, y, z, 0.02);
      b.use(SOFT, 0x1fa86a).box(0.24, 0.08, 0.01, x, y, 0.405, 0).box(0.08, 0.24, 0.01, x, y, 0.405, 0).box(0.01, 0.08, 0.24, x + w / 2 + 0.004, y, 0, 0).box(0.01, 0.24, 0.08, x + w / 2 + 0.004, y, 0, 0);
    }
  },
  motor: (b) => engine(b),
  // vaquinha malhada em pé no palete
  animais: (b) => {
    const W = 0xf7f3ea;
    const K = 0x2c2623;
    b.use(SOFT, W).ball(0.34, 0, 0.74, -0.08, 22, 0.82, 0.86, 1.5);
    for (const x of [-0.17, 0.17]) for (const z of [-0.42, 0.24]) b.use(SOFT, W).cyl(0.07, 0.44, 'y', x, 0.28, z, 12), b.use(SOFT, K).cyl(0.075, 0.1, 'y', x, 0.05, z, 12);
    b.use(SOFT, K).ball(0.15, 0.2, 0.86, -0.3, 14, 0.6, 1, 1.2).ball(0.13, -0.21, 0.76, 0.02, 14, 0.6, 1, 1.3).ball(0.12, 0.22, 0.7, 0.16, 14, 0.55, 1, 1);
    b.use(SOFT, W).ball(0.2, 0, 1.06, 0.5, 18, 0.86, 1, 1);
    b.use(SOFT, 0xf0a9a0).ball(0.135, 0, 0.97, 0.66, 16, 1.05, 0.8, 0.7);
    b.use([0.2, 0, 0, 0], 0x17181a).ball(0.028, 0.08, 1.12, 0.67, 8).ball(0.028, -0.08, 1.12, 0.67, 8).ball(0.016, 0.05, 0.99, 0.752, 6).ball(0.016, -0.05, 0.99, 0.752, 6);
    for (const s of [1, -1]) b.use(SOFT, K).ball(0.09, s * 0.23, 1.12, 0.46, 12, 1.2, 0.5, 0.6), b.use(SOFT, 0xe8d6a8).ball(0.045, s * 0.1, 1.27, 0.46, 10, 0.8, 1.5, 0.8);
    b.use(S.steel, 0xd9b23a).ball(0.055, 0, 0.8, 0.64, 12);
  },
  combustivel: (b) => {
    // tambores e um galão
    for (const [x, z, c] of [[-0.3, -0.18, 0xc3281c], [0.32, -0.24, 0x2a5f9e]] as const) {
      b.use(S.paint, c).lathe([[0, 0], [0.27, 0], [0.285, 0.02], [0.27, 0.05], [0.27, 0.27], [0.288, 0.3], [0.27, 0.33], [0.27, 0.56], [0.288, 0.59], [0.27, 0.62], [0.27, 0.84], [0.285, 0.87], [0.265, 0.885], [0.25, 0.86], [0, 0.86]], 'y', x, 0.0, z, 34);
      b.use(S.steel, 0xc9ced2).cyl(0.05, 0.04, 'y', x + 0.13, 0.875, z + 0.06, 16).cyl(0.03, 0.03, 'y', x - 0.14, 0.872, z - 0.05, 12);
    }
    b.use(S.paint, 0xf2b20f).box(0.5, 0.56, 0.2, 0.02, 0.28, 0.3, 0.05);
    b.use(S.paint, 0xd89a08).bar([-0.18, 0.12, 0.405], [0.2, 0.46, 0.405], 0.018, 8).bar([0.2, 0.12, 0.405], [-0.18, 0.46, 0.405], 0.018, 8).tube([[-0.16, 0.55, 0.3], [-0.14, 0.66, 0.3], [0.08, 0.66, 0.3], [0.1, 0.55, 0.3]], 0.022, 8, 3);
    b.use(S.paintMatte, 0x26292c).cyl(0.05, 0.08, 'y', 0.2, 0.59, 0.3, 14);
  },
  forno: (b) => {
    b.use(S.paint, 0x8d98a2).lathe([[0.62, -1.4], [0.62, 1.4]], 'z', 0, 0.92, 0, 40);
    b.use([0.3, 0.9, 0, 0], 0xcdd2d6);
    for (const z of [-0.85, 0.85]) b.lathe([[0.62, z - 0.1], [0.72, z - 0.09], [0.72, z + 0.09], [0.62, z + 0.1]], 'z', 0, 0.92, 0, 40);
    for (const z of [-1.4, 1.36]) b.lathe([[0.6, z - 0.03], [0.69, z - 0.03], [0.69, z + 0.03], [0.6, z + 0.03]], 'z', 0, 0.92, 0, 40);
    b.use(S.iron, 0x454b52).lathe([[0.62, 0.0], [0.69, 0.01], [0.69, 0.17], [0.62, 0.18]], 'z', 0, 0.92, 0, 40);
    for (let i = 0; i < 30; i++) b.at(0, 0.92, 0.09, () => b.box(0.07, 0.06, 0.15, 0, 0.71, 0, 0.008), 0, 0, (i / 30) * 6.283);
    b.use(S.paint, 0xb9774a).lathe([[0.48, 1.0], [0.48, 1.4], [0.61, 1.4]], 'z', 0, 0.92, 0, 40);
    b.use([1, 0, 0, 0], 0x1a1310).cyl(0.49, 0.02, 'z', 0, 0.92, 1.05, 36);
    b.use(S.paint, 0xe2621a);
    for (const z of [-1.15, -0.4, 0.45, 1.15]) b.box(1.24, 0.3, 0.13, 0, 0.24, z, 0.02);
    for (const s of [1, -1]) b.box(0.13, 0.12, 2.8, s * 0.42, 0.06, 0, 0.01);
  },
  trator: tractor,
  escavadeira: (b) => {
    const Y = 0xf0a51c;
    for (const s of [1, -1]) {
      b.use(S.rubber, 0x2a2c2f).loft([[-1, 0], [1, 0]].map(([q]) => rpoly([[-0.85, 0, 0.18], [0.85, 0, 0.18], [0.85, 0.4, 0.18], [-0.85, 0.4, 0.18]], 0.18, 5).map(([z, y]) => [s * 0.5 + q * 0.14, y, z] as P3)), 40);
      for (let i = 0; i < 4; i++) b.use(S.steel, 0x8f959b).cyl(0.11, 0.3, 'x', s * 0.5, 0.18, -0.55 + i * 0.37, 14);
    }
    b.use(S.paint, Y).box(1.05, 0.5, 1.1, 0, 0.74, -0.3, 0.08);
    b.use(S.paintMatte, 0x2b2e31).box(0.5, 0.75, 0.62, 0.27, 1.32, 0.12, 0.05);
    b.use([0.1, 0.1, 0, 0], 0x9fd0e0).box(0.42, 0.52, 0.02, 0.27, 1.4, 0.44, 0).box(0.02, 0.52, 0.46, 0.53, 1.4, 0.12, 0);
    b.use(S.paint, Y).box(0.54, 0.05, 0.66, 0.27, 1.71, 0.12, 0.02);
    b.use(S.paint, Y).bar([-0.2, 0.95, 0.2], [-0.2, 1.95, 0.95], 0.1, 4).bar([-0.2, 1.95, 0.95], [-0.2, 1.05, 1.75], 0.08, 4);
    b.use(S.chrome, 0xd0d5d9).bar([-0.2, 1.05, 0.45], [-0.2, 1.7, 0.85], 0.04, 10);
    b.use(S.steel, 0x55595e).loft([-0.42, 0.02].map((x) => rpoly([[1.6, 1.05, 0.05], [1.9, 0.95, 0.05], [1.85, 0.55, 0.12], [1.45, 0.62, 0.1]], 0.06, 4).map(([z, y]) => [x, y, z] as P3)), 40);
  },
  colheitadeira: (b) => {
    const R = 0xc8321e;
    b.use(S.paint, R).box(1.2, 0.95, 1.7, 0, 1.0, -0.3, 0.1);
    b.use(S.paint, 0xf4ead2).box(1.22, 0.12, 1.5, 0, 0.95, -0.3, 0.02);
    b.use([0.1, 0.1, 0, 0], 0x8cc4d6).box(0.86, 0.6, 0.6, 0, 1.55, 0.78, 0.08);
    b.use(S.paint, R).box(0.94, 0.07, 0.72, 0, 1.88, 0.78, 0.03);
    b.use(S.paint, 0xf0c21c).bar([0.5, 1.5, -0.5], [1.25, 1.95, -0.9], 0.09, 12);
    for (const s of [1, -1]) wheel(b, s * 0.74, 0.58, 0.45, 0.58, 0.4, 0xf0c21c), wheel(b, s * 0.62, 0.36, -0.95, 0.36, 0.24, 0xf0c21c);
    b.use(S.paint, 0xe0471f).box(2.4, 0.3, 0.3, 0, 0.35, 1.35, 0.03);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; b.use(S.paint, 0xf0c21c).box(2.3, 0.03, 0.05, 0, 0.62 + Math.sin(a) * 0.3, 1.72 + Math.cos(a) * 0.3, 0); }
    b.use(S.steel, 0x8f959b).cyl(0.04, 2.34, 'x', 0, 0.62, 1.72, 10);
  },
  iate: (b) => {
    const st = [[-1.8, 0.55, 0.5], [-0.6, 0.62, 0.42], [0.6, 0.56, 0.36], [1.4, 0.32, 0.44], [2.0, 0.02, 0.62]];
    b.use(S.paint, 0xf4f7fa).loft(st.map(([z, w, k]) => [[-w, 0.95 + (z + 1.8) * 0.05, z], [w, 0.95 + (z + 1.8) * 0.05, z], [w * 0.86, k + 0.12, z], [0, k - 0.18, z], [-w * 0.86, k + 0.12, z]] as P3[]), 30);
    b.use(S.paint, 0x1c4fb0).loft(st.map(([z, w]) => [[-w - 0.006, 0.9 + (z + 1.8) * 0.05, z], [w + 0.006, 0.9 + (z + 1.8) * 0.05, z], [w + 0.004, 0.8 + (z + 1.8) * 0.05, z], [-w - 0.004, 0.8 + (z + 1.8) * 0.05, z]] as P3[]), 30);
    b.use(S.paint, 0xffffff).loft([[-1.1, 0.42, 1.02, 1.46], [0.35, 0.4, 1.06, 1.46], [0.95, 0.26, 1.1, 1.14]].map(([z, w, a, c]) => [[-w, a, z], [w, a, z], [w * 0.86, c, z], [-w * 0.86, c, z]] as P3[]), 30);
    b.use([0.08, 0.3, 0, 0], 0x14202c).loft([[-0.9, 0.425, 1.18, 1.38], [0.36, 0.4, 1.18, 1.38], [0.72, 0.31, 1.16, 1.24]].map(([z, w, a, c]) => [[-w, a, z], [w, a, z], [w * 0.95, c, z], [-w * 0.95, c, z]] as P3[]), 30);
    b.use(S.paint, 0xffffff).box(0.66, 0.05, 1.0, 0, 1.78, -0.5, 0.02);
    for (const s of [1, -1]) for (const z of [-0.9, -0.1]) b.use(S.chrome, 0xd5dade).bar([s * 0.3, 1.45, z], [s * 0.28, 1.77, z - 0.05], 0.018, 8);
    b.use(S.wood, 0xb98148).box(0.96, 0.03, 0.6, 0, 1.0, -1.45, 0);
    for (const z of [-1.1, 0.5]) b.use(S.paintMatte, 0x2f6fd0).box(1.0, 0.36, 0.1, 0, 0.18, z, 0.01);
  },
  turbina: (b) => {
    b.use(S.paint, 0xf0f3f5).lathe([[0, -0.9], [0.4, -0.86], [0.52, -0.6], [0.55, 0.3], [0.46, 0.6], [0, 0.6]], 'z', 0, 0.75, -0.4, 30);
    b.use(S.paint, 0xe04a2c).lathe([[0.556, 0.02], [0.556, 0.16]], 'z', 0, 0.75, -0.4, 30);
    b.use(S.paint, 0xe4e8eb).lathe([[0.3, 0], [0.32, 0.2], [0.18, 0.44], [0, 0.52]], 'z', 0, 0.75, 0.25, 26);
    for (let i = 0; i < 3; i++) b.at(0, 0.75, 0.42, () => {
      b.use(S.paint, 0xfafcfd).loft([[0.2, 0.1, 0.08], [0.6, 0.17, 0.05], [1.5, 0.07, 0.02]].map(([y, w, h]) => [[-w, y, 0], [0, y, h], [w, y, 0.02], [0, y, -h]] as P3[]), 60);
      b.use(S.paint, 0xe04a2c).box(0.15, 0.13, 0.05, 0, 1.36, 0, 0.01);
    }, 0, 0, (i / 3) * Math.PI * 2 + 0.52);
    for (const z of [-0.9, 0]) b.use(S.paintMatte, 0xf0a51c).box(0.9, 0.24, 0.12, 0, 0.12, z, 0.01);
  },
  locomotiva: (b) => {
    const A = 0x2a5f9e;
    b.use(S.paintMatte, 0x26292c).box(1.0, 0.14, 3.2, 0, 0.55, 0, 0.02);
    b.use(S.paint, A).box(0.8, 0.8, 1.9, 0, 1.0, -0.5, 0.06).box(0.98, 1.05, 0.8, 0, 1.15, 0.85, 0.06).box(0.8, 0.55, 0.42, 0, 0.88, 1.4, 0.05);
    b.use(S.paint, 0xf4c42e).box(0.81, 0.12, 1.9, 0, 0.86, -0.5, 0).box(0.99, 0.12, 0.81, 0, 0.86, 0.85, 0).box(0.81, 0.12, 0.43, 0, 0.86, 1.4, 0);
    b.use([0.1, 0.1, 0, 0], 0xa9d6e4).box(0.34, 0.28, 0.02, 0.23, 1.45, 1.255, 0).box(0.34, 0.28, 0.02, -0.23, 1.45, 1.255, 0).box(0.02, 0.28, 0.44, 0.495, 1.45, 0.85, 0);
    b.use([0.2, 0, 0, 0], 0xfff2c8, 0.7).cyl(0.07, 0.04, 'z', 0.2, 0.98, 1.62, 16).cyl(0.07, 0.04, 'z', -0.2, 0.98, 1.62, 16);
    b.use(S.paintMatte, 0x26292c).cyl(0.18, 0.08, 'y', 0, 1.43, -0.9, 20).cyl(0.18, 0.08, 'y', 0, 1.43, -0.3, 20);
    for (const s of [1, -1]) for (const z of [-1.2, -0.75, 0.55, 1.0]) b.use(S.steel, 0x8b9197).cyl(0.22, 0.1, 'x', s * 0.4, 0.24, z, 22, 0.02), b.use(S.steel, 0xc9ced2).cyl(0.08, 0.13, 'x', s * 0.4, 0.24, z, 14);
    for (const s of [1, -1]) b.use(S.steel, 0xb9bec2).box(0.07, 0.05, 3.3, s * 0.4, -0.01, 0, 0);
  },
};
export function one(fn: (b: Mb) => void, lvl: 0 | 1 = 1, cut = 0.02): THREE.Group {
  const b = new Mb(lvl, cut);
  b.edge = 0;
  fn(b);
  const g = new THREE.Group();
  for (const o of b.build()) {
    o.userData.own = true;
    g.add(o);
  }
  return g;
}
defineThumbs('ouro-carga', 1, (id) => {
  const c = id as Cargo;
  return DRAWS[c]
    ? one((b) => {
        if (!CARGO[c]?.escort) pallet(b, c === 'madeira' || c === 'tubo' ? 1.36 : 1.3, c === 'madeira' || c === 'tubo' ? 1.4 : 1.1);
        DRAWS[c](b);
      }, 0)
    : null;
});
export const cargoPic = (c: Cargo | Leva, size: number): string => itemThumb('ouro-carga', c, size);
export function cargoName(c: Cargo | Leva): string {
  const n: Record<Cargo | Leva, string> = {
    embalagem: t('ouro.c.embalagem', 'Embalagens'), cosmetico: t('ouro.c.cosmetico', 'Cosméticos'),
    graos: t('ouro.c.graos', 'Grãos'), areia: t('ouro.c.areia', 'Areia'), adubo: t('ouro.c.adubo', 'Adubo'), brita: t('ouro.c.brita', 'Brita'), cafe: t('ouro.c.cafe', 'Café'), minerio: t('ouro.c.minerio', 'Minério de ouro'),
    racao: t('ouro.c.racao', 'Ração'), leite: t('ouro.c.leite', 'Leite'), fruta: t('ouro.c.fruta', 'Frutas'), tijolo: t('ouro.c.tijolo', 'Tijolos'), madeira: t('ouro.c.madeira', 'Toras'), brinquedo: t('ouro.c.brinquedo', 'Brinquedos'),
    movel: t('ouro.c.movel', 'Sofás'), tubo: t('ouro.c.tubo', 'Tubos'), geladeira: t('ouro.c.geladeira', 'Geladeiras'), vidro: t('ouro.c.vidro', 'Vidros'), remedio: t('ouro.c.remedio', 'Remédios'), motor: t('ouro.c.motor', 'Motores'), combustivel: t('ouro.c.combustivel', 'Combustível'), forno: t('ouro.c.forno', 'Forno industrial'),
    animais: t('ouro.c.animais', 'Animais da fazenda'), trator: t('ouro.c.trator2', 'Trator de roça'), escavadeira: t('ouro.c.escavadeira', 'Escavadeira'), colheitadeira: t('ouro.c.colheitadeira', 'Colheitadeira'), iate: t('ouro.c.iate', 'Iate'), turbina: t('ouro.c.turbina', 'Turbina de vento'), locomotiva: t('ouro.c.locomotiva', 'Locomotiva'),
  };
  return n[c];
}
