/* ============================================================
 *  GARIMPO BRUTO — máquinas: garimpeiro (pá + carrinho de mão), pickup 4x4,
 *  caminhão basculante 6x4, escavadeira, trator de esteira e helicóptero com balde.
 *  Toda terra carrega ouro (g): cargas são {vol m³, gold g}.
 * ============================================================ */
import type { PourArc } from './water/pour';
import * as THREE from 'three';
import type { Track } from '../../3d/model/parts';
import { gripTo, handMesh } from '../../3d/model/hands';
import { type Cockpit, drawArm, drawBlade } from './models/cockpit';
import { buildDozer, buildExcavator, buildHeli, buildPickup, buildTruck, buildWorker, BW, C, EXC, linkBucket, PICK, poseBarrowHeap, posePickupHeap, poseTruckHeap, TRUCK, wheelMesh, type ExcavatorParts, type Ram, type TeleRam, type WorkerParts } from './models';
import type { RimStyle } from '../../3d/model/parts';
import { CELL, MAT_GRASS, type BladeState } from './terrain';
import { Vehicle, type VehSpec, type WheelDef } from './vehicle';
import type { World } from './world';
import type { Floors } from './floors';
// PAPER: garimpeiro = Bloop 2D de papel (src/3d/paper; chave PAPER_GAMES.garimpo)
import { mySpec, npcSpec, PaperChar, paperOn, type PaperSpec } from '../../3d/paper';
import { paperBodyColor } from '../../3d/paper/paperAvatar';
// FPKIT: andar compartilhado (aceleração da Cozinha + chão por altura sem tremor)
import { FpController, fpTuning, HeightGround, type SweepResult } from '../../3d/fpkit';

export type Kind = 'worker' | 'pickup' | 'truck' | 'excavator' | 'dozer' | 'heli';

/** entrada de controle (preenchida pelo HUD/teclado) */
export interface Ctl {
  /** analógico esquerdo (-1..1; y para BAIXO +) */
  mx: number;
  my: number;
  /** analógico direito (escavadeira) */
  rx: number;
  ry: number;
  gas: number;
  brake: number;
  hand: boolean;
  auto: boolean;
  gearSel: number;
  diff: boolean;
  mode4: 0 | 1 | 2;
  pressure: 0 | 1 | 2;
  /** ação principal segurada (PÁ, CAVAR, SOLTAR ÁGUA) */
  act: boolean;
  /** ação 2 (DESPEJAR / CAÇAMBA) — segurado */
  act2: boolean;
  up: boolean;
  down: boolean;
  /** a pé: correr, pular (toque) e água (segurado: enche na beira, derrama onde mira) */
  run: boolean;
  jump: boolean;
  wat: boolean;
  /** agachar; nadando, mergulhar */
  duck: boolean;
  /** modo especialista (painel completo) */
  expert: boolean;
  /** escavadeira: andar (true) ou braço */
  drive: boolean;
}
export function newCtl(): Ctl {
  return { mx: 0, my: 0, rx: 0, ry: 0, gas: 0, brake: 0, hand: false, auto: true, gearSel: 1, diff: false, mode4: 1, pressure: 1, act: false, act2: false, up: false, down: false, run: false, jump: false, wat: false, duck: false, expert: false, drive: true };
}

export interface Cargo {
  vol: number;
  gold: number;
  cap: number;
}
/** quem pode receber terra despejada num ponto (moega, caçamba...) */
export interface Receiver {
  /** devolve quanto aceitou (m³) */
  take(vol: number, gold: number): number;
}
export interface Env {
  world: World;
  /** câmera: guinada (para o garimpeiro andar relativo à tela) */
  camYaw: number;
  /** drop: a terra cai de cima (caçamba da escavadeira) — vale a caçamba de caminhão embaixo, em qualquer altura */
  receiverAt(x: number, y: number, z: number, self: Machine | null, slack?: number, drop?: boolean): Receiver | null;
  /** som curto */
  sfx(name: 'dig' | 'dump' | 'splash' | 'full' | 'clank' | 'call'): void;
  /** tira (vol < 0) ou põe água de verdade no mundo; devolve o volume que mudou */
  water?(x: number, z: number, vol: number): number;
  /** ESCAVAÇÃO (excav/): terra solta com física — o despejo vira torrões que caem e viram monte */
  pour?(x: number, y: number, z: number, vol: number, gold: number, spread: number): void;
  /** nuvem de poeira (k = força 0..1) */
  dust?(x: number, y: number, z: number, k: number): void;
  /** piso da área marcada com estacas em (x,z) — o CAVAR automático não passa dele (−∞ fora) */
  digFloor?(x: number, z: number): number;
  /** onde o CAVAR automático deve morder agora (ponto mais alto da área marcada ao alcance): rumo e distância */
  digAim?(x: number, z: number): { yaw: number; dist: number } | null;
  others: Machine[];
}

const SOIL_KG = 1600;
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

let NEXT = 1;
export abstract class Machine {
  readonly id = NEXT++;
  abstract readonly kind: Kind;
  readonly group = new THREE.Group();
  veh: Vehicle | null = null;
  cargo: Cargo = { vol: 0, gold: 0, cap: 0 };
  /** 0..1 — para o HUD ("cheio") */
  get fill(): number {
    return this.cargo.cap > 0 ? this.cargo.vol / this.cargo.cap : 0;
  }
  abstract update(dt: number, ctl: Ctl | null, env: Env): void;
  physics(dt: number, env: Env, controlled: boolean): void {
    this.veh?.step(dt, env.world.T, controlled);
  }
  abstract sync(dt: number): void;
  get pos(): THREE.Vector3 {
    return this.veh ? this.veh.pos : this.group.position;
  }
  yaw(): number {
    return this.veh ? this.veh.yaw() : this.group.rotation.y;
  }
  /** distância e altura da câmera de perseguição; yaw extra (casa da escavadeira) */
  cam = { dist: 9, height: 3.6, look: 1.4, yawOff: 0 };
  /** posto do motorista em 1ª pessoa (models/cockpit.ts) */
  cockpit: Cockpit | null = null;
  /** raio de colisão e centros ao longo do comprimento */
  rad = 1;
  circles: number[] = [0];
  /** ponto da porta (onde o garimpeiro entra) */
  door = new THREE.Vector3(1.4, 0, 0);
  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
  /** rede: estado extra da máquina (articulações) — o anfitrião manda, o convidado aplica */
  netExtra(): number[] {
    return [];
  }
  /** rede (convidado): pose vinda do anfitrião, sem simular (sem cavar, sem física) */
  netApply(x: number, y: number, z: number, q: THREE.Quaternion, speed: number, steer: number, ex: number[], dt: number): void {
    void ex;
    const v = this.veh;
    if (!v) return;
    v.pos.set(x, y, z);
    v.q.copy(q);
    v.vel.set(0, 0, 0);
    v.speed = speed;
    v.input.steer = steer;
    v.asleep = true;
    for (let i = 0; i < v.spin.length; i++) v.spin[i] += (speed * dt) / (v.spec.wheels[i]?.r || 0.5);
    this.syncLoad();
  }
  /** suspensão (rodas) para o retrato */
  netSusp(): number[] {
    const v = this.veh;
    return v && !v.spec.tracked ? Array.from(v.susp, (s) => Math.round(s * 100) / 100) : [];
  }
  netSetSusp(a: number[] | undefined): void {
    const v = this.veh;
    if (!v || !a) return;
    for (let i = 0; i < a.length && i < v.susp.length; i++) v.susp[i] = a[i];
  }
  /** carga em kg (física) */
  protected syncLoad(): void {
    this.veh?.setLoad(this.cargo.vol * SOIL_KG);
  }
}

/* ============================== veículo com rodas ============================== */
abstract class Wheeled extends Machine {
  protected wheels: THREE.Object3D[] = [];
  protected body!: THREE.Object3D;
  /** visual da roda i (largura, aro, afastamento lateral) — a física usa só o spec */
  protected look: ((i: number) => { w: number; x?: number; rim?: number; style?: RimStyle }) | null = null;
  protected setup(spec: VehSpec, body: THREE.Object3D): void {
    this.veh = new Vehicle(spec);
    this.body = body;
    this.group.add(body);
    if (!spec.tracked)
      for (const w of spec.wheels) {
        const l = this.look?.(this.wheels.length);
        const m = wheelMesh(w.r, l?.w ?? 0.42, l?.rim, l?.style);
        m.userData.x = l?.x ? Math.sign(w.x) * l.x : w.x;
        this.wheels.push(m);
        this.group.add(m);
      }
    this.rad = spec.rad;
    this.circles = spec.circles;
  }
  sync(): void {
    const v = this.veh!;
    this.group.position.copy(v.pos);
    this.group.quaternion.copy(v.q);
    const W = v.spec.wheels;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = W[i];
      const m = this.wheels[i];
      m.position.set(m.userData.x as number, w.y - v.susp[i], w.z);
      m.rotation.set(v.spin[i], -v.input.steer * v.spec.steerMax * w.steer, 0, 'YXZ');
    }
  }
}

function wheels4(x: number, y: number, zf: number, zr: number, r: number): WheelDef[] {
  return [
    { x, y, z: zf, r, steer: 1, axle: 0, side: 1 },
    { x: -x, y, z: zf, r, steer: 1, axle: 0, side: -1 },
    { x, y, z: zr, r, steer: 0, axle: 1, side: 1 },
    { x: -x, y, z: zr, r, steer: 0, axle: 1, side: -1 },
  ];
}
function applyDrive(v: Vehicle, ctl: Ctl | null): void {
  const i = v.input;
  if (!ctl) {
    i.gas = i.brake = i.steer = 0;
    i.hand = true;
    return;
  }
  i.steer = ctl.mx;
  i.gas = ctl.gas;
  i.brake = ctl.brake;
  if (ctl.expert) {
    i.hand = ctl.hand;
    i.auto = ctl.auto;
    i.gearSel = ctl.gearSel;
    i.diff = ctl.diff;
    i.mode4 = ctl.mode4;
    i.pressure = ctl.pressure;
  } else {
    // modo simples: o carro se ajeita sozinho (4x4 ligado, bloqueio quando patina)
    i.hand = false;
    i.auto = true;
    i.mode4 = 1;
    i.pressure = 1;
    let sl = 0;
    for (let k = 0; k < v.slip.length; k++) sl = Math.max(sl, v.slip[k]);
    i.diff = sl > 0.4 || (i.diff && sl > 0.05);
  }
  v.wake();
}

