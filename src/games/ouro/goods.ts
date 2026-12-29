/* OURO TRUCK — cargas de palete em cima da prancha: sacos, geladeiras, sofás, frutas, leite, brinquedos e remédios.
 * Piso da prancha em y = 0, frente em +z; cabem 2,5 m de largura e uns 10 m de comprimento. */
import { S, type Surf } from '../../3d/model/mats';
import type { Mb } from '../../3d/model/mb';

const SOFT: Surf = [0.85, 0, 0, 0];
const WOOD = 0xc08a4e;
/** cinta por cima, de borda a borda */
export function belt(b: Mb, z: number, hw: number, h: number): void {
  b.use(S.plastic, 0x2f6fbf).box(hw * 2 + 0.02, 0.012, 0.06, 0, h + 0.007, z, 0).box(0.012, h, 0.06, hw + 0.006, h / 2, z, 0).box(0.012, h, 0.06, -hw - 0.006, h / 2, z, 0);
  b.use(S.steel, 0xb4b9bd).box(0.03, 0.16, 0.08, hw + 0.02, h * 0.4, z, 0.008);
}
function pallet(b: Mb, x: number, z: number, w = 1.16, d = 1.4): void {
  if (b.far) return void b.use(S.wood, WOOD).box(w, 0.14, d, x, 0.07, z, 0);
  for (let i = 0; i < 5; i++) b.use(S.wood, i % 2 ? WOOD : 0xb27c42).box(w, 0.03, d / 5 - 0.04, x, 0.125, z - d / 2 + (d / 5) * (i + 0.5), 0);
  for (const q of [-1, 0, 1]) b.use(S.wood, 0x9a6a36).box(0.11, 0.11, d, x + q * (w / 2 - 0.06), 0.055, z, 0);
}
/** 2 × 6 paletes; `fn(i)` desenha por cima, com o topo do palete em y = 0,14 */
function grid(b: Mb, h: number, fn: (x: number, z: number, i: number) => void): void {
  for (let i = 0; i < 12; i++) {
    const x = i % 2 ? 0.62 : -0.62;
    const z = -4.05 + Math.floor(i / 2) * 1.62;
    pallet(b, x, z);
    fn(x, z, i);
  }
  for (let i = 0; i < 6; i++) belt(b, -4.05 + i * 1.62, 1.21, h);
}
export function feed(b: Mb): void {
  const H = 0.24;
  grid(b, 0.14 + H * 6, (x, z, i) => {
    const c = [0xb0743a, 0xd9a441, 0xa5632e][Math.floor(i / 2) % 3];
    if (b.far) return void b.use(SOFT, c).box(1.14, H * 6, 1.36, x, 0.14 + H * 3, z, 0);
    for (let l = 0; l < 6; l++)
      for (let k = 0; k < 6; k++) {
        const id = i * 36 + l * 6 + k;
        const R = (n: number) => { const h = Math.sin(id * 12.9898 + n * 78.233) * 43758.5453; return h - Math.floor(h) - 0.5; };
        const turn = (l % 2 ? 0.05 : -0.05) + R(1) * 0.26;
        const tone = 1 + R(2) * 0.3;
        const px = x + (k % 2 ? 0.285 : -0.285);
        const pz = z - 0.45 + Math.floor(k / 2) * 0.45;
        const shade = [16, 8, 0].reduce((s, m) => s | (Math.max(0, Math.min(255, Math.round(((c >> m) & 255) * tone))) << m), 0);
        b.use(SOFT, shade);
        b.at(px + R(3) * 0.05, 0.14 + l * H, pz + R(4) * 0.05, () => {
          const q = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
          b.surf((u, v) => {
            const a = u * Math.PI * 2;
            const p = v * Math.PI;
            const r = Math.sin(p) ** 0.42;
            // amasso: um lado cedeu, o meio estufa e a boca costurada fica murcha
            const dent = 1 + R(5) * 0.16 * Math.cos(a + R(6) * 6) + 0.05 * Math.sin(a * 3 + R(7) * 6);
            const top = Math.max(0, -Math.cos(p));
            return [q(Math.cos(a), 0.5) * r * 0.295 * dent, 0.13 - Math.cos(p) * 0.13 + top * (R(8) * 0.05 * Math.cos(a) - 0.012), q(Math.sin(a), 0.5) * r * 0.235 * (2 - dent)];
          }, b.lo ? 8 : 14, b.lo ? 4 : 6, { crease: 70, flip: true });
          // nem todo saco caiu com o rótulo para cima; cada marca tem o seu
          if (l === 5 && R(9) > -0.12) {
            b.use(SOFT, [0xe9dcbc, 0xc9d8a4, 0xe6c79a][i % 3]).box(0.2, 0.008, 0.15, R(10) * 0.08, 0.256, R(11) * 0.05, 0, R(8) * 0.1, R(12) * 0.5);
            b.use(SOFT, [0x7a3b1d, 0x3f6b35, 0x9c2f22][i % 3]).box(0.12, 0.004, 0.05, R(10) * 0.08, 0.262, R(11) * 0.05, 0, R(8) * 0.1, R(12) * 0.5);
          }
        }, 0, turn);
      }
  });
}
export function fridges(b: Mb): void {
  for (let r = 0; r < 11; r++)
    for (let c = 0; c < 3; c++) {
      const z = -4.2 + r * 0.84;
      const x = (c - 1) * 0.8;
      const col = [0xeef1f3, 0xb6bfc7, 0xeef1f3, 0xc8402f, 0xb6bfc7][(r * 2 + c) % 5];
      const f = c === 0 ? -1 : 1;
      b.use(S.paint, col).box(0.72, 1.78, 0.7, x, 0.95, z, b.far ? 0 : 0.03);
      if (b.far) continue;
      b.use(S.wood, WOOD).box(0.74, 0.06, 0.72, x, 0.03, z, 0);
      // portas viradas para fora nas duas pontas da fila; na do meio, para trás
      const out = c === 1 ? (dx: number, y: number, w: number, h: number, m: () => void) => (m(), b.box(w, h, 0.02, x + dx, y, z - 0.355, 0)) : (dx: number, y: number, w: number, h: number, m: () => void) => (m(), b.box(0.02, h, w, x + f * 0.365, y, z + dx, 0));
      out(0, 1.28, 0.7, 0.014, () => b.use(S.plastic, 0x2a2e32));
      out(0.27, 0.95, 0.03, 0.42, () => b.use(S.chrome, 0xc9ced2));
      out(0.27, 1.5, 0.03, 0.24, () => b.use(S.chrome, 0xc9ced2));
      b.use(SOFT, 0xc79a62);
      for (const q of [-1, 1]) for (const w of [-1, 1]) b.box(0.07, 1.8, 0.07, x + q * 0.34, 0.95, z + w * 0.33, 0);
    }
  for (let i = 0; i < 5; i++) belt(b, -3.78 + i * 1.68, 1.2, 1.86);
}
export function sofas(b: Mb): void {
  const C = [0xd0573a, 0x3f7fb0, 0x5a9a58, 0xe0a83a, 0x8a5fb0];
  for (let r = 0; r < 8; r++)
    for (let l = 0; l < 2; l++) {
      const z = -4.1 + r * 1.16;
      const y = l * 0.98;
      const c = C[(r + l * 2) % 5];
      if (b.far) {
        b.use(SOFT, c).box(2.2, 0.9, 1.0, 0, y + 0.48, z, 0);
        continue;
      }
      b.use(S.wood, WOOD).box(2.3, 0.05, 1.06, 0, y + 0.025, z, 0);
      const k = b.lo ? 0.02 : 0.07;
      b.use(SOFT, c).box(2.16, 0.3, 0.96, 0, y + 0.24, z, k).box(2.16, 0.62, 0.24, 0, y + 0.6, z - 0.36, k);
      for (const s of [1, -1]) b.box(0.24, 0.56, 0.98, s * 1.0, y + 0.36, z, k);
      for (const s of [1, 0, -1]) b.box(0.56, 0.16, 0.66, s * 0.585, y + 0.45, z + 0.12, k * 0.8);
      b.fine(() => b.use(SOFT, 0xf6ecd4).box(0.4, 0.34, 0.13, r % 2 ? 0.6 : -0.6, y + 0.68, z - 0.16, 0.05));
    }
  for (let i = 0; i < 8; i += 2) belt(b, -4.1 + i * 1.16, 1.16, 1.98);
}
export function fruit(b: Mb): void {
  const C: [number, number][] = [[0xf07a1c, 0xe2572c], [0xc8261e, 0xd8432a], [0x7fbf3a, 0x9ad04a], [0xf4c92e, 0xe8b71e]];
  const H = 0.3;
  const N = 4;
  grid(b, 0.14 + H * N + 0.1, (x, z, i) => {
    const [a, c] = C[(Math.floor(i / 2) + (i % 2) * 2) % 4];
    if (b.far) return void b.use(S.wood, 0xd7a562).box(1.12, H * N, 1.32, x, 0.14 + (H * N) / 2, z, 0).use(SOFT, a).box(1.0, 0.06, 1.2, x, 0.15 + H * N, z, 0);
    for (let l = 0; l < N; l++)
      for (const [cx, cz] of [[-0.285, -0.335], [0.285, -0.335], [-0.285, 0.335], [0.285, 0.335]]) {
        const y = 0.14 + l * H;
        const px = x + cx;
        const pz = z + cz;
        b.use(SOFT, a).box(0.5, H * 0.7, 0.58, px, y + H * 0.42, pz, 0);
        for (const q of [0.07, 0.2]) b.use(S.wood, l % 2 ? 0xd7a562 : 0xc99552).box(0.56, 0.09, 0.02, px, y + q, pz + 0.32, 0).box(0.56, 0.09, 0.02, px, y + q, pz - 0.32, 0).box(0.02, 0.09, 0.64, px + 0.275, y + q, pz, 0).box(0.02, 0.09, 0.64, px - 0.275, y + q, pz, 0);
        if (l < N - 1) continue;
        const n = b.lo ? 6 : 20;
        for (let k = 0; k < n; k++) b.use([0.45, 0, 0, 0], k % 3 ? a : c).ball(b.lo ? 0.1 : 0.068, px - 0.19 + (k % 4) * 0.125, y + H * 0.82, pz - 0.24 + Math.floor(k / 4) * 0.12, b.lo ? 6 : 9);
      }
  });
}
export function milk(b: Mb): void {
  const n = b.far ? 0 : b.lo ? 8 : 16;
  if (!n) b.use(S.steel, 0xc3c9ce).box(2.3, 0.74, 9.2, 0, 0.45, 0, 0);
  for (let r = 0; r < 19 && n; r++)
    for (let c = 0; c < 5; c++) {
      const x = (c - 2) * 0.47;
      const z = -4.36 + r * 0.484;
      b.use(S.steel, (r + c) % 4 ? 0xcfd5d9 : 0xb7bec4).lathe([[0, 0.06], [0.2, 0.06], [0.215, 0.12], [0.215, 0.52], [0.12, 0.68], [0.12, 0.78], [0.16, 0.8], [0.16, 0.85], [0, 0.88]], 'y', x, 0, z, n);
      b.fine(() => b.use(S.steel, 0x9aa1a7).box(0.03, 0.12, 0.09, x + 0.2, 0.6, z, 0).box(0.03, 0.12, 0.09, x - 0.2, 0.6, z, 0));
      b.use(S.paint, 0x2f6fd0).lathe([[0.2165, 0.28], [0.2165, 0.36]], 'y', x, 0, z, n);
    }
  b.use(S.wood, WOOD);
  for (const s of [1, -1]) {
    for (const y of [0.2, 0.45]) b.box(0.05, 0.14, 9.5, s * 1.2, y, 0, 0).box(2.44, 0.14, 0.05, 0, y, s * 4.72, 0);
    for (let i = 0; i < 6; i++) b.box(0.07, 0.62, 0.1, s * 1.23, 0.31, -4.6 + i * 1.84, 0);
  }
}
export function toys(b: Mb): void {
  const C = [0xffb02e, 0x3fa7e0, 0xe2553f, 0x5fbf5a, 0xb06fd0, 0xff7fae];
  grid(b, 1.16, (x, z, i) => {
    const c = C[(i * 5 + (i >> 1)) % 6];
    b.use(SOFT, c).box(1.12, 1.0, 1.34, x, 0.65, z, b.far ? 0 : 0.02);
    if (b.far) return;
    b.use(SOFT, 0xffffff).box(0.16, 1.006, 1.35, x, 0.65, z, 0).box(1.13, 0.16, 1.35, x, 0.72, z, 0);
    const y = 1.16;
    if (i % 3 === 1) {
      const r = 0.34;
      b.use([0.35, 0, 0, 0], C[(i + 3) % 6]).ball(r, x, y + r - 0.02, z, b.lo ? 12 : 22);
      b.use([0.35, 0, 0, 0], 0xffffff).lathe([[r * 0.985, -0.06], [r * 1.012, 0], [r * 0.985, 0.06]], 'y', x, y + r - 0.02, z, b.lo ? 12 : 24);
      return;
    }
    // urso sentado, olhando para o lado de fora
    const F = i % 3 ? 0xc98a4a : 0xe6c79a;
    const s = x > 0 ? 1 : -1;
    const n = b.lo ? 8 : 14;
    const at = (r: number, f: number, h: number, w: number, k = n, m = [1, 1, 1]) => b.ball(r, x + s * f, y + h, z + w, k, m[0], m[1], m[2]);
    b.use(SOFT, F);
    at(0.27, 0, 0.27, 0, n, [0.9, 1.05, 1]);
    at(0.22, 0.02, 0.68, 0);
    for (const w of [-1, 1]) {
      at(0.08, 0, 0.86, w * 0.17, 8);
      at(0.1, 0.12, 0.38, w * 0.25, 8);
      at(0.12, 0.25, 0.12, w * 0.15, 8);
    }
    b.use(SOFT, 0xf3dcb4);
    at(0.1, 0.19, 0.64, 0, 8, [0.7, 0.8, 1]);
    b.use([0.2, 0, 0, 0], 0x17181a);
    at(0.03, 0.27, 0.67, 0, 6);
    for (const w of [-1, 1]) at(0.027, 0.2, 0.75, w * 0.085, 6);
    b.use(SOFT, 0xd23b3b).lathe([[0.15, -0.03], [0.18, 0], [0.15, 0.03]], 'y', x, y + 0.5, z, n);
  });
}
export function medicine(b: Mb): void {
  grid(b, 0.14 + 0.44 * 4, (x, z, i) => {
    if (b.far) return void b.use(SOFT, 0xf4f7f8).box(1.12, 1.76, 1.32, x, 1.02, z, 0);
    const s = x > 0 ? 1 : -1;
    for (let l = 0; l < 4; l++)
      for (const q of [-1, 0, 1]) {
        const y = 0.36 + l * 0.44;
        const pz = z + q * 0.44;
        b.use(SOFT, (l + q + i) % 3 ? 0xffffff : 0xe6f2ee).box(1.1, 0.425, 0.425, x, y, pz, 0.012);
        b.use(SOFT, 0x1fa86a).box(0.012, 0.09, 0.26, x + s * 0.553, y, pz, 0).box(0.012, 0.26, 0.09, x + s * 0.553, y, pz, 0);
        if (Math.floor(i / 2) === 0 && q === -1) b.box(0.26, 0.09, 0.012, x, y, pz - 0.216, 0).box(0.09, 0.26, 0.012, x, y, pz - 0.216, 0);
      }
  });
}
