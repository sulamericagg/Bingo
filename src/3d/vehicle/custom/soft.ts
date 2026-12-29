/* ============================================================
 *  ESTOFADO — peças macias de verdade: almofada com gomos ou matelassê, sulco na emenda, vivo e
 *  COSTURA em ponto (cada ponto é uma peça, na cor da paleta).
 * ============================================================ */
import * as THREE from 'three';
import type { Mb, P3 } from '../../model/mb';
import { type Layer, tr } from './trim';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const TAU = Math.PI * 2;

/** quanto da malha fica no nível leve; o volante, que está sempre na cara, pede mais */
export const soft = { lo: 0.42, sew: false };
/** superfície lisa (normais da grade), sem vinco; rápida */
export function smooth(b: Mb, f: (u: number, v: number) => P3, nu: number, nv: number, flip = false, wrap = false): void {
  if (b.lo) {
    nu = Math.max(2, Math.round(nu * soft.lo));
    nv = Math.max(2, Math.round(nv * soft.lo));
  }
  if (b.far) {
    nu = Math.max(1, nu >> 1);
    nv = Math.max(1, nv >> 1);
  }
  const W = nv + 1;
  const P: P3[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(f(i / nu, j / nv));
  const N = new Float32Array(P.length * 3);
  const acc = (i: number, j: number, k: number) => {
    _a.set(...P[i]);
    _b.set(...P[j]).sub(_a);
    _c.set(...P[k]).sub(_a);
    _b.cross(_c);
    for (const q of [i, j, k]) {
      N[q * 3] += _b.x;
      N[q * 3 + 1] += _b.y;
      N[q * 3 + 2] += _b.z;
    }
  };
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * W + j;
      acc(a, a + W, a + W + 1);
      acc(a, a + W + 1, a + 1);
    }
  if (wrap)
    for (let i = 0; i <= nu; i++)
      for (let k = 0; k < 3; k++) {
        const s = N[i * W * 3 + k] + N[(i * W + nv) * 3 + k];
        N[i * W * 3 + k] = N[(i * W + nv) * 3 + k] = s;
      }
  const s = flip ? -1 : 1;
  const id = P.map((p, i) => {
    const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
    return b.vert(p[0], p[1], p[2], (s * N[i * 3]) / l, (s * N[i * 3 + 1]) / l, (s * N[i * 3 + 2]) / l);
  });
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * W + j;
      if (flip) b.quad(id[a], id[a + 1], id[a + W + 1], id[a + W]);
      else b.quad(id[a], id[a + W], id[a + W + 1], id[a + 1]);
    }
}

