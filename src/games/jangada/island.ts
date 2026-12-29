/* ============================================================
 *  JANGADA BLOOP — ilhas por bioma (ver biomes.ts): chão com cores
 *  do bioma (areia/grama/rocha/neve/cinza), árvores próprias, frutas,
 *  pedras e minérios, plantinhas, baús por raridade (alguns guardados
 *  pelos donos), caverna escura (precisa de luz) e, em volta, fundo do
 *  mar raso com algas, argila, sucata, conchas, pedras e pérolas,
 *  com cáusticas (ocean.ts → patchSeabed).
 *  Geração determinística pela semente (online: todos iguais).
 * ============================================================ */
import * as THREE from 'three';
import type { Bag, ItemId } from './data';
import { BIOMES, chestLoot, mulberry, type Biome, type BiomeDef, type IsleSpec, type Rarity, type TreeK } from './biomes';
import { MAT, initMats, merge, rockGeo, seabedGeo, clean } from './models';
import type { IsleWood } from './wood';
import { caveCrystalsGeo, caveGeo, chestModel, clueGeo, oreGeo, shelterGeo, volcanoGeo, wreckGeo } from './models2';
import { ISLE_DEEP, SEABED_SAND, patchSeabed, shoreDepth } from './ocean';
import { setSplat, splatAttributes, terrainMaterial, TL, NL } from '../../3d/nature';
import { coralCluster } from './coral';

export type NK = 'palm' | 'tree' | 'bamboo' | 'rock' | 'ore' | 'bush' | 'chest' | 'seaweed' | 'clay' | 'scrap' | 'shell' | 'stone' | 'pearl';
export interface INode {
  id: number;
  k: NK;
  x: number;
  z: number;
  y: number;
  hp: number;
  alive: boolean;
  /** árvore: tipo */
  tk?: TreeK;
  /** baú: raridade */
  r?: Rarity;
  /** baú guardado pelos donos */
  guarded?: boolean;
  /** dentro da caverna */
  cave?: boolean;
  /** baú do naufrágio (no fundo) */
  wreck?: boolean;
  /** baú do abrigo: trancado com o código da ilha */
  lock?: boolean;
  obj?: THREE.Object3D;
  lid?: THREE.Object3D;
  glow?: THREE.Object3D | null;
}
export const NODE_HP: Record<NK, number> = { palm: 3, tree: 4, bamboo: 2, rock: 3, ore: 4, bush: 1, chest: 1, seaweed: 1, clay: 1, scrap: 1, shell: 1, stone: 1, pearl: 1 };
export const underwaterNode = (k: NK) => k === 'seaweed' || k === 'clay' || k === 'scrap' || k === 'shell' || k === 'stone' || k === 'pearl';
/** precisa do machado */
export const axeNode = (k: NK) => k === 'palm' || k === 'tree' || k === 'rock' || k === 'ore' || k === 'bamboo';
/** bloqueia a passagem */
export const solidNode = (k: NK) => k === 'palm' || k === 'tree' || k === 'rock' || k === 'ore' || k === 'chest';

/** plantas e pedras que vivem na mata comum (wood.ts) */
export const woodNode = (k: NK) => k === 'palm' || k === 'tree' || k === 'rock' || k === 'bush' || k === 'bamboo';
const WHITE = new THREE.Color(1, 1, 1);

export function nodeLoot(n: INode, biome: Biome, r: () => number): { bag: Bag; coins: number } {
  const B = BIOMES[biome];
  const ch = (p: number, id: ItemId, k = 1): Bag => (r() < p ? { [id]: k } : {});
  let bag: Bag = {};
  switch (n.k) {
    case 'palm':
      bag = { wood: 3, leaf: 3, ...(r() < 0.6 ? { coco: 1 + (r() < 0.4 ? 1 : 0) } : {}) };
      break;
    case 'tree':
      if (n.tk === 'jungle') bag = { hardwood: 2, wood: 2, leaf: 2, ...ch(0.6, 'banana', 2) };
      else if (n.tk === 'mangrove') bag = { hardwood: 2, wood: 2, ...ch(0.55, 'caju', 2) };
      else if (n.tk === 'pine') bag = { wood: 4, ...ch(0.35, biome === 'snowy' ? 'snowberry' : B.fruit, 2) };
      else if (n.tk === 'dead') bag = { wood: 3, ...ch(0.3, 'obsidian', 1) };
      else bag = { wood: 2, starfruit: 1, ...ch(0.4, 'pearl', 1) };
      break;
    case 'bamboo':
      bag = { bamboo: 3 };
      break;
    case 'rock':
      bag = { stone: 2 + (r() < 0.5 ? 1 : 0) };
      break;
    case 'ore':
      bag = { [B.ore ?? 'stone']: 2 + (r() < 0.4 ? 1 : 0), stone: 1 };
      break;
    case 'bush':
      bag = { [B.fruit]: 2 + (r() < 0.5 ? 1 : 0), ...(biome === 'tropical' ? ch(0.45, 'seed') : {}) };
      break;
    case 'chest':
      return chestLoot(n.r ?? 0, biome, r);
    case 'seaweed':
      bag = { seaweed: 2 };
      break;
    case 'clay':
      bag = { clay: 2 };
      break;
    case 'scrap':
      bag = { scrap: 2 };
      break;
    case 'shell':
      bag = { shell: 1 };
      break;
    case 'stone':
      bag = { stone: 2 };
      break;
    case 'pearl':
      bag = { pearl: 1, shell: 1 };
      break;
  }
  return { bag, coins: 0 };
}

/** o mundo liga aqui a areia molhada da água comum (`beachWet`), antes de criar a primeira ilha */
let beachPatch: ((m: THREE.Material) => void) | null = null;
export function setBeachPatch(f: (m: THREE.Material) => void): void {
  beachPatch = f;
  groundMats.length = 0;
}
const groundMats: THREE.MeshLambertMaterial[] = [];
function groundMat(tier: number): THREE.MeshLambertMaterial {
  if (!groundMats[tier]) {
    // areia, relva, terra e pedra de verdade, misturadas por ruído (natureza comum) + cáusticas e absorção da água por cima
    const m = terrainMaterial({ tier });
    const land = m.onBeforeCompile;
    const lk = m.customProgramCacheKey();
    // água mais clara perto da terra: absorção menor e cáusticas que chegam mais fundo
    patchSeabed(m, tier, 0.12, 0.08);
    const sea = m.onBeforeCompile;
    const sk = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      land.call(m, sh, r);
      sea.call(m, sh, r);
    };
    m.customProgramCacheKey = () => lk + sk + (beachPatch ? 'bw' : '');
    // areia que a onda molha e que seca (água comum)
    beachPatch?.(m);
    groundMats[tier] = m;
  }
  return groundMats[tier];
}
let crystalMat: THREE.MeshBasicMaterial | null = null;
let coralMat: THREE.MeshLambertMaterial | null = null;
const _gc = new THREE.Color();
const _gc2 = new THREE.Color();
/** a gruta em domo saiu das ilhas até existir uma caverna de verdade no módulo comum */
const CAVES_OFF = true;
const _dry = new THREE.Color('#b8a860');
const _soil: [number, number] = [0, 0];

