/* ============================================================
 *  OURO TRUCK — frota do jogador e catálogo da oficina (dados e contas, sem tela). O visual é só TruckLook;
 *  o que foi comprado fica em Slot.own ('peca:id') e serve em qualquer caminhão dele.
 * ============================================================ */
import { t } from '../../../i18n';
import { FIN, LOOK_GOLD, type TruckLook } from '../../../3d/vehicle/custom/look';
import { SHOP, type ShopCat } from '../../../3d/vehicle/shop';
import type { Slot } from '../save';
import type { Wear } from '../wear';

export interface Model {
  id: string;
  name: string;
  /** cavalos, torque (N·m), tanque (litros), marchas */
  cv: number;
  nm: number;
  tank: number;
  /** km por litro, vazio na estrada plana */
  kml: number;
  price: number;
  look: Partial<TruckLook>;
}
/** nomes nossos */
export const MODELS: Model[] = [
  { id: 'carcara', name: 'Carcará 440', cv: 440, nm: 2200, tank: 400, kml: 2.6, price: 0, look: {} },
  { id: 'bicudo', name: 'Bicudo 480', cv: 480, nm: 2450, tank: 560, kml: 2.5, price: 60_000, look: { chassis: 'bicudo', body: '#a81a1a', trim: '#f1e6cf', livery: 'faixas', grille: 'barras', parachoque: 'lamina-c', defletor: 'nada', antena: 'px-c', luzteto: 'ambar', escape: 'canhao-c', tanque: 'cilindro-c', stitch: '#ff5a3c', piping: '#a81a1a' } },
  { id: 'cometa', name: 'Cometa 520', cv: 520, nm: 2650, tank: 600, kml: 2.4, price: 120_000, look: { body: '#1c4fb0', trim: '#e9eef5', livery: 'onda', finish: 'perola', grille: 'laminas', rim: 'raiada', defletor: 'baixo-p', saia: 'lisa-p', milha: 'led-k', luzteto: 'barra-k', stitch: '#5fb4ff', piping: '#1c4fb0', led: '#6fc3ff' } },
  { id: 'trovao', name: 'Trovão 600', cv: 600, nm: 2950, tank: 760, kml: 2.2, price: 260_000, look: { body: '#17181b', trim: '#e0451c', livery: 'chama', finish: 'fosca', grille: 'colmeia', rim: 'estrela', parachoque: 'quebramato-k', saia: 'luzes-p', buzina: 'comboio-c', pala: 'longa-k', luzteto: 'farois-k', stitch: '#ff6a2a', piping: '#e0451c' } },
  { id: 'coronel', name: 'Coronel 680', cv: 680, nm: 3300, tank: 900, kml: 2, price: 480_000, look: { chassis: 'bicudo', body: '#103f2c', trim: '#e8b23a', livery: 'nobre', finish: 'metalica', grille: 'colmeia', rim: 'liga', rimFinish: 'espelho', parachoque: 'lamina-c', saia: 'luzes-p', buzina: 'trio-c', antena: 'px-c', luzteto: 'farois-c', escape: 'canhao-c', paralama: 'gomo-c', pala: 'longa-p', tanque: 'cilindro-c' } },
  // caminhão inteiro (não puxa carreta): barato de comprar e de rodar, leva menos
  { id: 'toco', name: 'Toco 280', cv: 280, nm: 1050, tank: 275, kml: 4.4, price: 38_000, look: { chassis: 'toco', bed: 'madeira-d', body: '#2f7fcf', trim: '#f1e6cf', livery: 'faixas', defletor: 'nada' } },
];
export const modelOf = (id: string): Model => MODELS.find((m) => m.id === id) ?? MODELS[0];
export interface Owned {
  /** número dele na frota (não muda) */
  id: number;
  m: string;
  look: TruckLook;
  /** motor preparado 0..3 */
  eng: number;
  /** sujeira 0 (limpo) … 1 (barro): ver care.ts */
  dirt?: number;
  /** desgaste peça por peça (wear.ts) */
  wear?: Wear;
  /** motorista dono do volante (Driver.id); sem isto, qualquer um pega */
  drv?: number;
  /** quilômetros no painel, quanto já rendeu e quanto já gastou de conserto */
  km?: number;
  made?: number;
  cost?: number;
  /** quanto custou, se veio do mercado de usados */
  pago?: number;
  /** defeitos do usado (usados.ts); `v` = já descoberto */
  def?: Defeito[];
}
export type DefK = 'motor' | 'cambio' | 'chassi' | 'ferrugem' | 'ar' | 'eletrica' | 'radiador' | 'km';
export interface Defeito {
  k: DefK;
  v: boolean;
}
/** quilômetros do primeiro caminhão, que já veio usado */
export const KM_CARCARA = 318_400;
export const ENGINE = [0, 15_000, 45_000, 120_000];
export const newTruck = (m: Model, id = 1): Owned => ({ id, m: m.id, look: { ...LOOK_GOLD, ...m.look }, eng: 0 });
export const mine = (s: Slot): Owned => s.fleet[s.cur] ?? s.fleet[0];
/** põe mais um caminhão na frota */
export function addTruck(s: Slot, m: string): Owned {
  const o = newTruck(modelOf(m), 1 + s.fleet.reduce((n, f) => Math.max(n, f.id), 0));
  s.fleet.push(o);
  return o;
}
/** passa a dirigir outro caminhão da frota. Falso = está na estrada com um motorista */
export function assume(s: Slot, o: Owned): boolean {
  const i = s.fleet.indexOf(o);
  if (i < 0 || s.co.staff.some((d) => d.run?.truck === o.id)) return false;
  mine(s).look = s.look;
  s.cur = i;
  s.look = o.look;
  return true;
}
/** o primeiro Carcará foi de graça; outro igual custa isto (senão era só vender e pegar de novo) */
export const MINIMO = 25_000;
/** caminhão livre daquele modelo; -1 = não tem, ou estão todos na estrada com motoristas */
export function parked(s: Slot, m: string): number {
  if (mine(s).m === m) return s.cur;
  return s.fleet.findIndex((f) => f.m === m && !s.co.staff.some((d) => d.run?.truck === f.id));
}
export interface Stats {
  cv: number;
  nm: number;
  tank: number;
}
export const statsOf = (o: Owned): Stats => {
  const m = modelOf(o.m);
  return { cv: Math.round(m.cv * (1 + 0.07 * o.eng)), nm: Math.round((m.nm * (1 + 0.07 * o.eng)) / 10) * 10, tank: m.tank };
};
/** marchas da caixa de cada modelo, como nos de verdade: leve de 6, bicudo antigo de 10, pesados de 12 a 18 */
const MARCHAS: Record<string, number> = { toco: 6, bicudo: 10, cometa: 14, trovao: 16, coronel: 18 };
export const marchasOf = (o: Owned): number => MARCHAS[o.m] ?? (modelOf(o.m).cv < 330 ? 6 : 12);
export const TOP: Stats = { cv: 830, nm: 4000, tank: 900 };

