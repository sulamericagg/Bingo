/* ============================================================
 *  PALHEIRO MALUCO — tabelas do jogo: palheiros, árvore de melhorias, achados, agulhas, máquinas.
 *  Só números e ids (os textos ficam em text.ts). Equilíbrio medido por scripts/dev/palha-robo.mjs.
 * ============================================================ */
import type { HeapShape } from './sim/heap';

export const GAME_ID = 'palha';
export const MAX_PLAYERS = 6;

/* ------------------------------ celeiro ------------------------------ */
/** parede de dentro do celeiro (m) */
export const BARN = { x0: -12, x1: 12, z0: -9, z1: 9 };
/** boca da esteira da vovó (onde despeja) e o fim dela, na parede leste */
export const MOUTH = { x: 6.5, z: 3.5 };
export const SELL_END = 11.6;
/** rampa: sobe de x0 até x1, topo plano até a boca */
export const RAMP = { x0: 2.9, x1: 4.9, x2: 5.8, z0: 2.1, z1: 4.9, h: 0.42 };
/** segundos na esteira da vovó, da boca ao caixa */
export const SELL_T = 3.1;
/** células (1 m) ocupadas pela boca: entra palha por qualquer lado */
export const MOUTH_CELL = { gx: 18, gz: 12 };
export const CHEST = { x: -11.2, z: 7.6 };
export const CABINET = { x: -11.55, z: 3.6 };
export const BOARD = { x: -5.4, z: 8.75 };
export const BELL = { x: 3.2, z: -8.5 };
/** onde os Bloops chegam */
export const SPAWN = { x: 0.6, z: 6.6 };

/* ------------------------------ palheiros ------------------------------ */
export interface HeapDef extends HeapShape {
  /** unidades (mm·célula) por fio de palha */
  ups: number;
  /** ids das agulhas escondidas */
  needles: number[];
  /** fios cavados entre um achado e outro (média) */
  every: number;
  /** abóboras gigantes (carga pesada) */
  big: number;
  /** tamanho da recompensa de um achado comum */
  base: number;
}
const C = { x: -4.4, z: -2.4 };
export const HEAPS: HeapDef[] = [
  { ...C, rx: 2.7, rz: 2.6, h: 1.35, ups: 16, needles: [0, 1, 2], every: 520, big: 0, base: 45 },
  { ...C, rx: 3.9, rz: 3.7, h: 2.0, ups: 10, needles: [3, 4, 5, 6], every: 3200, big: 1, base: 420 },
  { ...C, rx: 4.9, rz: 4.6, h: 2.6, ups: 6, needles: [7, 8, 9, 10, 11], every: 12000, big: 2, base: 3200 },
  { ...C, rx: 5.8, rz: 5.3, h: 3.2, ups: 3, needles: [12, 13, 14, 15, 16, 17], every: 42000, big: 2, base: 16000 },
  { ...C, rx: 6.6, rz: 5.9, h: 3.8, ups: 2, needles: [18, 19, 20, 21, 22, 23], every: 90000, big: 3, base: 60000 },
];
export const GOLD = 23;
export const N_NEEDLES = 24;

/* ------------------------------ árvore ------------------------------ */
export type Cat = 'mao' | 'carga' | 'venda' | 'busca' | 'fab';
export type NodeId =
  | 'pazinha' | 'luva' | 'garfo' | 'cafe' | 'pa' | 'garfao' | 'soprador'
  | 'balde' | 'tenis' | 'balde2' | 'carrinho' | 'cacamba' | 'pneu'
  | 'preco' | 'combo' | 'selo'
  | 'faro' | 'vassoura' | 'ima' | 'sorte'
  | 'esteira' | 'veloz' | 'gerador' | 'garraMais' | 'aspMais' | 'maquMais';
