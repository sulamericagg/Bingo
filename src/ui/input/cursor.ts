/* ============================================================
 *  CURSOR DO CONTROLE — para jogos de apontar/arrastar (pintar, montar, quebra-cabeça, mapa):
 *  o analógico esquerdo (ou o direcional) move um cursor na tela; A/✕ (ou RT) = apertar/arrastar.
 *  Gera eventos de ponteiro/mouse sintéticos no elemento embaixo do cursor, então qualquer tela
 *  feita para toque funciona no controle sem mudar o jogo.
 * ============================================================ */
import { synthDispatch } from './synth';
import { vin } from './state';

let el: HTMLDivElement | null = null;
let x = -1;
let y = -1;
let on = false;
let downEl: Element | null = null;
let downX = 0;
let downY = 0;
let hover: Element | null = null;

const SVG = `<svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true"><path d="M6 3l19 11-8 2.4L21 26l-4.4 2-4-9.4L6 24z" fill="#fff" stroke="#2a0b5c" stroke-width="2.6" stroke-linejoin="round"/></svg>`;

function ensure(): HTMLDivElement {
  if (!el) {
    el = document.createElement('div');
    el.className = 'in-cursor';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = SVG;
    document.body.appendChild(el);
  }
  return el;
}

function init(type: string, buttons: number): PointerEventInit {
  return { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons, clientX: x, clientY: y, screenX: x, screenY: y, view: window };
}
function under(): Element | null {
  const e = ensure();
  e.style.visibility = 'hidden';
  const t = document.elementFromPoint(x, y);
  e.style.visibility = '';
  return t;
}
function send(t: Element | null, type: 'pointerdown' | 'pointermove' | 'pointerup', buttons: number): void {
  if (!t) return;
  synthDispatch(t, new PointerEvent(type, init(type, buttons)));
  const m = type === 'pointerdown' ? 'mousedown' : type === 'pointerup' ? 'mouseup' : 'mousemove';
  t.dispatchEvent(new MouseEvent(m, { bubbles: true, cancelable: true, composed: true, button: 0, buttons, clientX: x, clientY: y, screenX: x, screenY: y, view: window }));
}

export function cursorOn(): boolean {
  return on;
}

/** Liga/desliga e move o cursor (1× por quadro com controle). `sx, sy` = analógico −1..1 (y para baixo +). */
export function cursorFrame(active: boolean, sx: number, sy: number, dt: number): void {
  if (active !== on) {
    on = active;
    vin.cursor = active;
    const e = ensure();
    e.classList.toggle('on', active);
    if (active && x < 0) {
      x = innerWidth / 2;
      y = innerHeight / 2;
    }
    if (!active && downEl) cursorPress(false);
  }
  if (!on) return;
  const m = Math.hypot(sx, sy);
  if (m > 0.01) {
    // lento perto do centro (precisão para desenhar), rápido no fim do curso
    const sp = Math.min(innerWidth, innerHeight) * (0.35 + 1.5 * m * m);
    x = Math.max(2, Math.min(innerWidth - 2, x + (sx / m) * m * sp * dt));
    y = Math.max(2, Math.min(innerHeight - 2, y + (sy / m) * m * sp * dt));
    const t = downEl ?? under();
    if (t !== hover && !downEl) hover = t;
    send(t, 'pointermove', downEl ? 1 : 0);
  }
  ensure().style.transform = `translate(${x}px,${y}px)`;
}

/** Apertar/soltar no ponto do cursor. */
export function cursorPress(down: boolean): void {
  if (!on && down) return;
  if (down) {
    if (downEl) return;
    downEl = under();
    downX = x;
    downY = y;
    ensure().classList.add('down');
    send(downEl, 'pointerdown', 1);
  } else if (downEl) {
    const t = downEl;
    downEl = null;
    ensure().classList.remove('down');
    send(t, 'pointerup', 0);
    const up = under();
    // clique só se soltou no mesmo lugar (arrasto não é clique)
    if (up && (t === up || t.contains(up) || up.contains(t)) && Math.hypot(x - downX, y - downY) < 14) t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, button: 0, clientX: x, clientY: y, view: window }));
  }
}

/** Posição atual (para os testes). */
export function cursorPos(): { x: number; y: number } {
  return { x, y };
}
