/* ============================================================
 *  GUINDASTE DE PATAS — lança telescópica, moitão que balança, cintas em 2 a 4 pontos da carga.
 *  A carga é um Vehicle de verdade: as cintas só puxam, então ela sobe, gira, balança com o vento e
 *  desvira sozinha quando as cintas do lado de baixo esticam. As patas afundam em chão mole
 *  (GroundField.strength): sem calço, a lança perde carga. `auto` faz a manobra inteira devagar.
 * ============================================================ */
import * as THREE from 'three';
import type { GroundField } from '../ground';
import type { Vehicle } from './body';

export interface Sling {
  v: Vehicle;
  /** ponto na carga (local) */
  at: THREE.Vector3;
  /** comprimento da cinta e esforço (N) */
  len: number;
  T: number;
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const HOOK = 1500;
/** medidas da lança (iguais às do modelo): altura e recuo do pino, polia abaixo do eixo, recolhida e aberta */
export const BOOM = { y: 3.04, back: 0.5, drop: 0.24, min: 5.86, max: 18.46 };

export class Crane {
  readonly pos = new THREE.Vector3();
  yaw = 0;
  /** patas 0 recolhidas … 1 apoiadas, quanto cada uma afundou e se tem calço */
  legs = 0;
  readonly sink = [0, 0, 0, 0];
  pads = true;
  swing = 0;
  luff = 0.9;
  ext = 9;
  rope = 6;
  /** moitão */
  readonly hook = new THREE.Vector3();
  readonly hv = new THREE.Vector3();
  readonly slings: Sling[] = [];
  /** momento de carga usado (1 = limite, a lança para de descer/abrir) */
  moment = 0;
  readonly maxMoment = 5.2e6;
  wind = 0;
  private t = 0;
  private roll = 0;
  constructor(readonly g: GroundField) {}

