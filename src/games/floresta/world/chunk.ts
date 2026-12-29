/* ============================================================
 *  MUNDO ABERTO — um pedaço de 32×32 m: alturas (naturais + escavação),
 *  cores do chão misturadas por bioma, árvores, pedras, plantinhas.
 *  Malha com 3 níveis de detalhe + saia (sem frestas entre níveis),
 *  re-malha local em ~1 ms; heightfield do cannon-es atualizado no lugar.
 * ============================================================ */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CH, RES, VN, WATER_Y, RAIL_Z, ROAD_HALF, type Camp, type WorldGen } from './gen';
import type { CubTerrain } from './cubic';
import { hash2, vnoise } from './noise';
import { NL, TL, copySplat, lerpSplat, markSplat, setSplat, splatAttributes } from '../../../3d/nature/textures';
import { NB, WBIOMES, WSPECIES } from './biomes';

export const TREE_STRIDE = 8; // x, y, z, rotY, escala, espécie, rara, bioma
export const enum TState {
  Grown = 0,
  Stump = 1,
  Sapling = 2,
  Gone = 3,
}

const rgb = (hex: string): [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const BG = WBIOMES.map((b) => rgb(b.grass));
const BG2 = WBIOMES.map((b) => rgb(b.grass2));
const BD = WBIOMES.map((b) => rgb(b.dirt));
const BR = WBIOMES.map((b) => rgb(b.rock));
const SAND = rgb('#e8d49a');
const MUD = rgb('#6a5236');
const SNOW = rgb('#f4f8ff');
const DUG = rgb('#7a5434');
const RAIL_GRAVEL = rgb('#a89a88');
const DRY = rgb('#c9b25e');
/** grama de lâminas por bioma: [densidade 0..1, altura] (nevado = sem lâminas) */
const BGRASS: Record<string, [number, number]> = {
  bosque: [1, 1],
  nevado: [0, 0.6],
  tropical: [1, 1.2],
  cerejeiras: [0.9, 0.9],
  cogumelos: [0.75, 0.9],
  cristal: [0.5, 0.75],
  savana: [0.9, 1.45],
  pantano: [0.9, 1.25],
  deserto: [0.1, 0.8],
  outono: [0.85, 1],
  montanha: [0.45, 0.7],
  bambu: [0.95, 1.1],
};
/** camadas de textura por bioma: cobertura (onde tem grama) e terra (clareiras, escavação) */
const BCOVER: Record<string, number> = { bosque: TL.grass, nevado: TL.snow, tropical: TL.grass, cerejeiras: TL.grass, cogumelos: TL.grass, cristal: TL.snow, savana: TL.dryGrass, pantano: TL.grass, deserto: TL.sand, outono: TL.forestFloor, montanha: TL.dryGrass, bambu: TL.grass };
const BDIRT: Record<string, number> = { bosque: TL.dirt, nevado: TL.gravel, tropical: TL.redDirt, cerejeiras: TL.dirt, cogumelos: TL.mud, cristal: TL.gravel, savana: TL.redDirt, pantano: TL.mud, deserto: TL.redDirt, outono: TL.dirt, montanha: TL.gravel, bambu: TL.dirt };
const BCV = WBIOMES.map((b) => BCOVER[b.id] ?? TL.grass);
const BDT = WBIOMES.map((b) => BDIRT[b.id] ?? TL.dirt);
const _w = new Float32Array(NL);
const _sh2 = new Float32Array(4);
const BGK = WBIOMES.map((b) => (BGRASS[b.id] ?? [0.8, 1])[0]);
const BGH = WBIOMES.map((b) => (BGRASS[b.id] ?? [0.8, 1])[1]);
const _sh = new Float32Array(4);

/** índices compartilhados por nível de detalhe (grade + saia) */
const IDX = new Map<number, THREE.BufferAttribute>();
function indexFor(step: number): THREE.BufferAttribute {
  let a = IDX.get(step);
  if (a) return a;
  const n = RES / step + 1;
  const idx: number[] = [];
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a0 = j * n + i;
      const b0 = a0 + 1;
      const c0 = a0 + n;
      const d0 = c0 + 1;
      idx.push(a0, c0, b0, b0, c0, d0);
    }
  // saia: 4 bordas, cada vértice da borda ganha um "irmão" 3 m abaixo
  const base = n * n;
  const ring: number[] = [];
  for (let i = 0; i < n; i++) ring.push(i); // z0
  for (let j = 1; j < n; j++) ring.push(j * n + n - 1); // x1
  for (let i = n - 2; i >= 0; i--) ring.push((n - 1) * n + i); // z1
  for (let j = n - 2; j >= 1; j--) ring.push(j * n); // x0
  for (let r = 0; r < ring.length; r++) {
    const a0 = ring[r];
    const b0 = ring[(r + 1) % ring.length];
    const a1 = base + r;
    const b1 = base + ((r + 1) % ring.length);
    idx.push(a0, b0, a1, b0, b1, a1, a0, a1, b0, b0, a1, b1);
  }
  a = new THREE.BufferAttribute(new Uint16Array(idx), 1);
  IDX.set(step, a);
  return a;
}
function ringFor(step: number): Int32Array {
  const n = RES / step + 1;
  const ring: number[] = [];
  for (let i = 0; i < n; i++) ring.push(i);
  for (let j = 1; j < n; j++) ring.push(j * n + n - 1);
  for (let i = n - 2; i >= 0; i--) ring.push((n - 1) * n + i);
  for (let j = n - 2; j >= 1; j--) ring.push(j * n);
  return new Int32Array(ring);
}
const RINGS = new Map<number, Int32Array>();

