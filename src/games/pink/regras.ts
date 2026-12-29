/* ============================================================
 *  BLOOP PINK / MERCADINHO — regras que impedem o jogo de travar.
 *   · cada produto no móvel dele (café não entra no hortifrúti);
 *   · lugar do atendente e do cliente em volta de cada móvel;
 *   · "o que falta para vender hoje" e o empréstimo do banco: por pior que o jogador
 *     gaste, sempre existe um próximo passo.
 *  Só contas (sem three.js), para dar para testar sozinho.
 * ============================================================ */
import type { CatId, Product } from './catalog';
import { PRODUCTS, PROD, unlocked } from './catalog';
import { FURN, GROCERY_FURN, SHOP_FURN, type FurnKind } from './data';
import type { ShopSave } from './save';

/* ------------------------------ produto × móvel ------------------------------ */
const SHELVES: FurnKind[] = ['shelf', 'gondola', 'table', 'shelfLux', 'tableRound'];
const PLACE: Partial<Record<CatId, FurnKind[]>> = {
  fruit: ['crate'],
  veg: ['crate'],
  bakery: ['bakery', 'table'],
  dairy: ['fridge'],
  meat: ['butcher', 'freezer'],
  frozen: ['freezer'],
  drinks: ['shelf', 'gondola', 'table', 'fridge'],
};
/** móveis que recebem este produto (o primeiro é o mais indicado) */
export const placesFor = (p: Product): FurnKind[] => PLACE[p.cat] ?? SHELVES;
export const accepts = (p: Product, k: FurnKind): boolean => placesFor(p).includes(k);
export const isDisplay = (k: FurnKind): boolean => FURN[k].group === 'shelf';

/* ------------------------------ quem fica onde ------------------------------ */
export interface Area {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
export interface Zone extends Area {
  who: 'staff' | 'cust';
}
/** chão que precisa ficar livre em volta do móvel (r = quartos de volta; frente = +z com r 0) */
export function zonesOf(k: FurnKind, x: number, z: number, r: number): Zone[] {
  const d = FURN[k];
  const out: Zone[] = [];
  const add = (who: Zone['who'], side: 1 | -1, depth: number, w = d.w) => {
    const a = d.d / 2;
    const c = Math.round(Math.cos((r * Math.PI) / 2));
    const s = Math.round(Math.sin((r * Math.PI) / 2));
    const P = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
    const [ax, az] = P(-w / 2, side * a);
    const [bx, bz] = P(w / 2, side * (a + depth));
    out.push({ who, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) });
  };
  if (d.group === 'checkout') {
    // lugar para dois clientes na frente: caixa virado para a parede não passa
    add('cust', 1, 1.25);
    if (k !== 'selfcheck') add('staff', -1, 0.85);
  } else if (k === 'gondola' || k === 'table') {
    add('cust', 1, 0.55);
    add('cust', -1, 0.55);
  } else if (d.group === 'shelf' || d.group === 'tester') add('cust', 1, 0.6);
  else if (k === 'desk') add('staff', 1, 0.6);
  return out;
}
export const overlaps = (a: Area, b: Area, e = 0.02): boolean => a.x0 < b.x1 - e && a.x1 > b.x0 + e && a.z0 < b.z1 - e && a.z1 > b.z0 + e;

/* ------------------------------ grade do chão ------------------------------ */
/** quadradinhos do chão: o móvel ocupa sempre um número inteiro deles */
export interface Grid {
  x0: number;
  z0: number;
  cx: number;
  cz: number;
  nx: number;
  nz: number;
}
export const CELL = 0.25;
export function gridOf(a: Area): Grid {
  const nx = Math.max(1, Math.round((a.x1 - a.x0) / CELL));
  const nz = Math.max(1, Math.round((a.z1 - a.z0) / CELL));
  return { x0: a.x0, z0: a.z0, nx, nz, cx: (a.x1 - a.x0) / nx, cz: (a.z1 - a.z0) / nz };
}
/** quantos quadradinhos o móvel ocupa */
export const cellsOf = (g: Grid, w: number, d: number): [number, number] => [Math.min(g.nx, Math.max(1, Math.ceil((w - 0.03) / g.cx))), Math.min(g.nz, Math.max(1, Math.ceil((d - 0.03) / g.cz)))];
/** centro do móvel encaixado a partir do quadradinho (i, j) */
export function cellPos(g: Grid, i: number, j: number, n: [number, number]): [number, number] {
  const ci = Math.max(0, Math.min(g.nx - n[0], i));
  const cj = Math.max(0, Math.min(g.nz - n[1], j));
  return [g.x0 + (ci + n[0] / 2) * g.cx, g.z0 + (cj + n[1] / 2) * g.cz];
}

