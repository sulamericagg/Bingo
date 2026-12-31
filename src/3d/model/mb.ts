/* ============================================================
 *  MODELAGEM — construtor de malha das máquinas (indexado, sem cópias intermediárias).
 *  Tudo cai em até 3 malhas por peça rígida: sólido, vidro e adesivos (ver mats.ts).
 *   - caixa com chanfro de luz contínua e quina lascada; torno; tubo; chapa extrudada com furos;
 *     casca livre com vinco automático; cabine oca com janelas de verdade (cabin.ts);
 *   - pilha de transformações, espelho (both) e deformação (warp) com normais corretas;
 *   - `lo` = nível de longe/celular fraco: menos segmentos, sem peças miúdas (fine).
 *  Eixos: +z frente, +y cima, +x lado ESQUERDO da máquina (o do motorista). Metros.
 * ============================================================ */
import * as THREE from 'three';
import { detectInitialTier } from '../../core/quality';
import { lod } from './level';
import { decalMat, regionOf, TALL, type Region } from './decals';
import { glassMat, S, solidMat, type Surf } from './mats';

export type P2 = [number, number];
export type P3 = [number, number, number];
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _col = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _one = new THREE.Vector3(1, 1, 1);
const TAU = Math.PI * 2;

class Buf {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  m: number[] = [];
  i: number[] = [];
  get empty(): boolean {
    return !this.i.length;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    const k = this.p.length / 3;
    const n8 = new Int8Array(k * 4);
    for (let i = 0; i < k; i++) for (let q = 0; q < 3; q++) n8[i * 4 + q] = Math.round(Math.max(-1, Math.min(1, this.n[i * 3 + q])) * 127);
    const ib = new THREE.InterleavedBuffer(n8, 4);
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true));
    const c16 = new Uint16Array(k * 4);
    for (let i = 0; i < c16.length; i++) c16[i] = Math.round(Math.max(0, Math.min(1, this.c[i])) * 65535);
    g.setAttribute('color', new THREE.BufferAttribute(c16, 4, true));
    const m8 = new Uint8Array(k * 4);
    for (let i = 0; i < m8.length; i++) m8[i] = Math.round(Math.max(0, Math.min(1, this.m[i])) * 255);
    g.setAttribute('aM', new THREE.BufferAttribute(m8, 4, true));
    g.setIndex(k > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    g.computeBoundingSphere();
    return g;
  }
}

export interface Mud {
  /** até aqui é barro cheio… */
  y0: number;
  /** …e aqui acaba */
  y1: number;
  k: number;
}

export class Mb {
  readonly lo: boolean;
  private solid = new Buf();
  private glassB = new Buf();
  private buf = this.solid;
  private dq: { p: number[]; uv: number[]; n: number[]; i: number[] } = { p: [], uv: [], n: [], i: [] };
  readonly M = new THREE.Matrix4();
  private N = new THREE.Matrix3();
  private neg = false;
  private st: { M: THREE.Matrix4; neg: boolean }[] = [];
  /** deforma o ponto (no referencial da peça, antes da transformação): y,z,x livres */
  warp: ((v: THREE.Vector3) => void) | null = null;
  mud: Mud | null = null;
  private cr = 1;
  private cg = 1;
  private cb = 1;
  private ca = 0;
  private sf: Surf = S.paint;
  /** desgaste extra nas quinas (chanfros) */
  edge = 0.42;
  /** silhueta de longe: sem miudezas, sem vidro/adesivo separados, poucos lados */
  readonly far: boolean;
  /** lvl 0 = completo, 1 = médio (~20%), 2 = silhueta; cut = tamanho (m) do que some de longe */
  constructor(lvl: 0 | 1 | 2, private cut = 0.16) {
    this.lo = lvl > 0;
    this.far = lvl === 2;
  }

