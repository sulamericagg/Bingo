/**
 * Quem é este aparelho (docs/CONTA.md, parte 3).
 *
 * A credencial { did, secret } nasce aqui e fica em 3 lugares: localStorage, IndexedDB e (na web) um cookie
 * HttpOnly que só o servidor lê. Qualquer um dos três traz a conta de volta.
 * Este módulo roda ANTES do jogo e não importa nada dele.
 */
import { AUTH_HEADER, AUTH_PARAM, MAIN_KEY, type SessionInfo } from '../../shared/account';
import { ONLINE } from '../config';
import { isAndroid, isNative } from '../core/platform';
import { idbGet, idbSet } from './idb';

export interface Cred {
  did: string;
  secret: string;
  pid: string;
  /** a conta já foi aberta no servidor com esta credencial */
  ok?: boolean;
}
export type Fail = { error: string; wait?: number };
export type Join = SessionInfo & { name?: string; handle?: string; seed?: Record<string, unknown> };

const K_CRED = 'bw-acc';
const K_PREV = 'bw-acc-prev';
const K_PICS = 'bw-acc-pics';
const K_INFO = 'bw-acc-info';
const K_PLAYER = 'bo-player';

/** escrita de verdade: continua valendo quando o resto do jogo está congelado (troca de conta) */
export const rawSet = Storage.prototype.setItem;
export const rawDel = Storage.prototype.removeItem;
export function lsGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
export function lsSet(k: string, v: string | null): boolean {
  try {
    if (v === null) rawDel.call(localStorage, k);
    else rawSet.call(localStorage, k, v);
    return true;
  } catch {
    return false;
  }
}
const lsJson = <T>(k: string): T | null => {
  try {
    return JSON.parse(lsGet(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};

export let cred: Cred | null = null;
/** dados da última sessão (aparelhos, tem figuras…) */
export let info: { devices: number; code: boolean } = { devices: 1, code: false, ...lsJson<object>(K_INFO) };
let token = '';
let exp = 0;

export const base = (): string => (ONLINE.apiBase || (isNative ? ONLINE.nativeApiBase : '')).replace(/\/+$/, '');
export const isStandalone = (): boolean => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const plat = (): string => (isNative ? (isAndroid ? 'android' : 'ios') : /iPhone|iPad/.test(navigator.userAgent) ? 'iphone' : /Android/.test(navigator.userAgent) ? 'android-web' : 'web');

const nativeFetch = window.fetch.bind(window);

export async function call<T>(path: string, body?: unknown, ms = 8000, keep = false): Promise<T | Fail> {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), ms);
  try {
    const r = await nativeFetch(`${base()}/api/account${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { [AUTH_HEADER]: token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: c.signal,
      keepalive: keep,
    });
    const j = await r.json().catch(() => null);
    if (!j || typeof j !== 'object') return { error: 'offline' }; // servidor antigo ou página de erro
    return r.ok ? (j as T) : { error: String(j.error ?? 'http'), wait: j.wait };
  } catch {
    return { error: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}
export const isFail = (v: unknown): v is Fail => !!v && typeof v === 'object' && 'error' in v;

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function newCred(pid: string): Cred {
  const d = crypto.getRandomValues(new Uint8Array(20));
  return { did: [...d].map((x) => 'abcdefghijklmnopqrstuvwxyz012345'[x % 32]).join(''), secret: b64(crypto.getRandomValues(new Uint8Array(32))), pid };
}
export function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const h = [...crypto.getRandomValues(new Uint8Array(16))].map((x, i) => (i === 6 ? (x & 15) | 64 : i === 8 ? (x & 63) | 128 : x).toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const good = (c: Cred | null | undefined): c is Cred => !!c && typeof c.did === 'string' && typeof c.secret === 'string' && typeof c.pid === 'string';

async function keepCred(c: Cred): Promise<void> {
  cred = c;
  lsSet(K_CRED, JSON.stringify(c));
  await idbSet('cred', c);
}
export const localPid = (): string => lsJson<{ id?: string }>(K_PLAYER)?.id ?? '';
/** O resto do jogo lê o id daqui (src/services/online.ts). */
export function setLocalPlayer(id: string): void {
  if (localPid() !== id) lsSet(K_PLAYER, JSON.stringify({ id, name: '' }));
}

/** Credencial guardada (localStorage → IndexedDB). */
export async function loadCred(): Promise<void> {
  const a = lsJson<Cred>(K_CRED);
  if (good(a)) {
    cred = a;
    return;
  }
  const b = await idbGet<Cred>('cred');
  if (good(b)) await keepCred(b);
}

function opened(j: SessionInfo): void {
  token = j.token;
  exp = j.exp;
  info = { devices: j.devices, code: j.code };
  lsSet(K_INFO, JSON.stringify(info));
}
export const setHasCode = (): void => {
  info = { ...info, code: true };
  lsSet(K_INFO, JSON.stringify(info));
};

/** Cookie do servidor: o Safari pode ter apagado todo o resto. */
export async function fromCookie(ms: number): Promise<boolean> {
  if (isNative || base()) return false;
  const j = await call<SessionInfo>('/session', {}, ms);
  if (isFail(j) || !j.cred) return false;
  await keepCred({ ...j.cred, pid: j.pid, ok: true });
  opened(j);
  setLocalPlayer(j.pid);
  return true;
}

let opening: Promise<boolean> | null = null;
/**
 * Garante um passe. Sem conta ainda: abre uma com o id que o aparelho já usa (é assim que as contas antigas,
 * que eram só um apelido, migram sozinhas).
 */
export function ensureSession(force = false, ms = 8000): Promise<boolean> {
  if (!force && token && exp - Date.now() > 60 * 60_000) return Promise.resolve(true);
  return (opening ??= openSession(ms).finally(() => (opening = null)));
}
async function openSession(ms: number): Promise<boolean> {
  if (navigator.onLine === false) return false;
  for (let i = 0; i < 2; i++) {
    if (cred?.ok) {
      const j = await call<SessionInfo>('/session', { did: cred.did, secret: cred.secret }, ms);
      if (!isFail(j)) {
        opened(j);
        setLocalPlayer(j.pid);
        return true;
      }
      if (j.error !== 'wrong') return false;
      // este aparelho foi desligado da conta (ou ela foi apagada): segue como jogador novo, com os saves daqui
      kicked = true;
      cred = null;
      token = '';
      lsSet(K_PICS, null);
    }
    if (!cred) {
      const pid = kicked ? uuid() : localPid() || uuid();
      // grava ANTES de falar com o servidor: se a resposta se perder, a próxima tentativa usa a mesma
      setLocalPlayer(pid);
      await keepCred(newCred(pid));
    }
    const c = cred!;
    const first = Number(lsJson<{ firstSeen?: number }>(MAIN_KEY)?.firstSeen) || Date.now();
    const j = await call<SessionInfo>('/bind', { pid: c.pid, did: c.did, secret: c.secret, plat: plat(), first }, ms);
    if (!isFail(j)) {
      await keepCred({ ...c, ok: true });
      opened(j);
      if (kicked) onKicked?.();
      return true;
    }
    if (j.error !== 'taken' && j.error !== 'gone' && j.error !== 'bad_device') return false;
    // o id já é de outra conta: guarda o antigo (o painel pode devolver) e segue com um novo, sem perder os saves
    lsSet('bw-acc-old', c.pid);
    kicked = true;
    cred = null;
  }
  return false;
}
/** a sessão terminou em outro lugar e este aparelho começou outra conta */
let kicked = false;
let onKicked: (() => void) | null = null;
export const whenKicked = (f: () => void): void => void (onKicked = f);

/** Entra em outra conta (figuras, QR ou código). Quem chama já cuidou dos saves daqui. */
export async function join(how: { pics: number[] } | { token: string }): Promise<{ j: Join; cred: Cred } | Fail> {
  const c = newCred('');
  const path = 'pics' in how && how.pics.length > 6 ? '/recover' : '/link/use';
  const j = await call<Join>(path, { ...how, did: c.did, secret: c.secret, plat: plat() }, 12_000);
  return isFail(j) ? j : { j, cred: { ...c, pid: j.pid, ok: true } };
}
export async function adopt(j: SessionInfo, c: Cred, keepPrev: boolean): Promise<void> {
  if (keepPrev && cred?.ok) lsSet(K_PREV, JSON.stringify({ cred, pics: lsGet(K_PICS) }));
  lsSet(K_PICS, null);
  await keepCred(c);
  opened(j);
  lsSet(K_PLAYER, JSON.stringify({ id: j.pid, name: '' }));
}
export const prevCred = (): { cred: Cred; pics: string | null } | null => {
  const p = lsJson<{ cred: Cred; pics: string | null }>(K_PREV);
  return p && good(p.cred) ? p : null;
};
/** Volta para a conta que estava neste aparelho. */
export async function openPrev(): Promise<{ j: SessionInfo; cred: Cred } | Fail> {
  const p = prevCred();
  if (!p) return { error: 'none' };
  const j = await call<SessionInfo>('/session', { did: p.cred.did, secret: p.cred.secret });
  return isFail(j) ? j : { j, cred: p.cred };
}
export async function forgetCred(): Promise<void> {
  cred = null;
  token = '';
  await idbSet('cred', undefined);
}

export const savedPics = (): number[] | null => lsJson<number[]>(K_PICS);
export const keepPics = (p: number[]): void => void lsSet(K_PICS, JSON.stringify(p));

/* ---------------- passe em todas as chamadas do jogo ---------------- */

/** Coloca o passe nas chamadas à NOSSA api (e só nela), sem mexer em cada módulo que usa fetch/WebSocket. */
export function patchNet(ready: Promise<unknown>): void {
  const root = () => base() || location.origin;
  const mine = (u: URL) => u.origin === new URL(root()).origin && u.pathname.startsWith('/api/') && !u.pathname.startsWith('/api/admin') && !u.pathname.startsWith('/api/account/');
  let done = false;
  void ready.finally(() => (done = true));

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input !== 'string' && !(input instanceof URL)) return nativeFetch(input, init);
    let u: URL;
    try {
      u = new URL(input, location.href);
    } catch {
      return nativeFetch(input, init);
    }
    if (!mine(u)) return nativeFetch(input, init);
    if (!done) await Promise.race([ready, new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
    if (token && exp - Date.now() < 30 * 60_000) void ensureSession();
    const go = () => {
      const h = new Headers(init?.headers);
      if (token) h.set(AUTH_HEADER, token);
      return nativeFetch(input, { ...init, headers: h });
    };
    const r = await go();
    if (r.status !== 401 || !cred) return r;
    const j = (await r.clone().json().catch(() => null)) as { error?: string } | null;
    return j?.error === 'auth' && (await ensureSession(true)) ? go() : r;
  };

  const WS = window.WebSocket;
  window.WebSocket = new Proxy(WS, {
    construct(T, a: [string | URL, (string | string[])?]) {
      try {
        const u = new URL(String(a[0]), location.href);
        const h = new URL(u);
        h.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
        if (token && mine(h)) u.searchParams.set(AUTH_PARAM, token), (a = [u.toString(), a[1]]);
      } catch {
        /* endereço estranho: segue como veio */
      }
      return a[1] === undefined ? new T(a[0]) : new T(a[0], a[1]);
    },
  });
  const tick = () => {
    if (document.visibilityState === 'visible' && cred) void ensureSession();
  };
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('online', tick);
  setInterval(tick, 20 * 60_000);
}
