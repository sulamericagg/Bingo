/* ============================================================
 *  BLOOP PINK — veículos da rua: carro estacionado e caminhão de entrega (baú).
 *  A lataria é uma pele só, costurada ao longo do comprimento (seção que muda de altura,
 *  largura e teto), com caixa de roda recortada; vidro, pneu e enfeites entram por cima.
 *  Tudo liso vira uma malha por veículo (cor por vértice); a marca do baú é outra.
 * ============================================================ */
import * as THREE from 'three';
import { brandCanvas, isGrocery } from './brand';
import { smooth, type Prof } from './geo';
import type { Kit } from './mats';
import { Builder, rbox } from './shapes';

type V3 = [number, number, number];
const cyl = (r0: number, r1: number, h: number, n: number) => new THREE.CylinderGeometry(r0, r1, h, n, 1);

/** valor de uma curva por pontos [x, y] (x crescente) */
const at = (c: Prof, x: number): number => {
  if (x <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++)
    if (x <= c[i][0]) {
      const [a, b] = [c[i - 1], c[i]];
      return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
    }
  return c[c.length - 1][1];
};

/** pele costurada: grade N×M de pontos; cada quadradinho vai para a malha da sua classe (−1 = some) */
function skin(N: number, M: number, f: (i: number, j: number) => V3, cls: (i: number, j: number) => number): THREE.BufferGeometry[] {
  const P: V3[] = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) P.push(f(i, j));
  const id = (i: number, j: number) => i * (M + 1) + j;
  const nor = new Float32Array(P.length * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const face = (p: number, q: number, r: number) => {
    a.set(...P[p]);
    b.set(...P[q]).sub(a);
    c.set(...P[r]).sub(a);
    b.cross(c);
    for (const k of [p, q, r]) {
      nor[k * 3] += b.x;
      nor[k * 3 + 1] += b.y;
      nor[k * 3 + 2] += b.z;
    }
  };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      face(id(i, j), id(i + 1, j), id(i + 1, j + 1));
      face(id(i, j), id(i + 1, j + 1), id(i, j + 1));
    }
  const out: { p: number[]; n: number[]; i: number[]; m: Map<number, number> }[] = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const k = cls(i, j);
      if (k < 0) continue;
      const o = (out[k] ??= { p: [], n: [], i: [], m: new Map() });
      const v = (q: number) => {
        let r = o.m.get(q);
        if (r === undefined) {
          r = o.p.length / 3;
          o.m.set(q, r);
          o.p.push(...P[q]);
          const l = Math.hypot(nor[q * 3], nor[q * 3 + 1], nor[q * 3 + 2]) || 1;
          o.n.push(nor[q * 3] / l, nor[q * 3 + 1] / l, nor[q * 3 + 2] / l);
        }
        return r;
      };
      const [q0, q1, q2, q3] = [v(id(i, j)), v(id(i + 1, j)), v(id(i + 1, j + 1)), v(id(i, j + 1))];
      o.i.push(q0, q1, q2, q0, q2, q3);
    }
  return out.map((o) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(o.n), 3));
    g.setIndex(o.i);
    return g;
  });
}

