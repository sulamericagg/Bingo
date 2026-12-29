/* ============================================================
 *  BICUDOS ANTIGOS, desenho nosso. Nariz inteiro numa superfície só: linhas de nível em planta (superelipse), de baixo para cima.
 *   redondo  = anos 60, nariz gordo e para-lama junto do corpo, boca larga com frisos, faróis nas quinas
 *   quadrado = anos 80, capô reto sobre para-lamas planos, grade retangular funda, farol retangular
 * ============================================================ */
import type * as THREE from 'three';
import { keys } from '../../model/auto';
import { hull } from '../../model/hull';
import { clamp, type Mb, rpoly, type P2, type P3 } from '../../model/mb';
import { S } from '../../model/mats';
import { K, seam } from '../../model/parts';
import { type Chassis, frame, link } from './chassis';
import { type Ctx, fin, type Front, roundLamp, spot } from './parts';
import { arch, inner, room, steps } from './rigs';
import type { Finish } from './spec';

const dark = (b: Mb) => b.use(S.plastic, 0x121416);
const chrome = (b: Mb) => b.use(S.chrome, K.chrome);
const TAU = Math.PI * 2;

/** nariz: níveis [altura, meia largura, z da ponta, quina (2 redonda … 10 viva)] */
interface Nose {
  k: number[][];
  zb: number;
  /** eixo dianteiro e raio do recorte da roda */
  wheel: [z: number, r: number];
  /** boca: centro y, meia largura, meia altura, quina, fundura */
  mouth: [cy: number, a: number, h: number, p: number, d: number];
}
const N = 160;
class Skin {
  private lv: number[][];
  private rows = new Map<number, { pts: P2[]; len: number[]; y: number; hw: number; zf: number; p: number }>();
  constructor(readonly n: Nose) {
    this.lv = n.k.map((q, i) => [i, ...q]);
  }
  private row(t: number) {
    const key = Math.round(t * 4096);
    let r = this.rows.get(key);
    if (r) return r;
    const [, y, hw, zf, p] = keys(this.lv, t);
    const pts: P2[] = [];
    const len = [0];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * (Math.PI / 2);
      // passo mais fino nas pontas, onde a superelipse dispara
      const e = a - Math.sin(4 * a) / 4.4;
      pts.push([hw * Math.max(0, Math.cos(e)) ** (2 / p), this.n.zb + (zf - this.n.zb) * Math.max(0, Math.sin(e)) ** (2 / p)]);
      if (i) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    this.rows.set(key, (r = { pts, len, y, hw, zf, p }));
    return r;
  }
  /** nível t (0 = embaixo), s −1..1 de lado a lado passando pela frente */
  at(t: number, s: number): P3 {
    const r = this.row(t);
    const L = r.len[N] * (1 - Math.abs(s));
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.len[m] <= L) lo = m; else hi = m; }
    const k = clamp((L - r.len[lo]) / (r.len[hi] - r.len[lo] || 1), 0, 1);
    return [Math.sign(s) * (r.pts[lo][0] + (r.pts[hi][0] - r.pts[lo][0]) * k), r.y, r.pts[lo][1] + (r.pts[hi][1] - r.pts[lo][1]) * k];
  }
  level(y: number): number {
    let lo = 0;
    let hi = this.lv.length - 1;
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (keys(this.lv, m)[1] < y) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  /** ponto da frente em (x, y), afastado d para fora */
  front(x: number, y: number, d = 0): P3 {
    const z = (X: number, Y: number) => { const r = this.row(this.level(Y)); return this.n.zb + (r.zf - this.n.zb) * Math.max(0, 1 - Math.min(1, Math.abs(X) / r.hw) ** r.p) ** (1 / r.p); };
    const q = z(x, y);
    if (!d) return [x, y, q];
    const nx = (z(x - 0.01, y) - z(x + 0.01, y)) / 0.02;
    const l = Math.hypot(nx, 1);
    return [x + (nx / l) * d, y, q + d / l];
  }
  /** ponto do lado (x > 0) em (y, z), afastado d */
  side(y: number, z: number, d = 0): P3 {
    const r = this.row(this.level(y));
    const k = clamp((z - this.n.zb) / (r.zf - this.n.zb), 0, 1);
    return [r.hw * Math.max(0, 1 - k ** r.p) ** (1 / r.p) + d, y, z];
  }
  /** contorno da boca: q = 1 na borda */
  lip(a: number, q: number, d = 0, grow = 0): P3 {
    const [cy, w, h, p] = this.n.mouth;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = 1 / Math.pow(Math.abs(c) ** p + Math.abs(s) ** p, 1 / p);
    return this.front(k * c * (w + grow) * q, cy + k * s * (h + grow) * q, d);
  }
  inside(x: number, y: number, g: number): boolean {
    const [cy, w, h, p] = this.n.mouth;
    return Math.abs(x / (w + g)) ** p + Math.abs((y - cy) / (h + g)) ** p < 1;
  }
  /** lataria do nariz, com caixa de roda recortada e a boca aberta */
  draw(b: Mb, col: number): void {
    const m = this.n.k.length - 1;
    const [wz, wr] = this.n.wheel;
    const nu = b.far ? m : m * (b.lo ? 2 : 4);
    const nv = b.far ? 14 : b.lo ? 28 : 84;
    const y0 = this.n.k[0][0];
    const G = b.lo ? 0.14 : 0.075;
    b.use(S.paint, col);
    b.surf((u, v) => {
      const p = this.at((1 - u) * m, v * 2 - 1);
      const dz = p[2] - wz;
      const yb = Math.max(y0, 0.52 + Math.sqrt(Math.max(0, wr * wr - dz * dz)));
      const yT = 1.44;
      if (p[1] < yT) p[1] = yb + ((p[1] - y0) * (yT - yb)) / (yT - y0);
      if (!b.far && p[2] > this.n.zb + 1 && this.inside(p[0], p[1], G)) p[2] -= this.n.mouth[4] + 0.03;
      return p;
    }, nu, nv, { two: 0.015, crease: 46 });
    // fecho atrás, junto da cabine
    b.both(() => b.surf((u, v) => { const p = this.at((1 - v) * m, 1); return [p[0] - u * 0.16, Math.max(p[1], 0.52 + Math.sqrt(Math.max(0, wr * wr - (this.n.zb - wz) ** 2))), this.n.zb]; }, 1, nu, { two: 0.004 }));
    if (b.far) return;
    const n = b.lo ? 28 : 72;
    // chapa em volta da boca, lisa, por cima do recorte
    b.surf((u, v) => this.lip(-v * TAU, 1, 0.003, (1 - u) * (G + (b.lo ? 0.2 : 0.11))), 4, n, { crease: 60 });
    // garganta e fundo
    const D = this.n.mouth[4];
    b.use(S.plastic, 0x090a0b);
    b.surf((u, v) => this.lip(-v * TAU, 1, 0.004 - u * D), 2, n, { crease: 60 });
    b.surf((u, v) => this.lip(-v * TAU, 1.001 - u, -D + 0.004), b.lo ? 3 : 6, n, { crease: 60 });
  }
}
/** miolo da grade dentro da boca */
function mesh(b: Mb, c: Ctx, sk: Skin, kind: string, f: Finish, heavy: boolean): void {
  const [cy, w, h, p, D] = sk.n.mouth;
  const edge = (y: number) => w * Math.max(0, 1 - Math.abs((y - cy) / h) ** p) ** (1 / p);
  const tall = (x: number) => h * Math.max(0, 1 - Math.abs(x / w) ** p) ** (1 / p);
  const n = b.lo ? 24 : 72;
  // aro da boca
  fin(b, heavy ? 'preto' : 'cromado', c);
  b.tube(Array.from({ length: n + 1 }, (_, i) => sk.lip((i / n) * TAU, 1, 0.006)), heavy ? 0.022 : 0.017, b.lo ? 5 : 8, 1);
  if (b.far) return;
  fin(b, f, c);
  const L = (y: number, d: number, r: number) => { const e = edge(y) - 0.004; b.tube(Array.from({ length: 13 }, (_, i) => sk.front(-e + (2 * e * i) / 12, y, d)), r, b.lo ? 4 : 7, 1); };
  if (kind === 'barras') {
    const m = b.lo ? 9 : Math.round(w / 0.042);
    for (let i = -m; i <= m; i++) { const x = (i / (m + 0.4)) * w; const t = tall(x) - 0.004; b.tube([-1, -0.3, 0.3, 1].map((e) => sk.front(x, cy + e * t, -0.03)), 0.0085, b.lo ? 4 : 6, 1); }
    fin(b, 'cromado', c);
    L(cy, -0.016, 0.012);
    return;
  }
  if (kind === 'colmeia') {
    const st = b.lo ? 0.13 : 0.06;
    for (const e of [1, -1]) for (let x = -w - h; x <= w + h; x += st) {
      const pts: P3[] = [];
      for (let i = 0; i <= 14; i++) { const y = cy - h + (2 * h * i) / 14; const X = x + e * (y - cy) * 0.6; if (Math.abs(X) < edge(y)) pts.push(sk.front(X, y, -0.035)); }
      if (pts.length > 1) b.tube(pts, 0.0055, b.lo ? 3 : 5, 1);
    }
    return;
  }
  // lâminas: asa grossa no quadrado, friso arredondado no redondo
  const m = heavy ? 6 : 5;
  for (let i = 0; i < m; i++) {
    const y = cy - h + ((i + 0.5) * 2 * h) / m;
    const e = edge(y) - 0.006;
    const t = ((2 * h) / m) * (heavy ? 0.3 : 0.2);
    const P: P2[] = heavy ? [[t, -D * 0.7], [t * 1.1, -0.012], [t * 0.4, 0.004], [-t * 0.9, -0.012], [-t, -D * 0.5]] : [[t * 0.8, -0.05], [t, -0.016], [0, 0.0], [-t, -0.016], [-t * 0.8, -0.05]];
    b.surf((u, v) => { const [dy, d] = P[Math.round(u * 4)]; return sk.front((v * 2 - 1) * e, y + dy, d); }, 4, b.lo ? 8 : 26, { two: 0.004, crease: heavy ? 28 : 60 });
  }
}
/** farol retangular em moldura: refletor, dois bulbos e vidro com estrias; aponta para +z local */
function boxLamp(b: Mb, c: Ctx, w: number, h: number): void {
  // caixa funda: nasce da lataria mesmo na quina curva
  dark(b).box(w + 0.05, h + 0.05, 0.2, 0, 0, -0.087, 0.018);
  chrome(b).box(w + 0.012, h + 0.012, 0.02, 0, 0, 0.012, 0.012);
  b.use(S.chrome, 0xc8ced3).box(w - 0.012, h - 0.012, 0.012, 0, 0, 0.018, 0.01);
  b.light(0xfff3d8, 0.5).lathe([[h * 0.3, 0.02], [h * 0.22, 0.034], [0, 0.04]], 'z', 0, 0, 0, b.lo ? 8 : 18);
  if (!b.far) b.glass(0xe9f2f6, 0.22).box(w - 0.004, h - 0.004, 0.014, 0, 0, 0.04, 0.007);
  b.fine(() => { b.glass(0xffffff, 0.22); for (let i = -6; i <= 6; i++) b.box(0.004, h - 0.02, 0.004, (i / 13) * w, 0, 0.049, 0); });
  c.lamps?.push({ kind: 'farol', p: b.mark(0, 0, 0.07), d: b.mark(0.05, -0.03, 1, 0), r: 0.12, color: 0xfff3d8 });
}

