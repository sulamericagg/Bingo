/* ============================================================
 *  PESADOS DO TRÂNSITO — caminhão de cabine avançada com baú, tanque, caçamba de grão ou prancha
 *  de guincho. Desenho próprio, sem marca. Origem no chão, no meio do veículo; frente em +z.
 * ============================================================ */
import { cabin } from '../model/cabin';
import { hull } from '../model/hull';
import { S } from '../model/mats';
import { type Mb, type P2, rpoly } from '../model/mb';
import { K, lamp, tailLamp } from '../model/parts';
import { arcos } from './onibus';

export const CAM = { len: 10.6, r: 0.5, eixos: [3.75, -2.35, -3.65] };
export type Leito = 'bau' | 'tanque' | 'grao' | 'prancha';

const poli = (p: [number, number, number][], r: number, n: number): P2[] => rpoly(p, r, n);

const mix = (a: number, c: number, k: number) => a + (c - a) * k;
const macio = (a: number, c: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (c - a))); return k * k * (3 - 2 * k); };
/** chapa atravessada que acompanha a curva da frente (sg 1) ou da traseira (−1): perfil [y, z][] de baixo para cima */
function curva(b: Mb, hx: number, perfil: P2[], sg: 1 | -1): void {
  const m = perfil.length - 1;
  b.surf((u, k) => { const q = perfil[Math.round(k * m)]; return [(u * 2 - 1) * hx, q[0], q[1]]; }, b.lo ? 6 : 14, m, { flip: sg < 0, crease: 40 });
}
/** fundo escuro do túnel de cada roda */
function tunel(b: Mb, w: number, r: number, cy: number, eixos: readonly number[]): void {
  b.use(S.rubber, 0x121314);
  for (const c of eixos) b.surf((u, k) => { const a = -0.15 + (Math.PI + 0.3) * u; return [(k * 2 - 1) * w, cy + Math.sin(a) * r, c - Math.cos(a) * r]; }, b.far ? 5 : b.lo ? 8 : 16, 1, { two: 0.003, crease: 60 });
}
/** farol de verdade: caixa preta, refletor redondo com lente, fio de luz e pisca na quina */
export function farol(b: Mb, x: number, y: number, z: number, w: number, h: number, ry: number): void {
  if (b.far) return void b.light(0xf6f3e6, 0.4).box(w * 0.8, h * 0.6, 0.05, x, y, z + 0.02, 0, 0, ry);
  b.use(S.plastic, 0x101214).box(w, h, 0.07, x, y, z - 0.015, b.lo ? 0 : 0.03, 0, ry);
  const r = h * 0.34;
  b.at(x, y, z, () => {
    lamp(b, w * 0.2, 0, 0.03, r, {});
    lamp(b, -w * 0.2, 0, 0.03, r * 0.82, {});
    b.light(0xf4f8ff, 0.6).box(w * 0.86, h * 0.07, 0.02, 0, h * 0.42, 0.022, 0);
    b.light(K.amber, 0.35).box(w * 0.1, h * 0.7, 0.05, w * 0.47, 0, 0.005, 0);
  }, 0, ry);
}
/** caminhão de três eixos, 10,6 m, cabine avançada */
export function caminhao(b: Mb, col: number, leito: Leito, id = 0): void {
  const W = 1.23;
  b.mud = { y0: 0.4, y1: 1.2, k: 0.55 };
  const cabine = b.warp;
  b.warp = (p) => {
    const k = Math.min(1, Math.abs(p.x) / W) ** 2.4;
    if (p.z > 4.3 && Math.abs(p.x) < 1.3) p.z -= 0.2 * k * macio(4.3, 5.1, p.z);
  };
  const vidro: P2[] = poli([[3.5, 1.78, 0.08], [5.0, 1.66, 0.12], [4.84, 2.5, 0.16], [3.5, 2.54, 0.08]], 0.08, b.lo ? 2 : 4);
  hull(b, {
    sil: arcos(rpoly([[2.94, 0.62, 0.06], [5.16, 0.62, 0.1], [5.34, 1.15, 0.16], [5.24, 1.66, 0.14], [4.94, 2.74, 0.3], [4.52, 3.0, 0.26], [3.16, 3.0, 0.18], [2.94, 2.6, 0.1]], 0.12, b.lo ? 3 : 6), 0.62, 0.5, 0.61, [3.75], b.far ? 5 : b.lo ? 8 : 18),
    hw: W, r: 0.13, t: 0.05, color: col, inner: 0x3a3a3c, cz: 4.1, glass: b.lo ? 0x141b20 : 0x5f7880, glassA: b.lo ? 0.92 : 0.36,
    left: [vidro], right: [vidro],
    open: [{ by: 'y', a: 1.66, b: 2.62, side: 'f', hx: 1.08 }],
  });
  tunel(b, W - 0.02, 0.605, 0.5, [3.75]);
  // grade em curva com frisos, para-choque da cor com boca preta, quebra-sol e luzes de teto
  b.use(S.plastic, 0x14171a);
  curva(b, 0.92, [[1.04, 5.335], [1.2, 5.352], [1.5, 5.29]], 1);
  curva(b, 1.21, [[0.36, 5.1], [0.38, 5.32], [0.52, 5.34]], 1);
  b.use(S.paint, col);
  curva(b, 1.22, [[0.5, 5.35], [0.56, 5.4], [0.9, 5.4], [0.95, 5.34], [0.95, 5.2]], 1);
  b.fine(() => { b.use(S.chrome, K.chrome); for (const y of [1.12, 1.22, 1.32, 1.42]) curva(b, 0.88, [[y - 0.012, 5.34 - (y - 1.2) * 0.17], [y, 5.375 - (y - 1.2) * 0.17], [y + 0.012, 5.34 - (y - 1.2) * 0.17]], 1); });
  b.use(S.plastic, 0x1a1c1f);
  curva(b, 1.12, [[2.66, 5.02], [2.72, 5.24], [2.76, 5.24], [2.8, 4.98]], 1);
  if (!b.far) {
    for (const q of [-0.7, -0.35, 0, 0.35, 0.7]) b.light(K.amber, 0.35).box(0.1, 0.05, 0.06, q, 3.02, 4.58, 0);
    for (const q of [1, -1]) b.use(S.plastic, 0x111315).bar([q * 0.1, 1.68, 5.29], [q * 0.78, 2.06, 5.14], 0.013, 5);
  }
  b.warp = null;
  b.both(() => {
    farol(b, 0.9, 0.74, 5.32, 0.42, 0.24, 0.3);
    if (!b.far) {
      // borda da caixa de roda, porta, maçaneta, degraus
      b.use(S.rubber, 0x141618).surf((u, k) => { const a = -0.05 + (Math.PI + 0.1) * u; const q = 0.605 + k * 0.05; return [W + 0.014, 0.5 + Math.sin(a) * q, 3.75 - Math.cos(a) * q]; }, b.lo ? 10 : 26, 1, { two: 0.004 });
      b.use(S.rubber, 0x121416).box(0.012, 1.42, 0.02, W + 0.002, 1.86, 3.38, 0).box(0.012, 0.62, 0.02, W + 0.002, 1.36, 4.98, 0);
      b.use(S.chrome, 0xc9cdd0).box(0.03, 0.04, 0.18, W + 0.014, 1.56, 3.56, 0);
      b.use(S.steel, 0x8f9598).box(0.05, 0.03, 0.34, W + 0.006, 0.72, 4.78, 0);
    }
    b.use(S.plastic, 0x1b1d1f).tube([[1.16, 2.6, 4.72], [1.42, 2.56, 5.0], [1.46, 2.4, 5.05]], 0.024, 6, b.lo ? 2 : 4).box(0.09, 0.62, 0.24, 1.46, 2.1, 5.05, b.lo ? 0 : 0.035);
    // para-lamas do tandem em arco, com para-barro
    for (const z of CAM.eixos.slice(1)) {
      b.use(S.plastic, 0x1a1c1e).surf((u, k) => { const a = 0.25 + (Math.PI - 0.5) * u; return [mix(0.68, 1.23, k), 0.5 + Math.sin(a) * 0.585, z - Math.cos(a) * 0.585]; }, b.lo ? 7 : 14, 1, { two: 0.012 });
    }
    b.use(S.rubber, 0x18191b).box(0.5, 0.5, 0.02, 0.95, 0.5, -4.42, 0);
    tailLamp(b, 0.92, 0.86, -5.28, 0.38, 0.14, K.red);
    if (!b.far) b.light(K.amber, 0.34).box(0.1, 0.13, 0.03, 0.66, 0.86, -5.296, 0);
    b.use(S.iron, 0x2a2c2e).box(0.09, 0.22, 8.1, 0.4, 0.92, -1.15, 0);
    b.use(S.steel, 0x9aa0a2).cyl(0.29, 1.2, 'z', 0.9, 0.74, 2.1, b.lo ? 27 : 22, 0.05);
    if (!b.far) {
      b.use(S.rubber, 0x1c1e20).box(0.03, 0.6, 0.05, 1.2, 0.74, 1.76, 0).box(0.03, 0.6, 0.05, 1.2, 0.74, 2.44, 0);
      // proteção lateral e faixa refletiva
      b.use(S.steel, 0xb4b9bc).box(0.04, 0.09, 2.7, 1.2, 0.86, -0.1, 0).box(0.04, 0.09, 2.7, 1.2, 0.6, -0.1, 0).box(0.05, 0.5, 0.06, 1.17, 0.78, 1.0, 0).box(0.05, 0.5, 0.06, 1.17, 0.78, -1.2, 0);
      for (let i = 0; i < 12; i++) b.light(i % 2 ? 0xf2efe6 : 0xc4281c, 0.22).box(0.012, 0.055, 0.3, leito === 'tanque' ? 0.885 : 1.265, 1.1, 2.4 - i * 0.66, 0);
    }
  });
  cabin(b, { hw: 1.1, floor: 0.82, hip: 1.34, x: 0.56, z: 3.78, dash: [1.62, 4.44], z0: 3.02, z1: 4.94, belt: 1.66, seed: id });
  b.warp = cabine;
  if (leito === 'bau') {
    b.use(S.paintMatte, 0xe6e3da).box(2.46, 2.5, 7.9, 0, 2.32, -1.25, 0.04);
    b.use([0.45, 0.8, 0.12, 0], 0xb6bbbf);
    b.both(() => {
      b.box(0.05, 0.1, 7.96, 1.23, 1.1, -1.25, 0.012).box(0.05, 0.08, 7.96, 1.23, 3.54, -1.25, 0.012);
      const nr = b.far ? 0 : b.lo ? 14 : 24;
      b.use(S.paintMatte, 0xd2cfc5);
      for (let i = 0; i < nr; i++) b.box(0.02, 2.3, 0.05, 1.236, 2.32, 2.5 - (i * 7.5) / (nr - 1), 0);
      // portas de trás: folha, varões de trava com punho, dobradiças
      if (!b.far) {
        b.use(S.rubber, 0x1a1c1e).box(0.02, 2.4, 0.02, 0.01, 2.32, -5.205, 0);
        b.use([0.45, 0.8, 0.12, 0], 0xb6bbbf);
        for (const q of [0.3, 0.85]) b.bar([q, 1.15, -5.235], [q, 3.5, -5.235], 0.02, 6).box(0.3, 0.05, 0.03, q - 0.1, 1.75, -5.25, 0);
        for (const y of [1.4, 2.1, 2.8, 3.4]) b.box(0.12, 0.09, 0.03, 1.15, y, -5.225, 0);
        b.light(K.red, 0.34).box(0.12, 0.07, 0.03, 1.1, 3.6, -5.2, 0);
      }
    });
  } else if (leito === 'tanque') {
    b.use(S.steel, 0xb9bdbd).cyl(1.12, 7.5, 'z', 0, 2.28, -1.3, b.lo ? 60 : 36, 0.16);
    b.use(S.iron, 0x5a5f62);
    for (const z of [1.7, 0.2, -1.3, -2.8, -4.3]) b.cyl(1.135, 0.07, 'z', 0, 2.28, z, b.lo ? 60 : 36, 0.01);
    b.box(0.6, 0.05, 6.6, 0, 3.43, -1.3, 0.01);
    for (const z of [0.6, -1.3, -3.2]) b.cyl(0.24, 0.14, 'y', 0, 3.48, z, 14, 0.02);
    b.both(() => b.use(S.iron, 0x33373a).box(0.5, 0.34, 7.2, 0.62, 1.16, -1.3, 0.03));
  } else if (leito === 'grao') {
    b.use(S.wood, 0x6d5136).box(2.44, 0.12, 7.9, 0, 1.12, -1.25, 0.02);
    b.both(() => {
      b.use(S.paintMatte, col).box(0.05, 1.25, 7.9, 1.21, 1.78, -1.25, 0.01);
      b.use(S.wood, 0x4a3726);
      for (let i = 0; i < 9; i++) b.box(0.07, 1.3, 0.09, 1.25, 1.78, 2.5 - i * 0.93, 0.01);
    });
    b.use(S.paintMatte, col).box(2.44, 1.25, 0.05, 0, 1.78, 2.68, 0.01).box(2.44, 1.25, 0.05, 0, 1.78, -5.2, 0.01);
    // lona esticada por cima da carga
    b.use([0.92, 0, 0.05, 0.08], 0x55604f).surf((u, v) => [(u - 0.5) * 2.5, 2.4 + Math.sin(u * Math.PI) * 0.34 + Math.sin(v * 40) * 0.012, 2.72 - v * 7.96], b.lo ? 6 : 12, b.lo ? 6 : 24, { flip: true, two: 0.02 });
  } else {
    // prancha de guincho com quinas zebradas e guincho atrás da cabine
    b.use(S.iron, 0x4a5054).box(2.44, 0.14, 7.9, 0, 1.12, -1.25, 0.02);
    b.use(S.steel, 0x7c8285).box(2.2, 0.02, 7.7, 0, 1.2, -1.25, 0.004);
    b.both(() => { b.use(S.paint, 0xc89a28).box(0.08, 0.16, 7.9, 1.22, 1.2, -1.25, 0.01); b.bar([0.9, 1.2, 2.7], [0.9, 2.7, 2.7], 0.05, 6); });
    b.bar([-0.9, 2.7, 2.7], [0.9, 2.7, 2.7], 0.05, 6).use(S.iron, 0x33373a).cyl(0.2, 0.9, 'x', 0, 1.42, 2.4, 14, 0.02);
    b.light(0xffa21c, 0.6).box(1.3, 0.13, 0.26, 0, 3.0, 4.0, 0.04);
  }
  b.use(S.iron, 0x2a2c2e).box(2.36, 0.12, 0.1, 0, 0.62, -5.2, 0.02);
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.68, 5.41, 0.004).box(0.42, 0.13, 0.012, 0, 0.72, -5.26, 0.004);
  b.decal('plate', 0.4, 0.13, 0, 0.72, -5.268, Math.PI).decal('plate', 0.4, 0.13, 0, 0.68, 5.418);
  b.mud = null;
}
