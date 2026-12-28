/* ============================================================
 *  JANGADA BLOOP — o Mordelão (tubarão): corpo liso por seções com esqueleto
 *  (nada ondulando do meio para a cauda), barbatanas com espessura, guelras,
 *  olhos, boca que abre com dentes em cima e embaixo — e a REDE de corda com
 *  nós que veste o corpo (mesmo esqueleto: ondula junto).
 *  Tudo gerado no aparelho; 2 desenhos (corpo + queixo), +1 com a rede.
 *  Frente = +z, cima = +y.
 * ============================================================ */
import * as THREE from 'three';
import { box, cone, paint, sph } from './models';

const Z0 = 1.6; // focinho
const Z1 = -1.55; // começo da cauda
const LEN = Z0 - Z1;
const NB = 8;
const SEG = LEN / (NB - 1);
/** dobradiça do queixo */
const HINGE_Z = 0.8;
const PALATE = 0.12;

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const tOf = (z: number) => (Z0 - z) / LEN;
/** grossura do corpo: focinho arredondado → barriga → cauda fina */
function girth(t: number): number {
  if (t <= 0) return 0;
  if (t < 0.3) return Math.pow(Math.sin((t / 0.3) * Math.PI * 0.5), 0.6);
  return 1 - 0.86 * Math.pow((t - 0.3) / 0.7, 1.3);
}
const halfW = (t: number) => Math.max(0.012, 0.5 * girth(t));
const halfTop = (t: number) => Math.max(0.012, 0.5 * girth(t) * (0.72 + 0.28 * sm(0, 0.3, t)));
const belly = (t: number) => Math.max(0.012, 0.42 * girth(t));
/** embaixo: na cabeça é o céu da boca (reto); o resto é a barriga */
function halfBot(t: number): number {
  const tH = tOf(HINGE_Z);
  const k = sm(tH, tH + 0.05, t);
  return Math.min(belly(t), PALATE) * (1 - k) + belly(t) * k;
}
/** ponto da pele em (t, ângulo): 0 = lado +x, π/2 = lombo */
function skin(t: number, a: number, out = 0, full = false): [number, number, number] {
  const s = Math.sin(a);
  const w = halfW(t) + out;
  const h = (s >= 0 ? halfTop(t) : full ? belly(t) : halfBot(t)) + out;
  return [Math.cos(a) * w, s * h, Z0 - t * LEN];
}

const BACK = new THREE.Color('#4f5cb4');
const FLANK = new THREE.Color('#7d8ce0');
const BELLY = new THREE.Color('#f6f3ff');
const MOUTH = new THREE.Color('#7a1f3c');
const _c = new THREE.Color();
function skinCol(t: number, a: number): THREE.Color {
  const s = Math.sin(a);
  // céu da boca e garganta
  if (s < -0.55 && t > 0.045 && t < tOf(HINGE_Z) + 0.045) return _c.copy(MOUTH);
  const line = s + 0.06 * Math.sin(t * 23) + 0.03 * Math.sin(t * 61);
  _c.copy(BELLY).lerp(FLANK, sm(-0.3, 0.2, line));
  _c.lerp(BACK, sm(0.25, 0.95, s) * 0.9);
  // focinho um pouco mais claro, cauda um pouco mais escura
  return _c.multiplyScalar(1.04 - 0.14 * sm(0.5, 1, t) + 0.05 * (1 - sm(0, 0.12, t)));
}

