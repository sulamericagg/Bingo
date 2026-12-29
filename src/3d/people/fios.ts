/* ============================================================
 *  GENTE — CABELO E SOBRANCELHA EM FIOS: cada mecha nasce num ponto do couro cabeludo e anda pela cabeça seguindo o
 *  penteado, sem entrar na pele, na orelha nem na haste dos óculos, e sem passar na frente do olho. Tudo é medido na
 *  cabeça de cada um; nenhuma peça pronta. A raiz também é pintada na pele, para não haver risco de careca.
 *  Penteados: curto, lado, topete, crespo, cacheado, calvo, raspado, rabo, coque, longo, chanel.
 * ============================================================ */
import type { Look } from './look';
import { KIND, type Joint, type Part } from './shape';
import { clamp, cloud, sorte, st, type Ctx, type V3 } from './tinta';

export const PENTEADOS = ['curto', 'lado', 'topete', 'crespo', 'cacheado', 'calvo', 'raspado', 'rabo', 'coque', 'longo', 'chanel'] as const;
export type Penteado = (typeof PENTEADOS)[number];
/** nomes antigos das peças prontas → penteado de hoje */
const ANTIGO: Record<string, Penteado> = { short01: 'topete', short02: 'lado', short03: 'curto', short04: 'curto', afro: 'cacheado', ponytail: 'rabo', long01: 'longo', bob01: 'chanel', bob02: 'chanel' };
export const penteado = (id: string): Penteado => ((PENTEADOS as readonly string[]).includes(id) ? (id as Penteado) : (ANTIGO[id] ?? 'curto'));

const RAD = Math.PI / 180;
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mad = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** curva por pontos (graus, valor) */
const curve = (q: [number, number][], a: number): number => {
  for (let i = 1; i < q.length; i++) if (a <= q[i][0]) return q[i - 1][1] + (q[i][1] - q[i - 1][1]) * st(q[i - 1][0], q[i][0], a);
  return q[q.length - 1][1];
};

const NA = 90, NE = 44, E0 = -78 * RAD, E1 = Math.PI / 2;
/** a cabeça vista de dentro: raio por direção */
export class Cranio {
  readonly c: V3;
  /** altura do olho e dele até o alto da cabeça (a medida de tudo) */
  readonly eye: number;
  readonly H: number;
  /** pele sem orelha · com orelha */
  readonly r: Float32Array;
  readonly re: Float32Array;
  constructor(head: Part, ear: (v: number) => boolean, joints: Joint[]) {
    const J = (n: string): V3 => joints.find((j) => j.n === n)!.at;
    this.eye = (J('eyeL')[1] + J('eyeR')[1]) / 2;
    let top = -9;
    for (let i = 1; i < head.pos.length; i += 3) top = Math.max(top, head.pos[i]);
    this.H = top - this.eye;
    let z0 = 9, z1 = -9;
    for (let i = 0; i < head.pos.length; i += 3) if (Math.abs(head.pos[i + 1] - this.eye - this.H * 0.45) < 0.015) { z0 = Math.min(z0, head.pos[i + 2]); z1 = Math.max(z1, head.pos[i + 2]); }
    this.c = [0, this.eye + this.H * 0.18, (z0 + z1) / 2];
    this.r = this.map(head, (v) => !ear(v));
    this.re = this.map(head, () => true);
  }
  ang(p: V3): [number, number, number] {
    const [x, y, z] = sub(p, this.c), r = Math.hypot(x, y, z) || 1e-6;
    return [Math.atan2(x, z), Math.asin(y / r), r];
  }
  at(az: number, el: number, r: number): V3 {
    const c = Math.cos(el);
    return [this.c[0] + Math.sin(az) * c * r, this.c[1] + Math.sin(el) * r, this.c[2] + Math.cos(az) * c * r];
  }
  private map(p: Part, ok: (v: number) => boolean): Float32Array {
    const g = new Float32Array(NA * NE), I = p.ix[0];
    const add = (q: V3): void => {
      const [a, e, r] = this.ang(q);
      const i = ((Math.round((a / (2 * Math.PI)) * NA) % NA) + NA) % NA, k = Math.round(((e - E0) / (E1 - E0)) * (NE - 1));
      if (k >= 0 && k < NE) g[k * NA + i] = Math.max(g[k * NA + i], r);
    };
    const v = (i: number): V3 => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
    for (let t = 0; t < I.length; t += 3) {
      if (!ok(I[t]) || !ok(I[t + 1]) || !ok(I[t + 2])) continue;
      const a = v(I[t]), b = v(I[t + 1]), c = v(I[t + 2]);
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(...sub(a, b)), Math.hypot(...sub(a, c))) / 0.004));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) add([0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * i + (c[k] - a[k]) * j) / n) as V3);
    }
    // casa vazia (buraco da orelha, embaixo do queixo) copia os vizinhos
    for (let q = 0; q < 14; q++) {
      const s = g.slice();
      for (let i = 0; i < g.length; i++) {
        if (s[i]) continue;
        const k = Math.floor(i / NA), a = i % NA;
        let sum = 0, n = 0;
        for (const o of [k * NA + ((a + 1) % NA), k * NA + ((a + NA - 1) % NA), Math.min(NE - 1, k + 1) * NA + a, Math.max(0, k - 1) * NA + a]) if (s[o]) { sum += s[o]; n++; }
        if (n) g[i] = sum / n;
      }
    }
    // no polo todas as direções são o mesmo ponto
    let m = 0;
    for (let a = 0; a < NA; a++) m += g[(NE - 1) * NA + a] / NA;
    for (let a = 0; a < NA; a++) g[(NE - 1) * NA + a] = m;
    const s = g.slice();
    for (let k = 1; k < NE - 1; k++) for (let a = 0; a < NA; a++) g[k * NA + a] = 0.5 * s[k * NA + a] + 0.125 * (s[k * NA + ((a + 1) % NA)] + s[k * NA + ((a + NA - 1) % NA)] + s[(k + 1) * NA + a] + s[(k - 1) * NA + a]);
    return g;
  }
  /** raio lido entre as casas da grade */
  read(g: Float32Array, az: number, el: number): number {
    const a = ((((az / (2 * Math.PI)) * NA) % NA) + NA) % NA, e = clamp(((el - E0) / (E1 - E0)) * (NE - 1), 0, NE - 1.001);
    const i = Math.floor(a) % NA, k = Math.floor(e), x = a - Math.floor(a), y = e - k, j = (i + 1) % NA;
    return (g[k * NA + i] * (1 - x) + g[k * NA + j] * x) * (1 - y) + (g[(k + 1) * NA + i] * (1 - x) + g[(k + 1) * NA + j] * x) * y;
  }
  /** cópia da grade empurrada para fora até passar por cima de uma peça (haste dos óculos) */
  over(g: Float32Array, p: Part, gap: number, ok: (q: V3) => boolean): Float32Array {
    const o = g.slice(), I = p.ix[0];
    for (let t = 0; t < I.length; t += 3) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.33, 0.33], [0.25, 0.7], [0.7, 0.25]]) {
      const q = [0, 1, 2].map((k) => p.pos[I[t] * 3 + k] * (1 - x - y) + p.pos[I[t + 1] * 3 + k] * x + p.pos[I[t + 2] * 3 + k] * y) as V3;
      if (!ok(q)) continue;
      const [a, e, r] = this.ang(q), i = Math.floor((a / (2 * Math.PI)) * NA), k = Math.floor(((e - E0) / (E1 - E0)) * (NE - 1));
      for (let dk = -1; dk < 3; dk++) for (let di = -1; di < 3; di++) {
        const z = clamp(k + dk, 0, NE - 1) * NA + ((((i + di) % NA) + NA) % NA);
        o[z] = Math.max(o[z], r + gap - (dk < 0 || dk > 1 || di < 0 || di > 1 ? 0.003 : 0));
      }
    }
    return o;
  }
}

