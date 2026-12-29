/**
 * UgcHub — Durable Object (SQLite, instância única 'hub'): índice da LOJA DE CRIAÇÕES (Bloop Studio)
 * e da fila de MODERAÇÃO (criações + filmes da TV Bloop). docs/LOJA-TV.md.
 *
 *   items      uma linha por criação/filme (autor, contadores, e uma cópia da versão que está NO AR;
 *              sem versão no ar, da última enviada) — o conteúdo grande fica no KV: `ugc:c:…` / `ugc:f:<id>`
 *   versions   V1, V2... de cada criação: o que foi enviado não muda nunca (gatilho no banco), só o resultado
 *              da revisão. Filmes não têm versões.
 *   reviews    respostas da revisão que o autor recebe no sino; atts = fotos e vídeos delas (KV `ugc:a:<id>`)
 *   likes      1 por jogador por item (a 1ª curtida de cada pessoa é a única que rende moedas)
 *   favs       favoritos
 *   uses       "Usar no meu mapa" (1× por pessoa) e "Jogar" (1× por pessoa por dia)
 *   reports    denúncias (1 por pessoa por item); `UGC.reportHide` pessoas → item some até a revisão
 *   pubs       publicações por autor/dia (limite diário que não volta ao apagar)
 *   earn       moedas do criador: acumulado a enviar + total enviado ao Correio
 *   earn_day   tetos diários (por criação e por autor: id = '*')
 *   scores     placar dos Jogos da Comunidade
 *   ubans      autores banidos da Loja/TV
 *
 * `items.status` diz o que o PÚBLICO vê: 'approved' = há versão no ar, mesmo com outra esperando em `pend`.
 * Quem pode abrir o quê é decidido só em `resolve()` e `isPub()`.
 *
 * Contagens e tetos ficam aqui (atômicos, sem gastar escritas do KV). Métodos síncronos = sem corrida.
 */
import { DurableObject } from 'cloudflare:workers';
import { TEAM_ITEMS, UGC, UGC_CODE_RE, type TeamCount, type UgcFile, type UgcReviewNote, type UgcStatus, type UgcType, type UgcVersionInfo, type UgcVersionStatus, type UgcVis } from '../shared/ugc';
import { brDay } from './admin-hub';
import { freeCode, setupUgc } from './ugc-schema';
import { randomId, randomString } from './util';

export interface ItemMeta {
  parts?: number;
  hash?: string;
  worldKind?: string;
  /** Jogo da Comunidade */
  game?: { title: string; desc: string; tags: string[]; maxPlayers: number };
  /** idade que saiu das respostas do autor e do conteúdo (o ADM confirma) e estilo visual */
  age?: number;
  look?: string;
  /** filme: duração (s) e modo */
  dur?: number;
  mode?: string;
  clips?: number;
  bytes?: number;
  /** filme: resultado da moderação por IA (server/voice-mod.ts) */
  ai?: { v: 'ok' | 'review' | 'reject'; src: string; llm: string };
}

export interface PublishIn {
  id: string;
  type: UgcType;
  pid: string;
  aid: string;
  aname: string;
  title: string;
  descr: string;
  category: string;
  kind: string;
  tags: string[];
  meta: ItemMeta;
  thumbs: string[];
  flags: string[];
  dailyLimit: number;
  /** recusa automática (IA): entra já recusado, com o motivo, e não gasta o limite diário */
  autoReject?: { reason: string; reviewer: string };
  /** criação: chave do KV onde o conteúdo JÁ está gravado, e a impressão digital do envio */
  kv?: string;
  sum?: string;
  /** só muda quando vem preenchido */
  vis?: UgcVis;
}

/** Quem está pedindo. `proven` = mostrou o passe da conta (saber o id não basta para ver o que não é público). */
export interface Viewer {
  pid: string;
  proven: boolean;
  mod?: boolean;
  /** até que idade indicada pode ver; sem dizer = só o que é para todos */
  age?: number;
}

type Row = {
  id: string;
  type: UgcType;
  author: string;
  aid: string;
  aname: string;
  title: string;
  descr: string;
  category: string;
  kind: string;
  tags: string;
  meta: string;
  thumbs: string;
  status: UgcStatus;
  reason: string;
  flags: string;
  created: number;
  updated: number;
  reviewed: number | null;
  reviewer: string;
  likes: number;
  uses: number;
  plays: number;
  favs: number;
  reports: number;
  code: string;
  vis: UgcVis;
  live: number;
  lastv: number;
  pend: number;
  age: number;
};
type VRow = Pick<Row, 'id' | 'title' | 'descr' | 'category' | 'kind' | 'tags' | 'meta' | 'thumbs' | 'flags' | 'created' | 'reason' | 'reviewed' | 'reviewer'> & { v: number; kv: string; sum: string; status: UgcVersionStatus; age: number };
/** o mesmo UgcFile, como linha do banco (o SQL do Worker não aceita interface) */
type FileRow = Pick<UgcFile, keyof UgcFile>;
type Att = UgcFile & { rid: string; item: string; v: number; by: string; t: number };

/** Como o app vê um item (formato de StoreListing em src/studio/store-api.ts). */
export interface ListingOut {
  id: string;
  type: UgcType;
  kind: string;
  name: string;
  author: { id: string; name: string };
  category: string;
  thumb?: string;
  hash: string;
  parts: number;
  likes: number;
  uses: number;
  plays: number;
  created: number;
  worldKind?: string;
  favorites: number;
  game?: { title: string; desc: string; tags: string[]; maxPlayers: number; thumbs: string[] };
  liked?: boolean;
  fav?: boolean;
  own?: boolean;
  review?: UgcStatus;
  reviewReason?: string;
  dur?: number;
  /** criação: código para abrir */
  code?: string;
  /** só para o autor: última versão enviada, a que está no ar (0 = nenhuma) e se é particular */
  v?: number;
  live?: number;
  vis?: UgcVis;
  /** idade indicada (0 = todos) e estilo visual */
  age: number;
  look?: string;
}

export interface BrowseIn {
  /** plays = mais jogados: só entra quem já foi jogado */
  sort: 'trending' | 'new' | 'top' | 'plays';
  section?: 'games' | 'creations';
  tag?: string;
  category?: string;
  kind?: string;
  text?: string;
  favorites?: boolean;
  /** idade máxima de quem olha */
  age: number;
  limit: number;
  offset: number;
}

export type Grant = { pid: string; coins: number } | null;

const DAY = 86_400_000;
const COLS = 'id, type, author, aid, aname, title, descr, category, kind, tags, meta, thumbs, status, reason, flags, created, updated, reviewed, reviewer, likes, uses, plays, favs, reports, code, vis, live, lastv, pend, age';
const VCOLS = 'id, v, kv, sum, title, descr, category, kind, tags, meta, thumbs, flags, created, status, reason, reviewed, reviewer, age';

