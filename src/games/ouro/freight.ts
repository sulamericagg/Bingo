/* ============================================================
 *  OURO TRUCK — fretes (lógica pura, sem tela): o que levar, para onde, quanto paga. O pagamento sai de
 *  números que o servidor pode conferir depois (distância, tempo mínimo possível, estrago).
 *   paper = km do papel (o que o mural mostra) · km = km dirigidos de verdade.
 * ============================================================ */
import { mapa, usaMapa, type Mapa } from './mapa';

export type Cargo =
  | 'graos' | 'areia' | 'adubo' | 'brita' | 'cafe' | 'minerio'
  | 'cana' | 'leite' | 'fruta' | 'tijolo' | 'madeira' | 'racao' | 'movel' | 'geladeira' | 'vidro' | 'brinquedo' | 'tubo' | 'remedio' | 'motor' | 'animais' | 'combustivel'
  | 'iate' | 'escavadeira' | 'trator' | 'locomotiva' | 'colheitadeira' | 'turbina' | 'forno';
/** jeito da carreta: caçamba, baú, baú frio, prancha ou tanque */
export type Bed = 'granel' | 'gaiola' | 'bau' | 'frio' | 'prancha' | 'tanque';
export interface CargoDef {
  t: number;
  pay: number;
  color: number;
  bed: Bed;
  /** carga especial: vai com carro de escolta e anda mais devagar (limite em km/h) */
  escort?: number;
  /** id do modelo em src/3d/vehicle/cargo, quando existir */
  model?: string;
}
export const CARGO: Record<Cargo, CargoDef> = {
  graos: { t: 22, pay: 1, color: 0xd9a441, bed: 'granel' },
  areia: { t: 26, pay: 1.05, color: 0xc9b083, bed: 'granel' },
  adubo: { t: 20, pay: 1.15, color: 0x9a8f86, bed: 'granel' },
  brita: { t: 30, pay: 1.25, color: 0x77777a, bed: 'granel' },
  cafe: { t: 16, pay: 1.35, color: 0x6b3f22, bed: 'granel' },
  minerio: { t: 34, pay: 1.6, color: 0x8a5a2c, bed: 'granel' },
  cana: { t: 27, pay: 1.04, color: 0x93a04a, bed: 'gaiola' },
  racao: { t: 18, pay: 1.02, color: 0xb98a4e, bed: 'bau' },
  leite: { t: 17, pay: 1.08, color: 0xf2f4f6, bed: 'tanque' },
  fruta: { t: 14, pay: 1.12, color: 0xe2572c, bed: 'frio' },
  tijolo: { t: 29, pay: 1.12, color: 0xb5532f, bed: 'prancha' },
  madeira: { t: 27, pay: 1.18, color: 0xa8713c, bed: 'prancha' },
  brinquedo: { t: 9, pay: 1.2, color: 0xffb02e, bed: 'bau' },
  movel: { t: 12, pay: 1.22, color: 0x8f5f36, bed: 'bau' },
  tubo: { t: 25, pay: 1.28, color: 0x4f86b8, bed: 'prancha' },
  geladeira: { t: 13, pay: 1.32, color: 0xdfe5ea, bed: 'bau' },
  vidro: { t: 21, pay: 1.42, color: 0x9fd4dc, bed: 'prancha' },
  remedio: { t: 10, pay: 1.5, color: 0xffffff, bed: 'frio' },
  motor: { t: 24, pay: 1.55, color: 0x5d6b78, bed: 'prancha' },
  combustivel: { t: 28, pay: 1.62, color: 0x2a1d10, bed: 'tanque' },
  animais: { t: 6, pay: 1.38, color: 0xc98a4a, bed: 'prancha', model: 'animais' },
  trator: { t: 19, pay: 1.4, color: 0x2f9b3f, bed: 'prancha', escort: 70, model: 'trator' },
  escavadeira: { t: 30, pay: 1.45, color: 0xf0a51c, bed: 'prancha', escort: 70, model: 'escavadeira' },
  colheitadeira: { t: 26, pay: 1.5, color: 0xc8321e, bed: 'prancha', escort: 65, model: 'colheitadeira' },
  iate: { t: 28, pay: 1.6, color: 0xf4f7fa, bed: 'prancha', escort: 65, model: 'iate' },
  turbina: { t: 32, pay: 1.65, color: 0xe9edf0, bed: 'prancha', escort: 60, model: 'turbina' },
  forno: { t: 38, pay: 1.7, color: 0x7f8a94, bed: 'prancha', escort: 60, model: 'forno' },
  locomotiva: { t: 46, pay: 1.75, color: 0x2a5f9e, bed: 'prancha', escort: 60, model: 'locomotiva' },
};
/** conjuntos com mais de um reboque: carga (t), quanto paga a mais, nível da empresa e velocidade máxima deles na estrada */
export type RigKind = 'bitrem' | 'rodotrem' | 'tritrem';
export interface RigDef {
  t: number;
  pay: number;
  lvl: number;
  max: number;
  /** comprimento (m) e eixos do conjunto, com o cavalo */
  m: number;
  axles: number;
  /** peso vazio dos reboques (t): com o cavalo de 9 t e a carga dá os 57 e os 74 t da lei */
  tare: number;
}
export const RIGS: Record<RigKind, RigDef> = {
  bitrem: { t: 37, pay: 1.45, lvl: 3, max: 80, m: 19.8, axles: 7, tare: 11 },
  rodotrem: { t: 48, pay: 1.8, lvl: 4, max: 80, m: 25, axles: 9, tare: 17 },
  tritrem: { t: 48, pay: 1.95, lvl: 5, max: 80, m: 30, axles: 9, tare: 17 },
};
/** nome de estrada, igual em toda língua */
export const RIG_NAME: Record<RigKind, string> = { bitrem: 'Bitrem', rodotrem: 'Rodotrem', tritrem: 'Tritrem' };
/** em que conjunto cada carga pode ir */
export const RIG_OF: Partial<Record<Cargo, RigKind[]>> = {
  graos: ['bitrem', 'rodotrem'], cafe: ['bitrem'], adubo: ['bitrem', 'rodotrem'], areia: ['bitrem'], brita: ['bitrem', 'rodotrem'], minerio: ['rodotrem'],
  combustivel: ['bitrem'], leite: ['bitrem'], madeira: ['tritrem'], cana: ['tritrem'],
};
/** o conjunto do frete, se ele tem um que existe (viagem salva ou vinda da rede pode trazer qualquer coisa) */
export const rigOf = (j: Pick<Job, 'rig' | 'cargo'>): RigKind | undefined => (j.rig && RIG_OF[j.cargo]?.includes(j.rig) ? j.rig : undefined);
/** o mesmo frete em mais reboques */
export const asRig = (j: Job, rig: RigKind): Job => ({ ...j, rig, pay: round(j.pay * RIGS[rig].pay), max: RIGS[rig].max });
export const tonsOfJob = (j: Pick<Job, 'rig' | 'cargo'>): number => { const k = rigOf(j); return k ? RIGS[k].t : CARGO[j.cargo].t; };
const ALL = Object.keys(CARGO) as Cargo[];
/** cargas comuns e especiais */
export const KINDS = ALL.filter((c) => !CARGO[c].escort);
/** especiais cujo modelo 3D ainda não chegou: fora do mural até lá */
const SOON: Cargo[] = ['locomotiva', 'colheitadeira', 'turbina'];
export const SPECIAL = ALL.filter((c) => CARGO[c].escort && !SOON.includes(c));
/** quem manda a carga (nomes inventados) */
export const FIRMS: Record<Cargo, [string, string]> = {
  graos: ['Celeiro Joaninha', 'Grãos do Lajedo'],
  areia: ['Areal Curupira', 'Duna Mansa'],
  adubo: ['Terra Fofa', 'Minhoca Feliz'],
  brita: ['Pedreira Trovão', 'Rocha Funda'],
  cafe: ['Café do Mirante', 'Grão Serelepe'],
  minerio: ['Mina Pirilampo', 'Garimpo Fundo'],
  cana: ['Usina Garapa', 'Canavial Vento Bom'],
  racao: ['Ração Patota', 'Cocho Cheio'],
  leite: ['Leiteria Nuvem', 'Curral Azul'],
  fruta: ['Pomar Sabiá', 'Quintal Doce'],
  tijolo: ['Olaria Tatu', 'Barro Vivo'],
  madeira: ['Serraria Pica-pau', 'Tora Certa'],
  brinquedo: ['Fábrica Pipoca', 'Pião Maluco'],
  movel: ['Móveis Carambola', 'Casa Balaio'],
  tubo: ['Canos Minhocão', 'Tubos Riacho'],
  geladeira: ['Geleira Azul', 'Frio Pingo'],
  vidro: ['Vidraria Cristalina', 'Janela Clara'],
  remedio: ['Farmácia Alecrim', 'Saúde Já Já'],
  motor: ['Oficina Trovoada', 'Motores Besouro'],
  combustivel: ['Refinaria Boitatá', 'Base Lamparina'],
  animais: ['Fazenda Vaquinha', 'Curral Feliz'],
  trator: ['Tratores Jerico', 'Campo Forte'],
  escavadeira: ['Obras Tamanduá', 'Terra Virada'],
  colheitadeira: ['Safra Gigante', 'Roça Nova'],
  iate: ['Estaleiro Maresia', 'Marina Boto'],
  turbina: ['Usina Ventania', 'Hélice Gigante'],
  forno: ['Siderúrgica Fornalha', 'Caldeiraria Vulcão'],
  locomotiva: ['Trilhos da Serra', 'Ferrovia Apito'],
};
/* 8 regiões × 3 cidades vizinhas (21 a 37 km). A cidade i é da região i % 8. */
export const TOWNS = [
  'Vila Dourada', 'Água Clara', 'Pedra Lisa', 'Lagoa Seca', 'Serra Verde', 'Vale do Sol', 'Rio Fundo', 'Morro Alto',
  'Campo Belo', 'Buriti', 'Jatobá', 'Aroeira', 'Pinhal Novo', 'Três Pontes', 'Barra Funda', 'Chapadinha',
  'Santa Lua', 'Igarapé Manso', 'Coqueiral', 'Porto Conchas', 'Neblina', 'Girassol', 'Farol do Sul', 'Cerradinho',
];
const REGION: [number, number][] = [[1500, 1300], [400, 300], [2500, 500], [2300, 1050], [1750, 2050], [1200, 1800], [1350, 3130], [700, 1250]];
export function placeOf(i: number): [number, number] {
  const r = REGION[i % 8];
  const ring = Math.floor(i / 8);
  if (!ring) return r;
  const a = (i % 8) * 1.1 + (ring === 2 ? 1.15 : 0);
  // uma vizinha a uns 21 km e outra a uns 35
  const d = ring === 1 ? 17.6 + (i % 4) * 0.5 : 28 + (i % 3) * 1.4;
  return [r[0] + Math.cos(a) * d, r[1] + Math.sin(a) * d];
}
/** troca as cidades inventadas pelas do mapa grande (chamar antes de abrir o save) */
export function useTowns(m: Mapa): void {
  usaMapa(m);
  TOWNS.splice(0, TOWNS.length, ...m.cidades.map((c) => c.nome));
}
/** estado da cidade ('' nas cidades inventadas) */
export const ufOf = (i: number): string => mapa()?.cidades[i]?.uf ?? '';
/** km de estrada entre duas cidades, no papel (13 a ~3.600) */
export function paperKm(a: number, b: number): number {
  const m = mapa();
  if (m) return m.km(a, b);
  const p = placeOf(a);
  const q = placeOf(b);
  return Math.max(13, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) * 1.18));
}
/** papel → dirigido: metade nos curtos; nos longos encurta mais e nunca passa de 44 km (uns 38 min) */
export function driveKm(paper: number): number {
  const m = mapa();
  if (m) return m.dirige(paper);
  const k = paper <= 40 ? paper / 2 : 20 + (24 * Math.log(paper / 40)) / Math.log(91);
  return Math.round(Math.min(44, k) * 10) / 10;
}

