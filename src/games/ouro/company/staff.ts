/* ============================================================
 *  OURO TRUCK — FUNCIONÁRIOS E ESCRITÓRIO (lógica pura). O motorista faz UMA viagem por você: leva o dobro do
 *  tempo que você levaria, corre com o jogo fechado e, na volta, deixa um recibo para você receber. Cada viagem
 *  ocupa um motorista e um caminhão; o caminhão que você dirige também está ocupado.
 *  A hora é a da empresa (`Company.at`): só anda para a frente. Ver `clock()`.
 * ============================================================ */
import { driveMin, paperOf, rng, type Job } from '../freight';
import type { Slot } from '../save';
import { localK, moodK, type Premises } from './premises';
import { fixAllCost, overall, tire, wearOf } from '../wear';
import { MINIMO, modelOf, MODELS, type Owned } from './trucks';
import { podeTrem, puxa, sabe } from './nivel';
import { ficou } from './usados';

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export type Oops = '' | 'atraso' | 'multa' | 'avaria';
/** a conta de uma viagem de funcionário */
export interface Costs {
  gross: number;
  /** diesel e pedágio */
  fuel: number;
  wage: number;
  /** multa, atraso ou conserto */
  loss: number;
  net: number;
  oops: Oops;
}
export interface Run extends Costs {
  job: Job;
  /** id do caminhão */
  truck: number;
  /** início e fim, na hora da empresa (ms) */
  t0: number;
  t1: number;
  /** quantas vezes a secretária ainda manda de novo */
  left: number;
}
export interface Driver {
  id: number;
  name: string;
  /** qual personagem é (ver Cast em host.ts) */
  face: number;
  lvl: number;
  xp: number;
  /** salário por hora de trabalho */
  sal: number;
  /** cuidado 0..1: menos atraso, multa e avaria */
  care: number;
  run: Run | null;
  seed: number;
  trips: number;
  km: number;
  made: number;
}
/** viagem concluída, esperando você receber */
export interface Receipt extends Costs {
  who: string;
  face: number;
  cargo: Job['cargo'];
  from: number;
  to: number;
  paper: number;
  at: number;
}
/** gente do escritório: um de cada cargo */
export type Role = 'assistente' | 'contador';
export interface Aux {
  role: Role;
  name: string;
  face: number;
  /** 1 a 3; treinar sobe */
  lvl: number;
  /** salário por viagem de motorista (sem viagem, não custa) */
  sal: number;
}
/** contas da empresa, desde o começo */
export interface Book {
  /** seus fretes */
  own: number;
  /** o que os motoristas trouxeram, já sem o custo deles */
  staff: number;
  /** prêmio, roleta, vídeo, venda */
  other: number;
  /** tudo que saiu */
  out: number;
  /** quanto havia no caixa na última conta */
  last: number;
  /** últimos dias: [dia, entrou, saiu] */
  days: [number, number, number][];
}
export interface Company {
  aux?: Aux[];
  offices?: Premises[];
  book?: Book;
  /** quanto já faturou (dá o nível) */
  xp: number;
  office: number;
  /** secretária: 0 = não tem */
  sec: number;
  staff: Driver[];
  /** candidatos: muda a cada contratação */
  pool: number;
  /** hora da empresa (ms): a conta dos motoristas está feita até aqui */
  at: number;
  /** recibos a receber */
  done: Receipt[];
  /** fretes ganhos no leilão, esperando você ou um motorista */
  won: Job[];
  auctions: number;
  gold: number;
  staffTrips: number;
  staffKm: number;
  /** segundos que VOCÊ passou na estrada */
  road: number;
  goal: number;
  goal0: number;
  /** último dia em que a roleta grátis girou */
  spin?: number;
  /** último nível já anunciado (nivel.ts) */
  nv?: number;
  /** fretes de bitrem e tritrem já levados */
  trens?: number[];
  /** usados: anúncios vistoriados e comprados (usados.ts) */
  vist?: string[];
  usad?: string[];
}
export const newCompany = (now: number): Company => ({ xp: 0, office: 0, sec: 0, staff: [], pool: 1, at: now, done: [], won: [], auctions: 0, gold: 0, staffTrips: 0, staffKm: 0, road: 0, goal: 0, goal0: 0 });
export const WON_MAX = 5;

