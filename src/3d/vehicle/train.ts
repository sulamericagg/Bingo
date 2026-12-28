/* ============================================================
 *  VEÍCULO COMUM — COMPOSIÇÃO: cavalo + reboques como corpos rígidos presos na 5ª roda.
 *  O pino é um vínculo de verdade (impulso 3×3 entre os dois corpos): o peso da carreta cai no
 *  eixo de tração, a carreta empurra na descida, corta a curva e tomba junto quando tomba.
 * ============================================================ */
import * as THREE from 'three';
import type { DriveGround, Vehicle } from './body';

export interface Link {
  v: Vehicle;
  /** pino no corpo da frente e no próprio reboque (locais) */
  front: THREE.Vector3;
  pin: THREE.Vector3;
  on: boolean;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _ra = new THREE.Vector3();
const _rb = new THREE.Vector3();
const _j = new THREE.Vector3();
const _c = new THREE.Vector3();
const _e = new THREE.Vector3();
const _M = new THREE.Matrix3();
const _fa = new THREE.Vector3();
const _ub = new THREE.Vector3();
const _sa = new THREE.Vector3();
const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

/** impulso que iguala a velocidade dos pontos a (corpo A) e b (corpo B); bias puxa um ponto no outro */
export function solvePoint(A: Vehicle, B: Vehicle | null, a: THREE.Vector3, b: THREE.Vector3, bias: number): void {
  A.velAt(a, _va);
  if (B) B.velAt(b, _vb);
  else _vb.set(0, 0, 0);
  _j.subVectors(_vb, _va).addScaledVector(_c.subVectors(b, a), bias);
  // K = (1/mA + 1/mB)·1 − [rA]IA⁻¹[rA] − [rB]IB⁻¹[rB], coluna por coluna
  const m = _M.elements;
  const im = 1 / A.mass + (B ? 1 / B.mass : 0);
  _ra.subVectors(a, A.pos);
  if (B) _rb.subVectors(b, B.pos);
  for (let i = 0; i < 3; i++) {
    A.invInertia(_c.crossVectors(_ra, AX[i]), _e).cross(_ra);
    let x = _e.x;
    let y = _e.y;
    let z = _e.z;
    if (B) {
      B.invInertia(_c.crossVectors(_rb, AX[i]), _e).cross(_rb);
      x += _e.x;
      y += _e.y;
      z += _e.z;
    }
    m[i * 3] = x + (i === 0 ? im : 0);
    m[i * 3 + 1] = y + (i === 1 ? im : 0);
    m[i * 3 + 2] = z + (i === 2 ? im : 0);
  }
  _j.applyMatrix3(_M.invert());
  A.impulse(a, _j);
  B?.impulse(b, _j, -1);
}

export class Train {
  readonly links: Link[] = [];
  /** vínculos extras resolvidos junto (guincho preso etc.) */
  readonly extra: ((dt: number) => void)[] = [];
  constructor(readonly head: Vehicle) {}

  attach(v: Vehicle, front: THREE.Vector3, pin: THREE.Vector3): Link {
    const l: Link = { v, front, pin, on: true };
    this.links.push(l);
    return l;
  }
  /** corpo que puxa o reboque i */
  private lead(i: number): Vehicle {
    return i === 0 ? this.head : this.links[i - 1].v;
  }
  /** põe os reboques alinhados atrás do cavalo */
  align(T: DriveGround, yaw?: number): void {
    for (let i = 0; i < this.links.length; i++) {
      const l = this.links[i];
      const A = this.lead(i);
      const y = yaw ?? A.yaw();
      A.toWorld(l.front, _a);
      l.v.place(_a.x - Math.sin(y) * l.pin.z, _a.z - Math.cos(y) * l.pin.z, y, T);
      l.v.toWorld(l.pin, _b);
      l.v.pos.add(_c.subVectors(_a, _b));
    }
  }
  /** ângulo da 1ª articulação (rad, + = reboque à esquerda) */
  bend(i = 0): number {
    const l = this.links[i];
    if (!l) return 0;
    const d = this.lead(i).yaw() - l.v.yaw();
    return Math.atan2(Math.sin(d), Math.cos(d));
  }
  get mass(): number {
    let m = this.head.mass;
    for (const l of this.links) if (l.on) m += l.v.mass;
    return m;
  }

  step(dt: number, T: DriveGround, controlled: boolean): void {
    const h = this.head;
    if (!controlled && h.asleep && !this.extra.length) return;
    for (const l of this.links) {
      // freio e freio de mão passam para o reboque
      if (l.on) {
        l.v.input.brake = h.gear < 0 ? h.input.gas : h.input.brake;
        l.v.input.hand = h.input.hand;
        l.v.input.gas = 0;
        l.v.input.steer = 0;
        l.v.input.tyre = h.input.tyre;
        l.v.input.pressure = h.input.pressure;
        l.v.gear = 0;
        l.v.asleep = false;
      }
    }
    h.forces(dt, T, controlled);
    for (const l of this.links) if (l.on || !l.v.asleep) l.v.forces(dt, T, l.on);
    for (let k = 0; k < 5; k++) {
      h.resist(dt, 0.2);
      for (const l of this.links) if (l.on || !l.v.asleep) l.v.resist(dt, 0.2);
      for (const f of this.extra) f(dt);
      for (let i = 0; i < this.links.length; i++) {
        const l = this.links[i];
        if (!l.on) continue;
        const A = this.lead(i);
        A.toWorld(l.front, _a);
        l.v.toWorld(l.pin, _b);
        solvePoint(A, l.v, _a, _b, 0.18 / dt);
      }
    }
    for (let i = 0; i < this.links.length; i++) {
      const l = this.links[i];
      if (!l.on) continue;
      const A = this.lead(i);
      // a mesa da 5ª roda não deixa a carreta girar em volta do próprio comprimento
      _fa.set(0, 0, 1).applyQuaternion(A.q);
      _sa.set(1, 0, 0).applyQuaternion(A.q);
      _ub.set(0, 1, 0).applyQuaternion(l.v.q);
      const roll = _ub.dot(_sa) * Math.cos(this.bend(i));
      const w = _c.subVectors(l.v.ang, A.ang).dot(_fa);
      const I = Math.min(A.mass, l.v.mass) * 1.1;
      const L = (roll * 26 - w * 5) * I * dt;
      l.v.spinBy(_c.copy(_fa).multiplyScalar(L));
      A.spinBy(_c.copy(_fa).multiplyScalar(-L));
      // limite da articulação: a cabine encosta na carreta
      const b = this.bend(i);
      if (Math.abs(b) > 1.25) {
        const wy = l.v.ang.y - A.ang.y;
        const M = Math.sign(b) * (Math.abs(b) - 1.25) * 60 - wy * 4;
        l.v.spinBy(_c.set(0, M * I * dt * 4, 0));
        A.spinBy(_c.set(0, -M * I * dt * 4, 0));
      }
    }
    h.move(dt, controlled);
    for (const l of this.links) if (l.on || !l.v.asleep) l.v.move(dt, l.on);
  }
}
