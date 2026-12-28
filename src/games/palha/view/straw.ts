/* ============================================================
 *  PALHEIRO MALUCO — a palha.
 *
 *  - Textura de palha feita aqui (fios de verdade em altura → cor, normal e sombra entre os fios).
 *  - Monte: campo de alturas da simulação numa textura; a malha e os fios leem a altura NO SHADER, então cavar,
 *    escorrer e desmoronar não custa quase nada de CPU.
 *  - Fios: canteiros de 1 m² instanciados. Só os canteiros com palha, dentro da câmera e não escondidos atrás do
 *    monte; 3 níveis aninhados — os fios que sobram de um nível para o outro são os mesmos e os que saem encolhem
 *    com a distância, então a troca não aparece.
 *  - Fio = fita que sempre vira para a câmera, com normal de canudo (2 triângulos).
 *  - Punhados, montinhos da esteira, carga do carrinho: a mesma fita em geometrias prontas (strawGeo).
 * ============================================================ */
import * as THREE from 'three';
import { CELL_MM, GX, GZ, OX, OZ, type Heap } from '../sim/heap';
import { inView, VIEW } from './pool';
import { patchSun } from './mat';

const CELL = CELL_MM / 1000;
const X0 = OX / 1000;
const Z0 = OZ / 1000;
export const GOLDS = ['#f3d489', '#e6bd66', '#d7a548', '#c58f38', '#f7e3ab', '#b98032', '#dcb25c', '#cfa04a', '#a9a35a'];
const lrnd = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/* ------------------------------ textura ------------------------------ */
export interface StrawTex {
  map: THREE.Texture;
  normal: THREE.Texture;
}
let texC: StrawTex | null = null;
/** palha amontoada, repete nas bordas. R,G,B = cor já com a sombra entre os fios */
export function strawTex(size = 512): StrawTex {
  if (texC) return texC;
  const n = size;
  const H = new Float32Array(n * n).fill(-1);
  const N = new Float32Array(n * n * 2);
  const C = new Uint8Array(n * n * 4);
  const pal = GOLDS.map((c) => {
    const k = parseInt(c.slice(1), 16);
    return [k >> 16, (k >> 8) & 255, k & 255];
  });
  const r = lrnd(4177);
  const count = Math.round((n * n) / 95);
  for (let q = 0; q < count; q++) {
    const lay = q / count;
    const a = r() * Math.PI * 2;
    const len = n * (0.1 + r() * 0.2);
    const w = (n / 512) * (1.9 + r() * 2.2);
    const cx = r() * n;
    const cy = r() * n;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const col = pal[Math.floor(r() * r() * pal.length)];
    const til = (r() - 0.5) * 0.5;
    const h0 = lay * 1.0 + r() * 0.35;
    const sh = 0.78 + r() * 0.3;
    for (let t = -len / 2; t <= len / 2; t += 0.7)
      for (let s = -w; s <= w; s += 0.7) {
        const x = (((cx + dx * t - dy * s) | 0) + n) % n;
        const y = (((cy + dy * t + dx * s) | 0) + n) % n;
        const i = y * n + x;
        const k = s / w;
        const h = h0 + (t / len) * til + Math.sqrt(1 - k * k * 0.99) * 0.12;
        if (h <= H[i]) continue;
        H[i] = h;
        N[i * 2] = -dy * k * 0.85;
        N[i * 2 + 1] = dx * k * 0.85;
        const g = sh * (1 - 0.22 * k * k) * (0.94 + 0.06 * Math.sin(t * 0.9));
        C[i * 4] = Math.min(255, col[0] * g);
        C[i * 4 + 1] = Math.min(255, col[1] * g);
        C[i * 4 + 2] = Math.min(255, col[2] * g);
      }
  }
  // sombra: fio de baixo fica escuro e avermelhado
  const nor = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      let up = 0;
      for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3], [6, 5], [-6, 5], [5, -6], [-5, -6]]) up += Math.max(0, H[(((y + b + n) % n) * n + ((x + a + n) % n))] - H[i]);
      const ao = Math.max(0.2, 1 - up * 0.42) * (0.55 + 0.45 * Math.min(1, Math.max(0, H[i]) / 0.95));
      C[i * 4] *= Math.pow(ao, 0.85);
      C[i * 4 + 1] *= ao;
      C[i * 4 + 2] *= Math.pow(ao, 1.35);
      C[i * 4 + 3] = Math.max(0, Math.min(255, (H[i] / 1.4) * 255));
      nor[i * 4] = (N[i * 2] * 0.5 + 0.5) * 255;
      nor[i * 4 + 1] = (N[i * 2 + 1] * 0.5 + 0.5) * 255;
      nor[i * 4 + 2] = 220;
      nor[i * 4 + 3] = 255;
    }
  const mk = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return (texC = { map: mk(C, true), normal: mk(nor, false) });
}

