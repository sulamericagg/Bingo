/* ============================================================
 *  QUEBRAR — peças estruturais (metros). Desenho com o construtor comum (Mb + src/3d/model/build.ts).
 *  Paredes: face de fora em z = 0 virada para +z, pé em y = 0. Lajes: piso em y = 0.
 * ============================================================ */
import { boardWall, casing, doorUnit, gutter, type Hole, plasterWall, rnd, roofSlope, sheetWall, tone, wallShape, windowUnit } from '../model/build';
import type { Surf } from '../model/mats';
import type { Mb, P2, P3 } from '../model/mb';
import type { LBox } from './kit';
import { KS, model, S, type Model } from './mat';

export type { Hole };
export const FH = 3; // piso a piso
export const ST = 0.22; // laje
export const WT = 0.2; // parede
const RUST: Surf = [0.82, 0.25, 0.25, 0.08];
const YEL: Surf = [0.42, 0.15, 0.3, 0.12];
const CON = 0xb4afa4;

/** caixa pelos cantos */
export const bb = (b: Mb, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r = 0): Mb => b.box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, b.lo && r < 0.03 ? 0 : r);
const sg = (b: Mb, n: number) => (b.far ? 4 : b.lo ? 5 : n);

/* ------------------------------ esqueleto de concreto ------------------------------ */
export const column = (h = FH - ST, w = 0.42): Model =>
  model(`col${h}-${w}`, (b) => {
    // pilar fino é de casa: pintado, com rodapé
    if (w < 0.4) b.use([0.93, 0, 0.03, 0.04], 0xdcd5c5).box(w, h, w, 0, h / 2, 0, 0.012).use([0.6, 0, 0.1, 0.03], 0x8a6a4c).box(w + 0.02, 0.1, w + 0.02, 0, 0.05, 0, b.lo ? 0 : 0.004);
    else b.use(KS.concrete, 0xbdb8ad).box(w, h, w, 0, h / 2, 0, 0.03);
    if (w >= 0.4) b.fine(() => {
      // cobrimento caído mostrando a armadura
      b.use([0.95, 0, 0, 0.1], 0x7d776c).face([[-0.1, 0.24], [0.13, 0.28], [0.17, 0.46], [0.08, 0.62], [-0.07, 0.58], [-0.12, 0.4]], 0.006, 0, 0, w / 2, 0);
      b.use(RUST, 0x8a5238);
      for (const x of [-0.04, 0.08]) b.bar([x, 0.26, w / 2 + 0.008], [x, 0.58, w / 2 + 0.008], 0.011, 5);
      for (const y of [0.34, 0.48]) b.bar([-0.09, y, w / 2 + 0.014], [0.14, y, w / 2 + 0.014], 0.007, 4);
    });
  });
/** toco com ferros abertos embaixo e em cima */
export const columnRem = (h = FH - ST, w = 0.42): Model =>
  model(`colr${h}-${w}`, (b) => {
    const p = (k: number): P2[] => [[-w / 2, 0], [w / 2, 0], [w / 2, 0.42 + 0.2 * k], [w * 0.2, 0.3 + 0.16 * k], [0, 0.5], [-w * 0.3, 0.36], [-w / 2, 0.6 - 0.2 * k]];
    b.use(KS.concrete, 0xb0aa9e).face(p(0.6), w / 2, 0, 0, -w / 4, 0.02).face(p(0.1), w / 2, 0, 0, w / 4, 0.02);
    b.face([[-w / 2, h], [-w * 0.35, h - 0.3], [0, h - 0.16], [w * 0.3, h - 0.34], [w / 2, h]], w, 0, 0, 0, 0.02);
    b.use(RUST, 0x94583a);
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? 1 : -1) * w * 0.3;
      const z = (i < 2 ? 1 : -1) * w * 0.3;
      b.tube([[x, 0.35, z], [x * 1.4, 0.95 + rnd(i) * 0.3, z * 1.4], [x * 2.6, 0.9 + rnd(i + 9) * 0.5, z * 2.4]], 0.015, sg(b, 5), b.lo ? 1 : 3);
      b.bar([x, h, z], [x * 1.5, h - 0.55 - rnd(i + 5) * 0.4, z * 1.4], 0.015, sg(b, 5));
    }
  });
/** arranques em cima do pilar do último andar */
export const starters = (h = 0.9): Model =>
  model(`start${h}`, (b) => {
    b.use(RUST, 0x94583a);
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? 1 : -1) * 0.14;
      const z = (i < 2 ? 1 : -1) * 0.14;
      b.bar([x, 0, z], [x + (rnd(i) - 0.5) * 0.08, h * (0.8 + rnd(i + 3) * 0.4), z + (rnd(i + 6) - 0.5) * 0.08], 0.014, sg(b, 5));
    }
    if (!b.lo) for (const y of [0.15, 0.38, 0.6]) b.tube([[-0.16, y, -0.16], [0.16, y, -0.16], [0.16, y, 0.16], [-0.16, y, 0.16], [-0.16, y, -0.16]], 0.008, 4, 1);
  });
/** laje com vigas embaixo e acabamento em cima */
/** viga por dentro da parede: nunca no mesmo plano da fachada (senão pisca) */
const VG = WT + 0.12;
/** faixa que fecha a junta entre as paredes de dois andares, em toda a volta */
export const faixa = (w: number, cor: number): Model =>
  model(`faixa${w}-${cor}`, (b) => {
    b.use([0.86, 0, 0.12, 0.1], cor);
    bb(b, -w / 2, -ST - 0.05, -WT + 0.03, w / 2, 0.05, 0.035, b.lo ? 0 : 0.012);
  });
