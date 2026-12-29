/* ============================================================
 *  VIDA NO RIO — o que se vê num relance de cima da ponte: canoa parada com dois pescando, gente de vara na margem e
 *  um barco a motor que passa por baixo deixando rastro. Se a chuva chega, a canoa e o barco encostam e quem
 *  pescava recolhe a vara e sobe o barranco; nada some na frente de quem olha.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { S, solidMat, type Surf } from '../../3d/model/mats';
import { geom, type Mb, type P3 } from '../../3d/model/mb';
import type { Bridge } from '../../3d/road/road';
import type { RoadWorld } from '../../3d/road/world';
import { type R, sorteio } from './cenario';
import type { Estrada } from './estrada';
import { alguem, pessoa } from './gente';
import type { Eu } from './incendio';

const O = [0, 0, 0, 0, 0];
const BRIM: Surf = [0.8, 0, 0.12, 0.15];
/** casco aberto: metade do comprimento, boca, altura; proa em +z */
function casco(b: Mb, cor: number, dentro: number, l: number, w: number, h: number, popa: number): void {
  const n = 7;
  const corte = (f: number): [number, number, number] => {
    const p = f < 0 ? popa + (1 - popa) * Math.sqrt(1 - f * f) : (1 - f ** 2.4);
    return [w * Math.max(0.04, p), 0.06 + Math.max(0, Math.abs(f) - 0.55) * h * 0.7, h + Math.max(0, f) ** 2 * h * 0.55];
  };
  const S2 = (fora: number) => (u: number, v: number): P3 => {
    const f = u * 2 - 1;
    const [x, y0, y1] = corte(f);
    const a = (v * 2 - 1) * 1.35;
    return [Math.sin(a) * x * 1.02 * fora, y0 + (y1 - y0) * (1 - Math.cos(a)) * 1.28 + (1 - fora) * 0.4, f * l * (1 - (1 - fora) * 0.3)];
  };
  b.use(BRIM, cor).surf(S2(1), n * 2, 8, { crease: 60 });
  b.use(BRIM, dentro).surf(S2(0.93), n * 2, 8, { crease: 60, flip: true });
  for (const f of [-0.5, 0.15]) b.use(S.wood, 0x7a6146).box(corte(f)[0] * 1.8, 0.05, 0.28, 0, h * 0.72, f * l, 0.01);
}
/** vara com linha até a água (y em relação aos pés) */
function vara(b: Mb, m: P3, ate: P3, agua: number): void {
  b.use(S.wood, 0x8a6f45).bar(m, ate, 0.014, 4);
  b.use([0.5, 0, 0, 0], 0xb9bfc0).bar(ate, [ate[0] * 1.04, agua, ate[2] * 1.04], 0.006, 3);
}
export function canoa(rnd: R): (b: Mb) => void {
  return (b) => {
    casco(b, 0x6b4a30, 0x4a3726, 2.9, 0.5, 0.42, 0.08);
    for (const [z, ry] of [[-1.35, 0.5], [0.75, -0.9]] as const)
      b.at(0, -0.42, z, () => {
        pessoa(b, { ...alguem(rnd, { saia: false, chapeu: 'palha' }), montado: true, maoE: [0.12, 1.12, 0.42], maoD: [-0.1, 1.06, 0.34] });
        vara(b, [-0.1, 1.02, 0.2], [0.25, 2.35, 2.7], 0.42);
      }, 0, ry, 0);
    b.use(S.wood, 0x8b6c46).bar([0.36, 0.5, -0.6], [-0.2, 0.42, 1.5], 0.02, 5);
  };
}
export function voadeira(rnd: R): (b: Mb) => void {
  return (b) => {
    casco(b, 0x8e989c, 0x6d777b, 3, 0.74, 0.52, 0.86);
    b.use([0.4, 0, 0.05, 0.05], 0x2f5f7c).box(0.02, 0.1, 3.2, 0.74, 0.5, -0.6, 0).box(0.02, 0.1, 3.2, -0.74, 0.5, -0.6, 0);
    b.use(S.plastic, 0x23272a).box(0.34, 0.42, 0.44, 0, 0.92, -3.1, 0.08).use(S.iron, 0x33373a).box(0.12, 0.7, 0.16, 0, 0.45, -3.12, 0.03).bar([0, 0.95, -2.9], [0.12, 0.98, -2.3], 0.025, 5);
    b.at(0.16, -0.32, -2.05, () => pessoa(b, { ...alguem(rnd, { saia: false, chapeu: 'bone' }), montado: true, maoD: [-0.14, 1.28, -0.2], maoE: [0.24, 0.95, 0.35] }));
    b.at(-0.05, -0.3, 0.7, () => pessoa(b, { ...alguem(rnd, { saia: false, chapeu: 'palha' }), montado: true, maoE: [0.42, 0.86, 0.2], maoD: [-0.42, 0.86, 0.2] }));
    b.use([0.8, 0, 0, 0], 0xc9c3b4).box(0.5, 0.36, 0.4, 0.2, 0.42, -0.5, 0.04);
  };
}
interface Barco {
  m: THREE.Mesh;
  /** lugar ao longo do rio (lat) e afastado do meio dele */
  lat: number;
  lado: number;
  v: number;
}
const _c = new THREE.Color();
export class Rio {
  readonly grp = new THREE.Group();
  readonly s: number;
  private ax: number;
  private az: number;
  private nivel: number;
  private meia: number;
  private canoa: Barco | null = null;
  private motor: Barco | null = null;
  private rastro: THREE.Mesh | null = null;
  private u = { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color() } };
  private beira: { m: THREE.Mesh; anda: number; sobe: THREE.Vector3; de: THREE.Vector3 } | null = null;
  private foi = false;
  /** o tempo fechou: todo mundo recolhe */
  recolhe = false;
  constructor(cena: THREE.Object3D, private land: RoadWorld, private road: Estrada, readonly br: Bridge, tier: Tier, semente: number, o: { sg: 1 | -1; canoa: boolean; barco: boolean; margem: boolean }) {
    const m = (this.s = (br.s0 + br.s1) / 2);
    road.sample(m, O);
    this.ax = O[0] + road.ox;
    this.az = O[2] + road.oz;
    this.nivel = O[1] = road.yAt(m) - (br.agua ?? 6.4);
    this.meia = this.margem(o.sg * 45, 1);
    cena.add(this.grp);
    this.shift();
    const R = sorteio(semente);
    for (let i = 0; i < 4; i++) R();
    const lod = tier >= 2 ? 0 : 1;
    const barco = (f: (b: Mb) => void, lat: number, lado: number, v: number): Barco => {
      const q = new THREE.Mesh(geom(f, lod), solidMat());
      q.castShadow = tier >= 2;
      this.grp.add(q);
      return { m: q, lat, lado, v };
    };
    if (o.canoa) this.canoa = barco(canoa(R), o.sg * (30 + R() * 16), (R() < 0.5 ? -1 : 1) * this.meia * 0.4, 0);
    if (o.barco) {
      this.motor = barco(voadeira(R), (R() < 0.5 ? 1 : -1) * 116, -this.meia * 0.12, 0);
      const g = new THREE.PlaneGeometry(9, 26, 1, 1);
      g.rotateX(-Math.PI / 2);
      this.rastro = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        vertexShader: 'varying vec2 vU; void main(){ vU = vec2(uv.x * 2.0 - 1.0, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uT; uniform float uK; uniform vec3 uC; varying vec2 vU;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float y = vU.y; float x = abs(vU.x); float q = n(vec2(vU.x * 7.0, y * 16.0 - uT * 6.0));
  // esteira branca no meio e as duas ondas que abrem em V
  float abre = 0.1 + y * 0.78; float v = 1.0 - smoothstep(0.0, 0.05 + y * 0.09, abs(x - abre));
  float meio = (1.0 - smoothstep(0.06, 0.16 + y * 0.12, x)) * smoothstep(0.2, 0.7, q);
  float a = (v * (0.45 + 0.55 * q) * 0.8 + meio) * (1.0 - y) * smoothstep(0.0, 0.05, y) * uK;
  gl_FragColor = vec4(uC, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      }));
      this.rastro.renderOrder = 2;
      this.grp.add(this.rastro);
    }
    if (o.margem) {
      // dois ou três na beira, no lado da margem que não é barranco em pé
      const lat = -o.sg * (22 + R() * 14);
      const w = R() < 0.5 ? 1 : -1;
      const n = 2 + Math.floor(R() * 2);
      const pe = Array.from({ length: n }, (_, i) => this.pe(lat + (i - 1) * 2.6 + R(), w));
      const p0 = pe[0];
      const q = new THREE.Mesh(geom((b) => {
        pe.forEach((p, i) => {
          b.at(p.p.x - p0.p.x, p.p.y - p0.p.y, p.p.z - p0.p.z, () => {
            const sentado = i === 1;
            b.at(0, sentado ? -0.42 : 0, 0, () => {
              pessoa(b, { ...alguem(R, { saia: false, chapeu: i === 1 ? 'bone' : 'palha' }), montado: sentado, maoE: [0.1, 1.16, 0.42], maoD: [-0.1, 1.08, 0.32] });
              vara(b, [-0.1, 1.0, 0.1], [0.1, 2.7, 3.3], this.nivel - p.p.y + (sentado ? 0.42 : 0));
            });
            if (sentado) b.use([0.45, 0, 0, 0], 0xd9d4c6).box(0.42, 0.44, 0.42, 0, 0.22, -0.05, 0.03);
            if (i === 0) b.use([0.5, 0, 0, 0], 0x3d6f8c).cyl(0.15, 0.3, 'y', 0.75, 0.15, 0.1, 9, 0.02);
          }, 0, p.yaw + (R() - 0.5) * 0.5, 0);
        });
      }, lod), solidMat());
      q.position.copy(p0.p);
      q.castShadow = tier >= 2;
      this.grp.add(q);
      this.beira = { m: q, anda: 0, de: p0.p.clone(), sobe: new THREE.Vector3(-Math.sin(p0.yaw), 0.16, -Math.cos(p0.yaw)) };
    }
  }
  /** meia largura da água neste ponto do rio, para o lado w da corrente */
  private margem(lat: number, w: number): number {
    const c = this.s + this.road.riverBend(this.br, lat);
    let d = 3;
    for (; d < 60; d += 1) {
      this.road.sample(c + w * d, O);
      if (this.road.terrain(c + w * d, lat, O[1]) > this.nivel + 0.18) break;
    }
    return d;
  }
  private pe(lat: number, w: number): { p: THREE.Vector3; yaw: number } {
    const s = this.s + this.road.riverBend(this.br, lat) + w * (this.margem(lat, w) + 0.8);
    this.road.sample(s, O);
    const p = this.em(s, lat);
    p.y = this.road.terrain(s, lat, O[1]);
    // de frente para a água
    return { p, yaw: O[3] + (w > 0 ? Math.PI : 0) };
  }
  private em(s: number, lat: number): THREE.Vector3 {
    this.road.sample(s, O);
    return new THREE.Vector3(O[0] + Math.cos(O[3]) * lat + this.road.ox - this.ax, this.nivel, O[2] - Math.sin(O[3]) * lat + this.road.oz - this.az);
  }
  private boia(q: Barco, t: number, f: number): void {
    const s = this.s + this.road.riverBend(this.br, q.lat) + q.lado;
    const p = this.em(s, q.lat);
    const e = this.em(this.s + this.road.riverBend(this.br, q.lat + f) + q.lado, q.lat + f);
    q.m.position.set(p.x, this.nivel - 0.1 + Math.sin(t * 1.3 + q.lado) * 0.035, p.z);
    q.m.rotation.set(Math.sin(t * 0.9) * 0.012 - Math.min(0.07, Math.abs(q.v) * 0.011), Math.atan2(e.x - p.x, e.z - p.z), Math.sin(t * 1.1 + 2) * 0.03, 'YXZ');
  }
  update(dt: number, t: number, eu: Eu): void {
    const falta = this.s - eu.s;
    this.grp.visible = Math.abs(falta) < Math.min(520, this.land.ahead);
    if (!this.grp.visible) return;
    const vai = (x: number, a: number, k: number) => x + Math.max(-k, Math.min(k, a - x));
    if (this.canoa) {
      if (this.recolhe) this.canoa.lado = vai(this.canoa.lado, Math.sign(this.canoa.lado) * (this.meia - 1.2), dt * 0.9);
      this.boia(this.canoa, t, 1);
    }
    const b = this.motor;
    if (b) {
      // sai quando falta o tanto que ele leva para chegar perto da ponte
      const sg = Math.sign(b.lat) || 1;
      if (!this.foi && falta / Math.max(eu.v, 6) < 17) (this.foi = true), (b.v = -sg * 0.5);
      if (this.foi) {
        const alvo = Math.sign(b.v) * 6.4 * (Math.abs(b.lat) > 104 && b.lat * b.v > 0 ? 0 : 1);
        if (this.recolhe) {
          b.v = vai(b.v, 0, dt * 1.4);
          b.lado = vai(b.lado, this.meia - 1.3, dt * 1.2);
        } else if (alvo) b.v = vai(b.v, alvo, dt * 1.8);
        else b.v = vai(b.v, Math.sign(b.v) * 0.001, dt * 1.6);
      }
      b.lat += b.v * dt;
      this.boia(b, t, (this.foi ? Math.sign(b.v) || 1 : -sg) * 1.5);
      const r = this.rastro!;
      const k = Math.min(1, Math.abs(b.v) / 6);
      r.visible = k > 0.05;
      r.rotation.y = b.m.rotation.y + Math.PI;
      r.position.set(b.m.position.x - Math.sin(b.m.rotation.y) * 14.5, this.nivel + 0.05, b.m.position.z - Math.cos(b.m.rotation.y) * 14.5);
      const L = this.land.env.sky.light;
      this.u.uT.value = t % 1000;
      this.u.uK.value = k * 0.8;
      this.u.uC.value.copy(L.skyColor).multiplyScalar(L.hemiIntensity * 0.36).add(_c.copy(L.sunColor).multiplyScalar(L.sunIntensity * 0.22));
    }
    const q = this.beira;
    if (q && this.recolhe && q.anda < 26) {
      q.anda += dt * 1.1;
      q.m.position.copy(q.de).addScaledVector(q.sobe, q.anda);
      const p = q.m.position;
      const [x, z] = [p.x + this.grp.position.x, p.z + this.grp.position.z];
      const c = _pr;
      this.road.project(x, z, this.s, c);
      this.road.sample(c.s, O);
      p.y = this.road.terrain(c.s, c.lat, O[1]) + Math.abs(Math.sin(q.anda * 2.4)) * 0.05;
      if (q.anda >= 26) q.m.visible = false;
    }
  }
  shift(): void {
    this.grp.position.set(this.ax - this.road.ox, 0, this.az - this.road.oz);
  }
  dispose(): void {
    this.grp.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    (this.rastro?.material as THREE.Material | undefined)?.dispose();
    this.grp.removeFromParent();
  }
}
const _pr = { s: 0, lat: 0 };