  /* ---------------- estado ---------------- */
  /** superfície + cor das próximas peças */
  use(s: Surf, color: number, glow = 0): this {
    this.sf = s;
    this.buf = this.solid;
    _col.setHex(color);
    this.cr = _col.r;
    this.cg = _col.g;
    this.cb = _col.b;
    this.ca = glow;
    return this;
  }
  /** vidro (a = opacidade de frente) */
  glass(color = 0x9fc4cc, a = 0.2): this {
    if (this.far) return this.use(S.chrome, 0x46565f);
    this.sf = S.chrome;
    this.buf = this.glassB;
    _col.setHex(color);
    this.cr = _col.r;
    this.cg = _col.g;
    this.cb = _col.b;
    this.ca = a;
    return this;
  }
  /** luz: lâmpada/lanterna acesa */
  light(color: number, k = 1): this {
    return this.use(S.plastic, color, k);
  }
  /** roda fn num referencial local */
  at(x: number, y: number, z: number, fn: (b: this) => void, rx = 0, ry = 0, rz = 0): this {
    this.st.push({ M: this.M.clone(), neg: this.neg });
    this.M.multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'XYZ')), _one));
    this.N.getNormalMatrix(this.M);
    fn(this);
    this.pop();
    return this;
  }
  /** roda fn nos dois lados (o lado −x é espelhado) */
  both(fn: (b: this) => void): this {
    fn(this);
    this.st.push({ M: this.M.clone(), neg: this.neg });
    this.M.multiply(_m.makeScale(-1, 1, 1));
    this.neg = !this.neg;
    this.N.getNormalMatrix(this.M);
    fn(this);
    this.pop();
    return this;
  }
  private pop(): void {
    const s = this.st.pop()!;
    this.M.copy(s.M);
    this.neg = s.neg;
    this.N.getNormalMatrix(this.M);
  }
  /** só no nível alto e de perto (parafusos, mangueiras, frisos) */
  fine(fn: (b: this) => void): this {
    if (!this.lo) fn(this);
    return this;
  }
  /** onde um ponto (ou direção, w = 0) deste referencial cai no modelo */
  mark(x: number, y: number, z: number, w: 0 | 1 = 1): P3 {
    if (w) _p.set(x, y, z).applyMatrix4(this.M);
    else _p.set(x, y, z).transformDirection(this.M);
    return [_p.x, _p.y, _p.z];
  }
  seg(n: number): number {
    return this.far ? Math.max(4, Math.min(8, Math.round(n * 0.27))) : this.lo ? Math.max(5, Math.round(n * 0.45)) : n;
  }

  /* ---------------- vértices ---------------- */
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, wear = 0): number {
    _p.set(x, y, z);
    _n.set(nx, ny, nz);
    if (this.warp) {
      // normal pela jacobiana numérica da deformação (duas tangentes)
      const h = 1e-3;
      if (Math.abs(nx) < 0.7) _a.set(0, nz, -ny).normalize();
      else _a.set(nz, 0, -nx).normalize();
      _b.crossVectors(_n, _a);
      const t1x = x + _a.x * h, t1y = y + _a.y * h, t1z = z + _a.z * h;
      const t2x = x + _b.x * h, t2y = y + _b.y * h, t2z = z + _b.z * h;
      this.warp(_p);
      _a.set(t1x, t1y, t1z);
      this.warp(_a);
      _b.set(t2x, t2y, t2z);
      this.warp(_b);
      _n.crossVectors(_a.sub(_p), _b.sub(_p)).normalize();
    }
    _p.applyMatrix4(this.M);
    _n.applyMatrix3(this.N).normalize();
    const B = this.buf;
    const id = B.p.length / 3;
    B.p.push(_p.x, _p.y, _p.z);
    B.n.push(_n.x, _n.y, _n.z);
    B.c.push(this.cr, this.cg, this.cb, this.ca);
    const s = this.sf;
    let mud = s[3];
    const w = this.mud;
    if (w && !this.ca) {
      const t = Math.max(0, Math.min(1, (w.y1 - _p.y) / (w.y1 - w.y0)));
      mud = Math.max(mud, w.k * t * t * (3 - 2 * t) * (_n.y > 0.6 ? 1.12 : 1));
    }
    B.m.push(s[0], s[1], s[2] + wear, Math.min(1, mud));
    return id;
  }
  /** um vértice com superfície, cor e normal próprias (malha pronta de fora, ligada com `tri`) */
  ponto(s: Surf, c: THREE.Color, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    this.sf = s;
    this.buf = this.solid;
    this.cr = c.r;
    this.cg = c.g;
    this.cb = c.b;
    this.ca = 0;
    return this.vert(x, y, z, nx, ny, nz, 0);
  }
  tri(a: number, b: number, c: number): void {
    if (this.neg) this.buf.i.push(a, c, b);
    else this.buf.i.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /* ---------------- caixa chanfrada ---------------- */
  /** centro (x,y,z); r = chanfro (a normal corre de face a face: parece arredondado) */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.02, rx = 0, ry = 0, rz = 0): this {
    if (this.far) {
      const mx = Math.max(w, h, d);
      if (mx < this.cut * 1.7 || w + h + d - mx - Math.min(w, h, d) < this.cut * 0.42) return this;
      r = 0;
    }
    if (rx || ry || rz) return this.at(x, y, z, () => this.box(w, h, d, 0, 0, 0, r), rx, ry, rz);
    const H = [w / 2, h / 2, d / 2];
    const mn = Math.min(w, h, d);
    r = Math.min(r, mn * 0.45);
    if (this.lo && r < 0.03) r = 0;
    const C = [x, y, z];
    const nn = [0, 0, 0];
    const pp = [0, 0, 0];
    // vértice da face `ax` no canto (sx,sy,sz)
    const cv = (ax: number, s: number[], wear: number) => {
      for (let q = 0; q < 3; q++) {
        nn[q] = q === ax ? s[q] : 0;
        pp[q] = C[q] + s[q] * (q === ax ? H[q] : H[q] - r);
      }
      return this.vert(pp[0], pp[1], pp[2], nn[0], nn[1], nn[2], wear);
    };
    const signs: number[][] = [];
    for (let i = 0; i < 8; i++) signs.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
    for (let ax = 0; ax < 3; ax++)
      for (const s of [1, -1]) {
        const u = (ax + 1) % 3;
        const v = (ax + 2) % 3;
        const at = (a: number, b: number) => {
          const g = [0, 0, 0];
          g[ax] = s;
          g[u] = a;
          g[v] = b;
          return cv(ax, g, 0);
        };
        const f = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
        if (s > 0) this.quad(f[0], f[1], f[2], f[3]);
        else this.quad(f[0], f[3], f[2], f[1]);
      }
    if (r <= 0) return this;
    // quina larga lasca menos (senão vira uma faixa descascada)
    const E = this.edge * Math.min(1, (0.018 / r) ** 1.2);
    const ev = [0, 1, 2].map((ax) => signs.map((s) => cv(ax, s, E)));
    const ix = (s: number[]) => (s[0] > 0 ? 1 : 0) | (s[1] > 0 ? 2 : 0) | (s[2] > 0 ? 4 : 0);
    // 12 arestas
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3;
      const v = (ax + 2) % 3;
      for (const su of [1, -1])
        for (const sv of [1, -1]) {
          const A = [0, 0, 0];
          const B = [0, 0, 0];
          A[u] = B[u] = su;
          A[v] = B[v] = sv;
          A[ax] = -1;
          B[ax] = 1;
          const a0 = ev[u][ix(A)];
          const a1 = ev[u][ix(B)];
          const b0 = ev[v][ix(A)];
          const b1 = ev[v][ix(B)];
          if (su * sv > 0) this.quad(a0, b0, b1, a1);
          else this.quad(a0, a1, b1, b0);
        }
    }
    for (const s of signs) {
      const k = ix(s);
      if (s[0] * s[1] * s[2] > 0) this.tri(ev[0][k], ev[1][k], ev[2][k]);
      else this.tri(ev[0][k], ev[2][k], ev[1][k]);
    }
    return this;
  }

  /* ---------------- torno ---------------- */
  /** perfil [raio, posição] ao longo do eixo; vinco acima de ~35°. arc < 2π = parcial */
  lathe(prof: P2[], axis: 'x' | 'y' | 'z', x: number, y: number, z: number, seg = 16, wear = 0): this {
    if (this.far) {
      let mr = 0;
      for (const p of prof) mr = Math.max(mr, p[0]);
      if (mr * 2 < this.cut * 0.6) return this;
      prof = thin(prof, this.cut * 0.14);
    }
    const n = this.seg(seg);
    const L = prof.length;
    // sentido: perfil tem que ir com o "fora" à direita; calcula normais 2D por trecho
    const sn: P2[] = [];
    for (let i = 0; i < L - 1; i++) {
      const dr = prof[i + 1][0] - prof[i][0];
      const dh = prof[i + 1][1] - prof[i][1];
      const l = Math.hypot(dr, dh) || 1;
      sn.push([dh / l, -dr / l]);
    }
    const put = (r: number, h: number, nr: number, nh: number, a: number) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      if (axis === 'y') return this.vert(x + r * s, y + h, z + r * c, nr * s, nh, nr * c, wear);
      if (axis === 'x') return this.vert(x + h, y + r * c, z + r * s, nh, nr * c, nr * s, wear);
      return this.vert(x + r * c, y + r * s, z + h, nr * c, nr * s, nh, wear);
    };
    const ring = (r: number, h: number, nr: number, nh: number) => {
      const o: number[] = [];
      for (let j = 0; j <= n; j++) o.push(put(r, h, nr, nh, (j / n) * TAU));
      return o;
    };
    let prev: number[] | null = null;
    for (let i = 0; i < L - 1; i++) {
      const a = sn[i];
      const avg = (q: P2 | undefined): P2 => {
        if (!q || q[0] * a[0] + q[1] * a[1] < 0.8) return a;
        const l = Math.hypot(q[0] + a[0], q[1] + a[1]);
        return [(q[0] + a[0]) / l, (q[1] + a[1]) / l];
      };
      const n0 = avg(sn[i - 1]);
      const n1 = avg(sn[i + 1]);
      const r0: number[] = prev && n0 !== a ? prev : ring(prof[i][0], prof[i][1], n0[0], n0[1]);
      const r1 = ring(prof[i + 1][0], prof[i + 1][1], n1[0], n1[1]);
      for (let j = 0; j < n; j++) {
        if (prof[i][0] > 1e-5) this.tri(r0[j], r0[j + 1], r1[j + 1]);
        if (prof[i + 1][0] > 1e-5) this.tri(r0[j], r1[j + 1], r1[j]);
      }
      prev = r1;
    }
    return this;
  }
  /** cilindro chanfrado centrado em (x,y,z) */
  cyl(r: number, len: number, axis: 'x' | 'y' | 'z', x = 0, y = 0, z = 0, seg = 16, bev = 0.012, r2 = r): this {
    const h = len / 2;
    const b = this.lo ? 0 : Math.min(bev, r * 0.4, r2 * 0.4 || 1, len * 0.4);
    if (b <= 0) return this.lathe([[0, -h], [r, -h], [r2, h], [0, h]], axis, x, y, z, seg);
    return this.lathe([[0, -h], [r - b, -h], [r, -h + b], [r2, h - b], [r2 - b, h], [0, h]], axis, x, y, z, seg);
  }
  /** cano: parede de fora, de dentro e bocas */
  pipe(r: number, ri: number, len: number, axis: 'x' | 'y' | 'z', x = 0, y = 0, z = 0, seg = 16): this {
    const h = len / 2;
    return this.lathe([[ri, h], [ri, -h], [r, -h], [r, h], [ri, h]], axis, x, y, z, seg);
  }
  ball(r: number, x = 0, y = 0, z = 0, seg = 12, sx = 1, sy = 1, sz = 1): this {
    if (this.far && r * 2 * Math.max(sx, sy, sz) < this.cut) return this;
    const w = this.warp;
    const n = this.seg(seg);
    const pr: P2[] = [];
    const k = Math.max(3, n >> 1);
    for (let i = 0; i <= k; i++) {
      const a = -Math.PI / 2 + (i / k) * Math.PI;
      pr.push([i === 0 || i === k ? 0 : Math.cos(a) * r, Math.sin(a) * r]);
    }
    if (sx === 1 && sy === 1 && sz === 1) return this.lathe(pr, 'y', x, y, z, seg);
    this.warp = (v) => {
      v.set(x + (v.x - x) * sx, y + (v.y - y) * sy, z + (v.z - z) * sz);
      w?.(v);
    };
    this.lathe(pr, 'y', x, y, z, seg);
    this.warp = w;
    return this;
  }
  /** barra entre dois pontos */
  bar(a: P3, b: P3, r: number, seg = 8): this {
    return this.tube([a, b], r, seg, 1);
  }
  /** tubo/mangueira por pontos (curva suave). sub = trechos entre pontos */
  tube(pts: P3[], r: number, radial = 8, sub = 5, caps = true): this {
    if (this.far && r * 2 < this.cut * 0.3) return this;
    const rad = this.far ? 3 : this.lo ? Math.max(4, Math.round(radial * 0.6)) : radial;
    const V = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    let path = V;
    if (V.length > 2) path = new THREE.CatmullRomCurve3(V, false, 'centripetal').getPoints((V.length - 1) * (this.far ? 1 : this.lo ? Math.max(1, sub >> 1) : sub));
    const T = new THREE.Vector3();
    const U = new THREE.Vector3();
    const W = new THREE.Vector3();
    let prev: number[] | null = null;
    const rings: number[][] = [];
    for (let i = 0; i < path.length; i++) {
      T.subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
      if (i === 0) U.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0);
      U.addScaledVector(T, -U.dot(T)).normalize();
      W.crossVectors(T, U);
      const ring: number[] = [];
      for (let j = 0; j <= rad; j++) {
        const a = (j / rad) * TAU;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const nx = U.x * c + W.x * s;
        const ny = U.y * c + W.y * s;
        const nz = U.z * c + W.z * s;
        const p = path[i];
        ring.push(this.vert(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz));
      }
      if (prev) for (let j = 0; j < rad; j++) this.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]);
      prev = ring;
      rings.push(ring);
      if (caps && (i === 0 || i === path.length - 1)) {
        const s = i === 0 ? -1 : 1;
        const p = path[i];
        const c0 = this.vert(p.x, p.y, p.z, T.x * s, T.y * s, T.z * s);
        const cr: number[] = [];
        for (let j = 0; j <= rad; j++) {
          const a = (j / rad) * TAU;
          cr.push(this.vert(p.x + (U.x * Math.cos(a) + W.x * Math.sin(a)) * r, p.y + (U.y * Math.cos(a) + W.y * Math.sin(a)) * r, p.z + (U.z * Math.cos(a) + W.z * Math.sin(a)) * r, T.x * s, T.y * s, T.z * s));
        }
        for (let j = 0; j < rad; j++) s > 0 ? this.tri(c0, cr[j], cr[j + 1]) : this.tri(c0, cr[j + 1], cr[j]);
      }
    }
    return this;
  }

  /* ---------------- chapa extrudada (contorno no plano ZY, espessura em X) ---------------- */
  /** poly = [z, y][]; holes = janelas; bev = chanfro nas duas faces */
  plate(poly: P2[], th: number, x = 0, y = 0, z = 0, bev = 0.012, holes: P2[][] = []): this {
    if (this.far) {
      const xs = poly.map((p) => p[0]);
      const ys = poly.map((p) => p[1]);
      const pw = Math.max(...xs) - Math.min(...xs);
      const ph = Math.max(...ys) - Math.min(...ys);
      if (Math.max(pw, ph) < this.cut * 1.7) return this;
      poly = thin([...poly, poly[0]], this.cut * 0.14).slice(0, -1);
      holes = holes.filter((h) => h.length > 3).map((h) => thin([...h, h[0]], this.cut * 0.14).slice(0, -1));
      if (poly.length < 3) return this;
    }
    const cont = poly.map(([a, b]) => new THREE.Vector2(a, b));
    if (THREE.ShapeUtils.area(cont) < 0) cont.reverse();
    const hs = holes.map((h) => {
      const v = h.map(([a, b]) => new THREE.Vector2(a, b));
      if (THREE.ShapeUtils.area(v) > 0) v.reverse();
      return v;
    });
    const b = this.lo ? 0 : Math.min(bev, th * 0.45);
    const inset = (c: THREE.Vector2[]) => {
      const n = c.length;
      const nor: P2[] = [];
      for (let i = 0; i < n; i++) {
        const p = c[i];
        const q = c[(i + 1) % n];
        const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        nor.push([(q.y - p.y) / l, -(q.x - p.x) / l]);
      }
      const out = c.map((p, i) => {
        const a = nor[(i + n - 1) % n];
        const d = nor[i];
        const k = b / Math.max(0.35, 1 + a[0] * d[0] + a[1] * d[1]);
        return new THREE.Vector2(p.x - (a[0] + d[0]) * k, p.y - (a[1] + d[1]) * k);
      });
      return { nor, out };
    };
    const all = [cont, ...hs].map((c) => ({ c, ...inset(c) }));
    const tris = THREE.ShapeUtils.triangulateShape(all[0].out, all.slice(1).map((a) => a.out));
    const flat: THREE.Vector2[] = all.flatMap((a) => a.out);
    // faces: contorno (z,y) anti-horário visto de −x… normal +x pede ordem trocada
    for (const s of [1, -1]) {
      const id = flat.map((p) => this.vert(x + (s * th) / 2, y + p.y, z + p.x, s, 0, 0));
      for (const t of tris) s > 0 ? this.tri(id[t[0]], id[t[2]], id[t[1]]) : this.tri(id[t[0]], id[t[1]], id[t[2]]);
    }
    const E = this.edge * (b > 0 ? Math.min(1, (0.018 / b) ** 1.2) : 1);
    for (const { c, nor, out } of all) {
      const n = c.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const d = nor[i];
        const smooth = (o: P2): P2 => {
          if (o[0] * d[0] + o[1] * d[1] < 0.75) return d;
          const l = Math.hypot(o[0] + d[0], o[1] + d[1]);
          return [(o[0] + d[0]) / l, (o[1] + d[1]) / l];
        };
        const n0 = smooth(nor[(i + n - 1) % n]);
        const n1 = smooth(nor[j]);
        const h = th / 2 - b;
        const v = (p: THREE.Vector2, sx: number, nn: P2, w: number) => this.vert(x + sx, y + p.y, z + p.x, 0, nn[1], nn[0], w);
        const a0 = v(c[i], h, n0, 0);
        const a1 = v(c[j], h, n1, 0);
        const b0 = v(c[i], -h, n0, 0);
        const b1 = v(c[j], -h, n1, 0);
        this.quad(a0, a1, b1, b0);
        if (b > 0)
          for (const s of [1, -1]) {
            const e0 = v(c[i], s * h, n0, E);
            const e1 = v(c[j], s * h, n1, E);
            const f0 = this.vert(x + (s * th) / 2, y + out[i].y, z + out[i].x, s, 0, 0, E);
            const f1 = this.vert(x + (s * th) / 2, y + out[j].y, z + out[j].x, s, 0, 0, E);
            s > 0 ? this.quad(e0, f0, f1, e1) : this.quad(e0, e1, f1, f0);
          }
      }
    }
    return this;
  }

  /** chapa deitada: contorno em planta [x, z][], espessura em Y */
  plan(poly: P2[], th: number, x = 0, y = 0, z = 0, bev = 0.012, holes: P2[][] = []): this {
    const f = (p: P2[]) => p.map(([a, b]) => [b, -a] as P2);
    return this.at(x, y, z, () => this.plate(f(poly), th, 0, 0, 0, bev, holes.map(f)), 0, 0, Math.PI / 2);
  }
  /** chapa em pé de frente: contorno [x, y][], espessura em Z */
  face(poly: P2[], th: number, x = 0, y = 0, z = 0, bev = 0.012, holes: P2[][] = []): this {
    const f = (p: P2[]) => p.map(([a, b]) => [-a, b] as P2);
    return this.at(x, y, z, () => this.plate(f(poly), th, 0, 0, 0, bev, holes.map(f)), 0, -Math.PI / 2, 0);
  }

  /* ---------------- malha livre (normais com vinco) ---------------- */
  /** pos = [x,y,z…], idx = triângulos; normais suaves até `crease` graus. closed = vira para fora sozinho */
  raw(pos: number[], idx: number[], crease = 35, closed = false, wear?: (x: number, y: number, z: number) => number): this {
    const nT = idx.length / 3;
    const fn = new Float32Array(nT * 3);
    let vol = 0;
    for (let t = 0; t < nT; t++) {
      _a.fromArray(pos, idx[t * 3] * 3);
      _b.fromArray(pos, idx[t * 3 + 1] * 3);
      _c.fromArray(pos, idx[t * 3 + 2] * 3);
      if (closed) vol += _a.x * (_b.y * _c.z - _b.z * _c.y) + _a.y * (_b.z * _c.x - _b.x * _c.z) + _a.z * (_b.x * _c.y - _b.y * _c.x);
      _b.sub(_a);
      _c.sub(_a);
      _n.crossVectors(_b, _c);
      fn[t * 3] = _n.x;
      fn[t * 3 + 1] = _n.y;
      fn[t * 3 + 2] = _n.z;
    }
    const flip = closed && vol < 0;
    if (flip) for (let i = 0; i < fn.length; i++) fn[i] = -fn[i];
    const adj: number[][] = [];
    for (let i = 0; i < idx.length; i++) (adj[idx[i]] ??= []).push((i / 3) | 0);
    const cs = Math.cos((crease * Math.PI) / 180);
    const made = new Map<string, number>();
    const len = (t: number) => Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]);
    const out: number[] = [];
    for (let i = 0; i < idx.length; i++) {
      const t = (i / 3) | 0;
      const lt = len(t);
      if (lt < 1e-12) {
        out.push(-1);
        continue;
      }
      let nx = 0;
      let ny = 0;
      let nz = 0;
      for (const o of adj[idx[i]]) {
        const lo = len(o);
        if (lo < 1e-12) continue;
        const d = (fn[o * 3] * fn[t * 3] + fn[o * 3 + 1] * fn[t * 3 + 1] + fn[o * 3 + 2] * fn[t * 3 + 2]) / (lo * lt);
        if (d >= cs) {
          nx += fn[o * 3];
          ny += fn[o * 3 + 1];
          nz += fn[o * 3 + 2];
        }
      }
      const l = Math.hypot(nx, ny, nz) || 1;
      const k = idx[i] + ':' + Math.round((nx / l) * 40) + ',' + Math.round((ny / l) * 40) + ',' + Math.round((nz / l) * 40);
      let id = made.get(k);
      if (id === undefined) {
        const p = idx[i] * 3;
        id = this.vert(pos[p], pos[p + 1], pos[p + 2], nx / l, ny / l, nz / l, wear ? wear(pos[p], pos[p + 1], pos[p + 2]) : 0);
        made.set(k, id);
      }
      out.push(id);
    }
    for (let i = 0; i < out.length; i += 3) {
      if (out[i] < 0 || out[i + 1] < 0 || out[i + 2] < 0) continue;
      if (flip) this.tri(out[i], out[i + 2], out[i + 1]);
      else this.tri(out[i], out[i + 1], out[i + 2]);
    }
    return this;
  }
  /** seções fechadas ligadas entre si (lataria, capô, carenagem); tampas nas pontas */
  loft(sec: P3[][], crease = 32, caps = true): this {
    if (this.far) {
      if (sec.length > 3) sec = sec.filter((_, i) => i % 2 === 0 || i === sec.length - 1);
      if (sec[0].length > 9) sec = sec.map((q) => q.filter((_, i) => i % 2 === 0));
      crease = Math.max(crease, 50);
    }
    const pos: number[] = [];
    const idx: number[] = [];
    const n = sec[0].length;
    for (const s of sec) for (const p of s) pos.push(p[0], p[1], p[2]);
    for (let i = 0; i < sec.length - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = i * n + j;
        const b = i * n + ((j + 1) % n);
        idx.push(a, b, b + n, a, b + n, a + n);
      }
    if (caps)
      for (const e of [0, sec.length - 1]) {
        const s = sec[e];
        // tampa: triangula no plano dominante
        const c: P3 = [0, 0, 0];
        for (const p of s) for (let q = 0; q < 3; q++) c[q] += p[q] / n;
        const base = pos.length / 3;
        pos.push(c[0], c[1], c[2]);
        for (let j = 0; j < n; j++) {
          const a = e * n + j;
          const b = e * n + ((j + 1) % n);
          e === 0 ? idx.push(base, b, a) : idx.push(base, a, b);
        }
      }
    return this.raw(pos, idx, crease, caps);
  }
  /** superfície paramétrica aberta (nu×nv); two = também por dentro (afastada `two` metros) */
  surf(f: (u: number, v: number) => P3, nu: number, nv: number, o: { two?: number; flip?: boolean; crease?: number; wear?: (x: number, y: number, z: number) => number } = {}): this {
    if (this.far) {
      nu = Math.max(1, nu > 3 ? Math.ceil(nu / 2) : nu);
      nv = Math.max(1, nv > 3 ? Math.ceil(nv / 2) : nv);
      if (o.two) o = { ...o, two: 0 };
    }
    const grid: P3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const r: P3[] = [];
      for (let j = 0; j <= nv; j++) r.push(f(i / nu, j / nv));
      grid.push(r);
    }
    const pos: number[] = [];
    const idx: number[] = [];
    const W = nv + 1;
    for (const r of grid) for (const p of r) pos.push(p[0], p[1], p[2]);
    const fl = !!o.flip;
    const q = (a: number, b: number, c: number, d: number) => (fl ? idx.push(a, d, c, a, c, b) : idx.push(a, b, c, a, c, d));
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = i * W + j;
        q(a, a + W, a + W + 1, a + 1);
      }
    if (o.two) {
      // casca com espessura: normais do ponto médio e volta pelo lado de dentro + bordas
      const base = pos.length / 3;
      const nn = new Float32Array(pos.length);
      for (let i = 0; i < idx.length; i += 3) {
        _a.fromArray(pos, idx[i] * 3);
        _b.fromArray(pos, idx[i + 1] * 3).sub(_a);
        _c.fromArray(pos, idx[i + 2] * 3).sub(_a);
        _b.cross(_c);
        for (let k = 0; k < 3; k++) {
          nn[idx[i + k] * 3] += _b.x;
          nn[idx[i + k] * 3 + 1] += _b.y;
          nn[idx[i + k] * 3 + 2] += _b.z;
        }
      }
      for (let i = 0; i < base; i++) {
        const l = Math.hypot(nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]) || 1;
        for (let k = 0; k < 3; k++) pos.push(pos[i * 3 + k] - (nn[i * 3 + k] / l) * o.two);
      }
      const n0 = idx.length;
      for (let i = 0; i < n0; i += 3) idx.push(idx[i] + base, idx[i + 2] + base, idx[i + 1] + base);
      // borda: vira para longe do miolo da casca
      const rim = (a: number, b: number, inn: number) => {
        _a.fromArray(pos, b * 3).sub(_b.fromArray(pos, a * 3));
        _c.fromArray(pos, (a + base) * 3).sub(_b);
        _n.crossVectors(_a, _c);
        _c.fromArray(pos, inn * 3).sub(_b);
        if (_n.dot(_c) < 0) idx.push(a, b, b + base, a, b + base, a + base);
        else idx.push(a, b + base, b, a, a + base, b + base);
      };
      for (let j = 0; j < nv; j++) {
        rim(j, j + 1, W + j);
        rim(nu * W + j, nu * W + j + 1, (nu - 1) * W + j);
      }
      for (let i = 0; i < nu; i++) {
        rim(i * W, (i + 1) * W, i * W + 1);
        rim(i * W + nv, (i + 1) * W + nv, i * W + nv - 1);
      }
    }
    return this.raw(pos, idx, o.crease ?? 35, false, o.wear);
  }

  /* ---------------- adesivos ---------------- */
  /** retângulo do atlas centrado em (x,y,z), virado para +z local e girado ry (0 frente, π/2 = lado +x) */
  /** onde foram coladas as placas: quem quiser põe o próprio texto por cima */
  readonly plates: { p: P3; up: P3; out: P3; w: number; h: number }[] = [];
  decal(r: Region, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): this {
    if (this.far) return this;
    const R = regionOf(r);
    const D = this.dq;
    _m.compose(_a.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _one);
    if (r === 'plate') {
      const T = _m.clone().premultiply(this.M);
      const d = (i: number): P3 => { const v = new THREE.Vector3().setFromMatrixColumn(T, i).normalize(); return [v.x, v.y, v.z]; };
      this.plates.push({ p: [T.elements[12], T.elements[13], T.elements[14]], up: d(1), out: d(2), w, h });
    }
    const id = D.p.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      _p.set((u - 0.5) * w, (v - 0.5) * h, 0).applyMatrix4(_m).applyMatrix4(this.M);
      D.p.push(_p.x, _p.y, _p.z);
      D.uv.push(R[0] + u * R[2], 1 - (R[1] + (1 - v) * R[3]) / TALL);
      _n.set(0, 0, 1).transformDirection(_m).applyMatrix3(this.N).normalize();
      D.n.push(_n.x, _n.y, _n.z);
    }
    D.i.push(id, id + 1, id + 2, id, id + 2, id + 3);
    return this;
  }
  /** o mesmo adesivo nos dois lados (x = distância do centro), sem espelhar o texto */
  decals2(r: Region, w: number, h: number, x: number, y: number, z: number, rx = 0): this {
    return this.decal(r, w, h, x, y, z, Math.PI / 2, rx).decal(r, w, h, -x, y, z, -Math.PI / 2, rx);
  }

  /* ---------------- montagem ---------------- */
  build(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    if (!this.solid.empty) {
      const m = new THREE.Mesh(this.solid.geometry(), solidMat());
      m.castShadow = true;
      m.receiveShadow = !this.lo;
      out.push(m);
    }
    if (!this.glassB.empty) out.push(noShadow(new THREE.Mesh(this.glassB.geometry(), glassMat()), 1));
    if (this.dq.p.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.dq.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.dq.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.dq.uv, 2));
      g.setIndex(this.dq.i);
      out.push(noShadow(new THREE.Mesh(g, decalMat()), 0));
    }
    return out;
  }
  /** só a geometria sólida (instâncias, montes de terra) */
  geometry(): THREE.BufferGeometry {
    return this.solid.geometry();
  }
}
/** vidro e adesivo não fazem sombra — o jogo liga castShadow em tudo; aqui fica travado */
function noShadow<T extends THREE.Mesh>(m: T, order: number): T {
  Object.defineProperty(m, 'castShadow', { get: () => false, set: () => undefined, configurable: true });
  m.renderOrder = order;
  return m;
}

