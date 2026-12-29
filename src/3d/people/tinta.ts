/* ============================================================
 *  GENTE — TINTA NO LUGAR: pinta um desenho sabendo, em cada pixel, em que ponto do corpo ele cai (em metros, no repouso).
 *  Serve para o que não pode ter emenda: raiz do cabelo, sombra da sobrancelha, faixa refletiva, costura, meia, sujeira.
 * ============================================================ */
import type { Part } from './shape';

export type V3 = [number, number, number];
export type Ctx = CanvasRenderingContext2D;
/** tela que também existe fora da página (worker) */
export function canvas(w: number, h: number, read = false): [HTMLCanvasElement, Ctx] {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  let c: HTMLCanvasElement;
  if (typeof document === 'undefined') c = new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement;
  else { c = document.createElement('canvas'); c.width = w; c.height = h; }
  return [c, c.getContext('2d', { willReadFrequently: read }) as Ctx];
}
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
/** degrau macio de a até b */
export const st = (a: number, b: number, v: number): number => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};
/** mancha sem desenho repetido, de -1 a 1 (`f` por metro) */
export function cloud(px: number, py: number, pz: number, f: number): number {
  const x = px * f, y = py * f, z = pz * f, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const s = (v: number): number => v * v * (3 - 2 * v), a = s(x - X), b = s(y - Y), c = s(z - Z);
  let o = 0;
  for (let i = 0; i < 8; i++) o += hash(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2)) * (i & 1 ? a : 1 - a) * (i & 2 ? b : 1 - b) * (i & 4 ? c : 1 - c);
  return o;
}
export const sorte = (s: number): (() => number) => { s = (Math.abs(Math.floor(s)) % 2147483645) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** o que fazer num pixel: `p` ponto, `n` normal, `c` cor e transparência (0..255) para mudar no lugar */
export type Ink = (p: V3, n: V3, c: [number, number, number, number]) => void;
export function ink(part: Part, cv: HTMLCanvasElement, f: Ink): void {
  const w = cv.width, h = cv.height, x = cv.getContext('2d') as Ctx;
  const im = x.getImageData(0, 0, w, h), d = im.data, done = new Uint8Array(w * h);
  const { pos, nor, uv } = part, I = part.ix[0];
  const P: V3 = [0, 0, 0], N: V3 = [0, 0, 0], C: [number, number, number, number] = [0, 0, 0, 0];
  // primeiro o miolo de cada triângulo; depois a folga em volta, só onde ninguém pintou
  for (const pass of [0, 1]) for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], e = I[t + 2];
    const ax = uv[a * 2] * w, ay = uv[a * 2 + 1] * h, bx = uv[b * 2] * w, by = uv[b * 2 + 1] * h, ex = uv[e * 2] * w, ey = uv[e * 2 + 1] * h;
    const det = (bx - ax) * (ey - ay) - (ex - ax) * (by - ay);
    if (Math.abs(det) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, ex) - 1.5)), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, ex) + 1.5));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, ey) - 1.5)), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, ey) + 1.5));
    const pad = (1.5 * Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(ex - ax, ey - ay), Math.hypot(ex - bx, ey - by))) / Math.abs(det);
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const o = yy * w + xx;
      if (done[o]) continue;
      const u = ((xx + 0.5 - ax) * (ey - ay) - (ex - ax) * (yy + 0.5 - ay)) / det, v = ((bx - ax) * (yy + 0.5 - ay) - (xx + 0.5 - ax) * (by - ay)) / det, r = 1 - u - v;
      if (pass ? Math.min(u, v, r) < -pad : u < 0 || v < 0 || r < 0) continue;
      done[o] = 1;
      for (let k = 0; k < 3; k++) {
        P[k] = pos[a * 3 + k] * r + pos[b * 3 + k] * u + pos[e * 3 + k] * v;
        N[k] = nor[a * 3 + k] * r + nor[b * 3 + k] * u + nor[e * 3 + k] * v;
      }
      const i = o * 4;
      C[0] = d[i]; C[1] = d[i + 1]; C[2] = d[i + 2]; C[3] = d[i + 3];
      f(P, N, C);
      d[i] = C[0]; d[i + 1] = C[1]; d[i + 2] = C[2]; d[i + 3] = C[3];
    }
  }
  x.putImageData(im, 0, 0);
}
