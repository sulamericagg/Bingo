/* ============================================================
 *  A GRANDE VIAGEM — mapa do 1º trecho (determinístico; sem three nem DOM: roda em teste e no servidor).
 *  Garimpo → barro raso → atoleiro → ponte de tora → serra com cotovelos → mirante → descida → rio
 *  (balsa ou ponte) → asfalto. O relevo é uma grade de 2 m com a estrada, os rios e as bases assados;
 *  a altura sai por interpolação cúbica. O que muda durante o jogo fica no chão vivo (src/3d/ground).
 * ============================================================ */
import type { GroundBase, Soil } from '../../../3d/ground';
import { fbm2, hash2, vnoise2 } from '../../../3d/nature/noise';

export const W = 1024;
export const D = 1536;
const G = 2;
const NX = W / G + 1;
const NZ = D / G + 1;
export const DS = 2;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** estrada principal: x, z, altura */
const CTRL: [number, number, number][] = [
  [200, 70, 12], [208, 150, 12], [248, 230, 14], [238, 310, 11.4], [270, 390, 13], [340, 455, 12], [430, 497, 9.4], [520, 520, 9.2],
  [600, 560, 13], [640, 640, 15], [628, 722, 14.6], [604, 800, 17], [540, 858, 24], [440, 882, 33], [345, 902, 41], [306, 942, 45.4],
  [345, 984, 49], [440, 1000, 57], [540, 1012, 64], [584, 1048, 67], [548, 1086, 70], [450, 1100, 72], [330, 1130, 67], [238, 1180, 56],
  [205, 1262, 45], [262, 1330, 34], [360, 1356, 23], [452, 1372, 15.4], [560, 1398, 15.4], [640, 1412, 17], [720, 1430, 19], [820, 1440, 20],
];

export interface MudHole {
  x: number;
  z: number;
  /** rumo da estrada, meio comprimento, meia largura */
  h: number;
  hl: number;
  hw: number;
  soft: number;
  wet: number;
  s: number;
  /** 0 = raso (ensina), 1 = atoleiro, 2 = opcional na serra */
  kind: 0 | 1 | 2;
}
export interface Pile {
  x: number;
  z: number;
  r: number;
  h: number;
  sand: number;
  grav: number;
}
export type PropKind = 'tree' | 'rock' | 'stump';
export interface Prop {
  id: number;
  kind: PropKind;
  x: number;
  z: number;
  /** raio do tronco/pedra e altura */
  r: number;
  h: number;
  yaw: number;
  /** espécie (desenho) */
  sp: number;
  /** quanto aguenta puxão (N) */
  hold: number;
  gone?: boolean;
}
export type StopKind = 'camp' | 'mud' | 'bridge' | 'rest' | 'river' | 'road';
export interface Stop {
  kind: StopKind;
  s: number;
  x: number;
  z: number;
}
/** ponte de toras: do ponto a ao b, altura do tabuleiro */
export interface BridgeDef {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  y: number;
  y1: number;
  hw: number;
}

