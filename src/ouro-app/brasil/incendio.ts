/* ============================================================
 *  INCÊNDIO NO MATO — a cena que se conta depois da viagem. Longe, numa encosta perto do rio, uma frente de fogo com
 *  a coluna de fumaça deitada pelo vento, vista de quilômetros. O helicóptero dos bombeiros desce ao lado da ponte,
 *  enche o balde, sobe pesado, solta a água na chama e volta. Na beira da pista, dois caminhões, mangueira e a linha
 *  de homens batendo o fogo do capim. A volta do helicóptero anda um pouco mais depressa ou mais devagar conforme quem
 *  dirige se aproxima: quem chega na ponte encontra o balde entrando na água.
 *  É só para olhar: não custa, não pune, e ninguém é culpado.
 *  Existe ainda o fogo de capim sozinho, pequeno, no acostamento, com a fumaça atravessando a pista.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { cloudNoise2D } from '../../3d/gfx/noise';
import { S, solidMat, type Surf } from '../../3d/model/mats';
import { geom, type Mb, type P3 } from '../../3d/model/mb';
import { Lamps } from '../../3d/road/lamps';
import type { Bridge } from '../../3d/road/road';
import type { RoadWorld } from '../../3d/road/world';
import type { Jogo } from '../../games/ouro/trajeto';
import type { Emitter } from '../../3d/gfx/particles';
import { sorteio } from './cenario';
import type { Estrada } from './estrada';
import { Chamas, type Lingua, Rolos } from './fumaca';
import { CABO, Helicoptero } from './helicoptero';

const O = [0, 0, 0, 0, 0];
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _um = new THREE.Vector3(1, 1, 1);
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** som: quem toca escuta `ouro:vida` (paisagem.ts) */
export type Som = (nome: 'rotor' | 'agua' | 'fogo', k: number, x: number, y: number, z: number) => void;
export interface Eu {
  s: number;
  lat: number;
  v: number;
}
interface Chave {
  t: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
}
/** onde a cena acontece */
export interface Lugar {
  br: Bridge;
  /** lado do rio em que o helicóptero desce (e dos caminhões) */
  sg: 1 | -1;
  /** foco: ponto do mundo (coordenada que não anda) e chão dali */
  x: number;
  y: number;
  z: number;
  d: number;
  nota: number;
}
/** procura, em volta de uma ponte, a encosta de onde o fogo se vê melhor */
export function acha(road: Estrada, land: RoadWorld, br: Bridge): Lugar | null {
  const m = (br.s0 + br.s1) / 2;
  let melhor: Lugar | null = null;
  road.sample(m, O);
  const [x0, y0, z0, h] = O;
  const olhos = [m - 700, m - 380, m - 150, m + 10].map((s) => (road.sample(Math.max(60, s), O), [O[0], O[1] + 2.6, O[2]]));
  for (const sg of [1, -1] as const)
    for (const ang of [0.42, 0.6, 0.8, 1])
      for (const d of [640, 780, 940, 1120]) {
        const a = h + sg * ang;
        const x = x0 + Math.sin(a) * d;
        const z = z0 + Math.cos(a) * d;
        const [y, longe] = land.far.height(x, z, m);
        if (longe < 330) continue;
        // de quantos lugares da pista se vê o pé do fogo
        let ve = 0;
        for (const [ex, ey, ez] of olhos) {
          let ok = 1;
          for (let k = 2; k < 10; k++) {
            const f = k / 10;
            const t = land.far.height(ex + (x - ex) * f, ez + (z - ez) * f, m)[0];
            ok = Math.min(ok, 1 - Math.max(0, Math.min(1, (t + 5 - (ey + (y + 16 - ey) * f)) / 14)));
          }
          ve += ok;
        }
        const nota = ve + Math.min(1.2, Math.max(-0.4, (y - y0) / 40)) - Math.abs(ang - 0.55) * 1.4 - d / 1500;
        if (!melhor || nota > melhor.nota) melhor = { br, sg, x: x + road.ox, y, z: z + road.oz, d, nota };
      }
  return melhor;
}