export const slab = (w: number, d: number, top: 'raw' | 'tile' | 'wood' = 'raw', beams = true): Model =>
  model(`slab${w}-${d}-${top}-${beams}`, (b) => {
    b.use(KS.concrete, CON);
    bb(b, -w / 2, -ST, -d / 2, w / 2, top === 'raw' ? 0 : -0.03, d / 2, 0.012);
    if (top === 'tile') {
      b.use([0.4, 0, 0.05, 0.05], 0xa8a296);
      bb(b, -w / 2, -0.03, -d / 2, w / 2, -0.008, d / 2);
      const n = b.lo ? 1 : 0;
      const s = 0.5;
      if (!n) {
        const [nx, nz] = [Math.round(w / s), Math.round(d / s)];
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.use([0.32, 0, 0.05, 0.05], tone((i + j) % 2 ? 0xe4dccb : 0xcfc3ac, 0.95 + 0.1 * rnd(i * 13 + j))).box(w / nx - 0.012, 0.012, d / nz - 0.012, -w / 2 + ((i + 0.5) * w) / nx, -0.006, -d / 2 + ((j + 0.5) * d) / nz, 0.003);
      } else {
        b.use([0.34, 0, 0.05, 0.05], 0xdad0bc);
        bb(b, -w / 2, -0.012, -d / 2, w / 2, 0, d / 2);
      }
    } else if (top === 'wood') {
      const n = b.lo ? Math.round(d / 0.7) : Math.round(d / 0.19);
      for (let i = 0; i < n; i++) b.use([0.5, 0, 0.12, 0.04], tone(0xa8774a, 0.86 + 0.26 * rnd(i + w))).box(w, 0.03, d / n - 0.006, 0, -0.015, -d / 2 + ((i + 0.5) * d) / n, 0.003);
    }
    // piso de madeira é de casa ou sala: por baixo, forro e vigas pintados
    const FORRO = [0.93, 0, 0.03, 0.02] as Surf;
    if (top === 'wood') b.use(FORRO, 0xe2dccd).box(w - 0.02, 0.008, d - 0.02, 0, -ST - 0.004, 0, 0);
    if (beams && !b.far) {
      if (top === 'wood') b.use(FORRO, 0xd8d1c0);
      else b.use(KS.concrete, 0xa39e93);
      for (const s of [-1, 1]) {
        bb(b, -w / 2 + WT + 0.01, -ST - 0.24, s * (d / 2 - VG) - 0.11, w / 2 - WT - 0.01, -ST, s * (d / 2 - VG) + 0.11, 0.012);
        bb(b, s * (w / 2 - VG) - 0.11, -ST - 0.24, -d / 2 + VG + 0.11, s * (w / 2 - VG) + 0.11, -ST, d / 2 - VG - 0.11, 0.012);
      }
    }
  });
/** escada em U: sobe `h` em dois lances; começa em −z (lado −x) e chega em −z (lado +x) */
export const uStair = (w: number, d: number, h = FH, rail = 0xd9a12c): Model =>
  model(`ust${w}-${d}-${h}-${rail}`, (b) => {
    const run = d - 1.15;
    const lw = w / 2 - 0.05;
    const n = b.far ? 4 : 9;
    const flight = (xc: number, dir: 1 | -1, y0: number) => {
      const z0 = dir > 0 ? -d / 2 : -d / 2 + run;
      const p: P2[] = [];
      for (let i = 0; i < n; i++) p.push([z0 + (dir * run * i) / n, y0 + ((h / 2) * i) / n], [z0 + (dir * run * i) / n, y0 + ((h / 2) * (i + 1)) / n]);
      p.push([z0 + dir * run, y0 + h / 2], [z0 + dir * run, y0 + h / 2 - 0.26], [z0 + dir * 0.3, y0 - 0.04]);
      b.use(KS.concrete, 0xb9b4a9).plate(p, lw, xc, 0, 0, 0);
      b.fine(() => {
        b.use([0.8, 0, 0.1, 0.1], 0x5d5a55);
        for (let i = 0; i < n; i++) b.box(lw - 0.1, 0.008, 0.05, xc, y0 + ((h / 2) * (i + 1)) / n + 0.003, z0 + (dir * run * i) / n + dir * 0.05, 0);
      });
      const xi = Math.sign(xc) * 0.04;
      b.use(YEL, rail).bar([xi, y0 + 0.95, z0], [xi, y0 + 0.95 + h / 2, z0 + dir * run], 0.028, sg(b, 8));
      for (let i = 0; i <= 4; i++) b.bar([xi, y0 + (h / 2) * (i / 4), z0 + (dir * run * i) / 4], [xi, y0 + 0.95 + (h / 2) * (i / 4), z0 + (dir * run * i) / 4], 0.018, sg(b, 6));
    };
    flight(-w / 4 - 0.025, 1, 0);
    flight(w / 4 + 0.025, -1, h / 2);
    b.use(KS.concrete, 0xb9b4a9);
    bb(b, -w / 2, h / 2 - 0.2, -d / 2 + run, w / 2, h / 2, d / 2, 0.012);
  });

