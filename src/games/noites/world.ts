/* ============================================================
 *  NOITES — geração do bosque (determinística pela semente:
 *  host e convidados geram o MESMO mapa; a rede só manda o que mudou).
 * ============================================================ */
import { BABIES, CAMP_R, WORLD_R, rng, TAU, type Res } from './data';
import { BIG_R, RG, RG_TREES, WATER_Y, Wild } from './wild';
import { PLACE, placePt } from './places';

export const enum TK {
  Round = 0,
  Pine = 1,
  Twisty = 2,
  Birch = 3,
  /** campo queimado */
  Dead = 4,
  /** neve */
  Snow = 5,
}
export const TK_N = 6;
export interface Tree {
  x: number;
  z: number;
  k: TK;
  s: number;
  rot: number;
  /** golpes necessários (força 1) */
  hp: number;
}
export const enum NK {
  Rock = 0,
  Bush = 1,
  Grass = 2,
  Shroom = 3,
  Carrot = 4,
  Pumpkin = 5,
  Junk = 6,
  Apple = 7,
  Sap = 8,
}
export interface Node {
  x: number;
  z: number;
  k: NK;
  rot: number;
}
export interface Chest {
  x: number;
  z: number;
  tier: number;
  rot: number;
}
/** toca: jaula do bebê em (x,z), 1ª pista (placa + cesta), baú da chave e pegadas [x, z, rumo, trecho] */
export interface Den {
  x: number;
  z: number;
  c1: { x: number; z: number };
  c2: { x: number; z: number };
  wolves: number;
  trail: number[];
}
export interface BabySpot {
  x: number;
  z: number;
  col: string;
}

/** o que cada nó dá ao pegar */
export const NODE_GIVES: Record<NK, Partial<Record<Res, number>>> = {
  [NK.Rock]: { stone: 2 },
  [NK.Bush]: { berry: 3, fiber: 1 },
  [NK.Grass]: { fiber: 2 },
  [NK.Shroom]: { mush: 2 },
  [NK.Carrot]: { carrot: 2 },
  [NK.Pumpkin]: { pumpkin: 1 },
  [NK.Junk]: { scrap: 3 },
  [NK.Apple]: { apple: 3 },
  [NK.Sap]: { sap: 1, wood: 1 },
};
/** dias até voltar a dar */
export const NODE_REGROW: Record<NK, number> = {
  [NK.Rock]: 2,
  [NK.Bush]: 1,
  [NK.Grass]: 1,
  [NK.Shroom]: 1,
  [NK.Carrot]: 2,
  [NK.Pumpkin]: 2,
  [NK.Junk]: 3,
  [NK.Apple]: 2,
  [NK.Sap]: 2,
};
export const NODE_R: Record<NK, number> = {
  [NK.Rock]: 0.9,
  [NK.Bush]: 0,
  [NK.Grass]: 0,
  [NK.Shroom]: 0,
  [NK.Carrot]: 0,
  [NK.Pumpkin]: 0,
  [NK.Junk]: 0.7,
  [NK.Apple]: 0.35,
  [NK.Sap]: 0.35,
};

const BABY_COLS = ['#ffc7ee', '#c9ffdc', '#fff6b0', '#bfe8ff', '#ffd2a8', '#e0c8ff', '#ffb3c0', '#c8fff4'];