/* ------------------------------ peças ------------------------------ */
const VERM: Surf = [0.32, 0, 0.05, 0.12];
/** caminhão de bombeiro tanque, 7,4 m, frente em +z */
export function viatura(b: Mb): void {
  const lat = (z: number, w: number, y0: number, y1: number): P3[] => [[-w, y0, z], [w, y0, z], [w, y1 - 0.12, z], [w - 0.12, y1, z], [-w + 0.12, y1, z], [-w, y1 - 0.12, z]];
  b.use(S.iron, 0x2b2e31).box(0.95, 0.3, 7, 0, 0.78, 0, 0.03);
  // cabine avançada
  b.use(VERM, 0xb0211a).loft([lat(1.75, 1.18, 0.7, 2.72), lat(3, 1.18, 0.62, 2.74), lat(3.42, 1.14, 0.62, 2.3), lat(3.55, 1.1, 0.64, 1.62)], 28);
  b.use([0.08, 0.7, 0, 0], 0x1d2a31).box(2.06, 0.84, 0.05, 0, 2.06, 3.47, 0.03, -0.26);
  b.both(() => {
    b.use([0.08, 0.7, 0, 0], 0x1d2a31).box(0.03, 0.62, 0.86, 1.18, 2.12, 2.52, 0.03);
    b.use(S.iron, 0x1f2225).box(0.13, 0.4, 0.16, 1.36, 2.1, 3.25, 0.03);
    b.light(0xf3efdc, 0.25).box(0.36, 0.2, 0.05, 0.78, 1, 3.55, 0.03);
  });
  b.use([0.5, 0.2, 0.05, 0.1], 0xd8d6cd).box(2.34, 0.34, 0.24, 0, 0.7, 3.56, 0.05);
  b.use(S.iron, 0x24272a).box(1.3, 0.34, 0.04, 0, 1.32, 3.57, 0.02);
  // corpo com portas de enrolar, faixa refletiva e bomba no meio
  b.use(VERM, 0xa81f18).box(2.42, 1.9, 4.9, 0, 1.92, -0.95, 0.06);
  b.use([0.45, 0.1, 0.05, 0.1], 0xe5e1d6).box(2.45, 0.2, 4.92, 0, 1.24, -0.95, 0.02);
  b.both(() => {
    for (const z of [0.75, -0.75, -2.35]) {
      b.use([0.4, 0.75, 0.05, 0.05], 0xa9adae).box(0.03, 1.12, 1.32, 1.22, 2.02, z, 0.02);
      b.fine(() => { for (let i = 0; i < 6; i++) b.use(S.iron, 0x7b7f81).box(0.02, 0.015, 1.3, 1.24, 1.6 + i * 0.18, z, 0); });
    }
    for (const z of [2.55, -1.75]) {
      b.use(S.rubber, 0x202224).cyl(0.52, 0.32, 'x', 1.03, 0.52, z, b.lo ? 12 : 20, 0.05);
      b.use(S.steel, 0x9ea2a2).cyl(0.27, 0.34, 'x', 1.04, 0.52, z, 10, 0.02);
      b.use(S.iron, 0x1c1e20).box(0.3, 0.1, 1.24, 1.08, 1.1, z, 0.03);
    }
  });
  // teto: escada, canhão d'água e giroflex
  b.use([0.4, 0.7, 0.05, 0.05], 0xb4b8b9);
  for (const x of [0.35, 0.85]) b.bar([x, 3, 1], [x, 3, -3.2], 0.035, 5);
  for (let i = 0; i < 9; i++) b.bar([0.35, 3, 0.8 - i * 0.48], [0.85, 3, 0.8 - i * 0.48], 0.022, 4);
  b.use(S.iron, 0x3b3f42).cyl(0.13, 0.3, 'y', -0.55, 3.02, 0.6, 8, 0.02).use(VERM, 0xb0211a).bar([-0.55, 3.2, 0.5], [-0.55, 3.45, 1.35], 0.06, 7);
  b.use(S.plastic, 0x24272a).box(1.7, 0.08, 0.34, 0, 2.78, 2.45, 0.02);
  b.light(0xd22a20, 0.9).box(0.7, 0.14, 0.28, 0.42, 2.88, 2.45, 0.05).box(0.7, 0.14, 0.28, -0.42, 2.88, 2.45, 0.05);
}
const PANO: Surf = [0.92, 0, 0, 0.05];
/** da cintura para baixo: calça grossa e bota, um pé à frente */
function pernas(b: Mb): void {
  for (const s of [1, -1]) {
    b.use(PANO, 0x4a4334).tube([[s * 0.1, 0.96, 0], [s * 0.13, 0.52, s * 0.12 + 0.04], [s * 0.15, 0.14, s * 0.24]], 0.085, 6, 2);
    b.use(S.leather, 0x1d1b19).box(0.11, 0.12, 0.28, s * 0.15, 0.06, s * 0.24 + 0.05, 0.03);
  }
}
/** da cintura para cima, com o abafador nas mãos; o eixo da batida é a cintura (y 0) */
function tronco(b: Mb): void {
  const anel = (y: number, w: number, d: number): P3[] => Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * 6.283) * w, y, -Math.sin((i / 8) * 6.283) * d]);
  b.use(PANO, 0xbd8b2b).loft([anel(-0.06, 0.16, 0.11), anel(0.2, 0.17, 0.12), anel(0.44, 0.2, 0.12), anel(0.54, 0.1, 0.08)], 60);
  b.use([0.35, 0.1, 0, 0], 0xd9dccb).loft([anel(0.22, 0.176, 0.126), anel(0.28, 0.184, 0.128)], 60, false);
  b.use(PANO, 0xbd8b2b).tube([[0.2, 0.46, 0], [0.24, 0.26, 0.22], [0.06, 0.22, 0.46]], 0.055, 6, 2).tube([[-0.2, 0.46, 0], [-0.27, 0.22, 0.12], [-0.05, 0.1, 0.32]], 0.055, 6, 2);
  b.use([0.65, 0, 0, 0], 0x6d4630).ball(0.1, 0, 0.67, 0.02, 7, 0.88, 1.15, 0.98);
  b.use([0.35, 0, 0, 0], 0xb3261c).ball(0.13, 0, 0.73, 0, 8, 0.95, 0.85, 1.08).lathe([[0.18, 0], [0.12, 0.03]], 'y', 0, 0.7, 0, 9);
  // cabo e a borracha que bate
  b.use(S.wood, 0x7b5a38).bar([-0.06, 0.02, 0.18], [0.08, 0.42, 1.75], 0.02, 5);
  b.use(S.rubber, 0x1a1a1b).box(0.5, 0.04, 0.6, 0.09, 0.47, 2, 0.02, -0.25);
}
/** chão queimado com brasa na beirada: grade presa no terreno */
class Queimado {
  readonly mesh: THREE.Mesh;
  private pos: number[] = [];
  private bor: number[] = [];
  private idx: number[] = [];
  readonly uT = { value: 0 };
  readonly uK = { value: 1 };
  private uNev = { value: new THREE.Color() };
  private uLuz = { value: new THREE.Color() };
  private uD = { value: 0.002 };
  constructor(private pai: THREE.Object3D) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { uTex: { value: cloudNoise2D(128) }, uT: this.uT, uK: this.uK, uNev: this.uNev, uD: this.uD, uLuz: this.uLuz }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      vertexShader: 'attribute vec2 aB; varying vec2 vB; varying vec2 vW; varying float vZ; void main(){ vB = aB; vW = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform sampler2D uTex; uniform float uT; uniform float uK; uniform float uD; uniform vec3 uNev; uniform vec3 uLuz; varying vec2 vB; varying vec2 vW; varying float vZ;
void main(){
  vec4 n = texture2D(uTex, vW * 0.021 * vB.y); vec4 f = texture2D(uTex, vW * 0.13 * vB.y);
  float q = vB.x + (n.r - 0.5) * 0.9 + (f.b - 0.5) * 0.35; float a = smoothstep(0.32, 0.5, q);
  if (a < 0.01) discard;
  vec3 col = mix(vec3(0.03, 0.027, 0.025), vec3(0.2, 0.19, 0.18), smoothstep(0.55, 0.85, f.r) * 0.6) * uLuz;
  float br = smoothstep(0.3, 0.42, q) * (1.0 - smoothstep(0.42, 0.62, q)) * smoothstep(0.45, 0.7, f.b + 0.12 * sin(uT * 2.0 + vW.x));
  col += vec3(2.4, 0.5, 0.06) * br * uK;
  float g = vZ * uD; col = mix(col, uNev, 1.0 - exp(-g * g));
  gl_FragColor = vec4(col, a * 0.94);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  grade(nu: number, nv: number, f: (u: number, v: number) => P3, escala: number): void {
    const b = this.pos.length / 3;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = i / nu;
        const v = j / nv;
        this.pos.push(...f(u, v));
        this.bor.push(Math.min(1, Math.min(u, 1 - u) * 4.2, Math.min(v, 1 - v) * 4.2), escala);
        if (i < nu && j < nv) {
          const a = b + i * (nv + 1) + j;
          this.idx.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1, a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2);
        }
      }
  }
  pronto(): void {
    const g = this.mesh.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(this.bor, 2));
    g.setIndex(this.idx);
    this.pai.add(this.mesh);
  }
  quadro(t: number, k: number, land: RoadWorld): void {
    const L = land.env.sky.light;
    this.uT.value = t % 1000;
    this.uK.value = k;
    this.uNev.value.copy(L.fogColor);
    this.uD.value = L.fogDensity;
    this.uLuz.value.copy(L.sunColor).multiplyScalar(L.sunIntensity * 0.3 * Math.max(0, L.dir.y)).add(_cor.copy(L.skyColor).multiplyScalar(L.hemiIntensity * 0.3));
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
const _cor = new THREE.Color();

/* ------------------------------ a cena ------------------------------ */
/** quando o balde toca a água, na volta do helicóptero (s) */
const TOCA = 12;
export class Incendio {
  readonly grp = new THREE.Group();
  /** de onde se mede tudo: o meio da ponte, em coordenada que não anda */
  private ax: number;
  private az: number;
  readonly s: number;
  private rolos: Rolos;
  private chamas: Chamas;
  private chao: Queimado;
  private heli: Helicoptero | null = null;
  private lamps: Lamps;
  private equipe = new THREE.Group();
  private homens: [THREE.InstancedMesh, THREE.InstancedMesh] | null = null;
  private posto: { p: THREE.Vector3; yaw: number; f: number }[] = [];
  private viaturas: THREE.Object3D[] = [];
  /** ponta da mangueira e para onde ela joga */
  private bico: [THREE.Vector3, THREE.Vector3] | null = null;
  private anel: THREE.Mesh | null = null;
  private uAnel = { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color() } };
  /** frente de fogo ao longe: língua, força e quanto a água derrubou */
  private frente: { l: Lingua; h: number; mol: number }[] = [];
  private perto: { l: Lingua; h: number; mol: number }[] = [];
  private claroes: Lingua[] = [];
  private foco = new THREE.Vector3();
  private agua = 0;
  private bate = new THREE.Vector3();
  private rota: Chave[] = [];
  private volta = 1;
  /** onde o helicóptero está na volta dele (s) */
  fase = 0;
  /** 1 aceso … 0 apagado pela chuva */
  forca = 1;
  private apaga = false;
  private brasas: Emitter[] = [];
  private cinza: Emitter | null = null;
  private solto = [0, 0, 0, 0, 0, 0];
  private somT = 0;
  constructor(cena: THREE.Object3D, private land: RoadWorld, private road: Estrada, private tier: Tier, private jogo: Jogo, readonly tipo: 'grande' | 'capim', readonly onde: Lugar | { s: number; sg: 1 | -1 }, private som: Som) {
    const grande = tipo === 'grande' ? (onde as Lugar) : null;
    this.s = grande ? (grande.br.s0 + grande.br.s1) / 2 : (onde as { s: number }).s;
    road.sample(this.s, O);
    this.ax = O[0] + road.ox;
    this.az = O[2] + road.oz;
    cena.add(this.grp);
    this.shift();
    this.rolos = new Rolos(this.grp, tier);
    this.chamas = new Chamas(this.grp, 48);
    this.chao = new Queimado(this.grp);
    this.lamps = new Lamps(this.grp, 12);
    this.grp.add(this.equipe);
    const R = sorteio(Math.floor(this.s) + 11);
    for (let i = 0; i < 4; i++) R();
    // vento: atravessa a vista de quem chega e traz um pouco para a pista
    const h = O[3];
    const sg = onde.sg;
    this.rolos.vento.set(Math.cos(h) * -sg * 5.2 + Math.sin(h) * 1.4, 0, -Math.sin(h) * -sg * 5.2 + Math.cos(h) * 1.4);
    if (grande) this.longe(grande, R);
    this.beira(sg, grande ? grande.br.s0 : this.s + 45, !!grande, R);
    this.chao.pronto();
    this.chamas.l.push(...this.frente.map((q) => q.l), ...this.perto.map((q) => q.l), ...this.claroes);
    if (grande) this.aquece();
  }
  /** ponto da beira no desenho desta cena */
  private em(s: number, lat: number, dy = 0): THREE.Vector3 {
    const { road } = this;
    road.sample(s, O);
    return new THREE.Vector3(O[0] + Math.cos(O[3]) * lat + road.ox - this.ax, road.terrain(s, lat, O[1]) + dy, O[2] - Math.sin(O[3]) * lat + road.oz - this.az);
  }
  private longe(q: Lugar, R: () => number): void {
    const { road, land } = this;
    const F = this.foco.set(q.x - this.ax, q.y, q.z - this.az);
    const m = this.s;
    const y = (x: number, z: number) => land.far.height(x + this.ax - road.ox, z + this.az - road.oz, m)[0];
    // frente em arco, de través para quem olha da ponte
    const u = new THREE.Vector3(F.x, 0, F.z).normalize();
    const t = new THREE.Vector3(u.z, 0, -u.x);
    const n = [12, 16, 20, 24][this.tier];
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n - 0.5;
      const x = F.x + t.x * a * 150 - u.x * (26 - a * a * 130) + (R() - 0.5) * 12;
      const z = F.z + t.z * a * 150 - u.z * (26 - a * a * 130) + (R() - 0.5) * 12;
      const alto = (9 + R() * 11) * (1 - Math.abs(a) * 0.7);
      this.frente.push({ l: { x, y: y(x, z) - 1, z, w: 13 + R() * 9, h: alto, k: 1 }, h: alto, mol: 0 });
    }
    for (const a of [-0.3, 0, 0.3]) this.claroes.push({ x: F.x + t.x * a * 150 - u.x * 14, y: F.y + 12, z: F.z + t.z * a * 150 - u.z * 14, w: 130, h: 80, k: 0.5, clarao: true });
    this.chao.grade(12, 8, (a, b) => {
      const x = F.x + t.x * (a - 0.5) * 190 + u.x * (b * 130 - 34);
      const z = F.z + t.z * (a - 0.5) * 190 + u.z * (b * 130 - 34);
      return [x, y(x, z) + 1.2, z];
    }, 0.16);
    // helicóptero: desce de lado para a ponte
    const lat = q.sg * 80;
    const D = this.em(m + road.riverBend(q.br, lat), lat);
    this.agua = road.yAt(m) - (q.br.agua ?? 6.4);
    D.y = this.agua;
    this.bate.copy(D);
    const L = Math.hypot(F.x - D.x, F.z - D.z);
    const w = new THREE.Vector3((F.x - D.x) / L, 0, (F.z - D.z) / L);
    const l = new THREE.Vector3(w.z, 0, -w.x);
    const P = (b: THREE.Vector3, a: number, c: number, up: number) => new THREE.Vector3(b.x + w.x * a + l.x * c, b.y + up, b.z + w.z * a + l.z * c);
    const V = (a: number, c: number, up: number) => new THREE.Vector3(w.x * a + l.x * c, up, w.z * a + l.z * c);
    const G = CABO + 1.7;
    let morro = -1e9;
    for (let i = 1; i < 8; i++) morro = Math.max(morro, y(D.x + ((F.x - D.x) * i) / 8, D.z + ((F.z - D.z) * i) / 8));
    const meio = Math.max((D.y + F.y) / 2 + 45, morro + 48);
    const vai = Math.max(17, L / 31);
    const k: Chave[] = [
      { t: 0, p: P(D, 175, 30, 62), v: V(-24, -4, -4) },
      { t: 8.5, p: P(D, 14, 1, G + 8), v: V(-6, 0, -3.4) },
      { t: TOCA, p: P(D, 0, 0, G - 0.6), v: V(0, 0, -0.8) },
      { t: TOCA + 6, p: P(D, 1, 0, G - 1.5), v: V(0.2, 0, 0.2) },
      { t: TOCA + 11, p: P(D, 9, 0, G + 9), v: V(4.5, 0, 2.6) },
      { t: TOCA + 11 + vai * 0.5, p: P(D, L * 0.42, 14, meio - D.y), v: V(31, 2, 1) },
      { t: TOCA + 11 + vai, p: P(F, -40, -62, 47), v: V(9, 14, -1) },
      { t: TOCA + 17 + vai, p: P(F, -16, 48, 44), v: V(2, 16, 0) },
      { t: TOCA + 27 + vai, p: P(F, -70, 150, 88), v: V(-22, 6, 3) },
      { t: TOCA + 27 + vai * 1.85, p: P(D, 175, 30, 62), v: V(-24, -4, -4) },
    ];
    this.rota = k;
    this.volta = k[k.length - 1].t;
    this.solta0 = k[6].t + 1.2;
    this.solta1 = k[7].t - 0.4;
    this.fase = this.volta * 0.62;
    this.heli = new Helicoptero(this.grp, this.tier);
    // disco de vento na água
    const g = new THREE.CircleGeometry(15, 28);
    g.rotateX(-Math.PI / 2);
    this.anel = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uAnel, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz / 15.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; uniform float uK; uniform vec3 uC; varying vec2 vP;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float r = length(vP); float a = atan(vP.y, vP.x);
  // rugas que correm para fora, quebradas pelo ruído, e a coroa de espuma onde o vento dobra
  float o = sin(r * 46.0 - uT * 13.0 + n(vP * 5.0) * 5.0) * 0.5 + 0.5;
  float q = n(vec2(a * 9.0, r * 12.0 - uT * 5.0));
  float e = smoothstep(0.1, 0.4, r) * (1.0 - smoothstep(0.55, 1.0, r));
  float al = (o * o * 0.5 * e + smoothstep(0.35, 0.95, q) * smoothstep(0.28, 0.5, r) * (1.0 - smoothstep(0.5, 0.86, r)) * 0.75) * uK;
  gl_FragColor = vec4(uC, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    this.anel.position.set(D.x, this.agua + 0.06, D.z);
    this.anel.renderOrder = 2;
    this.anel.visible = false;
    this.grp.add(this.anel);
  }
  private solta0 = 0;
  private solta1 = 0;
  /** fogo de capim junto da pista, com quem apaga */
  private beira(sg: 1 | -1, fim: number, equipe: boolean, R: () => number): void {
    const s0 = fim - 158;
    const s1 = fim - 74;
    const lat = (f: number) => sg * ((equipe ? 25 : 13.5) + Math.sin(f * 7.3) * 2.2 + f * 5);
    const n = equipe ? 14 : 18;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const p = this.em(s0 + (s1 - s0) * f + (R() - 0.5) * 3, lat(f) + (R() - 0.5) * 1.6, -0.12);
      const h = 1.2 + R() * 1.5;
      this.perto.push({ l: { x: p.x, y: p.y, z: p.z, w: 3.4 + R() * 2.4, h, k: 1 }, h, mol: 0 });
    }
    const c = this.em((s0 + s1) / 2, lat(0.5), 1);
    this.claroes.push({ x: c.x, y: c.y, z: c.z, w: 46, h: 13, k: 0.3, clarao: true });
    this.chao.grade(20, 7, (u, v) => {
      const s = s0 - 6 + (s1 - s0 + 12) * u;
      const f = Math.max(0, Math.min(1, u));
      const p = this.em(s, lat(f) + sg * (v * 26 - 1.5), 0.09);
      return [p.x, p.y, p.z];
    }, 1);
    const fx = this.jogo.fx;
    if (fx) {
      const e = fx.emitter('ember', { rate: 5, radius: 9, size: 1.3, speed: 1.6 });
      e.pos.copy(c);
      this.brasas.push(e);
      this.cinza = fx.emitter('snowpuff', { rate: 0, size: 0.16, radius: 5, color: 0x6b6762, speed: 0.4, life: 1.6 });
    }
    if (!equipe) return;
    // dois caminhões no acostamento, mangueira pelo capim e quem segura o bico
    const ry = sg < 0 ? 0 : Math.PI;
    const lod = this.tier >= 2 ? 0 : 1;
    const onde = [fim - 104, fim - 91].map((s, i) => {
      this.road.sample(s, O);
      const yaw = O[3] + ry + (i ? 0.05 : -0.03);
      const p = this.em(s, sg * 9.1);
      p.y = Math.max(p.y, this.em(s, sg * 8.1).y, this.em(s, sg * 10.1).y) + 0.02;
      const o = new THREE.Object3D();
      o.position.copy(p);
      o.rotation.y = yaw;
      this.viaturas.push(o);
      return { p, yaw };
    });
    // a mangueira serpenteia do primeiro caminhão até o bico
    const pts = Array.from({ length: 10 }, (_, i): P3 => {
      const f = i / 9;
      const p = this.em(fim - 101 + f * 3 + Math.sin(f * 9) * 1.3, sg * (10.3 + f * 5.2), 0.09 + (i === 9 ? 1.1 : 0));
      return [p.x, p.y, p.z];
    });
    const frota = new THREE.Mesh(geom((b) => {
      for (const { p, yaw } of onde) b.at(p.x, p.y, p.z, () => viatura(b), 0, yaw, 0);
      b.use([0.85, 0, 0.1, 0.2], 0xc9b98e).tube(pts, 0.055, 6, 3);
    }, lod), solidMat());
    frota.castShadow = this.tier >= 2;
    this.equipe.add(frota);
    const ns = 7;
    const mP = new THREE.InstancedMesh(geom(pernas, lod), solidMat(), ns + 2);
    const mT = new THREE.InstancedMesh(geom(tronco, lod), solidMat(), ns + 2);
    mP.castShadow = mT.castShadow = this.tier >= 2;
    for (let i = 0; i < ns; i++) {
      const f = 0.08 + (i / (ns - 1)) * 0.8;
      const s = s0 + (s1 - s0) * f;
      const p = this.em(s, lat(f) - sg * (2.9 + R() * 0.7));
      this.road.sample(s, O);
      this.posto.push({ p, yaw: O[3] + (sg > 0 ? Math.PI / 2 : -Math.PI / 2) + (R() - 0.5) * 0.7, f: R() * 6 });
    }
    // dois no bico da mangueira
    const b0 = this.em(fim - 98, sg * 15.5);
    this.road.sample(fim - 98, O);
    const yb = O[3] + (sg > 0 ? Math.PI / 2 : -Math.PI / 2);
    this.posto.push({ p: b0, yaw: yb, f: -1 }, { p: this.em(fim - 97.4, sg * 14.1), yaw: yb, f: -1 });
    this.homens = [mP, mT];
    this.gente(0, 0);
    for (const m of [mP, mT]) {
      m.computeBoundingSphere();
      m.boundingSphere!.radius += 3;
    }
    this.equipe.add(mP, mT);
    this.bico = [b0.clone().add(_v.set(Math.sin(yb) * 0.8, 1.25, Math.cos(yb) * 0.8)), new THREE.Vector3(Math.sin(yb) * 12, 4.6, Math.cos(yb) * 12)];
  }
  /** a coluna já está de pé quando a cena abre */
  private aquece(): void {
    for (let t = 0; t < 58; t += 0.5) {
      this.fumega(0.5);
      this.rolos.passo(0.5);
    }
  }
  private fumega(dt: number): void {
    const { solto, rolos, frente, tier } = this;
    const R = Math.random;
    if (frente.length) {
      const viva = frente.reduce((a, q) => a + q.l.k, 0) / frente.length;
      solto[0] += dt * [0.85, 1.1, 1.4, 1.7][tier] * (0.25 + 0.75 * viva) * (this.forca > 0.05 ? 1 : 0);
      while (solto[0] > 1) {
        solto[0]--;
        const q = frente[Math.floor(R() * frente.length)];
        const F = this.foco;
        const forte = q.l.k;
        // da ponta do fogo para o miolo: as bocas se juntam numa coluna só
        rolos.solta({ x: q.l.x, y: q.l.y + 6, z: q.l.z, vx: (F.x - q.l.x) * 0.09, vy: 8, vz: (F.z - q.l.z) * 0.09, dura: 50 + R() * 14, de: 24 + R() * 10, ate: 120 + R() * 60, cor: [0x4d443c, 0x6a6057, 0x857b70, 0x5c4f44][Math.floor(R() * 4)], a: 0.86 * (0.4 + 0.6 * forte), g: -(8.5 + R() * 2.4), freio: 0.32, brasa: 0.95 * forte, desmancha: 0.75, chao: q.l.y });
      }
    }
    solto[1] += dt * (this.heli ? 1.5 : 2.6) * this.forca;
    while (solto[1] > 1) {
      solto[1]--;
      const q = this.perto[Math.floor(R() * this.perto.length)];
      if (q.l.k > 0.05) rolos.solta({ x: q.l.x, y: q.l.y + 1, z: q.l.z, vx: 0, vy: 1.6, vz: 0, dura: 8 + R() * 4, de: 2.6, ate: 17 + R() * 9, cor: R() < 0.5 ? 0x9b958c : 0x7f786f, a: 0.4, g: -(this.heli ? 1.5 : 0.75), freio: 0.5, vento: 1.35, brasa: 0.35, desmancha: 0.9, chao: q.l.y });
    }
  }
  /** lugar na volta do helicóptero */
  private ponto(t: number, out: THREE.Vector3): THREE.Vector3 {
    const k = this.rota;
    let i = 1;
    while (i < k.length - 1 && k[i].t < t) i++;
    const a = k[i - 1];
    const b = k[i];
    const T = b.t - a.t;
    const u = Math.max(0, Math.min(1, (t - a.t) / T));
    const u2 = u * u;
    const u3 = u2 * u;
    return out.set(0, 0, 0).addScaledVector(a.p, 2 * u3 - 3 * u2 + 1).addScaledVector(a.v, (u3 - 2 * u2 + u) * T).addScaledVector(b.p, 3 * u2 - 2 * u3).addScaledVector(b.v, (u3 - u2) * T);
  }
  /** acabou: ficou para trás ou a chuva apagou tudo */
  get fim(): boolean {
    return this.apaga && this.forca <= 0 && !this.rolos.n;
  }
  /** a chuva chegou */
  chove(): void {
    this.apaga = true;
  }
  update(dt: number, t: number, eu: Eu, cam: THREE.Vector3): void {
    const { rolos, heli, land } = this;
    dt = Math.min(dt, 0.12);
    const falta = this.s - eu.s;
    const op = (rolos.opaco = ss(5600, 4200, falta) * ss(-1500, -1000, falta));
    this.grp.visible = op > 0.01;
    if (!this.grp.visible) return;
    const L = land.env.sky.light;
    if (this.apaga) this.forca = Math.max(0, this.forca - dt / 38);
    const f = this.forca;
    // chamas: respiram; a água derruba e elas voltam devagar
    for (const l of [this.frente, this.perto])
      l.forEach((q, i) => {
        q.mol = Math.max(0, q.mol - dt / 48);
        const s = 0.86 + 0.14 * Math.sin(t * 1.7 + i * 2.1) * Math.sin(t * 0.63 + i);
        q.l.k = f * (1 - q.mol) * s * op;
        q.l.h = q.h * (0.35 + 0.65 * q.l.k) * (0.92 + 0.12 * Math.sin(t * 2.9 + i * 1.3));
      });
    const noite = L.night;
    this.claroes.forEach((q, i) => {
      const longe = q.w > 100;
      const l = longe ? this.frente : this.perto;
      q.k = (longe ? 0.12 + 0.42 * noite : 0.06 + 0.4 * noite) * (l.reduce((a, p) => a + p.l.k, 0) / l.length) * (0.92 + 0.08 * Math.sin(t * 5.3 + i * 2));
    });
    this.fumega(dt);
    if (heli) this.voa(dt, t, eu, cam);
    this.gente(t, dt);
    // cinza na frente do vidro e brasa voando só para quem está perto
    const perto = ss(170, 60, Math.abs(eu.s - (this.s - (heli ? 110 : 60)))) * f;
    for (const e of this.brasas) {
      e.on = f > 0.1 && Math.abs(eu.s - this.s) < 420;
      e.rate = 7 * f;
      const c = this.claroes[this.claroes.length - 1];
      e.pos.set(c.x + this.grp.position.x, c.y, c.z + this.grp.position.z);
    }
    if (this.cinza) {
      this.cinza.on = perto > 0.05;
      this.cinza.rate = 16 * perto;
      this.cinza.pos.set(cam.x, cam.y + 1.6, cam.z).add(this.frenteDe(eu.s, 7));
    }
    rolos.passo(dt);
    const foco = _p.copy(this.frente.length ? this.foco : this.perto[0].l).add(this.grp.position);
    if (!this.frente.length) foco.copy(this.grp.position);
    rolos.desenha(cam, L, foco);
    this.chamas.desenha(t, L, foco);
    this.chao.quadro(t, f, land);
    const d = Math.abs(eu.s - this.s);
    this.equipe.visible = this.chao.mesh.visible = d < land.ahead + 140;
    if ((this.somT -= dt) <= 0) {
      this.somT = 0.2;
      const p = this.perto[this.perto.length >> 1].l;
      this.som('fogo', f * 0.7, p.x + this.grp.position.x, p.y, p.z + this.grp.position.z);
      if (heli) this.som('rotor', f, heli.pos.x + this.grp.position.x, heli.pos.y, heli.pos.z + this.grp.position.z);
    }
  }
  private frenteDe(s: number, m: number): THREE.Vector3 {
    this.road.sample(s, O);
    return _v.set(Math.sin(O[3]) * m, 0, Math.cos(O[3]) * m);
  }
  private voa(dt: number, _t: number, eu: Eu, cam: THREE.Vector3): void {
    const { volta } = this;
    const heli = this.heli!;
    // quanto falta para quem dirige chegar à ponte; o balde tem de tocar a água uns segundos antes
    const falta = this.s - eu.s;
    let ritmo = 1;
    if (falta > 40 && falta < 2600 && eu.v > 5) {
      const eta = falta / eu.v;
      const alvo = TOCA + 2.5 - (eta - 4);
      let e = (((alvo - this.fase) % volta) + volta) % volta;
      if (e > volta * 0.55) e -= volta;
      ritmo = Math.max(0.5, Math.min(1.75, 1 + e / Math.max(7, eta * 0.62)));
    }
    // sem fogo não há o que buscar: vai embora por cima do morro
    this.fase += dt * ritmo;
    if (this.fase >= volta) this.fase -= volta;
    const p = this.ponto(this.fase, _p);
    if (this.forca < 0.35) p.y += (0.35 - this.forca) * 900;
    // parado no ar nunca é parado de verdade
    p.x += Math.sin(_t * 0.8) * 0.35;
    p.y += Math.sin(_t * 1.1 + 1) * 0.22;
    const agua = Math.hypot(p.x - this.bate.x, p.z - this.bate.z) < 26 ? this.agua : null;
    this.road.sample(this.s, O);
    const L = this.land.env.sky.light;
    _cor.copy(L.skyColor).multiplyScalar(L.hemiIntensity * 0.4).add(_c2.copy(L.sunColor).multiplyScalar(L.sunIntensity * 0.25));
    const antes = heli.cheio;
    heli.abre = this.fase > this.solta0 && this.fase < this.solta1 + 1.4;
    heli.passo(dt, p, agua, O[3] + 0.5, _cor, 1);
    if (this.fase > this.solta1 + 3) heli.cheio = 0;
    const g = this.grp.position;
    const dist = Math.hypot(heli.pos.x + g.x - cam.x, heli.pos.y - cam.y, heli.pos.z + g.z - cam.z);
    heli.visivel = dist < 1350 && this.forca > 0.02;
    // sinaleira que pisca
    this.lamps.begin();
    if (heli.grp.visible) {
      const o = _o3;
      o.position.copy(heli.pos);
      o.quaternion.copy(_q.setFromAxisAngle(UP, heli.yaw));
      _v.copy(cam).sub(g);
      const atras = Math.sin(heli.yaw) * (_v.x - heli.pos.x) + Math.cos(heli.yaw) * (_v.z - heli.pos.z) < 0;
      if (_t % 1.15 < 0.12) this.lamps.put(o, 0, 0.5, atras ? -1.4 : 1, 1.5, 0xff3322, 1, atras, _v);
    }
    this.giro(_t, cam);
    this.lamps.end();
    // água: anel e respingo quando está baixo, gotas do balde na subida, cortina sobre o fogo
    const R = Math.random;
    const solto = this.solto;
    const alt = heli.pos.y - this.agua;
    const baixo = agua === null ? 0 : ss(30, 14, alt) * this.forca;
    this.uAnel.uK.value += (baixo - this.uAnel.uK.value) * Math.min(1, dt * 2);
    this.uAnel.uT.value = _t % 1000;
    this.uAnel.uC.value.copy(_cor).multiplyScalar(0.9);
    this.anel!.visible = this.uAnel.uK.value > 0.02;
    this.anel!.position.set(heli.pos.x, this.agua + 0.06, heli.pos.z);
    solto[2] += dt * baixo * 9;
    while (solto[2] > 1) {
      solto[2]--;
      const a = R() * 6.283;
      const r = 6.5 + R() * 3.5;
      this.rolos.solta({ x: heli.pos.x + Math.cos(a) * r, y: this.agua + 0.5, z: heli.pos.z + Math.sin(a) * r, vx: Math.cos(a) * 7.5, vy: 1.6, vz: Math.sin(a) * 7.5, dura: 1.5 + R(), de: 1.4, ate: 6 + R() * 3, cor: 0xe6edf0, a: 0.34, g: -0.3, freio: 1.3, vento: 0.3, desmancha: 1 });
    }
    if (heli.cheio > 0.03 && heli.cheio !== antes && agua !== null) this.som('agua', 0.8, heli.balde.x + g.x, this.agua, heli.balde.z + g.z);
    if (heli.cheio > 0.5 && agua !== null && heli.balde.y - 1.75 > this.agua && heli.balde.y < this.agua + 26) {
      solto[3] += dt * 14;
      while (solto[3] > 1) {
        solto[3]--;
        this.rolos.solta({ x: heli.balde.x + (R() - 0.5), y: heli.balde.y - 1.9, z: heli.balde.z + (R() - 0.5), vx: heli.vel.x * 0.5, vy: -2, vz: heli.vel.z * 0.5, dura: 0.9, de: 0.5, ate: 1.7, cor: 0xeaf2f5, a: 0.55, g: 10, freio: 0.9, vento: 0, desmancha: 1 });
      }
    }
    if (heli.abre && heli.cheio > 0.02) {
      solto[4] += dt * 11;
      while (solto[4] > 1) {
        solto[4]--;
        this.rolos.solta({ x: heli.balde.x + (R() - 0.5) * 3, y: heli.balde.y - 3, z: heli.balde.z + (R() - 0.5) * 3, vx: heli.vel.x * 0.8, vy: -5, vz: heli.vel.z * 0.8, dura: 3.4, de: 4, ate: 15 + R() * 5, cor: 0xeef4f7, a: 0.82, g: 12, freio: 0.75, vento: 0.1, desmancha: 1, chao: this.foco.y - 6 });
      }
      for (const q of this.frente) {
        const d = Math.hypot(q.l.x - heli.balde.x, q.l.z - heli.balde.z);
        if (d > 34) continue;
        q.mol = Math.min(0.94, q.mol + dt * 0.75 * (1 - d / 40));
        solto[5] += dt * 0.5;
        if (solto[5] > 1) {
          solto[5]--;
          this.rolos.solta({ x: q.l.x, y: q.l.y + 5, z: q.l.z, vx: 0, vy: 7, vz: 0, dura: 11 + R() * 5, de: 14, ate: 54 + R() * 16, cor: 0xf0f1ef, a: 0.8, g: -7, freio: 0.45, desmancha: 0.8, chao: q.l.y });
        }
      }
      this.som('agua', 0.6, heli.balde.x + g.x, this.foco.y, heli.balde.z + g.z);
    }
  }
  /** giroflex dos caminhões */
  private giro(t: number, cam: THREE.Vector3): void {
    const c = _v.copy(cam).sub(this.grp.position);
    this.viaturas.forEach((o, i) => {
      for (const s of [1, -1]) {
        const on = (t * 2.6 + i * 0.37 + (s > 0 ? 0.5 : 0)) % 1 < 0.32;
        if (!on) continue;
        for (const v of [true, false]) this.lamps.put(o, s * 0.42, 2.9, v ? 2.2 : 2.7, 1.3, 0xff2a1a, 0.95 * Math.min(1, this.forca * 3), v, c);
      }
    });
  }
  private gente(t: number, dt: number): void {
    if (!this.homens || !this.equipe.visible) return;
    const [mP, mT] = this.homens;
    this.posto.forEach((q, i) => {
      _q.setFromAxisAngle(UP, q.yaw);
      mP.setMatrixAt(i, _m.compose(q.p, _q, _um));
      // batida: sobe devagar, desce de uma vez, descansa
      const c = (t * 0.62 + q.f) % 1;
      const a = q.f < 0 ? 0.1 + Math.sin(t * 9 + i) * 0.012 : this.forca < 0.12 ? 0.1 : c < 0.5 ? -0.62 * ss(0, 0.5, c) + 0.42 * (1 - ss(0, 0.5, c)) : -0.62 + 1.04 * ss(0.5, 0.64, c);
      _p.copy(q.p);
      _p.y += 0.98;
      mT.setMatrixAt(i, _m.compose(_p, _q.multiply(_r.setFromAxisAngle(_v.set(1, 0, 0), a)), _um));
      if (q.f >= 0 && c > 0.62 && c < 0.62 + dt * 0.7 && this.forca > 0.15)
        this.rolos.solta({ x: q.p.x + Math.sin(q.yaw) * 2, y: q.p.y + 0.3, z: q.p.z + Math.cos(q.yaw) * 2, vx: 0, vy: 1.4, vz: 0, dura: 2.6, de: 0.7, ate: 3.6, cor: 0x8f8880, a: 0.42, g: -0.8, freio: 0.9, desmancha: 1 });
    });
    mP.instanceMatrix.needsUpdate = mT.instanceMatrix.needsUpdate = true;
    // jato da mangueira em leque sobre a chama
    if (this.bico && this.forca > 0.05) {
      this.jato += dt * 13;
      while (this.jato > 1) {
        this.jato--;
        const [p, v] = this.bico;
        const R = Math.random;
        const w = Math.sin(t * 0.7) * 0.28;
        this.rolos.solta({ x: p.x, y: p.y, z: p.z, vx: v.x + v.z * w + (R() - 0.5), vy: v.y + (R() - 0.5), vz: v.z - v.x * w + (R() - 0.5), dura: 1.25, de: 0.25, ate: 2.5, cor: 0xe8f0f3, a: 0.6, g: 11, freio: 0.28, vento: 0, desmancha: 1 });
      }
    }
  }
  private jato = 0;
  shift(): void {
    this.grp.position.set(this.ax - this.road.ox, 0, this.az - this.road.oz);
  }
  dispose(): void {
    for (const e of this.brasas) e.remove();
    this.cinza?.remove();
    this.som('fogo', 0, 0, 0, 0);
    if (this.heli) this.som('rotor', 0, 0, 0, 0);
    this.heli?.dispose();
    this.rolos.dispose();
    this.chamas.dispose();
    this.chao.dispose();
    this.lamps.dispose();
    this.equipe.traverse((o) => ((o as THREE.Mesh).geometry?.dispose(), (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose()));
    this.anel?.geometry.dispose();
    (this.anel?.material as THREE.Material | undefined)?.dispose();
    this.grp.removeFromParent();
  }
}
const _c2 = new THREE.Color();
const _o3 = new THREE.Object3D();