/* ---- juntador com pesos de esqueleto ---- */
class Build {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  /** `rigid` = z de onde a peça está presa (não entorta); sem ele cada vértice segue a sua altura do corpo */
  add(g: THREE.BufferGeometry, rigid?: number): void {
    const n = g.index ? g.toNonIndexed() : g;
    const p = n.getAttribute('position');
    const nn = n.getAttribute('normal');
    const c = n.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(nn.getX(i), nn.getY(i), nn.getZ(i));
      this.col.push(c.getX(i), c.getY(i), c.getZ(i));
      const f = Math.min(NB - 1.0001, Math.max(0, (Z0 - (rigid ?? p.getZ(i))) / SEG));
      const i0 = Math.floor(f);
      this.si.push(i0, i0 + 1, 0, 0);
      this.sw.push(1 - (f - i0), f - i0, 0, 0);
    }
    if (n !== g) n.dispose();
    g.dispose();
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.computeBoundingSphere();
    return g;
  }
}
/** malha indexada (posições + cores) → normais suaves */
function smooth(pos: number[], col: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function bodyGeo(): THREE.BufferGeometry {
  const R = 26;
  const N = 18;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= R; i++) {
    // mais anéis na cabeça (boca, olhos) do que no rabo
    const t = Math.pow(i / R, 1.25);
    for (let s = 0; s < N; s++) {
      const a = (s / N) * Math.PI * 2;
      pos.push(...skin(t, a));
      const c = skinCol(t, a);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < R; i++)
    for (let s = 0; s < N; s++) {
      const a = i * N + s;
      const b = i * N + ((s + 1) % N);
      idx.push(a, a + N, b, b, a + N, b + N);
    }
  // tampa do rabo (a do focinho fecha num ponto)
  const c0 = pos.length / 3;
  pos.push(0, 0, Z1);
  col.push(BACK.r, BACK.g, BACK.b);
  for (let s = 0; s < N; s++) idx.push(c0, R * N + ((s + 1) % N), R * N + s);
  return smooth(pos, col, idx);
}

interface FinO {
  root: [number, number, number];
  /** para onde a barbatana cresce / para onde fica a borda de trás (não precisam ser unitários) */
  span: [number, number, number];
  chord: [number, number, number];
  len: number;
  c0: number;
  c1: number;
  sweep: number;
  th: number;
  col: string;
  tip?: string;
}
/** barbatana: perfil de asa (grossa na raiz, fina na ponta), borda de trás curva */
function fin(o: FinO): THREE.BufferGeometry {
  const S = new THREE.Vector3(...o.span).normalize();
  const C = new THREE.Vector3(...o.chord).normalize();
  const T = new THREE.Vector3().crossVectors(S, C).normalize();
  const n = 7;
  const P = 8;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c0 = new THREE.Color(o.col);
  const c1 = new THREE.Color(o.tip ?? o.col).multiplyScalar(0.78);
  const prof: [number, number][] = [[0, 0], [0.1, 0.75], [0.32, 1], [0.7, 0.55], [1, 0], [0.7, -0.55], [0.32, -1], [0.1, -0.75]];
  const v = new THREE.Vector3();
  for (let j = 0; j <= n; j++) {
    const f = j / n;
    const c = o.c1 + (o.c0 - o.c1) * Math.pow(1 - f, 0.8);
    const th = o.th * (1 - f * 0.86);
    const back = o.sweep * o.len * Math.pow(f, 1.35);
    _c.copy(c0).lerp(c1, f * f);
    for (const [u, w] of prof) {
      v.set(o.root[0], o.root[1], o.root[2]).addScaledVector(S, o.len * f).addScaledVector(C, back + u * c).addScaledVector(T, w * th);
      pos.push(v.x, v.y, v.z);
      // borda de trás um pouco mais clara (fininha, deixa passar luz)
      const k = 1 + 0.12 * sm(0.6, 1, u);
      col.push(_c.r * k, _c.g * k, _c.b * k);
    }
  }
  for (let j = 0; j < n; j++)
    for (let s = 0; s < P; s++) {
      const a = j * P + s;
      const b = j * P + ((s + 1) % P);
      idx.push(a, a + P, b, b, a + P, b + P);
    }
  const tip = pos.length / 3;
  v.set(o.root[0], o.root[1], o.root[2]).addScaledVector(S, o.len * 1.04).addScaledVector(C, o.sweep * o.len * 1.08 + o.c1 * 0.6);
  pos.push(v.x, v.y, v.z);
  col.push(c1.r, c1.g, c1.b);
  for (let s = 0; s < P; s++) idx.push(n * P + s, tip, n * P + ((s + 1) % P));
  return smooth(pos, col, idx);
}

/** fenda de guelra colada na pele (crescente escuro) */
function gill(z: number, side: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const n = 6;
  const dark = new THREE.Color('#2f3682');
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const a0 = -0.22 + f * 0.7;
    const a = side > 0 ? a0 : Math.PI - a0;
    const zz = z + 0.07 * (f - 0.5) * (f - 0.5) * 4 - 0.07;
    const wd = 0.008 + 0.014 * Math.sin(f * Math.PI);
    for (const dz of [wd, -wd]) {
      const p = skin(tOf(zz + dz), a, 0.006);
      pos.push(p[0], p[1], p[2]);
      col.push(dark.r, dark.g, dark.b);
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    if (side > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  return smooth(pos, col, idx);
}

/** queixo: meia casca por seções + língua + dentes de baixo (gira na dobradiça) */
function jawGeo(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const R = 8;
  const N = 9;
  const tip = 1.4;
  const white = new THREE.Color('#f3f0fb');
  for (let i = 0; i <= R; i++) {
    const f = i / R;
    const z = HINGE_Z - 0.05 + (tip - HINGE_Z + 0.05) * f;
    const t = tOf(z);
    const round = Math.sqrt(Math.max(0, 1 - Math.pow(f, 2.6)));
    const w = halfW(t) * 0.965 * (0.35 + 0.65 * round);
    const d = Math.max(0.03, (belly(t) - PALATE) * (0.22 + 0.78 * round));
    for (let s = 0; s <= N; s++) {
      const a = Math.PI + (s / N) * Math.PI;
      pos.push(Math.cos(a) * w, Math.sin(a) * d, z - HINGE_Z);
      const k = 0.9 + 0.1 * Math.abs(Math.cos(a));
      col.push(white.r * k, white.g * k, white.b * k);
    }
  }
  for (let i = 0; i < R; i++)
    for (let s = 0; s < N; s++) {
      const a = i * (N + 1) + s;
      idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1);
    }
  // ponta fechada
  const c0 = pos.length / 3;
  pos.push(0, -0.02, tip - HINGE_Z + 0.03);
  col.push(white.r, white.g, white.b);
  for (let s = 0; s < N; s++) idx.push(R * (N + 1) + s, R * (N + 1) + s + 1, c0);
  const shell = smooth(pos, col, idx).toNonIndexed();
  // tampa de cima (dentro da boca) + língua
  const tp: number[] = [];
  const tc: number[] = [];
  const ti: number[] = [];
  for (let i = 0; i <= R; i++) {
    const f = i / R;
    const z = HINGE_Z - 0.05 + (tip - HINGE_Z + 0.05) * f;
    const w = halfW(tOf(z)) * 0.965 * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - Math.pow(f, 2.6))));
    tp.push(-w, 0, z - HINGE_Z, w, 0, z - HINGE_Z);
    tc.push(MOUTH.r, MOUTH.g, MOUTH.b, MOUTH.r, MOUTH.g, MOUTH.b);
  }
  for (let i = 0; i < R; i++) ti.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  const top = smooth(tp, tc, ti).toNonIndexed();
  const parts: THREE.BufferGeometry[] = [shell, top, sph(0.16, '#f07a9a', 0, 0.0, 0.26, 1, 0.22, 1.5, 8)];
  // dentes de baixo: arco pela beirada
  for (let i = 0; i < 9; i++) {
    const f = i / 8;
    const a = (f - 0.5) * 2.5;
    const z = 0.2 + Math.cos(a) * 0.36;
    const w = halfW(tOf(z + HINGE_Z)) * 0.8 * Math.min(1, 0.45 + Math.cos(a) * 0.8);
    parts.push(cone(0.03, 0.095, '#ffffff', Math.sin(a) * Math.max(0.05, w) * 1.05, 0.04, z, 0, 0, 0, 4));
  }
  const b = new Build();
  for (const g of parts) b.add(g, Z0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  return g;
}

