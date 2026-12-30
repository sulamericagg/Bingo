/* ============================================================
 *  OURO TRUCK — MURAL VIVO (lógica pura, igual no aparelho e no servidor). O mural de uma cidade é função do
 *  RELÓGIO: cada lugar da lista tem fretes que entram, vencem ou são levados por outra transportadora, e
 *  leilões que abrem e fecham. O que gente de verdade faz (pegar, dar lance) entra por cima, com a hora do
 *  servidor. Por isso o mural é o mesmo para todos sem o servidor precisar ficar contando.
 *    lotAt(cidade, lugar, agora, tomados) → frete daquele lugar, ou nada (vazio um instante entre dois)
 *    new Auc(cidade, lugar, n)  .to(agora, lances)  → leilão naquele segundo
 * ============================================================ */
import { CARGO, CLIENTES, far, KINDS, ligadas, makeJob, near, paperKm, rng, SPECIAL, STOPS_ON, TOWNS, withStop, type Job, type Rng } from '../freight';

/* ------------------------------ fretes ------------------------------ */
/** sempre 5 fretes misturados: 2 grandes, 1 médio, 1 pequeno e 1 bem pequeno (uns 21 km) */
export const SLOTS = 5;
/** lugar da carga especial: metade das vezes o segundo frete grande vai com escolta e paga o dobro */
export const GOLD = 1;
/** lugares que só existem no online: fretes para fazer junto, quase todos curtos e pagando mais */
export const JUNTO = [5, 6, 7, 8, 9];
/** quanto a mais paga o frete de fazer junto */
const PAGA_JUNTO = 1.6;
/** lugares de comboio: um grande, o bem pequeno e todos os do online */
export const CREW_SLOTS = [0, 4, ...JUNTO];
const VAGAS = SLOTS + JUNTO.length;
/** de quanto em quanto tempo cada lugar troca (s): nunca dois juntos */
const PERIOD = [127, 109, 89, 71, 83, 151, 163, 139, 173, 157];
/** tamanho do frete de cada lugar, em km do papel */
const REACH: [number, number][] = [[1400, 1e9], [1400, 1e9], [350, 1400], [30, 350], [0, 30], [0, 30], [0, 60], [20, 120], [60, 350], [350, 1400]];
/** cidades para onde o frete daquele lugar pode ir; mapa sem distância assim usa a mais parecida */
function goes(town: number, slot: number): number[] {
  const N = near(town);
  const all = [...new Set([...N, ...far(town)])];
  const [lo, hi] = REACH[slot];
  const L = all.filter((i) => paperKm(town, i) > lo && paperKm(town, i) <= hi);
  if (L.length) return slot > 2 ? L.slice(0, 6) : L;
  if (slot < 2) return all.slice(-Math.max(3, Math.floor(all.length / 4)));
  // com poucas cidades abertas todas são vizinhas: vai a mais longe
  if (slot === 2) return all.length > N.length ? all.slice(N.length, N.length + 4) : [[...all].sort((a, b) => paperKm(town, b) - paperKm(town, a))[0]];
  if (slot >= SLOTS) return [[...all].sort((a, b) => paperKm(town, a) - paperKm(town, b))[(slot - SLOTS) % Math.max(1, all.length)] ?? all[0]];
  // sem distância assim: a vizinha mais longe para a pequena, a mais perto para a bem pequena
  const S = [...N].sort((a, b) => paperKm(town, a) - paperKm(town, b));
  return [S[slot === 3 ? S.length - 1 : 0] ?? all[0]];
}
const GAP = 1.6;
export interface Lot {
  /** 'lugar.n.g' */
  key: string;
  slot: number;
  job: Job;
  from: number;
  to: number;
  /** como acaba se ninguém pegar: −1 = venceu o prazo, 0… = a transportadora robô que leva */
  who: number;
}
const mix = (...n: number[]): number => {
  let x = 2166136261;
  for (const k of n) {
    x = Math.imul(x ^ (k | 0), 16777619);
    x ^= x >>> 13;
    x = Math.imul(x, 0x5bd1e995);
    x ^= x >>> 15;
  }
  return (x >>> 0) % 900_000_000;
};
const bag = [...KINDS].sort((a, b) => CARGO[a].pay - CARGO[b].pay);
const cache = new Map<string, Lot>();
function lot(town: number, slot: number, n: number, g: number, from: number, to: number): Lot {
  const key = `${slot}.${n}.${g}`;
  const id = `${town}/${key}`;
  const old = cache.get(id);
  if (old) return old;
  const seed = mix(town, slot, n, g);
  const R = rng(seed + 1);
  for (let i = 0; i < 3; i++) R();
  const L = goes(town, slot);
  const dest = L[Math.floor(R() * L.length)];
  // cada lugar tem as suas cargas: não aparecem duas iguais na lista
  const gold = slot === GOLD && n % 2 === 0;
  const c = gold ? SPECIAL[Math.floor(R() * SPECIAL.length)] : bag[(slot % SLOTS) + SLOTS * Math.floor(R() * Math.ceil((bag.length - (slot % SLOTS)) / SLOTS))];
  let job: Job = makeJob(seed, c, town, dest, R);
  if (STOPS_ON && slot < 2 && !gold && R() < 0.4) job = withStop(job, R);
  if (CREW_SLOTS.includes(slot)) job.crew = true;
  if (slot >= SLOTS) job.pay = Math.round((job.pay * PAGA_JUNTO) / 50) * 50;
  if (gold) {
    job.gold = true;
    job.pay *= 2;
  }
  // só troca o nome de quem pede: sorteio, destino e preço ficam iguais
  const cli = CLIENTES[c];
  if (cli && seed % 3) Object.assign(job, cli);
  const l: Lot = { key, slot, job, from, to, who: R() < 0.72 ? Math.floor(R() * 6) : -1 };
  if (cache.size > 120) cache.clear();
  cache.set(id, l);
  return l;
}
/** `took(chave)` = quando alguém de verdade pegou (s), se pegou */
export function lotAt(town: number, slot: number, now: number, took: (key: string) => number | undefined): Lot | null {
  const P = PERIOD[slot];
  const off = (mix(town, slot, 77) % (P * 10)) / 10;
  const n = Math.floor((now - off) / P);
  const end = off + (n + 1) * P;
  let from = off + n * P + GAP;
  for (let g = 0; g < 9; g++) {
    const l = lot(town, slot, n, g, from, end);
    const t = took(l.key);
    if (t === undefined || now < t) return now >= from ? l : null;
    from = t + GAP;
    // sobrou pouco tempo: o lugar espera o próximo
    if (end - from < 25) return null;
  }
  return null;
}
/** frete pela chave (o servidor e quem entra na sala conferem com isto). Vale até 60 s depois do prazo */
export function lotOf(town: number, key: string, now: number, took: (key: string) => number | undefined): Lot | null {
  const m = /^(\d)\.(\d{1,9})\.(\d)$/.exec(key);
  if (!m || Number(m[1]) >= VAGAS) return null;
  const [s, n, g] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const P = PERIOD[s];
  const off = (mix(town, s, 77) % (P * 10)) / 10;
  const end = off + (n + 1) * P;
  if (now > end + 60 || now < off + n * P) return null;
  // a geração g só existe se todas as de antes foram levadas
  for (let i = 0; i < g; i++) if (took(`${s}.${n}.${i}`) === undefined) return null;
  return lot(town, s, n, g, off + n * P, end);
}

