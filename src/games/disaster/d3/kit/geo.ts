/* ============================================================
 *  DESASTRES 3 — construtor de malha das construções.
 *  Um `Model` é uma peça pronta (parede, laje, escada, sofá…) separada por material; a UV sai em
 *  metros (textura do mesmo tamanho em todas as peças) e a cor por vértice escurece pés e cantos.
 *  Quem desenha é kit.ts: um BatchedMesh por material para o mapa inteiro.
 *  Origem da peça: centro, no pé. x ao longo, y para cima, +z = lado de fora/da frente.
 * ============================================================ */
import * as THREE from 'three';
import type { PbrKind } from '../../../../3d/gfx/pbr';

/** materiais das construções (tinta = tingível pela instância) */
export type Mk = 'plaster' | 'brick' | 'concrete' | 'planks' | 'wood' | 'paint' | 'steel' | 'rust' | 'floor' | 'fabric' | 'roof' | 'glass' | 'lit' | 'dark';
export const MKS: Mk[] = ['plaster', 'brick', 'concrete', 'planks', 'wood', 'paint', 'steel', 'rust', 'floor', 'fabric', 'roof', 'glass', 'lit', 'dark'];
/** textura base e quantos metros um ladrilho cobre */
export const MK: Record<Mk, { pbr: PbrKind; tile: number }> = {
  plaster: { pbr: 'paint', tile: 1.3 },
  brick: { pbr: 'brick', tile: 0.9 },
  concrete: { pbr: 'concrete', tile: 3 },
  planks: { pbr: 'planks', tile: 0.8 },
  wood: { pbr: 'wood', tile: 1.1 },
  paint: { pbr: 'paint', tile: 1.6 },
  steel: { pbr: 'metal', tile: 2.4 },
  rust: { pbr: 'rust', tile: 1.8 },
  floor: { pbr: 'tile', tile: 1.6 },
  fabric: { pbr: 'fabric', tile: 0.7 },
  roof: { pbr: 'paint', tile: 1.2 },
  glass: { pbr: 'paint', tile: 2 },
  lit: { pbr: 'paint', tile: 2 },
  dark: { pbr: 'asphalt', tile: 2 },
};

export type V3 = [number, number, number];
export type V2 = [number, number];
interface Buf {
  p: number[];
  n: number[];
  u: number[];
  c: number[];
  i: number[];
}
export interface Model {
  geos: [Mk, THREE.BufferGeometry][];
  /** caixa envolvente */
  box: THREE.Box3;
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _one = new THREE.Vector3(1, 1, 1);

export interface BoxO {
  /** chanfro das quinas (0 = canto vivo) */
  b?: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

/** nível de detalhe das malhas: 0 = celular fraco (sem chanfro, sem miudeza) */
let DET: 0 | 1 = 1;
export function setDetail(d: 0 | 1): void {
  if (d !== DET) cache.clear();
  DET = d;
}
export const detail = (): 0 | 1 => DET;

export class Gb {
  private bufs = new Map<Mk, Buf>();
  private cur!: Buf;
  private mk: Mk = 'plaster';
  private r = 1;
  private g = 1;
  private b = 1;
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  /** escurecido no pé da peça: altura (m) e força */
  ao = { h: 0.7, k: 0.22 };

