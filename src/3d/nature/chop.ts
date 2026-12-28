/* ============================================================
 *  NATUREZA — CORTE DE ÁRVORE de verdade, em cima da própria malha da árvore.
 *
 *    const c = new ChopTree(forest.geometryOf(id), { tint });   // no 1º golpe: troque a instância por esta malha
 *    mesh.geometry = c.geo;
 *    c.bite({ a, y, d });        // golpe: a = ângulo local, y = altura local, d = fundura 0..1 (acumula no ponto)
 *    const { stump, top, r } = c.split(y);                      // cai: toco e copa com a MESMA casca e a mesma madeira
 *    trunkLog(geo, y0, y1)       // tora tirada do tronco daquela espécie (deitada no eixo x, centrada)
 *    bendMat({...})              // material da árvore caída: o galho dobra e se espalha quando encosta no chão
 *    fallAngle(...)              // até onde ela deita neste terreno
 *
 *  O golpe não é decalque: o pedaço do tronco é refinado e os vértices são empurrados para dentro
 *  até os dois planos da cunha do machado; o que afundou vira madeira clara com fibra e fio de casca na beira.
 *  Só usa a malha: serve para qualquer jogo que tenha árvore do `natureTree`.
 * ============================================================ */
import * as THREE from 'three';
import { hash3 } from './noise';
import { natureWind, type WindOpts } from './wind';