/** linha do cabelo: altura (em H, a partir do olho) por ângulo a partir da testa */
const LINHA: Record<string, [number, number][]> = {
  m: [[0, 0.64], [22, 0.66], [38, 0.7], [52, 0.5], [60, 0.26], [66, 0.02], [72, -0.2], [79, -0.2], [83, 0.1], [98, 0.18], [108, -0.02], [122, -0.42], [150, -0.72], [180, -0.78]],
  f: [[0, 0.62], [25, 0.6], [44, 0.52], [58, 0.3], [66, 0.12], [74, 0.0], [79, 0.05], [84, 0.14], [98, 0.18], [108, -0.02], [122, -0.45], [150, -0.78], [180, -0.84]],
  calvo: [[0, -2], [66, -2], [78, 0.42], [100, 0.52], [140, 0.5], [180, 0.42]],
};
/** quanto se está dentro do cabelo (0 na linha, cresce para dentro, em H) */
function dentro(k: Cranio, p: V3, sex: string, id: Penteado, age: number): number {
  const a = Math.abs(Math.atan2(p[0] - k.c[0], p[2] - k.c[2])) / RAD, y = (p[1] - k.eye) / k.H;
  const rec = sex === 'm' ? st(30, 62, age) * 0.11 * Math.exp(-(((a - 34) / 17) ** 2)) + st(40, 70, age) * 0.05 * (1 - st(35, 55, a)) : 0;
  let d = y - curve(LINHA[sex], a) - rec + cloud(p[0], p[1], p[2], 95) * 0.022 + cloud(p[0], p[1], p[2], 260) * 0.014;
  if (id === 'calvo') d = Math.min(d, curve(LINHA.calvo, a) - y + cloud(p[0], p[1], p[2], 90) * 0.05);
  return d;
}