const W = new Float32Array(NB);

export class Chunk {
  readonly x0: number;
  readonly z0: number;
  /** mundo de blocos: o chão é o topo das colunas de blocos (não a malha suave deste pedaço) */
  cub: CubTerrain | null = null;
  base = new Float32Array(VN * VN);
  h = new Float32Array(VN * VN);
  edit: Float32Array | null = null;
  /** cores misturadas: grama(3) grama2(3) terra(3) rocha(3) + tom (1) */
  col = new Float32Array(VN * VN * 13);
  /** natureza por vértice: densidade da grama do bioma, altura da grama, mancha seca (0..1), clareira de terra (0..1) */
  nat = new Float32Array(VN * VN * 4);
  /** textura: distribuição da cobertura por camada (NL por vértice) e camada de terra dominante */
  cov = new Float32Array(VN * VN * NL);
  dirtL = new Uint8Array(VN * VN);
  trees: Float32Array;
  nt = 0;
  tstate: Uint8Array;
  tgrow: Float32Array;
  thp: Float32Array;
  /** quem derrubou (0 natural, 1 jogador) — os ajudantes só carregam do jogador */
  rocks: Float32Array;
  nr = 0;
  deco: Float32Array;
  nd = 0;
  /** bioma dominante no centro */
  biome = 0;
  railK: number | null = null;
  camp: Camp | null = null;
  mesh: THREE.Mesh | null = null;
  /** mundo de blocos: há quanto tempo o chão espera ser refeito (−1 = em dia) */
  groundT = -1;
  lod = -1;
  body: CANNON.Body | null = null;
  private hfData: number[][] | null = null;
  /** modificado (salvar) */
  modified = false;
  /** árvores mudaram (refazer instâncias) */
  treesDirty = true;
  minY = 0;
  maxY = 0;
  /** menor altura natural (água) */
  minBase = 0;
  /** volume escavado (cavernas, túneis) — null = só heightfield */
  vol: import('./vox').VolChunk | null = null;
  /** malhas do volume cobrem a superfície (heightfield escondido) */
  volReady = false;
  /** tem boca de caverna/ravina natural */
  natVol = false;
  /** ilhas no céu sobre este pedaço (faixa de altura) */
  skyTop = -1e9;
  skyBot = 1e9;

  constructor(
    readonly cx: number,
    readonly cz: number,
  ) {
    this.x0 = cx * CH;
    this.z0 = cz * CH;
    this.trees = new Float32Array(72 * TREE_STRIDE);
    this.tstate = new Uint8Array(72);
    this.tgrow = new Float32Array(72);
    this.thp = new Float32Array(72);
    this.rocks = new Float32Array(8 * 5);
    this.deco = new Float32Array(40 * 6);
  }

  key(): string {
    return this.cx + ',' + this.cz;
  }

  private genRow = 0;
  private gMn = 1e9;
  private gMx = -1e9;

  generate(gen: WorldGen): void {
    while (!this.generateStep(gen, Infinity));
  }

  /**
   * Gera o pedaço aos poucos (linhas do relevo) até gastar budgetMs; devolve true quando
   * terminou. O streaming divide a geração entre quadros em vez de travar um quadro inteiro.
   */
  generateStep(gen: WorldGen, budgetMs: number): boolean {
    const t0 = performance.now();
    while (this.genRow < VN) {
      this.genRowAt(gen, this.genRow++);
      if (performance.now() - t0 > budgetMs) break;
    }
    if (this.genRow < VN) return false;
    this.finishGen(gen);
    return true;
  }