  /** arma o guindaste em (x,z) */
  place(x: number, z: number, yaw: number): void {
    this.pos.set(x, this.g.heightAt(x, z), z);
    this.yaw = yaw;
    this.legs = 0;
    this.swing = 0;
    this.luff = 0.95;
    this.ext = 9;
    this.rope = 5;
    this.slings.length = 0;
    this.sink.fill(0);
    this.tip(this.hook);
    this.hook.y -= this.rope;
    this.hv.set(0, 0, 0);
  }
  leg(i: number, out: THREE.Vector3): THREE.Vector3 {
    const lx = i & 1 ? -2.67 : 2.67;
    const lz = i & 2 ? -4.4 : -1.28;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    return out.set(this.pos.x + c * lx + s * lz, 0, this.pos.z - s * lx + c * lz);
  }
  /** pé da lança e ponta */
  foot(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + BOOM.y, this.pos.z);
  }
  tip(out: THREE.Vector3): THREE.Vector3 {
    const a = this.yaw + this.swing;
    const c = Math.cos(this.luff);
    const n = Math.sin(this.luff);
    const r = c * this.ext + n * BOOM.drop - BOOM.back;
    return out.set(this.pos.x + Math.sin(a) * r, this.pos.y + BOOM.y + n * this.ext - c * BOOM.drop - this.roll * r, this.pos.z + Math.cos(a) * r);
  }
  sling(v: Vehicle, pts: THREE.Vector3[]): void {
    this.slings.length = 0;
    for (const p of pts) {
      v.toWorld(p, _p);
      this.slings.push({ v, at: p.clone(), len: Math.max(2.6, _p.distanceTo(this.hook)), T: 0 });
    }
  }
  /** cintas do tamanho certo para a carga ficar reta embaixo do moitão */
  even(h = 3.4): void {
    for (const s of this.slings) s.len = Math.hypot(s.at.x, s.at.z, h - s.at.y);
  }
  /** alavancas −1..1: giro, lança (sobe +), telescópio (+ abre), cabo (+ sobe) */
  step(dt: number, sw = 0, lf = 0, tl = 0, up = 0): void {
    this.t += dt;
    if (this.legs < 1) {
      this.legs = Math.min(1, this.legs + dt / 2.2);
      return;
    }
    const over = this.moment > 1;
    this.swing += sw * dt * 0.22;
    if (!(over && lf < 0)) this.luff = clamp(this.luff + lf * dt * 0.16, 0.18, 1.32);
    if (!(over && tl > 0)) this.ext = clamp(this.ext + tl * dt * 1.6, BOOM.min, BOOM.max);
    this.rope = clamp(this.rope - up * dt * 1.15, 0.6, 34);
    this.tip(_p);
    // cabo: só puxa
    let F = 0;
    _d.subVectors(_p, this.hook);
    const L = _d.length();
    _d.divideScalar(L || 1);
    if (L > this.rope) F = Math.max(0, (L - this.rope) * 2.4e6 - this.hv.dot(_d) * 52000);
    F = Math.min(F, 620000);
    _w.copy(_d).multiplyScalar(F);
    _w.y -= HOOK * 9.81;
    _w.x += this.wind * 500 * Math.sin(this.t * 0.9);
    _w.z += this.wind * 420 * Math.cos(this.t * 0.7);
    // cintas
    for (const s of this.slings) {
      s.v.toWorld(s.at, _q);
      s.v.velAt(_q, _v);
      _d.subVectors(_q, this.hook);
      const l = _d.length();
      _d.divideScalar(l || 1);
      s.T = l > s.len ? clamp((l - s.len) * 1.1e6 + _v.sub(this.hv).dot(_d) * 26000, 0, 330000) : 0;
      if (s.T > 0) {
        _w.addScaledVector(_d, s.T);
        s.v.push(_q, _v.copy(_d).multiplyScalar(-s.T));
      }
    }
    this.hv.addScaledVector(_w, dt / HOOK).multiplyScalar(1 - Math.min(1, dt * 0.35));
    this.hook.addScaledVector(this.hv, dt);
    const gy = this.g.heightAt(this.hook.x, this.hook.z) + 0.4;
    if (this.hook.y < gy) {
      this.hook.y = gy;
      if (this.hv.y < 0) this.hv.y = 0;
    }
    const r = Math.hypot(_p.x - this.pos.x, _p.z - this.pos.z);
    this.moment += ((F * r) / (this.maxMoment * (1 - Math.min(0.5, this.roll * 6))) - this.moment) * Math.min(1, dt * 4);
    // patas: o lado da lança recebe quase tudo
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      this.leg(i, _q);
      const a = Math.atan2(_q.x - this.pos.x, _q.z - this.pos.z) - (this.yaw + this.swing);
      const N = 60000 + F * Math.max(0, 0.25 + 0.55 * Math.cos(a));
      const K = this.g.strength(_q.x, _q.z, this.pads ? 0.7 : 0.35);
      const want = clamp(N / (K * (this.pads ? 1.3 : 0.25)), 0, 0.5);
      if (want > this.sink[i]) this.sink[i] += (want - this.sink[i]) * Math.min(1, dt * 0.8);
      worst = Math.max(worst, this.sink[i]);
    }
    this.roll = worst / 6;
  }
  /** aponta a ponta da lança para (x,z) com o cabo em `rope`; devolve true quando chegou */
  auto(dt: number, x: number, z: number, hookY: number, k = 1): boolean {
    const dx = x - this.pos.x;
    const dz = z - this.pos.z;
    const ds = wrap(Math.atan2(dx, dz) - this.yaw - this.swing);
    const r = clamp(Math.hypot(dx, dz) + BOOM.back, 2.6, 17.6);
    // altura da ponta: 6 m acima do moitão pedido
    const h = Math.max(4.5, hookY + 3 - this.pos.y - BOOM.y);
    const ext = clamp(Math.hypot(r, h), BOOM.min + 0.4, BOOM.max);
    const lf = Math.acos(clamp(r / ext, 0.05, 0.98));
    const e = (v: number, w: number) => clamp(v / w, -1, 1) * k;
    this.tip(_p);
    const up = hookY - this.hook.y;
    this.step(dt, e(ds, 0.12), e(lf - this.luff, 0.08), e(ext - this.ext, 0.6), e(up, 0.5));
    return this.legs >= 1 && Math.abs(ds) < 0.03 && Math.abs(lf - this.luff) < 0.03 && Math.abs(ext - this.ext) < 0.3 && Math.abs(up) < 0.35;
  }
}
