/**
 * AVISOS fora do jogo (convites e resposta da revisão do Estúdio): Web Push (navegador e iPhone na Tela de Início) e FCM (app Android).
 * Desligado enquanto os segredos não existirem — docs/CONTA.md, "Avisos". Nunca lança erro.
 *
 * O texto é montado AQUI, com frase fixa + apelido já moderado: ninguém escreve mensagem livre num aviso.
 */
import { accounts, type PushSub } from './account';
import { safeName } from './moderation';
import { b64url, cleanName, fromB64url } from './util';

const te = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;
const cat = (...a: Uint8Array[]): Bytes => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) o.set(x, i), (i += x.length);
  return o;
};

/** Serviços de push dos navegadores. Só estes: senão o Worker viraria um robô de requisições (SSRF). */
const HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9.-]+\.push\.apple\.com$/, /^[a-z0-9.-]+\.notify\.windows\.com$/];
export function pushEndpointOk(env: Env, raw: string): boolean {
  if (raw.length > 1000) return false;
  try {
    const u = new URL(raw);
    if (env.PUSH_TEST_ORIGIN && u.origin === env.PUSH_TEST_ORIGIN) return true;
    return u.protocol === 'https:' && !u.port && !u.username && HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

export const webPushOn = (env: Env): boolean => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
export const fcmOn = (env: Env): boolean => !!env.FCM_SERVICE_ACCOUNT;

const TEXT: Record<string, [string, string]> = {
  pt: ['{n} te chamou!', 'Toque para brincar junto.'],
  en: ['{n} invited you!', 'Tap to play together.'],
  es: ['¡{n} te invitó!', 'Toca para jugar juntos.'],
  de: ['{n} lädt dich ein!', 'Tippe, um mitzuspielen.'],
  fr: ['{n} t’invite !', 'Touche pour jouer ensemble.'],
  it: ['{n} ti ha invitato!', 'Tocca per giocare insieme.'],
  ja: ['{n}さんからおさそい！', 'タップしていっしょにあそぼう。'],
  ko: ['{n} 님이 초대했어요!', '눌러서 같이 놀아요.'],
  ru: ['{n} зовёт тебя играть!', 'Нажми, чтобы играть вместе.'],
  tr: ['{n} seni çağırdı!', 'Birlikte oynamak için dokun.'],
  id: ['{n} mengajakmu!', 'Ketuk untuk main bareng.'],
  zh: ['{n} 邀请你！', '点一下，一起玩。'],
};
export const pushLang = (v: unknown): string => (TEXT[String(v)] ? String(v) : 'pt');

/* ---------------- Web Push (RFC 8291 + VAPID) ---------------- */

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', ikm as Bytes, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as Bytes, info: info as Bytes }, k, len * 8));
}
async function encrypt(sub: PushSub, text: string): Promise<Bytes> {
  const ua = fromB64url(sub.p256dh) as Bytes;
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const pub = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm, pair.privateKey, 256));
  const ikm = await hkdf(fromB64url(sub.auth), ecdh, cat(te.encode('WebPush: info\0'), ua, pub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(te.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, ct);
}
async function vapid(env: Env, endpoint: string): Promise<string> {
  const pub = fromB64url(env.VAPID_PUBLIC_KEY!);
  const jwk: JsonWebKey = { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), d: env.VAPID_PRIVATE_KEY!, ext: true };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o: unknown) => b64url(te.encode(JSON.stringify(o)));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 11 * 3600, sub: env.VAPID_SUBJECT || 'https://bloop-orbit.dkrossoficial.workers.dev' })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(body));
  return `vapid t=${body}.${b64url(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}
/** true = a inscrição morreu (o aparelho desinstalou ou tirou a permissão). */
async function sendWeb(env: Env, s: PushSub, text: string): Promise<boolean> {
  if (!pushEndpointOk(env, s.endpoint)) return true;
  const r = await fetch(s.endpoint, {
    method: 'POST',
    redirect: 'manual',
    headers: { authorization: await vapid(env, s.endpoint), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '1200', urgency: 'high' },
    body: await encrypt(s, text),
  });
  return r.status === 404 || r.status === 410;
}

/* ---------------- FCM (Android) ---------------- */

let fcmTok: { t: string; exp: number } | null = null;
async function fcmToken(sa: { client_email: string; private_key: string }): Promise<string> {
  if (fcmTok && fcmTok.exp > Date.now() + 60_000) return fcmTok.t;
  const der = fromB64url(sa.private_key.replace(/-----[^-]+-----|\s/g, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) as Bytes;
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const part = (o: unknown) => b64url(te.encode(JSON.stringify(o)));
  const aud = 'https://oauth2.googleapis.com/token';
  const body = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud, iat: now, exp: now + 3600 })}`;
  const jwt = `${body}.${b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, te.encode(body)))}`;
  const r = await fetch(aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  const j = (await r.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error('fcm token ' + r.status);
  fcmTok = { t: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return fcmTok.t;
}
async function sendFcm(env: Env, s: PushSub, title: string, body: string, url: string, tag: string): Promise<boolean> {
  const sa = JSON.parse(env.FCM_SERVICE_ACCOUNT!) as { project_id: string; client_email: string; private_key: string };
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + (await fcmToken(sa)), 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token: s.endpoint, notification: { title, body }, data: { url }, android: { priority: 'high', ttl: '1200s', notification: { tag } } } }),
  });
  return r.status === 404;
}