/* ------------------------------ fita: geometria pronta ------------------------------ */
export interface Seg {
  a: [number, number, number];
  b: [number, number, number];
  /** grossura (m) */
  w: number;
  /** cor 0..1 linear já com sombra */
  c: [number, number, number];
}
const _c = new THREE.Color();
export function gold(r: () => number, shade = 1): [number, number, number] {
  _c.set(GOLDS[Math.floor(r() * GOLDS.length)]);
  const k = shade * (0.88 + r() * 0.24);
  return [_c.r * k, _c.g * k * (0.9 + 0.1 * shade), _c.b * k * (0.7 + 0.3 * shade)];
}
/** core = malha maciça por baixo (já com normal e cor) */
export function strawGeo(segs: Seg[], core?: THREE.BufferGeometry): THREE.BufferGeometry {
  const nc = core ? core.attributes.position.count : 0;
  const n = segs.length * 4 + nc;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const T = new Float32Array(n * 4);
  const C = new Float32Array(n * 3);
  const I: number[] = [];
  if (core) {
    P.set(core.attributes.position.array as Float32Array);
    N.set(core.attributes.normal.array as Float32Array);
    C.set(core.attributes.color.array as Float32Array);
    const ci = core.index!;
    for (let i = 0; i < ci.count; i++) I.push(ci.getX(i));
    core.dispose();
  }
  segs.forEach((s, q) => {
    const o = nc + q * 4;
    const d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    for (let k = 0; k < 4; k++) {
      const e = k < 2 ? s.a : s.b;
      const j = o + k;
      P.set(e, j * 3);
      N.set([0, 1, 0], j * 3);
      T.set([d[0] / l, d[1] / l, d[2] / l, (k % 2 ? 1 : -1) * s.w * 0.5], j * 4);
      C.set(s.c, j * 3);
    }
    I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(T, 4));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}
/** vira a fita para a câmera (P em espaço do mundo) */
const RIBBON = /* glsl */ `
void ribbon(inout vec3 P, inout vec3 N, vec3 T, float w) {
  vec3 V = cameraPosition - P;
  vec3 S = cross(T, V);
  float l = length(S);
  S = l > 1e-5 ? S / l : vec3(1.0, 0.0, 0.0);
  P += S * w;
  N = normalize(cross(S, T) * 0.62 + S * sign(w) * 0.72 + vec3(0.0, 0.42, 0.0));
}
`;
let ribM: THREE.MeshLambertMaterial | null = null;
/** material dos montinhos/punhados (aceita InstancedMesh, com aFade) */
export function strawMat(): THREE.MeshLambertMaterial {
  if (ribM) return ribM;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    patchSun(
      sh,
      `
  vec4 pw = vec4(transformed, 1.0);
  vec3 tw = aT.xyz;
  vec3 nw = normal;
  float ws = 1.0;
#ifdef USE_INSTANCING
  pw = instanceMatrix * pw;
  tw = mat3(instanceMatrix) * tw;
  nw = mat3(instanceMatrix) * nw;
  ws = length(instanceMatrix[1].xyz);
  vFade = aFade;
#else
  vFade = 0.0;
#endif
  pw = modelMatrix * pw;
  tw = mat3(modelMatrix) * tw;
  nw = normalize(mat3(modelMatrix) * nw);
  ws *= length(modelMatrix[1].xyz);
  if (aT.w != 0.0) ribbon(pw.xyz, nw, normalize(tw), aT.w * ws);
  vPW = pw.xyz;
  vNormal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
  vec4 mvPosition = viewMatrix * pw;
  gl_Position = projectionMatrix * mvPosition;`,
    );
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT;' + RIBBON);
    // a fita já olha para a câmera: não inverte a normal no verso
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'palha-straw';
  return (ribM = m);
}

/** monte solto: casca abaulada + fios saindo. outline(a) = raio no ângulo a */
export function strawPile(o: { rx: number; rz: number; h: number; n: number; len: number; w: number; seed?: number; sq?: number; base?: number; under?: boolean }): THREE.BufferGeometry {
  const r = lrnd((o.seed ?? 3) * 7919 + 11);
  const sq = o.sq ?? 1;
  const rad = (a: number) => {
    // super-elipse: 1 = elipse, >1 = mais quadrado (cantos da caçamba)
    const c = Math.abs(Math.cos(a));
    const s = Math.abs(Math.sin(a));
    return 1 / Math.pow(Math.pow(c, 2 * sq) + Math.pow(s, 2 * sq), 1 / (2 * sq));
  };
  const bump = (x: number, z: number) => 1 + 0.16 * Math.sin(x * 9.1 + z * 5.3 + (o.seed ?? 0)) + 0.1 * Math.sin(z * 13.7 - x * 4.1);
  const Y = (k: number, x: number, z: number) => o.h * Math.pow(Math.max(0, 1 - k * k), 0.75) * bump(x / o.rx, z / o.rz) + (o.base ?? 0);
  const R = 7;
  const S = 20;
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  _c.set('#a8741f');
  for (let i = 0; i <= R; i++)
    for (let j = 0; j < S; j++) {
      const a = (j / S) * Math.PI * 2;
      const k = i / R;
      const x = Math.cos(a) * rad(a) * k * o.rx;
      const z = Math.sin(a) * rad(a) * k * o.rz;
      P.push(x, Y(k, x, z) - (k > 0.99 ? (o.under ? o.h * 0.5 : 0) : 0), z);
      const s = 0.5 + 0.35 * r();
      C.push(_c.r * s, _c.g * s, _c.b * s);
      if (i < R) {
        const j1 = (j + 1) % S;
        const p = i * S + j;
        const q = i * S + j1;
        I.push(p, q, q + S, p, q + S, p + S);
      }
    }
  const core = new THREE.BufferGeometry();
  core.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  core.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  core.setIndex(I);
  core.computeVertexNormals();
  const segs: Seg[] = [];
  for (let q = 0; q < o.n; q++) {
    const a = r() * 6.283;
    const k = Math.sqrt(r()) * 0.97;
    const x = Math.cos(a) * rad(a) * k * o.rx;
    const z = Math.sin(a) * rad(a) * k * o.rz;
    const y = Y(k, x, z);
    const b = r() * 6.283;
    const l = o.len * (0.6 + r() * 0.8) * 0.5;
    const up = (r() - 0.35) * 0.55;
    const dx = Math.cos(b) * l;
    const dz = Math.sin(b) * l;
    // deita acompanhando a casca
    const k2 = Math.hypot((x + dx) / o.rx, (z + dz) / o.rz);
    const slope = (Y(Math.min(1.02, k2), x + dx, z + dz) - y) * 0.8;
    const lift = o.w * (0.4 + r() * 2.2) + (q / o.n) * o.w * 2.5;
    segs.push({
      a: [x - dx, y - slope * 0.6 - up * l + lift, z - dz],
      b: [x + dx, y + slope + up * l + lift, z + dz],
      w: o.w * (0.75 + r() * 0.5),
      c: gold(r, 0.62 + 0.42 * (q / o.n)),
    });
  }
  return strawGeo(segs, core);
}
/** bola de palha (rolinho/montinho da esteira) */
export function strawBall(rx: number, ry: number, n: number, len: number, w: number, seed = 5, wrap = 0): THREE.BufferGeometry {
  const r = lrnd(seed * 6007 + 3);
  const segs: Seg[] = [];
  const core = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  core.scale(rx * 0.86, ry * 0.86, rx * 0.86);
  core.computeVertexNormals();
  const cc = new Float32Array(core.attributes.position.count * 3);
  _c.set('#a06d1c');
  for (let i = 0; i < cc.length; i += 3) cc.set([_c.r * 0.6, _c.g * 0.6, _c.b * 0.6], i);
  core.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  core.setIndex(Array.from({ length: cc.length / 3 }, (_, i) => i));
  core.deleteAttribute('uv');
  for (let q = 0; q < n; q++) {
    const y = r() * 2 - 1;
    const a = r() * 6.283;
    const s = Math.sqrt(1 - y * y);
    const p = [Math.cos(a) * s, y, Math.sin(a) * s];
    // direção tangente + um pouco para fora (wrap = enrolado em volta do eixo y)
    let t = [r() - 0.5, r() - 0.5, r() - 0.5];
    if (wrap) t = [t[0] * (1 - wrap) - Math.sin(a) * wrap, t[1] * (1 - wrap) + (r() - 0.5) * 0.4 * wrap, t[2] * (1 - wrap) + Math.cos(a) * wrap];
    const d = t[0] * p[0] + t[1] * p[1] + t[2] * p[2];
    t = [t[0] - p[0] * d * 0.86, t[1] - p[1] * d * 0.86, t[2] - p[2] * d * 0.86];
    const l = ((len * (0.6 + r() * 0.8)) / 2) / (Math.hypot(t[0], t[1], t[2]) || 1);
    const k = 0.9 + r() * 0.12;
    const c: [number, number, number] = [p[0] * rx * k, p[1] * ry * k, p[2] * rx * k];
    segs.push({
      a: [c[0] - t[0] * l, c[1] - t[1] * l, c[2] - t[2] * l],
      b: [c[0] + t[0] * l, c[1] + t[1] * l, c[2] + t[2] * l],
      w: w * (0.75 + r() * 0.5),
      c: gold(r, 0.6 + 0.45 * k * (0.5 + 0.5 * (p[1] * 0.5 + 0.5)) + 0.12),
    });
  }
  return strawGeo(segs, core);
}

/* ------------------------------ o monte ------------------------------ */
/** fios por m² em cada nível, por qualidade 0..3 */
const DENS = [[210, 72, 24], [330, 110, 34], [560, 180, 52], [900, 280, 76]];
/** até onde vai cada nível (m) */
const RING = [[3.2, 7.5], [3.8, 8.5], [4.6, 10], [5.6, 12]];

const HEAD = /* glsl */ `
uniform sampler2D uH;
uniform vec2 uH0;
uniform vec2 uHs;
`;
const WPOS = 'vec4 worldPosition = vec4(vPW, 1.0);';
const HPOS = [X0, Z0, GX * CELL, GZ * CELL] as const;

export class StrawField {
  readonly group = new THREE.Group();
  /** alturas mostradas (m): correm atrás das da simulação, por isso a palha escorre em vez de pular */
  private disp = new Float32Array(GX * GZ);
  private buf = new Uint16Array(GX * GZ * 4);
  private tex: THREE.DataTexture;
  private act: [number, number, number, number] | null = null;
  private tufts: THREE.InstancedMesh[] = [];
  private cells: Float32Array[] = [];
  private blocks: THREE.InstancedMesh;
  private bAttr: THREE.InstancedBufferAttribute;
  /** altura máxima por canteiro de 1 m (24×18) */
  private top = new Float32Array(24 * 18);
  private topDirty = true;
  uniforms = { uH: { value: null as THREE.Texture | null }, uH0: { value: new THREE.Vector2(HPOS[0], HPOS[1]) }, uHs: { value: new THREE.Vector2(HPOS[2], HPOS[3]) }, uRing: { value: new THREE.Vector2() }, uFar: { value: 1 } };
  /** para o relatório: canteiros desenhados e escondidos pelo monte */
  stat = { cells: 0, hidden: 0, tris: 0 };
  private mats: THREE.Material[] = [];
  constructor(private heap: Heap, tier: number) {
    this.tex = new THREE.DataTexture(this.buf, GX, GZ, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.uniforms.uH.value = this.tex;
    this.uniforms.uRing.value.set(RING[tier][0], RING[tier][1]);
    this.snap();
    this.blocks = this.mkBlocks();
    this.bAttr = this.blocks.geometry.getAttribute('aB') as THREE.InstancedBufferAttribute;
    this.group.add(this.blocks);
    this.mkTufts(tier);
  }

  /* ---- alturas ---- */
  /** mostra já a altura certa (jogo carregado, palheiro novo) */
  snap(k = 1): void {
    const h = this.heap.h;
    for (let c = 0; c < h.length; c++) this.disp[c] = (h[c] / 1000) * k;
    this.act = [0, 0, GX - 1, GZ - 1];
    if (k === 1) this.bake(0, 0, GX - 1, GZ - 1);
  }
  private bake(x0: number, z0: number, x1: number, z1: number): void {
    const D = this.disp;
    const F = THREE.DataUtils.toHalfFloat;
    x0 = Math.max(0, x0 - 1);
    z0 = Math.max(0, z0 - 1);
    x1 = Math.min(GX - 1, x1 + 1);
    z1 = Math.min(GZ - 1, z1 + 1);
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const c = z * GX + x;
        const l = D[x > 0 ? c - 1 : c];
        const r = D[x < GX - 1 ? c + 1 : c];
        const u = D[z > 0 ? c - GX : c];
        const d = D[z < GZ - 1 ? c + GX : c];
        const i = c * 4;
        this.buf[i] = F(D[c]);
        this.buf[i + 1] = F((r - l) / (2 * CELL));
        this.buf[i + 2] = F((d - u) / (2 * CELL));
        // buraco fica mais escuro, crista mais clara
        this.buf[i + 3] = F(Math.max(0.35, Math.min(1.15, 1 + (D[c] * 4 - l - r - u - d) * 0.9)));
      }
    this.tex.needsUpdate = true;
    this.topDirty = true;
  }
  /** altura mostrada (para pôr coisas em cima) */
  at(x: number, z: number): number {
    const fx = Math.max(0, Math.min(GX - 1.001, (x - X0) / CELL - 0.5));
    const fz = Math.max(0, Math.min(GZ - 1.001, (z - Z0) / CELL - 0.5));
    const xi = fx | 0;
    const zi = fz | 0;
    const a = fx - xi;
    const b = fz - zi;
    const c = zi * GX + xi;
    const D = this.disp;
    return (D[c] * (1 - a) + D[c + 1] * a) * (1 - b) + (D[c + GX] * (1 - a) + D[c + GX + 1] * a) * b;
  }
  update(dt: number): void {
    const H = this.heap;
    if (H.dx1 >= H.dx0 && H.dz1 >= H.dz0) {
      const a = this.act;
      this.act = a ? [Math.min(a[0], H.dx0), Math.min(a[1], H.dz0), Math.max(a[2], H.dx1), Math.max(a[3], H.dz1)] : [H.dx0, H.dz0, H.dx1, H.dz1];
      H.clearDirty();
    }
    if (this.act) {
      const [x0, z0, x1, z1] = this.act;
      const k = 1 - Math.exp(-dt * 7);
      const lin = dt * 0.12;
      let nx0 = GX, nz0 = GZ, nx1 = -1, nz1 = -1;
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const c = z * GX + x;
          const t = H.h[c] / 1000;
          const d = t - this.disp[c];
          if (d === 0) continue;
          const m = d * k;
          if (Math.abs(d) <= Math.abs(m) + lin) this.disp[c] = t;
          else {
            this.disp[c] += m + Math.sign(d) * lin;
            if (x < nx0) nx0 = x;
            if (x > nx1) nx1 = x;
            if (z < nz0) nz0 = z;
            if (z > nz1) nz1 = z;
          }
        }
      this.bake(x0, z0, x1, z1);
      this.act = nx1 >= 0 ? [nx0, nz0, nx1, nz1] : null;
    }
    if (this.topDirty) {
      this.topDirty = false;
      const K = 4;
      for (let gz = 0; gz < 18; gz++)
        for (let gx = 0; gx < 24; gx++) {
          let m = 0;
          for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) m = Math.max(m, this.disp[(gz * K + j) * GX + gx * K + i]);
          this.top[gz * 24 + gx] = m;
        }
    }
    this.cull();
  }
  /** o monte tapa este ponto? (anda de meio em meio metro da câmera até ele) */
  private behind(x: number, y: number, z: number): boolean {
    const C = VIEW.cam;
    const dx = x - C.x;
    const dy = y - C.y;
    const dz = z - C.z;
    const n = Math.floor(Math.hypot(dx, dz) / 0.6);
    for (let i = 1; i < n - 1; i++) {
      const k = i / n;
      const px = C.x + dx * k;
      const pz = C.z + dz * k;
      if (px < X0 || pz < Z0 || px > -X0 || pz > -Z0) continue;
      if (this.at(px, pz) > C.y + dy * k + 0.12) return true;
    }
    return false;
  }
  private cull(): void {
    const C = VIEW.cam;
    const [r0, r1] = [this.uniforms.uRing.value.x, this.uniforms.uRing.value.y];
    const n = [0, 0, 0];
    let hid = 0;
    let nb = 0;
    for (let bz = 0; bz < 5; bz++)
      for (let bx = 0; bx < 6; bx++) {
        let m = 0;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (bz * 4 + j < 18) m = Math.max(m, this.top[(bz * 4 + j) * 24 + bx * 4 + i]);
        if (m < 0.012) continue;
        const x = X0 + bx * 4 + 2;
        const z = Z0 + bz * 4 + 2;
        if (!inView(x, m / 2, z, 2.9 + m / 2)) continue;
        this.bAttr.setXY(nb++, X0 + bx * 4, Z0 + bz * 4);
      }
    this.blocks.count = nb;
    this.blocks.visible = nb > 0;
    this.bAttr.needsUpdate = true;
    for (let gz = 0; gz < 18; gz++)
      for (let gx = 0; gx < 24; gx++) {
        const h = this.top[gz * 24 + gx];
        if (h < 0.012) continue;
        const x = X0 + gx + 0.5;
        const z = Z0 + gz + 0.5;
        if (!inView(x, h, z, 0.95)) continue;
        const d = Math.hypot(Math.max(0, Math.abs(C.x - x) - 0.5), Math.max(0, Math.abs(C.z - z) - 0.5), Math.max(0, C.y - h) * 0.8);
        if (d > 3 && this.behind(x, h + 0.15, z)) {
          hid++;
          continue;
        }
        const l = d < r0 ? 0 : d < r1 ? 1 : 2;
        this.cells[l].set([x, z, (gx * 7 + gz * 13) & 3, (gx * 31 + gz * 17) & 7], n[l] * 4);
        n[l]++;
      }
    let tris = nb * 512;
    for (let l = 0; l < 3; l++) {
      const m = this.tufts[l];
      m.count = n[l];
      m.visible = n[l] > 0;
      (m.geometry.getAttribute('aC') as THREE.InstancedBufferAttribute).needsUpdate = true;
      tris += (n[l] * m.geometry.index!.count) / 3;
    }
    this.stat.cells = n[0] + n[1] + n[2];
    this.stat.hidden = hid;
    this.stat.tris = tris;
  }

  /* ---- malha maciça ---- */
  private mkBlocks(): THREE.InstancedMesh {
    const g = new THREE.BufferGeometry();
    const S = 16;
    const P: number[] = [];
    const I: number[] = [];
    for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) P.push(i * CELL, 0, j * CELL);
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const a = j * (S + 1) + i;
        if ((i + j) & 1) I.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2);
        else I.push(a, a + S + 1, a + S + 2, a, a + S + 2, a + 1);
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
    g.setIndex(I);
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(30 * 2), 2));
    const tx = strawTex();
    const m = new THREE.MeshLambertMaterial({ map: tx.map });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms, { uNor: { value: tx.normal } });
      patchSun(
        sh,
        `
  vec2 wxz = position.xz + aB;
  vec4 H = texture2D(uH, (wxz - uH0) / uHs);
  vec3 pw = vec3(wxz.x, H.x, wxz.y);
  vHN = vec4(-H.y, 1.0, -H.z, H.w);
  vHgt = H.x;
  vFade = 0.0;
  vPW = pw;
  vec4 mvPosition = viewMatrix * vec4(pw, 1.0);
  gl_Position = projectionMatrix * mvPosition;`,
      );
      sh.vertexShader = sh.vertexShader.replace('#include <worldpos_vertex>', WPOS).replace('#include <common>', '#include <common>\nattribute vec2 aB;\nvarying vec4 vHN;\nvarying float vHgt;' + HEAD);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vHN;\nvarying float vHgt;\nuniform sampler2D uNor;')
        .replace(
          '#include <map_fragment>',
          `
  vec2 u1 = vPW.xz * 0.92;
  vec2 u2 = vec2(vPW.x * 0.57 - vPW.z * 0.71, vPW.x * 0.71 + vPW.z * 0.57) * 0.61 + 0.37;
  // barranco: projeta de lado para a palha não esticar
  vec3 hn = normalize(vHN.xyz);
  if (hn.y < 0.72) { u1 = abs(hn.x) > abs(hn.z) ? vec2(vPW.z, vPW.y) * 0.92 : vec2(vPW.x, vPW.y) * 0.92; }
  vec4 s1 = texture2D(map, u1);
  vec4 s2 = texture2D(map, u2);
  float mx = smoothstep(-0.12, 0.12, s1.a - s2.a);
  vec4 st = mix(s2, s1, mx);
  if (vHgt < 0.03 * (1.25 - st.a)) discard;
  vec2 nt = mix(texture2D(uNor, u2).xy, texture2D(uNor, u1).xy, mx) * 2.0 - 1.0;
  float ao = vHN.w * smoothstep(0.0, 0.16, vHgt) * 0.35 + vHN.w * 0.65;
  diffuseColor.rgb *= st.rgb * ao * 0.86;`,
        )
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(normalize(hn + vec3(nt.x, 0.0, nt.y) * 0.9), 0.0)).xyz);\nvec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'palha-heap';
    this.mats.push(m);
    const im = new THREE.InstancedMesh(g, m, 30);
    im.frustumCulled = false; // cada bloco de 4 m é testado em cull()
    im.receiveShadow = true;
    return im;
  }

  /* ---- fios ---- */
  private mkTufts(tier: number): void {
    const D = DENS[tier];
    const r = lrnd(90210);
    const N = D[0];
    const pos = new Float32Array(N * 12);
    const aS = new Float32Array(N * 16);
    const col = new Float32Array(N * 12);
    for (let q = 0; q < N; q++) {
      const x = r();
      const z = r();
      const lim = q < D[2] ? 2 : q < D[1] ? 1 : 0;
      const len = 0.17 + r() * 0.2;
      const az = r() * 6.283;
      const pit = Math.pow(r(), 2.2) * 0.75 * (r() < 0.8 ? 1 : 0.2);
      const c = gold(r, 0.8 + r() * 0.3);
      const rn = r();
      for (let k = 0; k < 4; k++) {
        const v = q * 4 + k;
        // x,z do canteiro · y = lado (±) e nível até onde vive
        pos.set([x, (k % 2 ? 1 : -1) * (lim + 1), z], v * 3);
        aS.set([(k < 2 ? -1 : 1) * len, az, pit, rn], v * 4);
        // a ponta de baixo some na sombra
        const s = k < 2 ? 0.66 : 1.06;
        col.set([c[0] * s, c[1] * s, c[2] * s], v * 3);
      }
    }
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      patchSun(
        sh,
        `
  float cr = aC.z * 1.5707963;
  float cs = cos(cr); float sn = sin(cr);
  vec2 lp = position.xz - 0.5;
  if (aC.w > 3.5) lp.x = -lp.x;
  lp = vec2(cs * lp.x - sn * lp.y, sn * lp.x + cs * lp.y);
  vec2 wxz = aC.xy + lp;
  vec4 H = texture2D(uH, (wxz - uH0) / uHs);
  float lim = abs(position.y);
  vec3 hn = normalize(vec3(-H.y, 1.0, -H.z));
  vec3 c0 = vec3(wxz.x, H.x, wxz.y);
  float dc = distance(cameraPosition, c0);
  float keep = lim > 2.5 ? 1.0 : lim > 1.5 ? 1.0 - smoothstep(uRing.y * 0.74, uRing.y, dc) : 1.0 - smoothstep(uRing.x * 0.6, uRing.x, dc);
  keep *= smoothstep(0.012, 0.075, H.x - aS.w * 0.02);
  float az = aS.y + cr;
  vec3 T = vec3(cos(az), 0.0, sin(az));
  T = normalize(T - hn * dot(T, hn) + hn * aS.z);
  // de longe cada fio vale por vários
  float fat = 1.0 + 0.16 * max(0.0, dc - 2.0);
  vec3 P = c0 + hn * (0.008 + aS.w * 0.022) + T * (aS.x * 0.5 * keep * min(1.7, 0.92 + 0.08 * fat) + abs(aS.x) * 0.25 * aS.z);
  vec3 NN = hn;
  ribbon(P, NN, T, sign(position.y) * (0.0026 + 0.0016 * aS.w) * min(fat, 4.2) * step(0.02, keep) * uFar);
  NN = normalize(NN + hn * 0.75);
  vCol3 *= mix(0.62, 1.0, H.w * smoothstep(0.0, 0.2, H.x)) * (0.55 + 0.45 * H.w);
  vFade = 0.0;
  vPW = P;
  vNormal = (viewMatrix * vec4(NN, 0.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(P, 1.0);
  gl_Position = projectionMatrix * mvPosition;`.replace('vCol3', 'vColor.xyz'),
      );
      sh.vertexShader = sh.vertexShader.replace('#include <worldpos_vertex>', WPOS).replace('#include <common>', '#include <common>\nattribute vec4 aC;\nattribute vec4 aS;\nuniform vec2 uRing;\nuniform float uFar;' + HEAD + RIBBON);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'palha-fios';
    this.mats.push(m);
    for (let l = 0; l < 3; l++) {
      const n = D[l];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, n * 12), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('aS', new THREE.BufferAttribute(aS.slice(0, n * 16), 4));
      g.setAttribute('color', new THREE.BufferAttribute(col.slice(0, n * 12), 3));
      const I = new Uint16Array(n * 6);
      for (let q = 0; q < n; q++) I.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2], q * 6);
      g.setIndex(new THREE.BufferAttribute(I, 1));
      const c = new Float32Array(432 * 4);
      this.cells.push(c);
      const a = new THREE.InstancedBufferAttribute(c, 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aC', a);
      const im = new THREE.InstancedMesh(g, m, 432);
      im.frustumCulled = false; // o corte é por canteiro, em cull()
      im.receiveShadow = true;
      this.tufts.push(im);
      this.group.add(im);
    }
  }
  dispose(): void {
    for (const m of [...this.tufts, this.blocks]) {
      m.geometry.dispose();
      m.dispose();
    }
    for (const m of this.mats) m.dispose();
    this.tex.dispose();
  }
}