/** coleta no caminho: para na cidade, carrega e segue */
export interface Stop {
  town: number;
  cargo: Cargo;
  /** reboques depois desta parada (2 = bitrem) */
  rigs: 1 | 2;
}
/** a estrada já sabe parar no meio? Enquanto não, o mural não cria frete com coleta */
export const STOPS_ON = false;
export type Sky = 'clear' | 'cloudy' | 'rain';
export interface Job {
  id: number;
  cargo: Cargo;
  from: number;
  to: number;
  /** km dirigidos */
  km: number;
  pay: number;
  /** hora da saída e céu */
  hour: number;
  sky: Sky;
  seed: number;
  /** km do papel (viagem salva antiga não tem) */
  paper?: number;
  firm?: string;
  /** carga especial: paga o dobro, vai com escolta */
  gold?: boolean;
  /** limite de velocidade da carga especial (km/h) */
  max?: number;
  /** veio de leilão: quanto a empresa pagou por ele */
  bid?: number;
  /** frete de comboio: dá para ir com outros jogadores */
  crew?: boolean;
  /** bitrem, rodotrem ou tritrem; sem isto, uma carreta só */
  rig?: RigKind;
  /** coletas no caminho, na ordem */
  via?: Stop[];
}
export interface Leg {
  from: number;
  to: number;
  paper: number;
  km: number;
  rigs: 1 | 2;
  cargo: Cargo[];
}
/** os trechos da viagem, um por parada. Frete comum tem um só */
export function legs(j: Job): Leg[] {
  const V = j.via ?? [];
  if (!V.length) return [{ from: j.from, to: j.to, paper: paperOf(j), km: j.km, rigs: 1, cargo: [j.cargo] }];
  const T = [j.from, ...V.map((v) => v.town), j.to];
  const P = T.slice(1).map((b, i) => paperKm(T[i], b));
  const all = P.reduce((a, b) => a + b, 0);
  return P.map((paper, i) => ({ from: T[i], to: T[i + 1], paper, km: Math.round((j.km * paper * 10) / all) / 10, rigs: i ? V[i - 1].rigs : 1, cargo: [j.cargo, ...V.slice(0, i).map((v) => v.cargo)] }));
}
/** acrescenta uma coleta numa cidade do caminho (a que menos desvia) e vira bitrem */
export function withStop(j: Job, R: Rng): Job {
  const straight = paperKm(j.from, j.to);
  const c = TOWNS.map((_, i) => i).filter((i) => i !== j.from && i !== j.to && ligadas(i, j.from) && paperKm(j.from, i) > straight * 0.2 && paperKm(i, j.to) > straight * 0.2).sort((a, b) => paperKm(j.from, a) + paperKm(a, j.to) - paperKm(j.from, b) - paperKm(b, j.to));
  if (!c.length || straight < 200) return j;
  const town = c[Math.floor(R() * Math.min(3, c.length))];
  // tanque não mistura: o segundo leva o mesmo líquido
  const same = KINDS.filter((k) => k !== j.cargo && CARGO[k].bed === CARGO[j.cargo].bed && CARGO[k].bed !== 'tanque');
  const cargo = same[Math.floor(R() * same.length)] ?? j.cargo;
  const paper = paperKm(j.from, town) + paperKm(town, j.to);
  return { ...j, via: [{ town, cargo, rigs: 2 }], paper, km: driveKm(paper), pay: round(fare(j.cargo, paper) * 1.45) };
}
export const paperOf = (j: Job): number => j.paper ?? Math.round(j.km * 2);
/** minutos de direção, para mostrar antes de sair */
export const driveMin = (j: Job): number => Math.max(1, Math.round((j.km / Math.min(68, (j.max ?? 99) - 4)) * 60));
const round = (n: number) => (n < 10000 ? Math.round(n / 50) * 50 : Math.round(n / 100) * 100);
/** tabela: saída + km dirigidos + km do papel, vezes o tipo da carga */
export const fare = (cargo: Cargo, paper: number): number => round((1200 + 290 * driveKm(paper) + 0.9 * paper) * CARGO[cargo].pay);