interface Hull {
  /** comprimento: de x0 (traseira) a x1 (frente) */
  x0: number;
  x1: number;
  /** linha de baixo da saia, linha da cintura (base do vidro) e teto */
  sill: number;
  belt: Prof;
  top: Prof;
  /** meia largura ao longo do comprimento */
  half: Prof;
  /** quanto o teto é mais estreito que a cintura */
  tuck: number;
  wheels: { x: number; r: number }[];
  wy: number;
  /** vidros: laterais [x0,x1] e colunas; para-brisa e traseiro por faixa de x no teto */
  side: [number, number][];
  screens: [number, number][];
}
/** lataria: devolve [pintura, vidro] */
function hull(h: Hull, N: number, hi: boolean): THREE.BufferGeometry[] {
  // estações mais juntas nas caixas de roda e nos cantos dos vidros
  const xs = new Set<number>();
  for (let i = 0; i <= N; i++) xs.add(h.x0 + ((h.x1 - h.x0) * i) / N);
  for (const w of h.wheels) for (let i = 0; i <= (hi ? 12 : 6); i++) xs.add(w.x - Math.cos((i / (hi ? 12 : 6)) * Math.PI) * w.r);
  for (const [a, b] of [...h.side, ...h.screens]) for (const x of [a, b]) xs.add(x);
  const X = [...xs].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.004);
  const low = hi ? 5 : 3;
  const mid = 4;
  const roof = hi ? 5 : 3;
  const half = low + mid + roof;
  const M = half * 2;
  const pt = (i: number, j0: number): V3 => {
    const s = j0 <= half ? 1 : -1;
    const j = j0 <= half ? j0 : M - j0;
    const x = X[i];
    const w = at(h.half, x);
    const belt = at(h.belt, x);
    const top = Math.max(belt + 0.012, at(h.top, x));
    let yb = h.sill;
    for (const k of h.wheels) {
      const d = Math.abs(x - k.x);
      if (d < k.r) yb = Math.max(yb, h.wy + Math.sqrt(k.r * k.r - d * d));
    }
    yb = Math.min(yb, belt - 0.05);
    const gh = top - belt;
    const wr = w * (1 - h.tuck * Math.min(1, gh / 0.5)) - 0.05;
    if (j <= low) {
      const t = j / low;
      const y = yb + (belt - yb) * t;
      // barriga da lateral, com vinco perto da cintura e saia para dentro
      const v = (y - h.sill) / (belt - h.sill);
      const bulge = 1 - 0.055 * Math.pow(Math.abs(v - 0.62) / 0.62, 2.2) * (v < 0.62 ? 1.5 : 1);
      return [x, y, s * w * bulge];
    }
    if (j <= low + mid) {
      const t = (j - low) / mid;
      const w0 = w * 0.965;
      return [x, belt + (gh - Math.min(0.05, gh * 0.4)) * t, s * (w0 + (wr + 0.03 - w0) * t + Math.sin(t * Math.PI) * 0.018)];
    }
    const t = (j - low - mid) / roof;
    const cr = Math.min(0.05, gh * 0.4);
    return [x, top - cr + cr * Math.sin((Math.min(1, t * 1.6) * Math.PI) / 2) + 0.02 * t * t, s * (wr + 0.03) * (1 - t * t * 0.15 - t * 0.85)];
  };
  const inR = (l: [number, number][], a: number, b: number) => l.some(([p, q]) => a >= p - 1e-3 && b <= q + 1e-3);
  return skin(X.length - 1, M, pt, (i, j0) => {
    const j = j0 < half ? j0 : M - 1 - j0;
    const a = X[i];
    const b = X[i + 1];
    if (j >= low && j < low + mid && inR(h.side, a, b)) return j === low + mid - 1 ? 0 : 1;
    if (j >= low + mid && inR(h.screens, a, b)) return 1;
    return 0;
  });
}
/** tampa plana de uma ponta (frente/traseira) seguindo a mesma pele */
function endCap(b: Builder, m: THREE.Material, h: Hull, x: number, dir: number): void {
  const w = at(h.half, x);
  const belt = at(h.belt, x);
  const top = Math.max(belt + 0.012, at(h.top, x));
  b.add(rbox(0.05, top - h.sill, w * 1.9, 0.02, 2), m, x - dir * 0.02, (top + h.sill) / 2, 0);
}

