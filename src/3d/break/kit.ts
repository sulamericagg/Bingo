/* ============================================================
 *  QUEBRAR — estruturas com apoio de verdade (módulo comum: Desastres, Noites, Mundo, Garimpo).
 *
 *  Peça (Part)  = uma parede, laje, pilar, lance de escada, sofá… (modelo de mat.ts) com vida e colisão.
 *  Bloco (Block) = grupo rígido de peças (meio andar, lance de andaime, telhado) que se apoia em PILARES de
 *                  outros blocos. Pilar perdido → a carga passa para os vizinhos; se o peso sai de cima dos que
 *                  sobraram o bloco RANGE (aviso), INCLINA em volta da borda que ainda segura e CAI, levando tudo
 *                  o que está em cima. Sem nenhum apoio, desce reto e esmaga o andar de baixo (efeito panqueca).
 *  Rig           = bloco em movimento. A colisão do Bloop é resolvida no sistema do próprio bloco, então dá para
 *                  correr no piso inclinado, escorregar e pular fora. Serve também para carga de grua, cabine etc.
 *  Entulho       = pedaços com miolo à mostra + um relevo (grade de alturas) que cresce onde cai e se pode subir.
 *
 *  Desenho: um BatchedMesh para tudo que é opaco e outro para o vidro, com troca de nível de detalhe por distância.
 *  As decisões (o que quebra, para onde tomba) usam só o sorteio da partida em passo fixo de 0,1 s.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { rnd as rnd1 } from '../model/build';
import { KINDS, KitMats, type Kind, type Model } from './mat';
import { DEB_MODELS, type Deb } from './debris';
import { Holes } from './hole';

export interface KBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  oneWay?: boolean;
  ground?: boolean;
  /** parte dona (kit) */
  part?: number;
}
export interface KRamp {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** altura no começo e no fim do eixo */
  h0: number;
  h1: number;
  axis?: 'x' | 'z';
  part?: number;
  off?: boolean;
}
export interface KitHost {
  scene: THREE.Scene;
  tier: Tier;
  statics: KBox[];
  ramps: KRamp[];
  /** sorteio da partida */
  rng(): number;
  /** poeira: quanto (nº) e velocidade */
  puff(x: number, y: number, z: number, n: number, sp: number): void;
  sound(kind: 'crack' | 'break' | 'creak' | 'crash' | 'glass', x: number, y: number, z: number): void;
  /** superfície da água em (x,z); −99 = seco */
  waterAt(x: number, z: number): number;
  roofLost(i: number): void;
  /** altura do piso inteiro (0 na rua, a calçada em cima); sem isto o chão é 0 */
  ground?(x: number, z: number): number;
  /** tremor de queda grande perto de (x,z): força 0..1 */
  thump(x: number, z: number, k: number): void;
}

export type PK = 'col' | 'slab' | 'wall' | 'glass' | 'rail' | 'roof' | 'frame' | 'prop' | 'deco' | 'stair';
/** vida, volume útil para entulho e fragilidade a cada força */
const KIND: Record<PK, { hp: number; quake: number; wind: number; wave: number; blast: number }> = {
  col: { hp: 150, quake: 1, wind: 0, wave: 0.12, blast: 0.75 },
  slab: { hp: 190, quake: 0.45, wind: 0, wave: 0, blast: 0.8 },
  wall: { hp: 90, quake: 0.9, wind: 0.25, wave: 0.9, blast: 1 },
  glass: { hp: 16, quake: 1.6, wind: 1.3, wave: 3, blast: 1.6 },
  rail: { hp: 34, quake: 0.8, wind: 1, wave: 2, blast: 1.4 },
  roof: { hp: 80, quake: 0.7, wind: 0.8, wave: 0.2, blast: 1 },
  frame: { hp: 95, quake: 0.9, wind: 0.55, wave: 0.8, blast: 1.1 },
  prop: { hp: 40, quake: 0.12, wind: 0.5, wave: 2, blast: 1.4 },
  deco: { hp: 30, quake: 0.4, wind: 1, wave: 2, blast: 1.4 },
  stair: { hp: 200, quake: 0.35, wind: 0, wave: 0.1, blast: 0.7 },
};

export type LBox = [number, number, number, number, number, number];
export interface PutO {
  ry?: number;
  rx?: number;
  rz?: number;
  kind?: PK;
  hp?: number;
  /** 'auto' = caixa do modelo; lista = caixas locais; ausente em 'deco' = sem colisão */
  boxes?: 'auto' | 'none' | LBox[];
  oneWay?: boolean;
  deb?: Deb;
  /** versões estragadas (rombo, lataria amassada): entra a que tem o centro `c` (local) mais perto do golpe */
  hole?: { md: Model; boxes: LBox[]; c: [number, number, number] }[];
  /** nunca some (carro, tronco): sem vida só fica estragado */
  keep?: boolean;
  /** o que fica no lugar quando quebra (e a altura que ainda tapa) */
  rem?: Model;
  remBox?: LBox;
  ramp?: Omit<KRamp, 'part' | 'off'>[];
  /** grupo de abrigo (casa) a que pertence */
  shelter?: number;
}
/** desenho de uma peça: um lugar por tipo de malha, nível atual e se aparece */
interface Ent {
  md: Model;
  ids: [Kind, number][];
  lod: number;
  on: boolean;
  p: THREE.Vector3;
}
export interface Part {
  model: Model;
  rest: THREE.Matrix4;
  ent: Ent;
  remEnt: Ent | null;
  hole: { ent: Ent; boxes: LBox[]; c: [number, number, number] }[] | null;
  keep: boolean;
  /** carro que caiu de um andar e está solto por aí */
  loose?: boolean;
  /** caixas de colisão no espaço do modelo (para repor quando muda de lugar) */
  lb: LBox[];
  rem: Model | null;
  remBox: LBox | null;
  kind: PK;
  hp: number;
  max: number;
  block: number;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  boxes: KBox[];
  ramps: KRamp[];
  /** 0 de pé, 1 no bloco que está caindo, 2 voando, 3 quebrada */
  st: 0 | 1 | 2 | 3;
  deb: Deb;
  shelter: number;
  /** blocos que se apoiam nesta peça */
  holds: number[];
}
export interface Block {
  name: string;
  parts: number[];
  /** peças de outros blocos que seguram este (vazio = no chão) */
  on: number[];
  y: number;
  /** centro de massa em planta */
  mx: number;
  mz: number;
  w: number;
  /** resistência (multiplica o dano recebido) */
  weak: number;
  st: 'ok' | 'creak' | 'fall' | 'gone';
  /** segundos de rangido até ceder */
  t: number;
  /** começo do rangido (para HUD/robôs) */
  T: number;
  fail: { mode: 'tip' | 'drop'; px: number; pz: number; dx: number; dz: number } | null;
  /** vento/tremor balança (altura) */
  tall: number;
}
/** corpo rígido que o Bloop pode pisar */
export interface Rig {
  m: THREE.Matrix4;
  inv: THREE.Matrix4;
  prevInv: THREE.Matrix4;
  boxes: KBox[];
  ramps: KRamp[];
  /** esfera (repouso) para descarte rápido */
  c: THREE.Vector3;
  r: number;
  /** inclinação (rad) e direção da descida */
  tilt: number;
  dx: number;
  dz: number;
  /** velocidade para baixo no centro (esmagamento) */
  vy: number;
  on: boolean;
}
interface Fall extends Rig {
  blocks: number[];
  mode: 'tip' | 'drop';
  px: number;
  py: number;
  pz: number;
  ang: number;
  om: number;
  H: number;
  drop: number;
  vd: number;
  gap: number;
  sampleT: number;
}
interface Fly {
  /** quem estiver embaixo é esmagado */
  fatal?: boolean;
  part: number;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  v: THREE.Vector3;
  ax: THREE.Vector3;
  w: number;
  off: THREE.Vector3;
  r: number;
  t: number;
}
interface Chunk {
  ent: Ent;
  deb: Deb;
  on: boolean;
  live: boolean;
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  ax: THREE.Vector3;
  w: number;
  s: number;
  h: number;
  t: number;
  born: number;
}

const rnd = (i: number, s = 0) => rnd1(i + s * 31.7);
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();
const ONE = new THREE.Vector3(1, 1, 1);
const _at = new THREE.Vector3();
const TICK = 0.1;
const G = 22;
const POOL: Record<Deb, [number, number, number, number]> = {
  brick: [30, 54, 90, 130],
  concrete: [34, 60, 110, 160],
  wood: [14, 24, 44, 64],
  metal: [12, 20, 34, 50],
  glass: [10, 18, 34, 60],
  tile: [10, 18, 34, 50],
  none: [0, 0, 0, 0],
};
const DEBS = Object.keys(POOL) as Deb[];
const DUST: Record<Deb, number> = { brick: 1, concrete: 1, wood: 0.4, metal: 0.15, glass: 0, tile: 0.6, none: 0 };

/* ------------------------------ grade de caixas ------------------------------ */
const CELL = 3;
export class BoxGrid {
  private map = new Map<number, KBox[]>();
  private stamp = 0;
  private seen = new WeakMap<KBox, number>();
  private key(i: number, j: number): number {
    return (i + 64) * 128 + (j + 64);
  }
  add(b: KBox): void {
    if (b.x1 - b.x0 > 60) return this.big.push(b), undefined;
    for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++)
      for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
        const k = this.key(i, j);
        const a = this.map.get(k);
        if (a) a.push(b);
        else this.map.set(k, [b]);
      }
  }
  big: KBox[] = [];
  clear(): void {
    this.map.clear();
    this.big = [];
  }
  at(x: number, z: number): readonly KBox[] {
    return this.map.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? EMPTY;
  }
  /** caixas que podem tocar o quadrado de meia-largura r (sem repetir) */
  near(x: number, z: number, r: number, out: KBox[]): KBox[] {
    out.length = 0;
    const s = ++this.stamp;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
        for (const b of this.map.get(this.key(i, j)) ?? EMPTY) {
          if (b.y1 < -40 || this.seen.get(b) === s) continue;
          this.seen.set(b, s);
          out.push(b);
        }
    for (const b of this.big) out.push(b);
    return out;
  }
}
const EMPTY: KBox[] = [];