/* ------------------------------ leilão ------------------------------ */
export interface Rival {
  name: string;
  /** bolso: fração do valor do frete que aceita pagar */
  lo: number;
  hi: number;
  /** chance de continuar cada vez que é coberto */
  stub: number;
  /** segundos pensando (mín, máx) */
  think: [number, number];
  /** quantos degraus sobe de uma vez */
  jump: number;
  /** só aparece no fim */
  late?: boolean;
}
export const RIVALS: Rival[] = [
  { name: 'Jabuti Cargas', lo: 0.2, hi: 0.45, stub: 0.96, think: [4, 8], jump: 1 },
  { name: 'Onça Ligeira', lo: 0.3, hi: 0.55, stub: 0.9, think: [1.4, 3.4], jump: 2 },
  { name: 'Capivara Calma', lo: 0.14, hi: 0.4, stub: 0.55, think: [3, 7], jump: 1 },
  { name: 'Tatu Bolinha', lo: 0.12, hi: 0.3, stub: 0.75, think: [2, 5], jump: 1 },
  { name: 'Arara Rodas', lo: 0.24, hi: 0.5, stub: 0.72, think: [2, 5], jump: 3 },
  { name: 'Quati Noturno', lo: 0.24, hi: 0.5, stub: 0.85, think: [1.6, 3], jump: 1, late: true },
];
export const LIVE = 5;
/** lance no finzinho estica o relógio: quem foi coberto tem tempo de responder */
export const SNIPE = 5;
const EXTRA = 7;
/** um leilão novo por lugar a cada tanto (s); os últimos segundos mostram o resultado */
export const TURN = 84;
const SHOW = 5;
const DT = 0.25;
/** lance de gente: quem, nome, quanto, quando */
export interface Bid {
  id: string;
  name: string;
  amt: number;
  t: number;
}
interface Bot {
  r: number;
  max: number;
  wait: number;
  out: boolean;
}
export const turnOf = (town: number, slot: number, now: number): number => Math.floor((now - turnOff(town, slot)) / TURN);
const turnOff = (town: number, slot: number): number => (slot * TURN) / LIVE + (town % 7);
const step50 = (n: number) => Math.max(50, Math.round(n / 50) * 50);

