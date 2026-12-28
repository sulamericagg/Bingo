/* ============================================================
 *  BARCOS — física de embarcação por peças (módulo comum, sem three.js).
 *
 *  Um barco é um corpo rígido montado em grade (`Design`): casco oco, toras,
 *  boias, convés, lastro, mastro, motor, leme… A cada passo FIXO (1/60 s):
 *
 *   • EMPUXO pelo volume submerso: cada coluna do casco é cortada em 2×2 prismas
 *     e medida contra a MESMA função de onda do desenho (`env.water`), então o
 *     barco sobe na crista, aderna com o peso de um lado e com a onda de través.
 *   • PESO: peças, carga e tripulação (`setLoad`) puxam para baixo no lugar onde
 *     estão — carregar um lado aderna, carregar demais afunda a borda.
 *   • ÁGUA DENTRO: cada compartimento tem o SEU volume de água. Ela entra por
 *     furo (vazão pela altura d'água sobre o furo), por cima da borda (onda ou
 *     adernado) e pela chuva; sai por furo acima da linha d'água, pela borda,
 *     por bomba e por balde (`bail`). A água de dentro escorre para o lado mais
 *     baixo (nível horizontal no mundo), o que piora o adernamento, como de verdade.
 *   • AFUNDAR: quando peso + água passam do empuxo o barco desce; casco de
 *     madeira alagado fica boiando rente (madeira boia), com lastro vai ao fundo.
 *   • LEME, VELA, MOTOR e REMO como forças no ponto onde a peça está.
 *
 *  Determinismo: só + − × ÷ e raiz quadrada (nada de sin/cos/exp aqui dentro),
 *  passo fixo e ordem fixa → mesmo resultado em todos os aparelhos se `env`
 *  devolver o mesmo. `snapshot()/restore()/hash()` para o online.
 *
 *  Eixos do barco: +z = proa, +y = cima, +x = bombordo (esquerda de quem olha
 *  para a proa). Unidades: metro, quilo, segundo, newton.
 * ============================================================ */

export const RHO = 1000;
export const G = 9.81;
/** passo fixo da física (s) */
export const STEP = 1 / 60;

export type PartKind = 'hull' | 'bow' | 'log' | 'float' | 'deck' | 'hatch' | 'bulkhead' | 'cabin' | 'mast' | 'motor' | 'rudder' | 'keel' | 'ballast' | 'cargo' | 'pump' | 'seat';

export interface PartSpec {
  /** kg numa grade de 1 m (escala com o cubo do tamanho da célula) */
  mass: number;
  /** altura ocupada, em células */
  h: number;
  /** fração da área da célula (proa afilada < 1) */
  area: number;
  /** casco oco: desloca a célula inteira e pode encher d'água */
  cavity?: boolean;
  /** fração do volume que é material (desloca água mesmo alagado) */
  solid: number;
  /** altura do centro de massa dentro da peça (0 base … 1 topo) */
  cy: number;
}

export const PARTS: Record<PartKind, PartSpec> = {
  hull: { mass: 150, h: 1, area: 1, cavity: true, solid: 0.14, cy: 0.35 },
  bow: { mass: 105, h: 1, area: 0.55, cavity: true, solid: 0.14, cy: 0.35 },
  log: { mass: 150, h: 0.34, area: 1, solid: 1, cy: 0.5 },
  float: { mass: 24, h: 0.55, area: 0.8, solid: 1, cy: 0.5 },
  deck: { mass: 40, h: 0.08, area: 1, solid: 1, cy: 0.5 },
  hatch: { mass: 30, h: 0.08, area: 1, solid: 1, cy: 0.5 },
  bulkhead: { mass: 26, h: 1, area: 0.06, solid: 1, cy: 0.5 },
  cabin: { mass: 80, h: 1, area: 1, solid: 0.08, cy: 0.5 },
  mast: { mass: 46, h: 3.2, area: 0.02, solid: 1, cy: 0.42 },
  motor: { mass: 90, h: 0.6, area: 0.3, solid: 0.5, cy: 0.5 },
  rudder: { mass: 16, h: 0.9, area: 0.05, solid: 1, cy: 0.3 },
  keel: { mass: 420, h: 0.7, area: 0.1, solid: 1, cy: 0.4 },
  ballast: { mass: 1500, h: 0.25, area: 0.8, solid: 1, cy: 0.5 },
  cargo: { mass: 120, h: 0.7, area: 0.7, solid: 0.5, cy: 0.5 },
  pump: { mass: 24, h: 0.6, area: 0.2, solid: 0.5, cy: 0.5 },
  seat: { mass: 10, h: 0.1, area: 0.8, solid: 1, cy: 0.5 },
};

export interface Part {
  k: PartKind;
  /** célula da grade (x bombordo, y cima, z proa) */
  x: number;
  y: number;
  z: number;
  /** peso próprio (kg) no lugar do da tabela — ex.: carga */
  m?: number;
}

export interface Design {
  /** tamanho da célula (m) */
  cell: number;
  parts: Part[];
  /** força do motor (N) por peça `motor` e velocidade em que ele para de empurrar (m/s) */
  thrust?: number;
  topSpeed?: number;
  /** área de vela (m²) por mastro */
  sailArea?: number;
  /** vazão de cada bomba (m³/s) */
  pumpRate?: number;
  /** ajuda a ficar em pé (0 = física pura … 1 = bem difícil de virar); some quando alaga */
  assist?: number;
}

export interface BoatEnv {
  /** altura do mar (m) no ponto do mundo — a MESMA conta do desenho da água */
  water(x: number, z: number): number;
  /** altura do fundo/terra (m); sem ela não há encalhe */
  ground?(x: number, z: number): number;
  /** vento (m/s, para onde sopra) */
  windX?: number;
  windZ?: number;
  /** correnteza (m/s) */
  flowX?: number;
  flowZ?: number;
  /** chuva (m de água por segundo sobre o que está aberto) */
  rain?: number;
}

