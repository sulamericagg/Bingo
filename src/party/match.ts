/**
 * PARTIDA — sessão do app com a sala comum de toda partida online (servidor: server/match.ts; docs/ONLINE.md).
 * Uma por vez: openMatch(jogo, sala) ao abrir o jogo, closeMatch() ao sair (o hub fecha sozinho em 'host-close').
 * Eventos pelo bus: 'match' (Match | null) mudou jogadores/escolhas/votos · 'match-say' ({from, kind, code}).
 *
 * Se o servidor não tiver a rota (versão antiga) ou não houver internet, openMatch devolve null e o jogo segue como antes.
 */
import { bus } from '../core/events';
import { me, wsUrl } from '../social/net';
import { social } from '../social/store';
import { profile } from '../services/profile';
import { dropOnOffline, makeRetry, type Retry } from './backoff';

export interface MatchPlayer {
  id: string;
  name: string;
  handle: string;
  skin: string;
  avatar?: unknown;
  on: boolean;
  out: boolean;
}
/** uma pergunta do menu do líder (modo, mapa, dificuldade, vaga) com as opções na ordem da tela */
export interface PickGroup {
  k: string;
  /** título curto */
  l?: string;
  o: { id: string; l: string; s?: string; lock?: boolean }[];
  sel: string;
}
export interface Pick {
  g: PickGroup[];
  /** texto do botão JOGAR do líder */
  go?: string;
}
export interface BarState {
  k: string;
  need: string[];
  ready: string[];
  p: Record<string, number>;
  dl: number;
}
export interface Go {
  /** instante do "já" no relógio do servidor (compare com match.now()) */
  at: number;
  /** quem começou junto */
  in: string[];
  /** cheguei depois: entro em andamento, sem contagem nem abertura */
  late: boolean;
}

/** aparelho/rede lentos: a tela "todos prontos?" já está no ar enquanto conecta (servidor antigo responde na hora) */
const OPEN_MS = 15_000;

/**
 * Prazo que só conta tempo com o aparelho respondendo: montar um jogo pesado trava a tela por segundos, e nesse
 * tempo a resposta do servidor já chegou mas ainda não foi lida. Devolve a função que cancela.
 */
function awake(ms: number, fn: () => void): () => void {
  let left = ms;
  const iv = window.setInterval(() => {
    if ((left -= 250) > 0) return;
    clearInterval(iv);
    fn();
  }, 250);
  return () => clearInterval(iv);
}

export class Match {
  you = '';
  leader = '';
  players: MatchPlayer[] = [];
  pick: Pick | null = null;
  /** votos: pergunta → { jogador: opção } */
  votes: Record<string, Record<string, string>> = {};
  /** o que o jogo tinha guardado para mim (rejoin.ts) */
  saved: { d: unknown; at: number } | null = null;
  /** eu já estava nesta partida (voltei) */
  back = false;
  online = false;
  rtt = 9999;
  bar: BarState | null = null;
  skip: { k: string; ids: string[]; need: number; all: boolean } | null = null;
  onSkip: (() => void) | null = null;
  private ws: WebSocket | null = null;
  /** relógio do servidor − performance.now() */
  private off = Date.now() - performance.now();
  private retry: Retry;
  private closed = false;
  private tries = 0;
  private hb = 0;
  private waits = new Map<string, { opt: { count: number; max: number }; res: (g: Go) => void }>();
  /** a última largada já resolvida (a lista de quem entrou ainda pode crescer na contagem) */
  private gone: { k: string; g: Go } | null = null;
  private firstRes: ((ok: boolean) => void) | null = null;

  constructor(
    readonly game: string,
    readonly room: string,
    private o: { lead?: boolean; expect?: string[] },
  ) {
    this.retry = makeRetry(() => void this.connect(), {});
  }

  get isLeader(): boolean {
    return !!this.you && this.leader === this.you;
  }
  others(): MatchPlayer[] {
    return this.players.filter((p) => p.id !== this.you && !p.out);
  }
  /** relógio do servidor (ms) — igual em todos os aparelhos, mesmo com a hora do celular errada */
  now(): number {
    return performance.now() + this.off;
  }

