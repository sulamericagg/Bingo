/* ============================================================
 *  QUEBRAR — móveis, rua e canteiro (modelos em metros, pé em y = 0, frente +z).
 * ============================================================ */
import { rnd, tone } from '../model/build';
import type { Surf } from '../model/mats';
import { type Mb, type P2, rpoly } from '../model/mb';
import { KS, model, S, type Model } from './mat';
import { bb } from './pieces';

const CLOTH: Surf = [0.99, 0, 0, 0.02];
const LACQ: Surf = [0.4, 0, 0.12, 0.04];
const sg = (b: Mb, n: number) => (b.far ? 5 : b.lo ? 6 : n);
const legs = (b: Mb, w: number, d: number, h: number, r = 0.032) => {
  if (!b.far) for (const x of [-1, 1]) for (const z of [-1, 1]) b.bar([x * (w / 2 - 0.07), 0, z * (d / 2 - 0.07)], [x * (w / 2 - 0.09), h, z * (d / 2 - 0.09)], r, sg(b, 7));
};

/* ------------------------------ móveis ------------------------------ */
export const sofa = (col: number): Model =>
  model('sofa' + col, (b) => {
    b.use(S.wood, 0x5a3a26);
    legs(b, 1.8, 0.8, 0.12);
    b.use(CLOTH, col);
    bb(b, -0.95, 0.1, -0.42, 0.95, 0.34, 0.42, 0.05);
    for (const s of [-1, 1]) {
      b.box(0.84, 0.17, 0.64, s * 0.43, 0.415, 0.1, 0.07).box(0.84, 0.46, 0.2, s * 0.43, 0.66, -0.29, 0.08, -0.16).box(0.18, 0.52, 0.84, s * 0.93, 0.36, 0, 0.07);
    }
    b.use(CLOTH, 0xe8c878).box(0.4, 0.38, 0.14, -0.6, 0.64, -0.05, 0.06, -0.4, 0, 0.2);
  });
export const bed = (col: number): Model =>
  model('bed' + col, (b) => {
    b.use(S.wood, 0x8a5e3a);
    bb(b, -0.8, 0.12, -1.05, 0.8, 0.32, 1.0, 0.02);
    bb(b, -0.85, 0, -1.12, 0.85, 1.0, -1.04, 0.03);
    bb(b, -0.82, 0, 1.0, 0.82, 0.5, 1.07, 0.03);
    b.use(CLOTH, 0xefe9dc);
    bb(b, -0.76, 0.3, -1.02, 0.76, 0.52, 0.98, 0.07);
    b.use(CLOTH, col).surf((u, v) => [(u - 0.5) * 1.74, 0.565 + 0.025 * Math.sin(u * 9 + v * 4) - 0.28 * Math.abs(u * 2 - 1) ** 8, 1.02 - v * 1.4], b.lo ? 6 : 16, b.lo ? 3 : 9, { two: 0.02, crease: 80 });
    b.use(CLOTH, 0xfbf8f0);
    for (const s of [-1, 1]) b.box(0.6, 0.16, 0.36, s * 0.38, 0.6, -0.78, 0.07, 0.2);
  });
export const table = (w = 1.4, d = 0.8): Model =>
  model(`table${w}-${d}`, (b) => {
    b.use(S.wood, 0xa06f42).box(w, 0.05, d, 0, 0.73, 0, 0.014).box(w - 0.16, 0.08, d - 0.16, 0, 0.665, 0, 0.006);
    legs(b, w, d, 0.7, 0.036);
    b.fine(() => {
      b.use(LACQ, 0xf0eee6).lathe([[0, 0], [0.08, 0], [0.15, 0.035], [0.145, 0.037], [0.07, 0.008], [0, 0.008]], 'y', -0.3, 0.755, 0.1, 20);
      b.use([0.6, 0, 0, 0], 0xd8662a).ball(0.045, -0.3, 0.81, 0.1, 12).ball(0.042, -0.22, 0.81, 0.13, 12).use([0.6, 0, 0, 0], 0xc8302a).ball(0.043, -0.26, 0.81, 0.03, 12);
      b.use(LACQ, 0x3a80b4).cyl(0.04, 0.1, 'y', 0.2, 0.805, -0.1, 16, 0.004).cyl(0.04, 0.1, 'y', 0.42, 0.805, 0.12, 16, 0.004);
    });
  });
export const chair = (): Model =>
  model('chair', (b) => {
    b.use(S.wood, 0xa87a4c).box(0.42, 0.04, 0.42, 0, 0.44, 0, 0.012);
    legs(b, 0.5, 0.5, 0.42, 0.02);
    for (const s of [-1, 1]) b.bar([s * 0.18, 0.44, -0.19], [s * 0.17, 0.95, -0.25], 0.018, sg(b, 7));
    b.box(0.36, 0.12, 0.022, 0, 0.86, -0.24, 0.008, 0.12).box(0.36, 0.06, 0.02, 0, 0.68, -0.22, 0.006, 0.12);
  });
