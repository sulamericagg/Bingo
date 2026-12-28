/**
 * Rotas /api/account/* e a GUARDA de identidade (identityGuard) que protege todo o resto da API.
 * docs/CONTA.md. Regra da guarda: id com conta só age com o passe dela; id antigo (v1.3.2, sem conta) segue
 * como sempre, até o aparelho dele abrir a versão nova.
 */
import { AUTH_HEADER, AUTH_PARAM, SAVE_KEY_RE, SECRET_RE, DID_RE, MAIN_KEY, type VaultItem } from '../shared/account';
import { CATALOG_SKINS } from '../shared/catalog';
import { productById } from '../src/config';
import { accounts, importKey, readToken, type DevIn, type Fail, type Joined, type PushPrefs, type TokenData } from './account';
import { adminHub } from './admin-hub';
import { hub as friendsHub } from './friends';
import { resetHandle } from './handles';
import { adminRemove } from './leaderboard';
import { KNOWN_ROOMS } from './chat';
import { fcmOn, pushEndpointOk, pushLang, webPushOn } from './push';
import { serverDir } from './servers';
import { getPlayer } from './store';
import { ITEM_MAX, type Entitlements, type PushIn } from './vault';
import { b64url, fromB64url, HttpError, json, PLAYER_ID_RE, readJson } from './util';

const COOKIE = 'bwacc';
const SKINS = new Set(CATALOG_SKINS.map((x) => x.id));
const ipOf = (req: Request) => req.headers.get('cf-connecting-ip') ?? 'local';

/* ============================== passes ============================== */

let key: Promise<CryptoKey> | null = null;
/** A chave fica no AccountHub; cada isolate busca uma vez. */
const signKey = (env: Env): Promise<CryptoKey> =>
  (key ??= accounts(env)
    .signKey()
    .then(importKey)
    .catch((e) => {
      key = null;
      throw e;
    }));

const aliveMem = new Map<string, { ok: boolean; at: number }>();
const boundMem = new Map<string, { ok: boolean; at: number }>();
const ALIVE_MS = 60_000;
const BOUND_MS = 30_000;
function remember(m: Map<string, { ok: boolean; at: number }>, k: string, ok: boolean): boolean {
  if (m.size > 5000) m.clear();
  m.set(k, { ok, at: Date.now() });
  return ok;
}

/** Passe válido (assinatura, prazo e aparelho ainda ligado). `fresh` = sem memória: para as rotas da conta. */
async function tokenOf(env: Env, raw: string | null, fresh = false): Promise<TokenData | null> {
  if (!raw) return null;
  const t = await readToken(await signKey(env), raw);
  if (!t) return null;
  const k = t.a + t.d;
  const m = aliveMem.get(k);
  if (!fresh && m && Date.now() - m.at < ALIVE_MS) return m.ok ? t : null;
  return remember(aliveMem, k, await accounts(env).alive({ a: t.a, d: t.d })) ? t : null;
}
export async function isBound(env: Env, pid: string): Promise<boolean> {
  const m = boundMem.get(pid);
  if (m && Date.now() - m.at < (m.ok ? 5 * 60_000 : BOUND_MS)) return m.ok;
  return remember(boundMem, pid, await accounts(env).isBound(pid));
}

/* ============================== guarda ============================== */

/** corpo máximo que a guarda lê: maior que o de qualquer rota (filme da TV ≈ 3,3 MB) */
const GUARD_MAX = 6 * 1024 * 1024;
const GET_ID = new Set(['/api/friends', '/api/handle/mine', '/api/handles/search', '/api/voo/invites', '/api/mundo/invites', '/api/garimpo/invites', '/api/cava/invites', '/api/raft/invites']);
const GET_PID = new Set(['/api/ugc/mine', '/api/ugc/earnings', '/api/ugc/reviews', '/api/tv/voted']);
/** o id aqui só acrescenta algo (ver o próprio item pendente, amigos primeiro): sem prova, ele é ignorado */
const GET_SOFT: Record<string, string> = { '/api/tv/film': 'pid', '/api/ugc/get': 'pid', '/api/ugc/open': 'pid', '/api/ugc/versions': 'pid', '/api/ugc/review/file': 'pid', '/api/ugc/thumb': 'pid', '/api/ugc/browse': 'pid', '/api/ugc/board': 'pid', '/api/servers/list': 'id' };
/** id opcional, só para contar uso ou assinar o relatório */
const POST_FREE = new Set(['/api/feedback', '/api/ai/story', '/api/ai/pet', '/api/cava/make']);

