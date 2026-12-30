/* ============================================================
 *  GENTE — MOVIMENTOS: parado, mãos na cintura, andar, sentar, dirigir, acenar, falar, celular, digitar.
 *  Cada um é uma função do tempo que devolve uma Pose; o Actor mistura a troca, pisca, respira e olha em volta.
 * ============================================================ */
import * as THREE from 'three';
import type { Person } from './person';
import { mix, Rig, type HandP, type Metrics, type Pose, type V3 } from './pose';

export type Act = 'parado' | 'cintura' | 'andar' | 'sentar' | 'dirigir' | 'acenar' | 'falar' | 'celular' | 'digitar';
/** aro que não é redondo: ponto, direção e grossura no ângulo pedido (0 = 3 h, π/2 = 12 h), no desenho que gira. É o gripAt de vehicle/custom/steer.ts */
export type Grips = (ang: number) => { at: V3; dir: V3; r: number };
export interface ActO {
  /** altura do assento e do tampo da mesa (m) */
  seat?: number;
  desk?: number;
  /** volante: centro, raio, inclinação do aro (rad), giro e grossura do aro (raio do tubo) */
  wheel?: { at: V3; r: number; tilt: number; turn: number; rim?: number; grip?: Grips };
  /** velocidade de andar (m/s) */
  speed?: number;
}
/** pálpebra de cima cobrindo a beirada da íris: atento, nem arregalado nem sonolento */
export const LID = 0.15;
const S = Math.sin;
const C = Math.cos;

