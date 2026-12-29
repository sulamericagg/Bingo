/** PNEUS E RODAS de caminhão: banda com blocos de verdade, lateral com letras em relevo, quatro aros. */
import * as THREE from 'three';
import { MARCA } from '../../model/marca';
import { fixo, lod } from '../../model/level';
import { S, solidMat } from '../../model/mats';
import { geom, levels, type Mb, type P2 } from '../../model/mb';
import { PAINT } from './paint';

export type TyreModel = 'estrada' | 'misto' | 'barro';
export type RimModel = 'aco' | 'liga' | 'raiada' | 'estrela';
export const TYRE_NAME: Record<TyreModel, string> = { estrada: 'ESTRADÃO', misto: 'SERRANO', barro: 'BARREIRO' };
const TAU = Math.PI * 2;
const RUB = 0x1a1b1d;

/** bloco da banda: arco a0..a1, x0..x1, torcido (skew = quanto o ângulo avança de x0 a x1) */
function block(b: Mb, x0: number, x1: number, a0: number, a1: number, skew: number, r0: number, r1: number, drop: (x: number) => number, bev = 0.0035): void {
  const P = (x: number, a: number, r: number): [number, number, number] => [x, Math.cos(a) * r, Math.sin(a) * r];
  const c = [[x0, a0, 0], [x1, a0, skew], [x1, a1, skew], [x0, a1, 0]];
  const mx = (x0 + x1) / 2;
  const ma = (a0 + a1 + skew) / 2;
  const tp = c.map(([x, a, s]) => {
    const X = x + Math.sign(mx - x) * bev;
    const A = a + s + (Math.sign(ma - (a + s)) * bev) / r1;
    return P(X, A, r1 - drop(X));
  });
  const bt = c.map(([x, a, s]) => P(x, a + s, r0 - drop(x)));
  const top = tp.map((p) => b.vert(p[0], p[1], p[2], 0, p[1], p[2], 0.02));
  b.quad(top[0], top[3], top[2], top[1]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [p, q, s, t] = [tp[i], tp[j], bt[j], bt[i]];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out = n[0] * (p[0] + q[0] - 2 * mx) + n[1] * (p[1] + q[1] - 2 * Math.cos(ma) * r1) + n[2] * (p[2] + q[2] - 2 * Math.sin(ma) * r1);
    if (out < 0) n = n.map((k) => -k);
    const V = [p, q, s, t].map((k) => b.vert(k[0], k[1], k[2], n[0], n[1], n[2]));
    if (out < 0) b.quad(V[0], V[3], V[2], V[1]);
    else b.quad(V[0], V[1], V[2], V[3]);
  }
}
function tyre(b: Mb, m: TyreModel, r: number, h: number, ri: number): void {
  const dep = m === 'barro' ? 0.021 : 0.0145;
  // ombro abaulado
  const drop = (x: number) => 0.004 * (x / h) ** 2 + 0.016 * Math.max(0, Math.abs(x / h) - 0.78) ** 1.6 * 10;
  b.use([0.9, 0, 0, 0], RUB);
  const rb = r - dep;
  const side: P2[] = [[ri * 0.97, 0.8], [ri * 1.02, 0.92], [ri * 1.07, 0.955], [ri * 1.1, 0.94], [ri * 1.16, 0.985], [r * 0.76, 1.03], [r * 0.82, 1.035], [r * 0.87, 1.01], [r * 0.91, 0.99], [r * 0.915, 1.0], [r * 0.925, 1.0], [r * 0.93, 0.985]];
  const tr: P2[] = [];
  const nT = b.lo ? 5 : 11;
  for (let i = 0; i < nT; i++) {
    const x = -1 + (2 * i) / (nT - 1);
    tr.push([(b.lo ? r - 0.003 : rb) - drop(x * h * 0.96), x * h * 0.96]);
  }
  b.lathe([...(b.lo ? side.filter((_, i) => i % 2 === 0) : side).map(([q, k]): P2 => [q, -k * h]), ...tr, ...(b.lo ? side.filter((_, i) => i % 2 === 0) : side).map(([q, k]): P2 => [q, k * h]).reverse()], 'x', 0, 0, 0, b.lo ? 60 : 72);
  if (b.lo) return;
  b.use([0.86, 0, 0, 0], 0x202124);
  const W = h * 0.955;
  if (m === 'barro') {
    const n = 26;
    for (let i = 0; i < n; i++)
      for (const s of [1, -1]) {
        const a = ((i + (s > 0 ? 0 : 0.5)) / n) * TAU;
        const w = (TAU / n) * 0.56;
        // garra em dois lances, do meio ao ombro
        block(b, s * 0.03 * W, s * 0.5 * W, a, a + w, 0.075, rb - 0.003, r, drop, 0.004);
        block(b, s * 0.52 * W, s * 0.99 * W, a + 0.075, a + 0.075 + w * 1.05, 0.03, rb - 0.003, r, drop, 0.004);
        // degrau no ombro
        b.at(0, 0, 0, () => b.box(0.012, 0.045, r * w * 0.8, s * (h * 0.985), r * 0.925, 0, 0.004), a + 0.105 + w / 2);
      }
    return;
  }
  const ribs = m === 'misto' ? [[-0.99, -0.6], [-0.54, -0.18], [-0.12, 0.12], [0.18, 0.54], [0.6, 0.99]] : [[-0.99, -0.64], [-0.58, -0.22], [-0.17, 0.17], [0.22, 0.58], [0.64, 0.99]];
  const n = m === 'misto' ? 46 : 78;
  ribs.forEach(([x0, x1], k) => {
    const sk = (m === 'misto' ? 0.05 : 0.018) * (k % 2 ? -1 : 1);
    const fill = m === 'misto' ? 0.84 : 0.935;
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5) / n) * TAU;
      const d = TAU / n;
      if (m === 'misto') {
        // bloco cortado ao meio por uma lâmina fina
        block(b, x0 * W, x1 * W, a, a + d * fill * 0.475, sk, rb - 0.002, r, drop, 0.0022);
        block(b, x0 * W, x1 * W, a + d * fill * 0.525, a + d * fill, sk, rb - 0.002, r, drop, 0.0022);
      } else block(b, x0 * W, x1 * W, a, a + d * fill, sk, rb - 0.002, r, drop, 0.0016);
    }
  });
  // cortes do ombro
  for (let i = 0; i < 60; i++) for (const s of [1, -1]) b.at(0, 0, 0, () => b.box(0.006, 0.026, 0.02, s * h * 0.992, r * 0.945, 0, 0.002), (i / 60) * TAU);
}

