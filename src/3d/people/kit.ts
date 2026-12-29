/* ============================================================
 *  GENTE — ROUPA DE TRABALHO NA ESTRADA: colete refletivo, macacão com faixas, capacete, cinto de utilidades, bolsos,
 *  mochila, luva e bermuda. Tudo desenho nosso, medido na roupa que a pessoa já veste (não há peça pronta).
 *   vestir()  antes de montar: camisa para dentro da calça, calça vira bermuda
 *   kit()     depois: soma as peças; cada uma tem um pedaço do mesmo desenho da pessoa (uma chamada só)
 *  A transparência do desenho diz o que é: 255 pano · perto de 170 faixa refletiva (acende no farol) · 0 recortado.
 * ============================================================ */
import type { Piece } from './data';
import { faceAt } from './cap';
import type { Look } from './look';
import { KIND, type Joint, type Part } from './shape';
import { canvas, clamp, cloud, sorte, st, type Ctx, type Ink, type V3 } from './tinta';

export interface Kit {
  /** colete: cor, vivo, bolsos na frente, escrito nas costas */
  colete?: { a: string; vivo: string; bolsos?: boolean; nome?: [string, string] };
  /** cinto: couro de passeio ou de utilidades */
  cinto?: { a: string; util?: boolean };
  capacete?: string;
  mochila?: { a: string; b: string };
  luva?: string;
  bermuda?: boolean;
  /** camisa e calça da mesma cor viram macacão, com faixa refletiva, elástico na cintura e zíper */
  macacao?: boolean;
  /** bolso lateral na coxa */
  cargo?: boolean;
  meia?: string;
  /** gravata e platina: farda do motorista do ônibus */
  gravata?: string;
  /** pano sujo de graxa e terra, de 0 a 1 */
  sujo?: number;
}
/** desenho de uma peça do kit */
export interface Tile { id: string; w: number; h: number; draw(x: Ctx, w: number, h: number): void }
export interface KitR { tiles: Tile[]; ink: Map<string, Ink> }
export const FAIXA = 170;

const rgb = (h: string): V3 => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (h: string, k = 1): string => `rgb(${rgb(h).map((v) => Math.min(255, Math.round(v * k))).join(',')})`;
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mad = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const at = (j: Joint[], n: string): V3 => j.find((q) => q.n === n)!.at;
const CALCAS = ['jeans', 'jeansf', 'calca', 'macacao'], BLUSAS = ['shirt', 'work', 'tee', 'teef', 'jaqueta', 'sueter', 'camisetam'];

/** antes de montar: mexe nos pontos da roupa e diz o que cortar e onde a pele volta a aparecer */
export function vestir(l: Look, list: Piece[], placed: Map<Piece, Float32Array>, j: Joint[]): { corta: Map<string, Uint8Array>; pele: (y: number) => boolean; cintura: number } | null {
  const K = l.kit;
  if (!K) return null;
  const corta = new Map<string, Uint8Array>();
  const pants = list.find((p) => CALCAS.includes(p.id)), top = list.find((p) => BLUSAS.includes(p.id));
  let cintura = at(j, 'hips')[1], barra = -9, cano = 0;
  for (const p of list) if (/^(bota|botaf|shoes)$/.test(p.id)) { const q = placed.get(p)!; for (let i = 1; i < q.length; i += 3) cano = Math.max(cano, q[i]); }
  if (pants) {
    const q = placed.get(pants)!, N = 24;
    let zc = 0, n = 0, hi = -9;
    for (let i = 0; i < q.length; i += 3) hi = Math.max(hi, q[i + 1]);
    for (let i = 0; i < q.length; i += 3) if (q[i + 1] > hi - 0.08) { zc += q[i + 2]; n++; }
    zc /= n;
    const bin = (x: number, z: number): number => Math.floor(((Math.atan2(x, z - zc) / (2 * Math.PI)) * N + N * 1.5) % N);
    const ytop = new Float32Array(N).fill(-9), rad = new Float32Array(N);
    for (let i = 0; i < q.length; i += 3) { const b = bin(q[i], q[i + 2]); ytop[b] = Math.max(ytop[b], q[i + 1]); }
    cintura = Math.min(...[...ytop].filter((v) => v > hi - 0.12)) - 0.024;
    for (let i = 0; i < q.length; i += 3) if (Math.abs(q[i + 1] - cintura) < 0.035) { const b = bin(q[i], q[i + 2]); rad[b] = Math.max(rad[b], Math.hypot(q[i], q[i + 2] - zc)); }
    for (let k = 0; k < 6; k++) for (let b = 0; b < N; b++) if (!rad[b]) rad[b] = Math.max(rad[(b + 1) % N], rad[(b + N - 1) % N]);
    if (top && (K.cinto || K.macacao)) {
      // camisa para dentro: fecha na cintura, com um pouco de pano sobrando em cima
      const s = placed.get(top)!, cut = new Uint8Array(s.length / 3), sx = at(j, 'armL')[0];
      for (let i = 0; i < s.length; i += 3) {
        const y = s[i + 1], r = Math.hypot(s[i], s[i + 2] - zc);
        if (Math.abs(s[i]) > sx * 1.35 || y > cintura + 0.1) continue;
        const f = (Math.atan2(s[i], s[i + 2] - zc) / (2 * Math.PI)) * N + N * 1.5 - 0.5, b = Math.floor(f), t = f - b, rt = rad[b % N] * (1 - t) + rad[(b + 1) % N] * t;
        const k = 1 - st(cintura + 0.012, cintura + 0.1, y), n2 = r + (Math.min(r, rt + 0.003 + 0.02 * (1 - k)) - r) * k;
        if (y < cintura - 0.004) cut[i / 3] = 1;
        s[i] *= n2 / r;
        s[i + 2] = zc + ((s[i + 2] - zc) * n2) / r;
        s[i + 1] = Math.max(y, cintura - 0.006);
      }
      corta.set(top.id, cut);
    }
    if (K.bermuda) {
      const cut = new Uint8Array(q.length / 3);
      barra = at(j, 'calfL')[1] + 0.035;
      for (let i = 0; i < q.length; i += 3) {
        const g = q[i] > 0 ? 'L' : 'R', a = at(j, 'leg' + g), b = at(j, 'calf' + g), y = q[i + 1], t = clamp((a[1] - y) / (a[1] - b[1]));
        const cx = a[0] + (b[0] - a[0]) * t, cz = a[2] + (b[2] - a[2]) * t;
        const f = 1 + 0.17 * (1 - st(barra, a[1] - 0.06, y)) + 0.012 * Math.sin(Math.atan2(q[i] - cx, q[i + 2] - cz) * 5) * (1 - st(barra, barra + 0.12, y));
        if (y < a[1] - 0.05) { const x = cx + (q[i] - cx) * f, s = Math.sign(cx); q[i] = x * s < 0.006 ? 0.006 * s : x; q[i + 2] = cz + (q[i + 2] - cz) * f; }
        if (y < barra) { cut[i / 3] = 1; q[i + 1] = barra; }
      }
      corta.set(pants.id, cut);
    }
  }
  return { corta, pele: (y) => y < barra + 0.07 && y > cano - 0.03, cintura };
}

