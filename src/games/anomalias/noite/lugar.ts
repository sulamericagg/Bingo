/* ============================================================
 *  NOITE — LUGAR: salas, paredes soldadas, móveis, adesivos, lâmpadas e a luz assada com sombra.
 *  Um lugar (hospital.ts…) chama `room/walls/lamp/solid/obj/decal` e no fim `await finish()`.
 *  Metros, y para cima. Tudo que é parado numa sala vira UMA malha (mais uma de adesivos).
 * ============================================================ */
import * as THREE from 'three';
import { Mb } from '../../../3d/model/mb';
import type { Surf } from '../../../3d/model/mats';
import { LAY, SIZE, type Lay } from './tex';
import { G, MAXL, NR, decalMat, dynMat, roomMat, roomU, type DynU, type RoomU } from './mat';

/** superfície = página do livro + aspereza (0,5 = como desenhada) + sujeira */
export const sf = (l: Lay, rough = 0.5, dirt = 0.25): Surf => [rough, LAY[l] / 15, dirt, 0];
export interface Box {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** não bloqueia a visão nem a luz (mesa de vidro, corrimão) */
  thin?: boolean;
  off?: boolean;
}
export interface Lamp {
  i: number;
  p: THREE.Vector3;
  h: [number, number];
  col: THREE.Color;
  k: number;
  /** 0 ilumina para todo lado; 1 só para baixo */
  down: number;
  room: string;
  /** retângulo que o piso reflete: 0 deitado, 1 de frente para z, 2 de frente para x */
  face: 0 | 1 | 2;
  /** quanto está acesa agora (0..1), alvo e jeito de falhar */
  on: number;
  want: number;
  fail: number;
  glow?: THREE.Mesh;
}
export interface Room {
  id: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  h: number;
  b: Mb;
  u: RoomU;
  lamps: number[];
  mesh?: THREE.Mesh;
  dec: { r: Reg; m: THREE.Matrix4; w: number; h: number; e: number; solo?: string }[];
}
export type Reg = { u0: number; v0: number; u1: number; v1: number };
/** vão na parede; `open` = sem batente (a sala continua do outro lado) */
export type Hole = { a: number; b: number; y0?: number; y1: number; open?: boolean };
export interface Obj {
  id: string;
  o: THREE.Group;
  mesh: THREE.Mesh | null;
  u: DynU;
  mat: THREE.ShaderMaterial;
  /** posição e giro de casa */
  p0: THREE.Vector3;
  r0: number;
  room: string;
}

const _a = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _n = new THREE.Vector3();
/** t do 1º toque do segmento com a caixa, ou 2 */
export function segHit(b: Box, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  let t0 = 0,
    t1 = 1;
  for (let a = 0; a < 3; a++) {
    const o = a === 0 ? ox : a === 1 ? oy : oz,
      d = a === 0 ? dx : a === 1 ? dy : dz;
    const lo = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0,
      hi = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
    if (Math.abs(d) < 1e-7) {
      if (o < lo || o > hi) return 2;
      continue;
    }
    let u = (lo - o) / d,
      v = (hi - o) / d;
    if (u > v) {
      const q = u;
      u = v;
      v = q;
    }
    if (u > t0) t0 = u;
    if (v < t1) t1 = v;
    if (t0 > t1) return 2;
  }
  return t0;
}

