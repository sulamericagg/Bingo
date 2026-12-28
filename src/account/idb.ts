/** IndexedDB da conta ('bw-account': 2ª cópia da credencial + bases para juntar saves) e acesso às bibliotecas do Studio/Cinema. */

const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));

function open(name: string, ver: number | undefined, up: ((db: IDBDatabase) => void) | null): Promise<IDBDatabase | null> {
  return new Promise((ok) => {
    try {
      const r = indexedDB.open(name, ver);
      let fresh = false;
      r.onupgradeneeded = () => {
        if (up) up(r.result);
        else (fresh = true), r.transaction?.abort(); // só queria ler: não cria o banco vazio de outro módulo
      };
      r.onsuccess = () => ok(fresh ? null : r.result);
      r.onerror = () => ok(null);
      r.onblocked = () => ok(null);
      setTimeout(() => ok(null), 3000);
    } catch {
      ok(null);
    }
  });
}

let own: Promise<IDBDatabase | null> | null = null;
const acc = () => (own ??= open('bw-account', 1, (d) => d.createObjectStore('kv')));

export async function idbGet<T>(k: string): Promise<T | undefined> {
  try {
    const d = await acc();
    return d ? await req<T>(d.transaction('kv').objectStore('kv').get(k)) : undefined;
  } catch {
    return undefined;
  }
}
export async function idbSet(k: string, v: unknown): Promise<void> {
  try {
    const d = await acc();
    if (!d) return;
    const s = d.transaction('kv', 'readwrite').objectStore('kv');
    await (v === undefined ? req(s.delete(k)) : req(s.put(v, k)));
  } catch {
    /* privado/cheio: a cópia do localStorage e o cookie seguram */
  }
}
/** Some com as bases (trocou de conta), mantém a credencial. */
export async function idbDropBases(): Promise<void> {
  try {
    const d = await acc();
    if (d) await req(d.transaction('kv', 'readwrite').objectStore('kv').delete(IDBKeyRange.bound('b:', 'b:\uffff')));
  } catch {
    /* */
  }
}

/* ---------------- bibliotecas (Studio e Cinema) ---------------- */

/** 'db:studio:<id>' ↔ linha do banco. As vozes gravadas ('clips') ficam de fora de propósito. */
const LIBS: Record<string, { db: string; store: string; up: (d: IDBDatabase) => void }> = {
  // mesmos esquemas de src/studio/library.ts e src/cinema/store.ts (versão 1)
  studio: {
    db: 'bloop-studio',
    store: 'mine',
    up: (d) => {
      d.createObjectStore('mine', { keyPath: 'id' });
      d.createObjectStore('cache', { keyPath: 'id' });
    },
  },
  cinema: {
    db: 'bloop-cinema',
    store: 'projects',
    up: (d) => {
      d.createObjectStore('projects', { keyPath: 'id' });
      d.createObjectStore('clips', { keyPath: 'id' }).createIndex('pid', 'pid');
    },
  },
};
export const DB_KEY = /^db:(studio|cinema):([\w.\-]{1,80})$/;

async function lib<T>(name: string, mode: IDBTransactionMode, create: boolean, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const L = LIBS[name];
  const d = await open(L.db, create ? 1 : undefined, create ? L.up : null);
  if (!d) return undefined;
  try {
    return await req(fn(d.transaction(L.store, mode).objectStore(L.store)));
  } catch {
    return undefined;
  } finally {
    d.close();
  }
}
export async function libKeys(): Promise<string[]> {
  const out: string[] = [];
  for (const n of Object.keys(LIBS)) for (const id of (await lib(n, 'readonly', false, (s) => s.getAllKeys())) ?? []) if (DB_KEY.test(`db:${n}:${String(id)}`)) out.push(`db:${n}:${String(id)}`);
  return out;
}
export async function libGet(k: string): Promise<string | null> {
  const m = DB_KEY.exec(k);
  const r = m && (await lib(m[1], 'readonly', false, (s) => s.get(m[2])));
  if (!r) return null;
  try {
    return JSON.stringify(r);
  } catch {
    return null;
  }
}
export async function libPut(k: string, raw: string | null): Promise<void> {
  const m = DB_KEY.exec(k);
  if (!m) return;
  if (raw === null) await lib(m[1], 'readwrite', false, (s) => s.delete(m[2]) as IDBRequest<unknown>);
  else await lib(m[1], 'readwrite', true, (s) => s.put(JSON.parse(raw)) as IDBRequest<unknown>);
}
/** Avisa quando o Studio/Cinema gravam ou apagam uma criação (sem mexer no código deles). */
export function watchLibs(onChange: (k: string, gone: boolean) => void): void {
  if (typeof IDBObjectStore === 'undefined') return;
  const P = IDBObjectStore.prototype;
  const nameOf = (s: IDBObjectStore) => Object.keys(LIBS).find((n) => LIBS[n].db === s.transaction.db.name && LIBS[n].store === s.name);
  const put = P.put;
  const del = P.delete;
  P.put = function (this: IDBObjectStore, ...a: Parameters<typeof put>) {
    const r = put.apply(this, a);
    const n = nameOf(this);
    if (n) onChange(`db:${n}:${String((a[0] as { id?: unknown })?.id)}`, false);
    return r;
  };
  P.delete = function (this: IDBObjectStore, q: IDBValidKey | IDBKeyRange) {
    const r = del.call(this, q);
    const n = nameOf(this);
    if (n && typeof q === 'string') onChange(`db:${n}:${q}`, true);
    return r;
  };
}
