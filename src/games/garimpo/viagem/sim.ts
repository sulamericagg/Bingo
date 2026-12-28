/* ============================================================
 *  A GRANDE VIAGEM — o jogo inteiro sem tela: veículos, chão, guincho, escavadeira, ponte, resgate,
 *  companheiro. A tela (view.ts), o robô de teste (scripts/dev/viagem-sim.mjs) e a rede usam isto.
 *  Entrada: `ctl` (volante, pedais, alavancas) + `hold`/`tap` com um dos botões de `acts()`.
 *  Regra de ouro: qualquer situação oferece pelo menos um botão que resolve (o Tio Guincho sempre vem).
 * ============================================================ */
import * as THREE from 'three';
import { GroundField } from '../../../3d/ground';
import { Buddy, type Order } from '../../../3d/buddy';
import { type Anchor, Crane, DeckPlatform, Digger, LiveDrive, LogBridge, Scooper, Train, Vehicle, Winch } from '../../../3d/vehicle';
import { JourneyMap, type MudHole, type Prop } from './map';
import { EXC_SPEC, FIFTH, LOW_COM, LOW_LEN, LOW_SPEC, PICK_SPEC, SEMI_COM, SEMI_SPEC } from './specs';

export const DT = 1 / 60;
export const EXC_KG = 19000;
/** rampa da prancha: dobradiça (origem do modelo) e comprimento */
export const RAMP = { y: 0.86, z: -1.95, len: 2.9, x: 0.98, hw: 0.45 };
/** onde a escavadeira fica no assoalho (z do modelo da prancha) */
export const PARK_Z = 3.4;
const EXC_H = 1.02;

export type Seat = 'semi' | 'pick' | 'exc' | 'foot';
export type ActId =
  | 'exc' | 'semi' | 'pick' | 'enter' | 'exit' | 'fix' | 'load' | 'winch' | 'pull' | 'unhook' | 'tyre' | 'mend' | 'crane' | 'lift' | 'uncle' | 'go' | 'saw' | 'sleep';
export interface Act {
  id: ActId;
  /** segurar em vez de tocar; k = progresso 0..1 */
  hold?: boolean;
  k?: number;
  main?: boolean;
}
export interface Goal {
  kind: 'road' | 'mud' | 'exc' | 'load' | 'semi' | 'rescue' | 'bridge' | 'stop' | 'end' | 'pull';
  x: number;
  z: number;
}
export type Ev =
  | 'ramp' | 'chain' | 'unchain' | 'enter' | 'exit' | 'stuck' | 'free' | 'winchOn' | 'winchFail' | 'mudOk' | 'down' | 'uncle' | 'saved' | 'crack' | 'break' | 'mend' | 'tyre' | 'gate' | 'stop' | 'end' | 'hit' | 'craneOn' | 'saw' | 'near';
export interface Down {
  v: Vehicle;
  kind: 'tip' | 'fall' | 'water' | 'stuck';
  t: number;
}
export interface JSave {
  v: 1;
  s: number;
  bridge: number[];
  gone: number[];
  ground: string;
  loaded: boolean;
  exc?: number[];
  tyre: number;
  time: number;
  route: 0 | 1;
  stop: number;
}
export interface JOpts {
  map?: JourneyMap;
  buddy?: boolean;
  save?: JSave | null;
  /** ajuda de criança: segura a velocidade na curva, na ponte e na descida */
  assist?: boolean;
  /** 0 = balsa, 1 = ponte */
  route?: 0 | 1;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const R4 = [0, 0, 0, 0];

export const upY = (v: Vehicle) => 1 - 2 * (v.q.x * v.q.x + v.q.z * v.q.z);

export class Journey {
  readonly map: JourneyMap;
  readonly g: GroundField;
  readonly T: LiveDrive;
  readonly bridge: LogBridge;
  readonly semi = new Vehicle(SEMI_SPEC);
  readonly low = new Vehicle(LOW_SPEC);
  readonly train: Train;
  readonly exc = new Vehicle(EXC_SPEC);
  readonly pick: Vehicle | null = null;
  readonly dig: Digger;
  readonly scoop: Scooper;
  readonly winch: Winch;
  readonly crane: Crane;
  readonly buddy: Buddy | null = null;
  /** assoalho e rampas da prancha */
  readonly deck = new DeckPlatform(1.3, -1.9, LOW_LEN - 2.1, 0.89 - LOW_COM.y);
  readonly ramps = [new DeckPlatform(RAMP.hw, -RAMP.len, 0.12, 0), new DeckPlatform(RAMP.hw, -RAMP.len, 0.12, 0)];
  /** 0 levantada … 1 no chão, e o ângulo de agora */
  rampK = 0;
  rampA = 0;
  /** rampa pedida */
  private rampWant = 0;
  loaded = true;
  seat: Seat = 'semi';
  /** quem está a pé (boneco do jogador) */
  readonly foot = { x: 0, y: 0, z: 0, yaw: 0, v: 0, to: null as Seat | null, t: 0 };
  readonly ctl = { steer: 0, gas: 0, brake: 0, hand: false, mx: 0, my: 0, rx: 0, ry: 0, arm: false };
  hold: ActId | null = null;
  assist: boolean;
  route: 0 | 1;
  /** s do cavalo na estrada, maior s já alcançado, distância até a pista */
  s = 0;
  best = 0;
  off = 0;
  time = 0;
  tyre = 1;
  stuck = false;
  private stuckT = 0;
  private lastX = 0;
  private lastZ = 0;
  private stillT = 0;
  down: Down | null = null;
  /** resgate em andamento: 0 = não; >0 = segundos que faltam */
  uncleT = 0;
  uncles = 0;
  craneOn = false;
  /** estado do atoleiro principal: 0..1 pontos bons, pronto */
  mudK = 0;
  mudOk = false;
  /** chegou no atoleiro: a ajuda segura o caminhão até escolher */
  gate: 0 | 1 | 2 = 0;
  private gateT = 0;
  readonly spots: { x: number; z: number; al: number; k: number }[] = [];
  spot = -1;
  /** trabalho automático da escavadeira: o que está fazendo */
  job: '' | 'unload' | 'move' | 'dig' | 'back' | 'climb' | 'fold' = '';
  private actK = 0;
  private winchFails = 0;
  private pullT = 0;
  private lt = 0;
  private slowT = 0;
  done = false;
  stopI = 0;
  onEvent: ((e: Ev, x: number, y: number, z: number, k: number) => void) | null = null;
  /** motor do guincho do companheiro/robô */
  goal: Goal = { kind: 'road', x: 0, z: 0 };
  private foci: number[] = [];

