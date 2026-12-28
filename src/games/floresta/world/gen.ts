/* ============================================================
 *  MUNDO ABERTO — gerador determinístico (semente + coordenadas).
 *  Altura = continentes + morros + cordilheiras + rios/lagos,
 *  achatada nos trilhos do trem e nos acampamentos.
 *  Clima (temperatura, umidade, magia) → pesos dos biomas (transição suave).
 * ============================================================ */
import { fbm, hash2, ridged, smoothstep } from './noise';
import { NB, WBIOMES, WSPECIES } from './biomes';

export const CH = 32; // tamanho do pedaço (m)
export const RES = 32; // células por lado (1 m)
export const VN = RES + 1; // vértices por lado
export const WATER_Y = 0;
/** trilhos: linhas z = k·RAIL_Z (correm ao longo de X) */
export const RAIL_Z = 384;
/** meia-largura do leito de cascalho do trilho (estrada) */
export const ROAD_HALF = 2.7;
/** acampamentos: x = j·CAMP_X sobre cada trilho, deslocados para o lado */
export const CAMP_X = 224;
export const CAMP_OFF = 14;
/** células de exploração do mapa (m) */
export const CELL = 64;

const B_BOSQUE = 0;
const B_PANTANO = 7;
const B_DESERTO = 8;
const B_SAVANA = 6;
const B_NEVADO = 1;
const B_CRISTAL = 5;
const B_MONTANHA = 10;

export interface Camp {
  j: number;
  k: number;
  x: number;
  z: number;
  /** trilho */
  rz: number;
  seed: number;
}

/** opções de criação do mundo */
export interface GenOpts {
  /** normal | plano | ilhas (arquipélago) | flutuantes (ilhas no céu sobre o mar) */
  type: 'normal' | 'plano' | 'ilhas' | 'flutuantes';
  /** multiplica o relevo (0.4 … 1.8) */
  h: number;
  /** biomas desligados (índices) */
  off: number[];
  /**
   * mundo de blocos de verdade (terreno em cubos na grade, relevo novo, sem trilhos nem acampamentos).
   * Mundos antigos não têm a marca e continuam no terreno suave de antes.
   */
  cubic?: boolean;
}
export const DEFAULT_GEN: GenOpts = { type: 'normal', h: 1, off: [] };

export class WorldGen {
  private w = new Float32Array(NB);
  readonly o: GenOpts;
  private off: Uint8Array;
  constructor(
    readonly seed: number,
    o?: Partial<GenOpts>,
  ) {
    this.o = { ...DEFAULT_GEN, ...(o ?? {}) };
    this.off = new Uint8Array(NB);
    for (const b of this.o.off) if (b >= 0 && b < NB) this.off[b] = 1;
    if (this.off.every((x) => x)) this.off[0] = 0;
  }

  /** clima em (x,z): T, H, M em 0..1 */
  climate(x: number, z: number, out: Float32Array): void {
    const s = this.seed;
    const T = (fbm(x / 620, z / 620, s + 10, 3) - 0.5) * 2.6 + 0.5;
    const H = (fbm(x / 540 + 31, z / 540 - 17, s + 11, 3) - 0.5) * 2.6 + 0.5;
    const m = fbm(x / 430 - 9, z / 430 + 5, s + 12, 3);
    out[0] = T < 0 ? 0 : T > 1 ? 1 : T;
    out[1] = H < 0 ? 0 : H > 1 ? 1 : H;
    out[2] = smoothstep(0.56, 0.66, m);
  }

