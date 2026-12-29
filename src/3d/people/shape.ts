/* ============================================================
 *  GENTE — FORMA: do visual (look.ts) para a malha. Corpo, cabeça, mãos, olhos, dentes, roupa, cabelo, boné e
 *  bigode saem numa malha só, presa aos ossos, com dois grupos: o que é cheio e o que tem fio (transparência).
 *  Só conta, sem tela: pode rodar num worker.
 * ============================================================ */
import { cards } from './beard';
import { capGeo } from './cap';
import { fios } from './fios';
import { bordaCapacete, kit, vestir, type KitR } from './kit';
import type { Pack, Piece } from './data';
import type { Look } from './look';

export const MORPHS = ['blinkL', 'blinkR', 'smile', 'open', 'round', 'browUp', 'browDown', 'squint', 'sad'] as const;
export type Morph = (typeof MORPHS)[number];
/** material de cada vértice: aK = (tipo, aspereza, sombra das dobras, extra) */
export const KIND = { cloth: 0, skin: 1, eye: 2, mouth: 3, hair: 4 } as const;

/** pedaço solto, já no lugar, antes de juntar */
export interface Part {
  id: string;
  /** desenho de onde sai o UV */
  tile: string;
  hair: boolean;
  kind: number;
  rough: number;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  si: Uint8Array;
  sw: Uint8Array;
  ix: Uint16Array[];
  /** sombra das dobras por vértice (0..1) */
  ao?: Float32Array;
  tint?: Float32Array;
  morph?: (Float32Array | null)[];
}
export interface Joint {
  n: string;
  p: number;
  /** posição da junta e da ponta, no repouso */
  at: [number, number, number];
  tip: [number, number, number];
}
export interface Shape {
  parts: Part[];
  joints: Joint[];
  height: number;
  /** pontos da base já na forma da pessoa (para prender coisas) */
  base: Float32Array;
  /** onde nasce cabelo e sobrancelha: quanto pintar de raiz na pele */
  raiz?: (p: [number, number, number]) => [number, number];
  /** desenhos e tinta da roupa de trabalho */
  kit?: KitR;
}
const cl = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));

/** quanto de cada ajuste entra */
export function weights(l: Look): [string, number][] {
  const o: [string, number][] = [];
  const s = l.sex;
  const old = cl((l.age - 25) / 62), kid = cl((20 - l.age) / 10);
  const mus = cl(l.muscle);
  const w = cl(l.weight);
  for (const [a, k] of [['y', 1 - old - kid], ['o', old], ['c', kid]] as const) {
    if (k < 0.01) continue;
    (['ca', 'af', 'as'] as const).forEach((r, i) => o.push([`${r}-${s}-${a}`, k * l.mix[i]]));
    const min = cl(1 - w * 2);
    const max = cl(w * 2 - 1);
    const avg = 1 - min - max;
    if (a === 'c') { o.push([`u-${s}-c-vi`, k * min], [`u-${s}-c-vv`, k * avg], [`u-${s}-c-va`, k * max]); continue; }
    o.push([`u-${s}-${a}-vi`, k * min], [`u-${s}-${a}-vv`, k * avg * (1 - mus)], [`u-${s}-${a}-va`, k * max * (1 - mus)], [`u-${s}-${a}-av`, k * avg * mus], [`u-${s}-${a}-aa`, k * max * mus]);
  }
  const h = l.height - (s === 'm' ? 1.74 : 1.62);
  o.push([`h-${s}-${h < 0 ? 'min' : 'max'}`, cl(Math.abs(h) * 1.6, 0, 0.35) * (1 - kid)]);
  for (const [n, v] of Object.entries(l.traits)) o.push(v < 0 ? [n + '-', -v] : [n + '+', v]);
  return o.filter((q) => q[1] > 0.004);
}