/** armário embaixo da escada em U: fecha o vão morto onde se batia a cabeça e se ficava preso */
export const underStair = (w: number, d: number, h = FH): Model =>
  model(`armesc${w}-${d}-${h}`, (b) => {
    const [a, e, r] = [-d / 2 + 0.03, d / 2 - 0.02, -d / 2 + (d - 1.15)];
    b.use([0.9, 0, 0.12, 0.1], 0xcfc8ba);
    b.plate([[a, 0], [e, 0], [e, h / 2 - 0.22], [r - 0.05, h / 2 - 0.22], [a, h - 0.34]], w / 2 - 0.04, w / 4, 0, 0, 0);
    bb(b, -w / 2 + 0.02, 0, r + 0.06, 0.02, h / 2 - 0.22, e);
    // porta de tábuas na frente
    b.use(S.wood, 0x7a5a3c).box(0.78, 1.95, 0.05, w / 4, 0.98, a - 0.015, b.lo ? 0 : 0.012);
    b.use([0.7, 0, 0.1, 0.1], 0xe6e0d4).box(0.9, 0.07, 0.07, w / 4, 1.99, a - 0.015, 0).box(0.06, 2.0, 0.07, w / 4 - 0.42, 1.0, a - 0.015, 0).box(0.06, 2.0, 0.07, w / 4 + 0.42, 1.0, a - 0.015, 0);
    if (!b.far) b.use(S.wood, 0x5f432b).box(0.62, 0.7, 0.012, w / 4, 1.42, a - 0.044, 0).box(0.62, 0.7, 0.012, w / 4, 0.5, a - 0.044, 0);
    if (!b.far) b.use(S.steel, 0xb9b2a0).box(0.03, 0.12, 0.05, w / 4 + 0.3, 0.98, a - 0.06, 0);
  });
export const underStairBoxes = (w: number, d: number, h = FH): LBox[] => {
  const r = -d / 2 + (d - 1.15);
  return [
    [0, 0, -d / 2 + 0.03, w / 2, h * 0.62, -d / 2 + (d - 1.15) / 2],
    [0, 0, -d / 2 + (d - 1.15) / 2, w / 2, h / 2 - 0.3, d / 2],
    [-w / 2, 0, r + 0.3, 0, h / 2 - 0.3, d / 2],
    [-w / 2, 0, r - 0.3 * (d - 1.15), 0, 0.8, r + 0.3],
  ];
};

/* ------------------------------ paredes ------------------------------ */
/** caixas de colisão de uma parede com vãos */
export function wallBoxes(w: number, h: number, holes: Hole[], z0 = -WT, z1 = 0, vidro = false): LBox[] {
  const out: LBox[] = [];
  let x = -w / 2;
  for (const o of [...holes].sort((a, b) => a[0] - b[0])) {
    if (o[0] > x + 0.01) out.push([x, 0, z0, o[0], h, z1]);
    if (o[1] > 0.02) out.push([o[0], 0, z0, o[2], o[1], z1]);
    if (o[3] < h - 0.02) out.push([o[0], o[3], z0, o[2], h, z1]);
    // vidro inteiro também segura (só passa depois de quebrado)
    if (vidro && o[1] > 0.02) out.push([o[0], o[1], -WT / 2 - 0.05, o[2], o[3], -WT / 2 + 0.05]);
    x = o[2];
  }
  if (x < w / 2 - 0.01) out.push([x, 0, z0, w / 2, h, z1]);
  return out;
}
export interface WallO {
  out: 'plaster' | 'board' | 'brick' | 'zinc';
  color: number;
  inside: number;
  band?: number;
  frame?: number;
  door?: number;
  curtain?: number;
  shutters?: number;
  gable?: number;
  /** vitrine: sem divisões */
  shop?: boolean;
  h?: number;
}
/** parede completa: revestimento por fora, tijolo no miolo, pintura e rodapé por dentro, portas e janelas */
export const wall = (w: number, holes: Hole[], o: WallO): Model =>
  model(`w${w}|${holes.join(';')}|${JSON.stringify(o)}`, (b) => {
    const h = o.h ?? FH - ST;
    const g = o.gable ?? 0;
    const q = wallShape(w, h, g, holes);
    const O = { w, h, color: o.color, holes, gable: g, band: o.band, bandH: 0.7, seed: Math.round(w * 7) };
    b.mud = { y0: 0, y1: 0.55, k: 0.35 };
    if (o.out === 'board') boardWall(b, O);
    else if (o.out === 'zinc') sheetWall(b, O);
    else if (o.out === 'plaster') b.at(0, 0, 0, () => plasterWall(b, O));
    b.mud = null;
    if (o.out === 'brick') b.use(KS.brick, o.color).face(q.out, WT - 0.02, 0, 0, -(WT - 0.02) / 2, b.lo ? 0 : 0.004, q.holes);
    else if (!b.far) b.use(KS.brick, 0xb4623f).face(q.out, 0.09, 0, 0, -0.13, 0, q.holes);
    if (b.far) {
      b.use([0.9, 0, 0, 0], o.inside).face(q.out, 0.02, 0, 0, -WT + 0.01, 0, q.holes);
    } else {
      b.use([0.9, 0, 0.02, 0.03], o.inside).face(q.out, 0.025, 0, 0, -WT + 0.0125, 0, q.holes);
      b.fine(() => {
        b.use([0.6, 0, 0.15, 0.05], 0xe9e2d2);
        let x = -w / 2;
        for (const d of [...holes.filter((k) => k[1] < 0.02), [w / 2, 0, w / 2, 0] as Hole]) {
          if (d[0] - x > 0.05) bb(b, x, 0, -WT - 0.016, d[0], 0.11, -WT, 0.005);
          x = d[2];
        }
      });
    }
    const fr = o.frame ?? 0xf1ece0;
    for (const k of holes) {
      const cx = (k[0] + k[2]) / 2;
      const kw = k[2] - k[0];
      const kh = k[3] - k[1];
      if (k[1] < 0.02) {
        if (o.door !== undefined && kw < 1.3) doorUnit(b, cx, 0, { w: kw, h: kh, color: o.door, frame: fr, ajar: 1.75, lite: o.shop });
        else if (!b.far) b.at(cx, 0, 0, () => casing(b, kw, kh, fr, false, WT));
      } else windowUnit(b, cx, k[1], { w: kw, h: kh, frame: fr, open: true, curtain: o.curtain, shutters: o.shutters, grid: o.shop ? [Math.max(1, Math.round(kw / 1.1)), 1] : [2, 2] });
    }
  });
