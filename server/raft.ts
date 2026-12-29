/**
 * JANGADA BLOOP online — Durable Object `RaftRoom` (binding RAFT, SQLite, plano grátis).
 *
 * Também serve o Bloop Pink (Minha Loja em grupo): /api/pink/room/<CÓDIGO> → idFromName('pink:room:<CÓDIGO>'),
 * mesmo protocolo (o anfitrião = dono da loja; o save dele manda). Sem classe nova nem migração.
 * E o Ouro Truck (comboio de até 20): /api/ouro/room/<CÓDIGO> → 'ouro:room:<CÓDIGO>', idem.
 * O aplicativo próprio do Ouro Truck (outro mapa) usa /api/ouro/rota/<CÓDIGO> → 'rota:room:<CÓDIGO>'.
 * O mural de fretes do Ouro (um por cidade, 'ouro:mural:<n>') também mora nesta classe: server/ouro-mural.ts.
 *
 * Dois papéis na mesma classe (como o RaftRoom):
 *  - sala (idFromName('room:<CÓDIGO>')): RELÉ para até 4 Bloops na mesma jangada. O anfitrião (quem criou)
 *    manda no mundo: jangada, restos boiando, tubarão, fantasma, hora, clima e ilhas. Cada um simula o
 *    PRÓPRIO Bloop e manda posição (10/s) e pedidos ('act': pegar resto, construir, usar peça...).
 *    O servidor não simula nada.
 *  - caixa de convites (idFromName('inbox:<id>')): RPC invite()/list().
 *
 * Protocolo (JSON, campo t). Toda mensagem repassada leva `from` (id de quem mandou, carimbado aqui):
 *   anfitrião → todos os outros (ou só `to`, se vier);  convidado → todos os outros.
 *   servidor → quem entra: {t:'welcome', host, you, peers:[{id,name,skin}]}
 *              | {t:'reject', reason}  (bad_code | bad_id | taken | no_room | full)
 *   servidor → os outros: {t:'join', id, name, skin} · {t:'leave', id}
 *   servidor → todos: {t:'host', id} quando o anfitrião sai e o mais antigo assume (o mundo continua).
 * Modo "auto" (?auto=1, grupo/party): cria se a sala não existe, senão entra.
 * Dono (?auto=1&own=1): quem CRIOU a sala caiu e voltou → reassume sem derrubar ninguém (o servidor guarda quem
 * criou; os outros recebem {t:'host'}). O 'welcome' traz `own` (id de quem criou) para quem entra no meio.
 * Sem texto livre (nomes vêm do servidor e passam por safeName; adesivos do caminhão do Ouro, por server/ouro-look.ts).
 * Limites: 4 pessoas; mensagem ≤ 16 KB (anfitrião: a jangada inteira) / 4 KB (convidado); ~50 msg/s.
 */
import { DurableObject } from 'cloudflare:workers';
import { helloOk } from './account-api';
import { hub } from './friends';
import { LookGuard } from './ouro-look';
import { Mural } from './ouro-mural';
import { CIDADES, entra, lista, sai, SERVIDORES, type Lugar } from './ouro-praca';
import { safeName } from './moderation';
import { cleanName, HttpError, json, PLAYER_ID_RE, readJson } from './util';

export const RAFT_MAX = 4;
/** lugares por jogo que usa este relé */
export const RELAY_MAX: Record<RelayNs, number> = { '': RAFT_MAX, pink: RAFT_MAX, ouro: 6, rota: 6 };
/** salas do Ouro Truck: 20 quando TODOS os aparelhos da sala têm a versão que aguenta (?gente=20); com um antigo no meio, 6 */
const OURO_MAX = 20;
/** posição de quem está longe chega menos vezes: [a partir de quantos metros, intervalo mínimo em ms]. Outra estrada: a mais lenta.
 *  Dentro de 260 m vai tudo — o jogo só conta batida até 200 m */
