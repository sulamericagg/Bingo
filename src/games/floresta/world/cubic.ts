/* ============================================================
 *  MUNDO DE BLOCOS — terreno em cubos na grade (mundos novos).
 *  O relevo natural (gen.height, contínuo) vira colunas de blocos de 1 m:
 *  grama/areia/neve em cima, terra, pedra, pedra funda, rocha-mãe; cavernas
 *  (túneis e salões), ravinas e veios de minério por profundidade.
 *  Tudo fica no BlockWorld (pedaços 16³, malha no Worker): cavar e construir
 *  encaixam na mesma grade, a marca de quebrar fica presa no bloco.
 *
 *  - colunas de 16×16 geradas em volta do jogador com orçamento por quadro;
 *    só a faixa perto da superfície (+ o que está perto do jogador no subsolo);
 *  - o save guarda só os pedaços MEXIDOS (RLE); o resto é gerado de novo;
 *  - alturas (topo da coluna) em cache para andar, bichos, árvores e física.
 *  Mundos antigos (sem gen.cubic) não passam por aqui.
 * ============================================================ */
import { hexLin, TILES } from './content/blocks/registry';
import { BLOCKS, BlockStore, blockNum, chunkKey, type BlockChunk, type BlockWorld } from './content/blocks';
import { fbm, hash2, vnoise } from './noise';
import { NB, WBIOMES } from './biomes';
import { CAMP_OFF, CH, WATER_Y, type WorldGen } from './gen';
import { BED_Y, M, hash3, noise3 } from './vox';

export const CS = 16;
const C2 = CS * CS;
const BED_CY = Math.floor(BED_Y / CS); // -4
const TOP_CY = 7; // até y = 127

const fdiv = (a: number) => Math.floor(a / CS);

/* ------------------------------ blocos usados pelo gerador ------------------------------ */
const N = (id: string) => blockNum(id);
const B_GRAMA = N('grama');
const B_TERRA = N('terra');
const B_AREIA = N('areia');
const B_AREIA_D = N('areia_dourada') || B_AREIA;
const B_ARENITO = N('arenito') || N('pedra');
const B_NEVE = N('neve');
const B_GRAMA_SECA = N('grama_seca') || B_GRAMA;
const B_GRAMA_LILAS = N('grama_lilas') || B_GRAMA;
const B_GRAMA_ORV = N('grama_orvalho') || B_GRAMA;
const B_TURFA = N('turfa') || B_TERRA;
const B_LAMA = N('lama') || B_TERRA;
const B_ARGILA = N('argila') || B_TERRA;
const B_CASCALHO = N('cascalho') || N('pedra');
const B_PEDRA = N('pedra');
const B_FUNDA = N('pedra_funda') || B_PEDRA;
const B_MAE = N('rocha_mae') || B_PEDRA;
const B_BRASA = N('rocha_brasa') || B_FUNDA;
const ORE_SHALLOW: Record<number, number> = { [M.Carvao]: N('min_carvao'), [M.Cobre]: N('min_cobre'), [M.Ferro]: N('min_ferro'), [M.Prata]: N('min_prata'), [M.Ouro]: N('min_ouro'), [M.Cristal]: N('min_cristal'), [M.Gema]: N('min_gema') };
const ORE_DEEP: Record<number, number> = { ...ORE_SHALLOW, [M.Cobre]: N('min_cobre_fundo') || N('min_cobre'), [M.Ferro]: N('min_ferro_fundo') || N('min_ferro'), [M.Ouro]: N('min_ouro_fundo') || N('min_ouro') };
/** material, yMax, yMin, peso (mesma tabela do subsolo antigo) */
const ORE_TAB: [number, number, number, number][] = [
  [M.Carvao, 60, -34, 4],
  [M.Cobre, 10, -42, 3],
  [M.Ferro, -8, -58, 3],
  [M.Prata, -26, -64, 2],
  [M.Ouro, -36, -64, 1.4],
  [M.Cristal, -30, -64, 1],
  [M.Gema, -46, -64, 0.5],
];

/** tipo de superfície da coluna */
const enum K {
  Grama = 0,
  Areia = 1,
  Neve = 2,
  Seca = 3,
  Lilas = 4,
  Orvalho = 5,
  Turfa = 6,
  Pedra = 7,
  Cascalho = 8,
  Deserto = 9,
  Lama = 10,
  Argila = 11,
}
const TOP_OF = [B_GRAMA, B_AREIA, B_NEVE, B_GRAMA_SECA, B_GRAMA_LILAS, B_GRAMA_ORV, B_TURFA, B_PEDRA, B_CASCALHO, B_AREIA_D, B_LAMA, B_ARGILA];
/** bioma (índice de WBIOMES) → superfície */
const BIO_K: Record<string, K> = { bosque: K.Grama, nevado: K.Neve, tropical: K.Grama, cerejeiras: K.Grama, cogumelos: K.Lilas, cristal: K.Orvalho, savana: K.Seca, pantano: K.Turfa, deserto: K.Deserto, outono: K.Seca, montanha: K.Grama, bambu: K.Grama };
const BK = WBIOMES.map((b) => BIO_K[b.id] ?? K.Grama);
const BIO_MONT = WBIOMES.findIndex((b) => b.id === 'montanha');

/** blocos com colisão / que deixam a grama de lâminas crescer em cima / material para sons e partículas */
const SOLID = new Uint8Array(BLOCKS.length);
const GRASSY = new Uint8Array(BLOCKS.length);
const MAT = new Uint8Array(BLOCKS.length);
const TIER = new Uint8Array(BLOCKS.length);
/** cor média de verdade do topo de cada bloco. `colTop` é só o multiplicador da textura (branco quando ela já tem cor): usado na lâmina, deixava a grama branca */
const TOP_RGB = BLOCKS.map((b) => {
  const q = TILES[b.tiles.top];
  const a = hexLin(q.a);
  const d = hexLin(q.b ?? q.a);
  const m = b.colTop;
  return [0, 1, 2].map((i) => (a[i] * 0.72 + d[i] * 0.28) * (b.tint ? m[i] : 1));
});
for (const b of BLOCKS) {
  SOLID[b.num] = b.num > 0 && b.solid ? 1 : 0;
  GRASSY[b.num] = /^grama/.test(b.id) ? 1 : 0;
  TIER[b.num] = Math.min(255, b.tier);
  MAT[b.num] =
    b.num === 0
      ? M.Air
      : GRASSY[b.num]
        ? M.Topo
        : b.cat === 'solo'
          ? /argila/.test(b.id)
            ? M.Argila
            : M.Terra
          : b.cat === 'areia'
            ? M.Areia
            : b.cat === 'gelo'
              ? M.Neve
              : b.id === 'rocha_mae'
                ? M.RochaMae
                : b.id === 'pedra_funda'
                  ? M.Funda
                  : M.Pedra;
}
const W = new Float32Array(NB);
/** natTop: coluna que aparece em cubos */
export const NOT_NAT = -32768;