export class Auc {
  readonly key: string;
  readonly job: Job;
  readonly t0: number;
  readonly min: number;
  readonly step: number;
  /** quem está na frente: robô (r ≥ 0) ou gente (id) */
  lead: { r: number; id: string; name: string; bid: number } | null = null;
  /** hora em que fecha */
  end = 0;
  done = false;
  /** quantas vezes o relógio esticou */
  ext = 0;
  private now = 0;
  private bots: Bot[] = [];
  private R: Rng = Math.random;
  private seen = 0;
  constructor(
    readonly town: number,
    readonly slot: number,
    readonly n: number,
  ) {
    this.key = `${slot}.${n}`;
    this.t0 = turnOff(town, slot) + n * TURN;
    const seed = mix(town, slot, n, 991);
    const R = rng(seed + 1);
    for (let i = 0; i < 3; i++) R();
    const from = R() < 0.4 ? town : Math.floor(R() * TOWNS.length);
    const L = TOWNS.map((_, i) => i).filter((i) => i !== from && ligadas(from, i));
    let k = Math.floor(R() * L.length);
    for (let i = 0; i < 9 && paperKm(from, L[k]) < 100; i++) k = (k + 5) % L.length;
    const to = L[k];
    const rich = bag.filter((k) => CARGO[k].pay > 1.1).concat(SPECIAL);
    this.job = makeJob(seed, rich[Math.floor(R() * rich.length)], from, to, R, 2.2);
    this.min = step50(this.job.pay * 0.08);
    this.step = step50(this.job.pay * 0.025);
    this.reset();
  }
  private reset(): void {
    const R = (this.R = rng(mix(this.town, this.slot, this.n, 992) + 1));
    for (let i = 0; i < 3; i++) R();
    const ids = RIVALS.map((_, i) => ({ i, k: R() })).sort((a, b) => a.k - b.k).slice(0, 2 + Math.floor(R() * 3));
    this.bots = ids.map(({ i: r }) => ({ r, max: this.job.pay * (RIVALS[r].lo + R() * (RIVALS[r].hi - RIVALS[r].lo)), wait: 1 + R() * 9, out: false }));
    this.now = this.t0;
    this.end = this.t0 + 42 + R() * 14;
    this.lead = null;
    this.done = false;
    this.ext = this.seen = 0;
  }
  /** quanto custa cobrir agora */
  get next(): number {
    return this.lead ? this.lead.bid + this.step : this.min;
  }
  private delay(r: number): number {
    const [lo, hi] = RIVALS[r].think;
    return lo + this.R() * (hi - lo);
  }
  private put(r: number, id: string, name: string, bid: number): void {
    const was = this.lead?.r ?? -1;
    this.lead = { r, id, name, bid };
    const top = this.t0 + TURN - SHOW;
    if (this.end - this.now < SNIPE && this.end < top) {
      this.end = Math.min(top, this.now + EXTRA);
      this.ext++;
    }
    // quem foi coberto pensa de novo, e às vezes desiste
    const b = this.bots.find((q) => q.r === was);
    if (b) {
      if (this.R() > RIVALS[b.r].stub) b.out = true;
      b.wait = this.delay(b.r);
    }
  }
  /** leva o leilão até `now` com os lances de gente (em ordem de hora). Lance que chega atrasado refaz a conta */
  to(now: number, bids: Bid[]): this {
    if (bids.length < this.seen || (bids[this.seen] && bids[this.seen].t < this.now - DT)) this.reset();
    while (this.now + DT <= now && !this.done) {
      this.now += DT;
      if (this.now >= this.end) {
        this.done = true;
        break;
      }
      while (bids[this.seen] && bids[this.seen].t <= this.now) {
        const b = bids[this.seen++];
        if (b.amt >= this.next && this.lead?.id !== b.id) this.put(-1, b.id, b.name, b.amt);
      }
      for (const b of this.bots) {
        const p = RIVALS[b.r];
        if (b.out || this.lead?.r === b.r || (p.late && this.end - this.now > 12)) continue;
        b.wait -= DT;
        if (b.wait > 0) continue;
        const n = this.next;
        if (n > b.max) {
          b.out = true;
          continue;
        }
        const jump = Math.floor(this.R() * p.jump) * this.step;
        this.put(b.r, '', p.name, n + jump <= b.max ? n + jump : n);
        b.wait = this.delay(b.r);
        break;
      }
    }
    return this;
  }
}

/* ------------------------------ sala de espera ------------------------------ */
export const CREW_MAX = 6;
export const CREW_WAIT = 45;
export interface Mate {
  id: string;
  name: string;
  skin: string;
  /** número da transportadora (o nome é montado no aparelho) */
  firm: number;
  /** modelo do caminhão */
  truck: string;
}
export interface CrewRoom {
  /** abriu (hora do servidor, s): sai em t0 + 45, ou assim que encher */
  t0: number;
  who: Mate[];
}
