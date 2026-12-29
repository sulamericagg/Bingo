/**
 * SALA COM DONO — relé por código (server/raft.ts) que aguenta queda de internet dos dois lados (docs/ONLINE.md).
 * Mesma cara do JNet da Jangada (src/games/jangada/net.ts), mais:
 *   - reconecta sozinho com espera crescente; quem estava na sala continua na lista
 *   - o DONO não muda: o mundo é o save dele. Se ele cair, `away` fica true e a sala espera (até HOLD_MS);
 *     quando volta, ele reassume (o servidor guarda quem criou a sala)
 *   onLink('lost' | 'back' | 'away' | 'home') avisa: eu caí / eu voltei / o dono caiu / o dono voltou
 */
import { wsUrl } from '../social/net';
import type { JNet, Me, NetEvent, Peer } from '../games/jangada/net';
import { dropOnOffline, makeRetry, type Retry } from './backoff';

export type Link = 'lost' | 'back' | 'away' | 'home';
export const HOLD_MS = 10 * 60_000;

export interface OwnedNet extends JNet {
  readonly online: boolean;
  /** o dono caiu: esperando ele voltar */
  readonly away: boolean;
  onLink(f: (s: Link) => void): () => void;
}

const drop = <T>(l: T[], f: T) => () => {
  const i = l.indexOf(f);
  if (i >= 0) l.splice(i, 1);
};

class Owned implements OwnedNet {
  peers: Peer[] = [];
  hostId = '';
  closed = false;
  online = false;
  away = false;
  private ws: WebSocket | null = null;
  private evs: ((from: string, e: NetEvent) => void)[] = [];
  private ros: ((why: 'join' | 'leave' | 'host', id: string) => void)[] = [];
  private cls: ((why: string) => void)[] = [];
  private lks: ((s: Link) => void)[] = [];
  private retry: Retry;
  private awayT = 0;

  constructor(
    readonly code: string,
    readonly me: Me,
    private path: string,
    private how: 'create' | 'join' | 'own',
    /** a sala continua sem quem criou (comboio): ninguém espera por ele */
    private roam = false,
    /** mais campos no endereço da sala */
    private mais: Record<string, string> = {},
  ) {
    this.retry = makeRetry(() => void this.dial().catch(() => this.retry.next()), { giveUpMs: HOLD_MS, giveUp: () => this.fail('closed') });
  }
  get isHost(): boolean {
    return this.hostId === this.me.id;
  }