/* ============================== PICKUP ============================== */
export class Pickup extends Wheeled {
  readonly kind = 'pickup';
  constructor() {
    super();
    const p = buildPickup();
    this.cockpit = p.cockpit;
    this.look = () => PICK.look;
    this.setup(
      {
        mass: 2100,
        dims: [1.9, 1.5, 5],
        wheels: wheels4(0.86, -0.3, 1.52, -1.45, 0.44),
        rest: 0.36,
        travel: 0.3,
        sag: 0.13,
        tracked: false,
        steerMax: 0.55,
        force: 10500,
        tops: [5, 5, 9, 13, 18, 23, 28],
        drive2: [1],
        drive4: [0, 1],
        grip: 1,
        belly: [[0.8, -0.35, 2.3], [-0.8, -0.35, 2.3], [0.8, -0.35, -2.3], [-0.8, -0.35, -2.3], [0.7, 0.95, 0.6], [-0.7, 0.95, 0.6], [0.7, 0.95, -0.6], [-0.7, 0.95, -0.6]],
        rad: 1.1,
        circles: [-1.5, 0, 1.5],
      },
      p.body,
    );
    this.cargo.cap = 0.8;
    this.cam = { dist: 8.5, height: 3.2, look: 1.2, yawOff: 0 };
    this.door.set(1.5, 0, 0.3);
    this.heap = p.heap;
  }
  private heap: THREE.Object3D;
  /** caçamba: caixa local onde cai a terra */
  inBed(p: THREE.Vector3, slack = 0): boolean {
    _v.copy(p).sub(this.veh!.pos).applyQuaternion(_q.copy(this.veh!.q).invert());
    return Math.abs(_v.x) < 0.95 + slack && _v.z > -2.5 - slack && _v.z < -0.7 + slack && _v.y > -0.3 && _v.y < 2.6 + slack;
  }
  update(_dt: number, ctl: Ctl | null): void {
    applyDrive(this.veh!, ctl);
    this.pose();
  }
  private pose(): void {
    posePickupHeap(this.heap, this.fill);
    this.syncLoad();
  }
  netApply(x: number, y: number, z: number, q: THREE.Quaternion, speed: number, steer: number, ex: number[], dt: number): void {
    super.netApply(x, y, z, q, speed, steer, ex, dt);
    this.pose();
  }
  /** descarrega devagar num recebedor (moega) */
  unload(dt: number, r: Receiver): number {
    if (this.cargo.vol <= 0) return 0;
    const v = Math.min(this.cargo.vol, dt * 0.5);
    const g = (this.cargo.gold * v) / this.cargo.vol;
    const took = r.take(v, g);
    this.cargo.gold -= (g * took) / v;
    this.cargo.vol -= took;
    if (this.cargo.vol < 1e-4) this.cargo.vol = this.cargo.gold = 0;
    return took;
  }
}

/* ============================== CAMINHÃO 6x4 ============================== */
export class Truck extends Wheeled {
  readonly kind = 'truck';
  private bed: THREE.Group;
  private heap: THREE.Object3D;
  private gate: THREE.Object3D;
  private ram: TeleRam;
  tilt = 0;
  /** caçamba subindo (botão alterna) */
  raise = false;
  constructor() {
    super();
    const t = buildTruck();
    this.cockpit = t.cockpit;
    const r = 0.56;
    this.look = (i) => (i < 2 ? { ...TRUCK.front, rim: 0xd9d4c6, style: 'truck' } : { ...TRUCK.rear, rim: 0xd9d4c6, style: 'dual' });
    this.setup(
      {
        mass: 9500,
        dims: [2.5, 3, 8],
        wheels: [
          { x: 1.08, y: -0.4, z: 2.6, r, steer: 1, axle: 0, side: 1 },
          { x: -1.08, y: -0.4, z: 2.6, r, steer: 1, axle: 0, side: -1 },
          { x: 1.08, y: -0.4, z: -1.35, r, steer: 0, axle: 1, side: 1 },
          { x: -1.08, y: -0.4, z: -1.35, r, steer: 0, axle: 1, side: -1 },
          { x: 1.08, y: -0.4, z: -2.75, r, steer: 0, axle: 2, side: 1 },
          { x: -1.08, y: -0.4, z: -2.75, r, steer: 0, axle: 2, side: -1 },
        ],
        rest: 0.42,
        travel: 0.32,
        sag: 0.11,
        tracked: false,
        steerMax: 0.5,
        force: 62000,
        tops: [4, 4, 7, 10, 14, 18, 22],
        drive2: [1],
        drive4: [1, 2],
        grip: 1,
        belly: [[1, -0.4, 3.7], [-1, -0.4, 3.7], [1, -0.35, -3.9], [-1, -0.35, -3.9], [1.1, 1.8, 2.8], [-1.1, 1.8, 2.8], [1.1, 1.5, -2], [-1.1, 1.5, -2]],
        rad: 1.35,
        circles: [-2.6, -0.6, 1.5, 3.0],
      },
      t.body,
    );
    this.bed = t.bed;
    this.gate = t.gate;
    this.heap = t.heap;
    this.ram = t.ram;
    this.cargo.cap = 8;
    this.cam = { dist: 13, height: 5, look: 1.8, yawOff: 0 };
    this.door.set(1.8, 0, 2.6);
  }
  inBed(p: THREE.Vector3, slack = 0): boolean {
    if (this.tilt > 0.15) return false;
    _v.copy(p).sub(this.veh!.pos).applyQuaternion(_q.copy(this.veh!.q).invert());
    return Math.abs(_v.x) < 1.25 + slack && _v.z > -4.0 - slack && _v.z < -0.2 + slack && _v.y > -0.2 && _v.y < 4.5 + slack;
  }
  update(dt: number, ctl: Ctl | null, env: Env): void {
    applyDrive(this.veh!, ctl);
    if (ctl) this.raise = ctl.act2 ? true : this.raise;
    const want = this.raise ? 0.85 : 0;
    this.tilt += Math.sign(want - this.tilt) * Math.min(Math.abs(want - this.tilt), dt * 0.45);
    this.poseBed();
    // despejo pela traseira
    if (this.tilt > 0.4 && this.cargo.vol > 0) {
      const rate = (this.tilt - 0.35) * 3.2 * dt;
      const v = Math.min(this.cargo.vol, rate);
      const g = (this.cargo.gold * v) / this.cargo.vol;
      this.group.updateMatrixWorld();
      _v2.set(0, 0.2, -4.6);
      this.group.localToWorld(_v2);
      const rc = env.receiverAt(_v2.x, _v2.y, _v2.z, this, 1.2);
      let took = 0;
      if (rc) took = rc.take(v, g);
      if (took < v) {
        _v3.set(0, 0, -5.4);
        this.group.localToWorld(_v3);
        env.world.T.deposit(_v3.x, _v3.z, v - took, 1.6, g / v);
        env.world.T.relax(_v3.x, _v3.z, 3);
      }
      this.cargo.vol -= v;
      this.cargo.gold -= g;
      if (this.cargo.vol < 1e-4) {
        this.cargo.vol = this.cargo.gold = 0;
        this.raise = false;
      }
      if (Math.random() < 0.7) {
        const T = env.world.T;
        env.world.clods.spawn(_v2.x + (Math.random() - 0.5) * 1.8, _v2.y, _v2.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5), -0.5, (Math.random() - 0.5), 0.12 + Math.random() * 0.12, 0.5, 0.25, 0.12);
        void T;
      }
    }
    this.poseHeap();
    this.syncLoad();
  }
  private poseBed(): void {
    this.bed.rotation.x = -this.tilt;
    this.bed.updateMatrix();
    // a tampa pende na vertical enquanto a caçamba sobe
    this.gate.rotation.x = this.tilt;
    _v3.set(0, TRUCK.ramB[0], TRUCK.ramB[1]).applyMatrix4(this.bed.matrix);
    this.ram.set(0, TRUCK.ramA[0], TRUCK.ramA[1], _v3.x, _v3.y, _v3.z);
  }
  /** monte na caçamba: já aparece com uma caçambada (cresce em raiz: 1 de 9 já se vê) */
  private poseHeap(): void {
    poseTruckHeap(this.heap, this.fill);
  }
  netExtra(): number[] {
    return [Math.round(this.tilt * 100) / 100];
  }
  netApply(x: number, y: number, z: number, q: THREE.Quaternion, speed: number, steer: number, ex: number[], dt: number): void {
    super.netApply(x, y, z, q, speed, steer, ex, dt);
    this.tilt = ex[0] ?? 0;
    this.poseBed();
    this.poseHeap();
  }
}

/* ============================== esteiras ============================== */
function trackWheels(gauge: number, y: number, len: number, r: number): WheelDef[] {
  const out: WheelDef[] = [];
  for (const s of [1, -1] as const)
    for (let i = 0; i < 3; i++) out.push({ x: s * gauge, y, z: -len / 2 + (i * len) / 2, r, steer: 0, axle: i, side: s });
  return out;
}

/* ============================== TRATOR (lâmina) ============================== */
export class Dozer extends Wheeled {
  readonly kind = 'dozer';
  private blade: THREE.Group;
  private rams: Ram[];
  private track: Track;
  lift = 0.2;
  private bst: BladeState = { carry: 0, gold: 0 };
  constructor() {
    super();
    const d = buildDozer();
    this.setup(
      {
        mass: 18000,
        dims: [3, 2.6, 4.4],
        wheels: trackWheels(1.08, -0.62, 3.0, 0.39),
        rest: 0.1,
        travel: 0.08,
        sag: 0.04,
        tracked: true,
        steerMax: 0,
        force: 0,
        tops: [2.2, 2.6],
        drive2: [],
        drive4: [],
        grip: 1,
        belly: [[1.6, -0.6, 3.1], [-1.6, -0.6, 3.1], [1.2, -0.7, -2.1], [-1.2, -0.7, -2.1], [0.7, 1.7, -0.95], [-0.7, 1.7, -0.95]],
        rad: 1.6,
        circles: [-1.2, 0.4, 2.2],
      },
      d.body,
    );
    this.blade = d.blade;
    this.track = d.track;
    this.cockpit = d.cockpit;
    this.rams = d.rams;
    this.cam = { dist: 10, height: 4.5, look: 1.0, yawOff: 0 };
    this.door.set(1.9, 0, -0.9);
  }
  update(dt: number, ctl: Ctl | null, env: Env): void {
    const v = this.veh!;
    const i = v.input;
    if (ctl) {
      i.steer = ctl.mx;
      i.gas = ctl.gas;
      i.brake = ctl.brake;
      if (ctl.up) this.lift = Math.min(0.95, this.lift + dt * 0.6);
      if (ctl.down) this.lift = Math.max(-0.3, this.lift - dt * 0.6);
      v.wake();
    } else {
      i.steer = i.gas = i.brake = 0;
    }
    this.poseBlade();
    // fio da lâmina no mundo
    this.group.updateMatrixWorld();
    _v.set(1.72, -0.66, 0.16).applyMatrix4(this.blade.matrixWorld);
    _v2.set(-1.72, -0.66, 0.16).applyMatrix4(this.blade.matrixWorld);
    _v3.set(0, 0, 1).applyQuaternion(v.q);
    const fl = Math.hypot(_v3.x, _v3.z) || 1;
    const dx = _v3.x / fl;
    const dz = _v3.z / fl;
    const T = env.world.T;
    const cut = T.blade(_v.x, _v.z, _v.y, _v2.x, _v2.z, _v2.y, dx, dz, 0, this.bst, 0.03);
    // resistência proporcional à terra na frente da lâmina
    v.toolDrag = Math.min(120000, this.bst.carry * 26000 + cut * 400000);
    if (cut > 0.0006 || this.bst.carry > 0.05) {
      T.relax((_v.x + _v2.x) / 2 + dx, (_v.z + _v2.z) / 2 + dz, 3.2);
      const sp = Math.abs(v.speed);
      if (sp > 0.3 && Math.random() < 0.5 + cut * 30) {
        const t = Math.random();
        const x = _v.x + (_v2.x - _v.x) * t + dx * 0.8;
        const z = _v.z + (_v2.z - _v.z) * t + dz * 0.8;
        env.world.clods.spawn(x, T.heightAt(x, z) + 0.6, z, dx * sp * 0.8 + (Math.random() - 0.5), 1.4 + Math.random() * 1.6, dz * sp * 0.8 + (Math.random() - 0.5), 0.1 + Math.random() * 0.16, 0.62, 0.29, 0.13);
      }
    }
    if (!ctl) this.bst.carry *= 0.99;
  }
  private poseBlade(): void {
    this.blade.position.y = this.lift - 0.42;
    this.blade.rotation.x = -this.lift * 0.12;
    this.blade.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const sx = i ? -0.62 : 0.62;
      _v3.set(sx, 0.25, -0.2).applyMatrix4(this.blade.matrix);
      this.rams[i].set(sx, 0.62, 1.55, _v3.x, _v3.y, _v3.z);
    }
  }
  /** esteira anda com a rotação das rodas da física */
  sync(): void {
    super.sync();
    const sp = this.veh!.spin;
    this.track.set((sp[0] + sp[1] + sp[2]) / 3, (sp[3] + sp[4] + sp[5]) / 3);
  }
  /** telinha da cabine: altura da lâmina */
  drawMonitor(x: CanvasRenderingContext2D, w: number, h: number): void {
    drawBlade(x, w, h, this.lift, Math.min(1, this.bst.carry));
  }
  netExtra(): number[] {
    return [Math.round(this.lift * 100) / 100];
  }
  netApply(x: number, y: number, z: number, q: THREE.Quaternion, speed: number, steer: number, ex: number[], dt: number): void {
    super.netApply(x, y, z, q, speed, steer, ex, dt);
    this.lift = ex[0] ?? this.lift;
    this.poseBlade();
  }
}