export const shelf = (h = 1.8): Model =>
  model('shelf' + h, (b) => {
    b.use(S.wood, 0x855a38);
    for (const s of [-1, 1]) b.box(0.04, h, 0.3, s * 0.47, h / 2, 0, 0.006);
    b.box(0.9, h, 0.015, 0, h / 2, -0.143, 0);
    const n = Math.round(h / 0.36);
    for (let i = 0; i <= n; i++) b.box(0.9, 0.024, 0.29, 0, (h * i) / n, 0, 0.003);
    const C = [0x7d4a40, 0x4c6072, 0xa38a5c, 0x5d6f5e, 0x63556a, 0xd6cdba];
    for (let i = 0; i < n; i++) {
      if (b.lo) {
        for (let k = 0; k < 3; k++) b.use(CLOTH, C[(i * 2 + k) % 6]).box(0.24, 0.2 - 0.03 * ((i + k) % 2), 0.18, -0.29 + k * 0.25, (h * i) / n + 0.115, 0.02, 0);
        continue;
      }
      let x = -0.43;
      for (let k = 0; x < 0.38; k++) {
        const w = 0.03 + rnd(i * 20 + k) * 0.04;
        const bh = 0.17 + rnd(i * 20 + k + 0.3) * 0.1;
        if (rnd(i * 20 + k + 0.6) > 0.18) b.use([0.8, 0, 0.05, 0], C[Math.floor(rnd(i * 20 + k + 0.8) * 6)]).box(w - 0.004, bh, 0.18, x + w / 2, (h * i) / n + 0.014 + bh / 2, 0.02, 0.003);
        x += w + (rnd(i + k * 3) > 0.85 ? 0.08 : 0);
      }
    }
  });
export const kitchen = (): Model =>
  model('kitchen', (b) => {
    const door = (x0: number, y0: number, y1: number, z: number) => {
      b.use(LACQ, 0x9fc0b4).box(0.55, y1 - y0, 0.02, x0 + 0.275, (y0 + y1) / 2, z, 0.006);
      b.fine(() => b.use(S.chrome, 0xc9ccce).bar([x0 + 0.48, (y0 + y1) / 2 - 0.08, z + 0.03], [x0 + 0.48, (y0 + y1) / 2 + 0.08, z + 0.03], 0.008, 6));
    };
    b.use(LACQ, 0xe2dccd);
    bb(b, -1.2, 0.08, -0.3, 1.2, 0.86, 0.26, 0.006);
    bb(b, -1.2, 1.5, -0.3, 1.2, 2.1, 0.02, 0.006);
    b.use(S.rubber, 0x4a463f);
    bb(b, -1.2, 0, -0.26, 1.2, 0.08, 0.2);
    for (let i = 0; i < 4; i++) {
      door(-1.17 + i * 0.59, 0.13, 0.82, 0.27);
      door(-1.17 + i * 0.59, 1.53, 2.07, 0.03);
    }
    b.use([0.25, 0, 0.05, 0], 0x5c5a5a);
    bb(b, -1.22, 0.86, -0.31, 1.22, 0.91, 0.3, 0.012);
    b.use(S.steel, 0xb9bfc3).box(0.62, 0.014, 0.42, 0.42, 0.916, 0, 0.004).use(S.steel, 0x6a7074).box(0.5, 0.012, 0.3, 0.42, 0.92, 0, 0);
    if (b.far) return;
    b.use(S.chrome, 0xd8dcde).tube([[0.42, 0.91, -0.24], [0.42, 1.2, -0.24], [0.42, 1.22, -0.12], [0.42, 1.12, -0.05]], 0.016, sg(b, 9), b.lo ? 1 : 4);
    b.use(S.plastic, 0x222427).box(0.6, 0.015, 0.5, -0.7, 0.918, 0, 0.004);
    for (const x of [-0.85, -0.55]) for (const z of [-0.12, 0.12]) b.use(S.iron, 0x3a3d40).cyl(0.08, 0.014, 'y', x, 0.932, z, sg(b, 14), 0.003);
    b.use(LACQ, 0xb8402e).lathe([[0, 0], [0.1, 0], [0.11, 0.02], [0.11, 0.13], [0.1, 0.13], [0.1, 0.02], [0, 0.02]], 'y', -0.55, 0.94, -0.12, sg(b, 18)).bar([-0.44, 1.04, -0.12], [-0.22, 1.05, -0.08], 0.013, sg(b, 7));
  });
export const fridge = (): Model =>
  model('fridge', (b) => {
    b.use([0.3, 0, 0.08, 0.03], 0xe8eaea);
    bb(b, -0.36, 0.04, -0.34, 0.36, 1.75, 0.28, 0.03);
    bb(b, -0.355, 0.08, 0.285, 0.355, 1.12, 0.34, 0.025);
    bb(b, -0.355, 1.14, 0.285, 0.355, 1.72, 0.34, 0.025);
    b.use(S.chrome, 0xc9ccce).bar([-0.28, 0.7, 0.38], [-0.28, 1.05, 0.38], 0.014, sg(b, 7)).bar([-0.28, 1.2, 0.38], [-0.28, 1.45, 0.38], 0.014, sg(b, 7));
    b.fine(() => b.use(CLOTH, 0xe8b838).box(0.12, 0.09, 0.004, 0.1, 1.5, 0.343, 0, 0, 0, 0.1).use(CLOTH, 0x4a98d0).box(0.1, 0.14, 0.004, 0.2, 0.9, 0.343, 0, 0, 0, -0.08));
  });
export const tv = (): Model =>
  model('tv', (b) => {
    b.use(S.wood, 0x74502f).box(1.4, 0.35, 0.4, 0, 0.275, 0, 0.016);
    legs(b, 1.3, 0.36, 0.1, 0.02);
    b.use(S.plastic, 0x1e2024).box(1.0, 0.6, 0.05, 0, 0.82, 0, 0.012).box(0.3, 0.06, 0.16, 0, 0.48, 0, 0.01);
    b.light(0x3a6a90, 0.35).box(0.93, 0.53, 0.004, 0, 0.82, 0.026, 0);
  });