interface Col {
  cx: number;
  cz: number;
  /** superfície natural: sólido para y < surf */
  surf: Int16Array;
  kind: Uint8Array;
  /** topo atual (bloco sólido mais alto + 1) — só vale com gen = true */
  top: Int16Array;
  mn: number;
  mx: number;
  /** faixa de pedaços gerada (cy), inclusive */
  y0: number;
  y1: number;
  gen: boolean;
  /** célula mexida (cavada, com bloco em cima, grota): sai do chão suave e aparece em cubos. null = nenhuma */
  mod: Uint8Array | null;
  /** bocas de caverna (0..1) e ravina (distância; ≤ 0 = dentro) por célula — só quando gera */
  mouth: Float32Array | null;
  rav: Float32Array | null;
  /** último quadro em que foi consultada (limpeza do cache) */
  used: number;
}

/** espiral de colunas (mais perto primeiro) */
const RING: [number, number][] = [];
for (let dz = -12; dz <= 12; dz++) for (let dx = -12; dx <= 12; dx++) RING.push([dx, dz]);
RING.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));

/** bocas de caverna abertas na superfície (poços): desligadas */
const MOUTHS_OFF = true;

export class CubTerrain {
  blocks: BlockWorld | null = null;
  private store: BlockStore | null = null;
  private cols = new Map<string, Col>();
  /** pedaços mexidos que saíram da memória (ou vieram do save): chave cx,cy,cz → RLE */
  readonly saved = new Map<string, Uint8Array>();
  /** raio de colunas com malha */
  R: number;
  /** ms por quadro para gerar */
  budgetMs: number;
  private frame = 0;
  /** pedaços de 32 m cujo topo mudou (física/grama) */
  private dirty32 = new Set<string>();
  /** o motor refaz o chão físico e a grama do pedaço de 32 m (cx32, cz32) */
  onTops: ((cx32: number, cz32: number) => void) | null = null;
  /** um pedaço editado voltou do save (os circuitos procuram as peças dele) */
  onRestored: ((ch: BlockChunk) => void) | null = null;
  /** trocar um bloco passando pelo jogo (rede, save); sem isso mexe direto */
  setHook: ((x: number, y: number, z: number, num: number) => void) | null = null;
  /** bloco arrancado por explosão/máquina (o jogo solta os itens) */
  dropHook: ((num: number, x: number, y: number, z: number) => void) | null = null;
  private hf = new Float32Array(C2);
  readonly stats = { cols: 0, chunks: 0, genMs: 0, lastGenMs: 0, maxGenMs: 0 };
  private flat: boolean;

  constructor(
    readonly gen: WorldGen,
    tier: number,
  ) {
    this.R = [5, 5, 7, 8][tier] ?? 6;
    this.budgetMs = [3, 4, 5, 6][tier] ?? 4;
    this.flat = gen.o.type === 'plano';
  }

  /** distância (m) até onde há blocos com malha — neblina e árvores param aqui */
  get viewDist(): number {
    return (this.R - 0.75) * CS;
  }

  attach(b: BlockWorld): void {
    this.blocks = b;
    this.store = b.store;
    b.flatNat = true;
    b.gate = (c) => this.ready(c.cx, c.cz);
    b.store.onSet = (x, y, z, num, meta, ch, i) => {
      // diferença em relação ao terreno gerado (é o que vai para o save)
      if (ch.diff === undefined) ch.diff = new Map();
      if (ch.diff) {
        ch.diff.set(i, num | (meta << 16));
        if (ch.diff.size > DIFF_MAX) ch.diff = null;
      }
      this.onSet(x, y, z, num);
    };
    b.store.natTop = (x, z) => this.natTop(x, z);
    b.store.onMissing = (cx, cy, cz) => this.ensure(cx, cz, cy);
    b.store.missing = (cx, cy, cz) => {
      const c = this.cols.get(cx + ',' + cz);
      return c && c.gen && cy < c.y0 && cy * CS < c.mn - 4 ? B_PEDRA : 0;
    };
  }

  /* ------------------------------ colunas / superfície ------------------------------ */

  private col(cx: number, cz: number): Col {
    const k = cx + ',' + cz;
    let c = this.cols.get(k);
    if (c) {
      c.used = this.frame;
      return c;
    }
    const surf = new Int16Array(C2);
    const kind = new Uint8Array(C2);
    const hf = this.hf;
    const g = this.gen;
    const s = g.seed;
    let mn = 1e9;
    let mx = -1e9;
    for (let lz = 0; lz < CS; lz++)
      for (let lx = 0; lx < CS; lx++) {
        const h = g.height(cx * CS + lx + 0.5, cz * CS + lz + 0.5);
        const S = Math.round(h);
        hf[lz * CS + lx] = h;
        surf[lz * CS + lx] = S;
        if (S < mn) mn = S;
        if (S > mx) mx = S;
      }
    for (let lz = 0; lz < CS; lz++)
      for (let lx = 0; lx < CS; lx++) {
        const i = lz * CS + lx;
        const S = surf[i];
        const h = hf[i];
        const x = cx * CS + lx;
        const z = cz * CS + lz;
        // manchas de ~6 m com borda irregular: fronteira de bioma e de material sai em "ilhas", nunca
        // em linha reta nem em chuvisco de blocos soltos
        const pn = vnoise(x / 6.5, z / 6.5, s + 803) * 0.8 + hash2(x, z, s + 801) * 0.2;
        g.weights(x + 0.5, z + 0.5, W);
        let r = pn;
        let b = 0;
        for (let q = 0; q < NB; q++) {
          if (W[q] <= 0) continue;
          r -= W[q];
          b = q;
          if (r <= 0) break;
        }
        let k: K = BK[b];
        // inclinação (vizinhos dentro da coluna; a borda repete)
        const sx = Math.abs(hf[lz * CS + Math.min(CS - 1, lx + 1)] - hf[lz * CS + Math.max(0, lx - 1)]);
        const sz = Math.abs(hf[Math.min(CS - 1, lz + 1) * CS + lx] - hf[Math.max(0, lz - 1) * CS + lx]);
        if (h < 1.35 + (pn - 0.5) * 0.5) k = k === K.Turfa ? K.Lama : k === K.Neve ? K.Cascalho : k === K.Deserto ? K.Deserto : S < -3 && pn > 0.66 ? K.Argila : K.Areia;
        else if (h > 60 + pn * 8) k = K.Neve;
        else if (sx + sz > 3.6 + pn || (b === BIO_MONT && h > 38 + pn * 10)) k = K.Pedra;
        kind[i] = k;
      }
    c = { cx, cz, surf, kind, top: new Int16Array(C2), mn, mx, y0: 0, y1: -1, gen: false, mod: null, mouth: null, rav: null, used: this.frame };
    this.cols.set(k, c);
    this.pkX = 1e9;
    return c;
  }

