/* ============================================================
 *  PESO E MACIEZ — a física (Rig) anda em passos fixos; aqui ela ganha molas por eixo, cabine e cabeça que
 *  balançam, carreta que inclina, e o desenho sai interpolado entre dois passos: liso em qualquer taxa de quadros.
 *    const f = new Feel(rig, road, { front: 4.3, rear: [0.65, -0.65] });
 *    f.advance(dt, (h) => rig.step(h, comandos));     // quantos passos couberem
 *    f.pose(-1) → caminhão;  f.pose(0…) → carretas;   f.apply(caminhão, carretas)
 * ============================================================ */
import * as THREE from 'three';
import type { Rig, RigRoad } from './rig';
import { Mount, Sprung } from './sway';

export const STEP = 1 / 120;
/** campos por corpo: x y z rumo inclinação · corpo nas molas (y, inclinação, giro) · roda */
const F = 9;
const EXTRA = 6;
/** relevo miúdo do piso (m): emenda, ondulação e, fora do asfalto, buraco */
export function rough(s: number, lat: number, off: number): number {
  const a = 0.0028 * Math.sin(s * 1.31 + lat * 2.1) + 0.0022 * Math.sin(s * 3.77 + lat * 4.7 + 1.3) + 0.004 * Math.sin(s * 0.39 + lat);
  // remendo de vez em quando: um degrau macio
  const q = s / 37 + Math.floor(lat) * 0.31;
  const f = q - Math.floor(q);
  const h = Math.sin(Math.floor(q) * 12.9898) * 43758.5453;
  const on = h - Math.floor(h) > 0.72 && f < 0.05 ? 0.012 * Math.sin((f / 0.05) * Math.PI) : 0;
  return a + on + (off > 0 ? Math.min(1, off) * (0.035 * Math.sin(s * 2.3 + lat * 1.7) + 0.05 * Math.sin(s * 0.93 - lat)) : 0);
}
export interface FeelSpec {
  /** eixos do cavalo (z) */
  front: number;
  rear: number[];
  /** eixos da carreta, em volta do eixo dela (z) */
  bogie?: number[];
  /** onde a cabine gira (y, z) */
  cab?: [number, number];
}
const p2 = { s: 0, lat: 0 };
const o5 = [0, 0, 0, 0, 0];
export class Feel {
  readonly chassis: Sprung;
  readonly cab = new Mount(1.25, 0.2, 0.0068, 0.05);
  readonly head = new Mount(1.9, 0.34, 0.0036, 0.04);
  readonly carts: Sprung[] = [];
  /** passo atual e o anterior, lado a lado */
  private a: Float64Array;
  private b: Float64Array;
  private left = 0;
  private L = new Float64Array(8);
  private R = new Float64Array(8);
  private jolt = 0;
  private vy = 0;
  /** 0..1 entre o passo anterior e o atual */
  k = 1;
  readonly steer = { v: 0 };
  constructor(
    readonly rig: Rig,
    private road: RigRoad,
    private o: FeelSpec,
  ) {
    this.chassis = new Sprung({ axles: [o.front, ...o.rear], cg: 1.9, h: 1.25, hz: 1.75, damp: 0.24, hw: 1, bar: 1.7 });
    for (const u of rig.tl) this.carts.push(new Sprung({ axles: [u.len, ...(o.bogie ?? [1.25, 0, -1.25])], cg: u.len * 0.45, h: 2, hz: 1.55, damp: 0.2, hw: 1, bar: 1.6 }));
    const n = (1 + rig.tl.length) * F + EXTRA;
    this.a = new Float64Array(n);
    this.b = new Float64Array(n);
    this.snap();
  }
  /** pose nova sem deslizar até ela (partida, guincho) */
  snap(): void {
    this.write(this.b);
    this.a.set(this.b);
    this.left = 0;
    this.k = 1;
  }
  /** anda o tempo do quadro em passos fixos; muito atraso é jogado fora (não acumula) */
  advance(dt: number, step: (h: number) => void): number {
    this.left = Math.min(this.left + dt, STEP * 14);
    let n = 0;
    while (this.left >= STEP) {
      this.left -= STEP;
      step(STEP);
      this.sway(STEP);
      const q = this.a;
      this.a = this.b;
      this.b = q;
      this.write(q);
      n++;
    }
    this.k = this.left / STEP;
    return n;
  }
  private under(u: { x: number; z: number; y: number; yaw: number; pitch: number }, axles: number[], from: number): void {
    const { road, rig } = this;
    const sx = Math.sin(u.yaw);
    const cz = Math.cos(u.yaw);
    const slope = -Math.tan(u.pitch);
    for (let i = 0; i < axles.length; i++) {
      const z = axles[i];
      for (const side of [1, -1]) {
        const x = u.x + sx * z + cz * side;
        const w = u.z + cz * z - sx * side;
        road.project(x, w, rig.s - from + z, p2);
        road.sample(p2.s, o5);
        const off = road.pad?.(p2.s, p2.lat) ? 0 : Math.abs(p2.lat) - road.half - 0.4;
        const h = Math.abs(rig.v) < 0.05 && off <= 0 ? 0 : rough(p2.s, p2.lat, off);
        const y = road.ground(p2.s, p2.lat, o5[1]) + h - (u.y + slope * z);
        (side > 0 ? this.L : this.R)[i] = Math.max(-0.4, Math.min(0.4, y));
      }
    }
  }
  private sway(h: number): void {
    const { rig, chassis: C } = this;
    const load = rig.coupled ? rig.loadT : 0;
    C.mass = 1 + Math.min(1, load / 40);
    this.under(rig.tr, C.o.axles, 0);
    C.step(h, rig.ax, rig.ay, this.L, this.R);
    // o que chega na cabine: o chassi embaixo dela
    const y = C.y - C.pitch * this.o.front;
    const vy = (y - this.vy) / h;
    this.vy = y;
    const acc = Math.max(-25, Math.min(25, (vy - this.jolt) / h));
    this.jolt = vy;
    this.cab.step(h, rig.ax, rig.ay, acc * 0.6);
    this.head.step(h, rig.ax, rig.ay, acc * 0.4);
    let back = 0;
    let py = C.y - C.pitch * 0.35;
    let pr = C.roll;
    for (let i = 0; i < rig.tl.length; i++) {
      const u = rig.tl[i];
      const S = this.carts[i];
      back += u.len;
      S.mass = 1 + Math.min(1.6, load / rig.tl.length / 18);
      this.under(u, S.o.axles, back);
      // a frente da carreta apoia na 5ª roda: recebe o que o de lá faz
      this.L[0] = py + pr * 0.6;
      this.R[0] = py - pr * 0.6;
      S.step(h, rig.coupled ? rig.ax : 0, rig.coupled ? rig.ay : 0, this.L, this.R);
      py = S.y;
      pr = S.roll;
    }
  }
  private write(q: Float64Array): void {
    const { rig } = this;
    for (let i = -1; i < rig.tl.length; i++) {
      const u = i < 0 ? rig.tr : rig.tl[i];
      const S = i < 0 ? this.chassis : this.carts[i];
      const j = (i + 1) * F;
      q[j] = u.x;
      q[j + 1] = u.y;
      q[j + 2] = u.z;
      q[j + 3] = u.yaw;
      q[j + 4] = u.pitch;
      q[j + 5] = S.y;
      q[j + 6] = S.pitch;
      q[j + 7] = S.roll;
      q[j + 8] = u.spin;
    }
    const e = (1 + rig.tl.length) * F;
    q[e] = this.cab.y;
    q[e + 1] = this.cab.pitch;
    q[e + 2] = this.cab.roll;
    q[e + 3] = this.head.y;
    q[e + 4] = this.head.pitch;
    q[e + 5] = this.head.roll;
  }
  /** valor desenhado agora: corpo −1 = caminhão, 0… = carretas; campo na ordem de cima */
  at(body: number, f: number): number {
    const i = (body + 1) * F + f;
    return this.a[i] + (this.b[i] - this.a[i]) * this.k;
  }
  /** cabine (0–2) e cabeça (3–5) */
  extra(f: number): number {
    return this.at(this.rig.tl.length, f);
  }
  /** põe tudo na cena: raiz no chão, corpo nas molas, cabine e rodas */
  apply(t: { root: THREE.Object3D; body: THREE.Object3D; cab: THREE.Object3D; wheels: { o: THREE.Object3D; steer: boolean }[] }, carts: { root: THREE.Object3D; body?: THREE.Object3D; wheels: THREE.Object3D[] }[]): void {
    const { rig } = this;
    t.root.position.set(this.at(-1, 0), this.at(-1, 1), this.at(-1, 2));
    t.root.rotation.set(this.at(-1, 4), this.at(-1, 3), 0, 'YXZ');
    lean(t.body, 0.9, 1.9, this.at(-1, 5), this.at(-1, 6), this.at(-1, 7));
    const [cy, cz] = this.o.cab ?? [1.15, 3.6];
    lean(t.cab, cy, cz, this.extra(0), this.extra(1), this.extra(2));
    this.steer.v += (rig.steer - this.steer.v) * 0.35;
    const delta = -this.steer.v * (0.62 / (1 + Math.max(0, rig.v) * 0.09));
    const sp = this.at(-1, 8);
    for (const w of t.wheels) w.o.rotation.set(sp, w.steer ? delta : 0, 0, 'YXZ');
    for (let i = 0; i < carts.length; i++) {
      const c = carts[i];
      c.root.position.set(this.at(i, 0), this.at(i, 1), this.at(i, 2));
      c.root.rotation.set(this.at(i, 4), this.at(i, 3), 0, 'YXZ');
      if (c.body) lean(c.body, 1.0, rig.tl[i].len * 0.45, this.at(i, 5), this.at(i, 6), this.at(i, 7));
      const q = this.at(i, 8);
      for (const w of c.wheels) w.rotation.x = q;
    }
  }
}
/** inclina em volta de um ponto (y, z) do corpo, e sobe */
function lean(o: THREE.Object3D, py: number, pz: number, y: number, pitch: number, roll: number): void {
  o.rotation.set(pitch, 0, roll);
  // ângulos pequenos: a conta de primeira ordem basta
  o.position.set(roll * py, y + pitch * pz, -pitch * py);
}