export const plant = (): Model =>
  model('plant', (b) => {
    b.use([0.85, 0, 0.1, 0.1], 0xb4633c).lathe([[0, 0], [0.13, 0], [0.18, 0.32], [0.2, 0.32], [0.2, 0.38], [0.17, 0.38], [0.165, 0.34], [0, 0.34]], 'y', 0, 0, 0, sg(b, 20));
    b.use(S.soil, 0x3d2a1c).cyl(0.165, 0.02, 'y', 0, 0.35, 0, sg(b, 14), 0);
    const n = b.far ? 4 : b.lo ? 7 : 13;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const L = 0.45 + rnd(i) * 0.4;
      b.use([0.6, 0, 0, 0], tone(0x4c8f42, 0.8 + 0.4 * rnd(i + 8))).surf((u, v) => {
        const w = Math.sin(v * Math.PI) * 0.09 * (u - 0.5) * 2;
        const r = v * L * 0.7;
        return [Math.cos(a) * r - Math.sin(a) * w, 0.36 + v * L * 1.2 - v * v * L * 0.6 - Math.abs(u - 0.5) * 0.03, Math.sin(a) * r + Math.cos(a) * w];
      }, 2, b.lo ? 3 : 7, { two: 0.003, crease: 80 });
    }
  });
export const rug = (col: number, w = 2, d = 1.4): Model =>
  model(`rug${col}-${w}-${d}`, (b) => {
    b.use(CLOTH, col).box(w, 0.016, d, 0, 0.008, 0, 0.004);
    b.use(CLOTH, 0xeadfc6).box(w - 0.24, 0.018, d - 0.24, 0, 0.0095, 0, 0).use(CLOTH, tone(col, 1.15)).box(w - 0.36, 0.02, d - 0.36, 0, 0.011, 0, 0);
    if (!b.lo) for (let i = 0; i < 5; i++) b.use(CLOTH, 0xeadfc6).face([[-0.11, 0], [0, -0.11], [0.11, 0], [0, 0.11]].map(([x, y]) => [x, y] as P2), 0.001, 0, 0, 0, 0).at(-w * 0.32 + (i * w * 0.64) / 4, 0.0218, 0, () => b.plan([[-0.12, 0], [0, -0.2], [0.12, 0], [0, 0.2]], 0.002, 0, 0, 0, 0));
  });
export const picture = (i: number): Model =>
  model('pic' + (i % 3), (b) => {
    const C = [[0x7ab0d8, 0xe0b858, 0x46805a], [0xe8b098, 0xb8523e, 0x544470], [0xbcd8a8, 0xe8d890, 0x4f8cb0]][i % 3];
    b.use(S.wood, 0x6a4630).box(0.72, 0.52, 0.035, 0, 0.26, 0.018, 0.008);
    b.use(CLOTH, C[0]).box(0.62, 0.42, 0.004, 0, 0.26, 0.037, 0);
    if (b.lo) return;
    b.use(CLOTH, C[2]).face([[-0.31, 0.05], [0.31, 0.05], [0.31, 0.15], [0.08, 0.27], [-0.08, 0.18], [-0.31, 0.24]], 0.004, 0, 0, 0.041, 0);
    b.use(CLOTH, C[1]).cyl(0.05, 0.005, 'z', 0.15, 0.37, 0.041, 16, 0);
  });
export const lampCeil = (): Model =>
  model('lampc', (b) => {
    b.use(S.plastic, 0x2a2b2e).cyl(0.007, 0.45, 'y', 0, -0.225, 0, 4, 0);
    b.use(CLOTH, 0xe8d8b8).lathe([[0.08, -0.45], [0.2, -0.66], [0.195, -0.66], [0.075, -0.455], [0.08, -0.45]], 'y', 0, 0, 0, sg(b, 20));
    b.light(0xffe6b8, 1).ball(0.06, 0, -0.58, 0, sg(b, 10));
  });

/** abajur de pé: base, haste e cúpula de pano acesa */
export const abajur = (): Model =>
  model('abajur', (b) => {
    b.use(S.iron, 0x2f2d2b).cyl(0.14, 0.025, 'y', 0, 0.0125, 0, sg(b, 18), 0).cyl(0.012, 1.42, 'y', 0, 0.72, 0, 6, 0);
    b.use(CLOTH, 0xd9ccb0, 0.35).lathe([[0.13, 1.66], [0.21, 1.34], [0.204, 1.34], [0.125, 1.655], [0.13, 1.66]], 'y', 0, 0, 0, sg(b, 20));
    b.light(0xffe2b0, 1).ball(0.05, 0, 1.45, 0, sg(b, 10));
  });
/** balcão de portaria: frente ripada, tampo de pedra, monitor e livro de visitas (frente em +z) */
export const portaria = (w = 2.3): Model =>
  model('portaria' + w, (b) => {
    b.use(S.wood, 0x5d4532).box(w, 1.02, 0.5, 0, 0.51, 0, b.lo ? 0 : 0.012);
    b.fine(() => {
      const n = Math.round(w / 0.09);
      for (let i = 0; i < n; i++) b.use(S.wood, tone(0x725641, 0.9 + 0.2 * rnd(i))).box(0.05, 0.86, 0.022, -w / 2 + ((i + 0.5) * w) / n, 0.5, 0.258, 0.005);
    });
    b.use([0.22, 0, 0.05, 0], 0xcfc8ba).box(w + 0.12, 0.045, 0.64, 0, 1.045, 0.01, b.lo ? 0 : 0.012);
    b.use([0.5, 0.3, 0.1, 0.03], 0x2a2c2e).box(0.03, 0.14, 0.03, w * 0.22, 1.13, -0.1, 0).box(0.5, 0.3, 0.03, w * 0.22, 1.33, -0.1, b.lo ? 0 : 0.008).box(0.22, 0.012, 0.16, w * 0.22, 1.074, -0.1, 0);
    b.use([0.8, 0, 0, 0], 0xe9e4d6).box(0.3, 0.02, 0.22, -w * 0.18, 1.078, 0.04, 0, 0, 0.2);
    b.use([0.8, 0, 0, 0], 0x5a3b33).box(0.32, 0.01, 0.24, -w * 0.18, 1.07, 0.04, 0, 0, 0.2);
  });
