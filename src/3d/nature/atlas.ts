/* ============================================================
 *  NATUREZA — atlas único de cascas e folhas (cor + relevo), pintado em
 *  código uma vez. Uma textura só = árvore, moita, capim e pedra no mesmo
 *  material (menos trocas e menos chamadas de desenho).
 *
 *  Tudo é quase NEUTRO: a cor vem do vértice (espécie, idade, sol/sombra) e a
 *  textura dá nervura, dobra, falha e contorno de folha de verdade.
 *
 *  Mapa (base 2048×1024):
 *   coluna 0..64            branca (geometria sem uv cai em (0,0) = branco)
 *   5 colunas de 128        cascas, altura inteira (repetem em V)
 *   20 células de 256       folhas, frondes, capim, flores, galho seco, pedra
 * ============================================================ */
import * as THREE from 'three';
import { hash2, rng } from './noise';
import { natureTier } from './tier';

export const AW = 2048;
export const AH = 1024;

export type BarkName = 'furrow' | 'peel' | 'rings' | 'plates' | 'birch';
export type CellName =
  | 'mango' | 'oval' | 'glossy' | 'ipe' | 'cherry'
  | 'euca' | 'pine' | 'feather' | 'small' | 'willow'
  | 'frond' | 'fern' | 'banana' | 'bamboo'
  | 'grass' | 'flower' | 'vine' | 'rock' | 'twig';

const BARKS: BarkName[] = ['furrow', 'peel', 'rings', 'plates', 'birch'];
const BW = 128;
/** goteira das colunas de casca (a volta fecha sem emenda) */
const BG = 6;
const CX0 = 768;
const CS = 256;
/** [coluna, linha, largura em células] */
const CELLS: Record<CellName, [number, number, number]> = {
  mango: [0, 0, 1], oval: [1, 0, 1], glossy: [2, 0, 1], ipe: [3, 0, 1], cherry: [4, 0, 1],
  euca: [0, 1, 1], pine: [1, 1, 1], feather: [2, 1, 1], small: [3, 1, 1], willow: [4, 1, 1],
  frond: [0, 2, 2], fern: [2, 2, 1], banana: [3, 2, 1], bamboo: [4, 2, 1],
  grass: [0, 3, 1], flower: [1, 3, 1], vine: [2, 3, 1], rock: [3, 3, 1], twig: [4, 3, 1],
};

/** faixa de casca: u0..u1 (a volta do tronco); V livre (repete) */
export function barkU(b: BarkName): [number, number] {
  const x = 64 + BARKS.indexOf(b) * BW;
  return [(x + BG) / AW, (x + BW - BG) / AW];
}
/** célula: u0, u1, v de baixo (caule) e v de cima (ponta) */
export function cellUV(c: CellName): [number, number, number, number] {
  const [i, j, w] = CELLS[c];
  const x = CX0 + i * CS;
  const y = j * CS;
  const p = 5;
  return [(x + p) / AW, (x + w * CS - p) / AW, (y + CS - p) / AH, (y + p) / AH];
}

/* ------------------------------ pincel ------------------------------ */

type Ctx = CanvasRenderingContext2D;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/** tom neutro com um fio de calor (w>0 amarela, w<0 esfria) */
function tone(l: number, w = 0): string {
  const v = clamp(l) * 255;
  return `rgb(${Math.min(255, v * (1 + 0.07 * w)) | 0},${Math.min(255, v * (1 + 0.02 * w)) | 0},${Math.max(0, v * (1 - 0.2 * w)) | 0})`;
}
/** normal (x para a direita, y para baixo na imagem = +V) */
function nrm(x: number, y: number): string {
  const l = Math.hypot(x, y, 1);
  return `rgb(${((x / l) * 0.5 + 0.5) * 255 | 0},${((y / l) * 0.5 + 0.5) * 255 | 0},${((1 / l) * 0.5 + 0.5) * 255 | 0})`;
}

interface LeafO {
  /** brilho 0..1 */
  l: number;
  w?: number;
  /** largura/comprimento */
  r?: number;
  /** onde fica o ponto mais largo (0..1) */
  belly?: number;
  /** curva para o lado (fração do comprimento) */
  bend?: number;
  veins?: number;
  /** ponta: 0 redonda … 1 fina */
  tip?: number;
}