export interface NodeDef {
  id: NodeId;
  cat: Cat;
  /** palheiro (1..) em que aparece */
  st: number;
  cost: number[];
  req?: NodeId;
}
export const NODES: NodeDef[] = [
  { id: 'pazinha', cat: 'mao', st: 1, cost: [110] },
  { id: 'luva', cat: 'mao', st: 1, cost: [240, 700, 2600] },
  { id: 'garfo', cat: 'mao', st: 2, cost: [2600], req: 'pazinha' },
  { id: 'cafe', cat: 'mao', st: 2, cost: [5200, 16000, 60000, 210000] },
  { id: 'pa', cat: 'mao', st: 2, cost: [15000], req: 'garfo' },
  { id: 'garfao', cat: 'mao', st: 3, cost: [70000], req: 'pa' },
  { id: 'soprador', cat: 'mao', st: 4, cost: [420000], req: 'garfao' },

  { id: 'balde', cat: 'carga', st: 1, cost: [170] },
  { id: 'tenis', cat: 'carga', st: 1, cost: [380, 1100, 6000] },
  { id: 'balde2', cat: 'carga', st: 1, cost: [850, 2100], req: 'balde' },
  { id: 'carrinho', cat: 'carga', st: 2, cost: [4200], req: 'balde' },
  { id: 'cacamba', cat: 'carga', st: 2, cost: [9000, 24000, 95000, 330000], req: 'carrinho' },
  { id: 'pneu', cat: 'carga', st: 2, cost: [7000, 40000], req: 'carrinho' },

  { id: 'preco', cat: 'venda', st: 1, cost: [300, 950, 3600, 12000, 48000, 160000, 480000] },
  { id: 'combo', cat: 'venda', st: 2, cost: [3400, 20000, 110000] },
  { id: 'selo', cat: 'venda', st: 3, cost: [90000, 380000] },

  { id: 'faro', cat: 'busca', st: 1, cost: [260, 1300, 11000] },
  { id: 'vassoura', cat: 'busca', st: 1, cost: [520] },
  { id: 'ima', cat: 'busca', st: 2, cost: [6200, 52000] },
  { id: 'sorte', cat: 'busca', st: 2, cost: [8000, 70000, 260000] },

  { id: 'esteira', cat: 'fab', st: 3, cost: [26000] },
  { id: 'veloz', cat: 'fab', st: 3, cost: [44000, 150000], req: 'esteira' },
  { id: 'gerador', cat: 'fab', st: 4, cost: [180000], req: 'esteira' },
  { id: 'garraMais', cat: 'fab', st: 4, cost: [260000, 620000], req: 'gerador' },
  { id: 'aspMais', cat: 'fab', st: 4, cost: [300000, 700000], req: 'gerador' },
  { id: 'maquMais', cat: 'fab', st: 4, cost: [350000, 800000], req: 'gerador' },
];
export const NODE = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, NodeDef>;
export type Ups = Partial<Record<NodeId, number>>;

/* ------------------------------ achados ------------------------------ */
export const FINDS = ['pato', 'meia', 'botao', 'colher', 'moeda', 'rato', 'galinha', 'bola', 'chave', 'ferradura', 'oculos', 'urso'] as const;
export type FindKind = (typeof FINDS)[number];
/** peso no sorteio e quantas "bases" vale */
export const FIND_W: Record<FindKind, [number, number]> = {
  pato: [10, 1.2],
  meia: [12, 0.8],
  botao: [12, 0.8],
  colher: [10, 1],
  moeda: [9, 2.2],
  rato: [7, 1.5],
  galinha: [6, 2.5],
  bola: [9, 1],
  chave: [5, 0.5],
  ferradura: [8, 1.6],
  oculos: [7, 1.3],
  urso: [5, 2],
};
/** o baú vale isto em "bases" */
export const CHEST_K = 9;
export const PUMPKIN_K = 12;

/* ------------------------------ bônus das agulhas ------------------------------ */
export type Bonus = 'preco' | 'mao' | 'pressa' | 'faro' | 'carga' | 'combo';
/** uma por agulha, na ordem dos ids: [bônus, quanto (%)] */
export const NEEDLE_BONUS: [Bonus, number][] = [
  ['preco', 5], ['mao', 5], ['faro', 10],
  ['carga', 5], ['pressa', 4], ['preco', 5], ['combo', 10],
  ['mao', 5], ['faro', 10], ['carga', 5], ['preco', 5], ['pressa', 4],
  ['mao', 5], ['combo', 10], ['preco', 6], ['carga', 6], ['faro', 10], ['pressa', 4],
  ['preco', 6], ['mao', 8], ['carga', 8], ['combo', 10], ['preco', 8], ['preco', 25],
];

/* ------------------------------ o que anda na esteira ------------------------------ */
/** 0 palha · 1 rolinho · 2 fardo · 3 tijolo · 4 chapéu · 5 papel */
export const LOT_VAL = [1, 1.35, 2, 3.1, 3.6, 4.6];

