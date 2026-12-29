/* ============================================================
 *  BICHOS — escultura: corpo de PELE CONTÍNUA com ossos.
 *  O corpo é um volume só (campo de distância): cápsulas e elipsoides de músculo unidos com
 *  transição macia, cada um preso a um osso. Daí saem, de uma vez:
 *   - a malha (uma casca fechada, sem peças encaixadas), em 3 níveis de detalhe com a mesma normal;
 *   - o peso de cada osso em cada vértice (pela distância ao músculo: a dobra é suave sozinha);
 *   - cor, comprimento e direção do pelo, e a sombra das dobras (oclusão), tudo no vértice.
 *  Olhos, dentes, unhas e coroa entram na mesma malha (`eye`, `hard`): um desenho por bicho.
 *  Eixos: +z frente, +y cima, chão em y = 0. Metros. Osso em repouso não tem rotação.
 * ============================================================ */
import * as THREE from 'three';

export type V3 = [number, number, number];
export interface BoneDef {
  name: string;
  parent: number;
  p: V3;
}
export interface PrimO {
  /** maciez da união com o resto (m) */
  k?: number;
  col?: string;
  /** comprimento do pelo 0..1 (0 = pele nua) */
  fur?: number;
  /** aspereza 0..1 */
  rough?: number;
  /** para onde o pelo corre */
  flow?: V3;
  /** achata nesta direção (unitária) por este fator (<1 = fino) */
  flat?: [V3, number];
  /** tira em vez de pôr (boca, órbita, narina); a cor pinta o fundo */
  cut?: boolean;
  /** quanto pesa no osso (1) */
  w?: number;
}
interface Prim {
  ell: boolean;
  bone: number;
  cut: boolean;
  k: number;
  w: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  il: number;
  ra: number;
  rb: number;
  /** elipsoide: matriz mundo→local (só giro) e raios */
  m: number[];
  rx: number;
  ry: number;
  rz: number;
  fx: number;
  fy: number;
  fz: number;
  fs: number;
  col: [number, number, number];
  fur: number;
  rough: number;
  flow: V3 | null;
  size: number;
  lo: V3;
  hi: V3;
}
interface Hard {
  bone: number;
  g: THREE.BufferGeometry;
  col: [number, number, number];
  rough: number;
  metal: number;
  eye: V3 | null;
  minor: boolean;
  /** brilho próprio (fica no 4º valor do pelo) */
  glow: number;
}
/** cor/pelo finais por vértice: muda `c` (linear) e devolve o comprimento do pelo, se quiser outro */
export type Paint = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, fur: number) => number | void;

const _c = new THREE.Color();
const rgb = (s: string): [number, number, number] => {
  _c.set(s);
  return [_c.r, _c.g, _c.b];
};
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

function dist(q: Prim, x: number, y: number, z: number): number {
  if (q.ell) {
    const dx = x - q.ax;
    const dy = y - q.ay;
    const dz = z - q.az;
    const m = q.m;
    const lx = (m[0] * dx + m[1] * dy + m[2] * dz) / q.rx;
    const ly = (m[3] * dx + m[4] * dy + m[5] * dz) / q.ry;
    const lz = (m[6] * dx + m[7] * dy + m[8] * dz) / q.rz;
    const k0 = Math.sqrt(lx * lx + ly * ly + lz * lz);
    if (k0 < 1e-5) return -Math.min(q.rx, q.ry, q.rz);
    const ex = lx / q.rx;
    const ey = ly / q.ry;
    const ez = lz / q.rz;
    return (k0 * (k0 - 1)) / Math.sqrt(ex * ex + ey * ey + ez * ez);
  }
  let dx = x - q.ax;
  let dy = y - q.ay;
  let dz = z - q.az;
  let t = (dx * q.bx + dy * q.by + dz * q.bz) * q.il;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  dx -= q.bx * t;
  dy -= q.by * t;
  dz -= q.bz * t;
  if (q.fs !== 1) {
    const u = (dx * q.fx + dy * q.fy + dz * q.fz) * (1 / q.fs - 1);
    dx += q.fx * u;
    dy += q.fy * u;
    dz += q.fz * u;
    return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (q.ra + (q.rb - q.ra) * t)) * q.fs;
  }
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (q.ra + (q.rb - q.ra) * t);
}
function field(L: Prim[], n: number, x: number, y: number, z: number): number {
  let d = 1e3;
  let i = 0;
  for (; i < n; i++) {
    const q = L[i];
    if (q.cut) break;
    const e = dist(q, x, y, z);
    const h = q.k - Math.abs(d - e);
    d = (d < e ? d : e) - (h > 0 ? (h * h) / (4 * q.k) : 0);
  }
  for (; i < n; i++) {
    const q = L[i];
    const e = -dist(q, x, y, z);
    const h = q.k - Math.abs(d - e);
    d = (d > e ? d : e) + (h > 0 ? (h * h) / (4 * q.k) : 0);
  }
  return d;
}

