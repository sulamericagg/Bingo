/* ============================================================
 *  PESO E MACIEZ — a física (Rig) anda em passos fixos e diz por onde o conjunto vai; aqui ele ganha corpo: eixos com massa,
 *  pneu e mola (susp.ts), quadro que torce, cabine e cabeça que balançam, reboques que giram em volta do pino, e o desenho sai
 *  interpolado entre dois passos: liso em qualquer taxa de quadros. Nada daqui volta para o Rig: o caminho não muda.
 *    const f = new Feel(rig, road, { front: 4.3, rear: [0.65, -0.65], ride: rideOf(look, def, reboques) });
 *    f.advance(dt, (h) => rig.step(h, comandos));     // quantos passos couberem
 *    f.pose(-1) → caminhão;  f.pose(0…) → carretas;   f.apply(caminhão, carretas)
 * ============================================================ */
import * as THREE from 'three';
import { AxleFlex, Tyres } from './flex';
import { axlesOf, cartRide, type RideSpec, truckRide } from './ride';
import { LOCK, type Rig, type RigRoad } from './rig';
import { Susp } from './susp';
import { Mount } from './sway';

export const STEP = 1 / 120;
/** campos por corpo: x y z rumo inclinação · corpo nas molas (y em z = 0, nariz, giro) · roda · giro do chão · tranco para trás; depois, por eixo:
 *  altura, inclinação e quanto cada pneu amassou */