  private cl = new Float32Array(3);
  /** pesos normalizados dos biomas em (x,z) (out tem NB posições); devolve o dominante */
  weights(x: number, z: number, out: Float32Array = this.w): number {
    const c = this.cl;
    this.climate(x, z, c);
    let sum = 0;
    let best = 0;
    let bw = -1;
    const r = Math.hypot(x, z);
    const spawn = smoothstep(190, 70, r);
    for (let i = 0; i < NB; i++) {
      const b = WBIOMES[i];
      const dT = c[0] - b.T;
      const dH = c[1] - b.H;
      const dM = (c[2] - b.M) * 1.4;
      let w = Math.exp(-(dT * dT + dH * dH + dM * dM) / 0.012);
      if (this.off[i]) w = 0;
      else if (i === B_BOSQUE || (this.off[B_BOSQUE] && i === this.firstOn())) w += spawn * 4;
      else w *= 1 - spawn;
      out[i] = w;
      sum += w;
      if (w > bw) {
        bw = w;
        best = i;
      }
    }
    const k = sum > 0 ? 1 / sum : 0;
    for (let i = 0; i < NB; i++) out[i] *= k;
    if (sum <= 0) out[0] = 1;
    return best;
  }

  /** altura do trilho k ao longo de x (suave, sempre acima da água) */
  railH(x: number, k: number): number {
    const h = 6 + (fbm(x / 520, k * 7.31, this.seed + 20, 2) - 0.5) * 26;
    return h < 2.6 ? 2.6 : h > 18 ? 18 : h;
  }
  nearestRail(z: number): number {
    return Math.round(z / RAIL_Z);
  }

  /** acampamento na célula (j,k), se existir */
  camp(j: number, k: number): Camp | null {
    if (this.o.cubic) return null;
    const ok = (j === 0 && k === 0) || hash2(j, k, this.seed + 30) < 0.72;
    if (!ok) return null;
    const x = j * CAMP_X + (j === 0 && k === 0 ? 0 : (hash2(j, k, this.seed + 31) - 0.5) * 60);
    const side = hash2(j, k, this.seed + 32) < 0.5 ? -1 : 1;
    return { j, k, x, z: k * RAIL_Z + side * CAMP_OFF, rz: k * RAIL_Z, seed: (hash2(j, k, this.seed + 33) * 1e9) | 0 };
  }

