/* ============================================================
 *  NOITES — VEÍCULOS: máquinas montadas peça por peça (src/3d/builder) rodando no bosque.
 *  Aqui fica só o que é do jogo: preço e nível de bancada de cada peça, tanque, carga de toras,
 *  serra, garra, guincho, faróis, quem está sentado e o que vai para a rede.
 *  A física é do Machine (passo fixo, no host); convidados recebem a posição de cada corpo.
 *  Projetos do carro antigo (chassi com 9 opções, v:1) viram o equivalente em peças: fromOld().
 * ============================================================ */
import * as THREE from 'three';
import { analyze, bill, centre, cloneDesign, fromWire, Machine, PARTS, ready, toWire, type Design, type Solids, type Spec } from '../../3d/builder';
import type { DriveGround, WheelHit } from '../../3d/vehicle';
import { t } from '../../i18n';
import { seatSpots } from '../../3d/common/campfire';
import { BENCH_POS, CAMP_R, CDEFS, CHEST_POS, CK, ITEM, SEATS, SEAT_R, type Res } from './data';
import type { Bag, LightSrc, Player, Sim, VehView } from './sim';
import { NODE_R, treeR } from './world';

/* ------------------------------ preço e nível ------------------------------ */
/** [nível de bancada, custo] de cada peça */
const PRICE: Record<string, [number, Bag]> = {
  bloco: [2, { wood: 1 }],
  viga: [2, { wood: 1 }],
  base: [2, { wood: 2 }],
  baseg: [2, { wood: 3 }],
  ferro: [2, { scrap: 1 }],
  vferro: [2, { scrap: 1 }],
  tampa: [2, { scrap: 1 }],
  cunha: [2, { scrap: 1 }],
  choque: [2, { scrap: 1 }],
  vidro: [2, { stone: 2 }],
  teto: [2, { scrap: 1 }],
  banco: [2, { fiber: 2 }],
  carona: [2, { fiber: 2 }],
  roda: [2, { scrap: 1 }],
  rodam: [2, { scrap: 1, fiber: 1 }],
  rodag: [2, { scrap: 2, fiber: 1 }],
  pedal: [2, { wood: 1 }],
  lenha: [2, { stone: 4, scrap: 2 }],
  gasolina: [2, { scrap: 3, sap: 1 }],
  eletrico: [2, { scrap: 2, spark: 3 }],
  motorzao: [4, { scrap: 6, spark: 4, sap: 2 }],
  tanque: [2, { scrap: 1 }],
  carga: [2, { wood: 3, scrap: 1 }],
  caixa: [2, { wood: 3 }],
  farol: [2, { spark: 1 }],
  buzina: [2, { scrap: 1 }],
  guincho: [3, { scrap: 3 }],
  rolamento: [2, { scrap: 1 }],
  dobradica: [2, { scrap: 1 }],
  pistao: [2, { scrap: 2 }],
  engate: [2, { scrap: 1 }],
  botao: [2, { wood: 1 }],
  serra: [3, { scrap: 4 }],
  garra: [3, { scrap: 3 }],
  turbo: [4, { spark: 5, scrap: 2 }],
  bandeira: [2, { fiber: 1 }],
};
export const partBench = (k: number): number => PRICE[PARTS[k].id]?.[0] ?? 2;