  constructor(o: JOpts = {}) {
    this.map = o.map ?? new JourneyMap();
    this.assist = o.assist ?? true;
    this.route = o.save?.route ?? o.route ?? 0;
    this.g = new GroundField(this.map);
    this.g.sun = 0.35;
    this.g.drySecs = 900;
    this.T = new LiveDrive(this.g);
    const b = this.map.bridge;
    this.bridge = new LogBridge(b.ax, b.az, b.bx, b.bz, b.y - 0.19, b.hw, 92000, 0.21, b.y1 - 0.19);
    this.bridge.onCrack = (i, k) => this.evLog('crack', i, k);
    this.bridge.onBreak = (i) => this.evLog('break', i, 1);
    this.T.platforms.push(this.bridge, this.deck, ...this.ramps);
    this.deck.load = (x, z, F, dt) => this.deckLoad(x, z, F, dt);
    for (const r of [this.deck, ...this.ramps]) r.skip = [this.low, this.semi];
    for (const r of this.ramps) r.load = (x, z, F, dt) => this.deckLoad(x, z, F * 0.5, dt);
    this.train = new Train(this.semi);
    this.train.attach(this.low, new THREE.Vector3(0, FIFTH.y - SEMI_COM.y, FIFTH.z - SEMI_COM.z), new THREE.Vector3(0, FIFTH.y - LOW_COM.y, LOW_LEN - LOW_COM.z));
    this.dig = new Digger(this.exc, this.g);
    this.scoop = new Scooper(this.dig);
    this.winch = new Winch(this.semi, new THREE.Vector3(0, -0.35, 3.75));
    this.winch.onFail = (a) => this.anchorFail(a);
    this.crane = new Crane(this.g);
    for (const v of [this.semi, this.low]) {
      v.input.mode4 = 2;
      v.input.diff = true;
      v.input.tyre = 1;
    }
    this.exc.input.gas = 0;
    const M = this.mud;
    for (let a = -M.hl; a <= M.hl; a += 0.95) for (const l of [-1, 1]) this.spots.push({ ...this.mudAt(M, a, l * 1.05), al: a, k: 1 });
    if (o.buddy) {
      this.pick = new Vehicle(PICK_SPEC);
      this.buddy = new Buddy(this.pick, this.map.road);
    }
    const sv = o.save;
    if (sv) {
      this.time = sv.time;
      this.tyre = sv.tyre;
      this.stopI = sv.stop;
      for (const p of this.map.props) if (sv.gone.includes(p.id)) p.gone = true;
      this.g.load(sv.ground);
      this.bridge.loadState(sv.bridge);
    }
    this.placeTrain(sv?.s ?? 42);
    if (sv && !sv.loaded && sv.exc) {
      this.loaded = false;
      this.low.setLoad(0);
      this.exc.place(sv.exc[0], sv.exc[1], sv.exc[2], this.T);
    }
    if (this.pick) this.placeOnRoad(this.pick, Math.max(8, this.s - 30), 0);
    this.think(0);
  }

  get mud(): MudHole {
    return this.map.muds[1];
  }
  mudAt(m: MudHole, al: number, lat: number): { x: number; z: number } {
    return { x: m.x + Math.sin(m.h) * al + Math.cos(m.h) * lat, z: m.z + Math.cos(m.h) * al - Math.sin(m.h) * lat };
  }
  private ev(e: Ev, p: { x: number; y: number; z: number } = this.semi.pos, k = 1): void {
    this.onEvent?.(e, p.x, p.y, p.z, k);
  }
  private evLog(e: Ev, i: number, k: number): void {
    const b = this.bridge;
    const a = (i + 0.5) * b.pitch;
    this.onEvent?.(e, b.ax + b.ux * a, b.y0, b.az + b.uz * a, k);
  }

  /* ------------------------------ colocar no mundo ------------------------------ */
  placeOnRoad(v: Vehicle, s: number, lat = 0): void {
    const p = this.map.road.at(s, R4);
    v.place(p[0] + Math.cos(p[3]) * lat, p[2] - Math.sin(p[3]) * lat, p[3], this.T);
  }
  /** composição inteira em cima da pista, reta, com a escavadeira se ela ia junto */
  placeTrain(s: number): void {
    s = clamp(s, 26, this.map.road.L - 6);
    this.placeOnRoad(this.semi, s);
    // rumo da prancha: do eixo dela até a 5ª roda, seguindo a curva
    const a = this.map.road.at(s - LOW_LEN + FIFTH.z - SEMI_COM.z, [0, 0, 0, 0]);
    this.semi.toWorld({ x: 0, y: 0, z: FIFTH.z - SEMI_COM.z }, _a);
    this.train.align(this.T, Math.atan2(_a.x - a[0], _a.z - a[2]));
    this.low.setLoad(this.loaded ? EXC_KG : 0);
    this.rampK = this.rampWant = 0;
    this.stuck = false;
    this.stuckT = 0;
    this.down = null;
    this.s = s;
    this.best = Math.max(this.best, s);
    this.semi.gear = 1;
    this.lastX = this.semi.pos.x;
    this.lastZ = this.semi.pos.z;
    this.stillT = 0;
    this.platforms();
    if (this.loaded) this.stow();
  }
  /** escavadeira acorrentada: acompanha a prancha */
  private stow(): void {
    const e = this.exc;
    this.low.toWorld({ x: 0, y: 0.89 - LOW_COM.y + EXC_H, z: PARK_Z - LOW_COM.z }, e.pos);
    e.q.copy(this.low.q);
    e.vel.copy(this.low.vel);
    e.ang.set(0, 0, 0);
    e.input.gas = e.input.brake = e.input.steer = 0;
    e.speed = 0;
  }
  private deckLoad(x: number, z: number, F: number, dt: number): void {
    void dt;
    if (this.loaded) return;
    this.low.push(_c.set(x, this.low.pos.y, z), _n.set(0, -F, 0));
  }
  private platforms(): void {
    const L = this.low;
    _m.compose(L.pos, L.q, _c.set(1, 1, 1));
    this.deck.set(_m);
    this.deck.on = upY(L) > 0.7;
    // rampa: encosta no chão
    const hz = RAMP.z - LOW_COM.z;
    L.toWorld({ x: 0, y: RAMP.y - LOW_COM.y, z: hz }, _a);
    L.toWorld({ x: 0, y: RAMP.y - LOW_COM.y, z: hz - RAMP.len }, _b);
    const gy = this.g.heightAt(_b.x, _b.z) + 0.04;
    const down = Math.asin(clamp((_b.y - gy) / RAMP.len, -0.3, 0.75));
    const k = this.rampK * this.rampK * (3 - 2 * this.rampK);
    // 0 = em pé (−100°), 1 = no chão
    this.rampA = -1.72 * (1 - k) + down * k;
    for (let i = 0; i < 2; i++) {
      const r = this.ramps[i];
      r.on = this.rampK > 0.97 && this.deck.on;
      _q.setFromAxisAngle(X, -this.rampA).premultiply(L.q);
      L.toWorld({ x: i ? -RAMP.x : RAMP.x, y: RAMP.y - LOW_COM.y + 0.03, z: hz }, _a);
      r.set(_m.compose(_a, _q, _c.set(1, 1, 1)));
    }
  }