/* ---- rede: malha em losango de corda, com nó em cada cruzamento, vestindo o corpo ---- */
function rope(b: Build, p0: number[], p1: number[], r: number, col: THREE.Color): void {
  const A = new THREE.Vector3(p0[0], p0[1], p0[2]);
  const B = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const d = new THREE.Vector3().subVectors(B, A);
  if (d.lengthSq() < 1e-8) return;
  const u = new THREE.Vector3(0, 1, 0).cross(d);
  if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
  u.normalize();
  const v = new THREE.Vector3().crossVectors(d, u).normalize();
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    ring.push(new THREE.Vector3().addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a)));
  }
  const f = Math.min(NB - 1.0001, Math.max(0, (Z0 - (A.z + B.z) * 0.5) / SEG));
  const i0 = Math.floor(f);
  const push = (P: THREE.Vector3, n: THREE.Vector3) => {
    b.pos.push(P.x + n.x * r, P.y + n.y * r, P.z + n.z * r);
    b.nor.push(n.x, n.y, n.z);
    b.col.push(col.r, col.g, col.b);
    b.si.push(i0, i0 + 1, 0, 0);
    b.sw.push(1 - (f - i0), f - i0, 0, 0);
  };
  for (let i = 0; i < 3; i++) {
    const n0 = ring[i];
    const n1 = ring[(i + 1) % 3];
    push(A, n0);
    push(A, n1);
    push(B, n0);
    push(A, n1);
    push(B, n1);
    push(B, n0);
  }
}
function netGeo(): THREE.BufferGeometry {
  const b = new Build();
  const N = 9;
  const rows = 12;
  const t0 = 0.1;
  const t1 = 0.93;
  const OUT = 0.028;
  const tan = new THREE.Color('#dcc48e');
  const tan2 = new THREE.Color('#c4a66a');
  const knot = new THREE.Color('#9c7c44');
  const node = (i: number, k: number): [number, number] => [t0 + ((t1 - t0) * i) / rows, ((k + (i % 2) * 0.5) / N) * Math.PI * 2];
  const at = (t: number, a: number) => skin(t, a, OUT + 0.012 * Math.max(0, -Math.sin(a)), true);
  const line = (ta: number, aa: number, tb: number, ab: number, col: THREE.Color, r = 0.011) => {
    // a corda acompanha a curva da pele (3 pedaços por lado do losango)
    let p = at(ta, aa);
    for (let s = 1; s <= 3; s++) {
      const q = at(ta + ((tb - ta) * s) / 3, aa + ((ab - aa) * s) / 3);
      rope(b, p, q, r, col);
      p = q;
    }
  };
  for (let i = 0; i <= rows; i++)
    for (let k = 0; k < N; k++) {
      const [t, a] = node(i, k);
      const p = at(t, a);
      b.add(paint(new THREE.OctahedronGeometry(0.026, 0), '#9c7c44').translate(p[0], p[1], p[2]));
      if (i === rows) continue;
      const step = (Math.PI * 2) / N;
      const [tn] = node(i + 1, 0);
      const off = i % 2 ? 0.5 : -0.5;
      line(t, a, tn, a + off * step, (i + k) % 2 ? tan : tan2);
      line(t, a, tn, a + (off + (i % 2 ? -1 : 1)) * step, (i + k) % 2 ? tan2 : tan);
    }
  // cordão de fechar nas duas bocas da rede (mais grosso)
  for (const i of [0, rows])
    for (let k = 0; k < N; k++) {
      const [t, a] = node(i, k);
      line(t, a, t, a + (Math.PI * 2) / N, knot, 0.016);
    }
  return b.geo();
}