/** contorno de rombo em volta de uma elipse; `st` = quebra em degraus de tijolo */
const blob = (cx: number, cy: number, rx: number, ry: number, w: number, h: number, seed: number, st: boolean): P2[] => {
  const n = 20;
  const p: P2[] = [];
  const cl = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.86 + 0.34 * rnd(i + seed * 7);
    let x = cl(cx + Math.cos(a) * rx * k, -w / 2 + 0.07, w / 2 - 0.07);
    let y = cl(cy + Math.sin(a) * ry * k, 0.07, h - 0.09);
    if (st) {
      x = Math.round(x / 0.12) * 0.12;
      y = Math.round(y / 0.08) * 0.08;
      const q = p[p.length - 1];
      if (q && Math.abs(q[0] - x) > 0.01 && Math.abs(q[1] - y) > 0.01) p.push(Math.floor(i / (n / 4)) % 2 ? [q[0], y] : [x, q[1]]);
    }
    const q = p[p.length - 1];
    if (!q || Math.hypot(q[0] - x, q[1] - y) > 0.02) p.push([x, y]);
  }
  return p;
};
/** versões da parede com rombo: janela arrancada com um pedaço em volta, ou buraco no pano cheio */
export function wallHoles(w: number, holes: Hole[], o: WallO): { md: Model; boxes: LBox[]; c: [number, number, number] }[] {
  const h = FH - ST;
  const wins = holes.filter((k) => k[1] > 0.02);
  const alvos: { cx: number; cy: number; rx: number; ry: number; win: Hole | null }[] = wins.map((k) => ({ cx: (k[0] + k[2]) / 2, cy: (k[1] + k[3]) / 2 - 0.18, rx: (k[2] - k[0]) / 2 + 0.42, ry: (k[3] - k[1]) / 2 + 0.42, win: k }));
  if (!holes.length) alvos.push({ cx: -w * 0.16, cy: 1.15, rx: Math.min(0.85, w * 0.3), ry: 0.9, win: null });
  return alvos.map((a, i) => {
    const rest = holes.filter((k) => k !== a.win);
    const rect: Hole = [Math.max(-w / 2 + 0.05, a.cx - a.rx * 0.8), Math.max(0.05, a.cy - a.ry * 0.85), Math.min(w / 2 - 0.05, a.cx + a.rx * 0.8), Math.min(h - 0.1, a.cy + a.ry * 0.85)];
    const md = model(`wromb${w}|${i}|${holes.join(';')}|${JSON.stringify(o)}`, (b) => {
      const q = wallShape(w, h, 0, rest);
      const sd = i + Math.round(w * 3);
      const tij = blob(a.cx, a.cy, a.rx, a.ry, w, h, sd, true);
      const reb = blob(a.cx, a.cy, a.rx + 0.1, a.ry + 0.1, w, h, sd + 3, false);
      b.use([0.93, 0, 0.1, 0.12], o.color).face(q.out, 0.02, 0, 0, -0.01, 0, [...q.holes, reb]);
      b.use(KS.brick, 0xb4623f).face(q.out, WT - 0.05, 0, 0, -WT / 2, 0, [...q.holes, tij]);
      b.use([0.9, 0, 0.06, 0.1], o.inside).face(q.out, 0.02, 0, 0, -WT + 0.012, 0, [...q.holes, blob(a.cx, a.cy, a.rx + 0.06, a.ry + 0.08, w, h, sd + 5, false)]);
      if (b.far) return;
      // ferros da cinta e tijolos soltos na beira
      b.use(S.iron, 0x7a4a34);
      for (let j = 0; j < 5; j++) {
        const s0 = j % 2 ? 1 : -1;
        const y = a.cy + a.ry * (0.55 - 0.32 * j);
        const x = a.cx + s0 * a.rx * 0.98;
        b.tube([[x, y, -WT / 2], [x - s0 * 0.2, y - 0.02, -WT / 2 + 0.03], [x - s0 * (0.3 + 0.2 * rnd(j + sd)), y - 0.1 - 0.12 * rnd(j), 0.05]], 0.009, 4, 3);
      }
      b.use(KS.brick, 0xb4623f);
      for (let j = 0; j < 7; j++) b.box(0.22, 0.075, 0.11, a.cx + (rnd(j + sd) - 0.5) * a.rx * 1.5, Math.max(0.1, a.cy - a.ry * 0.86) + 0.05 * rnd(j + 9), -WT / 2 + (rnd(j + 4) - 0.5) * 0.12, 0.004, 0, (rnd(j) - 0.5) * 1.4, (rnd(j + 2) - 0.5) * 0.5);
    });
    return { md, boxes: wallBoxes(w, h, [...rest, rect]), c: [a.cx, a.cy, -WT / 2] as [number, number, number] };
  });
}
/** resto de parede: fiadas de tijolo em dentes */
export const wallRem = (w: number, color: number, seed = 1): Model =>
  model(`wrem${w}-${color}-${seed}`, (b) => {
    const n = Math.max(4, Math.round(w / (b.lo ? 0.5 : 0.24)));
    const p: P2[] = [[-w / 2, 0], [w / 2, 0]];
    let y = 0.88;
    for (let i = 0; i <= n; i++) {
      const x = w / 2 - (w * i) / n;
      p.push([x, y]);
      y = Math.round((0.16 + 0.55 * rnd(i + seed * 13) ** 1.6 + (i < 1 || i > n - 3 ? 0.5 : 0)) / 0.08) * 0.08;
      if (i < n) p.push([x, y]);
    }
    b.use(KS.brick, 0xb4623f).face(p, WT - 0.04, 0, 0, -WT / 2, 0.004);
    b.use([0.93, 0, 0.1, 0.35], color).face(p.map(([a, c], i): P2 => [a, c * (i < 2 ? 1 : 0.5 + 0.35 * rnd(i + seed))]), 0.022, 0, 0, -0.012, 0);
  });