export type Rng = () => number;
export function rng(seed: number): Rng {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}
export function makeJob(id: number, cargo: Cargo, from: number, to: number, R: Rng, k = 1): Job {
  const paper = paperKm(from, to);
  const w = R();
  return {
    id, cargo, from, to, paper, km: driveKm(paper), pay: round(fare(cargo, paper) * (0.94 + R() * 0.12) * k),
    hour: 6 + Math.floor(R() * 32) / 2, sky: w < 0.55 ? 'clear' : w < 0.8 ? 'cloudy' : 'rain', seed: Math.floor(R() * 1e6) + 1, firm: FIRMS[cargo][R() < 0.5 ? 0 : 1],
    ...(CARGO[cargo].escort ? { max: CARGO[cargo].escort } : {}),
  };
}
export const near = (town: number): number[] => mapa() ? perto(town).slice(0, 3) : [0, 1, 2].map((r) => (town % 8) + r * 8).filter((i) => i !== town);
export const far = (town: number): number[] => mapa() ? perto(town).slice(TOWNS.length < 8 ? 0 : 2) : TOWNS.map((_, i) => i).filter((i) => i % 8 !== town % 8).sort((a, b) => paperKm(town, a) - paperKm(town, b));
/** as duas cidades têm estrada aberta entre si? */
export const ligadas = (a: number, b: number): boolean => (mapa()?.regiao?.(a) ?? 0) === (mapa()?.regiao?.(b) ?? 0);
const perto = (town: number): number[] => TOWNS.map((_, i) => i).filter((i) => i !== town && ligadas(town, i)).sort((a, b) => paperKm(town, a) - paperKm(town, b));
/** frete em caminhão da empresa de lá: leva o motorista para a outra região do mapa (e traz de volta). Um por dia */
export function fora(day: number, town: number): Job | null {
  const L = TOWNS.map((_, i) => i).filter((i) => !ligadas(town, i));
  if (!L.length) return null;
  const R = rng(day * 6151 + (mapa()?.regiao?.(town) ?? 0) * 7717 + 29);
  for (let i = 0; i < 3; i++) R();
  const V = (mapa()?.vitrine ?? []).filter(([a]) => L.includes(a));
  if (!V.length) return null;
  const [from, to] = V[day % V.length];
  const C: Cargo[] = ['madeira', 'graos', 'fruta', 'racao', 'cafe', 'tijolo'];
  return makeJob(900_000_000 + (day % 1_000_000) * 40 + from, C[Math.floor(R() * C.length)], from, to, R, 1.25);
}
/** o mural do dia saindo desta cidade, sempre o mesmo para o mesmo dia e cidade: 2 curtos de comboio em cima,
 *  6 diretos e 1 especial (dourado, com escolta, paga o dobro) */
