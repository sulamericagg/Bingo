/* ============================================================
 *  OURO TRUCK — FUNCIONÁRIOS E ESCRITÓRIO (lógica pura). O motorista repete sozinho o tipo de rota que você
 *  escolheu, pelo relógio de verdade, inclusive com o jogo fechado (no máximo 8 h por ausência). O dinheiro
 *  cai no cofre da empresa. Cada motorista tem seu próprio sorteio: fechar e abrir o jogo não muda nada.
 * ============================================================ */
import { far, near, paperKm, paperOf, rng, type Job } from '../freight';

export const HOUR = 3_600_000;
export const CAP = 8 * HOUR;
export type Plan = 'perto' | 'medio' | 'longe';
export type Oops = '' | 'atraso' | 'multa' | 'avaria';
export interface Run {
  from: number;
  to: number;
  paper: number;
  t0: number;
  t1: number;
  /** o que entra no cofre no fim, já sem salário, multa e conserto da avaria */
  net: number;
  oops: Oops;
}
export interface Driver {
  id: number;
  name: string;
  /** desenho do rosto */
  face: number;
  lvl: number;
  xp: number;
  /** salário por hora de trabalho */
  sal: number;
  /** cuidado 0..1: menos atraso, multa e avaria */
  care: number;
  town: number;
  /** 0 = sem caminhão */
  truck: 0 | 1 | 2 | 3;
  cond: number;
  plan: Plan;
  run: Run | null;
  job: Job | null;
  seed: number;
  trips: number;
  km: number;
  made: number;
}
export interface Entry {
  who: string;
  to: number;
  net: number;
  oops: Oops;
}
export interface Company {
  /** quanto já faturou (dá o nível) */
  xp: number;
  office: number;
  /** secretária: 0 = não tem */
  sec: number;
  staff: Driver[];
  /** candidatos: muda a cada contratação */
  pool: number;
  /** até quando a conta dos motoristas já foi feita */
  at: number;
  box: number;
  log: Entry[];
  /** fretes ganhos no leilão, esperando você ou um motorista */
  won: Job[];
  /** número do próximo leilão */
  aucN: number;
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
}
export const newCompany = (now: number): Company => ({ xp: 0, office: 0, sec: 0, staff: [], pool: 1, at: now, box: 0, log: [], won: [], aucN: 1, auctions: 0, gold: 0, staffTrips: 0, staffKm: 0, road: 0, goal: 0, goal0: 0 });
export const WON_MAX = 5;

export const OFFICE = [
  { slots: 1, price: 0 },
  { slots: 3, price: 40_000 },
  { slots: 6, price: 180_000 },
  { slots: 9, price: 600_000 },
  { slots: 12, price: 1_800_000 },
];
export const SECRETARY = [0, 40_000, 160_000, 500_000];
export const TRUCKS = [
  { price: 0, k: 0 },
  { price: 18_000, k: 1 },
  { price: 90_000, k: 1.2 },
  { price: 320_000, k: 1.45 },
];
export const MAX_LVL = 10;
/** ganho bruto por hora de trabalho em cada tipo de rota */
const RATE: Record<Plan, number> = { perto: 1500, medio: 1720, longe: 1950 };
/** rota longe só com experiência e caminhão bom: antes disso quebra e atrasa mais */
const RISK: Record<Plan, number> = { perto: 0.6, medio: 1, longe: 1.7 };
const NAMES = ['Tonho', 'Lia', 'Bento', 'Nina', 'Zeca', 'Dora', 'Caju', 'Rute', 'Miro', 'Jade', 'Tião', 'Bia', 'Otto', 'Vina', 'Duda', 'Ivo', 'Lola', 'Beto', 'Cida', 'Gil', 'Mel', 'Raul', 'Tina', 'Davi'];
export const levelXp = (l: number): number => 6 * l * l;
/** nível da empresa pelo que ela já faturou, e quanto falta (0..1) para o próximo */
export const companyLevel = (xp: number): number => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 6000));
export const levelPart = (xp: number): number => {
  const l = companyLevel(xp);
  return Math.max(0, Math.min(1, (xp / 6000 - (l - 1) ** 2) / (l * l - (l - 1) ** 2)));
};

export interface Offer {
  name: string;
  face: number;
  lvl: number;
  sal: number;
  care: number;
  fee: number;
}
/** três candidatos: novato barato, médio e experiente */
export function candidates(co: Company): Offer[] {
  const R = rng(co.pool * 7368787 + 5);
  R();
  const used = new Set(co.staff.map((d) => d.name));
  return [0, 1, 2].map((i) => {
    let k = Math.floor(R() * NAMES.length);
    while (used.has(NAMES[k])) k = (k + 1) % NAMES.length;
    used.add(NAMES[k]);
    const lvl = [1, 2, 4][i] + Math.floor(R() * 2);
    const care = 0.3 + R() * 0.55;
    return { name: NAMES[k], face: Math.floor(R() * 1e6), lvl, care, sal: Math.round((330 + 105 * lvl + 120 * care + R() * 60) / 10) * 10, fee: Math.round((900 * lvl + 1500 * care) / 100) * 100 };
  });
}
export const slotsOf = (co: Company): number => OFFICE[co.office].slots;
export function hire(co: Company, o: Offer, town: number): Driver | null {
  if (co.staff.length >= slotsOf(co)) return null;
  const id = 1 + co.staff.reduce((m, d) => Math.max(m, d.id), 0);
  const d: Driver = { id, name: o.name, face: o.face, lvl: o.lvl, xp: levelXp(o.lvl - 1), sal: o.sal, care: o.care, town, truck: 0, cond: 100, plan: 'perto', run: null, job: null, seed: o.face + id * 7919 + 1, trips: 0, km: 0, made: 0 };
  co.staff.push(d);
  co.pool++;
  return d;
}
const mult = (co: Company, d: Driver) => TRUCKS[d.truck].k * (1 + 0.05 * (d.lvl - 1)) * (1 + 0.05 * co.sec);
/** horas de relógio que uma rota leva: 14 min a ~7 h */
export const routeHours = (paper: number): number => 0.2 + paper * 0.00185;
/** chance de alguma coisa dar errado na rota */
function risk(d: Driver, plan: Plan): number {
  const green = plan === 'longe' ? Math.max(0, 4 - d.lvl) * 0.07 + (d.truck < 2 ? 0.1 : 0) : 0;
  return Math.min(0.75, (0.3 - 0.2 * d.care) * RISK[plan] + green + (d.cond < 45 ? 0.15 : 0));
}
/** lucro médio por hora (para mostrar antes de escolher) */
export function perHour(co: Company, d: Driver, plan: Plan = d.plan): number {
  return d.truck ? RATE[plan] * mult(co, d) * (1 - risk(d, plan) * 0.12) - d.sal : 0;
}
export const repairCost = (d: Driver): number => Math.round((100 - d.cond) * [0, 9, 16, 26][d.truck]);
/** abaixo disto o caminhão não sai */
export const STOPPED = 20;