/* ------------------------------ máquinas ------------------------------ */
export type MachId = 'est' | 'plat' | 'rolo' | 'fardo' | 'garra' | 'asp' | 'pen' | 'scan' | 'sep' | 'tijolo' | 'chapeu' | 'papel' | 'ger';
export interface MachDef {
  id: MachId;
  /** comprimento em células na direção da esteira (largura é sempre 1) */
  len: 1 | 2;
  st: number;
  cost: number;
  /** multiplica o preço a cada uma já montada */
  grow: number;
  /** energia que gasta (− = gera) */
  en: number;
  /** transforma: tipos aceitos → sai o tipo `out`, juntando `batch` fios em `t` s */
  in?: number[];
  out?: number;
  batch?: number;
  t?: number;
  max: number;
}
export const MACHS: MachDef[] = [
  { id: 'est', len: 1, st: 3, cost: 250, grow: 1, en: 0, max: 90 },
  { id: 'plat', len: 2, st: 3, cost: 6000, grow: 2, en: 0, max: 4 },
  { id: 'rolo', len: 2, st: 3, cost: 22000, grow: 2.2, en: 0, in: [0], out: 1, batch: 90, t: 0.55, max: 4 },
  { id: 'fardo', len: 2, st: 3, cost: 60000, grow: 2.2, en: 0, in: [0, 1], out: 2, batch: 400, t: 1.5, max: 4 },
  { id: 'ger', len: 2, st: 4, cost: 60000, grow: 1.8, en: -8, max: 4 },
  { id: 'garra', len: 1, st: 4, cost: 120000, grow: 1.9, en: 3, max: 4 },
  { id: 'asp', len: 1, st: 4, cost: 200000, grow: 1.9, en: 3, max: 4 },
  { id: 'pen', len: 2, st: 4, cost: 90000, grow: 2, en: 2, max: 2 },
  { id: 'scan', len: 1, st: 4, cost: 110000, grow: 3, en: 2, max: 1 },
  { id: 'sep', len: 1, st: 4, cost: 140000, grow: 3, en: 2, max: 2 },
  { id: 'tijolo', len: 2, st: 4, cost: 150000, grow: 2.2, en: 3, in: [2], out: 3, batch: 800, t: 1.6, max: 3 },
  { id: 'chapeu', len: 2, st: 4, cost: 190000, grow: 2.2, en: 3, in: [0, 1], out: 4, batch: 260, t: 1.7, max: 3 },
  { id: 'papel', len: 2, st: 4, cost: 320000, grow: 2.2, en: 4, in: [2], out: 5, batch: 1600, t: 2.4, max: 3 },
];
export const MACH = Object.fromEntries(MACHS.map((m) => [m.id, m])) as Record<MachId, MachDef>;

/* ------------------------------ números que saem da árvore ------------------------------ */
export interface Stats {
  /** fios por punhado e segundos por punhado */
  scoop: number;
  scoopT: number;
  /** raio (mm) da mordida */
  bite: number;
  /** carga na mão/balde e no carrinho */
  cap: number;
  cart: number;
  speed: number;
  cartSpeed: number;
  price: number;
  comboMax: number;
  comboStep: number;
  /** alcance do quente/frio (m) */
  heat: number;
  /** acha enterrado a até (raio mm, cobertura mm) da mordida */
  popR: number;
  popD: number;
  luck: number;
  belt: number;
  claw: number;
  vac: number;
  mach: number;
  tool: 0 | 1 | 2 | 3 | 4 | 5;
}
export function statsOf(up: Ups, needles: readonly number[]): Stats {
  const l = (k: NodeId) => up[k] ?? 0;
  const b: Record<Bonus, number> = { preco: 0, mao: 0, pressa: 0, faro: 0, carga: 0, combo: 0 };
  for (const n of needles) b[NEEDLE_BONUS[n][0]] += NEEDLE_BONUS[n][1] / 100;
  const tool = (l('soprador') ? 5 : l('garfao') ? 4 : l('pa') ? 3 : l('garfo') ? 2 : l('pazinha') ? 1 : 0) as Stats['tool'];
  const strong = (1 + 0.22 * l('cafe')) * (1 + b.mao);
  const big = 1 + b.carga;
  return {
    tool,
    scoop: Math.round([12, 26, 62, 130, 330, 800][tool] * strong),
    scoopT: 0.62 * Math.pow(0.9, l('luva')),
    bite: [420, 460, 520, 600, 700, 800][tool],
    cap: Math.round((l('balde') ? [130, 200, 300][l('balde2')] : 24) * big),
    cart: Math.round([650, 1150, 2000, 3800, 7600][l('cacamba')] * big),
    speed: 3.1 * (1 + 0.08 * l('tenis')) * (1 + b.pressa),
    cartSpeed: 0.78 + 0.11 * l('pneu'),
    price: (1 + 0.2 * l('preco')) * (1 + 0.25 * l('selo')) * (1 + b.preco),
    comboMax: (0.3 + 0.15 * l('combo')) * (1 + b.combo),
    comboStep: 0.02,
    heat: (2 + 0.8 * l('faro')) * (1 + b.faro),
    popR: [300, 900, 1500][l('ima')],
    popD: [190, 420, 750][l('ima')],
    luck: 1 + 0.2 * l('sorte'),
    belt: 1.5 * (1 + 0.35 * l('veloz')),
    claw: 700 * (1 + 0.8 * l('garraMais')),
    vac: 240 * (1 + 0.8 * l('aspMais')),
    mach: 1 + 0.5 * l('maquMais'),
  };
}

/** caminho da melhor compra seguinte para quem não lê: a mais barata que já apareceu */
export function nextNode(up: Ups, stage: number): { n: NodeDef; cost: number } | null {
  let best: { n: NodeDef; cost: number } | null = null;
  for (const n of NODES) {
    if (n.st > stage || (n.req && !up[n.req])) continue;
    const lv = up[n.id] ?? 0;
    if (lv >= n.cost.length) continue;
    if (!best || n.cost[lv] < best.cost) best = { n, cost: n.cost[lv] };
  }
  return best;
}
