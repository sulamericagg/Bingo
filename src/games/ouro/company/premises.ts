/* ============================================================
 *  OURO TRUCK — ESCRITÓRIOS (lógica pura). Um por cidade, cada um com cinco salas, móveis em três níveis, piso e parede.
 *  Móvel melhor = mais conforto; conforto = os motoristas rendem mais. As mesas da sala de trabalho são as vagas.
 *  Entregar numa cidade onde a empresa tem escritório paga um extra.
 * ============================================================ */
import type { Slot } from '../save';
import { OFFICE, type Company } from './staff';

export const ROOMS = ['recepcao', 'chefe', 'trabalho', 'copa', 'banheiro'] as const;
export type RoomId = (typeof ROOMS)[number];
export type ItemId =
  | 'balcao' | 'sofa' | 'bebida' | 'tv' | 'planta'
  | 'mesa' | 'estante' | 'poltrona' | 'quadro'
  | 'mesas' | 'arquivo' | 'impressora' | 'mapa' | 'ar'
  | 'geladeira' | 'fogao' | 'jantar' | 'cafe'
  | 'vaso' | 'pia' | 'chuveiro';
export const IN: Record<RoomId, ItemId[]> = {
  recepcao: ['balcao', 'sofa', 'bebida', 'tv', 'planta'],
  chefe: ['mesa', 'estante', 'poltrona', 'quadro'],
  trabalho: ['mesas', 'arquivo', 'impressora', 'mapa', 'ar'],
  copa: ['geladeira', 'fogao', 'jantar', 'cafe'],
  banheiro: ['vaso', 'pia', 'chuveiro'],
};
export const roomOf = (i: ItemId): RoomId => ROOMS.find((r) => IN[r].includes(i))!;
/** preço do primeiro nível; o segundo custa 9 vezes isso e o terceiro, 45 */
const BASE: Record<ItemId, number> = {
  balcao: 1500, sofa: 900, bebida: 1200, tv: 800, planta: 300,
  mesa: 1800, estante: 900, poltrona: 1000, quadro: 500,
  mesas: 0, arquivo: 700, impressora: 1100, mapa: 400, ar: 1600,
  geladeira: 1400, fogao: 1600, jantar: 700, cafe: 500,
  vaso: 600, pia: 700, chuveiro: 1300,
};
const STEP = [1, 9, 45];
export const TOP = 3;
/** estilos de piso e de parede: 0 é o velho, que já vem */
export const STYLES = 4;
const STYLE_PRICE = [0, 1200, 9000, 48_000];
/** pontos de conforto que cada um vale por nível */
const WORTH = 1;