/** números por vértice: posição 3, normal 3, cor 3, uv 2, vento 4 */
const S = 15;
const T3 = S * 3;
export interface Bite {
  /** ângulo do lado golpeado (local: atan2(x, z)) */
  a: number;
  /** altura local */
  y: number;
  /** fundura: 0 = nada, 1 = quase atravessa */
  d: number;
}
const WOOD = new THREE.Color('#f0d09c');
const WOOD2 = new THREE.Color('#d6a468');
const HEART = new THREE.Color('#b9793f');
const CAMB = new THREE.Color('#7a4a28');
const _c = new THREE.Color();
const _n = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* ------------------------------ sopa de triângulos ------------------------------ */
class Soup {
  a = new Float32Array(T3 * 256);
  n = 0;
  room(k: number): void {
    if ((this.n + k) * T3 <= this.a.length) return;
    const b = new Float32Array(Math.max(this.a.length * 2, (this.n + k) * T3));
    b.set(this.a.subarray(0, this.n * T3));
    this.a = b;
  }
  tri(A: ArrayLike<number>, B: ArrayLike<number>, C: ArrayLike<number>): void {
    this.room(1);
    const o = this.n++ * T3;
    for (let i = 0; i < S; i++) {
      this.a[o + i] = A[i];
      this.a[o + S + i] = B[i];
      this.a[o + S * 2 + i] = C[i];
    }
  }
  vert(t: number, k: number): Float32Array {
    const o = t * T3 + k * S;
    return this.a.subarray(o, o + S);
  }
}
const mixV = (A: ArrayLike<number>, B: ArrayLike<number>, t: number): Float32Array => {
  const r = new Float32Array(S);
  for (let i = 0; i < S; i++) r[i] = A[i] + (B[i] - A[i]) * t;
  return r;
};
/** até onde o tronco vai no lado `a` */
function reach(R: Ring, a: number): number {
  const nx = Math.sin(a);
  const nz = Math.cos(a);
  let m = 0;
  for (const p of R.pts) m = Math.max(m, (p[0] - R.x) * nx + (p[1] - R.z) * nz);
  return m || R.r;
}
/** corta pelo plano y = h: abaixo vai para lo, acima para hi */
function clip(src: Soup, h: number, lo: Soup, hi: Soup): void {
  for (let t = 0; t < src.n; t++) {
    const v = [src.vert(t, 0), src.vert(t, 1), src.vert(t, 2)];
    const s = v.map((p) => p[1] - h);
    if (s[0] <= 0 && s[1] <= 0 && s[2] <= 0) lo.tri(v[0], v[1], v[2]);
    else if (s[0] >= 0 && s[1] >= 0 && s[2] >= 0) hi.tri(v[0], v[1], v[2]);
    else {
      // cartão de folha não se corta: vai inteiro para o lado do meio dele
      if (v[0][14] < 0.5) {
        (s[0] + s[1] + s[2] > 0 ? hi : lo).tri(v[0], v[1], v[2]);
        continue;
      }
      const L: Float32Array[] = [];
      const H: Float32Array[] = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        (s[i] <= 0 ? L : H).push(v[i]);
        if (s[i] * s[j] < 0) {
          const m = mixV(v[i], v[j], s[i] / (s[i] - s[j]));
          m[1] = h;
          L.push(m);
          H.push(m);
        }
      }
      for (let i = 2; i < L.length; i++) lo.tri(L[0], L[i - 1], L[i]);
      for (let i = 2; i < H.length; i++) hi.tri(H[0], H[i - 1], H[i]);
    }
  }
}
/** divide toda aresta maior que e. A decisão é da aresta, então vizinhos dividem igual e não abre fresta */
function refine(src: Soup, e: number): Soup {
  let cur = src;
  for (let it = 0; it < 7; it++) {
    const out = new Soup();
    let any = false;
    for (let t = 0; t < cur.n; t++) {
      const v = [cur.vert(t, 0), cur.vert(t, 1), cur.vert(t, 2)];
      const L = [0, 1, 2].map((i) => Math.hypot(v[i][0] - v[(i + 1) % 3][0], v[i][1] - v[(i + 1) % 3][1], v[i][2] - v[(i + 1) % 3][2]) > e);
      const c = +L[0] + +L[1] + +L[2];
      if (!c) {
        out.tri(v[0], v[1], v[2]);
        continue;
      }
      any = true;
      const m = [0, 1, 2].map((i) => (L[i] ? mixV(v[i], v[(i + 1) % 3], 0.5) : null));
      if (c === 3) {
        out.tri(v[0], m[0]!, m[2]!);
        out.tri(m[0]!, v[1], m[1]!);
        out.tri(m[2]!, m[1]!, v[2]);
        out.tri(m[0]!, m[1]!, m[2]!);
      } else if (c === 1) {
        const i = L.indexOf(true);
        out.tri(v[i], m[i]!, v[(i + 2) % 3]);
        out.tri(m[i]!, v[(i + 1) % 3], v[(i + 2) % 3]);
      } else {
        // a aresta inteira é a i: vértice oposto na ponta
        const i = L.indexOf(false);
        const a = v[i];
        const b = v[(i + 1) % 3];
        const p = v[(i + 2) % 3];
        const mb = m[(i + 1) % 3]!;
        const ma = m[(i + 2) % 3]!;
        out.tri(a, b, mb);
        out.tri(a, mb, ma);
        out.tri(ma, mb, p);
      }
    }
    cur = out;
    if (!any) break;
  }
  return cur;
}
function toGeo(list: Soup[]): THREE.BufferGeometry {
  const n = list.reduce((a, s) => a + s.n, 0) * 3;
  const g = new THREE.BufferGeometry();
  const at = (k: number) => new Float32Array(n * k);
  const pos = at(3);
  const nor = at(3);
  const col = at(3);
  const uv = at(2);
  const win = at(4);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aWind', new THREE.BufferAttribute(win, 4));
  let o = 0;
  for (const s of list) {
    put(g, s, o);
    o += s.n * 3;
  }
  return g;
}
function put(g: THREE.BufferGeometry, s: Soup, o: number): void {
  const A = (k: string) => g.getAttribute(k).array as Float32Array;
  const p = A('position');
  const n = A('normal');
  const c = A('color');
  const u = A('uv');
  const w = A('aWind');
  for (let i = 0; i < s.n * 3; i++) {
    const q = i * S;
    const j = o + i;
    for (let k = 0; k < 3; k++) (p[j * 3 + k] = s.a[q + k]), (n[j * 3 + k] = s.a[q + 3 + k]), (c[j * 3 + k] = s.a[q + 6 + k]);
    u[j * 2] = s.a[q + 9];
    u[j * 2 + 1] = s.a[q + 10];
    for (let k = 0; k < 4; k++) w[j * 4 + k] = s.a[q + 11 + k];
  }
}
function fromGeo(geo: THREE.BufferGeometry, tint?: THREE.Color): Soup {
  const s = new Soup();
  const P = geo.getAttribute('position');
  const N = geo.getAttribute('normal');
  const C = geo.getAttribute('color');
  const U = geo.getAttribute('uv');
  const W = geo.getAttribute('aWind');
  const I = geo.index;
  const n = I ? I.count : P.count;
  const g = tint ? (tint.r + tint.g + tint.b) / 3 : 1;
  const v = [0, 1, 2].map(() => new Float32Array(S));
  s.room(n / 3);
  for (let t = 0; t < n; t += 3) {
    for (let k = 0; k < 3; k++) {
      const i = I ? I.getX(t + k) : t + k;
      const q = v[k];
      q[0] = P.getX(i);
      q[1] = P.getY(i);
      q[2] = P.getZ(i);
      q[3] = N.getX(i);
      q[4] = N.getY(i);
      q[5] = N.getZ(i);
      const bark = W ? W.getW(i) : 1;
      q[6] = C.getX(i) * (tint ? g + (tint.r - g) * (1 - bark) : 1);
      q[7] = C.getY(i) * (tint ? g + (tint.g - g) * (1 - bark) : 1);
      q[8] = C.getZ(i) * (tint ? g + (tint.b - g) * (1 - bark) : 1);
      q[9] = U ? U.getX(i) : 0;
      q[10] = U ? U.getY(i) : 0;
      for (let e = 0; e < 3; e++) q[11 + e] = W ? W.getComponent(i, e) : 0;
      q[14] = bark;
    }
    s.tri(v[0], v[1], v[2]);
  }
  return s;
}

