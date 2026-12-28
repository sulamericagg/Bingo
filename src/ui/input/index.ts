/* ============================================================
 *  CAMADA DE ENTRADA (teclado, mouse, controle, toque) — compartilhada pelo Studio e jogos futuros.
 *
 *  `createStudioInput` devolve o InputSource de verdade (contrato em src/studio/play/hooks.ts):
 *  lê os TRÊS aparelhos pela mesma camada dos jogos do hub —
 *    teclado+mouse  teclas remapeáveis (./bindings.ts) + mouse preso no canvas (pointer lock)
 *    controle       Gamepad API (./gamepad.ts): analógicos, gatilhos, botões
 *    toque          o Joystick/LookDrag de src/ui/touch que já estão na tela + botões do HUD
 *                   marcados com `data-in="jump|action|…"` (ou as classes conhecidas do Studio)
 *  Não cria interface nenhuma: quem desenha os botões de toque continua sendo o jogo.
 *
 *  O resto da camada (roteador por jogo, foco, HUD de PC) liga sozinho em ./boot.ts.
 * ============================================================ */
import { EMPTY_FRAME, INPUT_BUTTONS, type InputButton, type InputFrame, type InputMode, type InputSource } from '../../studio/play/hooks';
import { controls } from '../touch/settings';
import { codesOf, type Action } from './bindings';
import { PAD, padHeld } from './gamepad';
import { tryLock } from './lock';
import { onRawKey } from './router';
import { onInputMode, vin } from './state';

export interface StudioInputOptions {
  /** raiz do app (teclas/ponteiro) */
  root: HTMLElement;
  /** canvas do jogo (pointer lock) */
  canvas: HTMLCanvasElement;
}

/** botão lógico do InputSource → ação remapeável do teclado/mouse */
const KEY_ACTION: Partial<Record<InputButton, Action>> = { jump: 'jump', action: 'primary', action2: 'secondary', run: 'run', interact: 'interact', pause: 'pause' };
/** teclas fixas (sem ação remapeável) */
const KEY_FIXED: Partial<Record<InputButton, string[]>> = { photo: ['KeyP'], zoomIn: ['Equal', 'NumpadAdd', 'PageUp'], zoomOut: ['Minus', 'NumpadSubtract', 'PageDown'] };
const PAD_BTN: Record<InputButton, number[]> = {
  jump: [PAD.A],
  action: [PAD.RT],
  action2: [PAD.LT],
  run: [PAD.B, PAD.L3],
  interact: [PAD.X],
  pause: [PAD.START],
  photo: [PAD.Y],
  zoomIn: [PAD.UP],
  zoomOut: [PAD.DOWN],
};
/** botões de toque: `data-in` (qualquer jogo) + os do Studio de hoje */
const TOUCH_SEL: Record<InputButton, string> = {
  jump: '[data-in=jump],[data-act=jump],.bs-jump',
  action: '[data-in=action],[data-act=primary],.bs-actbtn',
  action2: '[data-in=action2],[data-act=secondary]',
  run: '[data-in=run],[data-act=run]',
  interact: '[data-in=interact],[data-act=interact]',
  pause: '[data-in=pause],[data-act=pause]',
  photo: '[data-in=photo],[data-act=photo]',
  zoomIn: '[data-in=zoomIn]',
  zoomOut: '[data-in=zoomOut]',
};
/** olhar pelo analógico direito: "pixels de arrasto" por segundo com o analógico no fim do curso */
const PAD_LOOK = 620;

function editable(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && !!el.tagName && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button)$/.test((el as HTMLInputElement).type)));
}

class StudioInput implements InputSource {
  private on = true;
  private keys = new Set<string>();
  private touch = new Map<number, InputButton>();
  private prevHeld = new Set<InputButton>();
  private mdx = 0;
  private mdy = 0;
  private last = 0;
  private offs: (() => void)[] = [];