/* ---------- pedaços ---------- */
/** lado do pedaço (m), pedaços por lado e casas de chão por pedaço */
export const CHUNK = 32;
const CN = 42;
const C0 = (-CN * CHUNK) / 2;
const GN = 8;
const GC = CHUNK / GN;
/** números fixos por pedaço: a árvore da casa s do pedaço c é sempre T0 + c × 64 + s (vale no save e na rede) */
const T0 = 10000;
const N0 = 10000;
const NMAX = 32;
const PN0 = 9000;
const PC0 = 100;
/** código de colisão das paredes e pilares dos lugares */
export const SOLID0 = 200000;
interface Chunk {
  h: Float32Array;
  /** gerou árvores e coisas de pegar */
  full: boolean;
  tr: number[];
  nd: number[];
}
/** coisas de pegar por região: [tipo, chance] */
const FLORA: [NK, number][][] = [
  [[NK.Bush, 0.2], [NK.Grass, 0.2], [NK.Shroom, 0.12], [NK.Rock, 0.1], [NK.Apple, 0.05], [NK.Pumpkin, 0.05]],
  [[NK.Shroom, 0.26], [NK.Bush, 0.1], [NK.Sap, 0.1], [NK.Rock, 0.12], [NK.Grass, 0.08]],
  [[NK.Grass, 0.42], [NK.Shroom, 0.2], [NK.Bush, 0.08]],
  [[NK.Rock, 0.5], [NK.Bush, 0.05], [NK.Junk, 0.03]],
  [[NK.Grass, 0.2]],
  [[NK.Rock, 0.12], [NK.Junk, 0.1], [NK.Shroom, 0.08]],
  [[NK.Rock, 0.22], [NK.Sap, 0.08], [NK.Bush, 0.04]],
];
const _w = new Float32Array(7);

/** listas por número: esparsas (o mundo grande só cria o que está perto) */
export type ById<T> = Record<number, T>;

export class World {
  trees: ById<Tree> = [];
  nodes: ById<Node> = [];
  chests: ById<Chest> = [];
  /** quantos há no bosque do acampamento (números seguidos, como sempre foi) */
  readonly core = { trees: 0, nodes: 0, chests: 0 };
  /** números de todos os baús (os do bosque e os dos lugares) */
  chestIds: number[] = [];
  readonly wild: Wild;
  /** paredes e pilares dos lugares */
  solids: { x: number; z: number; r: number; h: number }[] = [];
  private chunks: (Chunk | undefined)[] = [];
  babies: BabySpot[] = [];
  /** toca dos lobos de cada bebê (mesmo índice de babies) e a trilha de pistas até lá */
  dens: Den[] = [];
  /** colinas suaves (gaussianas): o chão do bosque não é plano (veículos sobem/descem) */
  hills: { x: number; z: number; h: number; s: number }[] = [];
  /** grade de colisão estática (árvores e nós sólidos) */
  private grid = new Map<number, number[]>();
  static readonly CELL = 4;
  /** raio do mundo (m) */
  readonly R: number = BIG_R - 14;

