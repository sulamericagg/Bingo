/* ============================================================
 *  BLOOP AUDIO — cola com o app (UM lugar só):
 *  - jogo abriu (bus 'game-launch') → pacote de sons + tema musical + ambiente do jogo
 *  - voltou ao hub ('host-close' / 'hub-show') → pacote/tema do hub, ambiente desliga
 *  - quando a música sai de cena e volta: lugares.ts (só início, sala e abertura; jogando, nunca)
 *  - fim de partida ('run-end') → camada de vitória por alguns compassos
 *  - destrava o áudio no 1º toque; sliders Volume/Música/Efeitos nos Ajustes
 * ============================================================ */
import { bus } from '../core/events';
import { engine } from './engine';
import { getPack, setActivePack, preloadPack } from './sound';
import { music } from './music';
import { ambience } from './ambience';
import { mountMixSliders } from './settings-ui';
import { vigiarLugares } from './lugares';
import { ouvinte } from './escuta';
import './packs';

let hostOpen = false;
let current = 'hub';
/** jogo aberto pelo hub: três cartas usam o mesmo pacote ('pink'), mas cada uma tem a sua música */
let card: string | null = null;
/** tema da tela de início de quem não tem um no pacote (sem pacote, trilha própria, ou pacote dividido) */
const TEMA: Record<string, string> = {
  ouro: 'ouro', mundo: 'mundo', jangada: 'jangada', anomalias: 'anomalias', mercadinho: 'mercadinho', fabrica: 'pinkFactory', cinema: 'tv', band: 'band', race: 'orbit',
};

/** entra no "modo" de um jogo: sons, música e ambiente dele (jogo sem pacote: sons base, sem música do app) */
export function enterGame(id: string): void {
  current = id;
  ouvinte.em('fora');
  const p = getPack(id);
  setActivePack(p ? id : 'base');
  const own = TEMA[card ?? id] ?? TEMA[id];
  music.play(own ?? (p ? (p.theme === undefined ? 'hub' : p.theme) : null));
  if (p?.amb) void ambience.start(id);
  else ambience.stop();
}
export function enterHub(): void {
  current = 'hub';
  card = null;
  ouvinte.em('fora');
  setActivePack('hub');
  music.play('hub');
  ambience.stop();
}
export const currentGame = () => current;

if (typeof window !== 'undefined') {
  bus.on('game-launch', (id: string) => {
    card = id;
    enterGame(id);
  });
  bus.on('host-open', () => (hostOpen = true));
  bus.on('host-close', () => {
    hostOpen = false;
    enterHub();
  });
  bus.on('hub-show', () => {
    if (!hostOpen && current !== 'hub') enterHub();
  });
  bus.on('run-end', (r: { won?: boolean }) => {
    if (r?.won === false) return;
    music.setState('victory', { bars: 4 });
  });
  setActivePack('hub');
  music.play('hub');
  engine.bindUnlock();
  vigiarLugares();
  engine.onReady(() => {
    void preloadPack('base').then(() => preloadPack(current));
  });
  const mount = () => mountMixSliders();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else queueMicrotask(mount);
  bus.on('lang', () => mountMixSliders(true));
}