/** Quem mostrou o passe da conta nesta requisição (guardado aqui, fora dela: ninguém consegue forjar por fora). */
const proven = new WeakMap<Request, string>();
/** Id do jogador PROVADO pelo passe, ou ''. Para o que não basta "saber o id": versões e respostas da revisão. */
export const provenPid = (req: Request): string => proven.get(req) ?? '';

const denied = () => json({ error: 'auth', message: 'Entre de novo na sua conta.' }, 401);

/**
 * Confere quem está falando. Devolve a requisição (sem o passe na URL e com `vp` = jogador provado nos
 * WebSockets) ou a resposta de recusa. O id é lido EXATAMENTE como as rotas leem (JSON.parse + String).
 */
export async function identityGuard(req: Request, env: Env, url: URL): Promise<Request | Response> {
  const who = { pid: '' };
  const r = await guard(req, env, url, who);
  if (r instanceof Request && who.pid) proven.set(r, who.pid);
  return r;
}
async function guard(req: Request, env: Env, url: URL, who: { pid: string }): Promise<Request | Response> {
  const path = url.pathname.replace(/\/+$/, '');
  if (!path.startsWith('/api/') || req.method === 'OPTIONS' || path.startsWith('/api/admin') || path.startsWith('/api/account/')) return req;
  const ws = req.headers.get('upgrade')?.toLowerCase() === 'websocket';
  const raw = req.headers.get(AUTH_HEADER) ?? url.searchParams.get(AUTH_PARAM);
  const dirty = url.searchParams.has(AUTH_PARAM) || url.searchParams.has('vp');
  const me = await tokenOf(env, raw);
  who.pid = me?.p ?? '';
  const allowed = async (pid: string): Promise<boolean> => !PLAYER_ID_RE.test(pid) || me?.p === pid || !(await isBound(env, pid));

  if (ws || dirty) {
    url.searchParams.delete(AUTH_PARAM);
    url.searchParams.delete('vp');
    if (ws) {
      const id = url.searchParams.get('id') ?? '';
      if (id && !(await allowed(id))) return denied();
      if (me) url.searchParams.set('vp', me.p);
    }
    req = new Request(url.toString(), req);
  }
  if (ws) return req;

  if (req.method === 'GET' || req.method === 'HEAD') {
    const soft = GET_SOFT[path];
    if (soft) {
      if (await allowed(url.searchParams.get(soft) ?? '')) return req;
      url.searchParams.delete(soft);
      return new Request(url.toString(), req);
    }
    const k = GET_ID.has(path) || path.startsWith('/api/match/') ? 'id' : GET_PID.has(path) ? 'pid' : '';
    return !k || (await allowed(url.searchParams.get(k) ?? '')) ? req : denied();
  }

  if (POST_FREE.has(path)) return req;
  if (Number(req.headers.get('content-length') ?? 0) > GUARD_MAX) return json({ error: 'too_large' }, 413);
  const text = await req.text();
  if (text.length > GUARD_MAX) return json({ error: 'too_large' }, 413);
  let b: Record<string, unknown> = {};
  try {
    const v = JSON.parse(text || '{}');
    if (v && typeof v === 'object') b = v;
  } catch {
    /* a rota responde 400 */
  }
  const field = path.startsWith('/api/champ/') ? 'pid' : path === '/api/chat/report' ? 'reporter' : 'id';
  if (!(await allowed(String(b[field] ?? '')))) return denied();
  return new Request(req.url, { method: req.method, headers: req.headers, body: text || undefined });
}

/**
 * Para salas que recebem o id na 1ª mensagem do WebSocket (hello). `vp` = valor de ?vp= que a guarda pôs na URL.
 * Uso: `if (!(await helloOk(this.env, vp, id))) return recusa`.
 */
export async function helloOk(env: Env, vp: string | null | undefined, id: string): Promise<boolean> {
  return vp === id || !(await isBound(env, id));
}

/* ============================== rotas ============================== */

const FAIL: Record<Fail['err'], [number, string]> = {
  rate: [429, 'Muitas tentativas. Espere um pouquinho.'],
  wrong: [403, 'Não deu certo. Confira e tente de novo.'],
  taken: [409, 'Este jogador já está em outra conta.'],
  gone: [410, 'Esta conta foi apagada.'],
  bad_device: [400, 'Aparelho inválido.'],
};
const failed = (f: Fail) => json({ error: f.err, message: FAIL[f.err][1], ...(f.wait ? { wait: Math.ceil(f.wait / 1000) } : {}) }, FAIL[f.err][0]);
const isFail = (v: unknown): v is Fail => !!v && typeof v === 'object' && 'err' in v;