export const OFFICE = [
  { slots: 1, price: 0 },
  { slots: 3, price: 40_000 },
  { slots: 6, price: 180_000 },
  { slots: 9, price: 600_000 },
  { slots: 12, price: 1_800_000 },
];
/** contratar e depois treinar (nível 1, 2 e 3) */
export const ROLE_PRICE: Record<Role, number[]> = { assistente: [0, 12_000, 90_000, 400_000], contador: [0, 9_000, 70_000, 320_000] };
const ROLE_SAL: Record<Role, number> = { assistente: 60, contador: 80 };
export const auxOf = (co: Company, r: Role): Aux | undefined => co.aux?.find((a) => a.role === r);
/** assistente: manda o motorista de novo (nível = quantas vezes) e economiza diesel */
export const helpOf = (co: Company): number => auxOf(co, 'assistente')?.lvl ?? co.sec;
/** contador: corta esta parte de toda despesa de viagem */
export const cutOf = (co: Company): number => 0.04 * (auxOf(co, 'contador')?.lvl ?? 0);
/** nível alto compra diesel no atacado: 4% a menos no 4, 8% no 10 */
export const atacado = (co: Company): number => { const l = companyLevel(co.xp); return l >= 10 ? 0.92 : l >= 4 ? 0.96 : 1; };
export const auxPay = (co: Company): number => (co.aux ?? []).reduce((n, a) => n + a.sal, 0);
/** save antigo: a secretária sem rosto vira assistente */
export function settleAux(co: Company): void {
  co.aux ??= co.sec ? [{ role: 'assistente', name: 'Rute', face: 3, lvl: co.sec, sal: ROLE_SAL.assistente * co.sec }] : [];
}
export function hireAux(co: Company, o: Offer & { role: Role }): boolean {
  settleAux(co);
  if (auxOf(co, o.role)) return false;
  co.aux!.push({ role: o.role, name: o.name, face: o.face, lvl: 1, sal: o.sal });
  co.pool++;
  return true;
}
export function trainAux(a: Aux): void {
  a.lvl++;
  a.sal += ROLE_SAL[a.role];
}
export function fireAux(co: Company, a: Aux): void {
  co.aux = (co.aux ?? []).filter((q) => q !== a);
  if (a.role === 'assistente') co.sec = 0;
}
export const MAX_LVL = 10;
const NAMES = ['Tonho', 'Lia', 'Bento', 'Nina', 'Zeca', 'Dora', 'Caju', 'Rute', 'Miro', 'Jade', 'Tião', 'Bia', 'Otto', 'Vina', 'Duda', 'Ivo', 'Lola', 'Beto', 'Cida', 'Gil', 'Mel', 'Raul', 'Tina', 'Davi'];
export const levelXp = (l: number): number => 6 * l * l;
/** nível da empresa pelo que ela já faturou, e quanto falta (0..1) para o próximo */
export const companyLevel = (xp: number): number => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 6000));
export const levelPart = (xp: number): number => {
  const l = companyLevel(xp);
  return Math.max(0, Math.min(1, (xp / 6000 - (l - 1) ** 2) / (l * l - (l - 1) ** 2)));
};

export interface Offer {
  /** sem cargo = motorista */
  role?: Role;
  name: string;
  face: number;
  lvl: number;
  sal: number;
  care: number;
  fee: number;
}
/** três candidatos: novato barato, médio e experiente. `people` = quantos personagens existem; `me` = o do jogador,
 *  que nunca aparece para contratar */