  /* ------------------------------ passo ------------------------------ */
  step(dt = DT): void {
    this.time += dt;
    const c = this.ctl;
    const S = this.semi;
    const drive = this.seat === 'semi' && !this.uncleT && !this.craneOn;
    const si = S.input;
    let gas = drive ? c.gas : 0;
    let brake = drive ? c.brake : 0;
    si.steer += (clamp(drive ? c.steer : 0, -1, 1) - si.steer) * Math.min(1, dt * 7);
    si.hand = drive ? c.hand : true;
    if (drive && this.assist) {
      const v = Math.max(0, S.speed);
      const lim = this.limit();
      if (v > lim) {
        gas = 0;
        brake = Math.max(brake, clamp((v - lim) * 0.35, 0, 0.8));
        if (lim < 0.2 && v < 0.6) si.hand = true;
      } else if (lim < 0.2) gas = 0;
      else gas *= clamp((lim - v) * 1.2, 0.25, 1);
      if (this.gate === 1 && lim < 0.2) {
        if (v < 0.4) {
          this.gateT += c.gas > 0.5 ? dt : 0;
          // insistiu no acelerador: pode tentar assim mesmo
          if (this.gateT > 3.5) this.gate = 2;
        }
      }
    }
    if (this.hold === 'pull' && this.winch.on) {
      this.winch.reel = -1;
      if (this.winch.body === S) {
        si.hand = false;
        brake = 0;
        gas = Math.max(gas, this.winch.tension > 20000 ? 0.55 : 0);
        // cabo puxa reto: volante segue a âncora
        const e = this.winch.pulleys[0] ?? this.winch.end!;
        const w = wrap(Math.atan2(e.pos.x - S.pos.x, e.pos.z - S.pos.z) - S.yaw());
        if (Math.abs(c.steer) < 0.2 && Math.abs(w) < 1.2) si.steer = clamp(-w * 1.6, -1, 1);
      }
    } else if (this.winch.on) this.winch.reel = 0;
    si.gas = gas;
    si.brake = brake;
    si.tyre = this.tyre as 0;
    // rampas
    this.rampK = clamp(this.rampK + Math.sign(this.rampWant - this.rampK) * Math.min(Math.abs(this.rampWant - this.rampK), dt / 1.7), 0, 1);
    this.platforms();
    // escavadeira
    if (!this.loaded) {
      const ei = this.exc.input;
      const mine = this.seat === 'exc';
      if (!(mine && (this.hold === 'fix' || this.hold === 'load')) && this.buddy?.order !== 'fix') {
        this.job = '';
        ei.gas = mine ? c.gas : 0;
        ei.brake = mine ? c.brake : 0;
        ei.steer = mine ? c.steer : 0;
        ei.hand = false;
        if (mine) this.dig.manual(dt, -c.mx, c.ry, c.my, c.rx);
        this.dig.cut(dt);
      }
      const busy = mine || this.buddy?.order === 'fix' || !this.exc.asleep;
      if (busy) this.exc.step(dt, this.T, mine || !!this.job);
    } else if (this.seat === 'exc' && this.hold !== 'fix') this.dig.manual(dt, 0, 0, 0, 0);
    if (this.seat === 'exc' && (this.hold === 'fix' || this.hold === 'load')) this.excAuto(dt, this.hold);
    // composição
    this.winch.apply(dt);
    if (this.craneOn) this.craneStep(dt);
    this.train.step(dt, this.T, true);
    if (this.loaded) this.stow();
    // companheiro
    if (this.buddy && this.pick) this.buddyStep(dt);
    this.collide(dt);
    this.bridge.step(dt, Math.abs(S.speed));
    if (this.seat === 'foot') this.footStep(dt);
    else this.ride();
    // quem segura o quê
    this.holdStep(dt);
    // chão
    const f = this.foci;
    f.length = 0;
    f.push(S.pos.x, S.pos.z, this.low.pos.x, this.low.pos.z);
    if (!this.loaded) f.push(this.exc.pos.x, this.exc.pos.z);
    if (this.pick) f.push(this.pick.pos.x, this.pick.pos.z);
    this.g.step(dt, f);
    this.lt += dt;
    if (this.lt >= 0.2) {
      const h = this.lt;
      this.lt = 0;
      this.think(h);
    }
    if (this.uncleT > 0) {
      this.uncleT -= dt;
      if (this.uncleT <= 0) this.uncleDone();
    }
  }

  /** velocidade boa daqui para a frente (m/s) */
  limit(): number {
    const R = this.map.road;
    const s = this.s;
    let v = 9;
    if (this.off > 7) v = 5;
    for (let d = 0; d <= 34; d += 6) {
      const k = Math.abs(R.curve(s + d));
      if (k > 0.004) v = Math.min(v, Math.sqrt(1.7 / k) + d * 0.1);
      const i = Math.min(R.n - 3, Math.max(0, Math.round((s + d) / 2)));
      const slope = (R.Y[i + 2] - R.Y[i]) / 4;
      if (slope < -0.07) v = Math.min(v, 6 + d * 0.08);
    }
    const b = this.map.stops.find((q) => q.kind === 'bridge')!.s;
    if (s > b - 42 && s < b + 30) {
      v = Math.min(v, 2.5 + Math.max(0, b - 13 - s) * 0.12);
      if (this.bridge.broken && s < b - 7) v = Math.min(v, Math.max(0, (b - 16 - s) * 0.4));
    }
    if (this.gate === 1) v = Math.min(v, Math.max(0, (this.gateS - s) * 0.45));
    const e = this.endS - s;
    if (e < 40) v = Math.min(v, Math.max(0, e * 0.35));
    return v;
  }
  get gateS(): number {
    return this.mud.s - this.mud.hl - 9;
  }
  /** fim do trecho jogável */
  endS = 1790;

  private ride(): void {
    const v = this.seat === 'semi' ? this.semi : this.seat === 'exc' ? this.exc : this.pick!;
    this.foot.x = v.pos.x;
    this.foot.y = v.pos.y;
    this.foot.z = v.pos.z;
    this.foot.yaw = v.yaw();
    this.foot.v = 0;
  }

