/* ============================================================
 *  OURO TRUCK — o mural ao vivo no aparelho. Com internet, conversa com server/ouro-mural.ts (o mesmo mural para
 *  todos que estão na cidade); sem internet, tudo continua com as transportadoras robôs e o relógio do aparelho.
 * ============================================================ */
import { dropOnOffline, makeRetry, type Retry } from '../../../party/backoff';
import { conteudo } from '../conteudo';
import { TOWNS } from '../freight';
import { host } from '../host';
import { remoto, usaRemoto } from '../remoto';
import type { Bid, CrewRoom, Mate } from './market';

/** gente de verdade que pegou um frete */
export interface Took {
  t: number;
  id: string;
  name: string;
}
export type Answer = 'ok' | 'took' | 'gone' | 'full';
export class Feed {
  /** quem sou no mural */
  me: Mate;
  online = false;
  readonly took = new Map<string, Took>();
  readonly bids = new Map<string, Bid[]>();
  readonly crew = new Map<string, CrewRoom>();
  /** sala mudou ('' = todas, por conexão que caiu ou voltou) */
  onCrew: ((k: string) => void) | null = null;
  onGo: ((k: string, code: string, who: Mate[]) => void) | null = null;
  onNoBid: ((a: string) => void) | null = null;
  private skew = 0;
  private ws: WebSocket | null = null;
  private retry: Retry | null = null;
  private town = -1;
  private asks = new Map<string, (r: Answer) => void>();

  constructor(who: Pick<Mate, 'firm' | 'truck'>) {
    this.me = { id: 'eu', name: '', skin: 'bloop', ...who };
  }
  /** hora do mural (s): a do servidor quando há conexão */
  now(): number {
    return Date.now() / 1000 + this.skew;
  }
  readonly tookAt = (k: string): number | undefined => this.took.get(k)?.t;
  open(town: number): void {
    if (this.retry && town === this.town) return;
    this.close();
    this.town = town;
    this.took.clear();
    this.bids.clear();
    this.crew.clear();
    this.retry = makeRetry(() => void this.dial(), { giveUpMs: 60 * 60_000 });
    void this.dial();
  }
  close(): void {
    this.retry?.stop();
    this.retry = null;
    this.lost();
  }
  /** conexão acabou: quem esperava resposta segue sozinho */
  private lost(): void {
    const w = this.ws;
    this.ws = null;
    this.online = false;
    w?.close();
    this.crew.clear();
    for (const f of [...this.asks.values()]) f('ok');
    this.asks.clear();
  }
  private async dial(): Promise<void> {
    const { retry, town } = this;
    if (!retry || this.ws) return;
    const m = await host().who();
    if (this.retry !== retry || this.ws) return;
    if (!m) return retry.next();
    const skin = /^[a-z0-9_-]{1,24}$/.test(m.skin) ? m.skin : 'bloop';
    this.me = { ...this.me, name: m.name, skin };
    let ws: WebSocket;
    try {
      ws = new WebSocket(host().ws(`${conteudo.mural?.(TOWNS.length) ?? '/ouro/mural/'}${town}?${new URLSearchParams({ id: m.id, name: m.name.slice(0, 24), skin, firm: String(this.me.firm), truck: this.me.truck })}`));
    } catch {
      return retry.next();
    }
    this.ws = ws;
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      let q: Record<string, unknown> & { t: string };
      try {
        q = JSON.parse(String(e.data));
      } catch {
        return;
      }
      this.on(q, m.id);
    };
    dropOnOffline(ws);
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.lost();
      this.onCrew?.('');
      this.retry?.next();
    };
    ws.onerror = () => {};
  }
  private on(m: Record<string, unknown> & { t: string }, id: string): void {
    const k = String(m.k ?? '');
    if (m.t === 'mural') {
      this.skew = Number(m.now) - Date.now() / 1000;
      // a conta do preço é a do servidor, senão o lance daqui não bate com o de lá
      if (typeof m.frete === 'number' && m.frete > 0) usaRemoto({ ...remoto(), frete: m.frete });
      this.me = { ...this.me, id };
      this.online = true;
      this.retry?.ok();
      this.took.clear();
      this.bids.clear();
      this.crew.clear();
      for (const [q, t, i, n] of m.took as [string, number, string, string][]) this.took.set(q, { t, id: i, name: n });
      for (const [a, b] of Object.entries(m.bids as Record<string, Bid[]>)) this.bids.set(a, b);
      for (const [q, c] of Object.entries(m.crew as Record<string, CrewRoom>)) this.crew.set(q, c);
      this.onCrew?.('');
    } else if (m.t === 'took') {
      this.took.set(k, { t: Number(m.at), id: String(m.id), name: String(m.name) });
      if (m.id === this.me.id) this.reply(k, 'ok');
    } else if (m.t === 'bid') {
      const a = String(m.a);
      this.bids.set(a, [...(this.bids.get(a) ?? []), m.b as Bid]);
    } else if (m.t === 'crew') {
      const r = m.r as CrewRoom | null;
      if (r) this.crew.set(k, r);
      else this.crew.delete(k);
      if (r?.who.some((w) => w.id === this.me.id)) this.reply(k, 'ok');
      this.onCrew?.(k);
    } else if (m.t === 'go') this.onGo?.(k, String(m.code), m.who as Mate[]);
    else if (m.t === 'no') {
      if (m.a) this.onNoBid?.(String(m.a));
      else this.reply(k, m.why === 'full' || m.why === 'took' ? m.why : m.why === 'wait' ? 'ok' : 'gone');
    }
  }
  private reply(k: string, r: Answer): void {
    const f = this.asks.get(k);
    this.asks.delete(k);
    f?.(r);
  }
  private send(m: unknown): boolean {
    if (!this.online || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }
  private ask(k: string, m: unknown): Promise<Answer> {
    if (!this.send(m)) return Promise.resolve('ok');
    return new Promise((done) => {
      this.asks.set(k, done);
      // rede lenta não prende ninguém no mural
      setTimeout(() => this.asks.get(k) === done && this.reply(k, 'ok'), 3000);
    });
  }
  /** pega o frete. 'took' = outra pessoa chegou antes */
  async take(k: string): Promise<Answer> {
    if (this.online) return this.ask(k, { t: 'take', k });
    this.took.set(k, { t: this.now(), id: this.me.id, name: '' });
    return 'ok';
  }
  bid(a: string, n: number): void {
    if (!this.send({ t: 'bid', a, n })) this.bids.set(a, [...(this.bids.get(a) ?? []), { id: this.me.id, name: '', amt: n, t: this.now() }]);
  }
  /** entra na sala de espera. Sem internet a sala é só sua */
  async sit(k: string): Promise<Answer> {
    if (this.online) {
      const r = await this.ask(k, { t: 'sit', k });
      if (r !== 'ok' || this.crew.has(k)) return r;
    }
    this.crew.set(k, { t0: this.now(), who: [this.me] });
    return 'ok';
  }
  up(k: string): void {
    if (!this.send({ t: 'up' })) this.crew.delete(k);
  }
}