export interface VInfo {
  spec: Spec;
  cost: Bag;
  bench: number;
  /** meia-largura e pontas do veículo inteiro em volta da origem do projeto */
  half: number;
  z0: number;
  z1: number;
  /** caixa de cada corpo com as rodas (referencial do projeto) */
  boxes: { min: [number, number, number]; max: [number, number, number] }[];
}
const INFO = new WeakMap<Design, VInfo>();
export function info(d: Design): VInfo {
  let o = INFO.get(d);
  if (o) return o;
  const spec = analyze(d);
  const cost: Bag = {};
  let bench = 2;
  for (const [id, n] of bill(d)) {
    const [b, c] = PRICE[id] ?? [2, {}];
    bench = Math.max(bench, b);
    for (const k in c) cost[k] = (cost[k] ?? 0) + (c[k] ?? 0) * n;
  }
  const boxes = spec.bodies.map((b) => ({ min: [...b.min] as [number, number, number], max: [...b.max] as [number, number, number] }));
  for (const w of spec.wheels) {
    const B = boxes[w.body];
    B.min[0] = Math.min(B.min[0], w.p[0] - 0.2);
    B.max[0] = Math.max(B.max[0], w.p[0] + 0.2);
    B.min[1] = Math.min(B.min[1], w.p[1] - w.r);
    B.min[2] = Math.min(B.min[2], w.p[2] - w.r);
    B.max[2] = Math.max(B.max[2], w.p[2] + w.r);
  }
  o = { spec, cost, bench, half: Math.max(-spec.min[0], spec.max[0]), z0: spec.min[2], z1: spec.max[2], boxes };
  INFO.set(d, o);
  return o;
}
export function vName(d: Design): string {
  return d.name || t('noites.v.mine', 'Meu veículo');
}
/** itens da mochila que abastecem cada energia */
export const FUEL_ITEM: Record<Spec['energy'], Res | null> = { none: null, coal: 'coal', fuel: 'fuel', battery: 'battery' };
/** unidades de energia por item */
export const ENERGY_PER: Partial<Record<Res, number>> = { coal: 15, fuel: 20, battery: 25 };
export const LOG_MASS = 22;