/** porta de elevador de inox com batente, botoeira e visor do andar (costas em z = 0) */
export const elevador = (andar: number): Model =>
  model('elev' + andar, (b) => {
    const A = [0.32, 0.75, 0.06, 0.02] as const;
    b.use([0.4, 0.5, 0.08, 0.03], 0x6f7679);
    for (const q of [-1, 1]) b.box(0.12, 2.24, 0.1, q * 0.56, 1.12, 0.05, b.lo ? 0 : 0.008);
    b.box(1.24, 0.2, 0.1, 0, 2.26, 0.05, b.lo ? 0 : 0.008);
    for (const q of [-1, 1]) b.use(A, 0xa9b0b3).box(0.492, 2.14, 0.03, q * 0.25, 1.08, 0.035, b.lo ? 0 : 0.005);
    if (b.far) return;
    b.use([0.9, 0, 0, 0], 0x15171a).box(0.008, 2.14, 0.034, 0, 1.08, 0.035, 0).box(0.26, 0.11, 0.012, 0, 2.27, 0.103, 0);
    b.light(0xd98a4a, 0.9);
    // risquinhos do visor: um por andar até três, sem número escrito
    for (let i = 0; i <= Math.min(2, andar); i++) b.box(0.02, 0.055, 0.006, -0.04 + i * 0.04, 2.27, 0.11, 0);
    b.use(A, 0xbfc5c8).box(0.09, 0.2, 0.014, 0.78, 1.12, 0.008, b.lo ? 0 : 0.004);
    b.light(0xe8d9a8, 0.7).cyl(0.018, 0.01, 'z', 0.78, 1.15, 0.018, 12, 0);
  });

/* ------------------------------ rua ------------------------------ */
/** caixa de correio: corpo arredondado com portinha, bandeirinha, poste com mão-francesa e mato no pé */
export const mailbox = (col = 0x2f62a4): Model =>
  model('mail' + col, (b) => {
    b.mud = { y0: 0, y1: 0.4, k: 0.4 };
    b.use(S.wood, 0x8e6a44).box(0.1, 1.04, 0.1, 0, 0.52, -0.06, 0.01).box(0.06, 0.36, 0.05, 0, 0.86, 0.06, 0.006, 0.8).box(0.16, 0.045, 0.52, 0, 1.03, 0.04, 0.008);
    b.mud = null;
    const n = b.lo ? 5 : 12;
    const pr: P2[] = [[-0.13, 0], [0.13, 0]];
    for (let i = 0; i <= n; i++) pr.push([Math.cos((i / n) * Math.PI) * 0.13, 0.13 + Math.sin((i / n) * Math.PI) * 0.13]);
    b.use(LACQ, col).face(pr, 0.5, 0, 1.055, 0.04, 0.008);
    b.use([0.35, 0.2, 0.15, 0.05], 0xd8dce0).face(pr.map(([x, y]) => [x * 0.94, y * 0.94 + 0.006] as P2), 0.014, 0, 1.055, 0.297, 0.004);
    b.use(S.chrome, 0xc9ccce).box(0.05, 0.02, 0.03, 0, 1.23, 0.31, 0.005);
    b.use(LACQ, 0xc8361f).box(0.012, 0.2, 0.025, 0.14, 1.26, 0, 0.003).box(0.012, 0.07, 0.11, 0.14, 1.33, 0.05, 0.003);
    b.fine(() => {
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4;
        const r = 0.06 + rnd(i) * 0.14;
        const h = 0.12 + rnd(i + 4) * 0.16;
        b.use([0.8, 0, 0, 0], tone(0x5a8f3c, 0.8 + 0.5 * rnd(i + 9))).surf((u, v) => [Math.cos(a) * (r + v * v * 0.09) + (u - 0.5) * 0.018 * (1 - v), v * h, -0.06 + Math.sin(a) * (r + v * v * 0.09)], 1, 3, { two: 0.001, crease: 80 });
      }
    });
  });
export const streetLamp = (h = 4.6): Model =>
  model('slamp' + h, (b) => {
    const c = 0x46525c;
    b.use([0.45, 0.3, 0.2, 0.08], c).lathe([[0, 0], [0.16, 0], [0.16, 0.05], [0.12, 0.09], [0.1, 0.5], [0.12, 0.53], [0.075, 0.6], [0.055, h - 0.6], [0, h - 0.6]], 'y', 0, 0, 0, sg(b, 16));
    b.tube([[0, h - 0.62, 0], [0, h - 0.15, 0.22], [0, h, 0.75], [0, h, 1.15]], 0.042, sg(b, 10), b.lo ? 1 : 5);
    b.box(0.24, 0.1, 0.55, 0, h - 0.01, 1.35, 0.035);
    b.light(0xffeccb, 0.85).box(0.17, 0.02, 0.42, 0, h - 0.066, 1.36, 0.006);
    b.fine(() => b.use(S.steel, 0x8a9096).box(0.1, 0.22, 0.02, 0, 0.95, 0.075, 0.004));
  });