/** Idade que vale: a confirmada pelo ADM ou, antes disso, a que saiu das respostas do autor. */
const ageFor = (r: { age: number; meta: string }): number => (r.age >= 0 ? r.age : ((JSON.parse(r.meta) as ItemMeta).age ?? 0));
const isTeam = (id: string) => (TEAM_ITEMS as readonly string[]).includes(id);
/** Aberta para todo mundo: tem versão aprovada no ar e o autor não a deixou particular. */
const isPub = (r: { status: string; vis: string }): boolean => r.status === 'approved' && r.vis !== 'private';
/** URL relativa da miniatura (o app prefixa a base da API). O `v` troca quando a versão no ar troca (cache de 1 dia). */
export const thumbUrl = (r: { id: string; updated: number; live: number; reviewed: number | null }, n = 0) => `/api/ugc/thumb?id=${encodeURIComponent(r.id)}&n=${n}&v=${r.live}-${(r.reviewed ?? r.updated).toString(36)}`;
/** Chaves do KV com o conteúdo de um filme (criações: uma por versão, em `versions.kv`). */
const filmKeys = (id: string) => ['ugc:f:' + id, 'ugc:fm:' + id];
export const attKey = (aid: string) => 'ugc:a:' + aid;

export class UgcHub extends DurableObject<Env> {
  private rl = new Map<string, { n: number; t: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.transactionSync(() => setupUgc(ctx.storage.sql, () => randomString(8)));
  }

  /* ---------------- util ---------------- */

  /** true = pode; false = passou de `max` na janela. Em memória (zera se o DO dormir). */
  rate(key: string, max: number, windowMs: number): boolean {
    const now = Date.now();
    const r = this.rl.get(key);
    if (!r || now - r.t > windowMs) {
      this.rl.set(key, { n: 1, t: now });
      if (this.rl.size > 20000) for (const [k, v] of this.rl) if (now - v.t > 3600_000) this.rl.delete(k);
      return true;
    }
    r.n++;
    return r.n <= max;
  }

  private row(id: string): Row | undefined {
    return this.ctx.storage.sql.exec<Row>(`SELECT ${COLS} FROM items WHERE id = ?`, id).toArray()[0];
  }

  private ver(id: string, v: number): VRow | undefined {
    return this.ctx.storage.sql.exec<VRow>(`SELECT ${VCOLS} FROM versions WHERE id = ? AND v = ?`, id, v).toArray()[0];
  }

  /** A criação como era na versão `x` (contadores e autor são da criação). */
  private at(r: Row, x: VRow): Row {
    const { v: _v, kv: _kv, sum: _sum, status, created: _c, ...rest } = x;
    return { ...r, ...rest, status: r.status === 'hidden' && x.v === r.live ? 'hidden' : status === 'replaced' ? 'pending' : status };
  }

  /** Para o autor: a última versão enviada (é dela que ele quer saber). */
  private newest(r: Row): Row {
    const x = r.lastv ? this.ver(r.id, r.lastv) : undefined;
    if (!x) return r;
    return r.status === 'hidden' && !r.pend ? { ...this.at(r, x), status: 'hidden', reason: r.reason } : this.at(r, x);
  }

  /** Refaz a linha pública a partir das versões. `hidden` = tirada do ar por denúncia ou pelo ADM. */
  private sync(id: string, live: number, hidden: boolean, reason = ''): void {
    hidden &&= live > 0;
    const sql = this.ctx.storage.sql;
    const last = sql.exec<{ v: number }>('SELECT MAX(v) AS v FROM versions WHERE id = ?', id).one().v;
    const pend = sql.exec<{ v: number | null }>(`SELECT MAX(v) AS v FROM versions WHERE id = ? AND status = 'pending'`, id).one().v ?? 0;
    const x = this.ver(id, live || last)!;
    const status: UgcStatus = live ? (hidden ? 'hidden' : 'approved') : x.status === 'pending' ? 'pending' : 'rejected';
    sql.exec(
      `UPDATE items SET title = ?, descr = ?, category = ?, kind = ?, tags = ?, meta = ?, thumbs = ?, flags = ?, status = ?, reason = ?, reviewed = ?, reviewer = ?, live = ?, lastv = ?, pend = ?, age = ?, updated = ? WHERE id = ?`,
      x.title, x.descr, x.category, x.kind, x.tags, x.meta, x.thumbs, x.flags, status, hidden ? reason : x.reason, x.reviewed, x.reviewer, live, last, pend, ageFor(x), Date.now(), id,
    );
  }

  private out(r: Row, pid = '', allThumbs = false, inlineThumb = false): ListingOut {
    const meta = JSON.parse(r.meta) as ItemMeta;
    const thumbs = JSON.parse(r.thumbs) as string[];
    const own = !!pid && r.author === pid;
    const thumb = thumbs.length ? (inlineThumb ? thumbs[0] : thumbUrl(r)) : undefined;
    const tUrls = allThumbs ? thumbs.map((t, i) => (inlineThumb ? t : thumbUrl(r, i))) : thumb ? [thumb] : [];
    const o: ListingOut = {
      id: r.id,
      type: r.type,
      kind: r.kind,
      name: r.title,
      author: { id: r.aid, name: r.aname },
      category: r.category,
      thumb,
      hash: meta.hash ?? '',
      parts: meta.parts ?? 0,
      likes: r.likes,
      uses: r.uses,
      plays: r.plays,
      created: r.created,
      favorites: r.favs,
      age: ageFor(r),
    };
    if (meta.look) o.look = meta.look;
    if (meta.worldKind) o.worldKind = meta.worldKind;
    if (meta.game) o.game = { ...meta.game, thumbs: tUrls };
    if (meta.dur) o.dur = meta.dur;
    if (r.code) o.code = r.code;
    if (own && r.lastv) (o.v = r.lastv), (o.live = r.status === 'hidden' ? 0 : r.live), (o.vis = r.vis);
    if (own) {
      o.own = true;
      o.review = r.status;
      if (r.reason) o.reviewReason = r.reason;
    }
    return o;
  }

  isBanned(pid: string): boolean {
    return this.ctx.storage.sql.exec('SELECT 1 FROM ubans WHERE pid = ?', pid).toArray().length > 0;
  }

  /* ---------------- publicar ---------------- */