class Pen {
  constructor(
    readonly c: Ctx,
    readonly n: Ctx,
    readonly R: () => number,
  ) {}
  /** folha: base (x,y), ângulo e comprimento; duas metades com luz e inclinação diferentes, nervura e borda */
  leaf(x: number, y: number, a: number, L: number, o: LeafO): void {
    const { c, n, R } = this;
    const r = (o.r ?? 0.4) * 0.5;
    const b = o.belly ?? 0.42;
    const tip = o.tip ?? 0.7;
    const bend = (o.bend ?? 0) * L;
    const tilt = (R() - 0.5) * 0.7;
    const along = (R() - 0.5) * 0.6;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const P = (t: number, s: number): [number, number] => {
      const px = t * L;
      const py = s * L + bend * t * t;
      return [x + px * cs - py * sn, y + px * sn + py * cs];
    };
    const half = (ctx: Ctx, s: number) => {
      ctx.beginPath();
      ctx.moveTo(...P(0, 0));
      const [ax, ay] = P(b * 0.45, s * r * 1.15);
      const [bx, by] = P(b * 1.25, s * r * 1.35);
      const [ex, ey] = P(1 - (1 - b) * 0.42 * (0.4 + tip), s * r * (1 - tip * 0.72));
      const [mx, my] = P(b * 1.35 > 0.8 ? 0.8 : b * 1.35, s * r * 0.98);
      ctx.quadraticCurveTo(ax, ay, ...P(b * 0.8, s * r));
      ctx.quadraticCurveTo(bx, by, mx, my);
      ctx.quadraticCurveTo(ex, ey, ...P(1, 0));
      ctx.quadraticCurveTo(...P(0.5, 0), ...P(0, 0));
      ctx.closePath();
    };
    for (const s of [-1, 1]) {
      // metade virada para cima/esquerda pega luz
      const face = -(s * cs) * 0.5 - s * -sn * 0.25;
      const l = o.l * (1 + face * 0.17);
      const g = c.createLinearGradient(...P(0, 0), ...P(1, 0));
      g.addColorStop(0, tone(l * 0.8, (o.w ?? 0) + 0.3));
      g.addColorStop(0.45, tone(l, o.w));
      g.addColorStop(1, tone(l * 1.06, (o.w ?? 0) + 0.45));
      c.fillStyle = g;
      half(c, s);
      c.fill();
      const px = -sn * s;
      const py = cs * s;
      n.fillStyle = nrm(px * 0.42 + px * s * tilt + cs * along, py * 0.42 + py * s * tilt + sn * along);
      half(n, s);
      n.fill();
    }
    // nervuras
    if (L > 12) {
      c.strokeStyle = tone(Math.min(1, o.l * 1.18), 1);
      c.globalAlpha = 0.75;
      c.lineWidth = Math.max(0.7, L * 0.018);
      c.beginPath();
      c.moveTo(...P(0, 0));
      c.quadraticCurveTo(...P(0.5, 0), ...P(0.96, 0));
      c.stroke();
      const v = o.veins ?? 0;
      if (v) {
        c.globalAlpha = 0.32;
        c.lineWidth = Math.max(0.5, L * 0.009);
        for (let k = 1; k <= v; k++)
          for (const s of [-1, 1]) {
            const t = (k / (v + 1)) * 0.85;
            c.beginPath();
            c.moveTo(...P(t, 0));
            c.lineTo(...P(Math.min(0.97, t + 0.15), s * r * 0.8 * Math.sin(Math.PI * Math.min(1, t + 0.12))));
            c.stroke();
          }
      }
      c.globalAlpha = 1;
    }
  }
  /** galhinho */
  stem(pts: [number, number][], w0: number, w1: number, l = 0.42): void {
    for (let i = 0; i + 1 < pts.length; i++) {
      const w = w0 + ((w1 - w0) * i) / (pts.length - 1);
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      this.c.strokeStyle = tone(l, 1.6);
      this.c.lineWidth = w;
      this.c.lineCap = 'round';
      this.c.beginPath();
      this.c.moveTo(ax, ay);
      this.c.lineTo(bx, by);
      this.c.stroke();
      this.n.strokeStyle = nrm(0, 0);
      this.n.lineWidth = w;
      this.n.lineCap = 'round';
      this.n.beginPath();
      this.n.moveTo(ax, ay);
      this.n.lineTo(bx, by);
      this.n.stroke();
    }
  }
  dot(x: number, y: number, r: number, l: number, w = 0, sq = 1, a = 0): void {
    this.c.fillStyle = tone(l, w);
    this.c.beginPath();
    this.c.ellipse(x, y, r, r * sq, a, 0, 6.2832);
    this.c.fill();
    this.n.fillStyle = nrm((this.R() - 0.5) * 1.2, (this.R() - 0.5) * 1.2);
    this.n.beginPath();
    this.n.ellipse(x, y, r, r * sq, a, 0, 6.2832);
    this.n.fill();
  }
}