  /* ------------------------------ a pé ------------------------------ */
  doorOf(w: Seat, o: THREE.Vector3): THREE.Vector3 {
    if (w === 'semi') return this.semi.toWorld({ x: 2, y: -1, z: 2.1 }, o);
    if (w === 'pick') return (this.pick ?? this.semi).toWorld({ x: 1.6, y: -0.5, z: 0.4 }, o);
    return this.exc.toWorld({ x: 2.1, y: -1, z: 0.4 }, o);
  }
  private leave(): void {
    if (this.seat === 'foot') return;
    this.doorOf(this.seat, _a);
    this.foot.x = _a.x;
    this.foot.z = _a.z;
    this.foot.y = this.g.heightAt(_a.x, _a.z);
    this.seat = 'foot';
    this.ev('exit', _a);
  }
  private footStep(dt: number): void {
    const f = this.foot;
    let vx = 0;
    let vz = 0;
    if (f.to) {
      this.doorOf(f.to, _a);
      const dx = _a.x - f.x;
      const dz = _a.z - f.z;
      const d = Math.hypot(dx, dz);
      f.t += dt;
      if (d < 0.7 || f.t > 14) {
        this.sit(f.to);
        return;
      }
      vx = (dx / d) * 5.2;
      vz = (dz / d) * 5.2;
      // contorna a lataria: empurra para fora do corpo dos veículos
      for (const v of [this.semi, this.low]) {
        _q.copy(v.q).invert();
        _b.set(f.x, v.pos.y, f.z).sub(v.pos).applyQuaternion(_q);
        const hl = v.spec.dims[2] / 2 + 0.6;
        if (Math.abs(_b.z) < hl && Math.abs(_b.x) < 1.9) {
          const sg = _b.x >= 0 ? 1 : -1;
          _b.set(sg, 0, 0).applyQuaternion(v.q);
          vx += _b.x * 4;
          vz += _b.z * 4;
        }
      }
    } else {
      const m = Math.hypot(this.ctl.mx, this.ctl.my);
      if (m > 0.08) {
        vx = this.ctl.mx * 4.2;
        vz = this.ctl.my * 4.2;
      }
    }
    f.x = clamp(f.x + vx * dt, 4, this.map.w - 4);
    f.z = clamp(f.z + vz * dt, 4, this.map.d - 4);
    f.v = Math.hypot(vx, vz);
    if (f.v > 0.2) f.yaw += wrap(Math.atan2(vx, vz) - f.yaw) * Math.min(1, dt * 10);
    f.y = this.T.heightAt(f.x, f.z, f.y + 0.6);
  }
  sit(w: Seat): void {
    if (w === 'pick' && !this.pick) return;
    this.seat = w;
    this.foot.to = null;
    this.foot.t = 0;
    this.actK = 0;
    const v = w === 'semi' ? this.semi : w === 'exc' ? this.exc : this.pick!;
    v.wake();
    this.ev('enter', v.pos);
  }
  private goTo(w: Seat): void {
    this.leave();
    this.foot.to = w;
    this.foot.t = 0;
  }

  /* ------------------------------ botões ------------------------------ */
  /** o que dá para fazer agora; o 1º `main` é o que a criança deve apertar */
  acts(): Act[] {
    const L: Act[] = [];
    if (this.uncleT > 0) return L;
    const still = Math.abs(this.semi.speed) < 0.6;
    if (this.craneOn) return [{ id: 'lift', hold: true, k: this.actK, main: true }, { id: 'uncle' }];
    if (this.down) {
      const near = this.down.kind !== 'water' && this.off < 15;
      return near && this.down.kind !== 'stuck' ? [{ id: 'crane', main: true }, { id: 'uncle' }] : [{ id: 'uncle', main: true }];
    }
    const nearMud = this.nearMud;
    if (this.seat === 'semi') {
      if (this.winch.on) {
        L.push({ id: 'pull', hold: true, k: Math.min(1, this.winch.stress), main: true }, { id: 'unhook' });
        return L;
      }
      if (!still) return L;
      if (this.stuck) L.push({ id: this.winchFails > 1 ? 'uncle' : 'winch', main: true });
      if (!this.loaded || (nearMud && !this.mudOk)) L.push({ id: 'exc', main: !this.stuck });
      if (this.stuck && this.winchFails <= 1) L.push({ id: 'uncle' });
      if (this.bridgeNear && this.bridge.broken) L.push({ id: 'mend', hold: true, k: this.actK, main: true });
      if (this.stuck || (nearMud && !this.mudOk)) L.push({ id: 'tyre', hold: true, k: this.actK });
      if (this.treeAhead) L.push({ id: 'saw', hold: true, k: this.actK, main: !this.stuck });
      if (!L.some((a) => a.main) && nearMud && this.mudOk && this.loaded) return L;
    } else if (this.seat === 'exc') {
      if (!this.mudOk && nearMud) L.push({ id: 'fix', hold: true, k: this.mudK, main: true }, { id: 'load', hold: true });
      else if (!this.loaded) L.push({ id: 'load', hold: true, main: true });
      L.push({ id: 'semi', main: this.loaded && (this.mudOk || !nearMud) });
      if (this.pick) L.push({ id: 'pick' });
    } else if (this.seat === 'pick') L.push({ id: 'semi', main: true });
    else if (!this.foot.to) {
      const w = this.nearestSeat();
      L.push({ id: w === 'exc' ? 'exc' : w === 'pick' ? 'pick' : 'semi', main: true });
      if (this.bridgeNear && this.bridge.save().some((v) => v !== 2)) L.push({ id: 'mend', hold: true, k: this.actK });
    }
    return L;
  }
  nearestSeat(): Seat {
    let b: Seat = 'semi';
    let bd = 1e9;
    for (const w of ['semi', 'exc', 'pick'] as Seat[]) {
      if (w === 'pick' && !this.pick) continue;
      this.doorOf(w, _a);
      const d = Math.hypot(_a.x - this.foot.x, _a.z - this.foot.z);
      if (d < bd) {
        bd = d;
        b = w;
      }
    }
    return b;
  }
  get nearMud(): boolean {
    return Math.hypot(this.semi.pos.x - this.mud.x, this.semi.pos.z - this.mud.z) < 62;
  }
  get bridgeNear(): boolean {
    const b = this.map.bridge;
    return Math.min(Math.hypot(this.semi.pos.x - b.ax, this.semi.pos.z - b.az), Math.hypot(this.semi.pos.x - b.bx, this.semi.pos.z - b.bz)) < 24;
  }
  tap(id: ActId): void {
    if (!this.acts().some((a) => a.id === id)) return;
    if (id === 'exc' || id === 'semi' || id === 'pick') this.goTo(id);
    else if (id === 'winch') this.autoWinch();
    else if (id === 'unhook') this.winch.release();
    else if (id === 'uncle') this.callUncle();
    else if (id === 'crane') this.callCrane();
  }
  /** botões de segurar que não são da escavadeira */
  private holdStep(dt: number): void {
    const h = this.hold;
    const need = h === 'tyre' ? 2.4 : h === 'mend' ? 1.1 : h === 'saw' ? 2.2 : 0;
    if (!need || !this.acts().some((a) => a.id === h)) {
      if (h !== 'lift') this.actK = 0;
      return;
    }
    this.actK += dt / need;
    if (this.actK < 1) return;
    this.actK = 0;
    if (h === 'tyre') {
      this.tyre = this.tyre === 3 ? 1 : 3;
      this.ev('tyre');
      this.hold = null;
    } else if (h === 'mend') {
      const i = this.bridge.mend();
      if (i >= 0) this.evLog('mend', i, 1);
    } else if (h === 'saw' && this.treeAhead) {
      this.treeAhead.gone = true;
      this.ev('saw', { x: this.treeAhead.x, y: this.semi.pos.y, z: this.treeAhead.z });
      this.treeAhead = null;
    }
  }