/** distâncias de troca (m): completo → médio (~20%) → silhueta */
export const FAR_M = 30;
/** aparelho médio: o completo só de bem perto (o mais forte segura até mais longe) */
const nearK = (): number => (detectInitialTier() >= 3 ? 1 : 0.5);
/** níveis de detalhe de uma peça; a malha de longe não faz sombra (a sombra some antes do modelo) */
export function levels(make: (lvl: 0 | 1 | 2) => THREE.Object3D[], far = FAR_M): THREE.Object3D {
  const L = new THREE.LOD();
  const NEAR = nearK();
  const put = (lvl: 0 | 1 | 2, d: number) => {
    const g = new THREE.Group();
    const ms = make(lvl);
    if (ms.length) g.add(...ms);
    if (lvl === 2) g.traverse((o) => (o as THREE.Mesh).isMesh && noShadow(o as THREE.Mesh, 0));
    L.addLevel(g, d, 0.1);
  };
  if (lod() === 1) {
    put(1, 0);
    put(2, far * 1.1);
  } else {
    put(0, 0);
    put(1, far * 0.62 * NEAR);
    put(2, far * 1.9 * (0.5 + 0.5 * NEAR));
  }
  return L;
}
/** peça rígida com 3 níveis (no nível baixo de qualidade, só os 2 leves). cut = miudeza que some de longe */
export function part(fn: (b: Mb) => void, far = FAR_M, cut = 0.16): THREE.Group {
  const g = new THREE.Group();
  g.add(
    levels((lvl) => {
      const b = new Mb(lvl, cut);
      fn(b);
      return b.build();
    }, far),
  );
  return g;
}
/** geometria única (instâncias) num nível */
export function geom(fn: (b: Mb) => void, lvl: 0 | 1 | 2 = lod(), cut = 0.16): THREE.BufferGeometry {
  const b = new Mb(lvl, cut);
  fn(b);
  return b.geometry();
}
/** simplifica uma linha aberta (Douglas–Peucker) */
export function thin(p: P2[], tol: number): P2[] {
  if (p.length < 3) return p;
  const a = p[0];
  const c = p[p.length - 1];
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const l = Math.hypot(dx, dy);
  let k = 0;
  let m = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = l > 1e-9 ? Math.abs((p[i][0] - a[0]) * dy - (p[i][1] - a[1]) * dx) / l : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
    if (d > m) {
      m = d;
      k = i;
    }
  }
  if (m <= tol) return [a, c];
  return [...thin(p.slice(0, k + 1), tol).slice(0, -1), ...thin(p.slice(k), tol)];
}