export interface SharkModel {
  root: THREE.Group;
  jaw: THREE.Object3D;
  /** rede de corda (aparece quando o lança-rede acerta) */
  net: THREE.Object3D;
  /** nado: fase (rad) e força (0 parado … 1 nadando, >1 fugindo) */
  swim(phase: number, amp: number): void;
  setMaterial(m: THREE.Material): void;
}

let BODY: THREE.BufferGeometry | null = null;
let JAW: THREE.BufferGeometry | null = null;
let NET: THREE.BufferGeometry | null = null;
let SKIN_MAT: THREE.MeshPhongMaterial | null = null;
let NET_MAT: THREE.MeshLambertMaterial | null = null;

function buildBody(): THREE.BufferGeometry {
  const b = new Build();
  b.add(bodyGeo());
  const fc = '#4a56ac';
  // dorsal, peitorais, pélvicas, 2ª dorsal, anal e a cauda em meia-lua
  b.add(fin({ root: [0, halfTop(tOf(0.3)) - 0.09, 0.42], span: [0, 1, -0.12], chord: [0, 0, -1], len: 0.66, c0: 0.62, c1: 0.1, sweep: 0.62, th: 0.05, col: fc }));
  for (const s of [1, -1]) {
    b.add(fin({ root: [s * 0.36, -0.2, 0.62], span: [s * 0.86, -0.42, -0.1], chord: [s * 0.1, 0.05, -1], len: 0.82, c0: 0.42, c1: 0.08, sweep: 0.5, th: 0.04, col: fc, tip: '#3c4696' }));
    b.add(fin({ root: [s * 0.16, -0.2, -0.52], span: [s * 0.6, -0.8, -0.1], chord: [0, 0, -1], len: 0.26, c0: 0.22, c1: 0.05, sweep: 0.5, th: 0.025, col: fc }));
  }
  b.add(fin({ root: [0, halfTop(tOf(-0.8)) - 0.04, -0.72], span: [0, 1, -0.15], chord: [0, 0, -1], len: 0.2, c0: 0.2, c1: 0.05, sweep: 0.6, th: 0.025, col: fc }));
  b.add(fin({ root: [0, -belly(tOf(-0.85)) + 0.04, -0.78], span: [0, -1, -0.15], chord: [0, 0, -1], len: 0.16, c0: 0.17, c1: 0.04, sweep: 0.6, th: 0.02, col: fc }));
  b.add(fin({ root: [0, 0.0, Z1 + 0.12], span: [0, 0.8, -0.6], chord: [0, -0.6, -0.8], len: 1.0, c0: 0.4, c1: 0.08, sweep: 0.12, th: 0.045, col: fc, tip: '#3c4696' }), Z1);
  b.add(fin({ root: [0, 0.0, Z1 + 0.1], span: [0, -0.84, -0.55], chord: [0, 0.55, -0.84], len: 0.62, c0: 0.34, c1: 0.07, sweep: 0.1, th: 0.04, col: fc, tip: '#3c4696' }), Z1);
  for (const s of [1, -1]) {
    for (let i = 0; i < 5; i++) b.add(gill(0.7 - i * 0.085, s));
    // olho: branco, pupila, brilho e a sobrancelha brava
    const ez = 1.12;
    const t = tOf(ez);
    const ex = halfW(t) * Math.cos(0.42);
    const ey = halfTop(t) * Math.sin(0.42);
    b.add(sph(0.13, '#ffffff', s * (ex - 0.045), ey, ez, 0.55, 1, 1, 12), Z0);
    b.add(sph(0.075, '#14122e', s * (ex + 0.014), ey - 0.005, ez + 0.035, 0.5, 1, 1, 10), Z0);
    b.add(sph(0.028, '#ffffff', s * (ex + 0.05), ey + 0.035, ez + 0.07, 1, 1, 1, 6), Z0);
    b.add(box(0.05, 0.035, 0.26, '#39428f', s * (ex - 0.01), ey + 0.14, ez + 0.01, 0.36, 0, s * -0.5, 0), Z0);
    // narina
    b.add(sph(0.018, '#2a2f70', s * 0.11, 0.035, 1.5, 1, 0.7, 1.2, 6), Z0);
  }
  // dentes de cima: arco na beirada do céu da boca (aparecem mesmo de boca fechada)
  for (let i = 0; i < 11; i++) {
    const a = ((i / 10) - 0.5) * 2.6;
    const z = 1.0 + Math.cos(a) * 0.44;
    const w = halfW(tOf(z)) * Math.min(1, 0.4 + Math.cos(a) * 0.9);
    b.add(cone(0.034, 0.11, '#ffffff', Math.sin(a) * Math.max(0.04, w) * 0.99, -PALATE - 0.04, z, Math.PI, 0, 0, 4), Z0);
  }
  return b.geo();
}

