/* ============================================================
 *  BLOOP STUDIO — códigos, versões, respostas da revisão e ADM (cliente).
 *  Leve (sem three.js): o sino do hub também usa. Regras e permissões são do
 *  SERVIDOR (server/ugc.ts, server/ugc-admin.ts); aqui só se pergunta e mostra.
 * ============================================================ */
import type { UgcFile, UgcReviewNote, UgcVersionInfo } from '../../shared/ugc';
import { apiBase, ensurePlayer } from '../services/leaderboard';
import { controls } from '../ui/touch/settings';
import type { GameMeta, Look } from './format';
import type { StoreListing } from './store-api';

export type { UgcFile, UgcReviewNote, UgcVersionInfo } from '../../shared/ugc';

export class ApiErr extends Error {
  constructor(
    public status: number,
    public code: string,
    msg: string,
  ) {
    super(msg);
  }
}

async function send(path: string, init: RequestInit = {}, ms = 12_000): Promise<Response> {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), ms);
  let r: Response;
  try {
    r = await fetch(`${apiBase()}/api${path}`, { ...init, signal: c.signal });
  } catch {
    throw new ApiErr(0, 'offline', '');
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok) {
    const j = (await r.json().catch(() => null)) as { error?: string; message?: string } | null;
    throw new ApiErr(r.status, j?.error ?? 'http', j?.message ?? '');
  }
  return r;
}
const asJson = async <T>(p: Promise<Response>): Promise<T> => (await p).json() as Promise<T>;
const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const e = encodeURIComponent;
const pid = async (): Promise<string> => (await ensurePlayer(1500)).id;

/* ---------------- jogador ---------------- */

/**
 * Até que idade indicada mostrar, pela faixa escolhida nos Ajustes; sem escolha, só o que é para todos.
 * Vai só este teto em cada pedido da Loja: a idade não vai e o servidor não guarda nada.
 */
export const ageCap = (): number => ({ '': 0, a5: 0, a7: 7, a10: 10, a13: 13, adult: 13 })[controls.age];

export interface Opened {
  listing: StoreListing;
  creation: unknown;
  v: number;
  /** só para o ADM */
  live?: number;
}
export const openCode = async (code: string): Promise<Opened> => asJson(send(`/ugc/open?code=${e(code)}&ate=${ageCap()}&pid=${e(await pid())}`));
export const openVersion = async (id: string, v = 0): Promise<Opened> => asJson(send(`/ugc/get?id=${e(id)}${v ? '&v=' + v : ''}&ate=${ageCap()}&pid=${e(await pid())}`));
export interface Versions {
  code: string;
  vis: 'public' | 'private';
  live: number;
  items: UgcVersionInfo[];
}
export const myVersions = async (id: string): Promise<Versions> => asJson(send(`/ugc/versions?id=${e(id)}&pid=${e(await pid())}`));
export const setVisibility = async (item: string, vis: 'public' | 'private'): Promise<void> => void (await send('/ugc/visibility', post({ id: await pid(), item, vis })));
export const myReviews = async (): Promise<UgcReviewNote[]> => (await asJson<{ items: UgcReviewNote[] }>(send(`/ugc/reviews?pid=${e(await pid())}`))).items;
export const okReview = async (rid: string): Promise<void> => void (await send('/ugc/reviews/ok', post({ id: await pid(), rid })));
/** Foto/vídeo da resposta: exige o passe, então vem por fetch e vira um endereço local (quem chama libera). */
export const reviewFile = async (f: UgcFile): Promise<string> => URL.createObjectURL(await (await send(`/ugc/review/file?f=${e(f.id)}&pid=${e(await pid())}`, {}, 60_000)).blob());

/* ---------------- ADM (dono e moderadores) ---------------- */

/** mesma chave do painel /admin: quem já entrou lá, no mesmo navegador, não digita de novo */
const TOKEN = 'bo-admin-token';
let tok = '';
export function admToken(): string {
  if (tok) return tok;
  try {
    tok = localStorage.getItem(TOKEN) ?? '';
  } catch {
    /* */
  }
  return tok;
}
export function admLogout(): void {
  tok = '';
  try {
    localStorage.removeItem(TOKEN);
  } catch {
    /* */
  }
}
export async function admLogin(who: string, password: string): Promise<void> {
  const r = await asJson<{ token: string }>(send('/admin/login', post({ who, password })));
  tok = r.token;
  try {
    localStorage.setItem(TOKEN, tok);
  } catch {
    /* fica só nesta abertura */
  }
}
async function adm(path: string, init: RequestInit = {}, ms?: number): Promise<Response> {
  try {
    return await send('/admin/ugc' + path, { ...init, headers: { ...(init.headers as Record<string, string>), authorization: 'Bearer ' + admToken() } }, ms);
  } catch (x) {
    if (x instanceof ApiErr && x.status === 401) admLogout();
    throw x;
  }
}

export interface AdmRow {
  id: string;
  type: 'criacao' | 'filme';
  code: string;
  v: number;
  live: number;
  pend: number;
  lastv: number;
  title: string;
  descr: string;
  status: string;
  itemStatus: string;
  vis: string;
  reason: string;
  thumbs: string[];
  aname: string;
  flags: string[];
  reports: number;
  updated: number;
  /** idade indicada: a confirmada ou a que saiu das respostas do autor */
  age: number;
  meta?: { parts?: number; age?: number; look?: Look; game?: GameMeta };
}
export interface AdmHistory {
  rid: string;
  v: number;
  status: string;
  reason: string;
  live: number;
  by: string;
  t: number;
  seen: number | null;
  files: UgcFile[];
}
export interface AdmItem extends AdmRow {
  versions: UgcVersionInfo[];
  history: AdmHistory[];
}
export const admQueue = async (status: string): Promise<AdmRow[]> => (await asJson<{ items: AdmRow[] }>(adm(`/queue?type=criacao&limit=60&status=${e(status)}`))).items;
export const admItem = async (id: string, v = 0): Promise<AdmItem> => (await asJson<{ item: AdmItem }>(adm(`/item/${e(id)}${v ? '?v=' + v : ''}`))).item;
export const admOpen = (q: { code: string } | { id: string; v: number }): Promise<Opened> => asJson(adm('/open?' + ('code' in q ? 'code=' + e(q.code) : `id=${e(q.id)}&v=${q.v}`)));
export const admUpload = async (id: string, v: number, b: Blob): Promise<UgcFile> => (await asJson<{ file: UgcFile }>(adm(`/item/${e(id)}/file?v=${v}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: b }, 120_000))).file;
export const admFile = async (id: string): Promise<string> => URL.createObjectURL(await (await adm('/file/' + e(id), {}, 60_000)).blob());
export const admReview = (id: string, q: { v: number; status: 'approved' | 'rejected' | 'hidden'; reason: string; attach?: string[]; back?: number; age?: number }): Promise<{ live: number }> => asJson(adm(`/item/${e(id)}/review`, post(q)));
