/* ============================================================
 *  BICHOS — ossos e vida: esqueleto, pernas com cinemática inversa (o pé fica plantado no chão
 *  enquanto o corpo passa por cima), molas (rabo, orelha, cabeça) e a classe-base dos bichos.
 *  Quem usa: `const b = wolf(tier); cena.add(b.root); b.place(x, y, z, yaw, dt);` a cada quadro.
 *  A velocidade sai do próprio deslocamento: não precisa avisar "andando"/"parado".
 *    b.act = 'eat' | 'sleep' | 'sit' | …   ·   b.attack()   ·   b.hurt(x, z)   ·   b.act = 'dead'
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { bake } from './bake';
import type { BuildO, Sculpt, V3 } from './sculpt';
import { skinMat, type SkinMat, type SkinO } from './skin';

const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const angTo = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _k = new THREE.Vector3();
const _t = new THREE.Vector3();

/** ossos em repouso sem rotação; P/Q = posição e giro no espaço do osso 0 (o chão do bicho) */
export class Rig {
  readonly bones: THREE.Bone[] = [];
  readonly rest: THREE.Vector3[] = [];
  readonly par: number[] = [];
  readonly P: THREE.Vector3[] = [];
  readonly Q: THREE.Quaternion[] = [];
  private ix = new Map<string, number>();
  readonly skeleton: THREE.Skeleton;
  constructor(s: Sculpt) {
    s.bones.forEach((d, i) => {
      const b = new THREE.Bone();
      b.name = d.name;
      this.rest.push(new THREE.Vector3(...d.p));
      this.par.push(d.parent);
      this.P.push(new THREE.Vector3());
      this.Q.push(new THREE.Quaternion());
      this.ix.set(d.name, i);
      this.bones.push(b);
      if (d.parent >= 0) this.bones[d.parent].add(b);
    });
    this.reset();
    this.bones[0].updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
  }
  i(n: string): number {
    return this.ix.get(n)!;
  }
  b(n: string): THREE.Bone {
    return this.bones[this.ix.get(n)!];
  }
  has(n: string): boolean {
    return this.ix.has(n);
  }
  reset(): void {
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i];
      const p = this.par[i];
      b.position.copy(this.rest[i]);
      if (p >= 0) b.position.sub(this.rest[p]);
      b.quaternion.identity();
    }
  }
  rot(n: string, x: number, y = 0, z = 0): void {
    this.bones[this.ix.get(n)!].quaternion.setFromEuler(_e.set(x, y, z, 'YXZ'));
  }
  /** refaz P/Q a partir dos ossos */
  solve(): void {
    this.P[0].set(0, 0, 0);
    this.Q[0].identity();
    for (let i = 1; i < this.bones.length; i++) this.fk(i);
  }
  private fk(i: number): void {
    const p = this.par[i];
    this.P[i].copy(this.bones[i].position).applyQuaternion(this.Q[p]).add(this.P[p]);
    this.Q[i].copy(this.Q[p]).multiply(this.bones[i].quaternion);
  }
  /** põe o osso com este giro no espaço do bicho */
  setQ(i: number, q: THREE.Quaternion): void {
    this.bones[i].quaternion.copy(this.Q[this.par[i]]).invert().multiply(q);
    this.Q[i].copy(q);
  }
  /** aponta o osso `i` (que vai até a junta `c`) para `dir` */
  private aim(i: number, c: number, dir: THREE.Vector3, base: THREE.Quaternion): void {
    _a.subVectors(this.rest[c], this.rest[i]).normalize().applyQuaternion(base);
    _q.setFromUnitVectors(_a, dir).multiply(base);
    this.setQ(i, _q);
    this.P[c].copy(this.bones[c].position).applyQuaternion(this.Q[i]).add(this.P[i]);
  }
  /** duas juntas: `a`→`b`→`c` alcançam `target`; a dobra vai para o lado do repouso (ou `pole`) */
  ik(a: number, b: number, c: number, target: THREE.Vector3, pole?: THREE.Vector3): void {
    const base = _bq.copy(this.Q[this.par[a]]);
    this.fkP(a);
    const L1 = this.rest[a].distanceTo(this.rest[b]);
    const L2 = this.rest[b].distanceTo(this.rest[c]);
    _d.subVectors(target, this.P[a]);
    const D = Math.min(_d.length(), (L1 + L2) * 0.998);
    _d.normalize();
    if (pole) _k.copy(pole);
    else {
      _k.subVectors(this.rest[b], this.rest[a]);
      _b.subVectors(this.rest[c], this.rest[a]).normalize();
      _k.addScaledVector(_b, -_k.dot(_b)).applyQuaternion(base);
    }
    _k.addScaledVector(_d, -_k.dot(_d)).normalize();
    const c1 = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
    _t.copy(_d).multiplyScalar(c1).addScaledVector(_k, Math.sqrt(1 - c1 * c1));
    this.aim(a, b, _t, base);
    _t.copy(this.P[a]).addScaledVector(_d, D).sub(this.P[b]).normalize();
    this.aim(b, c, _t, base);
  }
  private fkP(i: number): void {
    const p = this.par[i];
    this.P[i].copy(this.bones[i].position).applyQuaternion(this.Q[p]).add(this.P[p]);
  }
}
const _bq = new THREE.Quaternion();