/** em pé, à vontade: peso numa perna, braços soltos */
function stand(m: Metrics, t: number, seed: number): Pose {
  const sw = S(t * 0.42 + seed) * 0.5 + S(t * 0.19 + seed * 2) * 0.5;
  const br = S(t * 1.45 + seed);
  const hang = (g: number): HandP => ({
    at: [g * (m.side + 0.055), m.shoulder[1] - m.arm * 0.965 + br * 0.002, 0.035 + sw * 0.006],
    dir: [-g * 0.1, -1, 0.2], palm: [-g, -0.05, -0.32], elbow: [g * 0.42, 0, -1],
    curl: [0.12, 0.16, 0.24, 0.3, 0.34], fan: 0, hold: 0,
  });
  return {
    hips: [0.016 + sw * 0.012, -0.012, 0], hipR: [0, 0.03, 0.022 + sw * 0.008], spine: [0.01 + br * 0.008, -0.02, -0.03 - sw * 0.01], neck: [-0.02 - br * 0.004, 0, 0.006], head: [0.015, 0, 0.004],
    shL: [0.012 + br * 0.01, 0.02], shR: [br * 0.01, 0.02],
    L: hang(1), R: hang(-1),
    fL: { at: [0.1 * m.k, m.ankle, 0.005], yaw: 0.2, tip: 0, knee: [0.2, 0, 1] },
    fR: { at: [-0.125 * m.k, m.ankle, 0.045], yaw: -0.3, tip: 0, knee: [-0.28, 0, 1] },
  };
}
const stride = (m: Metrics, v: number): number => Math.min(0.42, 0.16 + v * 0.19) * m.k;
function walk(m: Metrics, ph: number, speed: number): Pose {
  const st = stride(m, speed);
  const p = stand(m, 0, 0);
  const foot = (a: number, g: number): Pose['fL'] => {
    const u = ((((a / (Math.PI * 2)) % 1) + 1) % 1); // 0..0,6 no chão · 0,6..1 no ar
    let z: number, y = 0, tip: number;
    if (u < 0.6) {
      const k = u / 0.6;
      z = st * (1 - 2 * k);
      tip = k < 0.18 ? -0.3 * (1 - k / 0.18) : k > 0.62 ? ((k - 0.62) / 0.38) ** 1.5 * 0.85 : 0;
    } else {
      const k = (u - 0.6) / 0.4;
      const e = k * k * (3 - 2 * k);
      z = st * (-1 + 2 * e);
      y = S(k * Math.PI) * 0.055 + (1 - k) * 0.03 * k * 4;
      tip = 0.85 * (1 - k) ** 1.6 - 0.3 * k ** 3;
    }
    // o calcanhar sobe quando a ponta fica no chão
    return { at: [g * 0.082 * m.k, m.ankle + y + Math.max(0, tip) * 0.135 + Math.max(0, -tip) * 0.03, z + Math.max(0, tip) * 0.03], yaw: g * 0.12, tip, knee: [g * 0.08, 0, 1] };
  };
  p.fL = foot(ph, 1);
  p.fR = foot(ph + Math.PI, -1);
  const c = C(ph - 0.35);
  p.hips = [S(ph - 0.3) * 0.018, -0.03 + C(ph * 2 - 3.77) * 0.017 - st * 0.03, 0.01];
  p.hipR = [0.035, -c * 0.1, S(ph - 0.2) * 0.035];
  p.spine = [0.04, c * 0.2, -S(ph - 0.2) * 0.045];
  p.neck = [-0.04, -c * 0.08, 0];
  p.head = [0, -c * 0.03, 0];
  const arm = (g: number, w: number): HandP => {
    const a = w * 0.42 + 0.06;
    const L = m.arm * 0.965;
    return { at: [g * (m.side + 0.06), m.shoulder[1] + p.hips[1] - 0.004 - L * C(a) + Math.max(0, a) * 0.05, 0.02 + L * S(a)], dir: [-g * 0.08, -C(a - 0.1), S(a + 0.25)], palm: [-g, -0.05, -0.25], elbow: [g * 0.35, 0, -1], curl: [0.18, 0.28, 0.35, 0.4, 0.44], fan: 0, hold: 0 };
  };
  p.L = arm(1, -c);
  p.R = arm(-1, c);
  p.shL = [0.01, -c * 0.06];
  p.shR = [0.01, c * 0.06];
  return p;
}
function sit(m: Metrics, t: number, seat: number, seed: number): Pose {
  const br = S(t * 1.4 + seed);
  const y = seat + 0.105 * m.k; // osso do quadril acima do assento
  const thigh = m.leg * 0.5;
  const p = stand(m, t, seed);
  p.hips = [0, y - m.hipY, 0];
  p.hipR = [-0.16, 0, 0];
  p.spine = [0.12 + br * 0.008, 0, 0];
  p.neck = [0.03, 0, 0];
  p.head = [0, 0, 0];
  const rest = (g: number): HandP => ({ at: [g * 0.135, y + 0.095, thigh * 0.8], dir: [-g * 0.35, -0.3, 1], palm: [0, -1, -0.28], elbow: [g * 0.9, -0.4, -0.7], curl: [0.2, 0.22, 0.26, 0.3, 0.34], fan: 0.25, hold: 0 });
  p.L = rest(1);
  p.R = rest(-1);
  p.fL = { at: [0.15, m.ankle, thigh * 1.02], yaw: 0.18, tip: 0, knee: [0.12, 1, 0.45] };
  p.fR = { at: [-0.15, m.ankle, thigh * 1.08], yaw: -0.18, tip: 0, knee: [-0.12, 1, 0.45] };
  return p;
}
type Wheel = NonNullable<ActO['wheel']>;
/** mão no aro em 9h15 (`g` 1 esquerda, −1 direita). `h`: quanto ela andou no aro (rad, + = relógio); `up`: afastada do aro (m); `hold`: dedos fechados */
export function rimHand(g: number, h: number, w: Wheel, up = 0, hold = 1): HandP {
  // plano do aro: `v` sobe nele, `n` aponta para o motorista
  const v: V3 = [0, C(w.tilt), S(w.tilt)];
  const n: V3 = [0, S(w.tilt), -C(w.tilt)];
  const a = (g * Math.PI) / 2 - h;
  let R: V3 = [S(a), v[1] * C(a), v[2] * C(a)]; // do centro para fora
  let t: V3 = [-g * C(a), g * v[1] * S(a), g * v[2] * S(a)]; // para onde aponta o polegar
  let O = R.map((q) => q * w.r), rim = w.rim ?? 0.0158;
  if (w.grip) {
    // aro que não é redondo: lugar e direção vêm do modelo, que gira junto com o volante
    const q = w.grip(a + Math.PI / 2 + w.turn), c = C(w.turn), s = S(w.turn);
    const at = (x: number, y: number): V3 => [-(x * c + y * s), v[1] * (y * c - x * s), v[2] * (y * c - x * s)];
    O = at(q.at[0], q.at[1]);
    t = at(-g * q.dir[0], -g * q.dir[1]);
    R = at(q.dir[1], -q.dir[0]);
    rim = q.r;
  }
  const k1 = 0.86, k2 = 0.5;
  const c = [0, 1, 2].map((k) => w.at[k] + O[k] + R[k] * up * 0.5 + n[k] * up) as V3;
  const dir = [0, 1, 2].map((k) => -n[k] * k1 + R[k] * k2) as V3;
  const palm = [0, 1, 2].map((k) => -R[k] * k1 - n[k] * k2) as V3;
  return { at: c, dir, palm, elbow: [g * 0.55, -1, -0.1], curl: [0.1, 0.3, 0.32, 0.34, 0.36], fan: 0, hold, bar: { c, t, rim } };
}
/** troca de mãos: cada uma vai com o aro até perto de 90 graus, solta, volta por fora e pega de novo, uma de cada vez */
export class Steer {
  h = [0, 0];
  up = [0, 0];
  hold = [1, 1];
  private g = [0, 0];
  private t = [0, 0];
  private from = [0, 0];
  private was = 0;
  /** ponto livre do aro perto do pedido (sem raio nem botão embaixo da mão): (mão, h, giro) → h */
  livre: ((q: number, h: number, a: number) => number) | null = null;
  private casa = [0, 0];
  /** trocou de volante: as mãos descansam no ponto livre mais perto das 9h15 */
  assenta(): void {
    for (const q of [0, 1]) {
      this.casa[q] = this.livre ? this.livre(q, 0, 0) : 0;
      this.g[q] = this.was - this.casa[q];
      this.h[q] = this.casa[q];
    }
  }
  /** `a` = giro do volante (rad, + = direita) */
  tick(dt: number, a: number): void {
    const fast = Math.min(1, Math.abs(a - this.was) / Math.max(dt, 1e-3) / 6);
    this.was = a;
    const T = 0.36 - 0.12 * fast;
    for (const q of [0, 1]) {
      // por cima do aro a mão vai até 90 graus; por baixo, um pouco menos
      const hi = q ? 1.38 : 1.57, lo = q ? -1.57 : -1.38;
      let h = a - this.g[q];
      const home = Math.abs(a) < 0.1 && Math.abs(h - this.casa[q]) > 0.12;
      if (this.t[q] <= 0 && this.t[1 - q] < T * 0.35 && (h > hi || h < lo || home)) {
        this.t[q] = T;
        this.from[q] = this.h[q];
        const quer = home ? this.casa[q] : -Math.sign(h) * 0.55;
        const pode = this.livre && !home ? this.livre(q, quer, a) : quer;
        this.g[q] = a - (pode > lo + 0.12 && pode < hi - 0.12 ? pode : quer);
        h = a - this.g[q];
      }
      h = Math.max(lo - 0.06, Math.min(hi + 0.06, h));
      let up = 0;
      if (this.t[q] > 0) {
        this.t[q] = Math.max(0, this.t[q] - dt);
        const e = 1 - this.t[q] / T;
        up = S(e * Math.PI) * 0.055;
        h = this.from[q] + (h - this.from[q]) * e * e * (3 - 2 * e);
      }
      this.h[q] = h;
      this.up[q] = up;
      this.hold[q] = 1 - Math.min(1, up / 0.03);
    }
  }
}
/** mãos no volante */
function drive(m: Metrics, t: number, o: ActO, seed: number, st: Steer): Pose {
  const seat = o.seat ?? 0.5;
  const w = o.wheel ?? { at: [0, seat + 0.36, 0.45] as V3, r: 0.215, tilt: 0.62, turn: 0 };
  const p = sit(m, t, seat, seed);
  p.hipR = [-0.22, 0, 0];
  p.spine = [0.1 + S(t * 1.4) * 0.006, 0, S(w.turn * 0.5) * 0.02];
  p.neck = [0.08, 0, 0];
  p.L = rimHand(1, st.h[0], w, st.up[0], st.hold[0]);
  p.R = rimHand(-1, st.h[1], w, st.up[1], st.hold[1]);
  p.fL.at = [0.17, m.ankle + 0.02, m.leg * 0.62];
  p.fR.at = [-0.1, m.ankle + 0.03, m.leg * 0.66];
  p.fR.tip = -0.2;
  p.fL.tip = -0.12;
  return p;
}
export function sitAt(m: Metrics, seat = 0.5, t = 0): Pose {
  return sit(m, t, seat, 0);
}
/** em pé, para quem monta um gesto próprio em cima (src/games/ouro/posto) */
export const standAt = (m: Metrics, t = 0, seed = 1): Pose => stand(m, t, seed);
function pose(a: Act, m: Metrics, t: number, ph: number, o: ActO, seed: number, st: Steer): Pose {
  const sh = m.shoulder;
  if (a === 'andar') return walk(m, ph, o.speed ?? 1.25);
  if (a === 'sentar') return sit(m, t, o.seat ?? 0.46, seed);
  if (a === 'dirigir') return drive(m, t, o, seed, st);
  if (a === 'digitar') {
    const desk = o.desk ?? 0.745;
    const p = sit(m, t, o.seat ?? 0.46, seed);
    const ty = (g: number): HandP => {
      const c = (i: number): number => 0.3 + 0.16 * Math.max(0, S(t * (9 + i * 1.7) + i * 2 + g));
      return { at: [g * 0.12 + S(t * 1.1 + g) * 0.02, desk + 0.085, m.front + 0.235], dir: [-g * 0.2, -0.1, 1], palm: [0, -1, -0.1], elbow: [g * 0.6, -1, -0.3], curl: [0.2, c(1), c(2), c(3), c(4)], fan: 0.3, hold: 0 };
    };
    p.L = ty(1);
    p.R = ty(-1);
    p.neck = [0.1, 0, 0];
    p.head = [0.06, S(t * 0.31) * 0.08, 0];
    return p;
  }
  const p = stand(m, t, seed);
  if (a === 'cintura') {
    // mãos na cintura: pose de foto do caminhoneiro
    const h = (g: number): HandP => ({ at: [g * (m.side + 0.035), m.hipY + 0.035, m.front * 0.42], dir: [-g * 0.5, -0.8, 0.42], palm: [-g * 0.82, -0.2, -0.5], elbow: [g, 0.1, -0.55], curl: [0.1, 0.32, 0.38, 0.44, 0.5], fan: 0.2, hold: 0 });
    p.L = h(1);
    p.R = h(-1);
    p.shL = p.shR = [0.05, 0];
  } else if (a === 'acenar') {
    const w = S(t * 7.2);
    p.R = { at: [-(sh[0] + 0.17 + w * 0.045), sh[1] + 0.12, 0.17], dir: [-0.12 - w * 0.34, 1, 0.04], palm: [0.08, 0.05, 1], elbow: [-0.75, -1, -0.2], curl: [0.1, 0.04, 0.05, 0.08, 0.12], fan: 1, hold: 0 };
    p.shR = [0.1, 0.03];
    p.spine[2] += 0.02;
  } else if (a === 'falar') {
    const g = S(t * 1.9) * 0.5 + S(t * 3.1 + 1) * 0.3;
    const talk = (s: number, k: number): HandP => ({ at: [s * (0.2 + k * 0.035), sh[1] - 0.3 + k * 0.045, m.front + 0.15 + k * 0.03], dir: [-s * 0.42, 0.22 + k * 0.2, 1], palm: [-s * 0.75, 0.55 + k * 0.3, 0.05], elbow: [s * 0.55, -1, -0.5], curl: [0.15, 0.2, 0.28, 0.34, 0.4], fan: 0.5, hold: 0 });
    p.R = talk(-1, g);
    p.L = mix(p.L, talk(1, -g * 0.7), 0.5 + 0.5 * S(t * 0.6));
    p.head = [0.02 + S(t * 2.3) * 0.03, S(t * 0.9) * 0.06, S(t * 1.3) * 0.02];
  } else if (a === 'celular') {
    p.R = { at: [-0.085, sh[1] - 0.2, m.front + 0.2], dir: [0.28, 0.8, 0.5], palm: [0.2, 0.42, -0.9], elbow: [-0.45, -1, -0.25], curl: [0.42 + S(t * 6) * 0.06, 0.42, 0.45, 0.48, 0.52], fan: 0, hold: 0 };
    p.neck = [0.2, 0.03, 0];
    p.head = [0.16, 0.05, 0];
    p.spine[0] += 0.03;
  }
  return p;
}

