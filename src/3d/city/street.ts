/* ============================================================
 *  CIDADE — mobiliário de rua que faltava no kit: semáforo com braço, orelhão... (modelos de src/3d/break).
 * ============================================================ */
import { model, S, type Model } from '../break/mat';
import type { Surf } from '../model/mats';
import type { Mb } from '../model/mb';

const FER: Surf = [0.45, 0.3, 0.2, 0.06];
const foco = (b: Mb, x: number, y: number, z: number, on: number): void => {
  b.use(S.plastic, 0x17191b).box(0.34, 0.98, 0.2, x, y, z, 0.04);
  b.use(S.plastic, 0x0f1011).box(0.52, 1.18, 0.02, x, y, z - 0.09, 0.01);
  const C = [0xd8342a, 0xe8a52a, 0x2fae5c];
  for (let i = 0; i < 3; i++) {
    const yy = y + 0.31 - i * 0.31;
    if (i === on) b.light(C[i], 0.95).ball(0.115, x, yy, z + 0.1, 14, 1, 1, 0.25);
    else b.use([0.3, 0, 0, 0], [0x3f1512, 0x40300f, 0x0f3520][i]).ball(0.115, x, yy, z + 0.1, 14, 1, 1, 0.25);
    b.fine(() => b.use(S.plastic, 0x17191b).surf((u, v) => {
      const a = Math.PI * (0.02 + 0.96 * u);
      return [x + Math.cos(a) * 0.135, yy + Math.sin(a) * 0.135, z + 0.1 + v * (0.05 + 0.13 * Math.sin(a))];
    }, 12, 1, { two: 0.006 }));
  }
};
/** semáforo: poste na esquina, braço sobre a rua (para +x), foco virado para +z e foco de pedestre */
export const semaforoM = (on: 0 | 2, braco = 3.4): Model =>
  model(`semaf${on}-${braco}`, (b) => {
    b.use(FER, 0x3c4348).lathe([[0, 0], [0.17, 0], [0.17, 0.04], [0.11, 0.08], [0.1, 0.9], [0.075, 1.0], [0.06, 5.3], [0, 5.32]], 'y', 0, 0, 0, 14);
    b.tube([[0, 4.75, 0], [0.5, 5.1, 0], [1.2, 5.2, 0], [braco, 5.25, 0]], 0.045, 8, b.lo ? 1 : 3);
    foco(b, braco - 0.35, 4.72, 0.02, on);
    foco(b, 0.0, 2.95, 0.12, on);
    // pedestre
    b.use(S.plastic, 0x17191b).box(0.14, 0.62, 0.3, 0.2, 2.4, 0, 0.03);
    b.light(on === 0 ? 0x2fae5c : 0x24110f, on === 0 ? 0.9 : 0).ball(0.1, 0.275, 2.26, 0, 10, 0.25, 1, 1);
    b.light(on === 0 ? 0x24110f : 0xd8342a, on === 0 ? 0 : 0.9).ball(0.1, 0.275, 2.54, 0, 10, 0.25, 1, 1);
    b.fine(() => b.use([0.5, 0, 0.1, 0.05], 0xd9a62e).box(0.12, 0.2, 0.08, 0, 1.15, 0.1, 0.02));
  });
/** barreira de concreto de obra, com faixas */
export const barreiraM = (): Model =>
  model('barreira', (b) => {
    b.mud = { y0: 0, y1: 0.5, k: 0.5 };
    b.use(S.concrete, 0xb9b4a8).plate([[-0.3, 0], [0.3, 0], [0.28, 0.12], [0.12, 0.34], [0.08, 0.9], [-0.08, 0.9], [-0.12, 0.34], [-0.28, 0.12]], 1.96, 0, 0, 0, b.lo ? 0 : 0.02);
    b.mud = null;
    if (!b.far) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.use([0.6, 0, 0.25, 0.1], i % 2 ? 0xf1ece0 : 0xc8402c).box(0.3, 0.2, 0.006, -0.72 + i * 0.36, 0.7, s * 0.098, 0, s * -0.06);
  });
/** cavalete com luz de aviso */
export const cavaleteM = (): Model =>
  model('cavalete', (b) => {
    for (const s of [-1, 1]) b.use(S.wood, 0xb98a52).bar([s * 0.8, 0, 0.3], [s * 0.8, 1.05, 0], 0.03, 4).bar([s * 0.8, 0, -0.3], [s * 0.8, 1.05, 0], 0.03, 4);
    for (const y of [0.95, 0.6]) for (let i = 0; i < 6; i++) b.use([0.5, 0, 0.2, 0.08], i % 2 ? 0xf1ece0 : 0xc8402c).box(0.3, 0.2, 0.03, -0.75 + i * 0.3, y, 0.04, 0);
    b.light(0xf0a02a, 0.9).cyl(0.07, 0.1, 'y', 0.6, 1.14, 0, 10, 0.01);
    b.use(S.plastic, 0x17191b).box(0.16, 0.05, 0.1, 0.6, 1.07, 0, 0);
  });
