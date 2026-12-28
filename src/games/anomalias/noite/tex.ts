/* ============================================================
 *  NOITE — texturas: um único "livro" (texture array) com todos os materiais do lugar, para cada sala
 *  sair em UMA chamada de desenho. Página = cor + rugosidade; relevo = normal xy + sombra + metal.
 *  Parede, azulejo, madeira, tecido… vêm do módulo comum (src/3d/gfx/pbr); linóleo, forro e pele são daqui.
 * ============================================================ */
import * as THREE from 'three';
import { pbrTextures, type PbrKind } from '../../../3d/gfx/pbr';

/** páginas do livro e o tamanho de cada desenho (m) */
export const LAY = { parede: 0, azulejo: 1, lino: 2, madeira: 3, metal: 4, tecido: 5, cimento: 6, forro: 7, ferrugem: 8, liso: 9, tabua: 10, pele: 11, tijolo: 12, papel: 13 } as const;
export type Lay = keyof typeof LAY;
export const SIZE: number[] = [1.6, 1.2, 1.2, 1.1, 0.8, 0.5, 2, 1.2, 1, 0.9, 1.6, 0.32, 1.7, 1.06];
const PBR: Partial<Record<Lay, PbrKind>> = { parede: 'paint', azulejo: 'tile', madeira: 'wood', metal: 'metal', tecido: 'fabric', cimento: 'concrete', ferrugem: 'rust', tabua: 'planks', tijolo: 'brick' };
const N = 256;

function lattice(per: number, seed: number): (u: number, v: number) => number {
  const g = new Float32Array(per * per);
  let s = seed * 7919 + 13;
  for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  return (u, v) => {
    const x = u * per,
      y = v * per;
    const xi = Math.floor(x),
      yi = Math.floor(y);
    let fx = x - xi,
      fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const m = (a: number) => ((a % per) + per) % per;
    const a = g[m(yi) * per + m(xi)],
      b = g[m(yi) * per + m(xi + 1)],
      c = g[m(yi + 1) * per + m(xi)],
      d = g[m(yi + 1) * per + m(xi + 1)];
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  };
}
const L4 = lattice(4, 1),
  L9 = lattice(9, 2),
  L23 = lattice(23, 3),
  L64 = lattice(64, 4),
  L128 = lattice(128, 5);
const fbm = (u: number, v: number) => L4(u, v) * 0.45 + L9(u, v) * 0.28 + L23(u, v) * 0.17 + L64(u, v) * 0.1;
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** [cor r,g,b (sRGB 0..1), altura, rugosidade] */
type Px = [number, number, number, number, number];
const OWN: Partial<Record<Lay, (u: number, v: number) => Px>> = {
  // piso vinílico 30 cm em dois tons, com manchinhas, riscos e junta
  lino(u, v) {
    const n = 4;
    const cx = Math.floor(u * n),
      cy = Math.floor(v * n);
    const fx = u * n - cx,
      fy = v * n - cy;
    const e = Math.min(fx, 1 - fx, fy, 1 - fy);
    const j = ss(0.006, 0.02, e);
    const dark = (cx + cy) % 2 === 1;
    const sp = L128(u, v) * 0.6 + L64(u * 1 + 0.3, v) * 0.4;
    const fl = ss(0.62, 0.72, sp) * 0.09 - ss(0.38, 0.28, sp) * 0.08;
    const w = fbm(u + 0.2, v);
    const scr = ss(0.965, 1, Math.sin((u * 3 + v * 11 + L4(u, v) * 1.3) * 6.283) * 0.5 + 0.5) * ss(0.45, 0.7, L9(u, v));
    const k = (0.86 + w * 0.26 + fl + (((cx * 7 + cy * 13) % 5) - 2) * 0.012) * (0.35 + 0.65 * j) + scr * 0.05;
    const b = dark ? [0.36, 0.47, 0.46] : [0.74, 0.74, 0.68];
    return [b[0] * k, b[1] * k, b[2] * k, j * 0.55 + sp * 0.03 - scr * 0.05, 0.2 + w * 0.22 + scr * 0.3 + (1 - j) * 0.4];
  },
  // forro de placa mineral 60 cm: furinhos, trilho e mancha de infiltração
  forro(u, v) {
    const n = 2;
    const fx = u * n - Math.floor(u * n),
      fy = v * n - Math.floor(v * n);
    const e = Math.min(fx, 1 - fx, fy, 1 - fy);
    const rail = 1 - ss(0.02, 0.028, e);
    const gap = ss(0.028, 0.034, e) * (1 - ss(0.036, 0.05, e));
    const p = ss(0.7, 0.8, L64(u, v)) * 0.6 + ss(0.72, 0.82, L128(u, v)) * 0.7;
    const st = ss(0.56, 0.72, fbm(u, v));
    const k = rail ? 0.9 : (0.86 - p * 0.22) * (1 - gap * 0.55);
    return [k, k * (1 - st * 0.13), k * (0.96 - st * 0.32), rail ? 0.9 : 0.6 - p * 0.3 - gap * 0.4, rail ? 0.45 : 0.95];
  },
  liso(u, v) {
    const k = 0.93 + (L64(u, v) - 0.5) * 0.05 + (L9(u, v) - 0.5) * 0.08;
    return [k, k, k, L128(u, v) * 0.06, 0.5 + (L23(u, v) - 0.5) * 0.2];
  },
  // pele de criatura: casca seca, fibras compridas e rachas finas (nada de ferida)
  pele(u, v) {
    const w = L9(u, v) * 0.12;
    const f = L23(u * 1 + w, v) * 0.4 + L128(u + w * 0.5, v * 0.25) * 0.6;
    const r = Math.abs(Math.sin((u * 9 + L9(u, v) * 1.8 + L4(u, v) * 1.2) * 6.283));
    const c = ss(0.0, 0.22, r);
    const k = (0.62 + f * 0.5) * (0.55 + 0.45 * c);
    return [k, k, k, f * 0.5 + c * 0.55, 0.62 + f * 0.25];
  },
  // papel de parede: listra larga e raminho, com emenda e bolha
  papel(u, v) {
    const st = Math.floor(u * 8) % 2;
    const px = (u * 8 - Math.floor(u * 8) - 0.5) * 2,
      py = ((v * 4 + (Math.floor(u * 4) % 2) * 0.5) % 1) * 2 - 1;
    const lf = Math.min(Math.hypot(px * 1.3, py * 1.1) - 0.3, Math.abs(Math.hypot(px + 0.25, py - 0.35) - 0.26) - 0.05, Math.abs(Math.hypot(px - 0.25, py + 0.35) - 0.26) - 0.05);
    const m = st ? 0 : ss(0.05, -0.03, lf);
    const w = fbm(u, v);
    const k = 0.76 + w * 0.3 + st * 0.08 - m * 0.3;
    return [k, k * 0.98, k * 0.9, w * 0.2 + m * 0.12, 0.8 - m * 0.2];
  },
};

