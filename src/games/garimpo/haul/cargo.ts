/* ============================================================
 *  GARIMPO — FRETES E CARGA: o que vai no caminhão e o que acontece com ela.
 *    ouro    graneleira(s): puxar a lona e prender nos ganchos; sem lona cai com o vento e molha
 *            na chuva; lona solta bate e, correndo, enrola sozinha para trás.
 *    baú     abrir portas, descer a rampa, escolher a ordem, amarrar com cintas, fechar. Sem cinta
 *            a carga desliza e bate; porta aberta derruba volume na estrada; frágil no chão amassa.
 *    água    encher pela tampa de cima, fechar; tampa aberta derrama no balanço; dá para regar.
 *    máquina prancha: rampas, escavadeira sobe, quatro correntes, rampas para cima.
 *  Cada carga é um CargoKit; a estrada (haul/level.ts) só chama step/pose/acts/view/tap.
 *  Estado em Trip.cargo (salvo junto com a viagem).
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { audio } from '../../../core/audio';
import { sfx as rawSfx } from '../../../3d/common/sfx';
import { notify as rawNotify } from '../../../ui/notify';
import { S, solidMat } from '../../../3d/model/mats';
import { clamp, geom, mix, part } from '../../../3d/model/mb';
import { makeMachine } from '../machines';
import { buildSemi, type SemiParts } from '../models/semi';
import { BOXV, buildBoxTruck, buildCargo, buildGrain, buildLowboy, buildTankTruck, CARGO, LOW, poseBox, type BoxTruckParts, type CargoKind, type LowboyParts, type TankTruckParts, type TrailerParts } from '../models/trailers';
import { glowTex } from '../rp/sky';
import type { RIcon } from '../rp/icons';
import { COMBOS, type Trip } from './freight';
import { Tarp } from './tarp';

export type Job = 'gold' | 'box' | 'water' | 'machine';
export interface JobDef {
  id: Job;
  icon: RIcon;
  name: () => string;
  /** preço do caminhão/carreta */
  price: number;
  /** pagamento por km antes do multiplicador do destino */
  pay: number;
}
export const JOBS: JobDef[] = [
  { id: 'gold', icon: 'gold', name: () => t('gb.haul.j.gold', 'Ouro a granel'), price: 0, pay: 0 },
  { id: 'box', icon: 'box', name: () => t('gb.haul.j.box', 'Mudança no baú'), price: 9000, pay: 620 },
  { id: 'water', icon: 'water', name: () => t('gb.haul.j.water', 'Água na pipa'), price: 8000, pay: 520 },
  { id: 'machine', icon: 'digger', name: () => t('gb.haul.j.machine', 'Máquina na prancha'), price: 12000, pay: 900 },
];
export const jobOf = (tr: Trip): JobDef => JOBS.find((j) => j.id === (tr.job ?? 'gold'))!;
/** valor cheio do frete (sem ouro) */
export const jobPay = (j: JobDef, km: number, mul: number, diff: number): number => Math.round((j.pay * km * mul * [1.25, 1, 0.9, 0.8][diff]) / 10) * 10;

export interface CargoSave {
  /** 0..1 molhado / estragado; perdido em gramas */
  wet?: number;
  lost?: number;
  tarp?: number;
  hooks?: boolean[][];
  door?: number;
  ramp?: number;
  /** ordem em que os volumes entraram: índice da lista → hp (−1 = ainda no chão, −2 = caiu) */
  hp?: number[];
  order?: number[];
  straps?: number;
  level?: number;
  lid?: number;
  on?: number;
  chains?: number;
}
export interface Env {
  dt: number;
  v: number;
  /** aceleração para a frente e para a esquerda (m/s²) */
  ax: number;
  ay: number;
  bump: number;
  rain: number;
  wind: number;
  time: number;
}
export interface Act {
  id: string;
  icon: RIcon;
  label: string;
  sub?: [RIcon, string];
  cls?: string;
  run: () => void;
}
export interface Chip {
  icon: RIcon;
  k: number;
  bad?: boolean;
}

/** montagem em silêncio (carga que já nasce pronta): sem som e sem aviso */
export const hush = { on: false };
const sfx: typeof rawSfx = new Proxy(rawSfx, { get: (o, k) => (hush.on ? () => {} : Reflect.get(o, k)) });
const notify: typeof rawNotify = (...a) => (hush.on ? (undefined as never) : rawNotify(...a));

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const ease = (k: number) => k * k * (3 - 2 * k);
const go = (v: number, to: number, d: number) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));