const LONGE: [number, number][] = [[600, 480], [260, 190]];
const OUTRA = 950;
export const RAFT_CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
const HOST_MAX = 16_000;
const GUEST_MAX = 4_000;
const PER_S = 50;
const INVITE_TTL = 3 * 60_000;
const INVITES_MAX = 10;
const SKIN_RE = /^[a-z0-9_-]{1,24}$/;

interface Att {
  id: string;
  name: string;
  skin: string;
  host: boolean;
  /** ordem de chegada (para escolher o próximo anfitrião) */
  at: number;
  /** sala do Ouro Truck: quanta gente o aparelho desta pessoa aguenta */
  ouro?: number;
}
export interface RaftInvite {
  from: string;
  name: string;
  code: string;
  at: number;
}

export class RaftRoom extends DurableObject<Env> {
  private rate = new Map<string, { n: number; at: number }>();
  /** Ouro Truck: onde cada um está [metros, frete], e quando cada um recebeu de cada um */
  private onde = new Map<string, [number, number]>();
  private foi = new Map<string, number>();
  private looks: LookGuard | null = null;
  private mur: Mural | null = null;
  private get mural(): Mural {
    return (this.mur ??= new Mural(this.ctx));
  }

  /* ============================== sala ============================== */

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'expected_websocket' }, 426);
    const u = new URL(req.url);
    if (u.searchParams.has('mural')) return this.mural.join(u);
    if (u.searchParams.has('presenca')) return entra(this.ctx, Number(u.searchParams.get('presenca')), u.searchParams.get('id') ?? '');
    const code = u.searchParams.get('code') ?? '';
    const id = u.searchParams.get('id') ?? '';
    const auto = u.searchParams.get('auto') === '1';
    let create = u.searchParams.get('create') === '1';
    const pair = new WebSocketPair();
    const ws = pair[1];
    this.ctx.acceptWebSocket(ws);
    const fail = (reason: string) => {
      ws.send(JSON.stringify({ t: 'reject', reason }));
      ws.close(1008, reason);
      return new Response(null, { status: 101, webSocket: pair[0] });
    };
    if (!RAFT_CODE_RE.test(code)) return fail('bad_code');
    if (!PLAYER_ID_RE.test(id)) return fail('bad_id');
    const skin = u.searchParams.get('skin') ?? '';
    const others = this.members().filter((m) => m.ws !== ws);
    let host = others.find((m) => m.a.host);
    if (auto) create = !host || host.a.id === id;
    const owner = host ? ((await this.ctx.storage.get<string>('own')) ?? host.a.id) : id;
    const reclaim = !!host && host.a.id !== id && u.searchParams.get('own') === '1' && owner === id;
    // dono que caiu e voltou antes de o servidor perceber: troca só a conexão dele
    const swap = !!host && host.a.id === id && u.searchParams.get('own') === '1';
    const a: Att = { id, name: safeName(cleanName(u.searchParams.get('name') ?? '')) || (u.searchParams.get('ns') === 'rota' ? 'Motorista' : 'Bloop'), skin: SKIN_RE.test(skin) ? skin : 'bloop', host: create || reclaim, at: Date.now(), ...(OURO_NS.has(u.searchParams.get('ns') ?? '') ? { ouro: gente(u) } : {}) };
    if (create && !swap) {
      if (host && host.a.id !== id) return fail('taken');
      // sala nova (ou o mesmo anfitrião reconectando): quem estava recomeça
      for (const m of others) this.close(m.ws, 'reset');
      host = undefined;
      await this.ctx.storage.put('own', id);
    } else {
      if (!host) return fail('no_room');
      for (const m of others) if (m.a.id === id) this.close(m.ws, 'replaced');
      if (this.members().filter((m) => m.ws !== ws && m.a.id !== id).length >= this.cabem(u, id)) return fail('full');
      if (reclaim) {
        host.a.host = false;
        host.ws.serializeAttachment(host.a);
      }
    }
    ws.serializeAttachment(a);
    const peers = this.members()
      .filter((m) => m.ws !== ws)
      .map((m) => ({ id: m.a.id, name: m.a.name, skin: m.a.skin }));
    ws.send(JSON.stringify({ t: 'welcome', host: a.host ? id : host!.a.id, own: owner, you: id, peers }));
    if (!create || swap) {
      for (const m of this.members()) if (m.ws !== ws) this.send(m.ws, { t: 'join', id: a.id, name: a.name, skin: a.skin });
      if (reclaim) for (const m of this.members()) if (m.ws !== ws) this.send(m.ws, { t: 'host', id });
      // quem navegou junto pode virar amigo depois (registro do servidor, não forjável)
      this.ctx.waitUntil(hub(this.env).met([host!.a.id, a.id]).catch(() => {}));
    }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** quantos cabem na sala, contando quem quer entrar */
  private cabem(u: URL, id: string): number {
    const cap = Number(u.searchParams.get('cap') ?? RAFT_MAX);
    if (!OURO_NS.has(u.searchParams.get('ns') ?? '')) return cap;
    const todos = [gente(u), ...this.members().filter((m) => m.a.id !== id).map((m) => m.a.ouro ?? cap)];
    return Math.min(OURO_MAX, ...todos);
  }
  /** Ouro Truck: passa a posição para os outros, menos vezes para quem está longe */
  private passa(ws: WebSocket, a: Att, msg: Record<string, unknown>, out: string): void {
    const now = Date.now();
    const d = (Array.isArray(msg.d) ? msg.d : []) as unknown[];
    const c = (Array.isArray(msg.a) ? msg.a : []) as unknown[];
    const s = msg.t === 'q' ? Number(d[1]) / 100 : Number(c[0]);
    const was = this.onde.get(a.id);
    // o pacote curto só leva o frete de vez em quando: esse vai sempre, para todos
    const frete = msg.t === 'q' ? (d.length > 8 ? Number(d[8]) : was?.[1] ?? -1) : Number(msg.j);
    if (Number.isFinite(s)) this.onde.set(a.id, [s, frete]);
    for (const x of this.members()) {
      if (x.ws === ws) continue;
      const eu = this.onde.get(x.a.id);
      let ms = 0;
      if (eu && Number.isFinite(s) && d.length < 9 && frete >= 0 && eu[1] >= 0) ms = eu[1] !== frete ? OUTRA : (LONGE.find(([m]) => Math.abs(eu[0] - s) > m)?.[1] ?? 0);
      const k = a.id + x.a.id;
      if (ms && now - (this.foi.get(k) ?? 0) < ms) continue;
      this.foi.set(k, now);
      this.send(x.ws, out);
    }
  }
  private members(): { ws: WebSocket; a: Att }[] {
    const out: { ws: WebSocket; a: Att }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Att | null;
      if (a) out.push({ ws, a });
    }
    return out;
  }
  private send(ws: WebSocket, data: unknown): void {
    try {
      ws.send(typeof data === 'string' ? data : JSON.stringify(data));
    } catch {
      /* fechado */
    }
  }
  private close(ws: WebSocket, reason: string): void {
    try {
      ws.serializeAttachment(null);
      ws.close(1000, reason);
    } catch {
      /* */
    }
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== 'string') return;
    const a = ws.deserializeAttachment() as Att | null;
    if (!a) return;
    if ('presenca' in a) return;
    if (Mural.owns(a)) return this.mural.message(ws, data);
    if (data.length > (a.host ? HOST_MAX : GUEST_MAX)) return;
    const now = Date.now();
    const r = this.rate.get(a.id) ?? { n: 0, at: now };
    if (now - r.at > 1000) (r.n = 0), (r.at = now);
    if (++r.n > PER_S * (a.host ? 2 : 1)) return;
    this.rate.set(a.id, r);
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(data);
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string' || msg.t.length > 12) return;
    } catch {
      return;
    }
    // demora da rede: volta só para quem perguntou
    if (msg.t === 'pg') return this.send(ws, { t: 'pg', k: Number(msg.k) || 0, from: a.id });
    // caminhão do Ouro: textos dos adesivos, da placa e do letreiro passam pelo filtro antes de chegar aos outros
    if (msg.look && typeof msg.look === 'object' && !Array.isArray(msg.look)) {
      msg.look = await (this.looks ??= new LookGuard(this.env)).clean(a.id, msg.look as Record<string, unknown>);
      if (!msg.look) return;
    }
    const to = a.host && typeof msg.to === 'string' ? msg.to : '';
    msg.from = a.id;
    const out = JSON.stringify(msg);
    if (a.ouro && (msg.t === 'q' || msg.t === 'p')) return this.passa(ws, a, msg, out);
    for (const x of this.members()) if (x.ws !== ws && (!to || x.a.id === to)) this.send(x.ws, out);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const a = ws.deserializeAttachment() as Att | null;
    if (!a) return;
    if ('presenca' in a) return sai(this.ctx, ws, a as unknown as Lugar);
    if (Mural.owns(a)) return this.mural.gone(ws);
    ws.serializeAttachment(null);
    this.rate.delete(a.id);
    this.onde.delete(a.id);
    for (const k of [...this.foi.keys()]) if (k.includes(a.id)) this.foi.delete(k);
    this.looks?.forget(a.id);
    const rest = this.members().filter((m) => m.ws !== ws);
    if (!rest.length) {
      await this.ctx.storage.deleteAll();
      return;
    }
    for (const m of rest) this.send(m.ws, { t: 'leave', id: a.id });
    if (a.host && !rest.some((m) => m.a.host)) {
      // anfitrião saiu: o mais antigo assume a partida (bots, borda, placar)
      const nh = rest.reduce((b, m) => (m.a.at < b.a.at ? m : b));
      nh.a.host = true;
      nh.ws.serializeAttachment(nh.a);
      for (const m of rest) this.send(m.ws, { t: 'host', id: nh.a.id });
    }
  }
  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  async alarm(): Promise<void> {
    await this.mural.alarm();
  }

  /* ============================== convites ============================== */

  async servidores(): Promise<{ n: number; gente: number; max: number }[]> {
    return lista(this.ctx);
  }
  async invite(inv: RaftInvite): Promise<void> {
    const now = Date.now();
    const list = ((await this.ctx.storage.get<RaftInvite[]>('inv')) ?? []).filter((i) => now - i.at < INVITE_TTL && i.from !== inv.from);
    list.push(inv);
    await this.ctx.storage.put('inv', list.slice(-INVITES_MAX));
  }
  async list(): Promise<RaftInvite[]> {
    const now = Date.now();
    return ((await this.ctx.storage.get<RaftInvite[]>('inv')) ?? []).filter((i) => now - i.at < INVITE_TTL);
  }
}

