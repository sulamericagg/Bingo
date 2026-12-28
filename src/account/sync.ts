/**
 * Saves na nuvem pela camada compartilhada: nenhum jogo sabe que isto existe (docs/CONTA.md, parte 4).
 *
 *  - Subir: qualquer jogo que grave no localStorage (ou o Studio/Cinema no IndexedDB) marca a chave; o envio
 *    sai compactado ~1 min depois e quando o app vai para segundo plano. Sem internet, fica marcado.
 *  - Baixar e JUNTAR só antes de o jogo abrir (boot.ts) ou numa troca de conta: os jogos guardam o save na
 *    memória, então mexer por baixo deles se perderia.
 */
import type { PushResult, VaultHead } from '../../shared/account';
import { DB_KEY, idbDropBases, idbGet, idbSet, libGet, libKeys, libPut, watchLibs } from './idb';
import { incoming, MAIN_KEY, outgoing, syncable } from './keys';
import { mergeSave } from './merge';
import { call, cred, ensureSession, info, isFail, lsGet, lsSet, rawDel, rawSet } from './session';

const K = 'bw-acc-sync';
interface Known {
  /** versão da nuvem que este aparelho já tem */
  v: number;
  /** impressão do conteúdo naquela versão */
  h: string;
  /** o jogo apagou aqui e a nuvem ainda não sabe */
  del?: 1;
  /** última mudança neste aparelho */
  t?: number;
  /** guardar a versão da nuvem ao subir (resultado de junção) */
  keep?: 1;
}
interface State {
  pid: string;
  k: Record<string, Known>;
  /** última conferência com a nuvem */
  at: number;
  /** outro aparelho mudou algo que também mudou aqui: juntar na próxima abertura */
  behind?: 1;
}
let st: State = read();
function read(): State {
  try {
    const o = JSON.parse(lsGet(K) ?? 'null');
    if (o && typeof o === 'object' && o.k) return o;
  } catch {
    /* */
  }
  return { pid: '', k: {}, at: 0 };
}
const writeState = () => void lsSet(K, JSON.stringify(st));

/** cyrb53: rápido e suficiente para saber "mudou?" */
function hash(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '.' + s.length.toString(36);
}

const isDb = (k: string) => DB_KEY.test(k);
async function localGet(k: string): Promise<string | null> {
  if (isDb(k)) return libGet(k);
  const v = lsGet(k);
  return v === null ? null : outgoing(k, v);
}
async function localPut(k: string, raw: string | null): Promise<boolean> {
  if (isDb(k)) return libPut(k, raw).then(() => true, () => false);
  return lsSet(k, raw === null ? null : incoming(k, raw, lsGet(k)));
}
export function localKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && syncable(k)) out.push(k);
    }
  } catch {
    /* */
  }
  return out;
}

/* ---------------- compactação ---------------- */