/* ============================== ESCAVADEIRA ============================== */
/** alcances (ângulo do braço) que o CAVAR automático alterna sem área marcada */
const REACH = [1.0, 1.28, 0.82, 1.14];
export class Excavator extends Wheeled {
  readonly kind = 'excavator';
  private p: ExcavatorParts;
  swing = 0;
  boomA = 0.35;
  armA = 1.3;
  bucketA = 0.8;
  private phase = 0;
  private bdug = 0;
  /** ESCAVAÇÃO: quanto as articulações se mexem agora (0..1) e a força na terra (0..1) — som e monitor */
  hyd = 0;
  strain = 0;
  /** quanto a ponta está enterrada (m) */
  bury = 0;
  private dustT = 0;
  private cycle = 0;
  private phaseT = 0;
  private cutI = 0;
  private aimR = 0;
  private digY = 0;
  constructor() {
    super();
    const p = buildExcavator();
    this.p = p;
    this.setup(
      {
        mass: 21000,
        dims: [3, 2.8, 4.6],
        wheels: trackWheels(1.15, -0.6, 3.2, 0.4),
        rest: 0.1,
        travel: 0.08,
        sag: 0.04,
        tracked: true,
        steerMax: 0,
        force: 0,
        tops: [1.8, 2.0],
        drive2: [],
        drive4: [],
        grip: 1,
        belly: [[1.4, -0.6, 2.2], [-1.4, -0.6, 2.2], [1.4, -0.6, -2.2], [-1.4, -0.6, -2.2], [1.2, 2.3, -1], [-1.2, 2.3, -1]],
        rad: 1.7,
        circles: [-1.2, 0.9],
      },
      p.body,
    );
    this.cargo.cap = 0.9;
    this.cockpit = this.p.cockpit;
    this.cam = { dist: 11, height: 5.5, look: 1.4, yawOff: 0 };
    this.door.set(2.1, 0, 0.5);
  }
  /** ponta da caçamba (mundo) */
  tip(out: THREE.Vector3): THREE.Vector3 {
    return this.p.tip.getWorldPosition(out);
  }
  /** olho do operador (mundo): logo à frente do vidro da cabine, girando com a casa */
  cabEye(out: THREE.Vector3): THREE.Vector3 {
    return this.p.house.localToWorld(out.set(0.98, 2.0, 1.3));
  }
  /** telinha da cabine: lança, braço e concha de lado, com a linha do chão */
  drawMonitor(x: CanvasRenderingContext2D, w: number, h: number): void {
    drawArm(x, w, h, this.boomA, this.armA, this.bucketA, this.fill, this.bury);
  }
  /** direção para onde a casa (cabine + lança) aponta */
  headYaw(): number {
    return this.yaw() + this.swing;
  }
  update(dt: number, ctl: Ctl | null, env: Env): void {
    const v = this.veh!;
    const i = v.input;
    const T = env.world.T;
    const a0 = this.swing;
    const a1 = this.boomA;
    const a2 = this.armA;
    const a3 = this.bucketA;
    if (ctl && ctl.drive) {
      i.steer = ctl.mx;
      i.gas = ctl.gas;
      i.brake = ctl.brake;
      v.wake();
    } else i.steer = i.gas = i.brake = 0;
    if (ctl && !ctl.drive) {
      // ISO: esquerdo = giro (x) + braço (y); direito = lança (y) + caçamba (x)
      // RESISTÊNCIA DA TERRA: com a caçamba enterrada o braço fica pesado (dá para sentir a força)
      const res = this.cargo.vol < this.cargo.cap - 1e-3 ? 1 - 0.5 * Math.min(1, this.bury / 0.7) : 1;
      this.swing -= ctl.mx * dt * 0.9 * (this.bury > 0.25 ? 0.35 : 1);
      this.armA += ctl.my * dt * 0.9 * res;
      this.boomA -= ctl.ry * dt * 0.6 * (ctl.ry > 0 ? res : 1);
      this.bucketA -= ctl.rx * dt * 1.4 * res;
      // CAVAR automático (segura): estica, desce, puxa enchendo, levanta
      if (ctl.act) this.autoDig(dt, T, env);
      else this.phase = this.phaseT = 0;
      if (ctl.act2) this.bucketA -= dt * 2.6; // despejar
    }
    this.cam.yawOff = this.swing + (ctl && !ctl.drive ? 0.38 : 0);
    this.poseArm();
    // som hidráulico / monitor: velocidade das articulações (depois dos limites) e força na terra
    const mv = (Math.abs(this.swing - a0) * 0.9 + Math.abs(this.boomA - a1) * 1.4 + Math.abs(this.armA - a2) + Math.abs(this.bucketA - a3) * 0.6) / Math.max(1e-3, dt);
    this.hyd += (Math.min(1, mv / 0.9) - this.hyd) * Math.min(1, dt * 8);
    // cavar: ponta abaixo do chão enchendo a caçamba
    this.dirt(dt, env, T);
    this.strain += ((mv > 0.05 ? Math.min(1, this.bury / 0.5) : 0) - this.strain) * Math.min(1, dt * 6);
  }
  /** articulações → malhas e pistões */
  private poseArm(): void {
    this.boomA = Math.max(-0.55, Math.min(1.05, this.boomA));
    this.armA = Math.max(0.35, Math.min(2.55, this.armA));
    this.bucketA = Math.max(-0.75, Math.min(2.45, this.bucketA));
    const p = this.p;
    p.house.rotation.y = this.swing;
    p.boom.rotation.x = -this.boomA;
    p.arm.rotation.x = this.armA;
    p.bucket.rotation.x = this.bucketA;
    // pistões (entre pinos de peças diferentes)
    this.group.updateMatrixWorld(true);
    const pin = (cyl: Ram, par: THREE.Object3D, ax: number, ay: number, az: number, other: THREE.Object3D, bx: number, by: number, bz: number) => {
      _v3.set(bx, by, bz);
      other.localToWorld(_v3);
      par.worldToLocal(_v3);
      cyl.set(ax, ay, az, _v3.x, _v3.y, _v3.z);
    };
    const [[hy, hz], [by, bz]] = EXC.boomPin;
    const [[ay, az], [ry, rz]] = EXC.armPin;
    pin(p.cylBoom, p.house, 0, hy, hz, p.boom, 0, by, bz);
    pin(p.cylArm, p.boom, 0, ay, az, p.arm, 0, ry, rz);
    // caçamba: o pistão empurra o balancim, que puxa a concha pelo tirante
    const [qy, qz] = linkBucket(p, this.bucketA);
    p.cylBucket.set(0, EXC.bucketPin[0], EXC.bucketPin[1], 0, qy, qz);
    const sp = this.veh!.spin;
    p.track.set((sp[0] + sp[1] + sp[2]) / 3, (sp[3] + sp[4] + sp[5]) / 3);
    this.group.updateMatrixWorld(true);
    p.heap.visible = this.cargo.vol > 0.02;
    p.heap.scale.setScalar(0.5 + this.fill * 0.6);
  }
  netExtra(): number[] {
    const r = (v: number) => Math.round(v * 1000) / 1000;
    return [r(this.swing), r(this.boomA), r(this.armA), r(this.bucketA)];
  }
  netApply(x: number, y: number, z: number, q: THREE.Quaternion, speed: number, steer: number, ex: number[], dt: number): void {
    super.netApply(x, y, z, q, speed, steer, ex, dt);
    if (ex.length >= 4) [this.swing, this.boomA, this.armA, this.bucketA] = ex;
    this.group.position.copy(this.veh!.pos);
    this.group.quaternion.copy(this.veh!.q);
    this.poseArm();
  }
  /** ponta cavando / caçamba despejando (só o anfitrião) */
  private dirt(dt: number, env: Env, T: import('./terrain').Terrain): void {
    const p = this.p;
    this.tip(_v);
    const gy = T.heightAt(_v.x, _v.z);
    this.bury = Math.max(0, gy - _v.y);
    // boca da caçamba para baixo → derrama
    _v2.set(0, -1, 0).applyQuaternion(p.bucket.getWorldQuaternion(_q));
    const mouthDown = _v2.y < -0.55 && this.bucketA < 0.35;
    if (_v.y < gy - 0.04 && this.cargo.vol < this.cargo.cap && !mouthDown && this.bucketA > -0.3) {
      // CORTE NA LARGURA DA CAÇAMBA: três pontos ao longo do fio de corte (não uma bola na ponta) —
      // a vala sai da largura da caçamba, com fundo plano. A terra RESISTE: entra no máximo
      // ~0,42 m³/s (um balde cheio leva uns 2 s puxando), então dá para ver a vala abrindo.
      _v2.set(1, 0, 0).applyQuaternion(p.house.getWorldQuaternion(_q));
      let got = 0;
      let gold = 0;
      const budget = Math.min(this.cargo.cap - this.cargo.vol, 0.42 * dt);
      this.cutI = (this.cutI + 1) % 3;
      for (let q = 0; q < 3; q++) {
        const o = (((q + this.cutI) % 3) - 1) * 0.4;
        const x = _v.x + _v2.x * o;
        const z = _v.z + _v2.z * o;
        const room = Math.min(budget - got, (budget / 3) * 1.5);
        if (room <= 1e-5 || _v.y >= T.heightAt(x, z) - 0.04) continue;
        const gq = T.dig(x, _v.y + 0.04, z, 0.5, room, 0.6 * dt);
        if (gq > 0) {
          got += gq;
          gold += T.goldOut;
        }
      }
      if (got > 0) {
        this.cargo.vol += got;
        this.cargo.gold += gold;
        // parede de corte em pé na terra firme (≈75°); a terra solta continua escorrendo a 36°
        T.relax(_v.x, _v.z, 2.5, 0.72, 3.6);
        this.bdug += got;
        this.dustT -= dt;
        if (this.dustT <= 0) {
          this.dustT = 0.12;
          env.dust?.(_v.x, gy + 0.15, _v.z, 0.6);
        }
        if (this.bdug > 0.05) {
          this.bdug = 0;
          env.sfx('dig');
          const grassy = T.mat[T.idx(_v.x + _v2.x * 1.2, _v.z + _v2.z * 1.2)] === MAT_GRASS;
          T.tear(_v.x, _v.z, 1.8);
          for (let q = 0; q < 3; q++) {
            // torrões pulando do corte; em cima de grama saem leivas verdes (grama arrancada)
            const sod = grassy && q > 0;
            env.world.clods.spawn(_v.x + (Math.random() - 0.5) * 0.9, gy + 0.15, _v.z + (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 2.2, 1.6 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2, 0.1 + Math.random() * 0.13, sod ? 0.25 : 0.45, sod ? 0.42 : 0.21, sod ? 0.12 : 0.1);
          }
        }
        if (this.cargo.vol >= this.cargo.cap - 1e-3) env.sfx('full');
      }
    }
    if (mouthDown && this.cargo.vol > 0) {
      const amt = Math.min(this.cargo.vol, dt * 0.6);
      const g = (this.cargo.gold * amt) / this.cargo.vol;
      p.heap.getWorldPosition(_v3);
      if (env.pour) {
        // TERRA SOLTA COM FÍSICA: vira torrões que caem, rolam e empilham (ou entram na caçamba embaixo)
        env.pour(_v3.x, _v3.y - 0.25, _v3.z, amt, g, 0.42);
      } else {
        // caçamba de caminhão embaixo (em qualquer altura, com folga): a terra cai dentro dela
        const rc = env.receiverAt(_v3.x, _v3.y, _v3.z, this, 1.4, true);
        let took = 0;
        if (rc) took = rc.take(amt, g);
        if (took < amt) {
          T.deposit(_v3.x, _v3.z, amt - took, 1.1, g / amt);
          T.relax(_v3.x, _v3.z, 2.6);
        }
        if (Math.random() < 0.8) env.world.clods.spawn(_v3.x + (Math.random() - 0.5) * 0.8, _v3.y - 0.3, _v3.z + (Math.random() - 0.5) * 0.8, 0, -1, 0, 0.1 + Math.random() * 0.14, 0.6, 0.28, 0.13);
      }
      this.cargo.vol -= amt;
      this.cargo.gold -= g;
      if (this.cargo.vol < 1e-4) this.cargo.vol = this.cargo.gold = 0;
      if (Math.random() < dt * 4) env.sfx('dump');
    }
    p.heap.visible = this.cargo.vol > 0.02;
    p.heap.scale.setScalar(0.5 + this.fill * 0.6);
  }
  /**
   * CAVAR automático (segura o botão): mira → estica → desce até morder → PUXA enchendo → levanta.
   * A terra tem resistência: a caçamba só avança na velocidade em que corta (ver dirt()), então dá
   * para ver o balde enchendo e a vala abrindo. Com área marcada (estacas) ele mira sozinho o ponto
   * mais alto que falta e não passa do piso da área.
   */
  private autoDig(dt: number, T: import('./terrain').Terrain, env: Env): void {
    this.tip(_v);
    const gy = T.heightAt(_v.x, _v.z);
    const bury = Math.max(0, gy - _v.y);
    // cheia — ou quase, depois de uma puxada (não abre a caçamba de novo: derramaria o que pegou)
    const full = this.cargo.vol >= this.cargo.cap * 0.97 || (this.phase === 3 && this.cargo.vol >= this.cargo.cap * 0.5);
    if (full) this.phase = 3;
    this.phaseT += dt;
    const go = (ph: number) => {
      this.phase = ph;
      this.phaseT = 0;
    };
    const tipR = Math.hypot(_v.x - this.pos.x, _v.z - this.pos.z);
    switch (this.phase) {
      case 0: {
        // abre a caçamba, tira a ponta do chão e mira
        const open = 0.42; // dentes para a frente; abaixo de 0,35 a caçamba derrama
        this.bucketA += Math.sign(open - this.bucketA) * Math.min(Math.abs(open - this.bucketA), dt * 1.8);
        if (_v.y < gy + 0.5) this.boomA += dt * 0.6;
        const aim = bury > 0.02 ? null : env.digAim?.(this.pos.x, this.pos.z);
        this.aimR = 0;
        if (aim) {
          let ds = aim.yaw - this.headYaw();
          ds = Math.atan2(Math.sin(ds), Math.cos(ds));
          this.swing += Math.sign(ds) * Math.min(Math.abs(ds), dt * 0.8);
          this.aimR = aim.dist + 0.55;
          const moved = this.reach(dt, tipR);
          if (Math.abs(ds) < 0.04 && (Math.abs(tipR - this.aimR) < 0.35 || !moved)) go(1);
        } else if (bury <= 0.02) {
          // sem área: muda um pouco o alcance a cada balde (abre uma vala, não um poço)
          const tgt = REACH[this.cycle % REACH.length];
          this.armA += Math.sign(tgt - this.armA) * Math.min(Math.abs(tgt - this.armA), dt * 1.2);
          if (Math.abs(this.armA - tgt) < 0.05) go(1);
        }
        break;
      }
      case 1: {
        // desce a lança; ao tocar a terra a descida fica pesada (só afunda o que corta)
        if (this.aimR) this.reach(dt, tipR);
        if (bury <= 0) this.digY = Math.max(gy - 0.45, env.digFloor?.(_v.x, _v.z) ?? -1e9);
        this.boomA -= dt * 0.55 * Math.max(0.06, 1 - bury / 0.22);
        if (_v.y <= this.digY + 0.06 || this.boomA <= -0.54 || (bury > 0 && this.phaseT > 4)) go(2);
        break;
      }
      case 2: {
        // PUXA: recolhe o braço segurando a profundidade e vai fechando a caçamba
        const k = Math.max(0.08, 1 - bury / 0.4);
        const floor = env.digFloor?.(_v.x, _v.z) ?? -1e9;
        // profundidade: 0,45 m abaixo da terra AINDA NÃO CORTADA logo à frente da caçamba (acompanha o morro)
        const f = 0.9 / Math.max(0.5, tipR);
        const ahead = T.heightAt(_v.x - (_v.x - this.pos.x) * f, _v.z - (_v.z - this.pos.z) * f);
        const want = Math.max(Math.min(this.digY, ahead - 0.45), floor - 0.02);
        this.armA += dt * 0.42 * k;
        this.boomA -= Math.max(-dt * 0.5, Math.min(dt * 0.5, (_v.y - want) * dt * 2.2));
        this.bucketA += dt * 0.3;
        if (this.armA > 2.25 || this.phaseT > 6 || this.bucketA > 1.5) go(3);
        break;
      }
      case 3: // levanta com a caçamba fechada
        this.bucketA += Math.sign(2.0 - this.bucketA) * Math.min(Math.abs(2.0 - this.bucketA), dt * 1.5);
        // cheia: levanta bem alto (passa por cima da caçamba do caminhão); vazia: só o bastante para mirar de novo
        const up = full ? 0.98 : 0.6;
        this.boomA += Math.sign(up - this.boomA) * Math.min(Math.abs(up - this.boomA), dt * 0.6);
        if (!full && this.boomA > 0.55 && this.bucketA > 1.9) {
          go(0);
          this.cycle++;
        }
        break;
    }
  }
  /** ajusta o braço para a ponta ficar a `aimR` m do centro (mais ângulo = mais perto); devolve se mexeu */
  private reach(dt: number, tipR: number): boolean {
    const err = tipR - this.aimR;
    const a0 = this.armA;
    this.armA = Math.max(0.36, Math.min(2.2, this.armA + Math.sign(err) * Math.min(Math.abs(err) * 1.6, dt * 1.1)));
    return Math.abs(this.armA - a0) > 1e-5;
  }
}

/* ============================== GARIMPEIRO ============================== */
type Terrain = import('./terrain').Terrain;
/** pegadores: na frente do corpo do Bloop (m) e altura das mãos acima dos pés */
const GRIP_Z = 0.42;
const GRIP_H = 0.62;
const _bq = new THREE.Quaternion();
const _be = new THREE.Euler(0, 0, 0, 'YXZ');
const _bo = new THREE.Vector3();
const clampN = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

const _w = { x: 0, z: 0 };
export class Worker extends Machine {
  readonly kind = 'worker';
  private p: WorkerParts;
  private walk = 0;
  dig = -1;
  /** cavando para ajudar alguém: a terra vai para o lado, não para o carrinho */
  helpDig = false;
  /** água carregada agora, 0..1 de `waterCap` */
  water = 0;
  /** onde a água está: mãos em concha, balde ou caçamba do carrinho */
  vessel: 'hand' | 'bucket' | 'barrow' = 'hand';
  hasBucket = false;
  /** pessoa de verdade: entra na água, nada e sai. Ajudante não entra em água funda */
  canSwim = false;
  /** onde a mira bate no chão ou na água (1ª pessoa; `ok` = ao alcance do braço) */
  readonly aim = { x: 0, y: 0, z: 0, ok: false, wet: false };
  /** ponto que esta pazada corta */
  digX = 0;
  digZ = 0;
  readonly pourArc: PourArc = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, T: 0.4, r: 0.03 };
  /** o jorro está saindo neste quadro */
  pourOn = false;
  /** derramando água agora (0..1, suave) */
  pouring = 0;
  private scoopT = 0;
  speedNow = 0;
  digPow = 1;
  /** convidado online: anda e anima aqui, mas cavar/despejar acontece no anfitrião */
  ghost = false;
  /** despejando o carrinho agora (anima no convidado) */
  dumping = false;
  /** anfitrião: velocidade de andar vinda do convidado (anima as pernas; -1 = usa a própria) */
  extMove = -1;
  /** controle "tanque" (1ª pessoa / de frente): x gira, y anda para frente/trás */
  tank = false;
  /** 1ª pessoa: o Bloop de papel some (a câmera está nos olhos dele) */
  fp = false;
  /** CARRINHO: empurrando (true) ou largado no chão (false) */
  held = true;
  /** COMEÇO DO ZERO (start/camp.ts): ainda sem carrinho — a terra vai num baldinho/saco (held fica true) */
  noBarrow = false;
  /** obra (start/camp.ts): fase da martelada 0..1 (−1 = sem martelo) */
  hammer = -1;
  setNoBarrow(on: boolean): void {
    if (on && !this.held) this.grabBarrow();
    this.noBarrow = on;
    this.p.barrow.visible = !on;
  }
  /** carrinho largado: onde a roda toca o chão e para onde aponta */
  bx = 0;
  bz = 0;
  by = 0;
  /** boca da caçamba no mundo (despejo) */
  readonly lipW = new THREE.Vector3();
  /** inclinação do chão na direção do passo (+ subindo) */
  grade = 0;
  private bp = 0;
  private br = 0;
  private lift = 0;
  private wheelX = 0;
  private wheelZ = 0;
  private snapB = true;
  /** mãos de luva nos punhos do carrinho (esquerda, direita): nós com a base de gripTo() */
  readonly hands: THREE.Object3D[] = [];
  private hue = new THREE.Color();
  /** FPKIT: corpo (aceleração/frenagem, chão por altura sem tremor); colisão = empurra para fora */
  readonly body = new FpController(fpTuning('survival', { sprintMul: 1.55, jumpV: 5.4, radius: 0.35 }), null, null);
  private env: Env | null = null;
  /** terreno (para quem só recebe pose da rede) */
  static terrain: Terrain | null = null;
  /** PAPER: personagem 2D (null = boneco 3D clássico) */
  private paper: PaperChar | null = null;
  /** PAPER: câmera para virar os billboards (atualizada pelo update de qualquer garimpeiro) */
  static paperCam: THREE.Camera | null = null;
  /** spec: 'me' = o Bloop do jogador; sem spec = ajudante (ou cor do jogador online) */
  constructor(shirt?: number, spec?: PaperSpec | 'me') {
    super();
    this.p = buildWorker(shirt);
    this.group.add(this.p.root);
    let hand = '#' + C.skin.toString(16).padStart(6, '0');
    // jogadores (o meu Bloop / o de cada amigo) são SEMPRE o Bloop de papel — o boneco 3D clássico é um
    // moço de bigode que "não tem nada a ver com o meu boneco"; a opção 2D/3D vale só para ajudantes
    if (spec !== undefined || paperOn('garimpo')) {
      const sp = spec === 'me' ? mySpec() : (spec ?? (shirt !== undefined ? npcSpec('#' + shirt.toString(16).padStart(6, '0'), '#ffd34a', { head: 'h_cap' }) : npcSpec('#ffd34a', '#c87a2a', { head: 'h_cap', eyes: 'e_big' })));
      this.paper = new PaperChar(sp, { radius: 0.52, cell: spec === 'me' ? 224 : 96, shadow: true });
      hand = paperBodyColor(sp);
      // esconde o corpo 3D (o carrinho, o balde e o monte de terra continuam 3D)
      const keep = new Set<THREE.Object3D>([this.p.bucket, this.p.shovel]);
      for (const c of this.p.root.children) if (!keep.has(c)) c.visible = false;
      this.p.root.add(this.paper.root);
    }
    // mãos fechadas nos punhos do carrinho, luva da cor do Bloop
    this.hue.set(hand);
    for (const sx of [1, -1]) {
      const h = new THREE.Group();
      gripTo(h, sx as 1 | -1, [sx * BW.gripX, BW.grip.y, BW.grip.z + 0.01], [0, 0.12, 1], [sx * 0.12, 1, -0.55]);
      h.add(handMesh(sx as 1 | -1, this.hue.getHex(), 0.026));
      h.scale.setScalar(1.12);
      this.p.barrow.add(h);
      this.hands.push(h);
    }
    this.group.add(this.p.barrow);
    this.p.barrow.traverse((o) => (o.castShadow = true));
    this.cargo.cap = 0.12;
    this.cam = { dist: 5.2, height: 6.4, look: 0.6, yawOff: 0 };
    this.rad = 0.5;
    this.circles = [0.4];
    this.body.collider = { sweep: (fx, fz, tx, tz, r, o) => this.sweep(fx, fz, tx, tz, r, o) };
  }
  /** colisão do passo: prédios/árvores/máquinas/carrinho largado empurram para fora (desliza em volta);
   *  lago fundo e borda do mapa bloqueiam (por eixo) */
  private sweep(fx: number, fz: number, tx: number, tz: number, r: number, o: SweepResult): void {
    const env = this.env;
    let x = tx;
    let z = tz;
    if (env) {
      const rr = r;
      env.world.near(x, z, (c) => {
        // casinha: a pé, quem manda é o piso e a parede; com o carrinho, contorna (se já estava dentro, sai andando)
        if (c.veh && (!this.held || Math.hypot(fx - c.x, fz - c.z) < c.r + rr - 0.05)) return;
        const dx = x - c.x;
        const dz = z - c.z;
        const d = Math.hypot(dx, dz);
        const R = c.r + rr;
        if (d < R && d > 1e-4) {
          x = c.x + (dx / d) * R;
          z = c.z + (dz / d) * R;
        }
      });
      _w.x = x;
      _w.z = z;
      env.world.floors.push(_w, rr);
      x = _w.x;
      z = _w.z;
      for (const m of env.others) {
        if (m === this || !m.veh) continue;
        const yaw = m.yaw();
        for (const cz of m.circles) {
          const cx = m.pos.x + Math.sin(yaw) * cz;
          const czz = m.pos.z + Math.cos(yaw) * cz;
          const dx = x - cx;
          const dz = z - czz;
          const d = Math.hypot(dx, dz);
          const R = m.rad + rr;
          if (d < R && d > 1e-4) {
            x = cx + (dx / d) * R;
            z = czz + (dz / d) * R;
          }
        }
      }
      // o próprio carrinho largado é um obstáculo (nadando não: a água leva o corpo por cima)
      if (!this.held && !this.body.swim.swimming) {
        const bx = this.bx + Math.sin(this.by) * (BW.tray.z + 0.1);
        const bz = this.bz + Math.cos(this.by) * (BW.tray.z + 0.1);
        const dx = x - bx;
        const dz = z - bz;
        const d = Math.hypot(dx, dz);
        if (d < 0.95 && d > 1e-4) {
          x = bx + (dx / d) * 0.95;
          z = bz + (dz / d) * 0.95;
        }
      }
      // ajudante não entra em água funda (desliza pela margem); jogador entra e nada
      const deep = this.canSwim ? () => false : (a: number, b: number) => env.world.waterY(a, b) - env.world.T.heightAt(a, b) > 0.9;
      if (deep(x, z)) {
        if (!deep(x, fz)) z = fz;
        else if (!deep(fx, z)) x = fx;
        else {
          x = fx;
          z = fz;
        }
      }
    }
    const cx = Math.max(8, Math.min(184, x));
    const cz = Math.max(8, Math.min(184, z));
    o.x = cx;
    o.z = cz;
    // só borda/lago param a velocidade; o empurrão das árvores deixa deslizar
    o.hitX = Math.abs(cx - x) > 1e-4 || (x === fx && tx !== fx);
    o.hitZ = Math.abs(cz - z) > 1e-4 || (z === fz && tz !== fz);
  }
  /** fase da pá (−1 = parado; 0..1 cavando) — viewmodel de 1ª pessoa */
  get digK(): number {
    return this.dig;
  }
  /** cor das mãos (Bloop do jogador) */
  get handColor(): THREE.Color {
    return this.hue;
  }
  /** spec do Bloop de papel (online: o avatar do amigo chega depois) */
  setSpec(sp: PaperSpec): void {
    if (!this.paper) return;
    this.paper.setSpec(sp);
    this.hue.set(paperBodyColor(sp));
    this.hands.forEach((h, i) => {
      h.clear();
      h.add(handMesh(i ? -1 : 1, this.hue.getHex(), 0.026));
    });
  }
  place(x: number, z: number, yaw: number, env: World): void {
    this.group.position.set(x, env.floors.at(x, z, env.T.heightAt(x, z)), z);
    this.body.place(x, z, this.group.position.y);
    this.body.swim.swimming = false;
    this.group.rotation.y = yaw;
    Worker.floors = env.floors;
    Worker.terrain = env.T;
    this.snapB = true;
    if (this.held) this.holdPose(env.T, 0);
  }