/* ---------------- contornos 2D ---------------- */
/** arredonda os cantos de um polígono (raio por canto opcional no 3º valor) */
export function rpoly(pts: (P2 | [number, number, number])[], r = 0.05, n = 4): P2[] {
  const out: P2[] = [];
  const L = pts.length;
  for (let i = 0; i < L; i++) {
    const p = pts[i];
    const a = pts[(i + L - 1) % L];
    const c = pts[(i + 1) % L];
    let k = p[2] ?? r;
    const ax = a[0] - p[0], ay = a[1] - p[1], cx = c[0] - p[0], cy = c[1] - p[1];
    const la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
    const cosT = (ax * cx + ay * cy) / (la * lc || 1);
    const half = Math.acos(Math.max(-1, Math.min(1, cosT))) / 2;
    if (k < 1e-4 || half > Math.PI / 2 - 0.02) {
      out.push([p[0], p[1]]);
      continue;
    }
    let t = k / Math.tan(half);
    const mx = Math.min(la, lc) * 0.49;
    if (t > mx) {
      t = mx;
      k = t * Math.tan(half);
    }
    const s0: P2 = [p[0] + (ax / la) * t, p[1] + (ay / la) * t];
    const s1: P2 = [p[0] + (cx / lc) * t, p[1] + (cy / lc) * t];
    const bl = Math.hypot(ax / la + cx / lc, ay / la + cy / lc) || 1;
    const d = k / Math.sin(half);
    const ox = p[0] + ((ax / la + cx / lc) / bl) * d;
    const oy = p[1] + ((ay / la + cy / lc) / bl) * d;
    const a0 = Math.atan2(s0[1] - oy, s0[0] - ox);
    let da = Math.atan2(s1[1] - oy, s1[0] - ox) - a0;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    for (let q = 0; q <= n; q++) {
      const g = a0 + (da * q) / n;
      out.push([ox + Math.cos(g) * k, oy + Math.sin(g) * k]);
    }
  }
  return out;
}
/** retângulo de cantos redondos centrado */
export function rrect(cx: number, cy: number, w: number, h: number, r: number, n = 4): P2[] {
  return rpoly([[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]], r, n);
}
/** curva suave por pontos (Catmull) — contornos de lança e braço */
export function spl(pts: P2[], sub = 5): P2[] {
  return new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b))).getPoints((pts.length - 1) * sub).map((v) => [v.x, v.y] as P2);
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** ruído suave determinístico (montes de terra, amassados) */
export function lump(x: number, y: number, z: number): number {
  return Math.sin(x * 5.1 + z * 2.3 + 1.7) * 0.35 + Math.sin(z * 6.7 - x * 3.1 + y * 2.0) * 0.3 + Math.sin(x * 12.7 + z * 10.1) * 0.2 + Math.sin(z * 17.3 - x * 14.9 + 0.6) * 0.15;
}
