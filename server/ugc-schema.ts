/**
 * Tabelas do UgcHub e a passagem das criações antigas para o formato com VERSÕES (docs/LOJA-TV.md, "Versões").
 * Fica fora da classe para o teste rodar a mesma migração num SQLite comum (scripts/test-ugc.mjs).
 * Só acrescenta: nenhuma coluna ou linha antiga é apagada ou renomeada. Pode rodar de novo sem efeito.
 */

interface Sql {
  exec(q: string, ...a: any[]): { toArray(): any[] };
}

/** Colunas de `items` que nasceram com as versões. */
const NEW_COLS: Record<string, string> = {
  /** código curto que se digita para abrir (8 letras/números) — só criações */
  code: `TEXT NOT NULL DEFAULT ''`,
  /** 'public' = aparece quando aprovada; 'private' = só o autor e o ADM */
  vis: `TEXT NOT NULL DEFAULT 'public'`,
  /** versão no ar (0 = nenhuma), última enviada e a que espera revisão (0 = nenhuma) */
  live: 'INTEGER NOT NULL DEFAULT 0',
  lastv: 'INTEGER NOT NULL DEFAULT 0',
  pend: 'INTEGER NOT NULL DEFAULT 0',
  /** idade indicada da versão no ar (0 = todos) */
  age: 'INTEGER NOT NULL DEFAULT 0',
};