/** quanto do tanque gasta por km, comparado ao primeiro caminhão (motor forte bebe mais, tanque grande dura mais) */
export const thirst = (o: Owned): number => {
  const m = modelOf(o.m);
  return ((MODELS[0].kml / m.kml) * (1 + 0.05 * o.eng) * MODELS[0].tank) / m.tank;
};

/* ------------------------------ peças ------------------------------ */
/** campos da aparência, mais: caminhão, motor, pintura pronta e altura da suspensão */
export type CatId = 'truck' | 'engine' | 'paint' | 'sus' | keyof TruckLook;
export type CatKind = 'truck' | 'engine' | 'set' | 'sus' | 'color' | 'part' | 'look' | 'text';
export interface Cat {
  id: CatId;
  kind: CatKind;
  name: () => string;
  /** cor: uma comprada vale para todos os caminhões. Texto e suspensão: paga uma vez e muda à vontade */
  price: number;
  /** pode ficar sem */
  none?: boolean;
  /** lista da loja (3d/vehicle/shop.ts), quando a peça vem de lá */
  shop?: ShopCat;
}
const OWN: Cat[] = [
  { id: 'truck', kind: 'truck', name: () => t('ouro.k.truck', 'Caminhões'), price: 0 },
  { id: 'engine', kind: 'engine', name: () => t('ouro.k.engine', 'Motor'), price: 0 },
  { id: 'paint', kind: 'set', name: () => t('ouro.k.ready', 'Prontas'), price: 5200 },
  { id: 'body', kind: 'color', name: () => t('ouro.k.color', 'Cor'), price: 600 },
  { id: 'trim', kind: 'color', name: () => t('ouro.k.trim', 'Segunda cor'), price: 600 },
  { id: 'livery', kind: 'look', name: () => t('ouro.k.livery', 'Desenho'), price: 2400 },
  { id: 'finish', kind: 'look', name: () => t('ouro.k.finish', 'Brilho'), price: 3000 },
  { id: 'flipK', kind: 'look', name: () => t('ouro.k.flip', 'Muda de cor'), price: 4200 },
  { id: 'flip', kind: 'color', name: () => t('ouro.k.flipC', 'Cor do reflexo'), price: 900 },
  { id: 'sus', kind: 'sus', name: () => t('ouro.k.sus', 'Suspensão'), price: 9500 },
];
const COLOR: Partial<Record<CatId, number>> = { rimColor: 600, head: 700, led: 800 };
const cats = new Map<CatId, Cat>(OWN.map((c) => [c.id, c]));
for (const c of SHOP) if (!c.range) cats.set(c.id, { id: c.id, kind: c.kind, name: c.name, price: c.kind === 'color' ? (COLOR[c.id] ?? 400) : (c.items[0]?.price ?? 0), none: c.none, shop: c });
export const catOf = (id: CatId): Cat => cats.get(id)!;
/** tem o que escolher? (som e luva ficam escondidos até ganharem opções) */
export const hasStock = (c: Cat): boolean => c.kind === 'text' || c.kind === 'color' || options(c).length > 1;