/** parede de bloco ainda sem reboco: cheia, pela metade ou com vão de janela */
export const rawWall = (w: number, kind: 'full' | 'half' | 'win'): Model =>
  model(`raw${w}-${kind}`, (b) => {
    const h = FH - ST - 0.24;
    b.use(KS.brick, 0xc27048);
    if (kind === 'half') {
      const p: P2[] = [[-w / 2, 0], [w / 2, 0]];
      const n = Math.round(w / 0.48);
      for (let i = 0; i <= n; i++) {
        const y = 0.56 + Math.round((0.9 * i) / n / 0.16 + rnd(i + 7)) * 0.16;
        p.push([w / 2 - (w * i) / n, y]);
        if (i < n) p.push([w / 2 - (w * (i + 1)) / n, y]);
      }
      b.face(p, 0.14, 0, 0, 0, 0.004);
    } else b.face([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], 0.14, 0, 0, 0, 0, kind === 'win' ? [[[-0.75, 0.9], [0.75, 0.9], [0.75, 2.1], [-0.75, 2.1]]] : []);
    if (kind === 'win') b.use(KS.concrete, CON).box(1.9, 0.16, 0.15, 0, 2.18, 0, 0.008).box(1.7, 0.08, 0.17, 0, 0.86, 0, 0.008);
    b.fine(() => {
      b.use([0.95, 0, 0, 0], 0x9d968a);
      for (let i = 0; i < 6; i++) b.ball(0.05, (rnd(i + 21) - 0.5) * w * 0.9, 0.24 + rnd(i + 22) * 0.35, 0.07, 6, 1 + rnd(i), 0.6, 0.3);
    });
  });

/* ------------------------------ guarda-corpo ------------------------------ */
/** proteção provisória de obra: caibros, tábuas e faixa refletiva */
export const siteRail = (w: number): Model =>
  model(`srail${w}`, (b) => {
    const n = Math.max(2, Math.round(w / 1.6) + 1);
    for (let i = 0; i < n; i++) b.use(S.wood, tone(0xc0925a, 0.85 + 0.2 * rnd(i))).box(0.07, 1.04, 0.07, -w / 2 + 0.06 + ((w - 0.12) * i) / (n - 1), 0.52, 0, 0.008, 0, 0, (rnd(i + 3) - 0.5) * 0.04);
    b.use(S.wood, 0xd0a368).box(w, 0.14, 0.028, 0, 0.96, 0.05, 0.006, 0, 0, 0.007).box(w, 0.14, 0.028, 0, 0.55, 0.05, 0.006, 0, 0, -0.01);
    b.use(S.wood, 0xb98a52).box(w, 0.17, 0.028, 0, 0.09, 0.05, 0.006);
    if (!b.lo) for (let i = 0; i < Math.floor(w / 0.4); i++) b.use(S.paint, i % 2 ? 0xf5f2ea : 0xd8402e).box(0.38, 0.055, 0.003, -w / 2 + 0.22 + i * 0.4, 0.96, 0.066, 0, 0, 0, 0.007);
  });
export const ironRail = (w: number, col = 0x3a434e): Model =>
  model(`irail${w}-${col}`, (b) => {
    b.use([0.45, 0.3, 0.25, 0.05], col).box(w, 0.05, 0.06, 0, 1.0, 0, 0.012).box(w, 0.035, 0.035, 0, 0.1, 0, 0.006);
    const n = Math.round(w / (b.far ? 1.2 : b.lo ? 0.3 : 0.14));
    for (let i = 0; i <= n; i++) b.box(i % 8 ? 0.016 : 0.04, 0.98, i % 8 ? 0.016 : 0.04, -w / 2 + 0.03 + ((w - 0.06) * i) / n, 0.5, 0, 0);
  });
export const parapet = (w: number, color: number, h = 0.95): Model =>
  model(`para${w}-${h}-${color}`, (b) => {
    b.use([0.93, 0, 0.1, 0.12], color).box(w, h, 0.18, 0, h / 2, 0, 0.008);
    b.use(KS.concrete, 0xc6c0b4).box(w + 0.02, 0.07, 0.28, 0, h + 0.035, 0, 0.014);
  });