let book: { col: THREE.DataArrayTexture; nor: THREE.DataArrayTexture; noise: THREE.DataTexture } | null = null;
export function textures(): NonNullable<typeof book> {
  if (book) return book;
  const keys = Object.keys(LAY) as Lay[];
  const D = keys.length;
  const A = new Uint8Array(N * N * 4 * D);
  const B = new Uint8Array(N * N * 4 * D);
  const H = new Float32Array(N * N);
  keys.forEach((k) => {
    const o = LAY[k] * N * N * 4;
    const kind = PBR[k];
    if (kind) {
      const p = pbrTextures(kind, N, 2);
      const c = p.map.image.data as Uint8Array,
        n = p.normalMap.image.data as Uint8Array,
        r = p.ormMap.image.data as Uint8Array;
      for (let i = 0; i < N * N * 4; i += 4) {
        A[o + i] = c[i];
        A[o + i + 1] = c[i + 1];
        A[o + i + 2] = c[i + 2];
        A[o + i + 3] = r[i + 1];
        B[o + i] = n[i];
        B[o + i + 1] = n[i + 1];
        B[o + i + 2] = r[i];
        B[o + i + 3] = r[i + 2];
      }
      return;
    }
    const g = OWN[k]!;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const p = g((x + 0.5) / N, (y + 0.5) / N);
        const i = (y * N + x) * 4 + o;
        for (let q = 0; q < 3; q++) A[i + q] = Math.max(0, Math.min(255, p[q] * 255));
        A[i + 3] = Math.max(0, Math.min(255, p[4] * 255));
        H[y * N + x] = p[3];
      }
    const w = (i: number) => (i + N) % N;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const dx = (H[y * N + w(x + 1)] - H[y * N + w(x - 1)]) * 3.2,
          dy = (H[w(y + 1) * N + x] - H[w(y - 1) * N + x]) * 3.2;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * N + x) * 4 + o;
        B[i] = (-dx / l) * 127 + 128;
        B[i + 1] = (-dy / l) * 127 + 128;
        B[i + 2] = 255 * Math.min(1, 0.55 + H[y * N + x] * 0.7);
        B[i + 3] = 0;
      }
  });
  const arr = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataArrayTexture(d, N, N, D);
    t.format = THREE.RGBAFormat;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  // ruído do mundo (sujeira, poça, manchas): R grande · G médio · B fino · A riscos
  const nz = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N;
      const i = (y * N + x) * 4;
      nz[i] = fbm(u, v) * 255;
      nz[i + 1] = (L23(u, v) * 0.6 + L64(u, v) * 0.4) * 255;
      nz[i + 2] = L128(u, v) * 255;
      nz[i + 3] = (L64(u, v * 0.0625 * 0 + Math.floor(v * 4) / 64) * 0.5 + fbm(v, u) * 0.5) * 255;
    }
  const noise = new THREE.DataTexture(nz, N, N, THREE.RGBAFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  book = { col: arr(A, true), nor: arr(B, false), noise };
  return book;
}
export function disposeTextures(): void {
  if (!book) return;
  book.col.dispose();
  book.nor.dispose();
  book.noise.dispose();
  book = null;
}
