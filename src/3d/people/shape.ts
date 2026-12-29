/* ============================================================
 *  GENTE — FORMA: do visual (look.ts) para a malha. Corpo, cabeça, mãos, olhos, dentes, roupa, cabelo, boné e
 *  bigode saem numa malha só, presa aos ossos, com dois grupos: o que é cheio e o que tem fio (transparência).
 *  Só conta, sem tela: pode rodar num worker.
 * ============================================================ */
import { cards } from './beard';
import { capGeo } from './cap';
import type { Pack, PieceD } from './data';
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
}
const cl = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));

/** quanto de cada ajuste entra */
export function weights(l: Look): [string, number][] {
  const o: [string, number][] = [];
  const s = l.sex;
  const old = cl((l.age - 25) / 62);
  const mus = cl(l.muscle);
  const w = cl(l.weight);
  for (const [a, k] of [['y', 1 - old], ['o', old]] as const) {
    if (k < 0.01) continue;
    (['ca', 'af', 'as'] as const).forEach((r, i) => o.push([`${r}-${s}-${a}`, k * l.mix[i]]));
    const min = cl(1 - w * 2);
    const max = cl(w * 2 - 1);
    const avg = 1 - min - max;
    o.push([`u-${s}-${a}-vi`, k * min], [`u-${s}-${a}-vv`, k * avg * (1 - mus)], [`u-${s}-${a}-va`, k * max * (1 - mus)], [`u-${s}-${a}-av`, k * avg * mus], [`u-${s}-${a}-aa`, k * max * mus]);
  }
  const h = l.height - (s === 'm' ? 1.74 : 1.62);
  o.push([`h-${s}-${h < 0 ? 'min' : 'max'}`, cl(Math.abs(h) * 1.6, 0, 0.35)]);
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
function bind(P: Pack, p: PieceD, b: Float32Array, off = true): Float32Array {
  const bi = P.u16(p.bi);
  const o = new Float32Array(p.n * 3);
  if (p.body) {
    for (let i = 0; i < p.n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = b[bi[i * 3] * 3 + c];
    return o;
  }
  const bw = P.i16(p.bw!);
  const bo = P.i16(p.bo!);
  const sc = p.sc!.map(([a, q, d], c) => (off ? Math.abs(b[a * 3 + c] - b[q * 3 + c]) / d / 50000 : 0));
  for (let i = 0; i < p.n; i++)
    for (let c = 0; c < 3; c++) {
      let v = bo[i * 3 + c] * sc[c];
      for (let k = 0; k < 3; k++) v += (bw[i * 3 + k] / 8192) * b[bi[i * 3 + k] * 3 + c];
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

export function build(P: Pack, l: Look): Shape {
  const b = bodyBase(P, l);
  const names = ['head', 'hands', 'trunk', 'mouth', 'eyes', 'teeth', 'lashes', `brow${l.brow.id}`, ...l.wear.map((w) => w.id)];
  if (l.hair) names.push(l.hair.id);
  const list = names.map((n) => P.piece.get(n)).filter((p): p is PieceD => !!p);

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
  const placed = new Map<PieceD, Float32Array>();
  for (const p of list) {
    const q = bind(P, p, b);
    placed.set(p, q);
    for (let i = 1; i < q.length; i += 3) sole = Math.min(sole, q[i]);
  }
  for (let i = 1; i < b.length; i += 3) b[i] -= sole;
  for (const q of placed.values()) for (let i = 1; i < q.length; i += 3) q[i] -= sole;

  // a roupa esconde o corpo embaixo dela
  const hide = new Uint8Array(P.head.nu);
  for (const p of list) if (p.del) P.u8(p.del).forEach((v, i) => { for (let q = 0; q < 8; q++) if (v & (128 >> q)) hide[i * 8 + q] = 1; });

  // normal da pele inteira de uma vez: pescoço e punho sem emenda
  const skinTri: number[] = [];
  for (const p of list) if (p.body) { const pi = P.u16(p.p); const bi = P.u16(p.bi); P.u16(p.ix[0]).forEach((v) => skinTri.push(bi[pi[v] * 3])); }
  const nb = normals(b, skinTri);

  // expressões, como deslocamento da base
  const md = MORPHS.map((n) => {
    const t = P.read(P.head.morphs.find((q) => q.n === n)!);
    const f = new Float32Array(b.length);
    if (t.ix) t.ix.forEach((v, i) => { for (let c = 0; c < 3; c++) f[v * 3 + c] = t.d[i * 3 + c] * k; });
    else f.set(t.d);
    return f;
  });
  const joints: Joint[] = P.head.bones.map((q) => {
    const m = (v: number[]): [number, number, number] => [0, 1, 2].map((c) => v.reduce((s, i) => s + b[i * 3 + c], 0) / v.length) as [number, number, number];
    return { n: q.n, p: q.p, at: m(q.h), tip: m(q.t) };
  });

  const parts: Part[] = [];
  for (const p of list) {
    const q = placed.get(p)!;
    const pi = P.u16(p.p);
    const tri0 = P.u16(p.ix[0]);
    const nor = p.body ? bindN(nb, P.u16(p.bi), p.n) : normals(q, tri0, pi);
    const uv = Float32Array.from(P.u16(p.uv), (v) => v / 65535);
    let ix = p.ix.map((a) => P.u16(a));
    if (p.body) {
      const bi = P.u16(p.bi);
      ix = ix.map((a) => {
        const o: number[] = [];
        for (let i = 0; i < a.length; i += 3) if (!(hide[bi[pi[a[i]] * 3]] && hide[bi[pi[a[i + 1]] * 3]] && hide[bi[pi[a[i + 2]] * 3]])) o.push(a[i], a[i + 1], a[i + 2]);
        return Uint16Array.from(o);
      });
    }
    const face = p.id === 'head' || p.kind === 'mouth' || p.kind === 'teeth' || p.id === 'lashes' || p.id.startsWith('brow');
    const kind = p.kind === 'skin' ? KIND.skin : p.kind === 'eye' ? KIND.eye : p.kind === 'mouth' || p.kind === 'teeth' ? KIND.mouth : p.kind === 'hair' ? KIND.hair : KIND.cloth;
    if (p.kind === 'eye') eyeNormals(q, nor, joints);
    parts.push({
      id: p.id, tile: p.id, hair: p.kind === 'hair', kind,
      rough: p.id === 'shoes' ? 0.5 : p.kind === 'cloth' ? 0.92 : p.kind === 'teeth' ? 0.3 : 0.5,
      pos: pick3(q, pi), nor: pick3(nor, pi), uv, si: pick4(P.u8(p.si), pi), sw: pick4(P.u8(p.sw), pi), ix,
      morph: face ? md.map((m) => { const r = pick3(bind(P, p, m, false), pi); return r.some((v) => Math.abs(v) > 1e-5) ? r : null; }) : undefined,
    });
  }
  const head = parts.find((p) => p.id === 'head')!;
  const hb = joints.findIndex((j) => j.n === 'head');
  if (l.beard) parts.push(...cards(head, l.beard));
  if (l.cap) {
    const c = capGeo(head, joints[hb].at, hb);
    parts.push(c.part);
    // o cabelo que ficaria dentro do boné sai
    for (const p of parts) if (l.hair && p.id === l.hair.id) { p.ix = p.ix.map((a) => c.clip(p.pos, a)); c.press(p.pos); }
  }
  return { parts, joints, height: l.height, base: b };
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