export class Track {
  readonly n: number;
  readonly L: number;
  readonly X: Float32Array;
  readonly Z: Float32Array;
  readonly Y: Float32Array;
  readonly H: Float32Array;
  constructor(ctrl: [number, number, number][]) {
    const px: number[] = [];
    const pz: number[] = [];
    const py: number[] = [];
    const at = (i: number) => ctrl[clamp(i, 0, ctrl.length - 1)];
    for (let i = 0; i < ctrl.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < 40; k++) {
        const t = k / 40;
        const cr = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
        px.push(cr(a[0], b[0], c[0], d[0]));
        pz.push(cr(a[1], b[1], c[1], d[1]));
        py.push(lerp(b[2], c[2], t));
      }
    }
    const acc = [0];
    for (let i = 1; i < px.length; i++) acc.push(acc[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]));
    this.L = acc[acc.length - 1];
    this.n = Math.floor(this.L / DS) + 1;
    this.X = new Float32Array(this.n);
    this.Z = new Float32Array(this.n);
    this.Y = new Float32Array(this.n);
    this.H = new Float32Array(this.n);
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const s = i * DS;
      while (j < acc.length - 2 && acc[j + 1] < s) j++;
      const f = (s - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]);
      this.X[i] = lerp(px[j], px[j + 1], f);
      this.Z[i] = lerp(pz[j], pz[j + 1], f);
      this.Y[i] = lerp(py[j], py[j + 1], f);
    }
    // rampas suaves: média móvel de ~36 m na altura
    for (let k = 0; k < 3; k++) {
      const Y = this.Y.slice();
      for (let i = 0; i < this.n; i++) {
        let q = 0;
        let m = 0;
        for (let e = -5; e <= 5; e++) {
          const o = i + e;
          if (o < 0 || o >= this.n) continue;
          q += Y[o];
          m++;
        }
        this.Y[i] = q / m;
      }
    }
    for (let i = 0; i < this.n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(this.n - 1, i + 1);
      this.H[i] = Math.atan2(this.X[b] - this.X[a], this.Z[b] - this.Z[a]);
    }
  }
  /** ponto em s → [x, y, z, rumo] */
  at(s: number, out: number[] = [0, 0, 0, 0]): number[] {
    const f = clamp(s / DS, 0, this.n - 1.001);
    const i = Math.floor(f);
    const t = f - i;
    out[0] = lerp(this.X[i], this.X[i + 1], t);
    out[1] = lerp(this.Y[i], this.Y[i + 1], t);
    out[2] = lerp(this.Z[i], this.Z[i + 1], t);
    let dh = this.H[i + 1] - this.H[i];
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    out[3] = this.H[i] + dh * t;
    return out;
  }
  /** s mais perto de (x,z); procura perto de `guess` (ou em tudo, sem guess) */
  project(x: number, z: number, guess = -1, span = 40): { s: number; d: number; lat: number } {
    let i0 = 0;
    let i1 = this.n - 1;
    if (guess >= 0) {
      const g = Math.round(guess / DS);
      i0 = Math.max(0, g - span);
      i1 = Math.min(this.n - 1, g + span);
    }
    let best = 1e18;
    let bi = i0;
    for (let i = i0; i <= i1; i++) {
      const d = (x - this.X[i]) ** 2 + (z - this.Z[i]) ** 2;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    const h = this.H[bi];
    const dx = x - this.X[bi];
    const dz = z - this.Z[bi];
    return { s: bi * DS + dx * Math.sin(h) + dz * Math.cos(h), d: Math.sqrt(best), lat: dx * Math.cos(h) - dz * Math.sin(h) };
  }
  curve(s: number): number {
    const i = clamp(Math.round(s / DS), 3, this.n - 4);
    const d = this.H[i + 3] - this.H[i - 3];
    return Math.atan2(Math.sin(d), Math.cos(d)) / (6 * DS);
  }
}

/** córrego (ponte) e rio grande (balsa): x, z */
export const CREEK: [number, number][] = [[430, 812], [500, 790], [560, 764], [628, 748], [700, 722], [790, 716], [1024, 690]];
export const RIVER: [number, number][] = [[1024, 1180], [860, 1206], [700, 1252], [580, 1310], [510, 1386], [486, 1460], [480, 1536]];
export const CREEK_Y = 9.2;
export const RIVER_Y = 13;
const segDist = (P: [number, number][], x: number, z: number): number => {
  let b = 1e18;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i];
    const ux = P[i + 1][0] - ax;
    const uz = P[i + 1][1] - az;
    const t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1);
    const d = (x - ax - ux * t) ** 2 + (z - az - uz * t) ** 2;
    if (d < b) b = d;
  }
  return Math.sqrt(b);
};

export class JourneyMap implements GroundBase {
  readonly w = W;
  readonly d = D;
  readonly road = new Track(CTRL);
  /** altura assada (2 m) e distância até a estrada (m, até 60) */
  private H = new Float32Array(NX * NZ);
  private R = new Float32Array(NX * NZ).fill(60);
  readonly muds: MudHole[] = [];
  readonly piles: Pile[] = [];
  readonly props: Prop[] = [];
  readonly stops: Stop[] = [];
  readonly bridge: BridgeDef;
  /** atalho fechado por barranco, pedra e árvore: a escavadeira abre */
  readonly cut: { x: number; z: number; r: number; h: number }[] = [];
  /** células de 16 m → props (colisão e busca) */
  private pg = new Map<number, Prop[]>();

