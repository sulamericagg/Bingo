/* ============================================================
 *  A REGRA DO JOGO (puro): dinheiro, compras, áreas prontas, coisas escondidas, nota e save.
 *
 *  Quem corta aplica na hora e manda o comando; quem manda no lote (`auth`: sozinho ou o dono da sala)
 *  confere áreas, prêmios e compras e avisa os outros. A vista só escuta `onEvent`.
 * ============================================================ */
import { DONE, KG, type Cmd, type CutOut } from './field';
import { bagCap, kgPrice, toolDef, TOOLS, UPS, upDef, type MachDef, type ToolId, type UpId, type Ups } from './data';
import { LOTS, lotDef, makeLot, type Lot } from './lots';

export interface LotSave {
  /** blocos mexidos do mapa de corte */
  map: Record<number, string>;
  /** escondidos que já apareceram / que já foram limpos */
  rev: number[];
  fix: number[];
  /** áreas prontas */
  z: number[];
  /** entregue */
  done?: boolean;
  t: number;
}
export interface SaveQ {
  v: 1;
  lot: string;
  money: number;
  earned: number;
  kg: number;
  tools: ToolId[];
  up: Ups;
  lots: Record<string, LotSave>;
  /** melhor nota por lote (1..3) */
  stars: Record<string, number>;
  bag: number;
  t: number;
  last: number;
  /** dicas já mostradas */
  tips: string[];
}
export const newSave = (): SaveQ => ({ v: 1, lot: 'casa', money: 0, earned: 0, kg: 0, tools: ['tesourinha'], up: {}, lots: {}, stars: {}, bag: 0, t: 0, last: Date.now(), tips: [] });
/** save de qualquer lugar (disco, rede): nunca confia nos tipos */
export function cleanSave(o: unknown): SaveQ | null {
  if (!o || typeof o !== 'object') return null;
  const s = o as Partial<SaveQ>;
  const num = (v: unknown, d = 0) => (typeof v === 'number' && isFinite(v) ? Math.max(0, v) : d);
  const n = newSave();
  n.lot = LOTS.some((l) => l.id === s.lot) ? (s.lot as string) : 'casa';
  n.money = num(s.money);
  n.earned = num(s.earned);
  n.kg = num(s.kg);
  n.bag = num(s.bag);
  n.t = num(s.t);
  n.last = num(s.last, Date.now());
  n.tools = TOOLS.filter((t) => t.id === 'tesourinha' || (Array.isArray(s.tools) && s.tools.includes(t.id))).map((t) => t.id);
  for (const u of UPS) {
    const l = Math.min(u.prices.length, Math.floor(num(s.up?.[u.id])));
    if (l) n.up[u.id] = l;
  }
  const ids = (a: unknown) => (Array.isArray(a) ? a.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < 64) : []);
  for (const l of LOTS) {
    const q = s.lots?.[l.id];
    if (q && typeof q === 'object') n.lots[l.id] = { map: q.map && typeof q.map === 'object' ? q.map : {}, rev: ids(q.rev), fix: ids(q.fix), z: ids(q.z), done: !!q.done, t: num(q.t) };
    const st = Math.min(3, Math.floor(num(s.stars?.[l.id])));
    if (st) n.stars[l.id] = st;
  }
  if (Array.isArray(s.tips)) n.tips = s.tips.filter((x) => typeof x === 'string').slice(0, 60);
  return n;
}

export type Ev =
  | { e: 'zona'; z: number; coins: number }
  | { e: 'achou'; id: number }
  | { e: 'limpou'; id: number; coins: number }
  | { e: 'pronto' }
  | { e: 'dinheiro'; d: number; why: 'venda' | 'brilho' | 'compra' | 'premio' }
  | { e: 'comprou'; id: string; lvl: number }
  | { e: 'varrer'; c: Cmd };

export interface Grade {
  k: 'aparado' | 'listras' | 'limpo' | 'desenho' | 'escondidos';
  ok: boolean;
  /** 0..1 */
  v: number;
}

export class Sim {
  lot: Lot;
  st: LotSave;
  /** pago pelas brilhantes ainda não creditado (fração de moeda) */
  private frac = 0;
  private clock = 0;
  private watch = 0;
  onEvent: (e: Ev) => void = () => {};

