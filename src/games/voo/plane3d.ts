/* ============================================================
 *  POUSO FORÇADO — o avião por fora: jato comercial de corredor
 *  único (desenho próprio, Bloop Air). Tudo procedural:
 *   - fuselagem por seções varridas (nariz caído, para-brisa em
 *     máscara, cauda que sobe até a saída da APU), pintada em textura
 *     (janelas, portas, faixas, letreiro, linhas de painel);
 *   - asas/deriva/estabilizadores por perfil aerodinâmico varrido, com
 *     enflechamento, quebra no bordo de fuga, diedro e pontas curvas;
 *   - slats, flapes Fowler, ailerons, spoilers, profundores e leme em
 *     peças de verdade, cada uma na sua linha de articulação;
 *   - nacele com lábio polido, pás torcidas girando, bocal e cone;
 *   - trem com amortecedor, rodas que giram e portas; luzes.
 *  Mesmo sistema do interior (data.ts): x direita, y cima, nariz em -z,
 *  piso da cabine em y=0. A cabine (4 m < z < 21 m) cabe dentro.
 * ============================================================ */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from '../../3d/common/geo';
import { canvas, INK } from '../../3d/common/tex';
import type { Livery } from './data';

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** o GeoBuilder converte a cor duas vezes (sai escura e saturada): compensa para bater com as texturas */
const VC = new THREE.Color();
export function vc(col: string): string {
  VC.set(col);
  const c = VC.getHex(THREE.SRGBColorSpace);
  return '#' + VC.setRGB(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, THREE.LinearSRGBColorSpace).getHexString(THREE.SRGBColorSpace);
}

/** centro da fuselagem (o piso da cabine fica um pouco abaixo do meio) */
export const FUSE_Y = 1.1;
export const FUSE_R = 2.05;
/** ponto de giro (perto do centro de gravidade) e altura das rodas com o trem baixado */
export const CG_Z = 10;
export const WHEEL_Y = -2.67;
/** eixo dos motores: x (±), y e z do bocal — fogo, fumaça e rastros saem daqui */
export const ENG = { x: 5.8, y: -0.98, z0: 4.1, z1: 8.6 };
export const HALF_SPAN = 17.4;
const Z0 = -6.95;
const Z1 = 29.6;

export interface ExtRefs {
  group: THREE.Group;
  /** só aparece visto de fora (vidros, pinos, luzes…): escondido na 1ª pessoa */
  outer: THREE.Object3D[];
  /** pernas do trem: girar com `gearPose` */
  gear: THREE.Group[];
  wheels: THREE.Object3D[];
  gearDoors: { g: THREE.Group; open: number; keep: boolean }[];
  beacon: THREE.Group;
  strobes: THREE.Object3D[];
  landing: THREE.Sprite[];
  fans: THREE.Mesh[];
  /** disco borrado na frente de cada ventoinha (opacidade ∝ rotação) */
  fanBlur: THREE.Mesh[];
  /** asas (pivô na raiz: flexão sob carga g) — [esquerda, direita] */
  wings: THREE.Group[];
  /** superfícies articuladas (rotation.x; + = bordo de fuga para baixo / leme para a direita) */
  ailerons: THREE.Group[];
  flaps: THREE.Group[];
  slats: THREE.Group[];
  spoilers: THREE.Group[];
  elevators: THREE.Group[];
  rudder: THREE.Group;
  /** pontas das asas (local do avião) para os vórtices */
  tips: THREE.Vector3[];
  engFire: THREE.Mesh[];
  /** pintura da fuselagem: o brilho das janelas sobe ao entardecer */
  paint: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  dispose: () => void;
}

export interface PlaneOpts {
  /** materiais PBR (nível alto) ou Phong (leve) */
  standard: boolean;
  /** 0..3 */
  tier: number;
  env?: THREE.Texture | null;
}

/* ------------------------------ fuselagem ------------------------------ */

/** z, meia-largura, topo, barriga (relativos a FUSE_Y) */
const ST: [number, number, number, number][] = [
  [-6.95, 0.03, -0.42, -0.48],
  [-6.84, 0.3, -0.14, -0.76],
  [-6.6, 0.58, 0.08, -1.02],
  [-6.2, 0.9, 0.32, -1.27],
  [-5.7, 1.2, 0.58, -1.5],
  [-5.2, 1.44, 0.98, -1.68],
  [-4.7, 1.63, 1.4, -1.8],
  [-4.2, 1.78, 1.68, -1.89],
  [-3.6, 1.9, 1.87, -1.97],
  [-2.9, 1.99, 1.98, -2.02],
  [-2.0, 2.04, 2.04, -2.05],
  [-1.0, 2.05, 2.05, -2.05],
  [17.4, 2.05, 2.05, -2.05],
  [19.0, 2.04, 2.05, -1.93],
  [21.0, 1.94, 2.04, -1.55],
  [23.0, 1.72, 2.01, -1.02],
  [25.0, 1.37, 1.95, -0.4],
  [27.0, 0.93, 1.85, 0.3],
  [28.4, 0.57, 1.73, 0.8],
  [29.3, 0.3, 1.58, 1.08],
  [29.6, 0.2, 1.5, 1.14],
];
/** interpolação cúbica monótona (sem "barrigas" entre as seções) */
function spline(k: 1 | 2 | 3, z: number): number {
  const n = ST.length;
  if (z <= ST[0][0]) return ST[0][k];
  if (z >= ST[n - 1][0]) return ST[n - 1][k];
  let i = 0;
  while (z > ST[i + 1][0]) i++;
  const sl = (a: number) => (ST[a + 1][k] - ST[a][k]) / (ST[a + 1][0] - ST[a][0]);
  const tan = (a: number) => {
    if (a <= 0) return sl(0);
    if (a >= n - 1) return sl(n - 2);
    const m0 = sl(a - 1);
    const m1 = sl(a);
    return m0 * m1 <= 0 ? 0 : (2 * m0 * m1) / (m0 + m1);
  };
  const h = ST[i + 1][0] - ST[i][0];
  const t = (z - ST[i][0]) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ST[i][k] + (t3 - 2 * t2 + t) * h * tan(i) + (-2 * t3 + 3 * t2) * ST[i + 1][k] + (t3 - t2) * h * tan(i + 1);
}
/** ponto da casca: a = ângulo a partir do topo (0), + para a direita; off = para fora */
export function skin(z: number, a: number, off = 0, out = new THREE.Vector3()): THREE.Vector3 {
  const w = spline(1, z);
  const t = spline(2, z);
  const b = spline(3, z);
  // meio da seção: na cauda e no nariz o ponto mais largo acompanha o eixo
  const m = (t + b) / 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const h = (t - b) / 2;
  out.set(w * s, FUSE_Y + m + h * c, z);
  if (off) {
    const l = Math.hypot(s / Math.max(0.05, w), c / Math.max(0.05, h));
    out.x += ((s / Math.max(0.05, w)) / l) * off;
    out.y += ((c / Math.max(0.05, h)) / l) * off;
  }
  return out;
}