function bodyBase(P: Pack, l: Look): Float32Array {
  const b = P.base.slice();
  for (const [n, w] of weights(l)) {
    const t = P.target(n);
    if (!t) continue;
    const { ix, d } = t;
    if (ix) for (let i = 0; i < ix.length; i++) for (let c = 0; c < 3; c++) b[ix[i] * 3 + c] += d[i * 3 + c] * w;
    else for (let i = 0; i < d.length; i++) b[i] += d[i] * w;
  }
  return b;
}
/** prende os pontos de uma peça na base */
function bind(p: Piece, b: Float32Array, off = true): Float32Array {
  const bi = p.bi;
  const o = new Float32Array(p.n * 3);
  if (p.body) {
    for (let i = 0; i < p.n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = b[bi[i * 3] * 3 + c];
    return o;
  }
  const bw = p.bw!;
  const bo = p.bo!;
  const sc = p.sc!.map(([a, q, d], c) => (off ? Math.abs(b[a * 3 + c] - b[q * 3 + c]) / d / 10000 : 0));
  for (let i = 0; i < p.n; i++)
    for (let c = 0; c < 3; c++) {
      let v = bo[i * 3 + c] * sc[c];
      const w0 = bw[i * 2] / 256, w1 = bw[i * 2 + 1] / 256;
      v += w0 * b[bi[i * 3] * 3 + c] + w1 * b[bi[i * 3 + 1] * 3 + c] + (1 - w0 - w1) * b[bi[i * 3 + 2] * 3 + c];
      o[i * 3 + c] = v;
    }
  return o;
}
/** normal macia por ponto (não por vértice: a costura do desenho não aparece) */
export function normals(pos: Float32Array, tri: ArrayLike<number>, id?: ArrayLike<number>): Float32Array {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < tri.length; i += 3) {
    const a = (id ? id[tri[i]] : tri[i]) * 3;
    const b = (id ? id[tri[i + 1]] : tri[i + 1]) * 3;
    const c = (id ? id[tri[i + 2]] : tri[i + 2]) * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) {
      n[q] += x;
      n[q + 1] += y;
      n[q + 2] += z;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return n;
}
const pick3 = (a: Float32Array, p: Uint16Array): Float32Array => {
  const o = new Float32Array(p.length * 3);
  for (let i = 0; i < p.length; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = a[p[i] * 3 + c];
  return o;
};

const pick4 = (a: Uint8Array, p: Uint16Array): Uint8Array => {
  const o = new Uint8Array(p.length * 4);
  for (let i = 0; i < p.length; i++) for (let c = 0; c < 4; c++) o[i * 4 + c] = a[p[i] * 4 + c];
  return o;
};

type V3 = [number, number, number];
const keep = (a: Uint16Array, ok: (v: number) => boolean): Uint16Array => {
  const o: number[] = [];
  for (let i = 0; i < a.length; i += 3) if (ok(a[i]) && ok(a[i + 1]) && ok(a[i + 2])) o.push(a[i], a[i + 1], a[i + 2]);
  return Uint16Array.from(o);
};
/** tira os vértices que nenhum nível usa */
function compact(p: Part): Part {
  const n = p.pos.length / 3;
  const m = new Int32Array(n).fill(-1);
  let c = 0;
  for (const a of p.ix) for (const v of a) if (m[v] < 0) m[v] = c++;
  if (c === n) return p;
  const f = (a: Float32Array, k: number): Float32Array => { const o = new Float32Array(c * k); for (let i = 0; i < n; i++) if (m[i] >= 0) for (let q = 0; q < k; q++) o[m[i] * k + q] = a[i * k + q]; return o; };
  const u = (a: Uint8Array): Uint8Array => { const o = new Uint8Array(c * 4); for (let i = 0; i < n; i++) if (m[i] >= 0) for (let q = 0; q < 4; q++) o[m[i] * 4 + q] = a[i * 4 + q]; return o; };
  return {
    ...p, pos: f(p.pos, 3), nor: f(p.nor, 3), uv: f(p.uv, 2), si: u(p.si), sw: u(p.sw), ix: p.ix.map((a) => a.map((v) => m[v])),
    ao: p.ao && f(p.ao, 1), tint: p.tint && f(p.tint, 3), morph: p.morph?.map((d) => d && f(d, 3)),
  };
}
/** pele que ainda fura o pano na beirada da gola e da manga: entra até ficar meio centímetro por baixo */
/** a armação da fonte tem faces viradas ao contrário: acerta cada pedaço para olhar para fora */
function orient(ix: Uint16Array, pi: Uint16Array, q: Float32Array): Uint16Array {
  const o = ix.slice(), n = o.length / 3, edge = new Map<number, number[]>();
  const key = (a: number, b: number): number => Math.min(a, b) * 65536 + Math.max(a, b);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const e = key(pi[o[t * 3 + k]], pi[o[t * 3 + ((k + 1) % 3)]]); edge.set(e, [...(edge.get(e) ?? []), t]); }
  const seen = new Uint8Array(n), flip = (t: number): void => { const a = o[t * 3 + 1]; o[t * 3 + 1] = o[t * 3 + 2]; o[t * 3 + 2] = a; };
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const line = [s];
    let vol = 0;
    seen[s] = 1;
    for (const t of line) {
      const [a, b, c] = [0, 1, 2].map((k) => pi[o[t * 3 + k]]);
      vol += q[a * 3] * (q[b * 3 + 1] * q[c * 3 + 2] - q[b * 3 + 2] * q[c * 3 + 1]) - q[a * 3 + 1] * (q[b * 3] * q[c * 3 + 2] - q[b * 3 + 2] * q[c * 3]) + q[a * 3 + 2] * (q[b * 3] * q[c * 3 + 1] - q[b * 3 + 1] * q[c * 3]);
      for (const [u, v] of [[a, b], [b, c], [c, a]]) for (const w of edge.get(key(u, v))!) {
        if (seen[w]) continue;
        seen[w] = 1;
        for (let k = 0; k < 3; k++) if (pi[o[w * 3 + k]] === u && pi[o[w * 3 + ((k + 1) % 3)]] === v) { flip(w); break; } // vizinho certo corre a aresta ao contrário
        line.push(w);
      }
    }
    if (vol < 0) line.forEach(flip);
  }
  return o;
}
function tuck(skin: Part, cloth: Part[]): void {
  const S = skin.pos, N = skin.nor;
  for (let i = 0; i < S.length; i += 3) {
    let best = 0.022 ** 2, d = 0;
    for (const { pos: C, nor: M } of cloth)
      for (let j = 0; j < C.length; j += 3) {
        const x = S[i] - C[j];
        if (x > 0.022 || x < -0.022) continue;
        const y = S[i + 1] - C[j + 1], z = S[i + 2] - C[j + 2], q = x * x + y * y + z * z;
        if (q >= best || M[j] * N[i] + M[j + 1] * N[i + 1] + M[j + 2] * N[i + 2] < 0.5) continue;
        best = q;
        d = x * M[j] + y * M[j + 1] + z * M[j + 2] + 0.005;
      }
    if (d > 0) for (let c = 0; c < 3; c++) S[i + c] -= N[i + c] * Math.min(d, 0.014);
  }
}
/** a dobra da manga: pano enrolado duas vezes, medido no braço e na manga de cada um */
function cuff(limb: { a: V3; d: V3; L: number; s: string }, roll: number, skin: Part, cloth: Part): Part {
  const { a, L } = limb;
  const d = limb.d.map((v) => v / L) as V3;
  const e1: V3 = [d[1], -d[0], 0];
  const n1 = Math.hypot(...e1);
  for (let c = 0; c < 3; c++) e1[c] /= n1;
  const e2: V3 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
  const N = 28;
  /** raio por direção numa faixa do braço */
  const ring = (p: Part, m0: number, m1: number): Float32Array => {
    const r = new Float32Array(N);
    for (let i = 0; i < p.pos.length; i += 3) {
      const v = [p.pos[i] - a[0], p.pos[i + 1] - a[1], p.pos[i + 2] - a[2]];
      const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      if (t < m0 || t > m1) continue;
      const x = v[0] * e1[0] + v[1] * e1[1] + v[2] * e1[2], y = v[0] * e2[0] + v[1] * e2[1] + v[2] * e2[2];
      const q = Math.hypot(x, y);
      if (q > 0.13) continue;
      const k = (Math.atan2(y, x) / (Math.PI * 2)) * N + N;
      for (const o of [Math.floor(k), Math.ceil(k)]) r[o % N] = Math.max(r[o % N], q);
    }
    for (let n = 0; n < 6; n++) for (let i = 0; i < N; i++) if (!r[i]) r[i] = Math.max(r[(i + 1) % N], r[(i + N - 1) % N]);
    for (let n = 0; n < 3; n++) { const s = r.slice(); for (let i = 0; i < N; i++) r[i] = Math.max(s[i] * 0.98, 0.25 * s[(i + 1) % N] + 0.5 * s[i] + 0.25 * s[(i + N - 1) % N]); }
    return r;
  };
  const end = roll * L + 0.012;
  const sk = ring(skin, end - 0.06, end + 0.025);
  const cl = ring(cloth, end - 0.085, end - 0.04);
  // [recuo da ponta, folga, sombra]: por fora de cima para baixo, vira na ponta e volta por dentro
  const prof = [[-0.058, -0.002, 0.55], [-0.0575, 0.005, 0.8], [-0.053, 0.0085, 1], [-0.04, 0.0088, 1], [-0.0275, 0.0078, 0.92], [-0.0265, 0.0072, 0.6], [-0.0255, 0.0105, 0.92], [-0.022, 0.0118, 1], [-0.008, 0.0112, 1], [-0.0015, 0.0088, 1], [0.0008, 0.0052, 0.9], [-0.001, 0.0018, 0.6], [-0.02, 0.0006, 0.3]];
  const K = prof.length;
  const pos: number[] = [], uv: number[] = [], ao: number[] = [], I: number[] = [], I1: number[] = [];
  for (let k = 0; k < K; k++)
    for (let i = 0; i <= N; i++) {
      const q = i % N, an = (q / N) * Math.PI * 2;
      const f = Math.min(1, Math.max(0, (prof[k][0] + 0.062) / 0.062));
      const base = Math.max(sk[q] + 0.0035, (cl[q] + 0.001) * (1 - f) + (sk[q] + 0.0045) * f);
      const out = k > 1 && k < 11 ? 1 : 0;
      const r = base + prof[k][1] + out * 0.0011 * Math.sin(an * 5 + k * 0.7) + out * 0.0008 * Math.sin(an * 9 - k);
      const t = end + prof[k][0] + 0.0022 * Math.sin(an * 2 + 1) + out * 0.0012 * Math.sin(an * 7 + (k > 5 ? 2 : 0));
      for (let c = 0; c < 3; c++) pos.push(a[c] + d[c] * t + (e1[c] * Math.cos(an) + e2[c] * Math.sin(an)) * r);
      // um pedaço liso das costas da camisa
      uv.push(0.67 + (i / N) * 0.17, 0.1 + (k / K) * 0.05);
      ao.push(prof[k][2]);
    }
  const quad = (o: number[], i: number, i1: number, k: number, k1: number): void => { const p = k * (N + 1) + i, q = k1 * (N + 1) + i, p1 = k * (N + 1) + i1, q1 = k1 * (N + 1) + i1; o.push(p, q, p1, p1, q, q1); };
  for (let k = 0; k < K - 1; k++) for (let i = 0; i < N; i++) quad(I, i, i + 1, k, k + 1);
  const far = [0, 2, 7, 10, 12];
  for (let k = 0; k < 4; k++) for (let i = 0; i < N; i += 4) quad(I1, i, i + 4, far[k], far[k + 1]);
  const pf = Float32Array.from(pos);
  let nor = normals(pf, I);
  const c0 = 7 * (N + 1);
  if (nor[c0 * 3] * e1[0] + nor[c0 * 3 + 1] * e1[1] + nor[c0 * 3 + 2] * e1[2] < 0) { for (const o of [I, I1]) for (let i = 0; i < o.length; i += 3) [o[i], o[i + 1]] = [o[i + 1], o[i]]; nor = normals(pf, I); }
  for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) { const p = (k * (N + 1)) * 3 + c, q = (k * (N + 1) + N) * 3 + c; nor[p] = nor[q] = (nor[p] + nor[q]) / 2; }
  // segue os mesmos ossos da pele embaixo
  const n = pf.length / 3;
  const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    let best = 9, m = 0;
    for (let v = 0; v < skin.pos.length / 3; v++) { const q = (skin.pos[v * 3] - pf[i * 3]) ** 2 + (skin.pos[v * 3 + 1] - pf[i * 3 + 1]) ** 2 + (skin.pos[v * 3 + 2] - pf[i * 3 + 2]) ** 2; if (q < best) { best = q; m = v; } }
    for (let c = 0; c < 4; c++) { si[i * 4 + c] = skin.si[m * 4 + c]; sw[i * 4 + c] = skin.sw[m * 4 + c]; }
  }
  return { id: 'dobra' + limb.s, tile: cloth.tile, hair: false, kind: KIND.cloth, rough: 0.92, pos: pf, nor, uv: Float32Array.from(uv), si, sw, ix: [Uint16Array.from(I), Uint16Array.from(I1), Uint16Array.from(I1)], ao: Float32Array.from(ao) };
}