/* ------------------------------ redondo ------------------------------ */
const RED = new Skin({
  k: [[0.6, 1.1, 5.74, 3.6], [0.84, 1.18, 5.86, 3.6], [1.0, 1.215, 5.93, 3.6], [1.3, 1.225, 5.96, 3.6], [1.5, 1.21, 5.93, 3.6], [1.6, 1.18, 5.87, 3.5], [1.645, 1.12, 5.78, 3.4], [1.67, 1.07, 5.72, 3.3], [1.8, 1.04, 5.66, 3.2], [1.95, 0.98, 5.52, 3.1], [2.06, 0.88, 5.28, 3], [2.13, 0.72, 4.95, 2.8], [2.16, 0.45, 4.5, 2.5], [2.168, 0.02, 4.0, 2.2]],
  zb: 3.84, wheel: [4.65, 0.665], mouth: [1.27, 0.66, 0.2, 2.9, 0.1],
});
const FR: Front = { hw: 1.2, z: 5.95, bow: 0.24, rc: 0.3, wrap: 0.36 };
/** centro do farol: fora da casca, que é curva na quina */
const LYAW = 0.3;
const RWp = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 1.12);
  if (v.z > 3.4) v.z -= 0.17 * k * k * clamp((v.z - 3.4) / 0.4, 0, 1);
  if (v.y > 2.7) v.y -= 0.14 * k * k * clamp((v.y - 2.7) / 0.35, 0, 1);
  if (v.y > 1.9) v.x *= 1 - 0.07 * clamp((v.y - 1.9) / 1.1, 0, 1) ** 1.3;
};
const redNose = (b: Mb, c: { body: number }) => {
  RED.draw(b, c.body);
  b.both(() => b.fine(() => {
    // vinco cromado do capô e respiros do lado
    chrome(b).tube([3.9, 4.3, 4.7, 5.0, 5.25].map((z) => RED.side(1.86, z, 0.004)), 0.01, 7, 4);
    dark(b);
    for (let i = 0; i < 5; i++) b.tube([0, 0.5, 1].map((u) => RED.side(1.735, 4.1 + i * 0.13 + u * 0.09, 0.004)), 0.007, 6, 2);
  }));
  // friso central e enfeite
  chrome(b);
  b.tube([5.55, 5.3, 5.0, 4.6, 4.2, 3.95].map((z) => { let y = 2.17; for (let i = 0; i < 12; i++) { const q = RED.front(0.0, y); y += q[2] > z ? 0.02 / (1 + i * 0.4) : -0.05 / (1 + i * 0.4); y = clamp(y, 1.7, 2.163); } return [0, y + 0.006, z] as P3; }), 0.011, 7, 4);
};
export const redondo: Chassis = {
  nome: 'Redondo',
  r: 0.52, front: 4.65, rear: [0.65, -0.65], xf: 1.0, xr: 0.93,
  eye: [0.46, 2.5, 2.92], steer: [0.46, 2.08, 3.46],
  inner: { w: 1.04, floor: 1.2, roof: 2.94, back: 2.62, dash: 3.7 },
  king: [0, 1.28, 0.15], hose: [0, 2.0, 2.52],
  hooks: { front: [[0.42, 0.6, 6.08], [-0.42, 0.6, 6.08]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.6, y: 1.04, x: 0.4, h: 0.28, r: 0.52, front: 4.65, rear: [0.65, -0.65], king: 0.15, tail: 0.48 },
  frame(b, c) {
    frame(b, redondo.run, c);
    if (!c.bed) link(b, 1.3, 2.2, 1.08);
    b.both(() => {
      arch(b, 4.65, 0.52, 0.655, 0.6, 1.19);
      steps(b, 1.12, [0.5, 0.8], 3.36, 0.56);
    });
  },
  cab(b, c) {
    b.mud = { y0: 0.6, y1: 1.5, k: 0.4 };
    redNose(b, c);
    b.both(() => {
      // farol na quina, em concha pintada com aro cromado; pisca em gota no para-lama
      const p = RED.front(0.93, 1.27);
      const yaw = LYAW;
      b.at(p[0] + 0.02, 1.27, p[2] + 0.085, () => {
        b.use(S.paint, c.body).lathe([[0.215, -0.24], [0.2, -0.1], [0.176, -0.015], [0.158, 0.014], [0.146, 0.012]].reverse() as P2[], 'z', 0, 0, 0, b.lo ? 14 : 34);
        roundLamp(b, c, 0.13, 'cromado', { kind: 'farol' });
      }, 0, yaw);
      const q = RED.side(1.56, 5.0);
      b.at(q[0] - 0.05, 1.6, 5.02, () => { chrome(b).box(0.07, 0.02, 0.15, 0, 0, 0, 0.01); b.light(K.amber, 0.45).box(0.055, 0.05, 0.12, 0, 0.028, 0, 0.024); });
    });
    b.warp = RWp;
    const n = b.lo ? 3 : 9;
    const door: P2[] = rpoly([[2.94, 2.02, 0.09], [3.74, 1.99, 0.08], [3.58, 2.64, 0.16], [2.94, 2.7, 0.14]], 0.1, b.lo ? 2 : 6);
    hull(b, {
      sil: rpoly([[2.56, 1.08, 0.1], [3.9, 1.08, 0.08], [3.96, 1.96, 0.16], [3.72, 2.74, 0.26], [3.36, 3.02, 0.42], [2.86, 3.03, 0.36], [2.58, 2.74, 0.34], [2.54, 1.9, 0.3]], 0.12, n),
      hw: 1.12, r: 0.25, t: 0.05, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 3.2, left: [door], right: [door],
      open: [{ by: 'y', a: 2.12, b: 2.72, side: 'f', hx: 0.92 }, { by: 'y', a: 2.16, b: 2.6, side: 'b', hx: 0.62 }],
    });
    b.fine(() => { for (const s of [1, -1]) seam(b, 1.122, s, rpoly([[2.84, 1.2, 0.08], [3.82, 1.2, 0.12], [3.88, 1.92, 0.12], [3.64, 2.72, 0.18], [2.84, 2.8, 0.14]], 0.1, 6), 0.014); });
    b.warp = null;
    b.both(() => {
      b.use(S.paint, c.trim).box(0.012, 0.075, 1.24, 1.122, 1.7, 3.24, 0.005);
      chrome(b).box(0.03, 0.035, 0.16, 1.145, 1.86, 2.96, 0.012);
      b.fine(() => chrome(b).box(0.012, 0.012, 1.24, 1.126, 1.745, 3.24, 0.004).box(0.012, 0.012, 1.24, 1.126, 1.655, 3.24, 0.004));
      b.fine(() => b.use(S.rubber, 0x101113).bar([0.72, 2.12, 3.83], [0.24, 2.32, 3.85], 0.009, 6));
    });
    for (const q of [1, -1]) spot(b, c, q > 0 ? 'portaE' : 'portaD', 0.86, 0.42, q * 1.125, 1.42, 3.32, (q * Math.PI) / 2, 0, 0.1);
    spot(b, c, 'capo', 1.0, 1.0, 0, 2.1, 4.7, 0, -Math.PI / 2, 0.4);
    spot(b, c, 'brisa', 1.6, 0.14, 0, 2.66, 3.77, 0, -0.29, 0.14);
  },
  inside: (b) => { inner(b, 1.02, 1.18, 3.6, 0.46, 2.86); room(b, redondo.inner, 1.18, 2.86); },
  nose: redNose,
  sockets: {
    antena: { at: [1.0, 2.74, 3.5], both: true },
    buzina: { at: [0, 3.01, 3.05] },
    milha: { at: [0, 0.62, 0], w: 0.86, front: FR },
    parachoque: { at: [0, 0.44, 0], h: 0.32, len: 0.9, front: FR },
    defletor: { at: [0, 3.0, 2.95], w: 0.9, len: 0.85, h: 0.8, crown: 0.1 },
    escape: { at: [1.02, 1.3, 2.42], both: true, h: 2.2, len: 0.42 },
    tanque: { at: [0.9, 0.74, 2.02], both: true, len: 1.1, w: 0.31, h: 0.62 },
    saia: { at: [0, 0.38, 2.5], w: 1.2, len: 1.1, h: 0.5 },
    retrovisor: { at: [1.09, 2.34, 3.72], both: true, h: 0.7 },
    clima: { at: [0, 3.01, 2.95] },
    pala: { at: [0, 2.8, 0], w: 0.9, crown: 0.1, front: { hw: 1.12, z: 3.72, bow: 0.18, rc: 0.22, wrap: 0 } },
    grade: { at: [0, 1.07, 0], h: 0.4, own: (b, c, kind, f) => mesh(b, c, RED, kind, f === 'preto' ? 'aco' : f, false) },
    luzteto: { at: [0, 3.0, 3.24], w: 0.72, crown: 0.08, front: { hw: 1.12, z: 0, bow: 0.14, rc: 0.2, wrap: 0 } },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
    carroceria: { at: [0, 1.36, 2.32], len: 5.5 },
  },
};

/* ------------------------------ quadrado ------------------------------ */
const QUA = new Skin({
  k: [[0.62, 1.15, 5.86, 8], [0.84, 1.19, 5.91, 8], [0.98, 1.205, 5.94, 9], [1.42, 1.205, 5.94, 9], [1.49, 1.19, 5.925, 9], [1.512, 1.12, 5.915, 9], [1.52, 0.88, 5.91, 9], [1.58, 0.865, 5.905, 9], [2.0, 0.84, 5.86, 9], [2.075, 0.81, 5.79, 8], [2.105, 0.75, 5.62, 7], [2.16, 0.68, 4.9, 6], [2.2, 0.55, 4.3, 5], [2.21, 0.02, 3.98, 4]],
  zb: 3.84, wheel: [4.65, 0.665], mouth: [1.5, 0.7, 0.44, 12, 0.13],
});
const FQ: Front = { hw: 1.24, z: 6.0, bow: 0.06, rc: 0.14, wrap: 0.6 };
const QWp = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 1.12);
  if (v.z > 3.4) v.z -= 0.09 * k ** 3 * clamp((v.z - 3.4) / 0.4, 0, 1);
  if (v.y > 2.95) v.y -= 0.06 * k * k * clamp((v.y - 2.95) / 0.2, 0, 1);
  if (v.y > 2) v.x *= 1 - 0.045 * clamp((v.y - 2) / 1.1, 0, 1);
};
const quaNose = (b: Mb, c: { body: number }) => {
  QUA.draw(b, c.body);
  b.both(() => b.fine(() => {
    // emenda do capô basculante e respiro
    b.use(S.rubber, 0x17181a).tube([3.86, 4.5, 5.2, 5.7].map((z) => QUA.side(1.565, z, 0.002)), 0.006, 5, 2);
    dark(b);
    for (let i = 0; i < 6; i++) b.box(0.03, 0.018, 0.34, QUA.side(1.7 + i * 0.035, 4.3, -0.004)[0], 1.7 + i * 0.035, 4.3, 0.004);
  }));
};
export const quadrado: Chassis = {
  nome: 'Quadrado',
  r: 0.52, front: 4.65, rear: [0.65, -0.65], xf: 1.02, xr: 0.93,
  eye: [0.48, 2.58, 2.98], steer: [0.48, 2.16, 3.5],
  inner: { w: 1.06, floor: 1.26, roof: 3.06, back: 2.3, dash: 3.74 },
  king: [0, 1.28, 0.15], hose: [0, 2.0, 2.18],
  hooks: { front: [[0.42, 0.6, 6.14], [-0.42, 0.6, 6.14]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.7, y: 1.06, x: 0.43, h: 0.3, r: 0.52, front: 4.65, rear: [0.65, -0.65], king: 0.15, tail: 0.48 },
  frame(b, c) {
    frame(b, quadrado.run, c);
    if (!c.bed) link(b, 1.3, 2.0, 1.1);
    b.both(() => {
      arch(b, 4.65, 0.52, 0.655, 0.6, 1.2);
      steps(b, 1.17, [0.5, 0.78, 1.04], 3.38, 0.6);
    });
  },
  cab(b, c) {
    b.mud = { y0: 0.6, y1: 1.5, k: 0.4 };
    quaNose(b, c);
    b.both(() => {
      const p = QUA.front(0.9, 1.22);
      b.at(0.915, 1.215, p[2] + 0.004, () => boxLamp(b, c, 0.32, 0.21), 0, 0.03);
      b.light(K.amber, 0.45).box(0.05, 0.2, 0.09, 1.168, 1.215, p[2] - 0.075, 0.014, 0, 0.5);
      // faixa de duas cores: para-lama, capô e porta
      b.use(S.paint, c.trim);
      b.surf((u, v) => QUA.side(1.36 - u * 0.12, 5.7 - v * 1.86, 0.006), 1, b.lo ? 4 : 16);
      b.box(0.008, 0.12, 1.5, 1.1235, 1.3, 3.1, 0.003);
    });
    b.warp = QWp;
    const q = b.lo ? 1 : 5;
    const door: P2[] = rpoly([[3.0, 2.12, 0.05], [3.78, 2.08, 0.06], [3.62, 2.86, 0.08], [3.0, 2.9, 0.06]], 0.06, q);
    const vent: P2[] = rpoly([[2.42, 2.2], [2.78, 2.2], [2.78, 2.78], [2.42, 2.78]], 0.05, q);
    hull(b, {
      sil: rpoly([[2.2, 1.12, 0.06], [3.92, 1.12, 0.06], [3.97, 2.1, 0.08], [3.74, 2.98, 0.12], [3.56, 3.12, 0.16], [2.36, 3.16, 0.14], [2.2, 3.0, 0.12]], 0.08, q),
      hw: 1.12, r: 0.11, t: 0.05, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 3.1, left: [door, vent], right: [door, vent],
      open: [{ by: 'y', a: 2.22, b: 2.92, side: 'f', hx: 0.98 }],
    });
    b.fine(() => { for (const s of [1, -1]) seam(b, 1.1215, s, rpoly([[2.9, 1.24], [3.84, 1.24], [3.88, 2.06], [3.66, 2.96], [2.9, 2.98]], 0.07, 5), 0.014); });
    b.warp = null;
    b.both(() => {
      dark(b).box(0.03, 0.05, 0.17, 1.138, 1.96, 3.04, 0.012);
      chrome(b).tube([[1.125, 1.5, 2.86], [1.185, 1.53, 2.86], [1.185, 2.5, 2.86], [1.12, 2.53, 2.86]], 0.014, 8, 4);
      b.fine(() => b.use(S.rubber, 0x101113).bar([0.8, 2.2, 3.93], [0.16, 2.34, 3.95], 0.009, 6));
    });
    for (const s of [1, -1]) spot(b, c, s > 0 ? 'portaE' : 'portaD', 0.86, 0.42, s * 1.125, 1.62, 3.4, (s * Math.PI) / 2, 0, 0.1);
    spot(b, c, 'capo', 1.1, 1.3, 0, 2.12, 4.85, 0, -Math.PI / 2, 0.3);
    spot(b, c, 'brisa', 1.7, 0.15, 0, 2.85, 3.82, 0, -0.26, 0.1);
  },
  inside: (b) => { inner(b, 1.04, 1.24, 3.64, 0.48, 2.96); room(b, quadrado.inner, 1.24, 2.96); },
  nose: quaNose,
  sockets: {
    antena: { at: [1.02, 3.06, 3.4], both: true },
    buzina: { at: [0, 3.14, 3.1] },
    milha: { at: [0, 0.62, 0], w: 0.95, front: FQ },
    parachoque: { at: [0, 0.44, 0], h: 0.36, len: 1.1, front: FQ },
    defletor: { at: [0, 3.13, 2.8], w: 0.95, len: 0.95, h: 0.85, crown: 0.06 },
    escape: { at: [1.02, 1.35, 2.08], both: true, h: 2.4, len: 0.44 },
    tanque: { at: [0.9, 0.74, 1.98], both: true, len: 1.5, w: 0.31, h: 0.62 },
    saia: { at: [0, 0.38, 2.4], w: 1.22, len: 1.4, h: 0.6 },
    retrovisor: { at: [1.1, 2.44, 3.78], both: true, h: 0.8 },
    clima: { at: [0, 3.14, 2.8] },
    pala: { at: [0, 2.98, 0], w: 0.98, crown: 0.06, front: { hw: 1.12, z: 3.75, bow: 0.09, rc: 0.14, wrap: 0 } },
    grade: { at: [0, 1.06, 0], h: 0.88, own: (b, c, kind, f) => mesh(b, c, QUA, kind, f, true) },
    luzteto: { at: [0, 3.13, 3.46], w: 0.86, crown: 0.05, front: { hw: 1.12, z: 0, bow: 0.08, rc: 0.14, wrap: 0 } },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
    carroceria: { at: [0, 1.38, 2.0], len: 5.2 },
  },
};