function fuselageGeo(seg: number, fine: boolean): THREE.BufferGeometry {
  const zs: number[] = [];
  const add = (a: number, b: number, n: number) => {
    for (let i = 0; i < n; i++) zs.push(lerp(a, b, i / n));
  };
  add(-6.95, -6.2, fine ? 7 : 4);
  add(-6.2, -3, fine ? 14 : 8);
  add(-3, -1, 3);
  add(-1, 17.4, 5);
  add(17.4, 27, fine ? 12 : 7);
  add(27, 29.6, fine ? 6 : 3);
  zs.push(29.6);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  for (const z of zs)
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU;
      skin(z, a, 0, v);
      pos.push(v.x, v.y, v.z);
      uv.push((z - Z0) / (Z1 - Z0), 1 - j / seg);
    }
  const W = seg + 1;
  for (let i = 0; i < zs.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * W + j;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // costura no topo: mesma normal dos dois lados
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < zs.length; i++) {
    const a = i * W;
    const b = a + seg;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/** remendo curvo colado na casca: 4 cantos em (z, ângulo), espelhável */
function patchGeo(q: [number, number][], side: number, off: number, n = 5): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const u = i / n;
      const w = j / n;
      const z = lerp(lerp(q[0][0], q[1][0], u), lerp(q[3][0], q[2][0], u), w);
      const a = lerp(lerp(q[0][1], q[1][1], u), lerp(q[3][1], q[2][1], u), w);
      skin(z, a * side, off, v);
      pos.push(v.x, v.y, v.z);
    }
  const W = n + 1;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = i * W + j;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return faceOut(g);
}
/** garante faces para fora do eixo do avião */
function faceOut(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeVertexNormals();
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  let d = 0;
  for (let i = 0; i < p.count; i++) d += n.getX(i) * p.getX(i) + n.getY(i) * (p.getY(i) - FUSE_Y);
  if (d < 0) flip(g);
  return g;
}
function flip(g: THREE.BufferGeometry): void {
  const ix = g.index!;
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i);
    ix.setX(i, ix.getX(i + 1));
    ix.setX(i + 1, a);
  }
  g.computeVertexNormals();
}

/* ------------------------------ superfícies aerodinâmicas ------------------------------ */

/** estação de uma superfície: posição do bordo de ataque, corda e espessura relativa */
interface Sta {
  /** deslocamento ao longo da envergadura (x da asa, y da deriva) */
  s: number;
  /** eixo de espessura (y da asa, 0 na deriva) */
  h: number;
  le: number;
  c: number;
  t: number;
  /** inclinação da seção na ponta curva (0 = deitada, 1 = em pé) */
  up?: number;
}
/** meia-espessura do perfil na fração de corda t (máx. ~36% da corda, bordo de fuga fino) */
const thick = (t: number, k: number) => 5 * k * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1015 * t * t * t * t);
const CH_FULL = [0, 0.012, 0.045, 0.11, 0.22, 0.38, 0.56, 0.74, 0.9, 1];
const staAt = (S: Sta[], s: number): Sta => {
  let i = 0;
  while (i < S.length - 2 && s > S[i + 1].s) i++;
  const a = S[i];
  const b = S[i + 1];
  const k = clamp((s - a.s) / (b.s - a.s), 0, 1);
  return { s, h: lerp(a.h, b.h, k), le: lerp(a.le, b.le, k), c: lerp(a.c, b.c, k), t: lerp(a.t, b.t, k), up: lerp(a.up ?? 0, b.up ?? 0, k) };
};
type Map3 = (s: number, h: number, z: number, out: THREE.Vector3) => void;

/** trecho de perfil entre as frações de corda t0..t1, varrido pelas estações (sólido fechado) */
function foil(sts: Sta[], t0: number, t1: number, map: Map3, camber: number, uvOf: (p: THREE.Vector3) => [number, number]): THREE.BufferGeometry {
  const ts = [t0, ...CH_FULL.filter((t) => t > t0 + 0.01 && t < t1 - 0.01), t1];
  const loop: [number, number][] = [];
  for (let i = ts.length - 1; i >= 0; i--) loop.push([ts[i], 1]);
  for (let i = t0 === 0 ? 1 : 0; i < ts.length; i++) loop.push([ts[i], -1]);
  const N = loop.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const put = (st: Sta, t: number, sg: number) => {
    const mid = camber * st.c * (t < 0.45 ? 1 - ((0.45 - t) / 0.45) ** 2 : 1 - ((t - 0.45) / 0.55) ** 2) * 0.5;
    const th = Math.max(thick(t, st.t) * st.c, 0.008);
    const y = mid + sg * th;
    // na ponta curva a espessura vira para o lado
    const up = st.up ?? 0;
    const an = (up * Math.PI) / 2;
    map(st.s - Math.sin(an) * y, st.h + Math.cos(an) * y, st.le + t * st.c, v);
    pos.push(v.x, v.y, v.z);
    const q = uvOf(v);
    uv.push(q[0], q[1]);
  };
  for (const st of sts) for (const [t, sg] of loop) put(st, t, sg);
  for (let i = 0; i < sts.length - 1; i++)
    for (let j = 0; j < N; j++) {
      const a = i * N + j;
      const b = i * N + ((j + 1) % N);
      idx.push(a, a + N, b, b, a + N, b + N);
    }
  // tampas
  for (const [i, sg] of [
    [0, 1],
    [sts.length - 1, -1],
  ]) {
    const base = pos.length / 3;
    for (const [t, q] of loop) put(sts[i], t, q);
    for (let j = 1; j < N - 1; j++) sg > 0 ? idx.push(base, base + j, base + j + 1) : idx.push(base, base + j + 1, base + j);
  }
  let g: THREE.BufferGeometry = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // volume com sinal: vira tudo se as faces saíram para dentro (lado espelhado)
  let vol = 0;
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    A.fromArray(pos, idx[i] * 3);
    B.fromArray(pos, idx[i + 1] * 3);
    C.fromArray(pos, idx[i + 2] * 3);
    vol += A.dot(B.cross(C));
  }
  if (vol < 0) flip(g);
  const f = toCreasedNormals(g, 0.7);
  g.dispose();
  g = f;
  return g;
}

function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const keys = ['position', 'normal', 'uv'];
  let n = 0;
  for (const g of list) n += g.getAttribute('position').count;
  const out = new THREE.BufferGeometry();
  for (const k of keys) {
    const sz = k === 'uv' ? 2 : 3;
    const a = new Float32Array(n * sz);
    let o = 0;
    for (const g of list) {
      const b = g.getAttribute(k);
      if (b) a.set(b.array as Float32Array, o);
      o += g.getAttribute('position').count * sz;
    }
    out.setAttribute(k, new THREE.BufferAttribute(a, sz));
  }
  for (const g of list) g.dispose();
  return out;
}

/* asa: raiz dentro da fuselagem, enflechamento ~27°, quebra no bordo de fuga em x=6,2, ponta curva para cima */
const DIH = 0.088;
const WY = -0.66;
const wy = (x: number) => WY + Math.max(0, x - 1.6) * DIH + Math.max(0, x - 8) ** 2 * 0.0016;
const WING: Sta[] = [
  { s: 1.2, h: WY, le: 5.3, c: 7.5, t: 0.145 },
  { s: 2.0, h: wy(2), le: 5.75, c: 7.05, t: 0.14 },
  { s: 6.2, h: wy(6.2), le: 8.0, c: 4.55, t: 0.118 },
  { s: 11.2, h: wy(11.2), le: 10.65, c: 3.05, t: 0.108 },
  { s: 15.4, h: wy(15.4), le: 12.85, c: 1.95, t: 0.1 },
  { s: 16.35, h: wy(16.35), le: 13.35, c: 1.7, t: 0.098 },
];
/** ponta curva (sharklet) */
const TIPW: Sta[] = [
  WING[5],
  { s: 16.8, h: wy(16.35) + 0.1, le: 13.75, c: 1.5, t: 0.094, up: 0.25 },
  { s: 17.12, h: wy(16.35) + 0.38, le: 14.12, c: 1.32, t: 0.09, up: 0.55 },
  { s: 17.3, h: wy(16.35) + 0.85, le: 14.55, c: 1.14, t: 0.085, up: 0.8 },
  { s: 17.46, h: wy(16.35) + 1.6, le: 15.1, c: 0.85, t: 0.08, up: 0.88 },
  { s: 17.6, h: wy(16.35) + 2.25, le: 15.6, c: 0.52, t: 0.08, up: 0.9 },
];
const TAILH: Sta[] = [
  { s: 0.5, h: 2.55, le: 23.5, c: 3.9, t: 0.1 },
  { s: 1.1, h: 2.6, le: 23.9, c: 3.6, t: 0.1 },
  { s: 6.0, h: 3.1, le: 27.0, c: 1.55, t: 0.09 },
  { s: 6.3, h: 3.13, le: 27.35, c: 1.15, t: 0.07 },
];
const FIN_Y = FUSE_Y + 1.85;
const FIN: Sta[] = [
  { s: FIN_Y - 0.1, h: 0, le: 20.3, c: 6.6, t: 0.1 },
  { s: FIN_Y + 0.9, h: 0, le: 21.55, c: 5.55, t: 0.098 },
  { s: FIN_Y + 5.7, h: 0, le: 25.75, c: 2.45, t: 0.09 },
  { s: FIN_Y + 6.0, h: 0, le: 26.15, c: 2.0, t: 0.06 },
];

