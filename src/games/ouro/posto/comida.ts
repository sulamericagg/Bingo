/* ============================================================
 *  OURO TRUCK — COMIDA DE PERTO. Tudo modelado aqui, em tamanho real (metros), com a mesa em y = 0: arroz e farofa são grãos
 *  soltos, o feijão nada no caldo, o bife tem fibra e gordura, o ovo tem renda queimada na borda. O que se come sai de verdade:
 *    const p = new Prato(tier);  cena.add(p.root);  p.perto(x, z)  → o que está embaixo do garfo
 *    p.tira(onde, garfada)       tira do prato e monta no garfo;  p.resto  1 cheio … 0 limpo
 *  Um material só, `massa`, pinta cor, brilho e relevo por conta no desenho (nada de imagem carregada).
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';

export const RUIDO3 = /* glsl */ `
float hh(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ return n3(p) * 0.52 + n3(p * 2.1 + 3.1) * 0.27 + n3(p * 4.3 + 7.7) * 0.14 + n3(p * 8.9 + 1.3) * 0.07; }`;

export interface MassaO {
  /** `void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a)` — p em cm, q = uv, h em cm */
  glsl: string;
  key: string;
  uni?: Record<string, THREE.IUniform>;
  mat?: THREE.MeshPhysicalMaterialParameters;
}
export function massa(o: MassaO): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.5, ...o.mat });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, o.uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMp; varying vec2 vMq;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMp = position * 100.0; vMq = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMp; varying vec2 vMq;')
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${RUIDO3}\n${o.glsl}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat mR = roughness, mH = 0.0, mA = 1.0; vec3 mC = diffuseColor.rgb; massa(vMp, vMq, mC, mR, mH, mA); if (mA < 0.5) discard; diffuseColor.rgb = mC;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mR, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 R1 = cross(sy, normal), R2 = cross(normal, sx); float dt = dot(sx, R1);
          float hx = dFdx(mH) * 0.01, hy = dFdy(mH) * 0.01; vec3 g = sign(dt) * (hx * R1 + hy * R2); normal = normalize(abs(dt) * normal - g); }`);
  };
  m.customProgramCacheKey = () => 'ouro-massa-' + o.key;
  return m;
}
/** acaso repetível */
export function sorte(s: number): () => number {
  let a = s % 2147483647 || 7;
  return () => (a = (a * 16807) % 2147483647) / 2147483647;
}
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const sm = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const torno = (p: [number, number][], seg = 72): THREE.LatheGeometry => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** curva macia por poucos pontos */
export function curva(p: [number, number][], n = 40): [number, number][] {
  return new THREE.SplineCurve(p.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((v) => [Math.max(0, v.x), v.y]);
}
/** fita fechada ao longo de z: largura, grossura e altura em cada ponto (talher) */
export function fita(z0: number, z1: number, n: number, f: (z: number, k: number) => { w: number; t: number; y: number; x?: number }, lados = 14): THREE.BufferGeometry {
  const P: number[] = [], I: number[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, z = lerp(z0, z1, k), q = f(z, k);
    for (let j = 0; j < lados; j++) {
      const a = (j / lados) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      // canto redondo: entre a elipse e o retângulo
      const e = 0.62;
      P.push((q.x ?? 0) + Math.sign(c) * Math.abs(c) ** e * q.w, q.y + Math.sign(s) * Math.abs(s) ** e * q.t, z);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < lados; j++) {
    const a = i * lados + j, b = i * lados + ((j + 1) % lados);
    I.push(a, b, a + lados, b, b + lados, a + lados);
  }
  for (const [i, inv] of [[0, 1], [n, 0]]) for (let j = 1; j < lados - 1; j++) {
    const o = i * lados;
    I.push(o, inv ? o + j + 1 : o + j, inv ? o + j : o + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/* ---------------- talher ---------------- */
/** meio do cabo na altura z (referencial do garfo: pontas em z = 0, cabo para −z) */
export const caboY = (z: number): number => {
  const k = -z;
  if (k < 0.052) return 0.0036 - 0.0075 * Math.sin((k / 0.052) * Math.PI) * 0.55 + sm(0.03, 0.052, k) * 0.002;
  return lerp(0.0056, 0.0165, sm(0.05, 0.1, k)) - 0.006 * sm(0.1, 0.2, k);
};
export function garfo(aco: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry): void => {
    const m = new THREE.Mesh(geo, aco);
    m.castShadow = true;
    g.add(m);
  };
  // cabo, pescoço e palma do garfo numa fita só
  add(fita(-0.198, -0.04, 60, (z) => {
    const k = -z;
    const cabo = lerp(0.0036, 0.0088, sm(0.1, 0.18, k)) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (k - 0.19) / 0.0082) ** 2));
    const w = lerp(0.0124, cabo, sm(0.052, 0.079, k));
    return { w, t: lerp(0.00085, 0.00165, sm(0.05, 0.085, k)) * (k > 0.193 ? 0.7 : 1), y: caboY(z) };
  }, 18));
  for (const i of [-1.5, -0.5, 0.5, 1.5])
    add(fita(-0.0425, 0, 18, (z) => {
      const p = sm(0, 0.012, -z);
      return { x: i * 0.0067 * lerp(0.94, 1, p), w: lerp(0.0004, 0.0021, p), t: lerp(0.0003, 0.00095, p), y: caboY(z) };
    }, 10));
  return g;
}
export const acoInox = (): THREE.MeshPhysicalMaterial => massa({
  key: 'aco', mat: { metalness: 1, color: 0xd9dadb, roughness: 0.16 },
  glsl: 'void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){ r = 0.13 + 0.12 * n3(p * vec3(26.0, 26.0, 1.6)) + 0.08 * fb(p * 1.7); }',
});

/* ---------------- montes de grão ---------------- */
interface MonteO {
  x: number;
  z: number;
  r: number;
  alto: number;
  /** quantos grãos e o tamanho de cada um */
  n: number;
  grao: THREE.BufferGeometry;
  tam: number;
  mat: THREE.Material;
  fundo: THREE.Material;
  cor(r: number, k: number, out: THREE.Color): void;
  /** forma do monte: 0..1 pela distância */
  perfil?: (k: number) => number;
  deita?: number;
  semente: number;
}
const N = 46;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _c = new THREE.Color(), _k = new THREE.Quaternion();
export class Monte {
  readonly root = new THREE.Group();
  private H = new Float32Array(N * N);
  private base: THREE.Mesh;
  private graos: THREE.InstancedMesh;
  private G: { x: number; z: number; d: number; q: THREE.Quaternion; s: number; vivo: boolean }[] = [];
  private cheio: number;
  constructor(readonly o: MonteO) {
    const R = sorte(o.semente);
    const pf = o.perfil ?? ((k: number) => (1 - k * k) ** 0.62);
    const fase = R() * 6;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = (i / (N - 1)) * 2 - 1, v = (j / (N - 1)) * 2 - 1, a = Math.atan2(v, u);
      const k = Math.hypot(u, v) * (1.06 + 0.06 * Math.sin(a * 3 + fase) + 0.04 * Math.sin(a * 5 + fase * 2) + 0.02 * Math.sin(a * 9));
      const on = 1 + 0.1 * Math.sin(u * 5 + fase) * Math.cos(v * 4.3 + fase) + 0.05 * Math.sin(u * 13 + v * 11);
      this.H[j * N + i] = k < 1 ? o.alto * pf(k) * on : 0;
    }
    const g = new THREE.PlaneGeometry(2 * o.r, 2 * o.r, N - 1, N - 1).rotateX(-Math.PI / 2);
    this.base = new THREE.Mesh(g, o.fundo);
    this.base.castShadow = this.base.receiveShadow = true;
    this.graos = new THREE.InstancedMesh(o.grao, o.mat, o.n);
    this.graos.castShadow = this.graos.receiveShadow = true;
    this.graos.frustumCulled = false;
    for (let i = 0; i < o.n; i++) {
      let x = 0, z = 0;
      for (let t = 0; t < 30; t++) {
        x = (R() * 2 - 1) * o.r;
        z = (R() * 2 - 1) * o.r;
        if (this.alto(x, z) > (R() < 0.04 ? 0 : 0.0012)) break;
      }
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * (o.deita ?? 1.1), R() * 6.283, (R() - 0.5) * (o.deita ?? 1.1)));
      const d = R();
      this.G.push({ x, z, d, q, s: o.tam * (0.85 + R() * 0.3), vivo: true });
      o.cor(R(), d, _c);
      this.graos.setColorAt(i, _c);
    }
    this.root.position.set(o.x, 0, o.z);
    this.root.add(this.base, this.graos);
    this.cheio = this.soma();
    this.monta();
  }
  private soma(): number {
    let s = 0;
    for (const h of this.H) s += h;
    return s;
  }
  get resto(): number {
    return this.soma() / this.cheio;
  }
  /** altura do monte (referencial do monte) */
  alto(x: number, z: number): number {
    const { r } = this.o;
    const u = ((x / r + 1) / 2) * (N - 1), v = ((z / r + 1) / 2) * (N - 1);
    if (u < 0 || v < 0 || u >= N - 1 || v >= N - 1) return 0;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.H;
    return lerp(lerp(H[j * N + i], H[j * N + i + 1], a), lerp(H[j * N + N + i], H[j * N + N + i + 1], a), b);
  }
  private monta(): void {
    const { H, base, graos, o } = this;
    const P = base.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N * N; i++) {
      if (H[i] > 0.0009) P.setY(i, H[i] - o.tam * 0.34);
      else {
        // onde não há comida a malha some dentro da louça: por baixo do prato, que agora vai na mão, não aparece nada
        const x = ((i % N) / (N - 1)) * 2 * o.r - o.r + o.x, z = (((i / N) | 0) / (N - 1)) * 2 * o.r - o.r + o.z, k = Math.min(1, 0.13 / Math.max(1e-4, Math.hypot(x, z)));
        P.setXYZ(i, x * k - o.x, louca(Math.hypot(x, z) * k) - 0.0057, z * k - o.z);
      }
    }
    P.needsUpdate = true;
    base.geometry.computeVertexNormals();
    let n = 0;
    const e = 0.0035;
    for (const g of this.G) {
      const h = this.alto(g.x, g.z);
      if (g.vivo) {
        _n.set(this.alto(g.x - e, g.z) - this.alto(g.x + e, g.z), 2 * e, this.alto(g.x, g.z - e) - this.alto(g.x, g.z + e)).normalize();
        _q.setFromUnitVectors(_u, _n).multiply(g.q);
        _p.set(g.x, Math.max(h, 0.0008) + (g.d - 0.55) * o.tam * 0.85, g.z);
        graos.setMatrixAt(n, _m.compose(_p, _q, _s.setScalar(g.s)));
      } else graos.setMatrixAt(n, _m.makeScale(0, 0, 0));
      n++;
    }
    graos.instanceMatrix.needsUpdate = true;
  }
  /** colherada: abre uma cova redonda e leva os grãos embora. Devolve quanto saiu (0..1 de uma garfada cheia) */
  tira(x: number, z: number, r: number): number {
    const { o, H } = this;
    x -= o.x;
    z -= o.z;
    let foi = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = ((i / (N - 1)) * 2 - 1) * o.r - x, v = ((j / (N - 1)) * 2 - 1) * o.r - z, d = Math.hypot(u, v) / r;
      if (d >= 1.25) continue;
      const q = j * N + i, k = sm(1.25, 0.55, d), novo = H[q] * (1 - k) + Math.min(H[q], 0.0002) * k;
      foi += H[q] - novo;
      H[q] = novo < 0.0011 ? 0 : novo;
    }
    const R = sorte(((x * 9e4) | 0) + ((z * 7e4) | 0) + 77777);
    for (const g of this.G) {
      const d = Math.hypot(g.x - x, g.z - z) / r;
      if (g.vivo && d < 1.2 && R() < (this.alto(g.x, g.z) < 0.001 ? 0.975 : 0.35 * (1.2 - d))) g.vivo = false;
    }
    this.monta();
    return Math.min(1, foi / this.cheio / 0.16);
  }
}

/* ---------------- grãos ---------------- */
function graoArroz(fino: boolean): THREE.BufferGeometry {
  // comprimento 1 em x, um pouco curvo, pontas redondas
  const g = new THREE.SphereGeometry(0.5, fino ? 7 : 5, fino ? 8 : 5).rotateZ(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), k = 1 - Math.abs(x * 2) ** 3 * 0.12;
    p.setXYZ(i, x, p.getY(i) * 0.4 * k + (0.25 - x * x) * 0.16, p.getZ(i) * 0.44 * k);
  }
  g.computeVertexNormals();
  return g;
}
function graoFeijao(fino: boolean): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.5, fino ? 12 : 8, fino ? 10 : 6).rotateZ(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    // rim: barriga para um lado, umbigo do outro
    p.setXYZ(i, x, p.getY(i) * 0.6, z * 0.68 + (0.25 - x * x) * 0.3 - (z < 0 ? Math.exp(-x * x * 40) * 0.04 : 0));
  }
  g.computeVertexNormals();
  return g;
}
function graoFarofa(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.75 + 0.5 * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.3 + p.getZ(i) * 5.7));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------------- bife ---------------- */
const BIFE = /* glsl */ `void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  float f = n3(vec3(p.x * 1.3 + p.y, p.y * 3.0, p.z * 9.0 + 0.8 * sin(p.x * 0.9))); float g = fb(p * 2.3); float fi = n3(p * vec3(3.2, 6.0, 24.0));
  // crosta: do dourado ao quase preto, mais escura no alto do relevo
  float t = smoothstep(0.28, 0.75, g * 0.75 + f * 0.35);
  vec3 cr = mix(vec3(0.33, 0.125, 0.045), vec3(0.085, 0.028, 0.012), t); cr = mix(cr, vec3(0.5, 0.22, 0.08), smoothstep(0.55, 0.8, fi) * 0.4 * (1.0 - t));
  cr = mix(cr, vec3(0.03, 0.012, 0.008), smoothstep(0.62, 0.82, fb(p * 1.1 + 9.0)) * 0.85);
  // sal grosso e pimenta
  float pi = n3(p * 13.0); cr = mix(cr, vec3(0.02), smoothstep(0.86, 0.9, pi) * 0.9);
  // por dentro: rosado no meio, com fibra e caldo
  float m = smoothstep(0.08, 0.5, p.y) * smoothstep(1.22, 0.75, p.y);
  vec3 de = mix(vec3(0.34, 0.145, 0.07), vec3(0.56, 0.17, 0.115), m) * (0.75 + 0.5 * fi); de = mix(de, vec3(0.72, 0.45, 0.32), smoothstep(0.7, 0.86, f) * 0.35);
  // capa de gordura na beira
  vec3 go = mix(vec3(0.78, 0.5, 0.22), vec3(0.42, 0.18, 0.06), smoothstep(0.35, 0.75, g));
  c = mix(cr, go, smoothstep(0.55, 0.95, q.y)); c = mix(c, de, q.x);
  float ol = smoothstep(0.4, 0.62, fb(p * 1.6 + 4.0));
  r = mix(mix(0.62, 0.2, ol), 0.3, q.x); h = (g * 0.09 + f * 0.035 + fi * 0.022) * (1.0 - 0.45 * q.x) * mix(1.0, 0.6, ol); }`;
/** contorno do bife: meia largura em cada ponto do comprimento */
const beira = (x: number): [number, number] => {
  const k = x / 0.056, e = Math.sqrt(Math.max(0, 1 - k ** 4));
  return [-(0.031 + 0.004 * Math.sin(x * 70 + 1)) * e, (0.034 + 0.005 * Math.sin(x * 55 + 2.4) - 0.006 * k) * e];
};
function pedacoBife(x0: number, x1: number, lado: 0 | 1, fino: boolean): THREE.BufferGeometry {
  const U = fino ? 12 : 6, V = fino ? 14 : 7;
  const P: number[] = [], Q: number[] = [], I: number[] = [];
  const topo = (x: number, z: number, d: number): number => 0.0125 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, d / 0.0075)) ** 2)) + 0.0011 * Math.sin(x * 160 + z * 90) + 0.0009 * Math.sin(z * 210 - x * 60);
  const no = (u: number, v: number): [number, number, number] => {
    // corte um pouco torto e folga de faca
    const x = lerp(x0, x1, u) + (u - 0.5) * -0.0007;
    const [a, b] = beira(x + 1e-5), meio = (a + b) / 2 + 0.003 * Math.sin(x * 90);
    const z = lado ? lerp(meio + 0.0004, b, v) : lerp(meio - 0.0004, a, v);
    const d = Math.min(Math.abs(z - a), Math.abs(b - z), Math.abs(x + 0.056) * 1.2, Math.abs(0.056 - x) * 1.2);
    return [x, topo(x, z, d), z];
  };
  const pt = (p: number[], de: number, go: number): number => (P.push(p[0], p[1], p[2]), Q.push(de, go), P.length / 3 - 1);
  const gordura = (v: number): number => (lado ? sm(0.72, 0.98, v) : 0);
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) pt(no(i / U, j / V), 0, gordura(j / V));
  const f = (a: number, b: number, c: number): void => void (lado ? I.push(a, c, b) : I.push(a, b, c));
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = j * (U + 1) + i;
    f(a, a + 1, a + U + 1);
    f(a + 1, a + U + 2, a + U + 1);
  }
  // paredes: três são corte (carne por dentro), a de fora é crosta
  const parede = (l: [number, number][], de: number): void => {
    const s = P.length / 3, H = 5;
    for (let h = 0; h <= H; h++) for (const [u, v] of l) {
      const q = no(u, v);
      pt([q[0], q[1] * (h / H), q[2]], de * sm(1, 0.86, h / H), gordura(v) * (1 - de * 0.4));
    }
    const n = l.length;
    for (let h = 0; h < H; h++) for (let i = 0; i < n - 1; i++) {
      const a = s + h * n + i;
      f(a, a + 1, a + n);
      f(a + 1, a + n + 1, a + n);
    }
  };
  const seq = (n: number, g: (k: number) => [number, number]): [number, number][] => Array.from({ length: n + 1 }, (_, i) => g(i / n));
  parede(seq(U, (k) => [1 - k, 0]), 1);
  parede(seq(V, (k) => [0, k]), 1);
  parede(seq(V, (k) => [1, 1 - k]), 1);
  parede(seq(U, (k) => [k, 1]), 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/* ---------------- ovo ---------------- */
const OVO = /* glsl */ `uniform vec3 uMo[8]; uniform int uMn;
void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  for (int i = 0; i < 8; i++) { if (i >= uMn) break; float w = atan(p.z - uMo[i].y, p.x - uMo[i].x); if (distance(p.xz, uMo[i].xy) < uMo[i].z * (1.0 + 0.05 * sin(w * 9.0 + float(i)))) a = 0.0; }
  float b = fb(p * 2.6), e = q.x, y = q.y; float bo = smoothstep(0.42, 0.72, n3(p * 5.2)) ;
  vec3 cl = mix(vec3(0.93, 0.91, 0.85), vec3(0.98, 0.97, 0.94), b); cl = mix(cl, vec3(0.86, 0.8, 0.66), smoothstep(0.55, 0.85, e) * 0.5);
  // renda dourada e tostada na borda
  float re = smoothstep(0.74, 0.97, e + (b - 0.5) * 0.42); cl = mix(cl, vec3(0.74, 0.42, 0.13), re); cl = mix(cl, vec3(0.2, 0.075, 0.02), smoothstep(0.86, 1.05, e + (n3(p * 6.0) - 0.5) * 0.4));
  vec3 ge = mix(vec3(0.95, 0.42, 0.02), vec3(1.0, 0.56, 0.04), smoothstep(0.25, 0.75, b)); ge = mix(ge, vec3(0.98, 0.72, 0.3), smoothstep(0.35, 0.0, y) * 0.35);
  float g = smoothstep(0.02, 0.1, y); c = mix(cl, ge, g); r = mix(mix(0.27, 0.6, re), 0.1, g);
  h = (1.0 - g) * (bo * 0.055 * smoothstep(0.2, 0.7, e) + b * 0.05); }`;
export class Ovo {
  readonly root = new THREE.Group();
  readonly u = { uMo: { value: Array.from({ length: 8 }, () => new THREE.Vector3(99, 99, 0)) }, uMn: { value: 0 } };
  readonly r = 0.044;
  constructor(readonly x: number, readonly z: number, fino: boolean) {
    const A = fino ? 96 : 48, B = fino ? 34 : 18;
    const P: number[] = [], Q: number[] = [], I: number[] = [];
    const fora = (a: number): number => this.r * (1 + 0.1 * Math.sin(a * 2 + 1) + 0.07 * Math.sin(a * 3 + 2.2) + 0.045 * Math.sin(a * 5) + 0.022 * Math.sin(a * 11 + 1) + 0.012 * Math.sin(a * 23));
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2, k = j / B, d = fora(a) * k;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      // gema um pouco fora do meio, com o véu da clara subindo em volta
      const gd = Math.hypot(x - 0.004, z + 0.003), gr = 0.0165;
      const gem = gd < gr ? 0.0115 * (1 - (gd / gr) ** 2.4) ** 0.5 : 0;
      const cl = 0.0042 * (1 - k ** 5) + 0.0012 * Math.sin(a * 7 + k * 5) * k + 0.0022 * Math.exp(-(((gd - gr) / 0.006) ** 2)) + 0.0022 * sm(0.9, 1, k) * Math.sin(a * 17);
      P.push(x, 0.0008 + Math.max(0, cl) + gem, z);
      Q.push(k, gem / 0.0115);
    }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) {
      const o = j * (A + 1) + i;
      I.push(o, o + 1, o + A + 1, o + 1, o + A + 2, o + A + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, massa({ key: 'ovo', glsl: OVO, uni: this.u, mat: { side: THREE.DoubleSide, clearcoat: 0.55, clearcoatRoughness: 0.12 } }));
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
    this.root.position.set(x, 0, z);
  }
  morde(x: number, z: number, r: number): boolean {
    const n = this.u.uMn.value;
    if (n >= 8) return false;
    this.root.updateMatrixWorld();
    const p = this.root.worldToLocal(new THREE.Vector3(x, this.root.getWorldPosition(_p).y, z)).multiplyScalar(100);
    this.u.uMo.value[n].set(p.x, p.z, r * 100);
    this.u.uMn.value = n + 1;
    return true;
  }
}

/* ---------------- salada ---------------- */
const FOLHA = /* glsl */ `void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  float u = q.x * 2.0 - 1.0, v = q.y; float ne = exp(-abs(u) * 16.0) * (1.0 - v * 0.6);
  float w = abs(fract((v * 7.0 - abs(u) * 2.6) + 0.12 * sin(u * 9.0)) - 0.5); float ve = smoothstep(0.1, 0.0, w) * (1.0 - abs(u)) * 0.8; float b = fb(p * 2.4);
  c = mix(vec3(0.44, 0.6, 0.13), vec3(0.13, 0.36, 0.035), smoothstep(0.15, 0.95, v + abs(u) * 0.35) * (0.6 + 0.6 * b)); c = mix(c, vec3(0.8, 0.86, 0.56), clamp(ne + ve * 0.45, 0.0, 1.0));
  r = 0.36 + 0.2 * b; h = ve * 0.05 + ne * 0.1 + b * 0.09; }`;
function folha(semente: number, fino: boolean): THREE.BufferGeometry {
  const U = fino ? 40 : 20, V = fino ? 26 : 14, R = sorte(semente);
  const f = [R() * 6, R() * 6, R() * 6];
  const g = new THREE.PlaneGeometry(1, 1, U, V);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
    const w = 0.027 * Math.sin(Math.min(1, v * 1.08) ** 0.62 * Math.PI * 0.93 + 0.12);
    const e = Math.abs(u) ** 3 + sm(0.72, 1, v) * 0.8;
    const on = Math.sin(v * 21 + f[0] + u * 3) * 0.0042 * e + Math.sin(v * 43 + u * 9 + f[1]) * 0.0018 * e;
    p.setXYZ(i, u * w * (1 + 0.05 * Math.sin(v * 30 + f[2])), 0.004 + 0.0125 * Math.abs(u) ** 1.6 + on + 0.009 * Math.sin(v * 2.6), (0.5 - v) * 0.066 + on * 0.4 * u);
  }
  g.computeVertexNormals();
  return g;
}
const TOMATE = /* glsl */ `void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){
  float d = length(p.xz) / 2.35, w = atan(p.z, p.x), b = fb(p * 3.0); float g = 5.0; float s = abs(fract(w / 6.2832 * g + 0.04 * sin(d * 9.0)) - 0.5) * 2.0;
  float ga = smoothstep(0.24, 0.34, d) * smoothstep(0.84, 0.76, d) * smoothstep(0.93, 0.8, s);
  vec3 po = mix(vec3(0.82, 0.13, 0.05), vec3(0.93, 0.3, 0.15), b * 0.8 + 0.25 * smoothstep(0.35, 0.0, d)); vec3 ge = mix(vec3(0.68, 0.12, 0.02), vec3(0.8, 0.34, 0.05), b);
  vec2 cel = vec2(w * 4.6, d * 7.5); vec2 id = floor(cel); vec2 fr = fract(cel) - 0.5; fr += (vec2(hh(vec3(id, 1.0)), hh(vec3(id, 2.0))) - 0.5) * 0.4; float se = smoothstep(0.3, 0.2, length(fr * vec2(1.0, 0.7))) * ga * step(0.35, hh(vec3(id, 3.0)));
  c = mix(po, ge, ga); c = mix(c, vec3(0.9, 0.74, 0.42), se); c = mix(c, vec3(0.62, 0.03, 0.015), smoothstep(0.93, 0.99, d));
  r = mix(0.3, 0.12, ga); h = -ga * 0.07 + se * 0.07 + b * 0.03; }`;

/* ---------------- o prato feito ---------------- */
export type Tipo = 'arroz' | 'feijao' | 'farofa' | 'bife' | 'ovo' | 'salada';
interface Solto {
  tipo: Tipo;
  o: THREE.Object3D;
  /** meio do pedaço no prato */
  x: number;
  z: number;
  r: number;
  alt: number;
  vivo: boolean;
}
export const PRATO_R = 0.137;
/** louça: fundo plano e aba que sobe */
export const louca = (r: number): number => 0.0042 + 0.0165 * sm(0.088, PRATO_R, r) ** 1.3;
export class Prato {
  readonly root = new THREE.Group();
  /** comida apoiada no fundo do prato */
  readonly mesa = new THREE.Group();
  readonly montes: Record<'arroz' | 'feijao' | 'farofa', Monte>;
  readonly ovo: Ovo;
  readonly soltos: Solto[] = [];
  private mats: Record<string, THREE.Material>;
  private geos: Record<string, THREE.BufferGeometry>;
  private total: number;
  constructor(tier: Tier) {
    const fino = tier >= 2;
    const louC = curva([[0, 0.0042], [0.05, 0.0042], [0.086, 0.0046], [0.102, 0.0085], [0.12, 0.0148], [0.1335, 0.0198], [0.1368, 0.0204], [0.1372, 0.0192]], 60);
    const louB = curva([[0.1372, 0.0192], [0.12, 0.0118], [0.095, 0.0024], [0.086, 0.0004], [0.079, 0.0002], [0.076, 0.0016], [0, 0.0018]], 30);
    const lo = new THREE.Mesh(torno([...louC, ...louB], fino ? 128 : 72), massa({
      key: 'louca', mat: { color: 0xf3efe6, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.05, side: THREE.DoubleSide },
      // friso fino e caldo escorrido
      glsl: `void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){ float d = length(p.xz); float f = smoothstep(0.09, 0.05, abs(d - 12.75)) + smoothstep(0.05, 0.02, abs(d - 12.3));
        c = mix(c, vec3(0.07, 0.17, 0.32), clamp(f, 0.0, 1.0) * 0.92); float s = smoothstep(0.5, 0.64, fb(vec3(p.xz * 0.55, 2.0))) * smoothstep(9.6, 7.0, d); c = mix(c, vec3(0.42, 0.2, 0.09), s * 0.55); r = mix(r, 0.1, s); }`,
    }));
    lo.castShadow = lo.receiveShadow = true;
    this.root.add(lo, this.mesa);
    this.mesa.position.y = 0.0044;
    const arroz = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.36, sheen: 0.4, sheenColor: new THREE.Color(0xfff3dc), sheenRoughness: 0.5 });
    const feijao = massa({ key: 'feijao', mat: { roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.12 }, glsl: `void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){ float b = fb(p * 0.055 + 3.0); c *= 0.7 + 0.6 * b; r = 0.2 + 0.12 * b; }` });
    const farofa = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    this.mats = { arroz, feijao, farofa };
    this.geos = { arroz: graoArroz(fino), feijao: graoFeijao(fino), farofa: graoFarofa() };
    const plano = (key: string, glsl: string, mat: THREE.MeshPhysicalMaterialParameters): THREE.Material => massa({ key, glsl: `void massa(vec3 p, vec2 q, inout vec3 c, inout float r, inout float h, inout float a){ ${glsl} }`, mat });
    const k = tier >= 2 ? 1 : tier === 1 ? 0.7 : 0.5;
    this.montes = {
      arroz: new Monte({ x: -0.043, z: -0.036, r: 0.056, alto: 0.034, n: Math.round(2300 * k), grao: this.geos.arroz, tam: 0.0074, semente: 11, mat: arroz, deita: 1.0,
        fundo: plano('f-arroz', 'float b = n3(p * vec3(9.0, 9.0, 9.0)); c = mix(vec3(0.6, 0.5, 0.36), vec3(0.88, 0.83, 0.72), b); h = b * 0.12; r = 0.6;', {}),
        cor: (r, d, o) => void o.setRGB(0.93 - r * 0.05, 0.895 - r * 0.07, 0.8 - r * 0.12).multiplyScalar(0.78 + d * 0.24) }),
      feijao: new Monte({ x: -0.047, z: 0.043, r: 0.053, alto: 0.0165, n: Math.round(300 * k), grao: this.geos.feijao, tam: 0.0118, semente: 23, mat: feijao, deita: 0.7,
        perfil: (q) => (1 - q ** 4) ** 0.7,
        fundo: plano('f-feijao', 'float b = fb(p * 1.8); c = mix(vec3(0.15, 0.05, 0.02), vec3(0.3, 0.125, 0.05), b); c = mix(c, vec3(0.6, 0.3, 0.09), smoothstep(0.62, 0.72, n3(p * 3.1)) * 0.35); h = b * 0.03; r = 0.12;', { clearcoat: 0.8, clearcoatRoughness: 0.06 }),
        cor: (r, d, o) => void (r < 0.08 ? o.setRGB(0.5, 0.27, 0.13) : o.setRGB(0.34 + r * 0.12, 0.13 + r * 0.055, 0.055 + r * 0.025)).multiplyScalar(0.8 + d * 0.3) }),
      farofa: new Monte({ x: 0.004, z: 0.083, r: 0.036, alto: 0.017, n: Math.round(1900 * k), grao: this.geos.farofa, tam: 0.0024, semente: 31, mat: farofa, deita: 6,
        perfil: (q) => (1 - q * q) ** 0.9,
        fundo: plano('f-farofa', 'float b = n3(p * 16.0); c = mix(vec3(0.42, 0.22, 0.06), vec3(0.78, 0.52, 0.19), b); h = b * 0.07; r = 0.85;', {}),
        cor: (r, d, o) => void (r < 0.05 ? o.setRGB(0.36, 0.09, 0.035) : r < 0.09 ? o.setRGB(0.12, 0.3, 0.05) : o.setRGB(0.83 - r * 0.2, 0.57 - r * 0.24, 0.22 - r * 0.13)).multiplyScalar(0.75 + d * 0.35) }),
    };
    for (const m of Object.values(this.montes)) this.mesa.add(m.root);
    // bife em fatias, encostado no arroz
    const bif = new THREE.Group();
    bif.position.set(0.054, 0.001, 0.03);
    bif.rotation.set(0.02, 0.42, 0.06);
    const mb = massa({ key: 'bife', glsl: BIFE, mat: { clearcoat: 0.75, clearcoatRoughness: 0.2 } });
    const corte = [-0.0555, -0.034, -0.0115, 0.0115, 0.034, 0.0555];
    for (let i = 0; i < 5; i++) for (const l of [0, 1] as const) {
      const g = pedacoBife(corte[i], corte[i + 1], l, fino);
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3());
      const m = new THREE.Mesh(g, mb);
      m.castShadow = m.receiveShadow = true;
      bif.add(m);
      const w = c.clone().applyEuler(bif.rotation).add(bif.position);
      this.soltos.push({ tipo: 'bife', o: m, x: w.x, z: w.z, r: 0.013, alt: 0.013, vivo: true });
    }
    this.mesa.add(bif);
    // salada na aba do fundo
    const mf = massa({ key: 'folha', glsl: FOLHA, mat: { side: THREE.DoubleSide, clearcoat: 0.25, clearcoatRoughness: 0.35 } });
    const mt = massa({ key: 'tomate', glsl: TOMATE, mat: { clearcoat: 0.8, clearcoatRoughness: 0.08 } });
    const poe = (o: THREE.Mesh, x: number, y: number, z: number, rx: number, ry: number, rz: number, r: number): void => {
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz, 'YXZ');
      o.castShadow = o.receiveShadow = true;
      this.mesa.add(o);
      this.soltos.push({ tipo: 'salada', o, x, z, r, alt: y + 0.008, vivo: true });
    };
    poe(new THREE.Mesh(folha(5, fino), mf), 0.047, 0.006, -0.088, 0.3, -0.5, 0.1, 0.022);
    poe(new THREE.Mesh(folha(17, fino), mf), 0.086, 0.007, -0.063, 0.32, -1.1, -0.1, 0.022);
    poe(new THREE.Mesh(folha(29, fino), mf), 0.013, 0.009, -0.093, 0.35, 0.25, 0.05, 0.02);
    const fat = torno(curva([[0, 0.0022], [0.021, 0.0023], [0.0233, 0.0015], [0.0233, -0.0015], [0.021, -0.0023], [0, -0.0022]], 24), fino ? 56 : 32);
    poe(new THREE.Mesh(fat, mt), 0.063, 0.0215, -0.074, 0.34, -0.3, 0.12, 0.02);
    poe(new THREE.Mesh(fat, mt), 0.087, 0.0185, -0.045, 0.24, -1.0, -0.1, 0.02);
    this.ovo = new Ovo(0.034, -0.026, fino);
    this.ovo.root.position.y = 0.0125;
    this.ovo.root.rotation.set(0.1, 0.5, 0.1);
    this.mesa.add(this.ovo.root);
    this.total = 0;
    this.total = this.conta();
  }
  private conta(): number {
    const { arroz, feijao, farofa } = this.montes;
    return arroz.resto * 3.2 + feijao.resto * 2.4 + farofa.resto * 1.3 + this.soltos.filter((s) => s.vivo).length * 0.55 + (this.ovoVivo ? Math.max(0, 1 - this.ovo.u.uMn.value / 3) * 2 : 0);
  }
  ovoVivo = true;
  get resto(): number {
    return Math.max(0, this.conta() / this.total);
  }
  /** o que há embaixo deste ponto do prato, de cima para baixo */
  perto(x: number, z: number): { tipo: Tipo; y: number; s?: Solto } | null {
    const e = this.ovo.root.position;
    if (this.ovoVivo && Math.hypot(x - e.x, z - e.z) < this.ovo.r * 0.95 && !this.mordido(x, z)) return { tipo: 'ovo', y: e.y + 0.008 };
    let s: Solto | undefined, d = 9;
    for (const q of this.soltos) {
      if (!q.vivo) continue;
      const k = Math.hypot(x - q.x, z - q.z) / q.r;
      if (k < 1.15 && k < d) (d = k), (s = q);
    }
    if (s) return { tipo: s.tipo, y: s.alt, s };
    let b: { tipo: Tipo; y: number } | null = null;
    for (const [t, m] of Object.entries(this.montes) as [Tipo, Monte][]) {
      const h = m.alto(x - m.o.x, z - m.o.z);
      if (h > 0.0016 && h > (b?.y ?? 0)) b = { tipo: t, y: h };
    }
    return b;
  }
  /** o pedaço tocado e os mais perto dele, do mesmo tipo */
  private vizinhos(s: Solto, n: number): Solto[] {
    return this.soltos.filter((q) => q.vivo && q.tipo === s.tipo && Math.hypot(q.x - s.x, q.z - s.z) < 0.06).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)).slice(0, n);
  }
  private mordido(x: number, z: number): boolean {
    const p = this.ovo.root.position, a = this.ovo.root.rotation.y, c = Math.cos(a), s = Math.sin(a);
    const u = ((x - p.x) * c - (z - p.z) * s) * 100, v = ((x - p.x) * s + (z - p.z) * c) * 100;
    return this.ovo.u.uMo.value.some((m) => Math.hypot(u - m.x, v - m.y) < m.z);
  }
  /** tira do prato e devolve o que vai espetado no garfo (origem nas pontas, garfo para −z) */
  tira(x: number, z: number): { tipo: Tipo; o: THREE.Object3D; quente: boolean } | null {
    const q = this.perto(x, z);
    if (!q) return null;
    const g = new THREE.Group();
    const t = q.tipo;
    if (q.s) for (const [i, s] of this.vizinhos(q.s, t === 'bife' ? 2 : 3).entries()) {
      s.vivo = false;
      const m = s.o as THREE.Mesh;
      m.geometry.computeBoundingBox();
      const c = m.geometry.boundingBox!.getCenter(new THREE.Vector3());
      m.removeFromParent();
      m.position.copy(c).negate();
      m.rotation.set(0, 0, 0);
      const eixo = new THREE.Group();
      eixo.add(m);
      eixo.position.set((i % 2) * 0.004, (t === 'bife' ? 0.004 : 0.003) + i * (t === 'bife' ? 0.0095 : 0.006), -0.011 - i * 0.003);
      eixo.rotation.set(t === 'bife' ? 0.1 : -0.2, (t === 'bife' ? 1.2 : 0.4) + i * 0.7, 0);
      if (t === 'salada') eixo.scale.setScalar(0.8);
      g.add(eixo);
    }
    else if (t === 'ovo') {
      const n = this.ovo.u.uMn.value;
      const w = this.mesa.localToWorld(new THREE.Vector3(x, 0.01, z));
      // o resto do ovo sai inteiro na última
      this.ovo.morde(w.x, w.z, 0.03);
      if (n >= 2) (this.ovoVivo = false), (this.ovo.root.visible = false);
      const p = new Ovo(0, 0, true);
      p.root.scale.set(0.52, 0.95, 0.42);
      p.root.position.set(0, 0.0035, -0.014);
      p.root.rotation.set(0.05, n, 0);
      g.add(p.root);
    } else {
      const m = this.montes[t as 'arroz'];
      m.tira(x, z, t === 'farofa' ? 0.024 : 0.031);
      g.add(this.punhado(t as 'arroz', 1));
      // um pouco do vizinho vem junto: arroz com feijão
      if (t === 'arroz' && this.montes.feijao.resto > 0.2) g.add(this.punhado('feijao', 0.25));
      if (t === 'feijao' && this.montes.arroz.resto > 0.2) g.add(this.punhado('arroz', 0.3));
    }
    g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    return { tipo: t, o: g, quente: t !== 'salada' && t !== 'farofa' };
  }
  /** montinho em cima dos dentes do garfo */
  punhado(t: 'arroz' | 'feijao' | 'farofa', k: number): THREE.InstancedMesh {
    const { tam, cor } = this.montes[t].o;
    const n = Math.round((t === 'arroz' ? 230 : t === 'feijao' ? 34 : 620) * k), R = sorte(n * 7 + 3);
    const m = new THREE.InstancedMesh(this.geos[t], this.mats[t], n);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()), h = R();
      const x = Math.cos(a) * d * 0.0125, z = -0.021 + Math.sin(a) * d * 0.0165;
      const top = 0.0125 * (1 - d * d) ** 0.75;
      _p.set(x, caboY(z) + 0.0016 + top * h ** 0.5, z);
      _q.setFromEuler(new THREE.Euler((R() - 0.5) * 1.6, R() * 6.283, (R() - 0.5) * 1.6));
      m.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(tam * (0.85 + R() * 0.3))));
      cor(R(), h, _c);
      m.setColorAt(i, _c);
    }
    m.frustumCulled = false;
    return m;
  }
  dispose(): void {
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const g of Object.values(this.geos)) g.dispose();
  }
}

/* ---------------- copo ---------------- */
export const COPO = { r: 0.0325, r0: 0.0268, h: 0.128, fundo: 0.009 };
const raioCopo = (y: number): number => lerp(COPO.r0, COPO.r, y / COPO.h);
/** copo gelado: vidro, refrigerante com gelo e gotas escorrendo; o líquido fica na horizontal quando inclina */
export class Copo {
  readonly root = new THREE.Group();
  /** 1 cheio … 0 vazio */
  nivel = 0.86;
  private u = { uPl: { value: new THREE.Vector4(0, 1, 0, 0) }, uT: { value: 0 } };
  private gelo: THREE.Mesh[] = [];
  private gotas: THREE.InstancedMesh;
  constructor(tier: Tier) {
    const seg = tier >= 2 ? 72 : 40, e = 0.0017;
    const liq = new THREE.Mesh(
      torno([[0, COPO.fundo], ...Array.from({ length: 24 }, (_, i): [number, number] => { const y = lerp(COPO.fundo, COPO.h - 0.002, i / 23); return [raioCopo(y) - e - 0.0002, y]; }), [0, COPO.h - 0.002]], seg),
      new THREE.ShaderMaterial({
        uniforms: this.u, side: THREE.DoubleSide, transparent: true,
        vertexShader: 'varying vec3 vO; varying vec3 vN; varying vec3 vV; void main(){ vO = position; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.0); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
        fragmentShader: `uniform vec4 uPl; uniform float uT; varying vec3 vO; varying vec3 vN; varying vec3 vV; ${RUIDO3}
          void main(){ float d = dot(uPl.xyz, vO) - uPl.w; if (d > 0.0) discard; vec3 V = normalize(vV); float f = abs(dot(normalize(vN), V)); vec3 c; float a;
            float y = vO.y / 0.128;
            if (gl_FrontFacing) { // guaraná: âmbar que acende contra a luz e escurece na beira
              c = mix(vec3(0.2, 0.045, 0.004), vec3(0.86, 0.36, 0.035), pow(f, 0.8)); c += vec3(0.5, 0.26, 0.05) * pow(f, 3.0) * smoothstep(1.0, 0.1, y) * 0.55;
              vec3 q = vec3(vO.x * 900.0, vO.y * 900.0 - uT * 26.0, vO.z * 900.0); float b = smoothstep(0.8, 0.9, n3(q * 0.42)); c += vec3(1.0, 0.8, 0.45) * b * 0.5;
              c = mix(c, vec3(1.0, 0.75, 0.35), smoothstep(-0.0022, 0.0, d) * 0.6); a = 0.93; }
            else { float w = atan(vO.z, vO.x); c = vec3(0.72, 0.33, 0.05); float r = length(vO.xz); float b = n3(vec3(vO.xz * 1400.0, uT * 2.0)); c = mix(c, vec3(1.0, 0.85, 0.55), smoothstep(0.55, 0.8, b) * 0.55); a = 0.95; }
            gl_FragColor = vec4(c, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    liq.renderOrder = 2;
    const vidro = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
    vidro.onBeforeCompile = (s) => {
      // vidro quase some de frente e aparece na beira e no brilho
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float vf = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.4); diffuseColor.a = clamp(0.05 + vf * 0.55 + dot(outgoingLight, vec3(0.16)), 0.0, 0.95);\n#include <opaque_fragment>');
    };
    const fora = torno([[0, 0], [COPO.r0 - 0.002, 0], [COPO.r0, 0.002], [raioCopo(0.05), 0.05], [COPO.r, COPO.h - 0.001], [COPO.r - 0.0009, COPO.h], [COPO.r - e, COPO.h - 0.001], [raioCopo(0.05) - e, 0.05], [COPO.r0 - e, COPO.fundo], [0, COPO.fundo - 0.002]], seg);
    const v = new THREE.Mesh(fora, vidro);
    v.renderOrder = 4;
    const sombra = new THREE.Mesh(new THREE.CylinderGeometry(COPO.r, COPO.r0, COPO.h * 0.86, 24).translate(0, COPO.h * 0.43, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    sombra.castShadow = true;
    const mg = new THREE.MeshPhysicalMaterial({ color: 0xfff2dc, roughness: 0.08, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1.5 });
    const R = sorte(91);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.IcosahedronGeometry(0.0125, 3), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const w = _p.fromBufferAttribute(p, k), q = Math.max(Math.abs(w.x), Math.abs(w.y), Math.abs(w.z));
        w.multiplyScalar(lerp(1, 0.0108 / q, 0.72));
        p.setXYZ(k, w.x, w.y * 0.92, w.z);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mg);
      m.rotation.set(R() * 3, R() * 3, R() * 3);
      m.userData.a = (i / 4) * 6.283 + R();
      m.userData.d = i ? 0.0145 : 0.002;
      m.renderOrder = 3;
      this.gelo.push(m);
      this.root.add(m);
    }
    // gotas de verdade por fora: miúdas em toda parte, graúdas com rastro
    const n = tier >= 2 ? 620 : 260;
    const gg = new THREE.SphereGeometry(1, 9, 7);
    const mw = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 2.4 });
    mw.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float vf = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 1.6); outgoingLight *= 1.0 - 0.55 * vf; diffuseColor.a = clamp(0.1 + vf * 0.4 + dot(outgoingLight, vec3(0.3)), 0.0, 0.95);\n#include <opaque_fragment>');
    };
    this.gotas = new THREE.InstancedMesh(gg, mw, n);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, y = 0.006 + R() ** 0.85 * 0.098, g = R() < 0.08, s = g ? 0.0012 + R() * 0.0009 : 0.0003 + R() ** 2 * 0.0009, r = raioCopo(y) + s * 0.12;
      _q.setFromAxisAngle(_u, -a);
      this.gotas.setMatrixAt(i, _m.compose(_p.set(Math.cos(a) * r, y, Math.sin(a) * r), _q, _s.set(s * 0.6, s * (g ? 1.7 : 1.05), s)));
    }
    this.gotas.renderOrder = 5;
    this.gotas.frustumCulled = false;
    this.root.add(liq, v, sombra, this.gotas);
  }
  /** a cada quadro: superfície na horizontal e gelo boiando */
  passo(dt: number): void {
    this.u.uT.value = (this.u.uT.value + dt) % 500;
    this.root.updateMatrixWorld();
    _k.setFromRotationMatrix(this.root.matrixWorld).invert();
    const n = _n.set(0, 1, 0).applyQuaternion(_k).normalize();
    // o plano passa pelo eixo na altura do nível; inclinado, encosta na borda e o que passa dela já foi bebido
    const inc = Math.hypot(n.x, n.z) / Math.max(0.12, n.y);
    const y = Math.min(COPO.fundo + (COPO.h - COPO.fundo) * this.nivel, COPO.h - 0.004 - COPO.r * inc * 0.94);
    this.u.uPl.value.set(n.x, n.y, n.z, n.y * y);
    this.gelo.forEach((g, i) => {
      const a = g.userData.a as number, d = g.userData.d as number;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = y - (n.x * x + n.z * z) / Math.max(0.2, n.y) - 0.005 + Math.sin(this.u.uT.value * 1.3 + i * 2) * 0.0005 - (i === 0 ? 0.013 : 0);
      g.position.set(x, Math.max(COPO.fundo + 0.011, Math.min(COPO.h - 0.012, h)), z);
    });
  }
}