/** raiz de uma mecha: ponto, normal, ângulo a partir da testa, altura e quanto está para dentro da linha */
interface Raiz { p: V3; n: V3; a: number; y: number; d: number }
interface Estilo {
  /** mechas, pedaços por mecha, largura (m) */
  q: number;
  seg: number;
  w: number;
  len(r: Raiz): number;
  /** altura do cabelo sobre a pele */
  vol(r: Raiz): number;
  dir(r: Raiz, rnd: () => number): V3;
  /** peso, levantar na raiz, cacho (tamanho e voltas) */
  grav: number;
  lift: number;
  curl?: [number, number];
  /** colunas do desenho */
  col: number[];
  /** passa por cima da orelha */
  ear?: boolean;
  /** forro por baixo das mechas, em fração da altura */
  shell?: number;
}
const side = (r: Raiz): number => st(62, 86, r.a);
const nape = (r: Raiz): number => st(110, 150, r.a) * st(0.3, -0.3, r.y);
function estilo(id: Penteado, k: Cranio, T: V3): Estilo {
  const K: V3 = [0.012, k.eye + k.H * 1.05, k.c[2] - k.H * 0.38]; // redemoinho
  const fall = (r: Raiz): V3 => norm([r.p[0] - K[0], (r.p[1] - K[1]) * 1.2, r.p[2] - K[2]]);
  const curto: Estilo = {
    q: 1500, seg: 3, w: 0.0085, grav: 0.12, lift: 0.75, col: [0, 1, 2, 3], shell: 0.45,
    len: (r) => (0.026 - 0.013 * side(r) - 0.006 * nape(r)) * (0.55 + 0.45 * st(0, 0.25, r.d)),
    vol: (r) => (0.0135 - 0.008 * side(r) * (1 - st(0.45, 0.9, r.y)) - 0.004 * nape(r)) * (0.25 + 0.75 * st(0, 0.35, r.d)),
    dir: (r, q) => { const f = fall(r); return norm([f[0] + (q() - 0.5) * 0.7, f[1] - side(r) * 0.7, f[2] + 0.25 * (1 - st(20, 60, r.a)) + (q() - 0.5) * 0.7]); },
  };
  if (id === 'calvo') return { ...curto, q: 900, shell: 0, len: (r) => 0.017 * (0.5 + 0.5 * st(0, 0.2, r.d)), vol: (r) => 0.007 * (0.25 + 0.75 * st(0, 0.2, r.d)) };
  if (id === 'curto' || id === 'raspado') return curto;
  if (id === 'lado' || id === 'topete') return {
    ...curto, seg: 5, w: 0.0095, grav: 0.1, lift: id === 'topete' ? 1.3 : 0.95,
    len: (r) => curto.len(r) + 0.032 * st(0.45, 0.8, r.y) * (1 - 0.55 * st(80, 170, r.a)),
    vol: (r) => curto.vol(r) + (id === 'topete' ? 0.016 * (1 - st(10, 95, r.a)) : 0.009) * st(0.5, 0.95, r.y) * (0.35 + 0.65 * st(0, 0.3, r.d)),
    dir: (r, q) => {
      const b = curto.dir(r, q), up = st(0.42, 0.72, r.y);
      const f: V3 = id === 'topete' ? [r.p[0] * 5 - 0.15, 0.55, -0.75] : [r.p[0] > 0.036 ? 0.9 : -1, 0.12, -0.42];
      return norm([b[0] + (f[0] - b[0]) * up + (q() - 0.5) * 0.35, b[1] + (f[1] - b[1]) * up, b[2] + (f[2] - b[2]) * up + (q() - 0.5) * 0.35]);
    },
  };
  if (id === 'crespo') return {
    q: 2100, seg: 2, w: 0.0105, grav: 0, lift: 1.5, col: [6], shell: 0.6, curl: [0.0022, 1.5],
    len: (r) => 0.0135 * (0.45 + 0.55 * st(0, 0.3, r.d)) * (1 - 0.35 * side(r)), vol: (r) => (0.0155 - 0.0075 * side(r) - 0.005 * nape(r)) * (0.22 + 0.78 * st(0, 0.4, r.d)),
    dir: (r, q) => norm([r.n[0] * 0.5 + (q() - 0.5) * 1.6, r.n[1] * 0.5 + (q() - 0.5) * 1.6, r.n[2] * 0.5 + (q() - 0.5) * 1.6]),
  };
  if (id === 'cacheado') return {
    q: 1250, seg: 7, w: 0.0125, grav: 0.35, lift: 1.7, col: [4, 5], shell: 0.5, curl: [0.0075, 2.1], ear: true,
    len: (r) => (0.062 - 0.03 * side(r) * (1 - st(0, 0.4, r.y)) - 0.03 * nape(r)) * (0.6 + 0.4 * st(0, 0.3, r.d)), vol: (r) => (0.032 - 0.016 * side(r) * (1 - st(0, 0.6, r.y)) - 0.012 * nape(r)) * (0.35 + 0.65 * st(0, 0.45, r.d)),
    dir: (r, q) => { const f = fall(r); return norm([f[0] + (q() - 0.5) * 1.5, f[1] + 0.35 + (q() - 0.5) * 0.9, f[2] + (q() - 0.5) * 1.5]); },
  };
  if (id === 'rabo' || id === 'coque') return {
    q: 1150, seg: 8, w: 0.0105, grav: 0, lift: 0.22, col: [0, 1, 2, 3],
    len: (r) => Math.hypot(...sub(r.p, T)) * 1.22,
    vol: (r) => (0.0075 + 0.0045 * st(0.5, 1, r.y)) * (0.25 + 0.75 * st(0, 0.3, r.d)),
    dir: (r) => norm(sub(T, r.p)),
  };
  // longo e chanel: riscado de lado, cai pelos dois lados
  const chan = id === 'chanel';
  return {
    q: chan ? 1300 : 1200, seg: chan ? 9 : 12, w: 0.0135, grav: 0.55, lift: 0.75, col: [0, 1, 2, 3], ear: true, shell: 0.5,
    len: (r) => (chan ? 0.135 : 0.27) + 0.115 * clamp(r.y) - (chan ? 0.03 : 0.05) * nape(r),
    vol: (r) => (chan ? 0.02 : 0.0155) * (0.35 + 0.65 * st(0, 0.4, r.d)),
    dir: (r, q) => { const s = r.p[0] > 0.014 ? 1 : -1; return norm([s * (1.4 - 0.5 * st(10, 60, r.a)), -0.25 - 0.8 * side(r), -0.35 * (1 - st(20, 70, r.a)) - (r.a > 100 ? 0.5 : 0) + (q() - 0.5) * 0.12]); },
  };
}

