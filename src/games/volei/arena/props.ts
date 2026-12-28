/* ============================================================
 *  VÔLEI BLOOP — peças de cenário (geometria procedural, cor por vértice).
 *  Cada peça é desenhada em volta da origem, de FRENTE para +z; quem coloca gira para a quadra.
 *  Tudo vai para 2 malhas: `g` (com luz) e `l` (acesa: janelas, lâmpadas, letreiros) → 2 chamadas de desenho.
 * ============================================================ */
import * as THREE from 'three';
import { GeoBuilder } from '../../../3d/common/geo';

export type Rnd = () => number;
/** o GeoBuilder converte a cor para linear duas vezes: devolve a cor "clareada" que cancela uma delas */
const encC = new Map<string, string>();
const TMP = new THREE.Color();
function enc(c: string): string {
  let e = encC.get(c);
  if (!e) {
    TMP.set(c).convertLinearToSRGB().convertLinearToSRGB();
    const h = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
    e = '#' + h(TMP.r) + h(TMP.g) + h(TMP.b);
    encC.set(c, e);
  }
  return e;
}
export class Kit {
  readonly g = new GeoBuilder();
  readonly l = new GeoBuilder();
  private b: GeoBuilder;
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private r = 0;
  private s = 1;
  /** detalhe 0..2 (segmentos das curvas) */
  constructor(
    readonly q: 0 | 1 | 2,
    readonly rnd: Rnd,
  ) {
    this.g.jitter = 0.1;
    this.l.ao = false;
    this.b = this.g;
  }
  at(x: number, z: number, ry = 0, s = 1, y = 0): this {
    this.ox = x;
    this.oy = y;
    this.oz = z;
    this.r = ry;
    this.s = s;
    return this;
  }
  /** as próximas peças brilham (sem luz/sombra) */
  lit(on: boolean): this {
    this.b = on ? this.l : this.g;
    return this;
  }
  private X(x: number, z: number): number {
    return this.ox + (x * Math.cos(this.r) + z * Math.sin(this.r)) * this.s;
  }
  private Z(x: number, z: number): number {
    return this.oz + (-x * Math.sin(this.r) + z * Math.cos(this.r)) * this.s;
  }
  private sg(n: number): number {
    return Math.max(4, Math.round(n * (this.q === 0 ? 0.6 : this.q === 1 ? 0.8 : 1)));
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0, rx = 0, rz = 0): this {
    const s = this.s;
    this.b.sharp(w * s, h * s, d * s, this.X(x, z), this.oy + y * s, this.Z(x, z), enc(c), ry + this.r, rx, rz);
    return this;
  }
  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, c: string, seg = 10, rx = 0, rz = 0): this {
    const s = this.s;
    this.b.cyl(rt * s, rb * s, h * s, this.X(x, z), this.oy + y * s, this.Z(x, z), enc(c), this.sg(seg), rx, rz, this.r);
    return this;
  }
  cone(r: number, h: number, x: number, y: number, z: number, c: string, seg = 8): this {
    return this.cyl(0.001, r, h, x, y, z, c, seg);
  }
  sph(r: number, x: number, y: number, z: number, c: string, sx = 1, sy = 1, sz = 1, seg = 9): this {
    const s = this.s;
    this.b.sph(r * s, this.X(x, z), this.oy + y * s, this.Z(x, z), enc(c), sx, sy, sz, this.sg(seg));
    return this;
  }
  tor(r: number, t: number, x: number, y: number, z: number, c: string, rx = 0, seg = 18, arc = Math.PI * 2, ry = 0): this {
    const s = this.s;
    this.b.torus(r * s, t * s, this.X(x, z), this.oy + y * s, this.Z(x, z), enc(c), rx, this.sg(seg), this.r + ry, arc);
    return this;
  }
  tube(p: [number, number, number][], r: number, c: string, seg = 10): this {
    const s = this.s;
    this.b.tube(p.map(([x, y, z]) => [this.X(x, z), this.oy + y * s, this.Z(x, z)] as [number, number, number]), r * s, enc(c), this.sg(seg), 5);
    return this;
  }
  /** telhado de duas águas (cumeeira ao longo de x) */
  roof(w: number, h: number, d: number, x: number, y: number, z: number, c: string): this {
    const sh = new THREE.Shape();
    sh.moveTo(-d / 2, 0);
    sh.lineTo(d / 2, 0);
    sh.lineTo(0, h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    g.scale(this.s, this.s, this.s);
    this.b.geo(g, enc(c), this.X(x, z), this.oy + y * this.s, this.Z(x, z), 0, this.r, 0);
    return this;
  }
  /** pedra irregular */
  rock(r: number, x: number, y: number, z: number, c: string, sy = 1): this {
    const g = new THREE.IcosahedronGeometry(r * this.s, this.q ? 1 : 0);
    const p = g.getAttribute('position');
    const a = this.rnd() * 9;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i);
      const Y = p.getY(i);
      const Z = p.getZ(i);
      const n = 1 + Math.sin(X * 2.3 / r + a) * 0.12 + Math.sin(Y * 3.1 / r + a * 2) * 0.1 + Math.sin(Z * 2.7 / r + a * 3) * 0.12;
      p.setXYZ(i, X * n, Y * n * sy, Z * n);
    }
    g.computeVertexNormals();
    this.b.geo(g, enc(c), this.X(x, z), this.oy + y * this.s, this.Z(x, z));
    return this;
  }
  pick<T>(a: T[]): T {
    return a[Math.floor(this.rnd() * a.length) % a.length];
  }
}
export type Prop = (k: Kit, c?: string, c2?: string) => void;
const TAU = Math.PI * 2;
const WIN = ['#ffe08a', '#ffd060', '#fff0b8', '#8fd0ff'];

const windows = (k: Kit, w: number, h: number, z: number, nx: number, ny: number, on: number, y0 = 0.8): void => {
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / nx;
      const y = y0 + ((h - y0) * j) / ny;
      const lit = k.rnd() < on;
      k.lit(lit).box((w / nx) * 0.55, ((h - y0) / ny) * 0.55, 0.08, x, y, z, lit ? k.pick(WIN) : '#3a5674');
    }
  k.lit(false);
};

