/* ============================================================
 *  OURO TRUCK — LAVAGEM NO BOX DO POSTO. Cena própria e limpa: azulejo claro, luz de tubo no teto, piso molhado com ralo no
 *  meio, água suja correndo para ele, espuma. As mãos são as do motorista escolhido. Passar o dedo no caminhão lava;
 *  passar fora dele, ou levar o jato até a beira da tela, anda em volta do conjunto inteiro (cavalo e carreta).
 *  Na tela só a barra de limpeza e "Lavar tudo". Serve para o posto e para a oficina.
 *    const l = await Lavagem.abre({...});  l.quadro(dt, W, H);  l.fecha();
 * ============================================================ */
import * as THREE from 'three';
import { sfx } from '../../../3d/common/sfx';
import { success } from '../../../core/haptics';
import type { Tier } from '../../../core/quality';
import { S } from '../../../3d/model/mats';
import { type Mb, part } from '../../../3d/model/mb';
import type { Look } from '../../../3d/people/look';
import type { HandP, V3 } from '../../../3d/people/pose';
import { DirtMap } from '../../../3d/vehicle/custom/dirt';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { t } from '../../../i18n';
import { beamU } from '../../garimpo/rp/sky';
import { Drops } from '../company/drops';
import { Barro, type Toque } from './barro';
import { Maos } from './maos';

export interface LavagemO {
  renderer: THREE.WebGLRenderer;
  truck: Hauler;
  /** carreta engatada (nulo = só o cavalo) */
  cart: { root: THREE.Object3D; len: number; topo: number } | null;
  tier: Tier;
  look: Look;
  /** sujeira 0..1 */
  sujo: number;
  /** elemento onde a tela da lavagem entra */
  wrap: HTMLElement;
  /** preço do "Lavar tudo" e quem cobra (falso = sem dinheiro) */
  preco: number;
  paga(): boolean;
  /** terminou ou saiu: sujeira que sobrou */
  fim(sujo: number): void;
}
const HW = 1.3;
const VAO = 3.35;
const LADO = 5.6;
const ALTO = 5.7;
const PRONTO = 0.93;
const RUIDO = /* glsl */ `
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
/** piso: concreto liso, sempre um pouco molhado; reflete os tubos e as paredes por conta (e o caminhão, onde o aparelho aguenta) */
const PISO = {
  vertexShader: `uniform mat4 uTm; varying vec3 vW; varying vec4 vU; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vU = uTm * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform sampler2D uRef; uniform float uHas; uniform float uT; uniform float uAgua; uniform float uLama; uniform float uEsp; uniform vec4 uBox; uniform vec2 uZ; varying vec3 vW; varying vec4 vU;