/* ------------------------------ telhado ------------------------------ */
/** uma água com madeiramento: cumeeira na origem, desce para +z; já inclinada */
export const roofHalf = (w: number, len: number, pitch: number, color: number, seed = 1): Model =>
  model(`rh${w}-${len}-${pitch}-${color}-${seed}`, (b) => {
    b.at(0, 0, 0, () => {
      roofSlope(b, w, len, 'tile', color, seed);
      b.use(S.wood, 0x6b4a30).box(w, 0.13, 0.03, 0, -0.045, len - 0.01, 0.006);
      for (const s of [1, -1]) b.box(0.032, 0.16, len, s * (w / 2 - 0.005), -0.035, len / 2, 0.006);
      if (!b.far) {
        const n = Math.round(w / (b.lo ? 1.2 : 0.62));
        for (let i = 0; i <= n; i++) b.use(S.wood, tone(0x7a5436, 0.8 + 0.25 * rnd(i + seed * 40))).box(0.055, 0.1, len - 0.05, (i / n - 0.5) * (w - 0.16), -0.062, len / 2, 0.005);
      }
    }, pitch);
    gutter(b, w, -Math.tan(pitch) * len * Math.cos(pitch) - 0.03, len * Math.cos(pitch) + 0.05);
  });
/** cumeeira de capas de barro */
export const ridgeCap = (w: number, color: number): Model =>
  model(`ridge${w}-${color}`, (b) => {
    const n = b.lo ? 1 : Math.round(w / 0.42);
    const L = w / n;
    for (let i = 0; i < n; i++)
      b.use([0.88, 0, 0.14, 0], tone(color, 0.8 + 0.3 * rnd(i * 3 + 9))).surf((u, v) => {
        const a = (1 - u) * Math.PI;
        const r = 0.125 + 0.014 * v;
        return [-w / 2 + i * L + v * (L + 0.02), Math.sin(a) * r, Math.cos(a) * r];
      }, b.lo ? 3 : 8, 1, { crease: 45, flip: true, two: 0.012 });
  });
export const chimney = (): Model =>
  model('chim', (b) => {
    b.use(KS.brick, 0xa8583a).box(0.62, 1.6, 0.62, 0, 0.8, 0, 0.008);
    b.use(KS.concrete, CON).box(0.8, 0.1, 0.8, 0, 1.64, 0, 0.015);
    b.use([0.88, 0, 0.1, 0.1], 0xb4532f).cyl(0.15, 0.36, 'y', 0, 1.87, 0, sg(b, 14), 0.02, 0.12);
  });

/* ------------------------------ andaime, escada de aço e grua ------------------------------ */
const SC = 0xe0a52c;
export const scafFrame = (d: number, h: number): Model =>
  model(`sf${d}-${h}`, (b) => {
    for (const s of [-1, 1]) {
      b.use(YEL, SC).cyl(0.032, h, 'y', 0, h / 2, (s * d) / 2, sg(b, 10), 0);
      if (!b.far) b.use(S.steel, 0x8e9499).cyl(0.043, 0.14, 'y', 0, h, (s * d) / 2, sg(b, 10), 0.004);
    }
    b.use(YEL, SC);
    for (const y of b.far ? [h - 0.05] : [0.35, 1.0, 2.0, h - 0.05]) b.bar([0, y, -d / 2], [0, y, d / 2], 0.022, sg(b, 7));
  });
export const scafBrace = (w: number, h: number): Model =>
  model(`sb${w}-${h}`, (b) => {
    b.use(S.steel, 0x9aa0a4).bar([-w / 2, 0.2, 0], [w / 2, h - 0.2, 0], 0.016, sg(b, 6)).bar([w / 2, 0.2, 0.03], [-w / 2, h - 0.2, 0.03], 0.016, sg(b, 6));
    b.use(YEL, SC).bar([-w / 2, 1.02, 0], [w / 2, 1.02, 0], 0.022, sg(b, 7)).bar([-w / 2, 0.55, 0], [w / 2, 0.55, 0], 0.018, sg(b, 7));
    b.use(S.wood, 0xb98a52).box(w, 0.18, 0.025, 0, 0.1, 0.02, 0.005);
  });
export const scafDeck = (w: number, d: number): Model =>
  model(`sd${w}-${d}`, (b) => {
    const n = b.far ? 1 : Math.round(d / 0.24);
    for (let i = 0; i < n; i++) b.use(S.wood, tone(0xc79a5e, 0.78 + 0.34 * rnd(i + w))).box(w + 0.08 + rnd(i + 6) * 0.1, 0.045, d / n - 0.012, (rnd(i + 5) - 0.5) * 0.08, -0.024, -d / 2 + (d * (i + 0.5)) / n, 0.006, 0, (rnd(i + 8) - 0.5) * 0.01);
    b.use(S.steel, 0x7d8388);
    for (const s of [-1, 1]) b.box(0.05, 0.05, d, s * (w / 2 - 0.2), -0.072, 0, 0);
  });
/** lance de escada metálica subindo em +x, de y = 0 a h */
export const metalStair = (run: number, h: number, w: number, col = SC): Model =>
  model(`ms${run}-${h}-${w}-${col}`, (b) => {
    const a = Math.atan2(h, run);
    const L = Math.hypot(run, h);
    for (const s of [-1, 1]) {
      const z = (s * w) / 2;
      b.use(YEL, col).box(L, 0.17, 0.04, 0, h / 2 - 0.03, z, 0.006, 0, 0, a);
      b.bar([-run / 2, 0.95, z], [run / 2, h + 0.95, z], 0.022, sg(b, 8));
      for (let i = 0; i <= 3; i++) b.bar([-run / 2 + (run * i) / 3, (h * i) / 3, z], [-run / 2 + (run * i) / 3, (h * i) / 3 + 0.95, z], 0.016, sg(b, 6));
    }
    const n = Math.round(h / 0.25);
    b.use([0.5, 0.6, 0.2, 0.15], 0x8d9398);
    for (let i = 0; i < n; i++) b.box(run / n + 0.04, 0.028, w - 0.05, -run / 2 + (run * (i + 0.5)) / n, (h * (i + 0.5)) / n, 0, 0.004);
  });