function wheel(b: Builder, k: Kit, x: number, y: number, z: number, r: number, w: number, side: number, steel = false): void {
  const hi = k.tier >= 2;
  const n = hi ? 28 : 14;
  const tire = k.plain('tire', '#1f1f22', 0.9, 0, { envK: 0.25 });
  const rim = k.plain(steel ? 'rimW' : 'rim', steel ? '#eceae6' : '#c9ccd2', 0.32, steel ? 0.1 : 0.85, { envK: 1.1 });
  const prof = [
    [r * 0.62, -w / 2], [r * 0.9, -w / 2 - 0.004], [r * 0.985, -w * 0.4], [r, -w * 0.26], [r, w * 0.26], [r * 0.985, w * 0.4], [r * 0.9, w / 2 + 0.004], [r * 0.62, w / 2],
  ].map(([a, c]) => new THREE.Vector2(a, c));
  b.add(new THREE.LatheGeometry(prof, n).rotateX(Math.PI / 2), tire, x, y, z);
  // sulcos da banda de rodagem
  if (hi) for (const q of [-0.15, 0.15]) b.add(new THREE.TorusGeometry(r * 0.998, 0.006, 4, n), k.plain('tireG', '#0c0c0e', 1), x, y, z + q * w);
  const face = z + side * (w / 2 - 0.02);
  b.add(cyl(r * 0.62, r * 0.62, 0.02, n).rotateX(Math.PI / 2), k.plain('rimIn', '#2a2b30', 0.6, 0.4), x, y, face - side * 0.05);
  b.add(new THREE.TorusGeometry(r * 0.6, r * 0.045, hi ? 8 : 5, n), rim, x, y, face);
  const sp = steel ? 0 : 5;
  for (let i = 0; i < sp; i++) {
    const a = (i / sp) * Math.PI * 2 + 0.3;
    b.add(rbox(r * 0.15, r * 0.56, 0.03, 0.01, 1), rim, x + Math.sin(a) * r * 0.31, y + Math.cos(a) * r * 0.31, face - side * 0.006, 0, 0, -a);
  }
  if (steel) {
    b.add(cyl(r * 0.6, r * 0.44, 0.05, n).rotateX((side * Math.PI) / 2), rim, x, y, face - side * 0.03);
    for (let i = 0; i < 8; i++) b.add(cyl(0.014, 0.014, 0.02, 6).rotateX(Math.PI / 2), k.plain('mSteel', '#c4cad2', 0.32, 0.85, { envK: 1.1 }), x + Math.sin((i / 8) * 6.283) * r * 0.3, y + Math.cos((i / 8) * 6.283) * r * 0.3, face - side * 0.004);
  }
  b.add(cyl(r * 0.16, r * 0.14, 0.04, 12).rotateX((side * Math.PI) / 2), rim, x, y, face + side * 0.004);
}

