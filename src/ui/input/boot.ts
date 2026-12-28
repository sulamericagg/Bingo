/* ============================================================
 *  Liga a camada de entrada inteira (uma chamada só, em src/main.ts):
 *  roteador (teclado, mouse, controle, foco) + ergonomia por idade + HUD do modo PC/controle.
 * ============================================================ */
import { setHapticsMirror } from '../../core/haptics';
import { initPcHud } from '../pc/hud';
import { askAge, initAgeAsk } from '../touch/idade';
import { holdRing } from '../touch/ring';
import { setControl, type AgeBand } from '../touch/settings';
import { ergo, initErgo } from '../touch/ergo';
import { ensureTouchCss } from '../touch/css';
import { padRumble } from './gamepad';
import { createStudioInput } from './index';
import { navCandidates, navCurrent, navVisible } from '../nav';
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
    const w = window as unknown as { __input: unknown; __nav: unknown; __ergo: unknown };
    w.__input = inputDebug;
    (w as unknown as { __mkInput: unknown }).__mkInput = createStudioInput;
    w.__nav = { current: navCurrent, visible: navVisible, cands: navCandidates };
    w.__ergo = {
      get: ergo,
      setAge: (b: AgeBand) => {
        setControl('age', b);
        setControl('ageAsked', true);
      },
      ring: holdRing,
      ask: askAge,
    };
  }
}
