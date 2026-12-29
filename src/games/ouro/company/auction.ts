/* ============================================================
 *  OURO TRUCK — LEILÃO DE FRETE (lógica pura). Quem dá o maior lance leva o frete; o lance é o custo, o frete
 *  paga `job.pay` na entrega. Transportadoras robôs têm bolso, teimosia e pressa próprios. Lance nos 5 s
 *  finais estica o relógio: quem foi coberto sempre tem tempo de responder. Só paga quem ganha.
 * ============================================================ */
import { CARGO, KINDS, makeJob, paperKm, rng, SPECIAL, TOWNS, type Job, type Rng } from '../freight';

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
export const SNIPE = 5;
const EXTRA = 7;
interface Bot {
  r: number;
  max: number;
  wait: number;
  out: boolean;
}
/** who: índice em RIVALS, ou −1 = você */
export interface Auction {
  id: number;
  job: Job;
  left: number;
  min: number;
  step: number;
  lead: { who: number; bid: number } | null;
  bots: Bot[];
  /** acabou: segundos que o resultado ainda fica na tela */
  over: number;
  done: boolean;
  /** quantas vezes o relógio esticou */
  ext: number;
  /** você já deu lance aqui */
  mine: boolean;
}
export type AucEvent = { a: Auction; kind: 'bid' | 'out' | 'won' | 'lost' };
const step50 = (n: number) => Math.max(50, Math.round(n / 50) * 50);

export class Hall {
  readonly list: Auction[] = [];
  private R: Rng;
  /** `n` = número do próximo leilão (vai no save) */
  constructor(
    public n: number,
    private town: number,
  ) {
    this.R = rng((n + 1) * 15485863 + town * 32452843);
    for (let i = 0; i < LIVE; i++) this.list.push(this.make(20 + i * 14));
  }
  private make(left: number): Auction {
    const { R } = this;
    const id = this.n++;
    const from = R() < 0.4 ? this.town : Math.floor(R() * TOWNS.length);
    let to = Math.floor(R() * TOWNS.length);
    for (let i = 0; i < 9 && (to === from || paperKm(from, to) < 100); i++) to = (to + 5) % TOWNS.length;
    const rich = KINDS.filter((k) => CARGO[k].pay > 1.1).concat(SPECIAL);
    const job = makeJob(1e6 + id, rich[Math.floor(R() * rich.length)], from, to, R, 2.2);
    const ids = RIVALS.map((_, i) => ({ i, k: R() })).sort((a, b) => a.k - b.k).slice(0, 2 + Math.floor(R() * 3));
    const bots = ids.map(({ i: r }) => ({ r, max: job.pay * (RIVALS[r].lo + R() * (RIVALS[r].hi - RIVALS[r].lo)), wait: 1 + R() * 9, out: false }));
    return { id, job, left, min: step50(job.pay * 0.08), step: step50(job.pay * 0.025), lead: null, bots, over: 0, done: false, ext: 0, mine: false };
  }
  /** quanto custa cobrir agora */
  next(a: Auction): number {
    return a.lead ? a.lead.bid + a.step : a.min;
  }
  /** dinheiro preso nos leilões em que você está na frente */
  held(): number {
    return this.list.reduce((s, a) => s + (!a.done && a.lead?.who === -1 ? a.lead.bid : 0), 0);
  }
  /** em quantos você está na frente */
  leading(): number {
    return this.list.filter((a) => !a.done && a.lead?.who === -1).length;
  }
  private put(a: Auction, who: number, bid: number): void {
    const was = a.lead?.who;
    a.lead = { who, bid };
    if (a.left < SNIPE) {
      a.left = EXTRA;
      a.ext++;
    }
    // quem foi coberto pensa de novo, e às vezes desiste
    const b = a.bots.find((q) => q.r === was);
    if (b) {
      if (this.R() > RIVALS[b.r].stub) b.out = true;
      b.wait = this.delay(b.r);
    }
  }
  private delay(r: number): number {
    const [lo, hi] = RIVALS[r].think;
    return lo + this.R() * (hi - lo);
  }
  /** seu lance (o mínimo que cobre). Devolve o valor, ou 0 se não deu */
  bid(a: Auction, money: number): number {
    if (a.done || a.lead?.who === -1) return 0;
    const n = this.next(a);
    if (n > money - this.held()) return 0;
    this.put(a, -1, n);
    a.mine = true;
    return n;
  }
  tick(dt: number): AucEvent[] {
    const ev: AucEvent[] = [];
    this.list.forEach((a, i) => {
      if (a.done) {
        a.over -= dt;
        if (a.over <= 0) this.list[i] = this.make(48 + this.R() * 22);
        return;
      }
      a.left -= dt;
      if (a.left <= 0) {
        a.left = 0;
        a.done = true;
        a.over = 4;
        if (a.lead?.who === -1) {
          a.job.bid = a.lead.bid;
          ev.push({ a, kind: 'won' });
        } else if (a.mine) ev.push({ a, kind: 'lost' });
        return;
      }
      for (const b of a.bots) {
        const p = RIVALS[b.r];
        if (b.out || a.lead?.who === b.r || (p.late && a.left > 12)) continue;
        b.wait -= dt;
        if (b.wait > 0) continue;
        const n = this.next(a);
        if (n > b.max) {
          b.out = true;
          continue;
        }
        const jump = Math.floor(this.R() * p.jump) * a.step;
        const you = a.lead?.who === -1;
        this.put(a, b.r, n + jump <= b.max ? n + jump : n);
        b.wait = this.delay(b.r);
        ev.push({ a, kind: you ? 'out' : 'bid' });
        break;
      }
    });
    return ev;
  }
}