/** superfície da roupa para medir: onde um raio encosta nela e que ossos mandam ali */
interface Toque { p: V3; n: V3; w: Map<number, number> }
class Pano {
  private t: number[] = [];
  private ref: [Part, number][] = [];
  constructor(ps: Part[], ok: (p: Part, v: number) => boolean) {
    for (const p of ps) for (let i = 0; i < p.ix[0].length; i += 3) {
      const q = [p.ix[0][i], p.ix[0][i + 1], p.ix[0][i + 2]];
      if (!q.every((v) => ok(p, v))) continue;
      for (const v of q) this.t.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]);
      this.ref.push([p, i]);
    }
  }
  raio(o: V3, d: V3): Toque | null {
    const T = this.t;
    let best = 1e9, bi = -1, bu = 0, bv = 0;
    for (let i = 0, k = 0; i < T.length; i += 9, k++) {
      const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-10 && det < 1e-10) continue;
      const sx = o[0] - T[i], sy = o[1] - T[i + 1], sz = o[2] - T[i + 2], u = (sx * px + sy * py + sz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (t > 0 && t < best) { best = t; bi = k; bu = u; bv = v; }
    }
    if (bi < 0) return null;
    const [p, i] = this.ref[bi], w = new Map<number, number>(), n: V3 = [0, 0, 0];
    [1 - bu - bv, bu, bv].forEach((k, c) => {
      const v = p.ix[0][i + c];
      for (let m = 0; m < 4; m++) if (p.sw[v * 4 + m]) w.set(p.si[v * 4 + m], (w.get(p.si[v * 4 + m]) ?? 0) + (p.sw[v * 4 + m] / 255) * k);
      for (let m = 0; m < 3; m++) n[m] += p.nor[v * 3 + m] * k;
    });
    return { p: mad(o, d, best), n: norm(n), w };
  }
}
type Osso = Map<number, number>;
type Uv = (f: number, a: number, b: number) => [number, number];
/** malha em construção */
class Obra {
  P: number[] = []; U: number[] = []; W: Osso[] = []; A: number[] = []; I: number[][] = [[], [], []];
  v(p: V3, uv: [number, number], w: Osso, ao = 1): number { this.P.push(...p); this.U.push(...uv); this.W.push(w); this.A.push(ao); return this.W.length - 1; }
  /** grade de (n+1)×(m+1) pontos; os níveis de longe pulam linhas e colunas (0 = some) */
  grade(n: number, m: number, f: (i: number, j: number) => number, pulo = [1, 2, 4]): void {
    const g: number[] = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) g.push(f(i, j));
    pulo.forEach((s, k) => {
      if (s) for (let j = 0; j < m; j += s) for (let i = 0; i < n; i += s) {
        const i1 = Math.min(n, i + s), j1 = Math.min(m, j + s), a = g[j * (n + 1) + i], b = g[j * (n + 1) + i1], c = g[j1 * (n + 1) + i], d = g[j1 * (n + 1) + i1];
        this.I[k].push(a, b, c, b, d, c);
      }
    });
  }
  /** caixa de cantos redondos: `uv` dá o lugar no desenho por face (0 frente 1 trás 2 direita 3 esquerda 4 cima 5 baixo) */
  caixa(c: V3, ax: [V3, V3, V3], h: V3, w: Osso, uv: Uv, round = 5, seg = 4, molda?: (q: V3) => V3): void {
    const F: [number, number, number, number][] = [[2, 1, 0, 1], [2, -1, 0, 1], [0, 1, 2, 1], [0, -1, 2, 1], [1, 1, 0, 2], [1, -1, 0, 2]];
    // pontos juntos na quina: o canto fica redondo sem gastar triângulo no meio
    const e = (v: number): number => Math.sign(v) * (1 - (1 - Math.abs(v)) ** 1.7);
    F.forEach(([k, s, a, b], n) => this.grade(seg, seg, (i, j) => {
      const q: V3 = [0, 0, 0];
      q[k] = s; q[a] = e((i / seg) * 2 - 1); q[b] = e((j / seg) * 2 - 1);
      const l = (Math.abs(q[0]) ** round + Math.abs(q[1]) ** round + Math.abs(q[2]) ** round) ** (1 / round);
      let r: V3 = [q[0] / l, q[1] / l, q[2] / l];
      if (molda) r = molda(r);
      return this.v(mad(mad(mad(c, ax[0], r[0] * h[0]), ax[1], r[1] * h[1]), ax[2], r[2] * h[2]), uv(n, i / seg, j / seg), w, 0.82 + 0.18 * (r[1] * 0.5 + 0.5));
    }));
  }
  part(id: string, rough: number, tile = id): Part {
    const n = this.W.length, pos = Float32Array.from(this.P), nor = new Float32Array(n * 3), key = new Map<string, number>(), g = new Int32Array(n), acc: number[] = [];
    // normal somada por lugar, não por vértice: a emenda do desenho não aparece
    for (let i = 0; i < n; i++) {
      const k = [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 4e3)).join();
      let q = key.get(k);
      if (q === undefined) { key.set(k, (q = acc.length / 3)); acc.push(0, 0, 0); }
      g[i] = q;
    }
    const I = this.I[0], v = (i: number): V3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    for (let t = 0; t < I.length; t += 3) { const a = v(I[t]), x = cross(sub(v(I[t + 1]), a), sub(v(I[t + 2]), a)); for (let c = 0; c < 3; c++) for (let m = 0; m < 3; m++) acc[g[I[t + c]] * 3 + m] += x[m]; }
    for (let i = 0; i < n; i++) nor.set(norm([acc[g[i] * 3], acc[g[i] * 3 + 1], acc[g[i] * 3 + 2]]), i * 3);
    const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
    this.W.forEach((w, i) => {
      const l = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0);
      let left = 255;
      l.forEach(([b, k], c) => { const z = c === l.length - 1 ? left : Math.round((k / s) * 255); si[i * 4 + c] = b; sw[i * 4 + c] = z; left -= z; });
    });
    return { id, tile, hair: false, kind: KIND.cloth, rough, pos, nor, uv: Float32Array.from(this.U), si, sw, ix: this.I.map((q) => Uint16Array.from(q)), ao: Float32Array.from(this.A) };
  }
}

