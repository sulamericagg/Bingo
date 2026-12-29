/* ============================================================
 *  OURO TRUCK — frota do jogador e catálogo da oficina (dados e contas, sem tela). O visual é só TruckLook;
 *  o que foi comprado fica em Slot.own ('peca:id') e serve em qualquer caminhão dele.
 * ============================================================ */
import { TESTE } from '../../../core/teste';
import { t } from '../../../i18n';
import { FIN, LOOK_GOLD, type Fit, type TruckLook } from '../../../3d/vehicle/custom/look';
import { PARTS, type Slot as KitSlot } from '../../../3d/vehicle/kit/spec';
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
}
export const ENGINE = [0, 15_000, 45_000, 120_000];
export const newTruck = (m: Model, id = 1): Owned => ({ id, m: m.id, look: { ...LOOK_GOLD, ...m.look }, eng: 0 });
export const mine = (s: Slot): Owned => s.fleet[s.cur] ?? s.fleet[0];
/** põe mais um caminhão na frota */
export function addTruck(s: Slot, m: string): Owned {
  const o = newTruck(modelOf(m), 1 + s.fleet.reduce((n, f) => Math.max(n, f.id), 0));
  s.fleet.push(o);
  return o;
}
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
export const TOP: Stats = { cv: 830, nm: 4000, tank: 900 };

/** quanto do tanque gasta por km, comparado ao primeiro caminhão (motor forte bebe mais, tanque grande dura mais) */
export const thirst = (o: Owned): number => {
  const m = modelOf(o.m);
  return ((MODELS[0].kml / m.kml) * (1 + 0.05 * o.eng) * MODELS[0].tank) / m.tank;
};