const jig = (i: number) => { const v = Math.sin(i * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
/** raio em que o caminhão roda com o pneu rasgado (m) */
export const TORN_R = 0.375;
/** pneu estourado: carcaça murcha com um pedaço faltando, tiras da banda soltas e arame à mostra */
function torn(b: Mb, r: number, h: number, ri: number): void {
  const n = b.lo ? 28 : 84;
  const wob = (a: number, q: number) => Math.sin(a * 3 + q) * 0.5 + Math.sin(a * 7.3 + q * 2.1) * 0.3 + Math.sin(a * 17 + q * 3.7) * 0.2;
  // laterais caídas sobre o aro, de borda rasgada
  b.use([0.94, 0, 0.1, 0.1], RUB);
  for (const s of [1, -1])
    b.surf((u, v) => {
      const a = v * TAU;
      const edge = ri * 1.02 + 0.055 + 0.035 * wob(a, s) + 0.02 * jig(Math.round(v * n) + (s > 0 ? 0 : 50));
      const q = ri * 0.97 + (Math.max(ri * 1.03, edge) - ri * 0.97) * u;
      return [s * h * (0.84 + 0.2 * Math.sin(u * 2.6) + 0.05 * wob(a, 4 + s)), Math.cos(a) * q, Math.sin(a) * q];
    }, b.lo ? 3 : 6, n, { two: 0.012, crease: 50, flip: s < 0 });
  if (b.far) return;
  // resto da banda em dois arcos, ainda presa
  const strip = (a0: number, len: number, x: number, w: number, lift: (t: number) => number, q: number) => {
    const m = b.lo ? 6 : 18;
    b.use([0.92, 0, 0.05, 0.1], 0x202124);
    b.surf((u, v) => {
      const a = a0 + u * len;
      const R = ri + 0.05 + lift(u);
      const e = (v * 2 - 1) * w * (1 - 0.35 * u ** 3 * (0.5 + 0.5 * Math.sin(q * 9)));
      return [x + e + 0.02 * Math.sin(u * 8 + q), Math.cos(a) * R + 0.004 * wob(a, q), Math.sin(a) * R];
    }, m, 4, { two: 0.02, crease: 40 });
    if (b.lo) return;
    // desenho da banda que sobrou na tira
    for (let i = 1; i < 11; i++) {
      const u = i / 11;
      const a = a0 + u * len;
      const R = ri + 0.05 + lift(u) + 0.006;
      for (const e of [-0.55, 0, 0.55]) b.at(x + e * w, Math.cos(a) * R, Math.sin(a) * R, () => b.box(w * 0.42, 0.012, len * 0.06 * R, 0, 0, 0, 0.003), a - Math.atan2((lift(u + 0.02) - lift(u - 0.02)) / (0.04 * len), R));
    }
    // arame na ponta
    b.use(S.steel, 0x8d8a84);
    for (let i = 0; i < 7; i++) {
      const a = a0 + len;
      const R = ri + 0.05 + lift(1);
      const k = jig(i + q * 7);
      b.tube([[x + (i / 3 - 1) * w * 0.8, Math.cos(a) * R, Math.sin(a) * R], [x + (i / 3 - 1) * w, Math.cos(a + 0.12) * (R + 0.02 * k), Math.sin(a + 0.12) * (R + 0.02 * k)], [x + (i / 3 - 1) * w * 1.1, Math.cos(a + 0.2 + 0.1 * k) * (R + 0.06 * k - 0.01), Math.sin(a + 0.2 + 0.1 * k) * (R + 0.06 * k - 0.01)]], 0.0016, 4, 2);
    }
  };
  const free = r - ri - 0.05;
  strip(0.2, 1.5, 0, h * 0.8, (t) => 0.01 + 0.03 * t, 1);
  strip(2.0, 0.95, h * 0.25, h * 0.55, (t) => 0.02 + free * 1.15 * t ** 1.6, 2);
  strip(3.3, 1.25, -h * 0.2, h * 0.6, (t) => 0.01 + free * 0.7 * t * t, 3);
  strip(4.8, 0.7, h * 0.1, h * 0.75, (t) => 0.02 + free * 1.5 * t ** 1.8, 4);
}
/** brilho do tambor quente, visto pelos furos da roda e por dentro */
export function hotDrum(dual: boolean): { mesh: THREE.Mesh; set(k: number): void; dispose(): void } {
  const ri = 0.292;
  const x = (dual ? 0.168 + 0.003 : 0.075) - 0.036;
  const g = new THREE.LatheGeometry([[ri * 0.835, -0.13], [ri * 0.835, -0.012], [ri * 0.79, 0], [ri * 0.36, 0]].map(([q, y]) => new THREE.Vector2(q, y)), 32).rotateZ(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.x = x;
  mesh.visible = false;
  return {
    mesh,
    // 0,25 começa a avermelhar; 1 = laranja claro
    set(k) {
      const q = Math.max(0, Math.min(1, (k - 0.2) / 0.8));
      mesh.visible = q > 0.01;
      m.color.setRGB(1.5 * q ** 0.8, 0.85 * q ** 2.2, 0.3 * q ** 4);
    },
    dispose() { g.dispose(); m.dispose(); },
  };
}
const circle = (r: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]);
export const NUTS = ['sext', 'capa', 'espeto', 'dourada'] as const;
export type NutModel = (typeof NUTS)[number];
function nut(b: Mb, x: number, a: number, r: number, q: number, k: NutModel): void {
  const y = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  const c = k === 'dourada' ? 0xe2b04c : 0xd6dadd;
  b.use(S.chrome, c).cyl(q * 1.35, 0.005, 'x', x + 0.0025, y, z, 18, 0.0015).cyl(q, 0.022, 'x', x + 0.014, y, z, 6, 0.002);
  if (k === 'capa') b.lathe([[q * 1.15, 0.003], [q * 1.12, 0.03], [q * 0.95, 0.042], [q * 0.55, 0.049], [0, 0.051]], 'x', x, y, z, 16);
  else if (k === 'espeto') b.lathe([[q * 1.15, 0.003], [q * 1.1, 0.022], [q * 0.62, 0.05], [q * 0.12, 0.094], [0, 0.096]], 'x', x, y, z, 16);
  else b.cyl(q * 0.5, 0.036, 'x', x + 0.02, y, z, 10, 0.002);
}
/** aro: s = +1 roda da frente (disco para fora), −1 = dupla (disco fundo) */
function rim(b: Mb, m: RimModel, ri: number, h: number, dual: boolean, nuts: NutModel): void {
  const seg = 56;
  const paint: [typeof S.paint | typeof S.steel, number] = [S.paint, PAINT.roda];
  const L = (p: P2[], sf = paint) => b.use(...sf).lathe(p, 'x', 0, 0, 0, seg);
  // aba e barril (por fora e por dentro)
  const lip = ri * 1.035;
  const xo = h * 0.93;
  L([[ri * 0.9, -xo * 0.9], [ri * 0.9, xo * 0.35], [ri * 0.945, xo * 0.62], [ri * 0.955, xo * 0.86], [lip * 0.985, xo * 0.93], [lip, xo], [lip * 0.99, xo * 1.035], [lip * 0.965, xo * 1.03]].map(([a, c]): P2 => [a, c]).reverse() as P2[], m === 'estrela' ? [S.chrome, 0xe2c067] : paint);
  if (b.far) {
    L([[ri * 0.92, xo * 0.3], [0, xo * 0.42]]);
    return;
  }
  const xd = dual ? h * 0.02 : h * 0.5;
  // disco com furos de verdade
  const N = m === 'raiada' ? 10 : m === 'estrela' ? 5 : 10;
  const holes: P2[][] = [];
  if (!b.lo)
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * TAU;
      const p: P2[] = [];
      const add = (r: number, w: number) => p.push([Math.cos(a + w) * r * ri, Math.sin(a + w) * r * ri]);
      if (m === 'aco') for (let q = 0; q < 14; q++) { const t = (q / 14) * TAU; const cx = Math.cos(a) * ri * 0.72; const cy = Math.sin(a) * ri * 0.72; p.push([cx + Math.cos(t) * ri * 0.083, cy + Math.sin(t) * ri * 0.083]); }
      else if (m === 'liga') for (let q = 0; q < 18; q++) { const t = (q / 18) * TAU; const c = Math.cos(t); const s = Math.sin(t); add(0.72 + 0.062 * c, Math.sign(s) * Math.abs(s) ** 0.7 * 0.175); }
      else if (m === 'raiada') for (const [r, w] of [[0.5, -0.1], [0.5, 0.1], [0.55, 0.17], [0.8, 0.235], [0.84, 0.2], [0.84, -0.2], [0.8, -0.235], [0.55, -0.17]] as P2[]) add(r, w);
      else for (const [r, w] of [[0.46, -0.16], [0.44, 0], [0.46, 0.16], [0.6, 0.34], [0.8, 0.47], [0.85, 0.4], [0.86, 0], [0.85, -0.4], [0.8, -0.47], [0.6, -0.34]] as P2[]) add(r, w);
      holes.push(p);
    }
  const th = m === 'raiada' || m === 'estrela' ? 0.034 : 0.016;
  b.use(...(m === 'estrela' ? ([[0.28, 0.2, 0, 0], 0x17181a] as [typeof S.paint, number]) : paint));
  b.plate(circle(ri * 0.915, b.lo ? 28 : 60), th, xd, 0, 0, b.lo ? 0 : 0.0045, holes);
  // fundo escuro: tambor de freio
  b.use(S.iron, 0x2b2623).lathe([[ri * 0.82, xd - 0.16], [ri * 0.82, xd - 0.05], [ri * 0.78, xd - 0.04], [0, xd - 0.04]], 'x', 0, 0, 0, 40);
  if (b.lo) {
    b.use(S.chrome, 0xc9ced2).cyl(ri * 0.3, 0.09, 'x', xd + 0.04, 0, 0, 20, 0.01);
    return;
  }
  // assento do cubo, calota e porcas
  L([[ri * 0.5, xd + th / 2 - 0.001], [ri * 0.485, xd + th / 2 + 0.008], [ri * 0.3, xd + th / 2 + 0.008]]);
  const nx = xd + th / 2 + 0.008;
  for (let i = 0; i < 10; i++) nut(b, nx, (i / 10) * TAU, ri * 0.405, 0.0145, nuts);
  const cap = dual ? 0.12 : 0.055;
  b.use(...(m === 'estrela' ? ([S.chrome, 0xe2c067] as [typeof S.chrome, number]) : ([S.chrome, 0xdfe3e6] as [typeof S.chrome, number])));
  b.lathe([[ri * 0.315, nx - 0.002], [ri * 0.31, nx + 0.01], [ri * 0.27, nx + 0.016], [ri * 0.262, nx + cap * 0.75], [ri * 0.235, nx + cap * 0.95], [ri * 0.13, nx + cap], [ri * 0.12, nx + cap + 0.006], [0, nx + cap + 0.008]], 'x', 0, 0, 0, 48);
  // bico
  b.use([0.4, 0.8, 0, 0], 0xb08d4a).bar([xd + 0.004, ri * 0.86, 0], [xd + 0.05, ri * 0.885, 0], 0.004, 8);
}
const cache = new Map<string, THREE.BufferGeometry[]>();
const texts = new Map<string, THREE.MeshStandardMaterial>();
/** letras em relevo da lateral */
function text(m: TyreModel): THREE.MeshStandardMaterial {
  let q = texts.get(m);
  if (q) return q;
  const W = 4096;
  const H = 128;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const a = mk();
  const bp = mk();
  const draw = (x: CanvasRenderingContext2D, fill: string) => {
    x.fillStyle = fill;
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    for (const o of [0, W / 2]) {
      x.font = "800 104px 'Fredoka',system-ui,sans-serif";
      x.fillText(MARCA.nome.toUpperCase() + ' ' + TYRE_NAME[m], o + W * 0.14, H * 0.52, W * 0.23);
      x.font = "600 52px 'Fredoka',system-ui,sans-serif";
      x.fillText('295/80 R22.5', o + W * 0.325, H * 0.34, W * 0.1);
      x.font = "600 34px 'Fredoka',system-ui,sans-serif";
      x.fillText('152/148 M · TUBELESS · RADIAL', o + W * 0.36, H * 0.74, W * 0.15);
      x.beginPath();
      x.moveTo(o + W * 0.46, H * 0.5);
      x.lineTo(o + W * 0.445, H * 0.24);
      x.lineTo(o + W * 0.445, H * 0.76);
      x.fill();
    }
  };
  const xa = a.getContext('2d')!;
  draw(xa, 'rgba(64,66,70,1)');
  const xb = bp.getContext('2d')!;
  xb.fillStyle = '#000';
  xb.fillRect(0, 0, W, H);
  xb.filter = 'blur(1.5px)';
  draw(xb, '#fff');
  const t = new THREE.CanvasTexture(a);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const u = new THREE.CanvasTexture(bp);
  u.anisotropy = 8;
  q = new THREE.MeshStandardMaterial({ map: t, bumpMap: u, bumpScale: 2, transparent: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  texts.set(m, q);
  return q;
}
function ringGeo(r0: number, r1: number, x0: number, x1: number, s: number): THREE.BufferGeometry {
  const P: number[] = [];
  const U: number[] = [];
  const N: number[] = [];
  const I: number[] = [];
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    for (const [r, x, v] of [[r0, x0, 0], [(r0 + r1) / 2, Math.max(x0, x1) + 0.0055, 0.5], [r1, x1, 1]]) {
      P.push(s * x, Math.cos(a) * r, Math.sin(a) * r);
      U.push(s > 0 ? 1 - i / n : i / n, v);
      N.push(s, 0, 0);
      }
    if (i < n) for (const k of [0, 1]) { const q = i * 3 + k; if (s > 0) I.push(q, q + 1, q + 4, q, q + 4, q + 3); else I.push(q, q + 4, q + 1, q, q + 3, q + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
/** roda pronta: face boa em +x; dual = par traseiro. O disco e o pneu usam `mat` (pintura do caminhão) */
export function truckWheel(tm: TyreModel, rm: RimModel, dual: boolean, mat: THREE.Material = solidMat(), r = 0.52, nuts: NutModel = 'sext', burst = false): THREE.Group {
  const h = 0.15;
  const ri = 0.292;
  const off = dual ? 0.168 : 0;
  const key = [tm, rm, dual, r, nuts, burst, lod(), fixo()].join();
  let g = cache.get(key);
  if (!g) {
    g = [0, 1, 2].map((l) =>
      (fixo() ? l !== fixo() : l < lod())
        ? new THREE.BufferGeometry()
        : geom((b) => {
            b.edge = 0;
            b.at(off, 0, 0, () => {
              if (burst) torn(b, r, h, ri);
              else tyre(b, tm, r, h, ri);
              rim(b, rm, ri, h, dual, nuts);
            });
            if (dual)
              b.at(-off, 0, 0, () => {
                tyre(b, tm, r, h, ri);
                b.use(S.paint, PAINT.roda).lathe([[ri, h * 0.9], [ri * 0.9, h * 0.8], [ri * 0.9, -h * 0.8], [ri, -h * 0.9]].reverse() as P2[], 'x', 0, 0, 0, 32);
                b.use(S.iron, 0x232427).cyl(ri * 0.88, 0.02, 'x', -h * 0.4, 0, 0, 32, 0);
              });
          }, l as 0 | 1 | 2, 0.1),
    );
    cache.set(key, g);
  }
  const out = new THREE.Group();
  out.add(
    levels((l) => {
      const m = new THREE.Mesh(g![l], mat);
      m.castShadow = true;
      const a: THREE.Object3D[] = [m];
      if (l === 0 && !burst) {
        const t = new THREE.Mesh(ringGeo(r * 0.72, r * 0.895, h * 1.012, h * 1.004, 1), text(tm));
        t.position.x = off;
        t.renderOrder = 1;
        a.push(t);
      }
      return a;
    }, 22),
  );
  return out;
}