  constructor(
    public s: SaveQ,
    public auth = true,
  ) {
    this.lot = makeLot(s.lot);
    this.st = this.load();
  }
  private load(): LotSave {
    const s = this.s;
    const st = (s.lots[s.lot] ??= { map: {}, rev: [], fix: [], z: [], t: 0 });
    this.lot.f.unpack(st.map);
    this.lot.f.sumBlocks();
    // redesenha tudo da primeira vez
    this.lot.f.dx0 = this.lot.f.dz0 = 0;
    this.lot.f.dx1 = this.lot.f.nx - 1;
    this.lot.f.dz1 = this.lot.f.nz - 1;
    return st;
  }
  get f() {
    return this.lot.f;
  }
  open = (sec: number): boolean => this.st.rev.includes(sec);
  has(id: ToolId): boolean {
    return this.s.tools.includes(id);
  }
  cap(m?: MachDef | null): number {
    return bagCap(this.s.up, m);
  }

  /* ------------------------------ corte ------------------------------ */
  /** aplica o corte (meu ou de um amigo). Só quem manda credita o brilho. */
  apply(c: Cmd): CutOut {
    const o = c[0] === 'w' || c[0] === 'k' ? this.f.push(c) : c[0] === 'p' ? this.f.scoop(c[1], c[2], c[3], c[4]) : c[0] === 'j' ? this.f.dump(c[1], c[2], c[3]) : this.f.cut(c);
    if (this.auth && (o.glow || o.flower)) {
      this.frac += o.glow * 0.5 + o.flower * 0.08;
      const n = Math.floor(this.frac);
      if (n) {
        this.frac -= n;
        this.earn(n, 'brilho');
      }
    }
    return o;
  }
  earn(n: number, why: 'venda' | 'brilho' | 'premio'): void {
    this.s.money += n;
    this.s.earned += n;
    this.onEvent({ e: 'dinheiro', d: n, why });
  }
  /** vende kg na composteira; devolve as moedas */
  sell(kg: number): number {
    if (!(kg > 0) || kg > 9000) return 0;
    const n = Math.max(1, Math.round(kg * kgPrice(this.s.up)));
    this.s.kg += kg;
    this.earn(n, 'venda');
    return n;
  }

  /* ------------------------------ loja ------------------------------ */
  priceOf(id: string): number {
    const u = UPS.find((x) => x.id === id);
    if (u) return u.prices[this.s.up[u.id] ?? 0] ?? 0;
    return TOOLS.find((t) => t.id === id)?.price ?? 0;
  }
  canBuy(id: string): 'ok' | 'caro' | 'tem' | 'falta' {
    const u = UPS.find((x) => x.id === id);
    if (u) {
      const l = this.s.up[u.id] ?? 0;
      if (l >= u.prices.length) return 'tem';
      if (u.after && !this.has(u.after)) return 'falta';
      return this.s.money >= u.prices[l] ? 'ok' : 'caro';
    }
    const t = TOOLS.find((x) => x.id === id);
    if (!t) return 'falta';
    if (this.has(t.id)) return 'tem';
    if (t.after && !this.has(t.after)) return 'falta';
    return this.s.money >= t.price ? 'ok' : 'caro';
  }
  buy(id: string): boolean {
    if (this.canBuy(id) !== 'ok') return false;
    const p = this.priceOf(id);
    this.s.money -= p;
    const u = UPS.find((x) => x.id === id);
    let lvl = 1;
    if (u) lvl = this.s.up[u.id as UpId] = (this.s.up[u.id] ?? 0) + 1;
    else this.s.tools = TOOLS.filter((t) => t.id === id || this.has(t.id)).map((t) => t.id);
    this.onEvent({ e: 'dinheiro', d: -p, why: 'compra' });
    this.onEvent({ e: 'comprou', id, lvl });
    return true;
  }
  /** a próxima compra que faz sentido mostrar (a mais barata que ainda dá um salto) */
  next(): { id: string; price: number } | null {
    const l: { id: string; price: number; w: number }[] = [];
    for (const t of TOOLS) if (!this.has(t.id) && (!t.after || this.has(t.after))) l.push({ id: t.id, price: t.price, w: t.act === 'rastelo' || t.act === 'sopro' ? 1.3 : 0.75 });
    for (const u of UPS) {
      const n = this.s.up[u.id] ?? 0;
      if (n < u.prices.length && (!u.after || this.has(u.after))) l.push({ id: u.id, price: u.prices[n], w: 1 });
    }
    l.sort((a, b) => a.price * a.w - b.price * b.w);
    return l[0] ?? null;
  }

