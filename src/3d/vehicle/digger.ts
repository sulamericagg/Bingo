/* ============================================================
 *  ESCAVADEIRA — braço (casa, lança, braço, caçamba) sobre o chão vivo, sem tela.
 *  Ângulos iguais aos do modelo (models/excavator.ts): boomA sobe, armA fecha, bucketA enrola.
 *  `reach` resolve o braço por cinemática inversa; `cut` enche e derrama pelo ângulo da concha;
 *  `Scooper` faz o balde inteiro (pega aqui, despeja ali, mistura) enquanto alguém segura o botão.
 * ============================================================ */
import * as THREE from 'three';
import type { Fill, GroundField } from '../ground';
import type { Vehicle } from './body';

export const ARM = { px: 0, py: 0.95, pz: 1.2, L1: 4.6, L2: 2.7, tipY: -0.36, tipZ: 1.288 };
const LIM = { boom: [-0.55, 1.05], arm: [0.35, 2.55], bucket: [-0.75, 2.45] } as const;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const to = (v: number, t: number, d: number) => (Math.abs(t - v) <= d ? t : v + Math.sign(t - v) * d);
const _l = new THREE.Vector3();
const _qi = new THREE.Quaternion();

/** chão onde ela trabalha (o vivo ou um de mentira) e a máquina embaixo do braço */
export type Soil = Pick<GroundField, 'heightAt' | 'dig' | 'pour' | 'stir' | 'tamp' | 'out'>;
export type Base = Pick<Vehicle, 'pos' | 'q' | 'yaw' | 'toWorld'>;
export class Digger {
  swing = 0;
  boomA = 0.62;
  armA = 2.1;
  bucketA = 1.5;
  vol = 0;
  readonly fill: Fill = { wet: 0.2, sand: 0, grav: 0 };
  readonly cap = 1.9;
  /** meia largura da concha (m) */
  readonly hw = 0.62;
  /** 0..1 dentes dentro da terra / despejando (som, partículas) */
  bury = 0;
  pouring = 0;
  /** movimento hidráulico 0..1 */
  hyd = 0;
  onChunk: ((x: number, y: number, z: number, k: number, dump: boolean) => void) | null = null;
  constructor(
    readonly v: Base,
    readonly g: Soil,
  ) {}