const plat = (v: unknown) => String(v ?? 'web').replace(/[^a-z-]/g, '').slice(0, 12) || 'web';
const devIn = (b: Record<string, any>): DevIn => ({ did: String(b.did ?? ''), secret: String(b.secret ?? ''), plat: plat(b.plat) });

function cookieOf(req: Request): { did: string; secret: string } | null {
  const m = /(?:^|;\s*)bwacc=([a-z0-9]{20})\.([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.headers.get('cookie') ?? '');
  return m ? { did: m[1], secret: m[2] } : null;
}
/** Cookie HttpOnly de primeira parte: o Safari apaga o que o JavaScript guarda após 7 dias; este não. */
function setCookie(url: URL, value: string, days = 400): string {
  return `${COOKIE}=${value}; Path=/api/account; Max-Age=${days * 86400}; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}`;
}
/** Só a própria página pode usar o cookie (nada de outro site, nem do app nativo). */
const sameSite = (req: Request, url: URL) => req.headers.get('origin') === url.origin;

function opened(req: Request, url: URL, j: Joined, cred: { did: string; secret: string }, back = false, more: Record<string, unknown> = {}): Response {
  const { aid: _aid, ...out } = j;
  remember(boundMem, j.pid, true);
  return json({ ...out, ...more, ...(back ? { cred } : {}) }, 200, sameSite(req, url) ? { 'set-cookie': setCookie(url, `${cred.did}.${cred.secret}`) } : {});
}

async function entitlements(env: Env, pid: string): Promise<Entitlements> {
  const [e, p] = await Promise.all([adminHub(env).entitlements(pid), getPlayer(env, pid)]);
  return { products: e.products, gems: e.gems, noAds: e.noAds, clubUntil: Math.max(e.subUntil, p?.clubUntil ?? 0) };
}
/**
 * O que o app precisa ao entrar numa conta em aparelho novo: apelido, @ e, se a nuvem ainda não tem o save
 * principal (resgate de quem usava a v1.3.2), um começo com o que o servidor sabe.
 */
async function welcome(env: Env, j: Joined): Promise<Record<string, unknown>> {
  const p = await getPlayer(env, j.pid);
  const out: Record<string, unknown> = { name: p?.name ?? '', handle: p?.handle ?? '' };
  if (!p || (await vault(env, j.aid).heads()).some((h) => h.k === MAIN_KEY && !h.del)) return out;
  const e = await entitlements(env, j.pid);
  const items = e.products.filter((x) => x.startsWith('item:')).map((x) => x.slice(5));
  const defs = e.products.map((x) => productById(x)).filter((d) => !!d);
  const has = (id: string) => e.products.includes(id);
  out.seed = {
    coins: p.coins, gems: Math.min(p.gems, 5000 + e.gems), best: p.best, runs: p.runs,
    ownedSkins: [...new Set(['bloop', 'custom', ...defs.flatMap((d) => (d.skin ? [d.skin] : [])), ...items.filter((x) => SKINS.has(x))])],
    ownedTrails: [...new Set(['spark', ...defs.flatMap((d) => (d.trail ? [d.trail] : [])), ...items.filter((x) => !SKINS.has(x))])],
    noAds: e.noAds || defs.some((d) => d.noAds), coinDoubler: defs.some((d) => d.coinDoubler), starter: has('starter_pack'), vip: has('vip_pack'),
    club: { expires: e.clubUntil, lastRenewGrant: Date.now(), lastDrip: 0 },
  };
  return out;
}
const vault = (env: Env, aid: string) => env.VAULT.get(env.VAULT.idFromName(aid));

const SAVE_BODY = 8 * 1024 * 1024;
async function readBig(req: Request): Promise<Record<string, any>> {
  if (Number(req.headers.get('content-length') ?? 0) > SAVE_BODY) throw new HttpError(413, 'too_large', 'Envio grande demais.');
  const s = await req.text();
  if (s.length > SAVE_BODY) throw new HttpError(413, 'too_large', 'Envio grande demais.');
  try {
    const v = JSON.parse(s);
    if (v && typeof v === 'object') return v;
  } catch {
    /* */
  }
  throw new HttpError(400, 'bad_json', 'JSON inválido');
}
const std = (s: string) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function bytes(v: unknown): Uint8Array | null {
  if (typeof v !== 'string' || v.length > ITEM_MAX * 2) return null;
  try {
    return fromB64url(std(v));
  } catch {
    return null;
  }
}

/** Apaga tudo o que o servidor sabe do jogador. A conta sai primeiro: se algo falhar no meio, ninguém mais entra. */
async function eraseAll(env: Env, aid: string, pid: string): Promise<void> {
  await resetHandle(env, pid).catch((e) => console.error('apagar @', e));
  await accounts(env).remove(aid);
  const tasks: Promise<unknown>[] = [
    vault(env, aid).wipe(),
    friendsHub(env).forget(pid),
    adminHub(env).forget(pid),
    adminRemove(env, pid, false),
    serverDir(env).forget(pid),
    env.TV.get(env.TV.idFromName('main')).forget(pid),
    ...KNOWN_ROOMS.map((r) => env.CHAT.get(env.CHAT.idFromName(r)).remove([], pid)),
    ...['player:', 'prof:', 'ph:', 'home:'].map((k) => env.DATA.delete(k + pid)),
    env.DATA.delete(`home:${pid}:mess`),
    (async () => {
      for (const it of await env.UGC.get(env.UGC.idFromName('hub')).forget(pid)) {
        // criação: todas as versões; os dois: anexos das respostas da revisão
        await Promise.all(it.keys.map((k) => env.DATA.delete(k)));
        if (it.type === 'filme') await env.TV.get(env.TV.idFromName('main')).removeFilm(it.id);
      }
    })(),
  ];
  for (const r of await Promise.allSettled(tasks)) if (r.status === 'rejected') console.error('apagar conta', r.reason);
}

const minute = (v: unknown, d: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1440 ? (v as number) : d);

export async function handleAccount(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/^\/api\/account/, '').replace(/\/+$/, '');
  const route = `${req.method} ${path}`;
  const hub = accounts(env);
  const ip = ipOf(req);

  /* ---- sem passe ---- */
  switch (route) {
    case 'GET /config':
      return json({ web: webPushOn(env) ? env.VAPID_PUBLIC_KEY : '', fcm: fcmOn(env) });
    case 'GET /manifest': {
      // "Adicionar à Tela de Início" no iPhone abre um app com armazenamento novo: a passagem (1 uso, 2 h) leva a conta junto
      const h = /^[A-Z0-9]{24}$/.test(url.searchParams.get('h') ?? '') ? url.searchParams.get('h') : '';
      return new Response(
        JSON.stringify({
          name: 'Bloop World', short_name: 'Bloop World', id: '/', start_url: h ? `/?ligar=${h}` : '/', scope: '/', display: 'fullscreen', orientation: 'portrait', background_color: '#0b0620', theme_color: '#0b0620',
          icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
        }),
        { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } },
      );
    }
    case 'POST /bind': {
      const b = await readJson(req);
      const pid = String(b.pid ?? '');
      if (!PLAYER_ID_RE.test(pid)) throw new HttpError(400, 'bad_id', 'id inválido');
      const d = devIn(b);
      const p = await getPlayer(env, pid);
      const r = await hub.bind(pid, d, Number(b.first) || 0, p?.created ?? null, ip);
      return isFail(r) ? failed(r) : opened(req, url, r, d);
    }
    case 'POST /session': {
      const b = await readJson(req);
      const ck = b.did ? null : sameSite(req, url) ? cookieOf(req) : null;
      const c = ck ?? { did: String(b.did ?? ''), secret: String(b.secret ?? '') };
      if (!DID_RE.test(c.did) || !SECRET_RE.test(c.secret)) return json({ error: 'none' }, 200);
      const r = await hub.session(c.did, c.secret, ip);
      if (isFail(r)) {
        const res = failed(r);
        if (ck && r.err === 'wrong') res.headers.set('set-cookie', setCookie(url, '', 0));
        return res;
      }
      return opened(req, url, r, c, !!ck);
    }
    case 'POST /recover': {
      const b = await readJson(req);
      const d = devIn(b);
      const r = await hub.recover(b.pics, d, ip);
      return isFail(r) ? failed(r) : opened(req, url, r, d, false, await welcome(env, r));
    }
    case 'POST /link/use': {
      const b = await readJson(req);
      const d = devIn(b);
      const r = await hub.useLink(b.pics ? { pics: b.pics } : { token: String(b.token ?? '') }, d, ip);
      return isFail(r) ? failed(r) : opened(req, url, r, d, false, await welcome(env, r));
    }
  }

  /* ---- com passe (conferido na hora: aparelho desligado não entra mais) ---- */
  const me = await tokenOf(env, req.headers.get(AUTH_HEADER), true);
  if (!me) return denied();
  switch (route) {
    case 'POST /code': {
      const r = await hub.newCode(me.a);
      return isFail(r) ? failed(r) : json({ pics: r });
    }
    case 'POST /link': {
      const r = await hub.newLink(me.a, (await readJson(req)).kind === 'home' ? 'home' : 'dev');
      return isFail(r) ? failed(r) : json(r);
    }
    case 'GET /devices': {
      const [list, meRec] = await Promise.all([hub.devices(me.a), hub.pushOf(me.d)]);
      // o did não sai: um número curto basta para desligar
      return json({ devices: list.map((d, i) => ({ n: i, plat: d.plat, seen: d.seen, created: d.created, ...(d.did === me.d ? { me: true } : {}) })), push: meRec });
    }
    case 'POST /unlink':
      return json({ ok: true, n: await hub.unlink(me.a, me.d) });
    case 'POST /leave':
      await hub.leave(me.d);
      aliveMem.delete(me.a + me.d);
      return json({ ok: true }, 200, sameSite(req, url) ? { 'set-cookie': setCookie(url, '', 0) } : {});
    case 'POST /delete': {
      if ((await readJson(req)).sure !== true) throw new HttpError(400, 'confirm', 'Falta confirmar.');
      await eraseAll(env, me.a, me.p);
      aliveMem.delete(me.a + me.d);
      return json({ ok: true }, 200, sameSite(req, url) ? { 'set-cookie': setCookie(url, '', 0) } : {});
    }

    /* saves */
    case 'GET /save/heads':
      return json({ heads: await vault(env, me.a).heads() });
    case 'POST /save/pull': {
      const b = await readJson(req);
      const keys = Array.isArray(b.keys) ? b.keys.map(String).filter((k) => SAVE_KEY_RE.test(k)) : [];
      const items = await vault(env, me.a).read(keys);
      return json({ items: items.map((x) => ({ k: x.k, v: x.v, z: x.z, t: x.t, d: x.d ? b64url(x.d) : null })) });
    }
    case 'POST /save/push': {
      if (!(await adminHub(env).rate('save:' + me.a, 60, 60_000))) return failed({ err: 'rate', wait: 60_000 });
      const b = await readBig(req);
      const items: PushIn[] = [];
      for (const x of (Array.isArray(b.items) ? b.items.slice(0, 100) : []) as VaultItem[]) {
        const d = x.d === null ? null : bytes(x.d);
        if (x.d !== null && !d) {
          items.push({ k: '', b: 0, d: null, z: 0, t: 0 });
          continue;
        }
        items.push({ k: String(x.k), b: Math.max(0, Math.floor(Number(x.b)) || 0), d, z: x.z ? 1 : 0, t: Math.max(0, Math.floor(Number(x.t)) || 0), ...(x.keep === 'conflict' || x.keep === 'drop' ? { keep: x.keep } : {}) });
      }
      return json({ results: await vault(env, me.a).push(items, await entitlements(env, me.p)) });
    }
    case 'POST /save/stash': {
      if (!(await adminHub(env).rate('stash:' + me.a, 40, 3600_000))) return failed({ err: 'rate', wait: 600_000 });
      const b = await readBig(req);
      const d = bytes(b.d);
      return json({ ok: !!d && (await vault(env, me.a).stash(String(b.k), d, b.z ? 1 : 0, Number(b.t) || Date.now())) });
    }
    case 'GET /save/copies':
      return json({ copies: await vault(env, me.a).copies() });
    case 'POST /save/revert': {
      const r = await vault(env, me.a).revert(Number((await readJson(req)).id) || 0);
      return r ? json({ ok: true, ...r }) : json({ error: 'not_found' }, 404);
    }

    /* avisos */
    case 'POST /push': {
      const b = await readJson(req);
      if (b.off) {
        await hub.pushOff(me.d);
        return json({ ok: true });
      }
      const kind = b.kind === 'fcm' ? 'fcm' : 'web';
      const endpoint = String(b.endpoint ?? '');
      const p256dh = String(b.p256dh ?? '');
      const auth = String(b.auth ?? '');
      if (kind === 'web' ? !webPushOn(env) || !pushEndpointOk(env, endpoint) || !/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(auth) : !fcmOn(env) || !/^[\w:.-]{20,400}$/.test(endpoint)) throw new HttpError(400, 'bad_push', 'Avisos indisponíveis.');
      const prefs: PushPrefs = { from: minute(b.from, 21 * 60), to: minute(b.to, 8 * 60), tz: Math.max(-840, Math.min(840, Math.round(Number(b.tz)) || 0)), dnd: Math.max(0, Math.min(Date.now() + 366 * 86_400_000, Number(b.dnd) || 0)) };
      await hub.pushSet(me.a, me.d, { kind, endpoint, p256dh: kind === 'web' ? p256dh : '', auth: kind === 'web' ? auth : '', lang: pushLang(b.lang) }, prefs);
      return json({ ok: true });
    }
  }
  return json({ error: 'not_found', message: 'Rota não encontrada' }, 404);
}