  dial(timeoutMs = 9000): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.closed) return reject(new Error('closed'));
      const q = new URLSearchParams({ id: this.me.id, name: this.me.name.slice(0, 24), skin: /^[a-z0-9_-]{1,24}$/.test(this.me.skin) ? this.me.skin : 'bloop', ...this.mais });
      const back = !!this.hostId;
      if (back ? this.isHost : this.how === 'own') (q.set('auto', '1'), q.set('own', '1'));
      else if (!back && this.how === 'create') q.set('create', '1');
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl(`${this.path}${this.code}?${q}`));
      } catch {
        return reject(new Error('offline'));
      }
      let settled = false;
      const end = (err?: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) {
          try {
            ws.close();
          } catch {
            /* */
          }
          reject(new Error(err));
        } else resolve();
      };
      const timer = window.setTimeout(() => end('timeout'), timeoutMs);
      ws.onmessage = (e) => {
        let m: Record<string, unknown> & { t: string };
        try {
          m = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (settled) return void (this.ws === ws && this.on(m));
        if (m.t === 'reject') return end(String(m.reason ?? 'reject'));
        if (m.t !== 'welcome' || this.closed) return;
        this.ws = ws;
        this.online = true;
        this.retry.ok();
        const ps = [...(Array.isArray(m.peers) ? (m.peers as Peer[]) : []).filter((p) => p.id !== this.me.id), { id: this.me.id, name: this.me.name, skin: this.me.skin }];
        this.hostId ||= String(m.own || m.host || '');
        ps.sort((a, b) => Number(b.id === this.hostId) - Number(a.id === this.hostId));
        const old = this.peers;
        this.peers = ps;
        end();
        if (back) {
          for (const p of old) if (!ps.some((x) => x.id === p.id)) for (const f of [...this.ros]) f('leave', p.id);
          for (const p of ps) if (!old.some((x) => x.id === p.id)) for (const f of [...this.ros]) f('join', p.id);
          for (const f of [...this.lks]) f('back');
        }
        this.checkOwner();
      };
      dropOnOffline(ws);
      ws.onclose = (e) => {
        if (!settled) return end('offline');
        if (this.ws !== ws) return;
        this.ws = null;
        this.online = false;
        if (this.closed) return;
        // abri a mesma conta em outro aparelho: aquele fica
        if (e.reason === 'replaced') return this.fail('replaced');
        for (const f of [...this.lks]) f('lost');
        this.retry.next();
      };
      ws.onerror = () => {};
    });
  }

  private checkOwner(): void {
    if (this.roam) return;
    const gone = !this.isHost && !this.peers.some((p) => p.id === this.hostId);
    if (gone === this.away) return;
    this.away = gone;
    clearTimeout(this.awayT);
    if (gone) this.awayT = window.setTimeout(() => this.fail('gone'), HOLD_MS);
    for (const f of [...this.lks]) f(gone ? 'away' : 'home');
  }

  private on(m: Record<string, unknown> & { t: string }): void {
    if (m.t === 'join') {
      const p = { id: String(m.id), name: String(m.name ?? ''), skin: String(m.skin ?? 'bloop') };
      this.peers = this.peers.filter((x) => x.id !== p.id);
      if (p.id === this.hostId) this.peers.unshift(p);
      else this.peers.push(p);
      for (const f of [...this.ros]) f('join', p.id);
      return this.checkOwner();
    }
    if (m.t === 'leave') {
      const id = String(m.id);
      this.peers = this.peers.filter((x) => x.id !== id);
      for (const f of [...this.ros]) f('leave', id);
      return this.checkOwner();
    }
    // o relé passa a palavra para o mais antigo, mas o mundo continua sendo do dono: espera por ele
    if (m.t === 'host') return;
    const from = String(m.from ?? '');
    if (!from) return;
    delete m.from;
    for (const f of [...this.evs]) f(from, m as NetEvent);
  }
  fail(why: string): void {
    if (this.closed) return;
    const cls = [...this.cls];
    this.close();
    for (const f of cls) f(why);
  }
  send(e: NetEvent, to?: string): void {
    if (this.ws?.readyState !== 1) return;
    this.ws.send(JSON.stringify(to ? { ...e, to } : e));
  }
  onEvent(f: (from: string, e: NetEvent) => void): () => void {
    this.evs.push(f);
    return drop(this.evs, f);
  }
  onRoster(f: (why: 'join' | 'leave' | 'host', id: string) => void): () => void {
    this.ros.push(f);
    return drop(this.ros, f);
  }
  onLink(f: (s: Link) => void): () => void {
    this.lks.push(f);
    return drop(this.lks, f);
  }
  onClose(f: (why: string) => void): void {
    this.cls.push(f);
  }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.online = false;
    this.cls.length = 0;
    clearTimeout(this.awayT);
    this.retry.stop();
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close(1000, 'leave');
    } catch {
      /* fechado */
    }
  }
}

/** 'create' = sala nova minha · 'own' = minha sala (cria ou reassume, ao voltar) · 'join' = entrar */
export async function openOwned(code: string, how: 'create' | 'join' | 'own', me: Me, path: string, roam = false, mais: Record<string, string> = {}): Promise<OwnedNet> {
  const n = new Owned(code, me, path, how, roam, mais);
  try {
    await n.dial();
  } catch (e) {
    n.close();
    throw e;
  }
  return n;
}
