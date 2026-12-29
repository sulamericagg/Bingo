/* ============================================================
 *  FAIXAS DA BEIRA — cada lado da pista troca de paisagem por semente: mata, milharal, girassol, pasto, campo.
 *  Lavoura = touceiras instanciadas perto da pista + um tapete ondulado de copa para o fundo (barato).
 * ============================================================ */
import * as THREE from 'three';
import { hash3 } from '../nature';
import type { Road } from './road';

export type Belt = 'mata' | 'milho' | 'girassol' | 'pasto' | 'campo' | 'arroz' | 'soja';
/** lavoura que tem planta e tapete */
export type Crop = 'milho' | 'girassol' | 'arroz' | 'soja';
export const CROPS: readonly Belt[] = ['milho', 'girassol', 'arroz', 'soja'];
const LEN = 430;
const MIX: Belt[] = ['mata', 'milho', 'pasto', 'mata', 'girassol', 'pasto', 'milho', 'campo'];
export function beltAt(seed: number, s: number, side: number): Belt {
  const c = Math.floor((s + (side > 0 ? 0 : LEN * 0.45)) / LEN);
  // nunca duas iguais seguidas: anda 1 a 3 casas na lista a cada trecho
  let k = (seed + (side > 0 ? 0 : 3)) % MIX.length;
  for (let i = 0; i <= c; i++) k = (k + 1 + Math.floor(hash3(i, side, seed & 0xffff) * 3)) % MIX.length;
  return MIX[k];
}
/** faixa da beira no lugar s: a do bioma, ou a da semente */
export const beltOf = (road: Road, s: number, side: number): Belt => (road.plan?.look ? road.plan.look.belt(s, side) : beltAt(road.seed, s, side));
export const CROP0 = 12.6;
export const CROP1 = 27;
export const FIELD = 74;
export const cropH = (b: Belt): number => (b === 'milho' ? 2.35 : b === 'arroz' ? 0.85 : b === 'soja' ? 0.8 : 1.45);

