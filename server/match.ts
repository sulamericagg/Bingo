/**
 * PARTIDA — Durable Object `MatchRoom` (binding MATCH, SQLite, plano grátis). Uma instância por (jogo, sala):
 * a camada comum a TODOS os jogos online, ao lado do relé/presença próprio de cada um (docs/ONLINE.md).
 *
 *   GET /api/match/<jogo>/<sala>?id=   (WebSocket) → entra
 *   GET /api/match/<jogo>/<sala>?id=   (HTTP)      → { alive, on, players:[{name,skin}], saved, left } ("Voltar para a partida")
 *
 * O que ela faz (nada de regras de jogo):
 *  1. BARREIRAS ("todo mundo pronto?"): cada um avisa o carregamento; quando todos estão prontos — ou o tempo
 *     acaba — sai UM horário do servidor para todos (3‑2‑1 igual em todos os aparelhos). Quem chega depois
 *     recebe `late:true` e entra em andamento.
 *  2. PULAR A ABERTURA por maioria (mais da metade de quem está vendo).
 *  3. ESCOLHAS DO LÍDER ao vivo (modo, mapa, dificuldade, vaga...) + votos dos outros em cada opção.
 *  4. ESTADO PARA VOLTAR: cada um guarda o próprio "bolso" (≤ 24 KB); fica 10 min depois que a pessoa cai.
 *  5. Frases prontas e figurinhas dentro do jogo (só códigos — nenhum texto livre passa por aqui).
 *  6. Líder: se cai, passa sozinho para o mais antigo; se volta em 10 min, recebe a coroa de volta.
 *
 * Mensagens (JSON, campo t):
 *   cliente → {t:'hello', id,name,skin,avatar?,handle?, lead?, expect?:[ids]}   {t:'sync', c}
 *             {t:'load', k,p}  {t:'ready', k, c?:0..5, mx?:s}  {t:'out'}  {t:'skip', k}
 *             {t:'pick', p}  (líder)   {t:'pv', k, id}   {t:'save', d}   {t:'savefor', id, d} (líder)
 *             {t:'q', code}  {t:'e', code}  {t:'bye'}  {t:'hb'}
 *   servidor → {t:'welcome', you,now,leader,players,pick,pv,saved,bars}  {t:'sync', c,now}
 *              {t:'roster', players,leader}  {t:'bar', k,need,ready,p,dl,now}
 *              {t:'go', k,at,now,in,late?}  {t:'skip', k,ids,need,all}
 *              {t:'pick', p,by}  {t:'pv', v}  {t:'q'|'e', from,code}  {t:'reject', reason}
 * Limites: 8 pessoas; mensagem ≤ 26 KB; ~20 msg/s por conexão.
 */
import { DurableObject } from 'cloudflare:workers';
import { helloOk } from './account-api';
import { QUICK_CODES } from './chat';
import { filterMessage, safeName } from './moderation';
import { EMOTE_CODES } from './presence';
import { cleanName, json, PLAYER_ID_RE } from './util';

export const MATCH_MAX = 8;
export const MATCH_GAME_RE = /^[a-z0-9-]{1,24}$/;
export const MATCH_ROOM_RE = /^[A-Za-z0-9-]{4,48}$/;
const KEY_RE = /^[a-z0-9-]{1,24}$/;
const SAVE_MAX = 24_000;
const PICK_MAX = 4_000;
const PER_S = 20;
/** quanto tempo o lugar (e o bolso) de quem caiu fica guardado */
export const HOLD_MS = 10 * 60_000;
/** o líder pode piscar (troca de rede) sem perder a coroa */
const LEAD_GRACE_MS = 6_000;
/** líder que ainda nem chegou à sala */
const DEF_WAIT_S = 20;