  /* ------------------------------ guincho ------------------------------ */
  /** pontos onde o cabo pode prender, do melhor para o pior (k 0..1 = folga) */
  anchors(body = this.semi, ahead = true): { a: Anchor; k: number }[] {
    const out: { a: Anchor; k: number }[] = [];
    body.toWorld(this.winch.hook, _a);
    const yaw = body.yaw();
    this.map.each(_a.x, _a.z, 40, (p: Prop) => {
      if (p.r < 0.12) return;
      const dx = p.x - _a.x;
      const dz = p.z - _a.z;
      const d = Math.hypot(dx, dz);
      const an = Math.abs(wrap(Math.atan2(dx, dz) - yaw));
      if (d > 38 || d < 5 || (ahead ? an > 0.75 : an < 2.2)) return;
      const y = this.g.heightAt(p.x, p.z);
      out.push({ a: { kind: p.kind === 'rock' ? 'rock' : 'tree', pos: new THREE.Vector3(p.x, y + 0.7, p.z), hold: p.hold, ref: p.id }, k: clamp((p.hold / 230000 - 0.4) / 0.9, 0, 1) * (1 - an * 0.55) });
    });
    // âncora cravada no chão firme: sempre existe
    const R = this.map.road;
    for (const d of [24, 30, 17]) {
      const p = R.at(this.s + (ahead ? d + 4 : -d - 18), [0, 0, 0, 0]);
      const K = this.g.strength(p[0], p[2], 0.6);
      const hold = 60000 + Math.min(230000, K * 0.045);
      out.push({ a: { kind: 'stake', pos: new THREE.Vector3(p[0], this.g.heightAt(p[0], p[2]) + 0.15, p[2]), hold }, k: clamp((hold / 230000 - 0.4) / 0.9, 0, 1) * 0.8 });
    }
    return out.sort((a, b) => b.k - a.k);
  }
  hookTo(a: Anchor): boolean {
    this.winch.body = this.semi;
    const ok = this.winch.attach(a);
    if (ok) {
      this.pullT = 0;
      this.ev('winchOn', a.pos);
    }
    return ok;
  }
  private autoWinch(): void {
    for (const { a } of this.anchors()) if (this.hookTo(a)) return;
    this.winchFails = 9;
  }
  private anchorFail(a: Anchor): void {
    this.winchFails++;
    this.ev('winchFail', a.pos);
    if (a.ref) {
      const p = this.map.props.find((q) => q.id === a.ref);
      if (p) p.gone = true;
    }
  }

  /* ------------------------------ escavadeira sozinha (um botão) ------------------------------ */
  private drive(x: number, z: number, dt: number, rev = false, slow = 1): number {
    const e = this.exc;
    const d = Math.hypot(x - e.pos.x, z - e.pos.z);
    const want = Math.atan2(x - e.pos.x, z - e.pos.z) + (rev ? Math.PI : 0);
    const w = wrap(want - e.yaw());
    const i = e.input;
    void dt;
    i.hand = false;
    i.steer = clamp(-w * 1.8, -1, 1);
    const go = Math.abs(w) > 0.6 ? 0 : clamp(1.15 - Math.abs(w) * 1.2, 0.2, 1) * slow;
    i.gas = rev ? 0 : go;
    i.brake = rev ? go : 0;
    return d;
  }
  private halt(): void {
    const i = this.exc.input;
    i.gas = i.brake = i.steer = 0;
  }
  /** z da escavadeira no referencial da prancha (origem do modelo) e desvio lateral */
  private onLow(o: THREE.Vector3): THREE.Vector3 {
    _q.copy(this.low.q).invert();
    o.copy(this.exc.pos).sub(this.low.pos).applyQuaternion(_q);
    o.z += LOW_COM.z;
    return o;
  }
  private freeExc(): void {
    if (!this.loaded) return;
    this.loaded = false;
    this.low.setLoad(0);
    this.exc.vel.set(0, 0, 0);
    this.exc.wake();
    this.ev('unchain', this.exc.pos);
  }
  excAuto(dt: number, what: 'fix' | 'load'): void {
    const e = this.exc;
    const S = this.semi;
    if (this.down) return;
    const o = this.onLow(_a);
    const clearZ = RAMP.z - RAMP.len - 2.4;
    const onDeck = this.loaded || (Math.abs(o.x) < 1.6 && o.z > -5 && o.z < LOW_LEN && o.y > 0.25) || (this.job === 'unload' && o.z > clearZ - 1.6);
    if (what === 'fix') {
      if (this.mudOk) {
        this.halt();
        this.dig.fold(dt);
        return;
      }
      if (onDeck) {
        this.job = 'unload';
        this.rampWant = 1;
        if (!this.dig.fold(dt) || this.rampK < 1 || Math.abs(S.speed) > 0.1) return;
        this.freeExc();
        this.low.toWorld({ x: 0, y: 0, z: clearZ - 3 - LOW_COM.z }, _b);
        this.drive(_b.x, _b.z, dt, true, o.z < 0.6 ? 0.55 : 0.8);
        return;
      }
      this.rampWant = 1;
      // próximo ponto ruim: o que está mais perto da máquina entre os piores
      const M = this.mud;
      const lat = -6.5;
      const al = (e.pos.x - M.x) * Math.sin(M.h) + (e.pos.z - M.z) * Math.cos(M.h);
      if (this.spot < 0 || this.spots[this.spot].k > 0.62) {
        let b = -1;
        let bs = 1e9;
        this.spots.forEach((p, i) => {
          if (p.k > 0.62) return;
          const w = p.k * 2 + Math.abs(p.al - al) * 0.22;
          if (w < bs) {
            bs = w;
            b = i;
          }
        });
        if (b !== this.spot) {
          this.spot = b;
        }
      }
      if (this.spot < 0) return;
      const p = this.spots[this.spot];
      const st = this.mudAt(M, clamp(p.al, -M.hl + 1, M.hl - 1), lat);
      const near = Math.abs(clamp(p.al, -M.hl + 1, M.hl - 1) - al);
      const r = this.map.road.project(e.pos.x, e.pos.z, this.s);
      const atLat = Math.abs((e.pos.x - M.x) * Math.cos(M.h) - (e.pos.z - M.z) * Math.sin(M.h) - lat);
      if (near > (this.job === 'dig' ? 2.6 : 0.5) || atLat > 1.6) {
        this.job = 'move';
        this.dig.fold(dt);
        // pela lateral da estrada até ficar ao lado do barro
        const gs = M.s + p.al;
        const ahead = gs - r.s;
        if (Math.abs(ahead) > 5 || atLat > 1.6) {
          const q = this.map.road.at(r.s + clamp(ahead, -6, 6), R4);
          // sai de trás da prancha antes de emparelhar
          this.drive(q[0] + Math.cos(q[3]) * lat, q[2] - Math.sin(q[3]) * lat, dt, false, 1);
        } else this.drive(st.x, st.z, dt);
        return;
      }
      this.job = 'dig';
      this.halt();
      e.input.hand = true;
      const P = this.map.piles.slice(0, 2);
      let bp = P[0];
      let bd = 1e9;
      for (const q of P) {
        const d = Math.hypot(q.x - e.pos.x, q.z - e.pos.z) + (q.sand > 0.5 ? 1.2 : 0);
        if (d < bd) {
          bd = d;
          bp = q;
        }
      }
      const res = this.scoop.run(dt, { from: bp, to: p, stir: true }, 2.1);
      if (res === 1) {
        this.meter();
        this.spot = -1;
      } else if (res === -1) {
        // monte acabou ou longe: pega terra seca do próprio barranco
        const t = this.mudAt(M, al, lat - 5.2);
        this.scoop.run(dt, { from: { x: t.x, z: t.z, r: 1.5 }, to: p, stir: true }, 2.1);
      }
      return;
    }
    // ---------- carregar ----------
    if (this.loaded) return;
    this.rampWant = 1;
    if (!this.dig.fold(dt)) {
      this.job = 'fold';
      if (!onDeck) {
        this.halt();
        return;
      }
    }
    if (onDeck) {
      this.job = 'climb';
      if (o.z > PARK_Z - 0.12) {
        this.chain();
        return;
      }
      this.low.toWorld({ x: 0, y: 0, z: PARK_Z + 3 - LOW_COM.z }, _b);
      this.drive(_b.x, _b.z, dt, false, o.z > 1.6 ? 0.4 : 0.75);
      return;
    }
    // vai até um ponto bem atrás, no eixo da prancha, e segue a linha do eixo até a rampa
    const axis = Math.abs(o.x);
    const at = (x: number, z: number) => this.low.toWorld({ x, y: 0, z: z - LOW_COM.z }, _b);
    if (this.job !== 'back' && this.job !== 'climb') {
      this.job = 'back';
      this.line = o.z < clearZ - 3 && axis < 1.5;
      this.retreat = false;
    }
    if (this.retreat) {
      at(o.x * 0.5, o.z - 5);
      this.drive(_b.x, _b.z, dt, true, 0.8);
      if (o.z < clearZ - 6.5) {
        this.retreat = false;
        this.line = true;
      }
      return;
    }
    if (this.line) {
      const w = Math.abs(wrap(this.low.yaw() - e.yaw()));
      // torta na boca da rampa: dá outra volta
      if (o.z > clearZ + 0.4 && o.z < clearZ + 1.6 && (axis > 0.32 || w > 0.14)) {
        this.line = false;
        this.retreat = true;
        this.job = 'back';
        return;
      } else {
        this.job = o.z > clearZ ? 'climb' : 'back';
        at(0, o.z + 2.6);
        this.drive(_b.x, _b.z, dt, false, w > 0.3 ? 0.4 : 0.75);
        return;
      }
    }
    const far = clearZ - 8;
    if (o.z > clearZ - 1 && axis < 4.6) {
      // ao lado ou embaixo da rampa: primeiro abre distância
      if (axis < 2.4 && o.z < 1) at(o.x, o.z - 6);
      else at((o.x >= 0 ? 1 : -1) * 6, o.z - 4);
      this.drive(_b.x, _b.z, dt, axis < 2.4 && o.z < 1);
      return;
    }
    if (o.z > clearZ - 1) at((o.x >= 0 ? 1 : -1) * 5.6, Math.max(far, o.z - 7));
    else at(0, far);
    if (this.drive(_b.x, _b.z, dt) < 1.1 && o.z < clearZ - 3) this.line = true;
  }
  private line = false;
  private retreat = false;
  /** acorrenta a escavadeira na prancha */
  private chain(): void {
    this.halt();
    this.loaded = true;
    this.low.setLoad(EXC_KG);
    this.rampWant = 0;
    this.job = '';
    this.stow();
    this.ev('chain', this.exc.pos);
  }