/** brasão nosso: escudo com a estrada subindo entre duas serras e uma estrela */
export function brasao(x: Ctx, cx: number, cy: number, r: number): void {
  x.save();
  x.translate(cx, cy);
  x.scale(r / 50, r / 50);
  const shield = (k: number): void => { x.beginPath(); x.moveTo(0, -50 * k); x.quadraticCurveTo(20 * k, -40 * k, 42 * k, -42 * k); x.quadraticCurveTo(48 * k, 18 * k, 0, 50 * k); x.quadraticCurveTo(-48 * k, 18 * k, -42 * k, -42 * k); x.quadraticCurveTo(-20 * k, -40 * k, 0, -50 * k); x.closePath(); };
  shield(1); x.fillStyle = '#c2a45a'; x.fill();
  shield(0.86); x.fillStyle = '#1f2c44'; x.fill();
  x.clip();
  x.fillStyle = '#5d7f5a'; x.beginPath(); for (const [a, b] of [[-50, 50], [-50, 2], [-20, -12], [0, 6], [20, -12], [50, 2], [50, 50]]) x.lineTo(a, b); x.fill();
  x.fillStyle = '#2a2d33'; x.beginPath(); for (const [a, b] of [[-20, 50], [-3, 2], [3, 2], [20, 50]]) x.lineTo(a, b); x.fill();
  x.fillStyle = '#e8dcae'; for (const [a, b, w] of [[8, 14, 1.4], [19, 27, 2.2], [33, 44, 3]]) x.fillRect(-w / 2, a, w, b - a);
  x.fillStyle = '#e2c878'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - 1.571, q = i % 2 ? 4.5 : 11; x.lineTo(Math.cos(a) * q, -25 + Math.sin(a) * q); } x.fill();
  x.restore();
}
/** muda só a cor (a transparência fica): trama, uso e sujeira */
function trama(x: Ctx, w: number, h: number, f: (u: number, v: number, r: number) => number): void {
  w = Math.round(w); h = Math.round(h);
  const im = x.getImageData(0, 0, w, h), d = im.data, rnd = sorte(77);
  for (let i = 0; i < w * h; i++) { if (!d[i * 4 + 3]) continue; const k = f((i % w) / w, Math.floor(i / w) / h, rnd()); for (let c = 0; c < 3; c++) d[i * 4 + c] *= k; }
  x.putImageData(im, 0, 0);
}
/** pinta uma faixa refletiva onde o caminho passa */
function faixa(x: Ctx, cor: string, path: () => void): void {
  const c = rgb(cor);
  x.save();
  x.beginPath(); path();
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fill();
  x.globalCompositeOperation = 'source-over'; x.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${FAIXA / 255})`; x.fill();
  x.restore();
}
const PRATA = '#c6c9c7';

export function kit(parts: Part[], j: Joint[], l: Look, cintura: number): KitR {
  const K = l.kit!, tiles: Tile[] = [], inks = new Map<string, Ink>();
  const top = parts.find((p) => BLUSAS.includes(p.id)), pants = parts.find((p) => CALCAS.includes(p.id));
  const corDe = (p: Part): string => l.wear.find((w) => w.id === p.id)!.a;
  const armB = new Set(j.map((q, i) => (/^(arm|armT|fore|foreT|hand|f\d)/.test(q.n) ? i : -1)).filter((i) => i >= 0));
  const armW = (p: Part, v: number): number => { let s = 0; for (let m = 0; m < 4; m++) if (armB.has(p.si[v * 4 + m])) s += p.sw[v * 4 + m]; return s / 255; };
  const [sx, sy] = at(j, 'armL'), hy = at(j, 'hips')[1], ny = at(j, 'neck')[1], kn = at(j, 'calfL')[1], an = at(j, 'footL')[1];
  const corpo = new Pano([top, pants].filter((p): p is Part => !!p), (p, v) => armW(p, v) < 0.5);
  const eixo = at(j, 'spine')[2];
  const so = (n: string): Osso => new Map([[j.findIndex((q) => q.n === n), 1]]);

  /** casca: o tronco da blusa afastado e alisado, com um desenho de frente e outro de costas; o recorte vem do desenho */
  type Pinta = (x: Ctx, X: (m: number) => number, Y: (m: number) => number, s: number, back: boolean) => void;
  const casca = (id: string, off: number, soft: number, y0: number, rough: number, draw: Pinta): ((x: number, y: number, back: boolean) => [number, number]) => {
    const p = top!, n = p.pos.length / 3, key = new Map<string, number>(), g = new Int32Array(n);
    for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(p.pos[i * 3 + c] * 5e3)).join(); if (!key.has(k)) key.set(k, key.size); g[i] = key.get(k)!; }
    const c = key.size, Q = new Float32Array(c * 3), N = new Float32Array(c * 3), H = new Float32Array(c * 3), nb: Set<number>[] = Array.from({ length: c }, () => new Set());
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { Q[g[i] * 3 + k] = p.pos[i * 3 + k]; N[g[i] * 3 + k] = p.nor[i * 3 + k]; }
    const I = p.ix[0];
    for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = g[I[t + k]], b = g[I[t + ((k + 1) % 3)]]; nb[a].add(b); nb[b].add(a); }
    for (let i = 0; i < c * 3; i++) H[i] = Q[i] + N[i] * off;
    for (let q = 0; q < soft; q++) {
      const o = H.slice();
      for (let i = 0; i < c; i++) {
        if (!nb[i].size) continue;
        for (let k = 0; k < 3; k++) { let m = 0; for (const b of nb[i]) m += o[b * 3 + k]; H[i * 3 + k] = o[i * 3 + k] * 0.4 + (m / nb[i].size) * 0.6; }
        // nunca entra na blusa
        let d = 0;
        for (let k = 0; k < 3; k++) d += (H[i * 3 + k] - Q[i * 3 + k]) * N[i * 3 + k];
        if (d < off * 0.75) for (let k = 0; k < 3; k++) H[i * 3 + k] += N[i * 3 + k] * (off * 0.75 - d);
      }
    }
    let W = 0, y1 = -9;
    const ok = (v: number): boolean => armW(p, v) < 0.72 && Math.abs(p.pos[v * 3]) < sx * 1.3 && p.pos[v * 3 + 1] > y0 - 0.03;
    for (let i = 0; i < n; i++) if (ok(i)) { W = Math.max(W, Math.abs(H[g[i] * 3])); y1 = Math.max(y1, H[g[i] * 3 + 1]); }
    W += 0.012; y1 += 0.012;
    const yb = y0 - 0.02;
    const uv = (x: number, y: number, back: boolean): [number, number] => [(back ? 0.5 : 0) + ((back ? -x : x) + W) / (4 * W), (y1 - y) / (y1 - yb)];
    const map = new Map<number, number>(), pos: number[] = [], U: number[] = [], src: number[] = [];
    const put = (v: number, back: boolean): number => {
      const k = v * 2 + (back ? 1 : 0);
      let o = map.get(k);
      if (o === undefined) { map.set(k, (o = src.length)); src.push(v); const h = g[v] * 3; pos.push(H[h], H[h + 1], H[h + 2]); U.push(...uv(H[h], H[h + 1], back)); }
      return o;
    };
    // frente e costas se separam na costura do lado
    const ix = p.ix.map((a) => {
      const o: number[] = [];
      for (let t = 0; t < a.length; t += 3) { const q = [a[t], a[t + 1], a[t + 2]]; if (q.every(ok)) { const back = (H[g[q[0]] * 3 + 2] + H[g[q[1]] * 3 + 2] + H[g[q[2]] * 3 + 2]) / 3 < eixo - 0.005; o.push(...q.map((v) => put(v, back))); } }
      return Uint16Array.from(o);
    });
    const m = src.length, nor = new Float32Array(m * 3), acc = new Float32Array(c * 3), si = new Uint8Array(m * 4), sw = new Uint8Array(m * 4), J = ix[0];
    const P3 = (i: number): V3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    for (let t = 0; t < J.length; t += 3) { const a = P3(J[t]), f = cross(sub(P3(J[t + 1]), a), sub(P3(J[t + 2]), a)); for (let q = 0; q < 3; q++) for (let k = 0; k < 3; k++) acc[g[src[J[t + q]]] * 3 + k] += f[k]; }
    src.forEach((v, i) => { const h = g[v] * 3; nor.set(norm([acc[h], acc[h + 1], acc[h + 2]]), i * 3); for (let k = 0; k < 4; k++) { si[i * 4 + k] = p.si[v * 4 + k]; sw[i * 4 + k] = p.sw[v * 4 + k]; } });
    parts.push({ id, tile: id, hair: false, kind: KIND.cloth, rough, pos: Float32Array.from(pos), nor, uv: Float32Array.from(U), si, sw, ix });
    tiles.push({ id, w: 768, h: Math.round(((y1 - yb) * 768) / (4 * W)), draw: (x, tw, th) => {
      const z = tw / (4 * W);
      x.clearRect(0, 0, tw, th);
      for (const back of [false, true]) {
        const mid = tw * (back ? 0.75 : 0.25);
        x.save(); x.beginPath(); x.rect(back ? tw / 2 : 0, 0, tw / 2, th); x.clip();
        draw(x, (v) => mid + (back ? -v : v) * z, (v) => ((y1 - v) / (y1 - yb)) * th, z, back);
        x.restore();
      }
    } });
    return uv;
  };
  /** retalho com volume por cima do pano: bolso, aba. `d` = para onde ele olha */
  const retalho = (o: Obra, c: V3, d: V3, right: V3, w: number, h: number, t: number, uv: (a: number, b: number) => [number, number], n = 6): void => {
    const up = norm(cross(d, right)), e = (v: number): number => (v === 0 ? 0 : v === n ? 1 : (v - 1) / (n - 2));
    let last: Toque | null = null;
    o.grade(n, n, (i, k) => {
      // a volta de fora encosta no pano; a de dentro sobe
      const a = e(i), b = e(k), edge = i === 0 || k === 0 || i === n || k === n;
      const hit: Toque | null = corpo.raio(mad(mad(mad(c, right, (a - 0.5) * w), up, (0.5 - b) * h), d, 0.35), [-d[0], -d[1], -d[2]]) ?? last;
      last = hit;
      if (!hit) return o.v(c, uv(a, b), so('hips'));
      return o.v(mad(hit.p, d, edge ? 0.0005 : t * (0.8 + 0.35 * Math.sin(a * 3.14) * Math.sin(b * 3.14))), uv(a, b), hit.w, edge ? 0.55 : 1);
    }, [1, 2, 6]);
  };

  // ---- colete
  if (K.colete && top) {
    const V = K.colete, hem = K.cinto ? cintura + 0.022 : cintura - 0.075, pol = !!V.bolsos, nx = 0.088, vy = sy - (pol ? 0.05 : 0.12), ay = sy - 0.165;
    const contorno = (x: Ctx, X: (m: number) => number, Y: (m: number) => number, back: boolean): void => {
      x.beginPath();
      for (const g of [1, -1]) {
        const T = sy + 0.14, q = (a: number, b: number): [number, number] => [X(g * a), Y(b)];
        x.moveTo(X(0), Y(hem));
        x.lineTo(...q(0.6, hem)); x.lineTo(...q(0.6, ay - 0.025)); x.lineTo(...q(sx * 1.12, ay - 0.012));
        x.quadraticCurveTo(...q(sx * 0.86, ay + 0.01), ...q(sx * 0.84, sy - 0.07));
        x.quadraticCurveTo(...q(sx * 0.84, sy), ...q(sx * 0.95, T));
        x.lineTo(...q(nx * 0.9, T));
        if (back) { x.lineTo(...q(nx, ny - 0.028)); x.quadraticCurveTo(...q(nx * 0.8, ny - 0.05), X(0), Y(ny - 0.052)); }
        else { x.lineTo(...q(nx * 0.95, ny - 0.02)); x.quadraticCurveTo(...q(nx * 0.75, vy + 0.05), ...q(0.004, vy)); x.lineTo(X(0), Y(vy)); }
        x.closePath();
      }
    };
    const y1 = hem + 0.055, y2 = hem + 0.155, yp = sy - 0.15;
    const bolsos: [number, number, number, number][] = pol ? [[0.088, yp, 0.098, 0.1], [-0.088, yp, 0.098, 0.1], [0.092, hem + 0.075, 0.125, 0.115], [-0.092, hem + 0.075, 0.125, 0.115]] : [];
    const U = casca('k-colete', 0.0085, 16, hem, 0.86, (x, X, Y, s, back) => {
      const esq = Math.min(X(-0.6), X(0.6));
      x.fillStyle = css(V.a); contorno(x, X, Y, back); x.fill();
      x.save(); contorno(x, X, Y, back); x.clip();
      const tape = (a: number, b: number): void => faixa(x, PRATA, () => x.rect(esq, Y(b), 1.2 * s, (b - a) * s));
      if (!pol) for (const g of [1, -1]) faixa(x, PRATA, () => { x.moveTo(X(g * 0.082), Y(y2 - 0.03)); x.lineTo(X(g * 0.132), Y(y2 - 0.03)); x.lineTo(X(g * 0.14), Y(sy + 0.16)); x.lineTo(X(g * 0.09), Y(sy + 0.16)); x.closePath(); });
      if (pol && !back) tape(hem + 0.145, hem + 0.185); else { tape(y1 - 0.025, y1 + 0.025); tape(y2 - 0.025, y2 + 0.025); }
      if (!back) { // zíper e carcela
        x.fillStyle = css(V.vivo, 1.1); x.fillRect(X(0) - 0.0085 * s, Y(sy), 0.017 * s, 2 * s);
        x.fillStyle = '#8d8f8c'; for (let y = hem; y < sy; y += 0.0045) x.fillRect(X(0) - 0.0025 * s, Y(y), 0.005 * s, 0.0022 * s);
        x.fillRect(X(0) - 0.004 * s, Y(vy - 0.02), 0.008 * s, 0.02 * s);
      }
      for (const [cx, cy, w, h] of back ? [] : bolsos) {
        const px = X(cx) - (w / 2) * s, py = Y(cy + h / 2);
        x.fillStyle = css(V.a, 0.93); x.fillRect(px, py, w * s, h * s);
        x.strokeStyle = css(V.vivo); x.lineWidth = 0.007 * s; x.strokeRect(px + 0.0035 * s, py + 0.0035 * s, (w - 0.007) * s, (h - 0.007) * s);
        x.fillStyle = css(V.a, 1.03); x.fillRect(px, py, w * s, 0.034 * s);
        x.fillStyle = css(V.vivo); x.fillRect(px, py + 0.032 * s, w * s, 0.0055 * s);
        x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(px, py + 0.0375 * s, w * s, 0.006 * s);
        x.fillStyle = css(V.vivo, 1.2); x.fillRect(px + (w / 2 - 0.011) * s, py + 0.022 * s, 0.022 * s, 0.022 * s);
      }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      if (V.nome && !back) { // identificação no peito, acima do bolso
        x.fillStyle = css(V.vivo); x.fillRect(X(-0.088) - 0.045 * s, Y(yp + 0.083), 0.09 * s, 0.02 * s);
        x.fillStyle = '#e4e6df'; x.font = `700 ${0.0125 * s}px Arial, sans-serif`; x.fillText(V.nome[0], X(-0.088), Y(yp + 0.0725));
        brasao(x, X(0.088), Y(yp + 0.078), 0.019 * s);
      }
      if (V.nome && back) {
        const cy = (y2 + ny) / 2 + 0.006, ph = 0.118;
        x.fillStyle = css(V.vivo); x.beginPath(); x.roundRect(X(0) - 0.128 * s, Y(cy + ph / 2), 0.256 * s, ph * s, 0.008 * s); x.fill();
        const txt = (): void => { x.font = `800 ${0.052 * s}px Arial, sans-serif`; x.fillText(V.nome![0], X(0), Y(cy + 0.026), 0.236 * s); x.font = `800 ${0.037 * s}px Arial, sans-serif`; x.fillText(V.nome![1], X(0), Y(cy - 0.03), 0.236 * s); };
        x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; txt();
        x.globalCompositeOperation = 'source-over'; x.fillStyle = `rgba(226,229,224,${FAIXA / 255})`; txt();
      }
      // vivo costurado em toda a volta
      contorno(x, X, Y, back); x.lineJoin = 'round'; x.strokeStyle = css(V.vivo); x.lineWidth = 0.018 * s; x.stroke();
      x.strokeStyle = css(V.vivo, 1.7); x.lineWidth = 0.0012 * s; x.setLineDash([0.004 * s, 0.003 * s]); x.stroke();
      x.restore();
    });
    const t = tiles[tiles.length - 1], d0 = t.draw;
    t.draw = (x, w, h) => { d0(x, w, h); trama(x, w, h, (u, v, r) => (0.93 + 0.1 * r) * (1 + cloud(u * 9, v * 2.4, 3, 1) * 0.065 + cloud(u * 26, v * 6, 7, 1) * 0.065) * (1 - 0.1 * st(0.75, 1, v)) * (1 - (K.sujo ?? 0.15) * 0.4 * st(0.1, 0.7, cloud(u * 7, v * 7, 1, 1)))); };
    if (bolsos.length) {
      const o = new Obra();
      for (const [cx, cy, w, h] of bolsos) retalho(o, [cx, cy, 0], [0, 0, 1], [1, 0, 0], w, h, 0.021, (a, b) => U(cx + (a - 0.5) * w, cy + (0.5 - b) * h, false));
      parts.push(o.part('k-bolsos', 0.86, 'k-colete'));
    }
  }

  // ---- mochila: as alças são uma casca recortada; o corpo é caixa macia nas costas
  if (K.mochila && top) {
    const M = K.mochila;
    casca('k-alca', 0.012, 10, Math.max(sy - 0.42, cintura - 0.02), 0.85, (x, X, Y, s, back) => {
      const tira = (w: number, c: string, f: () => void): void => { x.lineWidth = w * s; x.strokeStyle = c; x.lineCap = 'butt'; x.beginPath(); f(); x.stroke(); };
      for (const g of [1, -1]) {
        const f = (): void => { x.moveTo(X(g * 0.098), Y(sy + 0.2)); x.lineTo(X(g * 0.1), Y(sy - 0.02)); x.bezierCurveTo(X(g * 0.102), Y(sy - 0.12), X(g * 0.12), Y(sy - 0.2), X(g * 0.24), Y(sy - 0.29)); };
        tira(0.062, css(M.b), f); tira(0.05, css(M.a), f); tira(0.017, css(M.b, 1.15), f);
        if (!back) { x.fillStyle = '#23251f'; x.fillRect(X(g * 0.104) - 0.018 * s, Y(sy - 0.1), 0.036 * s, 0.02 * s); }
      }
      const wy = sy - 0.385, reta = (y: number, m: number) => (): void => { x.moveTo(X(-m), Y(y)); x.lineTo(X(m), Y(y)); };
      if (!back) { tira(0.016, css(M.b), reta(sy - 0.075, 0.1)); x.fillStyle = '#1d1f1a'; x.fillRect(X(0) - 0.017 * s, Y(sy - 0.062), 0.034 * s, 0.026 * s); }
      tira(0.04, css(M.b), reta(wy, 0.6)); tira(0.026, css(M.a, 0.95), reta(wy, 0.6));
      if (!back) { x.fillStyle = '#1d1f1a'; x.fillRect(X(0) - 0.03 * s, Y(wy + 0.022), 0.06 * s, 0.044 * s); }
    });
    const o = new Obra(), w = so('chest'), cy = sy - 0.17;
    let z = 0;
    for (const y of [cy, cy + 0.12, cy - 0.15]) z = Math.min(z, corpo.raio([0, y, -1], [0, 0, 1])?.p[2] ?? 0);
    const ax: [V3, V3, V3] = [[-1, 0, 0], [0, 1, 0], [0, 0, -1]];
    // desenho: costas à esquerda (0..0,6) e lado à direita
    const reg = (x0: number, y0: number, x1: number, y1: number): Uv => (f, a, b) => (f < 2 ? [x0 + (x1 - x0) * a, y1 - (y1 - y0) * b] : f < 4 ? [0.62 + 0.36 * a, y1 - (y1 - y0) * b] : [x0 + (x1 - x0) * a, f === 4 ? y0 + 0.02 + 0.03 * b : y1 - 0.03 * b]);
    o.caixa([0, cy - 0.02, z - 0.085], ax, [0.15, 0.245, 0.095], w, reg(0, 0.14, 0.6, 1), 4.5, 8, (q) => [q[0] * (1 - 0.1 * q[1]), q[1], q[2] * (1 - 0.22 * Math.max(0, q[1])) + 0.05 * Math.sin((q[1] + 1) * 1.5)]);
    o.caixa([0, cy + 0.222, z - 0.082], ax, [0.142, 0.052, 0.105], w, reg(0, 0, 0.6, 0.13), 3.2, 6);
    o.caixa([0, cy - 0.105, z - 0.185], ax, [0.118, 0.12, 0.034], w, reg(0.08, 0.56, 0.52, 0.94), 4, 6);
    for (const g of [1, -1]) o.caixa([g * 0.158, cy - 0.14, z - 0.085], ax, [0.026, 0.1, 0.058], w, reg(0.62, 0.55, 0.98, 0.95), 3.5, 4);
    parts.push(o.part('k-mochila', 0.88));
    tiles.push({ id: 'k-mochila', w: 448, h: 448, draw: (x, W, H) => {
      x.fillStyle = css(M.a); x.fillRect(0, 0, W, H);
      const L = (c: string, w2: number, p: number[][], dash: number[] = []): void => { x.strokeStyle = c; x.lineWidth = w2 * W; x.setLineDash(dash.map((v) => v * W)); x.beginPath(); for (const [a, b] of p) x.lineTo(a * W, b * H); x.stroke(); x.setLineDash([]); };
      const R = (c: string, a: number, b: number, w2: number, h2: number): void => { x.fillStyle = c; x.fillRect(a * W, b * H, w2 * W, h2 * H); };
      R(css(M.a, 1.08), 0, 0, 0.6, 0.135);
      L('rgba(0,0,0,.4)', 0.01, [[0, 0.137], [0.6, 0.137]]);
      for (const u of [0.13, 0.47]) { L(css(M.b), 0.03, [[u, 0], [u, 1]]); L(css(M.b, 1.35), 0.002, [[u - 0.011, 0], [u - 0.011, 1]], [0.008, 0.006]); R('#22241e', u - 0.022, 0.155, 0.044, 0.045); }
      // cordão cruzado nas costas
      for (let i = 0; i < 4; i++) for (const [a, b] of [[0.18, 0.42], [0.42, 0.18]]) L('#1f211b', 0.006, [[a, 0.24 + i * 0.075], [b, 0.315 + i * 0.075]]);
      for (let i = 0; i < 5; i++) for (const u of [0.18, 0.42]) R(css(M.b, 1.5), u - 0.012, 0.232 + i * 0.075, 0.024, 0.016);
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.008 * W; x.strokeRect(0.09 * W, 0.57 * H, 0.42 * W, 0.36 * H);
      L('#16170f', 0.012, [[0.1, 0.63], [0.5, 0.63]]); R('#9a9b90', 0.46, 0.62, 0.012, 0.045);
      faixa(x, PRATA, () => x.rect(0.2 * W, 0.8 * H, 0.2 * W, 0.022 * H));
      L('rgba(0,0,0,.3)', 0.008, [[0.8, 0.14], [0.8, 1]]);
      for (const v of [0.27, 0.42, 0.58]) L(css(M.b), 0.024, [[0.62, v], [1, v]]);
      trama(x, W, H, (u, v, r) => (0.9 + 0.14 * r) * (1 + 0.16 * cloud(u * 9, v * 9, 2, 1) + 0.08 * cloud(u * 30, v * 30, 4, 1)));
    } });
  }

  // ---- cinto e o que vai nele; no macacão, o elástico da cintura
  if (K.cinto || K.macacao) {
    const M = 48, o = new Obra(), util = !!K.cinto?.util, wide = K.macacao ? 0.024 : util ? 0.025 : 0.019, thick = K.macacao ? 0.003 : 0.0045;
    const zc = ((corpo.raio([0, cintura, 1], [0, 0, -1])?.p[2] ?? 0.1) + (corpo.raio([0, cintura, -1], [0, 0, 1])?.p[2] ?? -0.1)) / 2;
    const R = new Float32Array(M).fill(0.1), WW: Osso[] = [];
    for (let i = 0; i < M; i++) {
      const a = (i / M) * 2 * Math.PI - Math.PI, d: V3 = [Math.sin(a), 0, Math.cos(a)];
      WW.push(so('hips'));
      for (const y of [cintura - wide, cintura, cintura + wide]) { const h = corpo.raio(mad([0, y, zc], d, 0.6), [-d[0], 0, -d[2]]); if (h) { R[i] = Math.max(R[i], Math.hypot(h.p[0], h.p[2] - zc)); if (y === cintura) WW[i] = h.w; } }
    }
    for (let q = 0; q < 2; q++) { const s = R.slice(); for (let i = 0; i < M; i++) R[i] = Math.max(s[i], 0.5 * s[i] + 0.25 * (s[(i + 1) % M] + s[(i + M - 1) % M])); }
    const prof = [[-1, -0.004], [-1, 1], [0, 1.15], [1, 1], [1, -0.004]];
    o.grade(M, 4, (i, k) => {
      const a = (i / M) * 2 * Math.PI - Math.PI, r = R[i % M] + (prof[k][1] > 0 ? thick * prof[k][1] : prof[k][1]);
      return o.v([Math.sin(a) * r, cintura + prof[k][0] * wide, zc + Math.cos(a) * r], [i / M, k === 0 ? 0.02 : k === 4 ? 0.48 : 0.04 + k * 0.105], WW[i % M], prof[k][1] < 0 ? 0.4 : 1);
    });
    const on = (deg: number, out: number): { p: V3; ax: [V3, V3, V3]; w: Osso } => { const a = (deg * Math.PI) / 180, m = Math.round(((a + Math.PI) / (2 * Math.PI)) * M) % M, d: V3 = [Math.sin(a), 0, Math.cos(a)]; return { p: mad([0, cintura, zc], d, R[m] + thick + out), ax: [[d[2], 0, -d[0]], [0, 1, 0], d], w: WW[m] }; };
    const poe = (deg: number, h: V3, dy: number, x0: number, round = 6, out = h[2], seg = 4): void => {
      const f = on(deg, out);
      o.caixa([f.p[0], f.p[1] + dy, f.p[2]], f.ax, h, f.w, (q, a, b) => (q === 0 ? [x0 + a * 0.18, 0.97 - b * 0.45] : [x0 + 0.02 + a * 0.02, 0.97 - b * 0.45]), round, seg);
    };
    if (K.cinto) poe(0, util ? [0.032, 0.025, 0.004] : [0.026, 0.021, 0.004], 0, 0.015, 8, 0.003, 2);
    if (util) {
      poe(40, [0.021, 0.034, 0.014], -0.006, 0.24); poe(-38, [0.026, 0.03, 0.015], -0.004, 0.24); poe(142, [0.03, 0.03, 0.016], -0.004, 0.24); poe(-140, [0.024, 0.038, 0.013], -0.006, 0.24);
      poe(-92, [0.03, 0.075, 0.021], -0.055, 0.44, 4); poe(-92, [0.021, 0.026, 0.013], 0.036, 0.64, 4, 0.024); // coldre fechado
      poe(94, [0.024, 0.05, 0.018], -0.012, 0.82); poe(94, [0.0042, 0.052, 0.0042], 0.085, 0.64, 3, 0.018, 2); // rádio com antena
    }
    parts.push(o.part('k-cinto', K.macacao ? 0.92 : 0.55));
    const cor = K.macacao && top ? corDe(top) : (K.cinto?.a ?? '#222222');
    tiles.push({ id: 'k-cinto', w: 512, h: 160, draw: (x, W, H) => {
      const R4 = (c: string, a: number, b: number, w: number, h: number): void => { x.fillStyle = c; x.fillRect(a * W, b * H, w * W, h * H); };
      R4(css(cor), 0, 0, 1, 1);
      if (K.macacao) { for (let i = 0; i < 90; i++) R4(i % 2 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.07)', i / 90, 0, 1 / 90, 0.5); for (const v of [0.17, 0.31]) R4('rgba(0,0,0,.18)', 0, v, 1, 0.012); }
      else {
        for (const v of [0.12, 0.38]) for (let i = 0; i < 128; i++) R4(css(cor, 1.35), i / 128, v, 1 / 210, 0.01);
        R4(util ? '#15161a' : '#8f8672', 0, 0.5, 0.22, 0.5); R4(util ? '#2c2e34' : css(cor, 0.8), 0.035, 0.62, 0.15, 0.26);
        if (!util) R4('#a89e86', 0.1, 0.72, 0.1, 0.05);
        // bolsa com aba, coldre, cabo, rádio
        R4('#1d1f24', 0.235, 0.5, 0.195, 0.5); R4('#2b2e35', 0.24, 0.52, 0.18, 0.17); R4('#0d0e10', 0.24, 0.69, 0.18, 0.015); R4('#7d8086', 0.323, 0.63, 0.014, 0.045);
        R4('#191a1e', 0.435, 0.5, 0.195, 0.5); x.strokeStyle = '#33363d'; x.lineWidth = 2; x.strokeRect(0.455 * W, 0.54 * H, 0.15 * W, 0.42 * H);
        R4('#101114', 0.635, 0.5, 0.18, 0.5); R4('#17181b', 0.815, 0.5, 0.185, 0.5); R4('#4c5a50', 0.85, 0.6, 0.12, 0.09); for (let i = 0; i < 5; i++) R4('#2f3136', 0.85, 0.74 + i * 0.035, 0.12, 0.016);
      }
      trama(x, W, H, (u, v, r) => 0.9 + 0.13 * r + 0.1 * cloud(u * 20, v * 7, 5, 1));
    } });
  }

  // ---- bolso lateral
  if (K.cargo && pants) {
    const o = new Obra(), cy = kn + (hy - kn) * 0.43, cor = corDe(pants);
    for (const g of [1, -1]) { const d = norm([g, 0, 0.1]); retalho(o, [at(j, g > 0 ? 'legL' : 'legR')[0], cy, at(j, 'calfL')[2] + 0.01], d, [d[2], 0, -d[0]], 0.135, 0.165, 0.011, (a, b) => [a, b]); }
    parts.push(o.part('k-cargo', 0.92));
    tiles.push({ id: 'k-cargo', w: 128, h: 144, draw: (x, W, H) => {
      x.fillStyle = css(cor); x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, 0.3 * H, W, 0.035 * H); x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(0, 0, W, 0.3 * H);
      x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 0.012 * W; x.strokeRect(0.04 * W, 0.03 * H, 0.92 * W, 0.24 * H); x.strokeRect(0.04 * W, 0.34 * H, 0.92 * W, 0.62 * H);
      for (const u of [0.42, 0.58]) { x.beginPath(); x.moveTo(W * u, 0.34 * H); x.lineTo(W * u, H); x.stroke(); }
      x.fillStyle = 'rgba(0,0,0,.45)'; for (const u of [0.2, 0.8]) { x.beginPath(); x.arc(u * W, 0.22 * H, 0.025 * W, 0, 7); x.fill(); }
      trama(x, W, H, (u, v, r) => 0.88 + 0.12 * r + 0.1 * cloud(u * 5, v * 5, 9, 1));
    } });
  }

  // ---- capacete
  if (K.capacete) {
    parts.push(capacete(parts.find((p) => p.id === 'head')!, so('head')));
    tiles.push({ id: 'k-capacete', w: 256, h: 192, draw: (x, W, H) => {
      const s = K.sujo ?? 0.2;
      x.fillStyle = css(K.capacete!); x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(0,0,0,.09)'; for (const u of [0.44, 0.56, 0.94, 0.06]) x.fillRect((u - 0.004) * W, 0.05 * H, 0.008 * W, 0.6 * H);
      brasao(x, 0.5 * W, 0.56 * H, 0.055 * W);
      x.fillStyle = '#1c1d20'; x.fillRect(0, 0.885 * H, W, 0.115 * H);
      trama(x, W, H, (u, v, r) => (0.96 + 0.05 * r) * (1 - 0.35 * s * st(0.15, 0.7, cloud(u * 14, v * 9, 2, 1))) * (1 - 0.5 * s * (cloud(u * 90, v * 40, 3, 1) > 0.66 ? 1 : 0)));
    } });
  }

  // ---- tinta em cima do pano que já existe
  const suja = K.sujo ?? 0, LIMAO = rgb('#c4d03a'), PR = rgb(PRATA);
  type Cor = [number, number, number, number];
  const mescla = (c: Cor, cor: V3, k: number): void => { for (let i = 0; i < 3; i++) c[i] += (cor[i] - c[i]) * k; };
  const luz = (c: Cor): number => (c[0] + c[1] + c[2]) / 3;
  /** quanto se andou no braço, do ombro (0) ao cotovelo (1) */
  const armT = (p: V3): number => { const s = p[0] > 0 ? 'L' : 'R', a = at(j, 'arm' + s), d = sub(at(j, 'fore' + s), a); return dot(sub(p, a), d) / dot(d, d); };
  /** fita dupla: limão por fora, prata refletiva no meio; `d` = distância do meio (m) */
  const dupla = (c: Cor, d: number, lum: number): void => {
    d = Math.abs(d);
    if (d > 0.0265) { if (d < 0.0287) mescla(c, [40, 26, 18], 0.4); return; }
    const k = clamp(lum * 1.05, 0.5, 1.1), q = d < 0.0125 ? PR : LIMAO;
    for (let i = 0; i < 3; i++) c[i] = q[i] * k;
    if (d < 0.0125) c[3] = FAIXA;
  };
  const graxa = (p: V3, c: Cor, k: number): void => mescla(c, [58, 48, 40], 0.55 * k * st(0.18, 0.75, cloud(p[0], p[1], p[2], 9) * 0.6 + cloud(p[0], p[1], p[2], 28) * 0.45));
  if (K.macacao && top && pants) {
    const base = rgb(corDe(top)).reduce((a, b) => a + b, 0) / 3, yc = cintura + 0.1;
    inks.set(top.id, (p, n, c) => {
      const lum = luz(c) / base, t = armT(p), ax = Math.abs(p[0]);
      graxa(p, c, suja);
      if (ax > sx * 0.93 && t > 0.12) { dupla(c, (t - 0.62) * 0.27, lum); return; }
      if (p[1] > yc) dupla(c, ax - 0.1, lum);
      dupla(c, p[1] - yc, lum);
      if (n[2] > 0.2 && c[3] === 255 && Math.abs(ax - 0.017) < 0.0011) mescla(c, [30, 18, 10], 0.45); // carcela do zíper
    });
    inks.set(pants.id, (p, _n, c) => { const lum = luz(c) / base; graxa(p, c, suja * (1.8 - 0.8 * st(an, kn + 0.1, p[1]))); dupla(c, p[1] - (an + (kn - an) * 0.52), lum); });
  } else if (suja && pants) inks.set(pants.id, (p, _n, c) => graxa(p, c, suja * (1.5 - st(an, kn + 0.1, p[1]))));
  if (K.gravata && top) {
    const g = rgb(K.gravata), h0 = ny - 0.062;
    inks.set(top.id, (p, n, c) => {
      const lum = clamp(luz(c) / 165, 0.55, 1.1), ax = Math.abs(p[0]), y = p[1];
      const meio = y > h0 - 0.034 ? 0.019 : 0.0145 + 0.024 * st(h0 - 0.04, cintura + 0.06, y), risco = Math.sin((p[0] + y) * 330) > 0.86 ? 1.5 : 1;
      if (n[2] > 0.15 && y < h0 && ax < meio) for (let i = 0; i < 3; i++) c[i] = g[i] * lum * risco * (y > h0 - 0.034 ? 0.85 : 1);
      else if (n[2] > 0.15 && y < h0 && ax < meio + 0.003) mescla(c, [20, 24, 30], 0.35);
      if (n[1] > 0.5 && ax > sx * 0.55 && ax < sx * 1.0 && Math.abs(p[2] - eixo) < 0.026) { const f = Math.abs(ax - sx * 0.82) < 0.0035 || Math.abs(ax - sx * 0.9) < 0.0035; for (let i = 0; i < 3; i++) c[i] = (f ? [196, 170, 92] : g)[i] * lum; }
    });
  }
  if (K.meia) { const m = rgb(K.meia); inks.set('trunk', (p, _n, c) => { if (p[1] < an + 0.114 && Math.abs(p[0]) < 0.3) mescla(c, m, 0.9 + 0.1 * Math.sin(p[1] * 2600)); }); }
  const h = K.luva && parts.find((p) => p.id === 'hands');
  if (h) {
    const g = rgb(K.luva!);
    h.kind = KIND.cloth; h.rough = 0.85;
    for (let i = 0; i < h.pos.length; i++) h.pos[i] += h.nor[i] * 0.0017;
    inks.set('hands', (p, n, c) => { const k = (0.6 + 0.4 * clamp(luz(c) / 120, 0.6, 1.2)) * (n[1] < -0.2 ? 0.72 : 1) * (0.95 + 0.08 * cloud(p[0], p[1], p[2], 500)); for (let i = 0; i < 3; i++) c[i] = g[i] * k; graxa(p, c, suja); });
  }
  return { tiles, ink: inks };
}

/** plano da borda de um chapéu nesta cabeça: ponto da testa, para cima e para a frente */
function plano(head: Part): { F: V3; up: V3; fwd: V3 } {
  const F = faceAt(head, 326, 695.5);
  let up = norm(cross(sub(faceAt(head, 366, 405.5), F), sub(faceAt(head, 366, 985.5), F)));
  if (up[1] < 0) up = [-up[0], -up[1], -up[2]];
  up = norm([0, up[1], up[2]]);
  return { F, up, fwd: norm(cross([1, 0, 0], up)) };
}
/** altura de um ponto sobre a borda do capacete: o cabelo só aparece abaixo dela */
export function bordaCapacete(head: Part): (p: V3) => number {
  const { F, up } = plano(head);
  return (p) => dot(sub(p, F), up) - 0.004;
}
/** casco de obra medido na cabeça: copa com três vincos, aba na frente, borda em volta e a carneira por dentro */
function capacete(head: Part, w: Osso): Part {
  const { F, up, fwd } = plano(head);
  let z0 = 9, z1 = -9, top = 0, a = 0;
  for (let i = 0; i < head.pos.length; i += 3) {
    const v = sub([head.pos[i], head.pos[i + 1], head.pos[i + 2]], F), h = dot(v, up), z = dot(v, fwd);
    if (h > 0.015 && h < 0.05) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); a = Math.max(a, Math.abs(head.pos[i])); }
    top = Math.max(top, h);
  }
  const half = (z1 - z0) / 2, O = mad(mad([0, F[1], F[2]], fwd, (z0 + z1) / 2), up, 0.006), o = new Obra(), N = 48, ra = a + 0.017, rf = half + 0.021, rb = half + 0.02, HT = top + 0.026;
  const pt = (t: number, k: number, h: number, out = 0): V3 => { const c = Math.cos(t); return mad(mad(mad(O, [1, 0, 0], Math.sin(t) * (ra * k + out)), fwd, c * ((c > 0 ? rf : rb) * k + out)), up, h); };
  const ang = (i: number, n: number): number => (i / n) * 2 * Math.PI - Math.PI;
  o.grade(N, 12, (i, j) => {
    const t = ang(i, N), f = ((1 - j / 12) * Math.PI) / 2, k = Math.max(0, Math.cos(f)) ** 0.62, x = Math.sin(t) * ra * k, q = Math.sin(f);
    const vinco = (0.0052 * Math.exp(-((x / 0.0125) ** 4)) + 0.0028 * Math.exp(-(((Math.abs(x) - 0.036) / 0.008) ** 4))) * st(0.12, 0.4, q);
    return o.v(pt(t, k, HT * q ** 0.92 + vinco), [i / N, 0.02 + 0.68 * (j / 12)], w);
  });
  // aba: larga na frente, só uma borda atrás; vira para baixo
  const prof = [[0, 0.002], [0.5, 0.001], [1, -0.002], [1, -0.0055], [0, -0.004]];
  o.grade(N, 4, (i, j) => {
    const t = ang(i, N), fr = st(0.35, 0.95, Math.cos(t)), [q, h] = prof[j];
    return o.v(pt(t, 1, h - q * (0.003 + 0.013 * fr), q * (0.0105 + 0.034 * fr)), [i / N, 0.72 + j * 0.035], w, j > 2 ? 0.45 : 1);
  });
  o.grade(24, 1, (i, j) => o.v(pt(ang(i, 24), 0.93, j ? 0.03 : -0.004), [i / 24, 0.95], w, 0.4), [1, 2, 0]);
  return o.part('k-capacete', 0.34);
}
/** desenho pronto passado para uma tela, para receber tinta */
export function tela(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const [c, x] = canvas(w, h, true);
  x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
