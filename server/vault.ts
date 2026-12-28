/**
 * COFRE DE SAVES — Durable Object `SaveVault` (binding VAULT, SQLite), uma instância por CONTA.
 *
 * Guarda cada chave de save (a mesma do localStorage do jogo) com versão. O aparelho manda "baseado na
 * versão b"; se o servidor já está noutra, responde conflito e NADA muda: quem junta é o app
 * (src/account/merge.ts), que manda o resultado baseado na versão nova e pede para guardar a outra cópia.
 *
 * Cópias antigas (tabela hist): conflito, save que encolheu muito, save apagado e 1 por dia. Assim um
 * progresso maior nunca some sem volta.
 *
 * Itens pagos: o app é só um palpite. `sanitizeMain` tira do save principal o que o servidor não sabe que
 * foi comprado/dado (AdminHub) e segura saltos de gemas. Vale na hora de restaurar em outro aparelho.
 */
import { DurableObject } from 'cloudflare:workers';
import { MAIN_KEY, SAVE_KEY_RE, type PushResult, type VaultHead } from '../shared/account';

export const ITEM_MAX = 1_200_000; // bytes (compactado) por chave
export const TOTAL_MAX = 16_000_000; // por conta, sem contar as cópias
const HIST_BYTES = 12_000_000;
const KEYS_MAX = 500;
const HIST_PER_KEY = 6;
const RAW_MAX = 6_000_000;
const DAY = 86_400_000;

/** O que o servidor sabe que foi pago/dado a este jogador (AdminHub.entitlements + PlayerRec). */
export interface Entitlements {
  products: string[];
  gems: number;
  noAds: boolean;
  clubUntil: number;
}
export interface PushIn {
  k: string;
  b: number;
  d: Uint8Array | null;
  z: 0 | 1;
  t: number;
  keep?: 'conflict' | 'drop';
}
type Row = { k: string; ver: number; d: ArrayBuffer | null; z: number; n: number; t: number; at: number; day: number };

export interface CopyRow {
  id: number;
  k: string;
  at: number;
  t: number;
  n: number;
  why: string;
}