  /* ------------------------------ colisão ------------------------------ */
  private bump(v: Vehicle, dt: number): void {
    const s = v.spec;
    for (const cz of s.circles) {
      v.toWorld({ x: 0, y: 0, z: cz }, _a);
      const px = _a.x;
      const pz = _a.z;
      this.map.each(px, pz, s.rad + 1.6, (p) => {
        const dx = px - p.x;
        const dz = pz - p.z;
        const d = Math.hypot(dx, dz);
        const rr = s.rad + (p.kind === 'rock' ? p.r * 0.8 : p.r);
        if (d >= rr || d < 1e-4) return;
        if (_a.y - this.g.heightAt(p.x, p.z) > p.h) return;
        const nx = dx / d;
        const nz = dz / d;
        const vn = v.vel.x * nx + v.vel.z * nz;
        // árvore fina dobra e cai com pancada pesada
        if (vn < -1.6 && p.kind === 'tree' && p.r < 0.2 && v.mass > 6000) {
          p.gone = true;
          v.vel.multiplyScalar(0.93);
          this.ev('saw', { x: p.x, y: _a.y, z: p.z }, 0.5);
          return;
        }
        const pen = rr - d;
        const J = Math.max(0, -vn) + Math.min(1.2, pen * 6);
        v.vel.x += nx * J;
        v.vel.z += nz * J;
        v.pos.x += nx * pen * Math.min(1, dt * 10);
        v.pos.z += nz * pen * Math.min(1, dt * 10);
        if (vn < -1.2) this.ev('hit', { x: p.x, y: _a.y, z: p.z }, Math.min(1, -vn / 6));
        v.wake();
      });
    }
  }
  private pair(A: Vehicle, B: Vehicle): void {
    if ((A.pos.x - B.pos.x) ** 2 + (A.pos.z - B.pos.z) ** 2 > 170) return;
    for (const ca of A.spec.circles) {
      A.toWorld({ x: 0, y: 0, z: ca }, _a);
      for (const cb of B.spec.circles) {
        B.toWorld({ x: 0, y: 0, z: cb }, _b);
        const dx = _a.x - _b.x;
        const dz = _a.z - _b.z;
        const d = Math.hypot(dx, dz);
        const r = A.spec.rad + B.spec.rad;
        if (d >= r || d < 1e-4 || Math.abs(_a.y - _b.y) > 2.2) continue;
        const nx = dx / d;
        const nz = dz / d;
        const vn = (A.vel.x - B.vel.x) * nx + (A.vel.z - B.vel.z) * nz;
        const J = Math.max(0, -vn) + Math.min(0.8, (r - d) * 4);
        const wa = B.mass / (A.mass + B.mass);
        A.vel.x += nx * J * wa;
        A.vel.z += nz * J * wa;
        B.vel.x -= nx * J * (1 - wa);
        B.vel.z -= nz * J * (1 - wa);
        A.wake();
        B.wake();
      }
    }
  }
  private collide(dt: number): void {
    this.bump(this.semi, dt);
    this.bump(this.low, dt);
    if (!this.loaded) {
      if (!this.exc.asleep) this.bump(this.exc, dt);
      const o = this.onLow(_c);
      const riding = Math.abs(o.x) < 1.7 && o.z < LOW_LEN && o.z > -7;
      if (!riding) {
        this.pair(this.exc, this.low);
        this.pair(this.exc, this.semi);
      }
    }
    if (this.pick) {
      this.bump(this.pick, dt);
      this.pair(this.pick, this.low);
      this.pair(this.pick, this.semi);
      if (!this.loaded) this.pair(this.pick, this.exc);
    }
  }