const toB64 = (u: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
async function pack(s: string): Promise<{ d: string; z: 0 | 1 }> {
  if (typeof CompressionStream === 'undefined') return { d: toB64(new TextEncoder().encode(s)), z: 0 };
  return { d: toB64(new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())), z: 1 };
}
async function unpack(d: string, z: number): Promise<string | null> {
  try {
    const b = Uint8Array.from(atob(d.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    if (!z) return new TextDecoder().decode(b);
    if (typeof DecompressionStream === 'undefined') return null;
    return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } catch {
    return null;
  }
}

/* ---------------- subir ---------------- */

const dirty = new Set<string>(Object.keys(st.k).filter((k) => st.k[k].t || st.k[k].del));
let frozen = false;
let timer = 0;
let pushing: Promise<boolean> | null = null;
export type CloudState = 'ok' | 'busy' | 'off' | 'full';
let status: CloudState = 'off';
const subs = new Set<(s: CloudState) => void>();
export const cloudState = (): CloudState => (dirty.size && status === 'ok' ? 'busy' : status);
export function onCloud(f: (s: CloudState) => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}
const setStatus = (s: CloudState) => {
  status = s;
  subs.forEach((f) => f(cloudState()));
};

function mark(k: string, gone: boolean): void {
  if (!isDb(k) && !syncable(k)) return;
  const e = st.k[k];
  if (gone && !e?.v) {
    delete st.k[k];
    dirty.delete(k);
    return;
  }
  const n: Known = e ?? { v: 0, h: '' };
  n.t = Date.now();
  if (gone) n.del = 1;
  else delete n.del;
  st.k[k] = n;
  if (gone || !dirty.has(k)) writeState(); // o que falta subir sobrevive a fechar o app
  dirty.add(k);
  timer ||= window.setTimeout(() => ((timer = 0), void pushAll()), 60_000);
}

/** Percebe as gravações de todos os jogos. */
export function watch(): void {
  Storage.prototype.setItem = function (k: string, v: string) {
    if (this !== localStorage) return rawSet.call(this, k, v);
    if (frozen) return;
    rawSet.call(this, k, v); // se lotar, o erro sobe para o jogo como sempre
    mark(String(k), false);
  };
  Storage.prototype.removeItem = function (k: string) {
    if (this !== localStorage) return rawDel.call(this, k);
    if (frozen) return;
    const had = lsGet(String(k)) !== null;
    rawDel.call(this, k);
    if (had) mark(String(k), true);
  };
  watchLibs((k, gone) => !frozen && mark(k, gone));
  // o jogo grava o save principal ao esconder; nós subimos logo depois
  const hide = () => setTimeout(() => void pushAll(true), 0);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && hide());
  window.addEventListener('pagehide', hide);
  window.addEventListener('online', () => void pushAll());
}

/** Marca o que mudou enquanto ninguém olhava (versão antiga, app fechado antes de subir). */
export async function scan(): Promise<void> {
  if (st.pid !== cred?.pid) return;
  for (const k of [...localKeys(), ...(await libKeys())]) {
    if (dirty.has(k)) continue;
    const raw = await localGet(k);
    if (raw !== null && hash(raw) !== st.k[k]?.h) {
      st.k[k] = { t: Date.now(), ...(st.k[k] ?? { v: 0, h: '' }) };
      dirty.add(k);
    }
  }
  for (const [k, e] of Object.entries(st.k)) if (e.del) dirty.add(k);
}

export function pushAll(leaving = false): Promise<boolean> {
  if (frozen) return Promise.resolve(false);
  clearTimeout(timer);
  timer = 0;
  if (pushing) return pushing.then((ok) => (dirty.size && leaving ? pushAll() : ok));
  return (pushing = doPush(leaving).finally(() => (pushing = null)));
}
async function doPush(leaving: boolean): Promise<boolean> {
  if (!cred || !dirty.size) return true;
  if (!(await ensureSession())) return setStatus('off'), false;
  if (st.pid !== cred.pid) return false;
  setStatus('busy');
  let all = true;
  const todo = [...dirty];
  while (todo.length) {
    const items: { k: string; b: number; d: string | null; z: 0 | 1; t: number; keep?: 'conflict' }[] = [];
    const sent = new Map<string, { h: string; raw: string | null }>();
    let size = 0;
    while (todo.length && size < 1_500_000 && items.length < 80) {
      const k = todo.shift()!;
      const e = st.k[k] ?? { v: 0, h: '' };
      const raw = e.del ? null : await localGet(k);
      if (raw === null && !e.del) {
        dirty.delete(k); // sumiu sem o jogo apagar: não é para apagar na nuvem
        continue;
      }
      const h = raw === null ? '' : hash(raw);
      if (raw !== null && h === e.h && !e.keep) {
        dirty.delete(k);
        continue;
      }
      const p = raw === null ? { d: null, z: 0 as const } : await pack(raw);
      size += p.d?.length ?? 0;
      items.push({ k, b: e.v, ...p, t: e.t ?? Date.now(), ...(e.keep ? { keep: 'conflict' as const } : {}) });
      sent.set(k, { h, raw });
      dirty.delete(k); // se mudar durante o envio, volta a ser marcada
    }
    if (!items.length) break;
    const body = { items };
    const r = await call<{ results: PushResult[] }>('/save/push', body, 25_000, leaving && size < 50_000);
    if (isFail(r)) {
      items.forEach((i) => dirty.add(i.k));
      all = false;
      break;
    }
    for (const x of r.results) {
      const s = sent.get(x.k);
      if (!s) continue;
      if (x.ok) {
        if (s.raw === null) st.k[x.k] = { v: x.v, h: '' };
        else {
          st.k[x.k] = { v: x.v, h: s.h, ...(dirty.has(x.k) ? { t: st.k[x.k]?.t } : {}) };
          if (s.raw.length < 200_000) void idbSet('b:' + x.k, s.raw);
        }
      } else if (x.why === 'conflict') st.behind = 1; // outro aparelho subiu antes: junta na próxima abertura
      else if (x.why !== 'bad') all = false;
    }
    if (r.results.some((x) => !x.ok && (x.why === 'full' || x.why === 'size'))) setStatus('full');
    writeState();
  }
  writeState();
  if (all) setStatus('ok');
  else if (status === 'busy') setStatus('off');
  return all;
}

/* ---------------- baixar e juntar (só com o jogo fechado) ---------------- */

export interface PullReport {
  /** baixou do zero (aparelho novo ou apagado) */
  restored: number;
  merged: number;
  copies: number;
}
export const needsPull = (): boolean => st.pid !== cred?.pid || !!st.behind || info.devices > 1 || !lsGet(MAIN_KEY) || Date.now() - st.at > 86_400_000;

/** `until`: tempo máximo antes de o jogo abrir; o que faltar fica para a próxima vez. */
export async function pull(until: number): Promise<PullReport | null> {
  if (!cred || !(await ensureSession())) return null;
  if (st.pid !== cred.pid) {
    st = { pid: cred.pid, k: {}, at: 0 };
    dirty.clear();
    await idbDropBases();
  }
  const left = () => Math.max(500, until - Date.now());
  const h = await call<{ heads: VaultHead[] }>('/save/heads', undefined, left());
  if (isFail(h)) return null;
  const rep: PullReport = { restored: 0, merged: 0, copies: 0 };
  const want: string[] = [];
  let complete = true;
  for (const x of h.heads) {
    const e = st.k[x.k];
    if (!isDb(x.k) && !syncable(x.k)) continue;
    // versão igual, mas o conteúdo sumiu daqui (Safari limpou, usuário apagou os dados): baixa de novo
    const here = e && e.v === x.v ? (isDb(x.k) ? e.del || (await localGet(x.k)) !== null : e.del || lsGet(x.k) !== null) : false;
    if (e && e.v === x.v && (here || x.del)) continue;
    if (x.del) {
      const raw = await localGet(x.k);
      if (raw === null || (e && hash(raw) === e.h)) {
        if (raw !== null) await localPut(x.k, null);
        st.k[x.k] = { v: x.v, h: '' };
      } else st.k[x.k] = { v: x.v, h: '', t: e?.t ?? Date.now() }; // mudou aqui depois: o daqui vale
      continue;
    }
    want.push(x.k);
  }
  // o save principal e os pequenos primeiro; as vagas do Garimpo antes do resumo delas
  const rank = (k: string) => (k === MAIN_KEY ? 0 : k === 'bw-profile-v1' ? 1 : k === 'bw-garimpo' ? 9 : isDb(k) ? 10 : 5);
  want.sort((a, b) => rank(a) - rank(b));
  const winners: Record<number, 'l' | 'c'> = {};
  let todo = want;
  while (todo.length) {
    if (Date.now() > until) {
      complete = false;
      break;
    }
    const r = await call<{ items: { k: string; v: number; z: number; t: number; d: string | null }[] }>('/save/pull', { keys: todo.slice(0, 200) }, left());
    if (isFail(r) || !r.items.length) {
      complete = !isFail(r);
      break;
    }
    const got = new Set(r.items.map((x) => x.k));
    todo = todo.filter((k) => !got.has(k));
    for (const x of r.items) {
      const cloud = x.d === null ? null : await unpack(x.d, x.z);
      if (cloud === null) continue;
      const e = st.k[x.k];
      const here = await localGet(x.k);
      const slot = /^bw-garimpo-(\d)$/.exec(x.k);
      const keepBase = () => cloud.length < 200_000 && idbSet('b:' + x.k, cloud);
      if (here === null || (e && e.h && hash(here) === e.h) || here === cloud) {
        if (slot) winners[Number(slot[1])] = 'c';
        if (here !== cloud && !(await localPut(x.k, cloud))) continue; // sem espaço: tenta na próxima
        if (here === null) rep.restored++;
        st.k[x.k] = { v: x.v, h: hash((await localGet(x.k)) ?? cloud) };
        await keepBase();
        continue;
      }
      // mudou nos dois lugares
      const b = e ? await idbGet<string>('b:' + x.k) : undefined;
      const t = e?.t ?? (e ? Date.now() : 0);
      const m = mergeSave(x.k, b ?? null, { raw: here, t }, { raw: cloud, t: x.t }, x.k === 'bw-garimpo' ? (i) => winners[i] : undefined);
      if (slot) winners[Number(slot[1])] = m.raw === cloud ? 'c' : 'l';
      if (m.lost.includes('local')) {
        const p = await pack(here);
        const s = await call<{ ok: boolean }>('/save/stash', { k: x.k, ...p, t: t || Date.now() }, left());
        if (isFail(s) || !s.ok) {
          complete = false; // não conseguiu guardar a cópia daqui: não mexe em nada ainda
          continue;
        }
        rep.copies++;
      }
      if (!(await localPut(x.k, m.raw))) continue;
      rep.merged++;
      if (m.lost.includes('cloud')) rep.copies++;
      const same = m.raw === cloud;
      st.k[x.k] = { v: x.v, h: hash(cloud), t: Date.now(), ...(m.lost.includes('cloud') ? { keep: 1 } : {}) };
      if (!same) dirty.add(x.k);
      await keepBase();
    }
  }
  if (complete) {
    st.at = Date.now();
    delete st.behind;
  }
  writeState();
  return rep;
}

/** Conta nova neste aparelho: tudo o que está aqui é dela. */
export function claimLocal(): void {
  if (cred && st.pid !== cred.pid) {
    st = st.pid ? { pid: cred.pid, k: {}, at: Date.now() } : { ...st, pid: cred.pid, at: Date.now() };
    writeState();
  }
}
/** Mudou algo na nuvem que este aparelho ainda não viu? */
export async function cloudNewer(): Promise<boolean> {
  if (!cred || info.devices < 2 || !(await ensureSession())) return false;
  const h = await call<{ heads: VaultHead[] }>('/save/heads');
  return !isFail(h) && h.heads.some((x) => (isDb(x.k) || syncable(x.k)) && (st.k[x.k]?.v ?? 0) < x.v);
}

/** A partir daqui o jogo não grava mais nada: a página vai recarregar. */
export const freeze = (): void => void (frozen = true);
/** Antes de trocar de conta: tudo daqui precisa estar na nuvem. Deu certo → o jogo fica congelado. */
export async function flush(): Promise<boolean> {
  frozen = true;
  if (pushing) await pushing;
  await scan();
  if (await doPush(false)) {
    if (!st.behind) return true;
    if ((await pull(Date.now() + 15_000)) && !st.behind && (await doPush(false)) && !st.behind) return true;
  }
  frozen = false;
  return false;
}
export const unfreeze = (): void => void (frozen = false);
/** Tira do aparelho os saves da conta atual (já estão na nuvem dela). */
export async function clearLocal(): Promise<void> {
  frozen = true;
  dirty.clear();
  for (const k of [...localKeys(), 'bw-cavafala-phrase', 'bw-cavafala-learn', 'bloop-home-v1', 'bo-lb', 'bo-flags', 'bo-pass-gift', 'bw-squad', 'bw-fr-seen']) lsSet(k, null);
  for (const k of await libKeys()) await libPut(k, null);
  await idbDropBases();
  st = { pid: cred?.pid ?? '', k: {}, at: 0 };
  writeState();
}
export const seedLocal = (k: string, raw: string): void => {
  if (lsSet(k, raw)) st.k[k] = { v: 0, h: '', t: Date.now() };
  writeState();
};