  /** superfície natural (sólido abaixo dela) — sem cavernas nem obras */
  genTop(x: number, z: number): number {
    const cx = fdiv(x);
    const cz = fdiv(z);
    return this.col(cx, cz).surf[(Math.floor(z) - cz * CS) * CS + (Math.floor(x) - cx * CS)];
  }
  /** topo atual da coluna (bloco sólido mais alto + 1) */
  top(x: number, z: number): number {
    const cx = fdiv(x);
    const cz = fdiv(z);
    const c = this.col(cx, cz);
    const i = (Math.floor(z) - cz * CS) * CS + (Math.floor(x) - cx * CS);
    return c.gen ? c.top[i] : c.surf[i];
  }
  /* ------------------------------ chão suave por cima da grade ------------------------------ */

  /** altura natural num canto inteiro da grade (o motor lê do pedaço já gerado; senão, do gerador) */
  baseV: ((x: number, z: number) => number) | null = null;
  /** a superfície desta coluna é a natural? (ninguém cavou nem construiu: aparece como chão suave) */
  natural(x: number, z: number): boolean {
    const cx = fdiv(x);
    const cz = fdiv(z);
    // coluna que ainda não existe é natural (não vale a pena criá-la só para perguntar)
    if (cx !== this.pkX || cz !== this.pkZ) {
      this.pkX = cx;
      this.pkZ = cz;
      this.pk = this.cols.get(cx + ',' + cz);
    }
    const m = this.pk?.mod;
    return !m || !m[(Math.floor(z) - cz * CS) * CS + (Math.floor(x) - cx * CS)];
  }
  private pk: Col | undefined;
  private pkX = 1e9;
  private pkZ = 1e9;
  /** altura natural da coluna para a malha dos cubos, ou NOT_NAT se ela aparece em cubos */
  natTop(x: number, z: number): number {
    return this.natural(x, z) ? this.genTop(x, z) : NOT_NAT;
  }
  /**
   * Altura do chão suave no canto (x,z) da grade: o relevo contínuo; encostado numa célula mexida sobe até o
   * bloco natural mais alto do canto, para a borda do buraco (ou a base da parede) fechar certinho nos cubos.
   */
  groundV(x: number, z: number): number {
    let mods = 0;
    let hi = -1e9;
    let top = -1e9;
    for (let k = 0; k < 4; k++) {
      const X = x - (k & 1);
      const Z = z - (k >> 1);
      if (this.natural(X, Z)) hi = Math.max(hi, this.genTop(X, Z));
      else {
        mods++;
        top = Math.max(top, this.top(X, Z));
      }
    }
    if (!mods) return this.baseV ? this.baseV(x, z) : this.gen.height(x, z);
    return mods === 4 ? top : hi;
  }
  /** altura em que se pisa em (x,z): chão suave (mesmos triângulos da malha) ou topo do bloco */
  ground(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (!this.natural(ix, iz)) return this.top(ix, iz);
    const fx = x - ix;
    const fz = z - iz;
    const b = this.groundV(ix + 1, iz);
    const c = this.groundV(ix, iz + 1);
    if (fx + fz <= 1) {
      const a = this.groundV(ix, iz);
      return a + (b - a) * fx + (c - a) * fz;
    }
    const d = this.groundV(ix + 1, iz + 1);
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  /** algum canto desta célula encosta em célula mexida? */
  nearMod(x: number, z: number): boolean {
    return !this.natural(x, z) || !this.natural(x - 1, z) || !this.natural(x, z - 1) || !this.natural(x - 1, z - 1);
  }
  /** reconfere se a célula é natural; mudou → refaz as malhas dos cubos em volta */
  private checkMod(c: Col, i: number, quiet = false): boolean {
    const x = c.cx * CS + (i % CS);
    const z = c.cz * CS + Math.floor(i / CS);
    const S = c.surf[i];
    const v = c.top[i] !== S || this.store!.getBlock(x, S - 1, z) !== TOP_OF[c.kind[i]] || this.store!.getBlock(x, S, z) ? 1 : 0;
    if ((c.mod?.[i] ?? 0) === v) return false;
    (c.mod ??= new Uint8Array(C2))[i] = v;
    if (!quiet) {
      // as faces dos cubos vizinhos aparecem (ou somem) junto: todas as alturas entre eles
      let a = Math.min(S, c.top[i]);
      let b = Math.max(S, c.top[i]);
      for (let k = 0; k < 4; k++) {
        const t = this.genTop(x + (k === 0 ? 1 : k === 1 ? -1 : 0), z + (k === 2 ? 1 : k === 3 ? -1 : 0));
        a = Math.min(a, t);
        b = Math.max(b, t);
      }
      for (let cy = fdiv(a - 1); cy <= fdiv(b); cy++)
        for (let cz = fdiv(z - 1); cz <= fdiv(z + 1); cz++)
          for (let cx = fdiv(x - 1); cx <= fdiv(x + 1); cx++) {
            const n = this.store!.chunk(cx, cy, cz);
            if (n) this.store!.markDirty(n);
          }
    }
    return true;
  }
  private checkMods(c: Col): void {
    for (let i = 0; i < C2; i++) this.checkMod(c, i, true);
  }

  /** o bloco de cima desta coluna deixa a grama crescer? */
  grassy(x: number, z: number): boolean {
    const cx = fdiv(x);
    const cz = fdiv(z);
    const c = this.col(cx, cz);
    const i = (Math.floor(z) - cz * CS) * CS + (Math.floor(x) - cx * CS);
    if (!c.gen || !this.store) return !!GRASSY[TOP_OF[c.kind[i]]];
    const t = c.top[i];
    return !!GRASSY[this.store.getBlock(Math.floor(x), t - 1, Math.floor(z))] && !this.store.getBlock(Math.floor(x), t, Math.floor(z));
  }
  /** superfície de pedra aqui? (paredão, topo de montanha) */
  stony(x: number, z: number): boolean {
    const c = this.cols.get(fdiv(x) + ',' + fdiv(z));
    return !!c && c.kind[(Math.floor(z) - c.cz * CS) * CS + (Math.floor(x) - c.cx * CS)] === K.Pedra;
  }
  /** a superfície natural aqui aceita árvore/moita/flor? (não em pedra, cascalho, praia nem lama) */
  plantOk(x: number, z: number): boolean {
    const cx = fdiv(x);
    const cz = fdiv(z);
    const k = this.col(cx, cz).kind[(Math.floor(z) - cz * CS) * CS + (Math.floor(x) - cx * CS)];
    return k !== K.Pedra && k !== K.Cascalho && k !== K.Areia && k !== K.Lama && k !== K.Argila;
  }
  /** cor do topo (linear, 0..1) do bloco de cima da coluna — a grama de lâminas usa a mesma */
  topColor(x: number, z: number, out: Float32Array): void {
    const t = this.top(x, z);
    const n = this.store?.getBlock(Math.floor(x), t - 1, Math.floor(z)) || TOP_OF[this.col(fdiv(x), fdiv(z)).kind[(Math.floor(z) - fdiv(z) * CS) * CS + (Math.floor(x) - fdiv(x) * CS)]];
    const c = TOP_RGB[n] ?? TOP_RGB[B_GRAMA];
    out[0] = c[0];
    out[1] = c[1];
    out[2] = c[2];
  }
  /** boca de caverna/ravina natural perto daqui? (árvores e enfeites não nascem em cima) */
  holeNear(x: number, z: number): boolean {
    return this.mouthAt(x, z) > 0 || this.ravAt(x, z) < 3;
  }
  private mouthAt(x: number, z: number): number {
    // Bocas abertas no meio do chão viravam poços de 10–15 blocos com parede reta (o jogador caía e não
    // saía). Ficam desligadas: a entrada natural das cavernas é pelo fundo das grotas, que dá para andar.
    if (MOUTHS_OFF || Math.hypot(x, z - CAMP_OFF) < 70) return 0;
    const m = fbm(x / 80, z / 80, this.gen.seed + 300, 2);
    return m < 0.6 ? 0 : m > 0.68 ? 1 : (m - 0.6) / 0.08;
  }
  private ravAt(x: number, z: number): number {
    if (Math.hypot(x, z - CAMP_OFF) < 90) return 99;
    const s = this.gen.seed;
    const rm = fbm(x / 520, z / 520, s + 311, 1);
    if (rm <= 0.6) return 99;
    return (Math.abs(fbm(x / 260, z / 260, s + 310, 2) - 0.5) - 0.02) * 260;
  }

  /** as 9 colunas em volta já têm blocos? (só então a malha da do meio é montada, sem emenda aberta) */
  ready(cx: number, cz: number): boolean {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!this.cols.get(cx + dx + ',' + (cz + dz))?.gen) return false;
    return true;
  }

