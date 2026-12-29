/* No lugar do que é do Bloop World (carteira, anúncios, lobby, grupo, amigos, servidor): aqui o jogo roda sozinho e sem internet.
 * Os tipos vêm dos arquivos de verdade: se lá mudar a assinatura, o tsc avisa aqui. */
import type * as Economy from '../../core/economy';
import type * as Registry from '../../hub/registry';
import type * as Contract from '../../party/contract';
import type * as Face from '../../party/face';
import type * as PartyHud from '../../party/hud';
import type * as Join from '../../party/join';
import type * as Relay from '../../party/relay';
import type * as Breaks from '../../services/adbreaks';
import type * as Ads from '../../services/ads';
import type * as Board from '../../services/leaderboard';
import type * as Net from '../../social/net';

/* carteira */
export const addCoins: typeof Economy.addCoins = () => {};
export const spend: typeof Economy.spend = () => false;
/* lobby */
export const reportRun: typeof Registry.reportRun = () => {};
/* anúncios: desligados nesta versão (docs/OURO-APP.md) */
export const canOfferRewarded: typeof Breaks.canOfferRewarded = () => false;
export const offerRewarded: typeof Breaks.offerRewarded = () => Promise.resolve(false);
export const rewardedAvailable: typeof Ads.rewardedAvailable = () => false;
export const showRewarded: typeof Ads.showRewarded = () => Promise.resolve(false);
/* grupo e servidor */
export const partySeat: typeof Contract.partySeat = () => null;
export const consumePartySeat: typeof Contract.consumePartySeat = () => {};
export const linkState: typeof PartyHud.linkState = () => {};
export const reportPlaying: typeof Join.reportPlaying = () => {};
export const stopPlaying: typeof Join.stopPlaying = () => {};
export const openOwned: typeof Relay.openOwned = () => Promise.reject(new Error('offline'));
export const displayName: typeof Board.displayName = () => '';
export const me: typeof Net.me = () => Promise.resolve({ id: '', name: '', skin: '' });

/* rosto do jogador: silhueta de motorista, até entrar o elenco de verdade */
export const myFace: typeof Face.myFace = (size = 64) => {
  const c = document.createElement('canvas');
  const k = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(size * k);
  const x = c.getContext('2d')!;
  x.scale((size * k) / 40, (size * k) / 40);
  const p = (d: string, f: string) => ((x.fillStyle = f), x.fill(new Path2D(d)));
  p('M0 0h40v40H0z', '#3a2c17');
  p('M4 41c1-10 7-13 16-13s15 3 16 13z', '#2f4d68');
  p('M16 24h8v7a4 4 0 0 1-8 0z', '#c98f62');
  p('M12 17a8 9.500 0 0 0 16 0c0-7-3-9-8-9s-8 2-8 9z', '#d9a06b');
  p('M11 13C11.500 6.500 15.500 4.500 20 4.500s8.500 2 9 8.500z', '#d99a1c');
  p('M10 12.500h21.500c1 1.600-1 2.200-3 2.200H12c-1.500 0-2.500-.8-2-2.200z', '#a86c0c');
  return c;
};