  constructor(readonly seed = 7) {
    this.bake();
    const road = this.road;
    const mud = (s: number, hl: number, hw: number, soft: number, wet: number, kind: 0 | 1 | 2) => {
      const p = road.at(s);
      this.muds.push({ x: p[0], z: p[2], h: p[3], hl, hw, soft, wet, s, kind });
    };
    const sOf = (x: number, z: number) => road.project(x, z).s;
    mud(sOf(240, 300), 7, 3.4, 0.24, 0.72, 0);
    mud(sOf(474, 508), 9.5, 4.2, 0.62, 0.95, 1);
    mud(sOf(486, 1004), 5, 3.2, 0.28, 0.7, 2);
    // montes de brita, areia e terra ao lado do atoleiro (do lado de fora da pista)
    const M = this.muds[1];
    const side = (along: number, lat: number): [number, number] => [M.x + Math.sin(M.h) * along + Math.cos(M.h) * lat, M.z + Math.cos(M.h) * along - Math.sin(M.h) * lat];
    const pile = (along: number, lat: number, r: number, h: number, sand: number, grav: number) => {
      const [x, z] = side(along, lat);
      this.piles.push({ x, z, r, h, sand, grav });
    };
    pile(-3.5, -12.6, 3.4, 1.9, 0.08, 0.9);
    pile(5, -12.6, 3.2, 1.8, 0.95, 0.03);
    // ponte de tora sobre o córrego
    {
      const sB = sOf(626, 747) + 2.6;
      const a = road.at(sB - 10.4);
      const b = road.at(sB + 10.4);
      this.bridge = { ax: a[0], az: a[2], bx: b[0], bz: b[2], y: this.height(a[0], a[2]), y1: this.height(b[0], b[2]), hw: 2.5 };
      this.stops.push({ kind: 'bridge', s: sB, x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2 });
    }
    const stop = (kind: StopKind, s: number) => {
      const p = road.at(s);
      this.stops.push({ kind, s, x: p[0], z: p[2] });
    };
    stop('camp', 30);
    stop('mud', M.s - 26);
    stop('rest', sOf(450, 1100));
    stop('river', sOf(446, 1370));
    stop('road', road.L - 30);
    this.stops.sort((a, b) => a.s - b.s);
    this.plant();
  }

