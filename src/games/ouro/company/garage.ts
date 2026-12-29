/* ============================================================
 *  OURO TRUCK — GARAGEM: o caminhão do jogador num galpão claro com piso polido que reflete. Serve de fundo
 *  para todas as telas da empresa e de vitrine da oficina (gira com o dedo, a câmera vai até a peça).
 *    const g = new Garage(renderer, truck, tier);  g.enter();  g.focus('buzina');  g.render(W, H, dt);  g.leave(cena);
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { S } from '../../../3d/model/mats';
import { type Mb, part } from '../../../3d/model/mb';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import type { Slot as KitSlot } from '../../../3d/vehicle/kit/spec';
import { compressor, gas, toolChest, tyre, workbench } from '../../garimpo/models/props';
import { beamU } from '../../garimpo/rp/sky';

const CZ = 2.1;
const HX = 13;
const HZ = 14;
const TOP = 6.6;
/** 'capa' = de frente, encostado na direita, atrás do mural */
export type Spot = KitSlot | 'dentro' | 'banco' | 'capa' | 'lado' | null;
const isIn = (s: Spot) => s === 'dentro' || s === 'banco';
/** por onde olhar cada peça: [rumo, altura do olhar, distância] */
const LOOK: Partial<Record<KitSlot, [number, number, number]>> = {
  roda: [1.15, 0.1, 3.6], pneu: [1.0, 0.12, 3.4], parachoque: [0.42, 0.1, 6], grade: [0.36, 0.1, 5.6], milha: [0.36, 0.04, 5], luzteto: [0.4, 0.3, 5.6], buzina: [0.55, 0.42, 5], antena: [0.6, 0.2, 6.4],
  defletor: [0.7, 0.3, 7], pala: [0.4, 0.12, 5], retrovisor: [0.62, 0.06, 4.2], escape: [1.9, 0.18, 6.6], tanque: [1.4, 0.12, 4.6], saia: [1.4, 0.12, 6], paralama: [1.75, 0.2, 5.4], clima: [0.7, 0.45, 5.6],
};

