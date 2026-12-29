/* ============================================================
 *  MUNDO — comida do mato: arbusto com frutinhas e árvore com
 *  fruta. Os lugares saem da semente (iguais para todo mundo) e
 *  perto do início sempre há arbusto, em qualquer bioma.
 *  Colhido, o pé fica só com folha e volta a dar depois de um tempo.
 * ============================================================ */
import * as THREE from 'three';
import { natureBerryBush, natureBush, natureMat } from '../../../3d/nature';
import { TREE_STRIDE, TState } from './chunk';
import { WSPECIES } from './biomes';
import { CH, WATER_Y } from './gen';
import { hash2 } from './noise';
import type { TreeRef, World } from './stream';

/** onde o jogador nasce num mundo novo (wsave.ts) */
export const START: readonly [number, number] = [0, 30];
/** arbustos garantidos em volta do início */
const STARTER = 5;
const BUSH_REGROW = 240;
const TREE_REGROW = 300;
const FRUITS = 9;
const NO_FRUIT = new Set(['pine', 'snowpine', 'cactus', 'bamboo', 'willow', 'mushroom', 'crystal', 'palm', 'cloud']);

export interface BushSpot {
  key: string;
  x: number;
  y: number;
  z: number;
  s: number;
  rot: number;
}
/** o que a escolha dos lugares precisa saber do terreno (o mundo de verdade ou um gerador solto nos testes) */
export interface ForageGround {
  seed: number;
  /** topo natural do chão */
  top(x: number, z: number): number;
  /** chão onde planta pega (não pedra, areia, beira de grota) */
  soil(x: number, z: number): boolean;
}

/** arbustos de uma célula de 32 m */
export function bushSpots(g: ForageGround, cx: number, cz: number): BushSpot[] {
  const out: BushSpot[] = [];
  const s = g.seed + 9100;
  const q = hash2(cx, cz, s);
  const n = q < 0.25 ? 0 : q < 0.75 ? 1 : 2;
  for (let i = 0; i < n; i++) {
    const x = cx * CH + 2 + hash2(cx * 5 + i, cz, s + 1) * (CH - 4);
    const z = cz * CH + 2 + hash2(cx, cz * 5 + i, s + 2) * (CH - 4);
    if (Math.hypot(x - START[0], z - START[1]) < 7) continue;
    const y = g.top(x, z);
    if (y < WATER_Y + 0.2 || !g.soil(x, z)) continue;
    out.push({ key: `${cx},${cz},${i}`, x, y, z, s: 0.95 + hash2(i, cx - cz, s + 3) * 0.35, rot: q * 40 + i });
  }
  return out;
}

/** arbustos garantidos: espiral em volta do início; se o bioma não tem terra boa, vale qualquer chão seco */
export function starterSpots(g: ForageGround): BushSpot[] {
  const out: BushSpot[] = [];
  const s = g.seed + 9200;
  const a0 = hash2(1, 2, s) * 6.283;
  for (const strict of [true, false])
    for (let k = 0; k < 60 && out.length < STARTER; k++) {
      const r = 10 + (k / 60) * 40;
      const a = a0 + k * 2.39996;
      const x = START[0] + Math.cos(a) * r;
      const z = START[1] + Math.sin(a) * r;
      const y = g.top(x, z);
      if (y < WATER_Y + 0.2 || (strict && !g.soil(x, z))) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 8)) continue;
      out.push({ key: `s${k}`, x, y, z, s: 1.05 + hash2(k, 3, s) * 0.25, rot: k });
    }
  return out;
}

/** terreno do mundo aberto (blocos ou liso) para a escolha dos lugares */
export function forageGround(gen: World['gen'], cub: World['cub']): ForageGround {
  return {
    seed: gen.seed,
    top: (x, z) => (cub ? cub.genTop(x, z) : gen.height(x, z)),
    soil: (x, z) => !cub || (cub.plantOk(x, z) && !cub.holeNear(x, z)),
  };
}