/* ------------------------------ contorno do tronco ------------------------------ */
export interface Ring {
  x: number;
  z: number;
  r: number;
  /** contorno em ordem de ângulo: x, z */
  pts: [number, number][];
}
/** corte do tronco em y = h (o anel mais perto do eixo; galho que cruza o plano fica de fora) */
function ringAt(list: Soup[], h: number, near?: { x: number; z: number; r: number }): Ring | null {
  const seg: [number, number, number, number][] = [];
  for (const s of list)
    for (let t = 0; t < s.n; t++) {
      const o = t * T3;
      const a = s.a;
      if (a[o + 14] < 0.5) continue;
      const y = [a[o + 1] - h, a[o + S + 1] - h, a[o + S * 2 + 1] - h];
      if ((y[0] > 0) === (y[1] > 0) && (y[1] > 0) === (y[2] > 0)) continue;
      const p: number[] = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        if (y[i] > 0 === y[j] > 0) continue;
        const k = y[i] / (y[i] - y[j]);
        const A = o + i * S;
        const B = o + j * S;
        p.push(a[A] + (a[B] - a[A]) * k, a[A + 2] + (a[B + 2] - a[A + 2]) * k);
      }
      if (p.length === 4) seg.push(p as [number, number, number, number]);
    }
  if (!seg.length) return null;
  // costura os pedaços em voltas
  const key = (x: number, z: number) => Math.round(x * 2000) + ',' + Math.round(z * 2000);
  const at = new Map<string, number[]>();
  seg.forEach((q, i) => {
    for (const k of [key(q[0], q[1]), key(q[2], q[3])]) {
      const l = at.get(k);
      if (l) l.push(i);
      else at.set(k, [i]);
    }
  });
  const used = new Set<number>();
  let best: Ring | null = null;
  let bd = 1e9;
  for (let i = 0; i < seg.length; i++) {
    if (used.has(i)) continue;
    const pts: [number, number][] = [];
    const st = [i];
    while (st.length) {
      const j = st.pop()!;
      if (used.has(j)) continue;
      used.add(j);
      const q = seg[j];
      pts.push([q[0], q[1]], [q[2], q[3]]);
      for (const k of [key(q[0], q[1]), key(q[2], q[3])]) for (const m of at.get(k)!) if (!used.has(m)) st.push(m);
    }
    const x0 = Math.min(...pts.map((p) => p[0]));
    const x1 = Math.max(...pts.map((p) => p[0]));
    const z0 = Math.min(...pts.map((p) => p[1]));
    const z1 = Math.max(...pts.map((p) => p[1]));
    const x = (x0 + x1) / 2;
    const z = (z0 + z1) / 2;
    const r = (x1 - x0 + z1 - z0) / 4;
    // o tronco é a volta grande e central
    const d = Math.hypot(x - (near?.x ?? 0), z - (near?.z ?? 0)) - r * 2;
    if (r > 0.01 && d < bd) {
      bd = d;
      pts.sort((a, b) => Math.atan2(a[0] - x, a[1] - z) - Math.atan2(b[0] - x, b[1] - z));
      best = { x, z, r, pts: pts.filter((p, k) => !k || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) > 0.004) };
    }
  }
  return best;
}