  private genRowAt(gen: WorldGen, j: number): void {
    const c = this.col;
    let mn = this.gMn;
    let mx = this.gMx;
    for (let i = 0; i < VN; i++) {
        const x = this.x0 + i;
        const z = this.z0 + j;
        const k = j * VN + i;
        const y = gen.height(x, z);
        this.base[k] = y;
        this.h[k] = y;
        if (y < mn) mn = y;
        if (y > mx) mx = y;
        gen.weights(x, z, W);
        let gr = 0, gg = 0, gb = 0, hr = 0, hg = 0, hb = 0, dr = 0, dg = 0, db = 0, rr = 0, rg = 0, rb = 0;
        for (let b = 0; b < NB; b++) {
          const w = W[b];
          if (w < 0.004) continue;
          gr += BG[b][0] * w; gg += BG[b][1] * w; gb += BG[b][2] * w;
          hr += BG2[b][0] * w; hg += BG2[b][1] * w; hb += BG2[b][2] * w;
          dr += BD[b][0] * w; dg += BD[b][1] * w; db += BD[b][2] * w;
          rr += BR[b][0] * w; rg += BR[b][1] * w; rb += BR[b][2] * w;
        }
        const o = k * 13;
        c[o] = gr; c[o + 1] = gg; c[o + 2] = gb;
        c[o + 3] = hr; c[o + 4] = hg; c[o + 5] = hb;
        c[o + 6] = dr; c[o + 7] = dg; c[o + 8] = db;
        c[o + 9] = rr; c[o + 10] = rg; c[o + 11] = rb;
        c[o + 12] = gen.tint(x, z);
        let gk = 0;
        let gh = 0;
        let bw = 0;
        let bd = 0;
        const co = k * NL;
        for (let b = 0; b < NB; b++) {
          gk += BGK[b] * W[b];
          gh += BGH[b] * W[b];
          this.cov[co + BCV[b]] += W[b];
          if (W[b] > bw) {
            bw = W[b];
            bd = BDT[b];
          }
        }
        this.dirtL[k] = bd;
        const n = k * 4;
        const s = gen.seed;
        this.nat[n] = gk;
        this.nat[n + 1] = gh;
        // manchas de capim seco e clareiras de terra (quebram o verde liso)
        const dry = vnoise(x / 23, z / 23, s + 90) * 0.7 + vnoise(x / 7, z / 7, s + 91) * 0.3;
        this.nat[n + 2] = Math.max(0, Math.min(1, (dry - 0.55) * 4));
        const dirt = vnoise(x / 13, z / 13, s + 92) * 0.75 + vnoise(x / 3.1, z / 3.1, s + 93) * 0.25;
        this.nat[n + 3] = Math.max(0, Math.min(1, (dirt - 0.71) * 6));
        if (this.cub) {
          // trilhas de bicho: fitas de terra batida que serpenteiam pela mata, com falhas
          const a = vnoise(x / 74, z / 74, s + 94) * 0.8 + vnoise(x / 19, z / 19, s + 95) * 0.2;
          const w = 0.011 + vnoise(x / 9, z / 9, s + 96) * 0.012;
          const on = Math.min(1, Math.max(0, (vnoise(x / 120, z / 120, s + 97) - 0.3) * 5));
          const p = (1 - Math.abs(a - 0.5) / w) * 1.6 * on;
          if (p > this.nat[n + 3]) this.nat[n + 3] = Math.min(1, p);
        }
      }
    this.gMn = mn;
    this.gMx = mx;
  }

  private finishGen(gen: WorldGen): void {
    const mn = this.gMn;
    const mx = this.gMx;
    this.minY = mn;
    this.maxY = mx;
    this.minBase = mn;
    this.biome = gen.weights(this.x0 + CH / 2, this.z0 + CH / 2, W);
    // trilho que cruza este pedaço
    const k = Math.round((this.z0 + CH / 2) / RAIL_Z);
    if (!this.cub && k * RAIL_Z >= this.z0 && k * RAIL_Z < this.z0 + CH) this.railK = k;
    // acampamento cujo centro está aqui
    for (let kk = k - 1; kk <= k + 1; kk++) {
      const j = Math.round((this.x0 + CH / 2) / 224);
      for (let jj = j - 1; jj <= j + 1; jj++) {
        const cp = gen.camp(jj, kk);
        if (cp && cp.x >= this.x0 && cp.x < this.x0 + CH && cp.z >= this.z0 && cp.z < this.z0 + CH) this.camp = cp;
      }
    }
    this.genContent(gen);
  }