  /* ------------------------------ juiz (5×/s) ------------------------------ */
  treeAhead: Prop | null = null;
  meter(): void {
    let ok = 0;
    let sum = 0;
    for (const p of this.spots) {
      p.k = (this.g.pass(p.x, p.z) + this.g.pass(p.x + 0.35, p.z) + this.g.pass(p.x, p.z + 0.35)) / 3;
      if (p.k > 0.5) ok++;
      sum += Math.min(1, p.k / 0.5);
    }
    this.mudK = sum / this.spots.length;
    const was = this.mudOk;
    this.mudOk = ok >= this.spots.length * 0.86;
    if (this.mudOk && !was) this.ev('mudOk', { x: this.mud.x, y: this.semi.pos.y, z: this.mud.z });
  }
  private think(h: number): void {
    const S = this.semi;
    const R = this.map.road;
    const p = R.project(S.pos.x, S.pos.z, h ? this.s : -1);
    this.s = p.s;
    this.off = p.d;
    this.best = Math.max(this.best, this.s);
    this.slowT += h;
    const M = this.mud;
    if (this.nearMud && (this.slowT > 0.9 || !h) && this.seat !== 'exc') {
      this.slowT = 0;
      this.meter();
    }
    if (this.gate === 0 && !this.mudOk && this.s > M.s - 60 && this.s < this.gateS + 2) {
      this.gate = 1;
      this.gateT = 0;
    }
    if (this.gate === 1 && (this.mudOk || this.s > this.gateS + 6)) this.gate = 2;
    if (this.gate === 1 && Math.abs(S.speed) < 0.3 && this.s > this.gateS - 5 && !this.gateRang) {
      this.gateRang = true;
      this.ev('gate');
    }
    // atolado: rodas patinando ou acelerando sem sair do lugar
    const mv = Math.hypot(S.pos.x - this.lastX, S.pos.z - this.lastZ);
    const tries = (S.input.gas > 0.3 && !S.input.hand) || (S.gear < 0 && S.input.brake > 0.3);
    if (mv > 1.1) {
      this.lastX = S.pos.x;
      this.lastZ = S.pos.z;
      this.stillT = 0;
      if (this.stuck) {
        this.stuckT += 1;
        if (this.stuckT > 3) {
          this.stuck = false;
          this.stuckT = 0;
          this.winchFails = 0;
          this.ev('free');
        }
      }
    } else if (tries) this.stillT += h;
    if (this.stillT > 2.6 && !this.stuck) {
      this.stuck = true;
      this.stuckT = 0;
      this.ev('stuck');
    }
    // guincho: solta sozinho quando saiu do barro ou chegou na âncora
    if (this.winch.on) {
      this.pullT += h;
      if (this.winch.span() < 4.2 || (this.pullT > 3 && !this.stuck && S.sunk < 0.16 && this.low.sunk < 0.16 && this.winch.tension < 60000 && S.speed > 1.2)) this.winch.release();
      if (this.pullT > 45 && this.stuck) {
        this.winch.release();
        this.winchFails++;
      }
    }
    // tombou, caiu, afundou
    if (!this.down && !this.uncleT && !this.craneOn) {
      let k: Down['kind'] | null = null;
      let w = S;
      for (const v of [S, this.low]) {
        const wy = this.map.waterY(v.pos.x, v.pos.z);
        if (upY(v) < 0.55) k = 'tip';
        else if (v.pos.y < wy - 0.2) k = 'water';
        if (k) {
          w = v;
          break;
        }
      }
      if (!k && this.stuck && (this.off > 9 || this.stillT > 26)) k = this.off > 9 ? 'fall' : 'stuck';
      if (k) {
        this.downT += h;
        if (this.downT > 1.4) {
          this.down = { v: w, kind: k, t: this.time };
          this.winch.release();
          this.ev('down', w.pos);
        }
      } else this.downT = 0;
    }
    // escavadeira perdida (tombou, caiu na água, longe demais): volta para perto da prancha
    if (!this.loaded) {
      const e = this.exc;
      const lost = upY(e) < 0.45 || e.pos.y < this.map.waterY(e.pos.x, e.pos.z) - 0.6 || Math.hypot(e.pos.x - S.pos.x, e.pos.z - S.pos.z) > 130;
      this.excT = lost ? this.excT + h : 0;
      if (this.excT > 3) this.bringExc();
    }
    // árvore caída ou em pé no caminho
    this.treeAhead = null;
    if (Math.abs(S.speed) < 1) {
      S.toWorld({ x: 0, y: 0, z: 5.6 }, _a);
      const ax = _a.x;
      const az = _a.z;
      this.map.each(ax, az, 3, (q) => {
        if (q.kind !== 'rock' && Math.hypot(q.x - ax, q.z - az) < 2.6) this.treeAhead = q;
      });
    }
    // paradas e fim
    for (let i = this.stopI; i < this.map.stops.length; i++) {
      const q = this.map.stops[i];
      if (this.s > q.s - 6) {
        this.stopI = i + 1;
        this.ev('stop', { x: q.x, y: S.pos.y, z: q.z }, i);
      }
    }
    if (!this.done && this.s > this.endS - 7 && Math.abs(S.speed) < 1.2) {
      this.done = true;
      this.ev('end');
    }
    this.aim();
  }
  private gateRang = false;
  private downT = 0;
  private excT = 0;
  private aim(): void {
    const g = this.goal;
    const S = this.semi;
    const set = (kind: Goal['kind'], x: number, z: number) => {
      g.kind = kind;
      g.x = x;
      g.z = z;
    };
    if (this.down) return set('rescue', this.down.v.pos.x, this.down.v.pos.z);
    if (this.seat === 'exc' && !this.mudOk && this.nearMud) return set('mud', this.mud.x, this.mud.z);
    if (this.seat === 'exc' && !this.loaded) return set('load', this.low.pos.x, this.low.pos.z);
    if (this.seat === 'exc' || this.seat === 'pick') return set('semi', S.pos.x, S.pos.z);
    if (this.seat === 'foot' && this.foot.to) {
      this.doorOf(this.foot.to, _a);
      return set(this.foot.to === 'exc' ? 'exc' : 'semi', _a.x, _a.z);
    }
    if (this.winch.on && this.winch.end) return set('pull', this.winch.end.pos.x, this.winch.end.pos.z);
    const p = this.map.road.at(Math.min(this.endS + 12, this.s + 15), R4);
    set(this.gate === 1 && this.s > this.gateS - 30 ? 'mud' : this.endS - this.s < 60 ? 'end' : 'road', p[0], p[2]);
  }