  open(): Promise<boolean> {
    return new Promise((res) => {
      this.firstRes = res;
      awake(OPEN_MS, () => this.settle(false));
      void this.connect();
    });
  }
  private settle(ok: boolean): void {
    const f = this.firstRes;
    this.firstRes = null;
    f?.(ok);
  }

  private async connect(): Promise<void> {
    if (this.closed || this.ws) return;
    let p: Awaited<ReturnType<typeof me>>;
    let ws: WebSocket;
    try {
      p = await me();
      if (!p.id || this.closed || this.ws) return this.settle(false);
      ws = new WebSocket(wsUrl(`/match/${this.game}/${this.room}`));
    } catch {
      return this.settle(false);
    }
    this.ws = ws;
    ws.onopen = () =>
      ws.send(
        JSON.stringify({
          t: 'hello', id: p.id, name: p.name, skin: p.skin, ...(p.avatar ? { avatar: p.avatar } : {}),
          handle: profile.handleStatus === 'ok' ? profile.handle : '',
          ...(this.o.lead ? { lead: true, expect: this.o.expect ?? [] } : {}),
        }),
      );
    ws.onmessage = (e) => {
      try {
        this.on(JSON.parse(String(e.data)), performance.now());
      } catch (err) {
        console.warn('[partida]', err);
      }
    };
    dropOnOffline(ws);
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      clearInterval(this.hb);
      const was = this.online;
      this.online = false;
      if (this.closed) return;
      // nunca chegou a entrar: servidor antigo ou sem rede
      if (this.firstRes) {
        // uma falha só pode ser a rede piscando: tenta mais uma vez antes de seguir sem a partida
        if (this.tries++) return this.settle(false);
        return void window.setTimeout(() => void this.connect(), 700);
      }
      if (was) this.changed();
      this.retry.next();
    };
    ws.onerror = () => {};
  }

  private pings = 0;
  private ping(n: number): void {
    this.pings = n;
    this.send({ t: 'sync', c: performance.now() });
  }

  private on(m: any, at: number): void {
    switch (m.t) {
      case 'welcome': {
        this.you = m.you;
        this.leader = m.leader;
        this.players = m.players;
        this.pick = m.pick ?? null;
        this.votes = m.pv ?? {};
        this.back = !!m.back;
        if (m.saved) this.saved = m.saved;
        this.online = true;
        this.retry.ok();
        this.rtt = 9999;
        this.ping(6);
        clearInterval(this.hb);
        // o relógio do aparelho anda um tiquinho diferente: confere de vez em quando (serve de batimento)
        this.hb = window.setInterval(() => {
          this.rtt += 15;
          this.ping(2);
        }, 25_000);
        // voltei no meio de uma espera: aviso de novo que estou pronto
        for (const [k, w] of this.waits) this.send({ t: 'ready', k, c: w.opt.count, mx: w.opt.max });
        this.settle(true);
        return this.changed();
      }
      case 'sync': {
        const rtt = at - m.c;
        // vale a medida com menos atraso (a mais precisa)
        if (rtt >= 0 && rtt <= this.rtt) {
          this.rtt = rtt;
          this.off = m.now + rtt / 2 - at;
        }
        if (--this.pings > 0) window.setTimeout(() => this.send({ t: 'sync', c: performance.now() }), 70);
        return;
      }
      case 'roster':
        this.players = m.players;
        this.leader = m.leader;
        return this.changed();
      case 'bar':
        this.bar = m;
        return this.changed();
      case 'go': {
        const g: Go = { at: m.at, in: m.in ?? [], late: !!m.late };
        if (this.bar?.k === m.k && !g.late) (this.bar!.ready = g.in), this.changed();
        const w = this.waits.get(m.k);
        // entrou mais alguém durante a contagem: só atualiza a lista
        if (!w && this.gone?.k === m.k && !g.late) this.gone!.g.in = g.in;
        if (w && !g.late) this.gone = { k: m.k, g };
        w?.res(g);
        this.waits.delete(m.k);
        return;
      }
      case 'skip':
        this.skip = m;
        this.changed();
        if (m.all) this.onSkip?.();
        return;
      case 'pick':
        this.pick = m.p;
        return this.changed();
      case 'pv':
        this.votes = m.v ?? {};
        return this.changed();
      case 'q':
      case 'e':
        if (!social.muted.includes(m.from) && !social.blocked.includes(m.from)) bus.emit('match-say', { from: m.from, kind: m.t, code: m.code });
        return;
      case 'reject':
        this.closed = true;
        return this.settle(false);
    }
  }
  private changed(): void {
    if (cur === this) bus.emit('match', this);
  }
  private send(m: unknown): boolean {
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  /* ---------------- começo junto ---------------- */
  load(k: string, p: number, max?: number): void {
    this.send({ t: 'load', k, p, mx: max });
  }
  /** estou pronto: resolve com o horário comum (ou sozinho, se a rede sumir: ninguém fica preso) */
  ready(k: string, opt: { count: number; max: number }): Promise<Go> {
    return new Promise((res) => {
      const solo = awake((opt.max + opt.count + 6) * 1000, () => {
        this.waits.delete(k);
        res({ at: this.now(), in: [this.you], late: true });
      });
      this.waits.set(k, {
        opt,
        res: (g) => {
          solo();
          res(g);
        },
      });
      this.send({ t: 'ready', k, c: opt.count, mx: opt.max });
    });
  }
  /** "Ficar aqui": o grupo não espera por mim */
  out(): void {
    this.send({ t: 'out' });
  }
  voteSkip(k: string): void {
    this.send({ t: 'skip', k });
  }

  /* ---------------- escolhas e votos ---------------- */
  setPick(p: Pick | null): void {
    this.pick = p;
    this.send({ t: 'pick', p });
  }
  votePick(k: string, id: string): void {
    this.send({ t: 'pv', k, id });
  }

  /* ---------------- frases prontas ---------------- */
  say(kind: 'q' | 'e', code: string): void {
    this.send({ t: kind, code });
  }

  /* ---------------- voltar com as mesmas coisas (rejoin.ts) ---------------- */
  save(d: unknown): boolean {
    return this.send({ t: 'save', d });
  }

  close(bye: boolean): void {
    if (bye) this.send({ t: 'bye' });
    this.closed = true;
    this.retry.stop();
    clearInterval(this.hb);
    this.settle(false);
    for (const w of this.waits.values()) w.res({ at: this.now(), in: [this.you], late: true });
    this.waits.clear();
    const ws = this.ws;
    this.ws = null;
    this.online = false;
    try {
      ws?.close(1000, 'bye');
    } catch {
      /* fechado */
    }
  }
}