/** ramo com folhas: caule embaixo no meio; folhas de trás escuras, da frente claras */
function sprig(p: Pen, o: { n: number; L: [number, number]; leaf: Partial<LeafO>; twigs: number; spread: number; droop?: number; len?: number; cluster?: number }): void {
  const R = p.R;
  const base: [number, number] = [128, 250];
  const H = (o.len ?? 0.62) * 256;
  const tw: { x: number; y: number; a: number }[][] = [];
  for (let k = 0; k < o.twigs; k++) {
    const side = o.twigs === 1 ? 0 : (k / (o.twigs - 1)) * 2 - 1;
    const a0 = -Math.PI / 2 + side * o.spread + (R() - 0.5) * 0.2;
    const len = H * (0.58 + Math.abs(side) * 0.2) * (0.9 + R() * 0.2);
    const pts: { x: number; y: number; a: number }[] = [];
    // cada raminho sai do eixo numa altura (os do meio, mais em cima)
    const up = o.twigs === 1 ? 0 : (1 - Math.abs(side)) * H * 0.42;
    let x = base[0] + (R() - 0.5) * 4;
    let y = base[1] - up;
    let a = -Math.PI / 2 + side * 0.7;
    for (let i = 0; i <= 8; i++) {
      pts.push({ x, y, a });
      a += (a0 - a) * 0.35 + (R() - 0.5) * 0.16 + (o.droop ?? 0) * side * 0.12;
      x += (Math.cos(a) * len) / 8;
      y += (Math.sin(a) * len) / 8;
    }
    tw.push(pts);
  }
  if (o.twigs > 1) p.stem([[128, 254], [126, 200], [129, 250 - H * 0.44]], 3.6, 2);
  for (let layer = 0; layer < 3; layer++) {
    const lum = [0.62, 0.78, 0.95][layer];
    if (layer === 1) for (const t of tw) p.stem(t.map((q) => [q.x, q.y] as [number, number]), 2.8, 1.2);
    const cnt = Math.round(o.n * [0.36, 0.34, 0.3][layer]);
    for (let i = 0; i < cnt; i++) {
      const t = tw[Math.floor(R() * tw.length)];
      const f = o.cluster ? 1 - Math.pow(R(), 2) * o.cluster : 0.18 + 0.82 * Math.sqrt(R());
      const q = t[Math.min(8, Math.round(f * 8))];
      const s = R() < 0.5 ? -1 : 1;
      const da = f > 0.93 ? (R() - 0.5) * 1.2 : s * (0.55 + R() * 0.75);
      const L = o.L[0] + R() * (o.L[1] - o.L[0]);
      const a = q.a + da;
      const ex = q.x + Math.cos(a) * L;
      const ey = q.y + Math.sin(a) * L;
      if (ex < 5 || ex > 251 || ey < 5 || ey > 251) continue;
      const old = R() < 0.05;
      p.leaf(q.x, q.y, a, L, { l: lum * (0.9 + R() * 0.16), w: old ? 2.6 : (R() - 0.35) * 0.9, bend: (R() - 0.5) * 0.28, ...o.leaf });
    }
  }
}

/** cacho de flores (ipê, cerejeira) */
function bloom(p: Pen, o: { heads: number; r: [number, number]; petals: number; leafK: number; trumpet?: boolean }): void {
  const R = p.R;
  const cs: [number, number][] = [];
  for (let k = 0; k < 9; k++) {
    const a = -Math.PI / 2 + (k - 4) * 0.27 + (R() - 0.5) * 0.2;
    const L = 120 + R() * 85 - Math.abs(k - 4) * 6;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      pts.push([128 + Math.cos(a) * L * t + Math.sin(t * 5 + k) * 5, 250 + Math.sin(a) * L * t]);
    }
    p.stem(pts, 4.5, 1.6, 0.34);
    for (let i = 1; i <= 5; i++) cs.push(pts[i], pts[i]);
    cs.push(pts[5], pts[5]);
  }
  for (let layer = 0; layer < 3; layer++)
    for (let i = 0; i < o.heads / 3; i++) {
      const [cx, cy] = cs[Math.floor(R() * cs.length)];
      const a0 = R() * 6.28;
      const d = Math.sqrt(R()) * 25;
      const x = cx + Math.cos(a0) * d;
      const y = cy + Math.sin(a0) * d;
      if (Math.hypot((x - 128) / 114, (y - 126) / 114) > 0.9 + R() * 0.1) continue;
      const r = o.r[0] + R() * (o.r[1] - o.r[0]);
      const l = [0.72, 0.86, 0.99][layer] * (0.94 + R() * 0.08);
      const sq = 0.55 + R() * 0.45;
      const rot = R() * 6.28;
      for (let k = 0; k < o.petals; k++) {
        const a = rot + (k / o.petals) * 6.283;
        p.leaf(x, y, a, r * (0.8 + 0.2 * sq), { l: l * (0.9 + R() * 0.14), r: o.trumpet ? 0.95 : 0.85, belly: 0.62, tip: 0.15, w: o.trumpet ? 0.6 : 0 });
      }
      p.dot(x, y, r * 0.22, o.trumpet ? 0.55 : 0.7, 2.2, sq, rot);
    }
  void o.leafK;
}