/* ------------------------------ texturas ------------------------------ */

const tint = (c: string, k: number) => '#' + new THREE.Color(c).lerp(new THREE.Color(k > 0 ? '#ffffff' : '#000000'), Math.abs(k)).getHexString();

function tex(cv: HTMLCanvasElement, aniso = 8): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

/** pintura da fuselagem aberta em folha: x = comprimento, y = volta (0 topo, 1/2 barriga) */
function fusePaint(l: Livery, W: number): { map: THREE.CanvasTexture; glow: THREE.CanvasTexture } {
  const H = W / 2;
  const [cv, c] = canvas(W, H);
  const gw = W / 2;
  const [gc, g] = canvas(gw, gw / 2);
  const ppm = W / (Z1 - Z0);
  const X = (z: number) => (z - Z0) * ppm;
  const Y = (a: number) => (a / TAU) * H;
  const vpm = H / (TAU * FUSE_R); // px por metro na volta
  c.fillStyle = l.body;
  c.fillRect(0, 0, W, H);
  // leve sujeira/variação para não parecer plástico
  for (let i = 0; i < 240; i++) {
    c.fillStyle = `rgba(20,30,60,${0.006 + Math.random() * 0.014})`;
    c.fillRect(Math.random() * W, Math.random() * H, 20 + Math.random() * 160, 2 + Math.random() * 14);
  }
  // barriga com borda em curva suave que sobe para a cauda
  const both = (fn: (a: (deg: number) => number) => void) => {
    fn((x) => Y(x));
    fn((x) => Y(TAU - x));
  };
  const band = (col: string | CanvasGradient, top: (z: number) => number, bot: (z: number) => number, z0: number, z1: number) =>
    both((A) => {
      c.fillStyle = col;
      c.beginPath();
      for (let i = 0; i <= 80; i++) {
        const z = lerp(z0, z1, i / 80);
        c[i ? 'lineTo' : 'moveTo'](X(z), A(top(z)));
      }
      for (let i = 80; i >= 0; i--) {
        const z = lerp(z0, z1, i / 80);
        c.lineTo(X(z), A(bot(z)));
      }
      c.fill();
    });
  const sm = (a: number, b: number, z: number) => {
    const k = clamp((z - a) / (b - a), 0, 1);
    return k * k * (3 - 2 * k);
  };
  // onda da Bloop Air: nasce fina embaixo do nariz, engorda e sobe até tomar a cauda
  const wave = (z: number, off: number) => 2.42 + off - sm(-6, 6, z) * 0.12 - sm(12, 25.5, z) * 2.3 - Math.sin((z + 6) * 0.2) * 0.05;
  const rainbow = l.id === 'rainbow';
  const belly = c.createLinearGradient(0, Y(2.2), 0, Y(Math.PI));
  belly.addColorStop(0, l.belly);
  belly.addColorStop(1, tint(l.belly, -0.12));
  band(l.belly, (z) => Math.min(Math.PI, wave(z, 0.26)), () => Math.PI, Z0, Z1);
  const tailG = c.createLinearGradient(X(14), 0, X(28), 0);
  tailG.addColorStop(0, l.stripe);
  tailG.addColorStop(0.55, l.tail);
  tailG.addColorStop(1, tint(l.tail, -0.18));
  // três fitas
  if (rainbow) {
    ['#ff4d6a', '#ff9a2e', '#ffd34a', '#46d98a', '#2fb6ff', '#8a5cff'].forEach((col, i) => band(col, (z) => Math.min(Math.PI, wave(z, 0.02 + i * 0.05 * (0.5 + sm(8, 24, z) * 1.8))), (z) => Math.min(Math.PI, wave(z, 0.02 + (i + 1.05) * 0.05 * (0.5 + sm(8, 24, z) * 1.8))), Z0, Z1));
  } else {
    band(tailG, (z) => Math.min(Math.PI, wave(z, 0.02)), (z) => Math.min(Math.PI, wave(z, 0.16 + sm(10, 24, z) * 1.6)), Z0, Z1);
    band(tint(l.stripe, 0.45), (z) => Math.min(Math.PI, wave(z, -0.055)), (z) => Math.min(Math.PI, wave(z, -0.015)), -5.2, Z1);
    band(l.tail, (z) => Math.min(Math.PI, wave(z, 0.2 + sm(10, 24, z) * 1.6)), (z) => Math.min(Math.PI, wave(z, 0.235 + sm(10, 24, z) * 1.65)), Z0, Z1);
  }
  // linhas de painel (bem finas)
  c.strokeStyle = 'rgba(40,50,80,0.16)';
  c.lineWidth = Math.max(1, W / 2048);
  for (let z = -4.6; z < 28; z += 2.15) {
    c.beginPath();
    c.moveTo(X(z), 0);
    c.lineTo(X(z), H);
    c.stroke();
  }
  for (const a of [0.42, 1.02, 1.98, 2.7]) both((A) => {
    c.beginPath();
    c.moveTo(X(-3.6), A(a));
    c.lineTo(X(24), A(a));
    c.stroke();
  });
  // radome
  c.beginPath();
  c.moveTo(X(-5.95), 0);
  c.lineTo(X(-5.95), H);
  c.stroke();
  // desenho em pé para quem olha de cada lado: x para a direita de quem vê
  const deco = (z: number, a: number, fn: (k: number) => void) => {
    for (const s of [1, -1]) {
      c.save();
      c.translate(X(z), Y(s > 0 ? a : TAU - a));
      c.scale(s > 0 ? -1 : 1, s > 0 ? 1 : -1);
      c.scale(ppm, vpm); // agora em metros
      fn(s);
      c.restore();
    }
  };
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
  };
  // janelas: moldura clara + vidro escuro + reflexo
  const AW = 1.36;
  const doors = [-0.72, 15.6];
  const exits = [9.9, 10.75];
  const wins: number[] = [];
  for (let z = 0.35; z < 15; z += 0.52) if (!exits.some((e) => Math.abs(e - z) < 0.42)) wins.push(z);
  for (const e of exits) wins.push(e);
  for (const z of wins) {
    deco(z, AW, () => {
      c.fillStyle = tint(l.body, l.body === '#2b2f6b' ? 0.25 : -0.12);
      rr(-0.16, -0.23, 0.32, 0.46, 0.14);
      c.fill();
      const gr = c.createLinearGradient(0, -0.18, 0, 0.18);
      gr.addColorStop(0, '#10162c');
      gr.addColorStop(0.55, '#26355c');
      gr.addColorStop(1, '#4d6590');
      c.fillStyle = gr;
      rr(-0.115, -0.18, 0.23, 0.36, 0.1);
      c.fill();
    });
    for (const a of [AW, TAU - AW]) {
      g.fillStyle = Math.random() < 0.82 ? '#ffdf9a' : '#5a4a30';
      const k = gw / (Z1 - Z0);
      g.fillRect((z - 0.1 - Z0) * k, (a / TAU) * (gw / 2) - 0.16 * (gw / 2 / (TAU * FUSE_R)), 0.2 * k, 0.32 * (gw / 2 / (TAU * FUSE_R)));
    }
  }
  // portas e saídas sobre as asas
  const door = (z: number, w: number, h: number, a: number, win: boolean) =>
    deco(z, a, () => {
      c.strokeStyle = 'rgba(30,40,70,0.75)';
      c.lineWidth = 0.035;
      rr(-w / 2, -h / 2, w, h, 0.16);
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = 0.05;
      rr(-w / 2 - 0.05, -h / 2 - 0.05, w + 0.1, h + 0.1, 0.2);
      c.stroke();
      c.fillStyle = 'rgba(30,40,70,0.65)';
      c.fillRect(w / 2 - 0.24, 0.08, 0.16, 0.05);
      if (win) {
        c.fillStyle = '#1a2442';
        rr(-0.09, -h / 2 + 0.36, 0.18, 0.24, 0.08);
        c.fill();
      }
    });
  for (const z of doors) door(z, 0.88, 1.86, 1.5, true);
  for (const z of exits) door(z, 0.56, 1.05, 1.42, false);
  // porões de carga (lado direito de verdade; aqui nos dois, sutil)
  for (const z of [3.4, 18.2]) deco(z, 2.36, () => {
    c.strokeStyle = 'rgba(30,40,70,0.35)';
    c.lineWidth = 0.03;
    rr(-0.95, -0.55, 1.9, 1.1, 0.12);
    c.stroke();
  });
  // letreiro acima das janelas e matrícula atrás
  const dark = new THREE.Color(l.body).getHSL({ h: 0, s: 0, l: 0 }).l < 0.4;
  deco(3.5, 0.83, () => {
    c.fillStyle = dark ? '#ffffff' : l.tail;
    c.font = '900 1.06px Fredoka, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('bloop air', 0, 0);
  });
  deco(20.1, 1.06, () => {
    c.fillStyle = dark ? '#ffffff' : INK;
    c.font = '800 0.44px Fredoka, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('PB-L00P', 0, 0);
  });
  return { map: tex(cv), glow: tex(gc, 2) };
}