export interface Premises {
  town: number;
  /** nível de cada móvel (não está aqui = 0). Na sede, as mesas moram em Company.office */
  lv: Partial<Record<ItemId, number>>;
  floor: Partial<Record<RoomId, number>>;
  wall: Partial<Record<RoomId, number>>;
  /** estilos já comprados: 'recepcao:f2' */
  own: string[];
}
export const newPremises = (town: number): Premises => ({ town, lv: {}, floor: {}, wall: {}, own: [] });
/** todos os escritórios; o primeiro é a sede e sempre existe */
export function premisesOf(s: Slot): Premises[] {
  const L = (s.co.offices ??= []);
  if (!L.length) L.push(newPremises(s.town));
  for (const p of L) {
    p.lv ??= {};
    p.floor ??= {};
    p.wall ??= {};
    p.own ??= [];
  }
  return L;
}
export const levelOf = (co: Company, p: Premises, i: ItemId): number => (i === 'mesas' && co.offices?.[0] === p ? co.office : (p.lv[i] ?? 0));
export const topOf = (i: ItemId): number => (i === 'mesas' ? OFFICE.length - 1 : TOP);
/** preço do próximo nível; 0 = já está no último */
export function itemPrice(co: Company, p: Premises, i: ItemId): number {
  const l = levelOf(co, p, i);
  if (l >= topOf(i)) return 0;
  return i === 'mesas' ? OFFICE[l + 1].price : BASE[i] * STEP[l];
}
/** compra o próximo nível. Falso = sem dinheiro ou já no último */
export function buyItem(s: Slot, p: Premises, i: ItemId): boolean {
  const n = itemPrice(s.co, p, i);
  if (!n || s.money < n) return false;
  s.money -= n;
  if (i === 'mesas' && s.co.offices?.[0] === p) s.co.office++;
  else p.lv[i] = levelOf(s.co, p, i) + 1;
  return true;
}
export type Side = 'floor' | 'wall';
const key = (r: RoomId, k: Side, n: number): string => `${r}:${k[0]}${n}`;
export const hasStyle = (p: Premises, r: RoomId, k: Side, n: number): boolean => n === 0 || p.own.includes(key(r, k, n));
export const stylePrice = (n: number): number => STYLE_PRICE[n] ?? 0;
/** aplica o piso ou a parede; compra antes, se ainda não tem */
export function setStyle(s: Slot, p: Premises, r: RoomId, k: Side, n: number): boolean {
  if (!hasStyle(p, r, k, n)) {
    if (s.money < stylePrice(n)) return false;
    s.money -= stylePrice(n);
    p.own.push(key(r, k, n));
  }
  p[k][r] = n;
  return true;
}
/** quanto da sala está pronto, 0..1 */
export function roomPart(co: Company, p: Premises, r: RoomId): number {
  let have = 0;
  let all = 0;
  for (const i of IN[r]) {
    have += (levelOf(co, p, i) / topOf(i)) * TOP * WORTH;
    all += TOP * WORTH;
  }
  for (const k of ['floor', 'wall'] as Side[]) {
    have += p[k][r] ?? 0;
    all += STYLES - 1;
  }
  return have / all;
}
/** conforto do escritório, 0..1 */
export const comfort = (co: Company, p: Premises): number => ROOMS.reduce((n, r) => n + roomPart(co, p, r), 0) / ROOMS.length;
/** conforto da empresa: média dos escritórios (filial nova e vazia não derruba a sede) */
export const comfortAll = (co: Company): number => {
  const L = co.offices ?? [];
  return L.length ? Math.max(comfort(co, L[0]), L.reduce((n, p) => n + comfort(co, p), 0) / L.length) : 0;
};
/** quanto o conforto faz os motoristas renderem a mais: até 8% */
export const moodK = (co: Company): number => 1 + 0.08 * comfortAll(co);
/** extra por entregar (ou carregar) onde a empresa tem escritório */
export const LOCAL = 0.08;
export const localK = (co: Company, from: number, to: number): number => ((co.offices ?? []).some((p) => p.town === from || p.town === to) ? 1 + LOCAL : 1);
/** filial nova: cada uma custa mais que a anterior */
export const branchPrice = (co: Company): number => 120_000 * Math.max(1, co.offices?.length ?? 1) ** 2;
export function openBranch(s: Slot, town: number): Premises | null {
  const L = premisesOf(s);
  const n = branchPrice(s.co);
  if (s.money < n || L.some((p) => p.town === town)) return null;
  s.money -= n;
  const p = newPremises(town);
  L.push(p);
  return p;
}
/** quanto já foi posto nos escritórios (para o valor da empresa) */
export function investedIn(co: Company): number {
  let n = 0;
  (co.offices ?? []).forEach((p, k) => {
    for (let i = 1; i <= levelOf(co, p, 'mesas'); i++) n += OFFICE[i].price;
    for (const r of ROOMS) for (const i of IN[r]) if (i !== 'mesas') for (let l = 0; l < levelOf(co, p, i); l++) n += BASE[i] * STEP[l];
    for (const o of p.own) n += stylePrice(Number(o.slice(-1)));
    n += k ? 120_000 * k * k : 0;
  });
  return n;
}