  headYaw(): number {
    return this.v.yaw() + this.swing;
  }
  /** inclinação da concha no plano do braço */
  get pitch(): number {
    return this.boomA - this.armA - this.bucketA;
  }
  /** ponto (alcance r, altura y) do plano do braço → mundo */
  private plane(r: number, y: number, out: THREE.Vector3): THREE.Vector3 {
    const s = Math.sin(this.swing);
    const c = Math.cos(this.swing);
    _l.set(s * r, y, c * r);
    return this.v.toWorld(_l, out);
  }
  pivot(out: THREE.Vector3): THREE.Vector3 {
    const a = this.boomA;
    const b = a - this.armA;
    return this.plane(ARM.pz + ARM.L1 * Math.cos(a) + ARM.L2 * Math.cos(b), ARM.py + ARM.L1 * Math.sin(a) + ARM.L2 * Math.sin(b), out);
  }
  tip(out: THREE.Vector3): THREE.Vector3 {
    const a = this.boomA;
    const b = a - this.armA;
    const p = this.pitch;
    const r = ARM.pz + ARM.L1 * Math.cos(a) + ARM.L2 * Math.cos(b) + ARM.tipZ * Math.cos(p) - ARM.tipY * Math.sin(p);
    const y = ARM.py + ARM.L1 * Math.sin(a) + ARM.L2 * Math.sin(b) + ARM.tipZ * Math.sin(p) + ARM.tipY * Math.cos(p);
    return this.plane(r, y, out);
  }
  /** alavancas −1..1 */
  manual(dt: number, sw: number, boom: number, arm: number, bucket: number): void {
    const s = [this.swing, this.boomA, this.armA, this.bucketA];
    const res = this.vol < this.cap ? 1 - 0.5 * Math.min(1, this.bury / 0.6) : 1;
    this.swing += sw * dt * 0.95 * (this.bury > 0.25 ? 0.35 : 1);
    this.boomA = clamp(this.boomA + boom * dt * 0.62 * (boom < 0 ? res : 1), LIM.boom[0], LIM.boom[1]);
    this.armA = clamp(this.armA + arm * dt * 0.95 * res, LIM.arm[0], LIM.arm[1]);
    this.bucketA = clamp(this.bucketA + bucket * dt * 1.6 * res, LIM.bucket[0], LIM.bucket[1]);
    this.moved(dt, s);
  }
  private moved(dt: number, s: number[]): void {
    const mv = (Math.abs(this.swing - s[0]) * 0.9 + Math.abs(this.boomA - s[1]) * 1.4 + Math.abs(this.armA - s[2]) + Math.abs(this.bucketA - s[3]) * 0.6) / Math.max(1e-3, dt);
    this.hyd += (Math.min(1, mv / 1.4) - this.hyd) * Math.min(1, dt * 8);
  }
  /** leva a ponta dos dentes para o ponto do mundo com a concha em `pitch`; k = pressa. true = chegou */
  reach(dt: number, x: number, y: number, z: number, pitch: number, k = 1, swingFirst = false): boolean {
    const old = [this.swing, this.boomA, this.armA, this.bucketA];
    _qi.copy(this.v.q).invert();
    _l.set(x, y, z).sub(this.v.pos).applyQuaternion(_qi);
    const yaw = Math.atan2(_l.x, _l.z);
    const r = Math.hypot(_l.x, _l.z);
    const ds = wrap(yaw - this.swing);
    this.swing += clamp(ds, -1.35 * k * dt, 1.35 * k * dt) * Math.min(1, 0.35 + Math.abs(ds) * 3);
    const near = Math.abs(ds) < 0.05;
    let ok = near;
    if (!swingFirst || Math.abs(ds) < 0.5) {
      // pino da concha: ponta menos o braço da própria concha
      const wr = r - (ARM.tipZ * Math.cos(pitch) - ARM.tipY * Math.sin(pitch)) - ARM.pz;
      const wy = _l.y - (ARM.tipZ * Math.sin(pitch) + ARM.tipY * Math.cos(pitch)) - ARM.py;
      const d = clamp(Math.hypot(wr, wy), 2.45, ARM.L1 + ARM.L2 - 0.12);
      const base = Math.atan2(wy, wr);
      const A = Math.acos(clamp((ARM.L1 * ARM.L1 + d * d - ARM.L2 * ARM.L2) / (2 * ARM.L1 * d), -1, 1));
      const E = Math.acos(clamp((ARM.L1 * ARM.L1 + ARM.L2 * ARM.L2 - d * d) / (2 * ARM.L1 * ARM.L2), -1, 1));
      const boom = clamp(base + A, LIM.boom[0], LIM.boom[1]);
      const arm = clamp(Math.PI - E, LIM.arm[0], LIM.arm[1]);
      this.boomA = to(this.boomA, boom, dt * 0.85 * k);
      this.armA = to(this.armA, arm, dt * 1.25 * k);
      const bk = clamp(this.boomA - this.armA - pitch, LIM.bucket[0], LIM.bucket[1]);
      this.bucketA = to(this.bucketA, bk, dt * 2.4 * k);
      ok = near && Math.abs(this.boomA - boom) < 0.03 && Math.abs(this.armA - arm) < 0.04 && Math.abs(this.bucketA - bk) < 0.08;
    }
    this.moved(dt, old);
    return ok;
  }
  /** posição de estrada: braço recolhido em cima da máquina. true = chegou */
  fold(dt: number): boolean {
    const old = [this.swing, this.boomA, this.armA, this.bucketA];
    this.swing = wrap(this.swing);
    this.swing = to(this.swing, 0, dt * 1.2);
    this.boomA = to(this.boomA, 0.1, dt * 0.7);
    this.armA = to(this.armA, 2.4, dt * 1.1);
    this.bucketA = to(this.bucketA, 1.2, dt * 1.6);
    this.moved(dt, old);
    return Math.abs(this.swing) < 0.02 && Math.abs(this.armA - 2.4) < 0.03 && Math.abs(this.boomA - 0.1) < 0.03;
  }
  private acc = 0;
  /** corta e derrama pelo ângulo da concha; devolve m³ que entraram (−: que saíram) */
  cut(dt: number, rate = 1): number {
    const T = _a;
    this.tip(T);
    const gy = this.g.heightAt(T.x, T.z);
    this.bury = clamp((gy - T.y) / 0.5, 0, 1);
    const mouth = Math.cos(this.pitch); // >0,3: boca para baixo
    this.pouring = 0;
    if (this.bury > 0.04 && this.vol < this.cap && mouth < 0.75) {
      const yaw = this.headYaw();
      const sx = Math.cos(yaw);
      const sz = -Math.sin(yaw);
      let got = 0;
      const budget = Math.min(this.cap - this.vol, 1.5 * rate * dt);
      for (const o of [-0.4, 0, 0.4]) {
        const q = this.g.dig(T.x + sx * o, T.y, T.z + sz * o, 0.42, (budget - got) / (o === 0.4 ? 1 : 2));
        if (q <= 0) continue;
        const f = q / (this.vol + got + q);
        this.fill.wet += (this.g.out.wet - this.fill.wet) * f;
        this.fill.sand += (this.g.out.sand - this.fill.sand) * f;
        this.fill.grav += (this.g.out.grav - this.fill.grav) * f;
        got += q;
      }
      this.vol += got;
      this.acc += got;
      if (this.acc > 0.08) {
        this.acc = 0;
        this.onChunk?.(T.x, gy + 0.1, T.z, 0.6, false);
      }
      return got;
    }
    if (mouth > 0.3 && this.vol > 0) {
      const q = Math.min(this.vol, dt * 2.6 * rate * clamp((mouth - 0.3) * 3, 0.3, 1));
      this.plane(ARM.pz + ARM.L1 * Math.cos(this.boomA) + ARM.L2 * Math.cos(this.boomA - this.armA) + 0.75, 0, _b);
      this.g.pour(_b.x, _b.z, q, 1.6, this.fill);
      this.vol -= q;
      if (this.vol < 1e-3) this.vol = 0;
      this.pouring = 1;
      this.acc += q;
      if (this.acc > 0.05) {
        this.acc = 0;
        this.onChunk?.(_b.x, T.y, _b.z, 1, true);
      }
      return -q;
    }
    return 0;
  }
}
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