type V = [number, number, number];
class Leafy {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  tri(a: V, b: V, c: V, na: V, col: V, k: [number, number, number]): void {
    for (const [q, w] of [[a, k[0]], [b, k[1]], [c, k[2]]] as [V, number][]) {
      this.p.push(...q);
      this.n.push(...na);
      this.c.push(col[0] * w, col[1] * w, col[2] * w);
    }
  }
  /** folha em arco com dobra no meio */
  leaf(o: V, a: number, len: number, rise: number, w: number, col: V, seg = 4): void {
    const d: V = [Math.cos(a), 0, Math.sin(a)];
    const sd: V = [-d[2], 0, d[0]];
    const at = (t: number, e: number): V => {
      const y = o[1] + rise * Math.sin(t * 2.5) - len * 0.42 * t * t;
      const q = w * Math.sin(Math.min(1, t * 1.5 + 0.12) * Math.PI * 0.5) * (1 - t * t) * e;
      return [o[0] + d[0] * len * t * 0.85 + sd[0] * q, y + Math.abs(e) * w * 0.35 * (1 - t), o[2] + d[2] * len * t * 0.85 + sd[2] * q];
    };
    for (let i = 0; i < seg; i++) {
      const t = i / seg;
      const u = (i + 1) / seg;
      const k0 = 0.62 + t * 0.5;
      const k1 = 0.62 + u * 0.5;
      for (const e of [1, -1]) {
        const n: V = [sd[0] * -0.35 * e, 0.93, sd[2] * -0.35 * e];
        const m = e > 0 ? 1 : 0.86;
        this.tri(at(t, 0), at(u, 0), at(t, e), n, col, [k0 * 0.82, k1 * 0.82, k0 * m]);
        if (i < seg - 1) this.tri(at(u, 0), at(u, e), at(t, e), n, col, [k1 * 0.82, k1 * m, k0 * m]);
      }
    }
  }
  stem(o: V, h: number, r: number, col: V): void {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283;
      const b = ((i + 1) / 4) * 6.283;
      const n: V = [Math.cos(a + 0.78), 0.2, Math.sin(a + 0.78)];
      const A: V = [o[0] + Math.cos(a) * r, o[1], o[2] + Math.sin(a) * r];
      const B: V = [o[0] + Math.cos(b) * r, o[1], o[2] + Math.sin(b) * r];
      const C: V = [o[0] + Math.cos(a) * r * 0.5, o[1] + h, o[2] + Math.sin(a) * r * 0.5];
      const D: V = [o[0] + Math.cos(b) * r * 0.5, o[1] + h, o[2] + Math.sin(b) * r * 0.5];
      this.tri(A, C, B, n, col, [0.55, 1, 0.55]);
      this.tri(B, C, D, n, col, [0.55, 1, 1]);
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
/** touceira de 3 m ao longo da fileira (eixo z), duas fileiras */
export function cropGeo(kind: Crop, seed: number, lite: boolean): THREE.BufferGeometry {
  const m = new Leafy();
  let k = 0;
  const R = () => hash3(seed, k++, 77);
  const n = lite ? 5 : 8;
  if (kind === 'arroz' || kind === 'soja') {
    // arroz: tufo fino e apertado, espiga dourada na ponta; soja: moita baixa de folha larga
    const q = kind === 'arroz' ? (lite ? 9 : 16) : lite ? 6 : 10;
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < q; i++) {
        const o: V = [(row - 1) * 0.7 + (R() - 0.5) * 0.3, -0.05, ((i + 0.5) / q - 0.5) * 3 + (R() - 0.5) * 0.2];
        const a0 = R() * 6.28;
        if (kind === 'arroz') for (let j = 0; j < (lite ? 5 : 8); j++) m.leaf(o, a0 + j * 2.4, 0.3 + R() * 0.16, 0.86 + R() * 0.22, 0.028, j % 3 === 0 ? [0.62, 0.5, 0.17] : [0.36 + R() * 0.1, 0.42, 0.09], 3);
        else for (let j = 0; j < (lite ? 6 : 10); j++) m.leaf([o[0], 0.1 + (j % 4) * 0.13, o[2]], a0 + j * 2.4, 0.34 + R() * 0.1, 0.2, 0.13, [0.13 + R() * 0.06, 0.3 + R() * 0.06, 0.05], 2);
      }
    return m.build();
  }
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < n; i++) {
      const o: V = [(row - 0.5) * 1.05 + (R() - 0.5) * 0.12, -0.08, ((i + 0.5) / n - 0.5) * 3 + (R() - 0.5) * 0.16];
      const a0 = R() * 6.28;
      if (kind === 'milho') {
        const h = 1.95 + R() * 0.4;
        const g: V = [0.12 + R() * 0.07, 0.3 + R() * 0.07, 0.045];
        m.stem(o, h, 0.022, [0.2, 0.31, 0.09]);
        const L = lite ? 5 : 8;
        for (let j = 0; j < L; j++) m.leaf([o[0], 0.35 + (j / L) * (h - 0.6), o[2]], a0 + j * 2.75 + R() * 0.5, 0.78 - Math.abs(j / L - 0.45) * 0.4, 0.3, 0.05, j < 2 ? [0.36, 0.32, 0.12] : g, lite ? 3 : 4);
        // pendão e espiga
        for (let j = 0; j < 4; j++) m.leaf([o[0], h - 0.1, o[2]], a0 + j * 1.6, 0.2, 0.36, 0.014, [0.62, 0.5, 0.22], 2);
        if (R() < 0.7) m.leaf([o[0], h * 0.5, o[2]], a0 + 1, 0.12, 0.34, 0.04, [0.5, 0.52, 0.2], 3);
      } else {
        const h = 1.2 + R() * 0.25;
        m.stem(o, h, 0.02, [0.22, 0.33, 0.1]);
        for (let j = 0; j < (lite ? 4 : 6); j++) m.leaf([o[0], 0.25 + j * 0.14, o[2]], a0 + j * 2.4, 0.42, 0.12, 0.13, [0.13 + R() * 0.05, 0.3, 0.06], 3);
        // flor: miolo e coroa de pétalas, todas viradas para o mesmo lado (o sol)
        const c: V = [o[0] + 0.06, h + 0.04, o[2]];
        const N: V = [0.86, 0.5, 0.05];
        const U: V = [-0.5, 0.86, 0];
        const at = (r: number, a: number, f = 0): V => [c[0] + U[0] * Math.cos(a) * r + N[0] * f, c[1] + U[1] * Math.cos(a) * r + N[1] * f, c[2] + Math.sin(a) * r];
        const P = lite ? 9 : 14;
        for (let j = 0; j < P; j++) {
          const a = (j / P) * 6.283 + R() * 0.1;
          const w = 3.6 / P;
          m.tri(at(0.08, a - w * 0.5, 0.02), at(0.19 + R() * 0.03, a, 0.0), at(0.08, a + w * 0.5, 0.02), N, [0.95, 0.62, 0.03], [0.78, 1.12, 0.78]);
          m.tri(at(0, 0, 0.045), at(0.1, a, 0.03), at(0.1, a + 6.283 / P, 0.03), N, [0.17, 0.085, 0.03], [0.75, 1.2, 1.2]);
        }
      }
    }
  return m.build();
}
/** tapete da lavoura longe da pista, seguindo o relevo; `y(s, lat)` devolve null onde não pode */
export function carpet(road: Road, s0: number, s1: number, side: number, kind: Crop, y: (s: number, lat: number) => number | null, lite: boolean, k?: (s: number, lat: number) => number, de = CROP1): THREE.BufferGeometry | null {
  const nu = lite ? 10 : 18;
  const nv = lite ? 16 : 34;
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const O = [0, 0, 0, 0, 0];
  const low = kind === 'arroz' || kind === 'soja';
  const H = cropH(kind) - (low ? 0.18 : 0.35);
  let any = false;
  const good: boolean[] = [];
  for (let j = 0; j <= nv; j++) {
    const a = de - 1.6 + (j / nv) * (FIELD - de + 1.6);
    for (let i = 0; i <= nu; i++) {
      const s = s0 + (i / nu) * (s1 - s0);
      const lat = side * a;
      const h = y(s, lat);
      road.sample(s, O);
      const r = hash3(i + Math.round(s0), j, 9);
      const up = low ? H * (j % 2 ? 1 : 0.86) + (r - 0.5) * 0.12 : H * (j % 2 ? 1 : 0.72) + (r - 0.5) * 0.35;
      const q = k ? k(s, lat) : 1;
      const edge = i === 0 || i === nu || j === 0 || j === nv;
      P.push(O[0] + Math.cos(O[3]) * lat, (h ?? O[1] - 6) + (edge ? up * 0.86 : up) * (0.12 + 0.88 * q), O[2] - Math.sin(O[3]) * lat);
      good.push(h !== null && q > 0.04);
      const v = (j % 2 ? 1 : low ? 0.8 : 0.55) * (0.82 + r * 0.36);
      if (kind === 'arroz') C.push(0.42 * v, 0.41 * v, 0.1 * v);
      else if (kind === 'soja') C.push(0.13 * v, 0.27 * v, 0.045 * v);
      else if (kind === 'milho') {
        const p = r > 0.6 ? 1 : 0;
        C.push((0.15 + p * 0.16) * v, (0.27 + p * 0.06) * v, (0.05 + p * 0.03) * v);
      } else if (r > 0.42) C.push(0.8 * v, 0.52 * v, 0.03 * v);
      else C.push(0.16 * v, 0.27 * v, 0.05 * v);
    }
  }
  const W = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * W + i;
      if (!(good[a] && good[a + 1] && good[a + W] && good[a + W + 1])) continue;
      any = true;
      if (side > 0) I.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
      else I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  if (!any) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