  /* ------------------------------ consultas de bloco ------------------------------ */

  /** célula sólida? (subsolo ainda não gerado conta como sólido: ninguém cai no vazio) */
  solid(x: number, y: number, z: number): boolean {
    const s = this.cell(x, y, z);
    const t = this.genTop(x, z);
    // perto da superfície vale o chão suave, não o degrau do cubo
    if (y > t + 6 || y < t - 6 || !this.natural(x, z)) return s;
    if (s) return y < this.ground(x, z);
    return y >= t && y < this.ground(x, z);
  }
  /** o bloco da grade nesta célula é sólido? */
  cell(x: number, y: number, z: number): boolean {
    const st = this.store;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (iy < BED_Y) return true;
    const ch = st?.chunk(fdiv(ix), fdiv(iy), fdiv(iz));
    if (ch) return !!SOLID[ch.ids[(ix & 15) + CS * ((iy & 15) + CS * (iz & 15))]];
    return iy < this.genTop(ix, iz) - (this.col(fdiv(ix), fdiv(iz)).gen ? 1 : 0) && !this.aboveBand(ix, iy, iz);
  }
  /** acima da faixa gerada da coluna é ar (pedaço que ninguém criou) */
  private aboveBand(ix: number, iy: number, iz: number): boolean {
    const c = this.cols.get(fdiv(ix) + ',' + fdiv(iz));
    return !!c && c.gen && fdiv(iy) > c.y1;
  }
  /** topo sólido mais alto com topo ≤ y + 0,01 (chão debaixo de y); -Infinity se não houver */
  floor(x: number, y: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    let iy = Math.floor(y + 0.01) - 1;
    const t = this.top(ix, iz);
    if (this.natural(ix, iz)) {
      const g = this.ground(x, z);
      if (y + 0.01 >= g) return g;
      // debaixo do chão suave só conta caverna de verdade
      if (iy >= t - 1) iy = t - 2;
      if (y > t - 1) return g;
    } else if (iy >= t) return t > BED_Y ? t : BED_Y;
    for (let n = 0; n < 220 && iy >= BED_Y; n++, iy--) if (this.cell(ix + 0.5, iy, iz + 0.5)) return iy + 1;
    return BED_Y;
  }
  /** material (M do subsolo) do bloco — sons, partículas, lógica antiga */
  matAt(x: number, y: number, z: number): number {
    const n = this.store?.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)) ?? 0;
    return MAT[n];
  }
  /** raio até o primeiro bloco sólido (distância) ou -1 */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l;
    dy /= l;
    dz /= l;
    // passo fino contra o chão suave e os cubos; no fim, meio a meio até achar o ponto
    if (this.solid(ox, oy, oz)) return 0;
    const st = max > 16 ? 0.4 : 0.2;
    for (let d = st; d < max + st; d += st) {
      if (!this.solid(ox + dx * d, oy + dy * d, oz + dz * d)) continue;
      let a = d - st;
      let b = d;
      for (let k = 0; k < 6; k++) {
        const m = (a + b) / 2;
        if (this.solid(ox + dx * m, oy + dy * m, oz + dz * m)) b = m;
        else a = m;
      }
      return b <= max ? b : -1;
    }
    return -1;
  }
  /** raio só nos cubos da grade */
  rayCell(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l;
    dy /= l;
    dz /= l;
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1;
    const sy = dy > 0 ? 1 : -1;
    const sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(1 / dx);
    const tdy = Math.abs(1 / dy);
    const tdz = Math.abs(1 / dz);
    let tx = (dx > 0 ? x + 1 - ox : ox - x) * tdx;
    let ty = (dy > 0 ? y + 1 - oy : oy - y) * tdy;
    let tz = (dz > 0 ? z + 1 - oz : oz - z) * tdz;
    let t = 0;
    while (t <= max) {
      if (this.cell(x + 0.5, y, z + 0.5)) return t;
      if (tx < ty && tx < tz) {
        x += sx;
        t = tx;
        tx += tdx;
      } else if (ty < tz) {
        y += sy;
        t = ty;
        ty += tdy;
      } else {
        z += sz;
        t = tz;
        tz += tdz;
      }
    }
    return -1;
  }

  /* ------------------------------ edição ------------------------------ */

  private put(x: number, y: number, z: number, num: number): void {
    if (this.setHook) this.setHook(x, y, z, num);
    else this.blocks?.setBlock(x, y, z, num);
  }
  /**
   * Esfera de blocos (explosão, broca, covil): fill < 0 cava (até a dureza maxHard), senão enche de
   * material (M). Conta o que saiu por material (compatível com o subsolo antigo) e devolve quantos mudou.
   */
  edit(x: number, y: number, z: number, r: number, fill: number, maxHard: number, counts: Map<number, number>, stat: { blocked: number; prot?: number } = { blocked: 0 }, guard?: (x: number, y: number, z: number, r: number) => boolean): number {
    const st = this.store;
    if (!st) return 0;
    let n = 0;
    const r2 = r * r;
    const fillNum = fill === M.Topo ? B_GRAMA : fill === M.Areia ? B_AREIA : fill === M.Pedra || fill === M.Funda ? B_PEDRA : fill === M.Argila ? B_ARGILA : fill === M.Neve ? B_NEVE : B_TERRA;
    for (let iz = Math.floor(z - r); iz <= Math.floor(z + r); iz++)
      for (let iy = Math.floor(y - r); iy <= Math.floor(y + r); iy++)
        for (let ix = Math.floor(x - r); ix <= Math.floor(x + r); ix++) {
          const d2 = (ix + 0.5 - x) ** 2 + (iy + 0.5 - y) ** 2 + (iz + 0.5 - z) ** 2;
          if (d2 > r2) continue;
          if (iy <= BED_Y + 1 || iy > 126) continue;
          this.ensure(fdiv(ix), fdiv(iz), fdiv(iy));
          const cur = st.getBlock(ix, iy, iz);
          if (fill < 0) {
            if (!cur) continue;
            if (guard && guard(ix + 0.5, iy + 0.5, iz + 0.5, 0)) {
              stat.prot = (stat.prot ?? 0) + 1;
              continue;
            }
            if (TIER[cur] > maxHard) {
              stat.blocked++;
              continue;
            }
            this.put(ix, iy, iz, 0);
            const m = MAT[cur];
            counts.set(m, (counts.get(m) ?? 0) + 1);
            this.dropHook?.(cur, ix, iy, iz);
            n++;
          } else if (!cur || !SOLID[cur]) {
            this.put(ix, iy, iz, fillNum);
            n++;
          }
        }
    return n;
  }
  /** aplaina um disco na altura y (lâmina de trator, base de arena): tira o que sobra, enche o que falta */
  level(x: number, z: number, r: number, y: number): void {
    const st = this.store;
    if (!st) return;
    const Y = Math.round(y);
    for (let iz = Math.floor(z - r); iz <= Math.floor(z + r); iz++)
      for (let ix = Math.floor(x - r); ix <= Math.floor(x + r); ix++) {
        if ((ix + 0.5 - x) ** 2 + (iz + 0.5 - z) ** 2 > r * r) continue;
        this.ensure(fdiv(ix), fdiv(iz), fdiv(Y));
        const t = this.top(ix, iz);
        for (let iy = t - 1; iy >= Y && iy > Y - 1 + (t - Y) - 6; iy--) if (TIER[st.getBlock(ix, iy, iz)] < 90) this.put(ix, iy, iz, 0);
        for (let iy = Math.max(t, Y - 4); iy < Y; iy++) if (!st.getBlock(ix, iy, iz)) this.put(ix, iy, iz, iy === Y - 1 ? B_GRAMA : B_TERRA);
      }
  }

  /** um bloco mudou (qualquer caminho): atualiza o topo da coluna e marca física/grama */
  private onSet(x: number, y: number, z: number, num: number): void {
    const cx = fdiv(x);
    const cz = fdiv(z);
    const c = this.cols.get(cx + ',' + cz);
    if (!c || !c.gen) return;
    const i = (z - cz * CS) * CS + (x - cx * CS);
    const t = c.top[i];
    if (SOLID[num]) {
      if (y + 1 > t) c.top[i] = y + 1;
      else if (y + 1 !== t) {
        this.checkMod(c, i);
        this.dirty32.add(Math.floor(x / CH) + ',' + Math.floor(z / CH));
        return;
      }
    } else if (y + 1 === t) {
      let iy = y - 1;
      while (iy >= BED_Y && !this.cell(x + 0.5, iy, z + 0.5)) iy--;
      c.top[i] = iy + 1;
    }
    this.checkMod(c, i);
    // a borda do pedaço de 32 m é compartilhada pelos vizinhos (vértices do chão físico)
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.dirty32.add(Math.floor((x + dx) / CH) + ',' + Math.floor((z + dz) / CH));
  }

  /* ------------------------------ geração ------------------------------ */

  /** garante o pedaço (gera a coluna/o pedaço na hora se faltar) — edições sempre caem sobre terreno gerado */
  ensure(cx: number, cz: number, cy: number): void {
    const c = this.col(cx, cz);
    if (!c.gen) this.genColumn(c);
    if (cy < c.y0 && cy >= BED_CY) for (let y = c.y0 - 1; y >= cy; y--) this.genChunk(c, y);
  }

  private band(c: Col): [number, number] {
    let mn = c.mn;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const n = this.col(c.cx + dx, c.cz + dz);
        if (n.mn < mn) mn = n.mn;
      }
    // grota por perto: a faixa cobre o fundo dela
    const x0 = c.cx * CS;
    const z0 = c.cz * CS;
    let rav = 99;
    if (!this.flat) for (let j = -8; j <= 24; j += 8) for (let i = -8; i <= 24; i += 8) rav = Math.min(rav, this.ravAt(x0 + i, z0 + j));
    // a água deixa ver o fundo: a faixa desce pelo menos até lá
    return [Math.max(BED_CY, fdiv(Math.min(mn, WATER_Y) - (rav < 3 ? 22 : 10))), Math.min(TOP_CY, fdiv(c.mx - 1))];
  }

  private genColumn(c: Col): void {
    if (c.gen || !this.store) return;
    const t0 = performance.now();
    const [y0, y1] = this.band(c);
    // fatores por célula (bocas, ravinas)
    const mouth = new Float32Array(C2);
    const rav = new Float32Array(C2);
    let anyHole = false;
    for (let lz = 0; lz < CS; lz++)
      for (let lx = 0; lx < CS; lx++) {
        const x = c.cx * CS + lx;
        const z = c.cz * CS + lz;
        const m = this.flat ? 0 : this.mouthAt(x, z);
        const r = this.flat ? 99 : this.ravAt(x, z);
        mouth[lz * CS + lx] = m;
        rav[lz * CS + lx] = r;
        if (m > 0 || r < 6) anyHole = true;
      }
    c.mouth = mouth;
    c.rav = rav;
    c.y1 = y1;
    c.top.set(c.surf);
    c.gen = true;
    // de baixo para cima: só o pedaço mais fundo da faixa leva o "selo" (ver fill)
    c.y0 = y0;
    for (let cy = y0; cy <= y1; cy++) this.genChunk(c, cy);
    // pedaços mexidos acima/abaixo da faixa (torres, minas fundas) voltam do save
    for (let cy = BED_CY; cy <= TOP_CY; cy++) {
      if (cy >= c.y0 && cy <= c.y1) continue;
      if (this.saved.has(chunkKey(c.cx, cy, c.cz))) this.genChunk(c, cy);
    }
    // topo real (bocas de caverna e obras salvas mudam a superfície)
    if (anyHole || this.hasSaved(c)) this.recomputeTops(c);
    this.stats.cols++;
    const ms = performance.now() - t0;
    this.stats.genMs += ms;
    this.stats.lastGenMs = ms;
    if (ms > this.stats.maxGenMs) this.stats.maxGenMs = ms;
    // só quem tem célula mexida muda o chão (o resto já está certo pelo relevo natural)
    if (c.mod) this.dirtyCol(c);
  }
  private dirtyCol(c: Col): void {
    for (let dz = -1; dz <= 1; dz += 2) for (let dx = -1; dx <= 1; dx += 2) this.dirty32.add(Math.floor((c.cx * CS + 8 + dx * 9) / CH) + ',' + Math.floor((c.cz * CS + 8 + dz * 9) / CH));
  }
  private hasSaved(c: Col): boolean {
    for (let cy = BED_CY; cy <= TOP_CY; cy++) if (this.store!.chunk(c.cx, cy, c.cz)?.edited) return true;
    return false;
  }
  private recomputeTops(c: Col): void {
    const st = this.store!;
    let hi = c.y1;
    for (let cy = TOP_CY; cy > c.y1; cy--)
      if (st.chunk(c.cx, cy, c.cz)) {
        hi = cy;
        break;
      }
    for (let lz = 0; lz < CS; lz++)
      for (let lx = 0; lx < CS; lx++) {
        let iy = (hi + 1) * CS - 1;
        const x = c.cx * CS + lx;
        const z = c.cz * CS + lz;
        while (iy >= BED_Y && !this.cell(x + 0.5, iy, z + 0.5)) iy--;
        c.top[lz * CS + lx] = iy + 1;
      }
    this.checkMods(c);
  }

  private la = new Float32Array(125);
  private lb = new Float32Array(125);
  private lc = new Float32Array(125);

  /** gera (ou recarrega do save) um pedaço da coluna e marca as malhas em volta */
  private genChunk(c: Col, cy: number): void {
    const st = this.store!;
    if (cy < c.y0) c.y0 = cy;
    if (cy > c.y1) c.y1 = cy;
    const key = chunkKey(c.cx, cy, c.cz);
    const sv = this.saved.get(key);
    let ch = st.chunk(c.cx, cy, c.cz);
    // sem pedaço embaixo: o fundo deste fica fechado (túnel que desce não vira janela para o vazio)
    const seal = cy > BED_CY && !st.chunk(c.cx, cy - 1, c.cz) && cy * CS < c.mx;
    if (sv) {
      ch = st.createBlockChunk(c.cx, cy, c.cz);
      if (sv.length >= 5 && !sv[0] && !sv[1]) {
        // só as diferenças: terreno natural + células mexidas
        this.fill(c, cy, ch, seal);
        const d = new Map<number, number>();
        let cnt = ch.count;
        for (let o = 5; o + 4 < sv.length; o += 5) {
          const i = (sv[o] | (sv[o + 1] << 8)) & 4095;
          let n = sv[o + 2] | (sv[o + 3] << 8);
          if (n >= BLOCKS.length) n = 0;
          cnt += (n ? 1 : 0) - (ch.ids[i] ? 1 : 0);
          ch.ids[i] = n;
          ch.meta[i] = sv[o + 4];
          d.set(i, n | (sv[o + 4] << 16));
        }
        ch.count = cnt;
        ch.diff = d;
      } else {
        BlockStore.decode(ch, sv);
        ch.diff = null;
      }
      ch.edited = true;
      this.saved.delete(key);
      this.onRestored?.(ch);
    } else if (!ch) {
      ch = st.createBlockChunk(c.cx, cy, c.cz);
      this.fill(c, cy, ch, seal);
    } else if (!ch.edited) this.fill(c, cy, ch, seal);
    // o de cima estava selado: agora que existe o de baixo, o fundo dele volta ao natural
    const up = st.chunk(c.cx, cy + 1, c.cz);
    if (up?.sealed) this.unseal(c, cy + 1, up);
    this.stats.chunks++;
    st.markDirty(ch);
    for (let dz = -1; dz <= 1; dz++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy && !dz) continue;
          const n = st.chunk(c.cx + dx, cy + dy, c.cz + dz);
          if (n) st.markDirty(n);
        }
  }

  private tmp: BlockChunk | null = null;
  /** tira o selo: a camada de baixo volta a ser a natural (menos as células que o jogador mexeu) */
  private unseal(c: Col, cy: number, ch: BlockChunk): void {
    const t = (this.tmp ??= { cx: 0, cy: 0, cz: 0, key: '', ids: new Uint16Array(CS * C2), meta: new Uint8Array(CS * C2), count: 0, dirty: false, ver: 0 });
    this.fill(c, cy, t, false);
    ch.sealed = false;
    if (ch.diff === null) return; // salvo inteiro: fica como está
    let cnt = ch.count;
    for (let lz = 0; lz < CS; lz++)
      for (let lx = 0; lx < CS; lx++) {
        const i = lx + CS * CS * lz;
        if (ch.diff?.has(i) || ch.ids[i] === t.ids[i]) continue;
        cnt += (t.ids[i] ? 1 : 0) - (ch.ids[i] ? 1 : 0);
        ch.ids[i] = t.ids[i];
      }
    ch.count = cnt;
    this.store!.markDirty(ch);
    // topo das colunas: o selo pode ter sido "chão" de alguma
    if (cy * CS < c.mx) this.recomputeTops(c);
  }

  /** preenche os 16³ de um pedaço com o terreno natural; seal = fecha de pedra o ar da camada de baixo */
  private fill(c: Col, cy: number, ch: BlockChunk, seal: boolean): void {
    const ids = ch.ids;
    const s = this.gen.seed;
    const ox = c.cx * CS;
    const oy = cy * CS;
    const oz = c.cz * CS;
    const mouth = c.mouth!;
    const rav = c.rav!;
    let count = 0;
    let sealed = false;
    // pedaço inteiro acima da superfície: só ar
    ch.sealed = false;
    if (oy >= c.mx) {
      ids.fill(0);
      ch.meta.fill(0);
      ch.count = 0;
      return;
    }
    // ruído das cavernas numa treliça de 4 m (interpolado por célula): 250 amostras em vez de 8 mil
    const la = this.la;
    const lb = this.lb;
    const lc = this.lc;
    const caves = !this.flat || oy < -8;
    const deep = oy < -12;
    if (caves)
      for (let k = 0; k < 5; k++)
        for (let j = 0; j < 5; j++)
          for (let i = 0; i < 5; i++) {
            const wx = ox + i * 4;
            const wy = oy + j * 4;
            const wz = oz + k * 4;
            const q = i + 5 * (j + 5 * k);
            la[q] = noise3(wx / 26, wy / 17, wz / 26, s + 1) - 0.5;
            lb[q] = noise3(wx / 26 + 7.7, wy / 17, wz / 26, s + 2) - 0.5;
            if (deep) lc[q] = noise3(wx / 44, wy / 24, wz / 44, s + 3);
          }
    // veios de minério: um por célula de 8 m (ou nenhum)
    const vein = this.vein;
    for (let q = 0; q < 8; q++) {
      const gx = (ox >> 3) + (q & 1);
      const gy = (oy >> 3) + ((q >> 1) & 1);
      const gz = (oz >> 3) + ((q >> 2) & 1);
      const h = hash3(gx, gy, gz, s + 51);
      const o = q * 5;
      vein[o] = 0;
      if (h > 0.62) continue;
      const cyy = gy * 8 + 4;
      let tot = 0;
      for (const t of ORE_TAB) if (cyy <= t[1] && cyy >= t[2]) tot += t[3];
      if (tot <= 0) continue;
      let pick = hash3(gx, gy, gz, s + 52) * tot;
      let m = 0;
      for (const t of ORE_TAB) {
        if (!(cyy <= t[1] && cyy >= t[2])) continue;
        pick -= t[3];
        m = t[0];
        if (pick <= 0) break;
      }
      vein[o] = (cyy < -24 ? ORE_DEEP : ORE_SHALLOW)[m] || 0;
      vein[o + 1] = gx * 8 + 2.5 + hash3(gx, gy, gz, s + 53) * 3;
      vein[o + 2] = gy * 8 + 2.5 + hash3(gx, gy, gz, s + 54) * 3;
      vein[o + 3] = gz * 8 + 2.5 + hash3(gx, gy, gz, s + 55) * 3;
      const rr = m === M.Carvao ? 1.5 + h * 1.6 : 1.1 + h * 1.3;
      vein[o + 4] = rr * rr;
    }
    for (let lz = 0; lz < CS; lz++) {
      const fz = (lz + 0.5) / 4;
      const kz = Math.min(3, Math.floor(fz));
      const tz = fz - kz;
      for (let lx = 0; lx < CS; lx++) {
        const ci = lz * CS + lx;
        const S = c.surf[ci];
        const kind = c.kind[ci] as K;
        const mth = mouth[ci];
        const rd = rav[ci];
        const wx = ox + lx;
        const wz = oz + lz;
        const fx = (lx + 0.5) / 4;
        const kx = Math.min(3, Math.floor(fx));
        const tx = fx - kx;
        const bed = BED_Y + 1 + (hash2(wx, wz, s + 5) < 0.5 ? 1 : 0);
        const fund = -20 + ((hash2(wx >> 1, wz >> 1, s + 6) * 5) | 0);
        const soil = 3 + ((hash2(wx, wz, s + 7) * 2) | 0);
        for (let ly = 0; ly < CS; ly++) {
          const wy = oy + ly;
          const di = lx + CS * (ly + CS * lz);
          if (wy >= S) {
            ids[di] = 0;
            continue;
          }
          if (wy <= bed) {
            ids[di] = B_MAE;
            count++;
            continue;
          }
          const depth = S - 1 - wy;
          // cavernas e ravinas
          if (caves && wy > bed + 1) {
            let allow = depth > 6 ? 1 : depth > 2 ? (depth - 2) / 4 : 0;
            if (mth > allow) allow = mth;
            let air = false;
            if (allow > 0) {
              const fy = (ly + 0.5) / 4;
              const ky = Math.min(3, Math.floor(fy));
              const ty = fy - ky;
              const q = kx + 5 * (ky + 5 * kz);
              const a = tri(la, q, tx, ty, tz);
              const b = tri(lb, q, tx, ty, tz);
              let cd = (Math.sqrt(a * a + b * b) - 0.085) * 28;
              if (deep && wy < -12) {
                const c2 = (0.66 - tri(lc, q, tx, ty, tz)) * 36 + (wy < -54 ? (wy + 54) * -0.8 : 0);
                if (c2 < cd) cd = c2;
              }
              cd += (1 - allow) * 8;
              air = cd <= 0;
            }
            // grota em V de encosta suave (dá para descer e subir a pé), até 8 m no meio; nunca abaixo da água
            if (!air && rd <= 0 && S > 4 && wy >= S - Math.min(8, Math.floor(-rd * 1.6), S - 2)) air = true;
            if (air) {
              if (seal && ly === 0) {
                ids[di] = wy > fund ? B_PEDRA : B_FUNDA;
                count++;
                sealed = true;
              } else ids[di] = 0;
              continue;
            }
          }
          let n: number;
          if (depth === 0) n = TOP_OF[kind];
          else if (depth <= soil) {
            n = kind === K.Areia || kind === K.Deserto ? (depth <= 2 ? TOP_OF[kind] : B_ARENITO) : kind === K.Pedra || kind === K.Cascalho ? B_PEDRA : kind === K.Turfa || kind === K.Lama ? (depth <= 1 ? B_LAMA : B_ARGILA) : B_TERRA;
          } else {
            n = wy > fund ? B_PEDRA : B_FUNDA;
            if (wy < -56 && hash3(wx, wy, wz, s + 9) < 0.05) n = B_BRASA;
            const vo = (((wx >> 3) & 1) + 2 * (((wy >> 3) & 1) + 2 * ((wz >> 3) & 1))) * 5;
            // (a ordem das 8 células do pedaço bate com q acima porque ox/oy/oz são múltiplos de 16)
            const vn = vein[vo];
            if (vn) {
              const d2 = (wx + 0.5 - vein[vo + 1]) ** 2 + (wy + 0.5 - vein[vo + 2]) ** 2 + (wz + 0.5 - vein[vo + 3]) ** 2;
              if (d2 < vein[vo + 4] && hash3(wx, wy, wz, s + 56) > 0.22) n = vn;
            }
          }
          ids[di] = n;
          count++;
        }
      }
    }
    ch.meta.fill(0);
    ch.count = count;
    ch.sealed = sealed;
  }
  private vein = new Float32Array(40);

  /* ------------------------------ por quadro ------------------------------ */

  /** primeira carga: gera na hora as colunas em volta (o jogador precisa de chão já) */
  prime(px: number, pz: number, r = 2): void {
    const cx = fdiv(px);
    const cz = fdiv(pz);
    for (const [dx, dz] of RING) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) > r) continue;
      this.genColumn(this.col(cx + dx, cz + dz));
    }
    this.flushTops();
  }

  update(px: number, py: number, pz: number): void {
    if (!this.store) return;
    this.frame++;
    const pcx = fdiv(px);
    const pcy = fdiv(py);
    const pcz = fdiv(pz);
    const t0 = performance.now();
    const RG = this.R + 1;
    const R2 = (RG + 0.5) * (RG + 0.5);
    // 1) subsolo perto do jogador: a faixa desce com ele (2 pedaços abaixo dos pés)
    const want = Math.max(BED_CY, pcy - 2);
    for (let i = 0; i < 49; i++) {
      const [dx, dz] = RING[i];
      const c = this.cols.get(pcx + dx + ',' + (pcz + dz));
      if (!c || !c.gen) continue;
      if (c.y0 > want && Math.abs(dx) <= 3 && Math.abs(dz) <= 3) {
        this.genChunk(c, c.y0 - 1);
        if (performance.now() - t0 > this.budgetMs) break;
      }
    }
    // 2) colunas que faltam, da mais perto para a mais longe
    if (performance.now() - t0 < this.budgetMs)
      for (const [dx, dz] of RING) {
        if (dx * dx + dz * dz > R2) break;
        const c = this.col(pcx + dx, pcz + dz);
        if (c.gen) continue;
        this.genColumn(c);
        if (performance.now() - t0 > this.budgetMs) break;
      }
    // 3) longe: guarda os mexidos e solta o resto
    if (this.frame % 30 === 0) this.unloadFar(pcx, pcz);
    this.flushTops();
  }

  private flushTops(): void {
    if (!this.dirty32.size) return;
    for (const k of this.dirty32) {
      const i = k.indexOf(',');
      this.onTops?.(+k.slice(0, i), +k.slice(i + 1));
    }
    this.dirty32.clear();
  }

  private unloadFar(pcx: number, pcz: number): void {
    const st = this.store!;
    const lim = this.R + 3;
    for (const [k, c] of this.cols) {
      const far = Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)) > lim;
      if (!far) continue;
      if (c.gen) {
        for (let cy = BED_CY; cy <= TOP_CY; cy++) {
          const ch = st.chunk(c.cx, cy, c.cz);
          if (!ch) continue;
          if (ch.edited) this.saved.set(ch.key, encodeCh(ch));
          this.blocks!.dropChunk(c.cx, cy, c.cz);
        }
        this.stats.cols--;
        if (c.mod) this.dirtyCol(c);
      }
      if (c.gen || this.frame - c.used > 600) {
        this.cols.delete(k);
        this.pkX = 1e9;
      }
    }
  }

  /* ------------------------------ física (pedaço de 32 m) ------------------------------ */

  /**
   * Alturas por vértice (33×33) para o chão físico dos veículos/toras. Cada vértice toca 4 colunas:
   * mesmo nível → esse nível; degrau de 1 bloco → meio degrau (o degrau vira uma rampa de 2 m que a roda
   * sobe sem pancada); 2 blocos ou mais → o mais alto (parede continua parede).
   */
  fillPhys(x0: number, z0: number, n: number, out: Float32Array): void {
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = x0 + i;
        const z = z0 + j;
        if (!this.nearMod(x, z)) {
          out[j * n + i] = this.baseV ? this.baseV(x, z) : this.gen.height(x, z);
          continue;
        }
        if (this.natural(x, z) || this.natural(x - 1, z) || this.natural(x, z - 1) || this.natural(x - 1, z - 1)) {
          out[j * n + i] = this.groundV(x, z);
          continue;
        }
        const a = this.top(x, z);
        const b = this.top(x - 1, z);
        const c = this.top(x, z - 1);
        const d = this.top(x - 1, z - 1);
        const mx = Math.max(a, b, c, d);
        const mn = Math.min(a, b, c, d);
        out[j * n + i] = mx - mn === 1 ? mx - 0.5 : mx;
      }
  }

  /* ------------------------------ save ------------------------------ */

  /** pedaços mexidos (carregados + guardados): chave → RLE */
  encode(put: (key: string, data: Uint8Array) => void): void {
    for (const [k, d] of this.saved) put(k, d);
    if (!this.store) return;
    for (const [k, ch] of this.store.chunks) {
      if (!ch.edited) continue;
      put(k, encodeCh(ch));
    }
  }
  /** pedaço mexido vindo do save: entra quando a coluna for gerada */
  restore(cx: number, cy: number, cz: number, data: Uint8Array): void {
    const c = this.cols.get(cx + ',' + cz);
    const key = chunkKey(cx, cy, cz);
    this.saved.set(key, data);
    if (c?.gen) {
      // coluna já no ar (carga depois do começo): troca na hora
      this.genChunk(c, cy);
      this.recomputeTops(c);
      this.dirtyCol(c);
      for (const [dx, dz] of RING.slice(0, 9)) for (let q = BED_CY; q <= TOP_CY; q++) {
        const n = this.store?.chunk(cx + dx, q, cz + dz);
        if (n) this.store!.markDirty(n);
      }
    }
  }
}

