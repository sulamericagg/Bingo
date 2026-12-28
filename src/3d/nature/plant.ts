/* ============================================================
 *  NATUREZA — malha de planta: posição + normal + cor + uv no atlas + pesos
 *  do vento, já em formato curto (normal 8 bits, cor/uv 16 bits, vento 8 bits:
 *  ~34 bytes por vértice em vez de 52).
 *  Peças: tubo (tronco, galho, raiz), cartão de folhas, fita (fronde), pedra.
 * ============================================================ */
import * as THREE from 'three';
import { barkU, cellUV, type BarkName, type CellName } from './atlas';

export type V3 = [number, number, number];
export type RGB3 = [number, number, number];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class PlantMesh {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  wind: number[] = [];
  idx: number[] = [];
  get nv(): number {
    return this.pos.length / 3;
  }
  get ntri(): number {
    return this.idx.length / 3;
  }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGB3, k: number, u: number, v: number, w0 = 0, w1 = 0, w2 = 0, bark = 1): number {
    this.pos.push(x, y, z);
    const l = Math.hypot(nx, ny, nz) || 1;
    this.nor.push(nx / l, ny / l, nz / l);
    this.col.push(c[0] * k, c[1] * k, c[2] * k);
    this.uv.push(u, v);
    this.wind.push(w0, w1, w2, bark);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d);
  }

  /**
   * Tubo ao longo de pts (raios r). A casca dá `rep` voltas na coluna do atlas (emenda com vértice repetido)
   * e corre em V por comprimento. `flare(t, a)` multiplica o raio (raízes). `ao(t)` escurece.
   */
  tube(pts: THREE.Vector3[], r: number[], radial: number, bark: BarkName, rep: number, c: RGB3, o: { ao?: (i: number) => number; flare?: (i: number, a: number) => number; flex?: (i: number) => number; phase?: number; v0?: number; cap?: boolean } = {}): void {
    const n = pts.length;
    if (n < 2) return;
    const [u0, u1] = barkU(bark);
    const T = new THREE.Vector3();
    const U = new THREE.Vector3();
    const W = new THREE.Vector3();
    const P = new THREE.Vector3();
    // moldura transportada (sem torcer)
    T.subVectors(pts[1], pts[0]).normalize();
    U.set(1, 0, 0);
    if (Math.abs(T.x) > 0.9) U.set(0, 0, 1);
    U.addScaledVector(T, -U.dot(T)).normalize();
    const cols: { a: number; u: number }[] = [];
    rep = Math.max(1, Math.min(rep, radial));
    for (let k = 0; k < rep; k++) {
      const i0 = Math.round((k * radial) / rep);
      const i1 = Math.round(((k + 1) * radial) / rep);
      for (let i = i0; i <= i1; i++) cols.push({ a: (i / radial) * Math.PI * 2, u: u0 + ((u1 - u0) * (i - i0)) / (i1 - i0) });
    }
    const m = cols.length;
    const base = this.nv;
    // uma volta da coluna (116 px) equivale a 1024/116 dela em V
    const vPer = rep / (2 * Math.PI * Math.max(0.02, r[0]) * (1024 / 116));
    let L = o.v0 ?? 0;
    for (let j = 0; j < n; j++) {
      if (j) L += pts[j].distanceTo(pts[j - 1]);
      if (j + 1 < n) T.subVectors(pts[j + 1], pts[Math.max(0, j - 1)]).normalize();
      else T.subVectors(pts[j], pts[j - 1]).normalize();
      U.addScaledVector(T, -U.dot(T)).normalize();
      W.crossVectors(T, U);
      const slope = j ? (r[j - 1] - r[j]) / Math.max(1e-3, pts[j].distanceTo(pts[j - 1])) : 0;
      const k = o.ao ? o.ao(j) : 1;
      const fx = o.flex ? o.flex(j) : 0;
      for (const q of cols) {
        const ca = Math.cos(q.a);
        const sa = Math.sin(q.a);
        const f = r[j] * (o.flare ? o.flare(j, q.a) : 1);
        P.set(U.x * ca + W.x * sa, U.y * ca + W.y * sa, U.z * ca + W.z * sa);
        this.v(pts[j].x + P.x * f, pts[j].y + P.y * f, pts[j].z + P.z * f, P.x + T.x * slope, P.y + T.y * slope, P.z + T.z * slope, c, k, q.u, L * vPer, 0, o.phase ?? 0, fx, 1);
      }
    }
    for (let j = 0; j + 1 < n; j++)
      for (let i = 0; i + 1 < m; i++) {
        const q = base + j * m + i;
        if (Math.abs(cols[i + 1].a - cols[i].a) < 1e-6) continue;
        this.quad(q, q + 1, q + m + 1, q + m);
      }
    if (o.cap) {
      const e = pts[n - 1];
      const t = this.v(e.x + T.x * r[n - 1] * 0.3, e.y + T.y * r[n - 1] * 0.3, e.z + T.z * r[n - 1] * 0.3, T.x, T.y, T.z, c, 0.9, (u0 + u1) / 2, L * vPer, 0, o.phase ?? 0, o.flex ? o.flex(n - 1) : 0, 1);
      const q = base + (n - 1) * m;
      for (let i = 0; i + 1 < m; i++) this.idx.push(q + i, q + i + 1, t);
    }
  }

  /**
   * Cartão de folhas: nasce em p, segue dir, largura no eixo side. `seg` 2 = dobrado (não fica de chapa).
   * n = normal de volume (copa); mistura um pouco da normal do próprio cartão.
   */
  card(cell: CellName, p: V3, dir: V3, side: V3, L: number, W: number, n: V3, c: RGB3, k0: number, k1: number, phase: number, flex: number, seg = 1, bend = 0.18, flip = false, flut = 1): void {
    const [cu0, cu1, v0, v1] = cellUV(cell);
    const u0 = flip ? cu1 : cu0;
    const u1 = flip ? cu0 : cu1;
    const fn: V3 = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
    const s = fn[0] * n[0] + fn[1] * n[1] + fn[2] * n[2] < 0 ? -1 : 1;
    const base = this.nv;
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      const off = seg > 1 ? Math.sin(t * Math.PI) * bend * L * s : 0;
      const k = k0 + (k1 - k0) * t;
      for (const e of [-1, 1]) {
        const w = (e * W) / 2;
        this.v(
          p[0] + dir[0] * L * t + side[0] * w + fn[0] * off,
          p[1] + dir[1] * L * t + side[1] * w + fn[1] * off,
          p[2] + dir[2] * L * t + side[2] * w + fn[2] * off,
          n[0] + fn[0] * s * 0.32 + side[0] * e * 0.16 + dir[0] * t * 0.2,
          n[1] + fn[1] * s * 0.32 + side[1] * e * 0.16 + dir[1] * t * 0.2,
          n[2] + fn[2] * s * 0.32 + side[2] * e * 0.16 + dir[2] * t * 0.2,
          c, k, e < 0 ? u0 : u1, v0 + (v1 - v0) * t, (0.25 + 0.75 * t) * flut, phase, flex, 0,
        );
      }
    }
    for (let j = 0; j < seg; j++) {
      const q = base + j * 2;
      this.quad(q, q + 1, q + 3, q + 2);
    }
  }

  /** folha comprida (palmeira, bananeira, samambaia): fita em V que arqueia com o peso */
  blade(cell: CellName, p: V3, yaw: number, elev: number, L: number, W: number, droop: number, vee: number, segs: number, c: RGB3, k0: number, k1: number, phase: number, flex: number, o: { along?: 'u' | 'v'; roll?: number; flat?: boolean; petiole?: number } = {}): void {
    const [cu0, cu1, cv0, cv1] = cellUV(cell);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const roll = o.roll ?? 0;
    const sideX = -sy;
    const sideZ = cy;
    const base = this.nv;
    const cols = o.flat ? [-1, 1] : [-1, 0, 1];
    let x = 0;
    let y = 0;
    let e = elev;
    const st = L / segs;
    for (let j = 0; j <= segs; j++) {
      const t = j / segs;
      const tx = Math.cos(e);
      const ty = Math.sin(e);
      // para cima da fita
      const ux = -ty;
      const uy = tx;
      for (const s of cols) {
        const w = (s * W) / 2;
        const lift = Math.abs(s) * vee * W * 0.5 * (o.flat ? 0 : 1);
        const drop = roll * w;
        const px = x + ux * lift;
        const py = y + uy * lift + drop;
        const nx = ux * cy + sideX * s * -vee * 0.8;
        const nz = ux * sy + sideZ * s * -vee * 0.8;
        const f = (s + 1) / 2;
        const u = o.along === 'u' ? cu0 + (cu1 - cu0) * t : cu0 + (cu1 - cu0) * f;
        const vv = o.along === 'u' ? cv0 + (cv1 - cv0) * f : cv0 + (cv1 - cv0) * t;
        this.v(p[0] + px * cy + sideX * w, p[1] + py, p[2] + px * sy + sideZ * w, nx, Math.max(0.15, uy) + 0.25, nz, c, k0 + (k1 - k0) * t, u, vv, t * 0.6, phase, flex * (0.2 + t), 0);
      }
      x += Math.cos(e) * st;
      y += Math.sin(e) * st;
      e -= droop * (0.55 + t * 0.9) * (1 / segs) * 1.35;
    }
    const m = cols.length;
    for (let j = 0; j < segs; j++) for (let i = 0; i + 1 < m; i++) this.quad(base + j * m + i, base + j * m + i + 1, base + (j + 1) * m + i + 1, base + (j + 1) * m + i);
  }

  /** junta outra geometria já pronta com cor chapada (coco, fruta) */
  ball(x: number, y: number, z: number, r: number, c: RGB3, seg = 6): void {
    const base = this.nv;
    const rows = Math.max(3, seg - 2);
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * 6.2832;
        const b = (j / rows) * Math.PI;
        const nx = Math.sin(b) * Math.cos(a);
        const ny = Math.cos(b);
        const nz = Math.sin(b) * Math.sin(a);
        this.v(x + nx * r, y + ny * r * 1.12, z + nz * r, nx, ny, nz, c, 0.6 + ny * 0.4, 0, 0, 0, 0, 0, 1);
      }
    const row = seg + 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) this.quad(base + j * row + i, base + j * row + i + 1, base + (j + 1) * row + i + 1, base + (j + 1) * row + i);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const n = this.nv;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    const nn = new Int8Array(n * 4);
    const cc = new Uint16Array(n * 3);
    const uu = new Float32Array(this.uv);
    const ww = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        nn[i * 4 + k] = Math.round(this.nor[i * 3 + k] * 127);
        cc[i * 3 + k] = Math.round(clamp01(this.col[i * 3 + k]) * 65535);
      }
      for (let k = 0; k < 4; k++) ww[i * 4 + k] = Math.round(clamp01(this.wind[i * 4 + k]) * 255);
    }
    // normal com 4 bytes (o 4º sobra): alinhada para a GPU
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uu, 2));
    g.setAttribute('aWind', new THREE.BufferAttribute(ww, 4, true));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
