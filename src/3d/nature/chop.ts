/* ============================================================
 *  NATUREZA — CORTE DE ÁRVORE de verdade, em cima da própria malha da árvore.
 *
 *  Uso normal: a `Felling` (felling.ts), que faz tudo em cima de uma `Forest`. Aqui ficam as peças:
 *    const c = new ChopTree(forest.geometryOf(id));             // no 1º golpe: troque a instância por c.crown + c.geo
 *    c.bite({ a, y, d });        // golpe: a = ângulo local, y = altura local, d = fundura 0..1 (acumula no ponto)
 *    const { stump, pivot, r } = c.split();                     // cai: toco e copa com a MESMA casca e a mesma madeira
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
  a: Float32Array;
  n = 0;
  constructor(cap = 256) {
    this.a = new Float32Array(T3 * cap);
  }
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
  /** triângulo por posição em outros vetores (sem criar nada) */
  put(A: Float32Array, a: number, B: Float32Array, b: number, C: Float32Array, c: number): void {
    this.room(1);
    const o = this.n++ * T3;
    const d = this.a;
    for (let i = 0; i < S; i++) {
      d[o + i] = A[a + i];
      d[o + S + i] = B[b + i];
      d[o + S * 2 + i] = C[c + i];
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
  const A = src.a;
  for (let t = 0; t < src.n; t++) {
    const o = t * T3;
    const s = [A[o + 1] - h, A[o + S + 1] - h, A[o + S * 2 + 1] - h];
    if (s[0] <= 0 && s[1] <= 0 && s[2] <= 0) lo.put(A, o, A, o + S, A, o + S * 2);
    else if (s[0] >= 0 && s[1] >= 0 && s[2] >= 0) hi.put(A, o, A, o + S, A, o + S * 2);
    else {
      const v = [src.vert(t, 0), src.vert(t, 1), src.vert(t, 2)];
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
const _mid = [0, 1, 2].map(() => new Float32Array(S));
const halfV = (A: Float32Array, a: number, b: number, out: Float32Array): Float32Array => {
  for (let i = 0; i < S; i++) out[i] = (A[a + i] + A[b + i]) / 2;
  return out;
};
/** divide toda aresta que `long` mandar (recebe o meio e o tamanho). A decisão é da aresta: vizinhos dividem igual, sem fresta */
function refine(src: Soup, long: (x: number, y: number, z: number, len: number) => boolean): Soup {
  // quem não precisa dividir vai direto para a saída; só o resto passa de novo
  const done = new Soup(src.n + 512);
  let cur = src;
  for (let it = 0; it < 8 && cur.n; it++) {
    const next = new Soup(it ? cur.n * 2 : 256);
    const A = cur.a;
    for (let t = 0; t < cur.n; t++) {
      const o = t * T3;
      let m = 0;
      let c = 0;
      if (it < 7)
        for (let i = 0; i < 3; i++) {
          const p = o + i * S;
          const q = o + ((i + 1) % 3) * S;
          const dx = A[p] - A[q];
          const dy = A[p + 1] - A[q + 1];
          const dz = A[p + 2] - A[q + 2];
          if (long((A[p] + A[q]) / 2, (A[p + 1] + A[q + 1]) / 2, (A[p + 2] + A[q + 2]) / 2, Math.sqrt(dx * dx + dy * dy + dz * dz))) {
            m |= 1 << i;
            c++;
            halfV(A, p, q, _mid[i]);
          }
        }
      if (!c) {
        done.put(A, o, A, o + S, A, o + S * 2);
        continue;
      }
      const o1 = o + S;
      const o2 = o + S * 2;
      const [m0, m1, m2] = _mid;
      if (c === 3) {
        next.put(A, o, m0, 0, m2, 0);
        next.put(m0, 0, A, o1, m1, 0);
        next.put(m2, 0, m1, 0, A, o2);
        next.put(m0, 0, m1, 0, m2, 0);
      } else {
        const i = c === 1 ? (m === 1 ? 0 : m === 2 ? 1 : 2) : m === 6 ? 0 : m === 5 ? 1 : 2;
        const a = o + i * S;
        const b = o + ((i + 1) % 3) * S;
        const d = o + ((i + 2) % 3) * S;
        if (c === 1) {
          next.put(A, a, _mid[i], 0, A, d);
          next.put(_mid[i], 0, A, b, A, d);
        } else {
          // a aresta inteira é a i
          const mb = _mid[(i + 1) % 3];
          const ma = _mid[(i + 2) % 3];
          next.put(A, a, A, b, mb, 0);
          next.put(A, a, mb, 0, ma, 0);
          next.put(ma, 0, mb, 0, A, d);
        }
      }
    }
    cur = next;
  }
  return done;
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
/** lê triângulos da malha: escolhidos por `ok` (número do triângulo e os três vértices) */
function fromGeo(geo: THREE.BufferGeometry, ok: (t: number, a: number, b: number, c: number) => boolean): Soup {
  const s = new Soup();
  const P = geo.getAttribute('position');
  const N = geo.getAttribute('normal');
  const C = geo.getAttribute('color');
  const U = geo.getAttribute('uv');
  const W = geo.getAttribute('aWind');
  const I = geo.index?.array;
  const n = (I ? I.length : P.count) / 3;
  const v = [0, 0, 0];
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) v[k] = I ? I[t * 3 + k] : t * 3 + k;
    if (!ok(t, v[0], v[1], v[2])) continue;
    s.room(1);
    const o = s.n++ * T3;
    const a = s.a;
    for (let k = 0; k < 3; k++) {
      const i = v[k];
      const q = o + k * S;
      a[q] = P.getX(i);
      a[q + 1] = P.getY(i);
      a[q + 2] = P.getZ(i);
      a[q + 3] = N.getX(i);
      a[q + 4] = N.getY(i);
      a[q + 5] = N.getZ(i);
      a[q + 6] = C.getX(i);
      a[q + 7] = C.getY(i);
      a[q + 8] = C.getZ(i);
      a[q + 9] = U ? U.getX(i) : 0;
      a[q + 10] = U ? U.getY(i) : 0;
      for (let e = 0; e < 3; e++) a[q + 11 + e] = W ? W.getComponent(i, e) : 0;
      a[q + 14] = 1;
    }
  }
  return s;
}
/** casca (não folha) da malha que passa pela faixa y0..y1 */
function barkIn(geo: THREE.BufferGeometry, y0: number, y1: number, skip?: Uint8Array): (t: number, a: number, b: number, c: number) => boolean {
  const Y = geo.getAttribute('position').array;
  const W = geo.getAttribute('aWind');
  return (t, a, b, c) => {
    if (skip && skip[t]) return false;
    if (W && W.getW(a) < 0.5) return false;
    const p = Y[a * 3 + 1];
    const q = Y[b * 3 + 1];
    const r = Y[c * 3 + 1];
    return !((p < y0 && q < y0 && r < y0) || (p > y1 && q > y1 && r > y1));
  };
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

/** eixo e raio do tronco de `step` em `step` até y1 (malha): para mirar no tronco torto */
export function trunkAxis(geo: THREE.BufferGeometry, y1: number, step: number): { x: number; z: number; r: number }[] {
  const low = fromGeo(geo, barkIn(geo, 0, y1 + step));
  const out: { x: number; z: number; r: number }[] = [];
  let prev: Ring | undefined;
  for (let y = step; y <= y1; y += step) {
    let q = ringAt([low], y, prev) ?? prev;
    // na altura dos galhos o anel pega o galho junto: tronco não engrossa para cima
    if (q && prev && y > 0.35 && q.r > prev.r * 1.12) q = { ...q, x: prev.x, z: prev.z, r: prev.r };
    if (q) prev = q;
    out.push(q ? { x: q.x, z: q.z, r: q.r } : { x: 0, z: 0, r: 0.15 });
  }
  return out;
}

/** tampa de madeira: anéis de crescimento em volta do miolo; `torn` = fibra arrancada (0 = serrada) */
function cap(out: Soup, R: Ring, axis: { x: number; z: number; r: number }, y: number, up: boolean, torn: number, seed: number): void {
  const skip = Math.ceil(R.pts.length / 72);
  const pts = R.pts.filter((_, i) => i % skip === 0);
  const N = pts.length;
  if (N < 3) return;
  const K = 9;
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
    const p = pts[i % N];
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
/**
 * Duas partes: `crown` = a malha original (mesmos dados na placa de vídeo, só um índice novo, sem o que virou corte)
 * e `geo` = o trecho do tronco que se corta. As duas usam a mesma posição e o mesmo material.
 */
export class ChopTree {
  geo: THREE.BufferGeometry;
  readonly crown = new THREE.BufferGeometry();
  readonly bites: Bite[] = [];
  private rough = new Soup();
  /** triângulo da malha original que já passou para o trecho cortável */
  private taken: Uint8Array;
  private top = -1e3;
  /** trechos refinados do tronco: descanso + o que está na tela */
  private bands: { y0: number; y1: number; rest: Soup; now: Soup; at: number; ring: Ring }[] = [];
  /** meia altura do trecho refinado (local) */
  private hb: number;

  constructor(private src: THREE.BufferGeometry, private o: { /** tamanho da malha refinada (m locais) */ cell?: number; band?: number } = {}) {
    this.hb = o.band ?? 0.24;
    this.taken = new Uint8Array((src.index ? src.index.count : src.getAttribute('position').count) / 3);
    for (const k in src.attributes) this.crown.setAttribute(k, src.attributes[k]);
    this.crown.setIndex(src.index);
    this.crown.boundingSphere = src.boundingSphere?.clone() ?? null;
    this.geo = toGeo([]);
  }
  /** passa o tronco até a altura y1 da malha original para o trecho cortável */
  private take(y: number, y1: number): void {
    if (y1 <= this.top) return;
    const cand = fromGeo(this.src, barkIn(this.src, y - 0.02, y + 0.02));
    const R = ringAt([cand], y, this.bands[0]?.ring);
    if (!R) return;
    const P = this.src.getAttribute('position').array;
    const lim = R.r * 2.3;
    const far = (i: number) => P[i * 3 + 1] > 0.4 && Math.hypot(P[i * 3] - R.x, P[i * 3 + 2] - R.z) > lim;
    const pick = barkIn(this.src, -1e3, y1, this.taken);
    const add = fromGeo(this.src, (t, a, b, c) => {
      // galho pendente que passa ao lado fica com a copa
      if (!pick(t, a, b, c) || far(a) || far(b) || far(c)) return false;
      this.taken[t] = 1;
      return true;
    });
    for (let t = 0; t < add.n; t++) this.rough.tri(add.vert(t, 0), add.vert(t, 1), add.vert(t, 2));
    this.top = y1;
    const I = this.src.index?.array;
    const n = this.taken.length;
    const idx = new (P.length / 3 > 65535 ? Uint32Array : Uint16Array)(n * 3);
    let k = 0;
    for (let t = 0; t < n; t++) {
      if (this.taken[t]) continue;
      for (let e = 0; e < 3; e++) idx[k++] = I ? I[t * 3 + e] : t * 3 + e;
    }
    this.crown.setIndex(new THREE.BufferAttribute(idx.slice(0, k), 1));
  }
  /** eixo e raio do tronco nesta altura */
  private ring(y: number): Ring | null {
    return ringAt([this.rough, ...this.bands.map((b) => b.rest)], y, this.bands[0]?.ring);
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
    let grew = this.dirty;
    this.dirty = false;
    if (!this.bands.some((v) => b.y - 0.14 > v.y0 && b.y + 0.14 < v.y1)) grew = this.open(b.y);
    for (const B of this.bands) if (b.y > B.y0 - 0.2 && b.y < B.y1 + 0.2 && this.dense(B, q ?? b)) grew = true;
    this.carve(grew);
  }
  /** refina a casca só onde este golpe alcança */
  private dense(B: { rest: Soup; now: Soup; ring: Ring }, b: Bite): boolean {
    const nx = Math.sin(b.a);
    const nz = Math.cos(b.a);
    const R = reach(B.ring, b.a);
    const deep = 0.012 + R * 1.75 * b.d;
    const cell = this.o.cell ?? Math.max(0.022, R * 0.14);
    const n = B.rest.n;
    B.rest = refine(B.rest, (x, y, z, l) => {
      const v = y - b.y;
      if (l < cell || v > 0.07 + deep * 0.62 + l / 2 || v < -0.04 - deep * 0.3 - l / 2) return false;
      return (x - B.ring.x) * nx + (z - B.ring.z) * nz > R - deep - 0.03 - l / 2;
    });
    if (B.rest.n === n && B.now.n === n) return false;
    B.now.a = new Float32Array(B.rest.n * T3);
    B.now.n = B.rest.n;
    return true;
  }
  /** deixa pronto o trecho onde o golpe deve cair (sem marcar nada): chamar ao mirar */
  prep(b: Bite): void {
    if (!this.bands.some((v) => b.y - 0.14 > v.y0 && b.y + 0.14 < v.y1)) this.dirty = this.open(b.y) || this.dirty;
    for (const B of this.bands) if (b.y > B.y0 - 0.2 && b.y < B.y1 + 0.2 && this.dense(B, b)) this.dirty = true;
  }
  private dirty = false;
  private open(y: number): boolean {
    let y0 = Math.max(0.03, y - this.hb);
    let y1 = y + this.hb;
    for (const v of this.bands) {
      if (y0 < v.y1 && y1 > v.y1) y0 = v.y1;
      else if (y1 > v.y0 && y0 < v.y0) y1 = v.y0;
    }
    this.take(y, y1 + 0.05);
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
      const ok = v.every((p) => Math.hypot(p[0] - ring.x, p[2] - ring.z) < ring.r * 1.75);
      (ok ? trunk : rest).tri(v[0], v[1], v[2]);
    }
    this.rough = rest;
    this.bands.push({ y0, y1, rest: trunk, now: new Soup(), at: 0, ring });
    return true;
  }
  private carve(rebuild: boolean): void {
    for (const B of this.bands) {
      const src = B.rest.a;
      const dst = B.now.a;
      const mine = this.bites.filter((b) => b.y > B.y0 - 0.2 && b.y < B.y1 + 0.2);
      const lims = mine.map((b) => {
        const R = reach(B.ring, b.a);
        const deep = 0.012 + R * 1.75 * b.d;
        return { nx: Math.sin(b.a), nz: Math.cos(b.a), R, deep, y: b.y };
      });
      const mv = [0, 0, 0];
      dst.set(src.length > B.rest.n * T3 ? src.subarray(0, B.rest.n * T3) : src);
      const top = Math.max(...lims.map((q) => q.y + 0.045 + q.deep * 0.62));
      const low = Math.min(...lims.map((q) => q.y - 0.02 - q.deep * 0.3));
      for (let t = 0; t < B.rest.n; t++) {
        const o = t * T3;
        const ya = src[o + 1];
        const yb = src[o + S + 1];
        const yc = src[o + S * 2 + 1];
        if ((ya > top && yb > top && yc > top) || (ya < low && yb < low && yc < low)) continue;
        for (let k = 0; k < 3; k++) {
          const q = o + k * S;
          let x = src[q] - B.ring.x;
          let z = src[q + 2] - B.ring.z;
          const y = src[q + 1];
          const x0 = x;
          const z0 = z;
          for (const { nx, nz, R, deep, y: by } of lims) {
            // cunha: em cima desce inclinada, embaixo quase reta (jeito de quem corta com machado)
            const v = y - by;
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
          mv[k] = Math.sqrt((x - x0) * (x - x0) + (z - z0) * (z - z0));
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
      this.geo = g;
    } else {
      const from = this.rough.n * 3;
      for (const b of this.bands) put(this.geo, b.now, b.at);
      for (const k of ['position', 'normal', 'color', 'uv']) {
        // só o trecho do tronco sobe para a placa de vídeo, não a copa inteira
        const t = this.geo.getAttribute(k) as THREE.BufferAttribute;
        t.clearUpdateRanges();
        t.addUpdateRange(from * t.itemSize, t.array.length - from * t.itemSize);
        t.needsUpdate = true;
      }
    }
  }
  /** separa no corte mais fundo: devolve o toco; esta árvore passa a ser só a parte de cima (gire em `pivot`, local) */
  split(): { stump: THREE.BufferGeometry; pivot: THREE.Vector3; r: number } | null {
    const b = this.deepest;
    if (!b) return null;
    const all = [this.rough, ...this.bands.map((q) => q.now)];
    const axis = this.ring(b.y);
    if (!axis) return null;
    const lo = new Soup();
    const hi = new Soup();
    for (const s of all) clip(s, b.y, lo, hi);
    const R = ringAt(all, b.y, axis) ?? axis;
    const seed = Math.round(b.y * 97 + b.a * 31);
    const torn = Math.min(0.06, axis.r * 0.3);
    cap(lo, R, axis, b.y, true, torn, seed);
    cap(hi, R, axis, b.y, false, torn, seed);
    splinters(lo, R, b.y, 1, b.a, axis.r * 0.9, seed);
    splinters(hi, R, b.y, -1, b.a, axis.r * 0.6, seed + 3);
    const stump = toGeo([lo]);
    stump.computeBoundingSphere();
    this.rough = hi;
    this.bands = [];
    this.bites.length = 0;
    this.geo.dispose();
    this.geo = toGeo([hi]);
    return { stump, pivot: new THREE.Vector3(axis.x, b.y, axis.z), r: axis.r };
  }
  dispose(): void {
    this.geo.dispose();
    // os dados da copa são da mata: solta sem apagar da placa de vídeo
    for (const k in this.crown.attributes) this.crown.deleteAttribute(k as 'position');
    if (this.crown.index === this.src.index) this.crown.setIndex(null);
    this.crown.dispose();
  }
}
const _w = new THREE.Color();
const _e = (d: number) => _w.copy(WOOD).lerp(WOOD2, clamp01(d) * 0.75);

/** só o toco desta árvore, já com o corte pronto (para tocos antigos e de longe) */
export function treeStump(geo: THREE.BufferGeometry, y: number, a = 0): THREE.BufferGeometry {
  const c = new ChopTree(geo, { cell: 0.07 });
  c.bite({ a, y, d: 0.62 });
  const s = c.split()!;
  c.dispose();
  return s.stump;
}
/** tora do tronco desta árvore entre y0 e y1: mesma casca, pontas com anéis. Deitada no eixo x e centrada */
export function trunkLog(geo: THREE.BufferGeometry, y0: number, y1: number, r?: number): THREE.BufferGeometry {
  const all = fromGeo(geo, barkIn(geo, y0 - 0.1, y1 + 0.1));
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
    if (v.every(near)) out.tri(v[0], v[1], v[2]);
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
  /** meio e raio do tronco (x, z, raio) a cada 0,5 m de altura do modelo: o tronco é torto e nunca some */
  trunk: { value: THREE.Vector3[] };
  /** ponto do golpe no mundo e raio do vão: a folhagem entre a câmera e ele abre (raio 0 = desligado) */
  see: { value: THREE.Vector4 };
  mat: THREE.MeshLambertMaterial;
  /** plano do chão embaixo dela: y = gx·x + gz·z + g0 (mundo) */
  ground: { value: THREE.Vector3 };
  /** meio e raio do tronco na malha (x, z, r) */
  axis: { value: THREE.Vector3 };
  /** folha e galho mais perto da câmera que isto (m) se abrem */
  clear: { value: number };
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
export function bendMat(o: WindOpts = {}): BendMat {
  const ground = { value: new THREE.Vector3(0, 0, -1e3) };
  const mat = natureWind(new THREE.MeshLambertMaterial({ vertexColors: true }), o) as THREE.MeshLambertMaterial;
  const base = mat.onBeforeCompile;
  const clear = { value: 1 };
  const axis = { value: new THREE.Vector3(0, 0, 0.2) };
  const see = { value: new THREE.Vector4() };
  const trunk = { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, 0, 0.2)) };
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.uniforms.uGnd = ground;
    sh.uniforms.uAx = axis;
    sh.uniforms.uClear = clear;
    sh.uniforms.uSee = see;
    sh.uniforms.uTk = trunk;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uGnd;\nuniform vec3 uAx;\nuniform float uClear;\nuniform vec4 uSee;\nuniform vec3 uTk[5];\nvarying float vNear;').replace(
      '#include <project_vertex>',
      `{
  vec4 gw = modelMatrix * vec4(transformed, 1.0);
  float off = gw.y - dot(uGnd, vec3(gw.xz, 1.0));
  // quanto mais longe do tronco, mais o galho cede; o tronco não dobra
  float k = smoothstep(uAx.z * 1.15, uAx.z * 3.2, length(transformed.xz - uAx.xy));
  float h0 = 0.2 + 0.16 * aWind.y;
  if (off < h0 && k > 0.0) {
    float to = h0 * exp((off - h0) / h0) + 0.015 * aWind.y;
    float dy = (to - off) * k;
    vec3 ax = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
    vec3 rd = gw.xyz - (modelMatrix * vec4(uAx.x, 0.0, uAx.y, 1.0)).xyz;
    rd -= ax * dot(rd, ax);
    vec2 sd = rd.xz / max(length(rd.xz), 0.05);
    gw.y += dy;
    // o que não cabe embaixo vai para fora, arrastado para a ponta
    gw.xz += (sd * 0.34 + ax.xz * 0.2) * min(dy, 1.4);
    transformed = (inverse(modelMatrix) * gw).xyz;
  }
}
#include <project_vertex>
// o tronco nunca some; o que está entre ele e a câmera abre
vNear = -mvPosition.z / uClear;
if (uSee.w > 0.01) {
  vec3 wq = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
  vec3 sg = uSee.xyz - cameraPosition;
  vNear = min(vNear, length(wq - sg * clamp(dot(wq, sg) / dot(sg, sg), 0.0, 1.0)) / uSee.w);
}
float ty = clamp(position.y / 0.5, 0.0, 3.999);
int ti = int(ty);
vec3 tk = mix(uTk[ti], uTk[ti + 1], fract(ty));
vNear += 10.0 * step(0.5, aWind.w) * (1.0 - smoothstep(tk.z * 1.7, tk.z * 2.4, length(position.xz - tk.xy)));`,
    );
    // folha colada no rosto some em pontinhos: quem corta enxerga o tronco
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace(
      '#include <map_fragment>',
      `if (vNear < 1.0) {
  float dn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (dn > smoothstep(0.62, 1.0, vNear)) discard;
}
#include <map_fragment>`,
    );
  };
  const k0 = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => 'bend4_' + k0();
  return { mat, ground, axis, clear, see, trunk };
}