/* ============================== rotas ============================== */

/** Jogos que reaproveitam este relé (mesma classe, salas separadas por prefixo): '' = Jangada · 'pink' = Bloop Pink (Minha Loja em grupo). */
const OURO_NS = new Set(['ouro', 'rota']);
/** quanta gente o aplicativo de quem entra diz que aguenta (versão antiga não diz: 6) */
const gente = (u: URL): number => Math.max(RELAY_MAX.ouro, Math.min(OURO_MAX, Number(u.searchParams.get('gente')) || 0));
export type RelayNs = '' | 'pink' | 'ouro' | 'rota';
export const relayRoomName = (ns: RelayNs, code: string): string => (ns ? `${ns}:room:${code}` : 'room:' + code);

/** WebSocket: /api/raft/room/<CÓDIGO>?id=&name=&skin=&create=1|auto=1 (e /api/pink/room/<CÓDIGO>, ns 'pink') */
export async function raftJoin(req: Request, env: Env, code: string, ns: RelayNs = ''): Promise<Response> {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'expected_websocket', message: 'Use WebSocket' }, 426);
  if (!RAFT_CODE_RE.test(code)) return json({ error: 'bad_code' }, 400);
  const url = new URL(req.url);
  url.searchParams.set('code', code);
  url.searchParams.set('cap', String(RELAY_MAX[ns]));
  url.searchParams.set('ns', ns);
  // reassumir a sala é só para quem provou ser quem diz (conta) — server/account-api.ts
  if (url.searchParams.get('own') === '1' && !(await helloOk(env, url.searchParams.get('vp') ?? '', url.searchParams.get('id') ?? ''))) url.searchParams.delete('own');
  return env.RAFT.get(env.RAFT.idFromName(relayRoomName(ns, code))).fetch(new Request(url.toString(), req));
}