function begin(co: Company, d: Driver, t: number): void {
  if (!d.truck || d.cond < STOPPED) return;
  const R = rng(d.seed);
  R();
  const j = d.job;
  let to: number;
  if (j) to = j.to;
  else {
    const F = far(d.town);
    const L = d.plan === 'perto' ? near(d.town) : d.plan === 'medio' ? F.slice(0, 9) : F.slice(9);
    to = L[Math.floor(R() * L.length)];
  }
  const from = j ? j.from : d.town;
  const paper = j ? paperOf(j) : paperKm(from, to);
  const plan: Plan = !j ? d.plan : paper < 60 ? 'perto' : paper < 1500 ? 'medio' : 'longe';
  let h = routeHours(paper);
  // frete de leilão paga o valor do contrato, menos diesel e pedágio
  const gross = j ? j.pay * 0.62 : RATE[plan] * h * mult(co, d) * (0.92 + R() * 0.16);
  let net = gross - d.sal * h;
  let oops: Oops = '';
  if (R() < risk(d, plan)) {
    const q = R();
    oops = q < 0.5 ? 'atraso' : q < 0.8 ? 'multa' : 'avaria';
    if (oops === 'atraso') h *= 1.25;
    net -= gross * (oops === 'atraso' ? 0.08 : oops === 'multa' ? 0.12 : 0.22);
    if (oops === 'avaria') d.cond = Math.max(STOPPED - 5, d.cond - 14);
  }
  d.seed = Math.floor(R() * 2147483000) + 1;
  d.job = null;
  d.run = { from, to, paper, t0: t, t1: t + h * HOUR, net, oops };
}
/** dívida máxima: quem administra mal não afunda para sempre */
const DEBT = -3000;
const pay = (co: Company, n: number) => (co.box = Math.max(Math.min(DEBT, co.box), co.box + n));

/** põe a conta em dia. Devolve as rotas que terminaram agora */
export function settle(co: Company, now: number): Entry[] {
  if (now <= co.at) {
    // relógio do aparelho voltou: recomeça daqui, sem dar nem tirar
    const back = co.at - now;
    for (const d of co.staff)
      if (d.run) {
        d.run.t0 -= back;
        d.run.t1 -= back;
      }
    co.at = now;
    return [];
  }
  const end = Math.min(now, co.at + CAP);
  const out: Entry[] = [];
  for (const d of co.staff) {
    let t = co.at;
    for (let guard = 0; guard < 400; guard++) {
      if (!d.run) {
        // a secretária manda para a oficina antes de quebrar
        if (co.sec > 0 && d.truck && d.cond < 45) {
          pay(co, -repairCost(d));
          d.cond = 100;
        }
        begin(co, d, t);
      }
      const r = d.run as Run | null;
      if (!r) {
        // parado: meio salário
        pay(co, (-d.sal * 0.5 * (end - t)) / HOUR);
        break;
      }
      if (r.t1 > end) break;
      const h = routeHours(r.paper);
      pay(co, r.net);
      co.xp += Math.max(0, r.net) * 0.5;
      d.trips++;
      d.km += r.paper;
      d.made += r.net;
      d.town = r.to;
      d.cond = Math.max(0, d.cond - (0.6 + h * 1.6) * (1.3 - d.care * 0.5));
      d.xp += h * 4;
      if (d.lvl < MAX_LVL && d.xp >= levelXp(d.lvl)) {
        d.lvl++;
        d.sal += 70;
      }
      co.staffTrips++;
      co.staffKm += r.paper;
      out.push({ who: d.name, to: r.to, net: Math.round(r.net), oops: r.oops });
      t = r.t1;
      d.run = null;
    }
  }
  // o que passou das 8 h não conta: as viagens em curso esperam por você
  const lost = now - end;
  if (lost > 0)
    for (const d of co.staff)
      if (d.run) {
        d.run.t0 += lost;
        d.run.t1 += lost;
      }
  co.at = now;
  if (out.length) co.log = [...out.slice(-12).reverse(), ...co.log].slice(0, 12);
  return out;
}
/** esvazia o cofre (dívida pequena sai do bolso). Devolve quanto muda o seu dinheiro */
export function collect(co: Company, money: number): number {
  const n = Math.max(-money, Math.floor(co.box));
  co.box = 0;
  return n;
}