/** tampa de madeira: anéis de crescimento em volta do miolo; `torn` = fibra arrancada (0 = serrada) */
function cap(out: Soup, R: Ring, axis: { x: number; z: number; r: number }, y: number, up: boolean, torn: number, seed: number): void {
  const N = R.pts.length;
  if (N < 3) return;
  const K = 12;
  const mk = (x: number, z: number, edge: number): Float32Array => {
    const v = new Float32Array(S);
    const d = Math.hypot(x - axis.x, z - axis.z) / Math.max(0.01, axis.r);
    const wob = d * 1.0 + 0.05 * Math.sin(Math.atan2(x - axis.x, z - axis.z) * 3 + seed);
    const ring = 0.5 + 0.5 * Math.sin(wob * 34);
    _c.copy(WOOD).lerp(WOOD2, ring * 0.5).lerp(HEART, clamp01(0.32 - d) * 1.6);
    if (d > 0.93) _c.lerp(CAMB, clamp01((d - 0.93) / 0.07));
    const h = torn * (1 - edge) * (hash3(Math.round(x * 90), Math.round(z * 90), seed) - 0.3);
    v[0] = x;
    v[1] = y + (up ? h : -h);
    v[2] = z;
    v[4] = up ? 1 : -1;
    v[6] = _c.r;
    v[7] = _c.g;
    v[8] = _c.b;
    v[14] = 1;
    return v;
  };
  const at = (i: number, k: number) => {
    const p = R.pts[i % N];
    const f = k / K;
    return mk(R.x + (p[0] - R.x) * f, R.z + (p[1] - R.z) * f, k === K ? 1 : 0);
  };
  for (let i = 0; i < N; i++)
    for (let k = 0; k < K; k++) {
      const a = at(i, k + 1);
      const b = at(i + 1, k + 1);
      const c = at(i, k);
      const d = k ? at(i + 1, k) : c;
      const F = (p: Float32Array, q: Float32Array, r: Float32Array) => {
        const s0 = up ? q : r;
        const s1 = up ? r : q;
        if (torn) {
          _e1.set(s0[0] - p[0], s0[1] - p[1], s0[2] - p[2]);
          _e2.set(s1[0] - p[0], s1[1] - p[1], s1[2] - p[2]);
          _n.crossVectors(_e1, _e2).normalize();
          if (_n.y * (up ? 1 : -1) < 0) _n.negate();
          for (const v of [p, s0, s1]) (v[3] = _n.x), (v[4] = _n.y), (v[5] = _n.z);
        }
        out.tri(p, s0, s1);
      };
      F(a, b, c);
      if (k) F(b, d, c);
    }
}
/** lascas em pé na dobradiça (a fibra que arrebentou por último) */
function splinters(out: Soup, R: Ring, y: number, up: number, a: number, len: number, seed: number): void {
  for (let i = 0; i < 11; i++) {
    const h = (k: number) => hash3(i, k, seed);
    const o = (h(1) - 0.5) * 1.7;
    const f = 0.25 + h(2) * 0.6;
    const x = R.x - Math.sin(a + o) * R.r * f;
    const z = R.z - Math.cos(a + o) * R.r * f;
    const w = R.r * (0.05 + h(3) * 0.09);
    const L = len * (0.35 + h(4) * 0.9) * up;
    const t = h(5) * 3.14;
    const k = 0.8 + h(6) * 0.3;
    const p = (px: number, py: number, pz: number, nx: number, nz: number) => {
      const v = new Float32Array(S);
      v.set([px, py, pz, nx, 0.4, nz, WOOD.r * k, WOOD.g * k, WOOD.b * k, 0, 0, 0, 0, 0, 1]);
      return v;
    };
    const tip: [number, number, number] = [x + (h(7) - 0.5) * 0.05, y + L, z + (h(8) - 0.5) * 0.05];
    const q = [0, 1, 2].map((j) => t + (j * Math.PI * 2) / 3);
    for (let j = 0; j < 3; j++) {
      const a0 = q[j];
      const a1 = q[(j + 1) % 3];
      const m = (a0 + a1) / 2;
      out.tri(p(x + Math.sin(a0) * w, y - 0.01 * up, z + Math.cos(a0) * w, Math.sin(m), Math.cos(m)), p(x + Math.sin(a1) * w, y - 0.01 * up, z + Math.cos(a1) * w, Math.sin(m), Math.cos(m)), p(...tip, Math.sin(m), Math.cos(m)));
    }
  }
}