export interface Fios {
  parts: Part[];
  /** quanto de raiz pintar na pele em cada ponto (0..1): cabelo e sobrancelha */
  raiz: (p: V3) => [number, number];
  cranio: Cranio;
}
interface Saida { P: number[]; N: number[]; U: number[]; A: number[]; C: number[]; S: number[]; I: number[][] }
const vazia = (): Saida => ({ P: [], N: [], U: [], A: [], C: [], S: [], I: [[], [], []] });
/** colunas do desenho `fios`: 0-3 lisa · 4-5 ondulada · 6 crespa · 7 solta · 8 cheia (forro) · 9 um fio só */
const COL = (c: number): [number, number] => (c === 7 ? [7.02 / 8, 7.36 / 8] : c === 8 ? [7.52 / 8, 7.98 / 8] : c === 9 ? [7.39 / 8, 7.49 / 8] : [(c + 0.02) / 8, (c + 0.98) / 8]);
/** uma mecha: fita que afina, virada para fora da cabeça */
function fita(o: Saida, q: V3[], nn: V3[], w: number, col: number, grey: number, shade: number, ao0: number, skin: (p: V3) => [number, number], lv: number, tw = 0, flip = false): void {
  const n = q.length - 1, b = o.P.length / 3, [u0, u1] = COL(col);
  for (let i = 0; i <= n; i++) {
    const h = i / n, d = norm(sub(q[Math.min(n, i + 1)], q[Math.max(0, i - 1)]));
    const up = nn[i], s = norm(mad(norm(cross(d, up)), up, tw));
    const wd = (w * (0.72 + 0.4 * Math.sin(Math.min(1, h * 1.3) * 2.2)) * (1 - 0.45 * h * h)) / 2;
    const sk = skin(q[i]);
    for (const e of [-1, 1]) {
      o.P.push(...mad(q[i], s, wd * e));
      o.N.push(...norm(mad(mad(up, s, e * 0.42), d, (h - 0.45) * 0.4)));
      o.U.push(e > 0 !== flip ? u1 : u0, 0.01 + h * 0.98);
      o.A.push(clamp(ao0 + (1 - ao0) * st(0, 0.75, h)));
      o.C.push(grey, shade, 0);
      o.S.push(...sk);
    }
    if (i) { const v = b + i * 2; o.I[0].push(v - 2, v - 1, v, v, v - 1, v + 1); }
  }
  if (lv > 0) for (let i = 0; i < n; i += 2) { const v = b + i * 2, z = b + Math.min(n, i + 2) * 2; o.I[1].push(v, v + 1, z, z, v + 1, z + 1); }
  if (lv > 1) { const m = b + Math.ceil(n / 2) * 2, z = b + n * 2; o.I[2].push(b, b + 1, m, m, b + 1, m + 1, m, m + 1, z, z, m + 1, z + 1); }
}

