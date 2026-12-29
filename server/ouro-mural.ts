/**
 * OURO TRUCK — MURAL VIVO de uma cidade (mora na classe RaftRoom, objeto 'ouro:mural:<cidade>').
 * O mural é função do relógio (src/games/ouro/company/market.ts, o mesmo código no aparelho), então o servidor
 * NÃO fica contando: ele só dá a hora certa e guarda o que gente de verdade faz. Sem ninguém mexendo, dorme.
 *
 *   aparelho → {t:'take', k}        pegar um frete (o primeiro leva)
 *              {t:'bid', a, n}      lance de n no leilão a
 *              {t:'sit', k}         entrar na sala de espera de um frete de comboio
 *              {t:'up'}             sair da sala
 *   servidor → {t:'mural', now, took:[[k,s,id,nome]], bids:{a:[lance]}, crew:{k:sala}}   ao entrar
 *              {t:'took', k, at, id, name} · {t:'no', k|a, why}
 *              {t:'bid', a, b}      lance aceito (b = {id,name,amt,t})
 *              {t:'crew', k, r}     sala mudou (r nulo = acabou)
 *              {t:'go', k, code}    só para quem está na sala: encheu (6) ou deu 45 s
 * Dois mapas: /api/ouro/mural/<0..23> é o da demonstração (Bloop World); /api/ouro/mural/br31/<0..30>, o do aplicativo
 * próprio (ouro-mundo.ts), em objetos separados. Lá o 'mural' traz também `frete`, o ajuste de preço em vigor, e o
 * código do comboio começa com X: sala de desconhecidos, sem voz nem texto livre (ouro-conversa.ts).
 * Sem texto livre: nome passa por safeName; empresa e caminhão são número e modelo.
 */
import { Auc, CREW_MAX, CREW_WAIT, lotOf, turnOf, TURN, LIVE, type Bid, type CrewRoom, type Mate } from '../src/games/ouro/company/market';
import { le } from '../src/games/ouro/remoto';
import { mundo } from './ouro-mundo';
import { safeName } from './moderation';
import { cleanName, json, PLAYER_ID_RE, randomString } from './util';

const SKIN_RE = /^[a-z0-9_-]{1,24}$/;
const KEEP = 400;
interface Att {
  mural: true;
  town: number;
  /** mapa: quantas cidades (0 = demonstração) */
  br: number;
  me: Mate;
  /** sala de espera em que está */
  k: string;
  /** último frete pego (s): ninguém limpa o mural sozinho */
  at: number;
}
interface State {
  took: [string, number, string, string][];
  bids: Record<string, Bid[]>;
  crew: Record<string, CrewRoom>;
}
const secs = () => Date.now() / 1000;

