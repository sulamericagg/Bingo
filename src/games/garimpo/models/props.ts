/* ============================================================
 *  GARIMPO — tralha das construções: cama, mesa, lampião, banco, caixote, pneu, vaso, lenha,
 *  bancada com morsa, armário de ferramentas, compressor. Desenham num Mb (chão em y).
 * ============================================================ */
import { rnd, tone } from '../../../3d/model/build';
import { S } from '../../../3d/model/mats';
import type { Mb } from '../../../3d/model/mb';
import { K } from '../../../3d/model/parts';

/* ------------------------------ mobília e tralha ------------------------------ */
export function bed(b: Mb, x: number, y: number, z: number, blanket: number): void {
  b.use(S.wood, 0x6f4a2e).box(0.95, 0.12, 1.9, x, y + 0.28, z, 0.01).box(0.95, 0.75, 0.05, x, y + 0.42, z - 0.95, 0.01).box(0.95, 0.4, 0.05, x, y + 0.24, z + 0.95, 0.01);
  b.use([0.96, 0, 0, 0], 0xe9e2d2).box(0.88, 0.16, 1.82, x, y + 0.42, z, 0.05).box(0.6, 0.11, 0.32, x, y + 0.54, z - 0.7, 0.05);
  b.use([0.96, 0, 0, 0], blanket).box(0.94, 0.19, 1.2, x, y + 0.43, z + 0.3, 0.04);
  b.fine(() => b.use([0.96, 0, 0, 0], tone(blanket, 1.5)).box(0.95, 0.192, 0.09, x, y + 0.431, z - 0.16, 0.03).box(0.95, 0.192, 0.05, x, y + 0.431, z + 0.55, 0.03));
}
export function table(b: Mb, x: number, y: number, z: number, w = 0.8, d = 0.6, h = 0.72, c = 0x8a6240): void {
  b.use(S.wood, c).box(w, 0.045, d, x, y + h, z, b.lo ? 0 : 0.008);
  for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.055, h, 0.055, x + sx * (w / 2 - 0.05), y + h / 2, z + sz * (d / 2 - 0.05), 0);
}
export function lantern(b: Mb, x: number, y: number, z: number): void {
  b.use([0.4, 0.4, 0.2, 0], 0xb23a26).cyl(0.06, 0.05, 'y', x, y + 0.025, z, b.lo ? 6 : 14, 0.006).cyl(0.045, 0.03, 'y', x, y + 0.2, z, b.lo ? 6 : 14, 0.006);
  b.light(0xffd27a, 0.95).ball(0.04, x, y + 0.11, z, b.lo ? 5 : 10);
  b.fine(() => b.use(S.iron, K.charD).tube([[x - 0.05, y + 0.2, z], [x - 0.04, y + 0.3, z], [x + 0.04, y + 0.3, z], [x + 0.05, y + 0.2, z]], 0.005, 5, 4));
}
/** luminária de parede (parede em z = 0) */
export function wallLamp(b: Mb, x: number, y: number, z: number): void {
  if (b.far) return;
  b.use(S.iron, K.charD).tube([[x, y, z], [x, y + 0.1, z + 0.05], [x, y + 0.08, z + 0.2]], 0.012, b.lo ? 3 : 6, b.lo ? 1 : 4);
  b.lathe([[0.02, 0.05], [0.04, 0.03], [0.12, -0.05], [0.115, -0.055], [0.03, 0.02]], 'y', x, y + 0.07, z + 0.2, b.lo ? 7 : 18);
  b.light(0xffe2a8, 0.95).ball(0.038, x, y + 0.03, z + 0.2, b.lo ? 5 : 10);
}
export function bench(b: Mb, x: number, y: number, z: number, w = 1.1, c = 0x8a6240): void {
  b.use(S.wood, c).box(w, 0.04, 0.28, x, y + 0.43, z, b.lo ? 0 : 0.01);
  for (const s of [1, -1]) b.box(0.05, 0.42, 0.24, x + s * (w / 2 - 0.12), y + 0.21, z, 0);
}
export function crate(b: Mb, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, c = 0xb08755): void {
  b.at(x, y, z, () => {
    if (b.lo) return void b.use(S.wood, c).box(w, h, d, 0, h / 2, 0, 0);
    b.use(S.wood, tone(c, 0.6)).box(w - 0.03, h - 0.02, d - 0.03, 0, h / 2 - 0.01, 0, 0);
    const n = Math.max(2, Math.round(h / 0.11));
    for (let i = 0; i < n; i++) {
      b.use([0.8, 0, 0.15, 0.05], tone(c, 0.85 + 0.25 * rnd(i + x * 9)));
      const yy = ((i + 0.5) / n) * h;
      for (const s of [1, -1]) b.box(w, h / n - 0.018, 0.014, 0, yy, (s * d) / 2, 0.003).box(0.014, h / n - 0.018, d, (s * w) / 2, yy, 0, 0.003);
    }
    b.use(S.wood, tone(c, 0.8));
    for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.035, h, 0.035, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02), 0);
  }, 0, ry, 0);
}
export function tyre(b: Mb, x: number, y: number, z: number, r = 0.36): void {
  b.use(S.rubber, K.rubber).lathe([[r * 0.58, -0.09], [r * 0.9, -0.1], [r, -0.06], [r, 0.06], [r * 0.9, 0.1], [r * 0.58, 0.09], [r * 0.55, 0], [r * 0.58, -0.09]], 'y', x, y + 0.1, z, b.lo ? 16 : 24);
}
/** vaso de lata com planta */
export function pot(b: Mb, x: number, y: number, z: number, c: number): void {
  if (b.far) return;
  b.use([0.6, 0.2, 0.3, 0.1], c).lathe([[0, 0], [0.09, 0], [0.12, 0.2], [0.105, 0.2], [0.1, 0.17], [0, 0.17]], 'y', x, y, z, b.lo ? 7 : 16);
  const n = b.lo ? 5 : 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rnd(i);
    const l = 0.16 + 0.1 * rnd(i + 3);
    b.use([0.75, 0, 0, 0], tone(0x4c8a3a, 0.8 + 0.4 * rnd(i + 8)));
    b.surf((u, v) => {
      const q = Math.sin(Math.min(1, v * 1.02) * Math.PI) * 0.045 * (u - 0.5) * 2;
      const r = v * l;
      return [x + Math.sin(a) * r + Math.cos(a) * q, y + 0.17 + Math.sin(v * 2) * (0.16 + 0.1 * rnd(i + 5)), z + Math.cos(a) * r - Math.sin(a) * q];
    }, 2, b.lo ? 2 : 5, { crease: 80, two: 0.002 });
  }
}
/** pilha de lenha: toras ao longo de z */
export function firewood(b: Mb, x: number, y: number, z: number, cols = 5, rows = 4): void {
  if (b.far) return void b.use(S.wood, 0x7b5a3c).box(cols * 0.14, rows * 0.12, 0.45, x, y + rows * 0.06, z, 0);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols - (r % 2); c++) {
      const k = r * 9 + c;
      const px = x + (c - (cols - 1 - (r % 2)) / 2) * 0.14;
      const rr = 0.062 + 0.01 * rnd(k);
      b.use([0.95, 0, 0.1, 0.05], tone(0x6a4a33, 0.8 + 0.4 * rnd(k))).cyl(rr, 0.44, 'z', px, y + 0.07 + r * 0.122, z + 0.03 * rnd(k + 2), b.lo ? 5 : 9, 0);
      b.use([0.9, 0, 0, 0], tone(0xc79a63, 0.85 + 0.25 * rnd(k + 5))).cyl(rr * 0.86, 0.452, 'z', px, y + 0.07 + r * 0.122, z + 0.03 * rnd(k + 2), b.lo ? 5 : 9, 0);
    }
}