export const powerPole = (h = 6.4): Model =>
  model('ppole' + h, (b) => {
    b.use([0.9, 0, 0.25, 0.1], 0x6d533c).cyl(0.14, h, 'y', 0, h / 2, 0, sg(b, 14), 0.01, 0.1);
    b.use(S.wood, 0x7f6144).box(1.9, 0.12, 0.1, 0, h - 0.5, 0.12, 0.008);
    for (const x of [-0.85, -0.35, 0.35, 0.85]) b.use(S.chrome, 0x7fa79a).lathe([[0, 0], [0.05, 0.01], [0.03, 0.05], [0.05, 0.08], [0.03, 0.12], [0, 0.17]], 'y', x, h - 0.44, 0.12, sg(b, 10));
    if (b.far) return;
    b.use([0.5, 0.35, 0.2, 0.1], 0x8d9398).cyl(0.2, 0.7, 'y', 0.36, h - 1.4, 0.1, sg(b, 16), 0.02);
    b.fine(() => {
      for (let i = 0; i < 9; i++) b.box(0.012, 0.6, 0.05, 0.36 + Math.cos(i * 0.7) * 0.22, h - 1.4, 0.1 + Math.sin(i * 0.7) * 0.22, 0, 0, -i * 0.7);
    });
  });
/** placa de rua (sem texto): pare, obra, seta, saída */
export const roadSign = (kind: 'stop' | 'work' | 'arrow' | 'exit'): Model =>
  model('sign' + kind, (b) => {
    const G: Surf = [0.35, 0, 0.12, 0.08];
    b.use([0.4, 0.6, 0.2, 0.08], 0x9ba1a5).cyl(0.032, 2.35, 'y', 0, 1.175, 0, sg(b, 10), 0.004);
    const pol = (r: number, n: number, a0: number): P2[] => Array.from({ length: n }, (_, i) => [Math.cos(a0 + (i / n) * 6.2832) * r, Math.sin(a0 + (i / n) * 6.2832) * r]);
    b.at(0, 2.0, 0.045, () => {
      const put = (c: number, p: P2[], z: number, t = 0.012) => b.use(G, c).face(p, t, 0, 0, z, 0.002);
      if (kind === 'stop') {
        put(0xf2f0ea, pol(0.36, 8, 0.3927), 0);
        put(0xb82a22, pol(0.325, 8, 0.3927), 0.006, 0.006);
        put(0xf2f0ea, rpoly([[-0.2, -0.045], [0.2, -0.045], [0.2, 0.045], [-0.2, 0.045]], 0.01, 2), 0.01, 0.004);
      } else if (kind === 'work') {
        put(0x232323, rpoly(pol(0.43, 4, 0), 0.05, 3), 0);
        put(0xe8961a, rpoly(pol(0.385, 4, 0), 0.04, 3), 0.006, 0.006);
        b.use(G, 0x232323).ball(0.09, -0.07, 0.03, 0.01, sg(b, 16), 1, 1.1, 0.06).face([[0.0, 0.1], [0.03, 0.12], [0.19, -0.09], [0.16, -0.11]], 0.004, 0, 0, 0.011, 0).face([[0.03, -0.17], [0.25, -0.17], [0.15, -0.07]], 0.004, 0, 0, 0.011, 0).box(0.44, 0.025, 0.004, 0.02, -0.18, 0.011, 0);
      } else {
        put(0xf2f0ea, rpoly([[-0.45, -0.2], [0.45, -0.2], [0.45, 0.2], [-0.45, 0.2]], 0.05, 3), 0);
        put(kind === 'exit' ? 0x2a7a42 : 0x2a5f9e, rpoly([[-0.42, -0.17], [0.42, -0.17], [0.42, 0.17], [-0.42, 0.17]], 0.04, 3), 0.006, 0.006);
        put(0xf2f0ea, [[-0.28, -0.045], [0.05, -0.045], [0.05, -0.12], [0.28, 0], [0.05, 0.12], [0.05, 0.045], [-0.28, 0.045]], 0.011, 0.004);
      }
    });
  });
export const bench = (): Model =>
  model('bench', (b) => {
    b.use([0.5, 0.4, 0.2, 0.08], 0x363f48);
    for (const s of [-1, 1]) b.tube([[s * 0.7, 0, 0.22], [s * 0.7, 0.4, 0.17], [s * 0.7, 0.42, -0.2], [s * 0.7, 0.9, -0.3]], 0.026, sg(b, 8), 1).bar([s * 0.7, 0.42, -0.2], [s * 0.7, 0, -0.26], 0.026, sg(b, 8));
    for (let i = 0; i < 4; i++) b.use(S.wood, tone(0xa2703e, 0.88 + 0.22 * rnd(i))).box(1.7, 0.035, 0.1, 0, 0.455, 0.17 - i * 0.12, 0.008);
    for (let i = 0; i < 3; i++) b.use(S.wood, tone(0xa2703e, 0.88 + 0.22 * rnd(i + 5))).box(1.7, 0.1, 0.03, 0, 0.6 + i * 0.12, -0.22 - i * 0.024, 0.008, -0.2);
  });
export const trash = (): Model =>
  model('trash', (b) => {
    b.use([0.5, 0.1, 0.2, 0.15], 0x2f6f4c).lathe([[0, 0.05], [0.22, 0.05], [0.24, 0.1], [0.28, 0.85], [0.31, 0.86], [0.31, 0.92], [0.26, 1.0], [0.12, 1.08], [0, 1.09]], 'y', 0, 0, 0, sg(b, 24));
    b.use(S.plastic, 0x17191b).box(0.26, 0.09, 0.12, 0, 0.98, 0.2, 0.02);
  });