  /* ------------------------------ relevo ------------------------------ */
  private bake(): void {
    const H = this.H;
    const sd = this.seed;
    // 1) relevo natural numa grade de 8 m, esticado para 2 m
    const S = 8;
    const nx = W / S + 1;
    const nz = D / S + 1;
    const N = new Float32Array(nx * nz);
    const KZ: [number, number][] = [[0, 13], [420, 12], [520, 10], [700, 15], [800, 18], [880, 32], [1000, 56], [1100, 73], [1140, 71], [1200, 54], [1270, 40], [1340, 24], [1385, 17], [1536, 20]];
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = i * S;
        const z = j * S;
        // serra em faixas de z, ondulando com x para não virar parede reta
        const zz = z + (fbm2(x * 0.006, 3.1, sd, 2) - 0.5) * 70 * ss(700, 900, z);
        let k = 0;
        while (k < KZ.length - 2 && KZ[k + 1][0] < zz) k++;
        let y = lerp(KZ[k][1], KZ[k + 1][1], ss(0, 1, (zz - KZ[k][0]) / (KZ[k + 1][0] - KZ[k][0])));
        y += (fbm2(x * 0.011, z * 0.011, sd + 1, 3) - 0.5) * 22 + (fbm2(x * 0.045, z * 0.045, sd + 2, 2) - 0.5) * 5;
        // moldura de morros: ninguém vê a beirada do mundo
        const e = Math.min(x, W - x, z + 40, D - z + 60);
        y += (1 - ss(0, 150, e)) * 34;
        N[j * nx + i] = y;
      }
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) H[j * NX + i] = cub(N, nx, nz, (i * G) / S, (j * G) / S);
    // 2) estrada: corta e aterra em volta da linha
    const T = this.road;
    const R = this.R;
    const Yr = new Float32Array(NX * NZ);
    for (let k = 0; k < T.n; k++) {
      const i0 = Math.max(0, Math.floor((T.X[k] - 34) / G));
      const i1 = Math.min(NX - 1, Math.ceil((T.X[k] + 34) / G));
      const j0 = Math.max(0, Math.floor((T.Z[k] - 34) / G));
      const j1 = Math.min(NZ - 1, Math.ceil((T.Z[k] + 34) / G));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(i * G - T.X[k], j * G - T.Z[k]);
          const c = j * NX + i;
          if (d < R[c]) {
            R[c] = d;
            Yr[c] = T.Y[k];
          }
        }
    }
    for (let c = 0; c < R.length; c++) {
      if (R[c] >= 34) continue;
      const k = 1 - ss(5.2, 30, R[c]);
      // corte mais em pé que aterro
      H[c] += (Yr[c] - H[c]) * (H[c] > Yr[c] ? Math.pow(k, 0.7) : k);
    }
    // 3) penhasco do lado de baixo da 2ª perna da serra
    const s0 = T.project(400, 994).s;
    const s1 = T.project(520, 1010).s;
    for (let j = 440; j < 506; j++)
      for (let i = 170; i < 290; i++) {
        const x = i * G;
        const z = j * G;
        const p = T.project(x, z, (s0 + s1) / 2, 60);
        if (p.s < s0 || p.s > s1 || p.lat < 4.5 || p.lat > 40) continue;
        const e = ss(s0, s0 + 26, p.s) * (1 - ss(s1 - 26, s1, p.s));
        H[j * NX + i] -= e * 13 * ss(5.6, 9.5, p.lat) * (1 - ss(20, 40, p.lat));
      }
    // 4) água
    const carve = (P: [number, number][], hw: number, bank: number, bed: number, yMax: number) => {
      for (let j = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++) {
          const x = i * G;
          const z = j * G;
          const c = j * NX + i;
          const near = P.some(([a, b], q) => q < P.length - 1 && x > Math.min(a, P[q + 1][0]) - hw - bank && x < Math.max(a, P[q + 1][0]) + hw + bank && z > Math.min(b, P[q + 1][1]) - hw - bank && z < Math.max(b, P[q + 1][1]) + hw + bank);
          if (!near) continue;
          const d = segDist(P, x, z) + (fbm2(x * 0.05, z * 0.05, sd + 5, 2) - 0.5) * hw * 0.5;
          if (d > hw + bank) continue;
          const y = lerp(bed, yMax, ss(hw * 0.35, hw, d));
          H[c] = Math.min(H[c], lerp(y, Math.max(y, H[c]), ss(hw, hw + bank, d)));
        }
    };
    carve(CREEK, 5.5, 3.5, 7.8, 10);
    carve(RIVER, 36, 30, 7, 13.6);
    // 5) pátio do garimpo, praça do atoleiro e mirante planos
    const pad = (x: number, z: number, y: number, r0: number, r1: number) => {
      for (let j = Math.max(0, Math.floor((z - r1) / G)); j <= Math.min(NZ - 1, (z + r1) / G); j++)
        for (let i = Math.max(0, Math.floor((x - r1) / G)); i <= Math.min(NX - 1, (x + r1) / G); i++) {
          const k = 1 - ss(r0, r1, Math.hypot(i * G - x, j * G - z));
          const c = j * NX + i;
          H[c] += (y - H[c]) * k;
        }
    };
    pad(196, 62, 12, 26, 44);
    pad(446, 1112, 72, 16, 34);
    {
      const s = T.project(474, 508).s;
      const p = T.at(s);
      pad(p[0] - Math.cos(p[3]) * 11, p[2] + Math.sin(p[3]) * 11, p[1] + 0.15, 11, 20);
    }
  }

  height(x: number, z: number): number {
    let y = cub(this.H, NX, NZ, x / G, z / G);
    // miudeza que a grade de 2 m não tem: menos no leito da estrada
    const rd = this.roadDist(x, z);
    y += (vnoise2(x * 0.9, z * 0.9, 3) - 0.5) * 0.09 * Math.min(1, 0.25 + rd / 9);
    // dois trilhos gastos na estrada de terra
    if (rd < 5) {
      const l = Math.abs(rd - 1.05);
      if (l < 0.55) y -= 0.05 * (1 - l / 0.55);
    }
    for (const p of this.piles) {
      const d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < p.r * p.r) y += p.h * pileK(Math.sqrt(d) / p.r);
    }
    for (const c of this.cut) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.r) y += c.h * (1 - ss(c.r * 0.35, c.r, d));
    }
    for (const m of this.muds) {
      const k = mudK(m, x, z);
      if (k > 0) y -= (m.kind === 1 ? 0.34 : 0.14) * k;
    }
    return y;
  }
  roadDist(x: number, z: number): number {
    const fx = clamp(x / G, 0, NX - 1.001);
    const fz = clamp(z / G, 0, NZ - 1.001);
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const c = j * NX + i;
    const R = this.R;
    const a = lerp(R[c], R[c + 1], fx - i);
    return lerp(a, lerp(R[c + NX], R[c + NX + 1], fx - i), fz - j);
  }
  soil(x: number, z: number, o: Soil): void {
    const rd = this.roadDist(x, z);
    const out = ss(3.6, 6.2, rd + (fbm2(x * 0.21, z * 0.21, 9, 2) - 0.5) * 3);
    // estrada batida · mato com terra macia por baixo
    o.wet = lerp(0.2, 0.34, out);
    o.firm = lerp(0.88, 0.6, out);
    o.soft = lerp(0, 0.1, out);
    o.sand = 0.06;
    o.grav = lerp(0.16, 0.03, out);
    o.veg = out;
    for (const m of this.muds) {
      const k = mudK(m, x, z);
      if (k <= 0) continue;
      o.soft = Math.max(o.soft, m.soft * k);
      o.wet = lerp(o.wet, m.wet, Math.min(1, k * 1.8));
      o.firm = lerp(o.firm, 0.12, Math.min(1, k * 1.8));
      o.sand = 0.04;
      o.grav = lerp(o.grav, 0.02, Math.min(1, k * 2));
      o.veg *= 1 - Math.min(1, k * 2.5);
    }
    for (const p of this.piles) {
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      if (d >= 1) continue;
      o.soft = p.h * pileK(d) + 0.02;
      o.wet = 0.08;
      o.firm = 0.35;
      o.sand = p.sand;
      o.grav = p.grav;
      o.veg = 0;
    }
    for (const c of this.cut) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d >= c.r) continue;
      o.soft = c.h * (1 - ss(c.r * 0.35, c.r, d)) + 0.05;
      o.wet = 0.3;
      o.firm = 0.55;
    }
    const y = cub(this.H, NX, NZ, x / G, z / G);
    const wy = this.waterY(x, z);
    if (y < wy + 0.7) {
      const k = ss(wy + 0.7, wy - 0.2, y);
      o.wet = lerp(o.wet, 0.9, k);
      o.soft = Math.max(o.soft, 0.35 * k);
      o.sand = lerp(o.sand, 0.7, k);
      o.veg *= 1 - k;
    }
  }
  /** nível da água em (x,z); −99 = seco */
  waterY(x: number, z: number): number {
    if (z > 1150 && segDist(RIVER, x, z) < 60) return RIVER_Y;
    if (z > 660 && z < 830 && segDist(CREEK, x, z) < 11) return CREEK_Y;
    return -99;
  }
  riverDist(x: number, z: number): number {
    return segDist(RIVER, x, z);
  }
  creekDist(x: number, z: number): number {
    return segDist(CREEK, x, z);
  }

  /* ------------------------------ mata, pedra ------------------------------ */
  private plant(): void {
    let id = 1;
    const add = (kind: PropKind, x: number, z: number, r: number, h: number, sp: number) => {
      const p: Prop = { id: id++, kind, x, z, r, h, yaw: hash2(id, 4, 1) * 6.28, sp, hold: kind === 'rock' ? 60000 + r * r * 260000 : 9000 + r * r * 2.4e6 };
      this.props.push(p);
      const k = (Math.floor(z / 16) << 8) | Math.floor(x / 16);
      const L = this.pg.get(k);
      if (L) L.push(p);
      else this.pg.set(k, [p]);
    };
    const step = 7;
    for (let j = 1; j < D / step - 1; j++)
      for (let i = 1; i < W / step - 1; i++) {
        const x = (i + hash2(i, j, 11)) * step;
        const z = (j + hash2(i, j, 12)) * step;
        const rd = this.roadDist(x, z);
        if (rd < 7.5) continue;
        const dens = fbm2(x * 0.014, z * 0.014, 21, 2);
        // mata fecha longe da estrada e abre clareiras
        const p = (dens - 0.34) * 1.7 * ss(6, 26, rd);
        const roll = hash2(i, j, 13);
        if (roll > p) {
          if (roll > 0.965 && rd > 9 && !this.busy(x, z, 2)) add('rock', x, z, 0.5 + hash2(i, j, 14) ** 2 * 1.5, 1, 0);
          continue;
        }
        if (this.busy(x, z, 3)) continue;
        const y = this.height(x, z);
        if (y < this.waterY(x, z) + 1) continue;
        // encosta muito em pé não segura árvore
        if (Math.abs(this.height(x + 2, z) - this.height(x - 2, z)) + Math.abs(this.height(x, z + 2) - this.height(x, z - 2)) > 5.2) continue;
        const k = hash2(i, j, 15);
        add('tree', x, z, 0.13 + k * k * 0.3, 7 + k * 9, Math.floor(hash2(i, j, 16) * 4));
      }
    // árvores certas para o guincho perto dos barros e na serra
    for (const m of this.muds) {
      const at = (along: number, lat: number): [number, number] => [m.x + Math.sin(m.h) * along + Math.cos(m.h) * lat, m.z + Math.cos(m.h) * along - Math.sin(m.h) * lat];
      for (const [a, l, r] of [[m.hl + 17, 6.4, 0.42], [m.hl + 20, -6.6, 0.16], [-m.hl - 15, 6.6, 0.36]] as const) {
        const [x, z] = at(a, l);
        for (const q of this.near(x, z, 4)) q.gone = true;
        add('tree', x, z, r, 10 + r * 14, 0);
      }
    }
  }
  /** lugar reservado (pátios, barro, montes, ponte) */
  private busy(x: number, z: number, m: number): boolean {
    if (Math.hypot(x - 196, z - 62) < 34 + m) return true;
    if (Math.hypot(x - 446, z - 1112) < 24 + m) return true;
    const M = this.muds[1];
    if (Math.hypot(x - M.x, z - M.z) < 24 + m) return true;
    if (this.bridge && Math.hypot(x - this.bridge.ax, z - this.bridge.az) < 26) return true;
    return false;
  }
  near(x: number, z: number, r: number): Prop[] {
    const out: Prop[] = [];
    for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++)
      for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) {
        const L = this.pg.get((j << 8) | i);
        if (L) for (const p of L) if (!p.gone && (p.x - x) ** 2 + (p.z - z) ** 2 < r * r) out.push(p);
      }
    return out;
  }
  /** chama f para cada prop em pé perto (sem criar lista) */
  each(x: number, z: number, r: number, f: (p: Prop) => void): void {
    for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++)
      for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) {
        const L = this.pg.get((j << 8) | i);
        if (L) for (const p of L) if (!p.gone) f(p);
      }
  }
}