/** costura: pontos ao longo de uma linha sobre a superfície. n = normal no ponto */
export function stitch(b: Mb, path: P3[], n: (i: number) => P3, len = 0.0062, gap = 0.0028, r = 0.0011): void {
  if (b.far || (b.lo && !soft.sew)) return;
  b.use(tr('liso', 'costura', 0.75), 0xffffff);
  let acc = 0;
  let on = true;
  let s0: P3 = path[0];
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1];
    const q = path[i];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    let t = 0;
    while (acc + (L - t) >= (on ? len : gap)) {
      t += (on ? len : gap) - acc;
      acc = 0;
      const k = t / L;
      const e: P3 = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
      if (on) one(b, s0, e, n(i), r);
      s0 = e;
      on = !on;
    }
    acc += L - t;
  }
}
/** um ponto: fio arqueado que entra e sai do couro */
function one(b: Mb, p: P3, q: P3, n: P3, r: number): void {
  _a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
  _b.set(n[0], n[1], n[2]).normalize();
  _c.crossVectors(_a, _b).normalize();
  const m: P3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  const N = _b;
  const S = _c;
  const T = _a;
  const e = r * 0.2;
  const v0 = b.vert(p[0] + N.x * e, p[1] + N.y * e, p[2] + N.z * e, N.x - T.x * 0.7, N.y - T.y * 0.7, N.z - T.z * 0.7);
  const v1 = b.vert(q[0] + N.x * e, q[1] + N.y * e, q[2] + N.z * e, N.x + T.x * 0.7, N.y + T.y * 0.7, N.z + T.z * 0.7);
  const h = r * 1.35;
  const top = b.vert(m[0] + N.x * h, m[1] + N.y * h, m[2] + N.z * h, N.x, N.y, N.z);
  const l = b.vert(m[0] + S.x * r, m[1] + S.y * r, m[2] + S.z * r, S.x, S.y, S.z);
  const g = b.vert(m[0] - S.x * r, m[1] - S.y * r, m[2] - S.z * r, -S.x, -S.y, -S.z);
  b.tri(v0, l, top);
  b.tri(l, v1, top);
  b.tri(v1, g, top);
  b.tri(g, v0, top);
}
export type Quilt = 'gomos' | 'losango' | 'liso';
export interface PadOpts {
  /** linha do meio no plano (z, y), de uma ponta à outra */
  line: [number, number][];
  /** normal para o outro lado (encosto) */
  flip?: boolean;
  /** meia-largura ao longo da linha (0..1) */
  w: (v: number) => number;
  /** espessura para fora e para trás */
  t: number;
  back: number;
  /** abas laterais: altura e onde começa (0..1 da meia-largura); 0 = sem abas */
  side?: number;
  split?: number;
  quilt?: Quilt;
  /** gomos no comprimento */
  n?: number;
  /** couro das abas e do miolo */
  mat?: Layer;
  core?: Layer;
  slot?: 'banco' | 'miolo' | 'cortina' | 'painel2';
  coreSlot?: 'banco' | 'miolo' | 'cortina' | 'painel2';
  /** quanto as pontas arredondam (maior = mais quadrada) */
  end?: number;
  pipe?: boolean;
}
/** almofada costurada */
export function pad(b: Mb, o: PadOpts): void {
  const cv = new THREE.CatmullRomCurve3(o.line.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const len = cv.getLength();
  const K = 120;
  const pt = cv.getSpacedPoints(K);
  const sg = o.flip ? -1 : 1;
  const frame = (v: number): [number, number, number, number] => {
    const q = Math.max(0, Math.min(1, v)) * K;
    const i = Math.min(K - 1, Math.floor(q));
    const f = q - i;
    const a = pt[i];
    const c = pt[i + 1];
    const i0 = pt[Math.max(0, i - 2)];
    const i1 = pt[Math.min(K, i + 3)];
    const l = Math.hypot(i1.y - i0.y, i1.z - i0.z) || 1;
    return [a.y + (c.y - a.y) * f, a.z + (c.z - a.z) * f, (sg * (i1.z - i0.z)) / l, (-sg * (i1.y - i0.y)) / l];
  };
  const E = o.end ?? 9;
  const split = o.side ? (o.split ?? 0.62) : 0.9;
  const side = o.side ?? 0;
  const n = o.n ?? 5;
  const quilt = o.quilt ?? 'gomos';
  const P = 5;
  const kt = (v: number) => Math.pow(Math.max(0, 1 - Math.abs(2 * v - 1) ** E), 0.42);
  const kw = (v: number) => Math.pow(Math.max(0, 1 - Math.abs(2 * v - 1) ** (E * 1.6)), 0.24);
  // miolo entre as emendas laterais, sem as pontas
  const v0 = 0.07;
  const v1 = 0.93;
  const nx = Math.max(2, Math.round((n * o.w(0.5) * 2 * split) / ((v1 - v0) * len)));
  /** altura do relevo do miolo; x em −1..1 */
  const puff = (x: number, v: number): number => {
    const qx = x / split;
    const qv = (v - v0) / (v1 - v0);
    if (quilt === 'liso') return 0.006 * Math.max(0, 1 - qx ** 4);
    if (quilt === 'gomos') {
      const g = Math.abs(Math.sin(Math.PI * Math.max(0, Math.min(1, qv)) * n));
      return 0.013 * Math.pow(g, 0.5) - 0.004;
    }
    const a = (qx * nx) / 2 + qv * n;
    const c = (qx * nx) / 2 - qv * n;
    const g = Math.abs(Math.sin(Math.PI * a) * Math.sin(Math.PI * c));
    return 0.013 * Math.pow(g, 0.36) - 0.003;
  };
  const top = (x: number, v: number, lift = 0): P3 => {
    const [y, z, ny, nz] = frame(v);
    const ax = Math.abs(x);
    const W = o.w(v) * kw(v);
    const body = o.t * Math.pow(Math.max(0, 1 - ax ** P), 1 / P);
    const s = Math.max(0, Math.min(1, (ax - split) / (1 - split)));
    let h = body * kt(v);
    if (ax < split) h += puff(x, v) * Math.min(1, kt(v) * 1.2) * Math.min(1, (split - ax) / 0.05 + 0.15);
    else h += side * Math.sin(Math.min(1, s * 1.12) * Math.PI * 0.62) * kt(v);
    h -= 0.007 * Math.exp(-(((ax - split) / 0.03) ** 2)) * kt(v);
    return [x * W, y + ny * (h + lift), z + nz * (h + lift)];
  };
  // de cima do ombro até o meio das costas
  const th0 = Math.acos(Math.pow(split, P / 2));
  const flank = (t: number, v: number, s: number): P3 => {
    const th = th0 - t * (th0 + Math.PI / 2);
    if (th > 0.0) {
      const x = Math.pow(Math.cos(th), 2 / P);
      return top(s * Math.min(0.9995, x), v);
    }
    const [y, z, ny, nz] = frame(v);
    const x = Math.pow(Math.max(0, Math.cos(th)), 2 / P);
    const h = -o.back * Math.pow(-Math.sin(th), 2 / P) * kt(v);
    return [s * x * o.w(v) * kw(v), y + ny * h, z + nz * h];
  };
  const ve = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * (0.5 * u + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * u))));
  const nu = Math.max(36, Math.min(110, Math.round(len / 0.0085)));
  const slot = o.slot ?? 'banco';
  b.use(tr(o.core ?? 'couro', o.coreSlot ?? 'miolo'), 0xffffff);
  // no plano (z, y) com x para a esquerda, a face de fora depende do lado para que a linha anda
  smooth(b, (u, w) => top((w * 2 - 1) * split, ve(u)), nu, 54, o.flip);
  b.use(tr(o.mat ?? 'couro', slot), 0xffffff);
  for (const s of [1, -1]) smooth(b, (u, w) => flank(w, ve(u), s), nu, 32, s > 0 ? o.flip : !o.flip);
  if (b.lo) return;
  const nor = (v: number): P3 => {
    const f = frame(v);
    return [0, f[2], f[3]];
  };
  const M = Math.round(len / 0.006);
  const along = (x: number) => {
    const l: P3[] = [];
    for (let i = 0; i <= M; i++) l.push(top(x, v0 * 0.6 + (1 - v0 * 1.2) * (i / M), 0.0004));
    stitch(b, l, (i) => nor(i / M));
  };
  const e = 0.011 / o.w(0.5);
  if (o.side)
    for (const s of [1, -1]) {
      along(s * (split + e * 1.3));
      if (o.pipe) {
        b.use(tr('couro', 'vivo'), 0xffffff);
        b.tube(Array.from({ length: 26 }, (_, i) => top(s * split, 0.03 + 0.94 * (i / 25), 0.004)), 0.0034, 6, 3);
      } else along(s * (split - e * 1.3));
    }
  if (quilt === 'gomos')
    for (let i = 1; i < n; i++)
      for (const d of [-1, 1]) {
        const v = v0 + ((v1 - v0) * i) / n + (d * 0.0052) / len;
        stitch(b, Array.from({ length: 41 }, (_, k) => top((k / 20 - 1) * (split - e * 1.3), v, 0.0004)), () => nor(v));
      }
  if (quilt === 'losango')
    for (const s of [1, -1])
      for (let k = -n - nx; k <= n + nx; k++) {
        // qx·nx/2 ± qv·n = k
        const l: P3[] = [];
        const vs: number[] = [];
        for (let i = 0; i <= 160; i++) {
          const qv = i / 160;
          const qx = ((k - s * qv * n) * 2) / nx;
          if (Math.abs(qx) > 0.97) continue;
          const v = v0 + qv * (v1 - v0);
          l.push(top(qx * split, v, 0.0032));
          vs.push(v);
        }
        if (l.length > 3) stitch(b, l, (i) => nor(vs[i]));
      }
}
/** anel liso (aro, moldura) em torno de z; raio pode variar com o ângulo */
export function torus(b: Mb, R: (a: number) => number, r: number | ((a: number, t: number) => number), a0 = 0, a1 = TAU, nu = 72, nv = 14, z = 0): void {
  smooth(
    b,
    (u, v) => {
      const a = a0 + (a1 - a0) * u;
      const t = v * TAU;
      const q = typeof r === 'number' ? r : r(a, t);
      const k = R(a) + Math.cos(t) * q;
      return [Math.cos(a) * k, Math.sin(a) * k, z + Math.sin(t) * q];
    },
    nu,
    nv,
    false,
    true,
  );
}
