/* VÍDEO COM PRÊMIO — o encaixe, desligado. Só liga com o bloco real do AdMob (`video` em versao.json) e com o plugin no
 * projeto Android; sem um dos dois, os botões de vídeo do jogo nem aparecem. Nunca há anúncio de teste: o build recusa o
 * bloco de exemplo do Google (scripts/ouro-app/vite.ts). Passo a passo em docs/OURO-APP.md. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useHost } from '../games/ouro/host';

interface Escuta { remove(): Promise<void> }
interface AdMob {
  initialize(o: object): Promise<void>;
  requestConsentInfo(): Promise<{ status: string; isConsentFormAvailable?: boolean; canRequestAds?: boolean }>;
  showConsentForm(): Promise<{ canRequestAds?: boolean }>;
  prepareRewardVideoAd(o: { adId: string }): Promise<unknown>;
  showRewardVideoAd(): Promise<unknown>;
  addListener(ev: string, f: () => void): Promise<Escuta>;
}
const BLOCO = __OURO_VIDEO__;

export async function ligaVideo(): Promise<void> {
  if (!BLOCO || !Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('AdMob')) return;
  const ad = registerPlugin<AdMob>('AdMob');
  let pronto = false;
  const carrega = (): Promise<void> => ad.prepareRewardVideoAd({ adId: BLOCO }).then(() => void (pronto = true), () => void setTimeout(carrega, 60000));
  try {
    await ad.initialize({});
    let c = await ad.requestConsentInfo();
    if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = { ...c, ...(await ad.showConsentForm()) };
    if (c.canRequestAds === false) return;
  } catch {
    return;
  }
  useHost({
    ad: {
      ready: () => pronto,
      // só paga se o AdMob disser que a pessoa viu até o fim
      async show() {
        if (!pronto) return false;
        pronto = false;
        let viu = false;
        const ls: Escuta[] = [];
        try {
          await new Promise<void>((fim, falha) => {
            void (async () => {
              ls.push(await ad.addListener('onRewardedVideoAdReward', () => (viu = true)));
              ls.push(await ad.addListener('onRewardedVideoAdDismissed', () => fim()));
              ls.push(await ad.addListener('onRewardedVideoAdFailedToShow', () => fim()));
              ad.showRewardVideoAd().catch(falha);
            })().catch(falha);
          });
        } catch {
          /* não abriu: sem prêmio */
        }
        for (const l of ls) void l.remove();
        void carrega();
        return viu;
      },
    },
  });
  void carrega();
}