  constructor(readonly seed: number) {
    const r = rng(seed);
    const rh = rng(seed ^ 0x5bd1e995);
    for (let i = 0; i < 12; i++) {
      const a = rh() * TAU;
      const d = 34 + rh() * (WORLD_R - 44);
      this.hills.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, h: 1.6 + rh() * 3.4, s: 6 + rh() * 8 });
    }
    this.wild = new Wild(seed, this.hills);
    const trees: Tree[] = [];
    const nodes: Node[] = [];
    const chests: Chest[] = [];
    this.trees = trees;
    this.nodes = nodes;
    this.chests = chests;
    const occ = (x: number, z: number, d: number) => this.near(x, z, d);
    // árvores: amostragem com tremor, mais densas longe da fogueira
    const step = 4.6;
    for (let gx = -WORLD_R; gx <= WORLD_R; gx += step) {
      for (let gz = -WORLD_R; gz <= WORLD_R; gz += step) {
        const x = gx + (r() - 0.5) * step * 0.9;
        const z = gz + (r() - 0.5) * step * 0.9;
        const d = Math.hypot(x, z);
        if (d < CAMP_R + 2 || d > WORLD_R - 1) {
          r();
          r();
          r();
          continue;
        }
        const dens = d < 24 ? 0.28 : d < 55 ? 0.5 : 0.66;
        // trilhas: 3 caminhos radiais mais abertos
        const ang = Math.atan2(z, x);
        const trail = Math.min(...[0.4, 2.5, 4.6].map((a) => Math.abs(Math.sin((ang - a) / 2)))) * d < 2.6;
        const p = r();
        const kr = r();
        const sr = r();
        if (trail || p > dens) continue;
        const k: TK = d > 70 && kr < 0.45 ? TK.Twisty : kr < 0.42 ? TK.Pine : kr < 0.82 ? TK.Round : TK.Birch;
        const s = 0.8 + sr * 0.6 + (d > 60 ? 0.2 : 0);
        trees.push({ x, z, k, s, rot: sr * TAU, hp: Math.round(3 + s * 3) });
      }
    }
    trees.forEach((t, i) => this.addGrid(t.x, t.z, i));
    // nós de recurso
    const place = (k: NK, n: number, rMin: number, rMax: number) => {
      let tries = 0;
      while (n > 0 && tries++ < n * 40) {
        const a = r() * TAU;
        const d = rMin + Math.sqrt(r()) * (rMax - rMin);
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        if (occ(x, z, 1.6)) continue;
        nodes.push({ x, z, k, rot: r() * TAU });
        if (NODE_R[k] > 0) this.addGrid(x, z, -1 - (nodes.length - 1));
        n--;
      }
    };
    place(NK.Bush, 40, CAMP_R + 2, 70);
    place(NK.Bush, 30, 50, WORLD_R - 4);
    place(NK.Grass, 70, CAMP_R, WORLD_R - 4);
    place(NK.Rock, 30, CAMP_R + 4, 60);
    place(NK.Rock, 25, 60, WORLD_R - 4);
    place(NK.Shroom, 45, 22, WORLD_R - 4);
    place(NK.Carrot, 22, CAMP_R + 4, 60);
    place(NK.Pumpkin, 18, 45, WORLD_R - 4);
    place(NK.Junk, 14, 30, 70);
    place(NK.Junk, 16, 70, WORLD_R - 4);
    place(NK.Apple, 16, 20, 85);
    place(NK.Sap, 14, 35, WORLD_R - 4);
    // baús: mais valiosos longe
    let tries = 0;
    while (chests.length < 26 && tries++ < 2000) {
      const a = r() * TAU;
      const d = 20 + Math.sqrt(r()) * (WORLD_R - 26);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (occ(x, z, 2)) continue;
      chests.push({ x, z, tier: d < 45 ? 0 : d < 80 ? 1 : 2, rot: r() * TAU });
      this.addGrid(x, z, -100000 - (chests.length - 1));
    }
    // bebês perdidos: LONGE da base (56 m a ~100 m), presos numa jaula na toca dos lobos; ângulos espalhados
    for (let i = 0; i < BABIES; i++) {
      for (let k = 0; k < 60; k++) {
        const a = i * 2.39996 + r() * 0.6;
        const d = 56 + (i / (BABIES - 1)) * (WORLD_R - 68) + (r() - 0.5) * 5;
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        if (occ(x, z, 2.6) && k < 59) continue;
        this.babies.push({ x, z, col: BABY_COLS[i % BABY_COLS.length] });
        break;
      }
    }
    // trilha de pistas de cada bebê: placa com cesta (38% do caminho) → baú da chave (70%) → toca
    this.babies.forEach((bb, i) => {
      const d = Math.hypot(bb.x, bb.z);
      const ux = bb.x / d;
      const uz = bb.z / d;
      const spot = (k: number, side: number) => {
        let x = ux * d * k - uz * side;
        let z = uz * d * k + ux * side;
        for (let n = 0; n < 30 && occ(x, z, 1.8); n++) {
          x = ux * d * k - uz * side + (r() - 0.5) * 7;
          z = uz * d * k + ux * side + (r() - 0.5) * 7;
        }
        return { x, z };
      };
      const sg = i % 2 ? 1 : -1;
      const c1 = spot(0.38, sg * (4 + r() * 3));
      const c2 = spot(0.7, -sg * (5 + r() * 3));
      const pts = [{ x: ux * (CAMP_R + 2), z: uz * (CAMP_R + 2) }, c1, c2, { x: bb.x, z: bb.z }];
      const trail: number[] = [];
      for (let sgm = 0; sgm < 3; sgm++) {
        const A = pts[sgm];
        const B = pts[sgm + 1];
        const L = Math.hypot(B.x - A.x, B.z - A.z);
        const yaw = Math.atan2(B.x - A.x, B.z - A.z);
        for (let q = 2.4, n = 0; q < L - 2.2; q += 2.3, n++) {
          const o = n % 2 ? 0.28 : -0.28;
          trail.push(A.x + ((B.x - A.x) * q) / L + Math.cos(yaw) * o, A.z + ((B.z - A.z) * q) / L - Math.sin(yaw) * o, yaw, sgm);
        }
      }
      this.dens.push({ x: bb.x, z: bb.z, c1, c2, wolves: i < 3 ? 1 : i < 6 ? 2 : 3, trail });
    });
    // arbustos e capim não entram na grade (atravessáveis), então podem ter nascido onde ficou a jaula, a placa ou o
    // baú: empurra para fora, sem sorteio novo nem mudar o índice (o save guarda nós pelo índice)
    const open = this.dens.flatMap((d) => [{ ...d, r: 3.4 }, { ...d.c1, r: 1.8 }, { ...d.c2, r: 1.8 }]);
    nodes.forEach((n, i) => {
      if (NODE_R[n.k] > 0) return;
      for (const o of open) {
        const dx = n.x - o.x;
        const dz = n.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d >= o.r) continue;
        const a = d > 0.05 ? Math.atan2(dz, dx) : i;
        n.x = o.x + Math.cos(a) * (o.r + 0.4);
        n.z = o.z + Math.sin(a) * (o.r + 0.4);
      }
    });
    this.core = { trees: trees.length, nodes: nodes.length, chests: chests.length };
    this.chestIds = chests.map((_, i) => i);
    trees.forEach((t, i) => this.chunkAt(t.x, t.z).tr.push(i));
    nodes.forEach((n, i) => this.chunkAt(n.x, n.z).nd.push(i));
    // lugares do mundo grande
    for (const p of this.wild.places) {
      const D = PLACE[p.k];
      D.solid.forEach(([x, z, r, h]) => {
        const [px, pz] = placePt(p, x, z);
        this.solids.push({ x: px, z: pz, r, h });
        this.addGrid(px, pz, -SOLID0 - (this.solids.length - 1));
      });
      D.chest.forEach(([x, z, a], n) => {
        const id = PC0 + p.i * 4 + n;
        const [cx, cz] = placePt(p, x, z);
        this.chests[id] = { x: cx, z: cz, tier: p.far < 270 && p.k !== 'caverna' ? 1 : 2, rot: a + p.yaw };
        this.chestIds.push(id);
        this.addGrid(cx, cz, -100000 - id);
      });
      D.node.forEach(([x, z, k], n) => {
        const id = PN0 + p.i * 8 + n;
        const [nx, nz] = placePt(p, x, z);
        this.nodes[id] = { x: nx, z: nz, k, rot: n * 2.1 };
        if (NODE_R[k] > 0) this.addGrid(nx, nz, -1 - id);
        this.chunkAt(nx, nz).nd.push(id);
      });
    }
  }

  /* ------------------------------ pedaços ------------------------------ */
  private chunkAt(x: number, z: number): Chunk {
    const cx = Math.max(0, Math.min(CN - 1, Math.floor((x - C0) / CHUNK)));
    const cz = Math.max(0, Math.min(CN - 1, Math.floor((z - C0) / CHUNK)));
    return this.chunks[cz * CN + cx] ?? this.mkChunk(cx, cz);
  }
  private mkChunk(cx: number, cz: number): Chunk {
    const h = new Float32Array((GN + 1) * (GN + 1));
    for (let j = 0, n = 0; j <= GN; j++) for (let i = 0; i <= GN; i++, n++) h[n] = this.wild.field(C0 + cx * CHUNK + i * GC, C0 + cz * CHUNK + j * GC);
    return (this.chunks[cz * CN + cx] = { h, full: false, tr: [], nd: [] });
  }
  /** cria (uma vez) o que nasce no pedaço. Cada casa tem o próprio número: a ordem em que se anda não muda nada */
  private fill(cx: number, cz: number): Chunk {
    const c = cz * CN + cx;
    const K = this.chunks[c] ?? this.mkChunk(cx, cz);
    if (K.full) return K;
    K.full = true;
    const x0 = C0 + cx * CHUNK;
    const z0 = C0 + cz * CHUNK;
    const far = Math.hypot(Math.max(0, Math.abs(x0 + CHUNK / 2) - CHUNK / 2), Math.max(0, Math.abs(z0 + CHUNK / 2) - CHUNK / 2));
    if (Math.hypot(Math.abs(x0 + CHUNK / 2) + CHUNK / 2, Math.abs(z0 + CHUNK / 2) + CHUNK / 2) < WORLD_R || far > BIG_R - 4) return K;
    const W = this.wild;
    const r = rng((this.seed ^ 0x1f83d9ab) + c * 7919);
    for (let s = 0; s < 64; s++) {
      const x = x0 + ((s & 7) + 0.1 + r() * 0.8) * GC;
      const z = z0 + ((s >> 3) + 0.1 + r() * 0.8) * GC;
      const p = r();
      const kr = r();
      const sr = r();
      const d = Math.hypot(x, z);
      if (d < WORLD_R + 1 || d > BIG_R - 4) continue;
      const w = W.mix(x, z, _w);
      let dens = 0;
      for (let q = 0; q < 7; q++) dens += w[q] * RG_TREES[q];
      // muralha de mata na beira do mundo
      if (p > (d > BIG_R - 26 ? 0.85 : dens * W.clump(x, z)) || W.road(x, z) < 4.6 || W.placeAt(x, z, 1)) continue;
      if (this.height(x, z) < WATER_Y + 0.1) continue;
      let g = RG.Mata;
      for (let q = 1; q < 7; q++) if (w[q] > w[g]) g = q as RG;
      const k: TK = g === RG.Neve ? TK.Snow : g === RG.Queimado ? (kr < 0.8 ? TK.Dead : TK.Birch) : g === RG.Pinhal ? (kr < 0.88 ? TK.Pine : TK.Birch) : g === RG.Brejo ? (kr < 0.65 ? TK.Twisty : kr < 0.85 ? TK.Dead : TK.Round) : g === RG.Morro ? (kr < 0.7 ? TK.Pine : TK.Birch) : kr < 0.6 ? TK.Round : kr < 0.8 ? TK.Birch : TK.Pine;
      const sz = 0.95 + sr * 0.65 + (g === RG.Pinhal ? 0.35 : 0);
      const id = T0 + c * 64 + s;
      this.trees[id] = { x, z, k, s: sz, rot: kr * 40, hp: Math.round(3 + sz * 3) };
      K.tr.push(id);
      this.addGrid(x, z, id);
    }
    for (let s = 0; s < NMAX; s++) {
      const x = x0 + r() * CHUNK;
      const z = z0 + r() * CHUNK;
      const p = r();
      const rot = r() * TAU;
      const d = Math.hypot(x, z);
      if (s >= 14 || d < WORLD_R + 1 || d > BIG_R - 30) continue;
      const F = FLORA[W.region(x, z)];
      let q = 0;
      let a = 0;
      for (; q < F.length; q++) if (p < (a += F[q][1] * 0.62)) break;
      if (q >= F.length || W.road(x, z) < 3.6 || W.placeAt(x, z) || this.height(x, z) < WATER_Y + 0.12 || this.near(x, z, 1.5)) continue;
      const id = N0 + c * NMAX + s;
      this.nodes[id] = { x, z, k: F[q][0], rot };
      K.nd.push(id);
      if (NODE_R[F[q][0]] > 0) this.addGrid(x, z, -1 - id);
    }
    return K;
  }
  /** garante que existe o pedaço dono deste número (save e rede citam árvores longe daqui) */
  touchTree(i: number): void {
    if (i >= T0) this.touch(Math.floor((i - T0) / 64));
  }
  touchNode(i: number): void {
    if (i >= N0) this.touch(Math.floor((i - N0) / NMAX));
  }
  private touch(c: number): void {
    if (c >= 0 && c < CN * CN && !this.chunks[c]?.full) this.fill(c % CN, Math.floor(c / CN));
  }
  /** pedaços que encostam no círculo: `tree`/`node` recebem os números */
  scan(x: number, z: number, r: number, tree: ((i: number) => void) | null, node: ((i: number) => void) | null = null): void {
    const f = (v: number) => Math.max(0, Math.min(CN - 1, Math.floor((v - C0) / CHUNK)));
    for (let cz = f(z - r); cz <= f(z + r); cz++)
      for (let cx = f(x - r); cx <= f(x + r); cx++) {
        const K = this.fill(cx, cz);
        if (tree) for (const i of K.tr) tree(i);
        if (node) for (const i of K.nd) node(i);
      }
  }

  /** altura do chão (m): a mesma malha de triângulos que a tela desenha */
  height(x: number, z: number): number {
    const fx = (x - C0) / GC;
    const fz = (z - C0) / GC;
    const K = this.chunkAt(x, z);
    const gx = Math.max(0, Math.min(CN * GN - 1e-4, fx)) % GN;
    const gz = Math.max(0, Math.min(CN * GN - 1e-4, fz)) % GN;
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const u = gx - i;
    const v = gz - j;
    const n = j * (GN + 1) + i;
    const h = K.h;
    const b = h[n + 1];
    const c = h[n + GN + 1];
    // diagonal de (1,0) a (0,1), como a do PlaneGeometry
    if (u + v <= 1) return h[n] + (b - h[n]) * u + (c - h[n]) * v;
    const d = h[n + GN + 2];
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  /** onde se pisa: no fundo não se anda, boia-se */
  stand(x: number, z: number): number {
    return Math.max(this.height(x, z), WATER_Y - 0.62);
  }
  /** quanto de água há em cima do chão (m; 0 = seco) */
  water(x: number, z: number): number {
    return Math.hypot(x, z) < WORLD_R ? 0 : Math.max(0, WATER_Y - this.height(x, z));
  }

  private key(cx: number, cz: number): number {
    return (cx + 512) * 4096 + (cz + 512);
  }
  private addGrid(x: number, z: number, i: number): void {
    const k = this.key(Math.floor(x / World.CELL), Math.floor(z / World.CELL));
    let a = this.grid.get(k);
    if (!a) this.grid.set(k, (a = []));
    a.push(i);
  }
  /** chama f para cada colisor (i>=0 árvore, -1-n nó, -100000-n baú) em volta de (x,z) */
  each(x: number, z: number, f: (i: number) => void): void {
    this.ready(x, z, World.CELL * 2);
    const cx = Math.floor(x / World.CELL);
    const cz = Math.floor(z / World.CELL);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const l = this.grid.get(this.key(cx + a, cz + b));
        if (l) for (const i of l) f(i);
      }
  }
  /** como each, para um raio qualquer (m) */
  around(x: number, z: number, r: number, f: (i: number) => void): void {
    this.ready(x, z, r + World.CELL);
    const C = World.CELL;
    for (let a = Math.floor((x - r - 1) / C); a <= Math.floor((x + r + 1) / C); a++)
      for (let b = Math.floor((z - r - 1) / C); b <= Math.floor((z + r + 1) / C); b++) {
        const l = this.grid.get(this.key(a, b));
        if (l) for (const i of l) f(i);
      }
  }
  private ready(x: number, z: number, r: number): void {
    if (!this.live || Math.hypot(x, z) + r * 1.5 < WORLD_R - CHUNK) return;
    const f = (v: number) => Math.max(0, Math.min(CN - 1, Math.floor((v - C0) / CHUNK)));
    for (let cz = f(z - r); cz <= f(z + r); cz++) for (let cx = f(x - r); cx <= f(x + r); cx++) if (!this.chunks[cz * CN + cx]?.full) this.fill(cx, cz);
  }
  /** aderência do chão para pneus: neve escorrega, brejo atola, estrada segura */
  grip(x: number, z: number): number {
    if (Math.hypot(x, z) < WORLD_R) return 0.95;
    if (this.wild.road(x, z) < 3.4) return 1;
    const w = this.wild.mix(x, z, _w);
    return 0.95 - w[RG.Neve] * 0.4 - w[RG.Brejo] * 0.3;
  }
  private near(x: number, z: number, d: number): boolean {
    if (Math.hypot(x, z) < CAMP_R) return true;
    let hit = false;
    this.each(x, z, (i) => {
      const p = i >= 0 ? this.trees[i] : i > -100000 ? this.nodes[-1 - i] : i > -SOLID0 ? this.chests[-100000 - i] : this.solids[-SOLID0 - i];
      if (Math.hypot(p.x - x, p.z - z) < d) hit = true;
    });
    return hit;
  }
}

export const treeR = (t: Tree): number => 0.32 * t.s + 0.1;