export function candidates(co: Company, people = 24, me = -1, name?: (n: number) => string): Offer[] {
  const R = rng(co.pool * 7368787 + 5);
  R();
  const names = new Set(co.staff.map((d) => d.name));
  const faces = new Set([...co.staff, ...(co.aux ?? [])].map((d) => d.face % people));
  // com a equipe maior que o elenco, repete rosto de colega, mas nunca o do jogador
  if (faces.size + 4 > people) faces.clear();
  if (me >= 0) faces.add(me % people);
  const roles = (['contador', 'assistente'] as Role[]).filter((r) => !(r === 'assistente' ? helpOf(co) : auxOf(co, r)));
  return [0, 1, 2, ...roles].map((i) => {
    let k = Math.floor(R() * NAMES.length);
    while (names.has(NAMES[k])) k = (k + 1) % NAMES.length;
    names.add(NAMES[k]);
    let f = Math.floor(R() * people);
    for (let q = 0; q < people && faces.has(f); q++) f = (f + 1) % people;
    faces.add(f);
    const nm = name?.(f) ?? NAMES[k];
    if (typeof i === 'string') return { role: i, name: nm, face: f, lvl: 1, care: 1, sal: ROLE_SAL[i], fee: ROLE_PRICE[i][1] };
    const lvl = [1, 2, 4][i] + Math.floor(R() * 2);
    const care = 0.3 + R() * 0.55;
    return { name: nm, face: f, lvl, care, sal: Math.round((330 + 105 * lvl + 120 * care + R() * 60) / 10) * 10, fee: Math.round((900 * lvl + 1500 * care) / 100) * 100 };
  });
}
/** vagas: as mesas da sede e as das filiais */
export const slotsOf = (co: Company): number => OFFICE[co.office].slots + (co.offices ?? []).slice(1).reduce((n, p) => n + OFFICE[p.lv.mesas ?? 0].slots, 0);
export function hire(co: Company, o: Offer): Driver | null {
  if (co.staff.length >= slotsOf(co)) return null;
  const id = 1 + co.staff.reduce((m, d) => Math.max(m, d.id), 0);
  const d: Driver = { id, name: o.name, face: o.face, lvl: o.lvl, xp: levelXp(o.lvl - 1), sal: o.sal, care: o.care, run: null, seed: co.pool * 104729 + o.face + id * 7919 + 1, trips: 0, km: 0, made: 0 };
  co.staff.push(d);
  co.pool++;
  return d;
}
/** demite quem está parado */
export function fire(co: Company, d: Driver): boolean {
  const i = co.staff.indexOf(d);
  if (i < 0 || d.run) return false;
  co.staff.splice(i, 1);
  return true;
}
/** qualidade em estrelas (1 a 5) */
export const starsOf = (care: number): number => Math.max(1, Math.min(5, Math.round(care * 5.5)));

/* ------------------------------ caminhões ------------------------------ */
/** abaixo disto o caminhão não sai */
export const STOPPED = 20;
export const condOf = (o: Owned): number => (o.wear ? overall(o.wear) : 100);
/** quem está com o caminhão agora: o jogador, um motorista ou ninguém */
export function holder(s: Slot, o: Owned): 'eu' | Driver | null {
  return s.fleet[s.cur] === o ? 'eu' : (s.co.staff.find((d) => d.run?.truck === o.id) ?? null);
}
export const freeTrucks = (s: Slot): Owned[] => s.fleet.filter((o) => !holder(s, o) && condOf(o) >= STOPPED);
/** quem tem o caminhão como seu */
export const donoDe = (s: Slot, o: Owned): Driver | undefined => s.co.staff.find((d) => d.id === o.drv);
export const doDe = (s: Slot, d: Driver): Owned | undefined => s.fleet.find((o) => o.drv === d.id);
/** entrega o caminhão ao motorista (nulo = de ninguém). Cada um tem um só */
export function entrega(s: Slot, o: Owned, d: Driver | null): void {
  for (const q of s.fleet) if (d && q.drv === d.id) delete q.drv;
  if (d) o.drv = d.id;
  else delete o.drv;
}
export const freeDrivers = (co: Company): Driver[] => co.staff.filter((d) => !d.run);
/** por que não dá para mandar ninguém agora ('' = dá) */
export type Why = '' | 'equipe' | 'ocupados' | 'caminhao' | 'quebrado';
export function whyNot(s: Slot): Why {
  if (!s.co.staff.length) return 'equipe';
  if (!freeDrivers(s.co).length) return 'ocupados';
  if (freeTrucks(s).length) return '';
  return s.fleet.some((o) => !holder(s, o)) ? 'quebrado' : 'caminhao';
}
/** caminhão a mais para a frota (o primeiro Carcará foi de graça; os outros, não) */
export const spareCost = (m: string): number => Math.max(MINIMO, modelOf(m).price);
/** porte do caminhão: peça de caminhão grande custa mais */
export const bulk = (o: Owned): number => 0.1 + modelOf(o.m).price / 3_600_000;
export const repairCost = (o: Owned): number => (o.wear ? fixAllCost(o.wear, bulk(o)) : 0);
/** caminhão melhor leva mais: +4% no frete por degrau */
export const haul = (o: Owned): number => 1 + 0.04 * Math.max(0, MODELS.filter((m) => m.look.chassis !== 'toco').findIndex((m) => m.id === o.m));