/* ------------------------------ relevo de entulho ------------------------------ */
const RC = 0.8;
export class Rubble {
  n: number;
  h: Float32Array;
  col: Float32Array;
  mesh: THREE.Mesh | null = null;
  dirty = false;
  private t = 0;
  any = false;
  /** lugar sem entulho (dentro de um buraco) */
  skip: (x: number, z: number) => boolean = () => false;
  constructor(readonly R: number) {
    this.n = Math.ceil((R * 2) / RC) + 1;
    this.h = new Float32Array(this.n * this.n);
    this.col = new Float32Array(this.n * this.n * 3).fill(0.5);
  }
  clear(): void {
    this.h.fill(0);
    this.any = false;
    this.dirty = true;
  }
  at(x: number, z: number): number {
    if (!this.any) return 0;
    const u = (x + this.R) / RC;
    const v = (z + this.R) / RC;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i >= this.n - 1 || j >= this.n - 1) return 0;
    const f = u - i;
    const g = v - j;
    const n = this.n;
    const H = this.h;
    return (H[j * n + i] * (1 - f) + H[j * n + i + 1] * f) * (1 - g) + (H[(j + 1) * n + i] * (1 - f) + H[(j + 1) * n + i + 1] * f) * g;
  }
  /** despeja volume (m³) e deixa a pilha escorrer até a rampa andável */
  add(x: number, z: number, vol: number, c: THREE.Color): void {
    const i = Math.round((x + this.R) / RC);
    const j = Math.round((z + this.R) / RC);
    const n = this.n;
    if (i < 3 || j < 3 || i > n - 4 || j > n - 4 || Math.hypot(x, z) > this.R - 1.5) return;
    this.any = this.dirty = true;
    const put = vol / (RC * RC * 9);
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        const k = (j + b) * n + i + a;
        this.h[k] += put * (0.6 + 0.8 * rnd(k));
        for (let q = 0; q < 3; q++) this.col[k * 3 + q] = this.col[k * 3 + q] * 0.7 + [c.r, c.g, c.b][q] * 0.3;
      }
    // escorre: diferença máxima entre vizinhos 0,34 m em 0,8 m
    const M = 0.34;
    for (let it = 0; it < 5; it++)
      for (let b = -4; b <= 4; b++)
        for (let a = -4; a <= 4; a++) {
          const y = j + b;
          const xx = i + a;
          if (xx < 1 || y < 1 || xx > n - 2 || y > n - 2) continue;
          const k = y * n + xx;
          for (const d of [1, -1, n, -n]) {
            const e = this.h[k] - this.h[k + d] - M;
            if (e > 0) {
              this.h[k] -= e * 0.3;
              this.h[k + d] += e * 0.3;
            }
          }
        }
  }
  /** refaz a malha (no máximo 6× por segundo) */
  update(dt: number, parent: THREE.Object3D, mat: THREE.Material): void {
    this.t -= dt;
    if (!this.dirty || this.t > 0) return;
    this.t = 0.16;
    this.dirty = false;
    const n = this.n;
    if (!this.mesh) {
      const g = new THREE.BufferGeometry();
      const p = new Float32Array(n * n * 3);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const k = j * n + i;
          p[k * 3] = i * RC - this.R + (rnd(k, 1) - 0.5) * 0.4;
          p[k * 3 + 2] = j * RC - this.R + (rnd(k, 2) - 0.5) * 0.4;
        }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3));
      const col = new Float32Array(n * n * 4);
      g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      const am = new Float32Array(n * n * 4);
      for (let k = 0; k < n * n; k++) am.set([1, 0, 0, 0.1], k * 4);
      g.setAttribute('aM', new THREE.BufferAttribute(am, 4));
      this.mesh = new THREE.Mesh(g, mat);
      this.mesh.frustumCulled = false;
      this.mesh.receiveShadow = true;
      parent.add(this.mesh);
    }
    const g = this.mesh.geometry;
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const N = g.getAttribute('normal') as THREE.BufferAttribute;
    const C = g.getAttribute('color') as THREE.BufferAttribute;
    const H = this.h;
    const ix: number[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const h = H[k];
        p.setY(k, h > 0.03 ? h + (rnd(k, 3) - 0.5) * Math.min(0.24, h * 0.5) : -0.12);
        const l = i ? H[k - 1] : 0;
        const r = i < n - 1 ? H[k + 1] : 0;
        const d = j ? H[k - n] : 0;
        const u = j < n - 1 ? H[k + n] : 0;
        _v.set(l - r, 2 * RC, d - u).normalize();
        N.setXYZ(k, _v.x, _v.y, _v.z);
        const s = 0.75 + 0.5 * rnd(k, 4);
        C.setXYZW(k, this.col[k * 3] * s, this.col[k * 3 + 1] * s, this.col[k * 3 + 2] * s, 0);
        if (i < n - 1 && j < n - 1 && Math.max(h, H[k + 1], H[k + n], H[k + n + 1]) > 0.03 && !this.skip((i + 0.5) * RC - this.R, (j + 0.5) * RC - this.R) && !this.skip(i * RC - this.R, j * RC - this.R)) ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
      }
    g.setIndex(ix);
    p.needsUpdate = N.needsUpdate = C.needsUpdate = true;
    this.mesh.visible = ix.length > 0;
  }
  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mesh?.removeFromParent();
    this.mesh = null;
  }
}

/* ------------------------------ kit ------------------------------ */
export class Kit {
  group = new THREE.Group();
  mats: KitMats;
  parts: Part[] = [];
  blocks: Block[] = [];
  /** casas/salas que abrigam: peças de parede e de telhado */
  shelters: { walls: number[]; roof: number[]; lost: boolean }[] = [];
  /** blocos caindo + plataformas móveis do mapa */
  rigs: Rig[] = [];
  falls: Fall[] = [];
  grid = new BoxGrid();
  rubble: Rubble;
  broken = 0;
  /** nº de quedas grandes na rodada (robôs/QA) */
  collapses = 0;
  time = 0;
  /** ritmo do aviso (rodada fácil range por mais tempo) */
  tele = 1;
  private flies: Fly[] = [];
  private chunks: Chunk[] = [];
  private head = {} as Record<Deb, number>;
  private byDeb = {} as Record<Deb, Chunk[]>;
  private bm: Partial<Record<Kind, THREE.BatchedMesh>> = {};
  private ents: Ent[] = [];
  private lodI = 0;
  /** câmera (troca de nível de detalhe) */
  eye = new THREE.Vector3();
  private geoId = new Map<THREE.BufferGeometry, number>();
  private acc = { q: 0, w: 0, v: 0, f: 0, s: 0 };
  private born = 0;
  private rubMat: THREE.Material;
  /** crateras e fendas do chão */
  holes: Holes;
  private holeT = 0;
  /** carros que escorregam para dentro do buraco */
  private slides: { i: number; a: THREE.Matrix4; b: THREE.Matrix4; t: number }[] = [];

  constructor(readonly host: KitHost, R: number) {
    this.mats = new KitMats(host.tier);
    this.rubble = new Rubble(R);
    this.rubMat = this.mats.m.solid;
    host.scene.add(this.group);
    this.holes = new Holes(this.mats, host.tier <= 1 ? 1 : 0, (x, z) => host.ground?.(x, z) ?? 0);
    this.group.add(this.holes.group);
    this.rubble.skip = (x, z) => this.holes.at(x, z) !== null;
  }

  clear(): void {
    for (const k of KINDS) {
      const b = this.bm[k];
      if (!b) continue;
      this.group.remove(b);
      b.dispose();
      this.bm[k] = undefined;
    }
    this.geoId.clear();
    this.parts = [];
    this.blocks = [];
    this.shelters = [];
    this.rigs = [];
    this.falls = [];
    this.flies = [];
    this.movers = [];
    this.chunks = [];
    this.grid.clear();
    this.holes.clear();
    this.slides = [];
    this.rubble.clear();
    this.rubble.dispose();
    this.broken = 0;
    this.collapses = 0;
    this.time = 0;
    this.ents = [];
  }

  /* ---------------- montagem ---------------- */