interface Player {
  id: string;
  name: string;
  skin: string;
  handle: string;
  avatar?: unknown;
  /** desconectou em (0 = conectado) */
  off: number;
  /** ordem de chegada */
  at: number;
  /** escolheu ficar de fora / saiu de propósito */
  out: boolean;
  /** já saiu alguma vez de propósito (o app oferece "voltar" sem insistir) */
  left?: boolean;
}
interface Bar {
  k: string;
  /** quando abriu */
  t0: number;
  dl: number;
  ready: string[];
  p: Record<string, number>;
  /** contagem pedida (s) */
  c: number;
  /** horário do "já" (0 = ainda esperando) */
  go: number;
  in: string[];
  skips: string[];
  all: boolean;
}
interface State {
  leader: string;
  /** quem era o líder quando caiu (recebe de volta se retornar) */
  was: string;
  /** líder provisório: ninguém disse ainda "eu trouxe o grupo" */
  prov?: boolean;
  players: Player[];
  /** quem o líder levou (ainda pode nem ter conectado) */
  expect: string[];
  bars: Bar[];
  pick: unknown;
  pv: Record<string, Record<string, string>>;
}
interface Att {
  id: string;
}
const fresh = (): State => ({ leader: '', was: '', players: [], expect: [], bars: [], pick: null, pv: {} });

/** as opções do menu do líder são texto do jogo, mas chegam de um celular: passam pelo mesmo filtro dos nomes */
function cleanPick(p: unknown): { g: { k: string }[]; go: string } | null {
  if (!p || typeof p !== 'object') return null;
  const txt = (v: unknown, n: number): string => {
    const s = String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, n);
    const f = filterMessage(s);
    return f.ok && !f.filtered ? f.text : s.replace(/[^0-9%+★☆/ ·-]/g, '').trim();
  };
  const o = p as { g?: unknown; go?: unknown };
  const g = (Array.isArray(o.g) ? o.g : []).slice(0, 8).map((x: Record<string, unknown>) => ({
    k: String(x?.k ?? '').slice(0, 24),
    l: txt(x?.l, 40),
    sel: String(x?.sel ?? '').slice(0, 40),
    o: (Array.isArray(x?.o) ? (x.o as Record<string, unknown>[]) : []).slice(0, 40).map((q) => ({
      id: String(q?.id ?? '').slice(0, 40),
      l: txt(q?.l, 28),
      s: txt(q?.s, 32),
      ...(q?.i ? { i: String(q.i).replace(/[<>]/g, '').slice(0, 4) } : {}),
      ...(typeof q?.c === 'string' && /^#[0-9a-f]{3,8}$/i.test(q.c) ? { c: q.c } : {}),
      ...(q?.lock ? { lock: true } : {}),
    })),
  }));
  return { g, go: txt(o.go, 60) };
}

export class MatchRoom extends DurableObject<Env> {
  private st: State | null = null;
  private rate = new Map<string, { n: number; at: number }>();

  private async load(): Promise<State> {
    if (!this.st) {
      const s = (await this.ctx.storage.get<State>('st')) ?? fresh();
      // dois chegando juntos com a sala dormindo: os dois ficam com o MESMO estado
      this.st ??= s;
    }
    return this.st;
  }
  private async save(): Promise<void> {
    if (this.st) await this.ctx.storage.put('st', this.st);
    await this.schedule();
  }

  /* ---------------- entrada ---------------- */

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      const pair = new WebSocketPair();
      // quem a guarda provou que é (server/account-api.ts); vai na etiqueta para sobreviver à hibernação
      this.ctx.acceptWebSocket(pair[1], ['vp:' + (new URL(req.url).searchParams.get('vp') ?? '')]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    // espiada para "Voltar para a partida" (só quem já esteve aqui recebe resposta útil)
    const id = new URL(req.url).searchParams.get('id') ?? '';
    const s = await this.load();
    const mine = s.players.find((p) => p.id === id);
    if (!mine) return json({ alive: false, on: 0, players: [], saved: false, left: false });
    const on = this.online();
    const others = s.players.filter((p) => p.id !== id && on.has(p.id) && !p.out);
    return json({
      alive: others.length > 0 || (mine.off > 0 && Date.now() - mine.off < HOLD_MS),
      on: others.length,
      players: others.map((p) => ({ name: p.handle ? '@' + p.handle : p.name, skin: p.skin })),
      saved: (await this.ctx.storage.get('sv:' + id)) !== undefined,
      left: !!mine.left,
      leader: s.leader === id || s.was === id,
    });
  }