const SHADES = ['#e8a01c', '#c2261c', '#e0451c', '#ffcf2e', '#2f9b3f', '#103f2c', '#1fa8a0', '#1c4fb0', '#5fb4ff', '#6a3fc0', '#d94a9a', '#6b3a1e', '#f4f1e8', '#9aa3ac', '#4a5058', '#17181b'];
/** tons de couro, tecido e plástico da cabine */
const INNER = ['#1a1a1c', '#3a3735', '#4a4f56', '#7f858b', '#c9bda8', '#efe6d0', '#5a2f18', '#8a5a34', '#b8693a', '#7a1c18', '#a5281f', '#1f3358', '#2c5f8f', '#1d4a36', '#51327a', '#c4437f', '#d98a1e', '#e2b53c'];
const LIGHTS = ['#ffb032', '#fff6e4', '#ffffff', '#ff4a3c', '#ff7a1a', '#6fc3ff', '#3f7cff', '#7dff8a', '#c58bff', '#ff6ad0'];
const LOOKS: Partial<Record<CatId, string[]>> = {
  livery: ['liso', 'nobre', 'faixas', 'onda', 'chama', 'lapidado'],
  finish: ['brilho', 'metalica', 'perola', 'fosca', 'espelho'],
  flipK: ['nada', 'leve', 'forte'],
  led: LIGHTS, head: LIGHTS, nums: LIGHTS, needle: LIGHTS,
  stitch: ['#f0a92a', '#ff5a3c', '#5fb4ff', '#7dff8a', '#ffffff', '#ff8ad0', '#17181b', '#c9bda8', '#c2261c', '#6a3fc0'],
};
for (const k of ['seat', 'core', 'piping', 'dash', 'dash2', 'woodColor', 'door', 'roof', 'floor', 'mat', 'curtain', 'steerColor', 'spoke'] as const) LOOKS[k] = INNER;