export interface BuildO {
  /** lado da célula (m): menor = mais detalhe */
  cell: number;
  /** regiões mais finas: [eixo 0..2, de, até, quantas vezes mais fino] */
  fine?: [number, number, number, number][];
  /** sem dentes/unhas miúdas */
  far?: boolean;
  /** parte fina ganha pelo menos esta meia espessura, em células (perna, rabo e orelha não somem de longe) */
  thin?: number;
  /** os lados são diferentes (senão calcula só metade e espelha) */
  asym?: boolean;
}

export class Sculpt {
  readonly bones: BoneDef[] = [];
  private ix = new Map<string, number>();
  private prims: Prim[] = [];
  private hards: Hard[] = [];
  paint: Paint | null = null;
  /** pelo padrão corre para cá quando a peça não diz */
  flow: V3 = [0, -0.35, -1];
  /** padrões das próximas peças */
  def: PrimO = {};
  /** aumenta/encolhe em volta de um ponto e desloca o que vier a seguir (cabeça maior, bicho filhote…) */
  zoom: { c: V3; k: number; d?: V3 } | null = null;
  X(p: V3): V3 {
    const z = this.zoom;
    if (!z) return p;
    const d = z.d ?? [0, 0, 0];
    return [z.c[0] + (p[0] - z.c[0]) * z.k + d[0], z.c[1] + (p[1] - z.c[1]) * z.k + d[1], z.c[2] + (p[2] - z.c[2]) * z.k + d[2]];
  }
  get zk(): number {
    return this.zoom?.k ?? 1;
  }