  /**
   * Antes de gravar o conteúdo no KV: este envio vai ser aceito? `same` = é o MESMO envio que já está
   * esperando revisão (resposta perdida, toque duplo): não vira outra versão.
   */
  canPublish(p: Pick<PublishIn, 'id' | 'type' | 'pid' | 'dailyLimit' | 'sum'>): { ok: true; same?: ListingOut } | { ok: false; error: 'banned' | 'taken' | 'daily-limit' } {
    if (this.isBanned(p.pid)) return { ok: false, error: 'banned' };
    const cur = this.row(p.id);
    if (cur && (cur.author !== p.pid || cur.type !== p.type)) return { ok: false, error: 'taken' };
    if (!cur) return this.pubsToday(p.pid, p.type) >= p.dailyLimit ? { ok: false, error: 'daily-limit' } : { ok: true };
    if (p.type !== 'criacao') return { ok: true };
    const last = this.ver(p.id, cur.lastv);
    if (p.sum && last?.sum === p.sum && last.status === 'pending') return { ok: true, same: this.out(this.newest(cur), p.pid, true, true) };
    return this.pubsToday(p.pid, 'versao') >= UGC.maxVersionsPerDay ? { ok: false, error: 'daily-limit' } : { ok: true };
  }

  private pubsToday(pid: string, type: UgcType | 'versao'): number {
    return this.ctx.storage.sql.exec<{ n: number }>('SELECT n FROM pubs WHERE pid = ? AND day = ? AND type = ?', pid, brDay(Date.now()), type).toArray()[0]?.n ?? 0;
  }
  private countPub(pid: string, type: UgcType | 'versao'): void {
    this.ctx.storage.sql.exec('INSERT INTO pubs (pid, day, type, n) VALUES (?, ?, ?, 1) ON CONFLICT(pid, day, type) DO UPDATE SET n = n + 1', pid, brDay(Date.now()), type);
  }

  /** Criação: cada envio é uma versão nova na fila; a que está no ar continua lá. */
  private addVersion(p: PublishIn, cur: Row | undefined): void {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const v = (cur?.lastv ?? 0) + 1;
    const cols = [p.title, p.descr, p.category, p.kind, JSON.stringify(p.tags), JSON.stringify(p.meta), JSON.stringify(p.thumbs), JSON.stringify(p.flags)] as const;
    this.ctx.storage.transactionSync(() => {
      sql.exec(`UPDATE versions SET status = 'replaced' WHERE id = ? AND status = 'pending'`, p.id);
      sql.exec(`INSERT INTO versions (id, v, kv, sum, title, descr, category, kind, tags, meta, thumbs, flags, created, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`, p.id, v, p.kv!, p.sum ?? '', ...cols, now);
      if (!cur) {
        sql.exec(
          `INSERT INTO items (id, type, author, aid, aname, title, descr, category, kind, tags, meta, thumbs, flags, status, created, updated, code, vis, live, lastv, pend) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 0, 1, 1)`,
          p.id, p.type, p.pid, p.aid, p.aname, ...cols, now, now, freeCode(sql, () => randomString(8)), p.vis ?? 'public',
        );
      } else {
        sql.exec('UPDATE items SET aid = ?, aname = ?, vis = ? WHERE id = ?', p.aid, p.aname, p.vis ?? cur.vis, p.id);
        this.sync(p.id, cur.live, cur.status === 'hidden', cur.reason);
      }
      this.countPub(p.pid, cur ? 'versao' : p.type);
    });
  }