/* ------------------------------ o que falta para vender ------------------------------ */
export type NeedKind = 'checkout' | 'display' | 'stock';
export interface Need {
  k: NeedKind;
  /** quanto custa resolver (menor preço) */
  cost: number;
  /** móvel ou produto sugerido */
  furn?: FurnKind;
  prod?: string;
}
/** produtos que existem na loja agora (prateleira, caixas, caminhão, mão) */
export type StockList = Iterable<string>;
const boxCost = (p: Product) => p.cost * p.box;
/** primeira coisa que falta para conseguir vender; null = a loja já pode funcionar */
export function whatsMissing(s: ShopSave, shelved: StockList, loose: StockList): Need | null {
  const kinds = new Set(s.furn.map((f) => f.k));
  const open = (k: FurnKind) => FURN[k].lvl <= s.lvl;
  const list = (s.kind === 'grocery' ? GROCERY_FURN : SHOP_FURN).filter(open);
  // móvel guardado resolve de graça
  const kept = (Object.keys(s.kept ?? {}) as FurnKind[]).filter((k) => (s.kept![k] ?? 0) > 0);
  if (![...kinds].some((k) => FURN[k].group === 'checkout')) {
    const kc = kept.find((k) => FURN[k].group === 'checkout');
    if (kc) return { k: 'checkout', cost: 0, furn: kc };
    return { k: 'checkout', cost: FURN.checkout.price, furn: 'checkout' };
  }
  const mine = [...kinds].filter(isDisplay);
  if (!mine.length) {
    // o móvel mais barato que serve para algum produto já liberado (ou que já está na caixa)
    const have = [...loose].map((id) => PROD[id]).filter(Boolean);
    const kd = kept.filter(isDisplay).find((k) => !have.length || have.some((p) => accepts(p, k)));
    if (kd) return { k: 'display', cost: 0, furn: kd };
    const use = list.filter(isDisplay).filter((k) => (have.length ? have.some((p) => accepts(p, k)) : true));
    const k = (use.length ? use : list.filter(isDisplay)).sort((a, b) => FURN[a].price - FURN[b].price)[0] ?? 'shelf';
    return { k: 'display', cost: FURN[k].price, furn: k };
  }
  for (const id of shelved) if (PROD[id]) return null;
  for (const id of loose) if (PROD[id] && mine.some((k) => accepts(PROD[id], k))) return null;
  const sell = PRODUCTS.filter((p) => unlocked(p, s.lvl, s.lic) && mine.some((k) => accepts(p, k))).sort((a, b) => boxCost(a) - boxCost(b))[0];
  if (sell) return { k: 'stock', cost: boxCost(sell), prod: sell.id };
  // os móveis da loja não servem para nada que já pode vender: falta uma prateleira
  const k = list.filter(isDisplay).sort((a, b) => FURN[a].price - FURN[b].price)[0] ?? 'shelf';
  return { k: 'display', cost: FURN[k].price, furn: k };
}

/* ------------------------------ banco: empréstimo que salva ------------------------------ */
/** dívida máxima: passou disso o banco ajuda de graça (nunca vira bola de neve) */
export const LOAN_MAX = 3000;
/** parte das vendas do dia que paga a dívida */
export const LOAN_CUT = 0.3;
/** quanto o banco empresta para resolver o que falta (0 = não precisa) */
export function rescue(s: ShopSave, need: Need | null): number {
  if (!need || s.money >= need.cost) return 0;
  return Math.ceil((need.cost - s.money + 60) / 50) * 50;
}
export function takeLoan(s: ShopSave, n: number): void {
  s.money += n;
  s.loan = Math.min(LOAN_MAX, (s.loan ?? 0) + n);
}
/** contas do fim do dia: a conta nunca fica negativa (o que faltar vira dívida); devolve o que pagou da dívida */
export function settleDay(s: ShopSave, bills: number, sales: number): number {
  s.money -= bills;
  if (s.money < 0) {
    s.loan = Math.min(LOAN_MAX, (s.loan ?? 0) - s.money);
    s.money = 0;
    return 0;
  }
  const pay = Math.round(Math.min(s.loan ?? 0, sales * LOAN_CUT, s.money) * 100) / 100;
  s.loan = Math.round(((s.loan ?? 0) - pay) * 100) / 100;
  s.money = Math.round((s.money - pay) * 100) / 100;
  return pay;
}
/** quanto se recebe ao vender um móvel usado */
export const resale = (k: FurnKind): number => Math.round(FURN[k].price * 0.6);