function wingPaint(l: Livery, W: number): THREE.CanvasTexture {
  const [cv, c] = canvas(W, W);
  c.fillStyle = '#d7dce6';
  c.fillRect(0, 0, W, W);
  // u = envergadura (0..18), v = z (5..17)
  const U = (x: number) => (x / 18) * W;
  const V = (z: number) => ((z - 5) / 12) * W;
  for (let i = 0; i < 160; i++) {
    c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '60,70,100'},${0.02 + Math.random() * 0.05})`;
    c.fillRect(Math.random() * W, Math.random() * W, 10 + Math.random() * 90, 10 + Math.random() * 60);
  }
  const line = (pts: [number, number][], col: string, w: number, dash: number[] = []) => {
    c.strokeStyle = col;
    c.lineWidth = (w * W) / 1024;
    c.setLineDash(dash.map((d) => (d * W) / 1024));
    c.beginPath();
    pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](U(x), V(z)));
    c.stroke();
    c.setLineDash([]);
  };
  // longarinas (seguem frações da corda) e nervuras
  for (const t of [0.16, 0.36, 0.62]) line(WING.map((s) => [s.s, s.le + s.c * t]), 'rgba(50,60,95,0.34)', 1.6);
  for (let x = 2.4; x < 16; x += 1.15) {
    const s = staAt(WING, x);
    line([[x, s.le], [x, s.le + s.c]], 'rgba(50,60,95,0.22)', 1.3);
  }
  // faixa "não pise"
  line(WING.slice(1, 5).map((s) => [s.s, s.le + s.c * 0.6]), 'rgba(214,60,70,0.6)', 2.2, [14, 9]);
  // ponta colorida (a cor cresce para o winglet)
  const g = c.createLinearGradient(U(16.2), 0, U(17.1), 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.35, l.stripe);
  g.addColorStop(1, l.tail);
  c.fillStyle = g;
  c.fillRect(U(16.2), 0, W, W);
  const t = tex(cv);
  return t;
}

function finPaint(l: Livery, W: number): THREE.CanvasTexture {
  // u: z 20..29, v: y FIN_Y-0.2..FIN_Y+6.2
  const [cv, c] = canvas(W, W);
  const X = (z: number) => ((z - 20) / 9) * W;
  const Y = (y: number) => (1 - (y - (FIN_Y - 0.2)) / 6.4) * W;
  const g = c.createLinearGradient(X(20), Y(FIN_Y), X(28.5), Y(FIN_Y + 6));
  g.addColorStop(0, l.tail);
  g.addColorStop(0.65, l.tail);
  g.addColorStop(1, tint(l.tail, -0.25));
  c.fillStyle = g;
  c.fillRect(0, 0, W, W);
  // ondas
  const wave = (y0: number, h: number, col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(X(20), Y(y0));
    c.bezierCurveTo(X(23), Y(y0 + 0.2), X(25), Y(y0 + 2.6), X(29), Y(y0 + 2.9));
    c.lineTo(X(29), Y(y0 + 2.9 - h));
    c.bezierCurveTo(X(25), Y(y0 + 2.6 - h * 1.4), X(23), Y(y0 + 0.2 - h * 0.5), X(20), Y(y0 - h * 0.2));
    c.fill();
  };
  wave(FIN_Y - 0.4, 0.62, l.stripe);
  wave(FIN_Y - 1.3, 0.3, tint(l.stripe, 0.5));
  // estrelinhas
  c.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [z, y, r] of [[26.7, 5.35, 0.13], [25.3, 4.55, 0.08], [27.6, 4.75, 0.09], [23.4, 1.75, 0.09]]) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const q = i % 2 ? r * 0.35 : r;
      c.lineTo(X(z + Math.cos(a) * q), Y(FIN_Y + y + Math.sin(a) * q));
    }
    c.fill();
  }
  // o Bloop: gota branca com carinha
  const s = W / 9;
  c.save();
  c.translate(X(25.35), Y(FIN_Y + 2.95));
  c.scale(s, W / 6.4);
  c.fillStyle = 'rgba(20,8,48,0.22)';
  c.beginPath();
  c.ellipse(0.06, 0.08, 1.04, 1.0, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(-0.98, 0.35);
  c.bezierCurveTo(-1.05, -0.55, -0.55, -1.0, 0, -1.0);
  c.bezierCurveTo(0.55, -1.0, 1.05, -0.55, 0.98, 0.35);
  c.bezierCurveTo(0.93, 0.95, 0.4, 0.95, 0, 0.93);
  c.bezierCurveTo(-0.4, 0.95, -0.93, 0.95, -0.98, 0.35);
  c.fill();
  c.fillStyle = l.stripe;
  c.globalAlpha = 0.55;
  for (const q of [-0.62, 0.62]) {
    c.beginPath();
    c.ellipse(q, 0.24, 0.17, 0.11, 0, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = INK;
  for (const q of [-0.36, 0.36]) {
    c.beginPath();
    c.ellipse(q, -0.12, 0.15, 0.21, 0, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#fff';
  for (const q of [-0.31, 0.41]) {
    c.beginPath();
    c.ellipse(q, -0.2, 0.055, 0.075, 0, 0, TAU);
    c.fill();
  }
  c.strokeStyle = INK;
  c.lineWidth = 0.08;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(0, 0.14, 0.2, 0.25, Math.PI - 0.25);
  c.stroke();
  c.restore();
  // linha do leme
  c.strokeStyle = 'rgba(20,10,50,0.28)';
  c.lineWidth = W / 340;
  c.beginPath();
  c.moveTo(X(20.3 + 6.6 * 0.7), Y(FIN_Y));
  c.lineTo(X(26.15 + 2 * 0.7), Y(FIN_Y + 6));
  c.stroke();
  return tex(cv);
}

function blurTex(): THREE.CanvasTexture {
  const [cv, c] = canvas(128, 128);
  c.translate(64, 64);
  for (let i = 0; i < 46; i++) {
    c.rotate(TAU / 46);
    const g = c.createLinearGradient(0, 0, 60, 0);
    g.addColorStop(0, 'rgba(210,218,235,0)');
    g.addColorStop(0.35, `rgba(${i % 3 ? '150,160,185' : '225,232,245'},0.5)`);
    g.addColorStop(1, 'rgba(120,130,155,0.6)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 62, 0, TAU / 60);
    c.fill();
  }
  // redemoinho branco do cone
  return tex(cv, 1);
}
function glowTex(): THREE.CanvasTexture {
  const [cv, c] = canvas(64, 64);
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return tex(cv, 1);
}

/* ------------------------------ montagem ------------------------------ */

export function buildPlane(l: Livery, o: PlaneOpts): ExtRefs {
  const hi = o.tier >= 2;
  const T = [512, 1024, 2048, 2048][o.tier] ?? 1024;
  const group = new THREE.Group();
  const outer: THREE.Object3D[] = [];
  const junk: { dispose(): void }[] = [];
  const keep = <X extends { dispose(): void }>(x: X): X => (junk.push(x), x);
  const mk = (p: { map?: THREE.Texture | null; vc?: boolean; color?: string; rough: number; metal: number; side?: THREE.Side; emissiveMap?: THREE.Texture }): THREE.MeshStandardMaterial | THREE.MeshPhongMaterial => {
    const base = { map: p.map ?? null, vertexColors: !!p.vc, color: p.color ?? '#ffffff', side: p.side ?? THREE.FrontSide };
    const m = o.standard
      ? new THREE.MeshStandardMaterial({ ...base, roughness: p.rough, metalness: p.metal, envMap: o.env ?? null, envMapIntensity: 0.9 })
      : new THREE.MeshPhongMaterial({ ...base, shininess: lerp(90, 8, p.rough), specular: new THREE.Color(p.metal > 0.5 ? '#9aa4b8' : '#3c4252') });
    if (p.emissiveMap) {
      m.emissive = new THREE.Color('#ffffff');
      m.emissiveMap = p.emissiveMap;
      m.emissiveIntensity = 0;
    }
    return keep(m);
  };
  const fp = fusePaint(l, T);
  keep(fp.map);
  keep(fp.glow);
  const paint = mk({ map: fp.map, rough: 0.28, metal: 0.05, emissiveMap: fp.glow });
  const wingM = mk({ map: keep(wingPaint(l, hi ? 1024 : 512)), rough: 0.36, metal: 0.25 });
  const finM = mk({ map: keep(finPaint(l, hi ? 1024 : 512)), rough: 0.28, metal: 0.05 });
  const partM = mk({ vc: true, rough: 0.42, metal: 0.15 });
  const metalM = mk({ vc: true, rough: 0.2, metal: 0.92 });
  const slatM = mk({ color: '#dfe4ee', rough: 0.25, metal: 0.75 });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, shadow = true) => {
    const q = new THREE.Mesh(g, m);
    q.castShadow = shadow;
    p.add(q);
    return q;
  };

  // ---------- fuselagem ----------
  mesh(fuselageGeo(hi ? 44 : 26, hi), paint, group);
  // para-brisa: máscara escura contornando os vidros (cara de jato novo)
  const maskG: THREE.BufferGeometry[] = [];
  const glassG: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    maskG.push(patchGeo([[-5.36, 0], [-4.9, 0.93], [-4.16, 0.74], [-4.42, 0]], s, 0.012, 9));
    maskG.push(patchGeo([[-4.9, 0.93], [-3.2, 1.2], [-3.55, 0.84], [-4.16, 0.74]], s, 0.012, 9));
    glassG.push(patchGeo([[-5.27, 0.05], [-4.9, 0.8], [-4.27, 0.65], [-4.51, 0.045]], s, 0.03, 7));
    glassG.push(patchGeo([[-4.76, 0.93], [-4.12, 1.06], [-3.98, 0.82], [-4.16, 0.79]], s, 0.03, 6));
    glassG.push(patchGeo([[-4.02, 1.08], [-3.42, 1.14], [-3.64, 0.88], [-3.89, 0.83]], s, 0.03, 5));
  }
  outer.push(mesh(merge(maskG.map((g) => g.toNonIndexed())), mk({ color: '#151a2c', rough: 0.35, metal: 0.1 }), group, false));
  const glassM = mk({ color: '#1d2f52', rough: 0.06, metal: 0.35 });
  outer.push(mesh(merge(glassG.map((g) => g.toNonIndexed())), glassM, group, false));

  const pc = { body: vc(l.body), belly: vc(l.belly), stripe: vc(l.stripe), tail: vc(l.tail) };
  // ---------- miudezas da fuselagem ----------
  const b = new GeoBuilder();
  b.ao = false;
  b.bevel = hi ? 2 : 1;
  // carenagem da barriga (caixa das asas)
  const fair = new THREE.SphereGeometry(1, hi ? 24 : 14, hi ? 14 : 8);
  fair.scale(2.02, 0.92, 5.6);
  b.geo(fair, pc.belly, 0, FUSE_Y - 1.78, 9.7);
  // antenas, tubos, dreno, saída da APU
  for (const [z, h] of [[1.5, 0.34], [7.2, 0.3], [13.6, 0.34]]) b.box(0.05, h, 0.42, 0, FUSE_Y + FUSE_R - 0.03, z, '#e6e9f2', 0, 0.35);
  b.box(0.05, 0.3, 0.36, 0, FUSE_Y - FUSE_R - 0.28, 3.2, '#cfd4e2', 0, -0.3);
  for (const s of [-1, 1]) b.cyl(0.02, 0.02, 0.34, s * 1.46, FUSE_Y - 0.42, -5.42, '#aab0c2', 6, Math.PI / 2);
  const satcom = new THREE.SphereGeometry(1, 14, 8);
  satcom.scale(0.42, 0.24, 1.5);
  b.geo(satcom, pc.body, 0, FUSE_Y + FUSE_R - 0.02, 17.2);
  b.cyl(0.21, 0.19, 0.16, 0, FUSE_Y + 1.32, 29.62, '#5a6074', 14, Math.PI / 2);
  // filete da deriva
  const fil = new THREE.SphereGeometry(1, 14, 8);
  fil.scale(0.2, 0.62, 2.9);
  b.geo(fil, pc.tail, 0, FUSE_Y + 1.9, 20.7);
  outer.push(mesh(b.build(), partM, group));

  // ---------- superfícies ----------
  const X_ = new THREE.Vector3();
  const Y_ = new THREE.Vector3();
  const Z_ = new THREE.Vector3();
  const M4 = new THREE.Matrix4();
  /** peça articulada: gira em X na reta a→bb (sempre no sentido +x, ou para cima no leme) */
  const hinged = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, a: THREE.Vector3, bb: THREE.Vector3, up: THREE.Vector3): THREE.Group => {
    X_.subVectors(bb, a).normalize();
    Y_.copy(up).addScaledVector(X_, -up.dot(X_)).normalize();
    Z_.crossVectors(X_, Y_);
    const g = new THREE.Group();
    g.position.copy(a);
    g.quaternion.setFromRotationMatrix(M4.makeBasis(X_, Y_, Z_));
    g.updateMatrix();
    geo.applyMatrix4(M4.copy(g.matrix).invert());
    mesh(geo, m, g);
    parent.add(g);
    return g;
  };
  const UP = new THREE.Vector3(0, 1, 0);
  const wings: THREE.Group[] = [];
  const ailerons: THREE.Group[] = [];
  const flaps: THREE.Group[] = [];
  const slats: THREE.Group[] = [];
  const spoilers: THREE.Group[] = [];
  const elevators: THREE.Group[] = [];
  const fans: THREE.Mesh[] = [];
  const fanBlur: THREE.Mesh[] = [];
  const engFire: THREE.Mesh[] = [];
  const strobes: THREE.Object3D[] = [];
  const landing: THREE.Sprite[] = [];

  // pás do motor: lâminas torcidas e curvadas
  const fanG = new GeoBuilder();
  fanG.ao = false;
  fanG.bevel = 0;
  const nb = hi ? 20 : 14;
  const blade = new THREE.PlaneGeometry(0.26, 0.74, 2, 4);
  const bp = blade.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const r = bp.getY(i) + 0.37; // 0 raiz .. 0,74 ponta
    const x = bp.getX(i) * (0.72 + r * 0.6);
    const tw = 0.45 + r * 1.05;
    bp.setXYZ(i, x * Math.cos(tw) + Math.sin(r * 2.6) * 0.07, r + 0.24, x * Math.sin(tw));
  }
  blade.computeVertexNormals();
  for (let i = 0; i < nb; i++) fanG.geo(blade.clone(), i % 2 ? '#8b93a8' : '#a9b1c4', 0, 0, 0, 0, 0, (i / nb) * TAU);
  blade.dispose();
  fanG.lathe([[0.012, 0], [0.11, 0.08], [0.2, 0.22], [0.27, 0.42]], 0, 0, -0.3, '#3a4056', 18, Math.PI / 2);
  // espiral branca do cone
  for (let i = 0; i < 9; i++) {
    const a = i * 0.62;
    const r = 0.05 + i * 0.022;
    fanG.sph(0.024, Math.cos(a) * r, Math.sin(a) * r, -0.3 + 0.03 + i * 0.036 - 0.02, '#ffffff', 1, 1, 0.6, 5);
  }
  const fanGeo = fanG.build();
  const fanM = mk({ vc: true, rough: 0.35, metal: 0.6, side: THREE.DoubleSide });
  const blurM = keep(new THREE.MeshBasicMaterial({ map: keep(blurTex()), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  const flameM = keep(new THREE.MeshBasicMaterial({ color: '#ff9a3a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const gt = keep(glowTex());
  const glow = (col: string, size: number, p: THREE.Vector3, parent: THREE.Object3D): THREE.Sprite => {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: gt, color: col, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true })));
    s.scale.setScalar(size);
    s.position.copy(p);
    parent.add(s);
    return s;
  };

  for (const s of [-1, 1]) {
    const root = new THREE.Vector3(s * 1.6, FUSE_Y - 1.5, 9.5);
    const wg = new THREE.Group();
    wg.position.copy(root);
    group.add(wg);
    wings.push(wg);
    const map: Map3 = (x, h, z, out) => out.set(s * x - root.x, h - root.y, z - root.z);
    const uvW = (p: THREE.Vector3): [number, number] => [Math.min(1, Math.abs(p.x + root.x) / 18), 1 - (p.z + root.z - 5) / 12];
    const S = (...xs: number[]) => xs.map((x) => staAt(WING, x));
    const CAM = 0.035;
    const parts: THREE.BufferGeometry[] = [
      foil(S(1.2, 2.0, 2.35), 0, 1, map, CAM, uvW),
      foil(S(2.35, 6.1), 0.11, 0.73, map, CAM, uvW),
      foil(S(6.1, 11.4), 0.11, 0.73, map, CAM, uvW),
      foil(S(11.4, 15.4), 0.11, 0.75, map, CAM, uvW),
      foil([...S(15.4, 16.35), ...TIPW.slice(1)], 0, 1, map, CAM * 0.6, uvW),
    ];
    mesh(merge(parts), wingM, wg);
    // slats (bordo de ataque) — descem com os flapes
    const at = (x: number, t: number, dh = 0): THREE.Vector3 => {
      const q = staAt(WING, x);
      const v = new THREE.Vector3();
      map(x, q.h + dh, q.le + q.c * t, v);
      return v;
    };
    const ends = (x0: number, x1: number, t: number, dh = 0): [THREE.Vector3, THREE.Vector3] => {
      const a = at(x0, t, dh);
      const c = at(x1, t, dh);
      return s > 0 ? [a, c] : [c, a];
    };
    for (const [x0, x1] of [[2.4, 4.75], [6.9, 11.35], [11.45, 15.35]]) {
      const [a, c] = ends(x0, x1, 0.115);
      slats.push(hinged(wg, foil(S(x0, x1), 0, 0.125, map, CAM, uvW), slatM, a, c, UP));
    }
    // flapes, aileron e spoilers
    for (const [x0, x1] of [[2.4, 6.05], [6.15, 11.35]]) {
      const [a, c] = ends(x0, x1, 0.74);
      flaps.push(hinged(wg, foil(S(x0, x1), 0.735, 1, map, CAM, uvW), wingM, a, c, UP));
    }
    {
      const [a, c] = ends(11.5, 15.3, 0.76);
      ailerons.push(hinged(wg, foil(S(11.5, 15.3), 0.755, 1, map, CAM, uvW), wingM, a, c, UP));
    }
    for (const [x0, x1] of [[3.0, 5.9], [6.5, 8.7], [8.8, 11.1]]) {
      // placa fina assentada no extradorso
      const qa = staAt(WING, x0);
      const qb = staAt(WING, x1);
      const plate = (q: Sta, t: number) => q.h + CAM * q.c * 0.36 + thick(t, q.t) * q.c + 0.012;
      const pts: THREE.Vector3[] = [];
      for (const [q, t] of [[qa, 0.56], [qb, 0.56], [qb, 0.725], [qa, 0.725]] as [Sta, number][]) {
        const v = new THREE.Vector3();
        map(q.s, plate(q, t), q.le + q.c * t, v);
        pts.push(v);
      }
      const g = new THREE.BufferGeometry();
      const v = pts.flatMap((p) => p.toArray()).concat(pts.flatMap((p) => [p.x, p.y - 0.03, p.z]));
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.concat(pts).flatMap((p) => uvW(p)), 2));
      const top = s > 0 ? [0, 3, 1, 1, 3, 2] : [0, 1, 3, 1, 2, 3];
      const bot = (s > 0 ? [0, 1, 3, 1, 2, 3] : [0, 3, 1, 1, 3, 2]).map((i) => i + 4);
      const edge: number[] = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if (s > 0) edge.push(i, j, i + 4, j, j + 4, i + 4);
        else edge.push(i, i + 4, j, j, i + 4, j + 4);
      }
      g.setIndex([...top, ...bot, ...edge]);
      const f = toCreasedNormals(g, 0.5);
      g.dispose();
      spoilers.push(hinged(wg, f, wingM, s > 0 ? pts[0] : pts[1], s > 0 ? pts[1] : pts[0], UP));
    }
    // carenagens dos trilhos dos flapes
    const w = new GeoBuilder();
    w.ao = false;
    w.bevel = hi ? 2 : 1;
    const L = (x: number, y: number, z: number): [number, number, number] => [s * x - root.x, y - root.y, z - root.z];
    for (const x of [4.3, 7.8, 10.6]) {
      const q = staAt(WING, x);
      const f = new THREE.SphereGeometry(1, 10, 7);
      f.scale(0.13, 0.2, q.c * 0.33);
      w.geo(f, '#cdd3df', ...L(x, q.h - q.c * 0.045, q.le + q.c * 0.86));
    }
    // ---------- motor ----------
    const [ex, ey] = [ENG.x, ENG.y];
    const seg = hi ? 40 : 22;
    const pr: [number, number][] = [[1.24, 0.3], [1.29, 0.75], [1.31, 1.3], [1.29, 1.95], [1.2, 2.65], [1.07, 3.2], [1.0, 3.42], [0.94, 3.4], [0.9, 2.9]];
    w.lathe(pr, ...L(ex, ey, ENG.z0), pc.body, seg, Math.PI / 2);
    // faixas da nacele
    w.lathe([[1.312, 1.0], [1.318, 1.3], [1.312, 1.6]], ...L(ex, ey, ENG.z0), pc.stripe, seg, Math.PI / 2);
    w.lathe([[1.31, 1.7], [1.308, 1.78], [1.303, 1.86]], ...L(ex, ey, ENG.z0), pc.tail, seg, Math.PI / 2);
    // duto por dentro
    w.lathe([[0.99, 1.0], [0.985, 0.7], [1.0, 0.3], [1.06, 0.1]], ...L(ex, ey, ENG.z0), '#4a5168', seg, Math.PI / 2);
    // núcleo quente e cone de escape
    w.lathe([[0.86, 2.7], [0.8, 3.4], [0.66, 4.0], [0.52, 4.3], [0.46, 4.28], [0.42, 3.9]], ...L(ex, ey, ENG.z0), '#7d8496', seg, Math.PI / 2);
    w.lathe([[0.34, 3.9], [0.32, 4.3], [0.18, 4.75], [0.02, 4.98]], ...L(ex, ey, ENG.z0), '#5b5a66', 16, Math.PI / 2);
    // anteparo do ventilador (fecha o furo) e pilone
    w.cyl(0.98, 0.98, 0.05, ...L(ex, ey, ENG.z0 + 1.02), '#20242f', seg, Math.PI / 2);
    const q = staAt(WING, ex);
    const py = new THREE.Shape();
    py.moveTo(ENG.z0 + 1.1, ey + 1.18);
    py.quadraticCurveTo(q.le - 0.6, q.h + 0.12, q.le + 0.35, q.h + 0.16);
    py.lineTo(q.le + 2.4, q.h - 0.1);
    py.lineTo(ENG.z1 + 1.5, q.h - 0.35);
    py.lineTo(ENG.z0 + 3.9, ey + 0.55);
    py.lineTo(ENG.z0 + 2.6, ey + 0.9);
    py.closePath();
    const pg = new THREE.ExtrudeGeometry(py, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: hi ? 2 : 1, curveSegments: 6 });
    // forma em (z, y) → plano YZ
    pg.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, -0.15, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    w.geo(pg, pc.body, ...L(ex, 0, 0));
    // aletas de vórtice na nacele
    w.box(0.03, 0.34, 0.8, ...L(ex - 1.02, ey + 0.72, ENG.z0 + 1.0), pc.body, 0, 0, s * 0.85);
    mesh(w.build(), partM, wg);
    // lábio polido
    const lip = new GeoBuilder();
    lip.ao = false;
    lip.lathe([[1.06, 0.12], [1.075, 0.03], [1.12, 0.0], [1.17, 0.04], [1.215, 0.16], [1.243, 0.31]], ...L(ex, ey, ENG.z0), '#f2f5fb', seg, Math.PI / 2);
    mesh(lip.build(), metalM, wg, false);
    const fan = mesh(fanGeo, fanM, wg, false);
    fan.position.set(...L(ex, ey, ENG.z0 + 0.86));
    fans.push(fan);
    const bl = mesh(new THREE.CircleGeometry(0.97, 28), blurM.clone() as THREE.Material, wg, false);
    keep(bl.material as THREE.Material);
    bl.position.set(...L(ex, ey, ENG.z0 + 0.6));
    bl.rotation.y = Math.PI;
    fanBlur.push(bl);
    const fl = mesh(new THREE.ConeGeometry(0.75, 3.6, 12, 1, true), flameM, wg, false);
    fl.rotation.x = Math.PI / 2;
    fl.position.set(...L(ex, ey + 0.1, ENG.z1 + 2.0));
    fl.visible = false;
    engFire.push(fl);
    // luzes: navegação e estrobo na ponta, pouso na raiz
    const tip = new THREE.Vector3(...L(17.15, wy(16.35) + 0.35, 14.15));
    const nl = mesh(new THREE.SphereGeometry(0.09, 8, 6), keep(new THREE.MeshBasicMaterial({ color: s < 0 ? '#ff3040' : '#30ff70', toneMapped: false })), wg, false);
    nl.position.copy(tip);
    outer.push(nl, glow(s < 0 ? '#ff2a3a' : '#2aff6a', 1.5, tip, wg));
    strobes.push(glow('#ffffff', 5, new THREE.Vector3(...L(17.2, wy(16.35) + 0.4, 15.5)), wg));
    landing.push(glow('#fff2d0', 3, new THREE.Vector3(...L(2.35, WY + 0.05, 5.75)), wg));
  }
  outer.push(...strobes, ...landing);

  // ---------- cauda ----------
  const uvT = (p: THREE.Vector3): [number, number] => [Math.min(0.85, Math.abs(p.x) / 18 + 0.15), 1 - clamp((p.z - 18.5) / 12, 0, 1)];
  const tparts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const map: Map3 = (x, h, z, out) => out.set(s * x, h, z);
    const S = (...xs: number[]) => xs.map((x) => staAt(TAILH, x));
    tparts.push(foil(S(0.5, 1.1, 1.3), 0, 1, map, 0, uvT), foil(S(1.3, 5.95), 0, 0.68, map, 0, uvT), foil(S(5.95, 6.0, 6.3), 0, 1, map, 0, uvT));
    const e0 = staAt(TAILH, 1.35);
    const e1 = staAt(TAILH, 5.9);
    const a = new THREE.Vector3(s * e0.s, e0.h, e0.le + e0.c * 0.69);
    const c = new THREE.Vector3(s * e1.s, e1.h, e1.le + e1.c * 0.69);
    elevators.push(hinged(group, foil([e0, e1], 0.685, 1, map, 0, uvT), wingM, s > 0 ? a : c, s > 0 ? c : a, UP));
  }
  outer.push(mesh(merge(tparts), wingM, group));
  const fmap: Map3 = (y, h, z, out) => out.set(h, y, z);
  const uvF = (p: THREE.Vector3): [number, number] => [(p.z - 20) / 9, (p.y - (FIN_Y - 0.2)) / 6.4];
  outer.push(mesh(merge([foil([FIN[0], FIN[1], staAt(FIN, FIN_Y + 5.65)], 0, 0.7, fmap, 0, uvF), foil([staAt(FIN, FIN_Y + 5.65), FIN[2], FIN[3]], 0, 1, fmap, 0, uvF)]), finM, group));
  const r0 = staAt(FIN, FIN_Y + 0.12);
  const r1 = staAt(FIN, FIN_Y + 5.6);
  const rudder = hinged(group, foil([r0, r1], 0.705, 1, fmap, 0, uvF), finM, new THREE.Vector3(0, r0.s, r0.le + r0.c * 0.71), new THREE.Vector3(0, r1.s, r1.le + r1.c * 0.71), new THREE.Vector3(-1, 0, 0));
  outer.push(rudder, ...elevators);
  const tl = glow('#ffffff', 1.3, new THREE.Vector3(0, FUSE_Y + 1.3, 29.75), group);
  strobes.push(glow('#ffffff', 4, new THREE.Vector3(0, FUSE_Y + 1.55, 29.7), group));
  outer.push(tl, strobes[2]);

  // ---------- trem de pouso ----------
  const gear: THREE.Group[] = [];
  const wheels: THREE.Object3D[] = [];
  const gearDoors: ExtRefs['gearDoors'] = [];
  const wheelGeo = (r: number, wd: number) => {
    const w = new GeoBuilder();
    w.ao = false;
    const t = wd / 2;
    w.lathe([[r * 0.62, -t], [r * 0.86, -t], [r * 0.97, -t * 0.7], [r, -t * 0.25], [r, t * 0.25], [r * 0.97, t * 0.7], [r * 0.86, t], [r * 0.62, t]], 0, 0, 0, '#23252f', hi ? 26 : 16, 0, Math.PI / 2);
    for (const k of [-1, 1]) {
      w.cyl(r * 0.63, r * 0.63, 0.03, k * t * 0.86 + 0.015, 0, 0, '#c9cfdb', hi ? 20 : 12, 0, Math.PI / 2);
      for (let i = 0; i < 6; i++) w.sph(r * 0.09, k * t * 0.95, Math.cos((i / 6) * TAU) * r * 0.42, Math.sin((i / 6) * TAU) * r * 0.42, '#4a5168', 1, 1, 1, 5);
    }
    return w.build();
  };
  const leg = (x: number, y: number, z: number, r: number, main: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const len = y - WHEEL_Y - r;
    const sd = Math.sign(x) || 1;
    const w = new GeoBuilder();
    w.ao = false;
    w.bevel = 1;
    w.cyl(main ? 0.15 : 0.1, main ? 0.17 : 0.11, len * 0.62, 0, -len * 0.62, 0, '#d8dce6', 12);
    w.cyl(main ? 0.085 : 0.06, main ? 0.085 : 0.06, len * 0.42, 0, -len, 0, '#f4f7fc', 10);
    // tesoura, atuador e eixo
    w.box(0.09, 0.34, 0.05, 0, -len * 0.78, 0.2, '#aab1c0', 0, 0.55);
    w.box(0.09, 0.34, 0.05, 0, -len * 0.98, 0.2, '#aab1c0', 0, -0.55);
    w.cyl(0.05, 0.05, main ? 1.5 : 1.15, main ? -sd * 0.55 : 0, -len * 0.62, main ? 0 : -0.45, '#b9c0ce', 8, main ? 0 : -0.62, main ? -sd * 0.62 : 0);
    const ax = main ? 0.46 : 0.26;
    w.cyl(0.06, 0.06, ax * 2, ax, -len, 0, '#aab1c0', 8, 0, Math.PI / 2);
    if (main) w.box(0.05, len * 0.72, 1.0, sd * 0.24, -len * 0.74, 0, pc.belly); // porta presa na perna
    else w.box(0.16, 0.14, 0.12, 0, -len * 0.45, -0.12, '#fff7d8');
    mesh(w.build(), partM, g);
    const wgm = wheelGeo(r, main ? 0.4 : 0.24);
    for (const k of [-1, 1]) {
      const h = mesh(wgm, partM, g);
      h.position.set(k * ax * 0.86, -len, 0);
      wheels.push(h);
    }
    // recolhe: as principais deitam para dentro da barriga, a do nariz para a frente
    g.userData.axis = main ? 'z' : 'x';
    g.userData.ang = main ? -sd * 1.5 : -1.75;
    group.add(g);
    gear.push(g);
    outer.push(g);
  };
  leg(-3.75, wy(3.75) - 0.25, 11.35, 0.58, true);
  leg(3.75, wy(3.75) - 0.25, 11.35, 0.58, true);
  leg(0, FUSE_Y - 1.82, -2.55, 0.4, false);
  const doorG = (x: number, y: number, z: number, wd: number, len: number, sd: number, open: number, keepOpen: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const w = new GeoBuilder();
    w.ao = false;
    w.bevel = 1;
    w.box(wd, 0.045, len, -sd * wd * 0.5, -0.03, 0, pc.belly);
    mesh(w.build(), partM, g, false);
    group.add(g);
    outer.push(g);
    gearDoors.push({ g, open: sd * open, keep: keepOpen });
  };
  for (const s of [-1, 1]) {
    doorG(s * 0.3, FUSE_Y - 1.98, -2.6, 0.29, 1.7, s, 1.45, true);
    doorG(s * 1.45, FUSE_Y - 2.52, 11.3, 1.35, 1.35, s, 1.35, false);
  }

  // ---------- farol giratório ----------
  const beacon = new THREE.Group();
  for (const y of [FUSE_Y + FUSE_R + 0.06, FUSE_Y - 2.75]) {
    const m = mesh(new THREE.SphereGeometry(0.1, 8, 6), keep(new THREE.MeshBasicMaterial({ color: '#ff2020', toneMapped: false })), beacon, false);
    m.position.set(0, y, 8.6);
    glow('#ff2020', 2.6, m.position, beacon);
  }
  group.add(beacon);
  outer.push(beacon);

  const tips = [new THREE.Vector3(-17.5, wy(16.35) + 2.1, 16), new THREE.Vector3(17.5, wy(16.35) + 2.1, 16)];
  return { group, outer, gear, wheels, gearDoors, beacon, strobes, landing, fans, fanBlur, wings, ailerons, flaps, slats, spoilers, elevators, rudder, tips, engFire, paint, dispose: () => junk.forEach((j) => j.dispose()) };
}

/** posição do trem: k = 1 baixado, 0 recolhido (portas abrem no caminho e a do nariz fica aberta embaixo) */
export function gearPose(e: ExtRefs, k: number, spin: number): void {
  const m = clamp((k - 0.12) / 0.88, 0, 1);
  const s = m * m * (3 - 2 * m);
  for (const g of e.gear) {
    g.visible = k > 0.1;
    g.rotation[g.userData.axis as 'x' | 'z'] = (1 - s) * (g.userData.ang as number);
  }
  const mid = clamp(Math.min(k, 1 - k) * 8, 0, 1);
  for (const d of e.gearDoors) d.g.rotation.z = d.open * (d.keep ? clamp(k * 8, 0, 1) : mid);
  if (spin) for (const w of e.wheels) w.rotation.x += spin;
}

/** avião de cenário (outras companhias): as mesmas formas em DUAS malhas (pintura + peças), para instanciar */
export function buildParked(l: Livery, tier: number): { paint: THREE.BufferGeometry; map: THREE.CanvasTexture; parts: THREE.BufferGeometry } {
  const fp = fusePaint(l, tier >= 2 ? 1024 : 512);
  fp.glow.dispose();
  const b = new GeoBuilder();
  b.ao = false;
  b.bevel = 0;
  const [white, tail, stripe, belly] = [vc('#dfe3ec'), vc(l.tail), vc(l.stripe), vc(l.belly)];
  const uv0 = (): [number, number] => [0, 0];
  const at = (S: Sta[], ...xs: number[]) => xs.map((x) => staAt(S, x));
  for (const s of [-1, 1]) {
    const m: Map3 = (x, h, z, out) => out.set(s * x, h, z);
    b.geo(foil(at(WING, 1.2, 6.2, 16.35), 0, 1, m, 0.035, uv0), white);
    b.geo(foil([TIPW[0], TIPW[2], TIPW[3], TIPW[5]], 0, 1, m, 0.02, uv0), stripe);
    b.geo(foil(at(TAILH, 0.5, 6.2), 0, 1, m, 0, uv0), white);
    b.lathe([[0.95, 0.35], [1.12, 0], [1.24, 0.3], [1.31, 1.3], [1.2, 2.65], [0.98, 3.42], [0.7, 3.4]], s * ENG.x, ENG.y, ENG.z0, l.id === 'night' ? stripe : vc(l.body), 16, Math.PI / 2);
    b.lathe([[0.7, 3.3], [0.5, 4.3], [0.05, 4.9]], s * ENG.x, ENG.y, ENG.z0, vc('#7d8496'), 10, Math.PI / 2);
    b.cyl(0.99, 0.99, 0.05, s * ENG.x, ENG.y, ENG.z0 + 0.5, vc('#2d3242'), 16, Math.PI / 2);
    b.sharp(0.3, 1.1, 4.2, s * ENG.x, ENG.y + 0.5, ENG.z0 + 3.6, vc(l.body));
    b.cyl(0.13, 0.13, 2, s * 3.75, -2.3, 11.35, vc('#cfd4e2'), 6);
    for (const k of [-0.4, 0.4]) b.cyl(0.58, 0.58, 0.38, s * 3.75 + k + 0.19, WHEEL_Y + 0.58, 11.35, vc('#2a2c36'), 12, 0, Math.PI / 2);
    b.cyl(0.4, 0.4, 0.2, s * 0.22 + 0.1, WHEEL_Y + 0.4, -2.55, vc('#2a2c36'), 10, 0, Math.PI / 2);
    b.geo(patchGeo([[-5.36, 0], [-4.9, 0.93], [-4.16, 0.74], [-4.42, 0]], s, 0.02, 5), vc('#1b2338'));
    b.geo(patchGeo([[-4.9, 0.93], [-3.2, 1.2], [-3.55, 0.84], [-4.16, 0.74]], s, 0.02, 5), vc('#1b2338'));
  }
  b.cyl(0.1, 0.1, 1.9, 0, -2.3, -2.55, vc('#cfd4e2'), 6);
  const fm: Map3 = (y, h, z, out) => out.set(h, y, z);
  b.geo(foil([FIN[0], FIN[1], FIN[2], FIN[3]], 0, 1, fm, 0, uv0), tail);
  // símbolo redondo na deriva
  for (const s of [-1, 1]) b.sph(1, s * 0.12, FIN_Y + 2.95, 25.35, vc('#ffffff'), 0.14, 1, 1, 12);
  const fair = new THREE.SphereGeometry(1, 12, 6);
  fair.scale(2.02, 0.92, 5.6);
  b.geo(fair, belly, 0, FUSE_Y - 1.78, 9.7);
  const parts = b.build();
  const paint = fuselageGeo(tier >= 2 ? 28 : 18, false);
  // origem = ponto de giro no chão
  for (const g of [parts, paint]) g.translate(0, -WHEEL_Y, -CG_Z);
  return { paint, map: fp.map, parts };
}