/** carro compacto estacionado (frente = +x), ~4 m */
export function buildCar(k: Kit, b: Builder, X: number, Z: number, color: string, o: { yaw?: number } = {}): void {
  const hi = k.tier >= 2;
  const paint = k.plain('car' + color, color, 0.22, 0.25, { envK: 1.35 });
  const glass = k.plain('carGl', '#1d272e', 0.06, 0.3, { envK: 1.6 });
  const dark = k.plain('carDk', '#1b1b1f', 0.7);
  const chrome = k.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 });
  const p = new Builder();
  const h: Hull = {
    x0: -2,
    x1: 2,
    sill: 0.24,
    wy: 0.32,
    belt: smooth([[-2, 0.74], [-1.86, 0.9], [-1, 0.93], [0.6, 0.9], [1.1, 0.87], [1.7, 0.78], [1.94, 0.68], [2, 0.6]].map(([a, c]) => [a + 5, c]) as Prof, 4).map(([a, c]) => [a - 5, c]),
    top: smooth([[-2, 0.8], [-1.9, 1.02], [-1.66, 1.26], [-1.2, 1.42], [-0.45, 1.475], [0.2, 1.42], [0.62, 1.2], [1.02, 0.95], [1.5, 0.87], [1.86, 0.76], [2, 0.64]].map(([a, c]) => [a + 5, c]) as Prof, 5).map(([a, c]) => [a - 5, c]),
    half: [[-2, 0.7], [-1.9, 0.79], [-1.6, 0.85], [-0.8, 0.875], [0.8, 0.875], [1.5, 0.84], [1.85, 0.75], [2, 0.6]],
    tuck: 0.24,
    wheels: [{ x: -1.26, r: 0.39 }, { x: 1.24, r: 0.39 }],
    side: [[-1.42, -0.98], [-0.92, -0.16], [-0.08, 0.62]],
    screens: [[-1.84, -1.4], [0.3, 0.92]],
  };
  const [body, gl] = hull(h, hi ? 46 : 22, hi);
  p.add(body, paint);
  if (gl) p.add(gl, glass);
  endCap(p, paint, h, 2, 1);
  endCap(p, paint, h, -2, -1);
  // assoalho, caixas de roda, para-choques com grade e placa
  p.add(rbox(3.7, 0.12, 1.5, 0.03, 1), dark, 0, 0.24, 0);
  for (const w of h.wheels) p.add(cyl(0.39, 0.39, 1.58, 18).rotateX(Math.PI / 2), dark, w.x, 0.34, 0);
  for (const s of [1, -1]) {
    p.add(rbox(0.16, 0.2, 1.46, 0.07, 3), dark, s * 1.96, 0.36, 0);
    p.add(rbox(0.012, 0.1, 0.36, 0.003, 1), k.plain('mWhite', '#ffffff', 0.38, 0, { envK: 0.6 }), s * 2.045, 0.4, 0);
  }
  for (let i = 0; i < 3; i++) p.add(rbox(0.02, 0.018, 0.74, 0.006, 1), chrome, 2.012 - i * 0.004, 0.53 + i * 0.04, 0);
  const lens = k.plain('carHl', '#f4f8ff', 0.08, 0.1, { envK: 1.7 });
  const red = k.plain('carTl', '#c81c24', 0.15, 0, { envK: 1.4 });
  for (const s of [-1, 1]) {
    const e = new THREE.SphereGeometry(0.13, hi ? 16 : 8, hi ? 10 : 6);
    e.scale(0.62, 0.6, 1.15);
    p.add(e, lens, 1.88, 0.67, s * 0.58, 0, s * -0.4, 0.2);
    p.add(rbox(0.07, 0.24, 0.13, 0.03, 2), red, -1.93, 0.82, s * 0.66);
    // vãos das portas, maçanetas, friso e retrovisor
    for (const x of [-0.95, -0.12, 0.7]) p.add(rbox(0.008, 0.5, 0.012, 0, 1), dark, x, 0.64, s * 0.866);
    for (const x of [-0.72, 0.08]) p.add(rbox(0.13, 0.026, 0.03, 0.01, 2), chrome, x, 0.79, s * 0.872);
    p.add(rbox(2.1, 0.035, 0.03, 0.01, 1), dark, -0.05, 0.4, s * 0.85);
    p.add(rbox(0.09, 0.11, 0.17, 0.035, 3), paint, 0.62, 0.99, s * 0.93);
    p.add(rbox(0.006, 0.08, 0.13, 0.002, 1), chrome, 0.572, 0.99, s * 0.935);
    for (const w of h.wheels) wheel(p, k, w.x, 0.32, s * 0.77, 0.32, 0.2, s);
  }
  for (const z of [-0.3, 0.22]) p.add(rbox(0.012, 0.012, 0.46, 0.004, 1), dark, 0.94, 1.0, z, 0, 0.12, 0);
  p.add(cyl(0.006, 0.004, 0.28, 5), dark, -1.35, 1.5, 0, 0, 0, 0.7);
  place(b, p.build({ shadow: false }), X, -0.15, Z, o.yaw ?? 0);
}
function place(b: Builder, g: THREE.Group, x: number, y: number, z: number, yaw: number): void {
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  for (const c of g.children as THREE.Mesh[]) {
    c.geometry.applyMatrix4(m);
    b.raw(c.geometry, c.material as THREE.Material);
  }
}