export interface Scoop {
  /** de onde pega (centro e raio do monte) */
  from: { x: number; z: number; r: number };
  to: { x: number; z: number };
  /** misturar depois de despejar */
  stir?: boolean;
}

/** um balde completo; chame `run` enquanto o botão estiver seguro */
export class Scooper {
  phase = 0;
  private t = 0;
  private px = 0;
  private pz = 0;
  private py = 0;
  constructor(readonly d: Digger) {}
  reset(): void {
    this.phase = this.t = 0;
  }
  private go(p: number): void {
    this.phase = p;
    this.t = 0;
  }
  /** ponto do monte mais fácil de pegar: o mais alto ao alcance, do lado de cá */
  private aim(j: Scoop): boolean {
    const g = this.d.g;
    const v = this.d.v.pos;
    let best = -1e9;
    for (let a = 0; a < 12; a++)
      for (const k of [0.1, 0.4, 0.7]) {
        const x = j.from.x + Math.cos((a / 12) * 6.283) * j.from.r * k;
        const z = j.from.z + Math.sin((a / 12) * 6.283) * j.from.r * k;
        const D = Math.hypot(x - v.x, z - v.z);
        if (D < 4.3 || D > 8.3) continue;
        const s = g.heightAt(x, z) - Math.max(0, D - 7) * 0.8;
        if (s > best) {
          best = s;
          this.px = x;
          this.pz = z;
        }
      }
    if (best < -1e8) return false;
    this.py = g.heightAt(this.px, this.pz);
    return true;
  }
  /** 0 = trabalhando, 1 = balde entregue, −1 = fora de alcance */
  run(dt: number, j: Scoop, k = 1): 0 | 1 | -1 {
    const d = this.d;
    const g = d.g;
    const v = d.v.pos;
    this.t += dt * k;
    const ux = this.px - v.x;
    const uz = this.pz - v.z;
    const L = Math.hypot(ux, uz) || 1;
    // ponto ao longo da linha máquina → monte, e metros para lá do centro
    const at = (e: number) => _c.set(this.px + (ux / L) * e, 0, this.pz + (uz / L) * e);
    if (this.phase === 0) {
      if (d.vol > d.cap * 0.5) this.go(4);
      else {
        if (!this.aim(j)) return -1;
        this.go(1);
      }
      return 0;
    }
    if (this.phase === 1) {
      at(0.5);
      if (d.reach(dt, _c.x, this.py + 0.75, _c.z, -1.05, k, true) || this.t > 5) this.go(2);
      d.cut(dt, k);
      return 0;
    }
    if (this.phase === 2) {
      // entra e puxa na direção da máquina, enrolando
      const e = Math.min(1, this.t / 1.7);
      at(0.5 - 1.7 * e);
      d.reach(dt, _c.x, this.py - 0.5 * Math.sin(Math.min(1, e * 2.2) * 1.57) + 0.1 * e, _c.z, -1.15 - 0.95 * e, 1.3 * k);
      d.cut(dt, k);
      if (d.vol >= d.cap - 0.01 || this.t > 2.1) this.go(3);
      return 0;
    }
    if (this.phase === 3) {
      at(-0.9);
      if (d.reach(dt, _c.x, this.py + 1.5, _c.z, -2.75, 1.2 * k) || this.t > 1.5) this.go(d.vol > 0.12 ? 4 : 0);
      return 0;
    }
    const gy = g.heightAt(j.to.x, j.to.z);
    if (this.phase === 4) {
      if (d.reach(dt, j.to.x, gy + 1.75, j.to.z, -2.75, k, false) || this.t > 6) this.go(5);
      return 0;
    }
    if (this.phase === 5) {
      d.reach(dt, j.to.x, gy + 1.5, j.to.z, -0.7, 1.3 * k);
      d.cut(dt, k);
      if (d.vol <= 0 || this.t > 4) this.go(j.stir ? 6 : 8);
      return 0;
    }
    if (this.phase === 6) {
      // mistura: dentes para baixo, vai e volta
      const e = this.t / 1.6;
      const D = Math.hypot(j.to.x - v.x, j.to.z - v.z) || 1;
      const w = Math.cos(e * 6.283) * 0.8;
      const x = j.to.x + ((j.to.x - v.x) / D) * w;
      const z = j.to.z + ((j.to.z - v.z) / D) * w;
      d.reach(dt, x, gy - 0.28, z, -1.35, 1.5 * k);
      d.tip(_a);
      if (_a.y < g.heightAt(_a.x, _a.z) + 0.12) {
        g.stir(_a.x, _a.z, 1.75, Math.min(1, dt * 2.6 * k));
        d.bury = 0.6;
        d.onChunk?.(_a.x, gy, _a.z, 0.25, false);
      }
      if (this.t > 2.1) this.go(7);
      return 0;
    }
    if (this.phase === 7) {
      // costas da concha: aperta
      d.reach(dt, j.to.x, gy + 0.05, j.to.z, -2.2, 1.5 * k);
      g.tamp(j.to.x, j.to.z, 1.5, Math.min(1, dt * 1.1 * k));
      if (this.t > 0.7) this.go(8);
      return 0;
    }
    if (d.reach(dt, j.to.x, gy + 1.5, j.to.z, -1.6, 1.4 * k) || this.t > 1) {
      this.go(0);
      return 1;
    }
    return 0;
  }
}