const pileK = (d: number) => (d >= 1 ? 0 : 1 - Math.pow(d, 1.35));
/** 0..1: quanto (x,z) está dentro do barro (borda irregular) */
export function mudK(m: MudHole, x: number, z: number): number {
  const dx = x - m.x;
  const dz = z - m.z;
  if (Math.abs(dx) + Math.abs(dz) > (m.hl + m.hw) * 1.5) return 0;
  const u = (dx * Math.sin(m.h) + dz * Math.cos(m.h)) / m.hl;
  const l = (dx * Math.cos(m.h) - dz * Math.sin(m.h)) / m.hw;
  const n = (fbm2(x * 0.35, z * 0.35, 31, 2) - 0.5) * 0.5;
  const d = Math.pow(u * u * u * u + l * l * l * l, 0.25) + n;
  return 1 - ss(0.72, 1.06, d);
}

/** Catmull-Rom em grade nx×nz (índices em ponto flutuante) */
function cub(A: Float32Array, nx: number, nz: number, fx: number, fz: number): number {
  fx = clamp(fx, 0, nx - 1.001);
  fz = clamp(fz, 0, nz - 1.001);
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const t = fx - i;
  const u = fz - j;
  const i0 = i > 0 ? i - 1 : 0;
  const i2 = i + 1;
  const i3 = i + 2 < nx ? i + 2 : nx - 1;
  const w0 = t * (-0.5 + t * (1 - 0.5 * t));
  const w1 = 1 + t * t * (1.5 * t - 2.5);
  const w2 = t * (0.5 + t * (2 - 1.5 * t));
  const w3 = t * t * (0.5 * t - 0.5);
  const row = (r: number) => {
    const o = r * nx;
    return A[o + i0] * w0 + A[o + i] * w1 + A[o + i2] * w2 + A[o + i3] * w3;
  };
  const a = row(j > 0 ? j - 1 : 0);
  const b = row(j);
  const c = row(j + 1);
  const d = row(j + 2 < nz ? j + 2 : nz - 1);
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}