/** cabelo e sobrancelha desta pessoa; `rim` = altura de um ponto sobre a borda do boné ou capacete */
export function fios(head: Part, ear: (v: number) => boolean, joints: Joint[], l: Look, brow: Part | null, oculos: Part | null, rim: ((p: V3) => number) | null, seed = 7): Fios {
  const k = new Cranio(head, ear, joints);
  const rnd = sorte(seed * 7919 + l.age * 31 + Math.round(l.height * 1000));
  const J = (n: string): number => joints.findIndex((j) => j.n === n);
  const hb = J('head'), cb = J('chest'), ny = joints[J('neck')].at[1];
  const parts: Part[] = [];
  const id = l.hair ? penteado(l.hair.id) : null;
  const mask = id ? (p: V3): number => dentro(k, p, l.sex, id, l.age) : (): number => -1;
  const az = (p: V3): number => Math.abs(Math.atan2(p[0] - k.c[0], p[2] - k.c[2])) / RAD;
  if (id && id !== 'raspado') {
    // o nó do cabelo preso: com boné, desce para baixo da borda
    const knot = (e: number): V3 => { const q = k.at(Math.PI, e, k.read(k.r, Math.PI, e) + 0.012); return [0, q[1], q[2]]; };
    let te = (id === 'coque' ? 30 : 16) * RAD, T = knot(te);
    if (rim) while (rim(T) > -0.022 && te > -0.6) T = knot((te -= 2 * RAD));
    const E = estilo(id, k, T);
    let R = E.ear ? k.re : k.r;
    if (oculos) R = k.over(R, oculos, 0.0022, (q) => mask(q) > -0.12);
    const grey = l.hair!.grey ?? 0;
    const o = vazia();
    // a parte que passa do pescoço vai com o corpo, não com a cabeça
    const skin = (p: V3): [number, number] => { const f = (1 - st(ny - 0.13, ny - 0.01, p[1])) * st(-0.03, 0.02, k.c[2] - p[2]); return [Math.round(255 * (1 - f)), 255 - Math.round(255 * (1 - f))]; };
    /** empurra para fora da pele e para longe do rosto */
    const guard = (p: V3, lay: number): V3 => {
      const [a, e, r] = k.ang(p), y = (p[1] - k.eye) / k.H, A = Math.abs(a) / RAD;
      if (e < E0 + 0.05) return p;
      let to = a;
      // franja nunca chega ao olho; mecha comprida abre para o lado do rosto
      if (y < 0.44 && A < 74) to = Math.sign(a || 1) * (A + (74 - A) * (1 - st(0.24, 0.44, y))) * RAD;
      const need = k.read(R, to, e) + lay;
      return r < need || to !== a ? k.at(to, e, Math.max(r, need)) : p;
    };
    // raízes sorteadas pela área do couro cabeludo
    const I = head.ix[0], tri: number[] = [], acc: number[] = [];
    let area = 0;
    const V = (g: Float32Array, i: number): V3 => [g[i * 3], g[i * 3 + 1], g[i * 3 + 2]];
    for (let t = 0; t < I.length; t += 3) {
      if (ear(I[t]) || ear(I[t + 1]) || ear(I[t + 2])) continue;
      const a = V(head.pos, I[t]), b = V(head.pos, I[t + 1]), c = V(head.pos, I[t + 2]);
      if (Math.max(mask(a), mask(b), mask(c)) < 0) continue;
      area += Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;
      tri.push(t);
      acc.push(area);
    }
    const root = (): Raiz | null => {
      const z = rnd() * area;
      let lo = 0, hi = acc.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (acc[m] < z) lo = m + 1; else hi = m; }
      const t = tri[lo];
      let r1 = rnd(), r2 = rnd();
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const g = (m: Float32Array): V3 => [0, 1, 2].map((c) => m[I[t] * 3 + c] * (1 - r1 - r2) + m[I[t + 1] * 3 + c] * r1 + m[I[t + 2] * 3 + c] * r2) as V3;
      const p = g(head.pos), d = mask(p);
      if (d < 0 || rnd() > 0.35 + d * 6 || (rim && rim(p) > 0.004)) return null;
      return { p, n: norm(g(head.nor)), d, a: az(p), y: (p[1] - k.eye) / k.H };
    };
    const tie = id === 'rabo' || id === 'coque';
    const mecha = (r: Raiz, thin: number, loose: boolean, lv: number): void => {
      const L = E.len(r) * (0.72 + rnd() * 0.5) * (loose ? 1.12 : 1), n = E.seg, layer = loose ? 1.05 + rnd() * 0.25 : 0.12 + 0.88 * Math.sqrt(rnd());
      const vol = E.vol(r) * layer, ph = rnd() * 6.28, cu = E.curl;
      let d = E.dir(r, rnd);
      d = norm(mad(d, r.n, -dot(d, r.n)));
      const q: V3[] = [mad(r.p, r.n, -0.001)], nn: V3[] = [r.n];
      let p = r.p;
      for (let i = 1; i <= n; i++) {
        const h = i / n, go = sub(T, p), left = Math.hypot(...go);
        if (tie) d = norm(go);
        // levanta na raiz, depois deita e cai
        let v = norm(mad(d, nn[i - 1], E.lift * Math.max(0, 1 - h * 1.5)));
        v = norm([v[0], v[1] - E.grav * h * 1.6, v[2]]);
        p = mad(p, v, tie ? Math.min(L / n, left) : L / n);
        // a camada: sobe até a altura do penteado e fica nela
        p = guard(p, vol * (tie ? Math.sin(Math.PI * Math.min(1, 0.25 + h * 0.75)) * 0.9 + 0.1 : Math.min(1, h * (n > 5 ? 3 : 1.6))) + 0.0006);
        const [a, e, rr] = k.ang(p), top = k.read(R, a, e) + vol * 1.12 + 0.002;
        if (!tie && e > -0.5 && rr > top) p = k.at(a, e, top + (rr - top) * 0.25); // nada de fio espetado
        const on = norm([p[0] - k.c[0], (p[1] - k.c[1]) * 0.8, p[2] - k.c[2]]);
        let z = p;
        if (cu) { const s = norm(cross(d, on)), t = ph + h * cu[1] * 6.28, am = cu[0] * Math.min(1, h * 2); z = mad(mad(p, s, Math.cos(t) * am), on, (1 + Math.sin(t)) * am * 0.7); }
        q.push(z);
        nn.push(on);
        if (!tie) d = norm(mad(v, on, -dot(v, on) * 0.8));
      }
      if (id === 'chanel') for (const [i, g] of [[n, 0.008], [n - 1, 0.003]]) q[i] = mad(q[i], [nn[i][0], 0, nn[i][2]], -g); // ponta vira para dentro
      const shade = (0.8 + rnd() * 0.36) * (0.62 + 0.38 * Math.min(1, layer)) * (rnd() < 0.08 ? 1.16 : 1);
      const g = grey > 0 ? clamp(grey + (rnd() - 0.5) * 0.5 * Math.min(1, grey * 2.5) + 0.1 * grey * side(r)) : 0;
      fita(o, q, nn, E.w * thin * (0.75 + rnd() * 0.5), loose ? 7 : E.col[Math.floor(rnd() * E.col.length)], g, shade, loose ? 0.6 : 0.34 + 0.17 * layer, skin, lv, (rnd() - 0.5) * (loose ? 1 : 0.55), rnd() < 0.5);
    };
    const nat = rim ? 0.62 : 1;
    for (let i = 0, m = 0; m < E.q * nat && i < E.q * 4; i++) { const r = root(); if (r) { mecha(r, 1, false, m % 9 === 0 ? 2 : m % 3 === 0 ? 1 : 0); m++; } }
    // linha da testa e da nuca: mechas finas de comprimento desigual; e fio solto por cima
    for (let i = 0, m = 0; m < 420 * nat && i < 9000; i++) { const r = root(); if (r && r.d < 0.13) { mecha(r, 0.5, false, 0); m++; } }
    for (let i = 0; i < 120 * nat; i++) { const r = root(); if (r) mecha(r, 0.9, true, 0); }
    // a risca: mechas dos dois lados dela, para não abrir um buraco no meio
    const risca = id === 'lado' ? 0.036 : id === 'longo' || id === 'chanel' ? 0.014 : 9;
    if (risca < 1) for (let i = 0, m = 0; m < 260 * nat && i < 30000; i++) { const r = root(); if (r && r.y > 0.55 && r.a < 130 && Math.abs(r.p[0] - risca) < 0.016) { mecha(r, 1.15, false, m % 4 === 0 ? 1 : 0); m++; } }
    const tom = (): number => clamp(grey + (rnd() - 0.5) * 0.3 * grey);
    if (id === 'rabo') for (let i = 0; i < 150; i++) {
      const a = rnd() * 6.28, rr = Math.sqrt(rnd()), s0 = [Math.cos(a) * rr * 0.012, Math.sin(a) * rr * 0.012], q: V3[] = [], nn: V3[] = [], L = 0.25 * (0.7 + rnd() * 0.35), n = 8, ph = rnd() * 6;
      for (let j = 0; j <= n; j++) {
        const h = j / n, sp = 1 + 1.35 * Math.sin(Math.min(1, h * 1.25) * 2.4), out = 0.034 * Math.sin(Math.min(1, h * 2.2) * 1.57) - 0.012 * h;
        q.push([T[0] + s0[0] * sp + Math.sin(h * 5 + ph) * 0.0025 * h, T[1] + s0[1] * sp * (1 - h * 0.8) - L * h ** 1.35 + 0.008 * Math.sin(h * 3.1), T[2] - out + s0[1] * h * 0.8 - 0.002]);
        nn.push(norm([s0[0] * 60, 0.15 + s0[1] * 20 * (1 - h), -0.75 + s0[1] * 30 * h]));
      }
      fita(o, q, nn, 0.011, Math.floor(rnd() * 4), tom(), (0.75 + rnd() * 0.35) * (0.7 + 0.3 * rr), 0.5 + 0.3 * rr, skin, i % 6 === 0 ? 2 : i % 2 ? 0 : 1, (rnd() - 0.5) * 0.8);
    }
    if (id === 'coque') for (let i = 0; i < 190; i++) {
      // voltas em torno do nó, cada uma num plano um pouco torto
      const c: V3 = [T[0], T[1] + 0.006, T[2] - 0.016], lat = (rnd() * 2 - 1) * 1.25, a0 = rnd() * 6.28, sp = 1.5 + rnd(), ly = 0.86 + rnd() * 0.17, q: V3[] = [], nn: V3[] = [], n = 7, tilt = (rnd() - 0.5) * 0.7;
      for (let j = 0; j <= n; j++) { const a = a0 + (j / n) * sp, la = lat + Math.sin(a + tilt) * 0.22, v: V3 = [Math.cos(la) * Math.cos(a), Math.cos(la) * Math.sin(a), -Math.sin(la) * 0.8]; q.push(mad(c, v, 0.031 * ly)); nn.push(norm(v)); }
      fita(o, q, nn, 0.0105, Math.floor(rnd() * 4), tom(), (0.75 + rnd() * 0.35) * (0.4 + 0.6 * st(0.84, 1.02, ly)), 0.55, skin, i % 5 === 0 ? 2 : i % 2 ? 0 : 1, (rnd() - 0.5) * 0.4);
    }
    if (E.shell) {
      // forro: enche por baixo das mechas e segura a forma de longe
      const M = 40, Q = 9, b = o.P.length / 3, [u0, u1] = COL(8), top = rim ? 58 : 88;
      for (let j = 0; j <= Q; j++) for (let i = 0; i <= M; i++) {
        const a = (i / M) * 2 * Math.PI - Math.PI;
        const deg = (e: number): V3 => k.at(a, e * RAD, k.read(k.r, a, e * RAD));
        let hi = rim ? top : 90;
        while (rim && hi > -60 && rim(deg(hi)) > 0.002) hi -= 2;
        let lo = hi;
        // do lado, cabelo curto acaba na têmpora: dali para baixo é só raiz pintada, sem aba pendurada
        const A = Math.abs(a) / RAD, lado = !E.ear && A > 42 && A < 122;
        while (lo > -70 && mask(deg(lo - 2)) > (lado ? 0.16 : 0.07) && !(lado && (deg(lo - 2)[1] - k.eye) / k.H < 0.5)) lo -= 2;
        const e = (hi + (lo - hi) * (j / Q)) * RAD, r0 = k.read(R, a, e), q0 = k.at(a, e, r0);
        const rz: Raiz = { p: q0, n: [0, 1, 0], d: Math.max(0, mask(q0)), a: Math.abs(a) / RAD, y: (q0[1] - k.eye) / k.H };
        const p = k.at(a, e, r0 + E.vol(rz) * E.shell * (j === Q ? 0.1 : 1));
        o.P.push(...p);
        o.N.push(...norm(sub(p, k.c)));
        o.U.push(u0 + (u1 - u0) * Math.abs((((i / M) * 10) % 2) - 1), 0.05 + 0.85 * (j / Q));
        // no alto o forro aparece na risca: mesma cor do fio
        const alto = st(0.62, 0.86, rz.y);
        o.A.push(0.42 + 0.2 * (1 - j / Q) + 0.2 * alto);
        o.C.push(grey, 0.6 + 0.2 * alto, 0);
        o.S.push(255, 0);
      }
      for (let j = 0; j < Q; j++) for (let i = 0; i < M; i++) { const a = b + j * (M + 1) + i, z = a + M + 1; for (const L of o.I) L.push(a, z, a + 1, a + 1, z, z + 1); }
    }
    parts.push(junta(o, 'fios', hb, cb));
  }
  // sobrancelha: fio por fio em cima da pele, sem mancha
  let path: { g: number; q: [number, number][] }[] = [];
  const man = l.sex === 'm';
  if (brow) {
    const o = vazia();
    path = [1, -1].map((g) => {
      // meio da sobrancelha por faixa, do nariz para fora
      const b: number[][] = Array.from({ length: 9 }, () => []);
      let x0 = 9, x1 = 0;
      for (let i = 0; i < brow.pos.length; i += 3) if (brow.pos[i] * g > 0.004) { x0 = Math.min(x0, brow.pos[i] * g); x1 = Math.max(x1, brow.pos[i] * g); }
      for (let i = 0; i < brow.pos.length; i += 3) { const x = brow.pos[i] * g; if (x > 0.004) b[Math.min(8, Math.floor(((x - x0) / (x1 - x0)) * 9))].push(brow.pos[i + 1]); }
      return { g, q: b.map((v, i) => [x0 + ((i + 0.5) / 9) * (x1 - x0), v.length ? (Math.min(...v) + Math.max(...v)) / 2 : NaN] as [number, number]).filter((v) => !Number.isNaN(v[1])) };
    });
    const mo: (number[] | null)[] = (head.morph ?? []).map((m) => (m ? [] : null));
    const gy = l.beard?.grey ?? l.hair?.grey ?? 0;
    for (const { g, q } of path) {
      const X0 = q[0][0] + 0.002, X1 = q[q.length - 1][0] - 0.002;
      for (let i = 0, m = 0; m < (man ? 210 : 165) && i < 900; i++) {
        const t = rnd() ** 0.9, half = (man ? 0.0046 : 0.0034) * (1 - 0.72 * t ** 1.6) * (0.75 + 0.25 * st(0, 0.12, t)), v = (rnd() + rnd() - 1) * half;
        const x = X0 + (X1 - X0) * t, h = face(head, x * g, meio(q, x) + v, ear);
        if (!h) continue;
        m++;
        // no começo o fio sobe; depois deita para fora, e os de cima e de baixo se encontram no meio
        const an = (68 - 62 * st(0, 0.38, t) - 14 * t) * RAD - (v / half) * 0.5 + (rnd() - 0.5) * 0.35, L = (man ? 0.0085 : 0.0068) * (0.7 + rnd() * 0.5) * (1 - 0.35 * t);
        let d: V3 = [Math.cos(an) * g, Math.sin(an) - 0.12 * t, 0];
        d = norm(mad(d, h.n, -dot(d, h.n) + 0.1));
        const p0 = mad(h.p, h.n, 0.0003), p1 = mad(mad(p0, d, L * 0.5), h.n, 0.0004), p2 = mad(mad(p1, norm([d[0], d[1] - 0.12, d[2]]), L * 0.5), h.n, -0.0007);
        fita(o, [p0, p1, p2], [h.n, h.n, h.n], man ? 0.00078 : 0.00066, 9, rnd() < gy * 0.8 ? 0.7 : 0, 1.05 + rnd() * 0.5, 0.85, () => [255, 0], 0);
        mo.forEach((z, c) => { if (z) { const e = h.mix(head.morph![c]!); for (let j = 0; j < 6; j++) z.push(...e); } });
      }
    }
    const b = junta(o, 'brow', hb, cb);
    b.morph = mo.map((m) => (m ? Float32Array.from(m) : null));
    parts.push(b);
  }
  const bw = man ? 0.0052 : 0.0038;
  return {
    parts,
    cranio: k,
    raiz: (p) => {
      const h = id ? st(-0.02, 0.14, mask(p)) * (id === 'raspado' ? 0.8 : 1) : 0;
      let b = 0;
      const s = path.find((v) => v.g === (p[0] > 0 ? 1 : -1)), x = Math.abs(p[0]);
      if (s && p[2] > k.c[2]) {
        const q = s.q, t = (x - q[0][0]) / (q[q.length - 1][0] - q[0][0]);
        if (t > -0.1 && t < 1.08) b = Math.exp(-(((p[1] - meio(q, x)) / (bw * (1 - 0.55 * clamp(t) ** 1.5))) ** 2)) * st(-0.08, 0.14, t) * (1 - st(0.72, 1.06, t));
      }
      return [h, b];
    },
  };
}
/** altura do meio da sobrancelha em x */
function meio(q: [number, number][], x: number): number {
  let i = 1;
  while (i < q.length - 1 && q[i][0] < x) i++;
  return q[i - 1][1] + (q[i][1] - q[i - 1][1]) * clamp((x - q[i - 1][0]) / (q[i][0] - q[i - 1][0]));
}
function junta(o: Saida, id: string, hb: number, cb: number): Part {
  const n = o.P.length / 3, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = hb; si[i * 4 + 1] = cb; sw[i * 4] = o.S[i * 2]; sw[i * 4 + 1] = o.S[i * 2 + 1]; }
  return { id, tile: 'fios', hair: true, kind: KIND.hair, rough: 0.78, pos: Float32Array.from(o.P), nor: Float32Array.from(o.N), uv: Float32Array.from(o.U), si, sw, ix: o.I.map((v) => Uint16Array.from(v)), ao: Float32Array.from(o.A), tint: Float32Array.from(o.C) };
}
/** ponto da pele do rosto na frente de (x, y) */
function face(head: Part, x: number, y: number, ear: (v: number) => boolean): { p: V3; n: V3; mix(m: Float32Array): V3 } | null {
  let best: { t: number; u: number; v: number; z: number } | null = null;
  const P = head.pos, I = head.ix[0];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    if (Math.min(P[a], P[b], P[c]) > x || Math.max(P[a], P[b], P[c]) < x || Math.min(P[a + 1], P[b + 1], P[c + 1]) > y || Math.max(P[a + 1], P[b + 1], P[c + 1]) < y) continue;
    const d = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / d, v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const z = P[a + 2] * (1 - u - v) + P[b + 2] * u + P[c + 2] * v;
    if (!best || z > best.z) best = { t, u, v, z };
  }
  if (!best || ear(I[best.t])) return null;
  const { t, u, v } = best;
  const mix = (g: Float32Array): V3 => [0, 1, 2].map((k) => g[I[t] * 3 + k] * (1 - u - v) + g[I[t + 1] * 3 + k] * u + g[I[t + 2] * 3 + k] * v) as V3;
  return { p: mix(P), n: norm(mix(head.nor)), mix };
}

