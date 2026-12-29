/**
 * AdminHub — Durable Object (SQLite, instância única 'hub') com tudo que precisa de
 * contagem ATÔMICA ou de consulta (sem gastar as 1.000 escritas/dia do KV grátis):
 *
 *   codes        definição dos códigos + usos (autoritativo; o KV `code:` antigo é importado sob demanda)
 *   code_uses    usos por jogador (limite "usos por jogador")
 *   gift_claims  quem pegou cada presente (resgate idempotente, sem corrida entre 2 aparelhos)
 *   gift_seen    quem já recebeu o presente na caixa (status "entregue")
 *   purchases    compras reportadas pelo app (NÃO verificadas no Google Play)
 *   audit        registro de ações do painel
 *   pgifts       presentes PESSOAIS no Correio (moedas de criador da Loja / TV Bloop) — docs/LOJA-TV.md
 *   mods         contas de MODERADOR do painel (nome + hash PBKDF2; papel "moderador")
 *
 * O DO processa uma chamada por vez: check + gravação dentro do mesmo método síncrono = atômico.
 * Limites de taxa ficam em memória (zeram se o DO dormir — aceitável para frear abuso).
 */
import { DurableObject } from 'cloudflare:workers';
import type { RewardPack } from '../shared/reward';
import { CLUB, productById } from '../src/config';
import { seasonWindow } from '../shared/season-calendar';

export interface CodeDef {
  code: string; // como exibido (ex.: BLP-7KQ2-M9XA)
  key: string; // normalizado (ex.: BLP7KQ2M9XA)
  reward: RewardPack;
  maxUses: number; // 0 = ilimitado (∞)
  perPlayer: number; // 0 = ilimitado; padrão 1
  startsAt: number | null;
  expiresAt: number | null;
  /** só vale durante esta temporada do passe (índice) */
  season: number | null;
  /** só estes jogadores (ids) podem usar; vazio = todos */
  allow: string[];
  /** @nomes digitados no painel (exibição) */
  allowHandles: string[];
  active: boolean;
  notes: string;
  createdAt: number;
  batch?: string;
  challengeId?: string;
  summary?: string;
}

export interface CodeRec extends CodeDef {
  uses: number;
  players: number;
  recent: { p: string; n: string; t: number }[];
}

export type RedeemOutcome =
  | { ok: true; reward: RewardPack; key: string }
  | { ok: false; error: 'invalid' | 'expired' | 'used' | 'limit' | 'rate' | 'missing' };

export interface PurchaseIn {
  tok: string; // hash do token da loja
  pid: string;
  name: string;
  product: string;
  kind: 'inapp' | 'subs';
  source: string;
  orderId: string;
  price: string;
  status: string;
  t: number;
  ip: string;
  expires: number | null;
}

export type PurchaseRow = {
  id: number;
  pid: string;
  name: string;
  product: string;
  kind: string;
  source: string;
  orderId: string;
  price: string;
  status: string;
  t: number;
  day: string;
  expires: number | null;
  verified: number;
};

export type AuditRow = {
  id: number;
  t: number;
  who: string;
  ip: string;
  action: string;
  detail: string;
  status: number;
};

const DAY = 86_400_000;
/** "AAAA-MM-DD" no horário de Brasília (UTC-3, sem horário de verão). */
export const brDay = (ms: number) => new Date(ms - 3 * 3600_000).toISOString().slice(0, 10);

function defOf(row: { def: string }): CodeDef {
  const d = JSON.parse(row.def) as CodeDef;
  d.perPlayer ??= 1;
  d.season ??= null;
  d.allow ??= [];
  d.allowHandles ??= [];
  return d;
}