export const PROPS: Record<string, Prop> = {
  /* ---- plantas ---- */
  palm: (k) => {
    const h = 4.6 + k.rnd() * 2;
    const b = (k.rnd() - 0.5) * 1.6;
    k.tube([[0, 0, 0], [b * 0.2, h * 0.4, 0], [b, h, 0]], 0.17, '#a87848', 8);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const L = 2 + k.rnd() * 0.5;
      const X = (r: number, y: number): [number, number, number] => [b + Math.cos(a) * r, h + y, Math.sin(a) * r];
      k.tube([X(0, 0), X(L * 0.45, 0.42), X(L * 0.8, 0.1), X(L, -0.65)], 0.11, i % 2 ? '#3c9a3c' : '#4fb04a', 6);
      k.sph(0.42, b + Math.cos(a) * L * 0.6, h + 0.22, Math.sin(a) * L * 0.6, i % 2 ? '#48a840' : '#5cc050', 1.6, 0.2, 1.6, 6);
    }
    k.sph(0.2, b + 0.2, h - 0.15, 0.1, '#7a4a28', 1, 1, 1, 6).sph(0.2, b - 0.15, h - 0.2, 0.18, '#7a4a28', 1, 1, 1, 6);
  },
  tree: (k, c = '#4f9a3e') => {
    const h = 1.7 + k.rnd();
    k.cyl(0.16, 0.26, h + 0.4, 0, 0, 0, '#7a5232', 7);
    k.sph(1.35, 0, h + 1, 0, c, 1, 0.9, 1, 9).sph(0.95, 0.85, h + 0.75, 0.3, c, 1, 0.9, 1, 8).sph(0.9, -0.8, h + 0.85, -0.2, c, 1, 0.9, 1, 8).sph(0.8, 0.1, h + 1.9, 0.1, c, 1, 0.9, 1, 8);
  },
  pine: (k, c = '#2f6e46') => {
    const h = 4.2 + k.rnd() * 2.4;
    k.cyl(0.14, 0.24, 1, 0, 0, 0, '#5e4028', 6);
    for (let i = 0; i < 4; i++) k.cone(1.65 - i * 0.36, h * 0.4, 0, 0.7 + i * h * 0.2, 0, c, 9);
  },
  snowpine: (k) => {
    const h = 4 + k.rnd() * 2;
    k.cyl(0.14, 0.24, 1, 0, 0, 0, '#5e4028', 6);
    for (let i = 0; i < 4; i++) {
      k.cone(1.6 - i * 0.34, h * 0.38, 0, 0.7 + i * h * 0.2, 0, '#3a6a58', 9);
      k.cone(1.2 - i * 0.26, h * 0.28, 0, 0.7 + i * h * 0.2 + h * 0.115, 0, '#f6fbff', 9);
    }
  },
  bush: (k, c = '#5aa648') => {
    k.sph(0.6, 0, 0.3, 0, c, 1.2, 0.8, 1, 7).sph(0.45, 0.6, 0.25, 0.1, c, 1, 0.8, 1, 7).sph(0.42, -0.55, 0.22, 0.15, c, 1, 0.8, 1, 7);
  },
  flowers: (k) => {
    for (let i = 0; i < 9; i++) {
      const a = k.rnd() * TAU;
      const r = k.rnd() * 1.1;
      const h = 0.35 + k.rnd() * 0.3;
      k.cyl(0.02, 0.02, h, Math.cos(a) * r, 0, Math.sin(a) * r, '#4c9a40', 4);
      k.sph(0.13, Math.cos(a) * r, h, Math.sin(a) * r, k.pick(['#ff6f9f', '#ffd34a', '#ffffff', '#b07cff', '#ff8a4a']), 1.3, 0.6, 1.3, 6);
    }
  },
  sunflowers: (k) => {
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.7 + k.rnd() * 0.2;
      const h = 1.6 + k.rnd() * 0.7;
      const z = (k.rnd() - 0.5) * 0.6;
      k.cyl(0.04, 0.05, h, x, 0, z, '#5a9a3a', 5);
      k.cyl(0.36, 0.36, 0.06, x, h, z, '#ffc928', 10, Math.PI / 2).cyl(0.17, 0.17, 0.1, x, h, z, '#6a3f1e', 8, Math.PI / 2);
      k.sph(0.22, x + 0.2, h * 0.5, z, '#5aa63e', 1.4, 0.3, 0.8, 6);
    }
  },
  cactus: (k) => {
    const h = 2.2 + k.rnd() * 1.4;
    k.cyl(0.3, 0.33, h, 0, 0, 0, '#4f9a5a', 8).sph(0.3, 0, h, 0, '#4f9a5a', 1, 1, 1, 8);
    k.tube([[0.2, h * 0.45, 0], [0.85, h * 0.5, 0], [0.9, h * 0.85, 0]], 0.17, '#57a562', 7).tube([[-0.2, h * 0.3, 0], [-0.75, h * 0.36, 0], [-0.8, h * 0.64, 0]], 0.16, '#57a562', 7);
    k.sph(0.14, 0.1, h + 0.28, 0.05, '#ff7fae', 1, 1, 1, 6);
  },
  bamboo: (k) => {
    for (let i = 0; i < 7; i++) {
      const x = (k.rnd() - 0.5) * 1.8;
      const z = (k.rnd() - 0.5) * 1.2;
      const h = 4 + k.rnd() * 2.6;
      k.cyl(0.07, 0.09, h, x, 0, z, i % 2 ? '#6fb04a' : '#86c25a', 6, (k.rnd() - 0.5) * 0.12, (k.rnd() - 0.5) * 0.12);
      k.sph(0.5, x, h * 0.95, z, '#7cbf50', 1.2, 0.35, 1, 6).sph(0.4, x + 0.3, h * 0.75, z, '#8acb5c', 1.2, 0.3, 1, 6);
    }
  },
  sakura: (k) => PROPS.tree(k, k.pick(['#ffb6d2', '#ff9cc2', '#ffcfe2'])),
  autumn: (k) => PROPS.tree(k, k.pick(['#e8862e', '#d8582e', '#f0b43a'])),
  jungle: (k) => {
    k.tube([[0, 0, 0], [0.3, 2.6, 0.2], [0, 5.4, 0]], 0.38, '#6a4a30', 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.sph(1.5, Math.cos(a) * 1.5, 5.4 + (i % 2) * 0.6, Math.sin(a) * 1.3, i % 2 ? '#2f8a44' : '#3fa04c', 1.2, 0.6, 1.2, 8);
    }
    k.tube([[1.4, 5, 0.6], [1.6, 3.4, 0.7], [1.3, 2.2, 0.7]], 0.04, '#5a8a3a', 6).tube([[-1.3, 5, 0.6], [-1.2, 3, 0.8], [-1.5, 1.6, 0.8]], 0.04, '#5a8a3a', 6);
  },
  mushroom: (k, c) => {
    const h = 1.2 + k.rnd() * 2.2;
    const R = 0.9 + h * 0.35;
    const col = c ?? k.pick(['#e8483e', '#b45ce0', '#3aa8e0', '#ff9a3a']);
    k.cyl(0.24 + h * 0.06, 0.34 + h * 0.08, h, 0, 0, 0, '#fff0dc', 8);
    k.sph(R, 0, h, 0, col, 1, 0.62, 1, 12);
    for (let i = 0; i < 6; i++) k.sph(R * 0.15, Math.cos(i * 1.05) * R * 0.66, h + R * 0.44, Math.sin(i * 1.05) * R * 0.66, '#fff8ea', 1, 0.6, 1, 6);
  },
  lilypad: (k) => {
    k.cyl(1.5, 1.5, 0.12, 0, 0, 0, '#5cb85a', 14).cyl(0.06, 0.06, 0.5, 0.5, 0.1, 0.2, '#4c9a40', 5);
    for (let i = 0; i < 6; i++) k.sph(0.24, 0.5 + Math.cos(i * 1.05) * 0.2, 0.62, 0.2 + Math.sin(i * 1.05) * 0.2, '#ff9cc8', 0.6, 1.2, 0.6, 6);
  },
  /* ---- relevo ---- */
  mountain: (k, c = '#8a8fa8', c2 = '#f4f8ff') => {
    const h = 12 + k.rnd() * 9;
    k.cone(h * 0.85, h, 0, 0, 0, c, 7).cone(h * 0.55, h * 0.72, h * 0.6, 0, h * 0.12, c, 6);
    if (c2) k.cone(h * 0.27, h * 0.32, 0, h * 0.69, 0, c2, 7);
  },
  mesa: (k, c = '#c8683e') => {
    const h = 6 + k.rnd() * 7;
    const w = 3 + k.rnd() * 3;
    k.cyl(w * 0.9, w * 1.15, h * 0.5, 0, 0, 0, c, 9).cyl(w * 0.78, w * 0.88, h * 0.28, 0, h * 0.5, 0, '#de8450', 9).cyl(w * 0.72, w * 0.8, h * 0.22, 0, h * 0.78, 0, '#b85a36', 9);
  },
  dune: (k, c = '#e6c78e') => k.sph(5.5, 0, -1.6, 0, c, 1.7, 0.62, 1, 12),
  hill: (k, c = '#7cba5a') => k.sph(7, 0, -2.6, 0, c, 1.5, 0.72, 1, 12),
  rocks: (k, c = '#9a9aa6') => k.rock(0.8, 0, 0.4, 0, c, 0.8).rock(0.5, 0.95, 0.25, 0.3, c, 0.8).rock(0.38, -0.8, 0.2, 0.35, c),
  crystal: (k, c) => {
    for (let i = 0; i < 5; i++) {
      const h = 0.9 + k.rnd() * 2.2;
      const col = c ?? k.pick(['#7cf0ff', '#b48cff', '#ff8ae0', '#8affc8']);
      k.lit(i % 2 === 0).cyl(0.02, 0.24 + h * 0.06, h, (k.rnd() - 0.5) * 1.4, 0, (k.rnd() - 0.5) * 1.1, col, 6, (k.rnd() - 0.5) * 0.7, (k.rnd() - 0.5) * 0.7);
    }
    k.lit(false).rock(0.5, 0, 0.1, 0, '#6a6480', 0.6);
  },
  stalactite: (k, c = '#7a7088') => {
    for (let i = 0; i < 4; i++) {
      const h = 2 + k.rnd() * 3.5;
      k.cyl(0.7 + k.rnd() * 0.4, 0.02, h, (k.rnd() - 0.5) * 3, 11 - h, (k.rnd() - 0.5) * 2, c, 7);
    }
    k.cone(0.8, 2 + k.rnd() * 2, 0, 0, 0, c, 7).cone(0.5, 1.4, 1, 0, 0.4, c, 7);
  },
  volcano: (k) => {
    k.cyl(3, 14, 13, 0, 0, 0, '#4a3a3e', 12).lit(true).cyl(2.9, 2.9, 0.2, 0, 12.95, 0, '#ff8a2a', 12);
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.6;
      k.tube([[Math.sin(a) * 2.9, 13, Math.cos(a) * 2.9], [Math.sin(a) * 7, 8, Math.cos(a) * 7.1], [Math.sin(a + 0.1) * 13, 1, Math.cos(a + 0.1) * 13.2]], 0.42, '#ff6a1e', 8);
    }
    k.lit(false);
  },
  lava: (k) => {
    k.lit(true).sph(2.4, 0, -0.05, 0, '#ff7a20', 1.5, 0.05, 1, 12).sph(1.2, 0.8, 0, 0.3, '#ffc83a', 1.4, 0.06, 1, 10).lit(false);
    for (let i = 0; i < 8; i++) k.rock(0.45, Math.cos((i / 8) * TAU) * 3.6, 0.1, Math.sin((i / 8) * TAU) * 2.4, '#3e3236', 0.8);
  },
  waterfall: (k) => {
    k.box(9, 8, 3, 0, 0, -1.6, '#7a7a6a').box(3, 9, 3.6, -5, 0, -1.6, '#6e705e').box(3, 9.4, 3.6, 5, 0, -1.6, '#76786a');
    k.lit(true).box(3.4, 8.1, 0.2, 0, 0, 0.05, '#a8e4ff').box(0.5, 8.1, 0.26, -0.8, 0, 0.06, '#eafaff').box(0.35, 8.1, 0.26, 0.9, 0, 0.06, '#eafaff').sph(2.6, 0, 0, 1.6, '#c8f0ff', 1.2, 0.12, 0.8, 10).lit(false);
    k.sph(1.4, -4, 8.6, -1, '#4c9a4a', 1.5, 0.6, 1, 7).sph(1.4, 4, 9, -1, '#4c9a4a', 1.5, 0.6, 1, 7);
  },
  water: (k, c = '#2f9ad0') => k.lit(true).box(120, 0.06, 60, 0, 0, -30, c).box(120, 0.07, 0.8, 0, 0.01, -0.8, '#e8fbff').box(120, 0.07, 0.4, 0, 0.01, -3.4, '#9fdcf4').lit(false),
  canal: (k) => {
    k.lit(true).box(26, 0.08, 5, 0, 0.02, 0, '#3f9ab8').box(26, 0.09, 0.12, 0, 0.02, 1.2, '#a8e4f0').box(26, 0.09, 0.1, 0, 0.02, -1, '#a8e4f0').lit(false);
    k.tube([[-1, 0.3, 0.2], [0, 0.18, 0.2], [2, 0.18, 0.2], [3, 0.5, 0.2]], 0.32, '#2a2a34', 8).box(1.2, 0.5, 0.7, 1, 0.3, 0.2, '#d8483e');
  },
  iceberg: (k) => k.rock(3.4, 0, 1.6, 0, '#d6f2ff', 1.35).rock(1.6, 2.8, 0.6, 0.8, '#eafaff', 1),
  igloo: (k) => {
    k.sph(2, 0, 0, 0, '#f4fbff', 1, 0.95, 1, 14).cyl(0.75, 0.75, 1.3, 0, 0.1, 1.3, '#e6f4fc', 10, Math.PI / 2).lit(true).cyl(0.5, 0.5, 0.05, 0, 0.15, 2.62, '#ffcf70', 10, Math.PI / 2).lit(false);
    for (let i = 0; i < 3; i++) k.tor(1.98 * Math.cos(0.25 + i * 0.36), 0.03, 0, 1.9 * Math.sin(0.25 + i * 0.36), 0, '#c2dcec', Math.PI / 2, 20);
  },
  snowman: (k) => {
    k.sph(0.6, 0, 0.5, 0, '#ffffff', 1, 1, 1, 10).sph(0.43, 0, 1.25, 0, '#ffffff', 1, 1, 1, 10).sph(0.3, 0, 1.8, 0, '#ffffff', 1, 1, 1, 10);
    k.cyl(0.02, 0.07, 0.35, 0, 1.8, 0.28, '#ff8a2a', 6, Math.PI / 2).cyl(0.24, 0.24, 0.3, 0, 2.05, 0, '#2c2c3c', 10).cyl(0.36, 0.36, 0.04, 0, 2.04, 0, '#2c2c3c', 10).tor(0.32, 0.07, 0, 1.55, 0, '#e8483e', Math.PI / 2, 12);
    k.sph(0.04, 0.1, 1.88, 0.27, '#222').sph(0.04, -0.1, 1.88, 0.27, '#222');
  },
  /* ---- construções ---- */
  house: (k, c, c2 = '#b04a3a') => {
    const col = c ?? k.pick(['#f0d8b0', '#f4c0a0', '#b8d8e8', '#f0e4c8', '#d8e8b8']);
    const w = 4 + k.rnd() * 1.6;
    k.box(w, 2.9, 3.4, 0, 0, 0, col).roof(w + 0.6, 1.7, 4.1, 0, 2.9, 0, c2).box(0.95, 1.8, 0.1, 0, 0, 1.72, '#7a4a2c').box(0.5, 1.2, 0.5, w * 0.28, 3.6, -0.5, '#a05a44');
    k.lit(true).box(0.9, 0.8, 0.06, -w * 0.3, 1.1, 1.72, '#ffe4a0').box(0.9, 0.8, 0.06, w * 0.3, 1.1, 1.72, '#ffe4a0').lit(false);
    k.box(1.05, 0.1, 0.12, -w * 0.3, 1, 1.75, '#ffffff').box(1.05, 0.1, 0.12, w * 0.3, 1, 1.75, '#ffffff');
  },
  laje: (k) => {
    // casinhas de bairro empilhadas, coloridas
    const cs = ['#ff9a6a', '#ffd06a', '#7ac8d8', '#f07a9a', '#9ad07a', '#c8a0e0'];
    let y = 0;
    const n = 2 + Math.floor(k.rnd() * 3);
    for (let i = 0; i < n; i++) {
      const w = 3.6 - i * 0.25 + k.rnd() * 0.6;
      const x = (k.rnd() - 0.5) * 0.7;
      k.box(w, 2.3, 3, x, y, 0, k.pick(cs)).box(w + 0.3, 0.16, 3.3, x, y + 2.3, 0, '#c8bcae');
      k.lit(k.rnd() < 0.6).box(0.8, 0.8, 0.08, x - w * 0.24, y + 0.95, 1.52, '#ffdf90').lit(false).box(0.75, 1.5, 0.08, x + w * 0.22, y + 0.02, 1.52, '#5a6a8a');
      y += 2.46;
    }
    k.cyl(0.55, 0.55, 0.9, 0.6, y, -0.3, '#3a7ac8', 10).cyl(0.6, 0.6, 0.1, 0.6, y + 0.9, -0.3, '#5a9ae0', 10);
    k.tube([[-1.5, y + 0.1, 1], [-0.4, y + 0.75, 1], [0.2, y + 0.8, 1]], 0.02, '#444', 4);
  },
  tower: (k, c) => {
    const h = 9 + k.rnd() * 13;
    const w = 3.4 + k.rnd() * 2;
    k.box(w, h, w, 0, 0, 0, c ?? k.pick(['#5a6a8a', '#7a86a0', '#4a5470', '#8a94b0', '#6a5a80'])).box(w * 0.6, 1.2, w * 0.6, 0, h, 0, '#4a5268').cyl(0.05, 0.05, 2.2, 0, h + 1.2, 0, '#c8c8d8', 4);
    windows(k, w * 0.92, h - 0.4, w / 2 + 0.02, 4, Math.round(h / 1.5), 0.55, 0.9);
  },
  shop: (k, c) => {
    const col = c ?? k.pick(['#e87a5a', '#5aa8c8', '#8ac070', '#c890d8', '#f0c050']);
    k.box(4.4, 3.6, 3, 0, 0, 0, col).box(4.6, 0.3, 3.2, 0, 3.6, 0, '#fff4e0');
    for (let i = 0; i < 8; i++) k.box(0.55, 0.08, 1.1, -1.93 + i * 0.55, 2.3, 1.95, i % 2 ? '#ffffff' : '#e8483e', 0, 0.35);
    k.lit(true).box(1.5, 1.3, 0.08, -1.1, 0.6, 1.52, '#ffe8b0').box(2.6, 0.6, 0.1, 0, 2.85, 1.54, '#fff0c0').lit(false).box(0.95, 1.9, 0.1, 1.1, 0, 1.52, '#6a4630');
  },
  saloon: (k) => {
    k.box(5.4, 3.4, 3.4, 0, 0, 0, '#a86a42').box(5.8, 1.7, 0.25, 0, 3.3, 1.7, '#8a5030').box(5.8, 0.16, 1.7, 0, 2.6, 2.5, '#7a4630');
    for (const x of [-2.6, -0.9, 0.9, 2.6]) k.cyl(0.08, 0.08, 2.6, x, 0, 3.2, '#6a3c26', 6);
    k.lit(true).box(1, 0.9, 0.06, -1.7, 0.9, 1.73, '#ffd890').box(1, 0.9, 0.06, 1.7, 0.9, 1.73, '#ffd890').lit(false).box(1.1, 1.8, 0.1, 0, 0, 1.73, '#5a3420');
  },
  watertower: (k) => {
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.cyl(0.1, 0.13, 4.6, x, 0, z, '#7a5036', 5, z * -0.08, x * 0.08);
    k.cyl(1.35, 1.35, 1.9, 0, 4.4, 0, '#a86a44', 12).cone(1.6, 0.9, 0, 6.3, 0, '#8a4a36', 12).tor(1.37, 0.05, 0, 4.9, 0, '#5a4038', Math.PI / 2, 14).tor(1.37, 0.05, 0, 5.8, 0, '#5a4038', Math.PI / 2, 14);
  },
  castle: (k, c = '#b8b0a4', c2 = '#c8483e') => {
    k.box(11, 4.6, 1.6, 0, 0, 0, c);
    for (let i = 0; i < 9; i++) k.box(0.7, 0.7, 1.7, -4.8 + i * 1.2, 4.6, 0, c);
    for (const x of [-5.5, 5.5]) {
      k.cyl(1.5, 1.7, 7, x, 0, 0, c, 12).cyl(1.75, 1.6, 0.9, x, 7, 0, c, 12).cone(1.9, 2.6, x, 7.9, 0, c2, 12).cyl(0.04, 0.04, 1.4, x, 10.4, 0, '#dddddd', 4).box(0.9, 0.5, 0.05, x + 0.48, 11.2, 0, '#ffd34a');
      k.lit(true).box(0.35, 0.8, 0.1, x, 4.4, 1.6, '#ffcf6a').lit(false);
    }
    k.box(2.4, 3, 0.2, 0, 0, 0.82, '#6a4428').cyl(1.2, 1.2, 0.2, 0, 3, 0.9, '#6a4428', 14, Math.PI / 2);
  },
  pyramid: (k) => {
    const h = 7 + k.rnd() * 5;
    k.cyl(0.01, h * 1.05, h, 0, 0, 0, '#e2bf78', 4).box(1.6, 2, 0.6, 0, 0, h * 0.72, '#caa25c');
  },
  temple: (k, c = '#efe6d2') => {
    k.box(9, 0.8, 5, 0, 0, 0, '#d8ccb4').box(8.4, 0.4, 4.6, 0, 0.8, 0, c);
    for (let i = 0; i < 6; i++) k.cyl(0.32, 0.38, 3.6, -3.6 + i * 1.44, 1.2, 1.7, c, 9).box(0.9, 0.2, 0.9, -3.6 + i * 1.44, 4.7, 1.7, c);
    k.box(8.6, 0.6, 4.6, 0, 4.9, 0, c).roof(8.8, 1.5, 4.9, 0, 5.5, 0, '#e2d6be').box(7, 3.6, 2.4, 0, 1.2, -0.8, '#c8bca4');
  },
  pagoda: (k) => {
    let y = 0;
    for (let i = 0; i < 4; i++) {
      const w = 4.4 - i * 0.85;
      k.box(w, 1.7, w, 0, y, 0, '#c8483a').box(w * 1.05, 0.14, w * 1.05, 0, y + 1.6, 0, '#5a2a24');
      k.lit(true).box(w * 0.3, 0.7, 0.08, 0, y + 0.5, w / 2 + 0.01, '#ffe0a0').lit(false);
      y += 1.7;
      k.cyl(w * 0.5, w * 1.02, 0.75, 0, y, 0, '#3c4a5a', 4);
      y += 0.72;
    }
    k.cyl(0.06, 0.1, 1.6, 0, y, 0, '#ffd34a', 6).sph(0.2, 0, y + 1.6, 0, '#ffd34a', 1, 1, 1, 7);
  },
  gate: (k, c = '#d8483a') => {
    k.cyl(0.24, 0.28, 5, -2.5, 0, 0, c, 9).cyl(0.24, 0.28, 5, 2.5, 0, 0, c, 9).box(7, 0.42, 0.55, 0, 5, 0, c).box(7.6, 0.24, 0.8, 0, 5.4, 0, '#2c2c38').box(5.6, 0.3, 0.35, 0, 4, 0, c);
  },
  lanterns: (k, c) => {
    k.cyl(0.05, 0.07, 3.4, -3, 0, 0, '#5a4638', 5).cyl(0.05, 0.07, 3.4, 3, 0, 0, '#5a4638', 5).tube([[-3, 3.3, 0], [0, 2.7, 0], [3, 3.3, 0]], 0.02, '#443', 8);
    k.lit(true);
    for (let i = 0; i < 5; i++) {
      const x = -2.2 + i * 1.1;
      k.sph(0.26, x, 2.72 - 0.1 + Math.abs(x) * 0.1, 0, c ?? ['#ff6a4a', '#ffb43a', '#ff5a8a', '#ffd34a', '#ff8a4a'][i], 1, 1.15, 1, 8);
    }
    k.lit(false);
  },
  barn: (k) => {
    k.box(6.5, 3.6, 4.6, 0, 0, 0, '#c0423a').roof(7, 2.3, 5.3, 0, 3.6, 0, '#6a5a56').box(2.2, 2.6, 0.12, 0, 0, 2.31, '#a83630').box(2.4, 0.16, 0.16, 0, 2.6, 2.34, '#ffffff').box(0.16, 2.6, 0.16, 0, 0, 2.36, '#ffffff').box(1, 0.9, 0.1, 0, 3.6, 2.4, '#4a2a26');
    k.cyl(1.1, 1.1, 6, 4.8, 0, -0.6, '#c8d0d8', 12).sph(1.1, 4.8, 6, -0.6, '#a8b4c0', 1, 0.8, 1, 12);
  },
  hay: (k) => k.cyl(0.75, 0.75, 1.3, 0, 0.75, -0.6, '#e2b84e', 12, Math.PI / 2).cyl(0.7, 0.7, 1.2, 1.7, 0.7, -0.4, '#d8ac42', 12, Math.PI / 2),
  windmill: (k) => {
    k.cyl(1.1, 1.7, 6, 0, 0, 0, '#fff2dc', 10).cone(1.5, 1.6, 0, 6, 0, '#c8483e', 10).box(0.8, 1.7, 0.1, 0, 0, 1.66, '#6a4630').cyl(0.14, 0.14, 0.9, 0, 5.9, 0.9, '#5a4638', 6, Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + 0.4;
      k.box(0.7, 3, 0.08, Math.sin(a) * -0.2, 5.9, 1.75 + i * 0.01, '#ffffff', 0, 0, a);
    }
  },
  lighthouse: (k) => {
    for (let i = 0; i < 5; i++) k.cyl(1.35 - i * 0.14, 1.5 - i * 0.14, 1.9, 0, i * 1.9, 0, i % 2 ? '#e8483e' : '#ffffff', 12);
    k.cyl(1.1, 1.1, 0.2, 0, 9.5, 0, '#3a4256', 12).lit(true).cyl(0.6, 0.6, 1.1, 0, 9.7, 0, '#fff3a8', 10).lit(false).cone(0.95, 1, 0, 10.8, 0, '#e8483e', 12).rock(2.4, 0, -0.6, 0, '#8a8478', 0.5);
  },
  dome: (k, c = '#d8e6f4') => {
    k.sph(3.4, 0, 0, 0, c, 1, 0.9, 1, 16).cyl(3.5, 3.6, 0.5, 0, 0, 0, '#8a98ac', 16).cyl(0.7, 0.7, 1.6, 0, 0.7, 2.8, '#a8b8c8', 10, Math.PI / 2).lit(true);
    for (let i = 0; i < 5; i++) k.sph(0.28, Math.sin(-0.9 + i * 0.45) * 3.32, 1.4, Math.cos(-0.9 + i * 0.45) * 3.32, '#7cf0ff', 1, 1, 0.5, 7);
    k.lit(false);
  },
  factory: (k) => {
    k.box(8, 4, 4, 0, 0, 0, '#8a7a72');
    for (let i = 0; i < 4; i++) k.roof(4, 1.3, 2, -3 + i * 2, 4, 0, '#6a7a8a');
    for (const x of [-2.4, 1.2]) {
      k.cyl(0.5, 0.65, 8, x, 0, -2.6, '#b0584a', 10).cyl(0.56, 0.56, 0.6, x, 7.2, -2.6, '#ffffff', 10);
      k.sph(1, x + 0.5, 9, -2.6, '#d8d8e0', 1.2, 0.8, 1, 7).sph(1.3, x + 1.6, 10.2, -2.6, '#e4e4ea', 1.2, 0.8, 1, 7);
    }
    windows(k, 7.4, 3.4, 2.02, 6, 2, 0.7);
  },
  container: (k) => {
    const cs = ['#e8683e', '#3a8ac8', '#48a868', '#e8b83a', '#8a5ac0'];
    for (let j = 0; j < 3; j++) {
      if (j && k.rnd() < 0.35) break;
      const c = k.pick(cs);
      k.box(5.8, 2.3, 2.3, (k.rnd() - 0.5) * 0.7, j * 2.32, 0, c);
      for (let i = 0; i < 11; i++) k.box(0.1, 2, 0.08, -2.6 + i * 0.52, j * 2.32 + 0.15, 1.18, '#38404c');
    }
  },
  crane: (k) => {
    k.box(1, 14, 1, 0, 0, 0, '#ffb42a').box(14, 0.7, 0.7, 4, 14, 0, '#ffb42a').box(2, 1.4, 1.2, -3, 13.4, 0, '#5a6270').cyl(0.04, 0.04, 6, 8, 8, 0, '#444', 4).box(1.8, 1, 1, 8, 7, 0, '#3a8ac8').box(1.4, 1.3, 1.4, 0, 12.4, 0.6, '#ffffff');
  },
  scaffold: (k) => {
    for (let j = 0; j < 3; j++) {
      k.box(5, 0.14, 1.4, 0, 2 + j * 2, 0, '#c89a5a');
      for (const x of [-2.4, 0, 2.4]) k.cyl(0.05, 0.05, 2, x, j * 2, 0.6, '#a8b0b8', 5).cyl(0.05, 0.05, 2, x, j * 2, -0.6, '#a8b0b8', 5);
      k.tube([[-2.4, j * 2, 0.6], [2.4, j * 2 + 2, 0.6]], 0.03, '#a8b0b8', 2);
    }
    k.box(4.6, 5.6, 0.3, 0, 0, -1, '#b8a898');
  },
  /* ---- praia e barco ---- */
  umbrella: (k, c) => {
    const col = c ?? k.pick(['#ff5a5a', '#ffb43a', '#3aa8e0', '#ff7ab8', '#5ac88a']);
    k.cyl(0.05, 0.05, 2.3, 0, 0, 0, '#ffffff', 5, 0.08);
    k.cyl(0.02, 1.5, 0.6, 0, 2, 0.15, col, 10).cyl(0.02, 0.85, 0.36, 0, 2.27, 0.15, '#ffffff', 10);
    k.box(0.65, 0.12, 1.7, 1.3, 0.28, 0.2, '#fff2da').box(0.65, 0.12, 0.8, 1.3, 0.45, -0.85, '#fff2da', 0, -0.7).box(0.8, 0.02, 1.7, -1.2, 0.01, 0.3, k.pick(['#7ad0ff', '#ffd34a', '#ff9ac8']));
  },
  surf: (k) => {
    const cs = ['#ff7a5a', '#3ac0d8', '#ffd34a', '#a87ae0'];
    for (let i = 0; i < 4; i++) k.sph(1.1, (i - 1.5) * 0.7, 1.1, 0, cs[i], 0.26, 1, 0.07, 10).box(0.06, 1.9, 0.02, (i - 1.5) * 0.7, 0.15, 0.08, '#ffffff');
    k.box(3.2, 0.1, 0.1, 0, 0.8, -0.12, '#a87848').box(0.12, 1, 0.12, -1.6, 0, -0.12, '#a87848').box(0.12, 1, 0.12, 1.6, 0, -0.12, '#a87848');
  },
  lifeguard: (k) => {
    for (const [x, z] of [[-1, -0.8], [1, -0.8], [1, 0.8], [-1, 0.8]]) k.cyl(0.08, 0.08, 2, x, 0, z, '#d8b07a', 5);
    k.box(2.6, 0.14, 2.2, 0, 2, 0, '#e8c48a').box(1.9, 1.6, 1.4, 0, 2.1, -0.3, '#ff6a4a').box(2.4, 0.16, 2, 0, 3.7, -0.2, '#ffffff').box(0.8, 0.7, 0.06, 0, 2.8, 0.42, '#7ac8e8').box(0.7, 0.08, 2, 0, 0.9, 1.7, '#d8b07a', 0, 0.75).cyl(0.03, 0.03, 1.4, 0.9, 3.8, 0, '#fff', 4).box(0.7, 0.45, 0.03, 1.25, 4.7, 0, '#ffd34a');
  },
  sandcastle: (k) => {
    const c = '#dcb878';
    k.box(1.6, 0.5, 1.2, 0, 0, 0, c);
    for (const [x, z] of [[-0.8, -0.6], [0.8, -0.6], [0.8, 0.6], [-0.8, 0.6]]) k.cyl(0.24, 0.28, 0.9, x, 0, z, c, 8).cone(0.28, 0.35, x, 0.9, z, '#e8c88c', 8);
    k.cyl(0.32, 0.36, 1.2, 0, 0, 0, c, 8).cone(0.38, 0.45, 0, 1.2, 0, '#e8c88c', 8).cyl(0.015, 0.015, 0.4, 0, 1.6, 0, '#fff', 4).box(0.25, 0.15, 0.02, 0.13, 1.82, 0, '#ff5a5a');
  },
  boat: (k, c = '#ffffff') => {
    k.sph(3, 0, 0.4, 0, c, 1, 0.34, 0.36, 12).box(5.2, 0.12, 1.7, 0, 0.9, 0, '#c89a62').cyl(0.08, 0.1, 6, 0.3, 0.9, 0, '#a87848', 6);
    k.box(0.05, 4.6, 2.2, 0.35, 1.7, 0.1, '#fff6e4', Math.PI / 2 + 0.2).box(0.9, 0.5, 0.04, 0.75, 6.4, 0, '#ff5a4a');
  },
  pier: (k) => {
    k.box(5, 0.2, 9, 0, 0.3, -4, '#b88a58');
    for (let i = 0; i < 4; i++) for (const x of [-2.3, 2.3]) k.cyl(0.14, 0.14, 1.6, x, -0.5, 0.2 - i * 2.8, '#7a5636', 6);
    for (const x of [-2.3, 2.3]) k.box(0.08, 0.08, 9, x, 1.05, -4, '#d8b07a');
  },
  ship: (k) => {
    k.box(26, 5, 4, 0, 0, 0, '#2c4a78').box(26, 0.8, 4.05, 0, 0, 0, '#c8483e').box(17, 2.4, 3, -1, 5, 0, '#ffffff').box(11, 2.2, 2.6, -1, 7.4, 0, '#ffffff').cyl(0.9, 0.9, 2.6, -3, 9.6, 0, '#e8683e', 10).cyl(0.9, 0.9, 2.6, 1.5, 9.6, 0, '#e8683e', 10);
    k.lit(true);
    for (let i = 0; i < 12; i++) k.box(0.7, 0.7, 0.06, -8.4 + i * 1.35, 5.8, 1.53, '#ffe8a8');
    for (let i = 0; i < 14; i++) k.sph(0.28, -11 + i * 1.7, 3.4, 2.02, '#9fd8f0', 1, 1, 0.3, 7);
    k.lit(false);
  },
  coral: (k) => {
    for (let i = 0; i < 6; i++) {
      const c = k.pick(['#ff7a8a', '#ffb05a', '#c87ae0', '#ff5ab0', '#5ad8b8']);
      const x = (k.rnd() - 0.5) * 2;
      const z = (k.rnd() - 0.5) * 1.4;
      const h = 0.8 + k.rnd() * 1.4;
      k.tube([[x, 0, z], [x + (k.rnd() - 0.5) * 0.5, h * 0.6, z], [x + (k.rnd() - 0.5) * 1.2, h, z + 0.2]], 0.13, c, 5).tube([[x, h * 0.4, z], [x + 0.5, h * 0.7, z + 0.1], [x + 0.6, h * 1.1, z]], 0.1, c, 5).sph(0.18, x + 0.6, h * 1.1, z, c, 1, 1, 1, 6);
    }
  },
  kelp: (k) => {
    for (let i = 0; i < 5; i++) {
      const x = (k.rnd() - 0.5) * 1.6;
      const h = 3 + k.rnd() * 4;
      k.tube([[x, 0, 0], [x + 0.4, h * 0.33, 0], [x - 0.3, h * 0.66, 0.1], [x + 0.3, h, 0]], 0.13, i % 2 ? '#2f9a5a' : '#48b06a', 8);
    }
  },
  fishes: (k) => {
    const c = k.pick(['#ffb43a', '#ff6a8a', '#7ad8ff', '#ffe05a']);
    for (let i = 0; i < 6; i++) {
      const x = (k.rnd() - 0.5) * 5;
      const y = 3 + k.rnd() * 5;
      const z = (k.rnd() - 0.5) * 3;
      k.sph(0.36, x, y, z, c, 1.4, 0.8, 0.4, 8).cyl(0.3, 0.02, 0.4, x - 0.72, y, z, c, 3, 0, Math.PI / 2);
    }
  },
  /* ---- parque e festa ---- */
  ferris: (k) => {
    k.tor(5.2, 0.16, 0, 6.4, 0, '#ff6a9a', 0, 28).tor(4.6, 0.1, 0, 6.4, 0, '#ffd34a', 0, 28).tube([[-2.6, 0, 0.6], [0, 6.4, 0.3], [2.6, 0, 0.6]], 0.2, '#ffffff', 6);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      k.box(0.08, 5, 0.08, Math.cos(a) * 0, 6.4, 0, '#ffffff', 0, 0, a);
      k.box(1.1, 0.9, 0.9, Math.cos(a) * 5.2, 5.4 + Math.sin(a) * 5.2, 0, ['#5ac8f0', '#ff8a4a', '#8ae06a', '#c88af0', '#ffd34a'][i % 5]);
      k.lit(true).sph(0.14, Math.cos(a) * 4.9, 6.4 + Math.sin(a) * 4.9, 0.25, '#fff4b0', 1, 1, 1, 5).lit(false);
    }
  },
  coaster: (k) => {
    const p: [number, number, number][] = [[-9, 1, 0], [-6, 7, 0], [-3, 2, -0.6], [-1, 1.4, -0.6], [1.5, 5, 0], [0, 7.4, 0.4], [-1.5, 5, 0.8], [1, 1.6, 0.8], [5, 5, 0], [9, 2, 0]];
    k.tube(p, 0.13, '#ff5a4a', 60).tube(p.map(([x, y, z]) => [x, y - 0.4, z] as [number, number, number]), 0.08, '#ffffff', 60);
    for (const [x, y] of [[-6, 6.5], [-3, 1.8], [5, 4.6], [8, 2.2]]) k.cyl(0.08, 0.1, y, x, 0, 0, '#d8dce8', 5);
    k.box(1, 0.6, 0.8, -5.3, 6.5, 0, '#3a8ae0').box(1, 0.6, 0.8, -4.4, 5.1, 0, '#ffd34a');
  },
  tent: (k, c = '#e8483e') => {
    for (let i = 0; i < 2; i++) k.cyl(0.05, 4.6 - i * 0.02, 3.8, 0, 2.5, 0, i ? '#ffffff' : c, 12);
    k.cyl(4.5, 4.5, 2.5, 0, 0, 0, c, 12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      k.box(1.1, 2.5, 0.12, Math.sin(a) * 4.36, 0, Math.cos(a) * 4.36, '#ffffff', a);
    }
    k.cyl(0.06, 0.06, 1.4, 0, 6.2, 0, '#fff', 4).box(1, 0.55, 0.04, 0.5, 7, 0, '#ffd34a');
  },
  balloonair: (k) => {
    const c = k.pick(['#ff6a5a', '#5aa8f0', '#ffc83a', '#a87ae8', '#5ac88a']);
    const y = 9 + k.rnd() * 9;
    k.sph(2.2, 0, y, 0, c, 1, 1.12, 1, 12).sph(2.22, 0, y, 0, '#ffffff', 1, 0.3, 1, 12).cyl(0.5, 0.42, 0.7, 0, y - 3.8, 0, '#a87848', 8);
    for (const a of [0.8, 2.4, 3.9, 5.5]) k.tube([[Math.cos(a) * 0.45, y - 3.1, Math.sin(a) * 0.45], [Math.cos(a) * 1.4, y - 1.7, Math.sin(a) * 1.4]], 0.02, '#fff', 2);
  },
  balloons: (k) => {
    for (let i = 0; i < 6; i++) {
      const x = (k.rnd() - 0.5) * 1.2;
      const y = 2.2 + k.rnd() * 1.2;
      const z = (k.rnd() - 0.5) * 0.8;
      k.sph(0.3, x, y, z, k.pick(['#ff5a7a', '#ffd34a', '#5ac8f0', '#a87af0', '#7ae08a']), 1, 1.2, 1, 8).tube([[x, y - 0.35, z], [0, 0.1, 0]], 0.01, '#ffffff', 2);
    }
    k.box(0.3, 0.2, 0.3, 0, 0, 0, '#8a6ad0');
  },
  stage: (k) => {
    k.box(10, 1, 4, 0, 0, -1, '#3a2a58').box(10, 5.4, 0.3, 0, 1, -2.8, '#2a1e44');
    for (const x of [-4.9, 4.9]) k.box(0.4, 6.4, 0.4, x, 0, 0.8, '#8a92a8').box(1.4, 3.2, 1, x, 1, 0.2, '#1c1a28');
    k.box(10.4, 0.4, 0.4, 0, 6.3, 0.8, '#8a92a8').lit(true).box(6.4, 3, 0.1, 0, 2, -2.6, '#7a5af0').box(2, 3, 0.12, -2.2, 2, -2.58, '#ff5ac8').box(2, 3, 0.12, 2.2, 2, -2.58, '#3ad8f0');
    for (let i = 0; i < 6; i++) k.cyl(0.22, 0.14, 0.4, -4 + i * 1.6, 5.9, 0.9, ['#ff5a8a', '#ffe05a', '#5af0c8'][i % 3], 7, 0.5);
    k.lit(false);
  },
  arcade: (k) => {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 1.25;
      const c = ['#ff4a8a', '#3a8af0', '#ffb42a', '#6ae06a'][i];
      k.box(1, 2, 0.9, x, 0, 0, '#2a2440').box(1.02, 0.4, 0.95, x, 2, 0, c).lit(true).box(0.75, 0.6, 0.06, x, 1.2, 0.46, k.pick(['#5af0ff', '#ff8af0', '#a8ff8a'])).lit(false).box(0.9, 0.1, 0.4, x, 0.95, 0.55, c);
    }
  },
  neon: (k) => {
    const c = k.pick(['#ff3ab0', '#3af0ff', '#b05aff', '#ffe03a']);
    k.box(0.2, 5, 0.2, 0, 0, 0, '#2a2440').lit(true).tor(1.1, 0.1, 0, 5.8, 0, c, 0, 20).box(1.1, 0.16, 0.1, 0, 5.7, 0, c, 0, 0, 0.6).box(0.12, 4.6, 0.06, 0, 0.2, 0.12, c).lit(false);
  },
  /* ---- doce, brinquedo, escola ---- */
  lollipop: (k) => {
    const h = 2.4 + k.rnd() * 2;
    const c = k.pick(['#ff6aa8', '#7ad8f0', '#ffb43a', '#a88af0', '#8ae08a']);
    k.cyl(0.1, 0.1, h, 0, 0, 0, '#ffffff', 7).cyl(1.05, 1.05, 0.28, 0, h + 0.8, -0.14, c, 20, Math.PI / 2).tor(0.66, 0.1, 0, h + 0.8, 0.16, '#ffffff', 0, 18).tor(0.26, 0.09, 0, h + 0.8, 0.16, '#ffffff', 0, 12);
  },
  cane: (k) => {
    const N = 9;
    const p: [number, number, number][] = [[0, 0, 0], [0, 1.5, 0], [0, 3, 0], [0.35, 3.7, 0], [1, 3.8, 0], [1.4, 3.2, 0]];
    k.tube(p, 0.24, '#ffffff', 16);
    for (let i = 0; i < N - 2; i++) k.tor(0.245, 0.05, 0, 0.3 + i * 0.4, 0, '#f0404a', Math.PI / 2 + 0.4, 10);
  },
  cupcake: (k) => {
    const c = k.pick(['#ffb0d8', '#b0e8ff', '#fff0a8', '#c8b0ff']);
    k.cyl(1.5, 1.1, 1.4, 0, 0, 0, '#c87a4a', 14).sph(1.6, 0, 1.5, 0, c, 1, 0.5, 1, 12).sph(1.2, 0, 2.1, 0, c, 1, 0.55, 1, 12).sph(0.75, 0, 2.7, 0, c, 1, 0.7, 1, 10).sph(0.32, 0, 3.3, 0, '#f0304a', 1, 1, 1, 8);
    for (let i = 0; i < 10; i++) k.box(0.07, 0.22, 0.07, Math.cos(i * 2.4) * (0.7 + (i % 3) * 0.25), 2 + (i % 3) * 0.2, Math.sin(i * 2.4) * (0.7 + (i % 3) * 0.25), k.pick(['#ff5a7a', '#5ac8f0', '#ffd34a']), i, 0.8);
  },
  donut: (k) => {
    k.tor(1.5, 0.62, 0, 2, 0, '#d8985a', 0, 22).tor(1.5, 0.6, 0, 2.02, 0.12, k.pick(['#ff8ac0', '#8a5038', '#8ad8f0']), 0, 22);
    for (let i = 0; i < 14; i++) k.box(0.08, 0.24, 0.08, Math.cos(i * 0.9) * 1.5, 1.9 + Math.sin(i * 0.9) * 1.5, 0.7, k.pick(['#ffffff', '#ffd34a', '#7ae08a']), 0, 0, i);
  },
  icecream: (k) => {
    k.cyl(0.95, 0.08, 2.6, 0, 0.4, 0, '#e0a860', 12).sph(1.05, 0, 3.1, 0, '#ffb8d0', 1, 0.9, 1, 12).sph(0.9, 0.2, 4.1, 0, '#fff4d0', 1, 0.9, 1, 12).sph(0.72, 0, 4.95, 0, '#9a6a4a', 1, 0.9, 1, 10).cyl(0.5, 0.8, 0.5, 0, 0, 0, '#ffffff', 10);
  },
  gingerhouse: (k) => {
    k.box(4.4, 2.9, 3.4, 0, 0, 0, '#b8743c').roof(5, 2, 4.3, 0, 2.9, 0, '#fff4f8').box(1, 1.8, 0.12, 0, 0, 1.72, '#ff7ab0');
    for (let i = 0; i < 7; i++) k.sph(0.2, -2.3 + i * 0.77, 2.95, 1.95, ['#ff5a6a', '#5ad8a8', '#ffd34a'][i % 3], 1, 1, 1, 7);
    k.lit(true).box(0.8, 0.8, 0.06, -1.4, 1.1, 1.72, '#fff0a0').box(0.8, 0.8, 0.06, 1.4, 1.1, 1.72, '#fff0a0').lit(false);
  },
  blocks: (k) => {
    const cs = ['#f0504a', '#3a8ae8', '#ffc83a', '#5ac05a', '#b06ae0'];
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 4 - j; i++) {
        const x = (i - (3 - j) / 2) * 1.5;
        k.box(1.4, 1.1, 1.4, x, j * 1.1, 0, k.pick(cs), (k.rnd() - 0.5) * 0.2);
        if (j === 3 - i || k.rnd() < 0.2) for (const a of [-0.35, 0.35]) k.cyl(0.22, 0.22, 0.16, x + a, j * 1.1 + 1.1, 0, k.pick(cs), 8);
      }
  },
  toytrain: (k) => {
    k.box(2.2, 1, 1.4, 0, 0.6, 0, '#e8483e').cyl(0.65, 0.65, 1.7, 0.9, 1.5, 0, '#3a8ae8', 12, 0, -Math.PI / 2).box(1.3, 1.7, 1.4, -1, 1, 0, '#ffc83a').box(1.6, 0.18, 1.7, -1, 2.7, 0, '#5ac05a').cyl(0.26, 0.16, 0.7, 2, 2.1, 0, '#2c2c3c', 8);
    for (const x of [-1.2, 0.2, 1.6]) k.cyl(0.45, 0.45, 0.2, x, 0.45, 0.72, '#2c2c3c', 12, Math.PI / 2);
    for (let i = 1; i < 3; i++) k.box(2.4, 1.2, 1.4, -1 - i * 2.8, 0.7, 0, ['#5ac05a', '#b06ae0'][i - 1]).cyl(0.4, 0.4, 0.2, -1.7 - i * 2.8, 0.42, 0.72, '#2c2c3c', 12, Math.PI / 2).cyl(0.4, 0.4, 0.2, -0.3 - i * 2.8, 0.42, 0.72, '#2c2c3c', 12, Math.PI / 2);
  },
  teddy: (k, c = '#b87a48') => {
    k.sph(1.3, 0, 1.2, 0, c, 1, 1.05, 0.9, 12).sph(0.95, 0, 2.8, 0, c, 1, 0.95, 0.95, 12).sph(0.34, -0.72, 3.5, 0, c, 1, 1, 0.6, 8).sph(0.34, 0.72, 3.5, 0, c, 1, 1, 0.6, 8).sph(0.42, 0, 2.6, 0.75, '#f0d0a0', 1.1, 0.8, 0.8, 8).sph(0.12, 0, 2.75, 1.08, '#3a2018').sph(0.1, -0.35, 3.02, 0.82, '#22160f').sph(0.1, 0.35, 3.02, 0.82, '#22160f').sph(0.5, -1.2, 1.6, 0.4, c, 0.8, 1.3, 0.8, 8).sph(0.5, 1.2, 1.6, 0.4, c, 0.8, 1.3, 0.8, 8).sph(0.55, -0.75, 0.4, 0.9, c, 0.9, 0.9, 1.2, 8).sph(0.55, 0.75, 0.4, 0.9, c, 0.9, 0.9, 1.2, 8);
  },
  books: (k) => {
    let y = 0;
    for (let i = 0; i < 6; i++) {
      const h = 0.5 + k.rnd() * 0.4;
      const c = k.pick(['#c8483e', '#3a6ac0', '#48a068', '#e0a83a', '#7a4ab0']);
      const r = (k.rnd() - 0.5) * 0.5;
      k.box(3.4, h, 2.4, 0, y, 0, c, r).box(3.2, h * 0.7, 2.36, 0.12, y + h * 0.15, 0.06, '#fff6e0', r);
      y += h;
    }
  },
  shelf: (k) => {
    k.box(6, 6.4, 0.9, 0, 0, -0.2, '#7a4a2c');
    for (let j = 0; j < 4; j++) {
      k.box(5.6, 1.25, 0.2, 0, 0.3 + j * 1.52, 0.2, '#4a2a18');
      let x = -2.7;
      while (x < 2.5) {
        const w = 0.16 + k.rnd() * 0.2;
        k.box(w, 0.8 + k.rnd() * 0.4, 0.5, x + w / 2, 0.32 + j * 1.52, 0.35, k.pick(['#c8483e', '#3a6ac0', '#48a068', '#e0a83a', '#7a4ab0', '#e8e0cc']));
        x += w + 0.02;
      }
    }
  },
  pencil: (k) => {
    const c = k.pick(['#ffc83a', '#5ac05a', '#f0504a', '#3a8ae8']);
    k.cyl(0.45, 0.45, 5, 0, 0.8, 0, c, 6).cyl(0.02, 0.45, 1.1, 0, 5.8, 0, '#f0d0a0', 6).cone(0.13, 0.32, 0, 6.58, 0, '#3a3a46', 6).cyl(0.47, 0.47, 0.3, 0, 0.5, 0, '#c8c8d0', 8).cyl(0.44, 0.44, 0.5, 0, 0, 0, '#ff8aa8', 8);
  },
  lockers: (k) => {
    const c = k.pick(['#3a7ac0', '#e07a3a', '#48a088']);
    for (let i = 0; i < 6; i++) {
      const x = -2.5 + i;
      k.box(0.96, 2.2, 0.6, x, 0, 0, c).box(0.8, 2, 0.04, x, 0.1, 0.31, i % 2 ? '#ffffff' : c).box(0.08, 0.2, 0.06, x + 0.28, 1, 0.34, '#ffd34a');
      for (let j = 0; j < 3; j++) k.box(0.5, 0.05, 0.05, x, 1.6 + j * 0.13, 0.33, '#2a3a50');
    }
  },
  hoop: (k) => k.box(0.24, 3.6, 0.24, 0, 0, -0.9, '#6a7280').box(0.2, 0.2, 1, 0, 3.3, -0.5, '#6a7280').box(1.9, 1.2, 0.08, 0, 2.9, 0, '#ffffff').box(0.6, 0.45, 0.03, 0, 3.05, 0.06, '#e8483e').tor(0.28, 0.035, 0, 3, 0.38, '#ff6a2a', Math.PI / 2, 14),
  wallbars: (k) => {
    for (let i = 0; i < 9; i++) k.box(2.4, 0.08, 0.08, 0, 0.3 + i * 0.3, 0.1, '#d8a868');
    for (const x of [-1.2, 0, 1.2]) k.box(0.1, 3, 0.16, x, 0, 0, '#b8864a');
  },
  mats: (k) => k.box(2.6, 0.3, 1.5, 0, 0, 0, '#3a7ac8').box(2.6, 0.3, 1.5, 0.06, 0.31, 0, '#e8483e').box(2.6, 0.3, 1.5, -0.05, 0.62, 0, '#3a7ac8').sph(0.4, 2, 0.4, 0.2, '#ff8a3a', 1, 1, 1, 9).sph(0.32, 2.7, 0.32, 0.4, '#ffffff', 1, 1, 1, 9),
  /* ---- espaço e ciência ---- */
  rocket: (k) => {
    k.cyl(0.95, 1.2, 5.6, 0, 1.2, 0, '#f4f6fa', 14);
    k.cyl(0.05, 0.95, 2.2, 0, 6.8, 0, '#f0504a', 14).cyl(0.7, 1, 0.8, 0, 0.5, 0, '#5a6274', 12).tor(1.02, 0.09, 0, 4.4, 0, '#f0504a', Math.PI / 2, 16);
    k.sph(0.42, 0, 5.4, 0.86, '#ffd34a', 1, 1, 0.4, 10).lit(true).sph(0.32, 0, 5.4, 0.94, '#7ad8ff', 1, 1, 0.4, 10).lit(false);
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + 0.785;
      k.box(0.16, 2.2, 1.3, Math.sin(a) * 1.5, 0.2, Math.cos(a) * 1.5, '#f0504a', a);
    }
  },
  planet: (k, c) => {
    const col = c ?? k.pick(['#ff9a5a', '#7a9af0', '#c87ae0', '#5ad0b0']);
    const R = 4 + k.rnd() * 5;
    const y = 16 + k.rnd() * 14;
    k.sph(R, 0, y, 0, col, 1, 1, 1, 18).sph(R * 1.005, 0, y, 0, '#ffffff', 1, 0.16, 1, 18).tor(R * 1.7, R * 0.09, 0, y, 0, '#ffe0b0', 1.25, 34).tor(R * 1.45, R * 0.05, 0, y, 0, '#ffffff', 1.25, 34);
  },
  dish: (k) => {
    k.cyl(0.3, 0.5, 2.6, 0, 0, 0, '#aab4c4', 8).box(0.6, 0.6, 0.6, 0, 2.6, 0, '#8a94a4').cyl(2, 0.4, 0.7, 0, 2.9, 0.3, '#f0f4fa', 16, 0.9).cyl(0.04, 0.04, 1.4, 0, 3.4, 0.7, '#8a94a4', 4, 0.9).sph(0.16, 0, 4.25, 1.8, '#ff5a4a', 1, 1, 1, 6);
  },
  crater: (k) => k.tor(2.4, 0.6, 0, 0, 0, '#a8a8b8', Math.PI / 2, 18).sph(2.3, 0, -0.1, 0, '#82828f', 1, 0.08, 1, 12),
  rover: (k) => {
    k.box(2.6, 0.7, 1.6, 0, 0.7, 0, '#f4f6fa').box(1.1, 0.8, 1.2, 0.4, 1.4, 0, '#ffb42a').cyl(0.04, 0.04, 1.5, -0.9, 1.4, 0, '#aab', 4).box(1.6, 0.06, 1, -0.9, 2.9, 0, '#2a4a8a', 0, 0, 0.3);
    for (const x of [-1, 0, 1]) for (const z of [-0.95, 0.95]) k.cyl(0.42, 0.42, 0.3, x, 0.42, z - 0.15, '#3a3e4a', 10, Math.PI / 2);
  },
  gears: (k) => {
    const c = k.pick(['#c89a4a', '#a87848', '#8a8a96']);
    const R = 1.6 + k.rnd() * 1.6;
    const y = R + k.rnd() * 3;
    k.cyl(R, R, 0.4, 0, y, 0, c, 20, Math.PI / 2).cyl(R * 0.3, R * 0.3, 0.6, 0, y, 0, '#5a4a40', 10, Math.PI / 2);
    for (let i = 0; i < 12; i++) k.box(R * 0.24, R * 0.3, 0.4, Math.cos((i / 12) * TAU) * R * 1.08, y + Math.sin((i / 12) * TAU) * R * 1.08 - R * 0.15, 0.2, c, 0, 0, (i / 12) * TAU);
  },
  pipes: (k) => {
    const c = k.pick(['#48a868', '#c87a3a', '#7a8aa0']);
    k.tube([[-3, 0, 0], [-3, 3, 0], [-2.4, 3.6, 0], [2, 3.6, 0], [2.6, 3, 0], [2.6, 0, 0]], 0.34, c, 24).tor(0.42, 0.09, -3, 1.4, 0, '#ffd34a', Math.PI / 2, 10).tor(0.42, 0.09, 2.6, 1.4, 0, '#ffd34a', Math.PI / 2, 10).tor(0.4, 0.07, 0, 3.6, 0.42, '#e8483e', 0, 12);
  },
  robot: (k) => {
    k.box(2, 2.2, 1.5, 0, 1.5, 0, '#7ab8d8').box(1.6, 1.2, 1.2, 0, 3.8, 0, '#a8d8ec').cyl(0.05, 0.05, 0.6, 0, 5, 0, '#667', 4).sph(0.16, 0, 5.7, 0, '#ff5a4a').box(0.5, 1.5, 0.5, -1.4, 1.8, 0, '#5a98b8').box(0.5, 1.5, 0.5, 1.4, 1.8, 0, '#5a98b8').box(0.6, 1.5, 0.8, -0.55, 0, 0, '#5a98b8').box(0.6, 1.5, 0.8, 0.55, 0, 0, '#5a98b8');
    k.lit(true).sph(0.22, -0.36, 4.5, 0.6, '#fff48a').sph(0.22, 0.36, 4.5, 0.6, '#fff48a').box(0.9, 0.5, 0.06, 0, 2.5, 0.76, '#5affc8').lit(false);
  },
  /* ---- museu, fóssil, transporte ---- */
  dino: (k) => {
    const c = '#f2e8d0';
    k.tube([[-5, 1.6, 0], [-2.4, 3, 0], [0, 3.5, 0], [2, 3.8, 0], [3.4, 5.4, 0], [4.6, 5.8, 0]], 0.2, c, 24);
    for (let i = 0; i < 7; i++) k.tor(0.95 - Math.abs(i - 3) * 0.09, 0.08, -1.5 + i * 0.5, 2.7, 0, c, 0, 12, Math.PI * 1.3, Math.PI / 2);
    for (const [x, z] of [[-1.4, 0.7], [-1.4, -0.7], [1.6, 0.6], [1.6, -0.6]]) k.tube([[x, 3, z * 0.5], [x + 0.4, 1.6, z], [x - 0.1, 0.1, z]], 0.16, c, 6);
    k.box(1.8, 0.7, 0.8, 5.2, 5.6, 0, c).box(1.6, 0.25, 0.7, 5.2, 5.1, 0, c, 0, 0, -0.18).sph(0.16, 4.9, 6.05, 0.42, '#3a2a20').box(11, 0.4, 3, 0, 0, 0, '#6a5a4c');
  },
  statue: (k) => {
    k.box(2, 1.4, 2, 0, 0, 0, '#c8c0b0').sph(0.9, 0, 3.2, 0, '#e8e2d4', 1, 1, 1, 12).cyl(0.55, 0.7, 1.1, 0, 1.4, 0, '#e8e2d4', 10).sph(0.34, 0.95, 4.6, 0, '#ffd34a', 1, 1, 1, 10).tube([[0.5, 2.4, 0], [1, 3.2, 0], [0.95, 4.3, 0]], 0.16, '#e8e2d4', 8).tube([[-0.5, 2.4, 0], [-1, 1.9, 0.2], [-0.8, 1.5, 0.4]], 0.16, '#e8e2d4', 8);
  },
  paintings: (k) => {
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 3;
      k.box(2.4, 1.9, 0.12, x, 2, 0, '#d8a83a').lit(true).box(2, 1.5, 0.06, x, 2.2, 0.07, k.pick(['#5a98d8', '#e89a5a', '#8ac07a', '#d87aa0'])).box(1, 0.6, 0.07, x - 0.3, 2.3, 0.08, k.pick(['#ffe08a', '#ffffff', '#3a5a8a'])).lit(false);
    }
  },
  train: (k) => {
    for (let i = -1; i <= 1; i++) {
      k.box(9.4, 2.9, 2.6, i * 9.8, 0.5, 0, '#d8dce4').box(9.45, 0.5, 2.64, i * 9.8, 1, 0, '#e8683e').box(9, 0.5, 2.2, i * 9.8, 0, 0, '#3a4050');
      k.lit(true);
      for (let j = 0; j < 5; j++) k.box(1.2, 0.9, 0.06, i * 9.8 - 3.6 + j * 1.8, 1.9, 1.33, '#ffeab0');
      k.lit(false);
    }
  },
  tracks: (k) => {
    k.box(60, 0.12, 0.14, 0, 0.12, -0.7, '#aab0ba').box(60, 0.12, 0.14, 0, 0.12, 0.7, '#aab0ba');
    for (let i = 0; i < 40; i++) k.box(0.34, 0.1, 2.3, -29 + i * 1.5, 0.02, 0, '#6a4a34');
  },
  plane: (k) => {
    k.sph(1.4, 0, 2.6, 0, '#ffffff', 5, 1, 1, 16).box(2.4, 0.2, 14, 0.3, 2, 0, '#d8e0ea').box(1.6, 3, 0.2, -6, 3, 0, '#e8483e', 0, 0, 0.25).box(1.4, 0.15, 5, -6, 3, 0, '#d8e0ea').cyl(0.6, 0.6, 1.8, 1.4, 1.2, 3, '#8a98ac', 10, 0, Math.PI / 2).cyl(0.12, 0.12, 1.4, 4, 0, 0, '#5a6270', 5).cyl(0.12, 0.12, 1.4, -1, 0, 1.2, '#5a6270', 5);
    k.lit(true);
    for (let i = 0; i < 9; i++) k.sph(0.18, -3.6 + i * 0.9, 2.95, 1.32, '#8ad0f0', 1, 1, 0.4, 6);
    k.lit(false);
  },
  car: (k) => {
    const c = k.pick(['#e8483e', '#3a8ae0', '#ffc83a', '#48b078', '#f4f4f8']);
    k.box(3.6, 0.7, 1.7, 0, 0.4, 0, c).box(2, 0.65, 1.5, -0.1, 1.1, 0, '#3a4a66').box(2, 0.1, 1.55, -0.1, 1.72, 0, c);
    for (const x of [-1.15, 1.15]) for (const z of [-0.95, 0.75]) k.cyl(0.36, 0.36, 0.2, x, 0.36, z, '#22242c', 10, Math.PI / 2);
    k.lit(true).box(0.06, 0.2, 0.35, 1.81, 0.75, 0.5, '#fff6c0').box(0.06, 0.2, 0.35, 1.81, 0.75, -0.5, '#fff6c0').lit(false);
  },
  bus: (k) => {
    k.box(7.6, 2.4, 2.2, 0, 0.5, 0, '#ffb42a').box(7.62, 0.22, 2.24, 0, 1.3, 0, '#2a2a34');
    for (const x of [-2.5, 2.5]) k.cyl(0.5, 0.5, 0.24, x, 0.5, 1, '#22242c', 12, Math.PI / 2);
    k.lit(true);
    for (let j = 0; j < 6; j++) k.box(0.9, 0.75, 0.06, -3 + j * 1.15, 1.75, 1.13, '#bfe8ff');
    k.lit(false);
  },
  /* ---- rua ---- */
  lamp: (k, c = '#fff0b8') => k.cyl(0.07, 0.11, 4.6, 0, 0, 0, '#4a5064', 6).tube([[0, 4.5, 0], [0, 5, 0.2], [0, 4.95, 1]], 0.06, '#4a5064', 6).lit(true).sph(0.26, 0, 4.8, 1.05, c, 1.3, 0.6, 1, 8).lit(false),
  flood: (k) => {
    k.cyl(0.16, 0.26, 9, 0, 0, 0, '#8a92a4', 7).box(3, 1.7, 0.3, 0, 8.8, 0.1, '#5a6274', 0, 0.35).lit(true);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) k.sph(0.27, -1.1 + i * 0.73, 9.25 + j * 0.72, 0.5 + j * 0.24, '#fffbe0', 1, 1, 0.5, 7);
    k.lit(false);
  },
  fence: (k) => {
    for (let i = 0; i <= 5; i++) k.cyl(0.05, 0.05, 3.6, -5 + i * 2, 0, 0, '#8a98a8', 5);
    for (let j = 0; j < 7; j++) k.box(10, 0.025, 0.025, 0, 0.3 + j * 0.54, 0, '#a8b4c0');
    for (let i = 0; i < 20; i++) k.box(0.022, 3.4, 0.022, -4.75 + i * 0.5, 0.1, 0, '#a8b4c0');
  },
  picket: (k, c = '#ffffff') => {
    for (let i = 0; i < 14; i++) k.box(0.3, 1.1, 0.08, -4.55 + i * 0.7, 0, 0, c).cone(0.21, 0.22, -4.55 + i * 0.7, 1.1, 0, c, 4);
    k.box(10, 0.12, 0.06, 0, 0.35, -0.06, c).box(10, 0.12, 0.06, 0, 0.8, -0.06, c);
  },
  graffiti: (k) => {
    k.box(9, 3.4, 0.4, 0, 0, 0, '#b0a89c');
    for (let i = 0; i < 10; i++) k.sph(0.4 + k.rnd() * 0.5, -3.8 + k.rnd() * 7.6, 0.7 + k.rnd() * 2, 0.2, k.pick(['#ff5a8a', '#3ac8f0', '#ffd34a', '#8ae05a', '#b06af0', '#ff8a3a']), 1.3, 0.8, 0.06, 10);
    k.tube([[-3.5, 0.8, 0.26], [-2.4, 2.4, 0.26], [-1, 1, 0.26], [0.4, 2.5, 0.26], [2, 1, 0.26], [3.6, 2.4, 0.26]], 0.13, '#ffffff', 20);
  },
  stall: (k) => {
    const c = k.pick(['#e8483e', '#3a9ad0', '#48a868', '#f0a83a']);
    k.box(3, 1, 1.4, 0, 0, 0, '#b8865a');
    for (const x of [-1.4, 1.4]) k.cyl(0.05, 0.05, 2.6, x, 0, 0.6, '#8a6040', 5).cyl(0.05, 0.05, 2.8, x, 0, -0.6, '#8a6040', 5);
    for (let i = 0; i < 6; i++) k.box(0.55, 0.08, 1.9, -1.38 + i * 0.55, 2.65, 0, i % 2 ? '#ffffff' : c, 0, 0.12);
    for (let i = 0; i < 9; i++) k.sph(0.17, -1.2 + (i % 5) * 0.6, 1.12, 0.35 - Math.floor(i / 5) * 0.4, k.pick(['#ff7a3a', '#e8303a', '#8ac840', '#ffd34a', '#a85ac0']), 1, 1, 1, 6);
  },
  bench: (k) => k.box(2.4, 0.12, 0.6, 0, 0.5, 0, '#b8804a').box(2.4, 0.5, 0.1, 0, 0.75, -0.28, '#b8804a', 0, -0.15).box(0.12, 0.5, 0.5, -1, 0, 0, '#5a6070').box(0.12, 0.5, 0.5, 1, 0, 0, '#5a6070'),
  flags: (k, c) => {
    k.cyl(0.05, 0.07, 4.4, 0, 0, 0, '#e8ecf4', 5).box(1.6, 1, 0.05, 0.85, 3.2, 0, c ?? k.pick(['#ff5a5a', '#3a9af0', '#ffd34a', '#5ac87a', '#c87af0'])).box(1.6, 0.3, 0.06, 0.85, 3.55, 0, '#ffffff');
  },
  bunting: (k) => {
    k.cyl(0.06, 0.08, 4, -5, 0, 0, '#c8a878', 5).cyl(0.06, 0.08, 4, 5, 0, 0, '#c8a878', 5).tube([[-5, 3.9, 0], [0, 3.1, 0], [5, 3.9, 0]], 0.02, '#fff', 10);
    for (let i = 0; i < 13; i++) {
      const x = -4.6 + i * 0.77;
      k.cyl(0.26, 0.01, 0.45, x, 3.1 + (x * x) / 31 - 0.46, 0, ['#ff5a5a', '#ffd34a', '#3a9af0', '#5ac87a', '#ff8ad0'][i % 5], 3);
    }
  },
  bonfire: (k) => {
    for (let i = 0; i < 6; i++) k.cyl(0.09, 0.09, 1.7, Math.cos(i * 1.05) * 0.35, 0.05, Math.sin(i * 1.05) * 0.35, '#7a4a2c', 5, Math.sin(i * 1.05) * -0.55, Math.cos(i * 1.05) * 0.55);
    k.lit(true).cone(0.6, 1.8, 0, 0.3, 0, '#ff7a20', 7).cone(0.36, 1.2, 0.1, 0.3, 0.12, '#ffd34a', 6).lit(false);
    for (let i = 0; i < 8; i++) k.rock(0.2, Math.cos(i * 0.785) * 1, 0.05, Math.sin(i * 0.785) * 1, '#8a8478');
  },
  cloud: (k, c = '#ffffff') => k.sph(1.8, 0, 0, 0, c, 1.4, 0.7, 1, 9).sph(1.3, 1.9, -0.1, 0.2, c, 1.2, 0.7, 1, 8).sph(1.2, -1.9, -0.15, 0.1, c, 1.2, 0.7, 1, 8).sph(1.1, 0.5, 0.8, 0, c, 1.2, 0.7, 1, 8),
  rainbow: (k) => {
    k.lit(true);
    ['#ff5a5a', '#ffa83a', '#ffe45a', '#6ae07a', '#5ab0ff', '#a87af0'].forEach((c, i) => k.tor(17 - i * 0.75, 0.38, 0, -2, 0, c, 0, 40, Math.PI));
    k.lit(false);
  },
  cavewall: (k, c = '#6a6078') => {
    for (let i = 0; i < 4; i++) k.rock(2.6 + k.rnd() * 1.4, -4.5 + i * 3, 1.4 + k.rnd(), (k.rnd() - 0.5) * 1.6, c, 1.5);
  },
  pillar: (k, c = '#e8dcc4') => k.box(1.6, 0.4, 1.6, 0, 0, 0, c).cyl(0.5, 0.58, 6, 0, 0.4, 0, c, 12).box(1.5, 0.5, 1.5, 0, 6.4, 0, c),
  fountain: (k) => {
    k.cyl(2.2, 2.3, 0.6, 0, 0, 0, '#d8d0c0', 18).cyl(0.3, 0.4, 1.8, 0, 0.4, 0, '#d8d0c0', 10).cyl(1, 0.3, 0.4, 0, 2, 0, '#d8d0c0', 14).lit(true).cyl(1.95, 1.95, 0.05, 0, 0.58, 0, '#6ac8e8', 18).cyl(0.85, 0.85, 0.05, 0, 2.38, 0, '#a8e8f8', 12).cone(0.22, 1.1, 0, 2.4, 0, '#d8f6ff', 6).lit(false);
  },
  tires: (k) => {
    for (let j = 0; j < 3; j++) k.tor(0.55, 0.22, 0, 0.22 + j * 0.42, 0, j % 2 ? '#e8e8ee' : '#26282e', Math.PI / 2, 14).tor(0.55, 0.22, 1.5, 0.22 + j * 0.42, 0.1, j % 2 ? '#26282e' : '#e8483e', Math.PI / 2, 14);
  },
  arch: (k, c = '#c8a878') => k.box(1.6, 5, 1.6, -3, 0, 0, c).box(1.6, 5, 1.6, 3, 0, 0, c).tor(3, 0.8, 0, 5, 0, c, 0, 18, Math.PI),
  skilift: (k) => {
    k.cyl(0.2, 0.3, 8, 0, 0, 0, '#8a98ac', 7).box(4, 0.3, 0.3, 0, 8, 0, '#8a98ac').tube([[-20, 11, 0], [0, 8.2, 0], [20, 6, 0]], 0.04, '#333', 4);
    for (const x of [-10, 9]) k.box(1.6, 0.12, 0.8, x, 6.4 - x * 0.12, 0, '#e8483e').box(1.6, 0.9, 0.1, x, 6.4 - x * 0.12, -0.4, '#e8483e').cyl(0.04, 0.04, 2, x, 6.5 - x * 0.12, 0, '#333', 4);
  },
};