/* ------------------------------ a árvore que se corta ------------------------------ */
export class ChopTree {
  geo: THREE.BufferGeometry;
  readonly bites: Bite[] = [];
  private rough: Soup;
  /** trechos refinados do tronco: descanso + o que está na tela */
  private bands: { y0: number; y1: number; rest: Soup; now: Soup; at: number; ring: Ring }[] = [];
  /** meia altura do trecho refinado (local) */
  private hb: number;

  constructor(geo: THREE.BufferGeometry, private o: { tint?: THREE.Color; /** tamanho da malha refinada (m locais) */ cell?: number; band?: number } = {}) {
    this.rough = fromGeo(geo, o.tint);
    this.hb = o.band ?? 0.36;
    this.geo = toGeo([this.rough]);
    this.geo.computeBoundingSphere();
  }
  /** eixo e raio do tronco nesta altura */
  ring(y: number): Ring | null {
    return ringAt([this.rough, ...this.bands.map((b) => b.rest)], y);
  }
  /** maior fundura já aberta */
  get deepest(): Bite | null {
    return this.bites.reduce<Bite | null>((m, b) => (!m || b.d > m.d ? b : m), null);
  }
  /** golpe (ou o mesmo corte mais fundo, se cair em cima de um que já existe) */
  bite(b: Bite): void {
    const q = this.bites.find((v) => Math.abs(v.y - b.y) < 1e-3 && Math.abs(Math.atan2(Math.sin(v.a - b.a), Math.cos(v.a - b.a))) < 1e-3);
    if (q) q.d = Math.max(q.d, b.d);
    else this.bites.push({ ...b });
    let grew = false;
    if (!this.bands.some((v) => b.y - 0.14 > v.y0 && b.y + 0.14 < v.y1)) grew = this.open(b.y);
    this.carve(grew);
  }
  private open(y: number): boolean {
    let y0 = Math.max(0.03, y - this.hb);
    let y1 = y + this.hb;
    for (const v of this.bands) {
      if (y0 < v.y1 && y1 > v.y1) y0 = v.y1;
      else if (y1 > v.y0 && y0 < v.y0) y1 = v.y0;
    }
    const ring = this.ring(y);
    if (!ring || y1 - y0 < 0.05) return false;
    const lo = new Soup();
    const up = new Soup();
    const mid = new Soup();
    const hi = new Soup();
    clip(this.rough, y0, lo, up);
    clip(up, y1, mid, hi);
    // só a casca do tronco entra no refino; folha e galho do trecho ficam como estão
    const trunk = new Soup();
    const rest = lo;
    for (let t = 0; t < hi.n; t++) rest.tri(hi.vert(t, 0), hi.vert(t, 1), hi.vert(t, 2));
    for (let t = 0; t < mid.n; t++) {
      const v = [0, 1, 2].map((k) => mid.vert(t, k));
      const ok = v[0][14] > 0.5 && v.every((p) => Math.hypot(p[0] - ring.x, p[2] - ring.z) < ring.r * 1.75);
      (ok ? trunk : rest).tri(v[0], v[1], v[2]);
    }
    this.rough = rest;
    const fine = refine(trunk, this.o.cell ?? Math.max(0.02, ring.r * 0.12));
    const now = new Soup();
    now.a = fine.a.slice();
    now.n = fine.n;
    this.bands.push({ y0, y1, rest: fine, now, at: 0, ring });
    return true;
  }
  private carve(rebuild: boolean): void {
    for (const B of this.bands) {
      const src = B.rest.a;
      const dst = B.now.a;
      const mine = this.bites.filter((b) => b.y > B.y0 - 0.2 && b.y < B.y1 + 0.2);
      const mv = [0, 0, 0];
      for (let t = 0; t < B.rest.n; t++) {
        const o = t * T3;
        for (let k = 0; k < 3; k++) {
          const q = o + k * S;
          let x = src[q] - B.ring.x;
          let z = src[q + 2] - B.ring.z;
          const y = src[q + 1];
          const x0 = x;
          const z0 = z;
          for (const b of mine) {
            const nx = Math.sin(b.a);
            const nz = Math.cos(b.a);
            const R = reach(B.ring, b.a);
            const deep = 0.012 + R * 1.75 * b.d;
            // cunha: em cima desce inclinada, embaixo quase reta (jeito de quem corta com machado)
            const v = y - b.y;
            const hw = v > 0 ? 0.045 + deep * 0.62 : 0.02 + deep * 0.3;
            const e = Math.abs(v) / hw;
            if (e >= 1) continue;
            const chip = (hash3(Math.round(y * 34), Math.round((x * nz - z * nx) * 26), 5) - 0.5) * Math.min(0.03, deep * 0.22);
            const lim = R - deep * (1 - e) + chip * (1 - e);
            const p = x * nx + z * nz;
            if (p > lim) {
              x -= nx * (p - lim);
              z -= nz * (p - lim);
            }
          }
          mv[k] = Math.hypot(x - x0, z - z0);
          for (let i = 0; i < S; i++) dst[q + i] = src[q + i];
          dst[q] = x + B.ring.x;
          dst[q + 2] = z + B.ring.z;
        }
        const m = Math.max(mv[0], mv[1], mv[2]);
        if (m < 0.004) continue;
        const A = o;
        const b = o + S;
        const c = o + S * 2;
        _e1.set(dst[b] - dst[A], dst[b + 1] - dst[A + 1], dst[b + 2] - dst[A + 2]);
        _e2.set(dst[c] - dst[A], dst[c + 1] - dst[A + 1], dst[c + 2] - dst[A + 2]);
        _n.crossVectors(_e1, _e2);
        const l = _n.length();
        if (l > 1e-9) _n.divideScalar(l);
        const on = _n.x * src[A + 3] + _n.y * src[A + 4] + _n.z * src[A + 5];
        if (on < 0) _n.negate();
        const rim = Math.min(mv[0], mv[1], mv[2]) < 0.003;
        for (let k = 0; k < 3; k++) {
          const q = o + k * S;
          if (rim) {
            // beira: a própria casca, amassada e escurecida onde a lâmina pegou
            const f = 1 - 0.5 * clamp01(mv[k] / 0.008);
            for (let i = 6; i < 9; i++) dst[q + i] *= f;
            continue;
          }
          if (l > 1e-9) (dst[q + 3] = _n.x), (dst[q + 4] = _n.y), (dst[q + 5] = _n.z);
          const lat = Math.atan2(dst[q] - B.ring.x, dst[q + 2] - B.ring.z) * B.ring.r;
          const fib = 0.84 + 0.2 * hash3(Math.round(lat * 160), Math.round(dst[q + 1] * 11), 9) + 0.08 * hash3(Math.round(lat * 60), 1, 4);
          _c.copy(CAMB).lerp(_e(mv[k] / (B.ring.r * 1.6)), clamp01((mv[k] - 0.004) / 0.014)).multiplyScalar(fib);
          dst[q + 6] = _c.r;
          dst[q + 7] = _c.g;
          dst[q + 8] = _c.b;
          dst[q + 9] = dst[q + 10] = 0;
        }
      }
    }
    if (rebuild) {
      this.geo.dispose();
      let o = this.rough.n * 3;
      const g = toGeo([this.rough, ...this.bands.map((b) => b.now)]);
      for (const b of this.bands) {
        b.at = o;
        o += b.now.n * 3;
      }
      g.computeBoundingSphere();
      this.geo = g;
    } else {
      for (const b of this.bands) put(this.geo, b.now, b.at);
      for (const k of ['position', 'normal', 'color', 'uv']) this.geo.getAttribute(k).needsUpdate = true;
    }
  }
  /** separa no corte mais fundo. `top` tem a origem no meio do corte (gire por ali); `stump` fica onde estava */
  split(): { stump: THREE.BufferGeometry; top: THREE.BufferGeometry; pivot: THREE.Vector3; r: number } | null {
    const b = this.deepest;
    if (!b) return null;
    const all = [this.rough, ...this.bands.map((q) => q.now)];
    const lo = new Soup();
    const hi = new Soup();
    for (const s of all) clip(s, b.y, lo, hi);
    const axis = ringAt([this.rough, ...this.bands.map((q) => q.rest)], b.y);
    if (!axis) return null;
    // no toco, folha e galho que ficaram abaixo do corte continuam; no topo vai a copa
    const R = ringAt(all, b.y, axis) ?? axis;
    const seed = Math.round(b.y * 97 + b.a * 31);
    const torn = Math.min(0.06, axis.r * 0.3);
    cap(lo, R, axis, b.y, true, torn, seed);
    cap(hi, R, axis, b.y, false, torn, seed);
    splinters(lo, R, b.y, 1, b.a, axis.r * 0.9, seed);
    splinters(hi, R, b.y, -1, b.a, axis.r * 0.6, seed + 3);
    const stump = toGeo([lo]);
    const top = toGeo([hi]);
    top.translate(-axis.x, -b.y, -axis.z);
    stump.computeBoundingSphere();
    top.computeBoundingSphere();
    return { stump, top, pivot: new THREE.Vector3(axis.x, b.y, axis.z), r: axis.r };
  }
  dispose(): void {
    this.geo.dispose();
  }
}
const _w = new THREE.Color();
const _e = (d: number) => _w.copy(WOOD).lerp(WOOD2, clamp01(d) * 0.75);