/* ------------------------------ grãos, gotas ------------------------------ */
/** pedacinhos no mundo (terra que cai, água que espirra): um só desenho, sem criar objetos */
export class Bits {
  readonly mesh: THREE.InstancedMesh;
  private p: Float32Array;
  private v: Float32Array;
  private life: Float32Array;
  private i = 0;
  private any = 0;
  constructor(
    private n: number,
    mat: THREE.Material,
    private size: number,
    private stretch = 0,
  ) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, n);
    this.mesh.frustumCulled = false;
    this.p = new Float32Array(n * 4);
    this.v = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, _m);
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, floor: number, life = 1.6): void {
    const i = (this.i = (this.i + 1) % this.n);
    this.p.set([x, y, z, floor], i * 4);
    this.v.set([vx, vy, vz], i * 3);
    this.life[i] = life;
    this.any = life;
  }
  step(dt: number): void {
    if (this.any <= 0) return;
    this.any -= dt;
    const { p, v, life } = this;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) {
        this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      life[i] -= dt;
      const a = i * 4;
      const b = i * 3;
      v[b + 1] -= 9.8 * dt;
      p[a] += v[b] * dt;
      p[a + 1] += v[b + 1] * dt;
      p[a + 2] += v[b + 2] * dt;
      if (p[a + 1] < p[a + 3]) {
        p[a + 1] = p[a + 3];
        v[b] *= 0.4;
        v[b + 2] *= 0.4;
        v[b + 1] = Math.abs(v[b + 1]) * 0.25;
        if (this.stretch) life[i] = Math.min(life[i], 0.08);
      }
      const k = this.size * (0.6 + ((i * 7) % 5) * 0.16) * Math.min(1, life[i] * 4);
      _a.set(v[b], v[b + 1], v[b + 2]);
      const sp = _a.length();
      if (this.stretch && sp > 0.5) _q.setFromUnitVectors(_b.set(0, 1, 0), _a.multiplyScalar(1 / sp));
      else _q.setFromEuler(_e.set(i, life[i] * 6, i * 2));
      _m.compose(_c.set(p[a], p[a + 1], p[a + 2]), _q, _s.set(k, k * (1 + this.stretch * sp), k));
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const soilMat = () => new THREE.MeshLambertMaterial({ color: 0x8a5a36 });
const waterMat = () => new THREE.MeshLambertMaterial({ color: 0xbfe6ff, emissive: 0x2a5a78, transparent: true, opacity: 0.75 });

/** alvos para tocar (argolas pulsando sobre ganchos, volumes, correntes) */
class Marks {
  readonly group = new THREE.Group();
  private mat = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe25a, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  private s: THREE.Sprite[] = [];
  ids: number[] = [];
  begin(): void {
    this.ids.length = 0;
  }
  put(id: number, p: THREE.Vector3): void {
    const i = this.ids.length;
    let q = this.s[i];
    if (!q) {
      q = new THREE.Sprite(this.mat);
      q.renderOrder = 20;
      this.s.push(q);
      this.group.add(q);
    }
    q.position.copy(p);
    this.ids.push(id);
  }
  end(time: number): void {
    const k = 0.5 + 0.12 * Math.sin(time * 6);
    this.s.forEach((q, i) => {
      q.visible = i < this.ids.length;
      q.scale.setScalar(k);
    });
  }
  /** x, y em −1..1; aspecto da tela */
  hit(x: number, y: number, cam: THREE.Camera, asp: number): number {
    let best = 0.17;
    let id = -1;
    for (let i = 0; i < this.ids.length; i++) {
      _a.copy(this.s[i].position).project(cam);
      if (_a.z > 1) continue;
      const d = Math.hypot((_a.x - x) * asp, _a.y - y);
      if (d < best) {
        best = d;
        id = this.ids[i];
      }
    }
    return id;
  }
}

/* ------------------------------ base ------------------------------ */
export abstract class CargoKit {
  truck!: SemiParts;
  trailers: TrailerParts[] = [];
  /** carretas articuladas (0 = caminhão rígido) e distância pino-rei → eixo */
  n = 0;
  len = 0;
  /** coisas no referencial do mundo */
  readonly world = new THREE.Group();
  protected marks = new Marks();
  readonly sv: CargoSave;
  /** avanço da descarga no destino (−1 = não começou) */
  unl = -1;
  protected warnT = 0;
  constructor(readonly trip: Trip) {
    this.sv = trip.cargo ??= {};
    this.world.add(this.marks.group);
  }
  /** toneladas */
  abstract load(): number;
  /** 0..1 do pagamento */
  abstract quality(): number;
  abstract acts(yard: boolean): Act[];
  abstract chips(): Chip[];
  /** o que falta antes de sair (null = pronto) */
  abstract missing(): string | null;
  protected abstract tick(e: Env): void;
  /** toque numa argola (só com a câmera da carga) */
  protected touch(_id: number): void {}
  protected mark(): void {}
  /** não dá para sair do pátio ainda (volume ou máquina no chão) */
  hold(): boolean {
    return false;
  }
  /** estrago vindo de fora (evento, batida) */
  hurt(_k: number): void {}
  protected abstract focus(): THREE.Object3D;
  /** câmera da carga: onde fica e para onde olha, no referencial do objeto em foco */
  protected eye: [number, number, number, number, number, number] = [7, 5, -8, 0, 1.8, 0];
  view(p: THREE.Vector3, l: THREE.Vector3): void {
    const o = this.focus();
    const [a, b, c, d, e, f] = this.eye;
    o.updateMatrixWorld();
    o.localToWorld(p.set(a, b, c));
    o.localToWorld(l.set(d, e, f));
  }
  step(e: Env, work: boolean): void {
    this.warnT -= e.dt;
    this.tick(e);
    this.marks.begin();
    if (work) this.mark();
    this.marks.end(e.time);
  }
  tap(x: number, y: number, cam: THREE.Camera, asp: number): boolean {
    const i = this.marks.hit(x, y, cam, asp);
    if (i >= 0) this.touch(i);
    return i >= 0;
  }
  /** descarrega no destino; true quando terminou */
  unload(dt: number): boolean {
    if (this.unl < 0) this.unl = 0;
    this.unl += dt;
    return this.unl > 1;
  }
  protected warn(s: string, every = 9): void {
    if (this.warnT > 0) return;
    this.warnT = every;
    notify(s, { icon: 'warning', kind: 'warn' });
  }
}

/* ------------------------------ ouro a granel ------------------------------ */
class GoldKit extends CargoKit {
  private tarps: Tarp[] = [];
  private want: number;
  private bits = new Bits(70, soilMat(), 0.075);
  private gust = 0;
  private full: number;
  constructor(tr: Trip) {
    super(tr);
    const c = COMBOS[tr.combo];
    this.n = c.n;
    this.len = c.len;
    this.truck = buildSemi();
    this.sv.lost ??= 0;
    this.sv.wet ??= 0;
    this.want = this.sv.tarp ??= 0;
    this.full = (c.cap * 40) / 1;
    for (let i = 0; i < c.n; i++) {
      const p = buildGrain(c.len, i === c.n - 1, i);
      const b = p.bay;
      const cz = (b.z0 + b.z1) / 2;
      const hz = (b.z1 - b.z0) / 2;
      const tp = new Tarp({ hw: b.hw, z0: b.z0, z1: b.z1, top: b.top, hooks: p.hooks, hookY: b.floor - 0.13, arc: 0.4 }, (x, z) => {
        const k = this.fill();
        const r = Math.max(Math.abs(x) / 1.2, (Math.abs(z - cz) - hz + 1.2) / 1.2, 0);
        return b.floor + 0.04 + 1.18 * k + 0.46 * (0.35 + 0.65 * k) * (1 - Math.min(1, r) ** 1.7);
      });
      if (this.want > 0.9) {
        tp.reset(1);
        this.sv.hooks?.[i]?.forEach((q, k) => q && tp.hook(k));
      }
      p.root.add(tp.group);
      this.tarps.push(tp);
      this.trailers.push(p);
    }
    this.world.add(this.bits.mesh);
    // a carreta inteira, de lado e de cima
    const L = c.len;
    this.eye = c.n === 1 ? [10.5, 6.4, -1.5, 0, 1.7, L * 0.45] : [11.5, 8.2, -4, 0, 1.4, L * 0.5];
  }
  private fill(): number {
    return clamp(this.trip.gold / this.full, 0, 1);
  }
  load(): number {
    return this.trip.gold / 40;
  }
  quality(): number {
    return 1 - 0.3 * this.sv.wet!;
  }
  protected focus(): THREE.Object3D {
    return this.trailers[Math.floor((this.n - 1) / 2)].root;
  }
  private hookK(): number {
    return this.tarps.reduce((a, q) => a + q.hooked, 0) / this.tarps.length;
  }
  acts(): Act[] {
    const out: Act[] = [];
    const p = this.sv.tarp!;
    const hk = this.hookK();
    if (this.want < 0.5) out.push({ id: 'tarp', icon: 'tarp', label: t('gb.haul.tarpOn', 'Puxar a lona'), cls: 'green', run: () => this.pullTo(1) });
    else if (p > 0.98 && hk < 1) {
      const tot = this.tarps[0].on.length;
      out.push({ id: 'hook', icon: 'hook', label: t('gb.haul.hookOn', 'Prender gancho'), sub: ['check', `${Math.round(hk * tot)}/${tot}`], cls: 'green', run: () => this.hookAll() });
    }
    if (this.want > 0.5 && p > 0.98) out.push({ id: 'untarp', icon: 'tarp', label: t('gb.haul.tarpOff', 'Enrolar a lona'), run: () => this.pullTo(0) });
    return out;
  }
  private pullTo(v: number): void {
    this.want = v;
    if (!v) for (const q of this.tarps) for (let k = 0; k < q.on.length; k++) q.hook(k, false);
    sfx.whoosh();
  }
  private hookAll(): void {
    for (const q of this.tarps) if (q.next >= 0) q.hook(q.next);
    this.clicked();
  }
  private clicked(): void {
    sfx.knob();
    if (this.hookK() >= 1) {
      sfx.fix();
      notify(t('gb.haul.tarpOk', 'Lona presa! A carga não cai nem molha.'), { icon: 'check' });
    }
  }
  protected mark(): void {
    if (this.sv.tarp! < 0.98) return;
    this.tarps.forEach((q, i) => {
      const root = this.trailers[i].root;
      q.on.forEach((on, k) => {
        if (!on) this.marks.put(i * 100 + k, root.localToWorld(q.hookPos(k, 1, _b)));
      });
    });
  }
  protected touch(id: number): void {
    this.tarps[Math.floor(id / 100)].hook(id % 100);
    this.clicked();
  }
  chips(): Chip[] {
    const p = this.sv.tarp!;
    const hk = this.hookK();
    const out: Chip[] = [{ icon: 'gold', k: this.trip.gold / Math.max(1, this.trip.gold + this.sv.lost!) }];
    out.push({ icon: 'tarp', k: p * (0.35 + 0.65 * hk), bad: p * hk < 0.9 });
    if (this.sv.wet! > 0.02) out.push({ icon: 'rain', k: 1 - this.sv.wet!, bad: true });
    return out;
  }
  missing(): string | null {
    if (this.sv.tarp! < 0.9) return t('gb.haul.noTarp', 'Carga sem lona: cai na estrada e molha na chuva!');
    if (this.hookK() < 1) return t('gb.haul.noHook', 'Prenda os ganchos da lona, senão o vento leva!');
    return null;
  }
  hurt(k: number): void {
    const d = this.trip.gold * k;
    this.trip.gold -= d;
    this.sv.lost! += d;
  }
  protected tick(e: Env): void {
    const sv = this.sv;
    const p0 = sv.tarp!;
    sv.tarp = go(p0, this.want, e.dt * 0.42);
    const hk = this.hookK();
    // lona solta correndo: o vento enrola tudo para trás
    if (p0 > 0.5 && hk < 0.75 && this.want > 0.5) {
      this.gust = clamp(this.gust + e.dt * (Math.abs(e.v) > 15 ? (1 - hk) * 0.16 : -0.3), 0, 1);
      if (this.gust > 0.25) this.warn(t('gb.haul.tarpFlap', 'A lona está solta! Pare e prenda os ganchos.'), 6);
      if (this.gust >= 1) {
        this.gust = 0;
        this.pullTo(0);
        sfx.crash();
        notify(t('gb.haul.tarpGone', 'O vento levou a lona para trás! Pare e puxe de novo.'), { icon: 'warning', kind: 'bad' });
      }
    }
    // vento e buraco levam a terra descoberta
    const bare = 1 - p0;
    const v = Math.abs(e.v);
    const k = this.fill();
    const rate = bare * (Math.max(0, (v - 9) / 18) ** 2 * 0.0032 + Math.min(1, e.bump) * 0.004 + Math.max(0, Math.abs(e.ay) - 2) * 0.0012) * (0.4 + 0.6 * k);
    if (rate > 0 && this.trip.gold > 1) {
      const d = Math.min(this.trip.gold, this.trip.gold * rate * e.dt);
      this.trip.gold -= d;
      sv.lost! += d;
      if (d > 0 && Math.random() < rate * 5200 * e.dt) this.spill(e);
      if (rate > 0.0012) this.warn(t('gb.haul.spill', 'A carga está caindo! Pare e puxe a lona.'), 14);
    }
    if (e.rain > 0.1 && bare > 0.1) {
      sv.wet = Math.min(1, sv.wet! + e.rain * bare * e.dt * 0.012);
      this.warn(t('gb.haul.wet', 'Está chovendo na carga! Cubra com a lona.'), 16);
    }
    for (let i = 0; i < this.n; i++) {
      this.trailers[i].setLoad(k);
      const q = this.tarps[i];
      q.pull = sv.tarp;
      q.step(e.dt, v + e.wind, e.ax, e.ay);
    }
    sv.hooks = this.tarps.map((q) => q.on.slice());
    this.bits.step(e.dt);
  }
  private spill(e: Env): void {
    const i = Math.floor(Math.random() * this.n);
    const p = this.trailers[i];
    const s = Math.random() < 0.5 ? -1 : 1;
    const top = p.bay.top;
    const r = p.root;
    r.localToWorld(_a.set(s * (0.7 + Math.random() * 0.5), top + 0.15, mix(p.bay.z0, p.bay.z1, Math.random() * 0.8)));
    r.getWorldDirection(_b).multiplyScalar(e.v * 0.62);
    const x = _a.x;
    const y = _a.y;
    const z = _a.z;
    const vx = _b.x;
    const vz = _b.z;
    r.localToWorld(_c.set(s, 0, 0)).sub(r.position);
    for (let q = 0; q < 3; q++) this.bits.add(x + Math.random() * 0.3, y, z + Math.random() * 0.3, vx + _c.x * (1 + Math.random()), 0.6 + Math.random() * 1.6, vz + _c.z * (1 + Math.random()), r.position.y + 0.05, 1.8);
  }
  unload(dt: number): boolean {
    if (this.unl < 0) {
      this.unl = 0;
      if (this.want) this.pullTo(0);
    }
    this.unl += dt;
    return this.sv.tarp! < 0.02 && this.unl > 0.6;
  }
}

/* ------------------------------ baú ------------------------------ */
const LIST: CargoKind[] = ['caixote', 'gerador', 'sacos', 'fragil', 'caixote', 'tambor', 'sacos', 'fragil', 'caixote', 'tambor', 'caixote'];
const VAL: Record<CargoKind, number> = { caixote: 1, sacos: 1, tambor: 1, gerador: 2, fragil: 1.6 };
interface Item {
  i: number;
  kind: CargoKind;
  o: THREE.Group;
  /** lugar no baú */
  x: number;
  y: number;
  z: number;
  col: number;
  under: Item | null;
  /** deslocamento e velocidade em z/x */
  dz: number;
  vz: number;
  dx: number;
  vx: number;
  /** avanço do carregamento (0 = no chão, 1 = no lugar) */
  t: number;
  in: boolean;
}
class BoxKit extends CargoKit {
  private b: BoxTruckParts;
  private items: Item[] = [];
  private cur = [0, 0];
  private seq: Item[] = [];
  private wDoor: number;
  private wRamp: number;
  private straps: THREE.Mesh[] = [];
  private fell: { o: THREE.Object3D; v: THREE.Vector3; w: number; y: number }[] = [];
  constructor(tr: Trip) {
    super(tr);
    this.b = buildBoxTruck();
    this.truck = this.b;
    const sv = this.sv;
    const fresh = !sv.hp;
    sv.hp ??= LIST.map(() => -1);
    sv.order ??= [];
    sv.straps ??= 0;
    this.wDoor = sv.door ??= fresh ? 0 : 0;
    this.wRamp = sv.ramp ??= 0;
    LIST.forEach((k, i) => {
      const o = buildCargo(k);
      this.b.root.add(o);
      this.items.push({ i, kind: k, o, x: 0, y: 0, z: 0, col: 0, under: null, dz: 0, vz: 0, dx: 0, vx: 0, t: 0, in: false });
      o.visible = sv.hp![i] > -2;
    });
    this.cur = [this.b.bay.z1, this.b.bay.z1];
    for (const i of sv.order) {
      const q = this.items[i];
      this.assign(q);
      q.t = 1;
      if (sv.hp[i] === -2) this.seq = this.seq.filter((w) => w !== q);
    }
    for (let i = 0; i < sv.straps; i++) this.addStrap(i);
    this.place();
    this.eye = [6.6, 4.9, -10.4, 0, 1.5, -2.6];
  }
  load(): number {
    return 0.6 * this.seq.length;
  }
  quality(): number {
    let a = 0;
    let w = 0;
    LIST.forEach((k, i) => {
      w += VAL[k];
      a += VAL[k] * Math.max(0, this.sv.hp![i]);
    });
    return a / w;
  }
  protected focus(): THREE.Object3D {
    return this.b.root;
  }
  /** escolhe o lugar: frágil sobe num caixote livre; o resto enche da frente para trás */
  private assign(q: Item): void {
    const [, h, d] = CARGO[q.kind];
    void h;
    if (q.kind === 'fragil') {
      const u = this.seq.find((s) => (s.kind === 'caixote' || s.kind === 'sacos') && !this.items.some((w) => w.under === s));
      if (u) {
        Object.assign(q, { under: u, x: u.x, y: CARGO[u.kind][1] + 0.005, z: u.z, col: u.col, in: true });
        this.seq.push(q);
        return;
      }
    }
    const c = this.cur[0] >= this.cur[1] ? 0 : 1;
    q.col = c;
    q.under = null;
    q.x = c ? -0.58 : 0.58;
    q.y = 0;
    q.z = this.cur[c] - d / 2 - 0.02;
    this.cur[c] -= d + 0.05;
    q.in = true;
    this.seq.push(q);
  }
  private busy(): boolean {
    return this.seq.some((q) => q.t < 1);
  }
  private waiting(): Item[] {
    return this.items.filter((q) => !q.in && this.sv.hp![q.i] === -1);
  }
  acts(yard: boolean): Act[] {
    const sv = this.sv;
    const out: Act[] = [];
    if (this.busy()) return out;
    const open = sv.door! > 0.95;
    const down = sv.ramp! > 0.95;
    const left = this.waiting().length;
    if (this.wDoor < 0.5) {
      if ((yard && left) || sv.straps! < 3) out.push({ id: 'open', icon: 'door2', label: t('gb.haul.doorOpen', 'Abrir as portas'), cls: 'green', run: () => this.door(1) });
      return out;
    }
    if (!open) return out;
    if (yard && left) {
      if (this.wRamp < 0.5) out.push({ id: 'ramp', icon: 'ramp2', label: t('gb.haul.rampDown', 'Descer a rampa'), cls: 'green', run: () => this.ramp(1) });
      else if (down) out.push({ id: 'load', icon: 'box', label: t('gb.haul.loadOne', 'Carregar'), sub: ['check', `${LIST.length - left}/${LIST.length}`], cls: 'green', run: () => this.take(this.waiting()[0]) });
    } else if (sv.straps! < 3 && this.seq.length) out.push({ id: 'strap', icon: 'strap', label: t('gb.haul.strapOn', 'Passar a cinta'), sub: ['check', `${sv.straps}/3`], cls: 'green', run: () => this.strap() });
    if (this.wRamp > 0.5) {
      if (down && (!left || !yard)) out.push({ id: 'rampup', icon: 'ramp2', label: t('gb.haul.rampUp', 'Guardar a rampa'), cls: sv.straps! >= 3 ? 'green' : 'blue', run: () => this.ramp(0) });
    } else if (sv.ramp! < 0.02) out.push({ id: 'shut', icon: 'door2', label: t('gb.haul.doorShut', 'Fechar as portas'), cls: sv.straps! >= 3 ? 'green' : 'blue', run: () => this.door(0) });
    return out;
  }
  private door(v: number): void {
    this.wDoor = v;
    sfx.door();
  }
  private ramp(v: number): void {
    this.wRamp = v;
    sfx.thunk();
  }
  private take(q: Item): void {
    if (!q || q.in || this.busy()) return;
    this.assign(q);
    this.sv.hp![q.i] = 1;
    this.sv.order!.push(q.i);
    q.t = 0;
    sfx.pick();
    if (q.kind === 'fragil' && !q.under) this.warn(t('gb.haul.fragile', 'Frágil vai por cima! Carregue os caixotes primeiro.'), 1);
  }
  protected mark(): void {
    if (this.sv.ramp! < 0.95 || this.busy()) return;
    for (const q of this.waiting()) this.marks.put(q.i, this.b.root.localToWorld(_b.copy(q.o.position).setY(CARGO[q.kind][1] + 0.12)));
  }
  protected touch(id: number): void {
    this.take(this.items[id]);
  }
  private strap(): void {
    this.addStrap(this.sv.straps!++);
    sfx.fix();
    if (this.sv.straps === 3) notify(t('gb.haul.strapOk', 'Carga amarrada!'), { icon: 'check' });
  }
  hold(): boolean {
    return !!this.trip.yard && this.unl < 0 && (this.waiting().length > 0 || this.busy());
  }
  /** cinta de catraca por cima da carga, de trilho a trilho */
  private addStrap(i: number): void {
    const z = [2.35, 1.0, -0.45][i];
    const top = (x: number): number => {
      let h = 0;
      for (const q of this.seq) if (Math.abs(q.x - x) < 0.5 && Math.abs(q.z - z) < CARGO[q.kind][2] / 2) h = Math.max(h, q.y + CARGO[q.kind][1]);
      return Math.max(0.35, h);
    };
    const l = top(0.58) + 0.012;
    const r = top(-0.58) + 0.012;
    const w = this.b.bay.hw;
    const m = new THREE.Mesh(
      geom((b) => {
        const pts: [number, number][] = [[w, 0.62], [1.08, l - 0.02], [1.05, l], [0.1, l], [-0.1, r], [-1.05, r], [-1.08, r - 0.02], [-w, 0.62]];
        b.use([0.8, 0, 0, 0], 0xe8581e).surf((u, v) => {
          const [x, y] = pts[Math.round(u * 7)];
          return [x, y, (v - 0.5) * 0.06];
        }, 7, 1, { two: 0.006, crease: 30, flip: true });
        // catraca e ganchos do trilho
        b.use(S.chrome, 0xb9bdc1).box(0.1, 0.03, 0.09, 0.45, l + 0.012, 0, 0.006).cyl(0.018, 0.11, 'z', 0.45, l + 0.03, 0, 10, 0.003).box(0.16, 0.012, 0.05, 0.53, l + 0.045, 0, 0.004, 0, 0, 0.25);
        for (const s of [1, -1]) b.box(0.02, 0.06, 0.07, s * (w - 0.005), 0.61, 0, 0.004);
      }),
      solidMat(),
    );
    m.position.z = z;
    this.b.cargo.add(m);
    this.straps.push(m);
  }
  missing(): string | null {
    const sv = this.sv;
    if (this.waiting().length) return t('gb.haul.boxLeft', 'Ainda tem volume no pátio para carregar!');
    if (sv.ramp! > 0.05) return t('gb.haul.rampLeft', 'Guarde a rampa antes de sair!');
    if (sv.door! > 0.05) return t('gb.haul.doorLeft', 'Porta aberta: a carga vai cair na estrada!');
    if (sv.straps! < 3) return t('gb.haul.strapLeft', 'Passe as cintas, senão a carga desliza e quebra!');
    return null;
  }
  chips(): Chip[] {
    const q = this.quality();
    const out: Chip[] = [{ icon: 'box', k: q, bad: q < 0.8 }];
    out.push({ icon: 'strap', k: this.sv.straps! / 3, bad: this.sv.straps! < 3 });
    if (this.sv.door! > 0.05) out.push({ icon: 'door2', k: 0, bad: true });
    return out;
  }
  hurt(k: number): void {
    for (const q of this.seq) this.sv.hp![q.i] = Math.max(0, this.sv.hp![q.i] - k * (q.kind === 'fragil' ? 1.6 : 0.8));
  }
  private hit(q: Item, dv: number): void {
    if (dv < 0.7) return;
    const k = (dv - 0.7) * 0.07 * (q.kind === 'fragil' ? 3 : 1);
    this.sv.hp![q.i] = Math.max(0, this.sv.hp![q.i] - k);
    const up = this.items.find((w) => w.under === q && this.sv.hp![w.i] >= 0);
    if (up) this.sv.hp![up.i] = Math.max(0, this.sv.hp![up.i] - k * 3);
    sfx.bump();
    this.warn(t('gb.haul.slide', 'A carga está batendo solta! Pare e passe as cintas.'), 12);
  }
  protected tick(e: Env): void {
    const sv = this.sv;
    sv.door = go(sv.door!, this.wDoor, e.dt / 1.3);
    sv.ramp = go(sv.ramp!, this.wRamp, e.dt / 1.7);
    poseBox(this.b, sv.door!, sv.ramp!);
    // rampa arrastando no asfalto
    if (sv.ramp! > 0.5 && Math.abs(e.v) > 2) {
      this.wRamp = 0;
      sfx.crash();
      notify(t('gb.haul.rampDrag', 'A rampa arrastou no chão!'), { icon: 'warning', kind: 'bad' });
    }
    for (const q of this.seq) {
      if (q.t < 1) {
        q.t = Math.min(1, q.t + e.dt / 1.5);
        if (q.t >= 1) sfx.drop();
      }
    }
    if (sv.straps! < 3 && Math.abs(e.v) + Math.abs(e.ax) > 0.1) this.slide(e);
    this.place();
    for (const f of this.fell) {
      f.v.y -= 9.8 * e.dt;
      f.o.position.addScaledVector(f.v, e.dt);
      if (f.o.position.y < f.y) {
        f.o.position.y = f.y;
        f.v.y = Math.abs(f.v.y) * 0.3;
        f.v.x *= 0.7;
        f.v.z *= 0.7;
        f.w *= 0.6;
      }
      f.o.rotation.x += f.w * e.dt;
    }
  }
  private slide(e: Env): void {
    const { z0, hw } = this.b.bay;
    const mu = (Math.abs(e.v) > 2 ? 1.1 : 3) + this.sv.straps! * 0.9;
    const lim = [this.b.bay.z1, this.b.bay.z1];
    const dt = Math.min(e.dt, 0.05);
    for (const q of this.seq) {
      if (q.under) {
        q.dz = q.under.dz;
        q.dx = q.under.dx;
        continue;
      }
      const d = CARGO[q.kind][2] / 2;
      const w = CARGO[q.kind][0] / 2;
      const ax = -e.ax - Math.sign(q.vz) * mu;
      const v0 = q.vz + (Math.abs(q.vz) < 0.05 && Math.abs(e.ax) < mu ? -q.vz : ax * dt);
      q.vz = Math.sign(v0) !== Math.sign(q.vz) && Math.abs(e.ax) < mu ? 0 : v0;
      q.dz += q.vz * dt;
      const f = lim[q.col] - d - 0.01 - q.z;
      if (q.dz > f) {
        q.dz = f;
        this.hit(q, q.vz);
        q.vz = 0;
      }
      const back = z0 + d - q.z;
      if (q.dz < back && this.sv.door! < 0.3) {
        q.dz = back;
        this.hit(q, -q.vz);
        q.vz = 0;
      }
      lim[q.col] = q.z + q.dz - d;
      // de lado
      const sx = Math.abs(e.ay) > mu * 0.8 ? -e.ay - Math.sign(-e.ay) * mu * 0.8 : 0;
      q.vx = sx ? q.vx + sx * dt : 0;
      q.dx += q.vx * dt;
      const xl = q.x > 0 ? w + 0.02 : -hw + w;
      const xr = q.x > 0 ? hw - w : -w - 0.02;
      const nx = clamp(q.x + q.dx, Math.min(xl, xr), Math.max(xl, xr));
      if (nx !== q.x + q.dx) {
        this.hit(q, Math.abs(q.vx));
        q.vx = 0;
        q.dx = nx - q.x;
      }
      if (q.z + q.dz < z0 - 0.35) return this.drop(q, e);
    }
  }
  /** caiu pela porta: rola na estrada */
  private drop(q: Item, e: Env): void {
    const r = this.b.root;
    const all = this.seq.filter((w) => w === q || w.under === q);
    for (const w of all) {
      this.sv.hp![w.i] = -2;
      this.seq.splice(this.seq.indexOf(w), 1);
      w.o.updateWorldMatrix(true, false);
      const o = w.o;
      this.world.attach(o);
      const v = r.getWorldDirection(new THREE.Vector3()).multiplyScalar(e.v * 0.55);
      this.fell.push({ o, v, w: 5, y: r.position.y + 0.25 });
    }
    sfx.crash();
    audio.fail();
    notify(t('gb.haul.boxFell', 'Caiu carga pela porta aberta!'), { icon: 'warning', kind: 'bad' });
  }
  private place(): void {
    const F = BOXV.floor;
    const z0 = BOXV.z0;
    let g = 0;
    for (const q of this.items) {
      const hp = this.sv.hp![q.i];
      if (hp === -2) continue;
      // fila no pátio, dos dois lados da rampa
      const gx = (g % 2 ? -1 : 1) * (1.85 + (Math.floor(g / 2) % 2) * 1.35);
      const gz = z0 - 1.6 - Math.floor(g / 4) * 1.7 - (Math.floor(g / 2) % 2) * 0.3;
      g++;
      q.o.visible = q.in || !!this.trip.yard;
      if (!q.in) {
        q.o.position.set(gx, 0, gz);
        q.o.rotation.y = 0;
        continue;
      }
      const X = q.x + q.dx;
      const Y = F + 0.005 + q.y;
      const Z = q.z + q.dz;
      const k = q.t;
      if (k >= 1) q.o.position.set(X, Y, Z);
      else {
        // chão → pé da rampa → sobe → até o lugar
        const foot = z0 - 2.25;
        if (k < 0.3) {
          const u = ease(k / 0.3);
          q.o.position.set(mix(gx, 0, u), 0.05, mix(gz, foot - 0.4, u));
        } else if (k < 0.65) {
          const u = (k - 0.3) / 0.35;
          q.o.position.set(0, mix(0.08, F + 0.02, u), mix(foot - 0.4, z0 + 0.45, u));
        } else {
          const u = ease((k - 0.65) / 0.35);
          q.o.position.set(mix(0, X, u), Y + Math.sin(u * Math.PI) * (q.y ? 0.35 : 0.02) - (1 - u) * q.y, mix(z0 + 0.45, Z, u));
        }
      }
    }
  }
  unload(dt: number): boolean {
    if (this.unl < 0) {
      this.unl = 0;
      this.wDoor = 1;
      this.trip.yard = true;
      sfx.door();
      for (const m of this.straps) m.visible = false;
    }
    this.unl += dt;
    if (this.sv.door! > 0.9) this.wRamp = 1;
    if (this.sv.ramp! < 0.95) return false;
    const last = this.seq[this.seq.length - 1];
    if (last && this.unl > 3.4) {
      this.unl = 3.1;
      this.seq.pop();
      last.in = false;
      last.under = null;
      sfx.drop();
    }
    return !last && this.unl > 3.6;
  }
}

/* ------------------------------ água ------------------------------ */
class WaterKit extends CargoKit {
  private p: TankTruckParts;
  private wLid: number;
  private filling = false;
  private jet = false;
  private slosh = 0;
  private sv0 = 0;
  private bits = new Bits(150, waterMat(), 0.035, 0.35);
  private arm: THREE.Object3D;
  private flow: THREE.Mesh;
  private sndT = 0;
  constructor(tr: Trip) {
    super(tr);
    this.p = buildTankTruck();
    this.truck = this.p;
    this.sv.level ??= 0;
    this.wLid = this.sv.lid ??= 0;
    this.world.add(this.bits.mesh);
    // bica do pátio: poste com cotovelo e mangote sobre a boca do tanque
    this.arm = part((b) => {
      b.use(S.paint, 0x2f7fd0).cyl(0.13, 4.0, 'y', -2.3, 2.0, 0.4, 18, 0.02).tube([[-2.3, 3.9, 0.4], [-2.3, 4.25, 0.4], [-2.1, 4.45, 0.4], [-0.25, 4.45, 0.4], [0, 4.35, 0.4], [0, 4.05, 0.4]], 0.11, 14, 5);
      b.use(S.rubber, 0x1a1b1d).cyl(0.13, 0.45, 'y', 0, 3.86, 0.4, 16, 0.02);
      b.use(S.concrete, 0xa7a39a).box(0.8, 0.3, 0.8, -2.3, 0.15, 0.4, 0.04);
      b.use(S.iron, 0xc8281e).lathe([[0.16, -0.015], [0.19, 0], [0.16, 0.015], [0.14, 0]], 'x', -2.12, 1.5, 0.4, 20).cyl(0.02, 0.2, 'x', -2.2, 1.5, 0.4, 8, 0.003);
      b.decal('drop', 0.5, 0.5, -2.16, 2.6, 0.4, Math.PI / 2);
    }, 30);
    this.arm.visible = !!tr.yard;
    this.flow = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.62, 10, 1, true), waterMat());
    this.flow.position.set(0, 3.36, 0.4);
    this.flow.visible = false;
    this.p.root.add(this.flow);
    this.world.add(this.arm);
    this.eye = [6.4, 6.2, -5.4, 0, 2.3, 0.3];
  }
  load(): number {
    return 11 * this.sv.level!;
  }
  quality(): number {
    return clamp(this.sv.level! / 0.97, 0, 1);
  }
  protected focus(): THREE.Object3D {
    return this.p.root;
  }
  acts(yard: boolean): Act[] {
    const sv = this.sv;
    const out: Act[] = [];
    if (this.filling) return [{ id: 'stop', icon: 'water', label: t('gb.haul.fillStop', 'Fechar a água'), sub: ['check', `${Math.round(sv.level! * 100)}%`], run: () => (this.filling = false) }];
    if (yard && sv.level! < 0.97) {
      if (this.wLid < 0.5) out.push({ id: 'lid', icon: 'door2', label: t('gb.haul.lidOpen', 'Abrir a tampa'), cls: 'green', run: () => this.lid(1) });
      else if (sv.lid! > 0.95) out.push({ id: 'fill', icon: 'water', label: t('gb.haul.fill', 'Encher o tanque'), cls: 'green', run: () => this.fill() });
    }
    if (this.wLid > 0.5 && sv.lid! > 0.95) out.push({ id: 'shut', icon: 'door2', label: t('gb.haul.lidShut', 'Fechar a tampa'), cls: sv.level! > 0.9 ? 'green' : 'blue', run: () => this.lid(0) });
    if (sv.level! > 0.05) out.push({ id: 'jet', icon: 'rain', label: this.jet ? t('gb.haul.jetOff', 'Parar de regar') : t('gb.haul.jetOn', 'Regar'), cls: 'blue', run: () => ((this.jet = !this.jet), sfx.spray()) });
    return out;
  }
  private lid(v: number): void {
    this.wLid = v;
    sfx.thunk();
  }
  private fill(): void {
    this.filling = true;
    sfx.water();
  }
  missing(): string | null {
    if (this.sv.level! < 0.9) return t('gb.haul.tankLow', 'O tanque ainda não está cheio!');
    if (this.sv.lid! > 0.1) return t('gb.haul.lidLeft', 'Tampa aberta: a água vai derramar!');
    return null;
  }
  chips(): Chip[] {
    const l = this.sv.level!;
    const out: Chip[] = [{ icon: 'water', k: l, bad: l < 0.8 }];
    if (this.sv.lid! > 0.1) out.push({ icon: 'door2', k: 0, bad: true });
    return out;
  }
  hurt(k: number): void {
    this.sv.level! *= 1 - k;
  }
  protected tick(e: Env): void {
    const sv = this.sv;
    sv.lid = go(sv.lid!, this.wLid, e.dt / 0.7);
    this.p.lid.rotation.x = -1.95 * ease(sv.lid!);
    this.arm.visible = !!this.trip.yard;
    if (this.arm.visible && Math.abs(e.v) < 0.05 && !this.arm.userData.set) {
      this.arm.position.copy(this.p.root.position);
      this.arm.rotation.copy(this.p.root.rotation);
      this.arm.userData.set = true;
    }
    if (this.filling && (sv.lid! < 0.9 || Math.abs(e.v) > 0.3)) this.filling = false;
    this.flow.visible = this.filling;
    if (this.filling) {
      sv.level = Math.min(1, sv.level! + e.dt / 6);
      this.flow.scale.x = this.flow.scale.z = 1 + 0.12 * Math.sin(e.time * 30);
      this.sndT -= e.dt;
      if (this.sndT <= 0) {
        this.sndT = 1.1;
        sfx.water();
      }
      this.p.root.localToWorld(_a.set((Math.random() - 0.5) * 0.3, 3.12, 0.4 + (Math.random() - 0.5) * 0.3));
      this.bits.add(_a.x, _a.y, _a.z, (Math.random() - 0.5) * 1.6, 1.2, (Math.random() - 0.5) * 1.6, this.p.root.position.y + 3.05, 0.5);
      if (sv.level! >= 1) {
        this.filling = false;
        sfx.sparkle();
        notify(t('gb.haul.tankFull', 'Tanque cheio! Feche a tampa.'), { icon: 'check' });
      }
    }
    // a água balança dentro do tanque
    this.sv0 += (-this.slosh * 14 - this.sv0 * 0.9 - e.ax * 1.5) * Math.min(0.05, e.dt);
    this.slosh += this.sv0 * Math.min(0.05, e.dt);
    if (sv.lid! > 0.3 && sv.level! > 0.35) {
      const k = Math.max(0, Math.abs(this.slosh) - 0.07 + Math.max(0, Math.abs(e.ay) - 1) * 0.05 + e.bump * 0.05) * (sv.level! - 0.3);
      if (k > 0.01) {
        sv.level = Math.max(0, sv.level! - k * e.dt * 0.22);
        for (let i = 0; i < 3; i++) {
          this.p.root.localToWorld(_a.set((Math.random() - 0.5) * 0.4, 3.25, 0.4 + (Math.random() - 0.5) * 0.4));
          this.p.root.getWorldDirection(_b).multiplyScalar(e.v * 0.8);
          this.bits.add(_a.x, _a.y, _a.z, _b.x + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, _b.z + (Math.random() - 0.5) * 3, this.p.root.position.y + 0.05, 1.2);
        }
        this.warn(t('gb.haul.leak', 'Está derramando água! Feche a tampa.'), 10);
      }
    }
    if (this.jet || this.unl >= 0) {
      if (sv.level! <= 0.01) this.jet = false;
      else {
        if (this.jet) sv.level = Math.max(0, sv.level! - e.dt * 0.012);
        this.spray(e);
      }
    }
    this.bits.step(e.dt);
  }
  private spray(e: Env): void {
    const r = this.p.root;
    r.getWorldDirection(_b);
    const back = 2.6 - e.v * 0.0;
    for (let q = 0; q < 4; q++) {
      const j = this.p.jets[Math.floor(Math.random() * this.p.jets.length)];
      r.localToWorld(_a.set(j[0] + (Math.random() - 0.5) * 0.05, j[1], j[2]));
      r.localToWorld(_c.set(j[0] * 0.9, 0, 0)).sub(r.position);
      this.bits.add(_a.x, _a.y, _a.z, _b.x * (e.v - back) + _c.x * 1.4, 0.7 + Math.random() * 0.8, _b.z * (e.v - back) + _c.z * 1.4, r.position.y + 0.03, 1);
    }
  }
  unload(dt: number): boolean {
    if (this.unl < 0) {
      this.unl = 0;
      this.wLid = 0;
      this.jet = false;
      sfx.spray();
    }
    this.unl += dt;
    return this.unl > 3;
  }
}

