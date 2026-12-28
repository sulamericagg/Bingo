/**
 * Avisos de convite. Web Push no navegador e no iPhone (só com o jogo na Tela de Início, regra da Apple);
 * no Android nativo usa o Firebase SE o plugin e o google-services.json existirem (docs/CONTA.md).
 */
import { isAndroid, isNative } from '../core/platform';
import { getLang } from '../i18n';
import { call, isFail, isStandalone, lsGet, lsSet } from './session';

const K = 'bw-acc-push';
export interface PushState {
  on: boolean;
  /** silêncio das 21h às 8h (hora daqui) */
  sleep: boolean;
  /** não perturbe até (ms) */
  dnd: number;
  /** última vez que o servidor recebeu isto */
  at?: number;
}
export const pushState = (): PushState => {
  try {
    return { on: false, sleep: true, dnd: 0, ...JSON.parse(lsGet(K) ?? '{}') };
  } catch {
    return { on: false, sleep: true, dnd: 0 };
  }
};
const store = (s: PushState) => lsSet(K, JSON.stringify(s));

export type PushCan = 'no' | 'home' | 'blocked' | 'yes';
const isIPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let cfg: { web: string; fcm: boolean } | null = null;

interface FcmPlugin {
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  addListener(ev: string, f: (x: { value?: string }) => void): Promise<{ remove(): void }>;
}
async function fcm(): Promise<FcmPlugin | null> {
  if (!isNative || !isAndroid) return null;
  const { Capacitor, registerPlugin } = await import('@capacitor/core');
  return Capacitor.isPluginAvailable('PushNotifications') ? registerPlugin<FcmPlugin>('PushNotifications') : null;
}

/** Dá para ligar os avisos aqui? 'home' = iPhone que precisa ir para a Tela de Início antes. */
export async function pushCan(): Promise<PushCan> {
  if (!cfg) {
    const c = await call<{ web: string; fcm: boolean }>('/config');
    if (isFail(c)) return 'no';
    cfg = c;
  }
  if (isNative) return cfg.fcm && (await fcm()) ? 'yes' : 'no';
  if (!cfg.web) return 'no';
  if (isIPhone && !isStandalone()) return 'home';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'no';
  return Notification.permission === 'denied' ? 'blocked' : 'yes';
}

const mins = { from: 21 * 60, to: 8 * 60 };
const prefs = (s: PushState) => ({ from: s.sleep ? mins.from : 0, to: s.sleep ? mins.to : 0, tz: -new Date().getTimezoneOffset(), dnd: s.dnd, lang: getLang() });

async function endpoint(): Promise<Record<string, unknown> | null> {
  if (isNative) {
    const p = await fcm();
    if (!p || (await p.requestPermissions()).receive !== 'granted') return null;
    return new Promise((ok) => {
      void p.addListener('registration', (x) => ok(x.value ? { kind: 'fcm', endpoint: x.value } : null));
      void p.addListener('registrationError', () => ok(null));
      void p.register();
      setTimeout(() => ok(null), 15_000);
    });
  }
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(cfg!.web.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let sub = await reg.pushManager.getSubscription();
  const old = sub?.options.applicationServerKey;
  if (sub && old && String(new Uint8Array(old)) !== String(key)) await sub.unsubscribe(), (sub = null); // chave do servidor trocada
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  return { kind: 'web', endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth };
}

/** Liga/desliga ou muda as preferências. Chamar a partir de um toque (o navegador exige). */
export async function setPush(s: PushState): Promise<boolean> {
  try {
    if (!s.on) {
      store(s);
      return !isFail(await call('/push', { off: true }));
    }
    if (!isNative && (await Notification.requestPermission()) !== 'granted') return false;
    const e = await endpoint();
    if (!e || isFail(await call('/push', { ...e, ...prefs(s) }))) return false;
    store({ ...s, at: Date.now() });
    return true;
  } catch {
    return false;
  }
}
/** O endereço do aviso pode mudar sozinho e a conta pode ter trocado: refaz 1 vez por dia. */
export async function refreshPush(): Promise<void> {
  const s = pushState();
  if (s.on && Date.now() - (s.at ?? 0) > 86_400_000 && (await pushCan()) === 'yes' && (isNative || Notification.permission === 'granted')) await setPush(s);
}
export const forcePushRefresh = (): void => {
  const s = pushState();
  if (s.on) store({ ...s, at: 0 });
};