export function setupUgc(sql: Sql, newCode: () => string): void {
  sql.exec(`CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, type TEXT NOT NULL, author TEXT NOT NULL, aid TEXT NOT NULL, aname TEXT NOT NULL, title TEXT NOT NULL, descr TEXT NOT NULL, category TEXT NOT NULL, kind TEXT NOT NULL, tags TEXT NOT NULL, meta TEXT NOT NULL, thumbs TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', flags TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL, updated INTEGER NOT NULL, reviewed INTEGER, reviewer TEXT NOT NULL DEFAULT '', likes INTEGER NOT NULL DEFAULT 0, uses INTEGER NOT NULL DEFAULT 0, plays INTEGER NOT NULL DEFAULT 0, favs INTEGER NOT NULL DEFAULT 0, reports INTEGER NOT NULL DEFAULT 0)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS items_list ON items(type, status, created)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS items_author ON items(author)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS likes (id TEXT NOT NULL, pid TEXT NOT NULL, onn INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (id, pid)) WITHOUT ROWID`);
  sql.exec(`CREATE TABLE IF NOT EXISTS favs (id TEXT NOT NULL, pid TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (id, pid)) WITHOUT ROWID`);
  sql.exec(`CREATE INDEX IF NOT EXISTS favs_pid ON favs(pid)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS uses (id TEXT NOT NULL, pid TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (id, pid, kind, day)) WITHOUT ROWID`);
  sql.exec(`CREATE TABLE IF NOT EXISTS reports (id TEXT NOT NULL, pid TEXT NOT NULL, reason TEXT NOT NULL, note TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (id, pid)) WITHOUT ROWID`);
  sql.exec(`CREATE TABLE IF NOT EXISTS pubs (pid TEXT NOT NULL, day TEXT NOT NULL, type TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pid, day, type)) WITHOUT ROWID`);
  sql.exec(`CREATE TABLE IF NOT EXISTS earn (pid TEXT PRIMARY KEY, pending INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS earn_day (pid TEXT NOT NULL, day TEXT NOT NULL, id TEXT NOT NULL, coins INTEGER NOT NULL, PRIMARY KEY (pid, day, id)) WITHOUT ROWID`);
  sql.exec(`CREATE TABLE IF NOT EXISTS scores (id TEXT NOT NULL, pid TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, time REAL NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (id, pid)) WITHOUT ROWID`);
  sql.exec(`CREATE TABLE IF NOT EXISTS ubans (pid TEXT PRIMARY KEY, reason TEXT NOT NULL, t INTEGER NOT NULL, by TEXT NOT NULL)`);

  /* ---- versões, respostas da revisão e anexos ---- */
  const have = new Set(sql.exec(`SELECT name FROM pragma_table_info('items')`).toArray().map((r) => String(r.name)));
  for (const [c, def] of Object.entries(NEW_COLS)) if (!have.has(c)) sql.exec(`ALTER TABLE items ADD COLUMN ${c} ${def}`);
  sql.exec(`CREATE UNIQUE INDEX IF NOT EXISTS items_code ON items(code) WHERE code != ''`);
  sql.exec(`CREATE TABLE IF NOT EXISTS versions (id TEXT NOT NULL, v INTEGER NOT NULL, kv TEXT NOT NULL, sum TEXT NOT NULL, title TEXT NOT NULL, descr TEXT NOT NULL, category TEXT NOT NULL, kind TEXT NOT NULL, tags TEXT NOT NULL, meta TEXT NOT NULL, thumbs TEXT NOT NULL, flags TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', reviewed INTEGER, reviewer TEXT NOT NULL DEFAULT '', PRIMARY KEY (id, v)) WITHOUT ROWID`);
  // idade que o ADM confirmou para a versão (-1 = ainda não; vale a que saiu das respostas do autor)
  if (!sql.exec(`SELECT name FROM pragma_table_info('versions') WHERE name = 'age'`).toArray().length) sql.exec('ALTER TABLE versions ADD COLUMN age INTEGER NOT NULL DEFAULT -1');
  // contagens dos itens da equipe (o conteúdo vem no app)
  sql.exec(`CREATE TABLE IF NOT EXISTS team (id TEXT PRIMARY KEY, likes INTEGER NOT NULL DEFAULT 0, uses INTEGER NOT NULL DEFAULT 0, plays INTEGER NOT NULL DEFAULT 0, favs INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID`);
  // o que foi enviado não muda nunca: só o resultado da revisão pode ser atualizado
  sql.exec(`CREATE TRIGGER IF NOT EXISTS versions_fixed BEFORE UPDATE OF id, v, kv, sum, title, descr, category, kind, tags, meta, thumbs, flags, created ON versions BEGIN SELECT RAISE(ABORT, 'versao imutavel'); END`);
  sql.exec(`CREATE TABLE IF NOT EXISTS reviews (rid TEXT PRIMARY KEY, id TEXT NOT NULL, v INTEGER NOT NULL, pid TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL, live INTEGER NOT NULL, by TEXT NOT NULL, t INTEGER NOT NULL, seen INTEGER) WITHOUT ROWID`);
  sql.exec(`CREATE INDEX IF NOT EXISTS reviews_pid ON reviews(pid, t)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS reviews_item ON reviews(id, t)`);
  sql.exec(`CREATE TABLE IF NOT EXISTS atts (aid TEXT PRIMARY KEY, rid TEXT NOT NULL DEFAULT '', id TEXT NOT NULL, v INTEGER NOT NULL, kind TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, by TEXT NOT NULL, t INTEGER NOT NULL) WITHOUT ROWID`);
  sql.exec(`CREATE INDEX IF NOT EXISTS atts_item ON atts(id)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS atts_rid ON atts(rid)`);

  /* ---- criações de antes das versões: o que existe hoje vira a V1 (o conteúdo segue na mesma chave do KV) ---- */
  sql.exec(`INSERT OR IGNORE INTO versions (id, v, kv, sum, title, descr, category, kind, tags, meta, thumbs, flags, created, status, reason, reviewed, reviewer)
    SELECT id, 1, 'ugc:c:' || id, '', title, descr, category, kind, tags, meta, thumbs, flags, updated, CASE WHEN status = 'hidden' THEN 'approved' ELSE status END, CASE WHEN status = 'hidden' THEN '' ELSE reason END, reviewed, reviewer
    FROM items WHERE type = 'criacao' AND lastv = 0`);
  sql.exec(`UPDATE items SET lastv = 1, live = CASE WHEN status IN ('approved', 'hidden') THEN 1 ELSE 0 END, pend = CASE WHEN status = 'pending' THEN 1 ELSE 0 END WHERE type = 'criacao' AND lastv = 0`);
  for (const r of sql.exec(`SELECT id FROM items WHERE type = 'criacao' AND code = ''`).toArray()) sql.exec('UPDATE items SET code = ? WHERE id = ?', freeCode(sql, newCode), r.id);
}

/** Um código que ainda não é de ninguém. */
export function freeCode(sql: Sql, newCode: () => string): string {
  for (;;) {
    const c = newCode();
    if (!sql.exec('SELECT 1 FROM items WHERE code = ?', c).toArray().length) return c;
  }
}
