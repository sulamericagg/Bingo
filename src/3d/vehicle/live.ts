/* ============================================================
 *  VEÍCULO × CHÃO VIVO — liga as rodas de body.ts à grade de src/3d/ground.
 *  Pneu, calibragem e corrente mudam a largura que apoia e o atrito. Plataformas (prancha,
 *  rampa, tora de ponte, balsa) entram por cima do chão e recebem o peso de volta.
 * ============================================================ */
import * as THREE from 'three';
import { newContact, type GroundField } from '../ground';
import type { DriveGround, Vehicle, WheelHit } from './body';

/** superfície móvel onde roda e gente pisam */
export interface Platform {
  /** altura do topo em (x,z) para quem está na altura y; NaN = fora dela */
  top(x: number, z: number, y: number): number;
  normal(out: THREE.Vector3): THREE.Vector3;
  mu: number;
  /** quem carrega a plataforma e quem puxa (não pisam nela) */
  skip?: Vehicle[];
  /** peso apoiado neste passo (N) */
  load?(x: number, z: number, F: number, dt: number): void;
}

const C = newContact();
const _f = new THREE.Vector3();
/** atrito no barro e no seco por tipo de pneu: estrada, misto, lama, lama com corrente */
const TY_WET = [0.72, 1, 1.34, 1.7];
const TY_DRY = [1.05, 1, 0.94, 0.84];

export class LiveDrive implements DriveGround {
  readonly platforms: Platform[] = [];
  private hitP: Platform | null = null;
  private cur: Vehicle | null = null;
  constructor(readonly g: GroundField) {}
  begin(v: Vehicle): void {
    this.cur = v;
  }

  private plat(x: number, z: number, y: number): number {
    this.hitP = null;
    let best = -1e9;
    for (const p of this.platforms) {
      if (p.skip && this.cur && p.skip.includes(this.cur)) continue;
      const t = p.top(x, z, y);
      // só vale o que está abaixo do cubo da roda (passar por baixo não gruda no teto)
      if (t === t && t <= y + 0.12 && t > best) {
        best = t;
        this.hitP = p;
      }
    }
    return best;
  }
  heightAt(x: number, z: number, y = 1e9): number {
    const h = this.g.heightAt(x, z);
    if (!this.platforms.length || y === 1e9) return h;
    const p = this.plat(x, z, y);
    if (p >= h - 0.02) return p;
    this.hitP = null;
    return h;
  }
  normalAt(x: number, z: number, out: THREE.Vector3, y = 1e9): THREE.Vector3 {
    this.heightAt(x, z, y);
    if (this.hitP) return this.hitP.normal(out);
    const d = 0.55;
    const g = this.g;
    return out.set(g.heightAt(x - d, z) - g.heightAt(x + d, z), 2 * d, g.heightAt(x, z - d) - g.heightAt(x, z + d)).normalize();
  }
  touch(v: Vehicle, i: number, x: number, z: number, o: WheelHit, dt: number): void {
    const s = v.spec;
    const w = s.wheels[i];
    this.heightAt(x, z, v.cpy[i] + w.r);
    const inp = v.input;
    const ty = inp.tyre ?? 1;
    if (this.hitP) {
      this.hitP.load?.(x, z, v.Fn[i], dt);
      o.mu = this.hitP.mu * s.grip * (s.tracked ? 1.15 : 1);
      o.wet = 0;
      o.sink = 0.014;
      return;
    }
    const a = -inp.steer * s.steerMax * w.steer;
    _f.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(v.q);
    const l = Math.hypot(_f.x, _f.z) || 1;
    // pneu murcho apoia mais largo; duro afunda mais
    const hw = (s.tyre ?? 0.25) * (s.tracked ? 1 : inp.pressure === 0 ? 1.32 : inp.pressure === 2 ? 0.9 : 1);
    this.g.press(x, z, _f.x / l, _f.z / l, hw, s.shoe ?? 0.12, w.r, v.Fn[i], v.speed, v.slip[i], dt, C);
    const wet = C.wet;
    const k = s.tracked ? 1.25 : TY_DRY[ty] + (TY_WET[ty] - TY_DRY[ty]) * Math.min(1, wet * 1.6);
    const p = s.tracked ? 1 : inp.pressure === 0 ? 0.97 + 0.18 * wet : inp.pressure === 2 ? 1.02 - 0.12 * wet : 1;
    o.mu = C.mu * s.grip * k * p;
    // garras da esteira cortam até o barro mole
    if (s.tracked) o.mu = Math.max(o.mu, 0.46);
    o.wet = wet;
    // parado e mole: continua assentando, então segura um pouco mais do que o sulco de agora
    o.sink = C.rr * (s.tracked ? 0.6 : inp.pressure === 0 ? 0.92 : 1);
    if (C.sink > v.sunk) v.sunk = C.sink;
  }
}

/** plataforma retangular presa a um corpo (assoalho da prancha, rampa, balsa) */
export class DeckPlatform implements Platform {
  skip?: Vehicle[];
  mu = 0.7;
  readonly m = new THREE.Matrix4();
  private inv = new THREE.Matrix4();
  private n = new THREE.Vector3(0, 1, 0);
  on = true;
  /** caixa local: x −hw..hw, z z0..z1, y do topo */
  constructor(
    public hw: number,
    public z0: number,
    public z1: number,
    public y: number,
  ) {}
  set(m: THREE.Matrix4): void {
    this.m.copy(m);
    this.inv.copy(m).invert();
    this.n.set(m.elements[4], m.elements[5], m.elements[6]).normalize();
  }
  top(x: number, z: number, y: number): number {
    if (!this.on || this.n.y < 0.3) return NaN;
    const e = this.m.elements;
    // plano: n·(p − p0) = 0
    const px = e[4] * this.y + e[12];
    const py = e[5] * this.y + e[13];
    const pz = e[6] * this.y + e[14];
    const t = py - (this.n.x * (x - px) + this.n.z * (z - pz)) / this.n.y;
    if (Math.abs(t - y) > 4) return NaN;
    const i = this.inv.elements;
    const lx = i[0] * x + i[4] * t + i[8] * z + i[12];
    const lz = i[2] * x + i[6] * t + i[10] * z + i[14];
    return Math.abs(lx) <= this.hw && lz >= this.z0 && lz <= this.z1 ? t : NaN;
  }
  normal(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.n);
  }
  load?: (x: number, z: number, F: number, dt: number) => void;
}