export interface BoatControls {
  /** −1 ré … 1 à frente */
  throttle: number;
  /** −1 bombordo (esquerda) … 1 boreste (direita) */
  steer: number;
  /** vela: 0 recolhida … 1 toda aberta */
  sail: number;
  /** bombas ligadas (0…1) */
  pump: number;
  /** remo: empurrão (N) deste passo, à frente (+) ou ré (−), e de que lado (−1, 0, 1) */
  oar?: number;
  oarSide?: number;
}

export interface Hole {
  id: number;
  /** compartimento */
  c: number;
  /** ponto no barco (m, eixos do barco, a partir do centro de massa) */
  x: number;
  y: number;
  z: number;
  /** área (m²) */
  a: number;
}

export type BoatEvent =
  | { t: 'crash'; speed: number; x: number; y: number; z: number; col: number }
  | { t: 'overtop'; c: number }
  | { t: 'flooded'; c: number }
  | { t: 'capsize' }
  | { t: 'sunk' };

/** prisma de empuxo (um quarto de coluna de casco, ou uma peça maciça) */
interface Col {
  x: number;
  z: number;
  y0: number;
  y1: number;
  area: number;
  /** lado do prisma (m) */
  side: number;
  /** compartimento (−1 = maciço) */
  c: number;
  /** fração do volume que desloca água */
  disp: number;
  /** fração oca (cabe água) */
  cav: number;
  /** boca aberta em cima (sem convés) */
  open: boolean;
  /** célula de origem (para o jogo achar a peça) */
  gx: number;
  gz: number;
}

export interface Compartment {
  cols: number[];
  /** quanto cabe (m³) */
  cap: number;
  /** caixa no barco (m, a partir do centro de massa) */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  open: boolean;
  pumps: number;
}