export const hydrant = (): Model =>
  model('hydr', (b) => {
    b.use([0.4, 0.1, 0.25, 0.12], 0xc02f22).lathe([[0, 0], [0.18, 0], [0.18, 0.07], [0.12, 0.09], [0.11, 0.55], [0.15, 0.57], [0.15, 0.62], [0.12, 0.7], [0.05, 0.75], [0.05, 0.8], [0, 0.8]], 'y', 0, 0, 0, sg(b, 18));
    b.cyl(0.06, 0.44, 'x', 0, 0.42, 0, sg(b, 12), 0.01).cyl(0.075, 0.2, 'z', 0, 0.36, 0.1, sg(b, 12), 0.01);
    b.use(S.steel, 0x9aa0a4).cyl(0.07, 0.04, 'x', -0.23, 0.42, 0, 6, 0.005).cyl(0.07, 0.04, 'x', 0.23, 0.42, 0, 6, 0.005).cyl(0.085, 0.04, 'z', 0, 0.36, 0.21, 6, 0.005);
  });
export const waterTank = (): Model =>
  model('wtank', (b) => {
    b.use([0.5, 0, 0.1, 0.12], 0x3f74ac).lathe([[0, 0.35], [0.7, 0.35], [0.85, 1.5], [0.9, 1.52], [0.9, 1.62], [0.85, 1.64], [0.5, 1.8], [0.25, 1.84], [0.25, 1.9], [0, 1.9]], 'y', 0, 0, 0, sg(b, 30));
    b.use(KS.concrete, 0xa8a296).box(1.6, 0.35, 0.25, 0, 0.175, -0.5, 0.015).box(1.6, 0.35, 0.25, 0, 0.175, 0.5, 0.015);
    if (!b.far) b.use(S.plastic, 0xd8d4c8).tube([[0.7, 0.5, 0.2], [1.1, 0.5, 0.2], [1.1, 0, 0.2]], 0.04, sg(b, 9), 1);
  });
export const acUnit = (): Model =>
  model('acu', (b) => {
    b.use([0.45, 0, 0.1, 0.15], 0xdedcd4).box(0.8, 0.56, 0.32, 0, 0.28, 0, 0.018);
    b.use(S.plastic, 0x25282b).cyl(0.22, 0.01, 'z', 0.1, 0.28, 0.161, sg(b, 22), 0);
    if (!b.lo) for (let i = 0; i < 6; i++) b.use(S.steel, 0xb4b9bc).box(0.44, 0.01, 0.006, 0.1, 0.28, 0.17, 0, 0, 0, (i * Math.PI) / 6);
  });

/* ------------------------------ canteiro ------------------------------ */
export const hoarding = (w: number): Model =>
  model(`hoard${w}`, (b) => {
    b.mud = { y0: 0, y1: 0.7, k: 0.6 };
    b.use([0.6, 0, 0.32, 0.12], 0x2f6f9e).box(w - 0.02, 2.14, 0.018, 0, 1.13, 0.009, 0.002);
    b.use([0.6, 0, 0.3, 0.08], 0xeae6da).box(w - 0.02, 0.3, 0.004, 0, 1.77, 0.02, 0);
    b.mud = null;
    const n = Math.round(w / 0.4);
    if (!b.far) for (let i = 0; i < n; i++) b.use([0.6, 0, 0.3, 0.08], 0xd8841f).face([[-w / 2 + 0.02 + (i * w) / n, 1.62], [-w / 2 + 0.19 + (i * w) / n, 1.62], [-w / 2 + 0.36 + (i * w) / n, 1.92], [-w / 2 + 0.19 + (i * w) / n, 1.92]], 0.003, 0, 0, 0.0235, 0);
    b.use(S.wood, 0xa57a4a);
    for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) b.box(0.08, 2.2, 0.08, x, 1.1, -0.045, 0.006).box(0.06, 1.95, 0.06, x, 0.88, -0.5, 0.006, 0.48);
    b.box(w, 0.08, 0.05, 0, 0.5, -0.03, 0).box(w, 0.08, 0.05, 0, 1.8, -0.03, 0);
  });
/** monte de areia ou brita com grão e pé espalhado */
export const heap = (r: number, h: number, col: number, seed = 1): Model =>
  model(`heap${r}-${h}-${col}-${seed}`, (b) => {
    b.use(S.soil, col).surf((u, v) => {
      const a = -u * Math.PI * 2;
      const k = 1 + 0.14 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 7 + seed * 2);
      const R = v * r * k * 1.05;
      return [Math.cos(a) * R, h * Math.max(0, 1 - v) ** 1.15 * (1 + 0.05 * Math.sin(a * 5)) + 0.03 * Math.sin(R * 14 + a * 4) * v * (1 - v) * 3 - 0.03 * v, Math.sin(a) * R];
    }, b.far ? 10 : b.lo ? 16 : 36, b.far ? 3 : b.lo ? 5 : 12, { crease: 80, flip: true });
  });
export const brickPallet = (): Model =>
  model('bpal', (b) => {
    pallet(b, 1.1, 1.0);
    b.use(KS.brick, 0xb8653f).box(1.04, 0.72, 0.92, 0, 0.495, 0, 0.004).box(0.62, 0.11, 0.92, -0.21, 0.91, 0, 0.004);
    b.fine(() => {
      for (let i = 0; i < 4; i++) b.use([0.9, 0, 0.1, 0.1], tone(0xb8653f, 0.85 + 0.3 * rnd(i))).box(0.21, 0.085, 0.12, 0.28 + rnd(i) * 0.16, 0.9, -0.3 + i * 0.2, 0.01, 0, rnd(i + 3));
    });
  });