/** pedaço mexido que ficou vazio (tudo cavado): 4096 células de ar */
const EMPTY = Uint8Array.from([0, 16, 0, 0, 0]);
/** até quantas células mexidas o pedaço é salvo só como diferença (5 bytes cada) */
const DIFF_MAX = 500;

/** bytes de um pedaço mexido: diferenças [0,0,1,n lo,n hi, (i lo,i hi,num lo,num hi,meta)…] ou o RLE inteiro */
function encodeCh(ch: BlockChunk): Uint8Array {
  const d = ch.diff;
  if (d) {
    const out = new Uint8Array(5 + d.size * 5);
    out[2] = 1;
    out[3] = d.size & 255;
    out[4] = d.size >> 8;
    let o = 5;
    for (const [i, v] of d) {
      out[o] = i & 255;
      out[o + 1] = i >> 8;
      out[o + 2] = v & 255;
      out[o + 3] = (v >> 8) & 255;
      out[o + 4] = (v >> 16) & 255;
      o += 5;
    }
    return out;
  }
  return BlockStore.encode(ch) ?? EMPTY;
}

function tri(a: Float32Array, q: number, tx: number, ty: number, tz: number): number {
  const x00 = a[q] + (a[q + 1] - a[q]) * tx;
  const x10 = a[q + 5] + (a[q + 6] - a[q + 5]) * tx;
  const x01 = a[q + 25] + (a[q + 26] - a[q + 25]) * tx;
  const x11 = a[q + 30] + (a[q + 31] - a[q + 30]) * tx;
  const y0 = x00 + (x10 - x00) * ty;
  const y1 = x01 + (x11 - x01) * ty;
  return y0 + (y1 - y0) * tz;
}