/* ------------------------------ viagem ------------------------------ */
/** quanto o funcionário demora (min): o dobro do que você levaria no mesmo frete */
export const runMin = (j: Job): number => 2 * driveMin(j);
/** chance de alguma coisa dar errado */
export function risk(d: Driver, o: Owned, j: Job): number {
  const hard = paperOf(j) > 1500 ? Math.max(0, 4 - d.lvl) * 0.06 : 0;
  return Math.min(0.6, 0.3 - 0.2 * d.care + hard + (j.gold ? 0.06 : 0) + (condOf(o) < 45 ? 0.15 : 0));
}
const LOSS: Record<Oops, number> = { '': 0, atraso: 0.08, multa: 0.12, avaria: 0.2 };
function costs(co: Company, d: Driver, o: Owned, j: Job, k: number, oops: Oops): Costs {
  const base = Math.round(j.pay * haul(o) * k);
  const cut = 1 - cutOf(co);
  const gross = Math.round(base * moodK(co) * localK(co, j.from, j.to));
  const fuel = Math.round(base * (0.62 - 0.012 * (d.lvl - 1) - 0.02 * helpOf(co)) * cut * atacado(co));
  const wage = Math.round(((d.sal * runMin(j)) / 60 + auxPay(co)) * cut);
  const loss = Math.round(base * LOSS[oops] * cut);
  return { gross, fuel, wage, loss, net: gross - fuel - wage - loss, oops };
}
/** o que ele deve trazer se der tudo certo */
export const quote = (co: Company, d: Driver, o: Owned, j: Job): Costs => costs(co, d, o, j, 1, '');
function begin(co: Company, d: Driver, o: Owned, j: Job, t0: number, left: number, k: number): void {
  const R = rng(d.seed);
  R();
  let oops: Oops = '';
  if (R() < risk(d, o, j)) {
    const q = R();
    oops = q < 0.5 ? 'atraso' : q < 0.8 ? 'multa' : 'avaria';
  }
  d.seed = Math.floor(R() * 2147483000) + 1;
  d.run = { ...costs(co, d, o, j, k, oops), job: j, truck: o.id, t0, t1: t0 + runMin(j) * MIN, left };
}
/** manda o motorista. Falso = ele ou o caminhão não está livre */
export function send(s: Slot, d: Driver, o: Owned, j: Job): boolean {
  const { co } = s;
  if (d.run || !co.staff.includes(d) || !freeTrucks(s).includes(o)) return false;
  if (j.rigs && (!podeTrem(s, j.rigs) || !puxa(o, j) || !sabe(d, j) || co.trens?.includes(j.id))) return false;
  if (j.rigs) co.trens = [...(co.trens ?? []).slice(-19), j.id];
  const i = co.won.findIndex((q) => q.id === j.id);
  if (i >= 0) co.won.splice(i, 1);
  begin(co, d, o, j, co.at, helpOf(co), 1);
  return true;
}

/* ------------------------------ relógio ------------------------------ */
/** adianta a hora da empresa. `wall` = relógio do aparelho; `server` = hora do servidor, se há internet;
 *  `awake` = ms que o jogo ficou aberto desde a última conta.
 *   relógio do aparelho voltou: não conta nada, e a hora anda só com o jogo aberto até ele alcançar;
 *   o servidor diz que estamos adiantados: acerta a hora, e cada viagem fica com o que faltava. */