export interface Analysis {
  mass: number;
  /** quanto de água o casco consegue deslocar até a borda (kg) */
  maxLoad: number;
  /** flutua parado com este peso? */
  floats: boolean;
  /** calado (m da linha d'água até o ponto mais baixo) e borda livre (m da água até a borda aberta mais baixa) */
  draft: number;
  freeboard: number;
  /** altura metacêntrica (m): > 0 fica em pé sozinho; quanto maior, mais firme */
  gm: number;
  stable: boolean;
  compartments: number;
  /** centro de massa na grade (m) */
  com: [number, number, number];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** Monta as tabelas de física de um desenho (colunas, compartimentos, massas). */
export class Rig {
  readonly cell: number;
  readonly cols: Col[] = [];
  readonly comps: Compartment[] = [];
  /** massa da estrutura (kg), centro de massa na grade (m) e inércia (kg·m², eixos do barco) */
  mass = 0;
  com: [number, number, number] = [0, 0, 0];
  inertia: [number, number, number] = [1, 1, 1];
  /** pontos de força (m, a partir do centro de massa) */
  motors: [number, number, number][] = [];
  rudders: [number, number, number][] = [];
  masts: [number, number, number][] = [];
  /** resistência extra de lado (quilha) */
  keel = 0;
  /** volume deslocado parado (m³) e comprimento/boca (m) */
  restVol = 0;
  length = 1;
  beam = 1;
  constructor(readonly design: Design) {
    const s = design.cell;
    this.cell = s;
    const parts = design.parts;
    const at = new Map<string, Part[]>();
    for (const p of parts) {
      const k = key(p.x, p.y, p.z);
      const l = at.get(k);
      if (l) l.push(p);
      else at.set(k, [p]);
    }
    const has = (x: number, y: number, z: number, f: (p: Part) => boolean) => (at.get(key(x, y, z)) ?? []).some(f);
    const isHull = (p: Part) => p.k === 'hull' || p.k === 'bow';
    // massa e centro de massa
    let m = 0;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    const pm: [number, number, number, number][] = [];
    for (const p of parts) {
      const sp = PARTS[p.k];
      const pmass = p.m ?? sp.mass * s * s * s;
      const py = (p.y + sp.h * sp.cy) * s;
      pm.push([p.x * s, py, p.z * s, pmass]);
      m += pmass;
      cx += p.x * s * pmass;
      cy += py * pmass;
      cz += p.z * s * pmass;
    }
    if (m <= 0) m = 1;
    this.mass = m;
    this.com = [cx / m, cy / m, cz / m];
    const [ox, oy, oz] = this.com;
    let ixx = 0;
    let iyy = 0;
    let izz = 0;
    const own = (s * s) / 6;
    for (const [x, y, z, pmass] of pm) {
      const dx = x - ox;
      const dy = y - oy;
      const dz = z - oz;
      ixx += pmass * (dy * dy + dz * dz + own);
      iyy += pmass * (dx * dx + dz * dz + own);
      izz += pmass * (dx * dx + dy * dy + own);
    }
    // massa d'água que o casco arrasta junto ao balançar (deixa o balanço mais lento e firme)
    this.inertia = [ixx * 1.35, iyy * 1.2, izz * 1.35];
    // colunas de casco: células de casco seguidas em y na mesma (x, z)
    const colKey = (x: number, z: number) => `${x},${z}`;
    const hullCols = new Map<string, { x: number; z: number; y0: number; y1: number; area: number; open: boolean }>();
    for (const p of parts) {
      if (!isHull(p)) continue;
      const k = colKey(p.x, p.z);
      const c = hullCols.get(k);
      const a = PARTS[p.k].area;
      if (!c) hullCols.set(k, { x: p.x, z: p.z, y0: p.y, y1: p.y + 1, area: a, open: true });
      else {
        c.y0 = Math.min(c.y0, p.y);
        c.y1 = Math.max(c.y1, p.y + 1);
        c.area = Math.min(c.area, a);
      }
    }
    for (const c of hullCols.values()) c.open = !has(c.x, c.y1, c.z, (p) => p.k === 'deck' || p.k === 'cabin');
    // compartimentos: colunas vizinhas ligadas; antepara (bulkhead) na célula corta a passagem em z
    const compOf = new Map<string, number>();
    const wall = (x: number, z: number) => {
      const c = hullCols.get(colKey(x, z));
      if (!c) return false;
      for (let y = c.y0; y < c.y1; y++) if (has(x, y, z, (p) => p.k === 'bulkhead')) return true;
      return false;
    };
    const sorted = [...hullCols.values()].sort((a, b) => a.z - b.z || a.x - b.x);
    for (const c0 of sorted) {
      if (compOf.has(colKey(c0.x, c0.z))) continue;
      const id = this.comps.length;
      this.comps.push({ cols: [], cap: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, open: false, pumps: 0 });
      const q = [c0];
      compOf.set(colKey(c0.x, c0.z), id);
      for (let i = 0; i < q.length; i++) {
        const c = q[i];
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const n = hullCols.get(colKey(c.x + dx, c.z + dz));
          if (!n || compOf.has(colKey(n.x, n.z))) continue;
          // a antepara fica na face de trás (−z) da célula onde está
          if (dz === 1 && wall(n.x, n.z)) continue;
          if (dz === -1 && wall(c.x, c.z)) continue;
          compOf.set(colKey(n.x, n.z), id);
          q.push(n);
        }
      }
    }
    // prismas: 2×2 por coluna de casco
    for (const c of sorted) {
      const id = compOf.get(colKey(c.x, c.z)) ?? -1;
      const comp = this.comps[id];
      const side = (s / 2) * Math.sqrt(c.area);
      const cav = 1 - PARTS.hull.solid;
      for (const [qx, qz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const col: Col = { x: c.x * s + (qx * s) / 4 - ox, z: c.z * s + (qz * s) / 4 - oz, y0: c.y0 * s - oy, y1: c.y1 * s - oy, area: side * side, side, c: id, disp: 1, cav, open: c.open, gx: c.x, gz: c.z };
        comp.cols.push(this.cols.length);
        this.cols.push(col);
        comp.cap += col.area * (col.y1 - col.y0) * cav;
        comp.x0 = Math.min(comp.x0, col.x - s / 4);
        comp.x1 = Math.max(comp.x1, col.x + s / 4);
        comp.z0 = Math.min(comp.z0, col.z - s / 4);
        comp.z1 = Math.max(comp.z1, col.z + s / 4);
        comp.y0 = Math.min(comp.y0, col.y0);
        comp.y1 = Math.max(comp.y1, col.y1);
        if (c.open) comp.open = true;
      }
    }
    // peças maciças fora do casco (toras, boias, convés…) e pontos de força
    for (const p of parts) {
      const sp = PARTS[p.k];
      const lx = p.x * s - ox;
      const ly = p.y * s - oy;
      const lz = p.z * s - oz;
      if (p.k === 'motor') this.motors.push([lx, ly - 0.25 * s, lz - 0.45 * s]);
      if (p.k === 'rudder') this.rudders.push([lx, ly + 0.1 * s, lz - 0.4 * s]);
      if (p.k === 'mast') this.masts.push([lx, ly + sp.h * s * 0.5, lz]);
      if (p.k === 'keel') this.keel += 1;
      if (p.k === 'pump') {
        const hc = hullCols.get(colKey(p.x, p.z));
        const id = hc ? (compOf.get(colKey(p.x, p.z)) ?? -1) : -1;
        if (id >= 0) this.comps[id].pumps++;
      }
      if (isHull(p)) continue;
      // dentro do casco não desloca água de fora
      const hc = hullCols.get(colKey(p.x, p.z));
      if (hc && p.y >= hc.y0 && p.y < hc.y1) continue;
      if (sp.solid <= 0) continue;
      const side = s * Math.sqrt(sp.area);
      this.cols.push({ x: lx, z: lz, y0: ly, y1: ly + sp.h * s, area: side * side, side, c: -1, disp: sp.solid, cav: 0, open: false, gx: p.x, gz: p.z });
    }
    let x0 = 1e9;
    let x1 = -1e9;
    let z0 = 1e9;
    let z1 = -1e9;
    for (const c of this.cols) {
      x0 = Math.min(x0, c.x - c.side / 2);
      x1 = Math.max(x1, c.x + c.side / 2);
      z0 = Math.min(z0, c.z - c.side / 2);
      z1 = Math.max(z1, c.z + c.side / 2);
    }
    this.beam = Math.max(0.3, x1 - x0);
    this.length = Math.max(0.3, z1 - z0);
    this.restVol = this.mass / RHO;
  }
  /** volume deslocado (m³) com a linha d'água na altura `y` do barco (em pé, água parada) */
  dispAt(y: number): number {
    let v = 0;
    for (const c of this.cols) v += c.area * (c.y1 - c.y0) * c.disp * clamp01((y - c.y0) / (c.y1 - c.y0));
    return v;
  }
}

/** Conta de estaleiro: flutua? fica em pé? quanto aguenta? (para a tela de construir) */
export function analyze(design: Design, extraKg = 0): Analysis {
  const rig = new Rig(design);
  const mass = rig.mass + extraKg;
  let lo = 1e9;
  let hi = -1e9;
  let rim = 1e9;
  for (const c of rig.cols) {
    lo = Math.min(lo, c.y0);
    hi = Math.max(hi, c.y1);
    if (c.c >= 0 && c.open) rim = Math.min(rim, c.y1);
  }
  // sem casco aberto (jangada de toras): a "borda" é o topo do que boia
  if (rim > 1e8) rim = hi;
  const maxLoad = rig.dispAt(rim) * RHO;
  const floats = maxLoad > mass;
  // linha d'água de equilíbrio
  let a = lo;
  let b = hi;
  for (let i = 0; i < 30; i++) {
    const mid = (a + b) / 2;
    if (rig.dispAt(mid) * RHO < mass) a = mid;
    else b = mid;
  }
  const wl = (a + b) / 2;
  // centro de carena e momento da área de flutuação
  let vol = 0;
  let kb = 0;
  let iwp = 0;
  let awp = 0;
  let xwp = 0;
  for (const c of rig.cols) {
    const f = clamp01((wl - c.y0) / (c.y1 - c.y0));
    const v = c.area * (c.y1 - c.y0) * c.disp * f;
    vol += v;
    kb += v * (c.y0 + ((c.y1 - c.y0) * f) / 2);
    if (f > 0 && f < 1) {
      awp += c.area * c.disp;
      xwp += c.area * c.disp * c.x;
    }
  }
  const xc = awp > 0 ? xwp / awp : 0;
  for (const c of rig.cols) {
    const f = clamp01((wl - c.y0) / (c.y1 - c.y0));
    if (f > 0 && f < 1) iwp += c.area * c.disp * ((c.x - xc) * (c.x - xc) + (c.side * c.side) / 12);
  }
  kb = vol > 0 ? kb / vol : 0;
  // centro de massa em y é 0 nos eixos do barco
  const gm = vol > 0 ? iwp / vol + kb : -1;
  const freeboard = rim - wl;
  return { mass, maxLoad, floats, draft: wl - lo, freeboard, gm, stable: floats && gm > 0.03 && freeboard > 0.02, compartments: rig.comps.length, com: rig.com };
}

export class BoatSim {
  readonly rig: Rig;
  /** posição do centro de massa (mundo) */
  px = 0;
  py = 0;
  pz = 0;
  /** orientação (quatérnio x, y, z, w) */
  qx = 0;
  qy = 0;
  qz = 0;
  qw = 1;
  vx = 0;
  vy = 0;
  vz = 0;
  /** velocidade angular (mundo, rad/s) */
  wx = 0;
  wy = 0;
  wz = 0;
  /** água dentro de cada compartimento (m³) */
  readonly vol: number[];
  /** nível da água de dentro (altura no MUNDO) por compartimento; −1e9 = seco */
  readonly level: number[];
  /** altura do mar de fora no meio de cada compartimento (mundo) */
  readonly sea: number[];
  holes: Hole[] = [];
  private holeId = 1;
  private loads = new Map<string, [number, number, number, number]>();
  /** saídas do último passo */
  events: BoatEvent[] = [];
  /** fração do barco dentro d'água (0…1+) */
  wet = 0;
  /** de cabeça para baixo / no fundo */
  capsized = false;
  sunk = false;
  /** encostado no fundo */
  grounded = false;
  /** passos dados (relógio da sala) */
  tick = 0;
  private capT = 0;
  private wasFull: boolean[];
  private wasOver: number[];
  private hitCd = 0;
  // matriz de rotação do passo
  private r = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  // acumuladores
  private fx = 0;
  private fy = 0;
  private fz = 0;
  private tx = 0;
  private ty = 0;
  private tz = 0;
  private lo: Float64Array;
  private hi: Float64Array;
  private wo: Float64Array;
  private bx: Float64Array;
  private bz: Float64Array;
  constructor(design: Design | Rig) {
    this.rig = design instanceof Rig ? design : new Rig(design);
    const n = this.rig.comps.length;
    this.vol = new Array(n).fill(0);
    this.level = new Array(n).fill(-1e9);
    this.sea = new Array(n).fill(0);
    this.wasFull = new Array(n).fill(false);
    this.wasOver = new Array(n).fill(0);
    const nc = this.rig.cols.length;
    this.lo = new Float64Array(nc);
    this.hi = new Float64Array(nc);
    this.wo = new Float64Array(nc);
    this.bx = new Float64Array(nc);
    this.bz = new Float64Array(nc);
  }
  /** põe o barco na água em (x, z), virado para `dirX, dirZ` (não precisa ser unitário), já no calado de equilíbrio */
  place(x: number, z: number, dirX: number, dirZ: number, env: BoatEnv): void {
    const l = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
    const dx = dirX / l;
    const dz = dirZ / l;
    // quatérnio de giro em y que leva +z para (dx, dz): meio-ângulo sem trigonometria
    const c = dz;
    const hw = Math.sqrt(Math.max(0, (1 + c) / 2));
    let hy = Math.sqrt(Math.max(0, (1 - c) / 2));
    if (dx < 0) hy = -hy;
    this.qx = 0;
    this.qy = hy;
    this.qz = 0;
    this.qw = hw;
    this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0;
    const a = analyze(this.rig.design, this.loadMass());
    let lo = 1e9;
    for (const col of this.rig.cols) lo = Math.min(lo, col.y0);
    this.px = x;
    this.pz = z;
    this.py = env.water(x, z) - (lo + a.draft);
  }
  /** peso solto a bordo (tripulante, caixa): posição nos eixos do barco a partir do CENTRO DA GRADE (m) */
  setLoad(id: string, x: number, y: number, z: number, kg: number): void {
    if (kg <= 0) this.loads.delete(id);
    else this.loads.set(id, [x - this.rig.com[0], y - this.rig.com[1], z - this.rig.com[2], kg]);
  }
  clearLoads(): void {
    this.loads.clear();
  }
  loadMass(): number {
    let m = 0;
    for (const l of this.loads.values()) m += l[3];
    return m;
  }
  /** massa total agora (estrutura + carga + água de dentro) */
  totalMass(): number {
    let m = this.rig.mass + this.loadMass();
    for (const v of this.vol) m += v * RHO;
    return m;
  }
  /** abre um furo: ponto no MUNDO (o compartimento mais perto é furado); devolve o id (0 = não há casco oco) */
  addHoleWorld(x: number, y: number, z: number, area: number): number {
    const [lx, ly, lz] = this.toLocal(x, y, z);
    return this.addHole(lx, ly, lz, area);
  }
  /** abre um furo: ponto nos eixos do barco (a partir do centro de massa) */
  addHole(lx: number, ly: number, lz: number, area: number): number {
    let best = -1;
    let bd = 1e18;
    for (let i = 0; i < this.rig.comps.length; i++) {
      const c = this.rig.comps[i];
      const dx = Math.max(c.x0 - lx, 0, lx - c.x1);
      const dz = Math.max(c.z0 - lz, 0, lz - c.z1);
      const d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return 0;
    const c = this.rig.comps[best];
    const h: Hole = { id: this.holeId++, c: best, x: Math.min(c.x1, Math.max(c.x0, lx)), y: Math.min(c.y1, Math.max(c.y0, ly)), z: Math.min(c.z1, Math.max(c.z0, lz)), a: area };
    this.holes.push(h);
    return h.id;
  }
  /** tapa um furo (id) ou todos (sem id) */
  patch(id?: number): void {
    this.holes = id === undefined ? [] : this.holes.filter((h) => h.id !== id);
  }
  /** tira água com balde: m³ do compartimento `c` (−1 = o mais cheio); devolve o que saiu */
  bail(m3: number, c = -1): number {
    let i = c;
    if (i < 0) {
      let mv = 0;
      for (let k = 0; k < this.vol.length; k++)
        if (this.vol[k] > mv) {
          mv = this.vol[k];
          i = k;
        }
    }
    if (i < 0 || i >= this.vol.length) return 0;
    const out = Math.min(this.vol[i], m3);
    this.vol[i] -= out;
    return out;
  }
  /** empurrão de fora (batida, mordida, bala): ponto no mundo e impulso (N·s) */
  impulse(x: number, y: number, z: number, ix: number, iy: number, iz: number): void {
    const m = this.totalMass();
    this.vx += ix / m;
    this.vy += iy / m;
    this.vz += iz / m;
    const rx = x - this.px;
    const ry = y - this.py;
    const rz = z - this.pz;
    this.spin(ry * iz - rz * iy, rz * ix - rx * iz, rx * iy - ry * ix);
  }
  /** fração cheia do compartimento (0…1) */
  fill(c: number): number {
    return this.rig.comps[c] ? this.vol[c] / this.rig.comps[c].cap : 0;
  }
  /** fração alagada do barco todo */
  flooded(): number {
    let v = 0;
    let cap = 0;
    for (let i = 0; i < this.vol.length; i++) {
      v += this.vol[i];
      cap += this.rig.comps[i].cap;
    }
    return cap > 0 ? v / cap : 0;
  }
  /** ponto do barco → mundo */
  toWorld(lx: number, ly: number, lz: number): [number, number, number] {
    const r = this.rot();
    return [this.px + r[0] * lx + r[1] * ly + r[2] * lz, this.py + r[3] * lx + r[4] * ly + r[5] * lz, this.pz + r[6] * lx + r[7] * ly + r[8] * lz];
  }
  toLocal(x: number, y: number, z: number): [number, number, number] {
    const r = this.rot();
    const dx = x - this.px;
    const dy = y - this.py;
    const dz = z - this.pz;
    return [r[0] * dx + r[3] * dy + r[6] * dz, r[1] * dx + r[4] * dy + r[7] * dz, r[2] * dx + r[5] * dy + r[8] * dz];
  }
  /** velocidade para a frente (m/s) */
  speed(): number {
    const r = this.rot();
    return this.vx * r[2] + this.vy * r[5] + this.vz * r[8];
  }
  /** matriz de rotação (linhas) do quatérnio atual */
  rot(): number[] {
    const { qx: x, qy: y, qz: z, qw: w } = this;
    const r = this.r;
    r[0] = 1 - 2 * (y * y + z * z);
    r[1] = 2 * (x * y - w * z);
    r[2] = 2 * (x * z + w * y);
    r[3] = 2 * (x * y + w * z);
    r[4] = 1 - 2 * (x * x + z * z);
    r[5] = 2 * (y * z - w * x);
    r[6] = 2 * (x * z - w * y);
    r[7] = 2 * (y * z + w * x);
    r[8] = 1 - 2 * (x * x + y * y);
    return r;
  }
  private force(x: number, y: number, z: number, fx: number, fy: number, fz: number): void {
    this.fx += fx;
    this.fy += fy;
    this.fz += fz;
    const rx = x - this.px;
    const ry = y - this.py;
    const rz = z - this.pz;
    this.tx += ry * fz - rz * fy;
    this.ty += rz * fx - rx * fz;
    this.tz += rx * fy - ry * fx;
  }
  /** soma um impulso angular (mundo) na velocidade angular */
  private spin(lx: number, ly: number, lz: number): void {
    const r = this.r;
    const I = this.rig.inertia;
    const bx = (r[0] * lx + r[3] * ly + r[6] * lz) / I[0];
    const by = (r[1] * lx + r[4] * ly + r[7] * lz) / I[1];
    const bz = (r[2] * lx + r[5] * ly + r[8] * lz) / I[2];
    this.wx += r[0] * bx + r[1] * by + r[2] * bz;
    this.wy += r[3] * bx + r[4] * by + r[5] * bz;
    this.wz += r[6] * bx + r[7] * by + r[8] * bz;
  }

  /** um passo fixo de `STEP` segundos */
  step(env: BoatEnv, ctl: BoatControls): void {
    const dt = STEP;
    const rig = this.rig;
    const cols = rig.cols;
    const r = this.rot();
    this.events.length = 0;
    this.tick++;
    this.fx = this.fy = this.fz = this.tx = this.ty = this.tz = 0;
    const { lo, hi, wo, bx, bz } = this;
    const upx = r[1];
    const upy = r[4];
    const upz = r[7];
    const lean = 1 - (upy < 0 ? -upy : upy);
    // ---- 1) empuxo: cada prisma contra a onda de fora ----
    let sub = 0;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const H = c.y1 - c.y0;
      const x0 = this.px + r[0] * c.x + r[1] * c.y0 + r[2] * c.z;
      const y0 = this.py + r[3] * c.x + r[4] * c.y0 + r[5] * c.z;
      const z0 = this.pz + r[6] * c.x + r[7] * c.y0 + r[8] * c.z;
      const mx = x0 + upx * H * 0.5;
      const mz = z0 + upz * H * 0.5;
      const w = env.water(mx, mz);
      const y1 = y0 + upy * H;
      // deitado, o prisma tem a altura da sua largura
      const e = 0.5 * c.side * lean;
      const l = (y0 < y1 ? y0 : y1) - e;
      const h = (y0 < y1 ? y1 : y0) + e;
      lo[i] = l;
      hi[i] = h;
      wo[i] = w;
      bx[i] = mx;
      bz[i] = mz;
      const f = h - l < 1e-6 ? (w > l ? 1 : 0) : clamp01((w - l) / (h - l));
      if (f <= 0) continue;
      const v = c.area * H * c.disp * f;
      sub += v;
      // centro do pedaço molhado: da ponta de baixo para cima
      const t = upy >= 0 ? f * 0.5 : 1 - f * 0.5;
      this.force(x0 + upx * H * t, y0 + upy * H * t, z0 + upz * H * t, 0, RHO * G * v, 0);
    }
    this.wet = sub / (rig.restVol > 0 ? rig.restVol : 1);
    // ---- 2) água de dentro: nível horizontal por compartimento + o peso dela ----
    let waterMass = 0;
    let floodCap = 0;
    let floodVol = 0;
    for (let ci = 0; ci < rig.comps.length; ci++) {
      const comp = rig.comps[ci];
      const V = this.vol[ci];
      floodCap += comp.cap;
      floodVol += V;
      // mar de fora no meio do compartimento
      let ws = 0;
      for (const i of comp.cols) ws += wo[i];
      this.sea[ci] = ws / comp.cols.length;
      if (V <= 1e-7) {
        this.level[ci] = -1e9;
        continue;
      }
      let a = 1e9;
      let b = -1e9;
      for (const i of comp.cols) {
        if (lo[i] < a) a = lo[i];
        if (hi[i] > b) b = hi[i];
      }
      for (let it = 0; it < 16; it++) {
        const mid = (a + b) * 0.5;
        let v = 0;
        for (const i of comp.cols) {
          const c = cols[i];
          v += c.area * (c.y1 - c.y0) * c.cav * clamp01((mid - lo[i]) / (hi[i] - lo[i]));
        }
        if (v < V) a = mid;
        else b = mid;
      }
      const L = (a + b) * 0.5;
      this.level[ci] = L;
      for (const i of comp.cols) {
        const c = cols[i];
        const H = c.y1 - c.y0;
        const f = clamp01((L - lo[i]) / (hi[i] - lo[i]));
        if (f <= 0) continue;
        const mw = RHO * c.area * H * c.cav * f;
        waterMass += mw;
        const t = upy >= 0 ? f * 0.5 : 1 - f * 0.5;
        // (bx, bz) é o meio do prisma; o peso age no meio da parte com água
        this.force(bx[i] + upx * H * (t - 0.5), lo[i] + (hi[i] - lo[i]) * f * 0.5, bz[i] + upz * H * (t - 0.5), 0, -mw * G, 0);
      }
    }
    // ---- 3) peso da estrutura (no centro de massa) e das cargas ----
    let mass = rig.mass + waterMass;
    this.fy -= rig.mass * G;
    let ixx = rig.inertia[0];
    let iyy = rig.inertia[1];
    let izz = rig.inertia[2];
    for (const l of this.loads.values()) {
      mass += l[3];
      this.force(this.px + r[0] * l[0] + r[1] * l[1] + r[2] * l[2], this.py + r[3] * l[0] + r[4] * l[1] + r[5] * l[2], this.pz + r[6] * l[0] + r[7] * l[1] + r[8] * l[2], 0, -l[3] * G, 0);
      ixx += l[3] * (l[1] * l[1] + l[2] * l[2]);
      iyy += l[3] * (l[0] * l[0] + l[2] * l[2]);
      izz += l[3] * (l[0] * l[0] + l[1] * l[1]);
    }
    // a água de dentro também pesa para girar
    const wI = waterMass * 0.08;
    ixx += wI * rig.length * rig.length;
    iyy += wI * rig.length * rig.length;
    izz += wI * rig.beam * rig.beam;
    // eixos do barco no mundo
    const fwx = r[2];
    const fwy = r[5];
    const fwz = r[8];
    const ptx = r[0];
    const pty = r[3];
    const ptz = r[6];
    const flowX = env.flowX ?? 0;
    const flowZ = env.flowZ ?? 0;
    const rvx = this.vx - flowX;
    const rvz = this.vz - flowZ;
    const vf = rvx * fwx + this.vy * fwy + rvz * fwz;
    const wetK = this.wet > 1 ? 1 : this.wet;
    const thr = ctl.throttle < -1 ? -1 : ctl.throttle > 1 ? 1 : ctl.throttle;
    const steer = ctl.steer < -1 ? -1 : ctl.steer > 1 ? 1 : ctl.steer;
    // ---- 4) motor: empurra no hélice, virado pelo leme (popa para bombordo = proa para boreste) ----
    const thrust = rig.design.thrust ?? 1400;
    const top = rig.design.topSpeed ?? 7;
    let wash = 0;
    if (thr !== 0)
      for (const m of rig.motors) {
        const hx = this.px + r[0] * m[0] + r[1] * m[1] + r[2] * m[2];
        const hy = this.py + r[3] * m[0] + r[4] * m[1] + r[5] * m[2];
        const hz = this.pz + r[6] * m[0] + r[7] * m[1] + r[8] * m[2];
        if (hy > env.water(hx, hz) + 0.05) continue;
        const gov = clamp01(1 - (thr > 0 ? vf : -vf * 2) / top);
        const T = thrust * thr * gov;
        const d = steer * 0.45;
        const cs = 1 - d * d * 0.5;
        this.force(hx, hy, hz, (fwx * cs + ptx * d) * T, (fwy * cs + pty * d) * T, (fwz * cs + ptz * d) * T);
        wash += thr > 0 ? thr : -thr * 0.5;
      }
    // ---- 5) leme: força de lado na popa, cresce com a velocidade (e com o jato do hélice) ----
    if (steer !== 0)
      for (const m of rig.rudders) {
        const hx = this.px + r[0] * m[0] + r[1] * m[1] + r[2] * m[2];
        const hy = this.py + r[3] * m[0] + r[4] * m[1] + r[5] * m[2];
        const hz = this.pz + r[6] * m[0] + r[7] * m[1] + r[8] * m[2];
        if (hy > env.water(hx, hz) + 0.1) continue;
        const u = vf + (vf >= 0 ? 1 : -1) * wash * 2.2;
        const au = u < 0 ? -u : u;
        let F = 0.5 * RHO * 0.3 * rig.cell * rig.cell * 1.3 * u * au * steer;
        const lim = mass * 4;
        if (F > lim) F = lim;
        if (F < -lim) F = -lim;
        this.force(hx, hy, hz, ptx * F, pty * F, ptz * F);
      }
    // ---- 6) vela: empurra conforme o ângulo do vento (não anda contra o vento) e aderna ----
    const sail = clamp01(ctl.sail);
    if (sail > 0 && rig.masts.length) {
      const ax = (env.windX ?? 0) - this.vx;
      const az = (env.windZ ?? 0) - this.vz;
      const aw = Math.sqrt(ax * ax + az * az);
      if (aw > 0.2) {
        const fl = Math.sqrt(fwx * fwx + fwz * fwz) || 1;
        const c = (ax * fwx + az * fwz) / (aw * fl);
        const s2 = 1 - c * c;
        const sn = Math.sqrt(s2 > 0 ? s2 : 0);
        const noGo = clamp01((c + 0.95) / 0.35);
        const drive = (0.9 * sn + 0.8 * (c > 0 ? c : 0)) * noGo;
        const q = 0.5 * 1.2 * (rig.design.sailArea ?? 7) * sail * aw * aw * 1.5;
        const side = ax * ptx + az * ptz >= 0 ? 1 : -1;
        const heel = q * sn * 0.45 * side;
        for (const m of rig.masts) {
          const hx = this.px + r[0] * m[0] + r[1] * m[1] + r[2] * m[2];
          const hy = this.py + r[3] * m[0] + r[4] * m[1] + r[5] * m[2];
          const hz = this.pz + r[6] * m[0] + r[7] * m[1] + r[8] * m[2];
          this.force(hx, hy, hz, fwx * q * drive + ptx * heel, 0, fwz * q * drive + ptz * heel);
        }
      }
    }
    // ---- 7) remo ----
    if (ctl.oar) {
      const sd = ctl.oarSide ?? 0;
      const ox = sd * rig.beam * 0.5;
      this.force(this.px + r[0] * ox, this.py + r[3] * ox, this.pz + r[6] * ox, fwx * ctl.oar, 0, fwz * ctl.oar);
    }
    // ---- 8) fundo: encalha, raspa e bate ----
    this.grounded = false;
    if (this.hitCd > 0) this.hitCd -= dt;
    if (env.ground) {
      let n = 0;
      for (let i = 0; i < cols.length; i++) if (lo[i] < env.ground(bx[i], bz[i])) n++;
      if (n > 0) {
        this.grounded = true;
        const share = mass / (n < 4 ? 4 : n);
        for (let i = 0; i < cols.length; i++) {
          const gy = env.ground(bx[i], bz[i]);
          const pen = gy - lo[i];
          if (pen <= 0) continue;
          const rx = bx[i] - this.px;
          const ry = lo[i] - this.py;
          const rz = bz[i] - this.pz;
          const pvx = this.vx + this.wy * rz - this.wz * ry;
          const pvy = this.vy + this.wz * rx - this.wx * rz;
          const pvz = this.vz + this.wx * ry - this.wy * rx;
          let N = share * (240 * (pen > 0.5 ? 0.5 : pen) - 22 * pvy);
          if (N < 0) N = 0;
          const hs = Math.sqrt(pvx * pvx + pvz * pvz);
          const mu = (0.7 * N) / (hs + 0.25);
          this.force(bx[i], lo[i], bz[i], -pvx * mu, N, -pvz * mu);
          const sp = Math.sqrt(pvx * pvx + pvy * pvy + pvz * pvz);
          if (sp > 2.2 && this.hitCd <= 0) {
            this.hitCd = 0.6;
            this.events.push({ t: 'crash', speed: sp, x: bx[i], y: lo[i], z: bz[i], col: i });
          }
        }
      }
    }
    // ---- 9) ajuda a ficar em pé (opcional; some conforme alaga) ----
    const assist = rig.design.assist ?? 0;
    const floodK = floodCap > 0 ? floodVol / floodCap : 0;
    if (assist > 0 && upy > -0.2) {
      const k = assist * rig.mass * G * rig.beam * 0.35 * (1 - clamp01(floodK * 1.6));
      this.tx += -upz * k;
      this.tz += upx * k;
    }
    // ---- 10) água entrando e saindo ----
    const pumpRate = (rig.design.pumpRate ?? 0.004) * clamp01(ctl.pump);
    for (let ci = 0; ci < rig.comps.length; ci++) {
      const comp = rig.comps[ci];
      const L = this.level[ci];
      let q = 0;
      let over = 0;
      for (const i of comp.cols) {
        const c = cols[i];
        if (!c.open) continue;
        // a borda é a ponta de cima do prisma (de cabeça para baixo ela está embaixo)
        const rim = upy >= 0 ? hi[i] : lo[i];
        const hOut = wo[i] - rim;
        if (hOut > 0 && wo[i] > L) {
          const h = L > rim ? wo[i] - L : hOut;
          q += 1.7 * c.side * h * Math.sqrt(h);
          over++;
        } else if (L > rim && wo[i] < L) {
          const h = L - (wo[i] > rim ? wo[i] : rim);
          q -= 1.7 * c.side * h * Math.sqrt(h);
        }
        if (env.rain && upy > 0) q += env.rain * c.area;
      }
      if (over > 0 && this.wasOver[ci] === 0) this.events.push({ t: 'overtop', c: ci });
      this.wasOver[ci] = over;
      for (const h of this.holes) {
        if (h.c !== ci) continue;
        const hx = this.px + r[0] * h.x + r[1] * h.y + r[2] * h.z;
        const hy = this.py + r[3] * h.x + r[4] * h.y + r[5] * h.z;
        const hz = this.pz + r[6] * h.x + r[7] * h.y + r[8] * h.z;
        const w = env.water(hx, hz);
        if (w > hy) {
          const d = L > hy ? w - L : w - hy;
          q += (d >= 0 ? 1 : -1) * 0.6 * h.a * Math.sqrt(2 * G * (d >= 0 ? d : -d));
        } else if (L > hy) q -= 0.6 * h.a * Math.sqrt(2 * G * (L - hy));
      }
      q -= pumpRate * comp.pumps;
      let v = this.vol[ci] + q * dt;
      if (v < 0) v = 0;
      const full = v >= comp.cap;
      if (full) v = comp.cap;
      if (full && !this.wasFull[ci]) this.events.push({ t: 'flooded', c: ci });
      this.wasFull[ci] = full;
      this.vol[ci] = v;
    }
    // ---- 11) integra: velocidade, arrasto (implícito, nunca explode), posição e giro ----
    this.vx += (this.fx / mass) * dt;
    this.vy += (this.fy / mass) * dt;
    this.vz += (this.fz / mass) * dt;
    // arrasto nos eixos do barco: escorrega para a frente, segura de lado (casco/quilha) e no sobe-desce
    {
      let ux = this.vx - flowX * wetK;
      let uz = this.vz - flowZ * wetK;
      const bxv = r[0] * ux + r[3] * this.vy + r[6] * uz;
      const byv = r[1] * ux + r[4] * this.vy + r[7] * uz;
      const bzv = r[2] * ux + r[5] * this.vy + r[8] * uz;
      const ab = (v: number) => (v < 0 ? -v : v);
      const air = 0.02;
      const kx = air + wetK * (1.9 + 2.6 * rig.keel + 0.9 * ab(bxv));
      const ky = air + wetK * (2.4 + 0.8 * ab(byv));
      const kz = air + wetK * (0.1 + 0.035 * ab(bzv));
      const nx = bxv / (1 + kx * dt);
      const ny = byv / (1 + ky * dt);
      const nz = bzv / (1 + kz * dt);
      ux = r[0] * nx + r[1] * ny + r[2] * nz;
      const uy = r[3] * nx + r[4] * ny + r[5] * nz;
      uz = r[6] * nx + r[7] * ny + r[8] * nz;
      this.vx = ux + flowX * wetK;
      this.vy = uy;
      this.vz = uz + flowZ * wetK;
    }
    {
      // torque → eixos do barco → aceleração angular
      const tbx = r[0] * this.tx + r[3] * this.ty + r[6] * this.tz;
      const tby = r[1] * this.tx + r[4] * this.ty + r[7] * this.tz;
      const tbz = r[2] * this.tx + r[5] * this.ty + r[8] * this.tz;
      let wbx = r[0] * this.wx + r[3] * this.wy + r[6] * this.wz + (tbx / ixx) * dt;
      let wby = r[1] * this.wx + r[4] * this.wy + r[7] * this.wz + (tby / iyy) * dt;
      let wbz = r[2] * this.wx + r[5] * this.wy + r[8] * this.wz + (tbz / izz) * dt;
      const ab = (v: number) => (v < 0 ? -v : v);
      wbx /= 1 + (0.03 + wetK * (2.6 + 1.5 * ab(wbx))) * dt;
      wby /= 1 + (0.03 + wetK * (1.3 + 1.2 * ab(wby))) * dt;
      wbz /= 1 + (0.03 + wetK * (2.2 + 1.5 * ab(wbz))) * dt;
      this.wx = r[0] * wbx + r[1] * wby + r[2] * wbz;
      this.wy = r[3] * wbx + r[4] * wby + r[5] * wbz;
      this.wz = r[6] * wbx + r[7] * wby + r[8] * wbz;
    }
    this.px += this.vx * dt;
    this.py += this.vy * dt;
    this.pz += this.vz * dt;
    {
      const { qx, qy, qz, qw, wx, wy, wz } = this;
      const h = dt * 0.5;
      let nx = qx + h * (wx * qw + wy * qz - wz * qy);
      let ny = qy + h * (wy * qw + wz * qx - wx * qz);
      let nz = qz + h * (wz * qw + wx * qy - wy * qx);
      let nw = qw - h * (wx * qx + wy * qy + wz * qz);
      const n = Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw) || 1;
      nx /= n;
      ny /= n;
      nz /= n;
      nw /= n;
      this.qx = nx;
      this.qy = ny;
      this.qz = nz;
      this.qw = nw;
    }
    // ---- 12) situação ----
    if (upy < 0) {
      this.capT += dt;
      if (this.capT > 1 && !this.capsized) {
        this.capsized = true;
        this.events.push({ t: 'capsize' });
      }
    } else {
      this.capT = 0;
      this.capsized = false;
    }
    let under = cols.length > 0;
    for (let i = 0; i < cols.length; i++)
      if (hi[i] > wo[i] - 0.15) {
        under = false;
        break;
      }
    if (under && !this.sunk) {
      this.sunk = true;
      this.events.push({ t: 'sunk' });
    } else if (!under) this.sunk = false;
  }

