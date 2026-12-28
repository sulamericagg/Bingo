/**
 * O que vai para a nuvem (docs/CONTA.md, parte 2). Por prefixo: jogo novo que salvar em 'bw-…' já entra sozinho.
 */
import { MAIN_KEY, SAVE_KEY_RE } from '../../shared/account';

const ALLOW = /^(bw-|bo-|bo\.|bs-|cin-|noites-|bloop)/;
const DENY = new RegExp(
  '^(' +
    [
      // identidade e credenciais: têm o próprio caminho
      'bw-acc.*', 'bo-player', 'bo-admin.*', 'bo-flags', 'bo-purchases-reported', 'bo-pass-gift',
      // do aparelho, não do jogador
      'bo-quality.*', 'bo-gfx.*', 'bo-battery', 'bo-bench.*', 'bw-controls.*', 'bw-orient.*', 'bw-portrait3d', 'bw-bugbtn-pos', 'bw-mundo-touch', 'bw-solo',
      // filas, caches e contadores que se refazem
      'bw-ads.*', 'bo-ads.*', 'bo-ad-.*', 'bo-lb', 'bw-feedback.*', 'bw-squad', 'bw-notif', 'bw-fr-seen', 'bw-beta-shake', 'bloop\\.mirror\\..*', 'bw-home-cache.*', 'bw-home-mock.*', 'bloop-home-v1', 'bw-mundo-net-last', 'bw-srv-tab', '.*-corrupt', '.*-thumb', 'bo-cache.*', 'bw-cache.*',
      // privacidade: frases ditas pela criança
      'bw-cavafala-phrase', 'bw-cavafala-learn',
    ].join('|') +
    ')$',
);

export const syncable = (k: string): boolean => ALLOW.test(k) && !DENY.test(k) && SAVE_KEY_RE.test(k);

/** Campos que nunca saem do aparelho (lugar onde a criança anda no Caça Bloop). */
const PRIVATE: Record<string, string[]> = { 'bw-caca': ['anchor', 'joyPos', 'stops', 'done'] };

/** Texto que sobe para a nuvem. */
export function outgoing(k: string, raw: string): string {
  const p = PRIVATE[k];
  if (!p) return raw;
  try {
    const o = JSON.parse(raw);
    for (const f of p) delete o[f];
    return JSON.stringify(o);
  } catch {
    return '{}';
  }
}
/** Texto que vai para o aparelho: o da nuvem + os campos privados que já estavam aqui. */
export function incoming(k: string, cloud: string, here: string | null): string {
  const p = PRIVATE[k];
  if (!p || !here) return cloud;
  try {
    const o = JSON.parse(cloud);
    const l = JSON.parse(here);
    for (const f of p) if (f in l) o[f] = l[f];
    return JSON.stringify(o);
  } catch {
    return cloud;
  }
}

export { MAIN_KEY };