export function board(day: number, town: number): Job[] {
  const R = rng(day * 7919 + town * 104729 + 13);
  for (let i = 0; i < 3; i++) R();
  const bag = [...KINDS].sort((a, b) => CARGO[a].pay - CARGO[b].pay);
  const pick = (lo: number, hi: number): Cargo => {
    const i = Math.min(bag.length - 1, Math.floor((lo + R() * (hi - lo)) * bag.length));
    return bag.splice(i, 1)[0];
  };
  const F = far(town);
  const N = near(town);
  // no mapa grande a maioria é de perto: sobra uma ou outra atravessando o país
  const to = (a: number, b: number) => F[Math.floor((a + R() * (b - a)) ** (mapa() ? 1.9 : 1) * F.length)];
  const plan: [number, Cargo][] = [
    [N[0], pick(0, 0.4)], [N[1], pick(0.2, 0.7)],
    [to(0, 0.3), pick(0, 0.6)], [to(0.1, 0.45), pick(0.3, 1)], [to(0.3, 0.6), pick(0, 0.7)],
    [to(0.45, 0.8), pick(0.2, 1)], [to(0.6, 1), pick(0, 0.8)], [to(0.75, 1), pick(0.5, 1)],
  ];
  const out: Job[] = plan.map(([t, c], i) => ({ ...makeJob(day * 20 + i, c, town, t, R), ...(i < 2 ? { crew: true } : {}) }));
  const g: Job = { ...makeJob(day * 20 + 9, SPECIAL[Math.floor(R() * SPECIAL.length)], town, to(0.1, 0.95), R), gold: true };
  g.pay = round(g.pay * 2);
  out.splice(2 + Math.floor(R() * 3), 0, g);
  return out;
}
export interface Bill {
  base: number;
  care: number;
  time: number;
  total: number;
  stars: number;
}
/** dmg 0..100, sec = tempo de estrada */
export function bill(j: Job, dmg: number, sec: number): Bill {
  const care = Math.round(j.pay * 0.2 * Math.max(0, 1 - dmg / 25));
  // no prazo = média de 55 km/h (carga especial: 18 a menos que o limite dela)
  const ok = sec <= (j.km / Math.min(55, (j.max ?? 99) - 18)) * 3600;
  const time = ok ? Math.round(j.pay * 0.15) : 0;
  const cut = Math.round(j.pay * Math.min(0.5, (Math.max(0, dmg - 10) / 100) * 0.7));
  return { base: j.pay - cut, care, time, total: j.pay - cut + care + time, stars: 1 + (dmg < 12 ? 1 : 0) + (ok ? 1 : 0) };
}
/** plausível? (o servidor usa a mesma conta): ninguém faz a rota acima de 130 km/h de média */
export const plausible = (j: Job, sec: number): boolean => sec >= (j.km / 130) * 3600;