/* ------------------------------ peças ------------------------------ */
export type CatId = 'truck' | 'engine' | 'body' | 'trim' | 'finish' | 'livery' | 'rim' | 'rimColor' | 'tyre' | 'grille' | Fit | 'steer' | 'quilt' | 'seat' | 'stitch' | 'trinket' | 'led';
export type CatKind = 'truck' | 'engine' | 'color' | 'part' | 'look';
export interface Cat {
  id: CatId;
  kind: CatKind;
  /** onde a câmera olha: encaixe do kit, 'dentro' ou o caminhão todo */
  at: KitSlot | 'dentro' | 'banco' | null;
  /** preço de cada opção (a primeira de fábrica é grátis) */
  price: number;
  /** pode ficar sem */
  none?: boolean;
}
export const CATS: Cat[] = [
  { id: 'truck', kind: 'truck', at: null, price: 0 },
  { id: 'engine', kind: 'engine', at: 'grade', price: 0 },
  { id: 'body', kind: 'color', at: null, price: 600 },
  { id: 'livery', kind: 'look', at: null, price: 2400 },
  { id: 'trim', kind: 'color', at: null, price: 600 },
  { id: 'finish', kind: 'look', at: null, price: 3000 },
  { id: 'rim', kind: 'look', at: 'roda', price: 3600 },
  { id: 'rimColor', kind: 'color', at: 'roda', price: 600 },
  { id: 'tyre', kind: 'look', at: 'pneu', price: 2800 },
  { id: 'parachoque', kind: 'part', at: 'parachoque', price: 4200 },
  { id: 'grille', kind: 'look', at: 'grade', price: 2600 },
  { id: 'milha', kind: 'part', at: 'milha', price: 1800, none: true },
  { id: 'luzteto', kind: 'part', at: 'luzteto', price: 2600, none: true },
  { id: 'buzina', kind: 'part', at: 'buzina', price: 2200, none: true },
  { id: 'antena', kind: 'part', at: 'antena', price: 900, none: true },
  { id: 'defletor', kind: 'part', at: 'defletor', price: 3800, none: true },
  { id: 'pala', kind: 'part', at: 'pala', price: 1600, none: true },
  { id: 'retrovisor', kind: 'part', at: 'retrovisor', price: 2400 },
  { id: 'escape', kind: 'part', at: 'escape', price: 3200, none: true },
  { id: 'tanque', kind: 'part', at: 'tanque', price: 3000 },
  { id: 'saia', kind: 'part', at: 'saia', price: 3400, none: true },
  { id: 'paralama', kind: 'part', at: 'paralama', price: 2000 },
  { id: 'clima', kind: 'part', at: 'clima', price: 2600, none: true },
  { id: 'steer', kind: 'look', at: 'dentro', price: 2200 },
  { id: 'seat', kind: 'color', at: 'banco', price: 500 },
  { id: 'quilt', kind: 'look', at: 'banco', price: 1800 },
  { id: 'stitch', kind: 'color', at: 'banco', price: 300 },
  { id: 'led', kind: 'color', at: 'dentro', price: 800 },
  { id: 'trinket', kind: 'look', at: 'dentro', price: 700 },
];
const SHADES = ['#e8a01c', '#c2261c', '#e0451c', '#ffcf2e', '#2f9b3f', '#103f2c', '#1fa8a0', '#1c4fb0', '#5fb4ff', '#6a3fc0', '#d94a9a', '#6b3a1e', '#f4f1e8', '#9aa3ac', '#4a5058', '#17181b'];
const LOOKS: Partial<Record<CatId, string[]>> = {
  livery: ['liso', 'nobre', 'faixas', 'onda', 'chama', 'lapidado'],
  finish: ['brilho', 'metalica', 'perola', 'fosca', 'espelho'],
  rim: ['aco', 'liga', 'raiada', 'estrela'],
  tyre: ['estrada', 'misto', 'barro'],
  grille: ['laminas', 'colmeia', 'barras'],
  steer: ['classico', 'esporte', 'madeira'],
  quilt: ['liso', 'gomos', 'losango'],
  trinket: ['nenhum', 'pepita', 'pinheiro', 'boneco', 'bandeirolas'],
  led: ['#ffb032', '#ff4a3c', '#6fc3ff', '#7dff8a', '#c58bff', '#ffffff'],
  stitch: ['#f0a92a', '#ff5a3c', '#5fb4ff', '#7dff8a', '#ffffff', '#ff8ad0', '#17181b'],
  seat: ['#1a1a1c', '#5a2f18', '#7a1c18', '#1f3358', '#d8cbb0', '#4a4f56'],
};
export const catOf = (id: CatId): Cat => CATS.find((c) => c.id === id)!;
/** opções de uma categoria (para peça, só o id; o acabamento é escolhido à parte) */
export function options(c: Cat): string[] {
  if (c.kind === 'truck') return MODELS.map((m) => m.id);
  if (c.kind === 'engine') return ['0', '1', '2', '3'];
  if (c.kind === 'part') return [...(c.none ? ['nada'] : []), ...PARTS[c.id as Fit].map((p) => p.id)];
  return LOOKS[c.id] ?? SHADES;
}
/** opção em uso agora */
export function current(o: Owned, c: Cat): string {
  if (c.kind === 'truck') return o.m;
  if (c.kind === 'engine') return String(o.eng);
  const v = String(o.look[c.id as keyof TruckLook]);
  return c.kind === 'part' ? v.split('-')[0] : v;
}
export function priceOf(c: Cat, id: string): number {
  if (c.kind === 'truck') return modelOf(id).price;
  if (c.kind === 'engine') return ENGINE[Number(id)] ?? 0;
  if (id === 'nada' || id === 'nenhum') return 0;
  const i = options(c).filter((x) => x !== 'nada' && x !== 'nenhum').indexOf(id);
  return c.kind === 'color' ? c.price : Math.round((c.price * (1 + 0.45 * Math.max(0, i))) / 100) * 100;
}
/** já é dele? O que vem no caminhão de fábrica também conta */
export function owned(s: Slot, c: Cat, id: string): boolean {
  if (TESTE || id === 'nada' || id === 'nenhum') return true;
  if (c.kind === 'truck') return s.fleet.some((f) => f.m === id);
  if (c.kind === 'engine') return Number(id) <= mine(s).eng;
  return s.own.includes(`${c.id}:${id}`) || current(newTruck(modelOf(mine(s).m)), c) === id;
}
/** visual com a opção aplicada; mantém o acabamento se a peça nova aceitar (o kit confere) */
export function dressed(l: TruckLook, c: Cat, id: string, fin = ''): TruckLook {
  if (c.kind === 'truck' || c.kind === 'engine') return l;
  if (c.kind !== 'part') return { ...l, [c.id]: id };
  const ok = finsOf(c, id);
  const was = String(l[c.id as Fit]).split('-');
  const f = ok.includes(fin) ? fin : was[0] === id && ok.includes(was[1]) ? was[1] : ok[0];
  return { ...l, [c.id]: id !== 'nada' && f ? `${id}-${f}` : id };
}
/** acabamentos que a peça aceita (códigos de FIN); o primeiro é o de fábrica */
export function finsOf(c: Cat, id: string): string[] {
  if (c.kind !== 'part') return [];
  const l = PARTS[c.id as Fit].find((p) => p.id === id)?.fin ?? [];
  return l.map((f) => Object.keys(FIN).find((k) => FIN[k] === f)!);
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
  if (!has) s.own.push(`${c.id}:${id}`);
  s.look = mine(s).look = dressed(s.look, c, id, fin);
  return true;
}