export class Lugar {
  readonly scene = new THREE.Scene();
  readonly rooms = new Map<string, Room>();
  readonly boxes: Box[] = [];
  readonly lamps: Lamp[] = [];
  readonly objs = new Map<string, Obj>();
  readonly solo = new Map<string, THREE.Mesh>();
  readonly atlas: Atlas;
  /** folga entre salas (espessura da parede) */
  readonly wallT = 0.2;
  constructor(
    readonly tier: number,
    atlasPx = 2048,
  ) {
    this.atlas = new Atlas(tier < 1 ? atlasPx / 2 : atlasPx, atlasPx);
    this.scene.background = G.uFog.value;
    this.scene.matrixWorldAutoUpdate = true;
  }
  room(id: string, x0: number, z0: number, x1: number, z1: number, h = 2.9): Room {
    const r: Room = { id, x0, z0, x1, z1, h, b: new Mb(this.tier < 1 ? 1 : 0), u: roomU(), lamps: [], dec: [] };
    this.rooms.set(id, r);
    return r;
  }
  at(x: number, z: number): Room | null {
    for (const r of this.rooms.values()) if (x >= r.x0 - 0.1 && x <= r.x1 + 0.1 && z >= r.z0 - 0.1 && z <= r.z1 + 0.1) return r;
    return null;
  }
  solid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: { thin?: boolean } = {}): Box {
    const b: Box = { x0: Math.min(x0, x1), y0, z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1, z1: Math.max(z0, z1), ...o };
    this.boxes.push(b);
    return b;
  }
  lamp(room: string, x: number, y: number, z: number, col: string, k: number, o: { h?: [number, number]; down?: number; also?: string[]; face?: 0 | 1 | 2 } = {}): Lamp {
    const l: Lamp = { i: this.lamps.length, p: new THREE.Vector3(x, y, z), h: o.h ?? [0.1, 0.1], col: new THREE.Color(col), k, down: o.down ?? 0, room, face: o.face ?? 0, on: 1, want: 1, fail: 0 };
    this.lamps.push(l);
    for (const r of [room, ...(o.also ?? [])]) this.rooms.get(r)!.lamps.push(l.i);
    return l;
  }
  /** brilho próprio que segue a lâmpada `i` (cor do vértice × força) */
  static glow = (i: number): number => (i + 1) / 32;
  /** placa que brilha sempre */
  static ALWAYS = 31 / 32;

  /* ---------------- superfícies em grade (a luz assada precisa de vértices) ---------------- */
  /** retângulo: origem, vetores u e v, normal; passo ~cell */
  grid(b: Mb, o: THREE.Vector3Tuple, u: THREE.Vector3Tuple, v: THREE.Vector3Tuple, n: THREE.Vector3Tuple, cell = 0.4): void {
    const lu = Math.hypot(...u),
      lv = Math.hypot(...v);
    const nu = Math.max(1, Math.ceil(lu / cell)),
      nv = Math.max(1, Math.ceil(lv / cell));
    const id: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) id.push(b.vert(o[0] + (u[0] * i) / nu + (v[0] * j) / nv, o[1] + (u[1] * i) / nu + (v[1] * j) / nv, o[2] + (u[2] * i) / nu + (v[2] * j) / nv, n[0], n[1], n[2]));
    // sentido pelo produto vetorial
    const c = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = id[j * (nu + 1) + i],
          e = id[j * (nu + 1) + i + 1],
          f = id[(j + 1) * (nu + 1) + i + 1],
          g = id[(j + 1) * (nu + 1) + i];
        c ? b.quad(a, e, f, g) : b.quad(a, g, f, e);
      }
  }
  /** as quatro paredes de uma sala, com vãos; `skin` pinta por faixa de altura */
  walls(r: Room, holes: { n?: Hole[]; s?: Hole[]; e?: Hole[]; w?: Hole[] }, bands: { y0: number; y1: number; s: Surf; c: number }[], o: { skirt?: number; rail?: number } = {}): void {
    const b = r.b;
    const T = this.wallT / 2;
    const side = (k: 'n' | 's' | 'e' | 'w') => {
      const hs = holes[k] ?? [];
      const along = k === 'n' || k === 's';
      const A = along ? r.x0 : r.z0,
        B = along ? r.x1 : r.z1;
      const c = k === 'n' ? r.z0 : k === 's' ? r.z1 : k === 'w' ? r.x0 : r.x1;
      const s = k === 'n' || k === 'w' ? 1 : -1;
      const nn: THREE.Vector3Tuple = along ? [0, 0, s] : [s, 0, 0];
      const cuts = [A, ...hs.flatMap((h) => [h.a, h.b]).sort((p, q) => p - q), B];
      const pt = (q: number, y: number): THREE.Vector3Tuple => (along ? [q, y, c] : [c, y, q]);
      for (let i = 0; i < cuts.length - 1; i++) {
        const a0 = cuts[i],
          a1 = cuts[i + 1];
        if (a1 - a0 < 1e-3) continue;
        const h = hs.find((x) => Math.abs(x.a - a0) < 1e-3 && Math.abs(x.b - a1) < 1e-3);
        for (const w of bands) {
          const spans: [number, number][] = h ? [[Math.max(w.y0, h.y1), w.y1], [w.y0, Math.min(w.y1, h.y0 ?? 0)]] : [[w.y0, w.y1]];
          for (const [y0, y1] of spans) {
            if (y1 - y0 < 1e-3) continue;
            b.use(w.s, w.c);
            this.grid(b, pt(a0, y0), along ? [a1 - a0, 0, 0] : [0, 0, a1 - a0], [0, y1 - y0, 0], nn, y1 - y0 < 0.2 ? 0.5 : 0.36);
          }
        }
        // colisão e sombra: do meio da parede para dentro da folga
        const box = (y0: number, y1: number) => (along ? this.solid(a0, y0, c, a1, y1, c - s * T) : this.solid(c, y0, a0, c - s * T, y1, a1));
        if (!h) box(0, r.h);
        else {
          if (h.y1 < r.h) box(h.y1, r.h);
          if ((h.y0 ?? 0) > 0) box(0, h.y0!);
        }
        if (!h || (h.y0 ?? 0) > 0) {
          const m = (a0 + a1) / 2,
            L = a1 - a0;
          if (o.skirt !== undefined) {
            b.use(sf('liso', 0.45, 0.8), o.skirt);
            along ? b.box(L, 0.13, 0.022, m, 0.065, c + s * 0.011, 0.006) : b.box(0.022, 0.13, L, c + s * 0.011, 0.065, m, 0.006);
          }
          if (o.rail !== undefined && L > 0.7) {
            // corrimão de hospital: barra larga, suporte a cada 1,2 m, ponta virada para a parede
            b.use(sf('madeira', 0.4, 0.35), o.rail);
            const y = 0.92,
              q = c + s * 0.075;
            along ? b.box(L - 0.24, 0.13, 0.035, m, y, q, 0.012) : b.box(0.035, 0.13, L - 0.24, q, y, m, 0.012);
            b.use(sf('metal', 0.5, 0.3), 0x8d9290);
            for (let t = a0 + 0.35; t < a1 - 0.2; t += 1.2) along ? b.box(0.05, 0.07, 0.06, t, y, c + s * 0.03, 0.01) : b.box(0.06, 0.07, 0.05, c + s * 0.03, y, t, 0.01);
          }
        }
      }
      // batentes do vão (metade da parede cada sala faz a sua)
      for (const h of hs) {
        if (h.open) continue;
        const jam = 0.09;
        b.use(sf('madeira', 0.5, 0.5), 0x9aa39c);
        const y0 = h.y0 ?? 0;
        const mk = (q: number) => (along ? b.box(jam, h.y1 - y0 + jam, T + 0.05, q, (h.y1 + y0 + jam) / 2, c - s * (T / 2 - 0.025), 0.012) : b.box(T + 0.05, h.y1 - y0 + jam, jam, c - s * (T / 2 - 0.025), (h.y1 + y0 + jam) / 2, q, 0.012));
        mk(h.a - jam / 2 + 0.03);
        mk(h.b + jam / 2 - 0.03);
        const L = h.b - h.a + jam * 2 - 0.06;
        along ? b.box(L, jam, T + 0.05, (h.a + h.b) / 2, h.y1 + jam / 2 - 0.02, c - s * (T / 2 - 0.025), 0.012) : b.box(T + 0.05, jam, L, c - s * (T / 2 - 0.025), h.y1 + jam / 2 - 0.02, (h.a + h.b) / 2, 0.012);
        if (y0 > 0) along ? b.box(L, 0.05, T + 0.16, (h.a + h.b) / 2, y0, c - s * (T / 2 - 0.08), 0.012) : b.box(T + 0.16, 0.05, L, c - s * (T / 2 - 0.08), y0, (h.a + h.b) / 2, 0.012);
      }
    };
    side('n');
    side('s');
    side('e');
    side('w');
  }
  floor(r: Room, s: Surf, c: number): void {
    r.b.use(s, c);
    const T = this.wallT / 2;
    this.grid(r.b, [r.x0 - T, 0, r.z0 - T], [r.x1 - r.x0 + T * 2, 0, 0], [0, 0, r.z1 - r.z0 + T * 2], [0, 1, 0], 0.3);
  }
  ceil(r: Room, s: Surf, c: number): void {
    r.b.use(s, c);
    this.grid(r.b, [r.x0, r.h, r.z0], [r.x1 - r.x0, 0, 0], [0, 0, r.z1 - r.z0], [0, -1, 0], 0.5);
    this.solid(r.x0 - 0.1, r.h, r.z0 - 0.1, r.x1 + 0.1, r.h + 0.3, r.z1 + 0.1);
  }
  /** adesivo centrado em (x,y,z); ry = para onde olha (0 = +z). `solo` = malha própria (troca na anomalia) */
  decal(r: Room, reg: string, x: number, y: number, z: number, ry: number, w: number, h: number, o: { rx?: number; rz?: number; solo?: string; e?: number; hidden?: boolean } = {}): void {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, ry, o.rz ?? 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    r.dec.push({ r: this.atlas.reg(reg), m, w, h, e: o.e ?? 0, solo: o.solo });
    if (o.solo && o.hidden) this.hidden.add(o.solo);
  }
  private hidden = new Set<string>();
  /** objeto que se mexe / muda */
  obj(id: string, room: string, x: number, y: number, z: number, ry: number, fn: (b: Mb) => void, o: { cut?: number } = {}): Obj {
    const b = new Mb(this.tier < 1 ? 1 : 0, o.cut ?? 0.1);
    fn(b);
    const mat = dynMat();
    const mesh = new THREE.Mesh(this.convert(b.geometry()), mat);
    const g = new THREE.Group();
    g.add(mesh);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    this.scene.add(g);
    const q: Obj = { id, o: g, mesh, u: mat.u, mat, p0: g.position.clone(), r0: ry, room };
    this.objs.set(id, q);
    return q;
  }
  /** Mb → uv em metros pelo eixo da face */
  convert(g: THREE.BufferGeometry): THREE.BufferGeometry {
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      m = g.getAttribute('aM');
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const k = 1 / (SIZE[Math.round(m.getY(i) * 15)] || 1);
      const ax = Math.abs(n.getX(i)),
        ay = Math.abs(n.getY(i)),
        az = Math.abs(n.getZ(i));
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      if (ay >= ax && ay >= az) (uv[i * 2] = x * k), (uv[i * 2 + 1] = z * k);
      else if (ax >= az) (uv[i * 2] = z * k), (uv[i * 2 + 1] = y * k);
      else (uv[i * 2] = x * k), (uv[i * 2 + 1] = y * k);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }

  /* ---------------- visão e luz ---------------- */
  /** algo tapa o caminho? */
  blocked(ax: number, ay: number, az: number, bx: number, by: number, bz: number, list: Box[] = this.boxes): boolean {
    for (const b of list) if (!b.thin && !b.off && segHit(b, ax, ay, az, bx - ax, by - ay, bz - az) < 0.999) return true;
    return false;
  }
  private near(r: Room, pad = 0.6): Box[] {
    return this.boxes.filter((b) => !b.thin && b.x1 > r.x0 - pad && b.x0 < r.x1 + pad && b.z1 > r.z0 - pad && b.z0 < r.z1 + pad);
  }
  private light(r: Room, geo: THREE.BufferGeometry, list: Box[], ao: boolean): void {
    const p = geo.getAttribute('position'),
      n = geo.getAttribute('normal');
    const N = p.count;
    const L = new Uint16Array(N * 4),
      D = new Int8Array(N * 4);
    const lamps = r.lamps.slice(0, 4).map((i) => this.lamps[i]);
    const S = this.tier < 1 ? 1 : 3;
    const lb = lamps.map((l) => list.filter((b) => l.p.x < b.x0 || l.p.x > b.x1 || l.p.y < b.y0 || l.p.y > b.y1 || l.p.z < b.z0 || l.p.z > b.z1));
    const cache = new Map<string, number>();
    const R = 0.75;
    const K = this.tier < 1 ? 5 : 9;
    for (let i = 0; i < N; i++) {
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i);
      const x = p.getX(i) + nx * 0.03,
        y = p.getY(i) + ny * 0.03,
        z = p.getZ(i) + nz * 0.03;
      const key = `${(x * 50) | 0},${(y * 50) | 0},${(z * 50) | 0},${(nx * 4) | 0}${(ny * 4) | 0}${(nz * 4) | 0}`;
      const c = cache.get(key);
      if (c !== undefined) {
        for (let q = 0; q < 4; q++) (L[i * 4 + q] = L[c * 4 + q]), (D[i * 4 + q] = D[c * 4 + q]);
        continue;
      }
      cache.set(key, i);
      let occ = 1;
      if (ao) {
        let hit = 0;
        for (let q = 0; q < K; q++) {
          const f = q * 2.399963;
          const cz = 1 - ((q + 0.5) / K) * 0.85,
            s = Math.sqrt(1 - cz * cz);
          _d.set(Math.cos(f) * s, Math.sin(f) * s, cz);
          // base em volta da normal
          _n.set(nx, ny, nz);
          _a.set(Math.abs(ny) > 0.9 ? 1 : 0, Math.abs(ny) > 0.9 ? 0 : 1, 0).cross(_n).normalize();
          const bx = ny * _a.z - nz * _a.y,
            by = nz * _a.x - nx * _a.z,
            bz = nx * _a.y - ny * _a.x;
          const dx = (_a.x * _d.x + bx * _d.y + nx * _d.z) * R,
            dy = (_a.y * _d.x + by * _d.y + ny * _d.z) * R,
            dz = (_a.z * _d.x + bz * _d.y + nz * _d.z) * R;
          let t = 1;
          if (y + dy < 0 && y > 0.05) t = -y / dy;
          for (const b of list) {
            const h = segHit(b, x, y, z, dx, dy, dz);
            if (h < t && h > 0) t = h;
          }
          hit += 1 - t;
        }
        occ = Math.max(0.12, 1 - (hit / K) * 1.35);
      }
      let sx = 0,
        sy = 0,
        sz = 0;
      lamps.forEach((l, q) => {
        let v = 0;
        for (let s = 0; s < S; s++) {
          const o = S === 1 ? 0 : s - 1;
          const lx = l.p.x + (l.face === 2 ? 0 : o * l.h[0] * 0.7),
            ly = l.p.y - 0.06 + (l.face === 0 ? 0 : o * l.h[1] * 0.6),
            lz = l.p.z + (l.face === 0 ? o * l.h[1] * 0.7 : l.face === 2 ? o * l.h[0] * 0.7 : 0);
          const dx = lx - x,
            dy = ly - y,
            dz = lz - z;
          const d2 = dx * dx + dy * dy + dz * dz,
            d = Math.sqrt(d2) || 1e-3;
          const nl = (nx * dx + ny * dy + nz * dz) / d;
          if (nl <= 0) continue;
          const dn = l.down ? Math.max(0, dy / d) * l.down + (1 - l.down) : 1;
          if (dn <= 0) continue;
          let e = (l.k * nl * dn) / (0.35 + d2);
          if (e < 0.002) continue;
          for (const b of lb[q])
            if (segHit(b, x, y, z, dx, dy, dz) < 0.985) {
              e = 0;
              break;
            }
          v += e;
          sx += (dx / d) * e;
          sy += (dy / d) * e;
          sz += (dz / d) * e;
        }
        v /= S;
        // luz rebatida: um pouco em tudo que está perto da lâmpada
        const dd = Math.hypot(l.p.x - x, l.p.y - y, l.p.z - z);
        const inside = l.room === r.id ? 1 : 0.35;
        v += ((l.k * 0.05) / (1 + dd * dd * 0.09)) * occ * inside;
        L[i * 4 + q] = Math.min(65535, v * 0.5 * 65535);
      });
      const q = Math.hypot(sx, sy, sz) || 1;
      if (q < 1e-3) (sx = nx), (sy = ny), (sz = nz);
      D[i * 4] = (sx / q) * 127;
      D[i * 4 + 1] = (sy / q) * 127;
      D[i * 4 + 2] = (sz / q) * 127;
      D[i * 4 + 3] = occ * 127;
    }
    geo.setAttribute('aL', new THREE.BufferAttribute(L, 4, true));
    geo.setAttribute('aD', new THREE.BufferAttribute(D, 4, true));
  }
  private decGeo(ds: Room['dec']): THREE.BufferGeometry {
    const p: number[] = [],
      n: number[] = [],
      uv: number[] = [],
      e: number[] = [],
      ix: number[] = [];
    for (const d of ds) {
      const nu = Math.max(1, Math.ceil(d.w / 0.5)),
        nv = Math.max(1, Math.ceil(d.h / 0.5));
      const b0 = p.length / 3;
      _n.set(0, 0, 1).transformDirection(d.m);
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          _a.set((i / nu - 0.5) * d.w, (j / nv - 0.5) * d.h, 0).applyMatrix4(d.m);
          p.push(_a.x, _a.y, _a.z);
          n.push(_n.x, _n.y, _n.z);
          uv.push(d.r.u0 + ((d.r.u1 - d.r.u0) * i) / nu, d.r.v0 + ((d.r.v1 - d.r.v0) * j) / nv);
          e.push(d.e);
        }
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const a = b0 + j * (nu + 1) + i;
          ix.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aE', new THREE.Float32BufferAttribute(e, 1));
    g.setIndex(ix);
    return g;
  }
  /** junta, assa a luz (uma sala por vez, deixando a tela respirar) e põe na cena */
  async finish(step?: (k: number) => void): Promise<void> {
    const map = this.atlas.texture();
    let k = 0;
    for (const r of this.rooms.values()) {
      const list = this.near(r);
      const geo = this.convert(r.b.geometry());
      this.light(r, geo, list, true);
      const ch = r.lamps;
      const Z = MAXL - 1;
      r.u.uCh.value.set(ch[0] ?? Z, ch[1] ?? Z, ch[2] ?? Z, ch[3] ?? Z);
      ch.filter((i) => this.lamps[i].room === r.id || r.id.slice(0, 3) === this.lamps[i].room.slice(0, 3)).slice(0, NR).forEach((i, q) => {
        const l = this.lamps[i];
        r.u.uRP.value[q].set(l.p.x, l.p.y, l.p.z, i);
        r.u.uRH.value[q].set(l.h[0], l.h[1], l.face === 0 ? 2.6 : 2, l.face);
      });
      r.mesh = new THREE.Mesh(geo, roomMat(r.u));
      r.mesh.matrixAutoUpdate = false;
      this.scene.add(r.mesh);
      if (r.dec.length) {
        const mat = decalMat(map, r.u);
        const add = (ds: Room['dec'], name?: string) => {
          if (!ds.length) return;
          const g = this.decGeo(ds);
          this.light(r, g, list, false);
          const m = new THREE.Mesh(g, mat);
          m.renderOrder = 1;
          m.layers.set(1);
          this.scene.add(m);
          if (name) {
            this.solo.set(name, m);
            m.visible = !this.hidden.has(name);
          }
        };
        add(r.dec.filter((d) => !d.solo));
        for (const s of new Set(r.dec.map((d) => d.solo).filter((x): x is string => !!x))) add(r.dec.filter((d) => d.solo === s), s);
      }
      step?.(++k / this.rooms.size);
      await new Promise((ok) => setTimeout(ok, 0));
    }
  }
  /** três lâmpadas que mais iluminam o ponto → material dinâmico */
  probe(u: DynU, x: number, y: number, z: number): void {
    const best: { l: Lamp; e: number }[] = [];
    for (const l of this.lamps) {
      if (l.on < 0.02) continue;
      const d2 = (l.p.x - x) ** 2 + (l.p.y - y) ** 2 + (l.p.z - z) ** 2;
      if (d2 > 90) continue;
      let e = (l.k * l.on) / (0.6 + d2);
      if (e < 0.01) continue;
      if (this.blocked(x, y, z, l.p.x, l.p.y - 0.08, l.p.z)) e *= 0.06;
      best.push({ l, e });
    }
    best.sort((a, b) => b.e - a.e);
    for (let i = 0; i < 3; i++) {
      const c = u.uDC.value[i],
        q = best[i];
      if (!q) {
        c.multiplyScalar(0.6);
        continue;
      }
      const d2 = (q.l.p.x - x) ** 2 + (q.l.p.y - y) ** 2 + (q.l.p.z - z) ** 2;
      const f = (q.e * (0.6 + d2)) / q.l.k;
      _a.set(q.l.col.r, q.l.col.g, q.l.col.b).multiplyScalar(f * q.l.k);
      if (u.uDP.value[i].distanceToSquared(q.l.p) > 0.01) {
        u.uDP.value[i].copy(q.l.p);
        c.copy(_a);
      } else c.lerp(_a, 0.5);
    }
  }
  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((q) => q.dispose());
    });
    this.atlas.dispose();
  }
}