/** peças que esta pessoa usa; `arms` é só a parte de cima, para a primeira pessoa */
export function pieces(l: Look, arms = false): string[] {
  if (arms) return ['hands', 'arms', (l.wear.find((w) => w.roll !== undefined) ?? l.wear[0]).id];
  const n = ['head', 'hands', 'trunk', 'mouth', 'eyes', 'teeth', 'lashes', `brow${l.brow.id}`, ...l.wear.map((w) => w.id)];
  return n;
}
/** `arms`: só ombro, braço e mão, para a primeira pessoa */
export function build(P: Pack, l: Look, arms = false): Shape {
  const b = bodyBase(P, l);
  const names = pieces(l, arms);
  const list = names.map((n) => P.piece.get(n)).filter((p): p is Piece => !!p);

  // tamanho certo e sola no chão
  let lo = 9;
  let hi = -9;
  for (let i = 0; i < P.head.nb && i < P.head.nu; i++) {
    lo = Math.min(lo, b[i * 3 + 1]);
    hi = Math.max(hi, b[i * 3 + 1]);
  }
  const k = l.height / (hi - lo);
  for (let i = 0; i < b.length; i++) b[i] *= k;
  let sole = lo * k;
  const placed = new Map<Piece, Float32Array>();
  for (const p of list) {
    const q = bind(p, b);
    placed.set(p, q);
    for (let i = 1; i < q.length; i += 3) sole = Math.min(sole, q[i]);
  }
  for (let i = 1; i < b.length; i += 3) b[i] -= sole;
  for (const q of placed.values()) for (let i = 1; i < q.length; i += 3) q[i] -= sole;

  const joints: Joint[] = P.head.bones.map((q) => {
    const m = (v: number[]): [number, number, number] => [0, 1, 2].map((c) => v.reduce((s, i) => s + b[i * 3 + c], 0) / v.length) as [number, number, number];
    return { n: q.n, p: q.p, at: m(q.h), tip: m(q.t) };
  });
  // manga dobrada: quanto do antebraço aparece
  const sleeve = l.wear.find((w) => w.roll !== undefined && names.includes(w.id));
  const roll = sleeve?.roll ?? 9;
  const limb = ['L', 'R'].map((q) => {
    const a = joints.find((j) => j.n === 'fore' + q)!.at, w = joints.find((j) => j.n === 'hand' + q)!.at;
    const d: V3 = [w[0] - a[0], w[1] - a[1], w[2] - a[2]];
    return { s: q, a, d, L: Math.hypot(...d) };
  });
  /** ao longo do antebraço (0 cotovelo · 1 pulso) e distância do osso */
  const along = (x: number, y: number, z: number): [number, number] => {
    const { a, d, L } = limb[x > 0 ? 0 : 1];
    const v = [x - a[0], y - a[1], z - a[2]];
    const t = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / (L * L);
    return [t, Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t)];
  };

  // a roupa esconde o corpo embaixo dela
  const hide = new Uint8Array(P.head.nu);
  for (const p of list) if (p.del && p.id !== 'oculos') p.del.forEach((v, i) => { for (let q = 0; q < 8; q++) if (v & (128 >> q)) hide[i * 8 + q] = 1; });
  // a lista da fonte vale para a roupa inteira dela: braço ou canela sem pano por perto volta a aparecer
  const near = new Set<number>(), CELL = 0.03;
  const cell = (x: number, y: number, z: number): number => (Math.floor(x / CELL) + 64) * 65536 + (Math.floor(y / CELL) + 8) * 256 + Math.floor(z / CELL) + 64;
  for (const p of list) if (p.kind === 'cloth') { const q = placed.get(p)!; for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 27; k++) near.add(cell(q[i] + ((k % 3) - 1) * CELL, q[i + 1] + ((((k / 3) | 0) % 3) - 1) * CELL, q[i + 2] + (((k / 9) | 0) - 1) * CELL)); }
  for (let v = 0; v < hide.length; v++) if (hide[v] && !near.has(cell(b[v * 3], b[v * 3 + 1], b[v * 3 + 2]))) hide[v] = 0;
  // manga curta: o braço aparece desde um pouco antes da boca dela
  if (!sleeve) for (const g of [0, 1]) {
    let end = -9;
    for (const p of list) if (p.kind === 'cloth' && p.id !== 'oculos') { const q = placed.get(p)!; for (let i = 0; i < q.length; i += 3) if (q[i] > 0 === !g) { const [t, r] = along(q[i], q[i + 1], q[i + 2]); if (r < 0.13 && t < 1.1) end = Math.max(end, t); } }
    if (end < 0.85) for (let v = 0; v < hide.length; v++) if (hide[v] && b[v * 3] > 0 === !g) { const [t, r] = along(b[v * 3], b[v * 3 + 1], b[v * 3 + 2]); if (t > end - 0.4 && r < 0.12) hide[v] = 0; }
  }
  if (sleeve) for (let v = 0; v < hide.length; v++) if (hide[v]) { const [t, r] = along(b[v * 3], b[v * 3 + 1], b[v * 3 + 2]); if (t > roll - 0.14 && r < 0.12) hide[v] = 0; }

  // normal da pele inteira de uma vez: pescoço e punho sem emenda
  const skinTri: number[] = [];
  for (const p of list) if (p.body) { const pi = p.p; const bi = p.bi; p.ix[0].forEach((v) => skinTri.push(bi[pi[v] * 3])); }
  const nb = normals(b, skinTri);

  // expressões, como deslocamento da base
  const md = MORPHS.map((n) => {
    const t = P.read(P.head.morphs.find((q) => q.n === n)!);
    const f = new Float32Array(b.length);
    if (t.ix) t.ix.forEach((v, i) => { for (let c = 0; c < 3; c++) f[v * 3 + c] = t.d[i * 3 + c] * k; });
    else f.set(t.d);
    return f;
  });

  // punho da camisa: a boca da manga fecha perto do pulso
  for (const p of list) {
    if (p.kind !== 'cloth' || p.id === sleeve?.id) continue;
    const q = placed.get(p)!;
    for (const s of ['L', 'R']) {
      const a = joints.find((j) => j.n === 'fore' + s)!.at, w = joints.find((j) => j.n === 'hand' + s)!.at;
      const d = [w[0] - a[0], w[1] - a[1], w[2] - a[2]];
      const L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      for (let i = 0; i < q.length; i += 3) {
        const v = [q[i] - a[0], q[i + 1] - a[1], q[i + 2] - a[2]];
        const t = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / L2;
        if (t < 0.62 || t > 1.35) continue;
        const e = v.map((x, c) => x - d[c] * t);
        const r = Math.hypot(e[0], e[1], e[2]);
        if (r > 0.12 || r < 0.034) continue;
        const f = Math.min(1, (t - 0.62) / 0.3);
        const to = r + (0.034 + (r - 0.034) * 0.5 - r) * f * f * (3 - 2 * f);
        for (let c = 0; c < 3; c++) q[i + c] = a[c] + d[c] * t + (e[c] * to) / r;
      }
    }
  }

  // pálpebra por fora do globo do olho, em qualquer rosto
  const eyeP = list.find((p) => p.kind === 'eye'), headP = list.find((p) => p.id === 'head');
  if (eyeP && headP) for (const g of [1, -1]) {
    const e = placed.get(eyeP)!, q = placed.get(headP)!, c = joints.find((j) => j.n === (g > 0 ? 'eyeL' : 'eyeR'))!.at;
    let R = 0, n = 0;
    for (let i = 0; i < e.length; i += 3) if (e[i] * g > 0) { R += Math.hypot(e[i] - c[0], e[i + 1] - c[1], e[i + 2] - c[2]); n++; }
    R = R / n + 0.0013;
    for (let i = 0; i < q.length; i += 3) {
      const x = q[i] - c[0], y = q[i + 1] - c[1], z = q[i + 2] - c[2], r = Math.hypot(x, y, z);
      if (z < R * 0.25 || r >= R || r < R * 0.6) continue;
      q[i] = c[0] + (x * R) / r; q[i + 1] = c[1] + (y * R) / r; q[i + 2] = c[2] + (z * R) / r;
    }
  }

  // roupa de trabalho: camisa para dentro, bermuda
  const vest = arms ? null : vestir(l, list, placed, joints);
  if (vest) for (let v = 0; v < hide.length; v++) if (hide[v] && vest.pele(b[v * 3 + 1])) hide[v] = 0;

  // o corpo coberto encolhe um pouco, para a pele não furar o pano
  for (const p of list) if (p.body) {
    const q = placed.get(p)!, bi = p.bi;
    for (let i = 0; i < q.length / 3; i++) { const v = bi[i * 3]; if (hide[v]) for (let c = 0; c < 3; c++) q[i * 3 + c] -= nb[v * 3 + c] * 0.013; }
  }

  const parts: Part[] = [];
  for (const p of list) {
    const q = placed.get(p)!;
    const pi = p.p;
    const tri0 = p.id === 'oculos' ? orient(p.ix[0], pi, q) : p.ix[0];
    const nor = p.body ? bindN(nb, p.bi, p.n) : normals(q, tri0, pi);
    const uv = Float32Array.from(p.uv, (v) => v / 4095);
    let ix = [tri0, ...p.ix.slice(1)];
    if (p.body) {
      const bi = p.bi;
      ix = ix.map((a) => {
        const o: number[] = [];
        for (let i = 0; i < a.length; i += 3) if (!(hide[bi[pi[a[i]] * 3]] && hide[bi[pi[a[i + 1]] * 3]] && hide[bi[pi[a[i + 2]] * 3]])) o.push(a[i], a[i + 1], a[i + 2]);
        return Uint16Array.from(o);
      });
    }
    if (p.id === sleeve?.id) {
      // corta a manga na dobra
      const cut = Uint8Array.from({ length: p.n }, (_, i) => { const [t, r] = along(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); return t > roll && r < 0.14 ? 1 : 0; });
      ix = ix.map((a) => keep(a, (v) => !cut[pi[v]]));
    }
    const corte = vest?.corta.get(p.id);
    if (corte) ix = ix.map((a) => { const o: number[] = []; for (let i = 0; i < a.length; i += 3) if (!(corte[pi[a[i]]] && corte[pi[a[i + 1]]] && corte[pi[a[i + 2]]])) o.push(a[i], a[i + 1], a[i + 2]); return Uint16Array.from(o); });
    const face = p.id === 'head' || p.kind === 'mouth' || p.kind === 'teeth' || p.id === 'lashes' || p.id.startsWith('brow');
    const kind = p.kind === 'skin' ? KIND.skin : p.kind === 'eye' ? KIND.eye : p.kind === 'mouth' || p.kind === 'teeth' ? KIND.mouth : p.kind === 'hair' ? KIND.hair : KIND.cloth;
    if (p.id === 'oculos') uv.fill(0.5); // uma cor só
    let shade: Float32Array | undefined;
    if (p.kind === 'eye') { eyeNormals(q, nor, joints); shade = eyeShade(q, joints); }
    parts.push({
      id: p.id, tile: p.id, hair: p.kind === 'hair', kind,
      rough: p.id === 'oculos' ? 0.3 : p.id === 'shoes' || p.id.startsWith('bota') ? 0.5 : p.kind === 'cloth' ? 0.92 : p.kind === 'teeth' ? 0.3 : p.id === 'arms' || p.id === 'trunk' ? 0.72 : p.id === 'hands' ? 0.64 : 0.5,
      pos: pick3(q, pi), nor: pick3(nor, pi), uv, si: pick4(p.si, pi), sw: pick4(p.sw, pi), ix, ao: shade && Float32Array.from(pi, (v) => shade![v]),
      morph: face ? md.map((m) => { const r = pick3(bind(p, m, false), pi); return r.some((v) => Math.abs(v) > 1e-5) ? r : null; }) : undefined,
    });
  }
  for (const p of parts) if (p.id === 'trunk' || p.id === 'arms') tuck(p, parts.filter((c) => c.kind === KIND.cloth && !c.hair && c.id !== 'oculos'));
  if (sleeve) {
    const cloth = parts.find((p) => p.id === sleeve.id)!, sk = parts.find((p) => p.id === (arms ? 'arms' : 'trunk'))!;
    for (const q of limb) parts.push(cuff(q, roll, sk, cloth));
  }
  if (arms) {
    // a camisa fica inteira: quem olha para baixo vê o próprio peito, não uma manga cortada
    return { parts: parts.map(compact), joints, height: l.height, base: b };
  }
  // cílio de baixo quase não se vê
  const la = parts.find((p) => p.id === 'lashes');
  if (la) la.ix = la.ix.map((a) => {
    const y = joints.find((j) => j.n === 'eyeL')!.at[1];
    const o: number[] = [];
    for (let i = 0; i < a.length; i += 3) if (la.pos[a[i] * 3 + 1] + la.pos[a[i + 1] * 3 + 1] + la.pos[a[i + 2] * 3 + 1] > y * 3) o.push(a[i], a[i + 1], a[i + 2]);
    return Uint16Array.from(o);
  });
  const head = parts.find((p) => p.id === 'head')!;
  const hb = joints.findIndex((j) => j.n === 'head');
  if (l.beard) parts.push(...cards(head, l.beard));
  const c = l.cap ? capGeo(head, joints[hb].at, hb) : null;
  const borda = l.kit?.capacete ? bordaCapacete(head) : null;
  // cabelo e sobrancelha em fios; a peça pronta da sobrancelha só diz onde ela fica
  const hp = P.piece.get('head')!, earV = new Set(P.target('earSize+')?.ix ?? []);
  const isEar = Uint8Array.from(hp.p, (v) => (earV.has(hp.bi[v * 3]) ? 1 : 0));
  const br = parts.findIndex((p) => p.id.startsWith('brow'));
  const f = fios(head, (v) => isEar[v] === 1, joints, l, br < 0 ? null : parts[br], parts.find((p) => p.id === 'oculos') ?? null, c ? c.rim : borda);
  if (br >= 0) parts.splice(br, 1);
  parts.push(...f.parts);
  if (c) {
    parts.push(c.part);
    // o cabelo que ficaria dentro do boné sai
    for (const p of parts) if (p.id === 'fios') { p.ix = p.ix.map((a) => c.clip(p.pos, a)); c.press(p.pos); }
    c.shade(head);
  }
  if (borda) for (const p of parts) if (p.id === 'fios') p.ix = p.ix.map((a) => { const o: number[] = []; for (let i = 0; i < a.length; i += 3) if ([0, 1, 2].some((k) => borda([p.pos[a[i + k] * 3], p.pos[a[i + k] * 3 + 1], p.pos[a[i + k] * 3 + 2]]) < 0.012)) o.push(a[i], a[i + 1], a[i + 2]); return Uint16Array.from(o); });
  const K = vest ? kit(parts, joints, l, vest.cintura) : undefined;
  return { parts: parts.map(compact), joints, height: l.height, base: b, raiz: f.raiz, kit: K };
}
function bindN(nb: Float32Array, bi: Uint16Array, n: number): Float32Array {
  const o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = nb[bi[i * 3] * 3 + c];
  return o;
}
/** o olho brilha como uma bola molhada, não como a íris funda */
function eyeNormals(q: Float32Array, nor: Float32Array, j: Joint[]): void {
  const L = j.find((v) => v.n === 'eyeL')!.at;
  const R = j.find((v) => v.n === 'eyeR')!.at;
  for (let i = 0; i < q.length; i += 3) {
    const c = q[i] > 0 ? L : R;
    const x = q[i] - c[0], y = q[i + 1] - c[1], z = q[i + 2] - c[2];
    const d = Math.hypot(x, y, z) || 1;
    nor[i] = x / d;
    nor[i + 1] = y / d;
    nor[i + 2] = z / d;
  }
}
/** sombra da pálpebra no alto do globo e nos cantos: o branco nunca fica aceso */
function eyeShade(q: Float32Array, j: Joint[]): Float32Array {
  const L = j.find((v) => v.n === 'eyeL')!.at, R = j.find((v) => v.n === 'eyeR')!.at, o = new Float32Array(q.length / 3);
  for (let i = 0; i < o.length; i++) {
    const c = q[i * 3] > 0 ? L : R, x = q[i * 3] - c[0], y = q[i * 3 + 1] - c[1], z = q[i * 3 + 2] - c[2], r = Math.hypot(x, y, z) || 1;
    const up = cl((y / r - 0.06) / 0.34), side = cl((Math.abs(x / r) - 0.36) / 0.4), low = cl((-y / r - 0.24) / 0.3);
    o[i] = (1 - 0.6 * up * up * (3 - 2 * up)) * (1 - 0.42 * side) * (1 - 0.2 * low);
  }
  return o;
}