export class Mural {
  private s: State | null = null;
  private rate = new Map<string, { n: number; at: number }>();
  /** ajuste à distância do preço (só no mapa do aplicativo) */
  private frete = 1;
  private freteAt = 0;
  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {}
  /** preço mudou no meio: todos entram de novo, para ninguém dar lance com a conta velha */
  private async preco(): Promise<void> {
    if (Date.now() - this.freteAt < 60_000) return;
    this.freteAt = Date.now();
    const f = le(await this.env.DATA.get('ouro:config', 'json').catch(() => null)).frete;
    if (f === this.frete) return;
    this.frete = f;
    for (const { ws } of this.all()) {
      ws.serializeAttachment(null);
      try {
        ws.close(1000, 'preco');
      } catch {
        /* */
      }
    }
  }
  static owns(a: object): boolean {
    return 'mural' in a;
  }
  private async state(): Promise<State> {
    this.s ??= (await this.ctx.storage.get<State>('mural')) ?? { took: [], bids: {}, crew: {} };
    return this.s;
  }
  private async keep(): Promise<void> {
    const s = this.s!;
    const now = secs();
    s.took = s.took.filter((q) => now - q[1] < KEEP);
    for (const k of Object.keys(s.bids)) if (now - s.bids[k][0].t > 2 * TURN) delete s.bids[k];
    await this.ctx.storage.put('mural', s);
  }
  private took(s: State, k: string): number | undefined {
    return s.took.find((q) => q[0] === k)?.[1];
  }
  private all(): { ws: WebSocket; a: Att }[] {
    const out: { ws: WebSocket; a: Att }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Att | null;
      if (a) out.push({ ws, a });
    }
    return out;
  }
  private send(ws: WebSocket, m: unknown): void {
    try {
      ws.send(JSON.stringify(m));
    } catch {
      /* fechado */
    }
  }
  private tell(m: unknown): void {
    for (const { ws } of this.all()) this.send(ws, m);
  }

  async join(u: URL): Promise<Response> {
    const q = (k: string) => u.searchParams.get(k) ?? '';
    const id = q('id');
    if (!PLAYER_ID_RE.test(id)) return json({ error: 'bad_id' }, 400);
    const br = Number(q('br')) || 0;
    if (br) await this.preco();
    const s = await this.state();
    const pair = new WebSocketPair();
    const ws = pair[1];
    this.ctx.acceptWebSocket(ws);
    // a mesma pessoa voltando: a conexão velha sai, o lugar dela na sala continua
    let k = '';
    for (const o of this.all())
      if (o.a.me.id === id) {
        k = o.a.k;
        o.ws.serializeAttachment(null);
        try {
          o.ws.close(1000, 'replaced');
        } catch {
          /* */
        }
      }
    const a: Att = {
      mural: true, br, town: Number(q('mural')), k: s.crew[k] ? k : '', at: 0,
      me: { id, name: safeName(cleanName(q('name'))) || (br ? 'Motorista' : 'Bloop'), skin: SKIN_RE.test(q('skin')) ? q('skin') : br ? 'ouro' : 'bloop', firm: Math.max(1, Math.min(3, Math.floor(Number(q('firm'))) || 1)), truck: SKIN_RE.test(q('truck')) ? q('truck') : 'carcara' },
    };
    ws.serializeAttachment(a);
    this.send(ws, { t: 'mural', now: secs(), took: s.took, bids: s.bids, crew: s.crew, ...(br ? { frete: this.frete } : {}) });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async message(ws: WebSocket, data: string): Promise<void> {
    const a = ws.deserializeAttachment() as Att | null;
    if (!a || data.length > 400) return;
    const at = Date.now();
    const r = this.rate.get(a.me.id) ?? { n: 0, at };
    if (at - r.at > 1000) (r.n = 0), (r.at = at);
    if (++r.n > 6) return;
    this.rate.set(a.me.id, r);
    let m: { t?: string; k?: unknown; a?: unknown; n?: unknown };
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    if (a.br && !this.freteAt) await this.preco();
    const s = await this.state();
    const now = secs();
    // daqui até a resposta não há espera antes da conta: ninguém troca o mapa no meio
    mundo(a.br, this.frete);
    if (m?.t === 'take' && typeof m.k === 'string') {
      const k = m.k;
      const l = lotOf(a.town, k, now, (q) => this.took(s, q));
      const why = !l || l.job.crew ? 'gone' : this.took(s, k) !== undefined ? 'took' : now - a.at < 4 ? 'wait' : '';
      if (why) return this.send(ws, { t: 'no', k, why });
      a.at = now;
      ws.serializeAttachment(a);
      s.took.push([k, now, a.me.id, a.me.name]);
      await this.keep();
      this.tell({ t: 'took', k, at: now, id: a.me.id, name: a.me.name });
    } else if (m?.t === 'bid' && typeof m.a === 'string' && typeof m.n === 'number') {
      const p = /^(\d)\.(\d{1,9})$/.exec(m.a);
      const slot = Number(p?.[1]);
      if (!p || slot >= LIVE || Number(p[2]) !== turnOf(a.town, slot, now)) return this.send(ws, { t: 'no', a: m.a, why: 'over' });
      const list = s.bids[m.a] ?? [];
      const auc = new Auc(a.town, slot, Number(p[2])).to(now, list);
      const n = Math.floor(m.n);
      const why = auc.done ? 'over' : auc.lead?.id === a.me.id ? 'lead' : n < auc.next || n > auc.next + auc.step * 40 ? 'low' : '';
      if (why) return this.send(ws, { t: 'no', a: m.a, why });
      const b: Bid = { id: a.me.id, name: a.me.name, amt: n, t: now };
      (s.bids[m.a] = list).push(b);
      await this.keep();
      this.tell({ t: 'bid', a: m.a, b });
    } else if (m?.t === 'sit' && typeof m.k === 'string') {
      const k = m.k;
      let c = s.crew[k];
      const l = lotOf(a.town, k, now, (q) => this.took(s, q));
      if (!l?.job.crew || (!c && this.took(s, k) !== undefined)) return this.send(ws, { t: 'no', k, why: 'gone' });
      if (c && c.who.length >= CREW_MAX && !c.who.some((w) => w.id === a.me.id)) return this.send(ws, { t: 'no', k, why: 'full' });
      if (a.k && a.k !== k) this.out(s, a);
      c = s.crew[k] ??= { t0: now, who: [] };
      if (!c.who.some((w) => w.id === a.me.id)) c.who.push(a.me);
      a.k = k;
      ws.serializeAttachment(a);
      this.tell({ t: 'crew', k, r: c });
      if (c.who.length >= CREW_MAX) this.go(s, k);
      await this.keep();
      await this.arm(s);
    } else if (m?.t === 'up') {
      this.out(s, a);
      ws.serializeAttachment(a);
      await this.keep();
    }
  }
  /** sai da sala; a última pessoa a sair fecha a sala e o frete continua no mural */
  private out(s: State, a: Att): void {
    const c = s.crew[a.k];
    const k = a.k;
    a.k = '';
    if (!c) return;
    c.who = c.who.filter((w) => w.id !== a.me.id);
    if (!c.who.length) delete s.crew[k];
    this.tell({ t: 'crew', k, r: s.crew[k] ?? null });
  }
  /** todos para a estrada: a sala some e o frete sai do mural */
  private go(s: State, k: string): void {
    const c = s.crew[k];
    if (!c) return;
    delete s.crew[k];
    const all = this.all();
    const code = all[0]?.a.br ? 'X' + randomString(4) : randomString(5);
    const now = secs();
    s.took.push([k, now, '', '']);
    for (const { ws, a } of all) {
      if (a.k === k) {
        a.k = '';
        ws.serializeAttachment(a);
        this.send(ws, { t: 'go', k, code, who: c.who });
      }
      this.send(ws, { t: 'took', k, at: now, id: '', name: '' });
      this.send(ws, { t: 'crew', k, r: null });
    }
  }
  private async arm(s: State): Promise<void> {
    const t = Object.values(s.crew).map((c) => c.t0 + CREW_WAIT);
    if (t.length) await this.ctx.storage.setAlarm(Math.min(...t) * 1000);
  }
  async alarm(): Promise<void> {
    const s = await this.state();
    const now = secs() + 0.05;
    for (const [k, c] of Object.entries(s.crew)) if (now >= c.t0 + CREW_WAIT) this.go(s, k);
    await this.keep();
    await this.arm(s);
  }
  async gone(ws: WebSocket): Promise<void> {
    const a = ws.deserializeAttachment() as Att | null;
    ws.serializeAttachment(null);
    if (!a) return;
    this.rate.delete(a.me.id);
    const s = await this.state();
    if (a.k) {
      this.out(s, a);
      await this.keep();
    }
  }
}