export function sharkModel(): SharkModel {
  BODY ??= buildBody();
  JAW ??= jawGeo();
  SKIN_MAT ??= new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 46, specular: new THREE.Color('#3a4258') });
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < NB; i++) {
    const bn = new THREE.Bone();
    if (i === 0) bn.position.set(0, 0, Z0);
    else {
      bn.position.set(0, 0, -SEG);
      bones[i - 1].add(bn);
    }
    bones.push(bn);
  }
  const skeleton = new THREE.Skeleton(bones);
  const body = new THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>(BODY, SKIN_MAT);
  body.add(bones[0]);
  body.bind(skeleton);
  body.frustumCulled = false;
  inner.add(body);
  const jaw = new THREE.Group();
  jaw.position.set(0, -PALATE - 0.005, HINGE_Z - Z0);
  const jawMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(JAW, SKIN_MAT);
  jaw.add(jawMesh);
  bones[0].add(jaw);
  // a rede só é montada quando for usada pela primeira vez
  const net = new THREE.Group();
  net.visible = false;
  inner.add(net);
  let netMesh: THREE.SkinnedMesh | null = null;
  const ensureNet = () => {
    if (netMesh) return;
    NET ??= netGeo();
    NET_MAT ??= new THREE.MeshLambertMaterial({ vertexColors: true });
    netMesh = new THREE.SkinnedMesh(NET, NET_MAT);
    netMesh.bind(skeleton, body.bindMatrix);
    netMesh.frustumCulled = false;
    net.add(netMesh);
  };
  return {
    root,
    jaw,
    net,
    swim(phase, amp) {
      if (net.visible) ensureNet();
      for (let i = 2; i < NB; i++) {
        const k = (i - 1) / (NB - 2);
        bones[i].rotation.y = amp * (0.035 + 0.2 * Math.pow(k, 1.4)) * Math.sin(phase - i * 0.78);
      }
      // a cabeça balança ao contrário do rabo (o corpo todo serpenteia)
      inner.rotation.y = -amp * 0.07 * Math.sin(phase - 0.9);
      inner.position.x = amp * 0.05 * Math.sin(phase - 2.2);
    },
    setMaterial(m) {
      body.material = m;
      jawMesh.material = m;
    },
  };
}
