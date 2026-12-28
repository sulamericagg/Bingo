/**
 * CONTA DO JOGADOR — Durable Object `AccountHub` (binding ACCOUNTS, SQLite, instância única 'hub') + rotas
 * /api/account/*. Visão geral, ameaças e como configurar: docs/CONTA.md.
 *
 *  - Até aqui o `id` do jogador (localStorage 'bo-player') era a única "senha", e amigos/chat veem esse id.
 *    Agora cada APARELHO tem uma credencial secreta (256 bits, gerada nele). Depois que o id ganha conta,
 *    o Worker só aceita ações em nome dele com um passe assinado (identityGuard), então saber o id ou o @
 *    não serve mais para nada.
 *  - Sem e-mail, nome real, telefone ou localização. IP só vira um hash curto nos contadores de tentativas.
 *
 * Segredos: credencial do aparelho = 256 bits aleatórios → SHA-256 basta (não dá para chutar).
 * Figuras de recuperação = baixa entropia → PBKDF2 (100 mil voltas) com sal por balde.
 */
import { DurableObject } from 'cloudflare:workers';
import { DID_RE, FIGURES, LINK_LEN, LINK_TTL_MS, REC_LEN, REC_LOC, SECRET_RE, type SessionInfo } from '../shared/account';
import { pbkdf2Hex } from './auth';
import { b64url, CODE_ALPHABET, fromB64url, PLAYER_ID_RE, randomString, sha256, timingSafeEqual } from './util';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
export const TOKEN_MS = 12 * HOUR;
const DEVICES_MAX = 8;
/** prazo em que o aparelho verdadeiro pode tomar de volta um id antigo que alguém migrou antes dele */
const DISPUTE_MS = 30 * DAY;
/** o app grava `firstSeen` ao abrir e o servidor grava `created` no 1º registro, segundos depois */
const PROOF_MS = 4 * MIN;

export interface DevIn {
  did: string;
  secret: string;
  plat: string;
}
export type Fail = { err: 'rate' | 'wrong' | 'taken' | 'gone' | 'bad_device'; wait?: number };
export type Joined = SessionInfo & { aid: string; fresh?: boolean };
export interface TokenData {
  p: string;
  a: string;
  d: string;
  e: number;
}
export type PushSub = {
  id: string;
  kind: 'web' | 'fcm';
  endpoint: string;
  p256dh: string;
  auth: string;
  lang: string;
};
export interface PushPrefs {
  /** horário de dormir em minutos do dia local; iguais = desligado */
  from: number;
  to: number;
  /** minutos a somar ao UTC para dar a hora local (só isso: sem cidade nem localização) */
  tz: number;
  /** não perturbe até (ms) */
  dnd: number;
}

const te = new TextEncoder();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const sameHex = (a: string, b: string) => timingSafeEqual(unhex(a), unhex(b));

/** Sorteio sem viés (0..max-1). */
function draw(max: number): number {
  const lim = 256 - (256 % max);
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= lim);
  return b[0] % max;
}
const pics = (n: number) => Array.from({ length: n }, () => draw(FIGURES.length));
export const validPics = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every((x) => Number.isInteger(x) && x >= 0 && x < FIGURES.length);

