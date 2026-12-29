/* OURO TRUCK dentro do Bloop World: Bloops como elenco, moedas, vídeo e amigos do aplicativo. */
import { spend } from '../../core/economy';
import { isIOS, isNative } from '../../core/platform';
import { save } from '../../core/storage';
import { t } from '../../i18n';
import { bloopFace, myFace } from '../../party/face';
import { playingStrip } from '../../party/friends-play';
import { openOnlinePanel } from '../../party/online-panel';
import { outOfQuiet } from '../../pet/notify';
import { ADMOB_REAL, ADMOB_REAL_IOS, ADS_TEST_MODE } from '../../config';
import { rewardedAvailable, showRewarded } from '../../services/ads';
import { me, wsUrl } from '../../social/net';
import { H3I } from '../../ui/hud3d';
import type { Host } from './host';

/** sem anúncio de verdade não há botão de vídeo: o de teste nunca aparece aqui */
const REAL_AD = isNative && !ADS_TEST_MODE && !!(isIOS ? ADMOB_REAL_IOS : ADMOB_REAL).rewarded;

const FACES = ['bloop', 'mint', 'sunny', 'chef', 'bee', 'ocean', 'kitty', 'capy', 'pirate', 'craque', 'robot', 'astro', 'dj', 'fire'];
const IDS = Array.from({ length: 12 }, (_, i) => 7601 + i);
type LN = typeof import('@capacitor/local-notifications').LocalNotifications;
const plugin = async (): Promise<LN | null> => (isNative ? import('@capacitor/local-notifications').then((m) => m.LocalNotifications, () => null) : null);
const remind: Host['remind'] = {
  async ask() {
    const p = await plugin();
    return (await p?.requestPermissions().catch(() => null))?.display === 'granted';
  },
  plan(list) {
    void (async () => {
      const p = await plugin();
      if (!p) return;
      try {
        await p.cancel({ notifications: IDS.map((id) => ({ id })) });
        if (!list.length || (await p.checkPermissions()).display !== 'granted') return;
        await p.createChannel({ id: 'ouro', name: 'Ouro Truck', description: t('ouro.no.ch', 'Viagens dos motoristas'), importance: 3 }).catch(() => {});
        // de noite espera até de manhã
        await p.schedule({ notifications: list.slice(0, IDS.length).map((n, i) => ({ id: IDS[i], title: n.title, body: n.body, channelId: 'ouro', smallIcon: 'ic_stat_bloop', schedule: { at: new Date(outOfQuiet(n.at)), allowWhileIdle: true } })) });
      } catch {
        /* sem permissão ou sem o plugin */
      }
    })();
  },
};
export const bloop: Host = {
  cast: {
    people: FACES.length,
    mine: () => FACES.indexOf(save.skin),
    pick: null,
    me: myFace,
    player: (skin, z) => bloopFace(skin, null, z),
    driver: (n, z) => bloopFace(FACES[n % FACES.length], null, z),
    staff: (r, z) => bloopFace(r === 'mecanico' ? 'robot' : r === 'contador' ? 'ocean' : 'mint', null, z),
  },
  who: async () => {
    const m = await me().catch(() => null);
    return m?.id ? { id: m.id, name: m.name, skin: m.skin } : null;
  },
  ws: wsUrl,
  ad: REAL_AD ? { ready: rewardedAvailable, show: () => showRewarded('ouro') } : null,
  coins: { have: () => save.coins, spend: (n) => spend({ coins: n }), icon: H3I.coin },
  remind,
  friends: { call: () => openOnlinePanel({ tab: 'call', game: 'ouro' }), strip: (el) => playingStrip(el, 'ouro') },
};