/* ------------------------------ fios voando ------------------------------ */
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _sc = new THREE.Vector3();
interface Fly {
  t: number;
  life: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; vr: number;
  s: number;
  /** alvo (vai em arco) ou nada (cai) */
  to: THREE.Vector3 | null;
  fx: number; fy: number; fz: number;
  up: number;
  big: boolean;
}
/** fios e punhados soltos no ar: um desenho para cada tipo */
export class FlyStraw {
  readonly group = new THREE.Group();
  private a: Fly[] = [];
  private one: THREE.InstancedMesh;
  private tuft: THREE.InstancedMesh;
  constructor(private max: number, private floor: (x: number, z: number) => number) {
    const r = lrnd(77);
    const g1 = strawGeo([{ a: [-0.13, 0, 0], b: [0.13, 0, 0], w: 0.0065, c: gold(r, 1.05) }]);
    const segs: Seg[] = [];
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.283;
      const b = (r() - 0.5) * 1.4;
      const l = 0.09 + r() * 0.08;
      const o = [(r() - 0.5) * 0.09, (r() - 0.5) * 0.07, (r() - 0.5) * 0.09];
      const d = [Math.cos(a) * Math.cos(b) * l, Math.sin(b) * l, Math.sin(a) * Math.cos(b) * l];
      segs.push({ a: [o[0] - d[0], o[1] - d[1], o[2] - d[2]], b: [o[0] + d[0], o[1] + d[1], o[2] + d[2]], w: 0.0065, c: gold(r, 0.75 + r() * 0.35) });
    }
    const mk = (g: THREE.BufferGeometry, n: number) => {
      g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      const m = new THREE.InstancedMesh(g, strawMat(), n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; // poucos e sempre perto de quem joga
      m.count = 0;
      this.group.add(m);
      return m;
    };
    this.one = mk(g1, max);
    this.tuft = mk(strawGeo(segs), Math.max(16, max >> 2));
  }
  private add(f: Partial<Fly>): void {
    if (this.a.length >= this.max) this.a.shift();
    this.a.push({ t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: Math.random() * 6, ry: Math.random() * 6, vr: 3 + Math.random() * 7, s: 0.8 + Math.random() * 0.6, to: null, fx: 0, fy: 0, fz: 0, up: 0.5, big: false, ...f });
  }
  /** espirra n fios (cavar, despejar no chão) */
  spray(x: number, y: number, z: number, n: number, sp = 1.6, up = 1.6): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const v = sp * (0.3 + Math.random() * 0.7);
      this.add({ x: x + Math.cos(a) * 0.08, y, z: z + Math.sin(a) * 0.08, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.4 + Math.random() * 0.8), life: 1.1 + Math.random() * 0.6 });
    }
  }
  /** cai do alto (carrinho novo de palha pela claraboia) */
  rain(x: number, y: number, z: number, r: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const q = Math.sqrt(Math.random()) * r;
      this.add({ x: x + Math.cos(a) * q, y: y + Math.random() * 0.8, z: z + Math.sin(a) * q, vy: -2 - Math.random() * 2, big: Math.random() < 0.4, s: 1.2 + Math.random(), life: 2.2 });
    }
  }
  /** punhado que voa em arco até o alvo (balde, carrinho, boca da esteira) */
  toss(from: THREE.Vector3, to: THREE.Vector3, n: number, life = 0.42, up = 0.5): void {
    for (let i = 0; i < n; i++)
      this.add({
        fx: from.x + (Math.random() - 0.5) * 0.18, fy: from.y + Math.random() * 0.08, fz: from.z + (Math.random() - 0.5) * 0.18,
        to: to.clone().add(_p.set((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2)), life: life * (0.8 + Math.random() * 0.45), up: up * (0.7 + Math.random() * 0.6), big: i % 3 !== 2, s: 0.8 + Math.random() * 0.5,
      });
  }
  update(dt: number): void {
    let n1 = 0;
    let n2 = 0;
    const a = this.a;
    for (let i = a.length - 1; i >= 0; i--) {
      const f = a[i];
      f.t += dt;
      if (f.t >= f.life) {
        a.splice(i, 1);
        continue;
      }
      let s = f.s;
      if (f.to) {
        const k = f.t / f.life;
        const e = k * k * (3 - 2 * k);
        f.x = f.fx + (f.to.x - f.fx) * e;
        f.z = f.fz + (f.to.z - f.fz) * e;
        f.y = f.fy + (f.to.y - f.fy) * k + Math.sin(k * Math.PI) * f.up;
      } else {
        const g = this.floor(f.x, f.z) + 0.02;
        if (f.y > g) {
          f.vy -= 7.5 * dt;
          const drag = Math.exp(-dt * 1.7);
          f.vx *= drag;
          f.vz *= drag;
          f.vy = Math.max(f.vy * Math.exp(-dt * 0.9), -4.5);
          f.x += f.vx * dt;
          f.y = Math.max(g, f.y + f.vy * dt);
          f.z += f.vz * dt;
        } else f.vr = 0;
        s *= Math.min(1, (f.life - f.t) * 3);
      }
      f.rx += f.vr * dt;
      f.ry += f.vr * 0.6 * dt;
      const m = f.big ? this.tuft : this.one;
      const k = f.big ? n2 : n1;
      if (k >= m.instanceMatrix.count) continue;
      _m.compose(_p.set(f.x, f.y, f.z), _q.setFromEuler(_e.set(f.vr ? f.rx : f.rx * 0.05, f.ry, f.vr ? f.rx * 0.7 : 0)), _sc.setScalar(s));
      m.setMatrixAt(k, _m);
      f.big ? n2++ : n1++;
    }
    for (const [m, n] of [[this.one, n1], [this.tuft, n2]] as const) {
      m.count = n;
      m.visible = n > 0;
      if (n) m.instanceMatrix.needsUpdate = true;
    }
  }
  dispose(): void {
    this.one.geometry.dispose();
    this.tuft.geometry.dispose();
  }
}