const pallet = (b: Mb, w: number, d: number) => {
  for (let i = 0; i < 5; i++) b.use(S.wood, tone(0xa8804e, 0.85 + 0.25 * rnd(i))).box(0.16, 0.025, d, -w / 2 + 0.08 + ((w - 0.16) * i) / 4, 0.12, 0, 0);
  for (const z of [-d / 2 + 0.05, 0, d / 2 - 0.05]) b.use(S.wood, 0x94703f).box(w, 0.1, 0.09, 0, 0.055, z, 0);
};
export const cementBags = (): Model =>
  model('cbags', (b) => {
    pallet(b, 1.0, 0.9);
    for (let y = 0; y < 4; y++)
      for (let i = 0; i < 2; i++) {
        if (y === 3 && i) continue;
        const s = i ? 1 : -1;
        const o = (rnd(y * 2 + i) - 0.5) * 0.06;
        const x = y % 2;
        b.use([0.92, 0, 0.05, 0.15], tone(0xc4b898, 0.92 + 0.14 * rnd(y + i * 5))).box(x ? 0.86 : 0.42, 0.15, x ? 0.4 : 0.84, x ? o : s * 0.24, 0.205 + y * 0.135, x ? s * 0.22 : o, 0.055);
        if (!b.far) b.use([0.92, 0, 0.05, 0.15], 0x4a7a98).box(x ? 0.3 : 0.424, 0.153, x ? 0.404 : 0.3, x ? o : s * 0.24, 0.205 + y * 0.135, x ? s * 0.22 : o, 0.053);
      }
  });
export const rebarBundle = (): Model =>
  model('rbund', (b) => {
    for (let i = 0; i < (b.far ? 5 : 12); i++) {
      const y = 0.12 + Math.floor(i / 5) * 0.05;
      const z = -0.12 + (i % 5) * 0.055 + (Math.floor(i / 5) % 2) * 0.025;
      b.use([0.8, 0.3, 0.2, 0.1], tone(0x8e5a42, 0.85 + 0.3 * rnd(i))).bar([-2.2 - rnd(i) * 0.3, y, z], [2.2 + rnd(i + 1) * 0.3, y + (rnd(i + 2) - 0.5) * 0.03, z], 0.022, sg(b, 6));
    }
    b.use(S.wood, 0xa8804e).box(0.12, 0.1, 0.6, -1.3, 0.05, 0, 0.01).box(0.12, 0.1, 0.6, 1.3, 0.05, 0, 0.01);
  });
/** betoneira: tambor inclinado com cremalheira, motor, cavalete e rodas */
export const mixer = (): Model =>
  model('mixer', (b) => {
    const s = sg(b, 26);
    b.at(0, 0.95, 0, () => {
      b.use([0.45, 0.1, 0.35, 0.3], 0xd06a22).lathe([[0, -0.42], [0.22, -0.42], [0.42, -0.3], [0.44, 0.12], [0.26, 0.5], [0.28, 0.54], [0.25, 0.54], [0.235, 0.5], [0.4, 0.11], [0.38, -0.28], [0, -0.36]], 'y', 0, 0, 0, s);
      b.use([0.95, 0, 0, 0.2], 0x8e887c).cyl(0.36, 0.02, 'y', 0, 0.05, 0, s, 0);
      b.use(S.iron, 0x4a4e52).cyl(0.47, 0.06, 'y', 0, 0.1, 0, s, 0.004);
      b.fine(() => {
        for (let i = 0; i < 34; i++) b.box(0.03, 0.05, 0.035, Math.cos(i * 0.1848) * 0.485, 0.1, Math.sin(i * 0.1848) * 0.485, 0, 0, -i * 0.1848);
      });
    }, 0.6);
    b.use([0.5, 0.2, 0.25, 0.2], 0x3f4a54);
    for (const k of [-1, 1]) b.bar([k * 0.55, 0.28, -0.45], [k * 0.52, 0.98, 0], 0.035, sg(b, 8)).bar([k * 0.55, 0.03, 0.5], [k * 0.52, 0.98, 0], 0.035, sg(b, 8));
    b.bar([-0.55, 0.28, -0.45], [0.55, 0.28, -0.45], 0.03, sg(b, 8)).bar([-0.55, 0.12, 0.45], [0.55, 0.12, 0.45], 0.03, sg(b, 8)).box(0.24, 0.4, 0.4, 0.66, 0.8, -0.1, 0.03);
    for (const k of [-1, 1]) b.use(S.rubber, 0x26272a).lathe([[0.12, -0.05], [0.22, -0.06], [0.24, -0.03], [0.24, 0.03], [0.22, 0.06], [0.12, 0.05]], 'x', k * 0.62, 0.24, -0.45, sg(b, 22)).use(S.steel, 0x8a9094).cyl(0.13, 0.07, 'x', k * 0.62, 0.24, -0.45, sg(b, 14), 0.01);
    if (!b.far) b.use(S.steel, 0x8a9094).pipe(0.24, 0.215, 0.03, 'x', -0.68, 0.98, 0, sg(b, 20)).bar([-0.52, 0.98, 0], [-0.7, 0.98, 0], 0.02, sg(b, 7)).bar([-0.68, 0.76, 0], [-0.68, 1.2, 0], 0.012, 5);
  });