  constructor(private o: StudioInputOptions) {
    const w = window;
    const add = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, opt?: AddEventListenerOptions | boolean) => {
      w.addEventListener(t, f, opt);
      this.offs.push(() => w.removeEventListener(t, f, opt));
    };
    // teclas cruas pelo roteador (antes de ele traduzir/consumir a tecla para o HUD do jogo)
    this.offs.push(
      onRawKey((e, down) => {
        if (!down) this.keys.delete(e.code);
        else if (this.on && !editable(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) this.keys.add(e.code);
      }),
    );
    add('blur', () => this.clear());
    add('mousedown', (e) => {
      if (!this.on || !e.isTrusted) return;
      // o clique só vale como ação no canvas do jogo (ou com o mouse já preso nele)
      if (document.pointerLockElement === this.o.canvas || e.target === this.o.canvas) this.keys.add('Mouse' + e.button);
    }, true);
    add('mouseup', (e) => this.keys.delete('Mouse' + e.button), true);
    add('mousemove', (e) => {
      if (!this.on || document.pointerLockElement !== this.o.canvas) return;
      this.mdx += e.movementX || 0;
      this.mdy += e.movementY || 0;
    });
    // botões de toque do HUD (delegado: o jogo pode recriar o HUD à vontade)
    const root = this.o.root;
    const down = (e: PointerEvent) => {
      if (!this.on || e.pointerType === 'mouse') return;
      const t = e.target as Element | null;
      if (!t?.closest) return;
      for (const b of INPUT_BUTTONS) {
        if (t.closest(TOUCH_SEL[b])) {
          this.touch.set(e.pointerId, b);
          return;
        }
      }
    };
    const up = (e: PointerEvent) => this.touch.delete(e.pointerId);
    root.addEventListener('pointerdown', down, true);
    w.addEventListener('pointerup', up, true);
    w.addEventListener('pointercancel', up, true);
    this.offs.push(() => {
      root.removeEventListener('pointerdown', down, true);
      w.removeEventListener('pointerup', up, true);
      w.removeEventListener('pointercancel', up, true);
    });
    vin.taps++;
    this.offs.push(() => {
      vin.taps = Math.max(0, vin.taps - 1);
      if (!vin.taps) vin.tdx = vin.tdy = 0;
    });
  }

  get mode(): InputMode {
    return vin.mode;
  }
  onMode(fn: (m: InputMode) => void): () => void {
    return onInputMode(fn);
  }
  setEnabled(on: boolean): void {
    this.on = on;
    if (!on) this.clear();
  }
  /** prende o mouse no canvas (chame a partir de um clique do jogador; o InputSource entrega `look` daí em diante) */
  lock(): void {
    tryLock(this.o.canvas);
  }
  private clear(): void {
    this.keys.clear();
    this.touch.clear();
    this.prevHeld = new Set();
    this.mdx = this.mdy = 0;
  }
  private key(a: Action): boolean {
    for (const c of codesOf(a)) if (this.keys.has(c)) return true;
    return false;
  }

  read(): InputFrame {
    const now = performance.now();
    const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 1 / 60);
    this.last = now;
    if (!this.on) {
      vin.tdx = vin.tdy = 0;
      return EMPTY_FRAME;
    }
    const m = vin.mode;
    /* andar */
    let x = 0,
      y = 0;
    if (m === 'kbm') {
      x = (this.key('right') ? 1 : 0) - (this.key('left') ? 1 : 0);
      y = (this.key('back') ? 1 : 0) - (this.key('forward') ? 1 : 0);
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
    } else if (m === 'pad') {
      x = vin.lx;
      y = vin.ly;
    } else if (now - vin.joyReadAt < 250) {
      x = vin.jx;
      y = vin.jy;
    }
    /* olhar */
    let dx = 0,
      dy = 0;
    if (m === 'kbm') {
      dx = this.mdx * controls.mouseSens;
      dy = this.mdy * controls.mouseSens;
    } else if (m === 'pad') {
      const mag = Math.min(1, Math.hypot(vin.rx, vin.ry));
      const c = mag > 0 ? Math.pow(mag, 1.7) / mag : 0;
      dx = vin.rx * c * PAD_LOOK * controls.padSens * dt;
      dy = vin.ry * c * PAD_LOOK * 0.7 * controls.padSens * dt;
    } else {
      dx = vin.tdx;
      dy = vin.tdy;
    }
    if (controls.invertY) dy = -dy;
    this.mdx = this.mdy = 0;
    vin.tdx = vin.tdy = 0;
    /* botões */
    const held = new Set<InputButton>();
    if (m === 'kbm') {
      for (const b of INPUT_BUTTONS) {
        const a = KEY_ACTION[b];
        if ((a && this.key(a)) || KEY_FIXED[b]?.some((c) => this.keys.has(c))) held.add(b);
      }
    } else if (m === 'pad') {
      for (const b of INPUT_BUTTONS) if (PAD_BTN[b].some(padHeld)) held.add(b);
    }
    // os botões de toque valem em qualquer modo (tela híbrida: toque + teclado)
    for (const b of this.touch.values()) held.add(b);
    const pressed = new Set<InputButton>();
    for (const b of held) if (!this.prevHeld.has(b)) pressed.add(b);
    this.prevHeld = held;
    return { move: { x, y }, look: { dx, dy }, pressed, held };
  }

  dispose(): void {
    for (const f of this.offs.splice(0)) f();
    this.clear();
    this.on = false;
  }
}

/** Entrada do Studio / jogos da Bloop Engine: teclado+mouse, controle e toque num InputSource só. */
export function createStudioInput(o: StudioInputOptions): InputSource {
  return new StudioInput(o);
}