/** WebSocket: /api/ouro/mural/<cidade>?id=&name=&skin=&firm=&truck= (server/ouro-mural.ts) */
export async function muralJoin(req: Request, env: Env, town: string): Promise<Response> {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'expected_websocket', message: 'Use WebSocket' }, 426);
  const url = new URL(req.url);
  url.searchParams.set('mural', town);
  return env.RAFT.get(env.RAFT.idFromName('ouro:mural:' + town)).fetch(new Request(url.toString(), req));
}

/** servidores abertos do aplicativo próprio (server/ouro-praca.ts) */
export const ouroServidores = async (env: Env): Promise<Response> => json({ lista: await env.RAFT.get(env.RAFT.idFromName('ouro:presenca')).servidores() });
export async function pracaJoin(req: Request, env: Env, tipo: string, srv: number, town: number): Promise<Response> {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'expected_websocket', message: 'Use WebSocket' }, 426);
  const url = new URL(req.url);
  if (srv < 1 || srv > SERVIDORES || town >= CIDADES || !PLAYER_ID_RE.test(url.searchParams.get('id') ?? '')) return json({ error: 'bad_request' }, 400);
  for (const k of ['mural', 'presenca', 'br']) url.searchParams.delete(k);
  if (tipo === 'presenca') url.searchParams.set('presenca', String(srv));
  else {
    url.searchParams.set('mural', String(town));
    url.searchParams.set('br', '1');
  }
  return env.RAFT.get(env.RAFT.idFromName(tipo === 'presenca' ? 'ouro:presenca' : `ouro:praca:${srv}:${town}`)).fetch(new Request(url.toString(), req));
}

/** POST /api/raft/invite {id, to, code, name} — só entre amigos */
export async function raftInvite(req: Request, env: Env): Promise<Response> {
  const b = await readJson<{ id?: string; to?: string; code?: string; name?: string }>(req);
  const id = String(b.id ?? '');
  const to = String(b.to ?? '');
  const code = String(b.code ?? '');
  if (!PLAYER_ID_RE.test(id) || !PLAYER_ID_RE.test(to) || !RAFT_CODE_RE.test(code)) throw new HttpError(400, 'bad_request', 'Dados inválidos');
  if (!(await hub(env).areFriends(id, to))) throw new HttpError(403, 'not_friend', 'Só amigos podem chamar');
  await env.RAFT.get(env.RAFT.idFromName('inbox:' + to)).invite({ from: id, name: safeName(cleanName(b.name ?? '')) || 'Bloop', code, at: Date.now() });
  return json({ ok: true });
}

/** GET /api/raft/invites?id= */
export async function raftInvites(req: Request, env: Env): Promise<Response> {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!PLAYER_ID_RE.test(id)) throw new HttpError(400, 'bad_id', 'id inválido');
  return json({ invites: await env.RAFT.get(env.RAFT.idFromName('inbox:' + id)).list() });
}