  /** novo bloco; `on` = peças que o seguram (nenhuma = chão) */
  block(name: string, on: number[] = [], weak = 1): number {
    this.blocks.push({ name, parts: [], on: [...on], y: 1e9, mx: 0, mz: 0, w: 0, weak, st: 'ok', t: 0, T: 0, fail: null, tall: 0 });
    return this.blocks.length - 1;
  }
  shelter(): number {
    this.shelters.push({ walls: [], roof: [], lost: false });
    return this.shelters.length - 1;
  }
  private ent(md: Model, on: boolean, p: THREE.Vector3): Ent {
    const e: Ent = { md, ids: [], lod: -1, on, p: p.clone() };
    this.ents.push(e);
    return e;
  }
  /** meia-volta em torno de (x,z) para tudo o que for posto a seguir (casa de frente para o outro lado) */
  turn: { x: number; z: number } | null = null;
  put(block: number, md: Model, x: number, y: number, z: number, o: PutO = {}): number {
    if (this.turn) {
      const [a, b] = [this.turn.x * 2, this.turn.z * 2];
      x = a - x;
      z = b - z;
      o = { ...o, ry: (o.ry ?? 0) + Math.PI, ramp: o.ramp?.map((q) => ({ ...q, x0: a - q.x1, x1: a - q.x0, z0: b - q.z1, z1: b - q.z0, h0: q.h1, h1: q.h0 })) };
    }
    const kind = o.kind ?? 'deco';
    const rest = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), ONE);
    const bb = md.box.clone().applyMatrix4(rest);
    const c = bb.getCenter(new THREE.Vector3());
    const h = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const hp = (o.hp ?? 1) * KIND[kind].hp;
    const id = this.parts.length;
    const p: Part = {
      model: md,
      rest,
      ent: this.ent(md, true, c),
      remEnt: o.rem ? this.ent(o.rem, false, c) : null,
      hole: o.hole ? o.hole.map((h) => ({ ent: this.ent(h.md, false, c), boxes: h.boxes, c: h.c })) : null,
      keep: !!o.keep,
      lb: [],
      rem: o.rem ?? null,
      remBox: o.remBox ?? null,
      kind,
      hp,
      max: hp,
      block,
      cx: c.x,
      cy: c.y,
      cz: c.z,
      hx: h.x,
      hy: h.y,
      hz: h.z,
      boxes: [],
      ramps: [],
      st: 0,
      deb: o.deb ?? (kind === 'glass' ? 'glass' : kind === 'wall' ? 'brick' : kind === 'rail' || kind === 'frame' ? 'metal' : kind === 'prop' || kind === 'deco' ? 'wood' : kind === 'roof' ? 'tile' : 'concrete'),
      shelter: o.shelter ?? -1,
      holds: [],
    };
    this.parts.push(p);
    const how = o.boxes ?? (kind === 'deco' ? 'none' : 'auto');
    const list: LBox[] = how === 'none' ? [] : how === 'auto' ? [[md.box.min.x, md.box.min.y, md.box.min.z, md.box.max.x, md.box.max.y, md.box.max.z]] : how;
    p.lb = list;
    for (const b of list) this.addBox(p, id, b, !!o.oneWay);
    for (const q of o.ramp ?? []) {
      const r: KRamp = { ...q, part: id };
      p.ramps.push(r);
      this.host.ramps.push(r);
    }
    const B = this.blocks[block];
    B.parts.push(id);
    const w = Math.max(0.02, h.x * h.y * h.z);
    B.mx = (B.mx * B.w + c.x * w) / (B.w + w);
    B.mz = (B.mz * B.w + c.z * w) / (B.w + w);
    B.w += w;
    B.y = Math.min(B.y, bb.min.y);
    if (p.shelter >= 0) {
      const s = this.shelters[p.shelter];
      if (kind === 'wall' || kind === 'col') s.walls.push(id);
      else if (kind === 'roof' || kind === 'slab') s.roof.push(id);
    }
    return id;
  }
  private solto = -1;
  private addBox(p: Part, id: number, b: LBox, oneWay: boolean): void {
    const bb = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])).applyMatrix4(p.rest);
    const k: KBox = { x0: bb.min.x, y0: bb.min.y, z0: bb.min.z, x1: bb.max.x, y1: bb.max.y, z1: bb.max.z, oneWay, part: id };
    p.boxes.push(k);
    this.host.statics.push(k);
    this.grid.add(k);
  }

  /** cria as malhas (depois de montar tudo) */
  finish(): void {
    if (this.parts.some((p) => p.keep)) this.solto = this.block('soltos', [], 1);
    // apoios: quem segura quem, e o quanto há em cima
    for (let i = 0; i < this.blocks.length; i++) for (const s of this.blocks[i].on) this.parts[s].holds.push(i);
    // (com memória: sem ela a conta dobra a cada andar e a cidade levava segundos para montar)
    const alto = new Map<number, number>();
    const above = (i: number): number => {
      let v = alto.get(i);
      if (v !== undefined) return v;
      v = 0;
      for (const p of this.blocks[i].parts) for (const h of this.parts[p].holds) if (h !== i) v = Math.max(v, 1 + above(h));
      alto.set(i, v);
      return v;
    };
    for (let i = 0; i < this.blocks.length; i++) this.blocks[i].tall = above(i);
    // peças de entulho
    const T = this.host.tier;
    for (const d of DEBS) {
      this.byDeb[d] = [];
      this.head[d] = 0;
      const ms = DEB_MODELS[d]();
      for (let i = 0; i < POOL[d][T] && ms.length; i++) {
        const md = ms[i % ms.length];
        const c: Chunk = { ent: this.ent(md, false, _v.set(0, 0, 0)), deb: d, on: false, live: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), ax: new THREE.Vector3(0, 1, 0), w: 0, s: 1, h: Math.min(md.box.max.x - md.box.min.x, md.box.max.y - md.box.min.y, md.box.max.z - md.box.min.z) / 2, t: 0, born: 0 };
        this.chunks.push(c);
        this.byDeb[d].push(c);
      }
    }
    const lods = T >= 2 ? [0, 1, 2] : [1, 2];
    for (const k of KINDS) {
      const geos = new Set<THREE.BufferGeometry>();
      let n = 0;
      let nv = 0;
      let ni = 0;
      for (const e of this.ents) {
        if (lods.some((l) => e.md.lod[l][k])) n++;
        for (const l of lods) {
          const g = e.md.lod[l][k];
          if (!g || geos.has(g)) continue;
          geos.add(g);
          nv += g.getAttribute('position').count;
          ni += g.index!.count;
        }
      }
      if (!n) continue;
      const b = new THREE.BatchedMesh(n, nv, ni, this.mats.m[k]);
      b.frustumCulled = false;
      b.perObjectFrustumCulled = true;
      b.sortObjects = k === 'glass';
      b.castShadow = T >= 2 && k === 'solid';
      b.receiveShadow = T >= 1 && k === 'solid';
      if (k === 'glass') b.renderOrder = 3;
      for (const g of geos) this.geoId.set(g, b.addGeometry(g));
      this.bm[k] = b;
      this.group.add(b);
      for (const e of this.ents) {
        const g = lods.map((l) => e.md.lod[l][k]).find((q) => q);
        if (!g) continue;
        const id = b.addInstance(this.geoId.get(g)!);
        b.setColorAt(id, _c.set('#ffffff'));
        e.ids.push([k, id]);
      }
    }
    for (const p of this.parts) this.setM(p.ent, p.rest);
    for (const e of this.ents) this.pick(e);
  }

  /** nível de detalhe pela distância até a câmera */
  private pick(e: Ent): void {
    const d = e.p.distanceTo(this.eye);
    const T = this.host.tier;
    const l = T >= 2 ? (d < (T >= 3 ? 17 : 11) ? 0 : d < 38 ? 1 : 2) : d < (T >= 1 ? 30 : 22) ? 1 : 2;
    if (l === e.lod) return;
    e.lod = l;
    for (const [k, i] of e.ids) {
      const g = e.md.lod[l][k];
      if (g) this.bm[k]!.setGeometryIdAt(i, this.geoId.get(g)!);
      this.bm[k]!.setVisibleAt(i, e.on && !!g);
    }
  }
  private setM(e: Ent, m: THREE.Matrix4): void {
    e.p.setFromMatrixPosition(m);
    for (const [k, i] of e.ids) this.bm[k]!.setMatrixAt(i, m);
  }
  private show(e: Ent, v: boolean): void {
    e.on = v;
    for (const [k, i] of e.ids) this.bm[k]!.setVisibleAt(i, v && (e.lod < 0 || !!e.md.lod[e.lod][k]));
  }
  private shade(e: Ent, k: number): void {
    for (const [b, i] of e.ids) this.bm[b]!.setColorAt(i, _c.setScalar(k));
  }

  /* ---------------- consultas ---------------- */

  /** o chão deste bloco ainda está de pé? (−1 = terreno) */
  blockOk(b: number): boolean {
    return b < 0 || this.blocks[b].st === 'ok';
  }
  /** a peça ainda serve de piso/apoio */
  partOk(p: number): boolean {
    return this.parts[p].st === 0;
  }
  wallsLeft(i: number): number {
    const s = this.shelters[i];
    return s && s.walls.length ? s.walls.filter((p) => this.parts[p].st === 0).length / s.walls.length : 0;
  }
  roofLeft(i: number): number {
    const s = this.shelters[i];
    return s && s.roof.length ? s.roof.filter((p) => this.parts[p].st === 0).length / s.roof.length : 0;
  }
  get activeBodies(): number {
    return this.flies.length + this.falls.length;
  }
  /** carro (ou peça solta pelo tremor) caindo em cima de quem está em (x,y,z) */
  crushes(x: number, y: number, z: number, h: number): boolean {
    for (const f of this.flies) {
      const P = this.parts[f.part];
      if ((P.keep || f.fatal) && f.v.y < -3 && Math.hypot(f.p.x - x, f.p.z - z) < (P.keep ? 1.5 : 1) && f.p.y - P.hy < y + h && f.p.y + P.hy > y) return true;
    }
    return false;
  }
  /** pedaço pesado e rápido em cima de (x,y,z) */
  hitsAt(x: number, y: number, z: number, h: number): boolean {
    for (const f of this.flies) {
      if (f.v.lengthSq() < 45 || f.r < 0.35) continue;
      const P = this.parts[f.part];
      if (P.kind === 'glass' || P.kind === 'rail' || P.kind === 'deco') continue;
      const r = Math.min(1.3, f.r * 0.6) + 0.25;
      if (Math.abs(f.p.x - x) < r && Math.abs(f.p.z - z) < r && f.p.y - r < y + h && f.p.y + r > y) return true;
    }
    return false;
  }
  /** onde vai cair o pedaço que ameaça quem está em (x,y,z), ou null */
  menace(x: number, y: number, z: number, r: number): { x: number; z: number } | null {
    for (const f of this.flies) {
      if (!(f.fatal || this.parts[f.part].keep) || f.p.y < y) continue;
      const t = Math.min(1.6, (f.v.y + Math.sqrt(Math.max(0, f.v.y * f.v.y + 2 * G * (f.p.y - y)))) / G);
      const [cx, cz] = [f.p.x + f.v.x * t, f.p.z + f.v.z * t];
      if (Math.hypot(cx - x, cz - z) < r) return { x: cx, z: cz };
    }
    return null;
  }
  /** bloco em que se está pisando ou debaixo do qual se está, e que range agora */
  creakAt(x: number, y: number, z: number): Block | null {
    for (const B of this.blocks) {
      if (B.st !== 'creak') continue;
      for (const i of B.parts) {
        const p = this.parts[i];
        if (p.kind !== 'slab' && p.kind !== 'roof' && p.kind !== 'frame') continue;
        if (Math.abs(p.cx - x) < p.hx + 1.2 && Math.abs(p.cz - z) < p.hz + 1.2 && p.cy > y - 1.5) return B;
      }
    }
    return null;
  }

  /* ---------------- dano ---------------- */

  hit(i: number, dmg: number, vx: number, vy: number, vz: number, at?: THREE.Vector3): void {
    const p = this.parts[i];
    if (!p || p.st !== 0 || !(dmg > 0)) return;
    p.hp -= dmg * this.blocks[p.block].weak;
    if (p.keep && p.hp < 1) p.hp = 1;
    if (p.hp <= 0) this.breakPart(i, vx, vy, vz);
    else {
      // trincas crescem com o dano; golpe forte abre um rombo no ponto do impacto
      if (p.hole?.length && p.hp < p.max * 0.62 && dmg > p.max * 0.1) this.pierce(p, i, vx, vy, vz, at);
      this.shade(p.ent, p.keep ? 1 : 1 - 0.9 * (1 - p.hp / p.max));
    }
  }
  /** abre o rombo: some o miolo, sobra a borda de tijolo e ferro, e os pedaços voam para o lado do golpe */
  private pierce(p: Part, id: number, vx: number, vy: number, vz: number, at?: THREE.Vector3): void {
    _v.set(0, 0, 0);
    if (at) _v.copy(at).applyMatrix4(_m.copy(p.rest).invert());
    const best = p.hole!.reduce((a, h) => (_v2.fromArray(h.c).distanceToSquared(_v) < _v2.fromArray(a.c).distanceToSquared(_v) ? h : a));
    this.show(p.ent, false);
    this.show(best.ent, true);
    this.setM(best.ent, p.rest);
    p.ent = best.ent;
    p.hole = null;
    this.dropCol(p);
    p.boxes = [];
    p.lb = best.boxes;
    for (const b of best.boxes) this.addBox(p, id, b, false);
    this.shatter(p, p.rest, vx, vy, vz, 0.8, 0.35);
    this.host.sound(p.keep ? 'crash' : 'break', p.cx, p.cy, p.cz);
  }
  private dropCol(p: Part): void {
    for (const b of p.boxes) {
      b.y0 = -60;
      b.y1 = -59;
    }
  }
  /** a peça sai do lugar: some a colisão, aparece o resto quebrado, voam pedaços */
  private breakPart(i: number, vx: number, vy: number, vz: number): void {
    const p = this.parts[i];
    this.release(p);
    p.st = 3;
    this.show(p.ent, false);
    if (p.rem) {
      this.show(p.remEnt!, true);
      this.setM(p.remEnt!, p.rest);
      if (p.remBox) this.addBox(p, i, p.remBox, false);
    }
    this.shatter(p, p.rest, vx, vy, vz, 1);
    this.host.sound(p.kind === 'glass' ? 'glass' : p.kind === 'col' || p.kind === 'wall' || p.kind === 'slab' ? 'break' : 'crack', p.cx, p.cy, p.cz);
    for (const b of p.holds) this.check(b);
    // vidro, guarda-corpo e móvel presos à peça vizinha caem com ela
    if (p.kind === 'slab')
      for (const j of this.blocks[p.block].parts) {
        const o = this.parts[j];
        if (o.st !== 0 || o === p || o.kind === 'slab' || o.kind === 'col' || o.kind === 'stair' || o.cy < p.cy) continue;
        if (Math.abs(o.cx - p.cx) < p.hx && Math.abs(o.cz - p.cz) < p.hz) this.fly(j, _m2.copy(o.rest), new THREE.Vector3(0, -0.5, 0), 0.6);
      }
  }
  private release(p: Part): void {
    this.dropCol(p);
    // o que estava pousado em cima volta a cair
    for (const c of this.chunks) if (c.on && !c.live && Math.abs(c.p.x - p.cx) < p.hx + 0.6 && Math.abs(c.p.z - p.cz) < p.hz + 0.6 && c.p.y > p.cy - p.hy - 0.3) c.live = true;
    for (const r of p.ramps) r.off = true;
    this.broken++;
    if (p.shelter >= 0) this.checkShelter(p.shelter);
  }
  private checkShelter(i: number): void {
    const s = this.shelters[i];
    if (s.lost || !s.roof.length || this.roofLeft(i) >= 0.55) return;
    s.lost = true;
    this.host.roofLost(i);
  }

  /** quem perdeu apoio cede? */
  private check(bi: number): void {
    const B = this.blocks[bi];
    if (B.st !== 'ok' || !B.on.length) return;
    const S = B.on.map((i) => this.parts[i]).filter((p) => p.st === 0);
    const left = S.length / B.on.length;
    if (!S.length) {
      this.creak(bi, 0.35, { mode: 'drop', px: B.mx, pz: B.mz, dx: 1, dz: 0 });
      return;
    }
    // o centro de massa saiu de cima dos apoios que sobraram? tomba pela borda mais próxima dele
    const h = hull(S.map((p) => [p.cx, p.cz] as [number, number]));
    const e = edgeOut(h, B.mx, B.mz);
    if (e.d > -0.15) this.creak(bi, 2.6, { mode: 'tip', px: e.px, pz: e.pz, dx: e.dx, dz: e.dz });
    else if (left < 0.5) {
      // sobrecarga: os que sobraram vão cedendo
      for (const p of S) p.hp = Math.min(p.hp, p.max * 0.35);
      this.host.sound('creak', B.mx, B.y, B.mz);
    }
  }
  /** range por T segundos e então cede */
  creak(bi: number, T: number, fail: NonNullable<Block['fail']>): void {
    const B = this.blocks[bi];
    if (B.st !== 'ok') return;
    B.st = 'creak';
    B.T = B.t = T * this.tele;
    B.fail = fail;
    this.host.sound('creak', B.mx, B.y, B.mz);
    this.host.puff(B.mx, B.y, B.mz, 6, 2);
  }
  /** tudo o que está em cima de `bi` (com a maior parte do apoio nele) */
  private stack(bi: number): number[] {
    const out = [bi];
    const set = new Set(out);
    for (let k = 0; k < out.length; k++)
      for (const pi of this.blocks[out[k]].parts)
        for (const h of this.parts[pi].holds) {
          const B = this.blocks[h];
          if (set.has(h) || B.st === 'fall' || B.st === 'gone') continue;
          const al = B.on.filter((i) => this.parts[i].st === 0);
          if (al.filter((i) => set.has(this.parts[i].block)).length < al.length * 0.5) continue;
          set.add(h);
          out.push(h);
        }
    return out;
  }
  private startFall(bi: number): void {
    const F = this.blocks[bi].fail!;
    const ids = this.stack(bi).sort((a, b) => this.blocks[a].y - this.blocks[b].y);
    const bb = new THREE.Box3();
    const boxes: KBox[] = [];
    const ramps: KRamp[] = [];
    for (const b of ids) {
      const B = this.blocks[b];
      B.st = 'fall';
      for (const i of B.parts) {
        const p = this.parts[i];
        if (p.st !== 0) continue;
        p.st = 1;
        for (const x of p.boxes) {
          boxes.push({ ...x });
          x.y0 = -60;
          x.y1 = -59;
        }
        for (const r of p.ramps) {
          ramps.push({ ...r });
          r.off = true;
        }
        bb.expandByPoint(_v.set(p.cx - p.hx, p.cy - p.hy, p.cz - p.hz)).expandByPoint(_v.set(p.cx + p.hx, p.cy + p.hy, p.cz + p.hz));
        if (p.shelter >= 0) this.checkShelter(p.shelter);
      }
    }
    // vizinhos que também se apoiavam no que está caindo
    for (const b of ids) for (const i of this.blocks[b].parts) for (const h of this.parts[i].holds) if (!ids.includes(h)) this.check(h);
    if (bb.isEmpty()) {
      for (const b of ids) this.blocks[b].st = 'gone';
      return;
    }
    const y = this.blocks[bi].y;
    const f: Fall = {
      m: new THREE.Matrix4(),
      inv: new THREE.Matrix4(),
      prevInv: new THREE.Matrix4(),
      boxes,
      ramps,
      c: bb.getCenter(new THREE.Vector3()),
      r: bb.getSize(new THREE.Vector3()).length() / 2 + 1,
      tilt: 0,
      dx: F.dx,
      dz: F.dz,
      vy: 0,
      on: true,
      blocks: ids,
      mode: F.mode,
      px: F.px,
      py: y,
      pz: F.pz,
      ang: 0.014,
      om: 0.02,
      H: Math.max(3.5, bb.max.y - y),
      drop: 0,
      vd: 0,
      gap: this.gapBelow(bi),
      sampleT: 0,
    };
    this.rigs.push(f);
    this.falls.push(f);
    this.collapses++;
    this.host.sound('creak', f.c.x, f.c.y, f.c.z);
  }
  /** quanto o bloco desce até bater no que há embaixo */
  private gapBelow(bi: number): number {
    const B = this.blocks[bi];
    let top = this.rubble.at(B.mx, B.mz);
    for (const i of B.on) {
      const o = this.blocks[this.parts[i].block];
      if (o.st === 'ok' || o.st === 'creak') top = Math.max(top, o.y + 0.3);
    }
    return Math.max(0.6, B.y - top - 0.5);
  }

  blast(x: number, y: number, z: number, r: number, power: number): void {
    const R2 = r * 2.2;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (p.st !== 0) continue;
      const dx = Math.max(0, Math.abs(p.cx - x) - p.hx);
      const dy = Math.max(0, Math.abs(p.cy - y) - p.hy);
      const dz = Math.max(0, Math.abs(p.cz - z) - p.hz);
      const d = Math.hypot(dx, dy * 0.8, dz);
      if (d > R2) continue;
      const light = power < 40;
      if (light && KIND[p.kind].hp > 60) continue;
      const f = 1 - d / R2;
      const l = Math.hypot(p.cx - x, p.cz - z) || 1;
      const sp = 3 + power * f * 0.05;
      this.hit(i, power * f * KIND[p.kind].blast, ((p.cx - x) / l) * sp, 2 + sp * 0.5, ((p.cz - z) / l) * sp, _at.set(x, y, z));
    }
  }
  /** o tremor solta uma peça alta de um prédio perto de (x,z), que cai de verdade em cima do ponto. false = não há nada por perto */
  shed(x: number, z: number): boolean {
    const c: number[] = [];
    this.parts.forEach((p, i) => {
      if (p.st === 0 && p.cy - p.hy > 2.2 && !p.keep && (p.kind === 'rail' || p.kind === 'wall' || p.kind === 'roof' || p.kind === 'glass') && Math.hypot(Math.max(0, Math.abs(p.cx - x) - p.hx), Math.max(0, Math.abs(p.cz - z) - p.hz)) < 5) c.push(i);
    });
    if (!c.length) return false;
    const i = c[Math.floor(this.host.rng() * c.length)];
    const p = this.parts[i];
    const t = Math.sqrt((2 * Math.max(1, p.cy - 0.6)) / G) + 0.12;
    this.host.sound('crack', p.cx, p.cy, p.cz);
    this.host.puff(p.cx, p.cy, p.cz, 6, 2);
    this.fly(i, _m2.copy(p.rest), new THREE.Vector3((x - p.cx) / t, 1.2, (z - p.cz) / t), 0.6);
    this.flies[this.flies.length - 1].fatal = true;
    return true;
  }
  /** acha a primeira estrutura no caminho reto de `o` a `o + d`: fração 0..1 (1 = livre) e a peça */
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, list?: readonly KBox[]): { t: number; part: number } {
    let best = 1;
    let part = -1;
    const o = [ox, oy, oz];
    const d = [dx, dy, dz];
    for (const b of list ?? this.grid.near(ox + dx / 2, oz + dz / 2, Math.hypot(dx, dz) / 2 + 0.2, this.nc)) {
      if (b.ground || b.y1 <= 0.15) continue;
      let t0 = 0;
      let t1 = best;
      const lo = [b.x0, b.y0, b.z0];
      const hi = [b.x1, b.y1, b.z1];
      for (let a = 0; a < 3 && t0 <= t1; a++) {
        if (Math.abs(d[a]) < 1e-6) {
          if (o[a] < lo[a] || o[a] > hi[a]) t0 = 2;
          continue;
        }
        const ta = (lo[a] - o[a]) / d[a];
        const tb = (hi[a] - o[a]) / d[a];
        t0 = Math.max(t0, Math.min(ta, tb));
        t1 = Math.min(t1, Math.max(ta, tb));
      }
      // origem dentro de um muro invisível da borda: não conta
      if (t0 <= 0 && b.part === undefined) continue;
      if (t0 <= t1 && t0 < best) {
        best = t0;
        part = b.part ?? -1;
      }
    }
    return { t: best, part };
  }
  private nc: KBox[] = [];
  /** tremor: k = força (0..~1,5). Andares altos sofrem mais; pilares fracos cedem primeiro */
  quake(dt: number, k: number): void {
    this.acc.q += dt;
    while (this.acc.q >= TICK) {
      this.acc.q -= TICK;
      if (k <= 0.05) continue;
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        if (p.st !== 0) continue;
        if (this.host.rng() > 0.22) continue;
        const B = this.blocks[p.block];
        const hi = p.kind === 'col' ? 1 + 0.1 * B.tall : 1;
        const d = k * KIND[p.kind].quake * hi * -Math.log(this.host.rng() + 1e-4) * 2.6;
        this.hit(i, d, (this.host.rng() - 0.5) * 2, 0.4, (this.host.rng() - 0.5) * 2);
      }
    }
  }
  wind(dt: number, dx: number, dz: number, s: number): void {
    this.acc.w += dt;
    while (this.acc.w >= TICK) {
      this.acc.w -= TICK;
      if (s <= 0.02) continue;
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        const kw = KIND[p.kind].wind;
        if (p.st !== 0 || !kw || this.host.rng() > 0.3) continue;
        // quanto mais alto, mais vento
        const hk = 0.5 + Math.min(1.8, p.cy / 9);
        this.hit(i, 7 * kw * hk * s * (0.4 + this.host.rng()) * TICK * 10 * 0.33, dx * (6 + 7 * s), 2 + 3 * s, dz * (6 + 7 * s));
      }
    }
  }
  vortex(dt: number, x: number, z: number, r: number, k: number): void {
    this.acc.v += dt;
    const R = r + 4;
    while (this.acc.v >= TICK) {
      this.acc.v -= TICK;
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        if (p.st !== 0) continue;
        const dx = Math.max(0, Math.abs(p.cx - x) - p.hx);
        const dz = Math.max(0, Math.abs(p.cz - z) - p.hz);
        const d = Math.hypot(dx, dz);
        if (d > R) continue;
        const f = Math.max(0.15, 1 - d / R);
        const kf = p.kind === 'col' ? 0.35 : p.kind === 'slab' || p.kind === 'stair' ? 0.25 : p.kind === 'roof' ? 0.9 : p.kind === 'frame' ? 1 : p.kind === 'wall' ? 0.6 : 2;
        const l = Math.hypot(p.cx - x, p.cz - z) || 1;
        this.hit(i, 55 * k * f * kf * TICK * (0.4 + 1.2 * this.host.rng()), (-(p.cz - z) / l) * 9, 8 + 6 * f, ((p.cx - x) / l) * 9);
      }
    }
    for (const f of this.flies) {
      const ex = x - f.p.x;
      const ez = z - f.p.z;
      const d = Math.hypot(ex, ez) || 1;
      if (d > 12) continue;
      const q = (1 - d / 12) * 30 * dt;
      f.v.x += ((ex - ez) / d) * q;
      f.v.z += ((ez + ex) / d) * q;
      if (f.p.y < 14) f.v.y += q * 1.5;
    }
  }
  /** frente de onda: empurra o que está baixo, no vão da frente */
  /** `col`: quanto a água também cava os pilares (sobe com a dificuldade: casa pode ceder na 2ª onda) */
  wave(dt: number, front: number, dir: number, level: number, power: number, col = 1): void {
    this.acc.f += dt;
    while (this.acc.f >= TICK) {
      this.acc.f -= TICK;
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        if (p.st !== 0 || p.cy - p.hy > level - 0.2) continue;
        const u = (front - p.cx) * dir + p.hx;
        if (u < -0.4 || u > 3 + p.hx * 2) continue;
        // a parte de trás do que está molhado sofre menos
        const kf = KIND[p.kind].wave * (p.kind === 'col' ? col : 1) * Math.min(1.3, 0.4 + (level - (p.cy - p.hy)) / 3);
        this.hit(i, power * kf * TICK * (0.5 + this.host.rng()), dir * 7, 1.5, (this.host.rng() - 0.5) * 2);
      }
    }
  }
  /** fluido parado que corrói (lava, gosma): o que está embaixo do nível amolece */
  soak(dt: number, level: number, k: number, onde?: (x: number, z: number) => boolean, fogo?: (x: number, y: number, z: number) => void): void {
    this.acc.s += dt;
    while (this.acc.s >= TICK) {
      this.acc.s -= TICK;
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        if (p.st !== 0 || p.cy - p.hy >= level - 0.1 || (onde && !onde(p.cx, p.cz))) continue;
        const pau = p.deb === 'wood' || p.model.key.includes('"board"');
        // lava: madeira pega fogo e cede depressa
        if (fogo && pau && this.host.rng() < 0.05) fogo(p.cx, p.cy - p.hy, p.cz);
        this.hit(i, k * (pau ? (fogo ? 7 : 3) : 1) * TICK * 2 * this.host.rng(), 0, 0.5, 0);
      }
    }
  }
  private seal = new Map<string, number[]>();
  /** a construção em volta de (x0..x1, z0..z1) ainda segura a água? (paredes e vidros do térreo de pé) */
  sealed(x0: number, z0: number, x1: number, z1: number): boolean {
    const k = `${x0},${z0},${x1},${z1}`;
    let l = this.seal.get(k);
    if (!l) {
      l = [];
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        if ((p.kind !== 'wall' && p.kind !== 'glass') || p.cy > 3.2 || p.cx < x0 - 0.5 || p.cx > x1 + 0.5 || p.cz < z0 - 0.5 || p.cz > z1 + 0.5) continue;
        if (Math.min(Math.abs(p.cx - x0), Math.abs(p.cx - x1), Math.abs(p.cz - z0), Math.abs(p.cz - z1)) < 0.5) l.push(i);
      }
      this.seal.set(k, l);
    }
    if (l.length < 4) return false;
    let n = 0;
    for (const i of l) if (this.parts[i].st === 0 && !(this.parts[i].hole === null && this.parts[i].kind === 'wall')) n++;
    return n / l.length > 0.8;
  }
  /** o chão sumiu embaixo (sumidouro): derruba os pilares que estavam ali */
  sink(x: number, z: number, r: number): void {
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (p.st === 0 && p.cy - p.hy < 0.3 && Math.hypot(p.cx - x, p.cz - z) < r + Math.min(p.hx, p.hz)) this.hit(i, 1e4, 0, -2, 0);
    }
  }
  /** telhado do abrigo i arrancado inteiro */
  blowRoof(i: number, dx: number, dz: number): void {
    const s = this.shelters[i];
    if (!s) return;
    s.lost = true;
    for (const j of s.roof) {
      const p = this.parts[j];
      if (p.st !== 0) continue;
      if (p.kind === 'slab') {
        this.hit(j, 1e4, dx * 6, 5, dz * 6);
        continue;
      }
      this.fly(j, _m2.copy(p.rest), new THREE.Vector3(dx * (4 + this.host.rng() * 5), 7 + this.host.rng() * 5, dz * (4 + this.host.rng() * 5)), 3);
    }
  }
  /** fura o chão: cratera redonda; o que estava em cima cai dentro */
  dig(x: number, z: number, r: number, depth = 1.15): void {
    this.holes.crater(x, z, r, depth);
    this.undercut();
  }
  /** fenda que corre pelo chão */
  split(x: number, z: number, ang: number, len: number, w: number, depth = 1.3, lava = false): void {
    this.holes.crack(x, z, ang, len, w, depth, 0.6, lava);
    this.undercut();
  }
  /** nada fica no ar em cima de um buraco: poste e banco tombam, carro escorrega para dentro, pedaço solto cai */
  private undercut(): void {
    for (const c of this.chunks) if (c.on && !c.live && this.holes.at(c.p.x, c.p.z) !== null) c.live = true;
    this.rubble.dirty = true;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (p.st !== 0 || p.cy - p.hy > 0.35 || this.blocks[p.block].on.length) continue;
      if (p.keep) {
        this.slide(i);
        continue;
      }
      if (p.hx * p.hz > 9) continue;
      let n = 0;
      for (const [a, b] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) if (this.holes.at(p.cx + a * p.hx, p.cz + b * p.hz) !== null) n++;
      if (n < 2) continue;
      if (p.kind === 'col' || p.kind === 'wall' || p.kind === 'slab') this.hit(i, 1e4, 0, -2, 0);
      else this.fly(i, _m2.copy(p.rest), new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.4, (Math.random() - 0.5) * 1.2), 0.5);
    }
  }
  /** apoia o carro nas quatro rodas sobre o terreno furado */
  private slide(i: number): void {
    const p = this.parts[i];
    const at = (x: number, z: number) => this.holes.at(x, z) ?? this.host.ground?.(x, z) ?? 0;
    const e = p.rest.elements;
    const [rx, rz] = [e[0], e[2]];
    const [fx, fz] = [e[8], e[10]];
    const [x, z] = [e[12], e[14]];
    const w = [at(x + rx * 0.7 + fx * 1.2, z + rz * 0.7 + fz * 1.2), at(x - rx * 0.7 + fx * 1.2, z - rz * 0.7 + fz * 1.2), at(x + rx * 0.7 - fx * 1.2, z + rz * 0.7 - fz * 1.2), at(x - rx * 0.7 - fx * 1.2, z - rz * 0.7 - fz * 1.2)];
    if (Math.min(...w) > -0.12) return;
    const f = (w[0] + w[1]) / 2;
    const b = (w[2] + w[3]) / 2;
    const r = (w[0] + w[2]) / 2;
    const l = (w[1] + w[3]) / 2;
    const m = new THREE.Matrix4().makeTranslation(x, Math.max((f + b) / 2, Math.min(f, b) + 0.1), z).multiply(_m.makeBasis(new THREE.Vector3(rx, 0, rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(fx, 0, fz))).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.atan2(f - b, 2.4) * 0.9, 0, Math.atan2(r - l, 1.4) * 0.9)));
    const o = this.slides.find((q) => q.i === i);
    if (o) {
      o.a.copy(p.rest);
      o.b.copy(m);
      o.t = 0;
    } else this.slides.push({ i, a: p.rest.clone(), b: m, t: 0 });
  }
  private stepSlides(dt: number): void {
    for (let k = this.slides.length - 1; k >= 0; k--) {
      const s = this.slides[k];
      const p = this.parts[s.i];
      if (p.st !== 0) {
        this.slides.splice(k, 1);
        continue;
      }
      s.t = Math.min(1, s.t + dt * 2.6);
      const e = s.t * s.t;
      for (let q = 0; q < 16; q++) p.rest.elements[q] = s.a.elements[q] + (s.b.elements[q] - s.a.elements[q]) * e;
      this.setM(p.ent, p.rest);
      if (s.t < 1) continue;
      this.slides.splice(k, 1);
      const y = s.b.elements[13] - s.a.elements[13];
      for (const b of p.boxes) {
        b.y0 += y;
        b.y1 += y;
      }
      p.cy += y;
      this.host.puff(p.cx, 0.2, p.cz, 8, 2);
      this.host.sound('crash', p.cx, 0, p.cz);
    }
  }
  debugBlast(x: number, z: number): void {
    this.blast(x, 1.5, z, 3, 260);
  }

  /* ---------------- voo e pedaços ---------------- */

  /** a peça inteira se solta e voa; arrebenta ao bater */
  private fly(i: number, m: THREE.Matrix4, v: THREE.Vector3, spin: number): void {
    const p = this.parts[i];
    if (p.st === 0) {
      this.release(p);
      for (const b of p.holds) this.check(b);
    }
    p.st = 2;
    m.decompose(_v, _q, _s);
    const c = p.model.box.getCenter(new THREE.Vector3());
    const f: Fly = { part: i, off: c.clone(), p: c.clone().applyMatrix4(m), q: _q.clone(), v: v.clone(), ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: p.keep ? 0.25 : spin * (0.4 + Math.random()), r: Math.hypot(p.hx, p.hy, p.hz), t: 0 };
    this.flies.push(f);
  }
  private shatter(p: Part, m: THREE.Matrix4, vx: number, vy: number, vz: number, k: number, part = 1): void {
    const d = p.deb;
    const bx = p.model.box;
    const sx = bx.max.x - bx.min.x;
    const sy = bx.max.y - bx.min.y;
    const sz = bx.max.z - bx.min.z;
    const vol = Math.min(sx * sy * sz, 3.2) * (p.kind === 'prop' || p.kind === 'deco' || p.kind === 'stair' || p.kind === 'frame' ? 0.12 : 1) * part;
    if (d !== 'none') {
      const n = Math.max(1, Math.min(this.host.tier <= 0 ? 4 : 9, Math.round((1.5 + (sx * sy + sy * sz + sx * sz) * 0.35) * (0.4 + 0.6 * part))));
      for (let j = 0; j < n; j++) {
        _v.set(bx.min.x + sx * Math.random(), bx.min.y + sy * Math.random(), bx.min.z + sz * Math.random()).applyMatrix4(m);
        this.chunk(d, _v, vx * 0.6 + (Math.random() - 0.5) * 4, vy * 0.5 + Math.random() * 3.4, vz * 0.6 + (Math.random() - 0.5) * 4, k * (0.7 + Math.random() * 0.75));
      }
      const x = m.elements[12];
      const z = m.elements[14];
      if (DUST[d] > 0) this.host.puff(x, m.elements[13] + sy * 0.4, z, Math.round((2 + vol * 4) * DUST[d]), 2.5);
      _v.set((bx.min.x + bx.max.x) / 2, 0, (bx.min.z + bx.max.z) / 2).applyMatrix4(m);
      if (vol > 0.05 && this.holes.at(_v.x, _v.z) === null) this.rubble.add(_v.x + vx * 0.15, _v.z + vz * 0.15, vol * 0.85, _c.set(d === 'brick' ? '#b98a72' : d === 'wood' ? '#a08a6c' : d === 'tile' ? '#b27a5c' : '#b4aea2'));
    }
  }
  private chunk(d: Deb, at: THREE.Vector3, vx: number, vy: number, vz: number, s: number): void {
    const a = this.byDeb[d];
    if (!a.length) return;
    const c = a[this.head[d]++ % a.length];
    c.on = c.live = true;
    c.p.copy(at);
    c.v.set(vx, vy, vz);
    c.q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    c.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    c.w = (Math.random() - 0.5) * 14;
    c.s = s;
    c.t = 0;
    c.born = ++this.born;
    this.show(c.ent, true);
  }
  /** piso para pedaços: terreno, entulho e lajes de pé */
  private floorAt(x: number, z: number, y: number, skip = -2): number {
    const dig = this.holes.at(x, z);
    let best = dig ?? (Math.hypot(x, z) < this.rubble.R ? this.rubble.at(x, z) * 0.85 : -2.5);
    for (const b of this.grid.at(x, z)) if (!(dig !== null && b.ground) && b.part !== skip && b.y1 <= y + 0.35 && b.y1 > best && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) best = b.y1;
    return best;
  }

  /** peças que se movem juntas por ordem do mapa (elevador de carga): `step` escreve a matriz */
  addMover(parts: number[], step: (m: THREE.Matrix4, time: number, dt: number) => void, alive: () => boolean): void {
    const bb = new THREE.Box3();
    const boxes: KBox[] = [];
    for (const i of parts) {
      const p = this.parts[i];
      p.st = 1;
      for (const x of p.boxes) {
        boxes.push({ ...x });
        x.y0 = -60;
        x.y1 = -59;
      }
      bb.expandByPoint(_v.set(p.cx - p.hx, p.cy - p.hy, p.cz - p.hz)).expandByPoint(_v.set(p.cx + p.hx, p.cy + p.hy, p.cz + p.hz));
    }
    const r: Rig = { m: new THREE.Matrix4(), inv: new THREE.Matrix4(), prevInv: new THREE.Matrix4(), boxes, ramps: [], c: bb.getCenter(new THREE.Vector3()), r: bb.getSize(new THREE.Vector3()).length() / 2 + 1, tilt: 0, dx: 1, dz: 0, vy: 0, on: true };
    this.rigs.push(r);
    this.movers.push({ r, parts, step, alive });
  }
  private movers: { r: Rig; parts: number[]; step: (m: THREE.Matrix4, time: number, dt: number) => void; alive: () => boolean }[] = [];
  private stepMovers(dt: number): void {
    for (let k = this.movers.length - 1; k >= 0; k--) {
      const M = this.movers[k];
      if (!M.alive()) {
        for (const i of M.parts) if (this.parts[i].st === 1) this.fly(i, _m2.multiplyMatrices(M.r.m, this.parts[i].rest), new THREE.Vector3(0, -1, 0), 0.6);
        M.r.on = false;
        this.rigs.splice(this.rigs.indexOf(M.r), 1);
        this.movers.splice(k, 1);
        continue;
      }
      M.r.prevInv.copy(M.r.inv);
      M.step(M.r.m, this.time, dt);
      M.r.inv.copy(M.r.m).invert();
      for (const i of M.parts) this.setM(this.parts[i].ent, _m.multiplyMatrices(M.r.m, this.parts[i].rest));
    }
  }

  /* ---------------- quadro ---------------- */

  update(dt: number): void {
    this.time += dt;
    for (let i = 0; i < this.blocks.length; i++) {
      const B = this.blocks[i];
      if (B.st !== 'creak') continue;
      B.t -= dt;
      const k = 1 - B.t / B.T;
      // treme cada vez mais e solta pó das bordas
      const a = 0.006 + 0.02 * k;
      const s = Math.sin(this.time * 31 + i) * a;
      _m.makeRotationAxis(_v.set(-B.fail!.dz, 0, B.fail!.dx).normalize(), -k * 0.012 + s * 0.12);
      _m2.makeTranslation(B.fail!.px + s, B.y, B.fail!.pz + s * 0.6).multiply(_m).multiply(_m.makeTranslation(-B.fail!.px, -B.y, -B.fail!.pz));
      for (const pi of B.parts) {
        const p = this.parts[pi];
        if (p.st === 0) this.setM(p.ent, _m.multiplyMatrices(_m2, p.rest));
      }
      if (Math.random() < dt * (3 + 9 * k)) {
        const p = this.parts[B.parts[Math.floor(Math.random() * B.parts.length)]];
        this.host.puff(p.cx, p.cy - p.hy, p.cz, 2, 1);
      }
      if (Math.floor((B.t + dt) / 0.8) !== Math.floor(B.t / 0.8)) this.host.sound(k > 0.5 ? 'crack' : 'creak', B.mx, B.y, B.mz);
      if (B.t <= 0) this.startFall(i);
    }
    this.stepMovers(dt);
    const rev = this.holes.rev;
    this.holes.update(dt);
    if (this.holes.rev !== rev && (this.holeT += dt) > 0.2) {
      this.holeT = 0;
      this.undercut();
    }
    this.stepSlides(dt);
    for (let i = this.falls.length - 1; i >= 0; i--) this.stepFall(this.falls[i], dt);
    this.stepFlies(dt);
    this.stepChunks(dt);
    this.sweep(dt);
    this.rubble.update(dt, this.group, this.rubMat);
    const n = Math.min(this.ents.length, Math.max(60, Math.ceil(this.ents.length / 10)));
    for (let k = 0; k < n; k++) this.pick(this.ents[(this.lodI = (this.lodI + 1) % this.ents.length)]);
  }

  private stepFall(f: Fall, dt: number): void {
    f.prevInv.copy(f.inv);
    if (f.mode === 'tip') {
      f.om += ((1.5 * 9.8) / f.H) * Math.sin(f.ang) * dt;
      f.ang += f.om * dt;
      f.tilt = f.ang;
      // o centro desce: velocidade para baixo do lado que tomba
      f.vy = -f.om * Math.sin(f.ang) * f.H * 0.5;
      _q.setFromAxisAngle(_v.set(f.dz, 0, -f.dx).normalize(), f.ang);
      f.m.makeTranslation(f.px, f.py, f.pz).multiply(_m.makeRotationFromQuaternion(_q)).multiply(_m.makeTranslation(-f.px, -f.py, -f.pz));
    } else {
      f.vd += G * dt;
      f.drop += f.vd * dt;
      f.vy = -f.vd;
      f.m.makeTranslation(0, -f.drop, 0);
    }
    f.inv.copy(f.m).invert();
    for (const b of f.blocks)
      for (const pi of this.blocks[b].parts) {
        const p = this.parts[pi];
        if (p.st !== 1) continue;
        // o que é leve se solta pelo caminho
        if (f.tilt > 0.16 && (p.kind === 'glass' || p.kind === 'prop' || p.kind === 'rail') && Math.random() < dt * 2.2) {
          this.dropBoxes(f, pi);
          this.fly(pi, _m2.multiplyMatrices(f.m, p.rest), this.velAt(f, p), 2);
          continue;
        }
        this.setM(p.ent, _m.multiplyMatrices(f.m, p.rest));
      }
    if (Math.random() < dt * 14) {
      const B = this.blocks[f.blocks[0]];
      const p = this.parts[B.parts[Math.floor(Math.random() * B.parts.length)]];
      _v.set(p.cx, p.cy, p.cz).applyMatrix4(f.m);
      this.host.puff(_v.x, _v.y, _v.z, 4, 3);
    }
    if (f.mode === 'drop') {
      if (f.drop >= f.gap) {
        const bi = f.blocks.shift()!;
        const B = this.blocks[bi];
        this.host.thump(B.mx, B.mz, Math.min(1, 0.35 + f.blocks.length * 0.12));
        this.host.sound('crash', B.mx, B.y, B.mz);
        // esmaga quem está embaixo
        for (const s of new Set(B.on.map((i) => this.parts[i].block))) {
          const U = this.blocks[s];
          if (U.st !== 'ok' && U.st !== 'creak') continue;
          for (const pi of [...U.parts]) if (Math.abs(this.parts[pi].cx - B.mx) < 7 && Math.abs(this.parts[pi].cz - B.mz) < 7) this.hit(pi, 90 + 40 * f.blocks.length, 0, -1, 0);
        }
        this.burst(f, bi);
        if (!f.blocks.length) return this.endFall(f);
        f.gap += Math.max(0.8, this.blocks[f.blocks[0]].y - B.y);
        f.vd *= 0.55;
      }
      return;
    }
    // tombando: bate em construção vizinha ou no chão
    f.sampleT -= dt;
    let stop = f.ang > 1.05;
    if (f.sampleT <= 0 && f.ang > 0.12) {
      f.sampleT = 0.08;
      for (const b of f.blocks) {
        const P = this.blocks[b].parts;
        for (let k = 0; k < P.length; k += 3) {
          const p = this.parts[P[k]];
          if (p.st !== 1) continue;
          _v.set(p.cx, p.cy, p.cz).applyMatrix4(f.m);
          if (_v.y < 0.6) stop = true;
          for (const q of this.grid.at(_v.x, _v.z)) {
            if (q.part === undefined || q.y1 < _v.y || q.y0 > _v.y || _v.x < q.x0 || _v.x > q.x1 || _v.z < q.z0 || _v.z > q.z1) continue;
            const o = this.parts[q.part];
            if (o.st !== 0 || o.block === this.blocks[f.blocks[0]].on.map((i) => this.parts[i].block)[0]) continue;
            this.hit(q.part, 220, f.dx * 5, 0, f.dz * 5);
            if (o.kind === 'col' || o.kind === 'slab') stop = f.ang > 0.3;
          }
        }
      }
    }
    if (stop) {
      this.host.thump(f.c.x + f.dx * f.H * 0.6, f.c.z + f.dz * f.H * 0.6, 1);
      this.host.sound('crash', f.c.x, 1, f.c.z);
      for (const b of [...f.blocks]) this.burst(f, b);
      this.endFall(f);
    }
  }
  private velAt(f: Fall, p: Part): THREE.Vector3 {
    if (f.mode === 'drop') return new THREE.Vector3((Math.random() - 0.5) * 2, -f.vd * 0.5, (Math.random() - 0.5) * 2);
    _v.set(p.cx, p.cy, p.cz).applyMatrix4(f.m).sub(_v2.set(f.px, f.py, f.pz));
    return new THREE.Vector3(f.dz, 0, -f.dx).normalize().multiplyScalar(f.om).cross(_v).add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6));
  }
  private dropBoxes(f: Fall, part: number): void {
    f.boxes = f.boxes.filter((b) => b.part !== part);
    f.ramps = f.ramps.filter((b) => b.part !== part);
  }
  /** o bloco se desmancha: cada peça segue com a velocidade que tinha */
  private burst(f: Fall, b: number): void {
    const B = this.blocks[b];
    B.st = 'gone';
    for (const pi of B.parts) {
      const p = this.parts[pi];
      if (p.st !== 1) continue;
      _m2.multiplyMatrices(f.m, p.rest);
      this.fly(pi, _m2, this.velAt(f, p), f.mode === 'tip' ? 1.6 : 0.8);
    }
    const s = new Set(B.parts);
    f.boxes = f.boxes.filter((x) => !s.has(x.part!));
    f.ramps = f.ramps.filter((x) => !s.has(x.part!));
  }
  private endFall(f: Fall): void {
    f.on = false;
    this.falls.splice(this.falls.indexOf(f), 1);
    this.rigs.splice(this.rigs.indexOf(f), 1);
  }

  private stepFlies(dt: number): void {
    const max = [40, 70, 130, 200][this.host.tier];
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];
      const p = this.parts[f.part];
      f.t += dt;
      f.v.y -= G * dt;
      f.p.addScaledVector(f.v, dt);
      f.q.premultiply(_q2.setFromAxisAngle(f.ax, f.w * dt)).normalize();
      _m.compose(_v.copy(f.off).applyQuaternion(f.q).negate().add(f.p), f.q, ONE);
      const lo = Math.min(p.hx, p.hy, p.hz) + 0.1;
      const g = this.floorAt(f.p.x, f.p.z, f.p.y + 0.4);
      const w = this.host.waterAt(f.p.x, f.p.z);
      if (p.keep && f.p.y > -6) {
        // carro não vira pó: cai, esmaga o que está embaixo e fica ali amassado
        if (f.p.y - p.hy > g || f.v.y > 0) {
          this.setM(p.ent, _m);
          continue;
        }
        this.flies.splice(i, 1);
        this.land(f, p, g);
        continue;
      }
      if (f.p.y - lo <= Math.max(g, w - 0.3) || f.p.y < -6 || (i < this.flies.length - max && f.t > 0.2)) {
        this.flies.splice(i, 1);
        p.st = 3;
        this.show(p.ent, false);
        this.shatter(p, _m, f.v.x, -f.v.y * 0.12, f.v.z, 1);
        if (f.r > 0.8 && f.v.lengthSq() > 30) this.host.sound('break', f.p.x, f.p.y, f.p.z);
        // laje pesada que cai em cima de outro piso machuca o piso
        if ((p.kind === 'slab' || p.kind === 'wall' || p.kind === 'col') && f.v.y < -7)
          for (const b of this.grid.at(f.p.x, f.p.z)) if (b.part !== undefined && Math.abs(b.y1 - g) < 0.05 && f.p.x > b.x0 && f.p.x < b.x1 && f.p.z > b.z0 && f.p.z < b.z1) this.hit(b.part, 30, 0, -1, 0);
        continue;
      }
      this.setM(p.ent, _m);
    }
  }

  private land(f: Fly, p: Part, g: number): void {
    const forte = -f.v.y > 4;
    if (forte && p.hole?.length) {
      const h = p.hole[Math.floor(Math.random() * p.hole.length)];
      this.show(p.ent, false);
      this.show(h.ent, true);
      p.ent = h.ent;
      p.hole = null;
      this.shatter(p, _m, f.v.x, 1.5, f.v.z, 0.7, 0.25);
      p.lb = h.boxes;
    }
    if (forte) {
      this.host.sound('crash', f.p.x, g, f.p.z);
      this.host.thump(f.p.x, f.p.z, 0.5);
    }
    _v2.set(0, 0, 1).applyQuaternion(f.q);
    const yaw = Math.atan2(_v2.x, _v2.z);
    p.rest.compose(_v.set(f.p.x, g, f.p.z), _q.setFromEuler(_e.set((Math.random() - 0.5) * 0.08, yaw, (Math.random() - 0.5) * 0.1, 'YXZ')), ONE);
    this.dropCol(p);
    p.boxes = [];
    for (const b of p.lb) this.addBox(p, f.part, b, false);
    p.cx = f.p.x;
    p.cz = f.p.z;
    p.cy = g + p.hy;
    p.st = 0;
    if (p.block !== this.solto) {
      p.block = this.solto;
      this.blocks[this.solto].parts.push(f.part);
    }
    p.loose = true;
    this.setM(p.ent, p.rest);
    if (forte) for (const b of [...this.grid.at(f.p.x, f.p.z)]) if (b.part !== undefined && b.part !== f.part && Math.abs(b.y1 - g) < 0.05) this.hit(b.part, 45, 0, -1, 0);
  }

  private stepChunks(dt: number): void {
    for (const c of this.chunks) {
      if (!c.live) continue;
      c.t += dt;
      const w = this.host.waterAt(c.p.x, c.p.z);
      const fl = c.deb === 'wood' && w > c.p.y - 0.1;
      if (fl) {
        // madeira boia e acompanha a água
        c.v.y += ((w - 0.05 - c.p.y) * 30 - c.v.y * 5) * dt;
        c.v.x *= 1 - 0.6 * dt;
        c.v.z *= 1 - 0.6 * dt;
        c.w *= 1 - 2 * dt;
      } else c.v.y -= G * dt;
      c.p.addScaledVector(c.v, dt);
      const g = this.floorAt(c.p.x, c.p.z, c.p.y) + c.h * c.s;
      if (c.p.y < g) {
        c.p.y = g;
        const hard = -c.v.y;
        c.v.y = hard > 2.5 ? hard * 0.26 : 0;
        c.v.x *= 0.62;
        c.v.z *= 0.62;
        c.w *= 0.5;
        if (c.v.y === 0 && !fl) {
          // deita na face mais larga e fica
          _e.setFromQuaternion(c.q, 'YXZ');
          c.q.setFromEuler(_e.set((Math.random() - 0.5) * 0.5, _e.y, (Math.random() - 0.5) * 0.5, 'YXZ'));
          c.live = false;
        }
      }
      if (c.p.y < -4) {
        c.on = c.live = false;
        this.show(c.ent, false);
        continue;
      }
      c.q.premultiply(_q2.setFromAxisAngle(c.ax, c.w * dt));
      this.setM(c.ent, _m.compose(c.p, c.q, _s.setScalar(c.s)));
    }
  }

  /** a peça ainda tem em que se apoiar? (só as de andares: o térreo está no chão) */
  private held(i: number, rem = false): boolean {
    const p = this.parts[i];
    if (!p.loose && !this.blocks[p.block].on.length) return true;
    if (!rem && !p.loose && (p.kind === 'slab' || p.kind === 'col' || p.kind === 'frame' || p.kind === 'roof')) return true;
    const y = p.cy - p.hy;
    if (!rem && (p.kind === 'deco' || p.kind === 'stair')) {
      // pendurada ou encostada: basta tocar em algo de pé (a escada, numa laje)
      for (const b of this.grid.near(p.cx, p.cz, Math.max(p.hx, p.hz) + 0.3, this.nb)) if (b.part !== i && (p.kind === 'deco' || (b.part !== undefined && b.part >= 0 && this.parts[b.part].kind === 'slab')) && b.x0 < p.cx + p.hx + 0.3 && b.x1 > p.cx - p.hx - 0.3 && b.z0 < p.cz + p.hz + 0.3 && b.z1 > p.cz - p.hz - 0.3 && b.y0 < p.cy + p.hy + 0.35 && b.y1 > y - 0.35) return true;
      return false;
    }
    const ex = Math.max(p.hx - 0.1, 0.24);
    const ez = Math.max(p.hz - 0.1, 0.24);
    for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) if (this.floorAt(p.cx + a * ex, p.cz + b * ez, y + 0.05, i) > y - 0.3) return true;
    return false;
  }
  private nb: KBox[] = [];
  private sweepT = 0;
  private sweepI = 0;
  private seen = 0;
  /** ronda: o que perdeu o apoio cai (pedaço pousado, móvel, parede, resto de pilar) */
  private sweep(dt: number): void {
    const n = this.broken + this.collapses * 1000;
    if (n !== this.seen || this.falls.length) {
      this.seen = n;
      this.sweepT = 0.8;
    }
    if (!n) return;
    // logo depois de quebrar olha tudo em 6 quadros; no sossego, em 15
    const div = this.sweepT > 0 ? 6 : 15;
    this.sweepT -= dt;
    for (const c of this.chunks) if (c.on && !c.live && c.p.y - c.h * c.s - this.floorAt(c.p.x, c.p.z, c.p.y) > 0.12) c.live = true;
    const P = this.parts;
    for (let k = Math.ceil(P.length / div); k > 0; k--) {
      const i = (this.sweepI = (this.sweepI + 1) % P.length);
      const p = P[i];
      if (p.st === 0 && !this.held(i)) this.fly(i, _m2.copy(p.rest), new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8), 0.7);
      else if (p.st === 3 && p.remEnt?.on && !this.held(i, true)) {
        this.show(p.remEnt, false);
        this.dropCol(p);
        this.shatter(p, p.rest, 0, 0, 0, 0.8, 0.2);
      }
    }
  }

  /** prova: pedaços parados acima do apoio, peças quebradas ainda à vista e blocos de pé sem pilar */
  floating(): number {
    let n = 0;
    for (const c of this.chunks) if (c.on && !c.live && c.p.y - c.h * c.s - this.floorAt(c.p.x, c.p.z, c.p.y) > 0.25) n++;
    this.parts.forEach((p, i) => {
      if ((p.st === 3 && p.ent.on) || (p.st === 0 && this.blocks[p.block].st === 'ok' && !this.held(i)) || (p.st === 3 && p.remEnt?.on && !this.held(i, true))) n++;
    });
    for (const B of this.blocks) if (B.st === 'ok' && B.on.length && B.on.every((i) => this.parts[i].st !== 0)) n++;
    return n;
  }

  /* ---------------- rede ---------------- */

  /** estado para quem entra no meio: peças que já não estão de pé */
  snapshot(): { gone: number[]; falling: number[] } {
    return { gone: this.parts.map((p, i) => (p.st >= 2 ? i : -1)).filter((i) => i >= 0), falling: this.blocks.map((b, i) => (b.st === 'fall' || b.st === 'creak' ? i : -1)).filter((i) => i >= 0) };
  }
  restore(s: { gone: number[]; falling: number[] }): void {
    const bl = new Set(s.falling);
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (p.st !== 0 || !(s.gone.includes(i) || bl.has(p.block))) continue;
      this.release(p);
      p.st = 3;
      this.show(p.ent, false);
      const v = Math.min(3.2, p.hx * p.hy * p.hz * 8);
      if (v > 0.05 && p.kind !== 'prop' && p.kind !== 'deco') this.rubble.add(p.cx, p.cz, v * 0.85, _c.set('#b4aea2'));
    }
    for (const b of this.blocks) if (b.parts.every((i) => this.parts[i].st === 3)) b.st = 'gone';
  }

  dispose(): void {
    this.clear();
    this.mats.dispose();
    this.group.removeFromParent();
  }
}