/** folha de desenhos (cartaz, placa, mural): uma textura só */
export class Atlas {
  readonly cv = document.createElement('canvas');
  private x: CanvasRenderingContext2D;
  private regs = new Map<string, Reg>();
  private cx = 0;
  private cy = 0;
  private rh = 0;
  private k: number;
  private tx: THREE.CanvasTexture | null = null;
  /** `size` = pixels de verdade; `virt` = medida em que os desenhos são feitos */
  constructor(
    size: number,
    private virt: number,
  ) {
    this.cv.width = this.cv.height = size;
    this.x = this.cv.getContext('2d')!;
    this.k = size / virt;
  }
  private todo: { id: string; w: number; h: number; draw: (x: CanvasRenderingContext2D, w: number, h: number) => void }[] = [];
  add(id: string, w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void): void {
    this.todo.push({ id, w, h, draw });
  }
  /** arruma em prateleiras, do mais alto para o mais baixo */
  private pack(): void {
    for (const q of this.todo.splice(0).sort((a, b) => b.h - a.h)) this.put(q.id, q.w, q.h, q.draw);
  }
  private put(id: string, w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void): void {
    if (this.cx + w + 8 > this.virt) {
      this.cx = 0;
      this.cy += this.rh + 8;
      this.rh = 0;
    }
    if (this.cy + h > this.virt) throw new Error('atlas cheio: ' + id);
    const X = this.x;
    X.save();
    X.scale(this.k, this.k);
    X.translate(this.cx + 4, this.cy + 4);
    X.beginPath();
    X.rect(0, 0, w, h);
    X.clip();
    draw(X, w, h);
    X.restore();
    const V = this.virt;
    this.regs.set(id, { u0: (this.cx + 4.5) / V, u1: (this.cx + 3.5 + w) / V, v0: 1 - (this.cy + 3.5 + h) / V, v1: 1 - (this.cy + 4.5) / V });
    this.cx += w + 8;
    this.rh = Math.max(this.rh, h);
  }
  has = (id: string): boolean => this.regs.has(id);
  reg(id: string): Reg {
    if (this.todo.length) this.pack();
    const r = this.regs.get(id);
    if (!r) throw new Error('sem desenho ' + id);
    return r;
  }
  texture(): THREE.CanvasTexture {
    if (this.tx) return this.tx;
    const t = new THREE.CanvasTexture(this.cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return (this.tx = t);
  }
  dispose(): void {
    this.tx?.dispose();
    this.cv.width = this.cv.height = 0;
  }
}