export function clock(co: Company, wall: number, server: number | null, awake = 0): number {
  if (server !== null) {
    if (co.at > server + MIN) {
      const back = co.at - server;
      for (const d of co.staff)
        if (d.run) {
          d.run.t0 -= back;
          d.run.t1 -= back;
        }
      co.at = server;
    } else co.at = Math.max(co.at, server);
  } else if (wall >= co.at) co.at = wall;
  else co.at += Math.max(0, Math.min(awake, HOUR));
  return co.at;
}
/** fecha as viagens que já acabaram na hora da empresa. Devolve os recibos novos */
export function settle(s: Slot): Receipt[] {
  const { co } = s;
  const out: Receipt[] = [];
  for (const d of co.staff)
    while (d.run && d.run.t1 <= co.at) {
      const { job: j, truck, t1, left, gross, fuel, wage, loss, net, oops } = d.run;
      const o = s.fleet.find((q) => q.id === truck);
      const paper = paperOf(j);
      out.push({ gross, fuel, wage, loss, net, oops, who: d.name, face: d.face, cargo: j.cargo, from: j.from, to: j.to, paper, at: t1 });
      d.run = null;
      d.trips++;
      d.km += paper;
      d.made += net;
      d.xp += (runMin(j) / 60) * 6 + 1;
      if (d.lvl < MAX_LVL && d.xp >= levelXp(d.lvl)) {
        d.lvl++;
        d.sal += 70;
      }
      co.xp += Math.max(0, net) * 0.5;
      co.staffTrips++;
      co.staffKm += paper;
      if (!o) break;
      o.km = (o.km ?? 0) + paper;
      o.made = (o.made ?? 0) + net;
      ficou(o);
      tire(wearOf(o), (j.rigs ? 1.25 : 1) * Math.min(22, 3 + runMin(j) / 12) * (1.3 - d.care * 0.5) + (oops === 'avaria' ? 14 : 0));
      if (left > 0 && condOf(o) >= STOPPED) begin(co, d, o, j, t1, left - 1, 0.6);
    }
  out.sort((a, b) => a.at - b.at);
  co.done.push(...out);
  // ficou muito tempo sem abrir: junta os mais velhos num só, sem perder dinheiro
  while (co.done.length > 40) {
    const a = co.done.shift()!;
    for (const k of ['gross', 'fuel', 'wage', 'loss', 'net'] as const) co.done[0][k] += a[k];
  }
  return out;
}
export const due = (co: Company): number => co.done.reduce((n, r) => n + r.net, 0);
/** recebe tudo; prejuízo nunca tira mais do que você tem. Devolve quanto entra */
export function collect(s: Slot): number {
  const n = Math.max(-s.money, due(s.co));
  s.co.done = [];
  s.money += n;
  note(s, 'staff', n);
  return n;
}
/* ------------------------------ contas ------------------------------ */
const blank = (last: number): Book => ({ own: 0, staff: 0, other: 0, out: 0, last, days: [] });
function day(b: Book): [number, number, number] {
  const n = Math.floor(Date.now() / 86_400_000);
  if (b.days.at(-1)?.[0] !== n) b.days.push([n, 0, 0]);
  while (b.days.length > 7) b.days.shift();
  return b.days.at(-1)!;
}
/** entrada com nome (depois de somar no dinheiro) */
export function note(s: Slot, k: 'own' | 'staff' | 'other', n: number): void {
  const b = (s.co.book ??= blank(s.money - n));
  if (n < 0) b.out -= n;
  else b[k] += n;
  day(b)[n < 0 ? 2 : 1] += Math.abs(n);
  b.last += n;
}
/** o resto do que mudou no caixa desde a última conta: subiu = outros, caiu = despesa */
export function track(s: Slot): Book {
  const b = (s.co.book ??= blank(s.money));
  const d = Math.round(s.money - b.last);
  if (d) note(s, 'other', d);
  b.last = s.money;
  return b;
}
/** quanto falta (ms) e quanto já andou (0..1) */
export const progress = (co: Company, r: Run): { left: number; part: number } => ({ left: Math.max(0, r.t1 - co.at), part: Math.max(0, Math.min(1, (co.at - r.t0) / (r.t1 - r.t0))) });