/** gunzip com teto (contra "bomba" de compactação) */
export async function gunzip(d: Uint8Array, max = RAW_MAX): Promise<string | null> {
  try {
    const r = new Blob([d as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      n += value.length;
      if (n > max) {
        await r.cancel().catch(() => {});
        return null;
      }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) out.set(p, o), (o += p.length);
    return new TextDecoder().decode(out);
  } catch {
    return null;
  }
}
async function gzip(s: string): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

/** Skins/rastros que só existem comprando com dinheiro de verdade → produtos que os entregam. */
const PAID_SKINS: Record<string, string[]> = { galaxy: ['starter_pack'], phoenix: ['skin_phoenix'], lava: ['skin_lava_golem'] };
const PAID_TRAILS: Record<string, string[]> = { neon: ['trail_neon'] };
const has = (e: Entitlements, ...p: string[]) => p.some((x) => e.products.includes(x));

/** Tira do save principal os direitos pagos que o servidor não conhece. Devolve true se mexeu. */
export function stripUnpaid(o: Record<string, unknown>, e: Entitlements, given: string[] = []): boolean {
  let ch = false;
  const off = (k: string, ok: boolean) => {
    if (o[k] && !ok) (o[k] = false), (ch = true);
  };
  off('noAds', e.noAds || has(e, 'starter_pack', 'remove_ads', 'vip_pack'));
  off('starter', has(e, 'starter_pack'));
  off('vip', has(e, 'vip_pack'));
  off('coinDoubler', has(e, 'coin_doubler', 'vip_pack'));
  const c = o.club as { expires?: number; gift?: number } | undefined;
  if (c && typeof c === 'object') {
    if (Number(c.expires) > Date.now() && Number(c.expires) > e.clubUntil + DAY) (c.expires = e.clubUntil), (ch = true);
    if (Number(c.gift) > e.clubUntil + DAY) (c.gift = e.clubUntil), (ch = true);
  }
  for (const [k, table] of [['ownedSkins', PAID_SKINS], ['ownedTrails', PAID_TRAILS]] as const) {
    const a = o[k];
    if (!Array.isArray(a)) continue;
    const keep = a.filter((x) => !table[String(x)] || has(e, ...table[String(x)]) || given.includes(String(x)));
    if (keep.length !== a.length) (o[k] = keep), (ch = true);
  }
  if (Array.isArray(o.ownedSkins) && typeof o.skin === 'string' && PAID_SKINS[o.skin] && !o.ownedSkins.includes(o.skin)) o.skin = 'bloop';
  if (Array.isArray(o.ownedTrails) && typeof o.trail === 'string' && PAID_TRAILS[o.trail] && !o.ownedTrails.includes(o.trail)) o.trail = 'spark';
  return ch;
}

export class SaveVault extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.init();
  }
  private init(): void {
    const sql = this.ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, ver INTEGER NOT NULL, d BLOB, z INTEGER NOT NULL, n INTEGER NOT NULL, t INTEGER NOT NULL, at INTEGER NOT NULL, day INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID`);
    sql.exec(`CREATE TABLE IF NOT EXISTS hist (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL, d BLOB NOT NULL, z INTEGER NOT NULL, n INTEGER NOT NULL, t INTEGER NOT NULL, at INTEGER NOT NULL, why TEXT NOT NULL)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS hist_k ON hist(k, id)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID`);
  }
  private meta(k: string): string | undefined {
    return this.ctx.storage.sql.exec<{ v: string }>('SELECT v FROM meta WHERE k = ?', k).toArray()[0]?.v;
  }
  private setMeta(k: string, v: string | number): void {
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, String(v));
  }

  heads(): VaultHead[] {
    return this.ctx.storage.sql
      .exec<{ k: string; ver: number; del: number; t: number }>('SELECT k, ver, d IS NULL AS del, t FROM kv')
      .toArray()
      .map((r) => ({ k: r.k, v: r.ver, t: r.t, ...(r.del ? { del: 1 as const } : {}) }));
  }

  /** Lê chaves até ~1,5 MB por resposta; o app pede o resto de novo. */
  read(keys: string[]): { k: string; v: number; z: number; t: number; d: Uint8Array | null }[] {
    const out: { k: string; v: number; z: number; t: number; d: Uint8Array | null }[] = [];
    let n = 0;
    for (const k of keys.slice(0, KEYS_MAX)) {
      const r = this.ctx.storage.sql.exec<Row>('SELECT * FROM kv WHERE k = ?', k).toArray()[0];
      if (!r) continue;
      if (n && n + r.n > 1_500_000) break;
      n += r.n;
      out.push({ k, v: r.ver, z: r.z, t: r.t, d: r.d ? new Uint8Array(r.d) : null });
    }
    return out;
  }

  private archive(r: Row, why: string): void {
    if (!r.d) return;
    const sql = this.ctx.storage.sql;
    sql.exec('INSERT INTO hist (k, d, z, n, t, at, why) VALUES (?, ?, ?, ?, ?, ?, ?)', r.k, r.d, r.z, r.n, r.t, Date.now(), why);
    // no máx. HIST_PER_KEY por chave: saem primeiro as cópias "do dia" (as de conflito/apagado valem mais)
    const rows = sql.exec<{ id: number; why: string }>('SELECT id, why FROM hist WHERE k = ? ORDER BY id', r.k).toArray();
    while (rows.length > HIST_PER_KEY) {
      const i = Math.max(0, rows.findIndex((x) => x.why === 'day'));
      sql.exec('DELETE FROM hist WHERE id = ?', rows[i].id);
      rows.splice(i, 1);
    }
    let total = sql.exec<{ s: number }>('SELECT COALESCE(SUM(n), 0) AS s FROM hist').one().s;
    if (total > HIST_BYTES)
      for (const h of sql.exec<{ id: number; n: number }>("SELECT id, n FROM hist ORDER BY CASE why WHEN 'day' THEN 0 ELSE 1 END, id").toArray()) {
        if (total <= HIST_BYTES) break;
        sql.exec('DELETE FROM hist WHERE id = ?', h.id);
        total -= h.n;
      }
  }

  /** Gemas: gastar é livre; ganhar tem teto (o que o servidor deu/vendeu + uma folga por dia de jogo). */
  private capGems(n: number, granted: number): number {
    const now = Date.now();
    const last = this.meta('g');
    if (last === undefined) {
      // 1ª vez (conta antiga): aceita o que já existe até uma quantia sensata
      const v = Math.min(n, 5000 + granted);
      this.setMeta('g', v), this.setMeta('gb', 2000), this.setMeta('gt', now), this.setMeta('gg', granted);
      return v;
    }
    let bucket = Math.min(4000, Number(this.meta('gb') ?? 0) + ((now - Number(this.meta('gt') ?? now)) / DAY) * 500);
    bucket += Math.max(0, granted - Number(this.meta('gg') ?? 0));
    const g = Number(last);
    let v = n;
    if (n > g) {
      const up = Math.min(n - g, Math.floor(bucket));
      v = g + up;
      bucket -= up;
    }
    this.setMeta('g', v), this.setMeta('gb', bucket), this.setMeta('gt', now), this.setMeta('gg', Math.max(granted, Number(this.meta('gg') ?? 0)));
    return v;
  }

  async push(items: PushIn[], ent: Entitlements): Promise<PushResult[]> {
    // descompacta antes da parte síncrona (não há await entre conferir a versão e gravar)
    const main = new Map<PushIn, Record<string, unknown> | null>();
    for (const it of items)
      if (it.k === MAIN_KEY && it.d) {
        const s = it.z ? await gunzip(it.d) : new TextDecoder().decode(it.d);
        let o: unknown = null;
        try {
          o = JSON.parse(s ?? '');
        } catch {
          /* */
        }
        main.set(it, o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : null);
      }
    const clean = new Map<PushIn, string>();
    for (const [it, o] of main) {
      if (!o) continue;
      const cur = this.ctx.storage.sql.exec<{ ver: number }>('SELECT ver FROM kv WHERE k = ?', it.k).toArray()[0];
      if ((cur?.ver ?? 0) !== it.b) continue; // vai dar conflito: não gasta a folga de gemas
      let ch = stripUnpaid(o, ent, ent.products.filter((p) => p.startsWith('item:')).map((p) => p.slice(5)));
      const g = Math.max(0, Math.floor(Number(o.gems) || 0));
      const v = this.capGems(g, ent.gems);
      if (v !== o.gems) (o.gems = v), (ch = true);
      if (ch) clean.set(it, JSON.stringify(o));
    }
    const packed = new Map<PushIn, Uint8Array>();
    for (const [it, s] of clean) packed.set(it, await gzip(s));

    return this.ctx.storage.transactionSync(() => {
      const sql = this.ctx.storage.sql;
      const now = Date.now();
      const day = Math.floor(now / DAY);
      const st = sql.exec<{ s: number; c: number }>('SELECT COALESCE(SUM(n), 0) AS s, COUNT(*) AS c FROM kv').one();
      let total = st.s;
      let count = st.c;
      const out: PushResult[] = [];
      for (const it of items) {
        const r = sql.exec<Row>('SELECT * FROM kv WHERE k = ?', it.k).toArray()[0];
        const ver = r?.ver ?? 0;
        if (!SAVE_KEY_RE.test(it.k) || (main.has(it) && !main.get(it))) {
          out.push({ k: it.k, ok: false, why: 'bad', v: ver });
          continue;
        }
        const d = packed.get(it) ?? it.d;
        const n = d?.length ?? 0;
        if (n > ITEM_MAX) {
          out.push({ k: it.k, ok: false, why: 'size', v: ver });
          continue;
        }
        if (it.b !== ver) {
          // mesma coisa que já está aqui (a resposta anterior se perdeu)? então está tudo certo
          if (r && same(r.d, d)) out.push({ k: it.k, ok: true, v: ver });
          else out.push({ k: it.k, ok: false, why: 'conflict', v: ver });
          continue;
        }
        if ((!r && count >= KEYS_MAX) || total - (r?.n ?? 0) + n > TOTAL_MAX) {
          out.push({ k: it.k, ok: false, why: 'full', v: ver });
          continue;
        }
        if (r?.d) {
          const why = it.keep ?? (!d ? 'del' : r.n > 400 && n < r.n * 0.6 ? 'drop' : r.day !== day ? 'day' : '');
          if (why) this.archive(r, why);
        }
        if (!r) count++;
        total += n - (r?.n ?? 0);
        sql.exec(
          'INSERT INTO kv (k, ver, d, z, n, t, at, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(k) DO UPDATE SET ver = excluded.ver, d = excluded.d, z = excluded.z, n = excluded.n, t = excluded.t, at = excluded.at, day = excluded.day',
          it.k, ver + 1, d, packed.has(it) ? 1 : it.z, n, Math.min(it.t || now, now + DAY), now, day,
        );
        out.push({ k: it.k, ok: true, v: ver + 1 });
      }
      return out;
    });
  }

  /** Guarda uma cópia avulsa (a versão que perdeu num conflito e só existia no aparelho). */
  stash(k: string, d: Uint8Array, z: 0 | 1, t: number): boolean {
    if (!SAVE_KEY_RE.test(k) || d.length > ITEM_MAX) return false;
    this.archive({ k, ver: 0, d: d.slice().buffer as ArrayBuffer, z, n: d.length, t, at: 0, day: 0 }, 'conflict');
    return true;
  }

  copies(): CopyRow[] {
    return this.ctx.storage.sql.exec<{ id: number; k: string; at: number; t: number; n: number; why: string }>('SELECT id, k, at, t, n, why FROM hist ORDER BY id DESC LIMIT 200').toArray();
  }

  /** Volta uma cópia: a atual vai para as cópias, a escolhida vira a versão nova. */
  revert(id: number): { k: string; v: number } | null {
    return this.ctx.storage.transactionSync(() => {
      const sql = this.ctx.storage.sql;
      const h = sql.exec<{ k: string; d: ArrayBuffer; z: number; n: number; t: number }>('SELECT * FROM hist WHERE id = ?', id).toArray()[0];
      // o save principal tem moedas/gemas: voltar uma cópia dele daria gemas gastas de volta
      if (!h || h.k === MAIN_KEY) return null;
      const r = sql.exec<Row>('SELECT * FROM kv WHERE k = ?', h.k).toArray()[0];
      sql.exec('DELETE FROM hist WHERE id = ?', id);
      if (r) this.archive(r, 'swap');
      const v = (r?.ver ?? 0) + 1;
      const now = Date.now();
      sql.exec('INSERT OR REPLACE INTO kv (k, ver, d, z, n, t, at, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', h.k, v, h.d, h.z, h.n, now, now, Math.floor(now / DAY));
      return { k: h.k, v };
    });
  }

  async wipe(): Promise<void> {
    await this.ctx.storage.deleteAll();
    this.init();
  }
}

function same(a: ArrayBuffer | null, b: Uint8Array | null): boolean {
  if (!a || !b) return !a && !b;
  if (a.byteLength !== b.length) return false;
  const x = new Uint8Array(a);
  for (let i = 0; i < b.length; i++) if (x[i] !== b[i]) return false;
  return true;
}