/** bancada pesada com prateleira, morsa, caixa de ferramentas e latas de tinta */
export function workbench(b: Mb, x: number, y: number, z: number, w = 3): void {
  b.at(x, y, z, () => {
    b.use(S.wood, 0x8a6240).box(w, 0.07, 0.62, 0, 0.86, 0, b.lo ? 0 : 0.01).box(w - 0.2, 0.04, 0.5, 0, 0.25, 0, 0);
    for (const s of [-1, 0, 1]) b.box(0.09, 0.84, 0.5, s * (w / 2 - 0.1), 0.42, 0, 0);
    b.use([0.45, 0.5, 0.2, 0], 0x2d5f94).box(0.16, 0.14, 0.24, -w / 2 + 0.4, 0.97, 0.1, b.lo ? 0 : 0.01).box(0.2, 0.09, 0.05, -w / 2 + 0.4, 1.07, 0.22, 0).box(0.2, 0.09, 0.05, -w / 2 + 0.4, 1.07, 0.1, 0);
    b.use([0.45, 0.2, 0.2, 0], 0xc23a26).box(0.46, 0.2, 0.22, w * 0.23, 1.0, 0.05, b.lo ? 0 : 0.02);
    b.fine(() => b.use(S.steel, 0xb9bec2).tube([[w * 0.23 - 0.14, 1.1, 0.05], [w * 0.23 - 0.12, 1.17, 0.05], [w * 0.23 + 0.12, 1.17, 0.05], [w * 0.23 + 0.14, 1.1, 0.05]], 0.01, 6, 3));
    if (b.far) return;
    const n = Math.floor((w - 0.5) / 0.36);
    for (let i = 0; i < n; i++) b.use([0.4, 0.4, 0.15, 0], [0xd8a02a, 0xc0392b, 0x2f7fb0, 0xd9dcdc, 0x3e8e5a, 0xe07a2a, 0x7b5aa0][i % 7]).cyl(0.06, 0.15, 'y', -w / 2 + 0.35 + i * 0.36, 0.345, 0.06, 14, 0.005);
  });
}
/** armário de ferramentas com gavetas e rodinhas (frente +z) */
export function toolChest(b: Mb, x: number, y: number, z: number, ry = 0, c = 0xc0281e): void {
  b.at(x, y, z, () => {
    b.use([0.35, 0.2, 0.15, 0.05], c).box(0.8, 0.85, 0.48, 0, 0.55, 0, b.lo ? 0 : 0.015);
    b.use([0.35, 0.2, 0.12, 0], tone(c, 0.7)).box(0.82, 0.05, 0.5, 0, 0.99, 0, b.lo ? 0 : 0.01);
    if (b.far) return;
    for (let i = 0; i < 5; i++) {
      const h = i < 3 ? 0.11 : 0.2;
      const yy = 0.9 - (i < 3 ? i * 0.125 : 0.375 + (i - 3) * 0.215) - h / 2;
      b.use([0.33, 0.2, 0.14, 0], tone(c, 1.1)).box(0.72, h, 0.02, 0, yy, 0.245, b.lo ? 0 : 0.006);
      b.use(S.steel, 0xc3c8cc).box(0.6, 0.016, 0.02, 0, yy + h / 2 - 0.022, 0.262, 0);
    }
    b.use(S.rubber, K.black);
    for (const sx of [1, -1]) for (const sz of [1, -1]) b.cyl(0.055, 0.04, 'x', sx * 0.32, 0.055, sz * 0.16, 14, 0.006);
  }, 0, ry, 0);
}
/** compressor de ar deitado, com motor e rodas */
export function compressor(b: Mb, x: number, y: number, z: number, ry = 0): void {
  b.at(x, y, z, () => {
    b.use([0.35, 0.2, 0.2, 0.08], 0xd8861c).lathe([[0, -0.55], [0.12, -0.54], [0.2, -0.47], [0.22, -0.4], [0.22, 0.4], [0.2, 0.47], [0.12, 0.54], [0, 0.55]], 'x', 0, 0.42, 0, b.lo ? 12 : 26);
    b.use([0.5, 0.5, 0.2, 0], 0x3d4246).box(0.3, 0.26, 0.24, -0.18, 0.76, 0, b.lo ? 0 : 0.03).cyl(0.16, 0.05, 'z', 0.16, 0.78, 0.13, 20, 0.008);
    b.use(S.iron, 0x3d4246).box(0.05, 0.22, 0.3, -0.4, 0.11, 0, 0);
    b.use(S.rubber, K.rubber).cyl(0.13, 0.06, 'z', 0.38, 0.13, 0.22, 18, 0.015).cyl(0.13, 0.06, 'z', 0.38, 0.13, -0.22, 18, 0.015);
    b.fine(() => b.use(S.steel, 0xb9bec2).tube([[0.5, 0.5, 0], [0.72, 0.62, 0], [0.72, 0.8, 0], [0.55, 0.86, 0]], 0.014, 7, 4).cyl(0.04, 0.02, 'x', 0.45, 0.68, 0, 14, 0.004));
  }, 0, ry, 0);
}
/** botijão/cilindro de gás em pé */
export function gas(b: Mb, x: number, y: number, z: number, c: number, h = 1.2, r = 0.11): void {
  b.use([0.4, 0.2, 0.2, 0.06], c).lathe([[0, 0], [r, 0], [r, h - r * 1.5], [r * 0.7, h - r * 0.4], [r * 0.3, h], [0, h]], 'y', x, y, z, b.lo ? 10 : 20);
  if (!b.far) b.use(S.steel, 0xc9b06a).cyl(r * 0.28, 0.09, 'y', x, y + h + 0.04, z, 8, 0.003).cyl(r * 0.4, 0.02, 'z', x, y + h + 0.06, z + 0.03, 10, 0);
}