const PAINT: Record<CellName, (p: Pen) => void> = {
  // mangueira: folha comprida e fina, em roseta na ponta do ramo
  mango: (p) => sprig(p, { n: 270, L: [34, 56], leaf: { r: 0.19, belly: 0.42, tip: 0.9, veins: 6 }, twigs: 10, spread: 1.2, len: 0.76 }),
  oval: (p) => sprig(p, { n: 250, L: [19, 32], leaf: { r: 0.56, belly: 0.5, tip: 0.45, veins: 4 }, twigs: 9, spread: 1.15, len: 0.82 }),
  // seringueira/tropical: folha grande e lustrosa
  glossy: (p) => sprig(p, { n: 185, L: [28, 46], leaf: { r: 0.36, belly: 0.55, tip: 0.8, veins: 5 }, twigs: 9, spread: 1.2, len: 0.8 }),
  ipe: (p) => bloom(p, { heads: 470, r: [7, 11.5], petals: 5, leafK: 0, trumpet: true }),
  cherry: (p) => bloom(p, { heads: 640, r: [5.5, 8.5], petals: 5, leafK: 0.1 }),
  // eucalipto: folha em foice, pendurada, esparsa
  euca: (p) => {
    const R = p.R;
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < 5; k++) {
        const x0 = 128 + (k - 2) * 34 + (R() - 0.5) * 12;
        const y0 = 236 - (1 - Math.abs(k - 2) / 3) * 60 * (0.5 + R());
        if (!layer) p.stem([[128, 252], [(128 + x0) / 2, 226], [x0, y0], [x0 + (R() - 0.5) * 26, y0 - 90 - R() * 50]], 3.4, 1.2, 0.5);
        for (let i = 0; i < 7; i++) {
          const y = y0 - i * 21 + R() * 10;
          const s = R() < 0.5 ? -1 : 1;
          const a = -Math.PI / 2 + s * (0.5 + R() * 1.1);
          const L = 48 + R() * 30;
          const x = x0 + (R() - 0.5) * 12;
          const ex = x + Math.cos(a) * L;
          const ey = y + Math.sin(a) * L;
          if (ex < 5 || ex > 251 || ey < 5 || ey > 250 || y < 8) continue;
          p.leaf(x, y, a, L, { l: [0.65, 0.8, 0.95][layer] * (0.92 + R() * 0.12), r: 0.17, belly: 0.36, tip: 1, bend: s * 0.3, w: (R() - 0.3) * 0.8 });
        }
      }
  },
  // pinheiro: ramo com raminhos separados e agulhas soltas na borda (dá para ver o céu entre eles)
  pine: (p) => {
    const { c, n, R } = p;
    c.lineCap = n.lineCap = 'round';
    const arm = (x0: number, y0: number, a: number, L: number, lum: number) => {
      const bend = (R() - 0.5) * 0.3;
      const at = (t: number): [number, number] => [x0 + Math.cos(a + bend * t) * L * t, y0 + Math.sin(a + bend * t) * L * t];
      p.stem([at(0), at(0.33), at(0.66), at(1)], 2.6, 1.1, 0.34);
      const cnt = Math.round(L * 1.15);
      for (let i = 0; i < cnt; i++) {
        const t = 0.08 + (i / cnt) * 0.94;
        const [x, y] = at(t);
        const s = i % 2 ? 1 : -1;
        const na = a + bend * t + s * (0.35 + R() * 0.75) * (1 - t * 0.4);
        const nl = (11 + R() * 11) * (1 - t * 0.25);
        const ex = x + Math.cos(na) * nl;
        const ey = y + Math.sin(na) * nl;
        if (ex < 3 || ex > 253 || ey < 3 || ey > 253) continue;
        c.strokeStyle = tone(lum * (0.66 + R() * 0.4), (R() - 0.4) * 0.8);
        n.strokeStyle = nrm(-Math.sin(na) * 0.8 * s, Math.cos(na) * 0.8 * s);
        c.lineWidth = n.lineWidth = 1.7;
        for (const q of [c, n]) {
          q.beginPath();
          q.moveTo(x, y);
          q.lineTo(ex, ey);
          q.stroke();
        }
      }
    };
    for (let layer = 0; layer < 2; layer++) {
      const lum = layer ? 0.96 : 0.56;
      for (let k = 0; k < 5; k++)
        for (const s of [-1, 1]) {
          const y = 236 - k * 43 - (layer ? 20 : 0) + R() * 10;
          arm(128, y, -Math.PI / 2 + s * (0.92 - k * 0.07 + (R() - 0.5) * 0.24), (122 - k * 17) * (0.78 + R() * 0.32), lum);
        }
      arm(128, 252, -Math.PI / 2, 238, lum);
    }
  },
  // folha composta miúda (acácia, samambaiaçu)
  feather: (p) => {
    const R = p.R;
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI / 2 + ((k - 3) / 3) * 1.05 + (R() - 0.5) * 0.25;
        const L = 200 * (1 - Math.abs(k - 3) * 0.1) * (0.8 + R() * 0.2);
        const x0 = 128;
        const y0 = 250;
        const bn = (R() - 0.5) * 0.5;
        const at = (t: number): [number, number] => [x0 + Math.cos(a + bn * t) * L * t, y0 + Math.sin(a + bn * t) * L * t];
        p.stem([at(0), at(0.3), at(0.6), at(0.97)], 2.4, 1, 0.5);
        for (let i = 3; i < 22; i++)
          for (const s of [-1, 1]) {
            const [x, y] = at(i / 22);
            const ll = 25 * Math.sin(Math.PI * Math.min(1, i / 22 + 0.12));
            const la = a + bn * (i / 22) + s * 1.15;
            if (x + Math.cos(la) * ll < 4 || x + Math.cos(la) * ll > 252 || y + Math.sin(la) * ll < 4) continue;
            p.leaf(x, y, la, ll, { l: [0.55, 0.77, 0.96][layer] * (0.9 + R() * 0.14), r: 0.42, tip: 0.3, w: (R() - 0.4) * 0.6 });
          }
      }
  },
  small: (p) => sprig(p, { n: 300, L: [14, 23], leaf: { r: 0.64, belly: 0.4, tip: 0.7, veins: 3 }, twigs: 9, spread: 1.1, len: 0.84 }),
  // chorão: fios compridos com folha fina
  willow: (p) => {
    const R = p.R;
    for (let layer = 0; layer < 3; layer++)
      for (let k = 0; k < 6; k++) {
        const x0 = 34 + k * 37 + (R() - 0.5) * 16;
        const pts: [number, number][] = [];
        const top = 10 + R() * 46;
        for (let i = 0; i <= 8; i++) pts.push([128 + (x0 - 128) * Math.min(1, (i / 8) * 2.4) + Math.sin(i * 0.8 + k) * 4, 252 - ((252 - top) * i) / 8]);
        p.stem(pts, 2, 1, 0.55);
        for (let i = 0; i < 26; i++) {
          const f = 0.1 + (i / 26) * 0.9;
          const q = pts[Math.min(8, Math.round(f * 8))];
          const y = 252 - (252 - top) * f;
          const s = i % 2 ? 1 : -1;
          const a = -Math.PI / 2 + s * (0.35 + R() * 0.4);
          const L = 26 + R() * 12;
          if (y + Math.sin(a) * L < 4 || q[0] + Math.cos(a) * L < 4 || q[0] + Math.cos(a) * L > 252) continue;
          p.leaf(q[0], y, a, L, { l: [0.55, 0.77, 0.96][layer] * (0.9 + R() * 0.14), r: 0.19, tip: 1, belly: 0.35, w: (R() - 0.3) * 0.8 });
        }
      }
  },
  // folha de palmeira (pinada): 512×256, raque no meio, da base (esq.) à ponta (dir.)
  frond: (p) => {
    const R = p.R;
    for (const layer of [0, 1])
      for (let i = 0; i < 62; i++) {
        const t = 0.03 + (i / 62) * 0.95;
        for (const s of [-1, 1]) {
          const x = 6 + t * 480;
          const env = Math.min(1, 0.35 + t * 3.2) * (1 - Math.pow(t, 4) * 0.72);
          const L = 122 * env * (0.86 + R() * 0.16) * (layer ? 1 : 0.94);
          const a = s * (1.12 - t * 0.62 + (R() - 0.5) * 0.1);
          if (R() < 0.03) continue;
          let LL = L;
          const ex = x + Math.cos(a) * L;
          if (ex > 507) LL *= (507 - x) / (ex - x);
          if (LL < 6) continue;
          p.leaf(x, 128, a, LL, { l: (layer ? 0.94 : 0.58) * (0.86 + R() * 0.2), r: 0.095, belly: 0.3, tip: 1, bend: s * 0.12, w: (R() - 0.3) * 0.9 });
        }
      }
    p.stem([[0, 128], [170, 128], [340, 128], [500, 128]], 8, 2, 0.86);
  },
  // samambaia: fronde inteira em pé
  fern: (p) => {
    const R = p.R;
    for (let i = 0; i < 17; i++) {
      const t = 0.06 + (i / 17) * 0.92;
      for (const s of [-1, 1]) {
        const y = 252 - t * 244;
        const L = 104 * Math.min(1, 0.45 + t * 2.6) * Math.pow(Math.max(0.03, 1 - t), 0.72) * (0.92 + R() * 0.1);
        const a = -Math.PI / 2 + s * (1.25 - t * 0.35);
        for (let k = 1; k < 9; k++)
          for (const q of [-1, 1]) {
            const f = k / 9;
            const x = 128 + Math.cos(a) * L * f;
            const yy = y + Math.sin(a) * L * f;
            const ll = 12.5 * (1 - f * 0.72) * Math.min(1, L / 60);
            if (ll > 2 && yy > 4) p.leaf(x, yy, a + q * 1.15, ll, { l: (0.72 + f * 0.22) * (0.9 + R() * 0.14), r: 0.46, tip: 0.35 });
          }
        p.stem([[128, y], [128 + Math.cos(a) * L, y + Math.sin(a) * L]], 1.6, 1, 0.7);
      }
    }
    p.stem([[128, 254], [128, 130], [128, 10]], 4, 1.4, 0.6);
  },
  // bananeira: lâmina larga com rasgos
  banana: (p) => {
    const { c, n, R } = p;
    const w = (t: number) => 84 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.55);
    for (const s of [-1, 1]) {
      let y = 246;
      while (y > 12) {
        const seg = 8 + R() * R() * 46;
        const y1 = Math.max(8, y - seg);
        const gap = R() < 0.75 ? 2.5 + R() * 3 : 0;
        const l = 0.8 + R() * 0.17;
        const g = c.createLinearGradient(128, 0, 128 + s * 86, 0);
        g.addColorStop(0, tone(l * 0.86));
        g.addColorStop(0.6, tone(l));
        g.addColorStop(1, tone(l * 0.92, 1.8));
        const w0 = w((250 - y) / 244);
        const w1 = w((250 - y1) / 244);
        const lift = 16;
        for (const [q, f] of [[c, g], [n, nrm(s * (0.15 + R() * 0.25), (R() - 0.5) * 0.4)]] as [Ctx, string | CanvasGradient][]) {
          q.fillStyle = f;
          q.beginPath();
          q.moveTo(128, y);
          q.lineTo(128 + s * w0, y - lift - gap);
          q.lineTo(128 + s * w1 * (0.97 + R() * 0.03), Math.max(4, y1 - lift));
          q.lineTo(128, y1);
          q.closePath();
          q.fill();
        }
        c.strokeStyle = tone(l * 1.1, 0.8);
        c.globalAlpha = 0.28;
        c.lineWidth = 0.8;
        for (let yy = y1; yy < y; yy += 4) {
          c.beginPath();
          c.moveTo(128, yy);
          c.lineTo(128 + s * w0 * 0.96, yy - lift);
          c.stroke();
        }
        c.globalAlpha = 1;
        y = y1;
      }
    }
    p.stem([[128, 254], [128, 130], [128, 8]], 8, 2, 0.98);
  },
  bamboo: (p) => sprig(p, { n: 130, L: [36, 62], leaf: { r: 0.14, belly: 0.25, tip: 1 }, twigs: 8, spread: 1.1, len: 0.74 }),
  // touceira de capim: lâminas de alturas variadas
  grass: (p) => {
    const { c, n, R } = p;
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < 26; i++) {
        const x = 24 + R() * 208;
        const h = (110 + R() * 132) * (1 - Math.abs(x - 128) / 330);
        const lean = (R() - 0.5) * 80 + (x - 128) * 0.25;
        const w = 3 + R() * 3.4;
        const l = [0.5, 0.74, 0.95][layer] * (0.86 + R() * 0.18);
        const g = c.createLinearGradient(0, 254, 0, 254 - h);
        g.addColorStop(0, tone(l * 0.55, 0.4));
        g.addColorStop(0.55, tone(l, 0));
        g.addColorStop(1, tone(Math.min(1, l * 1.08), R() < 0.2 ? 2.4 : 1));
        const s = R() < 0.5 ? -1 : 1;
        for (const [q, f] of [[c, g], [n, nrm(s * 0.6, 0)]] as [Ctx, string | CanvasGradient][]) {
          q.fillStyle = f;
          q.beginPath();
          q.moveTo(x - w, 255);
          q.quadraticCurveTo(x - w * 0.8 + lean * 0.2, 255 - h * 0.6, clamp(x + lean, 5, 251), 255 - h);
          q.quadraticCurveTo(x + w * 0.9 + lean * 0.2, 255 - h * 0.55, x + w, 255);
          q.closePath();
          q.fill();
        }
      }
  },
  // flor do campo vista de lado/cima (a cor da pétala vem do vértice)
  flower: (p) => {
    const R = p.R;
    for (let k = 0; k < 10; k++) {
      const x = 28 + R() * 200;
      const y = 26 + R() * 200;
      const r = 17 + R() * 12;
      const rot = R() * 6;
      const m = 7 + Math.floor(R() * 5);
      for (let i = 0; i < m; i++) p.leaf(x, y, rot + (i / m) * 6.283, r, { l: 0.88 + R() * 0.12, r: 0.5, belly: 0.65, tip: 0.15 });
      p.dot(x, y, r * 0.3, 0.72, 3.4);
    }
  },
  // cipó: fio com folhas em coração, em pé (a malha pendura)
  vine: (p) => {
    const R = p.R;
    for (let k = 0; k < 4; k++) {
      const x0 = 46 + k * 55;
      const pts: [number, number][] = [];
      for (let i = 0; i <= 10; i++) pts.push([x0 + Math.sin(i * 0.9 + k * 2) * 11, 254 - i * 25]);
      p.stem(pts, 3, 1.6, 0.45);
      for (let i = 0; i < 24; i++) {
        const q = pts[Math.floor(R() * 10)];
        const a = R() * 6.283;
        const L = 20 + R() * 17;
        if (q[0] + Math.cos(a) * L < 4 || q[0] + Math.cos(a) * L > 252 || q[1] + Math.sin(a) * L < 4 || q[1] + Math.sin(a) * L > 252) continue;
        p.leaf(q[0], q[1], a, L, { l: 0.58 + R() * 0.4, r: 0.8, belly: 0.32, tip: 0.8, veins: 3, w: (R() - 0.4) * 0.8 });
      }
    }
  },
  rock: () => undefined, // pintada por ruído (ver rockCell)
  // galhos secos finos
  twig: (p) => {
    const R = p.R;
    const go = (x: number, y: number, a: number, L: number, w: number, d: number): void => {
      const pts: [number, number][] = [[x, y]];
      const m = 4;
      for (let i = 0; i < m; i++) {
        a += (R() - 0.5) * 0.45;
        x += (Math.cos(a) * L) / m;
        y += (Math.sin(a) * L) / m;
        if (x < 5 || x > 251 || y < 5 || y > 253) break;
        pts.push([x, y]);
        if (d > 0 && R() < 0.85) go(x, y, a + (R() < 0.5 ? -1 : 1) * (0.4 + R() * 0.6), L * (0.42 + R() * 0.25), w * 0.6, d - 1);
      }
      if (pts.length > 1) p.stem(pts, w, w * 0.45, 0.62 + R() * 0.25);
    };
    go(128, 252, -Math.PI / 2, 235, 6, 3);
    go(128, 235, -Math.PI / 2 - 0.6, 150, 4.6, 2);
    go(128, 235, -Math.PI / 2 + 0.6, 150, 4.6, 2);
  },
};