/** chafariz da praça: tanque de pedra, taça e esguicho */
export const chafarizM = (): Model =>
  model('chafariz', (b) => {
    const P: Surf = [0.86, 0, 0.08, 0.1];
    b.use(P, 0xc9c1b0).lathe([[2.15, 0], [2.15, 0.12], [2.05, 0.16], [2.0, 0.42], [2.12, 0.46], [2.12, 0.56], [1.78, 0.56], [1.78, 0.46], [1.7, 0.42], [1.7, 0.1], [0, 0.1]], 'y', 0, 0, 0, 40);
    b.lathe([[0.42, 0.1], [0.42, 0.3], [0.24, 0.42], [0.17, 0.8], [0.22, 1.06], [0.3, 1.1], [0.95, 1.36], [1.0, 1.42], [0.96, 1.45], [0.4, 1.28], [0, 1.26]], 'y', 0, 0, 0, 30);
    b.lathe([[0.13, 1.26], [0.09, 1.6], [0.14, 1.76], [0.4, 1.9], [0.42, 1.95], [0.1, 1.9], [0.07, 2.05], [0, 2.1]], 'y', 0, 0, 0, 20);
    b.use([0.07, 0.15, 0, 0], 0x4f8f9c).cyl(1.72, 0.02, 'y', 0, 0.4, 0, 36, 0);
    b.cyl(0.9, 0.02, 'y', 0, 1.39, 0, 26, 0);
    if (b.far) return;
    b.glass(0xe6f4f8, 0.34);
    const n = b.lo ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      b.tube(Array.from({ length: 6 }, (_, k) => [Math.cos(a) * (0.95 + k * 0.09), 1.42 + 0.06 * k - 0.052 * k * k, Math.sin(a) * (0.95 + k * 0.09)] as [number, number, number]), 0.014, 5, 1);
      if (i % 2) b.tube(Array.from({ length: 6 }, (_, k) => [Math.cos(a) * (0.05 + k * 0.075), 2.1 + 0.2 * k - 0.055 * k * k, Math.sin(a) * (0.05 + k * 0.075)] as [number, number, number]), 0.012, 5, 1);
    }
  });
/** canteiro: mureta de pedra (a terra e a grama são do mapa) */
export const canteiroM = (w: number, d: number): Model =>
  model(`canteiro${w}-${d}`, (b) => {
    b.use([0.86, 0, 0.1, 0.12], 0xb9b1a2);
    const t = 0.22;
    for (const s of [-1, 1]) b.box(w, 0.42, t, 0, 0.21, s * (d / 2 - t / 2), b.lo ? 0 : 0.03).box(t, 0.42, d - t * 2, s * (w / 2 - t / 2), 0.21, 0, b.lo ? 0 : 0.03);
    b.use(S.soil, 0x4d3a28).box(w - t * 2, 0.3, d - t * 2, 0, 0.19, 0, 0);
  });
/** banca de jornal */
export const bancaM = (): Model =>
  model('banca', (b) => {
    const V: Surf = [0.45, 0.1, 0.15, 0.08];
    b.use(V, 0x2d5f4a).box(2.6, 0.7, 1.7, 0, 0.35, 0, 0.03).box(2.6, 1.75, 0.06, 0, 1.5, -0.82, 0.01);
    for (const s of [-1, 1]) b.box(0.06, 1.75, 1.7, s * 1.27, 1.5, 0, 0.01);
    b.box(2.9, 0.14, 2.3, 0, 2.45, 0.1, 0.04);
    b.use(V, 0xe6dfce).box(2.94, 0.2, 0.04, 0, 2.45, 1.26, 0.01);
    if (b.far) return;
    // revistas em fileiras
    const n = b.lo ? 8 : 14;
    for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
      const h = Math.abs(Math.sin(i * 12.9 + r * 7.7) * 43758.5) % 1;
      b.use([0.5, 0, 0, 0], [0xc8402c, 0xe3b04b, 0x3f74ac, 0xefe8d8, 0x5a8a4a, 0x9a4a86][Math.floor(h * 6)]).box(2.3 / n - 0.02, 0.32, 0.02, -1.15 + (2.3 * (i + 0.5)) / n, 0.95 + r * 0.42, -0.7 + (2 - r) * 0.14, 0, -0.18);
    }
    b.use(S.wood, 0x8a6240).box(2.5, 0.05, 0.7, 0, 0.74, 0.5, 0);
    for (let i = 0; i < 6; i++) b.use([0.6, 0, 0, 0], [0xefe8d8, 0xd8d0c0][i % 2]).box(0.32, 0.1 + 0.03 * i, 0.42, -1 + i * 0.4, 0.82, 0.5, 0);
    b.light(0xffe2b0, 0.8).box(1.8, 0.03, 0.08, 0, 2.36, 0.4, 0);
  });