  /** estado inteiro (para mandar pela rede / salvar) */
  snapshot(): number[] {
    const out = [this.tick, this.px, this.py, this.pz, this.qx, this.qy, this.qz, this.qw, this.vx, this.vy, this.vz, this.wx, this.wy, this.wz, this.vol.length, ...this.vol, this.holes.length];
    for (const h of this.holes) out.push(h.id, h.c, h.x, h.y, h.z, h.a);
    return out;
  }
  restore(s: number[]): void {
    let i = 0;
    this.tick = s[i++];
    this.px = s[i++];
    this.py = s[i++];
    this.pz = s[i++];
    this.qx = s[i++];
    this.qy = s[i++];
    this.qz = s[i++];
    this.qw = s[i++];
    this.vx = s[i++];
    this.vy = s[i++];
    this.vz = s[i++];
    this.wx = s[i++];
    this.wy = s[i++];
    this.wz = s[i++];
    const n = s[i++];
    for (let k = 0; k < n; k++) {
      const v = s[i++];
      if (k < this.vol.length) this.vol[k] = v;
    }
    const nh = s[i++] ?? 0;
    this.holes = [];
    for (let k = 0; k < nh; k++) {
      this.holes.push({ id: s[i], c: s[i + 1], x: s[i + 2], y: s[i + 3], z: s[i + 4], a: s[i + 5] });
      this.holeId = Math.max(this.holeId, s[i] + 1);
      i += 6;
    }
  }
  /** resumo do estado (compara entre aparelhos: tem que dar igual) */
  hash(): number {
    const f = new Float64Array(this.snapshot());
    const b = new Uint32Array(f.buffer);
    let h = 0x811c9dc5;
    for (let i = 0; i < b.length; i++) {
      h ^= b[i];
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }
}