  /* ------------------------------ CARRINHO ------------------------------ */
  private static floors: Floors | null = null;
  /** chão da roda do carrinho: terreno ou laje com rampa */
  private static wheelY(T: Terrain, x: number, z: number): number {
    const h = T.heightAt(x, z);
    return Worker.floors ? Worker.floors.at(x, z, h, true) : h;
  }
  /** empurrando: roda no chão na frente, pegadores nas mãos; inclina com a rampa (passo e lado),
   *  levanta os pegadores para a caçamba não raspar no morro; ao despejar, ergue e vira para a frente */
  private holdPose(T: Terrain, dt: number): void {
    const g = this.group;
    const yaw = g.rotation.y;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const R = BW.wheelR;
    const gy = BW.grip.y - R;
    const L = Math.hypot(gy, BW.grip.z);
    const a0 = Math.atan2(gy, -BW.grip.z);
    const lt = this.dumping ? 0.6 : 0;
    this.lift += (lt - this.lift) * (dt > 0 ? Math.min(1, dt * 5) : 1);
    const gx = g.position.x + fx * GRIP_Z;
    const gz = g.position.z + fz * GRIP_Z;
    const Hg = g.position.y + GRIP_H + this.lift;
    let D = L * Math.cos(a0);
    let dy = 0;
    let hA = 0;
    let wx = gx;
    let wz = gz;
    for (let i = 0; i < 3; i++) {
      wx = gx + fx * D;
      wz = gz + fz * D;
      hA = Worker.wheelY(T, wx, wz) + R;
      dy = clampN(Hg - hA, -0.7 * L, 0.7 * L);
      D = Math.sqrt(L * L - dy * dy);
    }
    let pitch = Math.atan2(dy, D) - a0;
    // nada da caçamba/pés abaixo do chão (crista do morro): ergue os pegadores
    const clear = (ly: number, lz: number) => {
      const y = ly - R;
      const c = Math.cos(pitch);
      const sn = Math.sin(pitch);
      const yy = y * c - lz * sn;
      const zz = y * sn + lz * c;
      const need = Worker.wheelY(T, wx + fx * zz, wz + fz * zz) + 0.05 - (hA + yy);
      if (need > 0) pitch += need / Math.max(0.3, Math.hypot(y, lz));
    };
    clear(BW.leg.y, BW.leg.z);
    clear(BW.tray.y, BW.tray.z - 0.35);
    clear(BW.tray.y, BW.tray.z);
    clear(BW.tray.y, BW.tray.z + 0.35);
    clear(BW.leg.y, BW.leg.z);
    // de lado: segue o chão embaixo da caçamba (a pessoa segura um pouco)
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const cx = wx + fx * BW.tray.z;
    const cz = wz + fz * BW.tray.z;
    const roll = clampN(Math.atan2(Worker.wheelY(T, cx + rx * 0.45, cz + rz * 0.45) - Worker.wheelY(T, cx - rx * 0.45, cz - rz * 0.45), 0.9) * 0.7, -0.35, 0.35);
    const k = this.snapB || dt <= 0 ? 1 : Math.min(1, dt * 12);
    this.snapB = false;
    this.bp += (pitch - this.bp) * k;
    this.br += (roll - this.br) * k;
    // a roda gira com o caminho andado
    const roll2 = (wx - this.wheelX) * fx + (wz - this.wheelZ) * fz;
    if (Math.abs(roll2) < 1) (this.p.barrow.userData.wheel as THREE.Object3D).rotation.x += roll2 / R;
    this.wheelX = wx;
    this.wheelZ = wz;
    // origem do carrinho = eixo − raio da roda (girado)
    _bq.setFromEuler(_be.set(this.bp, yaw, this.br, 'YXZ'));
    _bo.set(0, R, 0).applyQuaternion(_bq);
    const ox = wx - _bo.x;
    const oy = hA - _bo.y;
    const oz = wz - _bo.z;
    // no grupo do garimpeiro (só guinada): local = Ry(−yaw)·(mundo − pos)
    const dx = ox - g.position.x;
    const dz = oz - g.position.z;
    const b = this.p.barrow;
    b.position.set(dx * Math.cos(yaw) - dz * Math.sin(yaw), oy - g.position.y, dx * Math.sin(yaw) + dz * Math.cos(yaw));
    b.rotation.set(this.bp, 0, this.br, 'YXZ');
    this.lipW.copy(BW.lip).applyQuaternion(_bq).add(_bo.set(ox, oy, oz));
  }
  /** largado: roda e pés apoiados no chão (segue o terreno se cavarem embaixo) */
  private restPose(T: Terrain): void {
    const fx = Math.sin(this.by);
    const fz = Math.cos(this.by);
    const lz = -BW.leg.z;
    const hW = Worker.wheelY(T, this.bx, this.bz);
    const lx = this.bx - fx * lz;
    const lzz = this.bz - fz * lz;
    const hL = Worker.wheelY(T, lx, lzz);
    const rx = Math.cos(this.by) * 0.27;
    const rz = -Math.sin(this.by) * 0.27;
    const pitch = clampN(Math.atan2(hL - hW, lz), -0.6, 0.6);
    const roll = clampN(Math.atan2(Worker.wheelY(T, lx + rx, lzz + rz) - Worker.wheelY(T, lx - rx, lzz - rz), 0.54) * 0.8, -0.4, 0.4);
    const b = this.p.barrow;
    b.position.set(this.bx, hW, this.bz);
    b.rotation.set(pitch, this.by, roll, 'YXZ');
    this.lipW.copy(BW.lip).applyEuler(b.rotation).add(b.position);
  }
  /** larga o carrinho onde está (fica no chão como objeto; a carga fica nele) */
  dropBarrow(): boolean {
    const sc = this.group.parent;
    if (!this.held || !sc) return false;
    this.held = false;
    this.dumping = false;
    this.lift = 0;
    this.bx = this.wheelX;
    this.bz = this.wheelZ;
    this.by = this.group.rotation.y;
    sc.add(this.p.barrow);
    for (const h of this.hands) h.visible = false;
    if (Worker.terrain) this.restPose(Worker.terrain);
    return true;
  }
  /** larga num lugar dado (save / rede) */
  dropAt(x: number, z: number, yaw: number): void {
    if (this.held) this.dropBarrow();
    if (this.held) return;
    this.bx = x;
    this.bz = z;
    this.by = yaw;
    if (Worker.terrain) this.restPose(Worker.terrain);
  }
  /** distância até os pegadores do carrinho largado (0 = segurando) */
  barrowDist(): number {
    if (this.held) return 0;
    const L = -BW.grip.z;
    const gx = this.bx - Math.sin(this.by) * L;
    const gz = this.bz - Math.cos(this.by) * L;
    const p = this.group.position;
    // perto dos pegadores ou da caçamba vale
    const tx = this.bx + Math.sin(this.by) * BW.tray.z;
    const tz = this.bz + Math.cos(this.by) * BW.tray.z;
    return Math.min(Math.hypot(p.x - gx, p.z - gz), Math.hypot(p.x - tx, p.z - tz) - 0.4);
  }
  canGrab(): boolean {
    return !this.held && this.barrowDist() < 2.4;
  }
  /** TRAVA DO CARRINHO: o carrinho largado vem para as mãos onde o garimpeiro estiver (a carga vem junto).
   *  Sem isto a criança cavava longe dele, a terra ia para o lado e nunca mais dava para ganhar ouro. */
  callBarrow(env: World | null = null): boolean {
    if (this.held || this.noBarrow || !this.group.parent) return false;
    const T = env?.T ?? Worker.terrain;
    this.held = true;
    this.group.add(this.p.barrow);
    for (const h of this.hands) h.visible = true;
    this.snapB = true;
    if (T) this.holdPose(T, 0);
    return true;
  }
  /** pega o carrinho: o garimpeiro vai para trás dos pegadores */
  grabBarrow(env: World | null = null): boolean {
    if (this.held || !this.group.parent) return false;
    const T = env?.T ?? Worker.terrain;
    const f = -BW.grip.z + GRIP_Z;
    const x = this.bx - Math.sin(this.by) * f;
    const z = this.bz - Math.cos(this.by) * f;
    this.held = true;
    this.group.add(this.p.barrow);
    for (const h of this.hands) h.visible = true;
    this.group.position.x = x;
    this.group.position.z = z;
    if (T) this.group.position.y = T.heightAt(x, z);
    this.group.rotation.y = this.by;
    this.snapB = true;
    if (T) this.holdPose(T, 0);
    return true;
  }
  /** carrinho largado perto deste ponto (a pá enche ele) */
  barrowAt(x: number, z: number, r: number): boolean {
    if (this.held) return false;
    const tx = this.bx + Math.sin(this.by) * BW.tray.z;
    const tz = this.bz + Math.cos(this.by) * BW.tray.z;
    return Math.hypot(x - tx, z - tz) < r;
  }
  /** rede: [segurando 1/0, x, z, guinada do carrinho largado] */
  netBarrow(): number[] {
    const r = (v: number) => Math.round(v * 100) / 100;
    return this.held ? [1, 0, 0, 0] : [0, r(this.bx), r(this.bz), r(this.by)];
  }
  netBarrowApply(a: number[] | undefined): void {
    if (!a || a.length < 4) return;
    if (a[0]) {
      if (!this.held) {
        this.held = true;
        this.group.add(this.p.barrow);
        for (const h of this.hands) h.visible = true;
        this.snapB = true;
      }
    } else if (this.held || Math.abs(a[1] - this.bx) + Math.abs(a[2] - this.bz) + Math.abs(a[3] - this.by) > 0.02) this.dropAt(a[1], a[2], a[3]);
  }