/** pinturas prontas: a lataria inteira de uma vez */
export const PAINTS: { id: string; name: () => string; price: number; look: Pick<TruckLook, 'body' | 'trim' | 'livery' | 'finish' | 'flip' | 'flipK'> }[] = (
  [
    ['ouro', 'Ouro nobre', 0, '#e8a01c', '#101013', 'nobre', 'metalica'],
    ['ipe', 'Ipê', 3800, '#f0b81a', '#1d4a2e', 'onda', 'perola'],
    ['estrada', 'Estradeiro', 3800, '#b3201c', '#f3ead6', 'faixas', 'brilho'],
    ['oceano', 'Mar aberto', 4600, '#0f4f8a', '#e8f1f6', 'onda', 'perola'],
    ['brasa', 'Brasa', 5200, '#17181b', '#ff5a1c', 'chama', 'fosca'],
    ['mata', 'Mata fechada', 4600, '#14442f', '#d8b25a', 'nobre', 'metalica'],
    ['geada', 'Geada', 5200, '#eef3f6', '#2f7fcf', 'lapidado', 'perola'],
    ['terra', 'Barro vermelho', 3800, '#8a3a1e', '#e9cfa2', 'faixas', 'fosca'],
    ['noite', 'Noite de lua', 5800, '#141a34', '#b9c6e8', 'onda', 'metalica'],
    ['acai', 'Açaí', 5200, '#4a1f5e', '#e9b8d8', 'lapidado', 'metalica'],
    ['espelho', 'Espelhado', 9800, '#dfe4e8', '#17181b', 'liso', 'espelho'],
    ['besouro', 'Besouro', 12500, '#0f5a4a', '#101013', 'liso', 'metalica', '#7a3cff', 'forte'],
    ['chiclete', 'Chiclete', 4600, '#e85a9e', '#fff3f8', 'onda', 'brilho'],
    ['aurora', 'Aurora', 13500, '#1c2a7a', '#e9eef5', 'nobre', 'perola', '#ff4a9a', 'forte'],
  ] as const
).map(([id, nome, price, body, trim, livery, finish, flip, flipK]) => ({ id, name: () => t(`ouro.paint.${id}`, nome), price, look: { body, trim, livery, finish, flip: flip ?? '#7a3cff', flipK: flipK ?? 'nada' } }));
/** alturas prontas da suspensão: frente/traseira em centímetros */
const SUS: [string, () => string][] = [
  ['0/0', () => t('ouro.s.stock', 'De fábrica')],
  ['-10/-10', () => t('ouro.s.low', 'Rebaixado')],
  ['0/14', () => t('ouro.s.lift1', 'Traseira alta')],
  ['-4/26', () => t('ouro.s.lift2', 'Arqueado')],
  ['-10/42', () => t('ouro.s.lift3', 'Arqueado no máximo')],
  ['24/24', () => t('ouro.s.high', 'Alto')],
];
/** opções de uma categoria (para peça, só o id; o acabamento é escolhido à parte) */
export function options(c: Cat): string[] {
  if (c.kind === 'truck') return [...MODELS].sort((a, b) => a.price - b.price).map((m) => m.id);
  if (c.kind === 'engine') return ['0', '1', '2', '3'];
  if (c.kind === 'set') return PAINTS.map((p) => p.id);
  if (c.kind === 'sus') return SUS.map((q) => q[0]);
  if (c.kind === 'color') return LOOKS[c.id] ?? SHADES;
  if (c.shop) return [...(c.none ? ['nada'] : []), ...c.shop.items.map((p) => p.id)];
  return LOOKS[c.id] ?? [];
}
/** opção em uso agora ('' = nenhuma da lista) */
export const current = (o: Owned, c: Cat): string => (c.kind === 'truck' ? o.m : c.kind === 'engine' ? String(o.eng) : worn(o.look, c));
export function worn(l: TruckLook, c: Cat): string {
  if (c.kind === 'set') return PAINTS.find((p) => Object.entries(p.look).every(([k, v]) => l[k as keyof TruckLook] === v || (k === 'flip' && l.flipK === 'nada')))?.id ?? '';
  if (c.kind === 'sus') return `${l.susF}/${l.susR}`;
  const v = String(l[c.id as keyof TruckLook]);
  return v === 'nenhum' ? 'nada' : c.kind === 'part' ? v.split('-')[0] : v;
}
export function priceOf(c: Cat, id: string): number {
  if (c.kind === 'truck') return Math.max(MINIMO, modelOf(id).price);
  if (c.kind === 'engine') return ENGINE[Number(id)] ?? 0;
  if (c.kind === 'set') return PAINTS.find((p) => p.id === id)?.price ?? c.price;
  if (id === 'nada' || id === '') return 0;
  if (c.shop && c.kind !== 'color' && c.kind !== 'text') return c.shop.items.find((p) => p.id === id)?.price ?? 0;
  if (c.kind === 'look') return Math.round((c.price * (1 + 0.45 * Math.max(0, options(c).indexOf(id) - 1))) / 100) * 100;
  return c.price;
}
/** o que fica gravado como dele: a opção, ou a categoria inteira (texto e suspensão) */
const deed = (c: Cat, id: string): string => `${c.id}:${c.kind === 'text' || c.kind === 'sus' ? '*' : id}`;
/** já é dele? O que vem no caminhão de fábrica também conta */
export function owned(s: Slot, c: Cat, id: string): boolean {
  if (id === 'nada' || id === '') return true;
  if (c.kind === 'truck') return s.fleet.some((f) => f.m === id);
  if (c.kind === 'engine') return Number(id) <= mine(s).eng;
  return s.own.includes(deed(c, id)) || (c.kind !== 'text' && !priceOf(c, id)) || current(newTruck(modelOf(mine(s).m)), c) === id;
}
/** visual com a opção aplicada; mantém o acabamento se a peça nova aceitar (o kit confere) */
export function dressed(l: TruckLook, c: Cat, id: string, fin = ''): TruckLook {
  if (c.kind === 'truck' || c.kind === 'engine') return l;
  if (c.kind === 'set') return { ...l, ...PAINTS.find((p) => p.id === id)?.look };
  if (c.kind === 'sus') {
    const [susF, susR] = id.split('/');
    return { ...l, susF, susR };
  }
  if (id === 'nada') return { ...l, [c.id]: c.id === 'trinket' ? 'nenhum' : id };
  const ok = finsOf(c, id);
  if (!ok.length) return { ...l, [c.id]: id };
  const was = String(l[c.id as keyof TruckLook]).split('-');
  const f = ok.includes(fin) ? fin : was[0] === id && ok.includes(was[1]) ? was[1] : ok[0];
  return { ...l, [c.id]: `${id}-${f}` };
}
/** acabamentos que a peça aceita (códigos de FIN); o primeiro é o de fábrica */
export function finsOf(c: Cat, id: string): string[] {
  const l = c.kind === 'part' ? c.shop?.items.find((p) => p.id === id)?.fin : null;
  return (l ?? []).map((f) => Object.keys(FIN).find((k) => FIN[k] === f)!);
}
/** tem o modelo, mas todos estão na estrada com motoristas */
export const away = (s: Slot, m: string): boolean => parked(s, m) < 0 && s.fleet.some((f) => f.m === m);
/** compra (ou só veste, se já tem) e grava. Devolve falso se faltou dinheiro */
export function buy(s: Slot, c: Cat, id: string, fin = ''): boolean {
  const has = owned(s, c, id);
  // o que ele tem está na estrada com um motorista
  if (c.kind === 'truck' && away(s, id)) return false;
  const price = has ? 0 : priceOf(c, id);
  if (price > s.money) return false;
  s.money -= price;
  mine(s).look = s.look;
  if (c.kind === 'truck') {
    let i = parked(s, id);
    if (i < 0) i = s.fleet.indexOf(addTruck(s, id));
    s.cur = i;
    s.look = mine(s).look;
    return true;
  }
  if (c.kind === 'engine') {
    mine(s).eng = Number(id);
    return true;
  }
  // o que estava montado continua sendo dele, mesmo o que veio de graça nas versões de teste
  if (c.kind !== 'text' && c.kind !== 'sus') {
    const old = deed(c, current(mine(s), c));
    if (!s.own.includes(old)) s.own.push(old);
  }
  if (!has) s.own.push(deed(c, id));
  s.look = mine(s).look = dressed(s.look, c, id, fin);
  return true;
}