  publish(p: PublishIn): { ok: true; item: ListingOut; isNew: boolean; same?: boolean } | { ok: false; error: 'banned' | 'taken' | 'daily-limit' } {
    const sql = this.ctx.storage.sql;
    const can = this.canPublish(p);
    if (!can.ok) return can;
    // dois envios iguais ao mesmo tempo (toque duplo): só o primeiro vira versão
    if (can.same) return { ok: true, item: can.same, isNew: false, same: true };
    const now = Date.now();
    const cur = this.row(p.id);
    if (p.type === 'criacao') {
      this.addVersion(p, cur);
      return { ok: true, item: this.out(this.newest(this.row(p.id)!), p.pid, true, true), isNew: !cur };
    }
    const ar = p.autoReject;
    const status: UgcStatus = ar ? 'rejected' : 'pending';
    this.ctx.storage.transactionSync(() => {
      if (cur) {
        sql.exec(
          `UPDATE items SET aid = ?, aname = ?, title = ?, descr = ?, category = ?, kind = ?, tags = ?, meta = ?, thumbs = ?, status = ?, reason = ?, flags = ?, updated = ?, reviewed = ?, reviewer = ? WHERE id = ?`,
          p.aid, p.aname, p.title, p.descr, p.category, p.kind, JSON.stringify(p.tags), JSON.stringify(p.meta), JSON.stringify(p.thumbs), status, ar?.reason ?? '', JSON.stringify(p.flags), now, ar ? now : null, ar?.reviewer ?? '', p.id,
        );
      } else {
        sql.exec(
          `INSERT INTO items (id, type, author, aid, aname, title, descr, category, kind, tags, meta, thumbs, status, reason, flags, created, updated, reviewed, reviewer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          p.id, p.type, p.pid, p.aid, p.aname, p.title, p.descr, p.category, p.kind, JSON.stringify(p.tags), JSON.stringify(p.meta), JSON.stringify(p.thumbs), status, ar?.reason ?? '', JSON.stringify(p.flags), now, now, ar ? now : null, ar?.reviewer ?? '',
        );
        // recusa automática não gasta o limite diário (a criança corrige e reenvia)
        if (!ar) this.countPub(p.pid, p.type);
      }
    });
    return { ok: true, item: this.out(this.row(p.id)!, p.pid, true, true), isNew: !cur };
  }

  publishedToday(pid: string, type: UgcType): number {
    return this.pubsToday(pid, type);
  }

  /* ---------------- vitrine ---------------- */

  browse(q: BrowseIn, pid: string): { items: ListingOut[]; next?: string } {
    const sql = this.ctx.storage.sql;
    const w = [`i.type = 'criacao'`, `i.status = 'approved'`, `i.vis != 'private'`, 'i.age <= ?'];
    const a: unknown[] = [q.age];
    if (q.sort === 'plays') w.push('i.plays > 0');
    if (q.category) w.push('i.category = ?'), a.push(q.category);
    if (q.kind) w.push('i.kind = ?'), a.push(q.kind);
    if (q.text) w.push('(i.title LIKE ? OR i.aname LIKE ?)'), a.push('%' + q.text + '%', '%' + q.text + '%');
    if (q.tag) w.push('i.tags LIKE ?'), a.push('%"' + q.tag.replace(/[%_"]/g, '') + '"%');
    if (q.section === 'games') w.push(`i.meta LIKE '%"game":%'`);
    else if (q.section === 'creations') w.push(`i.meta NOT LIKE '%"game":%'`);
    const join = q.favorites ? 'JOIN favs f ON f.id = i.id AND f.pid = ?' : '';
    if (q.favorites) a.unshift(pid);
    // candidatos (os 800 mais novos que batem o filtro); a ordem "Em alta" é calculada aqui
    let rows = sql.exec<Row>(`SELECT ${COLS.split(', ').map((c) => 'i.' + c).join(', ')} FROM items i ${join} WHERE ${w.join(' AND ')} ORDER BY ${q.sort === 'plays' ? 'i.plays DESC, i.likes DESC, ' : ''}i.created DESC LIMIT 800`, ...a).toArray();
    const now = Date.now();
    // Em alta: (curtidas + usos×2 + partidas + 1) / (1 + idade em semanas)^0.9 — o novo sobe rápido, o velho cai devagar
    const hot = (r: Row) => (r.likes + r.uses * 2 + r.plays + 1) / Math.pow(1 + (now - r.created) / DAY / 7, 0.9);
    if (q.sort === 'top') rows.sort((x, y) => y.likes - x.likes || y.created - x.created);
    else if (q.sort === 'trending') rows.sort((x, y) => hot(y) - hot(x));
    const total = rows.length;
    rows = rows.slice(q.offset, q.offset + q.limit);
    const ids = rows.map((r) => r.id);
    const liked = new Set<string>();
    const faved = new Set<string>();
    if (pid && ids.length) {
      const qs = ids.map(() => '?').join(',');
      sql.exec<{ id: string }>(`SELECT id FROM likes WHERE pid = ? AND onn = 1 AND id IN (${qs})`, pid, ...ids).toArray().forEach((r) => liked.add(r.id));
      sql.exec<{ id: string }>(`SELECT id FROM favs WHERE pid = ? AND id IN (${qs})`, pid, ...ids).toArray().forEach((r) => faved.add(r.id));
    }
    const items = rows.map((r) => ({ ...this.out(r, pid), liked: liked.has(r.id), fav: faved.has(r.id) }));
    return { items, next: q.offset + q.limit < total ? String(q.offset + q.limit) : undefined };
  }

  /**
   * ÚNICA porta para o conteúdo de uma criação, por id ou por código (`K7QM2PXA`, `K7QM2PXA-V2`).
   *   todo mundo        só a versão que está no ar
   *   autor (com passe) qualquer versão sua; sem pedir uma, a do ar ou a última
   *   ADM/moderador     qualquer versão de qualquer um; sem pedir uma, a que espera revisão
   * null = não existe OU não pode: quem chama responde a mesma coisa nos dois casos.
   */
  resolve(q: { id?: string; code?: string; v?: number }, who: Viewer): { listing: ListingOut & { status: UgcStatus }; kv: string; v: number; live: number } | null {
    let r: Row | undefined;
    let v = q.v ?? 0;
    if (q.code !== undefined) {
      const m = UGC_CODE_RE.exec(q.code);
      if (!m) return null;
      r = this.ctx.storage.sql.exec<Row>(`SELECT ${COLS} FROM items WHERE code = ?`, m[1]).toArray()[0];
      if (m[2]) v = Number(m[2]);
    } else r = this.row(q.id ?? '');
    if (!r || r.type !== 'criacao') return null;
    const all = !!who.mod || (who.proven && r.author === who.pid);
    v ||= who.mod ? r.pend || r.live || r.lastv : r.live || r.lastv;
    if (!all && !(isPub(r) && v === r.live && r.age <= (who.age ?? 0))) return null;
    const x = this.ver(r.id, v);
    if (!x) return null;
    const pid = who.pid;
    const liked = !!pid && this.ctx.storage.sql.exec('SELECT 1 FROM likes WHERE id = ? AND pid = ? AND onn = 1', r.id, pid).toArray().length > 0;
    const fav = !!pid && this.ctx.storage.sql.exec('SELECT 1 FROM favs WHERE id = ? AND pid = ?', r.id, pid).toArray().length > 0;
    const shown = this.at(r, x);
    // fora do ar a miniatura não tem endereço público: vai junto
    return { listing: { ...this.out(shown, pid, true, v !== r.live || !isPub(r)), liked, fav, status: shown.status }, kv: x.kv, v, live: r.live };
  }

  /** Miniatura n (data URL) da versão no ar. Filme: o autor também vê o seu antes da aprovação. */
  thumb(id: string, n: number, who: Viewer): string | null {
    const r = this.row(id);
    if (!r || !(isPub(r) || (r.author === who.pid && (r.type === 'filme' || who.proven)))) return null;
    return (JSON.parse(r.thumbs) as string[])[n] ?? null;
  }

  /** Todas as versões, da mais nova para a mais antiga (só o autor com passe). */
  versions(id: string, who: Viewer): { code: string; vis: UgcVis; live: number; items: UgcVersionInfo[] } | null {
    const r = this.row(id);
    if (!r || r.type !== 'criacao' || !who.proven || r.author !== who.pid) return null;
    return { code: r.code, vis: r.vis, live: r.status === 'hidden' ? 0 : r.live, items: this.verList(r).map(({ reviewer: _r, reviewed: _d, flags: _f, ...x }) => x) };
  }

  private verList(r: Row): (UgcVersionInfo & { reviewer: string; reviewed: number | null; flags: string[] })[] {
    return this.ctx.storage.sql
      .exec<VRow>(`SELECT ${VCOLS} FROM versions WHERE id = ? ORDER BY v DESC LIMIT 60`, r.id)
      .toArray()
      .map((x) => ({ v: x.v, status: x.status, reason: x.reason, title: x.title, created: x.created, live: x.v === r.live && r.status !== 'hidden', thumb: (JSON.parse(x.thumbs) as string[])[0], reviewer: x.reviewer, reviewed: x.reviewed, flags: JSON.parse(x.flags) as string[] }));
  }

  /** Particular ou pública. Não passa na frente da revisão: pública só aparece com versão aprovada. */
  setVis(id: string, pid: string, vis: UgcVis): boolean {
    return this.ctx.storage.sql.exec(`UPDATE items SET vis = ? WHERE id = ? AND author = ? AND type = 'criacao'`, vis, id, pid).rowsWritten > 0;
  }

  /** Estado para quem não é o autor: 'approved' só com versão no ar e pública (particular conta como escondida). */
  access(id: string): { type: UgcType; status: UgcStatus; author: string; aname: string; title: string; meta: ItemMeta; updated: number } | null {
    const r = this.ctx.storage.sql.exec<{ type: UgcType; status: UgcStatus; author: string; aname: string; title: string; meta: string; updated: number; vis: string }>('SELECT type, status, author, aname, title, meta, updated, vis FROM items WHERE id = ?', id).toArray()[0];
    if (!r) return null;
    const { vis, ...o } = r;
    return { ...o, status: vis === 'private' && r.status === 'approved' ? 'hidden' : r.status, meta: JSON.parse(r.meta) as ItemMeta };
  }

  /* ---------------- interações ---------------- */

  /** Moedas para o autor, com os tetos do dia. Devolve um presente a entregar quando o acumulado chega a payoutMin. */
  private credit(author: string, id: string, coins: number): Grant {
    const sql = this.ctx.storage.sql;
    const R = UGC.reward;
    const day = brDay(Date.now());
    const got = (k: string) => sql.exec<{ coins: number }>('SELECT coins FROM earn_day WHERE pid = ? AND day = ? AND id = ?', author, day, k).toArray()[0]?.coins ?? 0;
    const give = Math.max(0, Math.min(coins, R.dailyCapPerCreation - got(id), R.dailyCapPerAuthor - got('*')));
    if (!give) return null;
    for (const k of [id, '*']) sql.exec('INSERT INTO earn_day (pid, day, id, coins) VALUES (?, ?, ?, ?) ON CONFLICT(pid, day, id) DO UPDATE SET coins = coins + excluded.coins', author, day, k, give);
    sql.exec('INSERT INTO earn (pid, pending, total) VALUES (?, ?, 0) ON CONFLICT(pid) DO UPDATE SET pending = pending + excluded.pending', author, give);
    if (Math.random() < 0.01) sql.exec('DELETE FROM earn_day WHERE day < ?', brDay(Date.now() - 7 * DAY));
    const pending = sql.exec<{ pending: number }>('SELECT pending FROM earn WHERE pid = ?', author).one().pending;
    if (pending < R.payoutMin) return null;
    sql.exec('UPDATE earn SET pending = 0, total = total + ? WHERE pid = ?', pending, author);
    return { pid: author, coins: pending };
  }

  /** Entrega ao Correio falhou: devolve ao acumulado. */
  refund(pid: string, coins: number): void {
    this.ctx.storage.sql.exec('UPDATE earn SET pending = pending + ?, total = MAX(0, total - ?) WHERE pid = ?', coins, coins, pid);
  }

  /** Curtir/descurtir. Autocurtida é ignorada. Só a PRIMEIRA curtida de cada pessoa rende moedas (trusted). */
  like(id: string, pid: string, on: boolean, trusted: boolean): { likes: number; liked: boolean; grant: Grant } | null {
    const sql = this.ctx.storage.sql;
    if (isTeam(id)) return { likes: this.teamMark('likes', id, pid, on), liked: on, grant: null };
    const r = this.row(id);
    if (!r || !isPub(r)) return null;
    if (r.author === pid) return { likes: r.likes, liked: false, grant: null };
    const cur = sql.exec<{ onn: number }>('SELECT onn FROM likes WHERE id = ? AND pid = ?', id, pid).toArray()[0];
    let grant: Grant = null;
    if (!cur) {
      if (!on) return { likes: r.likes, liked: false, grant: null };
      sql.exec('INSERT INTO likes (id, pid, onn, t) VALUES (?, ?, 1, ?)', id, pid, Date.now());
      sql.exec('UPDATE items SET likes = likes + 1 WHERE id = ?', id);
      if (trusted) grant = this.credit(r.author, id, UGC.reward.perLike);
    } else if (!!cur.onn !== on) {
      sql.exec('UPDATE likes SET onn = ? WHERE id = ? AND pid = ?', on ? 1 : 0, id, pid);
      sql.exec(`UPDATE items SET likes = MAX(0, likes ${on ? '+' : '-'} 1) WHERE id = ?`, id);
    }
    return { likes: this.row(id)!.likes, liked: on, grant };
  }

  /** Item da equipe: soma ou tira 1 na contagem (mesmas regras: uma vez por pessoa). */
  private teamAdd(id: string, col: 'likes' | 'uses' | 'plays' | 'favs', n: number): number {
    return this.ctx.storage.sql.exec<{ n: number }>(`INSERT INTO team (id, ${col}) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET ${col} = MAX(0, ${col} + ?) RETURNING ${col} AS n`, id, Math.max(0, n), n).one().n;
  }
  private teamMark(col: 'likes' | 'favs', id: string, pid: string, on: boolean): number {
    const sql = this.ctx.storage.sql;
    const had = sql.exec(`SELECT 1 FROM ${col} WHERE id = ? AND pid = ?${col === 'likes' ? ' AND onn = 1' : ''}`, id, pid).toArray().length > 0;
    if (on && !had) sql.exec(col === 'likes' ? 'INSERT INTO likes (id, pid, onn, t) VALUES (?, ?, 1, ?) ON CONFLICT(id, pid) DO UPDATE SET onn = 1' : 'INSERT INTO favs (id, pid, t) VALUES (?, ?, ?)', id, pid, Date.now());
    if (!on && had) sql.exec(`DELETE FROM ${col} WHERE id = ? AND pid = ?`, id, pid);
    return this.teamAdd(id, col, on === had ? 0 : on ? 1 : -1);
  }
  /** Contagens reais dos itens da equipe; quem não tem linha nunca foi jogado nem curtido. */
  team(pid: string): Record<string, TeamCount> {
    const sql = this.ctx.storage.sql;
    const out: Record<string, TeamCount> = {};
    for (const { id, ...n } of sql.exec<{ id: string; likes: number; uses: number; plays: number; favs: number }>('SELECT id, likes, uses, plays, favs FROM team').toArray()) out[id] = n;
    if (!pid) return out;
    for (const id of Object.keys(out)) {
      if (sql.exec('SELECT 1 FROM likes WHERE id = ? AND pid = ? AND onn = 1', id, pid).toArray().length) out[id].liked = true;
      if (sql.exec('SELECT 1 FROM favs WHERE id = ? AND pid = ?', id, pid).toArray().length) out[id].fav = true;
    }
    return out;
  }

  favorite(id: string, pid: string, on: boolean): number {
    const sql = this.ctx.storage.sql;
    if (isTeam(id)) return this.teamMark('favs', id, pid, on);
    const r = this.row(id);
    if (!r || !isPub(r)) return 0;
    const had = sql.exec('SELECT 1 FROM favs WHERE id = ? AND pid = ?', id, pid).toArray().length > 0;
    if (on && !had) sql.exec('INSERT INTO favs (id, pid, t) VALUES (?, ?, ?)', id, pid, Date.now()), sql.exec('UPDATE items SET favs = favs + 1 WHERE id = ?', id);
    if (!on && had) sql.exec('DELETE FROM favs WHERE id = ? AND pid = ?', id, pid), sql.exec('UPDATE items SET favs = MAX(0, favs - 1) WHERE id = ?', id);
    return this.row(id)!.favs;
  }

  /** "Usar no meu mapa" (1× por pessoa) / "Jogar" (1× por pessoa por dia). */
  recordUse(id: string, pid: string, kind: 'place' | 'play', trusted: boolean): { counted: boolean; authorCoins: number; grant: Grant } {
    const sql = this.ctx.storage.sql;
    const r = this.row(id);
    const none = { counted: false, authorCoins: 0, grant: null };
    if (isTeam(id)) {
      if (!sql.exec('INSERT OR IGNORE INTO uses (id, pid, kind, day, t) VALUES (?, ?, ?, ?, ?)', id, pid, kind, kind === 'play' ? brDay(Date.now()) : '-', Date.now()).rowsWritten) return none;
      this.teamAdd(id, kind === 'play' ? 'plays' : 'uses', 1);
      return { ...none, counted: true };
    }
    if (!r || !isPub(r) || r.author === pid) return none;
    const day = kind === 'play' ? brDay(Date.now()) : '-';
    if (!sql.exec('INSERT OR IGNORE INTO uses (id, pid, kind, day, t) VALUES (?, ?, ?, ?, ?)', id, pid, kind, day, Date.now()).rowsWritten) return none;
    sql.exec(`UPDATE items SET ${kind === 'place' ? 'uses = uses + 1' : 'plays = plays + 1'} WHERE id = ?`, id);
    if (!trusted) return { counted: true, authorCoins: 0, grant: null };
    const coins = kind === 'place' ? UGC.reward.perUse : UGC.reward.perPlay;
    const before = this.earnings(r.author);
    const grant = this.credit(r.author, id, coins);
    const after = this.earnings(r.author);
    return { counted: true, authorCoins: after.pending + after.total - before.pending - before.total, grant };
  }

  /** Denúncia (1 por pessoa). Passou do limite: aprovado → 'hidden' (some das listas e volta para a fila). */
  report(id: string, pid: string, reason: string, note: string): { hidden: boolean; type: UgcType } | null {
    const sql = this.ctx.storage.sql;
    const r = this.row(id);
    if (!r) return null;
    if (r.author === pid) return { hidden: false, type: r.type };
    if (!sql.exec('INSERT OR IGNORE INTO reports (id, pid, reason, note, t) VALUES (?, ?, ?, ?, ?)', id, pid, reason, note, Date.now()).rowsWritten) return { hidden: false, type: r.type };
    sql.exec('UPDATE items SET reports = reports + 1 WHERE id = ?', id);
    if (r.status === 'approved' && r.reports + 1 >= UGC.reportHide) {
      sql.exec(`UPDATE items SET status = 'hidden', reason = 'denúncias' WHERE id = ?`, id);
      return { hidden: true, type: r.type };
    }
    return { hidden: false, type: r.type };
  }

  /**
   * Publicações do autor. Sem o passe da conta (só o id, que não é segredo) sai apenas o que TODO MUNDO já vê
   * na loja: nada de item na fila, recusado ou particular, nem motivo, foto ou número de versão deles.
   */
  mine(who: Viewer, type: UgcType): ListingOut[] {
    const rows = this.ctx.storage.sql.exec<Row>(`SELECT ${COLS} FROM items WHERE author = ? AND type = ? ORDER BY created DESC LIMIT 200`, who.pid, type).toArray();
    return who.proven ? rows.map((r) => this.out(this.newest(r), who.pid, false, true)) : rows.filter(isPub).map((r) => this.out(r));
  }

  /** Apaga o item com versões, respostas e anexos. Devolve as chaves do KV para o Worker apagar. */
  private drop(id: string, type: UgcType): string[] {
    const sql = this.ctx.storage.sql;
    const keys = type === 'filme' ? filmKeys(id) : sql.exec<{ kv: string }>('SELECT kv FROM versions WHERE id = ?', id).toArray().map((x) => x.kv);
    for (const a of sql.exec<{ aid: string }>('SELECT aid FROM atts WHERE id = ?', id).toArray()) keys.push(attKey(a.aid));
    for (const t of ['items', 'versions', 'reviews', 'atts']) sql.exec(`DELETE FROM ${t} WHERE id = ?`, id);
    return keys;
  }

  unpublish(id: string, pid: string): { type: UgcType; keys: string[] } | null {
    const r = this.row(id);
    if (!r || r.author !== pid) return null;
    return { type: r.type, keys: this.ctx.storage.transactionSync(() => this.drop(id, r.type)) };
  }

  /** Conta apagada: tira as criações, curtidas, denúncias e recordes. Devolve o que apagar no KV/TV. */
  forget(pid: string): { id: string; type: UgcType; keys: string[] }[] {
    const sql = this.ctx.storage.sql;
    const items = sql.exec<{ id: string; type: UgcType }>('SELECT id, type FROM items WHERE author = ?', pid).toArray();
    return this.ctx.storage.transactionSync(() => {
      const out = items.map((x) => ({ ...x, keys: this.drop(x.id, x.type) }));
      for (const t of ['likes', 'favs', 'uses', 'reports', 'pubs', 'earn', 'earn_day', 'scores']) sql.exec(`DELETE FROM ${t} WHERE pid = ?`, pid);
      return out;
    });
  }

  earnings(pid: string): { pending: number; total: number } {
    return this.ctx.storage.sql.exec<{ pending: number; total: number }>('SELECT pending, total FROM earn WHERE pid = ?', pid).toArray()[0] ?? { pending: 0, total: 0 };
  }

  submitScore(id: string, pid: string, name: string, score: number, time: number): { rank: number } | null {
    const sql = this.ctx.storage.sql;
    const r = this.row(id);
    if (!r || !isPub(r)) return null;
    const prev = sql.exec<{ score: number; time: number }>('SELECT score, time FROM scores WHERE id = ? AND pid = ?', id, pid).toArray()[0];
    if (!prev || score > prev.score || (score === prev.score && time < prev.time)) {
      sql.exec('INSERT INTO scores (id, pid, name, score, time, t) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id, pid) DO UPDATE SET name = excluded.name, score = excluded.score, time = excluded.time, t = excluded.t', id, pid, name, score, time, Date.now());
    }
    const me = sql.exec<{ score: number; time: number }>('SELECT score, time FROM scores WHERE id = ? AND pid = ?', id, pid).one();
    const better = sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM scores WHERE id = ? AND (score > ? OR (score = ? AND time < ?))', id, me.score, me.score, me.time).one().c;
    return { rank: better + 1 };
  }

  leaderboard(id: string, pid: string): { name: string; score: number; timeSec: number; me?: boolean }[] {
    const r = this.row(id);
    if (!r || !isPub(r)) return [];
    return this.ctx.storage.sql
      .exec<{ pid: string; name: string; score: number; time: number }>('SELECT pid, name, score, time FROM scores WHERE id = ? ORDER BY score DESC, time ASC LIMIT 20', id)
      .toArray()
      .map((r) => ({ name: r.name, score: r.score, timeSec: r.time, ...(r.pid === pid ? { me: true } : {}) }));
  }

  /* ---------------- moderação ---------------- */

  counts(): Record<string, Record<string, number>> {
    const out: Record<string, Record<string, number>> = { criacao: {}, filme: {} };
    for (const r of this.ctx.storage.sql.exec<{ type: string; status: string; c: number }>(`SELECT type, CASE WHEN pend > 0 AND status != 'hidden' THEN 'pending' ELSE status END AS status, COUNT(*) AS c FROM items GROUP BY 1, 2 UNION ALL SELECT type, 'approved', COUNT(*) FROM items WHERE pend > 0 AND status = 'approved' GROUP BY 1`).toArray()) {
      const o = (out[r.type] ??= {});
      o[r.status] = (o[r.status] ?? 0) + r.c;
    }
    return out;
  }

  /** Fila: itens com miniaturas inline (data URL), filtros automáticos e denúncias. */
  queue(status: string, type: string, limit: number, before: number): unknown[] {
    const w: string[] = [];
    const a: unknown[] = [];
    if (status === 'review') w.push(`(status IN ('pending', 'hidden') OR pend > 0)`);
    else if (status === 'pending') w.push(`(status = 'pending' OR pend > 0)`);
    else if (status && status !== 'all') w.push('status = ?'), a.push(status);
    if (type) w.push('type = ?'), a.push(type);
    if (before) w.push('updated < ?'), a.push(before);
    const rows = this.ctx.storage.sql.exec<Row>(`SELECT ${COLS} FROM items ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY updated ${status === 'review' || status === 'pending' ? 'ASC' : 'DESC'} LIMIT ?`, ...a, Math.min(100, limit)).toArray();
    return rows.map((r) => this.modRow(r));
  }

  /** Linha da Moderação. Criação: mostra a versão pedida; sem pedir, a que espera, a do ar ou a última. */
  private modRow(base: Row, want = 0) {
    const v = want || base.pend || base.live || base.lastv;
    const x = v ? this.ver(base.id, v) : undefined;
    const r = x ? this.at(base, x) : base;
    return {
      code: r.code,
      vis: r.vis,
      v,
      live: base.live,
      pend: base.pend,
      lastv: base.lastv,
      /** estado do item para o público (o `status` abaixo é o da versão mostrada) */
      itemStatus: base.status,
      id: r.id,
      type: r.type,
      title: r.title,
      descr: r.descr,
      category: r.category,
      kind: r.kind,
      tags: JSON.parse(r.tags) as string[],
      meta: JSON.parse(r.meta) as ItemMeta,
      thumbs: JSON.parse(r.thumbs) as string[],
      status: r.status,
      reason: base.status === 'hidden' && v === base.live ? base.reason : r.reason,
      flags: JSON.parse(r.flags) as string[],
      author: r.author,
      aid: r.aid,
      aname: r.aname,
      created: r.created,
      updated: r.updated,
      reviewed: r.reviewed,
      reviewer: r.reviewer,
      likes: r.likes,
      uses: r.uses,
      plays: r.plays,
      reports: r.reports,
      authorBanned: this.isBanned(r.author),
      age: ageFor(r),
    };
  }

  modItem(id: string, v = 0) {
    const r = this.row(id);
    if (!r || (v && !this.ver(id, v))) return null;
    const sql = this.ctx.storage.sql;
    const reportList = sql.exec<{ reason: string; note: string; t: number }>('SELECT reason, note, t FROM reports WHERE id = ? ORDER BY t DESC LIMIT 50', id).toArray();
    const history = sql
      .exec<{ rid: string; v: number; status: UgcStatus; reason: string; live: number; by: string; t: number; seen: number | null }>('SELECT rid, v, status, reason, live, by, t, seen FROM reviews WHERE id = ? ORDER BY t DESC LIMIT 60', id)
      .toArray()
      .map((h) => ({ ...h, files: this.files(h.rid) }));
    const m = this.modRow(r, v);
    return { ...m, kv: m.v ? this.ver(id, m.v)!.kv : filmKeys(id)[0], reportList, versions: this.verList(r), history };
  }

  /** Existe essa versão (criação) ou esse filme (v = 0)? */
  modHas(id: string, v: number): boolean {
    const r = this.row(id);
    return !!r && (r.type === 'filme' ? v === 0 : !!this.ver(id, v));
  }

  /**
   * Decisão da revisão. Criação: `v` é OBRIGATÓRIO (quem revisa aprova o que viu, não o que chegou depois).
   *   approved  a versão vai (ou volta) para o ar; as outras ficam guardadas
   *   rejected  se ela estava no ar, sai; com `back`, uma versão já aprovada assume na mesma hora
   *   hidden    tira do ar a versão no ar, sem recusá-la     pending  devolve para a fila
   * O autor recebe a resposta no sino (menos `pending`), com os anexos.
   */
  review(q: { id: string; v?: number; status: UgcStatus; reason: string; reviewer: string; attach?: string[]; back?: number; age?: number }):
    | { ok: true; type: UgcType; prev: UgcStatus; author: string; live: number; rid: string }
    | { ok: false; error: 'not_found' | 'need_v' | 'not_live' | 'bad_back' | 'bad_attach' } {
    const sql = this.ctx.storage.sql;
    const r = this.row(q.id);
    if (!r) return { ok: false, error: 'not_found' };
    const isC = r.type === 'criacao';
    const v = isC ? (q.v ?? 0) : 0;
    if (isC && !v) return { ok: false, error: 'need_v' };
    const x = isC ? this.ver(r.id, v) : undefined;
    if (isC && !x) return { ok: false, error: 'not_found' };
    if (isC && q.status === 'hidden' && v !== r.live) return { ok: false, error: 'not_live' };
    const back = isC && q.status === 'rejected' ? (q.back ?? 0) : 0;
    if (q.back && (!back || back === v || this.ver(r.id, back)?.status !== 'approved')) return { ok: false, error: 'bad_back' };
    const files = [...new Set(q.attach ?? [])];
    const okFile = (a: string) => sql.exec(`SELECT 1 FROM atts WHERE aid = ? AND id = ? AND v = ? AND rid = ''`, a, r.id, v).toArray().length > 0;
    if (files.length > UGC.review.maxFiles || (files.length && q.status === 'pending') || !files.every(okFile)) return { ok: false, error: 'bad_attach' };
    const now = Date.now();
    const rid = q.status === 'pending' ? '' : randomId(16);
    return this.ctx.storage.transactionSync(() => {
      let live = 0;
      if (isC) {
        live = q.status === 'approved' ? v : back || (r.live === v && q.status !== 'hidden' ? 0 : r.live);
        // "tirar do ar" não muda a versão: ela segue aprovada e pode voltar
        if (q.status !== 'hidden') sql.exec('UPDATE versions SET status = ?, reason = ?, reviewed = ?, reviewer = ? WHERE id = ? AND v = ?', q.status, q.status === 'approved' ? '' : q.reason, now, q.reviewer, r.id, v);
        // aprovar confirma a idade: a que o ADM escolheu ou a que saiu das respostas
        if (q.status === 'approved') sql.exec('UPDATE versions SET age = ? WHERE id = ? AND v = ?', q.age ?? ageFor(x!), r.id, v);
        const hidden = q.status === 'hidden' || (r.status === 'hidden' && q.status !== 'approved' && !back);
        this.sync(r.id, live, hidden, q.status === 'hidden' ? q.reason : r.reason);
        if (hidden) live = 0;
      } else sql.exec('UPDATE items SET status = ?, reason = ?, reviewed = ?, reviewer = ? WHERE id = ?', q.status, q.reason, now, q.reviewer, r.id);
      // voltou ao ar depois de denúncias: a contagem recomeça
      if (r.status === 'hidden' && (q.status === 'approved' || back)) {
        sql.exec('UPDATE items SET reports = 0 WHERE id = ?', r.id);
        sql.exec('DELETE FROM reports WHERE id = ?', r.id);
      }
      if (rid) {
        sql.exec('INSERT INTO reviews (rid, id, v, pid, status, reason, live, by, t) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', rid, r.id, v, r.author, q.status, q.reason, live, q.reviewer, now);
        for (const a of files) sql.exec('UPDATE atts SET rid = ? WHERE aid = ?', rid, a);
      }
      return { ok: true as const, type: r.type, prev: r.status, author: r.author, live, rid };
    });
  }

  /* ---------------- anexos e respostas ---------------- */

  private files(rid: string): UgcFile[] {
    return this.ctx.storage.sql.exec<FileRow>('SELECT aid AS id, kind, mime, bytes, w, h FROM atts WHERE rid = ? ORDER BY t', rid).toArray();
  }

  /** Registra um anexo já gravado no KV. Devolve também as chaves de anexos vencidos para apagar. */
  addFile(a: Omit<Att, 'rid' | 't'>): { ok: boolean; drop: string[] } {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const R = UGC.review;
    const old = sql
      .exec<{ aid: string }>(
        `SELECT a.aid AS aid FROM atts a LEFT JOIN reviews r ON r.rid = a.rid WHERE a.t < ? OR (a.rid = '' AND a.t < ?) OR (r.seen IS NOT NULL AND r.seen < ?) LIMIT 40`,
        now - R.keepDays * DAY, now - R.keepDraftDays * DAY, now - R.keepSeenDays * DAY,
      )
      .toArray();
    for (const o of old) sql.exec('DELETE FROM atts WHERE aid = ?', o.aid);
    const drop = old.map((o) => attKey(o.aid));
    if (!this.modHas(a.item, a.v)) return { ok: false, drop };
    sql.exec('INSERT INTO atts (aid, id, v, kind, mime, bytes, w, h, by, t) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', a.id, a.item, a.v, a.kind, a.mime, a.bytes, a.w, a.h, a.by, now);
    return { ok: true, drop };
  }

  /** Pode abrir este arquivo? O autor só vê o que já foi ENVIADO para ele. */
  fileInfo(aid: string, who: Viewer): UgcFile | null {
    const f = this.ctx.storage.sql
      .exec<FileRow & { pid: string | null }>('SELECT a.aid AS id, a.kind AS kind, a.mime AS mime, a.bytes AS bytes, a.w AS w, a.h AS h, r.pid AS pid FROM atts a LEFT JOIN reviews r ON r.rid = a.rid WHERE a.aid = ?', aid)
      .toArray()[0];
    if (!f || !(who.mod || (who.proven && f.pid === who.pid))) return null;
    const { pid: _p, ...o } = f;
    return o;
  }

  /** Respostas da revisão para o sino do autor (sem o nome de quem revisou). */
  inbox(pid: string): UgcReviewNote[] {
    return this.ctx.storage.sql
      .exec<{ rid: string; item: string; type: UgcType; code: string; name: string; v: number; status: UgcStatus; reason: string; live: number; t: number; seen: number | null }>(
        `SELECT r.rid AS rid, r.id AS item, i.type AS type, i.code AS code, COALESCE(x.title, i.title) AS name, r.v AS v, r.status AS status, r.reason AS reason, r.live AS live, r.t AS t, r.seen AS seen
         FROM reviews r JOIN items i ON i.id = r.id LEFT JOIN versions x ON x.id = r.id AND x.v = r.v WHERE r.pid = ? ORDER BY r.t DESC LIMIT 30`, pid)
      .toArray()
      .map((n) => ({ ...n, seen: n.seen !== null, files: this.files(n.rid) }));
  }

  /** O autor tocou OK. */
  ackReview(pid: string, rid: string): boolean {
    return this.ctx.storage.sql.exec('UPDATE reviews SET seen = COALESCE(seen, ?) WHERE rid = ? AND pid = ?', Date.now(), rid, pid).rowsWritten > 0;
  }

  /** Bane o autor da Loja/TV: tudo dele sai do ar (recusado) e ele não publica mais. */
  banAuthor(pid: string, reason: string, by: string): { id: string; type: UgcType }[] {
    const sql = this.ctx.storage.sql;
    sql.exec('INSERT INTO ubans (pid, reason, t, by) VALUES (?, ?, ?, ?) ON CONFLICT(pid) DO UPDATE SET reason = excluded.reason, t = excluded.t, by = excluded.by', pid, reason, Date.now(), by);
    const items = sql.exec<{ id: string; type: UgcType }>(`SELECT id, type FROM items WHERE author = ? AND (status != 'rejected' OR pend > 0)`, pid).toArray();
    const why = 'autor banido: ' + reason;
    this.ctx.storage.transactionSync(() => {
      sql.exec(`UPDATE versions SET status = 'rejected', reason = ?, reviewed = ?, reviewer = ? WHERE status != 'rejected' AND id IN (SELECT id FROM items WHERE author = ?)`, why, Date.now(), by, pid);
      sql.exec(`UPDATE items SET status = 'rejected', reason = ?, reviewed = ?, reviewer = ?, live = 0, pend = 0 WHERE author = ? AND (status != 'rejected' OR pend > 0)`, why, Date.now(), by, pid);
    });
    return items;
  }

  unbanAuthor(pid: string): boolean {
    return this.ctx.storage.sql.exec('DELETE FROM ubans WHERE pid = ?', pid).rowsWritten > 0;
  }

  bans(): { pid: string; reason: string; t: number; by: string; aname: string }[] {
    return this.ctx.storage.sql
      .exec<{ pid: string; reason: string; t: number; by: string; aname: string | null }>('SELECT b.pid AS pid, b.reason AS reason, b.t AS t, b.by AS by, (SELECT aname FROM items WHERE author = b.pid LIMIT 1) AS aname FROM ubans b ORDER BY b.t DESC LIMIT 200')
      .toArray()
      .map((r) => ({ ...r, aname: r.aname ?? '?' }));
  }
}

export const ugcHub = (env: Env): DurableObjectStub<UgcHub> => env.UGC.get(env.UGC.idFromName('hub'));