  update(dt: number, ctl: Ctl | null, env: Env): void {
    const T = env.world.T;
    Worker.terrain = T;
    const g = this.group;
    const pos = g.position;
    this.env = env;
    // FPKIT: o corpo anda com o FpController (aceleração/frenagem da Cozinha) + chão por altura
    // (gruda no terreno sem tremer em rampa); posição de fora (rede, teleporte) vale sempre
    const fp = this.body;
    Worker.floors = env.world.floors;
    if (!fp.ground) {
      const w = env.world;
      fp.ground = new HeightGround((x, z) => w.floorAt(x, z, fp.y), { stepUp: 0.36, stepDown: 0.5, maxSlope: 1.0, probe: 0.35 });
      if (this.canSwim) fp.water = { surfaceAt: (x, z) => w.waterY(x, z), currentAt: (x, z, o) => w.currentAt(x, z, o) };
    }
    if (Math.abs(fp.x - pos.x) + Math.abs(fp.z - pos.z) > 0.6) fp.place(pos.x, pos.z, pos.y);
    fp.x = pos.x;
    fp.z = pos.z;
    if (Math.abs(fp.y - pos.y) > 0.6) fp.y = pos.y;
    let fwd = 0;
    let side = 0;
    if (ctl && this.dig < 0) {
      const mx = Math.abs(ctl.mx) > 0.08 ? ctl.mx : 0;
      const my = Math.abs(ctl.my) > 0.08 ? ctl.my : 0;
      if (this.fp) {
        // 1ª pessoa: o corpo olha para onde a câmera olha (o jogo gira); direcional = frente/lado
        fwd = -my;
        side = mx * (this.held && !this.noBarrow ? 0.55 : 1);
        if (fwd < 0) fwd *= this.held && !this.noBarrow ? 0.5 : 0.75;
      } else if (this.tank) {
        // de frente: x gira o corpo, y anda (para trás devagar)
        if (mx) g.rotation.y -= mx * Math.abs(mx) * dt * 2.4;
        fwd = -my;
        if (fwd < 0) fwd *= 0.5;
      } else {
        const mag = Math.min(1, Math.hypot(mx, my));
        if (mag > 0) {
          // relativo à câmera: para cima = para onde a câmera olha; o corpo vira e anda para a frente
          const a = env.camYaw + Math.atan2(-mx, -my);
          let d = a - g.rotation.y;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          g.rotation.y += d * Math.min(1, dt * (this.held && !this.noBarrow ? 7 : 10));
          // virando muito (carrinho na mão): anda menos até alinhar
          fwd = mag * Math.max(0.25, Math.cos(d));
        }
      }
    }
    // rampa na direção do passo: subir cansa (mais com o carrinho cheio), descer solta um pouco
    const yaw = g.rotation.y;
    const vm = Math.hypot(fp.vx, fp.vz);
    const dir = vm > 0.3 ? Math.atan2(fp.vx, fp.vz) : fwd < 0 ? yaw + Math.PI : yaw;
    const sx = Math.sin(dir);
    const sz = Math.cos(dir);
    const gr = (T.heightAt(pos.x + sx * 0.7, pos.z + sz * 0.7) - T.heightAt(pos.x - sx * 0.7, pos.z - sz * 0.7)) / 1.4;
    // suavizado (sem tremer na passada)
    this.grade += (gr - this.grade) * Math.min(1, dt * 8);
    const wet = T.wetAt(pos.x, pos.z);
    const push = this.held && !this.noBarrow;
    const load = push ? 0.55 + this.fill * 0.4 : 0.45;
    const gG = this.grade;
    const slope = gG > 0 ? Math.max(0.3, 1 - gG * load * 1.25) : 1 + Math.min(0.5, -gG) * (push ? 0.1 : 0.25);
    // a pé sem o carrinho anda livre e mais rápido
    const base = push ? 3.3 - this.fill * 0.9 : 4.4;
    fp.tune.speed = base * (1 - wet * 0.45) * slope;
    // empurrando o carrinho: mais massa (acelera e freia mais devagar)
    fp.tune.accel = push ? 5 : 7;
    fp.tune.decel = push ? 7 : 9;
    // FpController: frente = (−sin, −cos) da guinada → guinada da câmera = guinada do corpo + π
    const sw0 = fp.swim.swimming;
    fp.duck = !!ctl?.duck;
    if (ctl?.jump && this.dig < 0) fp.jump();
    fp.steer(dt, side, fwd, yaw + Math.PI, !!ctl?.run && !this.dumping);
    fp.move(dt);
    // entrou na água funda empurrando o carrinho: ele fica na margem
    if (fp.swim.swimming && this.held && !this.noBarrow) {
      this.dropBarrow();
      if (fp.swim.hasDry) this.dropAt(fp.swim.dryX, fp.swim.dryZ, yaw);
    }
    if (fp.swim.swimming && !sw0) env.sfx('splash');
    pos.set(fp.x, fp.y, fp.z);
    let mv = Math.hypot(fp.vx, fp.vz);
    if (mv < 0.05) mv = 0;
    if (this.extMove >= 0) mv = this.extMove;
    this.speedNow = mv;
    // andar
    this.walk += mv * dt * 3.2;
    const sw = Math.sin(this.walk) * Math.min(1, mv) * 0.6;
    this.p.legL.rotation.x = sw;
    this.p.legR.rotation.x = -sw;
    this.waterStep(dt, ctl, env);
    if (ctl && ctl.act && this.dig < 0 && !fp.swim.swimming) {
      const dp = this.digPoint(T);
      // carrinho cheio (na mão ou largado ao lado): avisa. Longe dele a terra vai para o lado e o jogo
      // aponta onde o carrinho ficou (ele não vem sozinho)
      const into = !this.helpDig && (this.held || this.barrowAt(dp[0], dp[1], 2.4));
      if (into && this.cargo.vol >= this.cargo.cap - 1e-3) env.sfx('full');
      else {
        this.dig = 0;
        this.digX = dp[0];
        this.digZ = dp[1];
      }
    }
    const sh = this.p.shovel;
    if (this.dig >= 0) {
      this.dig += dt / 0.6;
      sh.visible = true;
      const k = this.dig;
      sh.rotation.x = k < 0.5 ? -0.2 + k * 2.2 : 0.9 - (k - 0.5) * 2.4;
      this.p.armR.rotation.x = -0.6 - Math.sin(k * Math.PI) * 0.9;
      if (k >= 0.5 && k - dt / 0.6 < 0.5 && !this.ghost) {
        const yaw = g.rotation.y;
        const fx = this.digX;
        const fz = this.digZ;
        const y = T.heightAt(fx, fz);
        const into = !this.helpDig && (this.held || this.barrowAt(fx, fz, 2.4));
        const want = 0.03 * this.digPow;
        const got = T.dig(fx, y - 0.2 * this.digPow, fz, 0.55, into ? Math.min(want, this.cargo.cap - this.cargo.vol) : want, 0.12);
        if (got > 0) {
          if (into) {
            this.cargo.vol += got;
            this.cargo.gold += T.goldOut;
          } else {
            // sem carrinho: a terra vai para o lado (o ouro continua nela)
            const ox = pos.x + Math.sin(yaw) * 0.6 + Math.cos(yaw) * 1.3;
            const oz = pos.z + Math.cos(yaw) * 0.6 - Math.sin(yaw) * 1.3;
            T.deposit(ox, oz, got, 0.7, T.goldOut / got);
          }
          env.sfx('dig');
          for (let i = 0; i < 4; i++) env.world.clods.spawn(fx, y + 0.1, fz, (Math.random() - 0.5) * 1.2, 1.5 + Math.random(), (Math.random() - 0.5) * 1.2, 0.05 + Math.random() * 0.06, 0.62, 0.3, 0.14);
        } else env.sfx('clank');
      }
      if (this.dig >= 1) {
        this.dig = -1;
        sh.visible = false;
      }
    } else if (this.pouring < 0.1) {
      this.p.armR.rotation.x = -0.5;
      this.p.armL.rotation.x = -0.5;
    }
    // despejar o carrinho (só empurrando): ergue os pegadores e a terra cai pela frente
    this.dumping = !!(ctl && ctl.act2 && this.cargo.vol > 0 && this.held) || (this.vessel === 'barrow' && this.pouring > 0.3 && this.held);
    if (this.dumping && this.cargo.vol > 0 && !this.ghost && this.lift > 0.3) {
      const fx = this.lipW.x;
      const fz = this.lipW.z;
      const rc = env.receiverAt(fx, Math.max(this.lipW.y, T.heightAt(fx, fz) + 1.0), fz, this, 1.8);
      const v = Math.min(this.cargo.vol, dt * 0.35);
      const gg = (this.cargo.gold * v) / this.cargo.vol;
      let took = 0;
      if (rc) took = rc.take(v, gg);
      if (took < v) T.deposit(fx, fz, v - took, 0.8, gg / v);
      this.cargo.vol -= v;
      this.cargo.gold -= gg;
      if (this.cargo.vol < 1e-4) this.cargo.vol = this.cargo.gold = 0;
      if (Math.random() < 0.5) env.world.clods.spawn(fx, this.lipW.y, fz, Math.sin(g.rotation.y) * 0.6, -0.5, Math.cos(g.rotation.y) * 0.6, 0.06, 0.6, 0.3, 0.14);
    }
    if (this.held) this.holdPose(T, dt);
    else this.restPose(T);
    this.heapVis(this.fill);
    this.p.bucket.visible = this.water > 0 && this.vessel === 'bucket' && !this.paper;
    // PAPER
    Worker.paperCam = env.world.camera;
    this.paperTick(dt, mv);
  }
  /** onde o carrinho ficou (largado) */
  get barrowAtPos(): { x: number; z: number } {
    return this.p.barrow.position;
  }
  /** onde a pá entra: na mira (1ª pessoa, ao alcance); empurrando, ao lado do carrinho; senão, bem na frente */
  digPoint(T: Terrain): [number, number] {
    const p = this.group.position;
    const yaw = this.group.rotation.y;
    const cart = this.held && !this.noBarrow;
    if (this.fp && !cart && this.aim.ok && !this.aim.wet) return [this.aim.x, this.aim.z];
    const fw = cart ? 0.9 : 1.1;
    const sd = cart ? 1.0 : 0;
    void T;
    return [p.x + Math.sin(yaw) * fw - Math.cos(yaw) * sd, p.z + Math.cos(yaw) * fw + Math.sin(yaw) * sd];
  }
  /** m³ de água que cabem no que ele tem na mão */
  static readonly WATER = { hand: 0.02, bucket: 0.07, barrow: 0.2 } as const;
  get waterCap(): number {
    return Worker.WATER[this.vessel];
  }
  /** água ao alcance da mão: onde mira ou logo à frente do corpo (ou em volta, se está dentro dela) */
  waterNear(w: World): [number, number] | null {
    const p = this.group.position;
    const y = this.group.rotation.y;
    const has = (x: number, z: number) => w.waterY(x, z) > w.T.heightAt(x, z) + 0.05;
    if (this.aim.ok && this.aim.wet) return [this.aim.x, this.aim.z];
    for (const d of [1.1, 0.6, 0]) {
      const x = p.x + Math.sin(y) * d;
      const z = p.z + Math.cos(y) * d;
      if (has(x, z)) return [x, z];
    }
    return null;
  }
  /** botão da água: na água enche (carrinho vazio na mão > balde > mãos); com água, derrama onde mira.
   *  Nunca prende a pá: cavar é outro botão e continua valendo */
  private waterStep(dt: number, ctl: Ctl | null, env: Env): void {
    const p = this.group.position;
    const yaw = this.group.rotation.y;
    const on = !!ctl?.wat && this.dig < 0;
    this.scoopT = Math.max(0, this.scoopT - dt);
    let pour = false;
    if (on) {
      const src = this.waterNear(env.world);
      if (src && (this.water < 0.98 || this.scoopT > 0) && this.pouring < 0.05) {
        if (this.scoopT <= 0) {
          const cart = this.held && !this.noBarrow && this.cargo.vol < 0.005;
          this.vessel = cart ? 'barrow' : this.hasBucket ? 'bucket' : 'hand';
          if (!this.ghost) env.water?.(src[0], src[1], -this.waterCap * (1 - this.water));
          this.water = 1;
          env.sfx('splash');
        }
        this.scoopT = 0.5; // segurando na beira continua cheio, não derrama de volta
      } else if (this.water > 0 && this.scoopT <= 0 && (this.vessel !== 'barrow' || this.held)) {
        pour = true;
        const len = this.vessel === 'hand' ? 0.8 : this.vessel === 'bucket' ? 1.3 : 1.8;
        const f = Math.min(this.water, dt / len);
        this.water -= f;
        // sai da mão (ou da boca do carrinho) e cai no ponto da mira
        const s = this.vessel === 'barrow' ? this.lipW : _v.set(p.x + Math.sin(yaw) * 0.45, p.y + 0.95, p.z + Math.cos(yaw) * 0.45);
        let tx = p.x + Math.sin(yaw) * 1.4;
        let tz = p.z + Math.cos(yaw) * 1.4;
        if (this.vessel === 'barrow') {
          tx = s.x + Math.sin(yaw) * 0.35;
          tz = s.z + Math.cos(yaw) * 0.35;
        } else if (this.aim.ok) {
          tx = this.aim.x;
          tz = this.aim.z;
        } else if (this.fp) {
          // mira longe: vai o mais longe que o braço joga, na mesma direção
          tx = p.x + Math.sin(yaw) * 3.4;
          tz = p.z + Math.cos(yaw) * 3.4;
        }
        const ty = env.world.T.heightAt(tx, tz);
        // cai pelo peso: tempo de queda livre da mão até o ponto da mira
        const T0 = Math.max(0.2, Math.sqrt(Math.max(0, s.y - ty) / 4.9), Math.hypot(tx - s.x, tz - s.z) / 5.2);
        const vy = (ty - s.y) / T0 + 4.9 * T0;
        const A = this.pourArc;
        A.x = s.x;
        A.y = s.y;
        A.z = s.z;
        A.vx = (tx - s.x) / T0;
        A.vy = vy;
        A.vz = (tz - s.z) / T0;
        A.T = T0;
        A.r = this.vessel === 'hand' ? 0.026 : this.vessel === 'bucket' ? 0.045 : 0.085;
        for (let i = 0; i < 2; i++) {
          const j = 0.5;
          env.world.drops.spawn(s.x + (Math.random() - 0.5) * 0.12, s.y + (Math.random() - 0.5) * 0.08, s.z + (Math.random() - 0.5) * 0.12, (tx - s.x) / T0 + (Math.random() - 0.5) * j, vy + (Math.random() - 0.5) * j, (tz - s.z) / T0 + (Math.random() - 0.5) * j, 0.004 + Math.random() * 0.006, 0.45, 0.62, 0.7);
        }
        if (!this.ghost) env.water?.(tx, tz, f * this.waterCap);
        if (this.water < 0.01) {
          this.water = 0;
          this.scoopT = 0.35;
        }
      }
    }
    this.pourOn = pour;
    this.pouring += ((pour ? 1 : 0) - this.pouring) * Math.min(1, dt * 12);
    if (this.pouring > 0.1) {
      this.p.armR.rotation.x = -1.4;
      this.p.armL.rotation.x = -1.4;
    }
  }
  private heapVis(f: number): void {
    poseBarrowHeap(this.p.heap, f);
  }
  /** PAPER: anima o Bloop de papel (pá aparece só cavando; balde com água) */
  private paperTick(dt: number, mv: number): void {
    // 1ª pessoa: o corpo some (a câmera está nos olhos; a pá vira item na mão da câmera)
    this.p.root.visible = !this.fp;
    const pc = this.paper;
    if (!pc || !Worker.paperCam) return;
    this.p.shovel.visible = false;
    if (this.fp) return;
    // empurrando: corpo um palmo atrás do pegador (o cabo não fura o desenho)
    pc.root.position.z = this.held && !this.noBarrow ? -0.2 : 0;
    // sem carrinho: a pá fica na mão; com terra, um baldinho marrom de terra
    if (this.hammer >= 0) {
      pc.setTool('hammer', '#bfc6cf');
      pc.update(dt, Worker.paperCam, { yaw: this.group.rotation.y, speed: 0, act: this.hammer, lean: 0.1 });
      return;
    }
    if (this.noBarrow && this.dig < 0 && this.water <= 0) pc.setTool(this.cargo.vol > 0.003 ? 'bucket' : 'shovel', this.cargo.vol > 0.003 ? '#9a5a2a' : '#b8c4d8');
    else pc.setTool(this.dig >= 0 ? 'shovel' : this.water > 0 ? 'bucket' : null, this.dig >= 0 ? '#b8c4d8' : '#c8d0e0');
    // empurrando: inclina para a frente (mais subindo, para trás descendo)
    const lean = this.held && !this.noBarrow && mv > 0.3 ? clampN(0.1 + this.grade * 0.35, -0.12, 0.3) : this.dumping ? 0.12 : 0;
    pc.update(dt, Worker.paperCam, { yaw: this.group.rotation.y, speed: mv, act: this.dig, happy: this.dumping && this.cargo.vol <= 0.002, lean });
  }
  /** retrato: [x,y,z,yaw, velocidade, fase da pá (-1 = parado), carga 0..1, água, despejando] */
  netState(): number[] {
    const g = this.group.position;
    const r = (v: number) => Math.round(v * 100) / 100;
    return [r(g.x), r(g.y), r(g.z), r(this.group.rotation.y), r(this.speedNow), r(this.dig), r(this.fill), this.water > 0 ? 1 : 0, this.dumping ? 1 : 0];
  }
  /** convidado: põe o boneco de outro jogador/bot na pose recebida (sem simular) */
  netPose(a: number[], dt: number): void {
    const g = this.group;
    const T = Worker.terrain;
    if (T) {
      const sx = Math.sin(a[3]);
      const sz = Math.cos(a[3]);
      this.grade = a[4] > 0.3 ? (T.heightAt(a[0] + sx * 0.7, a[2] + sz * 0.7) - T.heightAt(a[0] - sx * 0.7, a[2] - sz * 0.7)) / 1.4 : 0;
    }
    g.position.set(a[0], a[1], a[2]);
    g.rotation.y = a[3];
    const mv = a[4];
    this.speedNow = mv;
    this.walk += mv * dt * 3.2;
    const sw = Math.sin(this.walk) * Math.min(1, mv) * 0.6;
    this.p.legL.rotation.x = sw;
    this.p.legR.rotation.x = -sw;
    const k = a[5];
    this.dig = k;
    const sh = this.p.shovel;
    if (k >= 0) {
      sh.visible = !this.paper;
      sh.rotation.x = k < 0.5 ? -0.2 + k * 2.2 : 0.9 - (k - 0.5) * 2.4;
      this.p.armR.rotation.x = -0.6 - Math.sin(k * Math.PI) * 0.9;
    } else {
      sh.visible = false;
      this.p.armR.rotation.x = this.p.armL.rotation.x = a[7] && a[8] ? -1.4 : -0.5;
    }
    this.cargo.vol = a[6] * this.cargo.cap;
    this.water = a[7];
    this.dumping = !!a[8] && this.held;
    if (T) {
      if (this.held) this.holdPose(T, dt);
      else this.restPose(T);
    }
    this.heapVis(a[6]);
    this.p.bucket.visible = this.water > 0 && !this.paper;
    this.paperTick(dt, mv); // PAPER
  }
  dispose(): void {
    this.paper?.dispose(); // PAPER
    this.p.barrow.removeFromParent();
    this.p.barrow.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    super.dispose();
  }
  sync(): void {}
}

