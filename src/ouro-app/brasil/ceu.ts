/* ============================================================
 *  COISAS DO CÉU — avião de carreira riscando o alto, avião agrícola passando rente à lavoura, balão de manhã,
 *  chuva caindo longe e relâmpago. Cada uma é uma `Vida`: nasce fora da vista, anda sozinha e avisa quando já pode sair.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import type { SkyLight } from '../../3d/gfx/sky';
import { S, solidMat } from '../../3d/model/mats';
import { geom, type Mb, type P3 } from '../../3d/model/mb';
import { hash2 } from '../../3d/nature';
import type { RoadWorld } from '../../3d/road/world';
import type { Jogo } from '../../games/ouro/trajeto';
import type { Look } from './bioma';
import type { Coisa } from './coerencia';
import type { Estrada } from './estrada';
import type { Rolos } from './fumaca';
import type { Gado } from './gado';
import type { Eu } from './incendio';

/** o que toda coisa viva da paisagem conhece do mundo */
export interface Mundo {
  cena: THREE.Object3D;
  land: RoadWorld;
  road: Estrada;
  look: Look;
  tier: Tier;
  jogo: Jogo;
  /** poeira, borrifo e fumaça de tudo o que não é o incêndio */
  rolos: Rolos;
  gado: Gado | null;
  som(nome: 'rotor' | 'agua' | 'fogo' | 'trator' | 'ave' | 'trem', k: number, x: number, y: number, z: number): void;
}
export interface Vida {
  q: Coisa;
  s: number;
  /** desenhos que gasta quando está à vista */
  custo: number;
  passo(dt: number, t: number, eu: Eu, cam: THREE.Vector3, L: SkyLight): void;
  /** dá para ver de onde está quem dirige? */
  ve(eu: Eu): boolean;
  /** pode ir embora sem ninguém notar */
  fora: boolean;
  /** o tempo mudou: vai parando do seu jeito */
  recolhe?(): void;
  dispose(): void;
}
const O = [0, 0, 0, 0, 0];
export const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** grupo preso a um ponto do mundo (a origem do desenho anda por baixo dele) */
export class Preso {
  readonly grp = new THREE.Group();
  readonly ax: number;
  readonly az: number;
  readonly h: number;
  constructor(private w: Mundo, readonly s: number, lat = 0) {
    w.road.sample(s, O);
    this.h = O[3];
    this.ax = O[0] + Math.cos(O[3]) * lat + w.road.ox;
    this.az = O[2] - Math.sin(O[3]) * lat + w.road.oz;
    w.cena.add(this.grp);
    this.acerta();
  }
  acerta(): void {
    this.grp.position.set(this.ax - this.w.road.ox, 0, this.az - this.w.road.oz);
  }
  /** ponto (s, lat) no chão, no desenho deste grupo */
  em(s: number, lat: number, dy = 0): THREE.Vector3 {
    const { road, land } = this.w;
    road.sample(s, O);
    const x = O[0] + Math.cos(O[3]) * lat;
    const z = O[2] - Math.sin(O[3]) * lat;
    const y = Math.abs(lat) < 120 ? road.terrain(s, lat, O[1]) : land.far.height(x, z, s)[0];
    return new THREE.Vector3(x + road.ox - this.ax, y + dy, z + road.oz - this.az);
  }
  peca(f: (b: Mb) => void, lod: 0 | 1 | 2 = this.w.tier >= 2 ? 0 : 1): THREE.Mesh {
    const m = new THREE.Mesh(geom(f, lod), solidMat());
    m.castShadow = this.w.tier >= 2;
    this.grp.add(m);
    return m;
  }
  dispose(): void {
    this.grp.removeFromParent();
    this.grp.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      if ((m.material as THREE.ShaderMaterial | undefined)?.isShaderMaterial) (m.material as THREE.Material).dispose();
    });
  }
}
/** caminho por chaves: tempo, lugar e velocidade (curva de Hermite) */
export type Chave = [number, P3, P3];
export function trilho(k: Chave[], t: number, out: THREE.Vector3): THREE.Vector3 {
  let i = 1;
  while (i < k.length - 1 && k[i][0] < t) i++;
  const [ta, pa, va] = k[i - 1];
  const [tb, pb, vb] = k[i];
  const T = tb - ta;
  const u = Math.max(0, Math.min(1, (t - ta) / T));
  const u2 = u * u;
  const u3 = u2 * u;
  const m = (j: 0 | 1 | 2) => pa[j] * (2 * u3 - 3 * u2 + 1) + va[j] * (u3 - 2 * u2 + u) * T + pb[j] * (3 * u2 - 2 * u3) + vb[j] * (u3 - u2) * T;
  return out.set(m(0), m(1), m(2));
}

