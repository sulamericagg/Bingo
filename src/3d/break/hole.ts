/* ============================================================
 *  FURAR o chão: o material do piso recorta o contorno irregular e uma malha mostra o que há embaixo —
 *  asfalto partido, brita, terra e rocha —, com monte de terra na beira, placas tombadas e pedaço pendurado.
 *  O mesmo cálculo de contorno roda aqui (física) e no material (recorte): o pé e a borda desenhada coincidem.
 *    holes.crater(x, z, raio, fundura)      pedra, meteoro, bomba, afundamento
 *    holes.crack(x, z, ângulo, compr., meia-largura, fundura)    fenda do terremoto (abre aos poucos)
 *    holes.at(x, z)  → altura do piso dentro do buraco, ou null fora dele
 * ============================================================ */
import * as THREE from 'three';
import { Mb } from '../model/mb';
import { FISS, HOLES, holeEdge, type KitMats, KS } from './mat';

type P3 = [number, number, number];
interface Hole {
  x: number;
  z: number;
  r: number;
  seed: number;
  depth: number;
  /** comprimento (fenda) ou 0 (cratera) */
  len: number;
  c: number;
  s: number;
  /** abertura 0..1 e velocidade */
  k: number;
  sp: number;
  slot: number;
  lava?: boolean;
  obj: THREE.Object3D;
}
const rnd = (a: number, b = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const fissC = (u: number, s: number, w: number) => w * (1.5 * Math.sin(u * 0.55 + s) + 0.8 * Math.sin(u * 1.7 + s * 2.1) + 0.3 * Math.sin(u * 4.9 + s * 3.7));
const fissW = (u: number, s: number, w: number, L: number) => {
  const q = (2 * u) / L;
  return q * q >= 1 ? 0 : w * Math.sqrt(1 - q * q) * (0.78 + 0.22 * Math.sin(u * 1.3 + s)) + 0.05 * Math.sin(u * 11 + s) * (1 - q * q);
};
/** camadas de cima para baixo: fundura (m), superfície, cor, quanto entra para dentro */
const LAYERS: [number, readonly [number, number, number, number], number, number][] = [
  [0.0, [0.95, 0, 0, 0], 0x26272a, 0],
  [0.12, [0.95, 0, 0, 0], 0x8f877a, 0.05],
  [0.32, [1, 0, 0, 0], 0x7a5236, 0.12],
  [0.7, [1, 0, 0, 0], 0x5d4433, 0.24],
  [1, [0.96, 0, 0, 0], 0x4b4640, 0.4],
];

/** o que há no chão: camadas (5 cores de cima para baixo), terra jogada e a face das placas soltas */
export interface Solo {
  cam: [number, number, number, number, number];
  terra: number;
  placa: number;
}
export class Holes {
  list: Hole[] = [];
  /** null = rua (asfalto, brita, terra, rocha) */
  solo: Solo | null = null;
  private cor(i: number, c: number): number {
    return this.solo ? this.solo.cam[i] : c;
  }
  readonly group = new THREE.Group();
  /** cresce a cada buraco novo (quem guarda colisão confere) */
  rev = 0;
  constructor(
    private mats: KitMats,
    private lod: 0 | 1,
    /** altura do piso inteiro: 0 na rua, a da calçada em cima dela */
    private ground: (x: number, z: number) => number,
    private max = 14,
  ) {}
  clear(): void {
    for (const h of this.list) this.drop(h);
    this.list = [];
    this.rev++;
  }
  private drop(h: Hole): void {
    this.group.remove(h.obj);
    h.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    (h.len ? this.mats.fiss.value : this.mats.holes.value)[h.slot].set(0, 0, 0, 0);
  }
  private slot(len: number): number {
    const n = len ? FISS : HOLES;
    for (let i = 0; i < n; i++) if (!this.list.some((h) => !!h.len === !!len && h.slot === i)) return i;
    // recicla o mais antigo do mesmo tipo
    const i = this.list.findIndex((h) => !!h.len === !!len);
    const h = this.list[i];
    this.drop(h);
    this.list.splice(i, 1);
    return h.slot;
  }
  private inside(h: Hole, x: number, z: number): number {
    // 0 no centro, 1 na beira, >1 fora
    const dx = x - h.x;
    const dz = z - h.z;
    if (!h.len) return Math.hypot(dx, dz) / (h.r * h.k * holeEdge(Math.atan2(dz, dx), h.seed) || 1e-6);
    const u = dx * h.c + dz * h.s;
    const v = -dx * h.s + dz * h.c;
    const w = fissW(u, h.seed, h.r, h.len * (0.25 + 0.75 * h.k)) * h.k;
    return w > 0.02 ? Math.abs(v - fissC(u, h.seed, h.r)) / w : 9;
  }
  at(x: number, z: number): number | null {
    let best: number | null = null;
    for (const h of this.list) {
      const far = h.len ? h.len / 2 + h.r * 3 : h.r * 1.4;
      if (Math.abs(x - h.x) > far || Math.abs(z - h.z) > far) continue;
      const q = this.inside(h, x, z);
      if (q >= 1) continue;
      const u = h.len ? (2 * ((x - h.x) * h.c + (z - h.z) * h.s)) / h.len : 0;
      const d = h.depth * (h.len ? Math.sqrt(Math.max(0.05, 1 - u * u)) : 1);
      // fundo côncavo e parede íngreme que ainda dá para escalar pulando
      const y = -d * (q > 0.62 ? 1 - 0.72 * ((q - 0.62) / 0.38) ** 2 : 1);
      if (best === null || y < best) best = y;
    }
    return best;
  }
  /** há lava no fundo do buraco em (x, z)? */
  lavaAt(x: number, z: number): boolean {
    return this.list.some((h) => h.lava && Math.hypot(x - h.x, z - h.z) < h.len / 2 + 1 && this.inside(h, x, z) < 1);
  }
  update(dt: number): void {
    for (const h of this.list) {
      if (h.k >= 1) continue;
      h.k = Math.min(1, h.k + dt * h.sp);
      this.write(h);
      this.rev++;
    }
  }
  private write(h: Hole): void {
    if (h.len) {
      this.mats.fiss.value[h.slot].set(h.x, h.z, Math.atan2(h.s, h.c), h.len * (0.25 + 0.75 * h.k));
      this.mats.fissB.value[h.slot].set(h.r, h.seed, h.k, 0);
    } else this.mats.holes.value[h.slot].set(h.x, h.z, h.r * h.k, h.seed);
  }
  private add(h: Omit<Hole, 'obj' | 'slot'>, b: Mb): void {
    const slot = this.slot(h.len);
    while (this.list.length >= this.max) this.drop(this.list.shift()!);
    const g = new THREE.Group();
    for (const o of b.build()) {
      const m = o as THREE.Mesh;
      m.material = this.mats.m.solid;
      m.receiveShadow = true;
      m.castShadow = false;
      g.add(m);
    }
    g.position.set(h.x, 0, h.z);
    g.rotation.y = h.len ? -Math.atan2(h.s, h.c) : 0;
    this.group.add(g);
    const n = { ...h, slot, obj: g };
    this.list.push(n);
    this.write(n);
    this.rev++;
  }

  crater(x: number, z: number, r: number, depth = 1.15, sp = 9): void {
    const seed = Math.floor(rnd(x * 3.1, z) * 628) / 100;
    const b = new Mb(this.lod, 0.16);
    const lo = this.lod > 0;
    const N = lo ? 26 : 60;
    const gy = (a: number, d: number) => this.ground(x + Math.cos(a) * d, z + Math.sin(a) * d);
    const edge = (a: number) => r * holeEdge(a, seed);
    const deep = depth > 2;
    // paredes por camadas
    for (let i = 0; i + 1 < LAYERS.length; i++) {
      const [t0, s, col, in0] = LAYERS[i];
      const [t1, , , in1] = LAYERS[i + 1];
      const y0 = i < 2 ? t0 : 0.32 + (t0 - 0.32) * ((depth - 0.32) / 0.68);
      const y1 = i < 1 ? t1 : 0.32 + (t1 - 0.32) * ((depth - 0.32) / 0.68);
      const k = deep ? 0.35 : 1;
      b.use(s as [number, number, number, number], this.cor(i, col)).surf((u, v) => {
        const a = u * Math.PI * 2;
        const m = Math.round(u * N) % N;
        const j = (rnd(m, (i + v) * 1.7 + seed) - 0.5) * (i + v >= 1 ? 0.13 : 0.03);
        const inn = (in0 + (in1 - in0) * v) * k;
        const q = edge(a) * (1.004 - inn) + j * (i || v ? 1 : 0);
        const top = gy(a, edge(a));
        return [Math.cos(a) * q, top * (1 - Math.min(1, y0 + v)) - (y0 + (y1 - y0) * v) + (i || v ? j * 0.5 : 0), Math.sin(a) * q];
      }, N, lo ? 1 : i > 1 ? 3 : 1, { flip: true, crease: 28 });
    }
    // fundo com pedras soltas
    b.use([1, 0, 0, 0], deep ? 0x15120f : this.cor(3, 0x4d3d30)).surf((u, v) => {
      const a = u * Math.PI * 2;
      const q = edge(a) * (deep ? 0.94 : 0.74) * v;
      const m = Math.round(u * N) % N;
      return [Math.cos(a) * q, -depth - 0.04 + (rnd(m, v * 9 + seed) - 0.5) * 0.12 * v, Math.sin(a) * q];
    }, N, lo ? 2 : 4, { crease: 50 });
    // terra jogada para fora: beira alta que morre no asfalto com contorno rasgado
    if (!deep)
      b.use([1, 0, 0, 0], this.solo?.terra ?? 0x6d4c34).surf((u, v) => {
        const a = u * Math.PI * 2;
        const m = Math.round(u * N) % N;
        const out = 1.0 + (0.3 + 0.42 * rnd(m, seed)) * v;
        const q = edge(a) * out;
        const hgt = v <= 0 ? -0.05 : (1 - v) * (0.1 + 0.12 * rnd(m, seed + 3)) * Math.min(1, r / 1.6) + (v >= 1 ? -0.02 : 0);
        return [Math.cos(a) * q, gy(a, q) + hgt, Math.sin(a) * q];
      }, N, lo ? 2 : 4, { crease: 40 });
    // placas de asfalto partidas: erguidas na beira, tombadas para dentro e uma pendurada
    const np = Math.round((lo ? 7 : 13) * Math.min(1.5, r / 1.5));
    for (let i = 0; i < np; i++) {
      const a = ((i + 0.6 * rnd(i, seed)) / np) * Math.PI * 2;
      const dentro = i % 3 === 0;
      const sz = (0.22 + 0.34 * rnd(i, seed + 1)) * Math.min(1.3, 0.5 + r * 0.3);
      const q = edge(a) * (dentro ? 0.9 : 1.06 + 0.12 * rnd(i, seed + 2));
      const poly: [number, number][] = [];
      const nv = 5 + (i % 3);
      for (let j = 0; j < nv; j++) {
        const t = (j / nv) * Math.PI * 2;
        const l = sz * (0.65 + 0.5 * rnd(i * 9 + j, seed));
        poly.push([Math.cos(t) * l * 1.3, Math.sin(t) * l]);
      }
      b.at(Math.cos(a) * q, gy(a, q) + (dentro ? -0.09 : 0.06 + sz * 0.16), Math.sin(a) * q, () => {
        b.at(0, 0, 0, () => {
          b.use([0.95, 0, 0, 0], this.solo?.placa ?? 0x3a3b3e).plan(poly, 0.09, 0, 0, 0, lo ? 0 : 0.008);
          if (!lo) b.use([0.95, 0, 0, 0], this.solo?.terra ?? 0x877f72).plan(poly.map(([p, w]) => [p * 0.9, w * 0.88] as [number, number]), 0.06, 0.02, -0.07, 0, 0);
        }, 0, 0, dentro ? -0.5 - 0.5 * rnd(i, seed + 5) : 0.3 + 0.4 * rnd(i, seed + 5));
      }, 0, -a, 0);
    }
    this.stones(b, lo ? 8 : 26, seed, (i) => {
      const a = rnd(i, seed + 11) * Math.PI * 2;
      const fora = rnd(i, seed + 12) > 0.45 || deep;
      const q = edge(a) * (fora ? 1.15 + 1.1 * rnd(i, seed + 13) ** 2 : 0.55 * rnd(i, seed + 13));
      return [Math.cos(a) * q, fora ? gy(a, q) : -depth, Math.sin(a) * q];
    });
    this.add({ x, z, r, seed, depth, len: 0, c: 1, s: 0, k: 0.3, sp }, b);
  }

  crack(x: number, z: number, ang: number, len: number, w: number, depth = 1.3, sp = 0.6, lava = false): void {
    const seed = Math.floor(rnd(x * 1.7, z * 2.3) * 628) / 100;
    const b = new Mb(this.lod, 0.16);
    const lo = this.lod > 0;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const N = Math.round(len * (lo ? 1.6 : 4));
    const gy = (u: number, v: number) => this.ground(x + u * c - v * s, z + u * s + v * c);
    for (const sd of [-1, 1]) {
      const pt = (u: number, inn: number) => fissC(u, seed, w) + sd * fissW(u, seed, w, len) * (1.01 - inn);
      for (let i = 0; i + 1 < LAYERS.length; i++) {
        const [t0, sf, col] = LAYERS[i];
        const t1 = LAYERS[i + 1][0];
        const y0 = i < 2 ? t0 : 0.32 + (t0 - 0.32) * ((depth - 0.32) / 0.68);
        const y1 = i < 1 ? t1 : 0.32 + (t1 - 0.32) * ((depth - 0.32) / 0.68);
        b.use(sf as [number, number, number, number], this.cor(i, col)).surf((p, v) => {
          const u = (p - 0.5) * len;
          const m = Math.round(p * N);
          const f = Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2));
          const y = y0 + (y1 - y0) * v;
          const j = i || v ? (rnd(m * 1.3, (i + v) * 3 + sd) - 0.5) * 0.18 * f : 0;
          const vv = pt(u, 0.55 * (y / depth) ** 1.5) + j;
          return [u, gy(u, pt(u, 0)) * (y < 0.1 ? 1 : 0) - y * Math.max(0.2, f), vv];
        }, N, lo ? 1 : i > 1 ? 2 : 1, { flip: sd < 0, crease: 28 });
      }
    }
    (lava ? b.light(0xff5a14, 1) : b.use([1, 0, 0, 0], this.solo ? this.solo.cam[4] : 0x33291f)).surf((p, v) => {
      const u = (p - 0.5) * len;
      const f = Math.max(0.2, Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2)));
      return [u, -depth * f + 0.03 * rnd(Math.round(p * N), v), fissC(u, seed, w) + (v * 2 - 1) * fissW(u, seed, w, len) * 0.75];
    }, N, 2, { flip: true, crease: 60 });
    // lascas de asfalto na beira
    const np = Math.round(len * (lo ? 0.5 : 1.3));
    for (let i = 0; i < np; i++) {
      const u = (rnd(i, seed) - 0.5) * len * 0.86;
      const sd = i % 2 ? 1 : -1;
      const sz = 0.14 + 0.22 * rnd(i, seed + 1);
      const v = fissC(u, seed, w) + sd * (fissW(u, seed, w, len) + (i % 3 ? sz * 0.5 : -sz * 0.2));
      const poly: [number, number][] = [];
      for (let j = 0; j < 5; j++) {
        const t = (j / 5) * Math.PI * 2;
        const l = sz * (0.7 + 0.5 * rnd(i * 7 + j, seed));
        poly.push([Math.cos(t) * l * 1.6, Math.sin(t) * l]);
      }
      b.use([0.95, 0, 0, 0], this.solo?.placa ?? 0x3a3b3e).at(u, gy(u, v) + 0.035, v, () => b.plan(poly, 0.08, 0, 0, 0, 0), sd * (i % 3 ? -0.2 : 0.55), 0, 0);
    }
    this.stones(b, Math.round(len * (lo ? 0.6 : 2)), seed, (i) => {
      const u = (rnd(i, seed + 21) - 0.5) * len * 0.9;
      const sd = i % 2 ? 1 : -1;
      const v = fissC(u, seed, w) + sd * (fissW(u, seed, w, len) + 0.15 + 0.7 * rnd(i, seed + 22) ** 2);
      return [u, gy(u, v), v];
    });
    this.add({ x, z, r: w, seed, depth, len, c, s, k: 0.02, sp, lava }, b);
  }

  private stones(b: Mb, n: number, seed: number, at: (i: number) => P3): void {
    const cols = this.solo ? [this.solo.placa, this.solo.cam[1], this.solo.terra, 0x8a8378] : [0x3c3d40, 0x8d867a, 0x6b4a33, 0x57504a];
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at(i);
      const s = 0.04 + 0.11 * rnd(i, seed + 31) ** 2;
      b.use(i % 4 === 2 ? [1, 0, 0, 0] : KS.concrete, cols[i % 4]).box(s * 2, s * 1.3, s * 1.6, x, y + s * 0.45, z, s * 0.25, rnd(i, 1) * 0.8, rnd(i, 2) * 3, rnd(i, 3) * 0.8);
    }
  }
}