/* ============================== HELICÓPTERO ============================== */
export class Heli extends Machine {
  readonly kind = 'heli';
  private h = buildHeli();
  vel = new THREE.Vector3();
  private bp = new THREE.Vector3();
  private bv = new THREE.Vector3();
  water = 0;
  private rope: THREE.Line;
  private ropeAttr: THREE.BufferAttribute;
  alt = 0;
  private pitch = 0;
  private roll = 0;
  private spinK = 0;
  constructor() {
    super();
    this.group.add(this.h.body);
    const g = new THREE.BufferGeometry();
    this.ropeAttr = new THREE.BufferAttribute(new Float32Array(6), 3);
    g.setAttribute('position', this.ropeAttr);
    this.rope = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x222222 }));
    this.rope.frustumCulled = false;
    this.cam = { dist: 17, height: 3.5, look: -2.5, yawOff: 0 };
    this.rad = 3;
    this.circles = [0];
    this.door.set(1.6, 0, 0.6);
  }
  /** balde e corda vivem no mundo (pêndulo) */
  attach(scene: THREE.Scene): void {
    scene.add(this.h.bucket, this.rope);
  }
  detach(): void {
    this.h.bucket.removeFromParent();
    this.rope.removeFromParent();
  }
  place(x: number, z: number, yaw: number, w: World): void {
    const y = w.T.heightAt(x, z) + 0.45;
    this.group.position.set(x, y, z);
    this.group.rotation.set(0, yaw, 0);
    this.bp.set(x + 2.5, w.T.heightAt(x + 2.5, z) + 0.5, z);
    this.bv.set(0, 0, 0);
    this.alt = 0;
  }
  get bucketPos(): THREE.Vector3 {
    return this.bp;
  }
  update(dt: number, ctl: Ctl | null, env: Env): void {
    const T = env.world.T;
    const g = this.group;
    const gy = Math.max(T.heightAt(g.position.x, g.position.z), env.world.waterY(g.position.x, g.position.z));
    let ax = 0;
    let az = 0;
    if (ctl) {
      if (ctl.up) this.alt = Math.min(34, this.alt + dt * 5);
      if (ctl.down) this.alt = Math.max(0, this.alt - dt * 5);
      const mag = Math.min(1, Math.hypot(ctl.mx, ctl.my));
      if (mag > 0.08 && this.alt > 1.5) {
        const a = env.camYaw + Math.atan2(-ctl.mx, -ctl.my);
        ax = Math.sin(a) * mag * 14;
        az = Math.cos(a) * mag * 14;
        let d = a - g.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        g.rotation.y += d * Math.min(1, dt * 1.6 * mag);
      }
    }
    this.vel.x += (ax - this.vel.x * 0.9) * dt;
    this.vel.z += (az - this.vel.z * 0.9) * dt;
    g.position.x = Math.max(10, Math.min(182, g.position.x + this.vel.x * dt));
    g.position.z = Math.max(10, Math.min(182, g.position.z + this.vel.z * dt));
    const ty = gy + 0.45 + this.alt;
    g.position.y += (ty - g.position.y) * Math.min(1, dt * 2);
    if (g.position.y < gy + 0.45) g.position.y = gy + 0.45;
    // inclina na direção da aceleração
    const fx = Math.sin(g.rotation.y);
    const fz = Math.cos(g.rotation.y);
    const fwd = this.vel.x * fx + this.vel.z * fz;
    const side = this.vel.x * fz - this.vel.z * fx;
    this.pitch += (fwd * 0.03 - this.pitch) * Math.min(1, dt * 3);
    this.roll += (-side * 0.03 - this.roll) * Math.min(1, dt * 3);
    g.rotation.x = this.pitch;
    g.rotation.z = this.roll;
    const spin = this.alt > 0.2 || ctl ? 1 : 0;
    this.spinK += (spin - this.spinK) * Math.min(1, dt * 0.8);
    this.h.rotor.rotation.y += dt * 30 * this.spinK;
    this.h.tail.rotation.x += dt * 45 * this.spinK;
    // pás nítidas devagar, disco borrado rápido
    for (const o of [this.h.rotor, this.h.tail])
      for (const ch of o.children) {
        if (ch.name === 'blur') {
          ch.visible = this.spinK > 0.35;
          ch.rotation.y = -o.rotation.y * 0.97;
        } else ch.visible = this.spinK < 0.7;
      }
    // pêndulo do balde (corda 7 m)
    const hook = _v.set(0, -0.2, 0.3);
    g.localToWorld(hook);
    this.bv.y -= 9.8 * dt;
    this.bv.multiplyScalar(1 - dt * 0.6);
    this.bp.addScaledVector(this.bv, dt);
    const L = 7;
    _v2.subVectors(this.bp, hook);
    const d = _v2.length();
    if (d > L) {
      _v2.multiplyScalar(1 / d);
      this.bp.copy(hook).addScaledVector(_v2, L);
      const vr = this.bv.dot(_v2);
      if (vr > 0) this.bv.addScaledVector(_v2, -vr);
    }
    const by = T.heightAt(this.bp.x, this.bp.z) + 0.5;
    if (this.bp.y < by) {
      this.bp.y = by;
      this.bv.y = Math.max(0, this.bv.y);
      this.bv.x *= 0.8;
      this.bv.z *= 0.8;
    }
    // enche no lago
    const wl = env.world.waterY(this.bp.x, this.bp.z);
    if (this.bp.y < wl + 0.1 && this.water < 1) {
      if (this.water < 0.05) env.sfx('splash');
      this.water = Math.min(1, this.water + dt * 0.8);
      this.bv.multiplyScalar(0.9);
    }
    // soltar água
    if (ctl && ctl.act && this.water > 0) {
      const amt = Math.min(this.water, dt * 0.7);
      this.water -= amt;
      for (let i = 0; i < 4; i++) env.world.drops.spawn(this.bp.x + (Math.random() - 0.5) * 0.9, this.bp.y - 0.5, this.bp.z + (Math.random() - 0.5) * 0.9, this.bv.x + (Math.random() - 0.5) * 2, -2 - Math.random() * 2, this.bv.z + (Math.random() - 0.5) * 2, 0.12 + Math.random() * 0.1, 0.55, 0.75, 1);
    }
    this.h.bucket.position.copy(this.bp);
    this.h.bucket.rotation.y = g.rotation.y;
    this.h.water.visible = this.water > 0.02;
    this.h.water.position.y = -0.4 + this.water * 0.8;
    const a = this.ropeAttr.array as Float32Array;
    a[0] = hook.x;
    a[1] = hook.y;
    a[2] = hook.z;
    a[3] = this.bp.x;
    a[4] = this.bp.y + 0.55;
    a[5] = this.bp.z;
    this.ropeAttr.needsUpdate = true;
  }
  netExtra(): number[] {
    const r = (v: number) => Math.round(v * 100) / 100;
    return [r(this.bp.x), r(this.bp.y), r(this.bp.z), r(this.water), r(this.spinK), r(this.alt), r(this.group.rotation.x), r(this.group.rotation.y), r(this.group.rotation.z)];
  }
  netApply(x: number, y: number, z: number, _q: THREE.Quaternion, _speed: number, _steer: number, ex: number[], dt: number): void {
    const g = this.group;
    g.position.set(x, y, z);
    if (ex.length < 9) return;
    this.bp.set(ex[0], ex[1], ex[2]);
    this.water = ex[3];
    this.spinK = ex[4];
    this.alt = ex[5];
    g.rotation.set(ex[6], ex[7], ex[8]);
    this.h.rotor.rotation.y += dt * 30 * this.spinK;
    this.h.tail.rotation.x += dt * 45 * this.spinK;
    for (const o of [this.h.rotor, this.h.tail])
      for (const ch of o.children) {
        if (ch.name === 'blur') {
          ch.visible = this.spinK > 0.35;
          ch.rotation.y = -o.rotation.y * 0.97;
        } else ch.visible = this.spinK < 0.7;
      }
    this.h.bucket.position.copy(this.bp);
    this.h.bucket.rotation.y = g.rotation.y;
    this.h.water.visible = this.water > 0.02;
    this.h.water.position.y = -0.4 + this.water * 0.8;
    const hook = _v.set(0, -0.2, 0.3);
    g.updateMatrixWorld();
    g.localToWorld(hook);
    const a = this.ropeAttr.array as Float32Array;
    a[0] = hook.x;
    a[1] = hook.y;
    a[2] = hook.z;
    a[3] = this.bp.x;
    a[4] = this.bp.y + 0.55;
    a[5] = this.bp.z;
    this.ropeAttr.needsUpdate = true;
  }
  sync(): void {}
}

