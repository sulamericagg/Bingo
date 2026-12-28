/* ============================================================
 *  PALHEIRO MALUCO — madeira e chão de terra: texturas feitas aqui e o construtor de tábuas.
 *  Cada tábua ganha o veio no sentido do comprimento, um pedaço diferente da textura, tom próprio e sujeira.
 * ============================================================ */
import * as THREE from 'three';
import { patchSun } from './mat';

export function noise(seed: number, px: number, py: number): (u: number, v: number) => number {
  const g = new Float32Array(px * py);
  let s = seed;
  for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * px;
    const y = (((v % 1) + 1) % 1) * py;
    const xi = Math.floor(x) % px;
    const yi = Math.floor(y) % py;
    let a = x - Math.floor(x);
    let b = y - Math.floor(y);
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const x1 = (xi + 1) % px;
    const y1 = (yi + 1) % py;
    return (g[yi * px + xi] * (1 - a) + g[yi * px + x1] * a) * (1 - b) + (g[y1 * px + xi] * (1 - a) + g[y1 * px + x1] * a) * b;
  };
}
export type Tex = { map: THREE.Texture; normal: THREE.Texture };
/** cor + normal a partir de altura; f devolve [r,g,b,altura] 0..1 */
export function bake(w: number, h: number, bump: number, f: (u: number, v: number) => [number, number, number, number]): Tex {
  const C = new Uint8Array(w * h * 4);
  const H = new Float32Array(w * h);
  const N = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const q = f(x / w, y / h);
      C[i * 4] = Math.max(0, Math.min(255, q[0] * 255));
      C[i * 4 + 1] = Math.max(0, Math.min(255, q[1] * 255));
      C[i * 4 + 2] = Math.max(0, Math.min(255, q[2] * 255));
      C[i * 4 + 3] = 255;
      H[i] = q[3];
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = (H[y * w + ((x + 1) % w)] - H[y * w + ((x + w - 1) % w)]) * bump;
      const dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * bump;
      const l = Math.hypot(dx, dy, 1);
      N[i * 4] = (-dx / l) * 127 + 128;
      N[i * 4 + 1] = (-dy / l) * 127 + 128;
      N[i * 4 + 2] = (1 / l) * 127 + 128;
      N[i * 4 + 3] = 255;
    }
  const mk = (d: Uint8Array<ArrayBuffer>, s: boolean) => {
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (s) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(C, true), normal: mk(N, false) };
}
let wood: Tex | null = null;
/** madeira velha: veio comprido (u), rachas finas, nós */
export function grainTex(): Tex {
  if (wood) return wood;
  const a = noise(3, 5, 9);
  const b = noise(17, 8, 90);
  const c = noise(29, 22, 200);
  const d = noise(41, 4, 60);
  const e = noise(53, 128, 128);
  const kn = [[0.21, 0.3, 0.02], [0.72, 0.68, 0.026], [0.5, 0.11, 0.014], [0.9, 0.4, 0.016]];
  return (wood = bake(512, 256, 3.2, (u, v) => {
    let warp = (a(u, v) - 0.5) * 0.09;
    let knot = 0;
    for (const [x, y, r] of kn) {
      let dx = Math.abs(u - x);
      let dy = Math.abs(v - y);
      dx = Math.min(dx, 1 - dx) * 0.5;
      dy = Math.min(dy, 1 - dy) * 1.1;
      const q = Math.hypot(dx, dy) / r;
      knot = Math.max(knot, 1 - Math.min(1, q / 1.1));
      warp += Math.exp(-q * 0.8) * 0.05 * Math.sign(v - y);
    }
    const g = b(u, v + warp) * 0.55 + c(u, v + warp) * 0.45;
    const ck = d(u, v + warp * 0.6);
    const crack = Math.max(0, 1 - Math.abs(ck - 0.5) * 60) * (a(u * 2, v + 0.4) > 0.55 ? 1 : 0);
    const l = 0.62 + (g - 0.5) * 0.52 + (e(u, v) - 0.5) * 0.1 + (a(u, v * 0.5) - 0.5) * 0.16;
    const k = l * (1 - knot * 0.5) * (1 - crack * 0.6);
    return [k * 1.08, k * (0.98 - knot * 0.1), k * (0.9 - knot * 0.2), g * 0.7 - crack * 1.2 + knot * 0.3];
  }));
}
let dirt: Tex | null = null;
/** terra batida clara, com pedrinhas, marcas e palhinhas soltas */
export function dirtTex(): Tex {
  if (dirt) return dirt;
  const a = noise(7, 6, 6);
  const b = noise(19, 21, 21);
  const c = noise(31, 74, 74);
  const e = noise(47, 230, 230);
  const st = new Float32Array(512 * 512);
  let s = 991;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let q = 0; q < 210; q++) {
    const x = r() * 512;
    const y = r() * 512;
    const g = r() * 6.283;
    const len = 8 + r() * 22;
    const v = 0.5 + r() * 0.5;
    for (let t = 0; t < len; t += 0.5) for (let w = 0; w < 1.6; w += 0.5) st[((((y + Math.sin(g) * t + Math.cos(g) * w) | 0) + 512) % 512) * 512 + ((((x + Math.cos(g) * t - Math.sin(g) * w) | 0) + 512) % 512)] = v;
  }
  return (dirt = bake(512, 512, 2.6, (u, v) => {
    const m = a(u, v) * 0.5 + b(u, v) * 0.3 + c(u, v) * 0.2;
    const f = e(u, v);
    const peb = Math.max(0, c(u + 0.3, v + 0.1) - 0.8) * 4;
    let k = 0.66 + (m - 0.5) * 0.46 + (f - 0.5) * 0.17 + peb * 0.16;
    const cr = Math.max(0, 1 - Math.abs(b(u + 0.5, v) - 0.5) * 34) * (a(u + 0.2, v + 0.7) > 0.56 ? 1 : 0);
    k *= 1 - cr * 0.26;
    const w = st[((v * 512) | 0) * 512 + ((u * 512) | 0)];
    if (w > 0) return [0.86 * w + 0.12, 0.7 * w + 0.08, 0.38 * w + 0.05, m + 0.5];
    return [k * 1.02, k * 0.83, k * 0.62, m * 0.6 + f * 0.24 + peb * 0.5 - cr * 0.7];
  }));
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
/** junta tábuas (caixas com veio) numa malha só */
export class Planks {
  private P: number[] = [];
  private N: number[] = [];
  private U: number[] = [];
  private C: number[] = [];
  private I: number[] = [];
  private s = 4242;
  /** variação de tom por tábua */
  jit = 0.24;
  /** escurece perto do chão até esta altura (sujeira) */
  mud = 0.5;
  rnd(): number {
    return (this.s = (this.s * 16807) % 2147483647) / 2147483647;
  }
  /** centro, tamanho, cor; b = chanfro. O veio segue o lado mais comprido */
  add(w: number, h: number, d: number, x: number, y: number, z: number, col = 0x9a7650, rx = 0, ry = 0, rz = 0, b = 0.008): this {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one);
    return this.put(w, h, d, col, b);
  }
  private put(w: number, h: number, d: number, col: number, b: number): this {
    const S = [w / 2, h / 2, d / 2];
    const L = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    const ou = this.rnd();
    const ov = this.rnd();
    _c.setHex(col).multiplyScalar(1 + (this.rnd() - 0.5) * this.jit);
    const base = [_c.r, _c.g, _c.b];
    b = Math.min(b, Math.min(w, h, d) * 0.3);
    const nn = [0, 0, 0];
    const pp = [0, 0, 0];
    const vert = (ax: number, wear: number): number => {
      const id = this.P.length / 3;
      _v.set(pp[0], pp[1], pp[2]).applyMatrix4(_m);
      const wy = _v.y;
      this.P.push(_v.x, _v.y, _v.z);
      _v.set(nn[0], nn[1], nn[2]).transformDirection(_m);
      this.N.push(_v.x, _v.y, _v.z);
      const cross = L !== 0 && ax !== 0 ? 0 : L !== 1 && ax !== 1 ? 1 : 2;
      const u = ax === L ? pp[(L + 1) % 3] * 0.3 : pp[L] / 1.9;
      const v = (ax === L ? pp[(L + 2) % 3] : pp[cross] + (ax === (L + 1) % 3 ? 0.31 : 0)) / 0.62;
      this.U.push(u + ou, v + ov);
      const k = (1 + wear) * (this.mud > 0 ? 0.62 + 0.38 * Math.min(1, Math.max(0, wy / this.mud)) : 1) * (ax === L ? 0.7 : 1);
      this.C.push(base[0] * k, base[1] * k, base[2] * k);
      return id;
    };
    for (let ax = 0; ax < 3; ax++)
      for (const s of [1, -1]) {
        const a1 = (ax + 1) % 3;
        const a2 = (ax + 2) % 3;
        nn[0] = nn[1] = nn[2] = 0;
        nn[ax] = s;
        const f: number[] = [];
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          pp[ax] = s * S[ax];
          pp[a1] = i * (S[a1] - b);
          pp[a2] = j * (S[a2] - b);
          f.push(vert(ax, 0));
        }
        if (s > 0) this.I.push(f[0], f[1], f[2], f[0], f[2], f[3]);
        else this.I.push(f[0], f[2], f[1], f[0], f[3], f[2]);
      }
    // quinas chanfradas ao longo do comprimento (gastas, mais claras)
    if (b > 0.002) {
      const a1 = (L + 1) % 3;
      const a2 = (L + 2) % 3;
      for (const i of [1, -1])
        for (const j of [1, -1]) {
          const g: number[] = [];
          for (const e of [-1, 1])
            for (const q of [0, 1]) {
              nn[L] = 0;
              nn[a1] = i * 0.707;
              nn[a2] = j * 0.707;
              pp[L] = e * (S[L] - b);
              pp[a1] = i * (S[a1] - (q ? b : 0));
              pp[a2] = j * (S[a2] - (q ? 0 : b));
              g.push(vert(q ? a2 : a1, 0.3));
            }
          if (i * j > 0) this.I.push(g[0], g[1], g[3], g[0], g[3], g[2]);
          else this.I.push(g[0], g[3], g[1], g[0], g[2], g[3]);
        }
    }
    return this;
  }
  /** viga entre dois pontos */
  beam(a: [number, number, number], b: [number, number, number], w: number, h: number, col = 0x7d5c3a): this {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const l = Math.hypot(dx, dy, dz);
    const e = new THREE.Euler(0, Math.atan2(-dz, dx), Math.asin(dy / l), 'YZX');
    _m.compose(_v.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _q.setFromEuler(e), _one);
    return this.put(l, h, w, col, 0.014);
  }
  /** aduela de barril/balde: trapézio curvo não precisa — ver staves() em props */
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingSphere();
    this.P = [];
    this.N = [];
    this.U = [];
    this.C = [];
    this.I = [];
    return g;
  }
}
/** material de textura + cor por vértice, com o sol das frestas; normal só do Baixo para cima */
export function texMat(t: Tex, hi: boolean, key: string, rough = 0.86, ns = 0.9): THREE.Material {
  const m = hi
    ? new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(ns, ns), roughness: rough, metalness: 0, vertexColors: true })
    : new THREE.MeshLambertMaterial({ map: t.map, vertexColors: true });
  m.onBeforeCompile = (sh) => patchSun(sh);
  m.customProgramCacheKey = () => 'palha-tex' + key;
  return m;
}