export class AdminHub extends DurableObject<Env> {
  private rl = new Map<string, { n: number; t: number }>();
  private fails = new Map<string, { n: number; t: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS codes (key TEXT PRIMARY KEY, def TEXT NOT NULL, uses INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, batch TEXT)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS codes_batch ON codes(batch)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS code_uses (key TEXT NOT NULL, pid TEXT NOT NULL, n INTEGER NOT NULL, name TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (key, pid)) WITHOUT ROWID`);
    sql.exec(`CREATE INDEX IF NOT EXISTS code_uses_pid ON code_uses(pid)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS gift_claims (gid TEXT NOT NULL, pid TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (gid, pid)) WITHOUT ROWID`);
    sql.exec(`CREATE INDEX IF NOT EXISTS gift_claims_pid ON gift_claims(pid)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS gift_seen (gid TEXT NOT NULL, pid TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (gid, pid)) WITHOUT ROWID`);
    sql.exec(`CREATE TABLE IF NOT EXISTS purchases (id INTEGER PRIMARY KEY AUTOINCREMENT, tok TEXT NOT NULL UNIQUE, pid TEXT NOT NULL, name TEXT NOT NULL, product TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL, order_id TEXT NOT NULL, price TEXT NOT NULL, status TEXT NOT NULL, t INTEGER NOT NULL, day TEXT NOT NULL, ip TEXT NOT NULL, expires INTEGER, verified INTEGER NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS purchases_t ON purchases(t)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS purchases_pid ON purchases(pid)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, who TEXT NOT NULL, ip TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, status INTEGER NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS pgifts (gid TEXT PRIMARY KEY, pid TEXT NOT NULL, src TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, coins INTEGER NOT NULL, t INTEGER NOT NULL, claimed INTEGER)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS pgifts_pid ON pgifts(pid, claimed)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS mods (name TEXT PRIMARY KEY, display TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL, since INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, by TEXT NOT NULL DEFAULT '')`);
    // conta (docs/CONTA.md): o que cada jogador ganhou (para restaurar em outro aparelho) e quem mais usa a mesma compra
    sql.exec(`CREATE TABLE IF NOT EXISTS grants (pid TEXT NOT NULL, src TEXT NOT NULL, n INTEGER NOT NULL, j TEXT NOT NULL, PRIMARY KEY (pid, src)) WITHOUT ROWID`);
    sql.exec(`CREATE TABLE IF NOT EXISTS pur_own (tok TEXT NOT NULL, pid TEXT NOT NULL, PRIMARY KEY (tok, pid)) WITHOUT ROWID`);
    sql.exec(`CREATE INDEX IF NOT EXISTS pur_own_pid ON pur_own(pid)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS ouro_erros (dia INTEGER NOT NULL, t TEXT NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, n INTEGER NOT NULL, partidas INTEGER NOT NULL, fraco INTEGER NOT NULL, ult INTEGER NOT NULL, x TEXT NOT NULL, PRIMARY KEY (dia, t, k, v)) WITHOUT ROWID`);
  }

  /* ---------------- erros do Ouro Truck (server/ouro-erros.ts): só contagem, sem dado de pessoa ---------------- */
  ouroErro(v: string, nivel: number, itens: { t: string; k: string; n: number; x: string }[]): void {
    const now = Date.now(), dia = Math.floor(now / 86400_000), sql = this.ctx.storage.sql;
    // teto por dia: enxurrada de texto inventado não enche o banco
    const cheio = Number(sql.exec(`SELECT COUNT(*) c FROM ouro_erros WHERE dia = ?`, dia).one().c) > 3000;
    for (const e of itens) {
      if (cheio && !sql.exec(`SELECT 1 FROM ouro_erros WHERE dia = ? AND t = ? AND k = ? AND v = ?`, dia, e.t, e.k, v).toArray().length) continue;
      sql.exec(
        `INSERT INTO ouro_erros (dia, t, k, v, n, partidas, fraco, ult, x) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
         ON CONFLICT (dia, t, k, v) DO UPDATE SET n = n + excluded.n, partidas = partidas + 1, fraco = fraco + excluded.fraco, ult = excluded.ult, x = excluded.x`,
        dia, e.t, e.k, v, e.n, nivel === 0 ? 1 : 0, now, e.x,
      );
    }
    sql.exec(`DELETE FROM ouro_erros WHERE dia < ?`, dia - 60);
  }
  ouroErroLista(dias: number): Record<string, SqlStorageValue>[] {
    const de = Math.floor(Date.now() / 86400_000) - dias + 1;
    return this.ctx.storage.sql
      .exec(`SELECT t, k, SUM(n) n, SUM(partidas) partidas, SUM(fraco) fraco, MAX(ult) ult, MAX(v) v, MAX(x) x FROM ouro_erros WHERE dia >= ? GROUP BY t, k ORDER BY partidas DESC, n DESC LIMIT 100`, de)
      .toArray();
  }

  /* ---------------- limite de taxa (memória) ---------------- */

  /** true = pode; false = passou de `max` chamadas na janela `windowMs`. */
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

  /** Erros de código (chute/força bruta): por jogador e por IP. */
  private tooManyFails(pid: string, ip: string): boolean {
    const now = Date.now();
    const over = (k: string, max: number) => {
      const r = this.fails.get(k);
      return !!r && now - r.t < 10 * 60_000 && r.n >= max;
    };
    return over('p:' + pid, 10) || over('ip:' + ip, 60);
  }

  noteFail(pid: string, ip: string): void {
    const now = Date.now();
    for (const k of ['p:' + pid, 'ip:' + ip]) {
      const r = this.fails.get(k);
      if (!r || now - r.t >= 10 * 60_000) this.fails.set(k, { n: 1, t: now });
      else r.n++;
    }
    if (this.fails.size > 20000) for (const [k, v] of this.fails) if (now - v.t > 10 * 60_000) this.fails.delete(k);
  }

  /* ---------------- códigos ---------------- */

  private recOf(row: { key: string; def: string; uses: number }, recentN = 0): CodeRec {
    const sql = this.ctx.storage.sql;
    const d = defOf(row);
    const players = sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM code_uses WHERE key = ?', row.key).one().c;
    const recent = recentN
      ? sql.exec<{ pid: string; name: string; last: number }>('SELECT pid, name, last FROM code_uses WHERE key = ? ORDER BY last DESC LIMIT ?', row.key, recentN).toArray().map((r) => ({ p: r.pid, n: r.name, t: r.last }))
      : [];
    return { ...d, uses: row.uses, players, recent };
  }

  getCode(key: string): CodeRec | null {
    const row = this.ctx.storage.sql.exec<{ key: string; def: string; uses: number }>('SELECT key, def, uses FROM codes WHERE key = ?', key).toArray()[0];
    return row ? this.recOf(row, 50) : null;
  }

  hasCode(key: string): boolean {
    return this.ctx.storage.sql.exec('SELECT 1 FROM codes WHERE key = ?', key).toArray().length > 0;
  }

  /** Cria (falha se já existir e `create`) ou substitui a definição; NÃO mexe nos usos. */
  putCodes(defs: CodeDef[], create: boolean, uses?: number[]): { created: number; exists: string[] } {
    const sql = this.ctx.storage.sql;
    const exists: string[] = [];
    let created = 0;
    this.ctx.storage.transactionSync(() => {
      defs.forEach((d, i) => {
        const cur = sql.exec('SELECT 1 FROM codes WHERE key = ?', d.key).toArray().length > 0;
        if (cur && create) return void exists.push(d.code);
        if (cur) sql.exec('UPDATE codes SET def = ?, batch = ? WHERE key = ?', JSON.stringify(d), d.batch ?? null, d.key);
        else {
          sql.exec('INSERT INTO codes (key, def, uses, created, batch) VALUES (?, ?, ?, ?, ?)', d.key, JSON.stringify(d), uses?.[i] ?? 0, d.createdAt, d.batch ?? null);
          created++;
        }
      });
    });
    return { created, exists };
  }

  deleteCodes(keys: string[]): number {
    const sql = this.ctx.storage.sql;
    let n = 0;
    this.ctx.storage.transactionSync(() => {
      for (const k of keys) {
        n += sql.exec('DELETE FROM codes WHERE key = ?', k).rowsWritten;
        sql.exec('DELETE FROM code_uses WHERE key = ?', k);
      }
    });
    return n;
  }

  setActive(keys: string[], active: boolean): number {
    const sql = this.ctx.storage.sql;
    let n = 0;
    this.ctx.storage.transactionSync(() => {
      for (const k of keys) {
        const row = sql.exec<{ def: string }>('SELECT def FROM codes WHERE key = ?', k).toArray()[0];
        if (!row) continue;
        const d = defOf(row);
        d.active = active;
        sql.exec('UPDATE codes SET def = ? WHERE key = ?', JSON.stringify(d), k);
        n++;
      }
    });
    return n;
  }

  keysOfBatch(batch: string): string[] {
    return this.ctx.storage.sql.exec<{ key: string }>('SELECT key FROM codes WHERE batch = ?', batch).toArray().map((r) => r.key);
  }

  /** Lista (sem a lista de resgates) com usos e nº de jogadores distintos. */
  listCodes(): CodeRec[] {
    const sql = this.ctx.storage.sql;
    const counts = new Map(sql.exec<{ key: string; c: number }>('SELECT key, COUNT(*) AS c FROM code_uses GROUP BY key').toArray().map((r) => [r.key, r.c]));
    return sql
      .exec<{ key: string; def: string; uses: number }>('SELECT key, def, uses FROM codes ORDER BY created DESC, key')
      .toArray()
      .map((row) => ({ ...defOf(row), uses: row.uses, players: counts.get(row.key) ?? 0, recent: [] }));
  }

  /** Resgate atômico: todas as regras conferidas e o uso gravado sem await no meio. */
  redeem(key: string, pid: string, name: string, legacyUsed: boolean, ip: string): RedeemOutcome {
    const now = Date.now();
    if (this.tooManyFails(pid, ip)) return { ok: false, error: 'rate' };
    const sql = this.ctx.storage.sql;
    const row = sql.exec<{ key: string; def: string; uses: number }>('SELECT key, def, uses FROM codes WHERE key = ?', key).toArray()[0];
    if (!row) return { ok: false, error: 'missing' };
    const d = defOf(row);
    const bad = (): RedeemOutcome => (this.noteFail(pid, ip), { ok: false, error: 'invalid' });
    if (!d.active) return bad();
    if (d.startsAt && d.startsAt > now) return { ok: false, error: 'invalid' };
    if (d.expiresAt && d.expiresAt <= now) return { ok: false, error: 'expired' };
    if (d.season !== null) {
      const w = seasonWindow(d.season);
      if (!w || now < w.start) return { ok: false, error: 'invalid' };
      if (now >= w.end) return { ok: false, error: 'expired' };
    }
    if (d.allow.length && !d.allow.includes(pid)) return bad();
    const mine = sql.exec<{ n: number }>('SELECT n FROM code_uses WHERE key = ? AND pid = ?', key, pid).toArray()[0]?.n ?? (legacyUsed ? 1 : 0);
    if (d.perPlayer > 0 && mine >= d.perPlayer) return { ok: false, error: 'used' };
    if (d.maxUses > 0 && row.uses >= d.maxUses) return { ok: false, error: 'limit' };
    sql.exec('UPDATE codes SET uses = uses + 1 WHERE key = ?', key);
    sql.exec(
      'INSERT INTO code_uses (key, pid, n, name, first, last) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(key, pid) DO UPDATE SET n = n + 1, name = excluded.name, last = excluded.last',
      key,
      pid,
      mine + 1,
      name,
      now,
      now,
    );
    this.fails.delete('p:' + pid);
    this.noteGrant(pid, 'c:' + key, d.reward, mine + 1);
    return { ok: true, reward: d.reward, key };
  }

  codesOf(pid: string): { key: string; code: string; n: number; first: number; last: number; summary: string }[] {
    const sql = this.ctx.storage.sql;
    return sql
      .exec<{ key: string; n: number; first: number; last: number; def: string | null }>(
        'SELECT u.key AS key, u.n AS n, u.first AS first, u.last AS last, c.def AS def FROM code_uses u LEFT JOIN codes c ON c.key = u.key WHERE u.pid = ? ORDER BY u.last DESC LIMIT 200',
        pid,
      )
      .toArray()
      .map((r) => {
        const d = r.def ? (JSON.parse(r.def) as CodeDef) : null;
        return { key: r.key, code: d?.code ?? r.key, n: r.n, first: r.first, last: r.last, summary: d?.summary ?? '' };
      });
  }

  /* ---------------- presentes ---------------- */

  /** Marca como pegos; devolve só os que ainda não tinham sido pegos por este jogador. */
  claimGifts(pid: string, gids: string[]): string[] {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const out: string[] = [];
    this.ctx.storage.transactionSync(() => {
      for (const g of gids) {
        if (sql.exec('INSERT OR IGNORE INTO gift_claims (gid, pid, t) VALUES (?, ?, ?)', g, pid, now).rowsWritten) out.push(g);
      }
    });
    return out;
  }

  markSeen(pid: string, gids: string[]): void {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      for (const g of gids) sql.exec('INSERT OR IGNORE INTO gift_seen (gid, pid, t) VALUES (?, ?, ?)', g, pid, now);
    });
  }

  giftCounts(gids: string[]): Record<string, { claimed: number; seen: number }> {
    const sql = this.ctx.storage.sql;
    const out: Record<string, { claimed: number; seen: number }> = {};
    for (const g of gids) {
      out[g] = {
        claimed: sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM gift_claims WHERE gid = ?', g).one().c,
        seen: sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM gift_seen WHERE gid = ?', g).one().c,
      };
    }
    return out;
  }

  giftStatus(gid: string): { claimed: Record<string, number>; seen: Record<string, number> } {
    const sql = this.ctx.storage.sql;
    const m = (q: string) => Object.fromEntries(sql.exec<{ pid: string; t: number }>(q, gid).toArray().map((r) => [r.pid, r.t]));
    return { claimed: m('SELECT pid, t FROM gift_claims WHERE gid = ? LIMIT 20000'), seen: m('SELECT pid, t FROM gift_seen WHERE gid = ? LIMIT 20000') };
  }

  giftsOf(pid: string): { gid: string; claimed: number | null; seen: number | null }[] {
    const sql = this.ctx.storage.sql;
    const claimed = sql.exec<{ gid: string; t: number }>('SELECT gid, t FROM gift_claims WHERE pid = ?', pid).toArray();
    const seen = sql.exec<{ gid: string; t: number }>('SELECT gid, t FROM gift_seen WHERE pid = ?', pid).toArray();
    const map = new Map<string, { gid: string; claimed: number | null; seen: number | null }>();
    for (const s of seen) map.set(s.gid, { gid: s.gid, claimed: null, seen: s.t });
    for (const c of claimed) map.set(c.gid, { gid: c.gid, seen: map.get(c.gid)?.seen ?? null, claimed: c.t });
    return [...map.values()];
  }

  /* ---------------- presentes pessoais (Correio) ---------------- */

  /**
   * Credita moedas no Correio de UM jogador. Junta com o presente ainda não pego da mesma origem
   * (src: 'loja' | 'tv'), para a caixa não encher de cartinhas de 10 moedas.
   */
  grantPersonal(pid: string, src: string, coins: number, title: string, message: string): string {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const open = sql.exec<{ gid: string }>('SELECT gid FROM pgifts WHERE pid = ? AND src = ? AND claimed IS NULL ORDER BY t DESC LIMIT 1', pid, src).toArray()[0];
    if (open) {
      sql.exec('UPDATE pgifts SET coins = coins + ?, t = ?, message = ? WHERE gid = ?', coins, now, message, open.gid);
      return open.gid;
    }
    const gid = 'pg' + now.toString(36) + Math.random().toString(36).slice(2, 8);
    sql.exec('INSERT INTO pgifts (gid, pid, src, title, message, coins, t) VALUES (?, ?, ?, ?, ?, ?, ?)', gid, pid, src, title, message, coins, now);
    // limpeza ocasional: pegos há mais de 90 dias
    if (Math.random() < 0.02) sql.exec('DELETE FROM pgifts WHERE claimed IS NOT NULL AND claimed < ?', now - 90 * DAY);
    return gid;
  }

  /** Presentes pessoais ainda não pegos (aparecem no Correio junto com os do painel). */
  personalInbox(pid: string): { id: string; title: string; message: string; reward: RewardPack; sentAt: number; expiresAt: null }[] {
    return this.ctx.storage.sql
      .exec<{ gid: string; title: string; message: string; coins: number; t: number }>('SELECT gid, title, message, coins, t FROM pgifts WHERE pid = ? AND claimed IS NULL ORDER BY t DESC LIMIT 20', pid)
      .toArray()
      .map((r) => ({ id: r.gid, title: r.title, message: r.message, reward: { coins: r.coins, title: r.title, message: r.message }, sentAt: r.t, expiresAt: null }));
  }

  /** Pega (atômico): devolve as recompensas dos que ainda não tinham sido pegos. */
  claimPersonal(pid: string, gids: string[]): { id: string; title: string; message: string; reward: RewardPack }[] {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const out: { id: string; title: string; message: string; reward: RewardPack }[] = [];
    this.ctx.storage.transactionSync(() => {
      for (const g of gids) {
        const r = sql.exec<{ title: string; message: string; coins: number }>('SELECT title, message, coins FROM pgifts WHERE gid = ? AND pid = ? AND claimed IS NULL', g, pid).toArray()[0];
        if (!r) continue;
        sql.exec('UPDATE pgifts SET claimed = ? WHERE gid = ?', now, g);
        out.push({ id: g, title: r.title, message: r.message, reward: { coins: r.coins, title: r.title, message: r.message } });
      }
    });
    return out;
  }

  /** Histórico (painel / depuração). */
  personalOf(pid: string): { gid: string; src: string; coins: number; t: number; claimed: number | null }[] {
    return this.ctx.storage.sql
      .exec<{ gid: string; src: string; coins: number; t: number; claimed: number | null }>('SELECT gid, src, coins, t, claimed FROM pgifts WHERE pid = ? ORDER BY t DESC LIMIT 100', pid)
      .toArray();
  }

  /* ---------------- moderadores ---------------- */

  modList(): { name: string; display: string; created: number; since: number; active: number; by: string }[] {
    return this.ctx.storage.sql.exec<{ name: string; display: string; created: number; since: number; active: number; by: string }>('SELECT name, display, created, since, active, by FROM mods ORDER BY name').toArray();
  }

  /** Cria ou troca a senha (since = agora: sessões antigas deste moderador deixam de valer). */
  modPut(name: string, display: string, hash: string, by: string): 'created' | 'updated' {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const cur = sql.exec('SELECT 1 FROM mods WHERE name = ?', name).toArray().length > 0;
    if (cur) sql.exec('UPDATE mods SET display = ?, hash = ?, since = ?, active = 1 WHERE name = ?', display, hash, now, name);
    else sql.exec('INSERT INTO mods (name, display, hash, created, since, active, by) VALUES (?, ?, ?, ?, ?, 1, ?)', name, display, hash, now, now, by);
    return cur ? 'updated' : 'created';
  }

  modSetActive(name: string, active: boolean): boolean {
    return this.ctx.storage.sql.exec('UPDATE mods SET active = ?, since = ? WHERE name = ?', active ? 1 : 0, Date.now(), name).rowsWritten > 0;
  }

  modDelete(name: string): boolean {
    return this.ctx.storage.sql.exec('DELETE FROM mods WHERE name = ?', name).rowsWritten > 0;
  }

  modGet(name: string): { name: string; display: string; hash: string; since: number; active: number } | null {
    return this.ctx.storage.sql.exec<{ name: string; display: string; hash: string; since: number; active: number }>('SELECT name, display, hash, since, active FROM mods WHERE name = ?', name).toArray()[0] ?? null;
  }

  /* ---------------- compras ---------------- */

  /** Grava a compra reportada (deduplicada pelo token). 'dup' = já existia; 'rate' = abuso. */
  reportPurchase(p: PurchaseIn): 'new' | 'dup' | 'rate' {
    const sql = this.ctx.storage.sql;
    if (sql.exec('SELECT 1 FROM purchases WHERE tok = ?', p.tok).toArray().length) {
      // comprou, trocou de conta e restaurou: a compra (não as gemas) vale também na conta nova — até 5
      const own = sql.exec<{ pid: string }>('SELECT pid FROM purchases WHERE tok = ? UNION SELECT pid FROM pur_own WHERE tok = ?', p.tok, p.tok).toArray();
      if (own.length < 5 && !own.some((o) => o.pid === p.pid)) sql.exec('INSERT OR IGNORE INTO pur_own (tok, pid) VALUES (?, ?)', p.tok, p.pid);
      // assinatura renovada / restaurada: atualiza a validade informada
      if (p.expires) sql.exec('UPDATE purchases SET expires = MAX(COALESCE(expires, 0), ?) WHERE tok = ?', p.expires, p.tok);
      return 'dup';
    }
    if (!this.rate('pur:' + p.pid, 20, 3600_000) || !this.rate('purip:' + p.ip, 60, 3600_000)) return 'rate';
    sql.exec(
      'INSERT INTO purchases (tok, pid, name, product, kind, source, order_id, price, status, t, day, ip, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      p.tok,
      p.pid,
      p.name,
      p.product,
      p.kind,
      p.source,
      p.orderId,
      p.price,
      p.status,
      p.t,
      brDay(p.t),
      p.ip,
      p.expires,
    );
    return 'new';
  }

  /* ---------------- conta: o que é dele de verdade (docs/CONTA.md) ---------------- */

  /** Lembra o prêmio entregue (o código/presente pode ser apagado do painel depois). */
  noteGrant(pid: string, src: string, reward: RewardPack, n = 1): void {
    this.ctx.storage.sql.exec('INSERT INTO grants (pid, src, n, j) VALUES (?, ?, ?, ?) ON CONFLICT(pid, src) DO UPDATE SET n = excluded.n, j = excluded.j', pid, src, n, JSON.stringify(reward));
  }
  /** Compras e prêmios que o servidor conhece deste jogador. */
  entitlements(pid: string): { products: string[]; gems: number; noAds: boolean; subUntil: number } {
    const sql = this.ctx.storage.sql;
    const mine = sql.exec<{ product: string; kind: string; sub: number }>("SELECT product, kind, COALESCE(expires, t + ?) AS sub FROM purchases WHERE pid = ? AND status <> 'pending'", 31 * DAY, pid).toArray();
    const also = sql.exec<{ product: string; kind: string; sub: number }>('SELECT p.product AS product, p.kind AS kind, COALESCE(p.expires, p.t + ?) AS sub FROM pur_own o JOIN purchases p ON p.tok = o.tok WHERE o.pid = ?', 31 * DAY, pid).toArray();
    const packs = sql.exec<{ src: string; n: number; j: string }>('SELECT src, n, j FROM grants WHERE pid = ?', pid).toArray();
    const seen = new Set(packs.map((g) => g.src));
    // códigos usados antes de existir a tabela grants
    for (const c of sql.exec<{ key: string; n: number; def: string }>('SELECT u.key AS key, u.n AS n, c.def AS def FROM code_uses u JOIN codes c ON c.key = u.key WHERE u.pid = ?', pid).toArray())
      if (!seen.has('c:' + c.key)) packs.push({ src: 'c:' + c.key, n: c.n, j: JSON.stringify((JSON.parse(c.def) as CodeDef).reward) });
    const out = { products: new Set<string>(), gems: 0, noAds: false, subUntil: 0 };
    for (const p of [...mine, ...also]) {
      out.products.add(p.product);
      if (p.kind === 'subs') out.subUntil = Math.max(out.subUntil, p.sub);
    }
    for (const p of mine) out.gems += p.kind === 'subs' ? CLUB.gemsOnRenew : (productById(p.product)?.gems ?? 0);
    for (const g of packs) {
      const r = JSON.parse(g.j) as RewardPack;
      out.gems += (r.gems ?? 0) * g.n;
      if (r.noAds) out.noAds = true;
      for (const x of [...(r.skins ?? []), ...(r.trails ?? [])]) out.products.add('item:' + x);
    }
    return { products: [...out.products], gems: out.gems, noAds: out.noAds, subUntil: out.subUntil };
  }
  /** Conta apagada: some com tudo do jogador. A compra fica sem dono (sem nome nem IP): o dinheiro existiu. */
  forget(pid: string): void {
    const sql = this.ctx.storage.sql;
    this.ctx.storage.transactionSync(() => {
      for (const t of ['code_uses', 'gift_claims', 'gift_seen', 'pgifts', 'grants', 'pur_own']) sql.exec(`DELETE FROM ${t} WHERE pid = ?`, pid);
      sql.exec("UPDATE purchases SET pid = '', name = '', ip = '' WHERE pid = ?", pid);
    });
  }

  private purchaseWhere(f: { from?: number; to?: number; q?: string; product?: string; pid?: string }): [string, unknown[]] {
    const w: string[] = [];
    const a: unknown[] = [];
    if (f.from) w.push('t >= ?'), a.push(f.from);
    if (f.to) w.push('t < ?'), a.push(f.to);
    if (f.product) w.push('product = ?'), a.push(f.product);
    if (f.pid) w.push('pid = ?'), a.push(f.pid);
    if (f.q) w.push('(pid LIKE ? OR name LIKE ? OR order_id LIKE ?)'), a.push(f.q + '%', '%' + f.q + '%', '%' + f.q + '%');
    return [w.length ? 'WHERE ' + w.join(' AND ') : '', a];
  }

  purchases(f: { from?: number; to?: number; q?: string; product?: string; pid?: string; limit?: number; offset?: number }): {
    items: PurchaseRow[];
    total: number;
    byDay: { day: string; n: number }[];
    byProduct: { product: string; n: number }[];
    payers: number;
  } {
    const sql = this.ctx.storage.sql;
    const [where, args] = this.purchaseWhere(f);
    const items = sql
      .exec<PurchaseRow>(
        `SELECT id, pid, name, product, kind, source, order_id AS orderId, price, status, t, day, expires, verified FROM purchases ${where} ORDER BY t DESC LIMIT ? OFFSET ?`,
        ...args,
        Math.min(500, f.limit ?? 100),
        f.offset ?? 0,
      )
      .toArray();
    const total = sql.exec<{ c: number }>(`SELECT COUNT(*) AS c FROM purchases ${where}`, ...args).one().c;
    const payers = sql.exec<{ c: number }>(`SELECT COUNT(DISTINCT pid) AS c FROM purchases ${where}`, ...args).one().c;
    const byDay = sql.exec<{ day: string; n: number }>(`SELECT day, COUNT(*) AS n FROM purchases ${where} GROUP BY day ORDER BY day DESC LIMIT 120`, ...args).toArray();
    const byProduct = sql.exec<{ product: string; n: number }>(`SELECT product, COUNT(*) AS n FROM purchases ${where} GROUP BY product ORDER BY n DESC`, ...args).toArray();
    return { items, total, byDay, byProduct, payers };
  }

  /** Por jogador: nº de compras, última e maior validade de assinatura reportada. */
  purchaseSummary(): Record<string, { n: number; last: number; subUntil: number }> {
    const rows = this.ctx.storage.sql
      .exec<{ pid: string; n: number; last: number; sub: number | null }>(
        "SELECT pid, COUNT(*) AS n, MAX(t) AS last, MAX(CASE WHEN kind = 'subs' THEN COALESCE(expires, t + ?) END) AS sub FROM purchases GROUP BY pid",
        31 * DAY,
      )
      .toArray();
    return Object.fromEntries(rows.map((r) => [r.pid, { n: r.n, last: r.last, subUntil: r.sub ?? 0 }]));
  }

  /* ---------------- auditoria ---------------- */

  audit(e: Omit<AuditRow, 'id'>): void {
    const sql = this.ctx.storage.sql;
    sql.exec('INSERT INTO audit (t, who, ip, action, detail, status) VALUES (?, ?, ?, ?, ?, ?)', e.t, e.who.slice(0, 40), e.ip.slice(0, 60), e.action.slice(0, 120), e.detail.slice(0, 600), e.status);
    // guarda ~1 ano / 20 mil entradas
    if (Math.random() < 0.02) sql.exec('DELETE FROM audit WHERE t < ? OR id < (SELECT MAX(id) FROM audit) - 20000', Date.now() - 365 * DAY);
  }

  auditList(before: number | null, limit: number, q: string): AuditRow[] {
    const w: string[] = [];
    const a: unknown[] = [];
    if (before) w.push('id < ?'), a.push(before);
    if (q) w.push('(action LIKE ? OR detail LIKE ? OR who LIKE ?)'), a.push('%' + q + '%', '%' + q + '%', '%' + q + '%');
    return this.ctx.storage.sql
      .exec<AuditRow>(`SELECT id, t, who, ip, action, detail, status FROM audit ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`, ...a, Math.min(200, limit))
      .toArray();
  }
}

export const adminHub = (env: Env): DurableObjectStub<AdminHub> => env.ADMIN.get(env.ADMIN.idFromName('hub'));