/** face treliçada (plano xy, vão w, altura h): montante de um lado, travessas e diagonais */
export const lattice = (w: number, h: number, col = 0xf0a81e, r = 0.075): Model =>
  model(`lat${w}-${h}-${col}-${r}`, (b) => {
    b.use(YEL, col).box(r * 2, h, r * 2, -w / 2, h / 2, 0, 0.012);
    const n = Math.max(1, Math.round(h / w));
    for (let i = 0; i < n; i++) {
      const y0 = (h * i) / n;
      const y1 = (h * (i + 1)) / n;
      b.bar([-w / 2, y0, 0], [w / 2, y0, 0], r * 0.55, sg(b, 6));
      b.bar(i % 2 ? [-w / 2, y0, 0] : [w / 2, y0, 0], i % 2 ? [w / 2, y1, 0] : [-w / 2, y1, 0], r * 0.5, sg(b, 6));
    }
    b.fine(() => {
      for (let i = 0; i <= n; i++) {
        b.use(S.steel, 0x7d8388).box(0.2, 0.2, 0.012, -w / 2, (h * i) / n, r + 0.008, 0.003);
        for (const [x, y] of [[-0.06, -0.06], [0.06, 0.06], [-0.06, 0.06], [0.06, -0.06]]) b.cyl(0.014, 0.014, 'z', -w / 2 + x, (h * i) / n + y, r + 0.02, 6, 0);
      }
    });
  });
/** lança: viga triangular ao longo de +x com passarela de grade e luz de topo */
export const jib = (L: number, col = 0xf0a81e): Model =>
  model(`jib${L}-${col}`, (b) => {
    const w = 0.55;
    const h = 1.15;
    b.use(YEL, col);
    for (const s of [-1, 1]) b.box(L, 0.1, 0.1, L / 2, 0, s * w, 0.01);
    b.box(L, 0.11, 0.11, L / 2, h, 0, 0.01);
    const n = Math.round(L / (b.far ? 2.4 : 1.2));
    for (let i = 0; i < n; i++) {
      const x0 = (L * i) / n;
      const x1 = (L * (i + 1)) / n;
      const m = (x0 + x1) / 2;
      for (const s of [-1, 1]) b.bar([x0, 0, s * w], [m, h, 0], 0.028, sg(b, 6)).bar([m, h, 0], [x1, 0, s * w], 0.028, sg(b, 6));
      b.bar([x0, 0, -w], [x0, 0, w], 0.028, sg(b, 6));
    }
    b.use([0.5, 0.6, 0.2, 0.1], 0x7f868b);
    const k = Math.round(L / (b.lo ? 0.9 : 0.2));
    for (let i = 0; i < k; i++) b.box((L / k) * 0.62, 0.02, w * 2 - 0.1, (L * (i + 0.5)) / k, 0.055, 0, 0);
    b.use(YEL, 0xd8402e).box(0.5, 0.115, 0.115, L - 0.25, 0, -w, 0.01).box(0.5, 0.115, 0.115, L - 0.25, 0, w, 0.01);
    b.light(0xff5040, 1).ball(0.11, L - 0.1, h + 0.12, 0, sg(b, 10));
  });
/** cabine do operador, porta aberta em −x */
export const craneCab = (): Model =>
  model('ccab', (b) => {
    b.use([0.35, 0, 0.12, 0.08], 0xf1ede2);
    bb(b, -0.9, 0, -0.8, 0.9, 0.1, 0.8, 0.02);
    bb(b, -0.95, 2.0, -0.85, 0.95, 2.12, 0.85, 0.04);
    for (const x of [-0.85, 0.85]) for (const z of [-0.75, 0.75]) b.box(0.1, 2.0, 0.1, x, 1.05, z, 0.02);
    bb(b, -0.85, 0.1, -0.79, 0.85, 0.75, -0.73, 0.01);
    bb(b, -0.85, 0.1, 0.73, 0.85, 0.75, 0.79, 0.01);
    bb(b, 0.8, 0.1, -0.75, 0.86, 0.6, 0.75, 0.01);
    b.glass(0x9fc0c8, 0.24).box(1.6, 1.25, 0.01, 0, 1.37, -0.76, 0).box(1.6, 1.25, 0.01, 0, 1.37, 0.76, 0).box(0.01, 1.4, 1.4, 0.83, 1.3, 0, 0);
    if (b.far) return;
    b.use(S.leather, 0x33363c).box(0.5, 0.14, 0.5, 0.1, 0.55, 0, 0.05).box(0.12, 0.7, 0.46, -0.16, 0.95, 0, 0.05).cyl(0.07, 0.4, 'y', 0.1, 0.3, 0, sg(b, 10));
    b.use(S.plastic, 0x3a4048).box(0.3, 0.1, 0.9, 0.55, 0.8, 0, 0.03, 0, 0, 0.3);
    b.light(0x8ce0ff, 0.7).box(0.2, 0.012, 0.26, 0.53, 0.88, 0.2, 0, 0, 0, 0.3);
    for (const s of [-1, 1]) b.use(S.rubber, 0x2a2b2e).bar([0.3, 0.6, s * 0.34], [0.36, 0.86, s * 0.34], 0.02, sg(b, 7)).ball(0.04, 0.36, 0.89, s * 0.34, sg(b, 10));
  });