const F = 11;
const PER = 4;
const EXTRA = 9;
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
  /** números de cada corpo (ride.ts); sem isto, os do cavalo avançado com graneleira */
  ride?: RideSpec;
}
/** relevo com altura de verdade em cima do asfalto (lombada, emenda, buraco): o desenho e a mola leem daqui; o Rig não */
export interface FeelRoad extends RigRoad {
  relevo?: { perto(s: number, d: number): boolean; at(s: number, lat: number): number } | null;
}
const p2 = { s: 0, lat: 0 };
const o5 = [0, 0, 0, 0, 0];
const cl = (x: number, m: number) => (x > m ? m : x < -m ? -m : x);
/** ligação do pino: dura, com um pouco de folga de borracha */
interface Pin {
  za: number;
  zb: number;
  k: number;
  c: number;
  kr: number;
  cr: number;
  d: number;
  r: number;
}
export class Feel {
  chassis!: Susp;
  cab!: Mount;
  readonly head = new Mount(1.6, 0.6, 0.0042, 0.045);
  carts: Susp[] = [];
  private bodies: Susp[] = [];
  private pins: Pin[] = [];
  /** passo atual e o anterior, lado a lado */
  private a!: Float64Array;
  private b!: Float64Array;
  private left = 0;
  private stride = 0;
  /** 0..1 entre o passo anterior e o atual */
  k = 1;
  readonly steer = { v: 0 };
  /** carga líquida na carreta (0 = não, 1 = tanque cheio): corre para fora da curva e para a frente na freada, e volta balançando */
  liquid = 0;
  private wave = [0, 0, 0, 0];
  private king = 0.35;
  /** tranco do pino em cada reboque: quanto ficou para trás (m) e a velocidade */
  private lag: Float64Array;
  private ax = 0;
  private ay = 0;
  private was = '';
  private cv = 0;
  private cp = 0;
  constructor(
    readonly rig: Rig,
    private road: FeelRoad,
    private o: FeelSpec,
  ) {
    this.lag = new Float64Array(rig.tl.length * 2);
    this.tune(o.ride);
  }
  /** troca os números (altura e carroceria mudam na oficina) e assenta */
  tune(R?: RideSpec): void {
    const { rig, o } = this;
    const stock = { chassis: 'avancado', susF: '0', susR: '0', bed: 'nada' } as const;
    this.chassis = new Susp(R?.truck ?? truckRide(stock, { front: o.front, rear: o.rear, r: 0.52, xf: 1.05, xr: 0.93 }));
    this.carts = rig.tl.map((u, i) => new Susp(R?.carts[i] ?? cartRide('graneleira', u.len, (o.bogie ?? [1.3, 0, -1.3]).map((z) => ({ position: { x: 0.95, y: 0.5, z } })))));
    this.cab = new Mount(...(R?.cabin ?? ([1.75, 0.47] as [number, number])), 0.0095, 0.07);
    this.king = R?.king ?? 0.35;
    this.bodies = [this.chassis, ...this.carts];
    this.stride = F + PER * Math.max(...this.bodies.map((q) => q.n));
    const n = this.bodies.length * this.stride + EXTRA;
    this.a = new Float64Array(n);
    this.b = new Float64Array(n);
    this.snap();
  }
  /** pose nova sem deslizar até ela (partida, guincho) */
  snap(): void {
    this.wave.fill(0);
    this.lag.fill(0);
    this.ax = this.ay = this.cv = this.cp = 0;
    this.was = '';
    this.weigh();
    for (const q of this.bodies) q.still();
    this.ground(STEP);
    this.cab.still();
    this.head.still();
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
  /** peso de cada corpo com a carga de agora: quem está atrás apoia no da frente */
  private weigh(): void {
    const { rig, bodies, chassis: C } = this;
    const whole = (rig as { whole?: number }).whole ?? 0;
    const key = `${Math.round(rig.loadT * 25)}|${rig.coupled}|${whole}`;
    if (key === this.was) return;
    this.was = key;
    const T = rig.tl;
    const n = whole ? 0 : T.length;
    // o dolly não leva carga própria
    const carry = T.filter((u) => u.len > 4).length || 1;
    let rest = 0;
    let at = 0;
    const load = (i: number) => (T[i].len > 4 ? rig.loadT / carry : 0);
    const pass = (pinned: boolean) => {
      rest = at = 0;
      for (let i = n - 1; i >= 0; i--) {
        const S = bodies[i + 1];
        const A = bodies[i];
        const pin = !pinned ? 0 : i || rig.coupled ? A.y0 - ((i ? this.hook(i - 1) : this.king) - A.cg) * A.p0 : 0;
        rest = S.rest(load(i), T[i].len * 0.45, pin, T[i].len, rest, at);
        at = i ? this.hook(i - 1) : this.king;
      }
      C.rest(whole ? whole + rig.loadT : 0, C.o.cg * 0.45, null, 0, rig.coupled && n ? rest : 0, this.king);
    };
    if (!C.known) {
      const t = rig.loadT;
      rig.loadT = 0;
      pass(false);
      rig.loadT = t;
      for (const q of bodies) q.known = true;
    }
    // duas voltas: a primeira acha quanto o cavalo cede; a segunda põe a carreta em cima dele
    pass(false);
    for (let i = 0; i < n; i++) pass(true);
    this.pins = [];
    for (let i = 0; i < n; i++) {
      const A = i || rig.coupled ? bodies[i] : null;
      const B = bodies[i + 1];
      const za = i ? this.hook(i - 1) : this.king;
      const zb = T[i].len;
      const m = 1 / ((A?.soft(za) ?? 0) + B.soft(zb));
      const j = 1 / ((A?.loose(false) ?? 0) + B.loose(true));
      const w = 44;
      const q = 22;
      this.pins.push({ za, zb, k: m * w * w, c: 0.7 * m * w, kr: j * q * q, cr: 0.6 * j * q, d: 0, r: 0 });
    }
  }
  /** z em que o reboque i segura o de trás */
  private hook(i: number): number {
    return (this.rig.tl[i] as { hook?: number }).hook ?? 0;
  }
  /** quanto o chão em volta do ponto levanta uma roda de raio r: a roda não entra em buraco menor que ela */
  private roll(s: number, lat: number, r: number): number {
    const R = this.road.relevo;
    if (!R || !R.perto(s, r)) return 0;
    let h = R.at(s, lat);
    for (let i = 1; i < 4; i++) {
      const x = r * 0.24 * i;
      const d = r - Math.sqrt(r * r - x * x);
      h = Math.max(h, R.at(s + x, lat) - d, R.at(s - x, lat) - d);
    }
    return h;
  }
  /** plano de cada corpo e o chão embaixo de cada roda, contado desse plano */
  private ground(h: number): void {
    const { road, rig } = this;
    let from = 0;
    this.bodies.forEach((S, b) => {
      const u = b ? rig.tl[b - 1] : rig.tr;
      if (b) from += u.len;
      const slope = -Math.tan(u.pitch);
      const tilt = Math.tan(u.roll);
      road.project(u.x, u.z, rig.s - from, p2);
      const s0 = p2.s;
      const l0 = p2.lat;
      road.sample(s0, o5);
      const c = Math.cos(u.yaw - o5[3]);
      const d = Math.sin(u.yaw - o5[3]);
      for (let i = 0; i < S.n; i++) {
        const q = S.o.axles[i];
        for (let e = 0; e < 2; e++) {
          const x = e ? -q.hw : q.hw;
          const s = s0 + q.z * c - x * d;
          const lat = l0 + q.z * d + x * c;
          road.sample(s, o5);
          const off = Math.abs(lat) <= road.half + 0.4 || road.pad?.(s, lat) ? 0 : Math.abs(lat) - road.half - 0.4;
          const g = road.ground(s, lat, o5[1]) + rough(s, lat, off) + this.roll(s, lat, q.r) - (u.y + slope * q.z + tilt * x);
          S.gr[i * 2 + e] = cl(g, 0.4);
        }
      }
      S.plane(u.y, u.pitch, u.roll, h);
      if (b) from -= this.hook(b - 1);
    });
  }
  private sway(h: number): void {
    const { rig, chassis: C, bodies, pins, lag } = this;
    this.weigh();
    this.ground(h);
    // a pancada numa parede não vira balanço sem fim; o resto passa quase cru
    this.ax += (cl(rig.ax, 9) - this.ax) * 0.3;
    this.ay += (cl(rig.ay, 6) - this.ay) * 0.3;
    const { ax, ay } = this;
    const w = this.wave;
    if (this.liquid > 0 && rig.coupled) {
      // duas ondas lentas (0,42 Hz), quase sem freio: [comprido, lado, velocidades]
      const o = 2.64;
      w[2] += (o * o * (ax - w[0]) - 0.32 * o * w[2]) * h;
      w[3] += (o * o * (ay - w[1]) - 0.32 * o * w[3]) * h;
      w[0] += w[2] * h;
      w[1] += w[3] * h;
    } else w.fill(0);
    const surge = (w[0] - ax) * this.liquid * 0.5;
    const heel = (w[1] - ay) * this.liquid * 0.8;
    // reboques puxados pelo pino: ficam um tico para trás, chegam de tranco e balançam
    const n = pins.length;
    let pull = 0;
    for (let i = 0; i < n; i++) {
      if (!rig.coupled) {
        lag[i * 2] = lag[i * 2 + 1] = 0;
        continue;
      }
      const W = 11.5;
      lag[i * 2 + 1] += (-ax - W * W * lag[i * 2] - 0.44 * W * lag[i * 2 + 1]) * h;
      lag[i * 2] = cl(lag[i * 2] + lag[i * 2 + 1] * h, 0.045);
      pull += bodies[i + 1].mass * -(W * W * lag[i * 2] + 0.44 * W * lag[i * 2 + 1]);
    }
    const f = this.o.front;
    const v0 = C.vy - (f - C.cg) * C.vp;
    const p0 = C.vp;
    const m = h / 2;
    for (let q = 1; q <= 2; q++) {
      for (let i = 0; i < n; i++) {
        const P = pins[i];
        const A = i || rig.coupled ? bodies[i] : null;
        const B = bodies[i + 1];
        const d = B.at(P.zb) - (A ? A.at(P.za) : 0);
        const e = B.front - (A ? A.back : 0);
        if (this.fresh) (P.d = d), (P.r = e);
        const X = -P.k * d - (P.c * (d - P.d)) / m;
        const M = -P.kr * e - (P.cr * (e - P.r)) / m;
        P.d = d;
        P.r = e;
        B.push(P.zb, X);
        B.ff += M;
        if (!A) continue;
        A.push(P.za, -X);
        A.fb -= M;
      }
      // arrancando, quem puxa é o eixo de trás do cavalo e a carga segura lá em cima: o nariz levanta
      C.fp -= (pull > 0 ? 0.62 : 0.2) * pull * C.o.dive;
      this.fresh = false;
      C.step(m, ax, ay, q / 2);
      for (let i = 0; i < this.carts.length; i++) this.carts[i].step(m, rig.coupled ? ax + surge : 0, rig.coupled ? ay + heel : 0, q / 2);
    }
    for (const q of bodies) q.done();
    // o que chega na cabine: o quadro embaixo dela
    const v1 = C.vy - (f - C.cg) * C.vp;
    const acc = cl((v1 - v0) / h, 30);
    const turn = cl((C.vp - p0) / h, 8);
    this.cv += (acc - this.cv) * 0.5;
    this.cp += (turn - this.cp) * 0.5;
    this.cab.step(h, ax, ay, this.cv, this.cp * 0.8);
    this.head.step(h, ax, ay, this.cv * 0.3);
  }
  private fresh = true;
  private write(q: Float64Array): void {
    const { rig, stride } = this;
    this.bodies.forEach((S, i) => {
      const u = i ? rig.tl[i - 1] : rig.tr;
      const j = i * stride;
      q[j] = u.x;
      q[j + 1] = u.y;
      q[j + 2] = u.z;
      q[j + 3] = u.yaw;
      q[j + 4] = u.pitch;
      q[j + 5] = S.at(0);
      q[j + 6] = S.pitch;
      q[j + 7] = S.roll;
      q[j + 8] = u.spin;
      q[j + 9] = u.roll;
      q[j + 10] = i ? this.lag[(i - 1) * 2] : 0;
      for (let a = 0; a < S.n; a++) {
        const k = j + F + a * PER;
        const hw = S.o.axles[a].hw;
        q[k] = S.w[a];
        q[k + 1] = S.t[a];
        q[k + 2] = S.gr[a * 2] - S.w[a] - hw * S.t[a];
        q[k + 3] = S.gr[a * 2 + 1] - S.w[a] + hw * S.t[a];
      }
    });
    const e = this.bodies.length * stride;
    const C = this.chassis;
    q[e] = this.cab.y;
    q[e + 1] = this.cab.pitch;
    // a frente do quadro torce diferente do meio: a cabine vai com ela
    q[e + 2] = this.cab.roll + (C.front - C.roll);
    q[e + 3] = this.head.y;
    q[e + 4] = this.head.pitch;
    q[e + 5] = this.head.roll;
    q[e + 6] = rig.steer;
    q[e + 7] = rig.delta;
    q[e + 8] = rig.tr.y + C.at(0) - C.y0 - C.cg * C.p0;
  }
  /** valor desenhado agora: corpo −1 = caminhão, 0… = carretas; campo na ordem de cima */
  at(body: number, f: number): number {
    const i = (body + 1) * this.stride + f;
    return this.a[i] + (this.b[i] - this.a[i]) * this.k;
  }
  /** altura do caminhão para quem olha de fora: a do corpo nas molas, não a do chão embaixo dele (a câmera não treme) */
  get calmo(): number {
    return this.extra(8);
  }
  /** cabine (0–2), cabeça (3–5), volante e roda da frente (6, 7) */
  extra(f: number): number {
    return this.at(this.rig.tl.length, f);
  }
  private dressed = new Map<THREE.Object3D, Worn>();
  /** roda por roda: em que eixo e lado está, o pneu que amassa e os eixos que esticam */
  private worn(root: THREE.Object3D, wheels: THREE.Object3D[], axle: THREE.Object3D | undefined): Worn {
    let q = this.dressed.get(root);
    if (q && q.wheels[0] === wheels[0] && q.axle === axle) return q;
    const z = axlesOf(wheels);
    q = { wheels: [...wheels], axle, at: wheels.map((w) => z.findIndex((v) => Math.abs(v - w.position.z) < 0.1)), side: wheels.map((w) => (w.position.x > 0 ? 0 : 1)), tyres: new Tyres(wheels), flex: axle ? new AxleFlex(axle, z, wheels[0]?.position.y ?? 0.5) : null };
    this.dressed.set(root, q);
    return q;
  }
  private rig3d(b: number, root: THREE.Object3D, body: THREE.Object3D | undefined, wheels: THREE.Object3D[], axle: THREE.Object3D | undefined): void {
    root.position.set(this.at(b, 0), this.at(b, 1), this.at(b, 2));
    root.rotation.set(this.at(b, 4), this.at(b, 3), this.at(b, 9), 'YXZ');
    const S = this.bodies[b + 1];
    const y = this.at(b, 5);
    const pitch = this.at(b, 6);
    const roll = this.at(b, 7);
    if (body) lean(body, S.o.h * 0.8, 0, y, pitch, roll, this.at(b, 10));
    const W = this.worn(root, wheels, axle);
    _n.set(0, 1, 0).applyEuler(root.rotation);
    _f.set(0, 0, 1).applyEuler(root.rotation);
    const spin = this.at(b, 8);
    const R = this.road.relevo;
    wheels.forEach((o, i) => {
      const a = Math.min(S.n - 1, W.at[i]);
      const e = W.side[i];
      const q = S.o.axles[a];
      const k = F + a * PER;
      const t = this.at(b, k + 1);
      const u = o.userData;
      u.y0 ??= o.position.y;
      o.position.y = u.y0 + this.at(b, k) + (e ? -q.hw : q.hw) * t;
      // giro, esterço e inclinação do eixo inteiro
      o.rotation.set(b < 0 && a > 0 ? spin + this.rig.giro : spin, b < 0 && a === 0 ? this.extra(7) : 0, t, 'ZYX');
      const s = Math.max(0, Math.min(q.r * 0.24, this.at(b, k + 2 + e)));
      let g = 0;
      if (R && s > 0) {
        const at = this.where(b, q.z);
        if (R.perto(at, 0.2)) g = (R.at(at + 0.1, 0) - R.at(at - 0.1, 0)) * 5;
      }
      _g.copy(_n).addScaledVector(_f, -g).normalize();
      W.tyres.set(i, _g.x, _g.z, q.r - s, s);
    });
    W.tyres.send();
    if (!W.flex) return;
    for (let a = 0; a < S.n; a++) W.flex.set(a, this.at(b, F + a * PER), this.at(b, F + a * PER + 1));
    W.flex.body(y, pitch, roll);
  }
  /** s aproximado do eixo em z do corpo b */
  private where(b: number, z: number): number {
    let s = this.rig.s + z;
    for (let i = 0; i <= b; i++) s -= this.rig.tl[i].len - (i ? this.hook(i - 1) : 0);
    return s;
  }
  /** põe tudo na cena: raiz no chão, corpo nas molas, cabine e rodas */
  apply(t: { root: THREE.Object3D; body: THREE.Object3D; cab: THREE.Object3D; wheels: { o: THREE.Object3D; steer: boolean }[]; kit?: () => { axle: THREE.Object3D } }, carts: { root: THREE.Object3D; body?: THREE.Object3D; wheels: THREE.Object3D[]; axle?: THREE.Object3D }[]): void {
    const { rig } = this;
    if (this.mine[0] !== t.wheels[0]?.o) this.mine = t.wheels.map((w) => w.o);
    this.rig3d(-1, t.root, t.body, this.mine, t.kit?.().axle);
    const [cy, cz] = this.o.cab ?? [1.15, 3.6];
    lean(t.cab, cy, cz, this.extra(0), this.extra(1), this.extra(2));
    // o volante mostra o ângulo de verdade da roda (relação fixa): em velocidade ele quase não gira
    this.steer.v = rig.free ? Math.max(-1, Math.min(1, -this.extra(7) / LOCK)) : this.extra(6);
    for (let i = 0; i < Math.min(carts.length, this.carts.length); i++) this.rig3d(i, carts[i].root, carts[i].body, carts[i].wheels, carts[i].axle);
  }
  private mine: THREE.Object3D[] = [];
}
interface Worn {
  wheels: THREE.Object3D[];
  axle: THREE.Object3D | undefined;
  at: number[];
  side: number[];
  tyres: Tyres;
  flex: AxleFlex | null;
}
const _n = new THREE.Vector3();
const _f = new THREE.Vector3();
const _g = new THREE.Vector3();
/** inclina em volta de um ponto (y, z) do corpo, sobe e recua */
function lean(o: THREE.Object3D, py: number, pz: number, y: number, pitch: number, roll: number, back = 0): void {
  o.rotation.set(pitch, 0, roll);
  // ângulos pequenos: a conta de primeira ordem basta
  o.position.set(roll * py, y + pitch * pz, back - pitch * py);
}