/** só o toco desta árvore, já com o corte pronto (para tocos antigos e de longe) */
export function treeStump(geo: THREE.BufferGeometry, y: number, a = 0): THREE.BufferGeometry {
  const c = new ChopTree(geo, { cell: 0.07 });
  c.bite({ a, y, d: 0.62 });
  const s = c.split()!;
  s.top.dispose();
  c.dispose();
  return s.stump;
}
/** tora do tronco desta árvore entre y0 e y1: mesma casca, pontas com anéis. Deitada no eixo x e centrada */
export function trunkLog(geo: THREE.BufferGeometry, y0: number, y1: number, r?: number): THREE.BufferGeometry {
  const all = fromGeo(geo);
  const ax = ringAt([all], (y0 + y1) / 2)!;
  const a = new Soup();
  const b = new Soup();
  const m = new Soup();
  clip(all, y0, a, b);
  clip(b, y1, m, new Soup());
  const out = new Soup();
  const e0 = ringAt([all], y0 + 1e-3, ax) ?? ax;
  const e1 = ringAt([all], y1 - 1e-3, ax) ?? ax;
  const near = (p: ArrayLike<number>) => {
    const k = clamp01((p[1] - y0) / (y1 - y0));
    return Math.hypot(p[0] - e0.x - (e1.x - e0.x) * k, p[2] - e0.z - (e1.z - e0.z) * k) < Math.max(e0.r, e1.r) * 1.7;
  };
  for (let t = 0; t < m.n; t++) {
    const v = [0, 1, 2].map((k) => m.vert(t, k));
    if (v[0][14] > 0.5 && v.every(near)) out.tri(v[0], v[1], v[2]);
  }
  for (const [y, up] of [[y0 + 1e-3, false], [y1 - 1e-3, true]] as [number, boolean][]) {
    const R = ringAt([all], y, ax);
    if (R) cap(out, R, R, up ? y1 : y0, up, 0, 3);
  }
  const g = toGeo([out]);
  g.translate(-ax.x, -(y0 + y1) / 2, -ax.z);
  if (r) g.scale(r / ax.r, 1, r / ax.r);
  g.rotateZ(-Math.PI / 2);
  // parada: tora não balança no vento
  (g.getAttribute('aWind').array as Float32Array).forEach((_, i, A) => (A[i] = i % 4 === 3 ? 1 : 0));
  g.computeBoundingSphere();
  return g;
}