  /** acampamento mais perto de (x,z) (procura nas células vizinhas) */
  nearestCamp(x: number, z: number, maxR = 1e9): Camp | null {
    const k0 = Math.round(z / RAIL_Z);
    const j0 = Math.round(x / CAMP_X);
    let best: Camp | null = null;
    let bd = maxR * maxR;
    for (let k = k0 - 1; k <= k0 + 1; k++)
      for (let j = j0 - 2; j <= j0 + 2; j++) {
        const c = this.camp(j, k);
        if (!c) continue;
        const d = (c.x - x) ** 2 + (c.z - z) ** 2;
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
    return best;
  }

  private fo = -1;
  private firstOn(): number {
    if (this.fo < 0) this.fo = Math.max(0, this.off.findIndex((x) => !x));
    return this.fo;
  }

  /** altura natural do terreno (sem escavações), com as opções do mundo */
  height(x: number, z: number): number {
    const o = this.o;
    if (o.type === 'plano') {
      this.weights(x, z, this.w);
      return 4;
    }
    const r = Math.hypot(x, z - CAMP_OFF);
    if (o.type === 'flutuantes') {
      this.weights(x, z, this.w);
      // mar fundo; só a ilha do começo fica no nível do chão
      const k = smoothstep(70, 40, r);
      return -26 + (3 - -26) * k;
    }
    let h = o.cubic ? this.height2(x, z) : this.height0(x, z);
    if (o.h !== 1) h = 1.5 + (h - 1.5) * o.h;
    if (o.type === 'ilhas') {
      const isl = smoothstep(0.47, 0.6, fbm(x / 240 + 9, z / 240 - 4, this.seed + 90, 3));
      const k = Math.max(isl, smoothstep(140, 80, r));
      h = h * k + -14 * (1 - k);
    }
    return h;
  }
  /** ilhas no céu (tipo flutuantes): máscara 0..1 e altura do centro */
  skyIsland(x: number, z: number, out: Float32Array): void {
    const m = fbm(x / 70, z / 70, this.seed + 95, 3);
    out[0] = m > 0.6 ? (m - 0.6) / 0.4 : 0;
    out[1] = 34 + fbm(x / 400, z / 400, this.seed + 96, 2) * 40;
  }

  /**
   * Relevo dos mundos de blocos: contínuo e natural — mar, praia, planície, colinas e serras,
   * rios e lagos; nada de faixas retas (trilhos) nem platôs de acampamento. Devolve metros
   * (o terreno de blocos arredonda para a grade).
   */
  private height2(x: number, z: number): number {
    const s = this.seed;
    // clima CONTÍNUO (não os pesos dos biomas, que mudam de repente na fronteira e viravam paredão)
    const cl = this.cl2;
    this.climate(x, z, cl);
    const T = cl[0];
    const H = cl[1];
    const swamp = smoothstep(0.78, 0.94, H) * smoothstep(0.3, 0.45, T);
    const desert = smoothstep(0.8, 0.94, T) * smoothstep(0.24, 0.1, H);
    const savana = smoothstep(0.62, 0.78, T) * smoothstep(0.46, 0.32, H) * (1 - desert);
    const cold = smoothstep(0.42, 0.2, T);
    const r = Math.hypot(x, z - CAMP_OFF);
    // continente (terra × mar), com distorção leve para a costa não seguir a grade do ruído;
    // em volta do começo sempre há terra firme
    const wx = x + (fbm(x / 210, z / 210, s + 7, 2) - 0.5) * 90;
    const wz = z + (fbm(x / 210 + 13, z / 210 - 5, s + 8, 2) - 0.5) * 90;
    const c = fbm(wx / 880, wz / 880, s + 1, 4) + 0.16 * smoothstep(520, 120, r);
    const e = c - 0.44;
    // mar raso perto da costa e fundo longe; em terra, planície que sobe devagar para o interior
    // (praia estreita: a terra sobe logo para 3–4 m e depois devagar)
    let h = e < 0 ? Math.max(-24, e * 150) : e < 0.04 ? 0.9 + 70 * e : 3.7 + 30 * (e - 0.04) + 60 * (e - 0.04) * (e - 0.04);
    const inland = smoothstep(0, 0.07, e);
    // colinas: há regiões planas e regiões onduladas
    const roll = smoothstep(0.34, 0.62, fbm(x / 520 + 40, z / 520 - 40, s + 5, 2)) * (1 - swamp) * (1 - savana * 0.7);
    h += (fbm(x / 150, z / 150, s + 2, 4) - 0.5) * (8 + 20 * roll) * (0.2 + 0.8 * inland);
    h += (fbm(x / 34, z / 34, s + 6, 2) - 0.5) * 2.4 * inland;
    // serras: cristas largas só no interior, mais altas onde é frio e seco
    const mnt = ridged(x / 420, z / 420, s + 3, 4);
    const mreg = Math.max(smoothstep(0.5, 0.68, fbm(x / 700 - 20, z / 700 + 9, s + 9, 2)), cold * smoothstep(0.5, 0.26, H));
    const mmask = smoothstep(0.08, 0.2, e) * mreg * (1 - swamp) * (1 - desert * 0.6) * (1 - savana * 0.6) * smoothstep(90, 260, r);
    h += mnt * mnt * 66 * mmask + mreg * mmask * 8;
    // pântano baixo e alagadiço, deserto com dunas, savana mais plana
    if (h > 0) {
      h += (0.4 + (h - 0.4) * 0.12 - h) * swamp;
      h += desert * (Math.sin(x * 0.05 + Math.sin(z * 0.033) * 2) * 1.6 + 1);
      h += (1.5 + (h - 1.5) * 0.55 - h) * savana;
    }
    // rios: vale suave até a água onde o ruído cruza 0,5 (longe do começo)
    const rv = fbm(x / 470 + 3.3, z / 470 - 1.7, s + 4, 3);
    const d = Math.abs(rv - 0.5);
    if (h > -2.5) {
      const far = smoothstep(70, 150, r);
      const bank = smoothstep(0.07, 0.022, d) * far;
      h += (Math.min(h, 1.2) - h) * bank * 0.85;
      h += (-2.6 - h) * smoothstep(0.02, 0.008, d) * far;
    }
    // começo: clareira seca e quase plana (a naveta cai aqui)
    const k = smoothstep(110, 30, r);
    if (k > 0) h += (Math.max(h, 3.5) * 0.25 + 3.2 + (fbm(x / 60, z / 60, s + 2, 2) - 0.5) * 2.5 - h) * k;
    return h;
  }
  private cl2 = new Float32Array(3);

  private height0(x: number, z: number): number {
    const s = this.seed;
    const w = this.w;
    this.weights(x, z, w);
    const c = fbm(x / 760, z / 760, s + 1, 3);
    const hills = (fbm(x / 130, z / 130, s + 2, 4) - 0.5) * 16;
    const mnt = ridged(x / 330, z / 330, s + 3, 4);
    const mask = Math.min(1, smoothstep(0.5, 0.7, c) + w[B_MONTANHA] * 0.9) * (1 - w[B_PANTANO]) * (1 - w[B_DESERTO] * 0.6);
    let h = (c - 0.4) * 36 + hills + mnt * mnt * 78 * mask + w[B_NEVADO] * 6 + w[B_CRISTAL] * 4 + w[B_MONTANHA] * (8 + mnt * 22);
    // rios: faixa estreita onde o ruído passa por 0.5
    const rv = fbm(x / 430 + 3.3, z / 430 - 1.7, s + 4, 3);
    const d = Math.abs(rv - 0.5);
    h = h + (Math.min(h, 1.2) - h) * smoothstep(0.075, 0.03, d);
    h = h + (Math.min(h, -2.6) - h) * smoothstep(0.03, 0.012, d);
    // biomas: pântano raso e alagado, deserto com dunas, savana plana
    h = h + (0.15 + hills * 0.06 - h) * w[B_PANTANO] * 0.9;
    h += w[B_DESERTO] * (Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2) * 2.2 + 1.5);
    h = h + (h * 0.55 + 1.5 - h) * w[B_SAVANA];
    // início: platô suave em volta do acampamento base
    const r = Math.hypot(x, z - CAMP_OFF);
    h = h + (3 + hills * 0.12 - h) * smoothstep(110, 35, r);
    // trilho e acampamentos achatados
    const k = Math.round(z / RAIL_Z);
    const dz = Math.abs(z - k * RAIL_Z);
    if (dz < 40) {
      const rh = this.railH(x, k);
      h = h + (rh - h) * smoothstep(30, 5, dz);
      // leito um pouco afundado (pintura da estrada não fica "por cima" do chão)
      h -= 0.1 * smoothstep(ROAD_HALF + 0.6, ROAD_HALF - 0.4, dz);
      const j = Math.round(x / CAMP_X);
      for (let jj = j - 1; jj <= j + 1; jj++) {
        const cp = this.camp(jj, k);
        if (!cp) continue;
        const dc = Math.hypot(x - cp.x, z - cp.z);
        if (dc < 46) h = h + (this.railH(cp.x, k) - h) * smoothstep(44, 20, dc);
      }
    }
    return h;
  }

  /** pequeno ruído de cor do chão */
  tint(x: number, z: number): number {
    return hash2(Math.floor(x * 0.5), Math.floor(z * 0.5), this.seed + 40) * 0.5 + fbm(x / 9, z / 9, this.seed + 41, 2) * 0.5;
  }

  /** escolhe espécie no ponto (mistura nas transições) */
  pickSpecies(r: number, r2: number, w: Float32Array): { sp: number; b: number } {
    let acc = 0;
    let b = 0;
    for (let i = 0; i < NB; i++) {
      acc += w[i];
      if (r <= acc) {
        b = i;
        break;
      }
      b = i;
    }
    const list = WBIOMES[b].sp;
    let tot = 0;
    for (const [, wt] of list) tot += wt;
    let q = r2 * tot;
    for (const [sp, wt] of list) {
      q -= wt;
      if (q <= 0) return { sp, b };
    }
    return { sp: list[0][0], b };
  }
}

export const speciesCount = WSPECIES.length;