let cur: Match | null = null;
let opening: Promise<Match | null> | null = null;

export const currentMatch = (): Match | null => cur;
/** a partida deste jogo (null = jogando sozinho ou sem servidor) */
export const matchOf = (game: string): Match | null => (cur && cur.game === game ? cur : null);

/** a partida deste jogo quando a conexão terminar de abrir (o hub já começou a abrir antes de o jogo carregar) */
export const whenMatch = (game: string): Promise<Match | null> => (cur?.game === game ? (opening ?? Promise.resolve(cur)) : Promise.resolve(null));

/** Entra (ou continua) na partida. O mesmo jogo+sala devolve a mesma sessão. */
export function openMatch(game: string, room: string, o: { lead?: boolean; expect?: string[] } = {}): Promise<Match | null> {
  room = room.replace(/[^A-Za-z0-9-]/g, '').slice(0, 48);
  if (room.length < 4) return Promise.resolve(null);
  if (cur && cur.game === game && cur.room === room) return opening ?? Promise.resolve(cur);
  closeMatch(true);
  const m = new Match(game, room, o);
  cur = m;
  const p = m.open().then((ok) => {
    if (opening === p) opening = null;
    if (ok && cur === m) return m;
    m.close(false);
    if (cur === m) {
      cur = null;
      bus.emit('match', null);
    }
    return null;
  });
  opening = p;
  return p;
}
/** sai da partida. bye = de propósito (os outros param de esperar; o lugar ainda fica guardado) */
export function closeMatch(bye = true): void {
  const m = cur;
  if (!m) return;
  cur = null;
  opening = null;
  m.close(bye);
  bus.emit('match', null);
}