export const portaToilet = (): Model =>
  model('ptoi', (b) => {
    b.use([0.55, 0, 0.12, 0.2], 0x2f8468);
    bb(b, -0.55, 0.1, -0.55, 0.55, 2.1, 0.5, 0.02);
    for (const s of [-1, 1]) if (!b.lo) for (let i = 0; i < 4; i++) b.box(0.03, 1.8, 0.16, s * 0.555, 1.1, -0.38 + i * 0.25, 0.012);
    b.use([0.5, 0, 0.1, 0.2], 0xe8e8e0);
    bb(b, -0.6, 2.1, -0.6, 0.6, 2.2, 0.56, 0.04);
    bb(b, -0.42, 0.18, 0.49, 0.42, 2.0, 0.53, 0.01);
    b.use(S.steel, 0x8a9094).box(0.05, 0.16, 0.02, 0.32, 1.05, 0.54, 0.004);
    b.use(S.plastic, 0x2a2d30);
    bb(b, -0.6, 0, -0.6, 0.6, 0.1, 0.56, 0.015);
    if (!b.lo) for (let i = 0; i < 4; i++) b.box(0.4, 0.025, 0.008, 0, 1.65 + i * 0.07, 0.532, 0);
  });
/** caçamba com entulho */
export const skip = (): Model =>
  model('skip', (b) => {
    const Y: Surf = [0.5, 0.1, 0.45, 0.35];
    b.use(Y, 0xd89c18);
    const p: P2[] = [[-1.0, 0.12], [1.0, 0.12], [1.55, 1.15], [-1.55, 1.15]];
    for (const z of [-0.75, 0.75]) b.face(p, 0.04, 0, 0, z, 0.004);
    b.box(2.0, 0.05, 1.5, 0, 0.13, 0, 0);
    for (const s of [-1, 1]) b.box(0.04, 1.17, 1.5, s * 1.275, 0.635, 0, 0, 0, 0, -s * 0.49).box(3.2, 0.09, 0.1, 0, 1.15, s * 0.77, 0.01).box(0.08, 1.0, 0.06, -0.5, 0.65, s * 0.79, 0.006).box(0.08, 1.0, 0.06, 0.5, 0.65, s * 0.79, 0.006);
    b.use(S.soil, 0x9a8c7c).surf((u, v) => [(u - 0.5) * 2.7, 0.8 + 0.12 * Math.sin(u * 17) * Math.sin(v * 11) + 0.24 * Math.sin(u * 3.1) * Math.sin(v * 3.1), (0.5 - v) * 1.46], b.lo ? 7 : 16, b.lo ? 5 : 10, { crease: 60 });
    b.use(KS.brick, 0xb4623f).box(0.4, 0.25, 0.2, 0.4, 1.05, 0.1, 0.01, 0.4, 0.5).use(S.wood, 0xa8804e).box(1.5, 0.05, 0.16, -0.5, 1.2, 0, 0.004, 0, 0.6, 0.4);
  });
export const cone = (): Model =>
  model('cone', (b) => {
    b.use(S.rubber, 0x2b2c2e).box(0.42, 0.045, 0.42, 0, 0.022, 0, 0.014);
    const R = (y: number) => 0.15 - y * 0.19;
    for (const [a, c, col] of [[0.04, 0.25, 0xd85a1e], [0.25, 0.4, 0xeeece4], [0.4, 0.52, 0xd85a1e], [0.52, 0.6, 0xeeece4], [0.6, 0.7, 0xd85a1e]]) b.use([0.55, 0, 0.1, 0.15], col).lathe([[R(a), a], [R(c), c], ...(c > 0.69 ? ([[0, c]] as P2[]) : [])], 'y', 0, 0, 0, sg(b, 20));
  });
/** escora metálica */
export const shore = (h: number): Model =>
  model('shore' + h, (b) => {
    b.use([0.55, 0.2, 0.3, 0.15], 0xa83c2c).cyl(0.035, h * 0.55, 'y', 0, h * 0.275, 0, sg(b, 9), 0);
    b.use(S.steel, 0x8e9499).cyl(0.026, h * 0.5, 'y', 0, h * 0.75, 0, sg(b, 9), 0).box(0.16, 0.012, 0.16, 0, 0.006, 0, 0).box(0.16, 0.012, 0.16, 0, h - 0.006, 0, 0).cyl(0.055, 0.12, 'y', 0, h * 0.55, 0, sg(b, 9), 0.006);
  });
/** plataforma do elevador de carga pendurada na grua: piso em y = 0 com vigas, tábuas e correntes até `up` */
export const hoist = (w: number, d: number, up: number): Model =>
  model(`hoist${w}-${d}-${up}`, (b) => {
    const n = b.far ? 1 : Math.round(d / 0.22);
    for (let i = 0; i < n; i++) b.use(S.wood, tone(0xb98a52, 0.8 + 0.3 * rnd(i))).box(w, 0.05, d / n - 0.01, 0, -0.025, -d / 2 + ((i + 0.5) * d) / n, 0.005);
    b.use([0.5, 0.2, 0.3, 0.12], 0xd8402e);
    for (const s of [-1, 1]) b.box(w, 0.14, 0.09, 0, -0.12, s * (d / 2 - 0.05), 0.008).box(0.09, 0.14, d, s * (w / 2 - 0.05), -0.12, 0, 0.008);
    b.use(S.steel, 0x7d8388);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.bar([x * (w / 2 - 0.05), -0.05, z * (d / 2 - 0.05)], [0, up, 0], 0.014, sg(b, 5));
    b.use([0.45, 0.3, 0.3, 0.1], 0xe0a52c).box(0.26, 0.36, 0.2, 0, up + 0.16, 0, 0.03);
  });
/** cabo de aço esticado (escala em y por quem monta não existe: comprimento fixo) */
export const cable = (h: number): Model => model('cable' + h, (b) => void b.use(S.steel, 0x3e4246).cyl(0.018, h, 'y', 0.05, h / 2, 0, 4, 0).cyl(0.018, h, 'y', -0.05, h / 2, 0, 4, 0));