export function makeMachine(k: Kind): Machine {
  switch (k) {
    case 'pickup':
      return new Pickup();
    case 'truck':
      return new Truck();
    case 'dozer':
      return new Dozer();
    case 'excavator':
      return new Excavator();
    case 'heli':
      return new Heli();
    default:
      return new Worker();
  }
}

/** colisão entre máquinas e com obstáculos fixos (empurra e tira a velocidade de aproximação) */
export function collide(ms: Machine[], w: World): void {
  for (const m of ms) {
    const v = m.veh;
    if (!v || v.asleep) continue;
    const yaw = m.yaw();
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    for (const cz of m.circles) {
      const cx = v.pos.x + sy * cz;
      const czz = v.pos.z + cy * cz;
      w.near(cx, czz, (c) => {
        const dx = cx - c.x;
        const dz = czz - c.z;
        const d = Math.hypot(dx, dz);
        const r = c.r + m.rad;
        if (d < r && d > 1e-4) {
          const nx = dx / d;
          const nz = dz / d;
          v.pos.x += nx * (r - d);
          v.pos.z += nz * (r - d);
          const vn = v.vel.x * nx + v.vel.z * nz;
          if (vn < 0) {
            v.vel.x -= nx * vn * 1.2;
            v.vel.z -= nz * vn * 1.2;
          }
        }
      });
      for (const o of ms) {
        if (o === m || !o.veh) continue;
        const oy = o.yaw();
        for (const oz of o.circles) {
          const ox = o.pos.x + Math.sin(oy) * oz;
          const ozz = o.pos.z + Math.cos(oy) * oz;
          const dx = cx - ox;
          const dz = czz - ozz;
          const d = Math.hypot(dx, dz);
          const r = o.rad + m.rad;
          if (d < r && d > 1e-4) {
            const nx = dx / d;
            const nz = dz / d;
            const push = (r - d) * 0.5;
            v.pos.x += nx * push;
            v.pos.z += nz * push;
            const ov = o.veh;
            ov.wake();
            ov.pos.x -= nx * push;
            ov.pos.z -= nz * push;
            const rel = (v.vel.x - ov.vel.x) * nx + (v.vel.z - ov.vel.z) * nz;
            if (rel < 0) {
              const mt = v.mass + ov.mass;
              v.vel.x -= (nx * rel * ov.mass) / mt;
              v.vel.z -= (nz * rel * ov.mass) / mt;
              ov.vel.x += (nx * rel * v.mass) / mt;
              ov.vel.z += (nz * rel * v.mass) / mt;
            }
          }
        }
      }
    }
    // fica dentro do mapa
    v.pos.x = Math.max(6, Math.min(186, v.pos.x));
    v.pos.z = Math.max(6, Math.min(186, v.pos.z));
  }
}

export const CELL_M = CELL;
void _up;