/* ------------------------------ nomes ------------------------------ */
export function catName(id: CatId): string {
  const n: Record<CatId, string> = {
    truck: t('ouro.k.truck', 'Caminhões'), engine: t('ouro.k.engine', 'Motor'), body: t('ouro.k.body', 'Pintura'), trim: t('ouro.k.trim', 'Segunda cor'), finish: t('ouro.k.finish', 'Brilho'), livery: t('ouro.k.livery', 'Desenho'),
    rim: t('ouro.k.rim', 'Rodas'), rimColor: t('ouro.k.rimColor', 'Cor da roda'), tyre: t('ouro.k.tyre', 'Pneus'), grille: t('ouro.k.grille', 'Grade'), parachoque: t('ouro.k.bumper', 'Para-choque'), milha: t('ouro.k.fog', 'Farol de milha'),
    luzteto: t('ouro.k.roof', 'Luz do teto'), buzina: t('ouro.k.horn', 'Buzina'), antena: t('ouro.k.antenna', 'Antena'), defletor: t('ouro.k.deflector', 'Defletor'), pala: t('ouro.k.visor', 'Pala'), retrovisor: t('ouro.k.mirror', 'Espelhos'),
    escape: t('ouro.k.exhaust', 'Escapamento'), tanque: t('ouro.k.tank', 'Tanque'), saia: t('ouro.k.skirt', 'Saia'), paralama: t('ouro.k.fender', 'Para-lama'), clima: t('ouro.k.air', 'Climatizador'), steer: t('ouro.k.wheel', 'Volante'),
    seat: t('ouro.k.seat', 'Cor do banco'), quilt: t('ouro.k.quilt', 'Costura'), stitch: t('ouro.k.thread', 'Cor da linha'), led: t('ouro.k.led', 'Luz de dentro'), trinket: t('ouro.k.trinket', 'Enfeite'),
  };
  return n[id];
}
export function optName(c: Cat, id: string): string {
  if (id === 'nada' || id === 'nenhum') return t('ouro.o.none', 'Sem');
  if (c.kind === 'truck') return modelOf(id).name;
  if (c.kind === 'engine') return id === '0' ? t('ouro.o.stock', 'De fábrica') : t('ouro.o.stage', 'Preparo {n}', { n: id });
  if (c.kind === 'color') return '';
  const k = `${c.id}.${id}`;
  const n: Record<string, string> = {
    'livery.liso': t('ouro.o.plain', 'Liso'), 'livery.nobre': t('ouro.o.noble', 'Nobre'), 'livery.faixas': t('ouro.o.stripes', 'Faixas'), 'livery.onda': t('ouro.o.wave', 'Onda'), 'livery.chama': t('ouro.o.flame', 'Chamas'), 'livery.lapidado': t('ouro.o.cut', 'Lapidado'),
    'finish.brilho': t('ouro.o.gloss', 'Brilhante'), 'finish.metalica': t('ouro.o.metal', 'Metálica'), 'finish.perola': t('ouro.o.pearl', 'Pérola'), 'finish.fosca': t('ouro.o.matte', 'Fosca'), 'finish.espelho': t('ouro.o.chrome', 'Espelhada'),
    'rim.aco': t('ouro.o.steel', 'Aço'), 'rim.liga': t('ouro.o.alloy', 'Liga'), 'rim.raiada': t('ouro.o.spoke', 'Raiada'), 'rim.estrela': t('ouro.o.star', 'Estrela'),
    'tyre.estrada': t('ouro.o.road', 'Estrada'), 'tyre.misto': t('ouro.o.mixed', 'Misto'), 'tyre.barro': t('ouro.o.mud', 'Barro'),
    'grille.laminas': t('ouro.o.blades', 'Lâminas'), 'grille.colmeia': t('ouro.o.honey', 'Colmeia'), 'grille.barras': t('ouro.o.bars', 'Barras'),
    'steer.classico': t('ouro.o.classic', 'Clássico'), 'steer.esporte': t('ouro.o.sport', 'Esporte'), 'steer.madeira': t('ouro.o.wood', 'Madeira'),
    'quilt.liso': t('ouro.o.plain', 'Liso'), 'quilt.gomos': t('ouro.o.ribs', 'Gomos'), 'quilt.losango': t('ouro.o.diamond', 'Losango'),
    'trinket.pepita': t('ouro.o.nugget', 'Pepita'), 'trinket.pinheiro': t('ouro.o.pine', 'Pinheirinho'), 'trinket.boneco': t('ouro.o.doll', 'Boneco'), 'trinket.bandeirolas': t('ouro.o.flags', 'Bandeirinhas'),
    'antena.chicote': t('ouro.o.whip', 'Chicote'), 'antena.px': t('ouro.o.cb', 'Rádio'), 'antena.satelite': t('ouro.o.sat', 'Satélite'), 'antena.barbatana': t('ouro.o.fin', 'Barbatana'),
    'buzina.dupla': t('ouro.o.horn2', 'Dupla'), 'buzina.trio': t('ouro.o.horn3', 'Tripla'), 'buzina.comboio': t('ouro.o.hornT', 'De trem'),
    'milha.redondo': t('ouro.o.round', 'Redondo'), 'milha.amarelo': t('ouro.o.yellow', 'Amarelo'), 'milha.led': t('ouro.o.led', 'LED'),
    'parachoque.liso': t('ouro.o.stock', 'De fábrica'), 'parachoque.lamina': t('ouro.o.blade', 'Lâmina'), 'parachoque.quebramato': t('ouro.o.bull', 'Quebra-mato'),
    'defletor.baixo': t('ouro.o.low', 'Baixo'), 'defletor.alto': t('ouro.o.high', 'Alto'), 'defletor.asa': t('ouro.o.wing', 'Asa'),
    'escape.curvo': t('ouro.o.curve', 'Curvo'), 'escape.canhao': t('ouro.o.cannon', 'Canhão'), 'escape.lateral': t('ouro.o.side', 'Lateral'),
    'tanque.aluminio': t('ouro.o.alu', 'Alumínio'), 'tanque.cilindro': t('ouro.o.cyl', 'Cilindro'), 'tanque.caixa': t('ouro.o.box', 'Com caixa'),
    'saia.lisa': t('ouro.o.plain', 'Liso'), 'saia.luzes': t('ouro.o.lights', 'Com luzes'), 'saia.tubo': t('ouro.o.tube', 'Tubo'),
    'retrovisor.duplo': t('ouro.o.double', 'Duplo'), 'retrovisor.bracos': t('ouro.o.arms', 'Braço longo'), 'retrovisor.camera': t('ouro.o.cam', 'Câmera'),
    'clima.caixa': t('ouro.o.boxy', 'Caixa'), 'clima.baixo': t('ouro.o.low', 'Baixo'), 'pala.fume': t('ouro.o.smoke', 'Fumê'), 'pala.longa': t('ouro.o.long', 'Longa'),
    'luzteto.ambar': t('ouro.o.amber', 'Âmbar'), 'luzteto.barra': t('ouro.o.ledbar', 'Barra de LED'), 'luzteto.farois': t('ouro.o.lamps', 'Faróis'),
    'paralama.arco': t('ouro.o.stock', 'De fábrica'), 'paralama.gomo': t('ouro.o.each', 'Um por roda'), 'paralama.quarto': t('ouro.o.quarter', 'Curto'),
  };
  return n[k] ?? id;
}