/* ------------------------------ cascas (altura → cor + relevo) ------------------------------ */

/** ruído de valor periódico em x (px) e y (py) */
function pn(x: number, y: number, px: number, py: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => hash2(((i % px) + px) % px, ((j % py) + py) % py, s);
  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** devolve [brilho, calor, altura] */
type BarkFn = (u: number, v: number) => [number, number, number];
const BARK: Record<BarkName, BarkFn> = {
  // sulcos fundos em losango (mangueira, carvalho, ipê)
  furrow: (u, v) => {
    const w = pn(u * 5, v * 14, 5, 14, 1) * 1.5 + pn(u * 11, v * 34, 11, 34, 2) * 0.6;
    const a = Math.abs((((u * 6 + w) % 1) + 1) % 1 - 0.5) * 2;
    const cr = Math.abs(pn(u * 7, v * 60, 7, 60, 3) - 0.5) * 2;
    const ridge = clamp(Math.pow(a, 0.55) * (0.72 + cr * 0.5));
    const g = pn(u * 60, v * 420, 60, 420, 4);
    return [0.34 + ridge * 0.5 + (g - 0.5) * 0.16, 0.7 - ridge * 0.6, ridge * 1.5 + g * 0.25];
  },
  // eucalipto: placas que descascam em creme, cinza e verde-pardo
  peel: (u, v) => {
    const fr = (pn(u * 16, v * 40, 16, 40, 15) - 0.5) * 0.13 + (pn(u * 40, v * 60, 40, 60, 16) - 0.5) * 0.07;
    const a = pn(u * 4, v * 5 + pn(u * 3, v * 7, 3, 7, 11), 4, 6, 12) + fr;
    const b = pn(u * 5, v * 9, 5, 9, 13) + fr;
    const s = pn(u * 42, v * 34, 42, 34, 14);
    const st = pn(u * 14, v * 9, 14, 9, 17);
    const p1 = clamp((a - 0.5) * 14);
    const p2 = clamp((b - 0.62) * 14);
    const e = clamp(1 - Math.abs(a - 0.5) * 45) * 0.6 + clamp(1 - Math.abs(b - 0.62) * 45) * 0.6;
    return [0.66 + p1 * 0.2 - p2 * 0.2 - e * 0.13 + (s - 0.5) * 0.14 + (st - 0.5) * 0.2, 0.35 + p2 * 1.1 + (st - 0.5) * 0.8, p1 * 0.3 + p2 * 0.35 - e * 0.15 + s * 0.2 + st * 0.12];
  },
  // palmeira: anéis das folhas que caíram
  rings: (u, v) => {
    const k = v * 44 + pn(u * 4, v * 30, 4, 30, 21) * 0.3;
    const f = k - Math.floor(k);
    const s = pn(u * 40, v * 260, 40, 260, 22);
    const c = pn(u * 6, v * 24, 6, 24, 23);
    const lip = Math.exp(-f * 9);
    return [0.68 - lip * 0.34 + (s - 0.5) * 0.2 + (c - 0.5) * 0.2, 0.3 + lip * 0.6, (1 - f) * 0.9 - lip * 0.7 + s * 0.35];
  },
  // pinheiro: placas grandes avermelhadas
  plates: (u, v) => {
    const wu = u * 4 + pn(u * 8, v * 40, 8, 40, 31) * 0.55;
    const row = v * 26 + pn(u * 4, v * 18, 4, 18, 32) * 1.2;
    const r = Math.floor(row);
    const cu = (((wu + (r % 2) * 0.5) % 1) + 1) % 1;
    const fv = row - r;
    const e = Math.min(Math.min(cu, 1 - cu) * 2.2, Math.min(fv, 1 - fv) * 2);
    const pl = clamp(e * 3.2);
    const g = pn(u * 50, v * 330, 50, 330, 33);
    return [0.3 + pl * 0.46 + (g - 0.5) * 0.22, 1.5 - pl * 0.5, pl * 1.3 + g * 0.35];
  },
  // bétula: papel branco com riscos escuros deitados
  birch: (u, v) => {
    const l = pn(u * 5, v * 150, 5, 150, 41);
    const m = pn(u * 3, v * 26, 3, 26, 42);
    const k = clamp((l - 0.74) * 9) * clamp((m - 0.32) * 4);
    const b = 0;
    const g = pn(u * 50, v * 90, 50, 90, 44);
    return [0.95 - Math.max(k * 0.72, b * 0.76) + (g - 0.5) * 0.06, 0.25, -k * 0.5 - b * 0.4 + g * 0.1];
  },
};

function bakeHeight(col: Uint8Array, nor: Uint8Array | null, W: number, H: number, x0: number, y0: number, w: number, h: number, fn: BarkFn, uOf: (i: number) => number, str: number, wrapV: boolean): void {
  const hh = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [l, t, z] = fn(uOf(i), j / h);
      hh[j * w + i] = z;
      const o = ((y0 + j) * W + x0 + i) * 4;
      const v = clamp(l) * 255;
      col[o] = Math.min(255, v * (1 + 0.07 * t));
      col[o + 1] = v;
      col[o + 2] = v * (1 - 0.13 * t);
      col[o + 3] = 255;
    }
  if (!nor) return;
  void H;
  const at = (i: number, j: number) => hh[(wrapV ? (j + h) % h : clamp(j, 0, h - 1)) * w + clamp(i, 0, w - 1)];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const dx = (at(i - 1, j) - at(i + 1, j)) * str;
      const dy = (at(i, j - 1) - at(i, j + 1)) * str;
      const l = Math.hypot(dx, dy, 1);
      const o = ((y0 + j) * W + x0 + i) * 4;
      nor[o] = ((dx / l) * 0.5 + 0.5) * 255;
      nor[o + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      nor[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      nor[o + 3] = 255;
    }
}

const rockFn: BarkFn = (u, v) => {
  const a = pn(u * 4, v * 4, 4, 4, 51) * 0.5 + pn(u * 9, v * 9, 9, 9, 52) * 0.3 + pn(u * 22, v * 22, 22, 22, 53) * 0.2;
  const c1 = Math.abs(pn(u * 5 + a, v * 5, 5, 5, 54) - 0.5);
  const cr = clamp(1 - c1 * 22);
  const g = pn(u * 90, v * 90, 90, 90, 55);
  const li = clamp((pn(u * 7, v * 7, 7, 7, 56) - 0.66) * 7);
  return [0.58 + (a - 0.5) * 0.55 - cr * 0.3 + (g - 0.5) * 0.2 + li * 0.14, 0.3 + li * 1.2, a * 2.4 - cr * 0.8 + g * 0.35];
};

export interface NatureAtlas {
  map: THREE.DataTexture;
  normal: THREE.DataTexture | null;
  /** lado de uma célula em px (para o ajuste do recorte ao longe) */
  scale: number;
}
let ATL: (NatureAtlas & { full: boolean }) | null = null;

function tex(d: Uint8Array, w: number, h: number, srgb: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, h, THREE.RGBAFormat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** o atlas (feito uma vez). Baixo/Mínimo: metade do tamanho e sem relevo. */
export function natureAtlas(): NatureAtlas {
  const hi = natureTier() >= 2;
  if (ATL && (ATL.full || !hi)) return ATL;
  const k = hi ? 1 : 0.5;
  const W = AW * k;
  const H = AH * k;
  const col = new Uint8Array(W * H * 4).fill(255);
  const nor = hi ? new Uint8Array(W * H * 4) : null;
  if (nor)
    for (let i = 0; i < nor.length; i += 4) {
      nor[i] = nor[i + 1] = 128;
      nor[i + 2] = nor[i + 3] = 255;
    }
  // cascas
  const bw = BW * k;
  BARKS.forEach((b, i) => {
    const g = BG * k;
    bakeHeight(col, nor, W, H, (64 + i * BW) * k, 0, bw, H, BARK[b], (x) => (x + 0.5 - g) / (bw - 2 * g), 1.7, true);
  });
  // folhas: pinta em tela 2D (com o mesmo traço na cor e no relevo) e preenche o vazio com a cor média
  const mk = (): Ctx => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    return c.getContext('2d', { willReadFrequently: true })!;
  };
  const cc = mk();
  const cn = mk();
  (Object.keys(CELLS) as CellName[]).forEach((name, idx) => {
    const [ci, cj, cw] = CELLS[name];
    const x0 = (CX0 + ci * CS) * k;
    const y0 = cj * CS * k;
    const w = cw * CS * k;
    const h = CS * k;
    if (name === 'rock') {
      bakeHeight(col, nor, W, H, x0, y0, w, h, rockFn, (x) => x / w, 1.5, true);
      return;
    }
    for (const q of [cc, cn]) {
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.clearRect(0, 0, 512, 256);
      q.setTransform(k, 0, 0, k, 0, 0);
    }
    PAINT[name](new Pen(cc, cn, rng(991 + idx * 37)));
    const dc = cc.getImageData(0, 0, w, h).data;
    const dn = nor ? cn.getImageData(0, 0, w, h).data : null;
    let r = 0;
    let g = 0;
    let b = 0;
    let m = 0;
    for (let i = 0; i < dc.length; i += 4)
      if (dc[i + 3] > 200) {
        r += dc[i];
        g += dc[i + 1];
        b += dc[i + 2];
        m++;
      }
    r /= m || 1;
    g /= m || 1;
    b /= m || 1;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const s = (j * w + i) * 4;
        const o = ((y0 + j) * W + x0 + i) * 4;
        const a = dc[s + 3];
        const f = a > 40 ? 1 : 0;
        col[o] = f ? dc[s] : r;
        col[o + 1] = f ? dc[s + 1] : g;
        col[o + 2] = f ? dc[s + 2] : b;
        // goteira: a célula vizinha não vaza nos mipmaps (senão ficam pontinhos soltos em volta da copa)
        const e = Math.min(name === 'frond' ? 99 : i, name === 'frond' ? 99 : w - 1 - i, j, name === 'grass' || name === 'banana' ? 99 : h - 1 - j) / k;
        col[o + 3] = e < 6 ? 0 : a;
        if (nor && dn && dn[s + 3] > 128) {
          nor[o] = dn[s];
          nor[o + 1] = dn[s + 1];
          nor[o + 2] = dn[s + 2];
        }
      }
  });
  if (ATL) {
    // subiu de nível no meio do jogo: a mesma textura ganha os dados novos (materiais já feitos melhoram juntos)
    const t = ATL.map;
    t.dispose();
    t.image = { data: col as Uint8Array<ArrayBuffer>, width: W, height: H } as never;
    t.needsUpdate = true;
    ATL.normal = nor ? tex(nor, W, H, false) : null;
    ATL.scale = k;
    ATL.full = true;
    return ATL;
  }
  ATL = { map: tex(col, W, H, true), normal: nor ? tex(nor, W, H, false) : null, scale: k, full: hi };
  return ATL;
}