/* ------------------------------ nomes ------------------------------ */
export const catName = (id: CatId): string => catOf(id).name();
export function optName(c: Cat, id: string): string {
  if (c.kind === 'sus') return SUS.find((q) => q[0] === id)?.[1]() ?? '';
  if (id === 'nada') return t('ouro.o.none', 'Sem');
  if (c.kind === 'truck') return modelOf(id).name;
  if (c.kind === 'engine') return id === '0' ? t('ouro.o.stock', 'De fábrica') : t('ouro.o.stage', 'Preparo {n}', { n: id });
  if (c.kind === 'set') return PAINTS.find((p) => p.id === id)?.name() ?? '';
  if (c.kind === 'color') return '';
  if (c.kind === 'text') return id.replace(/_/g, ' ');
  if (c.shop) return c.shop.items.find((p) => p.id === id)?.name() ?? id;
  return ({
    'livery.liso': t('ouro.o.plain', 'Liso'), 'livery.nobre': t('ouro.o.noble', 'Nobre'), 'livery.faixas': t('ouro.o.stripes', 'Faixas'), 'livery.onda': t('ouro.o.wave', 'Onda'), 'livery.chama': t('ouro.o.flame', 'Chamas'), 'livery.lapidado': t('ouro.o.cut', 'Lapidado'),
    'finish.brilho': t('ouro.o.gloss', 'Brilhante'), 'finish.metalica': t('ouro.o.metal', 'Metálica'), 'finish.perola': t('ouro.o.pearl', 'Pérola'), 'finish.fosca': t('ouro.o.matte', 'Fosca'), 'finish.espelho': t('ouro.o.chrome', 'Espelhada'),
    'flipK.leve': t('ouro.o.flip1', 'Um pouco'), 'flipK.forte': t('ouro.o.flip2', 'Camaleão'),
  } as Record<string, string>)[`${c.id}.${id}`] ?? id;
}