/** mola amortecida (rabo, orelha, susto) */
export class Spring {
  v = 0;
  constructor(
    public x = 0,
    private k = 60,
    private c = 9,
  ) {}
  to(t: number, dt: number): number {
    const h = Math.min(dt, 0.05) / 2;
    for (let i = 0; i < 2; i++) {
      this.v += ((t - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export interface Species {
  id: string;
  sculpt: () => Sculpt;
  /** célula por nível: completo, médio, longe */
  cells: [number, number, number];
  fine?: BuildO['fine'];
  skin: SkinO;
  /** camadas de pelo no Médio e no Alto */
  shells?: [number, number];
  /** troca de nível (m) e sumiço do pelo */
  dist?: [number, number];
  scale: number;
}
export const sculptInfo: Record<string, unknown> = {};
interface Kitted {
  geo: THREE.BufferGeometry[];
  fur: THREE.BufferGeometry | null;
  s: Sculpt;
  ready: boolean;
  wait: Promise<void>;
}
const CACHE = new Map<string, Kitted>();
/** tempo entre pedir e chegar (ms), para medir */
export const sculptMs: Record<string, number> = {};
function kit(sp: Species, tier: Tier): Kitted {
  const q = tier >= 2 ? 1 : 0;
  const key = sp.id + (q ? tier : 0);
  let c = CACHE.get(key);
  if (c) return c;
  const t0 = performance.now();
  const n = tier === 3 ? (sp.shells?.[1] ?? 0) : tier === 2 ? (sp.shells?.[0] ?? 0) : 0;
  const s = sp.sculpt();
  const k: Kitted = { geo: [], fur: null, s, ready: false, wait: Promise.resolve() };
  k.wait = bake(key, sp.id, s, { cells: sp.cells, fine: sp.fine, lv: tier === 3 ? [0, 1, 2] : [1, 2], fur: n && sp.skin.furLen ? n : 0 }).then((b) => {
    k.geo = b.geo;
    k.fur = b.fur;
    k.ready = true;
    sculptMs[key] = Math.round(performance.now() - t0);
    sculptInfo[key] = b.geo.map((g) => [g.userData.grid, g.userData.ms]);
  });
  CACHE.set(key, (c = k));
  return c;
}
/** já vai esculpindo (tela de carregar) */
export const warm = (sp: Species, tier: Tier): Promise<void> => kit(sp, tier).wait;

export type Act = 'live' | 'eat' | 'sleep' | 'sit' | 'climb' | 'hang' | 'stun' | 'dead' | 'wave' | 'guard' | 'alert';

export abstract class Creature {
  readonly root = new THREE.Group();
  readonly rig: Rig;
  readonly lod = new THREE.LOD();
  readonly skin: SkinMat;
  /** multiplica o tamanho do modelo (ver `resize`) */
  scale: number;
  /** o corpo chegou (a malha é esculpida fora do quadro) */
  readonly ready: Promise<void>;
  private gone = false;
  act: Act = 'live';
  /** m/s no chão, do próprio deslocamento */
  speed = 0;
  /** giro (rad/s) */
  turn = 0;
  /** passo (voltas) */
  cyc = 0;
  t = Math.random() * 50;
  /** 0..1 enquanto ataca / joga; −1 parado */
  atk = -1;
  atkLen = 0.55;
  hit = 0;
  /** para onde olha, no espaço do bicho (rad): lado, cima */
  look: [number, number] = [0, 0];
  protected hx = 0;
  protected hz = 0;
  protected blink = 0;
  private px = NaN;
  private pz = 0;
  private pyaw = 0;
  private lx = 0;
  private ly = 0;
  /** peso macio de cada atitude (0..1) */
  private wt = new Map<Act, number>();

  constructor(sp: Species, tier: Tier, look?: THREE.Color | string) {
    const k = kit(sp, tier);
    this.scale = sp.scale;
    this.rig = new Rig(k.s);
    this.skin = skinMat(sp.skin, tier >= 2 ? 1 : 0);
    if (look !== undefined) (this.skin.mat as THREE.MeshStandardMaterial).color.set(look);
    if (look !== undefined && this.skin.shell) (this.skin.shell as THREE.MeshStandardMaterial).color.set(look);
    this.root.add(this.rig.bones[0], this.lod);
    this.root.scale.setScalar(sp.scale);
    if (k.ready) this.dress(k, sp);
    this.ready = k.wait.then(() => {
      if (!this.lod.levels.length && !this.gone) this.dress(k, sp);
    });
  }
  /** clareia/escurece a pele para a luz do jogo (1 = como esculpido) */
  tint(k: number): this {
    (this.skin.mat as THREE.MeshStandardMaterial).color.setScalar(k);
    if (this.skin.shell) (this.skin.shell as THREE.MeshStandardMaterial).color.setScalar(k);
    return this;
  }
  /** tamanho próprio deste bicho (1 = o da espécie) */
  resize(k: number): this {
    this.scale *= k;
    this.root.scale.setScalar(this.scale);
    return this;
  }
  private dress(k: Kitted, sp: Species): void {
    const d = sp.dist ?? [9, 24];
    const I = new THREE.Matrix4();
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => {
      const o = new THREE.SkinnedMesh(g, m);
      o.bind(this.rig.skeleton, I);
      const bs = g.boundingSphere!.clone();
      bs.radius *= 1.6;
      o.boundingSphere = bs;
      o.castShadow = cast;
      o.receiveShadow = true;
      return o;
    };
    k.geo.forEach((g, i) => {
      const o = mesh(g, this.skin.mat, true);
      if (i === 0 && k.fur && this.skin.shell) o.add(mesh(k.fur, this.skin.shell, false));
      this.lod.addLevel(o, i === 0 ? 0 : k.geo.length === 2 ? d[1] * 0.7 : d[i - 1]);
    });
  }
  /** peso macio da atitude `a` */
  protected w(a: Act): number {
    return this.wt.get(a) ?? 0;
  }
  /** põe no lugar e anima; a velocidade sai do deslocamento */
  place(x: number, y: number, z: number, yaw: number, dt: number): void {
    if (dt > 0) {
      if (Number.isNaN(this.px) || Math.hypot(x - this.px, z - this.pz) > 3) {
        this.px = x;
        this.pz = z;
        this.pyaw = yaw;
      }
      const v = Math.hypot(x - this.px, z - this.pz) / dt / this.scale;
      this.speed += (Math.min(v, 14) - this.speed) * Math.min(1, dt * 9);
      this.turn += (angTo(this.pyaw, yaw) / dt - this.turn) * Math.min(1, dt * 7);
      this.px = x;
      this.pz = z;
      this.pyaw = yaw;
    }
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    this.update(dt);
  }
  update(dt: number): void {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    for (const a of ACTS) {
      const w = this.wt.get(a) ?? 0;
      const g = this.act === a ? 1 : 0;
      if (w !== g) this.wt.set(a, Math.abs(g - w) < 0.004 ? g : w + (g - w) * Math.min(1, dt * 6));
    }
    if (this.atk >= 0 && (this.atk += dt / this.atkLen) >= 1) this.atk = -1;
    if (this.hit > 0) this.hit = Math.max(0, this.hit - dt * 2.6);
    this.skin.hurt.value = smooth(0.45, 1, this.hit);
    this.lx += (this.look[0] - this.lx) * Math.min(1, dt * 7);
    this.ly += (this.look[1] - this.ly) * Math.min(1, dt * 7);
    // pisca de vez em quando; dormindo ou caído, fecha
    const bp = this.t % 3.7;
    const shut = this.act === 'sleep' || this.act === 'dead' ? 1 : bp < 0.16 ? Math.sin((bp / 0.16) * Math.PI) : 0;
    this.blink += (shut - this.blink) * Math.min(1, dt * 22);
    this.rig.reset();
    this.pose(dt, this.lx, this.ly);
  }
  attack(len = 0.55): void {
    if (this.atk < 0) {
      this.atk = 0;
      this.atkLen = len;
    }
  }
  /** levou uma pancada vinda de (x, z), em coordenadas do mundo */
  hurt(x?: number, z?: number): void {
    this.hit = 1;
    if (x === undefined || z === undefined) return;
    const a = Math.atan2(this.root.position.x - x, this.root.position.z - z) - this.root.rotation.y;
    this.hx = Math.sin(a);
    this.hz = Math.cos(a);
  }
  /** posição de um osso no mundo (para soltar o que jogou, pôr ícone…) */
  boneAt(n: string, out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, false);
    return out.copy(this.rig.P[this.rig.i(n)]).applyMatrix4(this.rig.bones[0].matrix).applyMatrix4(this.root.matrixWorld);
  }
  protected abstract pose(dt: number, lx: number, ly: number): void;
  dispose(): void {
    this.gone = true;
    this.root.removeFromParent();
    this.rig.skeleton.dispose();
    this.skin.dispose();
  }
}
const ACTS: Act[] = ['live', 'eat', 'sleep', 'sit', 'climb', 'hang', 'stun', 'dead', 'wave', 'guard', 'alert'];

/* ------------------------------ passo ------------------------------ */
export interface LegDef {
  /** ossos: de cima, do meio, canela, pata */
  b: [number, number, number, number];
  front: boolean;
  s: 1 | -1;
}
/** fase de cada pata por andadura: [TE, DE, TD, DD] (voltas) e fração do passo no chão */
export interface Gait {
  ph: [number, number, number, number];
  duty: number;
}
/** ponto da pata no ciclo: avanço −1..1 e altura 0..1; no chão anda para trás em linha reta */
export function step(c: number, duty: number, out: [number, number, number]): void {
  const f = c - Math.floor(c);
  if (f < duty) {
    out[0] = 1 - (2 * f) / duty;
    out[1] = 0;
    out[2] = 0;
  } else {
    const s = (f - duty) / (1 - duty);
    out[0] = -Math.cos(s * Math.PI);
    out[1] = Math.sin(s * Math.PI) * (1 - s * 0.25);
    out[2] = s;
  }
}
export { TAU };
export type { V3 };