  bone(name: string, parent: string | null, x: number, y: number, z: number): this {
    this.ix.set(name, this.bones.length);
    this.bones.push({ name, parent: parent === null ? -1 : this.id(parent), p: this.X([x, y, z]) });
    return this;
  }
  id(name: string): number {
    const i = this.ix.get(name);
    if (i === undefined) throw new Error('osso ' + name);
    return i;
  }
  at(name: string): V3 {
    return this.bones[this.id(name)].p;
  }
  private push(p: Partial<Prim>, bone: string, o0: PrimO, r: number): this {
    const o = { ...this.def, ...o0 };
    const fl = o.flat ?? [[1, 0, 0], 1];
    this.prims.push({
      ell: false,
      bone: this.id(bone),
      cut: !!o.cut,
      k: Math.max(1e-4, o.k === undefined ? r * 0.6 : o.k * this.zk),
      w: o.w ?? 1,
      ax: 0,
      ay: 0,
      az: 0,
      bx: 0,
      by: 0,
      bz: 0,
      il: 0,
      ra: 0,
      rb: 0,
      m: [],
      rx: 1,
      ry: 1,
      rz: 1,
      fx: fl[0][0],
      fy: fl[0][1],
      fz: fl[0][2],
      fs: fl[1],
      col: rgb(o.col ?? '#888'),
      fur: o.fur ?? 0,
      rough: o.rough ?? 0.8,
      flow: o.flow ?? null,
      size: r,
      lo: [0, 0, 0],
      hi: [0, 0, 0],
      ...p,
    });
    return this;
  }
  /** cápsula de a até b (raios ra → rb) */
  cap(bone: string, a: V3, b: V3, ra: number, rb: number, o: PrimO = {}): this {
    a = this.X(a);
    b = this.X(b);
    ra *= this.zk;
    rb *= this.zk;
    const x = b[0] - a[0];
    const y = b[1] - a[1];
    const z = b[2] - a[2];
    const l2 = x * x + y * y + z * z;
    const r = Math.max(ra, rb);
    return this.push({ ax: a[0], ay: a[1], az: a[2], bx: x, by: y, bz: z, il: l2 > 1e-9 ? 1 / l2 : 0, ra, rb, lo: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], hi: [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r] }, bone, o, r);
  }
  /** elipsoide (raios nos eixos, giro opcional) */
  ell(bone: string, c: V3, r: V3, o: PrimO & { rot?: V3 } = {}): this {
    c = this.X(c);
    r = [r[0] * this.zk, r[1] * this.zk, r[2] * this.zk];
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]), 'YXZ')).elements;
    const R = Math.max(...r);
    return this.push({ ell: true, ax: c[0], ay: c[1], az: c[2], m: [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]], rx: r[0], ry: r[1], rz: r[2], lo: [c[0] - R, c[1] - R, c[2] - R], hi: [c[0] + R, c[1] + R, c[2] + R] }, bone, o, Math.min(...r));
  }
  /** dos dois lados: s = +1 (esquerda, osso terminado em L) e −1 (direita, R) */
  both(f: (s: 1 | -1, q: 'L' | 'R') => void): this {
    f(1, 'L');
    f(-1, 'R');
    return this;
  }
  /** olho vivo: íris, pupila e brilho saem no shader. `dir` = para onde olha */
  eye(bone: string, c: V3, r: number, dir: V3, iris: string, irisR = 0.62, seg = 18, glow = 0): this {
    c = this.X(c);
    r *= this.zk;
    const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)).translate(c[0], c[1], c[2]);
    const l = len3(...dir);
    this.hards.push({ bone: this.id(bone), g, col: rgb(iris), rough: irisR, metal: 0, eye: [dir[0] / l, dir[1] / l, dir[2] / l], minor: false, glow });
    return this;
  }
  /** pálpebra de cima: meia casca em volta do olho, no osso próprio (gira em x para fechar) */
  lid(bone: string, c: V3, r: number, col: string, open = 1.05, tilt = 0): this {
    c = this.X(c);
    r *= this.zk;
    const g = new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-open).rotateZ(tilt).translate(c[0], c[1], c[2]);
    return this.hard(bone, g, col, { rough: 0.75 });
  }
  /** peça dura (dente, unha, metal, chifre) já no lugar de repouso */
  hard(bone: string, g: THREE.BufferGeometry, col: string, o: { rough?: number; metal?: number; minor?: boolean; glow?: number } = {}): this {
    this.hards.push({ bone: this.id(bone), g, col: rgb(col), rough: o.rough ?? 0.4, metal: o.metal ?? 0, eye: null, minor: !!o.minor, glow: o.glow ?? 0 });
    return this;
  }
  /** unha/dente/espinho curvo de a até b */
  spike(bone: string, a: V3, b: V3, r: number, col: string, o: { bend?: V3; rough?: number; minor?: boolean; seg?: number; n?: number; glow?: number } = {}): this {
    a = this.X(a);
    b = this.X(b);
    r *= this.zk;
    const n = o.n ?? 4;
    const s = o.seg ?? 6;
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const bd = new THREE.Vector3(...(o.bend ?? [0, 0, 0])).multiplyScalar(this.zk);
    const p: number[] = [];
    const ix: number[] = [];
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    const d = new THREE.Vector3().subVectors(B, A).normalize();
    u.set(Math.abs(d.y) > 0.8 ? 1 : 0, Math.abs(d.y) > 0.8 ? 0 : 1, 0).cross(d).normalize();
    v.crossVectors(d, u);
    const c = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      c.lerpVectors(A, B, t).addScaledVector(bd, 4 * t * (1 - t));
      const R = r * (1 - t) ** 0.75 + r * 0.04;
      for (let j = 0; j < s; j++) {
        const w = (j / s) * Math.PI * 2;
        p.push(c.x + (u.x * Math.cos(w) + v.x * Math.sin(w)) * R, c.y + (u.y * Math.cos(w) + v.y * Math.sin(w)) * R, c.z + (u.z * Math.cos(w) + v.z * Math.sin(w)) * R);
        if (i < n) ix.push(i * s + j, i * s + ((j + 1) % s), (i + 1) * s + j, i * s + ((j + 1) % s), (i + 1) * s + ((j + 1) % s), (i + 1) * s + j);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return this.hard(bone, g, col, { rough: o.rough ?? 0.45, minor: o.minor, glow: o.glow });
  }

  /** malha com pele, pesos e pintura */
  build(o: BuildO): THREE.BufferGeometry {
    const T = [performance.now()];
    const thin = o.thin ?? (o.far ? 0.75 : 0);
    const fat = (q: Prim): Prim => {
      let c = 0;
      for (let a = 0; a < 3; a++) {
        const v = (q.lo[a] + q.hi[a]) / 2;
        let m = 1;
        for (const f of o.fine ?? []) if (f[0] === a && v >= f[1] && v <= f[2]) m = Math.max(m, f[3]);
        c = Math.max(c, o.cell / m);
      }
      const w = c * thin;
      if (q.ell) return Math.min(q.rx, q.ry, q.rz) >= w ? q : { ...q, rx: Math.max(q.rx, w), ry: Math.max(q.ry, w), rz: Math.max(q.rz, w) };
      const fs = Math.min(1, Math.max(q.fs, w / Math.max(q.ra, q.rb, w)));
      return Math.min(q.ra, q.rb) * q.fs >= w ? q : { ...q, fs, ra: Math.max(q.ra, w), rb: Math.max(q.rb, w) };
    };
    // recorte menor que a célula só fura a peça
    const P = [...this.prims.filter((q) => !q.cut).map((q) => (thin ? fat(q) : q)), ...this.prims.filter((q) => q.cut && !(thin && q.size < o.cell * thin * 1.6))];
    const adds = P.filter((q) => !q.cut);
    const lo: V3 = [1e9, 1e9, 1e9];
    const hi: V3 = [-1e9, -1e9, -1e9];
    for (const q of adds)
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], q.lo[i] - q.k * 0.3);
        hi[i] = Math.max(hi[i], q.hi[i] + q.k * 0.3);
      }
    // grade com passo variável (mais fina onde o bicho tem detalhe)
    const axis = (a: number): number[] => {
      const F = (o.fine ?? []).filter((f) => f[0] === a);
      const step = (v: number) => {
        let m = 1;
        for (const f of F) if (v >= f[1] && v <= f[2]) m = Math.max(m, f[3]);
        return o.cell / m;
      };
      const out: number[] = [];
      if (a === 0) {
        // simétrica no meio do corpo
        const h: number[] = [];
        for (let v = o.cell * 0.5; v < hi[0] + o.cell * 1.5; v += step(v)) h.push(v);
        for (let i = h.length - 1; i >= 0; i--) out.push(-h[i]);
        out.push(...h);
      } else for (let v = lo[a] - o.cell; v < hi[a] + o.cell * 1.5; v += step(v)) out.push(v);
      return out;
    };
    const X = axis(0);
    const Y = axis(1);
    const Z = axis(2);
    const nx = X.length;
    const ny = Y.length;
    const nz = Z.length;
    const F = new Float32Array(nx * ny * nz).fill(1);
    const B = 4;
    const L: Prim[] = [];
    const id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
    const near = new Uint8Array(Math.ceil(nx / B) * Math.ceil(ny / B) * Math.ceil(nz / B));
    const bx = Math.ceil(nx / B);
    const by = Math.ceil(ny / B);
    const lists: (Prim[] | null)[] = new Array(near.length).fill(null);
    const wide: (Prim[] | null)[] = new Array(near.length).fill(null);
    const half = nx / 2; // a grade tem número par de linhas em x: a célula do meio é half - 1
    const i00 = o.asym ? 0 : Math.floor((half - 1) / B) * B;
    for (let k0 = 0; k0 < nz; k0 += B)
      for (let j0 = 0; j0 < ny; j0 += B)
        for (let i0 = i00; i0 < nx; i0 += B) {
          const i1 = Math.min(nx - 1, i0 + B);
          const j1 = Math.min(ny - 1, j0 + B);
          const k1 = Math.min(nz - 1, k0 + B);
          const cx = (X[i0] + X[i1]) / 2;
          const cy = (Y[j0] + Y[j1]) / 2;
          const cz = (Z[k0] + Z[k1]) / 2;
          const h = len3(X[i1] - X[i0], Y[j1] - Y[j0], Z[k1] - Z[k0]) / 2 + o.cell;
          let dm = 1e3;
          let n = 0;
          for (const q of P) {
            const e = dist(q, cx, cy, cz);
            if (q.cut) {
              if (e < h * 1.5 + q.k) L[n++] = q;
              continue;
            }
            if (e < dm) dm = e;
            L[n++] = q;
          }
          const d = field(L, n, cx, cy, cz);
          if (Math.abs(d) > h * 1.6) {
            const s = d < 0 ? -1 : 1;
            for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) F[id(i, j, k)] = s;
            continue;
          }
          const S: Prim[] = [];
          for (let q = 0; q < n; q++) if (L[q].cut || dist(L[q], cx, cy, cz) < dm + h * 2.6 + L[q].k) S.push(L[q]);
          const bi = (k0 / B) * by * bx + (j0 / B) * bx + i0 / B;
          lists[bi] = S;
          wide[bi] = adds.filter((q) => dist(q, cx, cy, cz) < h + 0.2);
          for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) F[id(i, j, k)] = field(S, S.length, X[i], Y[j], Z[k]);
        }
    if (!o.asym) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < half; i++) F[id(i, j, k)] = F[id(nx - 1 - i, j, k)];
    T.push(performance.now());
    // rede de superfície: um vértice por célula cortada, puxado até a pele de verdade
    const V = new Int32Array(nx * ny * nz).fill(-1);
    const pos: number[] = [];
    const lst: Prim[][] = [];
    const lsw: Prim[][] = [];
    const cel: number[] = [];
    const c8 = new Float32Array(8);
    const E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
    const g: V3 = [0, 0, 0];
    const grad = (S: Prim[], x: number, y: number, z: number, e: number): number => {
      const n = S.length;
      const a = field(S, n, x + e, y - e, z - e);
      const b = field(S, n, x - e, y - e, z + e);
      const c = field(S, n, x - e, y + e, z - e);
      const d = field(S, n, x + e, y + e, z + e);
      g[0] = a - b - c + d;
      g[1] = -a - b + c + d;
      g[2] = -a + b - c + d;
      const l = len3(g[0], g[1], g[2]) || 1;
      g[0] /= l;
      g[1] /= l;
      g[2] /= l;
      return (a + b + c + d) / 4;
    };
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = o.asym ? 0 : half - 1; i < nx - 1; i++) {
          const a = id(i, j, k);
          let mask = 0;
          for (let q = 0; q < 8; q++) if ((c8[q] = F[a + (q & 1) + ((q >> 1) & 1) * nx + ((q >> 2) & 1) * nx * ny]) < 0) mask |= 1 << q;
          if (mask === 0 || mask === 255) continue;
          let sx = 0;
          let sy = 0;
          let sz = 0;
          let n = 0;
          for (let e = 0; e < 24; e += 2) {
            const p = E[e];
            const q = E[e + 1];
            if (c8[p] < 0 === c8[q] < 0) continue;
            const t = c8[p] / (c8[p] - c8[q]);
            sx += (p & 1) + ((q & 1) - (p & 1)) * t;
            sy += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
            sz += ((p >> 2) & 1) + (((q >> 2) & 1) - ((p >> 2) & 1)) * t;
            n++;
          }
          let x = X[i] + ((X[i + 1] - X[i]) * sx) / n;
          let y = Y[j] + ((Y[j + 1] - Y[j]) * sy) / n;
          let z = Z[k] + ((Z[k + 1] - Z[k]) * sz) / n;
          const li = Math.floor(k / B) * by * bx + Math.floor(j / B) * bx + Math.floor(i / B);
          const S = lists[li] ?? P;
          const cl = o.cell * 0.5;
          for (let r = 0; r < 2; r++) {
            const d = Math.max(-cl, Math.min(cl, grad(S, x, y, z, o.cell * 0.12)));
            x -= g[0] * d;
            y -= g[1] * d;
            z -= g[2] * d;
          }
          if (!o.asym && i === half - 1) x = 0;
          V[a] = pos.length / 3;
          pos.push(x, y, z);
          cel.push(i, j, k);
          lst.push(S);
          lsw.push(wide[li] ?? adds);
        }
    // o outro lado: mesmo vértice, x trocado
    const n1 = pos.length / 3;
    const mir: number[] = [];
    if (!o.asym)
      for (let v = 0; v < n1; v++) {
        if (cel[v * 3] === half - 1) continue;
        V[id(nx - 2 - cel[v * 3], cel[v * 3 + 1], cel[v * 3 + 2])] = n1 + mir.length;
        mir.push(v);
        pos.push(-pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      }
    const swap = this.bones.map((b) => {
      const q = b.name.replace(/[LR](?=\d*$)/, (c) => (c === 'L' ? 'R' : 'L'));
      return this.ix.get(q) ?? this.id(b.name);
    });
    const idx: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, f: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      // corta pela diagonal mais curta: sem dente de serra nas partes finas
      const l = (p: number, q: number) => (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2;
      if (l(a, c) <= l(b, d)) f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c);
      else f ? idx.push(a, b, d, b, c, d) : idx.push(a, d, b, b, d, c);
    };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const a = id(i, j, k);
          const s = F[a] < 0;
          if (s !== F[a + 1] < 0) quad(V[a], V[a - nx], V[a - nx - nx * ny], V[a - nx * ny], s);
          if (s !== F[a + nx] < 0) quad(V[a], V[a - nx * ny], V[a - 1 - nx * ny], V[a - 1], s);
          if (s !== F[a + nx * ny] < 0) quad(V[a], V[a - 1], V[a - 1 - nx], V[a - nx], s);
        }

    T.push(performance.now());
    /* ---- atributos ---- */
    const hs = this.hards.filter((h) => !(o.far && h.minor));
    let nv = pos.length / 3;
    const n0 = nv;
    for (const h of hs) nv += h.g.getAttribute('position').count;
    const pa = new Float32Array(nv * 3);
    pa.set(pos);
    const nr = new Int8Array(nv * 4);
    const cl = new Uint16Array(nv * 4);
    const af = new Uint8Array(nv * 4);
    const fl = new Int8Array(nv * 4);
    const si = new Uint8Array(nv * 4);
    const sw = new Uint8Array(nv * 4);
    const bw = new Float32Array(this.bones.length);
    const vp = new THREE.Vector3();
    const vn = new THREE.Vector3();
    const col = new THREE.Color();
    const u16 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 65535);
    const u8 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
    const i8 = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 127);
    for (let v = 0; v < n1; v++) {
      const x = pos[v * 3];
      const y = pos[v * 3 + 1];
      const z = pos[v * 3 + 2];
      const S = lst[v];
      grad(S, x, y, z, Math.max(0.0015, o.cell * 0.1));
      vn.set(g[0], g[1], g[2]);
      vp.set(x, y, z);
      // músculos perto: peso do osso, cor, pelo
      let dm = 1e3;
      for (const q of S) if (!q.cut) dm = Math.min(dm, dist(q, x, y, z));
      bw.fill(0);
      let cs = 0;
      let r = 0;
      let gg = 0;
      let b = 0;
      let fur = 0;
      let ro = 0;
      let fx = 0;
      let fy = 0;
      let fz = 0;
      for (const q of S) {
        if (q.cut) continue;
        const e = dist(q, x, y, z) - dm;
        bw[q.bone] += Math.exp(-e / (q.k * 0.34 + 0.0025)) * q.w;
        const c = Math.exp(-e / (q.k * 0.2 + 0.0015));
        cs += c;
        r += q.col[0] * c;
        gg += q.col[1] * c;
        b += q.col[2] * c;
        fur += q.fur * c;
        ro += q.rough * c;
        const f = q.flow ?? this.flow;
        fx += f[0] * c;
        fy += f[1] * c;
        fz += f[2] * c;
      }
      col.setRGB(r / cs, gg / cs, b / cs);
      fur /= cs;
      ro /= cs;
      for (const q of S)
        if (q.cut) {
          const e = Math.abs(dist(q, x, y, z));
          const t = Math.max(0, 1 - e / (q.k * 0.7 + 0.002));
          col.lerp(_c.setRGB(...q.col), t * t * (3 - 2 * t));
          fur *= 1 - t;
          ro += (q.rough - ro) * t;
        }
      const nf = this.paint?.(vp, vn, col, fur);
      if (typeof nf === 'number') fur = nf;
      // sombra das dobras: anda para fora e vê quanto o corpo ainda está perto
      let ao = 0;
      const A = lsw[v];
      for (const h of [0.03, 0.11]) ao += Math.max(0, h - field(A, A.length, x + vn.x * h, y + vn.y * h, z + vn.z * h)) / h;
      ao = Math.max(0.25, 1 - ao * 0.6);
      nr.set([i8(vn.x), i8(vn.y), i8(vn.z), 0], v * 4);
      cl.set([u16(col.r), u16(col.g), u16(col.b), u16(fur)], v * 4);
      af.set([u8(ro), 0, u8(ao), 0], v * 4);
      const dn = fx * vn.x + fy * vn.y + fz * vn.z;
      fx -= vn.x * dn;
      fy -= vn.y * dn;
      fz -= vn.z * dn;
      const l = len3(fx, fy, fz) || 1;
      fl.set([i8(fx / l), i8(fy / l), i8(fz / l), 0], v * 4);
      weights(bw, si, sw, v);
    }
    for (let m = 0; m < mir.length; m++) {
      const a = mir[m] * 4;
      const b = (n1 + m) * 4;
      for (let q = 0; q < 4; q++) {
        nr[b + q] = q ? nr[a + q] : -nr[a];
        cl[b + q] = cl[a + q];
        af[b + q] = af[a + q];
        fl[b + q] = q ? fl[a + q] : -fl[a];
        si[b + q] = swap[si[a + q]];
        sw[b + q] = sw[a + q];
      }
    }
    let v = n0;
    for (const h of hs) {
      const hp = h.g.getAttribute('position');
      if (!h.g.getAttribute('normal')) h.g.computeVertexNormals();
      const hn = h.g.getAttribute('normal');
      const hc = h.g.getAttribute('color');
      const base = v;
      for (let i = 0; i < hp.count; i++, v++) {
        pa.set([hp.getX(i), hp.getY(i), hp.getZ(i)], v * 3);
        nr.set([i8(hn.getX(i)), i8(hn.getY(i)), i8(hn.getZ(i)), 0], v * 4);
        cl.set([u16(h.col[0] * (hc ? hc.getX(i) : 1)), u16(h.col[1] * (hc ? hc.getY(i) : 1)), u16(h.col[2] * (hc ? hc.getZ(i) : 1)), 0], v * 4);
        af.set([u8(h.rough), h.eye ? 255 : 128, 255, u8(h.metal)], v * 4);
        if (h.eye) fl.set([i8(h.eye[0]), i8(h.eye[1]), i8(h.eye[2]), 0], v * 4);
        fl[v * 4 + 3] = i8(h.glow);
        si[v * 4] = h.bone;
        sw[v * 4] = 255;
      }
      if (h.g.index) for (let i = 0; i < h.g.index.count; i++) idx.push(base + h.g.index.getX(i));
      else for (let i = 0; i < hp.count; i++) idx.push(base + i);
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.BufferAttribute(pa, 3));
    G.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nr, 4), 3, 0, true));
    G.setAttribute('color', new THREE.BufferAttribute(cl, 4, true));
    G.setAttribute('aF', new THREE.BufferAttribute(af, 4, true));
    G.setAttribute('aFlow', new THREE.BufferAttribute(fl, 4, true));
    G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    G.setIndex(nv > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
    G.computeBoundingBox();
    G.computeBoundingSphere();
    G.userData.skin = n0;
    T.push(performance.now());
    G.userData.ms = T.slice(1).map((t, i) => Math.round(t - T[i]));
    G.userData.grid = [nx, ny, nz, nv, idx.length / 3];
    return G;
  }
}