${RUIDO}
float bx(vec2 p, vec2 c, vec2 s) { vec2 q = max(abs(p - c) - s, 0.0); return dot(q, q); }
float ln(float d, float w) { float a = fwidth(d) + 1e-4; return smoothstep(w + a, w - a, abs(d)); }
void main() {
  vec2 p = vW.xz; float dist = length(vW - cameraPosition); float near = 1.0 - smoothstep(6.0, 20.0, dist);
  float n = ns(p * 0.7) * 0.5 + ns(p * 2.7) * 0.3 + mix(0.5, ns(p * 13.0), near) * 0.2;
  vec3 c = mix(vec3(0.36, 0.38, 0.39), vec3(0.47, 0.49, 0.495), n);
  c *= 1.0 - 0.06 * mix(0.0, step(0.8, ns(p * 60.0)), near);
  float jz = abs(fract(p.y / 3.6) - 0.5) * 3.6; c *= 1.0 - 0.28 * ln(jz - 1.8 + 1.8, 0.012) * step(0.0, 1.0);
  // faixas amarelas da vaga, gastas
  float fx = ln(abs(p.x) - 2.15, 0.055) * step(uZ.x + 1.0, p.y) * step(p.y, uZ.y - 1.0); c = mix(c, vec3(0.86, 0.6, 0.1), fx * smoothstep(0.18, 0.5, ns(p * 6.0) + 0.25) * 0.9);
  // sombra de contato
  float ao = 0.75 * exp(-bx(p, uBox.xy, uBox.zw) * 3.2); 
  float par = exp(-(LADO_ - abs(p.x)) * 2.4) * 0.35; c *= 1.0 - min(0.85, ao + par);
  // calha com grade no meio, e o caimento para ela
  float g = abs(p.x); float cal = smoothstep(0.23, 0.2, g); float gr = smoothstep(0.32, 0.4, abs(fract(p.y * 14.0) - 0.5)) * smoothstep(0.17, 0.15, g);
  c = mix(c, vec3(0.33, 0.35, 0.36) * (1.0 - ao), cal); c = mix(c, vec3(0.03), gr * mix(0.4, 1.0, near));
  c *= vec3(1.18, 1.2, 1.2);
  // lâmina de água: cobre sempre em volta do caminhão, com beira irregular, e escorre para a calha
  float d = sqrt(bx(p, uBox.xy, uBox.zw));
  vec2 fl = vec2(-sign(p.x) * uT * 0.34, 0.0);
  float w1 = ns(p * vec2(1.1, 2.6) + fl), w2 = ns(p * vec2(2.7, 7.0) + fl * 2.3 + 9.0);
  float borda = 0.7 + uAgua * 3.2 + (ns(p * 0.9 + 5.0) - 0.5) * 1.7 + (ns(p * 3.3) - 0.5) * 0.55;
  float agua = 0.35 + 0.65 * smoothstep(borda + 0.7, borda - 0.7, d);
  c *= 1.0 - 0.34 * agua;
  // água suja: veios marrons que se abrem na limpa e vão clareando
  float fio = smoothstep(0.32, 0.78, w1 * 0.62 + w2 * 0.38 + 0.1 * uLama) * smoothstep(borda + 0.5, borda - 1.4, d);
  c = mix(c, vec3(0.2, 0.125, 0.07) * (0.75 + 0.5 * w2), clamp(uLama * (0.25 + 0.75 * fio) * smoothstep(borda + 0.5, borda - 1.6, d), 0.0, 0.8));
  // reflexo: tubos do teto e parede clara
  vec3 V = normalize(cameraPosition - vW); vec2 rip = (vec2(w1, w2) - 0.5) * (0.05 + 0.09 * uAgua) + (vec2(ns(p * 9.0 + fl * 5.0), ns(p * 9.0 - fl * 4.0 + 4.0)) - 0.5) * 0.05;
  vec3 R = reflect(-V, normalize(vec3(rip.x, 1.0, rip.y)));
  float k = ALTO_ / max(R.y, 0.03); vec2 q = p + R.xz * k; vec3 refl = mix(vec3(0.62, 0.68, 0.7), vec3(0.85, 0.9, 0.92), clamp(R.y * 2.0, 0.0, 1.0));
  if (abs(q.x) < LADO_) { float tz = abs(fract(q.y / 4.0) - 0.5) * 4.0; float bl = 0.12 + 0.05 * k * 0.2; float tb = (1.0 - smoothstep(0.08, 0.08 + bl, abs(abs(q.x) - 2.9))) * (1.0 - smoothstep(1.4, 1.4 + bl * 2.0, tz)); refl = vec3(0.6, 0.65, 0.67) + tb * 2.6; }
  float fr = 0.05 + 0.75 * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
  if (uHas > 0.5) refl = mix(refl, texture2D(uRef, vU.xy / vU.w + rip * 0.12).rgb, 0.85);
  else refl *= 1.0 - 0.8 * exp(-d * d * 0.7);
  c = mix(c, refl, clamp(fr * agua, 0.0, 0.8) * (1.0 - cal * 0.6));
  // espuma: ilhas de bolha que andam com a água e se desmancham na borda
  float e = ns(p * 1.6 + fl * 0.7 + 3.0) * 0.55 + ns(p * 5.0 + fl * 0.9) * 0.3 + ns(p * 17.0 + fl) * 0.15;
  float em = smoothstep(1.0 - uEsp * 0.4, 1.22 - uEsp * 0.38, e + 0.2 * exp(-d * 1.3)) * smoothstep(borda + 0.6, borda - 1.0, d);
  float bo = mix(0.9, 0.78 + 0.3 * smoothstep(0.1, 0.5, abs(ns(p * 42.0 + fl) - 0.5) * 2.0), near);
  c = mix(c, vec3(0.9, 0.92, 0.93) * bo, em * 0.8);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`.replaceAll('LADO_', LADO.toFixed(1)).replaceAll('ALTO_', ALTO.toFixed(1)),
};
const JATO_V = /* glsl */ `
uniform float uL; uniform vec2 uR; varying vec2 vQ; varying float vE;
void main() { vec3 p = position; float r = mix(uR.x, uR.y, pow(p.y, 1.4)); p.xz *= r; p.y *= uL; p.y -= 0.0; vQ = vec2(uv.x, p.y); vec4 m = modelViewMatrix * vec4(p, 1.0); m.y -= 0.02 * position.y * position.y * uL; vec3 n = normalize(normalMatrix * vec3(position.x, 0.0, position.z)); vE = abs(dot(n, normalize(-m.xyz))); gl_Position = projectionMatrix * m; }`;
const JATO_F = /* glsl */ `
uniform float uT; uniform float uL; uniform float uA; varying vec2 vQ; varying float vE; ${RUIDO}
void main() { float k = vQ.y / uL; float s = ns(vec2(vQ.x * 14.0, vQ.y * 2.2 - uT * 23.0)) * 0.6 + ns(vec2(vQ.x * 33.0, vQ.y * 7.0 - uT * 37.0)) * 0.4;
  float a = uA * mix(1.0, 0.55, k) * smoothstep(0.0, 0.75, vE) * (0.35 + 0.95 * s) * smoothstep(0.0, 0.02, k);
  gl_FragColor = vec4(mix(vec3(0.8, 0.9, 0.96), vec3(1.0), s), a);
  #include <colorspace_fragment>
}`;
const ESP_V = /* glsl */ `attribute vec4 aS; uniform float uK; varying vec2 vA; void main() { vA = aS.yz; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS.x * uK / -m.z; gl_Position = projectionMatrix * m; }`;
const ESP_F = /* glsl */ `varying vec2 vA; ${RUIDO}
void main() { vec2 q = gl_PointCoord - 0.5; float n = ns(q * 4.0 + vA.y * 40.0); float d = length(q) * 2.0 + (n - 0.5) * 0.4;
  float a = smoothstep(0.95, 0.0, d) * vA.x; if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.95, 0.975, 1.0) * (0.88 - q.y * 0.3 + 0.08 * n), a * 0.62);
  #include <colorspace_fragment>
}`;
/** espuma que gruda na lataria e desce devagar */
class Espuma {
  readonly mesh: THREE.Points;
  private P: Float32Array;
  private A: Float32Array;
  private L: { v: number; t: number; k: number }[];
  private i = 0;
  constructor(private n: number) {
    this.P = new Float32Array(n * 3).fill(-50);
    this.A = new Float32Array(n * 4);
    this.L = Array.from({ length: n }, () => ({ v: 0, t: 0, k: 1 }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uK: { value: 500 } }, vertexShader: ESP_V, fragmentShader: ESP_F, transparent: true, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }
  poe(p: THREE.Vector3, n: THREE.Vector3, r: number): void {
    const i = (this.i = (this.i + 1) % this.n);
    this.P[i * 3] = p.x + n.x * 0.03 + (Math.random() - 0.5) * r * Math.abs(n.z);
    this.P[i * 3 + 1] = Math.max(0.15, p.y + (Math.random() - 0.5) * r);
    this.P[i * 3 + 2] = p.z + n.z * 0.03 + (Math.random() - 0.5) * r * (1 - Math.abs(n.z));
    this.A[i * 4] = 0.05 + Math.random() ** 2 * 0.17;
    this.A[i * 4 + 2] = Math.random();
    const t = 1.6 + Math.random() * 2.6;
    Object.assign(this.L[i], { v: 0.1 + Math.random() * 0.35, t, k: t });
  }
  passo(cam: THREE.PerspectiveCamera, dt: number, H: number): void {
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uK.value = (H * cam.projectionMatrix.elements[5]) / 2;
    this.L.forEach((q, i) => {
      if (q.t <= 0) return void (this.A[i * 4 + 1] = 0);
      q.t -= dt;
      this.P[i * 3 + 1] = Math.max(0.05, this.P[i * 3 + 1] - q.v * dt);
      const k = q.t / q.k;
      this.A[i * 4 + 1] = Math.min(1, k * 1.6) * Math.min(1, (q.k - q.t) * 5) * 0.85;
    });
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.aS.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
/** lavadora de alta pressão: gatilho no 0 (punho para baixo), cano para +z */
const BICO = new THREE.Vector3(0, 0.07, 0.765);
function lanca(b: Mb): void {
  b.edge = 0;
  b.use(S.plastic, 0x202327).box(0.032, 0.05, 0.17, 0, 0.07, 0.035, 0.013).box(0.029, 0.125, 0.04, 0, -0.012, -0.03, 0.012, -0.2).box(0.03, 0.03, 0.06, 0, 0.062, -0.055, 0.012, 0.4);
  b.use(S.plastic, 0x3f6f86).box(0.0335, 0.012, 0.12, 0, 0.078, 0.04, 0.003);
  b.use(S.plastic, 0x34383c).box(0.012, 0.075, 0.014, 0, -0.005, 0.022, 0.005, 0.25);
  b.use(S.steel, 0xb4babf).cyl(0.013, 0.05, 'z', 0, 0.07, 0.145, 18, 0.004);
  b.use(S.rubber, 0x1b1d20).cyl(0.0195, 0.2, 'z', 0, 0.07, 0.25, 22, 0.006);
  b.fine(() => { for (let i = 0; i < 9; i++) b.cyl(0.0212, 0.007, 'z', 0, 0.07, 0.17 + i * 0.02, 22, 0.002); });
  b.use(S.chrome, 0xd5dade).cyl(0.0098, 0.36, 'z', 0, 0.07, 0.52, 18, 0.002);
  b.use(S.worn, 0xb9a05a).cyl(0.015, 0.04, 'z', 0, 0.07, 0.705, 18, 0.004);
  b.use(S.plastic, 0x1b1d20).cyl(0.019, 0.045, 'z', 0, 0.07, 0.74, 18, 0.005, 0.0145);
  b.use(S.steel, 0xb9a15a).cyl(0.015, 0.035, 'y', 0, -0.108, -0.047, 16, 0.004);
  b.use(S.rubber, 0x17191c).tube([[0, -0.12, -0.05], [0, -0.2, -0.07], [-0.02, -0.34, -0.12], [-0.1, -0.6, -0.2], [-0.3, -0.9, -0.35]], 0.0115, 12, 8);
}
function azulejo(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#c3cbce';
  x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const v = 232 + ((i * 37 + j * 61) % 9) - 4;
    const g = x.createLinearGradient(i * 64, j * 64, i * 64 + 64, j * 64 + 64);
    g.addColorStop(0, `rgb(${v + 8},${v + 11},${v + 12})`);
    g.addColorStop(1, `rgb(${v - 5},${v},${v + 2})`);
    x.fillStyle = g;
    x.beginPath();
    x.roundRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61, 3);
    x.fill();
  }
  const T = new THREE.CanvasTexture(c);
  T.colorSpace = THREE.SRGBColorSpace;
  T.wrapS = T.wrapT = THREE.RepeatWrapping;
  T.anisotropy = 8;
  return T;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector4(), _u = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Lavagem {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(56, 2, 0.06, 60);
  readonly el = document.createElement('div');
  private map: DirtMap | null = null;
  private barro: Barro | null = null;
  private maos!: Maos;
  private arma = part(lanca, 30, 0.003);
  private jato: THREE.Mesh;
  private nevoa: THREE.Mesh;
  private gotas = new Drops(320, '#e2f0fa');
  private suja = new Drops(140, '#94765a');
  private espuma: Espuma;
  private piso: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private rt: THREE.WebGLRenderTarget | null = null;
  private sob = new THREE.PerspectiveCamera();
  private zb = -1.8;
  private zf = 6.2;
  /** onde estou na volta do caminhão (m) e para onde vou */
  private s = 0;
  private alvo = 0;
  private pit = 0;
  private olhaY = 1.55;
  private dedo: THREE.Vector2 | null = null;
  private puxa: number | null = null;
  private mira = new THREE.Vector3(0, 1.4, 6);
  private ligado = 0;
  private tempo = 0;
  private chia = 0;
  private lama = 0;
  private agua = 0.25;
  private esp = 0;
  private auto = 0;
  private ganhou = false;
  private visto = -1;
  private pai: THREE.Object3D | null;
  private paiC: THREE.Object3D | null;
  private era: { o: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  private lixo: { dispose(): void }[] = [];
  private morto = false;
  private n = 0;
  private sombra = true;

  static async abre(o: LavagemO): Promise<Lavagem> {
    const maos = await Maos.make(o.look, o.tier >= 1 ? 1024 : 512);
    const l = new Lavagem(o);
    l.maos = maos;
    maos.root.traverse((q) => ((q as THREE.Mesh).castShadow = false));
    l.scene.add(maos.root);
    return l;
  }
  private constructor(private o: LavagemO) {
    const { truck, cart, tier, scene } = { ...o, scene: this.scene };
    this.pai = truck.root.parent;
    this.paiC = cart?.root.parent ?? null;
    for (const q of [truck.root, truck.body, truck.cab, ...(cart ? [cart.root] : [])]) this.era.push({ o: q, p: q.position.clone(), q: q.quaternion.clone() });
    for (const q of [truck.root, truck.body, truck.cab]) (q.position.set(0, 0, 0), q.quaternion.identity());
    truck.cockpit.show(false);
    truck.paint.inside(false);
    truck.root.updateMatrixWorld(true);
    scene.add(truck.root);
    if (cart) {
      cart.root.position.set(0, 0, (truck.kit().def.king?.[2] ?? 0.35) - cart.len);
      cart.root.quaternion.identity();
      scene.add(cart.root);
      this.zb = -cart.len - 1.9;
    }
    const zc = (this.zb + this.zf) / 2, comp = this.zf - this.zb + 2 * (VAO + 1.5);
    /* ---- luz ---- */
    scene.background = new THREE.Color(0xdfe7ea);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(3.2, 9, zc + 6);
    key.target.position.set(0, 0.6, zc);
    const outra = new THREE.DirectionalLight(0xe6f2ff, 1.25);
    outra.position.set(-6, 5, zc - 5);
    outra.target.position.copy(key.target.position);
    scene.add(key, key.target, outra, outra.target, new THREE.HemisphereLight(0xf6fbff, 0x8d9698, tier >= 2 ? 1.9 : 1.55));
    /* ---- box ---- */
    const az = azulejo();
    const mk = (w: number, h: number, x: number, y: number, z: number, ry: number, m: THREE.Material) => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      q.position.set(x, y, z);
      q.rotation.y = ry;
      scene.add(q);
      this.lixo.push(q.geometry);
      return q;
    };
    const Mat = tier >= 2 ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial;
    const liso = (color: number, map?: THREE.Texture) => {
      const m = new Mat({ color, map: map ?? null });
      if (m instanceof THREE.MeshStandardMaterial) (m.roughness = 0.32, m.envMapIntensity = 0.5);
      this.lixo.push(m);
      return m;
    };
    const parede = (w: number) => {
      const T = az.clone();
      T.repeat.set(w / 1.6, 3.2 / 1.6);
      T.needsUpdate = true;
      this.lixo.push(T);
      return liso(0xffffff, T);
    };
    const tinta = liso(0xeef1f0), faixa = liso(0x1f7a86);
    for (const [w, x, z, ry] of [[comp, -LADO, zc, Math.PI / 2], [comp, LADO, zc, -Math.PI / 2], [LADO * 2, 0, zc - comp / 2, 0], [LADO * 2, 0, zc + comp / 2, Math.PI]] as const) {
      mk(w, 3.2, x, 1.6, z, ry, parede(w));
      mk(w, ALTO - 3.2, x, (ALTO + 3.2) / 2, z, ry, tinta);
      const f = mk(w, 0.22, x, 3.2, z, ry, faixa);
      f.position.addScaledVector(_v.set(-Math.sign(x), 0, x ? 0 : Math.sign(zc - z)), 0.012);
    }
    const teto = mk(LADO * 2, comp, 0, ALTO, zc, 0, liso(0xd9dfe0));
    teto.rotation.set(Math.PI / 2, 0, 0);
    scene.add(
      part((b) => {
        const z0 = zc - comp / 2, z1 = zc + comp / 2;
        for (let z = Math.ceil(z0 / 4) * 4; z < z1; z += 4) for (const x of [-2.9, 2.9]) {
          b.use(S.plastic, 0xf2f4f4).box(0.3, 0.09, 3.0, x, ALTO - 0.06, z, 0.02);
          b.light(0xffffff, 1).box(0.17, 0.05, 2.8, x, ALTO - 0.12, z, 0.02);
        }
        // porta de enrolar nas duas pontas, rodapé, cano de água e mangueira na parede
        for (const s of [1, -1]) {
          const z = (s > 0 ? z1 : z0) - s * 0.08;
          b.use(S.steel, 0xdfe4e6);
          for (let i = 0; i < 17; i++) b.box(4.6, 0.25, 0.05, 0, 0.14 + i * 0.262, z, 0.02);
          b.use(S.plastic, 0x1f7a86).box(0.16, 4.7, 0.16, 2.4, 2.35, z, 0.02).box(0.16, 4.7, 0.16, -2.4, 2.35, z, 0.02).box(5.0, 0.34, 0.24, 0, 4.72, z, 0.03);
        }
        for (const s of [1, -1]) {
          b.use(S.concrete, 0x9aa3a5).box(0.1, 0.16, z1 - z0, s * (LADO - 0.05), 0.08, zc, 0.02);
          b.use(S.steel, 0xaeb6ba).cyl(0.035, z1 - z0 - 1, 'z', s * (LADO - 0.09), 3.62, zc, 12, 0.01);
          for (let z = z0 + 2; z < z1 - 1; z += 5) {
            b.use(S.steel, 0xaeb6ba).cyl(0.022, 2.1, 'y', s * (LADO - 0.08), 2.56, z, 10, 0.004);
            b.use(S.paint, 0xb8352a).cyl(0.07, 0.02, 'x', s * (LADO - 0.15), 1.5, z, 18, 0.004);
            b.use(S.steel, 0x8e979b).box(0.1, 0.12, 0.09, s * (LADO - 0.08), 1.5, z, 0.02);
          }
        }
        // carrinho de baldes e bombona num canto só, encostados na parede
        const z = zc + comp / 2 - 1.1, x = LADO - 0.55;
        b.use(S.plastic, 0x2a6fa8).lathe([[0, 0.01], [0.13, 0.01], [0.165, 0.3], [0.175, 0.31], [0.16, 0.31], [0.12, 0.05], [0, 0.05]], 'y', x, 0, z, 22);
        b.use(S.plastic, 0xf3f5f5).lathe([[0, 0.24], [0.12, 0.25], [0.15, 0.29], [0.1, 0.33], [0, 0.35]], 'y', x, 0, z, 18);
        b.use(S.plastic, 0xe9edee).box(0.3, 0.46, 0.24, x, 0.23, z - 0.6, 0.05).cyl(0.035, 0.06, 'y', x + 0.07, 0.49, z - 0.6, 14, 0.008);
        b.use(S.plastic, 0x1f7a86).box(0.302, 0.2, 0.2, x, 0.22, z - 0.6, 0.02);
      }, 80, 0.01),
    );
    /* ---- piso ---- */
    if (tier >= 1) this.rt = new THREE.WebGLRenderTarget([0, 384, 640, 1024][tier], [0, 192, 320, 512][tier], { type: THREE.HalfFloatType });
    this.piso = new THREE.Mesh(
      new THREE.PlaneGeometry(LADO * 2, comp),
      new THREE.ShaderMaterial({ ...PISO, uniforms: { uRef: { value: this.rt?.texture ?? null }, uHas: { value: this.rt ? 1 : 0 }, uTm: { value: new THREE.Matrix4() }, uT: { value: 0 }, uAgua: { value: 0 }, uLama: { value: 0 }, uEsp: { value: 0 }, uBox: { value: new THREE.Vector4(0, zc, HW - 0.35, (this.zf - this.zb) / 2 - 0.4) }, uZ: { value: new THREE.Vector2(zc - comp / 2, zc + comp / 2) } } }),
    );
    this.piso.rotation.x = -Math.PI / 2;
    this.piso.position.z = zc;
    scene.add(this.piso);
    if (tier >= 1) {
      key.castShadow = true;
      key.shadow.mapSize.setScalar(tier >= 2 ? 2048 : 1024);
      Object.assign(key.shadow.camera, { left: -comp / 2, right: comp / 2, top: comp / 2, bottom: -comp / 2, near: 1, far: 26 });
      key.shadow.bias = -0.0008;
      key.shadow.normalBias = 0.02;
      for (const r of [truck.root, cart?.root]) r?.traverse((q) => {
        const m = q as THREE.Mesh;
        if (m.isMesh) (m.castShadow = !(m.material as THREE.Material).transparent), (m.receiveShadow = true);
      });
    }
    /* ---- sujeira ---- */
    this.map = new DirtMap(truck.root, truck.paint.mat, o.sujo);
    if (cart) this.barro = new Barro(cart.root, o.sujo, cart.topo);
    this.ganhou = o.sujo < 0.02;
    /* ---- água ---- */
    const cone = (r0: number, r1: number, a: number) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 18, 8, true);
      g.translate(0, 0.5, 0);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uL: { value: 1 }, uA: { value: a }, uR: { value: new THREE.Vector2(r0, r1) } }, vertexShader: JATO_V, fragmentShader: JATO_F, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 6;
      this.lixo.push(g, m.material as THREE.Material);
      scene.add(m);
      return m;
    };
    this.jato = cone(0.01, 0.1, 1.25);
    this.nevoa = cone(0.02, 0.3, 0.42);
    this.espuma = new Espuma([140, 260, 420, 520][tier]);
    this.espuma.mesh.renderOrder = 4;
    this.gotas.mesh.renderOrder = this.suja.mesh.renderOrder = 7;
    scene.add(this.espuma.mesh, this.gotas.mesh, this.suja.mesh, this.arma);
    /* ---- começa na frente, do lado do motorista ---- */
    this.s = this.alvo = this.lugarDe(4.6);
    /* ---- tela ---- */
    this.el.className = 'op-lav';
    this.el.innerHTML = `<div class="op-barra"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c4 5.200 6.500 8.400 6.500 12a6.500 6.500 0 0 1-13 0c0-3.600 2.500-6.800 6.500-12z"/></svg><i><u></u></i></div><button class="op-tudo" data-touch-ignore><b></b></button>`;
    const bt = this.el.querySelector<HTMLButtonElement>('.op-tudo')!;
    bt.addEventListener('pointerdown', (e) => e.stopPropagation());
    bt.addEventListener('click', () => {
      sfx.click();
      if (this.ganhou) return this.fecha();
      if (this.auto) return;
      if (!this.o.paga()) {
        bt.classList.remove('nao');
        void bt.offsetWidth;
        bt.classList.add('nao');
        return;
      }
      this.auto = 0.0001;
    });
    this.el.addEventListener('pointerdown', this.baixa);
    this.el.addEventListener('pointermove', this.move);
    this.el.addEventListener('pointerup', this.solta);
    this.el.addEventListener('pointercancel', this.solta);
    o.wrap.appendChild(this.el);
    this.rotulo();
  }
  private rotulo(): void {
    this.el.querySelector('.op-tudo b')!.textContent = this.ganhou ? t('ouro.p.pronto', 'Pronto') : t('ouro.wa.auto', 'Lavar tudo');
    this.el.classList.toggle('fim', this.ganhou);
  }
  /* ---------------- volta em torno do conjunto ---------------- */
  private get lz(): number {
    return this.zf - this.zb;
  }
  private get total(): number {
    return 2 * (this.lz + 2 * HW) + 2 * Math.PI * VAO;
  }
  /** ponto da volta em frente a um z do lado do motorista (+x) */
  private lugarDe(z: number): number {
    return this.zf - z;
  }
  /** s=0 na quina da frente do lado +x, andando para trás; devolve onde fico e para onde olho */
  private em(s: number, pos: THREE.Vector3, ao: THREE.Vector3): void {
    const { lz, total } = this, q = (Math.PI / 2) * VAO, L = 2 * HW;
    let u = ((s % total) + total) % total;
    const arco = (cx: number, cz: number, a: number) => (pos.set(cx + Math.cos(a) * VAO, 0, cz + Math.sin(a) * VAO), ao.set(cx * 0.4, 0, cz));
    if (u < lz) return void (pos.set(HW + VAO, 0, this.zf - u), ao.set(0, 0, this.zf - u));
    u -= lz;
    if (u < q) return void arco(HW, this.zb, -u / VAO);
    u -= q;
    if (u < L) return void (pos.set(HW - u, 0, this.zb - VAO), ao.set(HW - u, 0, this.zb + 1));
    u -= L;
    if (u < q) return void arco(-HW, this.zb, -Math.PI / 2 - u / VAO);
    u -= q;
    if (u < lz) return void (pos.set(-HW - VAO, 0, this.zb + u), ao.set(0, 0, this.zb + u));
    u -= lz;
    if (u < q) return void arco(-HW, this.zf, Math.PI - u / VAO);
    u -= q;
    if (u < L) return void (pos.set(-HW + u, 0, this.zf + VAO), ao.set(-HW + u, 0, this.zf - 1));
    u -= L;
    arco(HW, this.zf, Math.PI / 2 - u / VAO);
  }
  /* ---------------- dedo ---------------- */
  private pid = -1;
  private onde(e: PointerEvent): THREE.Vector2 {
    const r = this.el.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  }
  private baixa = (e: PointerEvent): void => {
    if (this.pid >= 0 || this.auto) return;
    this.pid = e.pointerId;
    this.el.setPointerCapture?.(e.pointerId);
    const q = this.onde(e);
    if (this.raio(q)) this.dedo = q;
    else this.puxa = q.x;
  };
  private move = (e: PointerEvent): void => {
    if (e.pointerId !== this.pid) return;
    const q = this.onde(e);
    if (this.dedo) this.dedo.copy(q);
    else if (this.puxa !== null) {
      this.alvo += (this.puxa - q.x) * -5.5;
      this.puxa = q.x;
    }
  };
  private solta = (e: PointerEvent): void => {
    if (e.pointerId !== this.pid) return;
    this.pid = -1;
    this.dedo = this.puxa = null;
  };
  private raio(q: THREE.Vector2): (Toque & { cart: boolean }) | null {
    const c = this.camera;
    _o.setFromMatrixPosition(c.matrixWorld);
    _d.set(q.x, q.y, 0.5).unproject(c).sub(_o).normalize();
    const a = this.map!.hit(_o, _d), b = this.barro?.hit(_o, _d) ?? null;
    if (!a && !b) return null;
    return a && (!b || a.d <= b.d) ? { ...a, cart: false } : { ...b!, cart: true };
  }
  /** testes: aponta o jato como se o dedo estivesse em (x, y), −1..1; nulo solta */
  aponta(x: number | null, y = 0): void {
    this.dedo = x === null ? null : new THREE.Vector2(x, y);
  }
  vai(z: number, lado: 1 | -1 = 1): void {
    this.s = this.alvo = lado > 0 ? this.zf - z : this.lz + Math.PI * VAO + 2 * HW + (z - this.zb);
  }
  get limpo(): number {
    const a = this.map!.clean;
    return this.barro ? a * 0.5 + this.barro.limpo * 0.5 : a;
  }
  private chuá(p: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, many: number, sujo: number): void {
    for (let i = 0; i < many; i++) {
      _v.copy(dir).reflect(n).multiplyScalar(0.7 + Math.random() * 1.2).addScaledVector(n, 0.6);
      _v.x += (Math.random() - 0.5) * 3.4;
      _v.y += (Math.random() - 0.3) * 2.6;
      _v.z += (Math.random() - 0.5) * 3.4;
      (Math.random() < sujo * 0.55 ? this.suja : this.gotas).add(p, _v, 0.012 + Math.random() * 0.022, 0.35 + Math.random() * 0.45);
    }
    if (Math.random() < many * 0.16) this.gotas.add(p, _v.copy(n).multiplyScalar(0.6).add(_w.set((Math.random() - 0.5) * 0.7, 0.2, (Math.random() - 0.5) * 0.7)), 0.4 + Math.random() * 0.4, 1.1, true);
    for (let i = 0; i < many * 0.34; i++) this.espuma.poe(p, n, 0.34 + Math.random() * 0.3);
  }
  private acaba(): void {
    this.ganhou = true;
    this.auto = 0;
    sfx.clean();
    sfx.sparkle();
    success();
    this.rotulo();
  }
  /** um quadro inteiro: simula e desenha */
  quadro(dt: number, W: number, H: number): void {
    if (this.morto) return;
    const { map, barro, camera: cam } = this;
    this.tempo += dt;
    this.n++;
    /* ---- anda ---- */
    if (this.dedo && !this.auto) {
      const e = Math.max(0, Math.abs(this.dedo.x) - 0.62) / 0.38;
      this.alvo += Math.sign(this.dedo.x) * -1 * e * dt * 3.4 * -1;
      this.pit += (Math.max(-1, Math.min(1, this.dedo.y * 1.15)) - this.pit) * Math.min(1, dt * 1.6);
    }
    if (this.auto) this.alvo = this.lugarDe(this.zf + 0.5 - this.auto * this.lz);
    this.s += (this.alvo - this.s) * Math.min(1, dt * 4.5);
    this.em(this.s, cam.position, _w);
    cam.position.y = 1.66 + this.pit * 0.12 + Math.sin(this.tempo * 1.6) * 0.004;
    cam.fov = W > H ? 56 : 78;
    cam.aspect = W / H;
    _w.y = this.olhaY + this.pit * (this.pit > 0 ? 1.7 : 1.1);
    cam.lookAt(_w);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    /* ---- água ---- */
    let alvo: THREE.Vector3 | null = null;
    const sujo = this.o.sujo * (1 - this.limpo);
    if (this.dedo && !this.auto) {
      const q = this.raio(this.dedo);
      if (q) {
        alvo = q.p;
        if (!this.ganhou) q.cart ? barro!.spray(q, dt) : map!.spray(q, dt);
        this.chuá(q.p, q.n, _d.clone(), Math.max(1, Math.round(dt * 240)), sujo);
      } else {
        const k = _d.y < -0.02 ? Math.min(9, -_o.y / _d.y) : 7;
        alvo = _o.clone().addScaledVector(_d, k);
      }
    }
    if (this.auto) {
      this.auto += dt / 6;
      const k = Math.min(1, this.auto);
      map!.sweep(Math.min(1, (k * this.lz) / 8.2));
      if (barro) barro.varre(Math.max(0, Math.min(1, (k * this.lz - 5.6) / (this.lz - 5.6))));
      const z = this.zf - k * this.lz;
      alvo = _v.set(1.28, 1.3 + Math.sin(this.tempo * 5.2) * 1.0, z).clone();
      for (let i = 0; i < 3; i++) this.chuá(_o.set((i ? 1 : -1) * 1.32, 0.4 + Math.random() * 2.7, z + (Math.random() - 0.5)), _u.set(i ? 1 : -1, 0, 0), _d.set(i ? -1 : 1, 0, 0), 3, sujo);
      if (this.auto >= 1) this.acaba();
    }
    if (alvo) {
      this.agua = Math.min(1, this.agua + dt * 0.16);
      this.lama = Math.min(1, this.lama + dt * 0.55 * Math.min(1, sujo * 1.6));
      this.esp = Math.min(1, this.esp + dt * 0.22);
      if ((this.chia -= dt) <= 0) {
        this.chia = 0.13;
        sfx.spray();
      }
    }
    // a água limpa vai diluindo a suja; a espuma e o molhado somem devagar
    this.lama = Math.max(0, this.lama - dt * (0.05 + 0.12 * (1 - Math.min(1, sujo * 2)) + (alvo ? 0.05 : 0)));
    this.esp = Math.max(0, this.esp - dt * (alvo ? 0.02 : 0.05));
    if (!alvo) this.agua = Math.max(0.25, this.agua - dt * 0.012);
    map!.step(dt);
    barro?.passo(dt);
    if (this.ganhou && barro) barro.some(dt);
    if (!this.ganhou && this.limpo >= PRONTO) (this.acaba(), map!.finish());
    if (this.ganhou && map!.clean < 1) map!.finish();
    this.o.truck.paint.grime(map!.start, 0, map!.tex);
    this.segura(alvo, dt, W > H);
    this.gotas.step(cam, dt, H);
    this.suja.step(cam, dt, H);
    this.espuma.passo(cam, dt, H);
    const pct = this.ganhou ? 100 : Math.min(99, Math.floor((this.limpo / PRONTO) * 100));
    if (pct !== this.visto) {
      this.visto = pct;
      this.el.querySelector<HTMLElement>('.op-barra u')!.style.width = `${pct}%`;
    }
    this.desenha();
  }
  /** a lança e as mãos: direita no gatilho, esquerda no pegador do cano */
  private segura(alvo: THREE.Vector3 | null, dt: number, deitado: boolean): void {
    const { camera: cam, maos, arma } = this;
    if (alvo) this.mira.lerp(alvo, 1 - Math.exp(-dt * 15));
    else {
      _v.set(0.05, -0.12, 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(4).add(cam.position);
      this.mira.lerp(_v, 1 - Math.exp(-dt * 3));
    }
    this.ligado += ((alvo ? 1 : 0) - this.ligado) * Math.min(1, dt * 12);
    maos.segue(cam, 0.9, 0.2);
    const treme = alvo ? Math.sin(this.tempo * 63) * 0.0012 : 0;
    const G = new THREE.Vector3(deitado ? -0.15 : -0.1, -0.222 + treme + Math.sin(this.tempo * 1.7) * 0.003, 0.33 - this.ligado * 0.012);
    const D = maos.dentro(this.mira).sub(G);
    D.y -= 0.07;
    D.normalize();
    // o cano não vira para trás nem entra no corpo
    D.z = Math.max(D.z, 0.45);
    D.normalize();
    const lado = new THREE.Vector3().crossVectors(_u.set(0, 1, 0), D).normalize();
    const cima = new THREE.Vector3().crossVectors(D, lado).normalize();
    _m.makeBasis(lado, cima, D);
    arma.quaternion.setFromRotationMatrix(_m).premultiply(maos.root.quaternion);
    arma.position.copy(maos.root.localToWorld(G.clone()));
    arma.updateMatrixWorld(true);
    const em = (x: number, y: number, z: number): V3 => G.clone().addScaledVector(lado, x).addScaledVector(cima, y).addScaledVector(D, z).toArray();
    const dir = (x: number, y: number, z: number): V3 => new THREE.Vector3().addScaledVector(lado, x).addScaledVector(cima, y).addScaledVector(D, z).toArray();
    const cR = em(0, -0.012, -0.03), cL = em(0, 0.07, 0.2);
    const R: HandP = { at: cR, dir: dir(0.25, -0.1, 0.95), palm: dir(0.95, 0.05, -0.2), elbow: [-0.5, -0.75, -0.5], curl: [0.35, 0.5, 0.75, 0.8, 0.82], fan: 0, hold: 1, bar: { c: cR, t: dir(0, 0.98, -0.2), rim: 0.0195 } };
    const L: HandP = { at: cL, dir: dir(-0.85, 0.1, 0.4), palm: dir(0.05, 0.97, 0.1), elbow: [0.75, -0.8, 0.05], curl: [0.35, 0.55, 0.6, 0.62, 0.64], fan: 0, hold: 1, bar: { c: cL, t: dir(0, 0, 1), rim: 0.0205 } };
    maos.poe(L, R);
    this.jato.visible = this.nevoa.visible = !!alvo;
    if (!alvo) return;
    const bico = arma.localToWorld(_v.copy(BICO)).clone();
    const vai = this.mira.clone().sub(bico);
    const L2 = Math.max(0.1, vai.length());
    for (const j of [this.jato, this.nevoa]) {
      const u = (j.material as THREE.ShaderMaterial).uniforms;
      u.uT.value = this.tempo % 100;
      u.uL.value = L2;
      j.position.copy(bico);
      j.quaternion.setFromUnitVectors(_u.set(0, 1, 0), _w.copy(vai).multiplyScalar(1 / L2));
    }
  }
  private desenha(): void {
    const { renderer: r, truck } = this.o;
    const { camera: cam, piso } = this;
    const u = piso.material.uniforms;
    u.uT.value = this.tempo % 600;
    u.uAgua.value = this.agua;
    u.uLama.value = this.lama;
    u.uEsp.value = this.esp;
    beamU.uK.value = 0;
    const sm = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    if (this.sombra) (r.shadowMap.needsUpdate = true), (this.sombra = false);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    if (this.rt && (this.o.tier >= 2 || this.n % 2 || this.n < 3)) {
      const c = this.sob;
      c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false;
      c.projectionMatrix.copy(cam.projectionMatrix);
      c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      const p = _v.setFromMatrixPosition(cam.matrixWorld);
      const f = _w.set(0, 0, -1).transformDirection(cam.matrixWorld);
      const up = _u.set(0, 1, 0).transformDirection(cam.matrixWorld);
      p.y *= -1; f.y *= -1; up.y *= -1;
      c.up.copy(up);
      c.position.copy(p);
      c.lookAt(f.add(p));
      c.updateMatrix();
      c.matrixWorld.copy(c.matrix);
      c.matrixWorldInverse.copy(c.matrixWorld).invert();
      // só o que está acima do piso (o plano de perto encosta nele)
      u.uTm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
      void _c;
      const off: THREE.Object3D[] = [piso, this.maos.root, this.arma, this.jato, this.nevoa, this.gotas.mesh, this.suja.mesh, this.espuma.mesh, ...truck.inside, truck.glass.mesh];
      const was = off.map((q) => q.visible);
      for (const q of off) q.visible = false;
      r.setRenderTarget(this.rt);
      r.clear();
      r.render(this.scene, c);
      off.forEach((q, i) => (q.visible = was[i]));
    }
    r.setRenderTarget(null);
    r.render(this.scene, cam);
    r.shadowMap.autoUpdate = sm;
  }
  /** devolve o caminhão e a carreta para onde estavam */
  fecha(): void {
    if (this.morto) return;
    this.morto = true;
    const { truck, cart, tier } = this.o;
    void tier;
    const sobra = this.ganhou ? 0 : this.o.sujo * (1 - this.limpo);
    this.el.remove();
    this.barro?.dispose();
    truck.paint.grime(sobra, 0, null);
    this.map?.dispose();
    for (const q of this.era) (q.o.position.copy(q.p), q.o.quaternion.copy(q.q));
    this.pai?.add(truck.root);
    if (cart) this.paiC?.add(cart.root);
    this.maos.dispose();
    this.gotas.dispose();
    this.suja.dispose();
    this.espuma.dispose();
    this.rt?.dispose();
    for (const l of this.lixo) l.dispose();
    this.piso.geometry.dispose();
    this.piso.material.dispose();
    this.arma.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    this.scene.traverse((q) => (q as THREE.DirectionalLight).isDirectionalLight && (q as THREE.DirectionalLight).shadow.map?.dispose());
    this.o.renderer.shadowMap.needsUpdate = true;
    this.o.fim(sobra);
  }
}