/* ------------------------------ máquina na prancha ------------------------------ */
const LINKS = 20;
const Q0 = new THREE.Quaternion();
const QY = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
const _q2 = new THREE.Quaternion();
class MachineKit extends CargoKit {
  private p: LowboyParts;
  private m: ReturnType<typeof makeMachine>;
  private wRamp: number;
  private drive = 0;
  private want = 0;
  private dx = 0;
  private dz = 0;
  private vx = 0;
  private vz = 0;
  private roll = 0;
  private chain: THREE.InstancedMesh;
  private lift: number;
  private gone = false;
  constructor(tr: Trip) {
    super(tr);
    this.n = 1;
    this.len = 10.5;
    this.truck = buildSemi(0xe25a16);
    this.p = buildLowboy(this.len);
    this.p.legs.visible = true;
    this.trailers = [this.p];
    const sv = this.sv;
    sv.hp ??= [1];
    sv.chains ??= 0;
    this.want = this.drive = sv.on ??= 0;
    this.wRamp = sv.ramp ??= 0;
    const m = (this.m = makeMachine('excavator'));
    m.sync(0);
    // braço recolhido para viajar: lança baixa, braço dobrado, concha virada para dentro
    const x = m as unknown as { boomA: number; armA: number; bucketA: number; swing: number; poseArm(): void };
    Object.assign(x, { boomA: FOLD[0], armA: FOLD[1], bucketA: FOLD[2], swing: 0 });
    x.poseArm();
    this.lift = -new THREE.Box3().setFromObject(m.group.children[0] ?? m.group).min.y;
    m.group.rotation.y = Math.PI;
    this.p.root.add(m.group);
    const g = new THREE.TorusGeometry(0.036, 0.011, 5, 9);
    g.scale(0.72, 1.25, 1);
    this.chain = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x8d9296, metalness: 0.7, roughness: 0.45 }), LINKS * 4);
    this.chain.castShadow = true;
    this.chain.frustumCulled = false;
    this.p.root.add(this.chain);
    this.eye = [8.6, 5.0, -5.5, 0, 1.5, 3.0];
  }
  load(): number {
    return this.want && !this.gone ? 21 : 0;
  }
  quality(): number {
    // descendo no destino (unl ≥ 0) ela sai da prancha, mas foi entregue
    return this.want || this.unl >= 0 ? Math.max(0, this.sv.hp![0]) : 0;
  }
  protected focus(): THREE.Object3D {
    return this.p.root;
  }
  acts(yard: boolean): Act[] {
    const sv = this.sv;
    const out: Act[] = [];
    if (this.gone) return out;
    const moving = Math.abs(this.drive - this.want) > 0.001;
    if (moving) return out;
    if (!this.want) {
      if (!yard) return out;
      if (this.wRamp < 0.5) out.push({ id: 'ramp', icon: 'ramp2', label: t('gb.haul.rampDown', 'Descer a rampa'), cls: 'green', run: () => this.ramp(1) });
      else if (sv.ramp! > 0.97) out.push({ id: 'drive', icon: 'digger', label: t('gb.haul.driveOn', 'Subir a máquina'), cls: 'green', run: () => this.up() });
      return out;
    }
    if (sv.chains! < 4) out.push({ id: 'chain', icon: 'chain', label: t('gb.haul.chainOn', 'Prender corrente'), sub: ['check', `${sv.chains}/4`], cls: 'green', run: () => this.link(this.nextChain()) });
    if (this.wRamp > 0.5 && sv.ramp! > 0.97) out.push({ id: 'rampup', icon: 'ramp2', label: t('gb.haul.rampUp', 'Guardar a rampa'), cls: sv.chains! >= 4 ? 'green' : 'blue', run: () => this.ramp(0) });
    return out;
  }
  hold(): boolean {
    return !!this.trip.yard && this.unl < 0 && this.drive < 1;
  }
  private mask = 0;
  private nextChain(): number {
    for (let i = 0; i < 4; i++) if (!(this.mask & (1 << i))) return i;
    return -1;
  }
  private link(i: number): void {
    if (i < 0 || this.mask & (1 << i)) return;
    this.mask |= 1 << i;
    this.sv.chains = [0, 1, 2, 3].filter((q) => this.mask & (1 << q)).length;
    sfx.knob();
    if (this.sv.chains === 4) {
      sfx.fix();
      notify(t('gb.haul.chainOk', 'Máquina presa nas quatro correntes!'), { icon: 'check' });
    }
  }
  private ramp(v: number): void {
    this.wRamp = v;
    sfx.thunk();
  }
  private up(): void {
    this.want = this.sv.on = 1;
    audio.engineSet(0.7, 0.5);
  }
  /** ponta da corrente i: na máquina (a) e na argola da prancha (b) */
  private ends(i: number, a: THREE.Vector3, b: THREE.Vector3): void {
    const s = i % 2 ? -1 : 1;
    const f = i < 2 ? 1 : -1;
    const z = this.p.load.position.z + ON;
    a.set(s * 0.86 + this.dx, LOW.deck + 0.52, z + f * 1.72 + this.dz);
    b.set(s * (LOW.hw + 0.05), LOW.deck - 0.02, z + f * 2.95);
  }
  protected mark(): void {
    if (this.drive < 1 || this.gone) return;
    for (let i = 0; i < 4; i++)
      if (!(this.mask & (1 << i))) {
        this.ends(i, _a, _b);
        this.marks.put(i, this.p.root.localToWorld(_b));
      }
  }
  protected touch(id: number): void {
    this.link(id);
  }
  missing(): string | null {
    if (!this.want) return t('gb.haul.machLeft', 'A máquina ficou no pátio!');
    if (this.sv.ramp! > 0.05) return t('gb.haul.rampLeft', 'Guarde a rampa antes de sair!');
    if (this.sv.chains! < 4) return t('gb.haul.chainLeft', 'Prenda as quatro correntes, senão a máquina escorrega!');
    return null;
  }
  chips(): Chip[] {
    const h = Math.max(0, this.sv.hp![0]);
    return [
      { icon: 'digger', k: this.want ? h : 0, bad: h < 0.8 },
      { icon: 'chain', k: this.sv.chains! / 4, bad: this.sv.chains! < 4 },
    ];
  }
  hurt(k: number): void {
    this.sv.hp![0] = Math.max(0, this.sv.hp![0] - k);
  }
  protected tick(e: Env): void {
    const sv = this.sv;
    if (sv.chains && !this.mask && this.unl < 0) this.mask = (1 << sv.chains) - 1;
    sv.ramp = go(sv.ramp!, this.wRamp, e.dt / 1.6);
    for (const r of this.p.ramps) r.rotation.x = -0.12 - ease(sv.ramp!) * RAMP;
    if (sv.ramp! > 0.5 && Math.abs(e.v) > 2) {
      this.wRamp = 0;
      sfx.crash();
      notify(t('gb.haul.rampDrag', 'A rampa arrastou no chão!'), { icon: 'warning', kind: 'bad' });
    }
    const d0 = this.drive;
    this.drive = go(this.drive, this.want, e.dt / 5);
    if (d0 !== this.drive && (this.drive === 0 || this.drive === 1)) audio.engineSet(0.1, 0.2);
    // solta: escorrega no assoalho com curva e freada
    const loose = 1 - sv.chains! / 4;
    if (this.drive >= 1 && !this.gone && loose > 0) {
      const mu = 1.5 + (1 - loose) * 4 - Math.min(1, e.bump) * 0.7;
      const sl = (v: number, f: number) => {
        const a = Math.abs(v) < 0.02 && Math.abs(f) < mu ? 0 : f - Math.sign(v || f) * mu;
        const n = v + a * Math.min(0.05, e.dt);
        return a === 0 || (Math.sign(n) !== Math.sign(v) && v !== 0 && Math.abs(f) < mu) ? 0 : n;
      };
      this.vx = sl(this.vx, -e.ay);
      this.vz = sl(this.vz, -e.ax);
      this.dx += this.vx * e.dt;
      this.dz = clamp(this.dz + this.vz * e.dt, -1.6, 1.4);
      if (Math.abs(this.dx) > 0.12 || Math.abs(this.dz) > 0.25) this.warn(t('gb.haul.machSlide', 'A máquina está escorregando! Pare e prenda as correntes.'), 8);
      sv.hp![0] = Math.max(0.1, sv.hp![0] - (Math.abs(this.vx) + Math.abs(this.vz)) * e.dt * 0.05);
      if (Math.abs(this.dx) > 0.75) {
        this.gone = true;
        sv.hp![0] = 0.1;
        sfx.crash();
        audio.fail();
        notify(t('gb.haul.machFell', 'A máquina tombou da prancha!'), { icon: 'warning', kind: 'bad' });
      }
    }
    if (this.gone) {
      this.roll = Math.min(1.5, this.roll + e.dt * 2.2);
      this.dx += Math.sign(this.dx) * e.dt * (this.roll < 1.5 ? 1.3 : 0);
    }
    this.place();
  }
  private place(): void {
    const g = this.m.group;
    const z1 = this.p.load.position.z + ON;
    const D = LOW.deck + 0.03;
    const zb = this.p.bay.z0;
    const k = this.drive;
    // sobe de frente para a cabine: chão → rampa (inclina) → assoalho
    const z = mix(zb - 6.2, z1, k);
    const yAt = (q: number) => clamp((q - (zb - 1.45)) / 1.35, 0, 1) * D;
    const a = yAt(z + 1.5);
    const b = yAt(z - 1.5);
    g.visible = k > 0 || !!this.trip.yard;
    g.position.set(this.dx, (a + b) / 2 + this.lift - (this.gone ? (this.roll / 1.5) * 0.5 : 0), z + this.dz);
    g.rotation.set(Math.atan2(a - b, 3), Math.PI, this.gone ? this.roll * Math.sign(this.dx) : 0, 'YXZ');
    // esteiras girando enquanto sobe
    const tr = (this.m as unknown as { p: { track: { set(a: number, b: number): void } } }).p.track;
    tr.set((-z * 1) / 0.42, (-z * 1) / 0.42);
    for (let i = 0; i < 4; i++) {
      const on = !!(this.mask & (1 << i)) && !this.gone && k >= 1;
      this.ends(i, _a, _b);
      _c.subVectors(_b, _a);
      const L = _c.length();
      _q.setFromUnitVectors(_s.set(0, 1, 0), _c.multiplyScalar(1 / L));
      for (let q = 0; q < LINKS; q++) {
        const u = (q + 0.5) / LINKS;
        if (!on) {
          this.chain.setMatrixAt(i * LINKS + q, _m.makeScale(0, 0, 0));
          continue;
        }
        _m.compose(_c.lerpVectors(_a, _b, u).add(_s.set(0, -Math.sin(u * Math.PI) * 0.02, 0)), _q2.multiplyQuaternions(_q, q % 2 ? QY : Q0), _s.set(1, L / LINKS / 0.068, 1));
        this.chain.setMatrixAt(i * LINKS + q, _m);
      }
    }
    this.chain.instanceMatrix.needsUpdate = true;
  }
  unload(dt: number): boolean {
    if (this.unl < 0) {
      this.unl = 0;
      this.wRamp = 1;
      this.mask = 0;
      this.sv.chains = 4; // solta as correntes sem abrir a regra de escorregar
      sfx.thunk();
    }
    this.unl += dt;
    this.mask = 0;
    if (this.gone) return this.unl > 1.5;
    if (this.sv.ramp! > 0.97) this.want = 0;
    this.sv.on = 1;
    return this.sv.ramp! > 0.97 && this.drive <= 0.05;
  }
}
/** pose da escavadeira na prancha (lança, braço, concha), avanço no assoalho e giro da rampa */
const FOLD = [0.1, 2.5, 2.2];
const ON = 2.0;
const RAMP = 2.02;

export function makeKit(tr: Trip): CargoKit {
  switch (tr.job) {
    case 'box':
      return new BoxKit(tr);
    case 'water':
      return new WaterKit(tr);
    case 'machine':
      return new MachineKit(tr);
    default:
      return new GoldKit(tr);
  }
}