const FLOOR = {
  vertexShader: /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW;
void main() { vU = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uRef; uniform float uWet; varying vec4 vU; varying vec3 vW;
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float ln(float d, float w) { float a = fwidth(d) + 1e-4; return smoothstep(w + a, w - a, abs(d)); }
void main() {
  vec2 p = vW.xz; float n = ns(p * 0.7) * 0.5 + ns(p * 2.3) * 0.3 + ns(p * 9.0) * 0.2;
  vec3 c = mix(vec3(0.105, 0.112, 0.122), vec3(0.15, 0.158, 0.17), n);
  // juntas do piso e vaga pintada
  vec2 j = abs(fract(p / 4.0 + 0.5) - 0.5) * 4.0; c *= 1.0 - 0.4 * max(ln(j.x, 0.012), ln(j.y, 0.012));
  vec2 b = abs(p - vec2(0.0, 2.1)) - vec2(2.35, 5.1);
  float box = max(b.x, b.y); float paint = ln(box, 0.06) * (0.8 + 0.2 * n); c = mix(c, vec3(0.86, 0.5, 0.05), paint);
  // sombra de contato do caminhão
  vec2 q = max(abs(p - vec2(0.0, 2.1)) - vec2(0.85, 3.55), 0.0); float ao = exp(-dot(q, q) * 1.5); c *= 1.0 - 0.82 * ao;
  // luz das lâmpadas caindo no chão
  float d = length(p - vec2(0.0, 2.1)); c *= 1.5 * (0.35 + 0.65 * exp(-d * d * 0.012));
  // poça da lavagem: abre em volta do caminhão, com beirada irregular
  float pd = uWet * smoothstep(0.0, 0.16, uWet * 1.25 - length(max(abs(p - vec2(0.0, 2.1)) - vec2(1.0, 3.8), 0.0)) * 0.3 + (ns(p * 1.1) - 0.5) * 0.55);
  c *= 1.0 - 0.45 * pd;
  vec3 V = normalize(cameraPosition - vW); float fr = 0.1 + 0.75 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
  vec3 r = vec3(0.5, 0.52, 0.55) * 0.35;
  if (uRef > 0.5) {
    vec2 u = vU.xy / vU.w; u += (vec2(ns(p * 14.0), ns(p * 14.0 + 7.0)) - 0.5) * 0.004 * (1.0 - 0.8 * pd);
    float s = 0.0035; r = texture2D(tDiffuse, u).rgb * 0.36;
    r += (texture2D(tDiffuse, u + vec2(0.0, s)).rgb + texture2D(tDiffuse, u - vec2(0.0, s)).rgb) * 0.2;
    r += (texture2D(tDiffuse, u + vec2(s * 0.7, 0.0)).rgb + texture2D(tDiffuse, u - vec2(s * 0.7, 0.0)).rgb) * 0.12;
  }
  gl_FragColor = vec4(mix(c, r, clamp(fr * (0.75 + 0.35 * n) * (1.0 - 0.5 * paint) + pd * (0.2 + 0.25 * fr), 0.0, 0.94)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};

/** o que a lataria reflete aqui dentro: galpão escuro com fileiras de luz */
let studio: THREE.Texture | null = null;
function studioEnv(): THREE.Texture {
  if (studio) return studio;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 512);
  for (const [k, q] of [[0, '#4a515a'], [0.3, '#78818b'], [0.49, '#c2c8ce'], [0.52, '#6d7176'], [1, '#33363a']] as [number, string][]) g.addColorStop(k, q);
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 512);
  x.fillStyle = '#fff';
  x.shadowColor = '#fff';
  x.shadowBlur = 14;
  for (let i = 0; i < 4; i++) x.fillRect(i * 256 + 40, 92, 176, 20);
  for (let i = 0; i < 8; i++) x.fillRect(i * 128 + 20, 170, 88, 7);
  x.shadowBlur = 0;
  x.fillStyle = '#c98a1a';
  x.fillRect(0, 226, 1024, 6);
  studio = new THREE.CanvasTexture(c);
  studio.colorSpace = THREE.SRGBColorSpace;
  studio.mapping = THREE.EquirectangularReflectionMapping;
  return studio;
}
/** galpão */
function room(b: Mb): void {
  const WALL = 0xc9ced3;
  const DARK = 0x2b3036;
  b.edge = 0;
  for (const s of [1, -1]) {
    b.use(S.paintMatte, WALL).box(0.2, TOP, HZ * 2, s * HX, TOP / 2, CZ, 0);
    b.use(S.paintMatte, WALL).box(HX * 2, TOP, 0.2, 0, TOP / 2, CZ + s * HZ, 0);
    // barra escura e friso dourado
    b.use(S.paintMatte, DARK).box(0.08, 1.2, HZ * 2, s * (HX - 0.12), 0.6, CZ, 0).box(HX * 2, 1.2, 0.08, 0, 0.6, CZ + s * (HZ - 0.12), 0);
    b.use(S.paint, 0xe8a01c).box(0.09, 0.1, HZ * 2, s * (HX - 0.13), 1.25, CZ, 0).box(HX * 2, 0.1, 0.09, 0, 1.25, CZ + s * (HZ - 0.13), 0);
    // pilares
    for (const z of [-9, -3, 3, 9]) b.use(S.paintMatte, 0x9aa1a8).box(0.34, TOP, 0.34, s * (HX - 0.2), TOP / 2, CZ + z, 0.02);
    for (const x of [-9, 9]) b.use(S.paintMatte, 0x9aa1a8).box(0.34, TOP, 0.34, x, TOP / 2, CZ + s * (HZ - 0.2), 0.02);
  }
  // teto escuro, tesouras e fileiras de luz
  b.use(S.paintMatte, 0x3a4047).box(HX * 2, 0.15, HZ * 2, 0, TOP + 0.6, CZ, 0);
  for (const z of [-10, -5, 0, 5, 10]) b.use(S.paintMatte, 0x60686f).box(HX * 2, 0.24, 0.14, 0, TOP + 0.2, CZ + z, 0).box(HX * 2, 0.05, 0.26, 0, TOP + 0.06, CZ + z, 0);
  for (const x of [-6.4, -2.6, 2.6, 6.4])
    for (const z of [-7.5, -2.5, 2.5, 7.5]) {
      b.use(S.paintMatte, 0x22262a).box(0.34, 0.1, 3.9, x, TOP - 0.24, CZ + z, 0.02);
      b.use([0.4, 0, 0, 0], 0xf4f8ff, 1).box(0.24, 0.03, 3.8, x, TOP - 0.3, CZ + z, 0);
    }
  // portões de enrolar no fundo e na frente
  for (const s of [1, -1])
    for (const x of [-4.6, 4.6]) {
      b.use(S.paintMatte, 0x4b5259).box(5.6, 5, 0.12, x, 2.5, CZ + s * (HZ - 0.18), 0);
      for (let i = 0; i < 16; i++) b.use(S.steel, i % 2 ? 0xaab1b8 : 0x9ba2a9).box(5.2, 0.28, 0.06, x, 0.2 + i * 0.3, CZ + s * (HZ - 0.27), 0.012);
      b.use(S.paint, 0xe8a01c).box(5.2, 0.16, 0.09, x, 0.1, CZ + s * (HZ - 0.29), 0.01);
    }
  // mobília dos lados
  for (const s of [1, -1]) {
    b.at(s * (HX - 0.75), 0, 0, () => {
      workbench(b, -6, 0, 0, 3.4);
      toolChest(b, -3.4, 0, 0, 0, 0xc0281e);
      toolChest(b, -2.4, 0, 0, 0, 0xe8a01c);
      toolChest(b, 3.4, 0, 0, 0, 0x1c4fb0);
      compressor(b, 5.2, 0, 0);
      gas(b, 6.6, 0, 0, 0x2f7fb0);
      gas(b, 6.95, 0, 0, 0xc0392b);
      // estante de pneus em pé
      b.use(S.paintMatte, 0x2b3036);
      for (const x of [-0.9, 2.3]) b.box(0.08, 2.6, 0.7, x, 1.3, 0, 0);
      for (const y of [0.3, 1.4]) b.use(S.paintMatte, 0xe8a01c).box(3.2, 0.06, 0.08, 0.7, y, 0.26, 0).box(3.2, 0.06, 0.08, 0.7, y, -0.26, 0);
      for (const y of [0.33, 1.43]) for (let i = 0; i < 5; i++) b.at(-0.5 + i * 0.6, y + 0.44, 0, () => tyre(b, 0, -0.12, 0, 0.46), Math.PI / 2, Math.PI / 2);
    }, 0, -s * Math.PI / 2);
  }
}

const _f = new THREE.Vector3();
const _u = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Vector4();
const _c = new THREE.Vector4();
const _pl = new THREE.Plane();
const GLASS = { zenith: new THREE.Color(0x59616b), horizon: new THREE.Color(0x8a929a), sunColor: new THREE.Color(0xffffff) };
export class Garage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.08, 80);
  private floor: THREE.Mesh;
  /** espelho do piso: a mesma cena vista de baixo, em imagem menor (nulo no aparelho fraco) */
  private rt: THREE.WebGLRenderTarget | null = null;
  private under = new THREE.PerspectiveCamera();
  private sun = new THREE.DirectionalLight(0xfff6e8, 2.1);
  private yaw = 0.62;
  private pitch = 0.1;
  private dist = 13;
  private aim = new THREE.Vector3(0, 1.75, CZ);
  /** onde a câmera quer chegar */
  private to = { yaw: 0.62, pitch: 0.1, dist: 13, aim: new THREE.Vector3(0, 1.75, CZ) };
  private spot: Spot = null;
  private zoom = 1;
  private idle = 9;
  private time = 0;
  private n = 0;
  private env: THREE.Texture | null = null;
  private fresh = true;
  on = false;
  /** chão molhado 0..1 */
  wet = 0;
  /** ferramenta na mão: recebe o dedo em −1..1 (nulo = soltou) e diz se usou o toque */
  tool: ((x: number | null, y?: number) => boolean) | null = null;
  /** área livre da tela para o caminhão: [esquerda, topo, direita, baixo] em pontos */
  readonly free = [0, 0, 0, 0];
  /** outro salão desenhando no lugar deste (concessionária) */
  over: { render(W: number, H: number, dt: number): void; hall?: unknown } | null = null;

  constructor(
    private r: THREE.WebGLRenderer,
    private truck: Hauler,
    readonly tier: Tier,
  ) {
    const { scene } = this;
    scene.background = new THREE.Color(0x2a2f35);
    const sun = this.sun;
    sun.position.set(4.5, 9, 9);
    sun.target.position.set(0, 1, CZ);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(tier >= 2 ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 24 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.014;
    const back = new THREE.DirectionalLight(0xbcd4ff, 1.1);
    back.position.set(-6, 5, -6);
    scene.add(sun, sun.target, back, new THREE.HemisphereLight(0xeaf1fb, 0x6d675e, tier >= 2 ? 2.8 : 1.35));
    const g = part(room, 60, 0.05);
    scene.add(g);
    const geo = new THREE.PlaneGeometry(HX * 2, HZ * 2);
    const px = Math.round(([0, 384, 640, 1024] as const)[tier]);
    if (px) this.rt = new THREE.WebGLRenderTarget(px, px >> 1, { type: THREE.HalfFloatType, samples: tier >= 2 ? 4 : 0 });
    this.floor = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: this.rt?.texture ?? null }, textureMatrix: { value: new THREE.Matrix4() }, uRef: { value: px ? 1 : 0 }, uWet: { value: 0 } }, vertexShader: FLOOR.vertexShader, fragmentShader: FLOOR.fragmentShader }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, 0, CZ);
    scene.add(this.floor);
  }
  get renderer(): THREE.WebGLRenderer {
    return this.r;
  }
  /** traz o caminhão para dentro */
  enter(): void {
    const t = this.truck;
    this.on = true;
    this.scene.add(t.root);
    for (const o of [t.root, t.body, t.cab]) {
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
    }
    for (const w of t.wheels) w.o.rotation.set(0, 0, 0);
    this.rest();
    t.cockpit.show(false);
    t.kit().night(0.14);
    const m = t.paint.mat as THREE.MeshStandardMaterial;
    if (m.envMap) {
      this.env = m.envMap;
      m.envMap = studioEnv();
    }
    this.r.shadowMap.autoUpdate = false;
    this.dirty();
  }
  /** rodas na altura certa e um pouco viradas */
  private rest(): void {
    const { def, wheels } = this.truck.kit();
    wheels.forEach((w, i) => {
      w.o.position.set((w.o.userData.s as number) * (w.steer ? def.xf : def.xr), def.r, [def.front, ...def.rear][i >> 1]);
      w.o.rotation.set(0, w.steer ? 0.3 : 0, 0);
    });
  }
  /** mudou peça: refaz a sombra */
  dirty(): void {
    this.fresh = true;
    this.truck.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
    });
    this.rest();
    if (!isIn(this.spot)) this.truck.cockpit.show(false);
  }
  leave(to: THREE.Object3D): void {
    if (!this.on) return;
    this.on = false;
    const t = this.truck;
    t.cockpit.show(false);
    t.kit().night(0);
    if (this.env) (t.paint.mat as THREE.MeshStandardMaterial).envMap = this.env;
    this.env = null;
    this.r.shadowMap.autoUpdate = true;
    to.add(t.root);
  }
  /** câmera vai até a peça; null = o caminhão inteiro */
  focus(s: Spot, far = 1): void {
    const was = this.spot;
    this.spot = s;
    this.zoom = 1;
    this.idle = 0;
    const t = this.to;
    if (isIn(s)) {
      if (s !== was) {
        this.truck.cockpit.show(true, 0xffa53a);
        // olhando para os bancos, as mãos do motorista atrapalham
        this.hands(s === 'dentro');
        this.yaw = this.pitch = 0;
      }
      t.yaw = 0;
      t.pitch = 0;
      return;
    }
    if (isIn(was)) {
      this.hands(true);
      this.truck.cockpit.show(false);
      this.yaw = 0.62;
      this.dist = 13;
    }
    if (s === 'capa') {
      t.yaw = this.yaw = -0.62;
      t.pitch = 0.05;
      t.dist = this.dist = 9.5;
      t.aim.set(0, 2.1, 4.4);
      return this.aim.copy(t.aim) && undefined;
    }
    if (s === 'lado') {
      t.yaw = 1.36;
      t.pitch = 0.07;
      t.dist = 10.6;
      t.aim.set(0, 1.85, CZ + 0.95);
      return;
    }
    if (!s) {
      t.yaw = 0.62;
      t.pitch = 0.1;
      t.dist = 13 * far;
      t.aim.set(0, 1.75, CZ);
      return;
    }
    const [y, p, d] = LOOK[s] ?? [0.6, 0.15, 6];
    t.yaw = y;
    t.pitch = p;
    t.dist = d;
    t.aim.copy(this.truck.kit().where(s));
    if (s === 'roda' || s === 'pneu') t.aim.x += 0.1;
    if (s === 'defletor' || s === 'clima' || s === 'antena') t.aim.y += 0.3;
  }
  private hands(on: boolean): void {
    const a = (this.truck.cockpit as unknown as { arms?: { group: THREE.Object3D } }).arms;
    if (a) a.group.visible = on;
  }
  /** chega perto de um ponto, olhando um pouco de cima */
  near(p: THREE.Vector3, dist: number): void {
    this.idle = 0;
    this.zoom = 1;
    const t = this.to;
    t.yaw = 1.16;
    t.pitch = 0.4;
    t.dist = dist * 2.3;
    t.aim.copy(p).add(_f.set(0, 0.02, 0));
  }
  /** dá a volta no caminhão */
  turn(a: number): void {
    this.idle = 0;
    this.to.yaw += a;
  }
  drag(dx: number, dy: number): void {
    this.idle = 0;
    this.to.yaw -= dx * (isIn(this.spot) ? -0.005 : 0.008);
    const [a, b] = isIn(this.spot) ? [-0.7, 0.5] : [0.01, 0.62];
    this.to.pitch = Math.max(a, Math.min(b, this.to.pitch + dy * 0.004));
  }
  pinch(k: number): void {
    this.zoom = Math.max(0.6, Math.min(1.25, this.zoom * k));
    this.idle = 0;
  }
  render(W: number, H: number, dt: number): void {
    if (this.over) return this.over.render(W, H, dt);
    const { camera: cam, to, truck } = this;
    this.time += dt;
    this.idle += dt;
    this.n++;
    // parado: passeia devagar em volta
    if (this.idle > 5 && !this.tool && !isIn(this.spot) && this.spot !== 'capa' && this.spot !== 'lado') to.yaw += dt * 0.05 * Math.sin(this.time * 0.14);
    const k = 1 - Math.exp(-dt * 5);
    this.yaw += (to.yaw - this.yaw) * k;
    this.pitch += (to.pitch - this.pitch) * k;
    this.dist += (to.dist * this.zoom - this.dist) * k;
    this.aim.lerp(to.aim, k);
    beamU.uK.value = 0;
    truck.glass.update(dt, 0, 0, { ...GLASS, dir: this.sun.position });
    const [l, t, r, b] = this.free;
    const w = Math.max(80, W - l - r);
    const h = Math.max(80, H - t - b);
    cam.aspect = W / H;
    if (isIn(this.spot)) {
      cam.fov = W > H ? 66 : 82;
      cam.near = 0.06;
      truck.root.updateWorldMatrix(true, true);
      if (this.spot === 'dentro') truck.cockpit.camera(cam, this.yaw, this.pitch);
      else {
        const seat = truck.cockpit.root.parent!;
        cam.position.copy(seat.localToWorld(_f.set(0.34, 2.62, 5.08)));
        cam.up.set(0, 1, 0);
        cam.lookAt(seat.localToWorld(_f.set(-0.5 + Math.sin(this.yaw) * 1.6, 1.95 - this.pitch * 1.4, 4.42)));
      }
      cam.setViewOffset(W, H, 0, b * 0.36, W, H);
    } else {
      // abertura para o caminhão caber na área livre, na largura e na altura
      const base = 2 * Math.tan((16 * Math.PI) / 180);
      const v = base * Math.max(H / h, (H / w) * 1.75) * 0.88;
      cam.fov = (2 * Math.atan(Math.min(1.6, v * 0.5)) * 180) / Math.PI;
      cam.near = 0.2;
      const cp = Math.cos(this.pitch);
      cam.position.set(this.aim.x + Math.sin(this.yaw) * cp * this.dist, Math.max(0.35, this.aim.y + Math.sin(this.pitch) * this.dist), this.aim.z + Math.cos(this.yaw) * cp * this.dist);
      cam.position.x = Math.max(-HX + 1, Math.min(HX - 1, cam.position.x));
      cam.position.z = Math.max(CZ - HZ + 0.8, Math.min(CZ + HZ - 0.8, cam.position.z));
      cam.lookAt(this.aim);
      cam.setViewOffset(W, H, (r - l) / 2, (b - t) / 2, W, H);
    }
    cam.updateProjectionMatrix();
    if (this.fresh) {
      this.fresh = false;
      this.r.shadowMap.needsUpdate = true;
    }
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.02;
    const fl = (this.floor.material as THREE.ShaderMaterial).uniforms;
    fl.uWet.value += (this.wet - fl.uWet.value) * Math.min(1, dt * 1.5);
    this.r.setRenderTarget(null);
    this.mirror();
    this.r.render(this.scene, cam);
  }
  /** o que aparece no piso; o interior não gasta aqui, e aparelho médio atualiza quadro sim, quadro não */
  private mirror(): void {
    const { rt, camera: c, under: u, truck, floor } = this;
    if (!rt || (this.tier < 2 && this.n % 2 && this.n > 2)) return;
    c.updateMatrixWorld();
    // câmera espelhada no plano y = 0, com o plano de perto encostado no chão
    u.matrixAutoUpdate = u.matrixWorldAutoUpdate = false;
    u.position.setFromMatrixPosition(c.matrixWorld);
    u.position.y *= -1;
    u.matrixWorld.setPosition(u.position);
    _f.set(0, 0, -1).transformDirection(c.matrixWorld);
    _u.set(0, 1, 0).transformDirection(c.matrixWorld);
    _f.y *= -1;
    _u.y *= -1;
    u.up.copy(_u);
    u.lookAt(_f.add(u.position));
    u.updateMatrix();
    u.matrixWorld.copy(u.matrix);
    u.matrixWorldInverse.copy(u.matrixWorld).invert();
    u.projectionMatrix.copy(c.projectionMatrix);
    _m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(u.projectionMatrix).multiply(u.matrixWorldInverse).multiply(floor.matrixWorld);
    (floor.material as THREE.ShaderMaterial).uniforms.textureMatrix.value.copy(_m);
    _pl.setComponents(0, 1, 0, -0.004).applyMatrix4(u.matrixWorldInverse);
    const e = u.projectionMatrix.elements;
    _q.set((Math.sign(_pl.normal.x) + e[8]) / e[0], (Math.sign(_pl.normal.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _c.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant).multiplyScalar(2 / (_pl.normal.x * _q.x + _pl.normal.y * _q.y + _pl.normal.z * _q.z + _pl.constant * _q.w));
    e[2] = _c.x;
    e[6] = _c.y;
    e[10] = _c.z + 1;
    e[14] = _c.w;
    u.projectionMatrixInverse.copy(u.projectionMatrix).invert();
    const off = [floor, ...truck.inside, truck.glass.mesh];
    const was = off.map((o) => o.visible);
    for (const o of off) o.visible = false;
    this.r.setRenderTarget(rt);
    this.r.clear();
    this.r.render(this.scene, u);
    this.r.setRenderTarget(null);
    off.forEach((o, i) => (o.visible = was[i]));
  }
  dispose(): void {
    this.scene.remove(this.truck.root);
    this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.rt?.dispose();
    this.sun.shadow.map?.dispose();
  }
}