export interface Truck {
  g: THREE.Group;
  /** portas de trás: 0 fechadas … 1 abertas */
  doors(k: number): void;
  /** rodas: quantos metros andou desde a última chamada (negativo = de ré) */
  roll(m: number): void;
}
/** caminhão de entrega (frente = +z, traseira do baú em z ≈ −2,1). `box=false`: só a cabine e o chassi */
export function buildTruck(k: Kit, o: { box?: boolean; shadow?: boolean } = {}): Truck {
  const hi = k.tier >= 2;
  const gro = isGrocery();
  const wrap = new THREE.Group();
  const paint = k.plain('trkP' + gro, gro ? '#57b052' : '#f573a8', 0.24, 0.15, { envK: 1.3 });
  const white = k.plain('trkW', '#f6f4f1', 0.35, 0.1, { envK: 0.9 });
  const alu = k.plain('trkA', '#c9ced6', 0.32, 0.85, { envK: 1.15 });
  const dark = k.plain('trkD', '#202024', 0.65, 0.1);
  const chrome = k.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 });
  const glass = k.glass('trkGl', '#26343c', 0.5);
  const cab = new Builder();
  // cabine (perfil: traseira reta, para-brisa inclinado, nariz curto), modelada com frente em +x
  const h: Hull = {
    x0: 0,
    x1: 2.02,
    sill: 0.5,
    wy: 0.46,
    belt: [[0, 1.32], [1.5, 1.3], [1.72, 1.24], [1.92, 1.12], [2.02, 0.94]],
    top: smooth([[0, 2.2], [0.3, 2.27], [0.9, 2.28], [1.18, 2.2], [1.4, 1.86], [1.66, 1.38], [1.78, 1.28], [1.94, 1.16], [2.02, 0.98]], 5),
    half: [[0, 0.98], [1.3, 0.98], [1.75, 0.95], [1.95, 0.84], [2.02, 0.74]],
    tuck: 0.09,
    wheels: [{ x: 1.12, r: 0.56 }],
    side: [[0.16, 0.4], [0.5, 1.28]],
    screens: [[1.2, 1.64]],
  };
  const parts = hull(h, hi ? 40 : 18, hi);
  const body = new Builder();
  body.add(parts[0], paint);
  if (parts[1]) body.add(parts[1], glass);
  endCap(body, paint, h, 2.02, 1);
  body.add(rbox(0.04, 1.72, 1.9, 0.02, 1), paint, 0.01, 1.36, 0);
  const inn = k.plain('trkI', '#4a4650', 0.85, 0, { envK: 0.3 });
  // interior: assoalho, painel, volante, bancos
  body.add(rbox(1.7, 0.06, 1.8, 0.01, 1), dark, 0.9, 0.98, 0);
  body.add(rbox(0.34, 0.26, 1.72, 0.08, 2), inn, 1.52, 1.2, 0);
  body.add(new THREE.TorusGeometry(0.2, 0.017, 8, hi ? 24 : 12), dark, 1.26, 1.36, 0.46, 0, Math.PI / 2, 0.0);
  for (const z of [-0.46, 0.46]) {
    body.add(rbox(0.5, 0.14, 0.52, 0.05, 2), inn, 0.7, 1.1, z);
    body.add(rbox(0.13, 0.66, 0.5, 0.05, 2), inn, 0.42, 1.44, z, 0, 0, 0.12);
    body.add(rbox(0.1, 0.16, 0.26, 0.04, 2), inn, 0.36, 1.84, z);
  }
  // para-choque com faróis, grade e placa
  body.add(rbox(0.22, 0.3, 1.92, 0.08, 3), dark, 1.99, 0.6, 0);
  for (let i = 0; i < 5; i++) body.add(rbox(0.025, 0.022, 1.0 - i * 0.03, 0.007, 1), i % 2 ? chrome : dark, 2.045 - i * 0.004, 0.8 + i * 0.045, 0);
  body.add(rbox(0.012, 0.13, 0.42, 0.004, 1), white, 2.107, 0.6, 0);
  const lens = k.plain('carHl', '#f4f8ff', 0.08, 0.1, { envK: 1.7 });
  const amber = k.plain('trkAm', '#ff9a1a', 0.2, 0, { envK: 1.3 });
  for (const s of [-1, 1]) {
    body.add(rbox(0.1, 0.17, 0.3, 0.05, 3), chrome, 1.985, 0.88, s * 0.64, 0, s * -0.32, 0);
    body.add(rbox(0.08, 0.13, 0.25, 0.045, 3), lens, 2.012, 0.88, s * 0.645, 0, s * -0.32, 0);
    body.add(rbox(0.06, 0.13, 0.09, 0.02, 2), amber, 1.93, 0.88, s * 0.83, 0, s * -0.6, 0);
    body.add(cyl(0.055, 0.055, 0.04, 14).rotateZ(Math.PI / 2), lens, 2.09, 0.58, s * 0.62);
    // porta: vãos, maçaneta, degrau e retrovisor em braço de tubo
    for (const x of [0.45, 1.34]) body.add(rbox(0.012, x > 1 ? 0.36 : 0.76, 0.014, 0, 1), dark, x, x > 1 ? 1.12 : 0.94, s * 0.977);
    body.add(rbox(0.17, 0.035, 0.035, 0.012, 2), chrome, 0.6, 1.2, s * 0.985);
    body.add(rbox(0.4, 0.05, 0.2, 0.015, 1), alu, 0.42, 0.5, s * 0.88);
    const arm = new THREE.CatmullRomCurve3([[1.42, 1.92, s * 0.88], [1.52, 1.95, s * 1.12], [1.5, 1.6, s * 1.16], [1.46, 1.32, s * 0.98]].map((q) => new THREE.Vector3(...(q as V3))));
    body.add(new THREE.TubeGeometry(arm, 14, 0.014, 6), dark);
    body.add(rbox(0.07, 0.38, 0.2, 0.03, 2), dark, 1.5, 1.72, s * 1.16);
    body.add(rbox(0.006, 0.33, 0.16, 0.002, 1), chrome, 1.462, 1.72, s * 1.16);
  }
  for (const z of [-0.4, 0.4]) body.add(rbox(0.014, 0.5, 0.014, 0.004, 1), dark, 1.6, 1.6, z, 0.5, 0, 0.52);
  // defletor no teto e luzes
  const spoil = new THREE.SphereGeometry(1, hi ? 18 : 10, hi ? 10 : 6, 0, Math.PI * 2, 0, Math.PI / 2);
  spoil.scale(0.62, 0.34, 0.86);
  body.add(spoil, paint, 0.5, 2.24, 0);
  for (const z of [-0.7, -0.35, 0, 0.35, 0.7]) body.add(rbox(0.06, 0.04, 0.1, 0.015, 2), amber, 1.12, 2.24, z);
  const cg = body.build({ shadow: false });
  // cabine com frente em +x → gira para +z e encosta no baú
  place(cab, cg, 0, 0, 2.22, -Math.PI / 2);
  // chassi, tanque, para-lamas, lanternas
  for (const s of [-1, 1]) {
    cab.add(rbox(0.09, 0.2, 6.2, 0.01, 1), dark, s * 0.42, 0.76, 0.85);
    cab.add(rbox(0.06, 0.1, 2.0, 0.02, 1), alu, s * 1.02, 0.56, 0.72);
    cab.add(rbox(0.06, 0.1, 2.0, 0.02, 1), alu, s * 1.02, 0.36, 0.72);
    for (const z of [-0.2, 1.62]) cab.add(rbox(0.04, 0.46, 0.05, 0.01, 1), dark, s * 1.0, 0.6, z);
    // para-lama curvo e borracha atrás da roda dupla
    const fen = new THREE.CylinderGeometry(0.5, 0.5, 0.52, hi ? 18 : 10, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
    cab.add(fen, k.plain('trkFen', '#26262b', 0.75, 0), s * 0.86, 0.46, -1.05, Math.PI / 2, 0, 0);
    cab.add(rbox(0.5, 0.42, 0.014, 0.004, 1), dark, s * 0.86, 0.36, -1.66);
    cab.add(rbox(0.34, 0.12, 0.05, 0.015, 2), k.plain('carTl', '#c81c24', 0.15, 0, { envK: 1.4 }), s * 0.9, 0.62, -2.12);
    cab.add(rbox(0.12, 0.12, 0.052, 0.015, 2), amber, s * 0.66, 0.62, -2.12);
  }
  cab.add(cyl(0.26, 0.26, 0.9, 20).rotateX(Math.PI / 2), alu, -0.86, 0.55, 0.62);
  cab.add(rbox(2.2, 0.1, 0.07, 0.02, 1), dark, 0, 0.42, -2.1);
  cab.add(rbox(0.46, 0.13, 0.012, 0.004, 1), white, 0, 0.64, -2.13);
  cab.add(cyl(0.04, 0.04, 0.6, 10).rotateZ(Math.PI / 2), chrome, 0.62, 0.36, 1.9);
  const axle: THREE.Group[] = [];
  const wh = (z: number, dual: boolean) => {
    const w = new Builder();
    for (const s of [-1, 1]) {
      // roda modelada com eixo em z: gira o conjunto para o eixo x
      wheel(w, k, 0, 0, s * 0.92, 0.43, 0.24, s, true);
      if (dual) wheel(w, k, 0, 0, s * 0.66, 0.43, 0.22, s, true);
    }
    w.add(cyl(0.06, 0.06, 1.7, 10).rotateX(Math.PI / 2), dark);
    const inner = w.build({ shadow: !!o.shadow });
    inner.rotation.y = Math.PI / 2;
    const ax = new THREE.Group();
    ax.add(inner);
    ax.position.set(0, 0.43, z);
    axle.push(ax);
    wrap.add(ax);
  };
  wh(2.22 + 1.12, false);
  wh(-1.05, true);

  const dl: THREE.Object3D[] = [];
  if (o.box !== false) {
    // baú: painéis lisos com nervuras, cantoneiras de alumínio, teto e interior de madeira
    const z0 = -2.1;
    const z1 = 2.1;
    const y0 = 0.92;
    const y1 = 3.1;
    const W = 1.13;
    const L = z1 - z0;
    const H = y1 - y0;
    const cz = (z0 + z1) / 2;
    const cy = (y0 + y1) / 2;
    const wood = k.surf('trkFloor', 'wood', { rough: 1, color: '#c9a274' });
    cab.add(rbox(W * 2, 0.1, L, 0.02, 1), alu, 0, y0, cz);
    cab.add(rbox(W * 2 - 0.1, 0.02, L - 0.08, 0.004, 1), wood, 0, y0 + 0.055, cz);
    cab.add(rbox(W * 2, 0.06, L, 0.03, 2), white, 0, y1, cz);
    cab.add(rbox(W * 2 - 0.04, H, 0.05, 0.015, 1), white, 0, cy, z1 - 0.03);
    for (const s of [-1, 1]) {
      cab.add(rbox(0.045, H, L, 0.015, 1), white, s * (W - 0.022), cy, cz);
      if (hi) for (let i = 1; i < 8; i++) cab.add(rbox(0.012, H - 0.2, 0.05, 0.005, 1), white, s * (W + 0.002), cy, z0 + (i * L) / 8);
      cab.add(rbox(0.03, 0.1, L, 0.01, 1), alu, s * (W + 0.004), y0 + 0.03, cz);
      cab.add(rbox(0.05, 0.05, L, 0.02, 2), alu, s * (W - 0.01), y1 + 0.01, cz);
      for (const z of [z0 + 0.02, z1 - 0.02]) cab.add(rbox(0.06, H, 0.06, 0.02, 2), alu, s * (W - 0.02), cy, z);
      // faixa colorida e marca
      cab.add(rbox(0.012, 0.16, L - 0.1, 0.004, 1), paint, s * (W + 0.003), y0 + 0.26, cz);
      cab.add(new THREE.PlaneGeometry(3.3, 0.825), k.canvasMat('trkLogo' + gro, k.has('trkLogo' + gro) ? (null as never) : brandCanvas(1024, 256), { rough: 0.4, transparent: true }), s * (W + 0.012), cy + 0.12, cz, 0, (s * Math.PI) / 2, 0);
      for (const z of [z0 + 0.3, 0, z1 - 0.3]) cab.add(rbox(0.02, 0.05, 0.1, 0.008, 1), amber, s * (W + 0.02), y0 - 0.02, z);
      // porta de trás com dobradiças, varão e puxador
      const d = new Builder();
      d.add(rbox(W - 0.04, H - 0.1, 0.05, 0.015, 2), white, (-s * (W - 0.04)) / 2, 0, 0);
      d.add(rbox(W - 0.14, H - 0.22, 0.012, 0.004, 1), k.plain('trkW2', '#e6e3df', 0.45, 0.05), (-s * (W - 0.04)) / 2, 0, -0.028);
      d.add(cyl(0.014, 0.014, H - 0.12, 8), alu, -s * (W - 0.22), 0, -0.05);
      d.add(rbox(0.04, 0.2, 0.04, 0.012, 1), dark, -s * (W - 0.22), -0.2, -0.07);
      for (const y of [-0.9, -0.3, 0.3, 0.9]) d.add(rbox(0.14, 0.05, 0.03, 0.01, 1), alu, -s * 0.05, y, -0.034);
      d.add(rbox(W - 0.16, 0.05, 0.008, 0, 1), k.plain('carTl', '#c81c24', 0.15, 0, { envK: 1.4 }), (-s * (W - 0.04)) / 2, -H / 2 + 0.14, -0.034);
      const dg = d.build({ shadow: !!o.shadow });
      dg.position.set(s * (W - 0.02), cy, z0 - 0.01);
      dg.userData.s = s;
      wrap.add(dg);
      dl.push(dg);
    }
  }
  wrap.add(cab.build({ shadow: !!o.shadow }));
  return {
    g: wrap,
    doors: (q) => {
      for (const d of dl) d.rotation.y = -(d.userData.s as number) * q * 2.2;
    },
    roll: (m) => {
      for (const a of axle) a.rotation.x += m / 0.43;
    },
  };
}