  /* ------------------------------ andamento ------------------------------ */
  tick(dt: number): void {
    this.s.t += dt;
    this.st.t += dt;
    this.clock += dt;
    if (!this.auth || this.clock < 0.25) return;
    this.clock = 0;
    const f = this.f;
    // escondidos: uns poucos por vez, em rodízio
    const L = this.lot.secrets;
    for (let k = 0; k < Math.min(4, L.length); k++) {
      const s = L[this.watch++ % L.length];
      if (this.st.rev.includes(s.id)) continue;
      if (f.cleanDisc(s.x, s.z, s.r) >= 0.8) {
        this.st.rev.push(s.id);
        this.onEvent({ e: 'achou', id: s.id });
        break;
      }
    }
    for (let z = 1; z < this.lot.zones.length; z++) {
      if (this.st.z.includes(z) || !f.zTot[z]) continue;
      const left = f.zLeft[z];
      // o finzinho se apara sozinho: ninguém fica caçando o último fio
      if (left <= Math.max(20, f.zTot[z] * 0.015)) {
        const c: Cmd = ['a', z];
        this.st.z.push(z);
        if (left) {
          this.onEvent({ e: 'varrer', c });
          this.apply(c);
        }
        const coins = this.lot.zones[z].coins;
        this.earn(coins, 'premio');
        this.onEvent({ e: 'zona', z, coins });
        if (this.allDone()) this.onEvent({ e: 'pronto' });
      }
    }
  }
  allDone(): boolean {
    for (let z = 1; z < this.lot.zones.length; z++) if (this.f.zTot[z] && !this.st.z.includes(z)) return false;
    return true;
  }
  /** limpou o objeto que apareceu (esfregar) */
  fix(id: number): boolean {
    const s = this.lot.secrets[id];
    if (!s || !this.st.rev.includes(id) || this.st.fix.includes(id)) return false;
    this.st.fix.push(id);
    this.earn(s.coins, 'premio');
    this.onEvent({ e: 'limpou', id, coins: s.coins });
    return true;
  }

  /* ------------------------------ nota e entrega ------------------------------ */
  grade(): Grade[] {
    const f = this.f;
    const def = lotDef(this.s.lot);
    const g: Grade[] = [{ k: 'aparado', v: f.cleanAll(), ok: this.allDone() }];
    const add = (k: Grade['k']) => {
      if (k === 'listras') {
        const v = f.stripes();
        g.push({ k, v: Math.min(1, v / 0.65), ok: v >= 0.65 });
      } else if (k === 'limpo') {
        let kg = 0;
        for (let i = 0; i < f.nat.length; i++) if (f.nat[i] > DONE) kg += f.nat[i] * KG;
        const v = 1 - Math.min(1, f.pileTotal() / (kg * 0.05));
        g.push({ k, v, ok: v >= 0.6 });
      } else if (k === 'desenho') {
        const m = this.lot.keep;
        let n = 0;
        let c = 0;
        if (m) for (let i = 0; i < m.length; i++) if (m[i] && f.nat[i] > DONE) (n++, f.h[i] > DONE && c++);
        const v = n ? c / n : 1;
        g.push({ k, v, ok: v >= 0.9 });
      } else {
        const n = this.lot.secrets.length;
        const v = n ? this.st.fix.length / n : 1;
        g.push({ k: 'escondidos', v, ok: v >= 1 });
      }
    };
    for (const w of def.want.slice(0, 2)) add(w);
    if (g.length < 3) add('escondidos');
    return g;
  }
  starsNow(): number {
    return this.grade().filter((g) => g.ok).length;
  }
  /** entrega o serviço: paga conforme a nota; o lote do cliente some do save (pode repetir) */
  deliver(): { stars: number; pay: number; first: boolean } | null {
    if (!this.allDone() || this.st.done) return null;
    const def = lotDef(this.s.lot);
    const stars = Math.max(1, this.starsNow());
    const first = !this.s.stars[def.id];
    const pay = Math.round(def.pay * (first ? 1 : 0.6) * (0.7 + 0.15 * stars));
    this.s.stars[def.id] = Math.max(stars, this.s.stars[def.id] ?? 0);
    this.st.done = true;
    if (pay) this.earn(pay, 'premio');
    return { stars, pay, first };
  }
  /** quantos lotes já entregues */
  get jobs(): number {
    return Object.keys(this.s.stars).length;
  }
  unlocked(id: string): boolean {
    return this.jobs >= lotDef(id).need;
  }
  /** vai para outro lote (o de agora fica guardado; cliente já entregue recomeça) */
  travel(id: string): void {
    this.store();
    const cur = this.s.lots[this.s.lot];
    if (cur?.done && this.s.lot !== 'casa') delete this.s.lots[this.s.lot];
    const to = this.s.lots[id];
    if (to?.done && id !== 'casa') delete this.s.lots[id];
    this.s.lot = id;
    this.lot = makeLot(id);
    this.st = this.load();
  }
  /** deixa o capim crescer de novo na casa */
  regrow(): void {
    const st = this.st;
    st.map = {};
    st.z = [];
    st.done = false;
    this.lot.f.reset(this.lot.zones.length);
  }
  store(): SaveQ {
    this.st.map = this.f.pack();
    this.s.last = Date.now();
    return this.s;
  }
}
export { toolDef, upDef };