  /* ------------------------------ resgate ------------------------------ */
  /** lugar bom na pista, perto de s: plano, seco, sem barro nem ponte */
  safeS(s: number): number {
    const R = this.map.road;
    const b = this.map.stops.find((q) => q.kind === 'bridge')!.s;
    for (let d = 0; d < 200; d += 4)
      for (const q of d ? [s - d, s + d] : [s]) {
        if (q < 40 || q > R.L - 30) continue;
        if (q > b - 14 && q < b + 32) continue;
        let bad = false;
        for (const m of this.map.muds) if (q > m.s - m.hl - 4 && q < m.s + m.hl + 21) bad = true;
        for (let e = -18; e <= 6 && !bad; e += 6) if (Math.abs(R.curve(q + e)) > 0.045) bad = true;
        // trilho limpo: nada em pé em cima da pista e chão que aguenta
        for (let e = -16; e <= 8 && !bad; e += 4) {
          const p = R.at(q + e, R4);
          if (this.g.pass(p[0], p[2]) < 0.35 || Math.abs(this.g.heightAt(p[0], p[2]) - this.map.height(p[0], p[2])) > 0.5) bad = true;
        }
        if (!bad) return q;
      }
    return 60;
  }
  private callUncle(): void {
    this.uncleT = 4.5;
    this.craneOn = false;
    this.winch.release();
    this.ev('uncle');
  }
  private uncleDone(): void {
    this.uncleT = 0;
    this.uncles++;
    const past = this.stuck && !this.down && this.s > this.mud.s - this.mud.hl - 6;
    this.down = null;
    // atolado: puxa para a frente do barro; tombado: volta ao último lugar bom
    const inMud = Math.abs(this.s - this.mud.s) < this.mud.hl + 22;
    const s = past && inMud ? this.mud.s + this.mud.hl + 24 : clamp(this.s, 40, this.best);
    this.placeTrain(this.safeS(s));
    this.craneOn = false;
    this.winchFails = 0;
    if (!this.loaded) this.bringExc();
    if (this.seat !== 'semi') this.sit('semi');
    this.hold = null;
    this.downT = 0;
    this.think(0.2);
    this.ev('saved');
  }
  /** a escavadeira volta de carona e já fica acorrentada */
  private bringExc(): void {
    this.excT = 0;
    this.halt();
    this.loaded = true;
    this.low.setLoad(EXC_KG);
    this.rampWant = 0;
    this.job = '';
    this.dig.vol = 0;
    this.dig.swing = 0;
    this.stow();
    this.ev('chain', this.exc.pos);
  }
  private liftT = 0;
  private callCrane(): void {
    const w = this.down!.v;
    const R = this.map.road;
    const p = R.project(w.pos.x, w.pos.z, this.s);
    // arma na pista, ao lado da carga
    const q = R.at(p.s, [0, 0, 0, 0]);
    let x = q[0];
    let z = q[2];
    if (Math.hypot(x - w.pos.x, z - w.pos.z) < 6) {
      const sg = p.lat > 0 ? -1 : 1;
      x += Math.cos(q[3]) * sg * 6.5;
      z -= Math.sin(q[3]) * sg * 6.5;
    }
    this.crane.place(x, z, q[3]);
    this.craneOn = true;
    this.liftT = 0;
    this.actK = 0;
    this.ev('craneOn', this.crane.pos);
  }
  /** segurar: iça, espera parar de balançar, vira para a pista e desce */
  private craneStep(dt: number): void {
    const C = this.crane;
    const d = this.down;
    if (!d) {
      this.craneOn = false;
      return;
    }
    const hold = this.hold === 'lift';
    const w = d.v;
    if (!hold) {
      C.step(dt);
      return;
    }
    this.liftT += dt;
    if (!C.slings.length) {
      this.actK = Math.min(0.25, this.liftT / 20);
      if (C.auto(dt, w.pos.x, w.pos.z, w.pos.y + 4.2) || this.liftT > 14) {
        const [bw, , bl] = w.spec.dims;
        const L = w === this.semi ? [2.6, -2.2] : [bl * 0.36, -bl * 0.34];
        C.sling(w, L.flatMap((zz) => [new THREE.Vector3(bw * 0.48, 0.1, zz), new THREE.Vector3(-bw * 0.48, 0.1, zz)]));
        C.even(4);
        this.liftT = 0;
      }
      return;
    }
    // sobe devagar até desvirar, depois anda para a pista e desce
    const up = upY(w);
    const R = this.map.road;
    const p = R.project(w.pos.x, w.pos.z, this.s);
    const t = R.at(p.s, R4);
    const flat = up > 0.9;
    const gy = this.g.heightAt(w.pos.x, w.pos.z);
    this.actK = 0.3 + 0.6 * clamp((up + 0.4) / 1.4, 0, 1);
    const tx = flat ? t[0] : w.pos.x;
    const tz = flat ? t[2] : w.pos.z;
    const over = Math.hypot(w.pos.x - t[0], w.pos.z - t[2]) < 1.6;
    C.auto(dt, tx, tz, flat && over ? gy + 3.2 : gy + 5.6, 0.8);
    if ((flat && over && w.pos.y - gy < 2 && w.vel.length() < 0.7) || this.liftT > 34) {
      // pronto (ou demorou): o Tio Guincho confere, realinha a composição na pista
      this.craneOn = false;
      C.slings.length = 0;
      const ok = this.liftT <= 34;
      this.down = null;
      this.placeTrain(this.safeS(clamp(this.s, 40, this.best)));
      if (!this.loaded) this.bringExc();
      if (this.seat !== 'semi') this.sit('semi');
      this.hold = null;
      this.lifted = ok;
      this.actK = 0;
      this.think(0.2);
      this.ev('saved');
    }
  }
  /** último resgate foi terminado pelo guindaste (e não pelo tempo) */
  lifted = false;

  /* ------------------------------ companheiro ------------------------------ */
  private buddyStep(dt: number): void {
    const b = this.buddy!;
    const v = this.pick!;
    const mine = this.seat === 'pick';
    if (mine) {
      v.input.gas = this.ctl.gas;
      v.input.brake = this.ctl.brake;
      v.input.steer = this.ctl.steer;
      v.input.hand = this.ctl.hand;
    } else {
      b.drive(dt, this.T, { s: this.map.road.project(this.low.pos.x, this.low.pos.z, this.s).s - 9, v: this.semi.speed, x: this.low.pos.x, z: this.low.pos.z, foot: this.seat === 'foot' ? this.foot : null, stop: !!this.down || !this.loaded || this.stuck });
      if (b.order === 'fix') {
        if (this.seat === 'exc' || this.mudOk && this.loaded || !this.nearMud) b.order = 'follow';
        else {
          this.excAuto(dt, this.mudOk ? 'load' : 'fix');
          if (!this.loaded) this.dig.cut(0);
        }
      }
    }
    v.input.mode4 = 2;
    v.input.tyre = 2;
    v.step(dt, this.T, true);
    if (b.lost || upY(v) < 0.4 || v.pos.y < this.map.waterY(v.pos.x, v.pos.z) - 0.4) {
      // perdido e fora de vista: reaparece atrás do comboio
      this.placeOnRoad(v, Math.max(8, this.s - 34), 0);
      b.reset();
    }
  }
  order(o: Order): void {
    if (this.buddy) this.buddy.order = o;
  }

  /* ------------------------------ save ------------------------------ */
  save(): JSave {
    return {
      v: 1,
      s: Math.round(this.down ? this.safeS(this.s) : this.s),
      bridge: this.bridge.save(),
      gone: this.map.props.filter((p) => p.gone).map((p) => p.id),
      ground: this.g.save(40),
      loaded: this.loaded,
      exc: this.loaded ? undefined : [this.exc.pos.x, this.exc.pos.z, this.exc.yaw()].map((v) => Math.round(v * 100) / 100),
      tyre: this.tyre,
      time: Math.round(this.time),
      route: this.route,
      stop: this.stopI,
    };
  }
}