/** perfil da ilha (o mesmo para o chão de perto, a silhueta de longe e as contas de altura):
 *  praia larga de areia → planalto → um morro fora do centro. */
export interface IsleProf {
  r: number;
  peak: number;
  ph: number[];
  /** morro: centro local, raio e altura */
  hx: number;
  hz: number;
  hr: number;
  hh: number;
  /** ponto mais alto (aprox.) */
  top: number;
}
const PEAK: Record<Biome, [number, number]> = { tropical: [2.2, 1.6], jungle: [3, 1.5], rocky: [4.2, 1.8], mangrove: [1.1, 0.5], snowy: [3.2, 1.6], volcanic: [2.6, 1], legend: [3, 1.2], megaIsle: [1.8, 0.8], krakenIsle: [1.8, 0.8] };
export function isleProf(spec: IsleSpec, r: () => number = mulberry(spec.seed * 9973 + 17)): IsleProf {
  const peak = PEAK[spec.biome][0] + r() * PEAK[spec.biome][1];
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
  const ha = r() * Math.PI * 2;
  const flat = spec.biome === 'mangrove' || spec.biome === 'megaIsle' || spec.biome === 'krakenIsle';
  const hd = spec.biome === 'volcanic' ? 0 : spec.r * (0.2 + r() * 0.12);
  const hr = spec.r * (0.44 + r() * 0.1);
  const hh = Math.min(hr * 0.62, peak * (flat ? 0.6 : 1.5 + r() * 0.9));
  return { r: spec.r, peak, ph, hx: Math.cos(ha) * hd, hz: Math.sin(ha) * hd, hr, hh, top: 0.5 + peak * 0.5 + hh };
}
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** altura do terreno (m, 0 = mar parado) em coordenadas locais */
export function profH(p: IsleProf, lx: number, lz: number): number {
  const a = Math.atan2(lz, lx);
  const re = p.r * (1 + 0.14 * Math.sin(3 * a + p.ph[0]) + 0.07 * Math.sin(5 * a + p.ph[1]));
  const f = Math.hypot(lx, lz) / re;
  // fora da margem: plataforma rasa (lagoa) e depois a encosta até o fundo — igual à conta da água (ocean.ts)
  if (f >= 1) return -shoreDepth((f - 1) * p.r) - 0.05;
  const t = 1 - f;
  // praia: sobe devagar (faixa larga de areia acima da água)
  const x = Math.min(1, t / 0.18);
  let h = 0.55 * (1 - (1 - x) * (1 - x));
  const inl = sstep(0.14, 0.42, t);
  h += p.peak * 0.5 * inl + Math.sin(lx * 0.35 + p.ph[2]) * Math.cos(lz * 0.31) * 0.35 * inl;
  const dx = lx - p.hx;
  const dz = lz - p.hz;
  const q = 1 - (dx * dx + dz * dz) / (p.hr * p.hr);
  // morro: não é um cone liso — ombros, valinhas e um degrau de pedra
  if (q > 0) h += p.hh * Math.pow(q, 1.7) * sstep(0.1, 0.34, t) * (1 + 0.11 * Math.sin(lx * 0.9 + p.ph[0]) * Math.cos(lz * 1.1 + p.ph[1]) + 0.05 * Math.sin(lx * 2.1 - lz * 1.7 + p.ph[1]));
  return h - 0.05;
}

export interface Cave {
  /** centro (local) */
  x: number;
  z: number;
  y: number;
  R: number;
  H: number;
  /** ângulo da porta */
  door: number;
  gap: number;
}