/* ------------------------------ projeto antigo → peças ------------------------------ */
const OLD_COL: [number, number][] = [[0xff4f6a, 1], [0xffb02e, 2], [0xffd34a, 3], [0x3ec05a, 4], [0x1fa398, 5], [0x3a8aff, 6], [0x8a5cff, 7], [0xf07ab8, 8], [0xffffff, 9], [0x888888, 10], [0x222222, 11]];
/** carro de 9 opções (v:1) → projeto em peças com o mesmo espírito */
export function fromOld(o: Record<string, unknown>): Design | null {
  const n = (k: string) => (typeof o[k] === 'number' ? (o[k] as number) : 0);
  const id0 = typeof o.id === 'string' && /^[a-z0-9-]{1,24}$/.test(o.id) ? o.id : 'antigo';
  const twin: Record<string, string> = { kart: 'kart', pickup: 'picape', tractor: 'trator', hauler: 'carregadao', buggy: 'buggy' };
  const pick = twin[id0] ?? (n('trailer') ? 'trator' : n('ch') === 2 ? 'carregadao' : n('cargo') ? 'picape' : o.en === 'pedal' ? 'kart' : n('wh') || n('ch') ? 'buggy' : 'kart');
  const base = ready(pick);
  if (!base) return null;
  const d = cloneDesign(base);
  d.id = twin[id0] ?? id0;
  d.name = typeof o.name === 'string' ? o.name.replace(/[<>&"]/g, '').slice(0, 18) : '';
  // a cor escolhida continua a mesma: repinta a cor principal do modelo
  const hex = typeof o.col === 'string' && /^#[0-9a-f]{6}$/i.test(o.col) ? parseInt(o.col.slice(1), 16) : -1;
  if (hex >= 0) {
    const ds = (a: number, b: number) => Math.abs((a >> 16) - (b >> 16)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs((a & 255) - (b & 255));
    const c = OLD_COL.reduce((a, b) => (ds(b[0], hex) < ds(a[0], hex) ? b : a))[1];
    const cnt = new Map<number, number>();
    for (const p of d.parts) if (p.c && ['base', 'forma'].includes(PARTS[p.k].cat)) cnt.set(p.c, (cnt.get(p.c) ?? 0) + 1);
    const main = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (main) for (const p of d.parts) if (p.c === main) p.c = c;
  }
  // motor da mesma energia
  const want = { pedal: 'pedal', coal: 'lenha', gas: 'gasolina', elec: 'eletrico' }[String(o.en)];
  if (want) {
    const k = PARTS.findIndex((p) => p.id === want);
    for (const p of d.parts) if (PARTS[p.k].fn === 'engine' && PARTS[p.k].size.join() === PARTS[k].size.join()) p.k = k;
  }
  return d;
}
/** projeto vindo da rede ou da memória do aparelho (novo ou antigo); nunca confia */
export function validDesign(o: unknown): Design | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  const d = r.v === 1 ? fromOld(r) : fromWire(r);
  return d && d.parts.length ? d : null;
}

/* ------------------------------ física (host) ------------------------------ */
export interface Veh {
  id: number;
  d: Design;
  I: VInfo;
  m: Machine;
  rev: number;
  fuel: number;
  driver: string;
  riders: string[];
  thr: number;
  steer: number;
  /** toras na carga */
  logs: number;
  x: number;
  y: number;
  z: number;
  speed: number;
  noFuelT: number;
  owner: string;
  hitT: number;
  flipT: number;
  sawT: number;
  /** árvore que a máquina está empurrando e há quanto tempo (s) */
  pushI: number;
  pushT: number;
  /** guincho: ponto preso [x, y, z] */
  rope: [number, number, number] | null;
}
export interface Loose {
  id: number;
  x: number;
  z: number;
}
export type VEvents = (k: string, o: Record<string, unknown>) => void;

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();
const STEP = 1 / 60;

/** ponto do projeto (no corpo i) → mundo, a partir da lista da rede */
export function vPoint(b: ArrayLike<number>, i: number, p: readonly number[], out: THREE.Vector3): THREE.Vector3 {
  const k = i * 7;
  _q.set(b[k + 3], b[k + 4], b[k + 5], b[k + 6]);
  out.set(p[0], p[1], p[2]).applyQuaternion(_q);
  out.x += b[k];
  out.y += b[k + 1];
  out.z += b[k + 2];
  return out;
}
export function vYaw(b: ArrayLike<number>, i = 0): number {
  const k = i * 7;
  _f.set(0, 0, 1).applyQuaternion(_q.set(b[k + 3], b[k + 4], b[k + 5], b[k + 6]));
  return Math.atan2(_f.x, _f.z);
}
/** empurra um círculo para fora das caixas da máquina (vale no host e no convidado) */
export function vPush(v: VehView, d: Design, x: number, z: number, r: number, ground: number): [number, number] {
  const I = info(d);
  if (Math.hypot(x - v.x, z - v.z) > Math.max(-I.z0, I.z1) + I.half + r + 1) return [x, z];
  I.boxes.forEach((B, i) => {
    const k = i * 7;
    // braço alto: passa por baixo
    if (v.b[k + 1] + B.min[1] > ground + 1.7) return;
    const y = vYaw(v.b, i);
    const c = Math.cos(y);
    const s = Math.sin(y);
    const dx = x - v.b[k];
    const dz = z - v.b[k + 2];
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const a = [B.max[0] + r - lx, lx - B.min[0] + r, B.max[2] + r - lz, lz - B.min[2] + r];
    if (a.some((q) => q <= 0)) return;
    const n = a.indexOf(Math.min(...a));
    const nx = lx + (n === 0 ? a[0] : n === 1 ? -a[1] : 0);
    const nz = lz + (n === 2 ? a[2] : n === 3 ? -a[3] : 0);
    x = v.b[k] + nx * c + nz * s;
    z = v.b[k + 2] - nx * s + nz * c;
  });
  return [x, z];
}
/** distância (m) de um ponto até o contorno da máquina */
export function vGap(v: VehView, d: Design, x: number, z: number): number {
  const I = info(d);
  let best = 1e9;
  I.boxes.forEach((B, i) => {
    const k = i * 7;
    const y = vYaw(v.b, i);
    const dx = x - v.b[k];
    const dz = z - v.b[k + 2];
    const lx = dx * Math.cos(y) - dz * Math.sin(y);
    const lz = dx * Math.sin(y) + dz * Math.cos(y);
    best = Math.min(best, Math.hypot(Math.max(B.min[0] - lx, 0, lx - B.max[0]), Math.max(B.min[2] - lz, 0, lz - B.max[2])));
  });
  return best;
}

/** baú e troncos de sentar: [x, z, raio] (cada tronco são dois círculos) */
export const CAMP_SOLID: [number, number, number][] = [[CHEST_POS[0], CHEST_POS[1], 0.75]];
for (const q of seatSpots(SEATS, SEAT_R)) for (const k of [-0.42, 0.42]) CAMP_SOLID.push([q.x - Math.sin(q.a) * k, q.z + Math.cos(q.a) * k, 0.3]);
export class Vehicles {
  list: Veh[] = [];
  loose: Loose[] = [];
  ver = 0;
  private nextId = 1;
  private acc = 0;
  private T: DriveGround;
  private S: Solids;
  private cur: Veh | null = null;

  constructor(private sim: Sim) {
    const W = sim.w;
    this.T = {
      heightAt: (x, z) => W.height(x, z),
      normalAt: (x, z, o) => {
        const e = 0.35;
        return o.set(W.height(x - e, z) - W.height(x + e, z), 2 * e, W.height(x, z - e) - W.height(x, z + e)).normalize();
      },
      touch: (_v, _i, x, z, o: WheelHit) => {
        o.mu = W.grip(x, z);
        o.wet = 0;
        o.sink = 0;
      },
    };
    this.S = { near: (x, z, r, f) => this.near(x, z, r, f) };
  }

  /** tudo o que segura uma máquina: troncos, pedras, baús, construções e as outras máquinas */
  private near(x: number, z: number, r: number, f: (x: number, z: number, r: number, top: number, id: number) => void): void {
    const s = this.sim;
    const W = s.w;
    const put = (cx: number, cz: number, cr: number, h: number, id: number) => {
      if (Math.hypot(cx - x, cz - z) < r + cr) f(cx, cz, cr, W.height(cx, cz) + h, id);
    };
    W.around(x, z, r, (i) => {
      if (i >= 0) {
        if (!s.treeT[i]) put(W.trees[i].x, W.trees[i].z, treeR(W.trees[i]), 1.7, i);
      } else if (i > -100000) {
        const n = W.nodes[-1 - i];
        if (NODE_R[n.k] > 0 && !s.nodeT[-1 - i]) put(n.x, n.z, NODE_R[n.k] * 0.8, 0.9, i);
      } else {
        const c = W.chests[-100000 - i];
        put(c.x, c.z, 0.5, 0.8, i);
      }
    });
    if (Math.hypot(x, z) < CAMP_R + r) {
      put(0, 0, 1.15, 0.7, -200000);
      put(BENCH_POS[0], BENCH_POS[1], 0.85, 1, -200000);
      for (const q of CAMP_SOLID) put(q[0], q[1], q[2], 0.5, -200000);
    }
    for (const q of s.structs) {
      const d = ITEM[q.k]?.place;
      if (!d || q.by || ['torch', 'glowshroom', 'trap', 'bedroll'].includes(d.kind)) continue;
      if (Math.hypot(q.x - x, q.z - z) > r + 3) continue;
      if (d.kind === 'fence') for (const o of [-0.55, 0, 0.55]) put(q.x + Math.cos(q.r) * o, q.z + Math.sin(q.r) * o, 0.25, 1.1, -300000 - q.id);
      else put(q.x, q.z, (d.size ?? 0.5) * 0.6, 2, -300000 - q.id);
    }
    s.build.solids(x, z, r, (cx, cz, cr) => put(cx, cz, cr, 2.2, -400000));
    for (const v of this.list) {
      if (v === this.cur || Math.hypot(v.x - x, v.z - z) > r + 8) continue;
      v.m.bodies.forEach((b) => {
        const y = b.v.yaw();
        const w = Math.max(0.3, (b.max.x - b.min.x) / 2);
        const L = Math.max(0, (b.max.z - b.min.z) / 2 - w);
        const n = L > 0.3 ? Math.ceil(L / w) : 0;
        const mz = (b.max.z + b.min.z) / 2;
        for (let i = -n; i <= n; i++) {
          const o = mz + (n ? (i / n) * L : 0);
          if (Math.hypot(b.v.pos.x + Math.sin(y) * o - x, b.v.pos.z + Math.cos(y) * o - z) < r + w) f(b.v.pos.x + Math.sin(y) * o, b.v.pos.z + Math.cos(y) * o, w, b.v.pos.y + b.max.y, -500000 - v.id);
        }
      });
    }
  }
  /** lugar livre perto de (x,z) para uma máquina de raio r */
  freeSpot(x: number, z: number, r: number): [number, number] {
    for (let n = 0; n < 60; n++) {
      const a = n * 2.4;
      const d = Math.sqrt(n) * 1.3;
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      let ok = true;
      this.near(px, pz, r, () => (ok = false));
      if (ok) return [px, pz];
    }
    return [x, z];
  }

  /** rumo com mais caminho livre pela frente (de costas para a fogueira se empatar) */
  openYaw(x: number, z: number): number {
    let best = -1;
    let yaw = 0;
    for (let n = 0; n < 24; n++) {
      const a = Math.atan2(x, z) + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.262;
      let f = 2;
      for (let ok = true; f < 26 && ok; f += 2) this.near(x + Math.sin(a) * f, z + Math.cos(a) * f, 1.3, () => (ok = false));
      if (f > best + 1) {
        best = f;
        yaw = a;
      }
    }
    return yaw;
  }
  spawn(d: Design, x: number, z: number, yaw: number, owner: string): Veh {
    const I = info(d);
    const m = new Machine(d, I.spec);
    m.place(x, z, yaw, this.T);
    const v: Veh = { id: this.nextId++, d, I, m, rev: 0, fuel: I.spec.fuelCap * 0.5, driver: '', riders: [], thr: 0, steer: 0, logs: 0, x, y: 0, z, speed: 0, noFuelT: 0, owner, hitT: 0, flipT: 0, sawT: 0, pushI: -1, pushT: 0, rope: null };
    this.list.push(v);
    this.ver++;
    this.sync(v);
    return v;
  }
  remove(v: Veh): void {
    this.list = this.list.filter((q) => q !== v);
    this.ver++;
  }
  /** troca o projeto de uma máquina parada */
  rebuild(v: Veh, d: Design): void {
    const yaw = v.m.main.yaw();
    v.d = d;
    v.I = info(d);
    v.m = new Machine(d, v.I.spec);
    v.m.place(v.x, v.z, yaw, this.T);
    v.fuel = Math.min(v.fuel, v.I.spec.fuelCap);
    v.logs = Math.min(v.logs, v.I.spec.cap);
    v.rope = null;
    v.rev++;
    this.setLoad(v);
    this.ver++;
    this.sync(v);
  }
  get(id: number): Veh | undefined {
    return this.list.find((v) => v.id === id);
  }
  key(v: Veh): string {
    return 'm' + v.id + '.' + v.rev;
  }
  addLogs(v: Veh, n: number): number {
    const k = Math.max(0, Math.min(n, v.I.spec.cap - v.logs));
    if (!k) return 0;
    v.logs += k;
    this.setLoad(v);
    return k;
  }
  /** o peso das toras vai para o corpo que carrega cada caixa */
  private setLoad(v: Veh): void {
    const kg = v.m.bodies.map(() => 0);
    let left = v.logs;
    for (const c of v.I.spec.cargo) {
      const n = Math.min(left, c.cap);
      kg[c.body] += n * LOG_MASS;
      left -= n;
    }
    v.m.bodies.forEach((b, i) => b.v.setLoad(kg[i]));
  }

  /** comando da máquina (botão): liga/desliga */
  act(v: Veh, id: number, on: boolean, ev: VEvents): void {
    const a = v.I.spec.actions.find((q) => q.id === id);
    if (!a) return;
    if (on === v.m.on.has(id)) return;
    if (on) v.m.on.add(id);
    else v.m.on.delete(id);
    v.m.wake();
    v.rope = null;
    if (!on) return;
    const s = this.sim;
    if (a.fn === 'horn') {
      ev('horn', { x: v.x, z: v.z, v: v.id });
      for (const c of s.creatures) {
        const d = Math.hypot(c.x - v.x, c.z - v.z);
        if (d < 9) {
          c.lit = Math.max(c.lit, 0.5);
          c.vx += ((c.x - v.x) / (d || 1)) * 5;
          c.vz += ((c.z - v.z) / (d || 1)) * 5;
        }
      }
    } else if (a.fn === 'winch') {
      // prende na árvore em pé mais perto da frente
      const y = v.m.main.yaw();
      let best = 17;
      let to: [number, number, number] | null = null;
      s.w.around(v.x, v.z, 16, (i) => {
        if (i < 0 || s.treeT[i]) return;
        const q = s.w.trees[i];
        const dx = q.x - v.x;
        const dz = q.z - v.z;
        const l = Math.hypot(dx, dz);
        if (l < 3.5) return;
        const k = l * (1.6 - (dx * Math.sin(y) + dz * Math.cos(y)) / l);
        if (k < best) {
          best = k;
          to = [q.x, s.w.height(q.x, q.z) + 0.9, q.z];
        }
      });
      if (to) {
        v.rope = to;
        ev('winch', { x: (to as number[])[0], z: (to as number[])[2], v: v.id });
      } else {
        v.m.on.delete(id);
        ev('need', { p: v.driver, i: 'tree' });
      }
    } else if (a.fn === 'claw') this.claw(v, a.parts, ev);
  }
  /** garra: junta o que está solto em volta dela; tora vai para a carga, o resto para quem dirige */
  private claw(v: Veh, parts: number[], ev: VEvents): void {
    const s = this.sim;
    const p = s.player(v.driver);
    let n = 0;
    for (const i of parts) {
      const q = v.d.parts[i];
      if (PARTS[q.k].fn !== 'claw') continue;
      v.m.world(q.b, centre(q), _p);
      for (const l of s.loot) {
        if (l.d > 0 || l.fire || Math.hypot(l.x - _p.x, l.z - _p.z) > 3.4) continue;
        const k = l.k === 'wood' ? this.addLogs(v, l.n) : 0;
        l.n -= k;
        n += k;
        if (l.n > 0 && p) {
          n += l.n;
          s.give(p, l.k, l.n);
          l.n = 0;
        }
      }
      s.loot = s.loot.filter((l) => l.n > 0);
      for (const f of [...s.felled]) if (s.logGap(f, _p.x, _p.z) < 3) s.chopLog(f, 3, v.driver, true), n++;
    }
    if (n) {
      s.verLoot++;
      ev('vload', { p: v.driver, n, x: v.x, z: v.z });
    }
  }

  step(dt: number, ev: VEvents): void {
    this.acc = Math.min(this.acc + dt, STEP * 4);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      for (const v of this.list) this.one(v, STEP, ev);
    }
    for (const v of this.list) this.after(v, dt, ev);
  }
  private one(v: Veh, dt: number, ev: VEvents): void {
    const S = v.I.spec;
    const I = v.m.input;
    this.cur = v;
    const free = S.energy === 'none' || v.fuel > 0;
    if (!free && v.driver && Math.abs(v.thr) > 0.05 && v.noFuelT <= 0) {
      v.noFuelT = 6;
      ev('nofuel', { v: v.id, p: v.driver });
    }
    v.noFuelT -= dt;
    v.m.engine = free ? 1 : 0;
    I.steer = v.driver ? v.steer : 0;
    I.gas = v.driver ? Math.max(0, v.thr) : 0;
    I.brake = v.driver ? Math.max(0, -v.thr) : 0;
    I.hand = !v.driver && !v.rope;
    if (free && S.energy !== 'none' && v.driver && v.thr) v.fuel = Math.max(0, v.fuel - S.burn * Math.abs(v.thr) * (1 + (v.logs * LOG_MASS) / S.mass) * dt);
    if (v.rope) {
      this.pull(v, dt);
      if (!v.thr) I.gas = 0.06; // solta o freio automático de quem está parado
    }
    v.m.step(dt, this.T, !!v.driver || !!v.rope, this.S);
    if (v.m.hit > 3.5 && v.hitT <= 0) {
      v.hitT = 0.5;
      ev('vhit', { x: v.m.hitAt.x, z: v.m.hitAt.z, y: Math.min(1, v.m.hit / 12), v: v.id, n: v.m.hitId >= 0 ? v.m.hitId : undefined });
    }
    // presa no meio da mata: empurrar com força um tempinho derruba a árvore
    const hi = v.m.hitId;
    if (hi >= 0 && hi !== v.pushI && v.pushT < 0.4) {
      v.pushI = hi;
      v.pushT = 0;
    }
    if (hi >= 0 && hi === v.pushI && Math.abs(v.thr) > 0.3 && Math.abs(v.m.main.speed) < 1) {
      v.pushT += dt * 1.5;
      if (v.pushT > 1.7) {
        v.pushT = 0;
        this.sim.chopTree(hi, 99, v.x, v.z, v.driver);
      }
    } else v.pushT = Math.max(0, v.pushT - dt * 0.5);
    this.cur = null;
  }
  /** guincho: puxa a máquina pelo gancho até perto da árvore */
  private pull(v: Veh, dt: number): void {
    const r = v.rope!;
    const w = v.I.spec.actions.find((a) => a.fn === 'winch');
    const i = w?.parts.find((q) => PARTS[v.d.parts[q].k].fn === 'winch') ?? -1;
    if (!w || i < 0) return void (v.rope = null);
    const B = v.m.bodies[v.d.parts[i].b].v;
    v.m.world(v.d.parts[i].b, centre(v.d.parts[i]), _p);
    _v.set(r[0] - _p.x, r[1] - _p.y, r[2] - _p.z);
    const l = _v.length();
    if (l < 2.4) {
      v.rope = null;
      v.m.on.delete(w.id);
      return;
    }
    _v.multiplyScalar(1 / l);
    const sp = B.velAt(_p, _f).dot(_v);
    if (sp < 2.2) B.impulse(_p, _v.multiplyScalar(Math.min(v.m.mass * 9, 16000) * dt * Math.min(1, 2.2 - sp)));
    v.m.wake();
  }
  private after(v: Veh, dt: number, ev: VEvents): void {
    const s = this.sim;
    const M = v.m.main;
    v.hitT -= dt;
    // caiu do mundo, travou num número estranho ou capotou: volta para o chão, de pé
    const h = s.w.height(M.pos.x, M.pos.z);
    const lost = !Number.isFinite(M.pos.x + M.pos.y + M.pos.z) || M.pos.y < h - 2 || M.pos.y > h + 40;
    v.flipT = v.m.flipped() ? v.flipT + dt : 0;
    if (lost || v.flipT > (v.driver ? 1.6 : 4)) {
      const yaw = lost ? 0 : M.yaw();
      const [x, z] = this.freeSpot(v.x, v.z, 1.4);
      if (v.logs && !lost) {
        for (let i = 0; i < v.logs; i++) this.loose.push({ id: this.nextId++, x: v.x + Math.cos(i * 2.4) * (1.8 + (i % 3) * 0.5), z: v.z + Math.sin(i * 2.4) * (1.8 + (i % 3) * 0.5) });
        v.logs = 0;
        this.setLoad(v);
        ev('logfall', { x: v.x, z: v.z });
      }
      v.m.place(x, z, yaw, this.T);
      v.flipT = 0;
      ev('vflip', { x, z, v: v.id });
    }
    // beira do mundo
    const R = s.w.R - 2;
    const d = Math.hypot(M.pos.x, M.pos.z);
    if (d > R) v.m.shift((M.pos.x / d) * (R - d), 0, (M.pos.z / d) * (R - d));
    this.sync(v);
    this.saws(v, dt);
    if (v.logs && Math.hypot(v.x, v.z) < CAMP_R + 3) {
      const n = v.logs;
      v.logs = 0;
      this.setLoad(v);
      ev('unload', { v: v.id, n, x: v.x, z: v.z, p: v.driver });
    }
  }
  /** serra ligada: corta a árvore e o tronco em que encosta */
  private saws(v: Veh, dt: number): void {
    if (!v.m.on.size) return;
    v.sawT -= dt;
    if (v.sawT > 0) return;
    v.sawT = 0.22;
    const s = this.sim;
    v.d.parts.forEach((p, i) => {
      if (PARTS[p.k].fn !== 'saw' || !v.m.active(i)) return;
      v.m.world(p.b, centre(p), _p);
      const { x, z } = _p;
      s.w.around(x, z, 2.4, (q) => {
        if (q < 0 || s.treeT[q]) return;
        const e = s.w.trees[q];
        if (Math.hypot(e.x - x, e.z - z) < treeR(e) + 1.05) s.chopTree(q, 1.5, v.x, v.z, v.driver);
      });
      for (const f of [...s.felled]) if (f.age > 1 && s.logGap(f, x, z) < 1.5) s.chopLog(f, 1, v.driver, true);
    });
  }
  private sync(v: Veh): void {
    const p = v.m.main.pos;
    v.x = p.x;
    v.y = p.y;
    v.z = p.z;
    v.speed = v.m.main.speed;
  }
  /** origem e giro de cada corpo, para a rede e a vista */
  frame(v: Veh): number[] {
    const o: number[] = [];
    v.m.bodies.forEach((b, i) => {
      v.m.origin(i, _p);
      o.push(_p.x, _p.y, _p.z, b.v.q.x, b.v.q.y, b.v.q.z, b.v.q.w);
    });
    return o;
  }

  lights(): LightSrc[] {
    const out: LightSrc[] = [];
    for (const v of this.list) {
      const r = v.I.spec.light;
      if (!r || !(v.driver || v.fuel > 0 || v.I.spec.energy === 'none')) continue;
      const y = v.m.main.yaw();
      out.push({ x: v.x + Math.sin(y) * r * 0.6, z: v.z + Math.cos(y) * r * 0.6, r });
    }
    return out;
  }
  /** Sombrinhas atropeladas (desenho animado: viram brilhinhos) */
  bump(ev: VEvents): void {
    for (const v of this.list) {
      if (Math.abs(v.speed) < 3.5) continue;
      const len = Math.max(-v.I.z0, v.I.z1);
      for (const c of this.sim.creatures) {
        const d = Math.hypot(c.x - v.x, c.z - v.z);
        if (d >= len + CDEFS[c.k].size * 0.5) continue;
        c.hp -= c.k === CK.King ? 0.5 : 3;
        const k = 8 / (d || 1);
        c.vx += (c.x - v.x) * k;
        c.vz += (c.z - v.z) * k;
        c.lit = 0.4;
        if (v.hitT <= 0) {
          v.hitT = 0.4;
          ev('bonk', { x: c.x, z: c.z });
        }
      }
    }
  }

  /** jogador entra (motorista se livre, senão carona) */
  enter(p: Player, v: Veh): boolean {
    if (!v.driver) v.driver = p.id;
    else if (v.riders.length < v.I.spec.seats.length - 1) v.riders.push(p.id);
    else return false;
    p.seat = v.id;
    p.lightOn = false;
    v.m.wake();
    this.ver++;
    return true;
  }
  exit(p: Player): void {
    const v = this.get(p.seat);
    p.seat = -1;
    if (!v) return;
    if (v.driver === p.id) {
      v.driver = v.riders.shift() ?? '';
      v.thr = 0;
      v.steer = 0;
      // larga os comandos de segurar
      for (const a of v.I.spec.actions) if (a.hold) v.m.on.delete(a.id);
    } else v.riders = v.riders.filter((r) => r !== p.id);
    const y = v.m.main.yaw();
    // desce pelo lado que estiver livre
    const w = v.I.half + 0.7;
    for (const [a, b] of [[w, 0], [-w, 0], [0, v.I.z0 - 0.8], [0, v.I.z1 + 0.8]]) {
      const x = v.x + Math.cos(y) * a + Math.sin(y) * b;
      const z = v.z - Math.sin(y) * a + Math.cos(y) * b;
      const [cx, cz] = this.sim.collide(x, z, 0.4);
      [p.x, p.z] = [cx, cz];
      if (Math.hypot(cx - x, cz - z) < 0.3) break;
    }
    this.ver++;
  }
}
/* ------------------------------ projetos salvos ------------------------------ */
const VKEY = 'noites-vehicles';
export function loadDesigns(): Design[] {
  try {
    const a = JSON.parse(localStorage.getItem(VKEY) ?? '[]');
    return Array.isArray(a) ? (a.map(validDesign).filter(Boolean) as Design[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}
export function saveDesigns(a: Design[]): void {
  try {
    localStorage.setItem(VKEY, JSON.stringify(a.slice(0, 12).map(toWire)));
  } catch {
    /* */
  }
}
