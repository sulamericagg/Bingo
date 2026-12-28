/**
 * VOLTAR COM AS MESMAS COISAS (docs/ONLINE.md). Caiu a internet, a bateria, tocou em sair sem querer:
 * o hub mostra "Voltar para a partida" por ~10 min e o jogo devolve lugar e itens.
 *
 *   const rj = rejoinState<MeuEstado>('meu-jogo', { collect: () => jogo && { x, z, mao } });
 *   if (rj.saved) jogo.restore(rj.saved);     // voltei: o que eu tinha
 *   ... ao sair do jogo: rj.stop()            // (a cópia continua valendo; rj.clear() esquece)
 *
 * A cópia vai para a partida no servidor (vale até trocando de aparelho) e para o aparelho (vale sem rede).
 */
import { bus } from '../core/events';
import { partyLaunch, partySeat, type PartySeat } from './contract';
import { matchOf, openMatch } from './match';
import { me, wsUrl } from '../social/net';

const KEY = 'bw-cache-rejoin'; // "bw-cache…" não vai para a nuvem da conta
export const REJOIN_MS = 10 * 60_000;

export interface RejoinRec {
  game: string;
  room: string;
  host: boolean;
  leader: string;
  n: number;
  at: number;
  /** saiu pelo botão (não foi queda) */
  left?: boolean;
  d?: unknown;
}
export function readRejoin(): RejoinRec | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RejoinRec | null;
    return r && typeof r.game === 'string' && typeof r.room === 'string' && Date.now() - r.at < REJOIN_MS && Date.now() >= r.at - 60_000 ? r : null;
  } catch {
    return null;
  }
}
function write(r: RejoinRec | null): void {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch {
    /* sem espaço */
  }
}
export function forgetRejoin(): void {
  write(null);
  bus.emit('rejoin', null);
}

export interface Rejoin<T> {
  /** o que eu tinha quando caí (null = primeira vez nesta partida) */
  saved: T | null;
  /** guarda agora */
  flush(): void;
  /** acabou a partida: não há para onde voltar */
  clear(): void;
  stop(): void;
}

let restoring: { game: string; room: string; d: unknown } | null = null;

export function rejoinState<T>(game: string, o: { collect(): T | null | undefined; everyMs?: number }): Rejoin<T> {
  const m0 = matchOf(game);
  const mine = readRejoin();
  const fromServer = m0?.saved?.d as { v: T; at: number } | undefined;
  const local = restoring?.game === game ? (restoring.d as { v: T; at: number } | undefined) : mine?.game === game && m0 && mine.room === m0.room ? (mine.d as { v: T; at: number } | undefined) : undefined;
  restoring = null;
  // a mais nova das duas (as duas têm a hora DESTE aparelho; de outro aparelho, a do servidor)
  const best = fromServer && local ? (local.at >= fromServer.at ? local : fromServer) : (fromServer ?? local);
  let last = '';
  let live = true;
  const flush = () => {
    if (!live) return;
    const v = o.collect();
    if (!v) return;
    const s = JSON.stringify(v);
    const r = readRejoin();
    if (r?.game === game) write({ ...r, at: Date.now(), left: false, d: { v, at: Date.now() } });
    if (s === last || s.length > 23_000) return;
    if (matchOf(game)?.save({ v, at: Date.now() })) last = s;
  };
  const iv = window.setInterval(flush, o.everyMs ?? 8000);
  const hide = () => document.hidden && flush();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', hide);
  const stop = () => {
    live = false;
    clearInterval(iv);
    window.removeEventListener('pagehide', flush);
    document.removeEventListener('visibilitychange', hide);
  };
  return {
    saved: best?.v ?? null,
    flush,
    clear() {
      stop();
      matchOf(game)?.save(null);
      forgetRejoin();
    },
    stop,
  };
}

/* ------------------------------ o hub liga e desliga sozinho ------------------------------ */

/** entrei numa partida em grupo (qualquer jogo): lembra o caminho de volta */
export function rememberMatch(game: string, seat: PartySeat): void {
  const r = readRejoin();
  if (r?.game === game && r.room === seat.room) return write({ ...r, at: Date.now(), left: false });
  write({ game, room: seat.room, host: seat.host, leader: seat.leader, n: seat.n, at: Date.now() });
}
export function markLeft(): void {
  const r = readRejoin();
  if (r) write({ ...r, at: Date.now(), left: true });
  bus.emit('rejoin', r);
}
let beat = 0;
export function startRejoin(): void {
  // a partida continua viva enquanto jogo (sem isto a volta venceria 10 min depois de ENTRAR)
  bus.on('host-open', (id: string) => {
    const s = partySeat(id);
    if (s && !s.direct) rememberMatch(id, s);
    clearInterval(beat);
    beat = window.setInterval(() => {
      const r = readRejoin();
      if (r) write({ ...r, at: Date.now() });
    }, 30_000);
  });
  bus.on('host-close', () => {
    clearInterval(beat);
    markLeft();
  });
}

export interface PeekInfo {
  on: number;
  players: { name: string; skin: string }[];
  saved: boolean;
}
/** ainda dá para voltar? (alguém jogando lá, ou caí e as minhas coisas estão guardadas) */
export async function peekRejoin(r: RejoinRec): Promise<PeekInfo | null> {
  try {
    const p = await me();
    const u = wsUrl(`/match/${r.game}/${r.room.replace(/[^A-Za-z0-9-]/g, '').slice(0, 48)}`).replace(/^ws/, 'http');
    const x = (await (await fetch(`${u}?id=${encodeURIComponent(p.id)}`)).json()) as PeekInfo & { alive: boolean };
    if (!x.alive || (!x.on && (r.left || !(x.saved || r.d)))) return null;
    return x;
  } catch {
    return null;
  }
}
/** volta para a mesma sala (o jogo lê rejoinState().saved) */
export async function goBack(r: RejoinRec): Promise<void> {
  partyLaunch(r.game, r.room, { host: r.host, leader: r.leader, n: r.n });
  restoring = { game: r.game, room: r.room, d: r.d };
  const [{ enterAlone }, hub, { listGames }] = await Promise.all([import('./squad'), import('../hub/hub'), import('../hub/registry'), import('./start')]);
  // a partida primeiro (o grupo pode ainda estar reconectando): é dela que vêm as minhas coisas
  await openMatch(r.game, r.room, { lead: r.host });
  const def = listGames().find((g) => g.id === r.game);
  if (def) await enterAlone(() => hub.launchGame(def));
}