export const counterweight = (): Model =>
  model('cweight', (b) => {
    for (let i = 0; i < 3; i++) b.use(KS.concrete, i % 2 ? 0xa8a296 : 0xbab4a8).box(0.42, 1.8, 1.5, -0.49 + i * 0.48, -0.4, 0, 0.03);
    b.use(S.steel, 0x6a6f75).box(1.6, 0.1, 0.12, -0.02, 0.56, 0, 0.01);
  });
/** escada de mão de aço: sobe em y, quem sobe fica em +z; o corrimão dobra para o piso em −z */
export const ladderM = (h: number, col = 0xcfd3d6): Model =>
  model(`lad${h}-${col}`, (b) => {
    b.use([0.45, 0.35, 0.25, 0.1], col);
    for (const s of [-1, 1]) {
      b.box(0.05, h + 1.0, 0.07, s * 0.36, h / 2 + 0.5, 0, 0.006);
      b.bar([s * 0.36, h + 0.98, 0], [s * 0.36, h + 0.98, -0.55], 0.028, sg(b, 8)).bar([s * 0.36, h + 0.98, -0.55], [s * 0.36, h, -0.55], 0.028, sg(b, 8));
      if (!b.far) for (let y = 1; y < h; y += 2) b.bar([s * 0.36, y, 0], [s * 0.36, y, -0.16], 0.016, sg(b, 6));
    }
    const n = Math.round(h / (b.far ? 0.7 : 0.34));
    for (let i = 1; i <= n; i++) b.cyl(0.018, 0.72, 'x', 0, (h * i) / n - 0.1, 0, sg(b, 7), 0);
  });

/* ------------------------------ contêiner ------------------------------ */
export const CW = 2.44;
export const CH = 2.6;
/** chapa ondulada do contêiner (frente em z = 0) */
export const contWall = (w: number, col: number, holes: Hole[] = []): Model =>
  model(`cw${w}-${col}-${holes.join(';')}`, (b) => {
    b.mud = { y0: 0, y1: 0.5, k: 0.4 };
    sheetWall(b, { w, h: CH, color: col, holes, surf: [0.5, 0.1, 0.3, 0.14] });
    b.mud = null;
    if (!b.far) {
      const q = wallShape(w, CH, 0, holes);
      b.use([0.6, 0, 0.1, 0.05], 0xe6e2d6).face(q.out, 0.03, 0, 0, -0.06, 0, q.holes);
    }
    b.use([0.5, 0.1, 0.3, 0.14], tone(col, 0.85));
    bb(b, -w / 2, 0, -0.06, w / 2, 0.14, 0.05, 0.01);
    bb(b, -w / 2, CH - 0.12, -0.06, w / 2, CH, 0.05, 0.01);
    for (const k of holes) {
      const cx = (k[0] + k[2]) / 2;
      if (k[1] < 0.02) {
        if (!b.far) b.at(cx, 0, 0.02, () => casing(b, k[2] - k[0], k[3], 0xd4d7d6, false, 0.1));
      } else windowUnit(b, cx, k[1], { w: k[2] - k[0], h: k[3] - k[1], frame: 0xd4d7d6, open: true, grid: [2, 1], bars: true });
    }
  });
export const contPlate = (L: number, col: number, floor: boolean): Model =>
  model(`cpl${L}-${col}-${floor}`, (b) => {
    const W = CW - 0.1;
    if (floor) {
      b.use(S.wood, 0xa98558).box(L - 0.1, 0.04, W, 0, 0.12, 0, 0);
      b.use(RUST, 0x6e4a38).box(L, 0.1, W, 0, 0.05, 0, 0);
    } else {
      b.use([0.5, 0.1, 0.35, 0.25], col).box(L, 0.07, W + 0.1, 0, -0.035, 0, 0.008);
      const n = Math.round(L / 0.45);
      if (!b.far) for (let i = 0; i < n; i++) b.box(0.22, 0.016, W - 0.1, -L / 2 + (L * (i + 0.5)) / n, 0.006, 0, 0.005);
    }
    b.use([0.55, 0.2, 0.35, 0.2], tone(col, 0.7));
    const y = floor ? 0.08 : -0.08;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.2, 0.17, 0.2, sx * (L / 2 - 0.08), y, sz * (W / 2 - 0.05), 0.015);
  });
/** toldo listrado (parede em z = 0) */
export const awning = (w: number, c0: number, c1 = 0xf5f1e6): Model =>
  model(`awn${w}-${c0}`, (b) => {
    const n = Math.round(w / 0.3);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * i) / n;
      const q = w / n;
      b.use([0.95, 0, 0.02, 0.1], i % 2 ? c1 : c0).surf((u, v) => [x + u * q, -v * 0.42 - Math.sin(v * 3.1) * 0.05, v * 0.95], 1, b.lo ? 2 : 6, { two: 0.006, flip: true, crease: 80 });
      b.surf((u, v) => [x + u * q, -0.42 - v * 0.2 * (0.7 + 0.3 * Math.sin(u * Math.PI)), 0.95], b.lo ? 2 : 6, 1, { two: 0.006, flip: true, crease: 80 });
    }
    b.use(S.steel, 0x7a7f84).cyl(0.03, w, 'x', 0, 0, 0.01, sg(b, 8)).cyl(0.016, w, 'x', 0, -0.44, 0.94, sg(b, 6));
    for (const s of [-1, 1]) b.bar([(s * w) / 2, -0.55, 0], [(s * w) / 2, -0.44, 0.94] as P3, 0.014, sg(b, 6));
  });