  private sockets(): { ws: WebSocket; a: Att }[] {
    const out: { ws: WebSocket; a: Att }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() as Att | null;
      if (a) out.push({ ws, a });
    }
    return out;
  }
  private online(): Set<string> {
    return new Set(this.sockets().map((x) => x.a.id));
  }
  private send(ws: WebSocket, m: unknown): void {
    try {
      ws.send(JSON.stringify(m));
    } catch {
      /* fechado */
    }
  }
  private broadcast(m: unknown, except?: WebSocket): void {
    const d = JSON.stringify(m);
    for (const { ws } of this.sockets()) {
      if (ws === except) continue;
      try {
        ws.send(d);
      } catch {
        /* fechado */
      }
    }
  }
  private pubPlayers(s: State): unknown[] {
    const on = this.online();
    return s.players
      .filter((p) => !p.out || on.has(p.id))
      .map((p) => ({ id: p.id, name: p.name, skin: p.skin, handle: p.handle, ...(p.avatar ? { avatar: p.avatar } : {}), on: on.has(p.id), out: p.out }));
  }
  private roster(): void {
    const s = this.st;
    if (s) this.broadcast({ t: 'roster', players: this.pubPlayers(s), leader: s.leader });
  }

  /* ---------------- barreiras ---------------- */

  /** quem a barreira espera: quem o líder levou + quem está aqui, menos quem ficou de fora ou caiu */
  private need(s: State): string[] {
    const on = this.online();
    const known = new Map(s.players.map((p) => [p.id, p]));
    const out: string[] = [];
    for (const id of new Set([...s.expect, ...s.players.map((p) => p.id)])) {
      const p = known.get(id);
      if (p ? p.out || !on.has(id) : false) continue;
      out.push(id);
    }
    return out;
  }
  private barMsg(s: State, b: Bar): unknown {
    return { t: 'bar', k: b.k, need: this.need(s), ready: b.ready, p: b.p, dl: b.dl, now: Date.now() };
  }
  private bar(s: State, k: string, mx: number): Bar {
    let b = s.bars.find((x) => x.k === k);
    if (!b) {
      b = { k, t0: Date.now(), dl: Date.now() + mx * 1000, ready: [], p: {}, c: 0, go: 0, in: [], skips: [], all: false };
      s.bars = [...s.bars, b].slice(-4);
    }
    return b;
  }
  /** todos prontos (ou tempo esgotado): marca o horário do "já" para todos */
  private tryGo(s: State, b: Bar): boolean {
    if (b.go || !b.ready.length) return false;
    const need = this.need(s);
    const now = Date.now();
    if (!need.every((id) => b.ready.includes(id)) && now < b.dl) return false;
    const on = this.online();
    b.in = b.ready.filter((id) => on.has(id));
    // folga de rede: todo mundo recebe o horário antes de a contagem começar a aparecer
    b.go = now + b.c * 1000 + 500;
    for (const { ws, a } of this.sockets()) if (b.in.includes(a.id)) this.send(ws, { t: 'go', k: b.k, at: b.go, now, in: b.in });
    return true;
  }
  private checkBars(s: State): boolean {
    let any = false;
    for (const b of s.bars) {
      if (b.go) {
        if (!b.all && b.skips.length) any = this.trySkip(b) || any;
      } else if (this.tryGo(s, b)) any = true;
      else if (b.ready.length || Object.keys(b.p).length) this.broadcast(this.barMsg(s, b));
    }
    return any;
  }
  private skipNeed(b: Bar): number {
    const on = this.online();
    return Math.floor(b.in.filter((id) => on.has(id)).length / 2) + 1;
  }
  private trySkip(b: Bar): boolean {
    const on = this.online();
    const votes = b.skips.filter((id) => on.has(id));
    const need = this.skipNeed(b);
    b.all = votes.length >= need;
    this.broadcast({ t: 'skip', k: b.k, ids: votes, need, all: b.all });
    return b.all;
  }

  /* ---------------- liderança ---------------- */

  private passLead(s: State): boolean {
    const on = this.online();
    if (on.has(s.leader)) return false;
    const next = s.players.filter((p) => on.has(p.id) && !p.out).sort((a, b) => a.at - b.at)[0];
    if (!next) return false;
    if (!s.was) s.was = s.leader;
    s.leader = next.id;
    s.pv = {};
    return true;
  }

  /* ---------------- mensagens ---------------- */

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== 'string' || data.length > SAVE_MAX + 2000) return;
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(data);
      if (!m || typeof m !== 'object') return;
    } catch {
      return;
    }
    if (m.t === 'sync') return this.send(ws, { t: 'sync', c: Number(m.c) || 0, now: Date.now() });
    const a = ws.deserializeAttachment() as Att | null;
    if (!a) return m.t === 'hello' ? this.hello(ws, m) : undefined;
    const now = Date.now();
    const r = this.rate.get(a.id) ?? { n: 0, at: now };
    if (now - r.at > 1000) (r.n = 0), (r.at = now);
    this.rate.set(a.id, r);
    if (++r.n > PER_S) return;
    if (m.t === 'hb') return;
    const s = await this.load();
    const me = s.players.find((p) => p.id === a.id);
    if (!me) return;
    const lead = s.leader === me.id;
    switch (m.t) {
      case 'load':
      case 'ready': {
        const k = String(m.k ?? '');
        if (!KEY_RE.test(k)) return;
        const isNew = !s.bars.some((x) => x.k === k);
        const b = this.bar(s, k, Math.max(5, Math.min(45, Number(m.mx) || DEF_WAIT_S)));
        me.out = false;
        // o prazo é o maior pedido: quem chega depois pode saber que a montagem é pesada
        if (!isNew && !b.go && m.mx) b.dl = Math.max(b.dl, b.t0 + Math.max(5, Math.min(45, Number(m.mx) || DEF_WAIT_S)) * 1000);
        if (m.t === 'load') {
          if (b.go) return;
          b.p[me.id] = Math.round(Math.max(0, Math.min(1, Number(m.p) || 0)) * 100) / 100;
          this.broadcast(this.barMsg(s, b));
          return isNew ? this.save() : undefined;
        }
        if (b.go) {
          // já saiu: se a contagem ainda corre, entra junto; senão, entra em andamento
          const late = now >= b.go;
          if (!late && !b.in.includes(me.id)) {
            b.in.push(me.id);
            // quem já estava contando fica sabendo que ele também vem (aparece na abertura e conta nos votos)
            for (const x of this.sockets()) if (x.a.id !== me.id && b.in.includes(x.a.id)) this.send(x.ws, { t: 'go', k, at: b.go, now, in: b.in });
          }
          this.send(ws, { t: 'go', k, at: b.go, now, in: b.in, ...(late ? { late: true } : {}) });
          return this.save();
        }
        b.c = Math.max(b.c, Math.max(0, Math.min(5, Number(m.c) || 0)));
        b.p[me.id] = 1;
        if (!b.ready.includes(me.id)) b.ready.push(me.id);
        if (!this.tryGo(s, b)) this.broadcast(this.barMsg(s, b));
        return this.save();
      }
      case 'skip': {
        const b = s.bars.find((x) => x.k === String(m.k ?? ''));
        if (!b || !b.go || b.all || !b.in.includes(me.id)) return;
        if (!b.skips.includes(me.id)) b.skips.push(me.id);
        this.trySkip(b);
        return this.save();
      }
      case 'pick': {
        if (!lead) return;
        if (JSON.stringify(m.p ?? null).length > PICK_MAX) return;
        const p = cleanPick(m.p);
        s.pick = p;
        // votos em opções que não existem mais somem
        const groups = new Set(Array.isArray((p as { g?: unknown })?.g) ? (p as { g: { k: string }[] }).g.map((g) => String(g?.k)) : []);
        for (const k of Object.keys(s.pv)) if (!groups.has(k)) delete s.pv[k];
        this.broadcast({ t: 'pick', p, by: me.id }, ws);
        this.broadcast({ t: 'pv', v: s.pv });
        return this.save();
      }
      case 'pv': {
        const k = String(m.k ?? '').slice(0, 24);
        const id = String(m.id ?? '').slice(0, 40);
        if (!k || !s.pick) return;
        const g = (s.pv[k] ??= {});
        if (!id || g[me.id] === id) delete g[me.id];
        else g[me.id] = id;
        if (!Object.keys(g).length) delete s.pv[k];
        this.broadcast({ t: 'pv', v: s.pv });
        return this.save();
      }
      case 'save':
      case 'savefor': {
        const id = m.t === 'save' ? me.id : String(m.id ?? '');
        if (m.t === 'savefor' && (!lead || !s.players.some((p) => p.id === id))) return;
        if (m.d === null || m.d === undefined) return void (await this.ctx.storage.delete('sv:' + id));
        if (JSON.stringify(m.d).length > SAVE_MAX) return;
        await this.ctx.storage.put('sv:' + id, { d: m.d, at: now });
        return;
      }
      case 'q':
      case 'e': {
        const code = String(m.code ?? '');
        const okCode = m.t === 'q' ? (QUICK_CODES as readonly string[]).includes(code) : EMOTE_CODES.includes(code);
        if (okCode && r.n <= 6) this.broadcast({ t: m.t, from: me.id, code });
        return;
      }
      case 'out':
        me.out = true;
        this.roster();
        this.checkBars(s);
        return this.save();
      case 'bye':
        me.left = true;
        me.out = true;
        ws.close(1000, 'bye');
        return;
    }
  }

  private async hello(ws: WebSocket, m: Record<string, unknown>): Promise<void> {
    const id = String(m.id ?? '');
    if (!PLAYER_ID_RE.test(id) || !(await helloOk(this.env, this.ctx.getTags(ws)[0]?.slice(3), id))) return ws.close(1008, 'bad_id');
    const s = await this.load();
    const now = Date.now();
    let p = s.players.find((x) => x.id === id);
    const back = !!p;
    if (!p && s.players.filter((x) => !x.out).length >= MATCH_MAX) {
      this.send(ws, { t: 'reject', reason: 'full' });
      return ws.close(1000, 'full');
    }
    let avatar: unknown;
    try {
      if (m.avatar && JSON.stringify(m.avatar).length <= 1200) avatar = m.avatar;
    } catch {
      /* avatar inválido */
    }
    const info = {
      id,
      name: safeName(cleanName(m.name) || 'Bloop'),
      skin: String(m.skin ?? 'bloop').slice(0, 24),
      handle: /^[a-z0-9_.]{3,16}$/.test(String(m.handle ?? '')) ? String(m.handle) : '',
      ...(avatar ? { avatar } : {}),
      off: 0,
      out: false,
      left: false,
    };
    // mesma pessoa em outra aba/conexão: a nova vale
    for (const o of this.sockets())
      if (o.a.id === id) {
        o.ws.serializeAttachment(null);
        o.ws.close(1000, 'replaced');
      }
    if (p) Object.assign(p, info);
    else s.players.push((p = { ...info, at: now }));
    ws.serializeAttachment({ id } satisfies Att);
    if (m.lead === true && !back && (!s.leader || s.prov || s.players.length === 1 || !this.online().has(s.leader))) {
      s.leader = id;
      s.was = '';
      s.prov = false;
    } else if (s.was === id) {
      // o líder voltou: a coroa volta com ele
      s.leader = id;
      s.was = '';
      s.pv = {};
    } else if (!s.leader) {
      // um membro conectou antes do líder do grupo: guarda o lugar até ele chegar
      s.leader = id;
      s.prov = true;
    }
    if (m.lead === true && s.leader === id && Array.isArray(m.expect)) s.expect = m.expect.map(String).filter((x) => PLAYER_ID_RE.test(x)).slice(0, MATCH_MAX);
    const sv = await this.ctx.storage.get<{ d: unknown; at: number }>('sv:' + id);
    this.send(ws, {
      t: 'welcome',
      you: id,
      now,
      leader: s.leader,
      players: this.pubPlayers(s),
      pick: s.pick,
      pv: s.pv,
      saved: back && sv && now - sv.at < HOLD_MS * 3 ? sv : null,
      back,
      bars: s.bars.map((b) => ({ k: b.k, go: b.go })),
    });
    this.roster();
    this.checkBars(s);
    await this.save();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const a = ws.deserializeAttachment() as Att | null;
    ws.serializeAttachment(null);
    if (!a) return;
    this.rate.delete(a.id);
    const s = await this.load();
    if (this.online().has(a.id)) return; // já voltou por outra conexão
    const p = s.players.find((x) => x.id === a.id);
    if (!p) return;
    p.off = Date.now();
    // saiu de propósito e era o líder: passa agora (sem a folga de quem só piscou)
    if (p.out && s.leader === p.id) this.passLead(s);
    this.roster();
    this.checkBars(s);
    await this.save();
  }
  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  /* ---------------- relógio ---------------- */

  /** um alarme só: o próximo prazo (barreira, coroa do líder ou fim do tempo guardado) */
  private async schedule(): Promise<void> {
    const s = this.st;
    if (!s) return;
    const on = this.online();
    const t: number[] = [];
    for (const b of s.bars) if (!b.go && b.ready.length) t.push(b.dl);
    for (const p of s.players) if (p.off && !on.has(p.id)) t.push(p.id === s.leader && on.size ? p.off + LEAD_GRACE_MS : p.off + HOLD_MS);
    if (!on.size && !s.players.length) t.push(Date.now() + HOLD_MS);
    if (t.length) await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, Math.min(...t)));
  }

  async alarm(): Promise<void> {
    const s = await this.load();
    const now = Date.now();
    const on = this.online();
    const lead = s.players.find((p) => p.id === s.leader);
    let changed = false;
    if (on.size && !on.has(s.leader) && (!lead || !lead.off || now - lead.off >= LEAD_GRACE_MS - 100)) changed = this.passLead(s);
    // quem ficou fora tempo demais perde o lugar e o bolso
    for (const p of [...s.players])
      if (!on.has(p.id) && p.off && now - p.off >= HOLD_MS) {
        s.players = s.players.filter((x) => x !== p);
        if (s.was === p.id) s.was = '';
        await this.ctx.storage.delete('sv:' + p.id);
        changed = true;
      }
    if (!s.players.length && !on.size) {
      await this.ctx.storage.deleteAll();
      this.st = null;
      return;
    }
    if (changed) this.roster();
    this.checkBars(s);
    await this.save();
  }
}

/** /api/match/<jogo>/<sala> — WebSocket (entra) ou GET simples (a partida ainda existe?) */
export async function matchJoin(req: Request, env: Env, game: string, room: string): Promise<Response> {
  if (!MATCH_GAME_RE.test(game) || !MATCH_ROOM_RE.test(room)) return json({ error: 'bad_match' }, 400);
  return env.MATCH.get(env.MATCH.idFromName(`${game}:${room}`)).fetch(req);
}