  private genContent(gen: WorldGen): void {
    const s = gen.seed;
    const cub = this.cub;
    this.nt = 0;
    const cell = 4;
    for (let gj = 0; gj < CH / cell; gj++)
      for (let gi = 0; gi < CH / cell; gi++) {
        const wx = this.cx * 8 + gi;
        const wz = this.cz * 8 + gj;
        const r0 = hash2(wx, wz, s + 50);
        let x = this.x0 + gi * cell + 0.6 + hash2(wx, wz, s + 51) * (cell - 1.2);
        let z = this.z0 + gj * cell + 0.6 + hash2(wx, wz, s + 52) * (cell - 1.2);
        if (cub) {
          // no meio do bloco (o tronco não fica na emenda de dois cubos)
          x = Math.floor(x) + 0.5;
          z = Math.floor(z) + 0.5;
        }
        gen.weights(x, z, W);
        let dens = 0;
        for (let b = 0; b < NB; b++) dens += W[b] * WBIOMES[b].dens;
        // bosquezinhos: o ruído de densidade agrupa as árvores
        dens *= 0.45 + hash2(wx >> 2, wz >> 2, s + 53) * 1.1;
        if (r0 > dens) continue;
        const y = this.gAt(x - this.x0, z - this.z0);
        if (y < WATER_Y + 0.5 && !(W[7] > 0.5 && y > WATER_Y - 0.4)) continue;
        if (this.slope(x - this.x0, z - this.z0) > 0.85) continue;
        if (cub) {
          // clareira do começo livre (a naveta cai ali) e nada pendurado em boca de caverna
          if (Math.hypot(x, z - 14) < 13 || cub.holeNear(x, z) || !cub.plantOk(x, z)) continue;
        } else {
          const k = Math.round(z / RAIL_Z);
          if (Math.abs(z - k * RAIL_Z) < 9) continue;
          if (Math.hypot(x, z - 14) < 22) continue;
          if (Math.abs(x) < 30 && z > 34 && z < 58) continue; // garagem inicial
          const cp = gen.nearestCamp(x, z, 30);
          if (cp && Math.hypot(x - cp.x, z - cp.z) < 26) continue;
        }
        if (this.nt >= this.tstate.length) break;
        const { sp, b } = gen.pickSpecies(hash2(wx, wz, s + 54), hash2(wx, wz, s + 55), W);
        const q = hash2(wx, wz, s + 56);
        const rare = q < 0.018 ? 1 : q < 0.03 ? 2 : q < 0.042 ? 3 : 0;
        const o = this.nt * TREE_STRIDE;
        const T = this.trees;
        T[o] = x;
        T[o + 1] = y;
        T[o + 2] = z;
        T[o + 3] = hash2(wx, wz, s + 57) * Math.PI * 2;
        T[o + 4] = 0.8 + hash2(wx, wz, s + 58) * 0.45;
        T[o + 5] = sp;
        T[o + 6] = rare;
        T[o + 7] = b;
        this.tstate[this.nt] = TState.Grown;
        this.tgrow[this.nt] = 1;
        this.thp[this.nt] = WSPECIES[sp].hp * (rare ? 1.6 : 1);
        this.nt++;
      }
    // pedras
    this.nr = 0;
    const nr = Math.floor(hash2(this.cx, this.cz, s + 60) * 4);
    for (let i = 0; i < nr; i++) {
      const x = this.x0 + 2 + hash2(this.cx * 7 + i, this.cz, s + 61) * (CH - 4);
      const z = this.z0 + 2 + hash2(this.cx, this.cz * 7 + i, s + 62) * (CH - 4);
      const y = this.gAt(x - this.x0, z - this.z0);
      if (y < WATER_Y - 0.5 || (!cub && Math.abs(z - Math.round(z / RAIL_Z) * RAIL_Z) < 6)) continue;
      if (cub && (cub.holeNear(x, z) || Math.hypot(x, z - 14) < 8)) continue;
      const o = this.nr * 5;
      this.rocks[o] = x;
      this.rocks[o + 1] = y;
      this.rocks[o + 2] = z;
      this.rocks[o + 3] = 0.5 + hash2(i, this.cx + this.cz, s + 63) * 1.3;
      this.rocks[o + 4] = gen.weights(x, z, W);
      this.nr++;
    }
    // plantinhas e flores
    this.nd = 0;
    for (let i = 0; i < 40; i++) {
      const x = this.x0 + hash2(this.cx * 41 + i, this.cz, s + 70) * CH;
      const z = this.z0 + hash2(this.cx, this.cz * 41 + i, s + 71) * CH;
      const y = this.gAt(x - this.x0, z - this.z0);
      if (y < WATER_Y + 0.2) continue;
      // nada de moita/flor no leito da estrada nem no meio das trilhas de terra
      if (!cub && Math.abs(z - Math.round(z / RAIL_Z) * RAIL_Z) < ROAD_HALF + 1) continue;
      if (cub) {
        if (cub.holeNear(x, z) || !cub.plantOk(x, z)) continue;
      } else {
        const li = Math.round(x - this.x0);
        const lj = Math.round(z - this.z0);
        if (li >= 0 && lj >= 0 && li <= RES && lj <= RES && this.nat[(lj * VN + li) * 4 + 3] > 0.35) continue;
      }
      const b = gen.weights(x, z, W);
      if (hash2(i, this.cx - this.cz, s + 72) > WBIOMES[b].dens * 1.6 + 0.12) continue;
      const o = this.nd * 6;
      this.deco[o] = x;
      this.deco[o + 1] = y;
      this.deco[o + 2] = z;
      this.deco[o + 3] = 0.6 + hash2(i, this.cz, s + 73) * 0.7;
      this.deco[o + 4] = hash2(i, this.cx, s + 74) < 0.35 ? 1 : 0;
      this.deco[o + 5] = b;
      this.nd++;
    }
  }