/* ---------------- convite ---------------- */

const LINK: Record<string, [string, RegExp]> = { voo: ['voo', /^[A-Z0-9]{5}$/], garimpo: ['garimpo', /^[A-Z0-9]{5}$/], cava: ['cava', /^[A-Z0-9]{5}$/], mundo: ['mundo', /^[A-Z0-9]{6}$/] };

async function deliver(env: Env, subs: PushSub[], texts: Record<string, [string, string]>, url: string, tag: string, name = ''): Promise<void> {
  await Promise.all(
    subs.map(async (s) => {
      const [t, b] = texts[pushLang(s.lang)];
      const title = t.replace('{n}', name);
      try {
        const dead = s.kind === 'web' ? webPushOn(env) && (await sendWeb(env, s, JSON.stringify({ t: title, b, u: url }))) : fcmOn(env) && (await sendFcm(env, s, title, b, url, tag));
        if (dead) await accounts(env).pushDrop(s.id);
      } catch (e) {
        console.warn('push falhou', s.kind, String(e).slice(0, 120));
      }
    }),
  );
}

/** Quem chama já conferiu a amizade e os bloqueios. */
export async function notifyInvite(env: Env, from: string, to: string, _kind: string, game?: string, code?: string): Promise<void> {
  try {
    if (!webPushOn(env) && !fcmOn(env)) return;
    const hub = accounts(env);
    const subs = await hub.pushTargets(to, from);
    if (!subs.length) return;
    const prof = await env.DATA.get<{ name?: string }>('prof:' + from, 'json');
    const name = safeName(cleanName(prof?.name) || 'Bloop');
    const l = game ? LINK[game] : undefined;
    const url = l && code && l[1].test(code) ? `./?${l[0]}=${code}` : './';
    await deliver(env, subs, TEXT, url, 'convite', name);
  } catch (e) {
    console.warn('push', String(e).slice(0, 120));
  }
}

/* ---------------- resposta da revisão do Estúdio ---------------- */

/** Frase fixa: o aviso aparece na tela bloqueada, então não diz o motivo nem o nome da criação. */
const REVIEW: Record<string, [string, string]> = {
  pt: ['Sua criação teve resposta!', 'Abra o sino do Bloop World para ver.'],
  en: ['Your creation got an answer!', 'Open the bell in Bloop World to see it.'],
  es: ['¡Tu creación tiene respuesta!', 'Abre la campana de Bloop World para verla.'],
  de: ['Antwort zu deiner Kreation!', 'Öffne die Glocke in Bloop World.'],
  fr: ['Ta création a une réponse !', 'Ouvre la cloche de Bloop World pour la voir.'],
  it: ['La tua creazione ha una risposta!', 'Apri la campanella di Bloop World.'],
  ja: ['作品にお返事がとどいたよ！', 'Bloop Worldのベルを見てね。'],
  ko: ['작품에 답이 왔어요!', 'Bloop World의 종을 눌러 보세요.'],
  ru: ['По твоей работе есть ответ!', 'Открой колокольчик в Bloop World.'],
  tr: ['Eserine yanıt geldi!', 'Bloop World’de zile dokun.'],
  id: ['Kreasimu mendapat jawaban!', 'Buka lonceng di Bloop World.'],
  zh: ['你的作品有回复了！', '打开 Bloop World 的铃铛查看。'],
};
/** Respeita dormir, "não perturbe" e o limite por hora, como os convites. */
export async function notifyReview(env: Env, author: string, item: string): Promise<void> {
  try {
    if (!webPushOn(env) && !fcmOn(env)) return;
    const subs = await accounts(env).pushTargets(author, 'ugc:' + item);
    if (subs.length) await deliver(env, subs, REVIEW, './', 'estudio');
  } catch (e) {
    console.warn('push', String(e).slice(0, 120));
  }
}