/* ------------------------------ queda ------------------------------ */
/** ângulo em que a árvore para: o tronco encosta no chão (ou a copa o segura) sem atravessar o terreno */
export function fallAngle(height: (x: number, z: number) => number, x: number, y: number, z: number, dx: number, dz: number, len: number, r: number): number {
  let a = Math.PI * 0.62;
  for (let k = 1; k <= 8; k++) {
    const s = (len * k) / 8;
    // a copa amassa, mas ainda segura o tronco um pouco acima do chão
    const lift = r * 0.8 + (k > 3 ? 0.075 * len * Math.min(1, (k - 3) / 3) : 0);
    const h = height(x + dx * s, z + dz * s) + lift;
    a = Math.min(a, Math.PI / 2 - Math.asin(Math.max(-0.9, Math.min(0.9, (h - y) / s))));
  }
  return a;
}
export interface BendMat {
  mat: THREE.MeshLambertMaterial;
  /** plano do chão embaixo dela: y = gx·x + gz·z + g0 (mundo) */
  ground: { value: THREE.Vector3 };
}
/** plano do chão sob a árvore deitada */
export function groundPlane(out: THREE.Vector3, height: (x: number, z: number) => number, x: number, z: number, dx: number, dz: number, len: number): THREE.Vector3 {
  const h0 = height(x + dx * len * 0.35, z + dz * len * 0.35);
  const h1 = height(x + dx * len * 0.95, z + dz * len * 0.95);
  const cx = x + dx * len * 0.65;
  const cz = z + dz * len * 0.65;
  const s0 = height(cx - dz * 1.2, cz + dx * 1.2);
  const s1 = height(cx + dz * 1.2, cz - dx * 1.2);
  const a = (h1 - h0) / (len * 0.6);
  const b = (s0 - s1) / 2.4;
  const gx = a * dx - b * dz;
  const gz = a * dz + b * dx;
  return out.set(gx, gz, (h0 + h1) / 2 - gx * cx - gz * cz);
}
/** material da árvore caída: galho e folha que chegam ao chão dobram, deitam e se espalham para os lados */
export function bendMat(o: WindOpts & { /** raio do tronco (local) */ r: number }): BendMat {
  const ground = { value: new THREE.Vector3(0, 0, -1e3) };
  const mat = natureWind(new THREE.MeshLambertMaterial({ vertexColors: true }), o) as THREE.MeshLambertMaterial;
  const base = mat.onBeforeCompile;
  const uR = { value: o.r };
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.uniforms.uGnd = ground;
    sh.uniforms.uTr = uR;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uGnd;\nuniform float uTr;').replace(
      '#include <project_vertex>',
      `{
  vec4 gw = modelMatrix * vec4(transformed, 1.0);
  float off = gw.y - dot(uGnd, vec3(gw.xz, 1.0));
  // quanto mais longe do tronco, mais o galho cede; o tronco não dobra
  float k = smoothstep(uTr * 1.15, uTr * 3.2, length(transformed.xz));
  float h0 = 0.2 + 0.16 * aWind.y;
  if (off < h0 && k > 0.0) {
    float to = h0 * exp((off - h0) / h0) + 0.015 * aWind.y;
    float dy = (to - off) * k;
    vec3 ax = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
    vec3 rd = gw.xyz - modelMatrix[3].xyz;
    rd -= ax * dot(rd, ax);
    vec2 sd = rd.xz / max(length(rd.xz), 0.05);
    gw.y += dy;
    // o que não cabe embaixo vai para fora, arrastado para a ponta
    gw.xz += (sd * 0.34 + ax.xz * 0.2) * min(dy, 1.4);
    transformed = (inverse(modelMatrix) * gw).xyz;
  }
}
#include <project_vertex>`,
    );
  };
  const k0 = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => 'bend1_' + k0();
  return { mat, ground };
}