/** esta árvore dá fruta? (sorteio pelo lugar dela) */
function fruitful(t: Float32Array, o: number): boolean {
  return !NO_FRUIT.has(WSPECIES[t[o + 5]].shape as string) && t[o + 6] === 0 && hash2(Math.round(t[o] * 3), Math.round(t[o + 2] * 3), 77) < 0.2;
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Forage {
  /** arbusto com fruta na mira */
  target: BushSpot | null = null;
  private ground: ForageGround;
  private starter: BushSpot[];
  private cells = new Map<string, BushSpot[]>();
  private picked = new Map<string, number>();
  private near: BushSpot[] = [];
  private bushes: THREE.InstancedMesh;
  private bare: THREE.InstancedMesh;
  private fruits: THREE.InstancedMesh;
  private leafMat = natureMat({ amp: 0.04, y0: 0.15, rustle: 0, tintGray: true, wrap: 0.35 });
  private fruitMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private spots = new Map<number, Float32Array>();
  private t = 0;
  private time = 0;

  constructor(
    private world: World,
    private scene: THREE.Scene,
    private range: number,
  ) {
    this.ground = forageGround(world.gen, world.cub);
    this.starter = starterSpots(this.ground);
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const i = new THREE.InstancedMesh(g, m, n);
      i.frustumCulled = false;
      i.count = 0;
      scene.add(i);
      return i;
    };
    this.bushes = mk(natureBerryBush('#8a3ae0'), this.leafMat, 48);
    this.bare = mk(natureBerryBush('#8a3ae0', 3, { ripe: false }), this.leafMat, 48);
    this.fruits = mk(fruitGeometry(), this.fruitMat, 30 * FRUITS);
  }

  private ripe(key: string): boolean {
    const t = this.picked.get(key);
    if (t === undefined) return true;
    if (this.time < t) return false;
    this.picked.delete(key);
    return true;
  }

  /** 1×/quadro: refaz o que está perto (meio segundo) */
  update(dt: number, px: number, pz: number): void {
    this.time += dt;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.5;
    const R = this.range;
    this.near.length = 0;
    const W = this.world;
    const add = (b: BushSpot) => {
      if ((b.x - px) ** 2 + (b.z - pz) ** 2 > R * R) return;
      // chão cavado ou coberto por bloco: o arbusto sai junto
      if (Math.abs(W.heightAt(b.x, b.z) - b.y) > 0.3 || W.extraSolid?.(b.x, b.y + 0.3, b.z)) return;
      this.near.push(b);
    };
    for (const b of this.starter) add(b);
    for (let cz = Math.floor((pz - R) / CH); cz <= Math.floor((pz + R) / CH); cz++)
      for (let cx = Math.floor((px - R) / CH); cx <= Math.floor((px + R) / CH); cx++) {
        const k = cx + ',' + cz;
        let l = this.cells.get(k);
        if (!l) this.cells.set(k, (l = bushSpots(this.ground, cx, cz)));
        for (const b of l) add(b);
      }
    if (this.cells.size > 400) this.cells.clear();
    let nb = 0;
    let nn = 0;
    for (const b of this.near) {
      const full = this.ripe(b.key);
      if ((full ? nb : nn) >= 48) continue;
      _m.compose(_p.set(b.x, b.y - 0.05, b.z), _q.setFromAxisAngle(UP, b.rot), _s.setScalar(full ? b.s : b.s * 0.95));
      if (full) this.bushes.setMatrixAt(nb++, _m);
      else {
        this.bare.setMatrixAt(nn, _m);
        this.bare.setColorAt(nn++, _bare);
      }
    }
    this.bushes.count = nb;
    this.bare.count = nn;
    this.bushes.instanceMatrix.needsUpdate = this.bare.instanceMatrix.needsUpdate = true;
    if (this.bare.instanceColor) this.bare.instanceColor.needsUpdate = true;
    this.drawFruits(px, pz);
  }

  private drawFruits(px: number, pz: number): void {
    const R2 = Math.min(this.range, 45) ** 2;
    const W = this.world;
    let n = 0;
    for (const c of W.chunks.values())
      for (let i = 0; i < c.nt; i++) {
        const o = i * TREE_STRIDE;
        const T = c.trees;
        if (c.tstate[i] !== TState.Grown || (T[o] - px) ** 2 + (T[o + 2] - pz) ** 2 > R2 || !fruitful(T, o)) continue;
        const key = 't' + c.key() + ':' + i;
        if (W.hidden.has(c.key() + ':' + i) || !this.ripe(key) || n + FRUITS > 30 * FRUITS) continue;
        const L = this.crown(T[o + 5]);
        const y = W.cub ? W.cub.floor(T[o], T[o + 1] + 1.2, T[o + 2]) : c.hAt(T[o] - c.x0, T[o + 2] - c.z0);
        const sc = T[o + 4];
        const cs = Math.cos(T[o + 3]);
        const sn = Math.sin(T[o + 3]);
        for (let k = 0; k < FRUITS; k++) {
          const lx = L[k * 3] * sc;
          const lz = L[k * 3 + 2] * sc;
          _m.compose(_p.set(T[o] + lx * cs + lz * sn, y - 0.1 + L[k * 3 + 1] * sc, T[o + 2] - lx * sn + lz * cs), _q.identity(), _s.setScalar(1));
          this.fruits.setMatrixAt(n++, _m);
        }
      }
    this.fruits.count = n;
    this.fruits.instanceMatrix.needsUpdate = true;
  }

  /** pontos da beira de baixo da copa, tirados da própria malha da árvore (a fruta pende da folha, não do ar) */
  private crown(sp: number): Float32Array {
    let L = this.spots.get(sp);
    if (L) return L;
    const P = (this.world.treeCards(sp) ?? this.world.treeGeo(sp)).getAttribute('position');
    const h = WSPECIES[sp].h;
    L = new Float32Array(FRUITS * 3);
    for (let k = 0; k < FRUITS; k++) {
      // em cada fatia do círculo, o vértice mais para fora na metade de baixo da copa
      const a = (k / FRUITS) * 6.283 - 3.1416;
      const top = h * (0.5 + (k % 3) * 0.1);
      let br = -1;
      for (let i = 0; i < P.count; i++) {
        const y = P.getY(i);
        if (y < h * 0.3 || y > top) continue;
        const x = P.getX(i);
        const z = P.getZ(i);
        const r = Math.hypot(x, z);
        if (r <= br) continue;
        let da = Math.abs(Math.atan2(z, x) - a);
        if (da > 3.1416) da = 6.283 - da;
        if (da > 0.35) continue;
        br = r;
        L[k * 3] = x * 0.94;
        L[k * 3 + 1] = y - 0.1;
        L[k * 3 + 2] = z * 0.94;
      }
      // fatia sem folha nessa altura: repete a anterior um pouco mais alta
      if (br < 0 && k) for (let j = 0; j < 3; j++) L[k * 3 + j] = L[k * 3 - 3 + j] + (j === 1 ? 0.25 : 0.12);
    }
    this.spots.set(sp, L);
    return L;
  }

  /** acha o arbusto maduro na mira */
  aim(o: THREE.Vector3, d: THREE.Vector3): BushSpot | null {
    let best: BushSpot | null = null;
    let bt = 3.6;
    for (const b of this.near) {
      const x = b.x - o.x;
      const y = b.y + 0.5 * b.s - o.y;
      const z = b.z - o.z;
      const t = x * d.x + y * d.y + z * d.z;
      if (t < 0 || t > bt || x * x + y * y + z * z - t * t > (0.8 * b.s) ** 2 || !this.ripe(b.key)) continue;
      bt = t;
      best = b;
    }
    return (this.target = best);
  }
  /** a árvore tem fruta madura? */
  treeRipe(t: TreeRef): boolean {
    return fruitful(t.c.trees, t.i * TREE_STRIDE) && this.ripe('t' + this.world.treeKey(t));
  }
  takeBush(b: BushSpot): void {
    this.picked.set(b.key, this.time + BUSH_REGROW);
    this.target = null;
    this.t = 0;
  }
  takeTree(t: TreeRef): void {
    this.picked.set('t' + this.world.treeKey(t), this.time + TREE_REGROW);
    this.t = 0;
  }
  /** arbustos carregados a até r m (testes e bichos) */
  count(x: number, z: number, r: number): number {
    return this.near.filter((b) => Math.hypot(b.x - x, b.z - z) < r && this.ripe(b.key)).length;
  }
  save(): Record<string, number> {
    const o: Record<string, number> = {};
    for (const [k, t] of this.picked) if (t > this.time) o[k] = Math.round(t - this.time);
    return o;
  }
  load(o: unknown): void {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && v > 0) this.picked.set(k, this.time + Math.min(v, TREE_REGROW));
  }
  dispose(): void {
    for (const m of [this.bushes, this.bare, this.fruits]) {
      this.scene.remove(m);
      m.geometry.dispose();
      m.dispose();
    }
    this.leafMat.dispose();
    this.fruitMat.dispose();
  }
}
const _bare = new THREE.Color('#6a9a3e');

/** fruta pendurada: bolinha achatada com cabinho e folhinha */
function fruitGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const add = (g: THREE.BufferGeometry, f: (y: number) => string) => {
    const n = g.index ? g.toNonIndexed() : g;
    const P = n.getAttribute('position');
    const N = n.getAttribute('normal');
    const c = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      c.set(f(P.getY(i)));
      col.push(c.r, c.g, c.b);
    }
  };
  add(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 0.92, 1), (y) => (y > 0.07 ? '#ff9a5a' : '#f0344a'));
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5).translate(0, 0.15, 0), () => '#6a4a2c');
  add(new THREE.SphereGeometry(0.05, 6, 4).scale(1.3, 0.25, 0.7).translate(0.06, 0.17, 0), () => '#5cae3a');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