export class Island {
  readonly group = new THREE.Group();
  readonly r: number;
  readonly peak: number;
  readonly biome: Biome;
  readonly def: BiomeDef;
  readonly id: number;
  readonly seed: number;
  nodes: INode[] = [];
  readonly ph: number[];
  cave: Cave | null = null;
  readonly prof: IsleProf;
  /** naufrágio no fundo (local): motivo para mergulhar */
  wreck: { x: number; z: number; y: number; yaw: number } | null = null;
  /** abrigo trancado: código de 3 números e as 3 pistas espalhadas pela ilha (coordenadas locais) */
  shelter: { x: number; z: number; y: number; yaw: number; code: number[]; clues: { x: number; z: number; y: number }[] } | null = null;
  /** pontos dos donos (locais) */
  ownerSpots: [number, number][] = [];
  /** baú guardado */
  guard: INode | null = null;
  /** vulcão (bloqueia) */
  volcano: { x: number; z: number; r: number } | null = null;
  private rnd: () => number;
  x: number;
  z: number;
  constructor(
    spec: IsleSpec,
    tier: number,
    /** a mata comum do mundo (árvores, moitas e pedras desta ilha são plantadas nela) */
    private wood: IsleWood,
  ) {
    initMats();
    this.id = spec.id;
    this.seed = spec.seed;
    this.biome = spec.biome;
    this.def = BIOMES[spec.biome];
    this.x = spec.x;
    this.z = spec.z;
    this.rnd = mulberry(spec.seed * 9973 + 17);
    const r = this.rnd;
    this.r = spec.r;
    this.prof = isleProf(spec, r);
    this.peak = this.prof.peak;
    this.ph = this.prof.ph;
    this.planCave();
    this.buildGround(tier);
    this.spawnNodes(tier);
    this.buildCorals(tier);
    this.group.position.set(this.x, 0, this.z);
  }
  /** altura do terreno (m, 0 = mar parado) em coordenadas locais da ilha */
  hLocal(lx: number, lz: number): number {
    return profH(this.prof, lx, lz);
  }
  heightAt(wx: number, wz: number): number {
    return this.hLocal(wx - this.x, wz - this.z);
  }
  get outer(): number {
    return this.r * 1.25 + 20;
  }
  /** forma para a água (profundidade analítica) */
  shapeU() {
    return { x: this.x, z: this.z, r: this.r, ph0: this.ph[0], ph1: this.ph[1], peak: this.peak };
  }
  private planCave(): void {
    // ilhas de perto: metade tem uma gruta pequena (mais um lugar para explorar)
    // (lote 3 do dono) a gruta em "domo" saiu das ilhas até existir uma caverna de verdade no módulo comum de natureza
    if (CAVES_OFF || (!this.def.cave && (this.biome !== 'tropical' || this.seed % 2 === 0))) return;
    const r = this.rnd;
    // no pé do morro, do lado oposto (chão quase plano), com a porta virada para a praia
    const a = (this.prof.hh > 1 ? Math.atan2(-this.prof.hz, -this.prof.hx) : r() * Math.PI * 2) + (r() - 0.5) * 0.8;
    const d = this.r * 0.5;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    this.cave = { x, z, y: this.hLocal(x, z) - 0.25, R: 4.3, H: 3.7, door: a, gap: 1.0 };
  }
  /** dentro da caverna? (coordenadas do mundo) */
  inCave(wx: number, wz: number): boolean {
    const c = this.cave;
    if (!c) return false;
    return Math.hypot(wx - this.x - c.x, wz - this.z - c.z) < c.R - 0.15;
  }
  /** paredes da caverna e do vulcão (coordenadas do mundo) */
  blocks(wx: number, wz: number, rad: number): boolean {
    const lx = wx - this.x;
    const lz = wz - this.z;
    const c = this.cave;
    if (c) {
      const dx = lx - c.x;
      const dz = lz - c.z;
      const d = Math.hypot(dx, dz);
      if (d > c.R - 0.3 - rad && d < c.R + 1.1 + rad) {
        const a = Math.atan2(dz, dx);
        const diff = Math.abs(Math.atan2(Math.sin(a - c.door), Math.cos(a - c.door)));
        // na porta: passa (com folga para o raio do corpo)
        if (!(diff < c.gap / 2 - rad / Math.max(1, d))) return true;
      }
    }
    const v = this.volcano;
    if (v && Math.hypot(lx - v.x, lz - v.z) < v.r + rad) return true;
    return false;
  }
  /** raio da malha do chão: a encosta desce até passar do fundo do mar (vista de baixo d'água: ilha sólida, sem "tampa" boiando) */
  get meshR(): number {
    return this.r * 1.25 + 46;
  }
  /** grama de lâminas (GrassField): densidade 0..1 e cor da raiz (a mesma do chão) em coordenadas locais */
  grassAt(lx: number, lz: number, out: Float32Array): number {
    if (this.biome === 'snowy' || this.biome === 'volcanic') return 0;
    const h = this.hLocal(lx, lz);
    if (h < 0.62) return 0;
    const c = this.cave;
    if (c && Math.hypot(lx - c.x, lz - c.z) < c.R + 1.2) return 0;
    for (const n of this.nodes) if (n.alive && !underwaterNode(n.k) && Math.hypot(n.x - lx, n.z - lz) < (n.k === 'chest' ? 1.2 : n.k === 'rock' || n.k === 'ore' ? 0.75 : 0.2)) return 0;
    this.turf(lx, lz, _gc);
    // capim não nasce na pedra e rareia na terra batida
    const so = this.soil(lx, lz, h);
    let dens = Math.min(1, (h - 0.6) / 0.35) * (1 - so[1]) * (1 - so[0] * 0.75);
    if (this.biome === 'rocky') dens *= Math.max(0, 1 - (h - this.prof.top * 0.5) / (this.prof.top * 0.3));
    out[0] = _gc.r;
    out[1] = _gc.g;
    out[2] = _gc.b;
    out[3] = this.biome === 'jungle' ? 1.25 : this.biome === 'mangrove' ? 1.1 : 0.9;
    return dens;
  }
  /** corais, pedras e capim-marinho na plataforma rasa e na encosta (enfeite, uma malha; sorteio próprio: não muda o resto da ilha).
   *  É o que se vê de cima através da água clara: a base da ilha desce até o fundo, não "voa". */
  private buildCorals(tier: number): void {
    const n = [10, 20, 32, 42][tier] ?? 20;
    const r = mulberry(this.seed * 7919 + 101);
    const L: THREE.BufferGeometry[] = [];
    const freeAt = (lx: number, lz: number) => !this.nodes.some((q) => underwaterNode(q.k) && Math.hypot(q.x - lx, q.z - lz) < 1.6);
    for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
      const a = r() * Math.PI * 2;
      const d = this.r * (0.95 + r() * 0.5) + r() * 22;
      const lx = Math.cos(a) * d;
      const lz = Math.sin(a) * d;
      const h = this.hLocal(lx, lz);
      if (h > -0.9 || h < -14) continue;
      if (!freeAt(lx, lz)) continue;
      // na lagoa rasa: corais baixinhos (não furam a água)
      L.push(coralCluster(r, lx, h - 0.05, lz, h > -1.8 ? 0.35 + r() * 0.2 : 0.8 + r() * 0.7));
      i++;
    }
    // pedras escuras e tufos de capim-marinho: manchas no fundo claro
    const rocks = [8, 14, 22, 28][tier] ?? 14;
    const rock = new THREE.Color(this.def.rock).multiplyScalar(0.62);
    for (let i = 0, tries = 0; i < rocks && tries < rocks * 5; tries++) {
      const a = r() * Math.PI * 2;
      const d = this.r * (1.02 + r() * 0.25) + 1.5 + r() * 26;
      const lx = Math.cos(a) * d;
      const lz = Math.sin(a) * d;
      const h = this.hLocal(lx, lz);
      if (h > -0.7 || h < -13) continue;
      if (!freeAt(lx, lz)) continue;
      i++;
      const s = Math.min(0.3 + r() * 0.5, -h * 0.55);
      if (i % 3) {
        const g = new THREE.IcosahedronGeometry(s, 0);
        g.scale(1 + r() * 0.5, 0.55 + r() * 0.3, 1 + r() * 0.5);
        g.rotateY(r() * 6.28);
        g.translate(lx, h + s * 0.2, lz);
        const c = rock.clone().multiplyScalar(0.85 + r() * 0.3);
        const col = new Float32Array(g.getAttribute('position').count * 3);
        for (let k = 0; k < col.length; k += 3) col.set([c.r, c.g, c.b], k);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        L.push(clean(g));
      } else {
        // capim-marinho: leque de lâminas
        const blades = 5;
        for (let b = 0; b < blades; b++) {
          const ba = r() * 6.28;
          const bh = Math.min(0.35 + r() * 0.5, -h * 0.7);
          const g = new THREE.PlaneGeometry(0.16, bh, 1, 2);
          g.translate(0, bh / 2, 0);
          g.rotateX((r() - 0.5) * 0.5);
          g.rotateY(ba);
          g.translate(lx + Math.cos(ba) * 0.2, h, lz + Math.sin(ba) * 0.2);
          const c = new THREE.Color(b % 2 ? '#2f9a5e' : '#3fb86a');
          const col = new Float32Array(g.getAttribute('position').count * 3);
          for (let k = 0; k < col.length; k += 3) col.set([c.r, c.g, c.b], k);
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          L.push(clean(g));
        }
      }
    }
    if (!L.length) return;
    // cores vivas (sem a absorção do fundo: o coral é o "colorido" do mergulho; a neblina já esfria a distância)
    coralMat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#1a1420' });
    this.group.add(new THREE.Mesh(merge(L), coralMat));
  }
  /** cor da relva neste ponto (a mesma no chão e na lâmina): manchas claras, escuras e secas */
  private turf(lx: number, lz: number, out: THREE.Color): THREE.Color {
    const n = (Math.sin(lx * 1.3) * Math.cos(lz * 1.1) + 1) / 2;
    out.set(this.def.grass).lerp(_gc2.set(this.def.grass2), n);
    const m2 = Math.sin(lx * 0.43 + lz * 0.17 + this.ph[0]) * Math.cos(lz * 0.39 - lx * 0.21 + this.ph[1]);
    out.multiplyScalar(0.92 + m2 * 0.14);
    if (m2 > 0.35 && this.biome !== 'snowy') out.lerp(_dry, (m2 - 0.35) * 0.8);
    return out;
  }
  /** chão do morro: [terra, pedra] de 0 a 1 — encosta íngreme vira pedra, meia encosta e manchas viram terra */
  private soil(lx: number, lz: number, h: number): [number, number] {
    const e = 0.7;
    const slope = Math.hypot(this.hLocal(lx + e, lz) - h, this.hLocal(lx, lz + e) - h) / e;
    const n = Math.sin(lx * 0.31 + this.ph[1] * 3) * Math.cos(lz * 0.27 - this.ph[0] * 2) * 0.65 + Math.sin(lx * 0.83 - lz * 0.61 + this.ph[0]) * Math.cos(lz * 0.77 + lx * 0.45 + this.ph[1]) * 0.35;
    const rock = sstep(0.78, 1.15, slope + n * 0.25);
    const earth = Math.max(sstep(0.5, 0.85, slope + n * 0.2) * 0.8, sstep(0.4, 0.7, n) * 0.8) * (1 - rock);
    _soil[0] = earth;
    _soil[1] = rock;
    return _soil;
  }
  private buildGround(tier: number): void {
    const R = tier <= 0 ? 28 : 44;
    // fatias: com poucas, a beira da relva saía em dentes (uma ponta por fatia)
    const S = tier <= 0 ? 72 : 128;
    const maxR = this.meshR;
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    const D = this.def;
    const sand = new THREE.Color(D.sand);
    const wet = new THREE.Color(D.sand).multiplyScalar(0.82);
    const rock = new THREE.Color(D.rock);
    const earthC = new THREE.Color(D.sand).multiplyScalar(0.6).lerp(new THREE.Color('#7a5632'), 0.55);
    const _c2 = new THREE.Color();
    /** pesos das camadas do terreno (areia, relva, terra, pedra…) */
    const w = new Array<number>(NL).fill(0);
    const ws: number[] = [];
    const deep = new THREE.Color('#3a8a98');
    const seabed = new THREE.Color(SEABED_SAND);
    const push = (lx: number, lz: number) => {
      const h = this.hLocal(lx, lz);
      pos.push(lx, h, lz);
      w.fill(0);
      // areia → relva numa faixa larga e torta (ruído), para a emenda não seguir a malha
      const gq = Math.min(1, Math.max(0, (h - 0.5 + (Math.sin(lx * 0.9 + lz * 0.7) + Math.sin(lx * 0.37 - lz * 0.53)) * 0.14) / 1.15));
      const gs = gq * gq * (3 - 2 * gq);
      if (h <= 0.45) w[TL.sand] = 1;
      const n = (Math.sin(lx * 1.3) * Math.cos(lz * 1.1) + 1) / 2;
      if (h > 0.75) {
        this.turf(lx, lz, c);
        const so = this.soil(lx, lz, h);
        const cold = this.biome === 'snowy';
        const e = cold ? so[0] * 0.25 : so[0];
        c.lerp(_c2.copy(earthC), e * 0.9);
        c.lerp(_c2.copy(rock), so[1]);
        w[cold ? TL.snow : TL.grass] = Math.max(0, 1 - e - so[1]);
        w[TL.dirt] = e;
        w[TL.stone] = so[1];
        const rk = this.biome === 'rocky' || this.biome === 'volcanic' || this.biome === 'snowy' ? Math.min(1, Math.max(0, (h - this.prof.top * 0.55) / (this.prof.top * 0.3))) : this.biome === 'megaIsle' || this.biome === 'krakenIsle' ? 0 : Math.min(0.3, Math.max(0, (h - this.prof.top * 0.8) / (this.prof.top * 0.3)));
        const rq = rk * (0.6 + n * 0.4);
        if (rk > 0) {
          c.lerp(rock, rq);
          for (let k = 0; k < NL; k++) w[k] *= 1 - rq;
          w[TL.stone] += rq;
        }
        const sd = Math.max(1 - gs, Math.max(0, 1 - (h - 0.75) / 0.25) * 0.4);
        for (let k = 0; k < NL; k++) w[k] *= 1 - sd;
        w[TL.sand] += sd;
      } else if (h > 0.45) {
        const q = (h - 0.45) / 0.3;
        c.copy(sand).lerp(this.turf(lx, lz, _c2), q);
        void q;
        w[TL.sand] = 1 - gs;
        w[this.biome === 'snowy' ? TL.snow : TL.grass] = gs;
      }
      else if (h > -0.1) c.copy(sand);
      else if (h > -1.6) c.copy(wet).lerp(sand, 0.55);
      else if (h > -9) c.copy(wet).lerp(sand, 0.3).lerp(deep, Math.min(1, (-h - 1.6) / 7.4));
      else c.copy(deep).lerp(seabed, Math.min(1, (-h - 9) / 6));
      // manchinhas
      const sp = Math.sin(lx * 3.7 + lz * 2.3) * Math.sin(lz * 4.1 - lx * 1.7);
      c.multiplyScalar(0.94 + sp * 0.06);
      col.push(c.r, c.g, c.b);
      for (let k = 0; k < NL; k++) ws.push(w[k]);
    };
    push(0, 0);
    for (let i = 1; i <= R; i++) {
      const rr = maxR * Math.pow(i / R, 1.35);
      for (let s = 0; s < S; s++) {
        const a = (s / S) * Math.PI * 2;
        push(Math.cos(a) * rr, Math.sin(a) * rr);
      }
    }
    // aba final: desce reto abaixo do fundo (nenhuma fresta onde a encosta encontra a areia)
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2;
      const lx = Math.cos(a) * maxR * 1.01;
      const lz = Math.sin(a) * maxR * 1.01;
      pos.push(lx, -ISLE_DEEP - 2.5, lz);
      col.push(seabed.r * 0.9, seabed.g * 0.9, seabed.b * 0.9);
      for (let k = 0; k < NL; k++) ws.push(k === TL.sand ? 1 : 0);
    }
    const idx: number[] = [];
    for (let s = 0; s < S; s++) idx.push(0, 1 + ((s + 1) % S), 1 + s);
    for (let i = 1; i <= R; i++) {
      const a0 = 1 + (i - 1) * S;
      const b0 = 1 + i * S;
      for (let s = 0; s < S; s++) {
        const s1 = (s + 1) % S;
        idx.push(a0 + s, a0 + s1, b0 + s, a0 + s1, b0 + s1, b0 + s);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const sp = splatAttributes(g, pos.length / 3);
    for (let v = 0; v < pos.length / 3; v++) setSplat(sp, v, ws.slice(v * NL, v * NL + NL));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, groundMat(tier));
    m.receiveShadow = true;
    this.group.add(m);
  }
  private spawnNodes(tier: number): void {
    const r = this.rnd;
    const D = this.def;
    let id = 1;
    const R = this.r;
    const free = (lx: number, lz: number, d: number) => {
      if (this.nodes.some((o) => Math.hypot(o.x - lx, o.z - lz) < d)) return false;
      const c = this.cave;
      if (c && Math.hypot(lx - c.x, lz - c.z) < c.R + 2.2) return false;
      const v = this.volcano;
      if (v && Math.hypot(lx - v.x, lz - v.z) < v.r + 1.5) return false;
      return true;
    };
    const tryPut = (k: NK, n: number, dmin: number, dmax: number, under: boolean, extra: Partial<INode> = {}) => {
      const out: INode[] = [];
      for (let i = 0, tries = 0; i < n && tries < 90; tries++) {
        const a = r() * Math.PI * 2;
        const d = dmin + r() * (dmax - dmin);
        const lx = Math.cos(a) * d;
        const lz = Math.sin(a) * d;
        const h = this.hLocal(lx, lz);
        if (under ? h > -1.6 : h < (k === 'palm' ? 0.38 : 0.6)) continue;
        // nada pendurado no barranco do morro (baú e pedra rolam)
        if (!under && (k === 'chest' || k === 'rock' || k === 'ore') && Math.abs(this.hLocal(lx + 0.8, lz) - h) + Math.abs(this.hLocal(lx, lz + 0.8) - h) > 0.9) continue;
        if (!free(lx, lz, under ? 1.6 : 2.4)) continue;
        const nd: INode = { id: id++, k, x: lx, z: lz, y: h, hp: NODE_HP[k], alive: true, ...extra };
        this.nodes.push(nd);
        out.push(nd);
        i++;
      }
      return out;
    };
    // vulcão no meio
    if (this.biome === 'volcanic') {
      const vr = Math.max(4.4, R * 0.2);
      this.volcano = { x: 0, z: 0, r: vr * 0.82 };
      const vm = new THREE.Mesh(volcanoGeo(vr, vr * 1.7, this.def.rock), this.wood.f.low);
      vm.position.set(0, this.hLocal(0, 0) - 1.2, 0);
      this.group.add(vm);
    }
    const tier0 = D.tier;
    // árvores
    const nt = this.biome === 'mangrove' ? 7 : this.biome === 'jungle' ? 7 : this.biome === 'megaIsle' || this.biome === 'krakenIsle' ? 3 : 5;
    // ilha maior = mais coisa (mata no meio, coqueiros na praia), sem passar do que um tablet aguenta
    const big = Math.min(2.4, Math.max(1, R / 11));
    for (let i = 0; i < Math.round(nt * big * 1.4); i++) {
      const tk = D.trees[i % D.trees.length];
      if (tk === 'palm') tryPut('palm', 1, i % 2 ? R * 0.7 : 0, i % 2 ? R * 0.93 : R * 0.8, false);
      else tryPut('tree', 1, 0, R * 0.8, false, { tk });
    }
    if (this.biome === 'jungle') tryPut('bamboo', Math.round(4 * big), R * 0.2, R * 0.85, false);
    tryPut('rock', Math.round((2 + Math.floor(r() * 2)) * (0.6 + big * 0.5)), R * 0.2, R * 0.85, false);
    if (D.ore) tryPut('ore', Math.round((this.biome === 'rocky' ? 4 : 2) * (0.6 + big * 0.4)), R * 0.25, R * 0.85, false);
    tryPut('bush', Math.round((2 + Math.floor(r() * 2)) * big), 0, R * 0.8, false);
    // baús
    const pk = (base: Rarity, n: number) => tryPut('chest', n, R * 0.15, R * 0.7, false, { r: base });
    if (tier0 === 1) {
      pk(0, 2);
      if (r() < 0.35) pk(1, 1);
    } else if (tier0 === 2) {
      pk(0, 1);
      pk(1, 1);
    } else {
      pk(1, 1);
      pk(2, 1);
    }
    // baú guardado pelos donos territoriais
    const own = D.owner;
    const territorial = own === 'monkey' || own === 'lizard' || own === 'pirate';
    if (territorial) {
      const g = tryPut('chest', 1, R * 0.3, R * 0.55, false, { r: tier0 >= 3 ? 3 : 2, guarded: true })[0];
      if (g) {
        this.guard = g;
        for (let i = 0; i < (tier0 >= 3 ? 3 : 2); i++) {
          const a = (i / 3) * Math.PI * 2 + 0.4;
          this.ownerSpots.push([g.x + Math.cos(a) * 2.6, g.z + Math.sin(a) * 2.6]);
        }
      }
    } else if (own === 'crab' || own === 'penguin') {
      // chefe perto do meio (num lugar livre) + cidadãos
      for (let tries = 0; tries < 30; tries++) {
        const a = r() * Math.PI * 2;
        const d = R * (0.15 + r() * 0.3);
        const lx = Math.cos(a) * d;
        const lz = Math.sin(a) * d;
        if (this.hLocal(lx, lz) < 0.7 || !free(lx, lz, 1.8)) continue;
        this.ownerSpots.push([lx, lz]);
        break;
      }
      for (let i = 0; i < 3; i++) {
        const a = r() * Math.PI * 2;
        const d = R * (0.3 + r() * 0.4);
        this.ownerSpots.push([Math.cos(a) * d, Math.sin(a) * d]);
      }
    }
    // caverna: minérios + baú melhor lá dentro
    const c = this.cave;
    if (c) {
      for (let i = 0; i < 3; i++) {
        const a = c.door + Math.PI + (i - 1) * 0.9;
        const nd: INode = { id: id++, k: 'ore', x: c.x + Math.cos(a) * (c.R - 1.3), z: c.z + Math.sin(a) * (c.R - 1.3), y: 0, hp: NODE_HP.ore, alive: true, cave: true };
        nd.y = this.hLocal(nd.x, nd.z);
        this.nodes.push(nd);
      }
      const nd: INode = { id: id++, k: 'chest', x: c.x - Math.cos(c.door) * 0.8, z: c.z - Math.sin(c.door) * 0.8, y: 0, hp: 1, alive: true, cave: true, r: Math.min(3, tier0) as Rarity };
      nd.y = this.hLocal(nd.x, nd.z);
      this.nodes.push(nd);
    }
    // naufrágio na encosta (uns 6 m de fundo): baú bom + sucata em volta. Motivo para mergulhar.
    if (this.biome !== 'megaIsle' && this.biome !== 'krakenIsle') {
      const wa = r() * Math.PI * 2;
      const re = R * (1 + 0.14 * Math.sin(3 * wa + this.ph[0]) + 0.07 * Math.sin(5 * wa + this.ph[1]));
      const wd = re * (1 + 16.5 / R);
      const wx = Math.cos(wa) * wd;
      const wz = Math.sin(wa) * wd;
      this.wreck = { x: wx, z: wz, y: this.hLocal(wx, wz), yaw: wa + 1.1 + r() * 0.8 };
      const cy = Math.cos(this.wreck.yaw);
      const sy = Math.sin(this.wreck.yaw);
      const at = (fx: number, fz: number): [number, number] => [wx + fx * cy + fz * sy, wz - fx * sy + fz * cy];
      const [cx, cz] = at(0, -1.6);
      this.nodes.push({ id: id++, k: 'chest', x: cx, z: cz, y: this.hLocal(cx, cz) + 0.5, hp: 1, alive: true, r: Math.min(3, tier0) as Rarity, wreck: true });
      for (const [fx, fz] of [[2.6, 1.5], [-2.4, 2.2], [1.2, -4.2]] as const) {
        const [sx, sz] = at(fx, fz);
        this.nodes.push({ id: id++, k: 'scrap', x: sx, z: sz, y: this.hLocal(sx, sz), hp: 1, alive: true });
      }
    }
    // fundo do mar
    tryPut('seaweed', 7, R * 1.05 + 7, R * 1.25 + 20, true);
    tryPut('clay', 3, R * 1.05 + 7, R * 1.25 + 20, true);
    tryPut('scrap', 3, R * 1.1 + 7, R * 1.25 + 22, true);
    tryPut('shell', 6, R * 1.02 + 7, R * 1.25 + 18, true);
    tryPut('stone', 2, R * 1.05 + 7, R * 1.25 + 20, true);
    if (tier0 >= 2 || this.biome === 'mangrove') tryPut('pearl', tier0 >= 3 ? 3 : 2, R * 1.1 + 7, R * 1.25 + 20, true);
    // abrigo trancado (ilhas médias e grandes): sorteio próprio e nó por último, para não mexer no que já existia nos jogos salvos
    if (this.biome !== 'megaIsle' && this.biome !== 'krakenIsle' && R >= 13) {
      const sr = mulberry(this.seed * 31 + 7);
      const land = (d0: number, d1: number, minH: number): [number, number] | null => {
        for (let i = 0; i < 40; i++) {
          const a = sr() * Math.PI * 2;
          const d = R * (d0 + sr() * (d1 - d0));
          const x = Math.cos(a) * d;
          const z = Math.sin(a) * d;
          const h = this.hLocal(x, z);
          if (h < minH || Math.abs(this.hLocal(x + 1.2, z) - h) + Math.abs(this.hLocal(x, z + 1.2) - h) > 0.7) continue;
          if (this.nodes.some((n) => n.alive && Math.hypot(n.x - x, n.z - z) < 2.6)) continue;
          return [x, z];
        }
        return null;
      };
      const sp = land(0.25, 0.5, 0.7);
      if (sp) {
        const clues: { x: number; z: number; y: number }[] = [];
        for (let i = 0; i < 3; i++) {
          let c: [number, number] | null = null;
          for (let k = 0; k < 6 && !c; k++) {
            const q = land(0.5, 0.86, 0.35);
            if (q && Math.hypot(q[0] - sp[0], q[1] - sp[1]) > R * 0.35 && clues.every((o) => Math.hypot(o.x - q[0], o.z - q[1]) > R * 0.4)) c = q;
          }
          c ??= land(0.4, 0.86, 0.3);
          if (c) clues.push({ x: c[0], z: c[1], y: this.hLocal(c[0], c[1]) });
        }
        if (clues.length === 3) {
          const yaw = Math.atan2(-sp[0], -sp[1]);
          this.shelter = { x: sp[0], z: sp[1], y: this.hLocal(sp[0], sp[1]), yaw, code: [1 + Math.floor(sr() * 9), 1 + Math.floor(sr() * 9), 1 + Math.floor(sr() * 9)], clues };
          this.nodes.push({ id: 9000, k: 'chest', x: sp[0] - Math.sin(yaw) * 0.5, z: sp[1] - Math.cos(yaw) * 0.5, y: this.shelter.y + 0.08, hp: 1, alive: true, r: 3, lock: true });
        }
      }
    }
    // malhas
    const W = this.wood;
    const rockC = new THREE.Color(D.rock).multiplyScalar(0.95);
    const fruitC = { banana: '#ffe04a', mango: '#ffa83a', caju: '#ff6a4a', snowberry: '#8ab8ff', pepper: '#ff3a2a', starfruit: '#ffe86a', coco: '#8a5a32', berry: '#d8305c' }[D.fruit as string] ?? '#d8305c';
    const ore = D.ore ? oreGeo({ iron: '#d8885a', ice: '#bff0ff', obsidian: '#8a5ae8', gold: '#ffcf2e' }[D.ore as string] ?? '#ffffff', D.rock) : null;
    const sb: Record<string, THREE.BufferGeometry> = {};
    for (const n of this.nodes) {
      let obj: THREE.Object3D;
      if (n.k === 'chest') {
        const cm = chestModel(n.r ?? 0);
        obj = cm.root;
        n.lid = cm.lid;
        n.glow = cm.glow;
        obj.rotation.y = Math.atan2(-n.x, -n.z) + Math.PI;
      } else if (woodNode(n.k)) {
        // plantada na mata comum (vento, detalhe por distância, cartaz); aqui fica só o pivô que balança e cai
        obj = new THREE.Group();
        r();
        obj.userData.hidden = true;
        obj.visible = false;
        const wx = this.x + n.x;
        const wz = this.z + n.z;
        const y = n.y - 0.05;
        const q = 0.85 + ((n.id * 7) % 5) * 0.09;
        this.planted.set(n.id, n.k === 'palm' || n.k === 'tree' || n.k === 'bamboo' ? W.tree(this.biome, n.k === 'tree' ? n.tk! : n.k, wx, y, wz) : n.k === 'rock' ? W.low(n.id % 2 ? 'rock0' : 'rock1', wx, y, wz, q, rockC, this.up(n.x, n.z)) : W.low('berry', wx, y, wz, q, WHITE, undefined, fruitC));
      } else {
        let geo: THREE.BufferGeometry;
        if (n.k === 'ore') geo = ore ?? rockGeo(0.8);
        else if (n.k === 'pearl') geo = sb.pearl ??= oysterGeo();
        else geo = sb[n.k] ??= seabedGeo(n.k as 'seaweed');
        obj = new THREE.Mesh(geo, MAT.vc);
        obj.rotation.y = r() * Math.PI * 2;
        // desenhado junto com os outros (uma malha por ilha) até alguém mexer nele
        obj.visible = false;
        obj.userData.hidden = true;
      }
      obj.position.set(n.x, n.y - 0.05, n.z);
      this.group.add(obj);
      n.obj = obj;
    }
    this.batchDirty = true;
    this.rebuildBatch();
    // caverna
    if (c) {
      const cm = new THREE.Mesh(caveGeo(c.R, c.H, D.rock, c.gap, (dx, dz) => {
        // o rochedo gira com a porta: volta para as coordenadas da ilha
        const q = c.door;
        return this.hLocal(c.x + dx * Math.cos(q) - dz * Math.sin(q), c.z + dx * Math.sin(q) + dz * Math.cos(q)) - (c.y + 0.25);
      }), this.wood.f.low);
      cm.castShadow = cm.receiveShadow = true;
      cm.position.set(c.x, c.y + 0.25, c.z);
      cm.rotation.y = -c.door;
      this.group.add(cm);
      crystalMat ??= new THREE.MeshBasicMaterial({ vertexColors: true });
      const cr = new THREE.Mesh(caveCrystalsGeo(c.R, { ice: '#9af0ff', obsidian: '#c89aff', gold: '#ffe86a', iron: '#ffb08a' }[D.ore as string] ?? '#9af0ff'), crystalMat);
      cr.position.copy(cm.position).y -= 0.25;
      cr.rotation.y = cm.rotation.y;
      this.group.add(cr);
    }
    // naufrágio (malha única)
    if (this.wreck) {
      const wm = new THREE.Mesh(wreckGeo(), MAT.vc);
      wm.position.set(this.wreck.x, this.wreck.y - 0.25, this.wreck.z);
      wm.rotation.set(0.06, this.wreck.yaw, 0.2);
      this.group.add(wm);
    }
    // abrigo e as três tabuletas de pista
    if (this.shelter) {
      const s = this.shelter;
      const hm = new THREE.Mesh(shelterGeo(), MAT.vc);
      hm.position.set(s.x, s.y - 0.05, s.z);
      hm.rotation.y = s.yaw;
      hm.castShadow = true;
      this.group.add(hm);
      s.clues.forEach((c, i) => {
        const cm = new THREE.Mesh(clueGeo(i, s.code[i]), MAT.vc);
        cm.position.set(c.x, c.y - 0.1, c.z);
        cm.rotation.y = Math.atan2(c.x, c.z);
        this.group.add(cm);
      });
    }
    // vegetação baixa da mata comum: moita na borda da praia, samambaia na sombra das árvores, flor no aberto
    const dr = mulberry(this.seed * 6211 + 5);
    const cold = this.biome === 'snowy' || this.biome === 'volcanic';
    const flower = new THREE.Color({ tropical: '#ff8ac4', jungle: '#ff6a4a', rocky: '#ffd34a', mangrove: '#ffffff', snowy: '#bfe8ff', volcanic: '#ff7a2a', legend: '#c89aff', megaIsle: '#ffd34a', krakenIsle: '#c89aff' }[this.biome]);
    const trees = this.nodes.filter((n) => n.k === 'palm' || n.k === 'tree');
    const tc = new THREE.Color();
    const nd = Math.round([14, 26, 44, 60][tier] * big * big * (cold ? 0.35 : 1));
    for (let i = 0; i < nd; i++) {
      let lx: number;
      let lz: number;
      const near = trees.length > 0 && dr() < 0.45;
      if (near) {
        const q = trees[Math.floor(dr() * trees.length)];
        const a = dr() * Math.PI * 2;
        const d = 0.7 + dr() * 2.2;
        lx = q.x + Math.cos(a) * d;
        lz = q.z + Math.sin(a) * d;
      } else {
        const a = dr() * Math.PI * 2;
        const d = Math.sqrt(dr()) * R * 0.95;
        lx = Math.cos(a) * d;
        lz = Math.sin(a) * d;
      }
      const kk = dr();
      const sz = dr();
      const h = this.hLocal(lx, lz);
      if (h < 0.55 || !free(lx, lz, near ? 0.6 : 1)) continue;
      const v = 0.8 + sz * 0.35;
      const k = kk < 0.16 ? (kk < 0.08 ? 'rock0' : 'rock1') : cold ? 'bush1' : kk < 0.45 ? (near ? 'fern' : 'flower') : kk < 0.72 ? 'fern' : kk < 0.86 ? 'bush0' : 'bush1';
      if (k === 'rock0' || k === 'rock1') tc.copy(rockC).multiplyScalar(v);
      else if (k === 'flower') tc.copy(flower);
      else if (cold) tc.set(this.biome === 'snowy' ? '#8fa89a' : '#6a5844').multiplyScalar(v);
      else tc.set(k === 'fern' ? '#7fa045' : '#7c9a44').multiplyScalar(v);
      this.deco.push(W.low(k, this.x + lx, h - 0.03, this.z + lz, k === 'rock0' || k === 'rock1' ? 0.14 + sz * sz * 0.4 : 0.7 + sz * 0.6, tc, this.up(lx, lz)));
    }
  }
  /** plantados na mata comum: por nó (cai/colhe) e enfeites */
  private planted = new Map<number, number>();
  private deco: number[] = [];
  /** eixo do tronco do coqueiro `n` na altura `y` acima do pé: x, z = desvio; y = altura da copa */
  trunkAt(n: INode, y: number, out: THREE.Vector3): THREE.Vector3 {
    return this.wood.trunkAt(this.planted.get(n.id)!, y, out);
  }
  /** normal do chão, amaciada (pedra e moita assentam na encosta) */
  private up(lx: number, lz: number): THREE.Vector3 {
    const e = 0.6;
    return new THREE.Vector3(this.hLocal(lx - e, lz) - this.hLocal(lx + e, lz), 2 * e, this.hLocal(lx, lz - e) - this.hLocal(lx, lz + e)).normalize();
  }
  /** pegou/derrubou/abriu */
  /** árvores, pedras, moitas e coisas do fundo numa malha só (uma chamada de desenho por ilha em vez de dezenas).
   *  Quem leva machadada/é pego sai da malha e volta a ser um objeto solto (para balançar/cair). */
  private batch: THREE.Mesh | null = null;
  private batchDirty = false;
  private solo = new Set<number>();
  private rebuildBatch(): void {
    if (!this.batchDirty) return;
    this.batchDirty = false;
    const list: THREE.BufferGeometry[] = [];
    for (const n of this.nodes) {
      const o = n.obj as THREE.Mesh | undefined;
      if (!o || n.k === 'chest' || woodNode(n.k) || !n.alive || this.solo.has(n.id)) continue;
      list.push(o.geometry.clone().rotateY(o.rotation.y).translate(o.position.x, o.position.y, o.position.z));
    }
    let g: THREE.BufferGeometry | null = null;
    try {
      g = list.length ? merge(list) : null;
    } catch {
      g = null;
    }
    for (const q of list) q.dispose();
    if (this.batch) {
      this.group.remove(this.batch);
      this.batch.geometry.dispose();
      this.batch = null;
    }
    if (!g) {
      // não deu para juntar: volta ao jeito antigo (cada um por si)
      if (list.length) for (const n of this.nodes) if (n.obj && n.k !== 'chest' && !woodNode(n.k) && n.alive) this.unbatch(n, false);
      return;
    }
    this.batch = new THREE.Mesh(g, MAT.vc);
    this.batch.castShadow = true;
    this.batch.visible = this.detailOn;
    this.group.add(this.batch);
  }
  private unbatch(n: INode, dirty = true): void {
    if (n.k === 'chest' || this.solo.has(n.id) || !n.obj) return;
    this.solo.add(n.id);
    n.obj.userData.hidden = false;
    n.obj.visible = this.detailOn;
    const w = this.planted.get(n.id);
    if (w !== undefined) this.wood.loose(w, n.obj);
    else if (dirty) this.batchDirty = true;
  }
  kill(n: INode): void {
    n.alive = false;
    const o = n.obj;
    if (!o) return;
    if (n.k === 'bush') {
      // colheu: o mesmo arbusto continua ali, sem as frutas
      const id = this.planted.get(n.id)!;
      this.planted.set(n.id, this.wood.picked(id));
      return;
    }
    this.unbatch(n);
    if (n.k === 'chest') {
      // baú fica aberto
      const lid = n.lid;
      const t0 = performance.now();
      const open = () => {
        const k = Math.min(1, (performance.now() - t0) / 500);
        if (lid) lid.rotation.x = -k * 1.9;
        if (k < 1) requestAnimationFrame(open);
      };
      open();
      if (n.glow) n.glow.visible = false;
      return;
    }
    if (n.k === 'palm' || n.k === 'tree' || n.k === 'bamboo') {
      const t0 = performance.now();
      const fall = () => {
        const k = Math.min(1, (performance.now() - t0) / 900);
        o.rotation.z = k * k * 1.45;
        if (k < 1) requestAnimationFrame(fall);
        else {
          // fica um instante no chão e afunda devagar (não some de repente)
          const y0 = o.position.y;
          const t1 = performance.now();
          const sink = () => {
            const q = (performance.now() - t1 - 1400) / 1600;
            if (q > 0) o.position.y = y0 - q * 0.9;
            if (q < 1) requestAnimationFrame(sink);
            else {
              o.visible = false;
              o.userData.hidden = true;
            }
          };
          sink();
        }
      };
      fall();
    } else {
      o.visible = false;
      o.userData.hidden = true;
    }
  }
  /** detalhe ligado (nós, plantas, donos); longe só o chão (a mata comum cuida das árvores) */
  detailOn = true;
  detail(on: boolean): void {
    if (on === this.detailOn) return;
    this.detailOn = on;
    for (let i = 1; i < this.group.children.length; i++) {
      const ch = this.group.children[i];
      ch.visible = on && ch.userData.hidden !== true;
    }
    if (on) for (const n of this.nodes) if (n.obj && !n.alive && n.k !== 'chest') n.obj.visible = false;
  }
  hit(n: INode): void {
    const o = n.obj;
    if (!o) return;
    this.unbatch(n);
    const t0 = performance.now();
    const shake = () => {
      const k = (performance.now() - t0) / 250;
      o.rotation.x = Math.sin(k * 20) * 0.06 * (1 - k);
      if (k < 1) requestAnimationFrame(shake);
      else o.rotation.x = 0;
    };
    shake();
  }
  animate(time: number): void {
    if (this.batchDirty) this.rebuildBatch();
    for (const n of this.nodes) if (n.glow && n.alive) n.glow.scale.setScalar(1 + Math.sin(time * 3 + n.id) * 0.08);
  }
  nearest(wx: number, wz: number, wy: number, maxD: number, under: boolean | null): INode | null {
    let best: INode | null = null;
    let bd = maxD;
    for (const n of this.nodes) {
      if (!n.alive) continue;
      if (under !== null && underwaterNode(n.k) !== under) continue;
      const hy = n.k === 'palm' || n.k === 'tree' ? 1.2 : n.k === 'bamboo' ? 1 : 0.3;
      const d = Math.hypot(n.x + this.x - wx, n.z + this.z - wz, (n.y + hy - wy) * 0.6);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }
  dispose(): void {
    this.wood.remove(this.planted.values());
    this.wood.remove(this.deco);
    this.group.traverse((o) => {
      // malha solta de planta usa a geometria da mata
      if (o instanceof THREE.Mesh && o.geometry && !o.userData.shared) o.geometry.dispose();
    });
  }
}
function oysterGeo(): THREE.BufferGeometry {
  return merge([paintG(new THREE.SphereGeometry(0.28, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), '#8a8aa0'), paintG(new THREE.SphereGeometry(0.09, 8, 6).translate(0, 0.08, 0.05), '#f8f4ff'), paintG(new THREE.SphereGeometry(0.28, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(-0.9).translate(0, 0.05, -0.18), '#a8a0b8')]);
}
function paintG(g: THREE.BufferGeometry, col: string): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  const n = ng.getAttribute('position').count;
  const c = new THREE.Color(col);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!ng.getAttribute('uv')) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return ng;
}
