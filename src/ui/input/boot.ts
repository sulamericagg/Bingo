/* ============================================================
 *  Liga a camada de entrada inteira (uma chamada só, em src/main.ts):
 *  roteador (teclado, mouse, controle, foco) + ergonomia por idade + HUD do modo PC/controle.
 * ============================================================ */
import { setHapticsMirror } from '../../core/haptics';
import { initPcHud } from '../pc/hud';
import { initAgeAsk } from '../touch/idade';
import { initErgo } from '../touch/ergo';
import { ensureTouchCss } from '../touch/css';
import { padRumble } from './gamepad';
import { navCurrent, navVisible } from '../nav';
import { initRouter, inputDebug } from './router';

let on = false;
export function initInput(): void {
  if (on) return;
  on = true;
  ensureTouchCss();
  initErgo();
  initRouter();
  initPcHud();
  initAgeAsk();
  setHapticsMirror(padRumble); // onde o jogo já vibra o celular, o controle vibra junto
  if (/[?&]debug\b/.test(location.search)) {
    const w = window as unknown as { __input: unknown; __nav: unknown };
    w.__input = inputDebug;
    w.__nav = { current: navCurrent, visible: navVisible };
  }
}