/** os 4 ossos que mais pesam, somando 255 certinho */
function weights(bw: Float32Array, si: Uint8Array, sw: Uint8Array, v: number): void {
  const o = v * 4;
  let sum = 0;
  const id = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  for (let i = 0; i < bw.length; i++) {
    const q = bw[i];
    if (q <= w[3]) continue;
    let j = 3;
    while (j > 0 && w[j - 1] < q) {
      w[j] = w[j - 1];
      id[j] = id[j - 1];
      j--;
    }
    w[j] = q;
    id[j] = i;
  }
  for (const q of w) sum += q;
  let left = 255;
  for (let j = 3; j > 0; j--) {
    const q = Math.round((w[j] / sum) * 255);
    si[o + j] = id[j];
    sw[o + j] = q;
    left -= q;
  }
  si[o] = id[0];
  sw[o] = left;
}

/** camadas de pelo: a mesma pele repetida n vezes para fora (o shader levanta e fura) */
export function furShells(g: THREE.BufferGeometry, n: number): THREE.BufferGeometry | null {
  const skin = g.userData.skin as number;
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const ix = g.index!;
  const keep: number[] = [];
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i);
    const b = ix.getX(i + 1);
    const c = ix.getX(i + 2);
    if (a < skin && b < skin && c < skin && Math.max(col.getW(a), col.getW(b), col.getW(c)) > 0.06) keep.push(a, b, c);
  }
  if (!keep.length) return null;
  const map = new Map<number, number>();
  const src: number[] = [];
  const tri = keep.map((v) => {
    let q = map.get(v);
    if (q === undefined) {
      map.set(v, (q = src.length));
      src.push(v);
    }
    return q;
  });
  const m = src.length;
  const G = new THREE.BufferGeometry();
  const copy = (name: string, size: number, A: Float32ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor | Uint16ArrayConstructor, norm: boolean) => {
    const at = g.getAttribute(name);
    const arr = (at as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (at as THREE.InterleavedBufferAttribute).data.array : (at as THREE.BufferAttribute).array;
    const out = new A(m * n * size);
    for (let s = 0; s < n; s++) for (let i = 0; i < m; i++) for (let k = 0; k < size; k++) out[(s * m + i) * size + k] = arr[src[i] * size + k];
    G.setAttribute(name, new THREE.BufferAttribute(out, size, norm));
  };
  copy('position', 3, Float32Array, false);
  copy('normal', 4, Int8Array, true);
  copy('color', 4, Uint16Array, true);
  copy('aF', 4, Uint8Array, true);
  copy('aFlow', 4, Int8Array, true);
  copy('skinIndex', 4, Uint8Array, false);
  copy('skinWeight', 4, Uint8Array, true);
  // a altura da camada vai no 4º valor do pelo (aFlow.w)
  const f = G.getAttribute('aFlow') as THREE.BufferAttribute;
  for (let s = 0; s < n; s++) for (let i = 0; i < m; i++) f.array[(s * m + i) * 4 + 3] = Math.round(((s + 1) / n) * 127);
  const I = m * n > 65535 ? new Uint32Array(tri.length * n) : new Uint16Array(tri.length * n);
  for (let s = 0; s < n; s++) for (let i = 0; i < tri.length; i++) I[s * tri.length + i] = tri[i] + s * m;
  G.setIndex(new THREE.BufferAttribute(I, 1));
  G.boundingSphere = g.boundingSphere!.clone();
  G.boundingBox = g.boundingBox!.clone();
  return G;
}