export class Actor {
  readonly rig: Rig;
  readonly steer = new Steer();
  act: Act = 'parado';
  o: ActO = {};
  /** 0 sério · 1 sorriso aberto */
  smile: number;
  /** alvo do olhar no mundo; nulo = olha em volta sozinho */
  look: THREE.Vector3 | null = null;
  /** gesto de fora (descer do caminhão, entregar sacola): recebe a pose do movimento e devolve a que vale */
  over: ((q: Pose, m: Metrics) => Pose) | null = null;
  t: number;
  private ph = 0;
  private cur: Pose;
  private from: Pose | null = null;
  private fade = 1;
  private wink = 2;
  private eye = new THREE.Vector2();
  private want = new THREE.Vector2();
  private glance = 1;
  private yaw = 0;
  private pit = 0;
  constructor(readonly p: Person, private seed = 1) {
    this.rig = new Rig(p);
    this.smile = p.look.smile ?? 0.5;
    this.t = seed * 3.7;
    this.cur = pose('parado', this.rig.m, this.t, 0, this.o, seed, this.steer);
  }
  play(a: Act, o: ActO = {}, now = false): void {
    if (a !== this.act) {
      this.from = now ? null : this.cur;
      this.fade = now ? 1 : 0;
    }
    this.act = a;
    this.o = o;
    if (now) this.update(0);
  }
  private rnd(): number {
    this.seed = (this.seed * 16807 + 11) % 2147483647;
    return this.seed / 2147483647;
  }
  update(dt: number): void {
    const { p, rig } = this;
    this.t += dt;
    // o pé apoiado anda para trás na mesma velocidade em que o corpo vai para a frente
    const v = this.o.speed ?? 1.25;
    this.ph += dt * ((v * 0.6) / (2 * stride(rig.m, v))) * Math.PI * 2;
    if (this.act === 'dirigir') this.steer.tick(dt, this.o.wheel?.turn ?? 0);
    let q = pose(this.act, rig.m, this.t, this.ph, this.o, 1, this.steer);
    if (this.from) {
      this.fade = Math.min(1, this.fade + dt / 0.45);
      q = mix(this.from, q, this.fade * this.fade * (3 - 2 * this.fade));
      if (this.fade >= 1) this.from = null;
    }
    if (this.over) q = this.over(q, rig.m);
    this.cur = q;
    // olhar: olho primeiro, cabeça depois
    if (this.look) {
      const e = p.root.worldToLocal(this.look.clone()).sub(rig.point('eyeL').add(rig.point('eyeR')).multiplyScalar(0.5));
      this.want.set(Math.max(-1.1, Math.min(1.1, Math.atan2(e.x, e.z))), Math.max(-0.5, Math.min(0.5, Math.atan2(e.y, Math.hypot(e.x, e.z)))));
    } else if ((this.glance -= dt) < 0) {
      this.glance = 1.2 + this.rnd() * 3;
      const down = this.act === 'celular' || this.act === 'digitar';
      this.want.set(down ? (this.rnd() - 0.5) * 0.12 : (this.rnd() - 0.5) * 0.7, down ? -0.2 : (this.rnd() - 0.55) * 0.16);
    }
    const k = 1 - Math.exp(-dt * 4);
    this.yaw += (this.want.x * 0.62 - this.yaw) * k;
    this.pit += (this.want.y * 0.5 - this.pit) * k;
    q = { ...q, neck: [q.neck[0] - this.pit * 0.4, q.neck[1] + this.yaw * 0.4, q.neck[2]], head: [q.head[0] - this.pit * 0.6, q.head[1] + this.yaw * 0.6, q.head[2] - this.yaw * 0.05] };
    rig.apply(q);
    const ek = 1 - Math.exp(-dt * 26);
    this.eye.x += (Math.max(-0.42, Math.min(0.42, this.want.x - this.yaw)) - this.eye.x) * ek;
    this.eye.y += (Math.max(-0.3, Math.min(0.3, this.want.y - this.pit)) - this.eye.y) * ek;
    // os dois olhos convergem no mesmo ponto: o alvo, ou um ponto a metro e meio
    const far = this.look ? Math.max(0.5, p.root.worldToLocal(this.look.clone()).distanceTo(rig.point('head'))) : 1.5;
    const vg = Math.atan((p.joint.eyeL.at[0] - p.joint.eyeR.at[0]) / 2 / far);
    p.bone.eyeL.rotation.set(-this.eye.y, this.eye.x - vg, 0);
    p.bone.eyeR.rotation.set(-this.eye.y, this.eye.x + vg, 0);
    // piscar, sorrir, falar
    const f = p.face;
    this.wink -= dt;
    if (this.wink < -0.2) this.wink = this.rnd() < 0.15 ? 0.12 : 1.6 + this.rnd() * 3.6;
    const w = this.wink < 0 ? S(Math.min(1, -this.wink / 0.17) * Math.PI) : 0;
    const lid = LID + Math.max(0, -this.eye.y - this.pit * 0.3) * 0.7 - Math.max(0, this.eye.y) * 0.25;
    f.blinkL = Math.max(w, lid);
    f.blinkR = Math.max(w, lid + 0.02);
    f.smile += (this.smile - f.smile) * (dt ? Math.min(1, dt * 5) : 1);
    f.squint = 0.2 + this.smile * 0.3;
    if (this.act === 'falar') {
      const e = 0.5 + 0.5 * S(this.t * 1.7) * S(this.t * 0.9 + 2);
      f.open = Math.max(0, S(this.t * 13) * 0.55 + S(this.t * 8.3) * 0.45) * 0.42 * (0.35 + e);
      f.round = Math.max(0, S(this.t * 5.1 + 1)) * 0.3;
      f.browUp = Math.max(0, S(this.t * 1.3)) * 0.35;
    } else {
      f.open *= 0.8;
      f.round *= 0.8;
      f.browUp += (this.smile * 0.22 - f.browUp) * 0.1;
    }
    p.flush();
  }
}