export async function signToken(key: CryptoKey, d: TokenData): Promise<string> {
  const p = b64url(te.encode(JSON.stringify(d)));
  return `${p}.${b64url(await crypto.subtle.sign('HMAC', key, te.encode(p)))}`;
}
export async function readToken(key: CryptoKey, token: string): Promise<TokenData | null> {
  const [p, s, x] = token.split('.');
  if (!p || !s || x !== undefined || token.length > 600) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', key, fromB64url(s) as Uint8Array<ArrayBuffer>, te.encode(p)))) return null;
    const d = JSON.parse(new TextDecoder().decode(fromB64url(p))) as TokenData;
    return typeof d.e === 'number' && d.e > Date.now() ? d : null;
  } catch {
    return null;
  }
}
export const importKey = (raw: string) => crypto.subtle.importKey('raw', fromB64url(raw) as Uint8Array<ArrayBuffer>, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

type Acc = { aid: string; pid: string; created: number; strong: number; seen: number };
type Dev = { did: string; aid: string; sh: string; plat: string; created: number; seen: number };

export class AccountHub extends DurableObject<Env> {
  private keyP: Promise<CryptoKey> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const s = ctx.storage.sql;
    s.exec(`CREATE TABLE IF NOT EXISTS acc (aid TEXT PRIMARY KEY, pid TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, strong INTEGER NOT NULL, seen INTEGER NOT NULL) WITHOUT ROWID`);
    s.exec(`CREATE TABLE IF NOT EXISTS dev (did TEXT PRIMARY KEY, aid TEXT NOT NULL, sh TEXT NOT NULL, plat TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL) WITHOUT ROWID`);
    s.exec(`CREATE INDEX IF NOT EXISTS dev_aid ON dev(aid)`);
    s.exec(`CREATE TABLE IF NOT EXISTS rec (aid TEXT PRIMARY KEY, loc INTEGER NOT NULL, h TEXT NOT NULL, created INTEGER NOT NULL) WITHOUT ROWID`);
    s.exec(`CREATE INDEX IF NOT EXISTS rec_loc ON rec(loc)`);
    s.exec(`CREATE TABLE IF NOT EXISTS salt (loc INTEGER PRIMARY KEY, s TEXT NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS link (h TEXT PRIMARY KEY, aid TEXT NOT NULL, kind TEXT NOT NULL, exp INTEGER NOT NULL) WITHOUT ROWID`);
    s.exec(`CREATE INDEX IF NOT EXISTS link_aid ON link(aid)`);
    s.exec(`CREATE TABLE IF NOT EXISTS push (id TEXT PRIMARY KEY, did TEXT NOT NULL, aid TEXT NOT NULL, kind TEXT NOT NULL, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, lang TEXT NOT NULL, qf INTEGER NOT NULL, qt INTEGER NOT NULL, tz INTEGER NOT NULL, dnd INTEGER NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID`);
    s.exec(`CREATE INDEX IF NOT EXISTS push_aid ON push(aid)`);
    s.exec(`CREATE TABLE IF NOT EXISTS rl (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL) WITHOUT ROWID`);
    s.exec(`CREATE TABLE IF NOT EXISTS dead (pid TEXT PRIMARY KEY, t INTEGER NOT NULL) WITHOUT ROWID`);
    s.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID`);
  }
  private get sql(): SqlStorage {
    return this.ctx.storage.sql;
  }
  private one<T extends Record<string, SqlStorageValue>>(q: string, ...a: SqlStorageValue[]): T | undefined {
    return this.sql.exec<T>(q, ...a).toArray()[0];
  }

  /* ---------------- chave que assina os passes ---------------- */

  /** Segredo ACCOUNT_KEY (se o dono configurar) ou uma chave sorteada na 1ª vez, que nunca sai do servidor. */
  signKey(): string {
    if (this.env.ACCOUNT_KEY) return b64url(te.encode(this.env.ACCOUNT_KEY));
    let v = this.one<{ v: string }>("SELECT v FROM meta WHERE k = 'key'")?.v;
    if (!v) {
      v = b64url(crypto.getRandomValues(new Uint8Array(32)));
      this.sql.exec("INSERT INTO meta (k, v) VALUES ('key', ?)", v);
    }
    return v;
  }
  private key(): Promise<CryptoKey> {
    return (this.keyP ??= importKey(this.signKey()));
  }

  /* ---------------- limites (no disco: não zeram se o DO dormir) ---------------- */

  /** Conta uma tentativa. Devolve 0 se pode, ou quantos ms esperar. */
  private hit(k: string, max: number, win: number): number {
    const now = Date.now();
    const r = this.one<{ n: number; exp: number }>('SELECT n, exp FROM rl WHERE k = ?', k);
    if (!r || r.exp <= now) {
      this.sql.exec('INSERT OR REPLACE INTO rl (k, n, exp) VALUES (?, 1, ?)', k, now + win);
      if (Math.random() < 0.02) this.sql.exec('DELETE FROM rl WHERE exp <= ?', now);
      return 0;
    }
    if (r.n >= max) return r.exp - now;
    this.sql.exec('UPDATE rl SET n = n + 1 WHERE k = ?', k);
    return 0;
  }
  private count(k: string): number {
    const r = this.one<{ n: number; exp: number }>('SELECT n, exp FROM rl WHERE k = ?', k);
    return r && r.exp > Date.now() ? r.n : 0;
  }
  private async ipKey(ip: string): Promise<string> {
    // IPv6: a casa inteira (/64) conta como um só
    const net = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
    return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', await this.key(), te.encode('ip:' + net))).slice(0, 9));
  }
  /** Tentativas de código (figuras/ligação): por IP, por balde e um modo de defesa se muita gente errar ao mesmo tempo. */
  private guessGate(ip: string, bucket: string): number {
    const attack = this.count('g:fail') > 400;
    return this.hit('g15:' + ip, attack ? 2 : 8, 15 * MIN) || this.hit('gd:' + ip, attack ? 6 : 30, DAY) || (bucket ? this.hit('gb:' + bucket, 30, HOUR) : 0);
  }
  /** Acertou: devolve a tentativa (internet de celular põe muita gente no mesmo IP). */
  private refund(ip: string, bucket: string): void {
    this.sql.exec('UPDATE rl SET n = MAX(0, n - 1) WHERE k IN (?, ?, ?)', 'g15:' + ip, 'gd:' + ip, 'gb:' + bucket);
  }
  private async slowWrong(): Promise<Fail> {
    this.hit('g:fail', 1e9, HOUR);
    return { err: 'wrong' };
  }

  /* ---------------- sessão ---------------- */

  private async addDevice(aid: string, d: DevIn): Promise<void> {
    const sh = hex(await sha256('dev:' + d.secret));
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT OR REPLACE INTO dev (did, aid, sh, plat, created, seen) VALUES (?, ?, ?, ?, ?, ?)', d.did, aid, sh, d.plat, now, now);
      const all = this.sql.exec<{ did: string }>('SELECT did FROM dev WHERE aid = ? ORDER BY seen', aid).toArray();
      for (const o of all.filter((x) => x.did !== d.did).slice(0, Math.max(0, all.length - DEVICES_MAX))) this.dropDevice(o.did);
    });
  }
  private dropDevice(did: string): void {
    this.sql.exec('DELETE FROM dev WHERE did = ?', did);
    this.sql.exec('DELETE FROM push WHERE did = ?', did);
  }
  private async info(a: Acc, did: string): Promise<Joined> {
    const e = Date.now() + TOKEN_MS;
    return {
      aid: a.aid,
      pid: a.pid,
      token: await signToken(await this.key(), { p: a.pid, a: a.aid, d: did, e }),
      exp: e,
      devices: this.one<{ c: number }>('SELECT COUNT(*) AS c FROM dev WHERE aid = ?', a.aid)!.c,
      code: !!this.one('SELECT 1 FROM rec WHERE aid = ?', a.aid),
    };
  }
  /** Confere a credencial do aparelho (tempo constante). */
  private async device(did: string, secret: string): Promise<Dev | null> {
    const h = hex(await sha256('dev:' + secret));
    const d = this.one<Dev>('SELECT * FROM dev WHERE did = ?', did);
    return sameHex(d?.sh ?? '0'.repeat(64), h) && d ? d : null;
  }
  private acc(aid: string): Acc | undefined {
    return this.one<Acc>('SELECT * FROM acc WHERE aid = ?', aid);
  }

  /**
   * Cria a conta do id (jogador novo) ou migra um id antigo que só tinha apelido.
   * `created` = quando o servidor viu esse id pela 1ª vez (null = nunca). `first` = save.firstSeen do aparelho.
   *
   * O id antigo pode ter sido visto por amigos, então "quem chega primeiro" não basta: o aparelho verdadeiro
   * prova que é ele com a hora da primeira abertura, que ninguém mais conhece. Se um espertinho migrou antes
   * (sem essa prova), o verdadeiro toma de volta.
   */
  async bind(pid: string, dev: DevIn, first: number, created: number | null, rawIp: string): Promise<Joined | Fail> {
    if (!PLAYER_ID_RE.test(pid) || !DID_RE.test(dev.did) || !SECRET_RE.test(dev.secret)) return { err: 'bad_device' };
    if (this.one('SELECT 1 FROM dead WHERE pid = ?', pid)) return { err: 'gone' };
    const had = this.one<Dev>('SELECT * FROM dev WHERE did = ?', dev.did);
    if (had) {
      const ok = await this.device(dev.did, dev.secret);
      const a = ok && this.acc(ok.aid);
      return a ? this.info(a, dev.did) : { err: 'bad_device' };
    }
    const ip = await this.ipKey(rawIp);
    const wait = this.hit('bind:' + ip, 60, HOUR);
    if (wait) return { err: 'rate', wait };
    const proof = created === null || (first > 0 && created - first >= -PROOF_MS / 2 && created - first <= PROOF_MS);
    const now = Date.now();
    let a = this.one<Acc>('SELECT * FROM acc WHERE pid = ?', pid);
    if (a) {
      // sem mais aparelhos e sem figuras não quer dizer "livre": só a prova (ou o painel) devolve o id
      if (!a.strong && created !== null && now - a.created < DISPUTE_MS && !this.hit('disp:' + pid, 3, DAY) && !this.hit('dispip:' + ip, 6, DAY) && !this.hit('dispall:' + pid, 12, DISPUTE_MS) && proof) {
        this.erase(a.aid);
        a = undefined;
      } else return { err: 'taken' };
    }
    const n: Acc = { aid: b64url(crypto.getRandomValues(new Uint8Array(16))), pid, created: now, strong: proof ? 1 : 0, seen: now };
    try {
      this.sql.exec('INSERT INTO acc (aid, pid, created, strong, seen) VALUES (?, ?, ?, ?, ?)', n.aid, n.pid, n.created, n.strong, n.seen);
    } catch {
      return { err: 'taken' }; // dois ao mesmo tempo: o primeiro ficou
    }
    await this.addDevice(n.aid, dev);
    return { ...(await this.info(n, dev.did)), fresh: created === null };
  }

  async session(did: string, secret: string, rawIp: string): Promise<Joined | Fail> {
    if (!DID_RE.test(did) || !SECRET_RE.test(secret)) return { err: 'wrong' };
    const d = await this.device(did, secret);
    const a = d && this.acc(d.aid);
    if (!a) {
      const wait = this.hit('sess:' + (await this.ipKey(rawIp)), 60, HOUR);
      return wait ? { err: 'rate', wait } : { err: 'wrong' };
    }
    const now = Date.now();
    if (now - d.seen > HOUR) {
      this.sql.exec('UPDATE dev SET seen = ? WHERE did = ?', now, did);
      this.sql.exec('UPDATE acc SET seen = ? WHERE aid = ?', now, a.aid);
    }
    return this.info(a, did);
  }

  /** O passe ainda vale? (aparelho não foi desligado nem a conta apagada) */
  alive(t: { a: string; d: string }): boolean {
    return !!this.one('SELECT 1 FROM dev WHERE did = ? AND aid = ?', t.d, t.a);
  }
  /** Este id tem dono (ou foi apagado)? Então só entra com passe. */
  isBound(pid: string): boolean {
    return !!this.one('SELECT 1 FROM acc WHERE pid = ?', pid) || !!this.one('SELECT 1 FROM dead WHERE pid = ?', pid);
  }

  /* ---------------- figuras de recuperação ---------------- */

  private async recHash(p: number[]): Promise<{ loc: number; h: string }> {
    const loc = p.slice(0, REC_LOC).reduce((a, b) => a * FIGURES.length + b, 0);
    let s = this.one<{ s: string }>('SELECT s FROM salt WHERE loc = ?', loc)?.s;
    if (!s) {
      s = hex(crypto.getRandomValues(new Uint8Array(16)));
      this.sql.exec('INSERT OR IGNORE INTO salt (loc, s) VALUES (?, ?)', loc, s);
    }
    return { loc, h: await pbkdf2Hex(p.map((x) => String(x).padStart(2, '0')).join(''), s, 100_000) };
  }
  /** Sorteia figuras novas (as antigas param de valer). Só o hash fica guardado. */
  async newCode(aid: string): Promise<number[] | Fail> {
    const wait = this.hit('code:' + aid, 10, DAY);
    if (wait) return { err: 'rate', wait };
    const p = pics(REC_LEN);
    const r = await this.recHash(p);
    this.sql.exec('INSERT OR REPLACE INTO rec (aid, loc, h, created) VALUES (?, ?, ?, ?)', aid, r.loc, r.h, Date.now());
    return p;
  }
  /** Errar e não existir dão a mesma resposta, com o mesmo trabalho (sempre um PBKDF2). */
  async recover(p: number[], dev: DevIn, rawIp: string): Promise<Joined | Fail> {
    if (!validPics(p, REC_LEN) || !DID_RE.test(dev.did) || !SECRET_RE.test(dev.secret)) return { err: 'wrong' };
    const ip = await this.ipKey(rawIp);
    const bucket = 'r' + p.slice(0, REC_LOC).join('.');
    const wait = this.guessGate(ip, bucket);
    if (wait) return { err: 'rate', wait };
    const { loc, h } = await this.recHash(p);
    let aid = '';
    for (const r of this.sql.exec<{ aid: string; h: string }>('SELECT aid, h FROM rec WHERE loc = ?', loc).toArray()) if (sameHex(r.h, h)) aid = r.aid;
    const a = aid ? this.acc(aid) : undefined;
    if (!a) return this.slowWrong();
    this.refund(ip, bucket);
    return this.join(a, dev);
  }
  private async join(a: Acc, dev: DevIn): Promise<Joined | Fail> {
    const had = this.one<Dev>('SELECT * FROM dev WHERE did = ?', dev.did);
    if (had && !(await this.device(dev.did, dev.secret))) return { err: 'bad_device' };
    await this.addDevice(a.aid, dev);
    return this.info(a, dev.did);
  }

  /* ---------------- ligar outro aparelho ---------------- */

  private async linkHash(s: string): Promise<string> {
    return hex(new Uint8Array(await crypto.subtle.sign('HMAC', await this.key(), te.encode('link:' + s))));
  }
  /**
   * 'dev' = QR + 6 figuras (5 min) · 'home' = passagem para o app da Tela de Início do iPhone (2 h) ·
   * 'admin' = código escrito que o dono manda para quem perdeu tudo (24 h). Todos valem UMA vez.
   */
  async newLink(aid: string, kind: 'dev' | 'home' | 'admin'): Promise<{ token: string; pics?: number[]; exp: number } | Fail> {
    const wait = this.hit(`link:${kind}:${aid}`, 30, HOUR);
    if (wait) return { err: 'rate', wait };
    const now = Date.now();
    const exp = now + (kind === 'dev' ? LINK_TTL_MS : kind === 'home' ? 2 * HOUR : DAY);
    const token = randomString(kind === 'admin' ? 10 : 24, CODE_ALPHABET);
    const p = kind === 'dev' ? pics(LINK_LEN) : undefined;
    const hs = [await this.linkHash(token), ...(p ? [await this.linkHash('p' + p.join('.'))] : [])];
    this.sql.exec('DELETE FROM link WHERE exp < ? OR (aid = ? AND kind = ?)', now, aid, kind);
    for (const h of hs) this.sql.exec('INSERT OR IGNORE INTO link (h, aid, kind, exp) VALUES (?, ?, ?, ?)', h, aid, kind, exp);
    return { token, ...(p ? { pics: p } : {}), exp };
  }
  async useLink(code: { token?: string; pics?: number[] }, dev: DevIn, rawIp: string): Promise<Joined | Fail> {
    if (!DID_RE.test(dev.did) || !SECRET_RE.test(dev.secret)) return { err: 'wrong' };
    const ip = await this.ipKey(rawIp);
    // códigos escritos/QR têm 50+ bits: só o limite por IP. Um balde comum deixaria um chato travar o QR de todos
    const bucket = code.pics ? 'l' + (Number(code.pics[0]) || 0) : '';
    const wait = this.guessGate(ip, bucket);
    if (wait) return { err: 'rate', wait };
    const s = code.pics ? (validPics(code.pics, LINK_LEN) ? 'p' + code.pics.join('.') : '') : String(code.token ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!s || s.length > 64) return this.slowWrong();
    const h = await this.linkHash(s);
    const l = this.one<{ aid: string; kind: string; exp: number }>('SELECT aid, kind, exp FROM link WHERE h = ?', h);
    const a = l && l.exp > Date.now() ? this.acc(l.aid) : undefined;
    if (!l || !a) return this.slowWrong();
    this.sql.exec('DELETE FROM link WHERE aid = ? AND kind = ?', l.aid, l.kind); // uma vez só (figuras e QR juntos)
    this.refund(ip, bucket);
    return this.join(a, dev);
  }
  /** Painel: garante que o id tem conta e devolve um código de resgate (reinstalou e perdeu tudo). */
  async adminLink(pid: string): Promise<{ token: string; exp: number } | Fail> {
    if (this.one('SELECT 1 FROM dead WHERE pid = ?', pid)) return { err: 'gone' };
    let a = this.one<Acc>('SELECT * FROM acc WHERE pid = ?', pid);
    if (!a) {
      const now = Date.now();
      a = { aid: b64url(crypto.getRandomValues(new Uint8Array(16))), pid, created: now, strong: 1, seen: now };
      this.sql.exec('INSERT INTO acc (aid, pid, created, strong, seen) VALUES (?, ?, ?, 1, ?)', a.aid, a.pid, now, now);
    }
    return this.newLink(a.aid, 'admin');
  }

  /* ---------------- aparelhos ---------------- */

  devices(aid: string): { did: string; plat: string; created: number; seen: number }[] {
    return this.sql.exec<{ did: string; plat: string; created: number; seen: number }>('SELECT did, plat, created, seen FROM dev WHERE aid = ? ORDER BY seen DESC', aid).toArray();
  }
  /** Desliga um aparelho (ou todos menos `keep`). */
  unlink(aid: string, keep: string, did?: string): number {
    const all = this.sql.exec<{ did: string }>('SELECT did FROM dev WHERE aid = ? AND did <> ?', aid, keep).toArray().filter((d) => !did || d.did === did);
    for (const d of all) this.dropDevice(d.did);
    if (!did) this.sql.exec('DELETE FROM link WHERE aid = ?', aid);
    return all.length;
  }
  leave(did: string): void {
    this.dropDevice(did);
  }

  private erase(aid: string): void {
    this.sql.exec('DELETE FROM dev WHERE aid = ?', aid);
    this.sql.exec('DELETE FROM rec WHERE aid = ?', aid);
    this.sql.exec('DELETE FROM link WHERE aid = ?', aid);
    this.sql.exec('DELETE FROM push WHERE aid = ?', aid);
    this.sql.exec('DELETE FROM acc WHERE aid = ?', aid);
  }
  /** Apaga a conta. O id fica marcado para nunca mais ser usado por ninguém. */
  remove(aid: string): void {
    const a = this.acc(aid);
    if (!a) return;
    this.ctx.storage.transactionSync(() => {
      this.erase(aid);
      this.sql.exec('INSERT OR REPLACE INTO dead (pid, t) VALUES (?, ?)', a.pid, Date.now());
    });
  }
  aidOf(pid: string): string | null {
    return this.one<{ aid: string }>('SELECT aid FROM acc WHERE pid = ?', pid)?.aid ?? null;
  }

  /* ---------------- avisos (push) ---------------- */

  async pushSet(aid: string, did: string, s: Omit<PushSub, 'id'>, p: PushPrefs): Promise<void> {
    const id = hex(await sha256('push:' + s.endpoint)).slice(0, 32);
    // o mesmo navegador/aparelho só avisa a conta que está nele agora
    this.sql.exec('DELETE FROM push WHERE did = ? AND id <> ?', did, id);
    this.sql.exec(
      'INSERT OR REPLACE INTO push (id, did, aid, kind, endpoint, p256dh, auth, lang, qf, qt, tz, dnd, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, did, aid, s.kind, s.endpoint, s.p256dh, s.auth, s.lang, p.from, p.to, p.tz, p.dnd, Date.now(),
    );
  }
  pushOf(did: string): PushPrefs | null {
    const r = this.one<{ qf: number; qt: number; tz: number; dnd: number }>('SELECT qf, qt, tz, dnd FROM push WHERE did = ?', did);
    return r ? { from: r.qf, to: r.qt, tz: r.tz, dnd: r.dnd } : null;
  }
  pushOff(did: string): void {
    this.sql.exec('DELETE FROM push WHERE did = ?', did);
  }
  pushDrop(id: string): void {
    this.sql.exec('DELETE FROM push WHERE id = ?', id);
  }
  /** Para quem avisar agora (respeita dormir, não perturbe e o limite por hora). */
  pushTargets(pid: string, from: string): PushSub[] {
    const aid = this.aidOf(pid);
    if (!aid) return [];
    const now = Date.now();
    const rows = this.sql.exec<PushSub & { qf: number; qt: number; tz: number; dnd: number }>('SELECT * FROM push WHERE aid = ?', aid).toArray().filter((r) => !quietNow(now, { from: r.qf, to: r.qt, tz: r.tz, dnd: r.dnd }));
    if (!rows.length) return [];
    if (this.hit(`pf:${pid}:${from}`, 1, MIN) || this.hit('ph:' + pid, 12, HOUR)) return [];
    return rows.map(({ id, kind, endpoint, p256dh, auth, lang }) => ({ id, kind, endpoint, p256dh, auth, lang }));
  }
}

/** Está dormindo / em "não perturbe"? */
export function quietNow(now: number, p: PushPrefs): boolean {
  if (p.dnd > now) return true;
  if (p.from === p.to) return false;
  const m = ((Math.floor(now / MIN) + p.tz) % 1440 + 1440) % 1440;
  return p.from < p.to ? m >= p.from && m < p.to : m >= p.from || m < p.to;
}

export const accounts = (env: Env): DurableObjectStub<AccountHub> => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('hub'));