/** envoltória convexa (planta) */
function hull(P: [number, number][]): [number, number][] {
  const s = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length < 3) return s;
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (q: [number, number][]) => {
    const h: [number, number][] = [];
    for (const p of q) {
      while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(s), ...half([...s].reverse())];
}
/** distância com sinal de (x,z) à borda (+ = fora), ponto da borda e direção para fora */
function edgeOut(h: [number, number][], x: number, z: number): { d: number; px: number; pz: number; dx: number; dz: number } {
  let best = { d: -1e9, px: x, pz: z, dx: 1, dz: 0 };
  if (h.length < 3) {
    // um pilar ou uma linha: tomba para o lado em que está o peso
    const a = h[0];
    const b = h[1] ?? a;
    const vx = b[0] - a[0];
    const vz = b[1] - a[1];
    const l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2));
    const px = a[0] + vx * t;
    const pz = a[1] + vz * t;
    const l = Math.hypot(x - px, z - pz);
    const nl = Math.hypot(vx, vz) || 1;
    return l > 0.05 ? { d: l, px, pz, dx: (x - px) / l, dz: (z - pz) / l } : { d: 0.1, px, pz, dx: vz / nl || 1, dz: -vx / nl };
  }
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // anti-horário: fora fica à direita
    const nx = (b[1] - a[1]) / l;
    const nz = -(b[0] - a[0]) / l;
    const d = (x - a[0]) * nx + (z - a[1]) * nz;
    if (d > best.d) best = { d, px: x - nx * d, pz: z - nz * d, dx: nx, dz: nz };
  }
  return best;
}
