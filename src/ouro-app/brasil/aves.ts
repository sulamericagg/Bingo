/* ============================================================
 *  AVES — todos os bandos do céu num desenho só. Cada ave traz a cor do corpo e da asa e as próprias proporções
 *  (envergadura, largura da asa, cauda, pescoço, perna), então a mesma malha é garça, urubu, arara ou andorinha.
 *  A asa bate, plana e se recolhe no pouso.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { hash2 } from '../../3d/nature';
import { poleLat, poleOk, SPAN } from '../../3d/road/roadside';
import type { Bio } from './dados';
import type { Estrada } from './estrada';
import type { Eu } from './incendio';

const O = [0, 0, 0, 0, 0];
const TAU = Math.PI * 2;
export type Especie = 'quero' | 'garca' | 'urubu' | 'tucano' | 'arara' | 'papagaio' | 'andorinha' | 'gaivota';
interface Feitio {
  corpo: number;
  asa: number;
  /** meia envergadura, largura da asa, cauda, pescoço e bico, pernas esticadas (m) */
  f: [number, number, number, number, number];
  /** batidas por segundo e quanto plana (0..1) */
  bate: [number, number];
  n: [number, number];
  v: number;
  alto: [number, number];
  /** desenho do bando */
  bando: 'v' | 'solto' | 'par' | 'roda';
}
export const AVES: Record<Especie, Feitio> = {
  quero: { corpo: 0x8f8b84, asa: 0x26262a, f: [0.62, 0.34, 0.2, 0.14, 0.1], bate: [3.4, 0], n: [4, 8], v: 11, alto: [9, 16], bando: 'solto' },
  garca: { corpo: 0xe9e7df, asa: 0xdedbd2, f: [1.05, 0.42, 0.2, 0.5, 0.55], bate: [1.7, 0.25], n: [7, 13], v: 10, alto: [13, 24], bando: 'v' },
  urubu: { corpo: 0x1c1a19, asa: 0x2c2826, f: [1.15, 0.52, 0.3, 0.12, 0], bate: [1.4, 0.93], n: [5, 9], v: 9, alto: [55, 110], bando: 'roda' },
  tucano: { corpo: 0x17171a, asa: 0x1d1d22, f: [0.5, 0.3, 0.34, 0.42, 0], bate: [3.6, 0.45], n: [2, 4], v: 11, alto: [12, 20], bando: 'solto' },
  arara: { corpo: 0xb0301f, asa: 0x2f5fa0, f: [0.82, 0.34, 0.85, 0.18, 0], bate: [2.5, 0.05], n: [2, 4], v: 12, alto: [14, 26], bando: 'par' },
  papagaio: { corpo: 0x4c8a35, asa: 0x3a6d2c, f: [0.46, 0.28, 0.22, 0.12, 0], bate: [5.2, 0], n: [6, 12], v: 13, alto: [14, 28], bando: 'solto' },
  andorinha: { corpo: 0x23324a, asa: 0x1b2432, f: [0.3, 0.13, 0.17, 0.05, 0], bate: [5.5, 0.4], n: [10, 18], v: 9, alto: [6, 12], bando: 'solto' },
  gaivota: { corpo: 0xe8e8e4, asa: 0x9aa0a6, f: [0.8, 0.3, 0.2, 0.14, 0], bate: [2, 0.5], n: [5, 10], v: 9, alto: [10, 22], bando: 'solto' },
};
/** quem cruza o céu de cada lugar, com peso */
export const VOA: Record<Bio, [Especie, number][]> = {
  pampa: [['quero', 3], ['garca', 1.4]], araucaria: [['papagaio', 2], ['garca', 1], ['quero', 1.4]], mata: [['garca', 1.4], ['tucano', 1], ['papagaio', 1.2]], cerrado: [['arara', 2], ['tucano', 1.6], ['garca', 1]],
  pantanal: [['garca', 3], ['arara', 1.6], ['tucano', 1.2]], caatinga: [['papagaio', 2], ['garca', 0.6]], cocais: [['garca', 2.4], ['papagaio', 1]], amazonia: [['arara', 2.4], ['tucano', 2], ['garca', 1.4], ['papagaio', 1.6]], lavrado: [['arara', 1.6], ['garca', 1.4]], restinga: [['gaivota', 3], ['garca', 1]],
};
/** malha única: a coluna aQ diz de que parte é o ponto e quanto ela estica */
function malha(): THREE.BufferGeometry {
  const P: number[] = [];
  const Q: number[] = [];
  const I: number[] = [];
  // parte: 0 corpo · 1 asa · 2 cauda · 3 pescoço · 4 perna; k = o quanto da medida entra; c = mistura para a cor da asa
  const v = (x: number, y: number, z: number, parte: number, k: number, c: number): number => (P.push(x, y, z), Q.push(parte, k, c), P.length / 3 - 1);
  const fuso: [number, number][] = [[-0.34, 0.015], [-0.18, 0.07], [0.02, 0.1], [0.2, 0.075], [0.32, 0.045]];
  fuso.forEach(([z, r], i) => {
    for (let k = 0; k < 5; k++) v(Math.cos((k / 5) * TAU + 0.3) * r, Math.sin((k / 5) * TAU + 0.3) * r * 0.9, z, 0, 0, 0);
    if (i) for (let k = 0; k < 5; k++) {
      const a = (i - 1) * 5 + k;
      const b = (i - 1) * 5 + ((k + 1) % 5);
      I.push(a, b, a + 5, b, b + 5, a + 5);
    }
  });
  // asas: braço, punho avançado e mão afilada
  for (const s of [1, -1]) {
    const l = [[0.05, 0.42, -0.5, 0.2], [0.42, 0.62, -0.42, 0.45], [0.74, 0.42, -0.4, 0.8], [1, -0.28, -0.44, 1]].map(([x, z1, z0, c]) => [v(s * 0.04, 0.03, z1, 1, x * s, c), v(s * 0.04, 0.025, z0, 1, x * s, Math.min(1, c + 0.35))]);
    for (let i = 1; i < l.length; i++) I.push(l[i - 1][0], l[i - 1][1], l[i][0], l[i - 1][1], l[i][1], l[i][0]);
  }
  const t = [v(0.03, 0.01, -0.28, 2, 0, 0.4), v(-0.03, 0.01, -0.28, 2, 0, 0.4), v(-0.11, 0, -0.3, 2, 1, 1), v(0, 0, -0.3, 2, 0.8, 0.8), v(0.11, 0, -0.3, 2, 1, 1)];
  I.push(t[0], t[1], t[3], t[1], t[2], t[3], t[0], t[3], t[4]);
  const c = [v(0.05, 0.02, 0.28, 3, 0, 0), v(-0.05, 0.02, 0.28, 3, 0, 0), v(0, 0.06, 0.28, 3, 0, 0), v(0.035, 0.02, 0.3, 3, 0.6, 0), v(-0.035, 0.02, 0.3, 3, 0.6, 0), v(0, 0.07, 0.3, 3, 0.6, 0), v(0, 0.02, 0.32, 3, 1, 2)];
  I.push(c[0], c[3], c[1], c[1], c[3], c[4], c[0], c[2], c[3], c[2], c[5], c[3], c[2], c[1], c[4], c[2], c[4], c[5], c[3], c[5], c[6], c[5], c[4], c[6], c[4], c[3], c[6]);
  const p = [v(0.03, -0.03, -0.2, 4, 0, 1), v(-0.03, -0.03, -0.2, 4, 0, 1), v(0, -0.02, -0.25, 4, 1, 1)];
  I.push(p[0], p[1], p[2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
interface Ave {
  p: THREE.Vector3;
  yaw: number;
  rol: number;
  arf: number;
  /** 0 pousada … 1 de asa aberta */
  voa: number;
  f: number;
}
export interface Bando {
  esp: Especie;
  l: Ave[];
  passo(dt: number, t: number, eu: Eu): void;
  /** já não se vê: pode sair */
  fora: boolean;
  /** onde está o meio dele (para medir o que está à vista) */
  meio: THREE.Vector3;
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _um = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
export class Aves {
  readonly mesh: THREE.InstancedMesh;
  readonly max: number;
  readonly bandos: Bando[] = [];
  private a: Record<'aF' | 'aG' | 'aCo' | 'aAs', THREE.InstancedBufferAttribute>;
  private u = { uT: { value: 0 } };
  constructor(private cena: THREE.Object3D, private road: Estrada, tier: Tier) {
    const n = (this.max = [34, 44, 60, 72][tier]);
    const g = malha();
    const at = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k);
    this.a = { aF: at(4), aG: at(4), aCo: at(3), aAs: at(3) };
    for (const [k, v] of Object.entries(this.a)) g.setAttribute(k, v);
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aQ; attribute vec4 aF; attribute vec4 aG; attribute vec3 aCo; attribute vec3 aAs; uniform float uT; varying vec3 vCo;`).replace('#include <begin_vertex>', `vec3 transformed = position;
  vCo = mix(aCo, aAs, min(aQ.z, 1.0)); if (aQ.z > 1.5) vCo = vec3(0.62, 0.36, 0.1);
  // aF: envergadura, largura, cauda, pescoço · aG: perna, fase, ritmo, pousada
  if (aQ.x > 0.5 && aQ.x < 1.5) {
    float r = abs(aQ.y); float s = sign(aQ.y);
    float plana = fract(aG.z); float on = smoothstep(plana - 0.12, plana + 0.12, 0.5 + 0.5 * sin(uT * 0.9 + aG.y * 3.0));
    float b = sin(uT * floor(aG.z) * 0.62832 + aG.y);
    float an = mix(0.16, b * 0.72 + 0.1, on); float mao = mix(0.02, cos(uT * floor(aG.z) * 0.62832 + aG.y - 0.7) * 0.5, on);
    float ab = aG.w;
    transformed.z = position.z * aF.y * mix(0.7, 1.0, ab) - (1.0 - ab) * r * 0.34;
    transformed.x = s * (0.04 + r * aF.x * cos(an) * mix(0.1, 1.0, ab));
    transformed.y += r * aF.x * sin(an) * ab + max(0.0, r - 0.42) * aF.x * mao * ab;
  } else if (aQ.x > 1.5 && aQ.x < 2.5) transformed.z -= aQ.y * aF.z;
  else if (aQ.x > 2.5 && aQ.x < 3.5) { transformed.z += aQ.y * aF.w; transformed.y += aQ.y * (1.0 - aG.w) * aF.w * 0.8; }
  else if (aQ.x > 3.5) transformed.z -= aQ.y * aG.x;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCo;').replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vCo;');
    };
    this.mesh = new THREE.InstancedMesh(g, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    cena.add(this.mesh);
  }
  get livre(): number {
    return this.max - this.bandos.reduce((a, q) => a + q.l.length, 0);
  }
  private em(s: number, lat: number, dy: number): THREE.Vector3 {
    const { road } = this;
    road.sample(s, O);
    // coordenada que não anda com a origem do desenho
    return new THREE.Vector3(O[0] + Math.cos(O[3]) * lat + road.ox, O[1] + dy, O[2] - Math.sin(O[3]) * lat + road.oz);
  }
  /** bando que cruza a pista perto de s, ou roda na térmica ao lado */
  solta(esp: Especie, s: number, semente: number): Bando | null {
    const F = AVES[esp];
    const R = (k: number) => hash2(semente % 99991, k);
    const n = Math.min(this.livre, F.n[0] + Math.floor(R(1) * (F.n[1] - F.n[0] + 1)));
    if (n < 2) return null;
    const alto = F.alto[0] + R(2) * (F.alto[1] - F.alto[0]);
    const sg = R(3) < 0.5 ? 1 : -1;
    this.road.sample(s, O);
    const h = O[3];
    const l: Ave[] = Array.from({ length: n }, (_, i) => ({ p: new THREE.Vector3(), yaw: 0, rol: 0, arf: 0, voa: 1, f: R(i + 20) * TAU }));
    const b: Bando = { esp, l, fora: false, meio: new THREE.Vector3(), passo: () => undefined };
    if (F.bando === 'roda') {
      const c0 = this.em(s, sg * (70 + R(4) * 70), alto);
      b.passo = (_dt, t, eu) => {
        l.forEach((q, i) => {
          const r = 17 + (i % 4) * 8 + R(i + 60) * 5;
          const w = (F.v / r) * (0.8 + R(i + 70) * 0.3);
          const a = t * w + q.f;
          q.p.set(c0.x + Math.cos(a) * r + Math.sin(t * 0.05) * 9, c0.y + i * 4 + Math.sin(t * 0.13 + i) * 5, c0.z + Math.sin(a) * r);
          q.yaw = -a;
          q.rol = 0.38;
        });
        b.meio.copy(c0);
        b.fora = eu.s > s + 330;
      };
    } else {
      // rumo de través, um pouco contra quem vem: passa pela frente do vidro
      const rumo = h - sg * (1.15 + R(5) * 0.7) + (R(6) < 0.35 ? Math.PI : 0) * 0;
      const c0 = this.em(s, sg * (120 + R(7) * 40), alto);
      const u = new THREE.Vector3(Math.sin(rumo), 0, Math.cos(rumo));
      const w = new THREE.Vector3(u.z, 0, -u.x);
      let d = 0;
      const lugar = l.map((_, i): [number, number, number] => {
        const k = Math.ceil(i / 2);
        const e = i % 2 ? 1 : -1;
        const vao = F.f[0] * 1.9;
        if (F.bando === 'v') return [-k * vao * 1.05 + R(i + 30) * 0.4, e * k * vao * 0.8, R(i + 40) * 0.5];
        if (F.bando === 'par') return [-(i >> 1) * 7 - (i % 2) * 0.8, (i % 2) * 1.5 + (i >> 1) * 3, (i % 2) * 0.4 + (i >> 1)];
        return [-R(i + 30) * n * 1.1, (R(i + 40) - 0.5) * n * 1.1, (R(i + 50) - 0.5) * 3.4];
      });
      b.passo = (dt, t, eu) => {
        // espera quem dirige chegar perto para cruzar na frente dele
        if (s - eu.s < Math.max(150, eu.v * 13)) d += dt * F.v;
        l.forEach((q, i) => {
          const [a, c, y] = lugar[i];
          const x = d + a;
          const z = c + Math.sin(t * 0.5 + i * 1.3) * 0.5;
          q.p.set(c0.x + u.x * x + w.x * z, c0.y + y + Math.sin(t * 0.7 + i) * 0.5, c0.z + u.z * x + w.z * z);
          q.yaw = rumo + Math.sin(t * 0.4 + i) * 0.06;
          q.rol = Math.sin(t * 0.5 + i) * 0.07;
        });
        b.meio.copy(l[0].p);
        b.fora = d > 330 || eu.s > s + 260;
      };
    }
    b.passo(0, 0, { s: -1e9, lat: 0, v: 0 });
    this.bandos.push(b);
    return b;
  }
  /** andorinhas no fio: levantam quando o caminhão chega perto, dão uma volta e pousam atrás dele */
  fio(s: number, semente: number): Bando | null {
    const { road } = this;
    const s0 = Math.round(s / SPAN) * SPAN;
    if (!poleOk(road, s0) || !poleOk(road, s0 + SPAN)) return null;
    const R = (k: number) => hash2(semente % 99991, k + 300);
    const n = Math.min(this.livre, 10 + Math.floor(R(1) * 9));
    if (n < 5) return null;
    const ponta = (q: number, k: number): THREE.Vector3 => {
      const lat = poleLat(road, q);
      road.sample(q, O);
      return this.em(q, lat + [-0.95, 0.12, 0.95][k], road.terrain(q, lat, O[1]) - O[1] + [8.42, 8.78, 8.42][k]);
    };
    const l: Ave[] = [];
    const casa: THREE.Vector3[] = [];
    road.sample(s0 + SPAN / 2, O);
    const h = O[3];
    for (let i = 0; i < n; i++) {
      const k = Math.floor(R(i + 10) * 3);
      const u = 0.12 + ((i + R(i + 30) * 0.7) / n) * 0.76;
      const p = ponta(s0, k).lerp(ponta(s0 + SPAN, k), u);
      p.y -= 0.95 * 4 * u * (1 - u) - 0.09;
      casa.push(p);
      l.push({ p: p.clone(), yaw: h + Math.PI / 2 + (R(i + 50) < 0.5 ? Math.PI : 0) + (R(i + 60) - 0.5) * 0.5, rol: 0, arf: 0, voa: 0, f: R(i + 70) * TAU });
    }
    const pose = l.map((q) => q.yaw);
    const sai = l.map((_, i) => R(i + 90) * 0.9);
    let t0 = -1;
    const b: Bando = { esp: 'andorinha', l, fora: false, meio: casa[0], passo: (dt, _t, eu) => {
      if (t0 < 0 && Math.abs(eu.s + 12 - s0 - SPAN / 2) < 34 && eu.v > 2) t0 = 0;
      if (t0 >= 0) t0 += dt;
      const lado = Math.sign(poleLat(road, s0));
      l.forEach((q, i) => {
        const x = Math.max(0, (t0 < 0 ? 0 : t0) - sai[i]);
        const T = 9 + (i % 4);
        const k = Math.min(1, x / T);
        // arco largo para o campo e de volta ao mesmo lugar
        const a = k * TAU;
        const r = (9 + (i % 5) * 2.4) * Math.sin(k * Math.PI) ** 0.6;
        const antes = _m2.copy(q.p);
        q.p.copy(casa[i]);
        if (k > 0 && k < 1) {
          const f = Math.cos(h) * lado;
          const g = -Math.sin(h) * lado;
          const cx = (1 - Math.cos(a)) * r;
          const cy = Math.sin(a) * r * 1.3;
          q.p.x += f * cx + Math.sin(h) * cy;
          q.p.z += g * cx + Math.cos(h) * cy;
          q.p.y += Math.sin(k * Math.PI) * (4 + (i % 3) * 1.6) + Math.sin(x * 5 + i) * 0.4;
          if (dt > 0 && antes.distanceTo(q.p) > 0.01) q.yaw = Math.atan2(q.p.x - antes.x, q.p.z - antes.z);
          q.rol = -0.45;
        } else (q.yaw = pose[i]), (q.rol = 0);
        q.voa = k > 0 && k < 1 ? Math.min(1, x * 5, (T - x) * 3) : 0;
      });
      b.fora = eu.s > s0 + 330;
    } };
    b.passo(0, 0, { s: -1e9, lat: 0, v: 0 });
    this.bandos.push(b);
    return b;
  }
  update(dt: number, t: number, eu: Eu): void {
    this.u.uT.value = t % 600;
    const { mesh, road, a } = this;
    let n = 0;
    for (let k = this.bandos.length - 1; k >= 0; k--) {
      const b = this.bandos[k];
      b.passo(dt, t, eu);
      if (b.fora) {
        this.bandos.splice(k, 1);
        continue;
      }
      const F = AVES[b.esp];
      for (const q of b.l) {
        if (n >= this.max) break;
        mesh.setMatrixAt(n, _m.compose(_m2.set(q.p.x - road.ox, q.p.y, q.p.z - road.oz), _q.setFromEuler(_e.set(q.arf, q.yaw, q.rol, 'YXZ')), _um));
        a.aF.setXYZW(n, F.f[0], F.f[1], F.f[2], F.f[3]);
        a.aG.setXYZW(n, F.f[4], q.f, Math.round(F.bate[0] * 10) + Math.min(0.97, F.bate[1]), q.voa);
        _c.set(F.corpo);
        a.aCo.setXYZ(n, _c.r, _c.g, _c.b);
        _c.set(F.asa);
        a.aAs.setXYZ(n, _c.r, _c.g, _c.b);
        n++;
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    mesh.instanceMatrix.needsUpdate = true;
    for (const q of Object.values(a)) q.needsUpdate = true;
  }
  dispose(): void {
    this.cena.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
const _m2 = new THREE.Vector3();