  use(mk: Mk, col: string | number = '#ffffff'): this {
    this.mk = mk;
    let b = this.bufs.get(mk);
    if (!b) this.bufs.set(mk, (b = { p: [], n: [], u: [], c: [], i: [] }));
    this.cur = b;
    _c.set(col);
    this.r = _c.r;
    this.g = _c.g;
    this.b = _c.b;
    return this;
  }
  /** desenha dentro de outro sistema de coordenadas */
  at(x: number, y: number, z: number, fn: (g: this) => void, ry = 0, rx = 0, rz = 0): this {
    this.stack.push(this.m.clone());
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _one);
    this.m.multiply(_m);
    fn(this);
    this.m.copy(this.stack.pop()!);
    return this;
  }
  /** só no nível alto (parafuso, friso, dobradiça) */
  fine(fn: (g: this) => void): this {
    if (DET) fn(this);
    return this;
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, k = 1, u?: number, v?: number): number {
    const B = this.cur;
    _v.set(x, y, z).applyMatrix4(this.m);
    _n.set(nx, ny, nz).transformDirection(this.m);
    B.p.push(_v.x, _v.y, _v.z);
    B.n.push(_n.x, _n.y, _n.z);
    const T = MK[this.mk].tile;
    if (u === undefined) {
      const ax = Math.abs(_n.x);
      const ay = Math.abs(_n.y);
      const az = Math.abs(_n.z);
      if (ay >= ax && ay >= az) B.u.push(_v.x / T, _v.z / T);
      else if (ax >= az) B.u.push(_v.z / T, _v.y / T);
      else B.u.push(_v.x / T, _v.y / T);
    } else B.u.push(u, v!);
    const ao = k * (1 - this.ao.k * (1 - Math.min(1, Math.max(0, _v.y / this.ao.h))) * (Math.abs(_n.y) > 0.8 ? 0.3 : 1));
    B.c.push(this.r * ao, this.g * ao, this.b * ao);
    return B.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number): void {
    this.cur.i.push(a, b, c);
  }
  /** quadrilátero plano (anti-horário visto de fora) */
  quad(a: V3, b: V3, c: V3, d: V3, k = 1): this {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const wx = d[0] - a[0];
    const wy = d[1] - a[1];
    const wz = d[2] - a[2];
    let nx = uy * wz - uz * wy;
    let ny = uz * wx - ux * wz;
    let nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, k);
    const i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, k);
    const i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, k);
    const i3 = this.vert(d[0], d[1], d[2], nx, ny, nz, k);
    this.cur.i.push(i0, i1, i2, i0, i2, i3);
    return this;
  }
  /** caixa pelo centro, com quinas chanfradas */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, o: BoxO = {}): this {
    if (o.rx || o.ry || o.rz) {
      const { rx = 0, ry = 0, rz = 0, b } = o;
      return this.at(cx, cy, cz, () => this.box(0, 0, 0, sx, sy, sz, { b }), ry, rx, rz);
    }
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const b = DET ? Math.min(o.b ?? 0.012, hx * 0.45, hy * 0.45, hz * 0.45) : 0;
    const P = (x: number, y: number, z: number): V3 => [cx + x, cy + y, cz + z];
    const ix = hx - b;
    const iy = hy - b;
    const iz = hz - b;
    this.quad(P(-ix, -iy, hz), P(ix, -iy, hz), P(ix, iy, hz), P(-ix, iy, hz));
    this.quad(P(ix, -iy, -hz), P(-ix, -iy, -hz), P(-ix, iy, -hz), P(ix, iy, -hz));
    this.quad(P(hx, -iy, iz), P(hx, -iy, -iz), P(hx, iy, -iz), P(hx, iy, iz));
    this.quad(P(-hx, -iy, -iz), P(-hx, -iy, iz), P(-hx, iy, iz), P(-hx, iy, -iz));
    this.quad(P(-ix, hy, iz), P(ix, hy, iz), P(ix, hy, -iz), P(-ix, hy, -iz));
    this.quad(P(-ix, -hy, -iz), P(ix, -hy, -iz), P(ix, -hy, iz), P(-ix, -hy, iz), 0.8);
    if (b > 0) {
      const w = 1.12;
      for (const s of [1, -1]) {
        for (const t of [1, -1]) {
          // arestas ao longo de x, y, z (a ordem muda com o sinal)
          const f = s * t > 0;
          const q = (a: V3, bb: V3, c: V3, d: V3) => (f ? this.quad(a, bb, c, d, w) : this.quad(d, c, bb, a, w));
          q(P(-ix, s * iy, t * hz), P(ix, s * iy, t * hz), P(ix, s * hy, t * iz), P(-ix, s * hy, t * iz));
          q(P(s * hx, -iy, t * iz), P(s * hx, iy, t * iz), P(s * ix, iy, t * hz), P(s * ix, -iy, t * hz));
          q(P(s * ix, t * hy, -iz), P(s * ix, t * hy, iz), P(s * hx, t * iy, iz), P(s * hx, t * iy, -iz));
          for (const u of [1, -1]) {
            const A = P(s * hx, t * iy, u * iz);
            const B = P(s * ix, t * hy, u * iz);
            const C = P(s * ix, t * iy, u * hz);
            const j = [A, B, C].map((v) => this.vert(v[0], v[1], v[2], s * 0.577, t * 0.577, u * 0.577, w));
            s * t * u > 0 ? this.tri(j[0], j[1], j[2]) : this.tri(j[0], j[2], j[1]);
          }
        }
      }
    }
    return this;
  }
  /** caixa por limites */
  bb(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: BoxO = {}): this {
    return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, o);
  }
  /** cilindro/cone por dois pontos */
  rod(a: V3, b: V3, r: number, seg = 8, r2 = r, caps = true): this {
    const n = DET ? seg : Math.max(4, Math.round(seg * 0.6));
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const L = d.length() || 1e-3;
    d.divideScalar(L);
    const s = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(d, s).normalize();
    const w = new THREE.Vector3().crossVectors(d, u);
    const T = MK[this.mk].tile;
    const base: number[] = [];
    for (let k = 0; k <= n; k++) {
      const t = (k / n) * Math.PI * 2;
      const cx = Math.cos(t);
      const sx = Math.sin(t);
      const nx = u.x * cx + w.x * sx;
      const ny = u.y * cx + w.y * sx;
      const nz = u.z * cx + w.z * sx;
      const uu = (k / n) * ((Math.PI * 2 * r) / T);
      base.push(this.vert(a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, 1, uu, 0), this.vert(b[0] + nx * r2, b[1] + ny * r2, b[2] + nz * r2, nx, ny, nz, 1, uu, L / T));
    }
    for (let k = 0; k < n; k++) {
      const i = k * 2;
      this.cur.i.push(base[i], base[i + 2], base[i + 1], base[i + 1], base[i + 2], base[i + 3]);
    }
    if (caps)
      for (const [p, rr, sg] of [
        [a, r, -1],
        [b, r2, 1],
      ] as [V3, number, number][]) {
        if (rr < 0.004) continue;
        const c = this.vert(p[0], p[1], p[2], d.x * sg, d.y * sg, d.z * sg);
        const ring: number[] = [];
        for (let k = 0; k < n; k++) {
          const t = (k / n) * Math.PI * 2;
          ring.push(this.vert(p[0] + (u.x * Math.cos(t) + w.x * Math.sin(t)) * rr, p[1] + (u.y * Math.cos(t) + w.y * Math.sin(t)) * rr, p[2] + (u.z * Math.cos(t) + w.z * Math.sin(t)) * rr, d.x * sg, d.y * sg, d.z * sg));
        }
        for (let k = 0; k < n; k++) sg > 0 ? this.tri(c, ring[k], ring[(k + 1) % n]) : this.tri(c, ring[(k + 1) % n], ring[k]);
      }
    return this;
  }
  /** perfil quadrado entre dois pontos (treliça, cantoneira) */
  bar(a: V3, b: V3, w: number, h = w): this {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const L = d.length();
    const ry = Math.atan2(d.x, d.z);
    const rx = -Math.asin(Math.max(-1, Math.min(1, d.y / (L || 1))));
    return this.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, () => this.box(0, 0, 0, w, h, L, { b: 0 }), ry, rx);
  }
  /** elipsoide */
  ball(cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx, seg = 12): this {
    const nu = DET ? seg : 6;
    const nv = DET ? Math.max(5, Math.round(seg * 0.6)) : 4;
    const id: number[][] = [];
    for (let j = 0; j <= nv; j++) {
      id.push([]);
      const p = (j / nv) * Math.PI;
      for (let i = 0; i <= nu; i++) {
        const t = (i / nu) * Math.PI * 2;
        const x = Math.sin(p) * Math.cos(t);
        const y = Math.cos(p);
        const z = Math.sin(p) * Math.sin(t);
        const l = Math.hypot(x / rx, y / ry, z / rz);
        id[j].push(this.vert(cx + x * rx, cy + y * ry, cz + z * rz, x / rx / l, y / ry / l, z / rz / l, 1, i / nu, 1 - j / nv));
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        if (j) this.tri(id[j][i], id[j][i + 1], id[j + 1][i]);
        if (j < nv - 1) this.tri(id[j][i + 1], id[j + 1][i + 1], id[j + 1][i]);
      }
    return this;
  }
  /** contorno no plano xy extrudado em z (de z0 a z1), com furos; anti-horário */
  plate(poly: V2[], z0: number, z1: number, holes: V2[][] = [], mkSide: [Mk, string] | null = null): this {
    const pv = poly.map((p) => new THREE.Vector2(p[0], p[1]));
    const hv = holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
    const all = [...poly, ...holes.flat()];
    const tris = THREE.ShapeUtils.triangulateShape(pv, hv).map((t) => {
      const [a, b, c] = t.map((i) => all[i]);
      return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) >= 0 ? t : [t[2], t[1], t[0]];
    });
    for (const s of [1, -1]) {
      const z = s > 0 ? z1 : z0;
      const ix = all.map((p) => this.vert(p[0], p[1], z, 0, 0, s));
      for (const t of tris) s > 0 ? this.tri(ix[t[0]], ix[t[1]], ix[t[2]]) : this.tri(ix[t[2]], ix[t[1]], ix[t[0]]);
    }
    const keep: [Mk, number, number, number] = [this.mk, this.r, this.g, this.b];
    if (mkSide) this.use(mkSide[0], mkSide[1]);
    const area = (q: V2[]) => q.reduce((a, p, i) => a + p[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * p[1], 0);
    for (const [q, hole] of [[poly, false], ...holes.map((h) => [h, true])] as [V2[], boolean][]) {
      const ccw = area(q) > 0;
      const out = hole ? !ccw : ccw;
      for (let i = 0; i < q.length; i++) {
        const a = q[i];
        const b = q[(i + 1) % q.length];
        if (out) this.quad([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]);
        else this.quad([b[0], b[1], z1], [b[0], b[1], z0], [a[0], a[1], z0], [a[0], a[1], z1]);
      }
    }
    if (mkSide) {
      this.use(keep[0]);
      [, this.r, this.g, this.b] = keep;
    }
    return this;
  }
  /** superfície z = f; pontos (u,v) 0..1; normal por diferença */
  surf(f: (u: number, v: number) => V3, nu: number, nv: number, shade?: (u: number, v: number) => number): this {
    const id: number[] = [];
    const e = 1e-3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const p = f(u, v);
        const pu = f(u + e, v);
        const pv = f(u, v + e);
        const a = [pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]];
        const b = [pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]];
        const nx = a[1] * b[2] - a[2] * b[1];
        const ny = a[2] * b[0] - a[0] * b[2];
        const nz = a[0] * b[1] - a[1] * b[0];
        id.push(this.vert(p[0], p[1], p[2], nx, ny, nz, shade ? shade(u, v) : 1));
      }
    const w = nu + 1;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = id[j * w + i];
        const b = id[j * w + i + 1];
        const c = id[(j + 1) * w + i];
        const d = id[(j + 1) * w + i + 1];
        this.cur.i.push(a, b, c, b, d, c);
      }
    return this;
  }
  build(): Model {
    const geos: Model['geos'] = [];
    const box = new THREE.Box3();
    for (const [mk, b] of this.bufs) {
      if (!b.i.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.u), 2));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.c), 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.i), 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      box.union(g.boundingBox!);
      geos.push([mk, g]);
    }
    return { geos, box };
  }
}

const cache = new Map<string, Model>();
/** peça em cache pela chave (medidas entram na chave) */
export function model(key: string, fn: (g: Gb) => void): Model {
  let m = cache.get(key);
  if (!m) {
    const g = new Gb();
    fn(g);
    cache.set(key, (m = g.build()));
  }
  return m;
}
/** solta as malhas guardadas (ao fechar o jogo) */
export function clearModels(): void {
  for (const m of cache.values()) for (const [, g] of m.geos) g.dispose();
  cache.clear();
}
/** sorteio fixo por número (detalhes que não mudam entre aparelhos) */
export const rnd = (i: number, s = 0): number => {
  const v = Math.sin(i * 127.1 + s * 311.7 + 17.3) * 43758.5453;
  return v - Math.floor(v);
};