/* ---------------- fumaça ---------------- */
/** fiapos de vapor que sobem da comida quente; `sopro` empurra e apaga */
export class Vapor {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** `cor` e `peso`: vapor claro por padrão; fumaça escura quando queima */
  constructor(w: number, h: number, cor = '1.0, 0.96, 0.9', peso = 0.42) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uA: { value: 0 }, uS: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; uniform float uA; uniform float uS; varying vec2 vU; ${RUIDO3}
        void main(){ vec2 p = vU; float y = p.y; p.x += (n3(vec3(y * 2.2 - uT * 0.32, uT * 0.12, 4.0)) - 0.5) * 0.55 * y + uS * y * y * 0.8;
          float a = fb(vec3(p.x * 4.4, y * 1.7 - uT * 0.42, uT * 0.1)), b = fb(vec3(p.x * 9.5 + 3.0, y * 2.9 - uT * 0.62, uT * 0.16 + 5.0));
          float f = smoothstep(0.36, 0.72, a * 0.62 + b * 0.42); float m = smoothstep(0.5, 0.12, abs(p.x - 0.5)) * smoothstep(0.0, 0.16, y) * smoothstep(1.0, 0.3, y) * smoothstep(0.0, 0.15, vU.x) * smoothstep(1.0, 0.85, vU.x);
          gl_FragColor = vec4(vec3(${cor}), f * m * uA * ${peso.toFixed(2)});
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.renderOrder = 9;
    this.mesh.frustumCulled = false;
  }
  passo(dt: number, cam: THREE.Camera, forca: number, sopro = 0): void {
    const u = this.mesh.material.uniforms;
    u.uT.value = (u.uT.value + dt) % 900;
    u.uA.value += (forca - u.uA.value) * Math.min(1, dt * 4);
    u.uS.value += (sopro - u.uS.value) * Math.min(1, dt * 6);
    this.mesh.visible = u.uA.value > 0.02;
    // vira para a câmera só em volta do eixo de pé
    this.mesh.rotation.y = Math.atan2(cam.position.x - this.mesh.position.x, cam.position.z - this.mesh.position.z);
  }
}