/** desenho dos fios (ver COL) */
export function fiosTile(x: Ctx, r: { x: number; y: number; w: number; h: number }): void {
  const rnd = sorte(53), cw = r.w / 8, H = r.h, g = cw / 64;
  const strand = (x0: number, x1: number, y0: number, y1: number, w: number, v: number, bend: number, wave = 0, al = 1): void => {
    const n = 12, L: [number, number, number][] = [];
    for (let i = 0; i <= n; i++) { const h = i / n; L.push([x0 + (x1 - x0) * h + bend * Math.sin(h * 3.14) + wave * Math.sin(h * 9 + x0), y0 + (y1 - y0) * h, (w / 2) * (0.55 + 0.45 * Math.sin(h * 2.6)) * (i === n ? 0.15 : 1)]); }
    x.fillStyle = `rgba(${v},${v},${v},${al})`;
    x.beginPath();
    for (const [a, b, q] of L) x.lineTo(a - q, b);
    for (const [a, b, q] of L.reverse()) x.lineTo(a + q, b);
    x.fill();
  };
  for (let c = 0; c < 6; c++) {
    const a = r.x + cw * c, wave = c > 3 ? cw * 0.05 : 0, m = c > 3 ? 0.14 : 0.07;
    x.save();
    x.beginPath(); x.rect(a, r.y, cw, H); x.clip();
    // três tufos dentro da mecha: ponta irregular e vão entre eles
    const tuft = [0.24, 0.52, 0.78].map((u) => [u + (rnd() - 0.5) * 0.08, 0.74 + rnd() * 0.24]);
    for (let i = 0; i < 95; i++) {
      const u = m + rnd() * (1 - 2 * m), t = tuft[Math.floor(rnd() * 3)], e = u + (t[0] - u) * (0.35 + rnd() * 0.45), L = Math.min(0.985, t[1] * (0.78 + rnd() * 0.3));
      const v = Math.round(clamp(0.34 + rnd() * 0.5 + (i > 80 ? 0.12 : 0) - (i < 25 ? 0.12 : 0)) * 255);
      strand(a + u * cw, a + e * cw, r.y + H * rnd() * 0.05, r.y + H * L, (1.5 + rnd() * 1.5) * g, v, (rnd() - 0.5) * cw * 0.09, wave * (0.7 + rnd() * 0.6));
    }
    x.restore();
  }
  for (let i = 0; i < 260; i++) { // crespo: molas miúdas, sem ponta reta
    const h = Math.sqrt(rnd()), u = 6.5 + (rnd() - 0.5) * 0.84 * (1 - 0.45 * h ** 3), v = Math.round((0.3 + rnd() * 0.5) * 255), q = (2.6 + rnd() * 3.6) * g;
    x.strokeStyle = `rgb(${v},${v},${v})`;
    x.lineWidth = (1.1 + rnd() * 0.8) * g;
    x.beginPath();
    x.ellipse(r.x + u * cw, r.y + H * (0.02 + h * 0.93), q, q * (1.6 + rnd()) * (H / r.w), rnd() * 3, rnd() * 6, 3.6 + rnd() * 2.4);
    x.stroke();
  }
  const b = r.x + cw * 7;
  for (let i = 0; i < 5; i++) { const u = 0.05 + rnd() * 0.28; strand(b + u * cw, b + (u + (rnd() - 0.5) * 0.12) * cw, r.y, r.y + H * (0.6 + rnd() * 0.38), 0.95 * g, 170, (rnd() - 0.5) * cw * 0.08, 0, 0.8); }
  strand(b + 0.44 * cw, b + 0.44 * cw, r.y, r.y + H * 0.99, 5.5 * g, 128, 0, 0, 0.95);
  for (let i = 0; i < 70; i++) { const v = Math.round((0.3 + rnd() * 0.32) * 255); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(b + (0.5 + (i / 70) * 0.5) * cw, r.y, (cw * 0.5) / 70 + 1, H); }
}