  /** altura natural (sem escavação) bilinear */
  bAt(lx: number, lz: number): number {
    return this.interp(this.base, lx, lz);
  }
  /** altura usada para sortear árvores e enfeites (não muda: a ordem deles está nos mundos salvos) */
  private gAt(lx: number, lz: number): number {
    return this.cub ? this.cub.top(this.x0 + lx, this.z0 + lz) : this.interp(this.h, lx, lz);
  }
  /** relevo natural contínuo num canto da grade */
  vAt(i: number, j: number): number {
    return this.base[j * VN + i];
  }
  /** altura bilinear em coordenadas locais (0..CH) */
  hAt(lx: number, lz: number): number {
    if (this.cub) return this.cub.ground(this.x0 + lx, this.z0 + lz);
    return this.interp(this.h, lx, lz);
  }
  private interp(h: Float32Array, lx: number, lz: number): number {
    if (lx < 0) lx = 0;
    else if (lx > RES - 1e-4) lx = RES - 1e-4;
    if (lz < 0) lz = 0;
    else if (lz > RES - 1e-4) lz = RES - 1e-4;
    const i = Math.floor(lx);
    const j = Math.floor(lz);
    const fx = lx - i;
    const fz = lz - j;
    const k = j * VN + i;
    const a = h[k];
    const b = h[k + 1];
    const c = h[k + VN];
    const d = h[k + VN + 1];
    // mesma divisão em triângulos da malha (a,c,b)/(b,c,d)
    if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz;
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  slope(lx: number, lz: number): number {
    return Math.hypot(this.gAt(lx + 0.7, lz) - this.gAt(lx - 0.7, lz), this.gAt(lx, lz + 0.7) - this.gAt(lx, lz - 0.7)) / 1.4;
  }

  /** soma dy ao vértice (i,j) — chamado pelo editor do mundo */
  addH(i: number, j: number, dy: number, minY: number): void {
    const k = j * VN + i;
    if (!this.edit) this.edit = new Float32Array(VN * VN);
    let ny = this.h[k] + dy;
    if (ny < minY) ny = minY;
    this.edit[k] = ny - this.base[k];
    this.h[k] = ny;
    if (ny < this.minY) this.minY = ny;
    if (ny > this.maxY) this.maxY = ny;
    this.modified = true;
  }

  /* ------------------------------ malha ------------------------------ */

  /** mundo de blocos: bordas entre chão suave e célula em cubos (fecha o vão até o topo do bloco) */
  private holed = false;
  private lips: number[] = [];
  /** índice da grade sem as células que aparecem em cubos (nível 1); null = nenhuma */
  private open: Uint8Array | null = null;
  private holeIndex(ready: boolean): THREE.BufferAttribute | null {
    const cub = this.cub;
    this.lips.length = 0;
    if (!cub) return null;
    const mod = new Uint8Array(RES * RES);
    let any = false;
    const was = this.open;
    for (let j = 0; j < RES; j++)
      for (let i = 0; i < RES; i++) {
        const k = j * RES + i;
        // célula que acabou de virar cubo segue coberta pelo chão até a malha dela chegar
        if (!cub.natural(this.x0 + i, this.z0 + j) && (ready || was?.[k])) any = !!(mod[k] = 1);
      }
    this.open = any ? mod : null;
    // borda do pedaço encostada em célula mexida do vizinho também precisa do lábio
    let edge = false;
    for (let i = 0; i < RES && !edge; i++) edge = !cub.natural(this.x0 + i, this.z0 - 1) || !cub.natural(this.x0 + i, this.z0 + CH) || !cub.natural(this.x0 - 1, this.z0 + i) || !cub.natural(this.x0 + CH, this.z0 + i);
    if (!any && !edge) return null;
    const idx: number[] = [];
    const isMod = (i: number, j: number) => (i >= 0 && j >= 0 && i < RES && j < RES ? mod[j * RES + i] === 1 : !cub.natural(this.x0 + i, this.z0 + j));
    for (let j = 0; j < RES; j++)
      for (let i = 0; i < RES; i++) {
        if (mod[j * RES + i]) continue;
        const a = j * VN + i;
        idx.push(a, a + VN, a + 1, a + 1, a + VN, a + VN + 1);
        const s = cub.genTop(this.x0 + i, this.z0 + j);
        if (isMod(i - 1, j)) this.lips.push(a, a + VN, s);
        if (isMod(i + 1, j)) this.lips.push(a + VN + 1, a + 1, s);
        if (isMod(i, j - 1)) this.lips.push(a + 1, a, s);
        if (isMod(i, j + 1)) this.lips.push(a + VN, a + VN + 1, s);
      }
    const base = VN * VN;
    const ring = RINGS.get(1) ?? (RINGS.set(1, ringFor(1)), RINGS.get(1)!);
    for (let r = 0; r < ring.length; r++) {
      const q = (r + 1) % ring.length;
      idx.push(ring[r], ring[q], base + r, ring[q], base + q, base + r, ring[r], base + r, ring[q], ring[q], base + r, base + q);
    }
    const l0 = base + ring.length;
    for (let k = 0; k * 3 < this.lips.length; k++) {
      const v = l0 + k * 4;
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
    return new THREE.BufferAttribute(new Uint16Array(idx), 1);
  }
  private openAt(i: number, j: number): boolean {
    const o = this.open;
    if (!o) return false;
    for (let k = 0; k < 4; k++) {
      const x = i - (k & 1);
      const z = j - (k >> 1);
      if (x >= 0 && z >= 0 && x < RES && z < RES && o[z * RES + x]) return true;
    }
    return false;
  }
  /** pedaço com célula em cubos fica sempre no nível mais fino */
  get wantFine(): boolean {
    return this.holed;
  }

  buildMesh(step: number, mat: THREE.Material, ready = true): THREE.Mesh {
    const hole = this.holeIndex(ready);
    if (hole) step = 1;
    const n = RES / step + 1;
    const ring = RINGS.get(step) ?? (RINGS.set(step, ringFor(step)), RINGS.get(step)!);
    const nv = n * n + ring.length + (this.lips.length / 3) * 4;
    let m = this.mesh;
    if (!m || this.lod !== step || hole || this.holed) {
      if (m) m.geometry.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      splatAttributes(g, nv);
      g.setIndex(hole ?? indexFor(step));
      if (!m) {
        m = new THREE.Mesh(g, mat);
        m.matrixAutoUpdate = false;
        m.receiveShadow = true;
        this.mesh = m;
      } else m.geometry = g;
      this.lod = step;
    }
    this.holed = !!hole;
    this.fillMesh();
    return m;
  }

  /**
   * Cor do chão no vértice (i,j) com inclinação (dx,dz): grama ↔ grama2 pelo tom, manchas secas,
   * clareiras, rocha nas encostas, areia/lama na beira d'água, neve no alto, terra onde cavou,
   * cascalho no trilho. out = [r, g, b, grama 0..1] (grama = quanto cabe de lâminas aqui).
   */
  shadeAt(i: number, j: number, dx: number, dz: number, out: Float32Array, w: Float32Array | null = null): Float32Array {
    const k = j * VN + i;
    if (w) for (let l = 0; l < NL; l++) w[l] = this.cov[k * NL + l];
    const dl = this.dirtL[k];
    const col = this.col;
    const o = k * 13;
    const y = this.h[k];
    const tn = 0.3 + col[o + 12] * 0.4;
    let r = col[o] + (col[o + 3] - col[o]) * tn;
    let gg = col[o + 1] + (col[o + 4] - col[o + 1]) * tn;
    let b = col[o + 2] + (col[o + 5] - col[o + 2]) * tn;
    const na = k * 4;
    let grass = this.nat[na];
    // mancha seca: puxa para palha (menos nos biomas brancos/roxos — só escurece um pouco)
    const dry = this.nat[na + 2] * 0.45;
    if (dry > 0) {
      const L = (r + gg + b) / (DRY[0] + DRY[1] + DRY[2]);
      r += (DRY[0] * L - r) * dry;
      gg += (DRY[1] * L - gg) * dry;
      b += (DRY[2] * L - b) * dry;
      if (w && w[TL.grass] > 0.3) lerpSplat(w, TL.dryGrass, dry * 1.4);
    }
    // clareira de terra batida (pouca grama)
    const dt = this.nat[na + 3];
    if (dt > 0) {
      const s = dt * 0.75;
      r += (col[o + 6] * 1.05 - r) * s;
      gg += (col[o + 7] * 1.05 - gg) * s;
      b += (col[o + 8] * 1.05 - b) * s;
      grass *= Math.max(0, 1 - dt * 1.6); // trilha de terra: miolo sem lâminas
      if (w) lerpSplat(w, dl, s);
    }
    const sl = Math.sqrt(dx * dx + dz * dz);
    let rk = sl > 0.75 ? Math.min(1, (sl - 0.75) * 2.5) : 0;
    if (this.cub && rk < 1 && (sl > 0.4 || y > 30)) {
      // onde o bloco de cima é pedra, o chão mostra pedra
      const x = this.x0 + i;
      const z = this.z0 + j;
      const q = +this.cub.stony(x, z) + +this.cub.stony(x - 1, z) + +this.cub.stony(x, z - 1) + +this.cub.stony(x - 1, z - 1);
      rk = Math.max(rk, q / 4);
    }
    if (rk > 0) {
      r += (col[o + 9] - r) * rk;
      gg += (col[o + 10] - gg) * rk;
      b += (col[o + 11] - b) * rk;
      grass *= 1 - rk;
      if (w) lerpSplat(w, TL.stone, rk);
    }
    if (sl > 0.55) grass *= Math.max(0, 1 - (sl - 0.55) * 3);
    if (y > 34) {
      const s = Math.min(1, (y - 34) / 8) * (1 - rk * 0.6);
      r += (SNOW[0] - r) * s;
      gg += (SNOW[1] - gg) * s;
      b += (SNOW[2] - b) * s;
      grass *= 1 - s;
      if (w) lerpSplat(w, TL.snow, s);
    }
    const by = this.base[k];
    if (by < WATER_Y + 1.1 && y > by - 1) {
      const s = Math.min(1, (WATER_Y + 1.1 - by) / 0.8);
      const sand = col[o + 1] > col[o] * 1.4 && col[o + 2] < 0.3 ? MUD : SAND;
      r += (sand[0] - r) * s;
      gg += (sand[1] - gg) * s;
      b += (sand[2] - b) * s;
      grass *= 1 - s;
      if (w) lerpSplat(w, sand === MUD ? TL.mud : TL.sand, s);
    }
    if (y < WATER_Y + 0.15) grass = 0;
    const ed = this.edit;
    if (ed && ed[k] !== 0) {
      const e = ed[k];
      const s = Math.min(1, Math.abs(e) * 1.5);
      const tgt = e < -1.4 ? col.subarray(o + 9, o + 12) : DUG;
      r += (tgt[0] - r) * s;
      gg += (tgt[1] - gg) * s;
      b += (tgt[2] - b) * s;
      grass *= 1 - Math.min(1, s * 2);
      if (w) lerpSplat(w, e < -1.4 ? TL.stone : dl === TL.gravel ? TL.dirt : dl, s);
    }
    if (this.railK !== null) {
      const d = Math.abs(this.z0 + j - this.railK * RAIL_Z);
      // a borda nítida é pintada por pixel no shader (strips); aqui só o miolo + nenhuma grama na faixa toda
      if (d < ROAD_HALF + 0.9) grass = 0;
      if (d < ROAD_HALF - 0.6) {
        const s = 0.85;
        r += (RAIL_GRAVEL[0] - r) * s;
        gg += (RAIL_GRAVEL[1] - gg) * s;
        b += (RAIL_GRAVEL[2] - b) * s;
        if (w) lerpSplat(w, TL.gravel, s);
      }
    }
    // variação suave (sem o padrão listrado) + oclusão "assada" nos vales/buracos (como o AO por vértice do Minecraft)
    const H = this.cub ? this.base : this.h;
    const i0 = i > 1 ? i - 2 : 0;
    const i1 = i < RES - 1 ? i + 2 : RES;
    const j0 = j > 1 ? j - 2 : 0;
    const j1 = j < RES - 1 ? j + 2 : RES;
    const lap = (H[j * VN + i0] + H[j * VN + i1] + H[j0 * VN + i] + H[j1 * VN + i]) * 0.25 - H[k];
    const ao = lap > 0 ? 1 - Math.min(0.28, lap * 0.3) : 1 + Math.min(0.05, -lap * 0.05);
    const sh = (0.95 + hash2(this.x0 + i, this.z0 + j, 7) * 0.07) * ao;
    out[0] = r * sh;
    out[1] = gg * sh;
    out[2] = b * sh;
    out[3] = grass;
    return out;
  }
  /** cor do chão + quanto cabe de grama no vértice (i,j), com a inclinação local */
  grassAt(i: number, j: number, out: Float32Array): number {
    const h = this.cub ? this.base : this.h;
    const hl = h[j * VN + Math.max(0, i - 1)];
    const hr = h[j * VN + Math.min(RES, i + 1)];
    const hd = h[Math.max(0, j - 1) * VN + i];
    const hu = h[Math.min(RES, j + 1) * VN + i];
    const dx = (hr - hl) / (i > 0 && i < RES ? 2 : 1);
    const dz = (hu - hd) / (j > 0 && j < RES ? 2 : 1);
    return this.shadeAt(i, j, dx, dz, out)[3];
  }
  /** pesos das texturas do chão no vértice (i,j) em w (NL) */
  splatAt(i: number, j: number, w: Float32Array): Float32Array {
    const h = this.cub ? this.base : this.h;
    const hl = h[j * VN + Math.max(0, i - 1)];
    const hr = h[j * VN + Math.min(RES, i + 1)];
    const hd = h[Math.max(0, j - 1) * VN + i];
    const hu = h[Math.min(RES, j + 1) * VN + i];
    this.shadeAt(i, j, (hr - hl) / (i > 0 && i < RES ? 2 : 1), (hu - hd) / (j > 0 && j < RES ? 2 : 1), _sh2, w);
    return w;
  }
  /** altura da grama de lâminas no vértice (multiplicador do bioma; mais baixa nas manchas secas) */
  grassH(i: number, j: number): number {
    const na = (j * VN + i) * 4;
    return this.nat[na + 1] * (1 - this.nat[na + 2] * 0.3);
  }

  /** reescreve posições/normais/cores no lugar (sem alocar) */
  fillMesh(): void {
    const m = this.mesh!;
    const step = this.lod;
    const n = RES / step + 1;
    const g = m.geometry;
    const P = (g.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
    const N = (g.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array;
    const C = (g.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;
    const h = this.h;
    // inclinação e cor pelo relevo natural: um buraco ao lado não vira paredão de pedra
    const hs = this.cub ? this.base : h;
    const SP = splatAttributes(g, (g.getAttribute('position') as THREE.BufferAttribute).count);
    for (let jj = 0; jj < n; jj++)
      for (let ii = 0; ii < n; ii++) {
        const i = ii * step;
        const j = jj * step;
        const k = j * VN + i;
        const v = jj * n + ii;
        // cubo novo ainda sem malha: o chão cobre a célula na altura natural até ele chegar
        // (nem afunda no buraco, nem sobe a parede recém-construída como um pano de grama)
        const y = this.cub && (h[k] < hs[k] - 0.6 || h[k] > hs[k] + 1.2) && !this.openAt(i, j) ? hs[k] : h[k];
        P[v * 3] = this.x0 + i;
        P[v * 3 + 1] = y;
        P[v * 3 + 2] = this.z0 + j;
        const hl = hs[j * VN + Math.max(0, i - 1)];
        const hr = hs[j * VN + Math.min(RES, i + 1)];
        const hd = hs[Math.max(0, j - 1) * VN + i];
        const hu = hs[Math.min(RES, j + 1) * VN + i];
        const dx = (hr - hl) / (i > 0 && i < RES ? 2 : 1);
        const dz = (hu - hd) / (j > 0 && j < RES ? 2 : 1);
        const il = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
        N[v * 3] = -dx * il;
        N[v * 3 + 1] = il;
        N[v * 3 + 2] = -dz * il;
        this.shadeAt(i, j, dx, dz, _sh, _w);
        setSplat(SP, v, _w);
        C[v * 3] = _sh[0];
        C[v * 3 + 1] = _sh[1];
        C[v * 3 + 2] = _sh[2];
      }
    const base = n * n;
    const ring = RINGS.get(step)!;
    for (let r = 0; r < ring.length; r++) {
      const s = ring[r];
      const d = base + r;
      P[d * 3] = P[s * 3];
      // encostado em buraco: sem saia (ela apareceria dentro dele)
      const wx = P[s * 3];
      const wz = P[s * 3 + 2];
      P[d * 3 + 1] = P[s * 3 + 1] - (this.cub && step === 1 && (this.cub.nearMod(wx, wz) || this.cub.nearMod(wx + 1, wz) || this.cub.nearMod(wx, wz + 1) || this.cub.nearMod(wx + 1, wz + 1) || this.cub.nearMod(wx - 1, wz) || this.cub.nearMod(wx, wz - 1)) ? 0 : 3);
      P[d * 3 + 2] = P[s * 3 + 2];
      N[d * 3] = N[s * 3];
      N[d * 3 + 1] = N[s * 3 + 1];
      N[d * 3 + 2] = N[s * 3 + 2];
      copySplat(SP, s, d);
      C[d * 3] = C[s * 3] * 0.8;
      C[d * 3 + 1] = C[s * 3 + 1] * 0.8;
      C[d * 3 + 2] = C[s * 3 + 2] * 0.8;
    }
    // lábios: da borda do chão suave até o topo do bloco natural, cor de terra
    const l0 = base + ring.length;
    const L = this.lips;
    for (let k = 0; k * 3 < L.length; k++) {
      const a = L[k * 3];
      const b = L[k * 3 + 1];
      const y = L[k * 3 + 2];
      const nx = P[b * 3 + 2] - P[a * 3 + 2];
      const nz = P[a * 3] - P[b * 3];
      _w.fill(0);
      _w[this.dirtL[a]] = 1;
      const o = a * 13;
      for (let q = 0; q < 4; q++) {
        const s = q & 1 ? b : a;
        const v = l0 + k * 4 + q;
        P[v * 3] = P[s * 3];
        P[v * 3 + 1] = q < 2 ? P[s * 3 + 1] : Math.min(y, P[s * 3 + 1]);
        P[v * 3 + 2] = P[s * 3 + 2];
        N[v * 3] = -nx;
        N[v * 3 + 1] = 0;
        N[v * 3 + 2] = -nz;
        setSplat(SP, v, _w);
        C[v * 3] = this.col[o + 6] * 0.9;
        C[v * 3 + 1] = this.col[o + 7] * 0.9;
        C[v * 3 + 2] = this.col[o + 8] * 0.9;
      }
    }
    (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    markSplat(g);
    if (!g.boundingSphere) g.boundingSphere = new THREE.Sphere();
    const cy = (this.minY + this.maxY) / 2;
    g.boundingSphere.center.set(this.x0 + CH / 2, cy, this.z0 + CH / 2);
    g.boundingSphere.radius = Math.hypot(CH * 0.71, (this.maxY - this.minY) / 2 + 3);
    if (!g.boundingBox) g.boundingBox = new THREE.Box3();
    g.boundingBox.min.set(this.x0, this.minY - 3, this.z0);
    g.boundingBox.max.set(this.x0 + CH, this.maxY, this.z0 + CH);
  }

  /* ------------------------------ física ------------------------------ */

  makeBody(mat: CANNON.Material, group: number): CANNON.Body {
    const data: number[][] = [];
    for (let i = 0; i < VN; i++) {
      const row: number[] = [];
      for (let j = 0; j < VN; j++) row.push(this.h[(RES - j) * VN + i]);
      data.push(row);
    }
    this.hfData = data;
    const shape = new CANNON.Heightfield(data, { elementSize: 1 });
    const body = new CANNON.Body({ mass: 0, material: mat, collisionFilterGroup: group });
    body.addShape(shape);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.position.set(this.x0, 0, this.z0 + CH);
    this.body = body;
    return body;
  }
  /** copia as alturas para o heightfield (depois de escavar) */
  syncBody(): void {
    const b = this.body;
    const d = this.hfData;
    if (!b || !d) return;
    for (let i = 0; i < VN; i++) for (let j = 0; j < VN; j++) d[i][j] = this.h[(RES - j) * VN + i];
    const s = b.shapes[0] as CANNON.Heightfield;
    s.updateMinValue();
    s.updateMaxValue();
    s.update();
    s.updateBoundingSphereRadius();
    b.updateBoundingRadius();
    b.aabbNeedsUpdate = true;
  }
  dropBody(): void {
    this.body = null;
    this.hfData = null;
  }

  /* ------------------------------ salvar ------------------------------ */

  /** escavação quantizada (int8, 0.25 m) em base64 */
  encodeEdit(): string {
    if (!this.edit) return '';
    let s = '';
    let any = false;
    for (let k = 0; k < VN * VN; k++) {
      const q = Math.max(-127, Math.min(127, Math.round(this.edit[k] * 4)));
      if (q) any = true;
      s += String.fromCharCode(q & 255);
    }
    return any ? btoa(s) : '';
  }
  decodeEdit(b64: string): void {
    try {
      const s = atob(b64);
      if (s.length !== VN * VN) return;
      this.edit = new Float32Array(VN * VN);
      for (let k = 0; k < VN * VN; k++) {
        let q = s.charCodeAt(k);
        if (q > 127) q -= 256;
        this.edit[k] = q / 4;
        this.h[k] = this.base[k] + this.edit[k];
        if (this.h[k] < this.minY) this.minY = this.h[k];
        if (this.h[k] > this.maxY) this.maxY = this.h[k];
      }
      // árvores sobre buracos acompanham o chão
      for (let i = 0; i < this.nt; i++) {
        const o = i * TREE_STRIDE;
        this.trees[o + 1] = this.hAt(this.trees[o] - this.x0, this.trees[o + 2] - this.z0);
      }
    } catch {
      /* dado ruim: ignora */
    }
  }
}
