/* ============================================================
 *  PESO E MACIEZ — a física (Rig) anda em passos fixos; aqui ela ganha molas por eixo, cabine e cabeça que
 *  balançam, carreta que inclina, e o desenho sai interpolado entre dois passos: liso em qualquer taxa de quadros.
 *    const f = new Feel(rig, road, { front: 4.3, rear: [0.65, -0.65] });
 *    f.advance(dt, (h) => rig.step(h, comandos));     // quantos passos couberem
 *    f.pose(-1) → caminhão;  f.pose(0…) → carretas;   f.apply(caminhão, carretas)
 * ============================================================ */
import * as THREE from 'three';
import { LOCK, type Rig, type RigRoad } from './rig';
import { Mount, Sprung } from './sway';

export const STEP = 1 / 120;
/** campos por corpo: x y z rumo inclinação · corpo nas molas (y, inclinação, giro) · roda */
const F = 10;
const EXTRA = 8;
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
  readonly cab = new Mount(1.12, 0.17, 0.0105, 0.08);
  readonly head = new Mount(1.9, 0.3, 0.0042, 0.045);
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
  /** carga líquida na carreta (0 = não, 1 = tanque cheio): corre para fora da curva e para a frente na freada, e volta balançando */
  liquid = 0;
  private wave = [0, 0, 0, 0];
  constructor(
    readonly rig: Rig,
    private road: RigRoad,
    private o: FeelSpec,
  ) {
    this.chassis = new Sprung({ axles: [o.front, ...o.rear], cg: 1.9, h: 1.25, hz: 1.5, damp: 0.2, hw: 1, bar: 1.35 });
    for (const u of rig.tl) this.carts.push(new Sprung({ axles: [u.len, ...(o.bogie ?? [1.25, 0, -1.25])], cg: u.len * 0.45, h: 2, hz: 1.32, damp: 0.17, hw: 1, bar: 1.2 }));
    const n = (1 + rig.tl.length) * F + EXTRA;
    this.a = new Float64Array(n);
    this.b = new Float64Array(n);
    this.snap();
  }
  /** pose nova sem deslizar até ela (partida, guincho) */
  snap(): void {
    this.wave.fill(0);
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
  /** altura de cada roda em cima da mola (eixo × lado), por corpo: a roda sobe na lombada, o corpo vem depois */
  readonly hub: number[][] = [];
  private under(u: { x: number; z: number; y: number; yaw: number; pitch: number; roll: number }, axles: number[], from: number, body: number): void {
    const hub = (this.hub[body] ??= []);
    const tilt = Math.tan(u.roll);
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
        const y = Math.max(-0.4, Math.min(0.4, road.ground(p2.s, p2.lat, o5[1]) + h - (u.y + slope * z + tilt * side)));
        (side > 0 ? this.L : this.R)[i] = y;
        const q = i * 2 + (side > 0 ? 0 : 1);
        hub[q] = (hub[q] ?? 0) + (Math.max(-0.12, Math.min(0.14, y)) - (hub[q] ?? 0)) * 0.3;
      }
    }
  }
  private sway(h: number): void {
    const { rig, chassis: C } = this;
    const load = rig.coupled ? rig.loadT : 0;
    C.mass = 1 + Math.min(1, load / 40);
    this.under(rig.tr, C.o.axles, 0, 0);
    C.step(h, rig.ax, rig.ay, this.L, this.R);
    // o que chega na cabine: o chassi embaixo dela
    const y = C.y - C.pitch * this.o.front;
    const vy = (y - this.vy) / h;
    this.vy = y;
    const acc = Math.max(-25, Math.min(25, (vy - this.jolt) / h));
    this.jolt = vy;
    this.cab.step(h, rig.ax, rig.ay, acc * 0.6);
    this.head.step(h, rig.ax, rig.ay, acc * 0.4);
    const w = this.wave;
    if (this.liquid > 0 && rig.coupled) {
      // duas ondas lentas (0,42 Hz), quase sem freio: [comprido, lado, velocidades]
      const o = 2.64;
      w[2] += (o * o * (rig.ax - w[0]) - 0.32 * o * w[2]) * h;
      w[3] += (o * o * (rig.ay - w[1]) - 0.32 * o * w[3]) * h;
      w[0] += w[2] * h;
      w[1] += w[3] * h;
    } else w.fill(0);
    const surge = w[0] * this.liquid * 0.7;
    const heel = w[1] * this.liquid * 1.6;
    let back = 0;
    let py = C.y - C.pitch * 0.35;
    let pr = C.roll;
    for (let i = 0; i < rig.tl.length; i++) {
      const u = rig.tl[i];
      const S = this.carts[i];
      back += u.len;
      S.mass = 1 + Math.min(1.6, load / rig.tl.length / 18);
      this.under(u, S.o.axles, back, i + 1);
      // a frente da carreta apoia na 5ª roda: recebe o que o de lá faz
      this.L[0] = py + pr * 0.6;
      this.R[0] = py - pr * 0.6;
      S.step(h, rig.coupled ? rig.ax + surge : 0, rig.coupled ? rig.ay + heel : 0, this.L, this.R);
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
      q[j + 9] = u.roll;
    }
    const e = (1 + rig.tl.length) * F;
    q[e] = this.cab.y;
    q[e + 1] = this.cab.pitch;
    q[e + 2] = this.cab.roll;
    q[e + 3] = this.head.y;
    q[e + 4] = this.head.pitch;
    q[e + 5] = this.head.roll;
    q[e + 6] = rig.steer;
    q[e + 7] = rig.delta;
  }
  /** valor desenhado agora: corpo −1 = caminhão, 0… = carretas; campo na ordem de cima */
  at(body: number, f: number): number {
    const i = (body + 1) * F + f;
    return this.a[i] + (this.b[i] - this.a[i]) * this.k;
  }
  /** cabine (0–2), cabeça (3–5), volante e roda da frente (6, 7) */
  extra(f: number): number {
    return this.at(this.rig.tl.length, f);
  }
  /** põe tudo na cena: raiz no chão, corpo nas molas, cabine e rodas */
  apply(t: { root: THREE.Object3D; body: THREE.Object3D; cab: THREE.Object3D; wheels: { o: THREE.Object3D; steer: boolean }[] }, carts: { root: THREE.Object3D; body?: THREE.Object3D; wheels: THREE.Object3D[] }[]): void {
    const { rig } = this;
    t.root.position.set(this.at(-1, 0), this.at(-1, 1), this.at(-1, 2));
    t.root.rotation.set(this.at(-1, 4), this.at(-1, 3), this.at(-1, 9), 'YXZ');
    lean(t.body, 0.9, 1.9, this.at(-1, 5), this.at(-1, 6), this.at(-1, 7));
    const [cy, cz] = this.o.cab ?? [1.15, 3.6];
    lean(t.cab, cy, cz, this.extra(0), this.extra(1), this.extra(2));
    const delta = this.extra(7);
    // o volante mostra o ângulo de verdade da roda (relação fixa): em velocidade ele quase não gira
    this.steer.v = rig.free ? Math.max(-1, Math.min(1, -delta / LOCK)) : this.extra(6);
    const sp = this.at(-1, 8);
    t.wheels.forEach((w, i) => {
      w.o.rotation.set(sp, w.steer ? delta : 0, 0, 'YXZ');
      lift(w.o, this.hub[0]?.[i] ?? 0);
    });
    for (let i = 0; i < carts.length; i++) {
      const c = carts[i];
      c.root.position.set(this.at(i, 0), this.at(i, 1), this.at(i, 2));
      c.root.rotation.set(this.at(i, 4), this.at(i, 3), this.at(i, 9), 'YXZ');
      if (c.body) lean(c.body, 1.0, rig.tl[i].len * 0.45, this.at(i, 5), this.at(i, 6), this.at(i, 7));
      const q = this.at(i, 8);
      const n = c.wheels.length;
      c.wheels.forEach((w, k) => {
        w.rotation.x = q;
        // rodas em ordem de eixo; lado pelo x
        const ax = Math.min(rig.tl[i].len ? this.carts[i].o.axles.length - 1 : 0, 1 + Math.floor((k * (this.carts[i].o.axles.length - 1)) / n));
        lift(w, this.hub[i + 1]?.[ax * 2 + (w.position.x > 0 ? 0 : 1)] ?? 0);
      });
    }
  }
}
/** roda sobe e desce no próprio eixo */
function lift(o: THREE.Object3D, y: number): void {
  const u = o.userData;
  u.y0 ??= o.position.y;
  o.position.y = u.y0 + y;
}
/** inclina em volta de um ponto (y, z) do corpo, e sobe */
function lean(o: THREE.Object3D, py: number, pz: number, y: number, pitch: number, roll: number): void {
  o.rotation.set(pitch, 0, roll);
  // ângulos pequenos: a conta de primeira ordem basta
  o.position.set(roll * py, y + pitch * pz, -pitch * py);
}