/* ------------------------------ avião de carreira ------------------------------ */
const NR = 26;
/** pequeno e altíssimo, com dois riscos brancos que se abrem e somem atrás dele */
export function jato(w: Mundo, s: number, semente: number): Vida {
  const R = (k: number) => hash2(semente % 99991, k);
  w.road.sample(s, O);
  // cruza de um lado ao outro do que se vê pelo vidro
  const sg = R(1) < 0.5 ? 1 : -1;
  const rumo = O[3] - sg * (1.2 + R(2) * 0.8);
  const frente = O[3] + (R(3) - 0.5) * 0.5;
  const H = 2500;
  const D = 7200;
  const V = 235;
  const u = [Math.sin(rumo), Math.cos(rumo)];
  const c = [Math.sin(frente) * D, Math.cos(frente) * D];
  const n = (NR + 1) * 2;
  const P = new Float32Array((n + 9) * 3);
  const A = new Float32Array((n + 9) * 2);
  const idx: number[] = [];
  for (let i = 0; i < NR; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  // o avião: fuselagem, asas em flecha e cauda
  idx.push(n, n + 1, n + 2, n + 3, n + 4, n + 5, n + 6, n + 7, n + 8);
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos);
  g.setAttribute('aA', new THREE.BufferAttribute(A, 2));
  g.setIndex(idx);
  const un = { uC: { value: new THREE.Color() }, uK: { value: 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: un, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aA; varying vec2 vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uC; uniform float uK; varying vec2 vA;
void main(){
  float a; vec3 c = uC;
  if (vA.x < -0.5) { a = 1.0; c *= 0.72; }
  else { float x = abs(vA.y); float dois = smoothstep(0.75, 0.4, abs(x - mix(0.5, 0.25, vA.x))) ; a = dois * smoothstep(1.0, 0.55, x) * smoothstep(0.0, 0.015, vA.x) * pow(1.0 - vA.x, 1.3) * 0.85; }
  gl_FragColor = vec4(c, a * uK);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 1;
  w.cena.add(m);
  for (let i = 0; i <= NR; i++) for (const e of [0, 1]) A.set([i / NR, e * 2 - 1], (i * 2 + e) * 2);
  for (let i = 0; i < 9; i++) A[(n + i) * 2] = -1;
  let t0 = -46;
  const RAIO = 1380;
  const v: Vida = {
    q: 'jato', s, custo: 1, fora: false,
    ve: () => t0 > -40 && t0 < 70,
    passo(dt, _t, _eu, cam, L) {
      t0 += dt;
      un.uK.value = ss(-46, -36, t0) * ss(96, 60, t0) * (1 - L.night * 0.8);
      un.uC.value.copy(L.sunColor).multiplyScalar(0.55 * L.sunIntensity * 0.3).add(_c.copy(L.skyColor).multiplyScalar(L.hemiIntensity * 0.35));
      const em = (a: number, lado: number, out: number) => {
        const x = c[0] + u[0] * a - u[1] * lado;
        const z = c[1] + u[1] * a + u[0] * lado;
        const l = RAIO / Math.hypot(x, H, z);
        P.set([cam.x + x * l, cam.y + H * l, cam.z + z * l], out * 3);
      };
      for (let i = 0; i <= NR; i++) {
        const f = i / NR;
        const a = t0 * V - 60 - f * f * 7600;
        const larg = 26 + f * 150;
        em(a, larg, i * 2);
        em(a, -larg, i * 2 + 1);
      }
      const a = t0 * V;
      em(a + 58, 0, n), em(a - 46, 8, n + 1), em(a - 46, -8, n + 2);
      em(a + 14, 0, n + 3), em(a - 26, 62, n + 4), em(a - 26, -62, n + 5);
      em(a - 36, 0, n + 6), em(a - 56, 24, n + 7), em(a - 56, -24, n + 8);
      pos.needsUpdate = true;
      if (t0 > 98) v.fora = true;
    },
    dispose() {
      m.removeFromParent();
      g.dispose();
      m.material.dispose();
    },
  };
  return v;
}
const _c = new THREE.Color();

/* ------------------------------ avião agrícola ------------------------------ */
function ipanema(b: Mb): void {
  const am = 0xd3a126;
  const anel = (z: number, w: number, y0: number, y1: number): P3[] => Array.from({ length: 8 }, (_, i) => {
    const a = -(i / 8) * 6.283;
    return [Math.sin(a) * w, (y0 + y1) / 2 - (Math.cos(a) * (y1 - y0)) / 2, z];
  });
  b.use([0.35, 0, 0.05, 0.05], am).loft([anel(-4.2, 0.08, 1.25, 1.5), anel(-2.4, 0.3, 0.95, 1.65), anel(-0.6, 0.5, 0.6, 1.85), anel(1, 0.55, 0.55, 1.75), anel(2.4, 0.46, 0.65, 1.55), anel(2.75, 0.3, 0.8, 1.4)], 50);
  b.use([0.08, 0.7, 0, 0], 0x22313a).loft([anel(-1.1, 0.2, 1.6, 1.95), anel(-0.6, 0.36, 1.5, 2.3), anel(0.15, 0.36, 1.5, 2.3), anel(0.7, 0.2, 1.5, 1.85)], 40);
  b.use([0.35, 0, 0.05, 0.05], am).box(11.2, 0.13, 1.5, 0, 0.78, 0.7, 0.05).box(3.4, 0.08, 0.8, 0, 1.45, -3.8, 0.03).box(0.08, 1.15, 0.9, 0, 1.95, -3.95, 0.03);
  b.use([0.4, 0, 0, 0], 0x2d5a34).both(() => b.box(1.6, 0.14, 1.52, 4.8, 0.785, 0.7, 0.05));
  b.use(S.steel, 0x8c9092).box(9.4, 0.05, 0.08, 0, 0.5, -0.15, 0.01);
  b.both(() => b.use(S.iron, 0x3a3d40).bar([0.3, 0.8, 1.3], [0.95, 0.18, 1.3], 0.05, 5).use(S.rubber, 0x222426).cyl(0.26, 0.16, 'x', 0.98, 0.1, 1.3, 9, 0.02));
  b.use([0.3, 0, 0, 0.0], 0x33363a).cyl(0.13, 0.3, 'z', 0, 1.1, 2.9, 8, 0.03).box(0.1, 2.2, 0.02, 0, 1.1, 3.0, 0.005, 0, 0, 0.7);
}
/** passa rente à roça, borrifa, sobe, vira e volta */
export function agricola(w: Mundo, s: number, sg: 1 | -1): Vida {
  const p = new Preso(w, s);
  const m = p.peca(ipanema, w.tier >= 1 ? 0 : 1);
  const c = Math.cos(p.h);
  const n = Math.sin(p.h);
  const y0 = p.em(s, sg * 48).y;
  // no desenho do grupo: a = para a frente da pista, l = para o lado
  const P = (a: number, l: number, y: number): P3 => [n * a + c * l * sg, y0 + y, c * a - n * l * sg];
  const V = (a: number, l: number, y: number): P3 => [n * a + c * l * sg, y, c * a - n * l * sg];
  const alto = (a: number) => Math.max(0, p.em(s + a, sg * 48).y - y0) + 6.5;
  const k: Chave[] = [
    [0, P(330, 48, 36), V(-32, 0, -8)], [4, P(190, 46, alto(190)), V(-37, 0, -1.5)], [9, P(0, 46, alto(0)), V(-38, 0, 0)], [13.2, P(-160, 47, alto(-160)), V(-36, 0, 5)], [17.5, P(-290, 66, 52), V(-22, 14, 7)], [23, P(-300, 190, 72), V(18, 22, 0)], [32, P(20, 235, 66), V(36, 2, -1)], [41, P(330, 200, 68), V(30, -16, 0)], [46.5, P(440, 110, 58), V(-2, -26, -3)], [50, P(330, 48, 36), V(-32, 0, -8)],
  ];
  const T = 50;
  let t0 = 24;
  let solta = 0;
  let roll = 0;
  let sai = 0;
  const a = new THREE.Vector3();
  const q = new THREE.Vector3();
  const e = new THREE.Euler();
  const v: Vida = {
    q: 'agricola', s, custo: 1, fora: false,
    ve: (eu) => eu.s > s - 620 && eu.s < s + 160,
    recolhe: () => void (sai ||= 0.01),
    passo(dt, _t, eu) {
      p.acerta();
      // chega na passada baixa quando quem dirige está a uns 200 m
      const eta = (s - 150 - eu.s) / Math.max(8, eu.v);
      let r = 1;
      if (eta > 3 && eta < 60) {
        let d = (((9 - eta - t0) % T) + T) % T;
        if (d > T * 0.6) d -= T;
        r = Math.max(0.75, Math.min(1.35, 1 + d / Math.max(8, eta)));
      }
      t0 = (t0 + dt * r) % T;
      trilho(k, t0, a);
      trilho(k, (t0 + 0.25) % T, q).sub(a);
      if (sai) a.y += (sai += dt) ** 2 * 3;
      const yaw = Math.atan2(q.x, q.z);
      trilho(k, (t0 + 0.75) % T, _v).sub(a);
      const g = Math.atan2(Math.sin(Math.atan2(_v.x, _v.z) - yaw), Math.cos(Math.atan2(_v.x, _v.z) - yaw));
      roll += (Math.max(-1.1, Math.min(1.1, -g * 3.4)) - roll) * Math.min(1, dt * 3);
      m.position.copy(a);
      m.quaternion.setFromEuler(e.set(-Math.atan2(q.y, Math.hypot(q.x, q.z)), yaw, roll, 'YXZ'));
      p.grp.visible = eu.s > s - Math.min(900, w.land.ahead + 250);
      if (t0 > 3.6 && t0 < 13.4 && !sai && p.grp.visible) {
        solta += dt * 16;
        while (solta > 1) {
          solta--;
          const l = (Math.random() - 0.5) * 9;
          w.rolos.solta({ x: p.ax + a.x + Math.cos(yaw) * l, y: a.y + 0.3, z: p.az + a.z - Math.sin(yaw) * l, vx: q.x * 0.6, vy: -2.4, vz: q.z * 0.6, dura: 5 + Math.random() * 2, de: 1.6, ate: 8 + Math.random() * 3, cor: 0xe9eef0, a: 0.3, g: 0.9, freio: 1.6, vento: 0.4, desmancha: 1 });
        }
      }
      w.som('trator', p.grp.visible ? 0.7 : 0, p.grp.position.x + a.x, a.y, p.grp.position.z + a.z);
      if (eu.s > s + 420 || sai > 16) v.fora = true;
    },
    dispose: () => p.dispose(),
  };
  return v;
}
const _v = new THREE.Vector3();

/* ------------------------------ balão ------------------------------ */
export function balao(w: Mundo, s: number, sg: 1 | -1, semente: number): Vida {
  const p = new Preso(w, s, sg * 330);
  const cores = [[0xb5352a, 0xe5b23a], [0x2f5f9a, 0xe8e2d2], [0x3f7a3a, 0xe5c23a], [0x8a3a7a, 0xe8a83a]][Math.floor(hash2(semente, 4) * 4)];
  const m = p.peca((b) => {
    const G = b.lo ? 12 : 16;
    const perfil = (v: number) => Math.sin(Math.PI * Math.min(1, v * 0.93 + 0.02) ** 1.25) ** 0.8;
    for (let i = 0; i < G; i++) b.use([0.75, 0, 0, 0], cores[i % 2]).surf((u, v) => {
      const a = ((i + u) / G) * 6.2832;
      const r = 0.6 + 8.2 * perfil(1 - v) * (1 + 0.025 * Math.sin(u * Math.PI));
      return [Math.cos(a) * r, 5 + 17.5 * (1 - v), Math.sin(a) * r];
    }, b.lo ? 1 : 2, 10, { crease: 70, flip: true });
    b.use(S.wood, 0x7a5634).box(1.5, 1.05, 1.2, 0, 0.55, 0, 0.06).use(S.leather, 0x4a2f1c).box(1.58, 0.12, 1.28, 0, 1.08, 0, 0.04);
    b.both(() => [0.55, -0.55].forEach((z) => b.use(S.iron, 0x2a2c2e).bar([0.7, 1.1, z], [0.62, 5.1, z * 1.1], 0.02, 3)));
    b.use([0.7, 0, 0, 0], 0x3a4a5c).cyl(0.17, 0.7, 'y', 0.25, 1.45, 0.1, 6, 0.05).use([0.7, 0, 0, 0], 0x8a3a30).cyl(0.17, 0.7, 'y', -0.25, 1.45, -0.1, 6, 0.05).use([0.7, 0, 0, 0], 0x8a5a3c).ball(0.13, 0.25, 1.95, 0.1, 6).ball(0.13, -0.25, 1.95, -0.1, 6);
    b.light(0xffa23a, 1.5).ball(0.22, 0, 3.2, 0, 6, 0.7, 1.8, 0.7);
  }, 1);
  const y = p.em(s, sg * 330).y;
  let d = -90;
  let desce = 0;
  const v: Vida = {
    q: 'balao', s, custo: 1, fora: false,
    ve: (eu) => eu.s > s - 850 && eu.s < s + 60,
    recolhe: () => void (desce ||= 0.01),
    passo(dt, t, eu) {
      p.acerta();
      d += dt * 1.6;
      if (desce) desce = Math.min(70, desce + dt * 1.6);
      m.position.set(Math.sin(p.h + 1.2) * d, y + 78 + Math.sin(t * 0.06 + semente) * 12 - desce, Math.cos(p.h + 1.2) * d);
      m.rotation.set(Math.sin(t * 0.5) * 0.015, t * 0.03, Math.sin(t * 0.4 + 1) * 0.015);
      p.grp.visible = eu.s > s - 1150;
      if (eu.s > s + 460) v.fora = true;
    },
    dispose: () => p.dispose(),
  };
  return v;
}

/* ------------------------------ pancada de chuva ao longe ------------------------------ */
/** cortina cinza pendurada numa nuvem baixa, a dois ou três quilômetros; `raio` = com relâmpago dentro */
export function chuvaLonge(w: Mundo, s: number, sg: 1 | -1, raio: boolean): Vida {
  w.road.sample(s, O);
  let az = O[3] + sg * 0.62;
  const g = new THREE.PlaneGeometry(1, 1);
  const u = { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color() }, uF: { value: 0 }, uS: { value: Math.random() * 50 }, uR: { value: raio ? 1 : 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; uniform float uK; uniform vec3 uC; uniform float uF; uniform float uS; uniform float uR; varying vec2 vU;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return n(p) * 0.5 + n(p * 2.1 + 7.0) * 0.3 + n(p * 4.3 + 3.0) * 0.2; }
void main(){
  float x = vU.x * 2.0 - 1.0; float y = vU.y;
  // nuvem de barriga escura em cima; a cortina desce em fios inclinados e se apaga antes do chão
  float nu = fb(vec2(x * 2.6 + uS, y * 5.0 - uT * 0.01));
  float nuvem = smoothstep(0.32, 0.62, nu + (y - 0.72) * 1.7 - abs(x) * 0.42) * smoothstep(1.0, 0.86, y);
  float xi = x + (1.0 - y) * 0.16;
  float fio = 0.55 + 0.45 * n(vec2(xi * 46.0 + uS, y * 3.0 + uT * 0.25)) ; float mancha = fb(vec2(xi * 3.4 - uS, y * 0.7));
  float cortina = smoothstep(0.28, 0.72, mancha + 0.18 - abs(xi) * 0.55) * fio * smoothstep(0.86, 0.6, y) * smoothstep(0.0, 0.22, y) * 0.75;
  float a = max(nuvem * 0.85, cortina) * smoothstep(1.0, 0.7, abs(x));
  vec3 c = uC * mix(1.0, 0.62, nuvem * smoothstep(0.95, 0.6, y));
  // raio que serpenteia da barriga da nuvem até o chão
  float rx = x - 0.2 * sin(uS) - (n(vec2(y * 9.0, uS)) - 0.5) * 0.2 - (n(vec2(y * 31.0, uS + 4.0)) - 0.5) * 0.05;
  float ra = uR * uF * smoothstep(0.012, 0.002, abs(rx)) * smoothstep(0.75, 0.68, y);
  c += vec3(1.0, 1.05, 1.3) * uF * (0.25 + 0.6 * nuvem) * uR + vec3(4.0, 4.2, 5.0) * ra;
  gl_FragColor = vec4(c, max(a, ra) * uK);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  m.renderOrder = -1;
  m.frustumCulled = false;
  w.cena.add(m);
  let k = 0;
  let sai = false;
  let prox = 6;
  const v: Vida = {
    q: raio ? 'relampago' : 'chuvaLonge', s, custo: 1, fora: false,
    ve: () => k > 0.25,
    recolhe: () => void (sai = true),
    passo(dt, t, eu, cam, L) {
      if (eu.s > s + 1500) sai = true;
      k = Math.max(0, Math.min(1, k + (sai ? -dt / 14 : dt / 14)));
      az += sg * dt * 0.0006;
      const D = 1330;
      m.position.set(cam.x + Math.sin(az) * D, cam.y + 150, cam.z + Math.cos(az) * D);
      m.scale.set(980, 400, 1);
      m.lookAt(cam.x, m.position.y, cam.z);
      u.uT.value = t % 1000;
      u.uK.value = k * (raio ? 0.6 : 0.8);
      u.uC.value.copy(L.fogColor).multiplyScalar(0.62);
      if (raio && !sai && (prox -= dt) < 0) {
        prox = 9 + Math.random() * 22;
        u.uF.value = 1;
        u.uS.value = Math.random() * 50;
        w.land.env.sky.flash(0.3);
      }
      u.uF.value *= Math.exp(-dt * 7);
      if (sai && k <= 0) v.fora = true;
    },
    dispose() {
      m.removeFromParent();
      g.dispose();
      m.material.dispose();
    },
  };
  return v;
}
