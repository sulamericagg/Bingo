/* ============================================================
 *  ROTEADOR DE ENTRADA — liga teclado, mouse e controle aos jogos SEM mexer neles:
 *
 *    tecla / botão do mouse / botão do controle
 *        → ação lógica (./bindings.ts, remapeável; ./gamepad.ts)
 *        → "nativo" do jogo aberto (./gamemap.ts): tecla que o jogo já escuta ou botão do HUD dele
 *
 *  Analógicos e mouse preso entram pelo `vin` (./state.ts) e são lidos pelo Joystick/LookDrag de
 *  src/ui/touch. Fora de jogo (ou com menu por cima — ./context.ts) setas/direcional/analógico
 *  navegam o foco (src/ui/nav). Também decide o modo: toque ⇄ teclado+mouse ⇄ controle, pelo
 *  último evento REAL (isTrusted) de cada aparelho.
 * ============================================================ */
import { synthDispatch } from './synth';
import { bus } from '../../core/events';
import { navActivate, navCurrent, navCycle, navEnsure, navMove, navNativeKey, navReset, navShow, navVisible, pressElement, type NavDir } from '../nav';
import { ACTIONS, MOUSE_L, actionOf, keyOfCode, type Action } from './bindings';
import { holdMenu, inPlay, playElement } from './context';
import { cursorFrame, cursorOn, cursorPress } from './cursor';
import { gameMap, type GameMap, type Native } from './gamemap';
import { PAD, PAD_ACTIONS, initGamepad } from './gamepad';
import { initLock, lockTick, tryLock } from './lock';
import { setInputMode, vin } from './state';

type Res = { k: 'key'; code: string } | { k: 'el'; el: HTMLElement } | { k: 'pass' } | { k: 'fn'; up(): void };

const ACTION_SET: ReadonlySet<string> = new Set(ACTIONS);
const held = new Map<string, Res>();
let game = '';
let hotIdx = 0;
/** "modo HUD" do controle (R3): o foco anda pelos botões do jogo sem pausar */
let hudNav = false;
let slowAt = 0;
let capture: ((code: string) => void) | null = null;

export interface RouterHooks {
  /** lista de jogadores (Tab / Select) quando o jogo não tem a sua */
  players?: (on: boolean) => void;
  /** ~8×/s fora do modo toque: jogo valendo?, mapa do jogo, jogo 3D de olhar? */
  hud?: (s: { game: string; play: boolean; map: GameMap; look3d: boolean; hudNav: boolean }) => void;
  /** texto de "clique para mirar" */
  clickHint?: () => string;
}
const hooks: RouterHooks = {};
export function setRouterHooks(h: RouterHooks): void {
  Object.assign(hooks, h);
}

/** id do jogo aberto no hub ('' = nenhum) */
export function currentGame(): string {
  return game;
}

/* ------------------------------ util ------------------------------ */

function editable(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') return !/^(checkbox|radio|range|button|submit|color|file)$/.test((el as HTMLInputElement).type);
  return false;
}
function root(): ParentNode {
  return (game && document.querySelector('#game-host .gh-root')) || document;
}
function shownEl(el: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled || !el.getClientRects().length) return false;
  return getComputedStyle(el).visibility !== 'hidden';
}
function findEl(sel: string): HTMLElement | null {
  let list: NodeListOf<HTMLElement>;
  try {
    list = root().querySelectorAll<HTMLElement>(sel);
  } catch {
    return null;
  }
  for (let i = 0; i < list.length; i++) if (shownEl(list[i])) return list[i];
  return null;
}
function slots(m: GameMap): HTMLElement[] {
  if (!m.hot) return [];
  try {
    return [...root().querySelectorAll<HTMLElement>(m.hot.sel)].filter(shownEl);
  } catch {
    return [];
  }
}

function resolve(a: Action | Native): Res | null {
  let list: (Native | null | undefined)[];
  if (typeof a === 'string' && ACTION_SET.has(a)) {
    const v = gameMap(game).acts?.[a as Action];
    list = Array.isArray(v) ? v : [v];
  } else list = [a as Native];
  for (const n of list) {
    if (!n) continue;
    if (n === 'pass') return { k: 'pass' };
    if (typeof n === 'string') return { k: 'key', code: n };
    const el = findEl(n.sel);
    if (el) return { k: 'el', el };
  }
  return null;
}

function synthKey(type: 'keydown' | 'keyup', code: string): void {
  const e = new KeyboardEvent(type, { code, key: keyOfCode(code), bubbles: true, cancelable: true, composed: true, shiftKey: type === 'keydown' && code.startsWith('Shift') });
  document.body.dispatchEvent(e);
}
function pulseKey(code: string): void {
  synthKey('keydown', code);
  synthKey('keyup', code);
}
/** clique sintético no centro da tela (controle em jogo que age no clique do mouse) */
function centerClick(down: boolean): void {
  const el = playElement();
  if (!el) return;
  const x = innerWidth / 2,
    y = innerHeight / 2;
  const o = { bubbles: true, cancelable: true, composed: true, button: 0, buttons: down ? 1 : 0, clientX: x, clientY: y, view: window };
  synthDispatch(el, new PointerEvent(down ? 'pointerdown' : 'pointerup', { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
  el.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', o));
  if (!down) el.dispatchEvent(new MouseEvent('click', o));
}

function fire(r: Res, down: boolean, src: string): void {
  if (r.k === 'key') synthKey(down ? 'keydown' : 'keyup', r.code);
  else if (r.k === 'el') {
    if (r.el.isConnected) pressElement(r.el, down ? 'down' : 'up');
  } else if (r.k === 'pass') {
    if (src[0] !== 'm') centerClick(down); // o mouse de verdade já chega ao jogo
  } else if (!down) r.up();
}

function hotStep(d: number): void {
  const m = gameMap(game);
  const s = slots(m);
  if (s.length) {
    const i = s.findIndex((x) => x.matches(m.hot!.on));
    hotIdx = ((i < 0 ? 0 : i + d) + s.length) % s.length;
    pressElement(s[hotIdx]);
    return;
  }
  hotIdx = (hotIdx + d + 9) % 9;
  const r = resolve(('hot' + (hotIdx + 1)) as Action);
  if (r?.k === 'key') pulseKey(r.code);
}

/** Aperta uma ação lógica (ou um nativo direto). `src` identifica quem segura (tecla/botão). */
function press(src: string, a: Action | Native): void {
  if (held.has(src)) return;
  if (a === 'hotNext' || a === 'hotPrev') {
    hotStep(a === 'hotNext' ? 1 : -1);
    return;
  }
  const m = gameMap(game);
  if (a === 'players' && !m.acts?.players) {
    held.set(src, { k: 'fn', up: () => hooks.players?.(false) });
    hooks.players?.(true);
    return;
  }
  let r: Res | null = null;
  if (typeof a === 'string' && /^hot[1-9]$/.test(a) && m.hot) {
    const el = slots(m)[+a[3] - 1];
    if (el) r = { k: 'el', el };
  } else r = resolve(a);
  if (!r) return;
  held.set(src, r);
  fire(r, true, src);
}
function release(src: string): void {
  const r = held.get(src);
  if (!r) return;
  held.delete(src);
  fire(r, false, src);
}
function releaseAll(): void {
  for (const src of [...held.keys()]) release(src);
  kb.fill(false);
  vin.kx = vin.ky = 0;
  cursorPress(false);
}

/** "Voltar" universal: o mesmo caminho do botão voltar do Android / Esc (fecha a tela de cima). */
export function inputBack(): void {
  pulseKey('Escape');
}

function look3d(): boolean {
  return performance.now() - vin.lookReadAt < 1500;
}

/* ------------------------------ teclado ------------------------------ */

const kb = [false, false, false, false]; // frente, trás, esquerda, direita
function kbAxis(): void {
  let x = (kb[3] ? 1 : 0) - (kb[2] ? 1 : 0);
  let y = (kb[1] ? 1 : 0) - (kb[0] ? 1 : 0);
  if (x && y) {
    x *= Math.SQRT1_2;
    y *= Math.SQRT1_2;
  }
  vin.kx = x;
  vin.ky = y;
}

const ARROW: Record<string, NavDir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
/** no carrossel do hub ← → trocam de jogo (o hub já faz); o foco volta para o JOGAR do jogo novo */
function hubCarousel(dir: NavDir): boolean {
  if ((dir !== 'left' && dir !== 'right') || !navCurrent()?.matches('.hub-play')) return false;
  // o foco acompanha o jogo novo do centro (o JOGAR antigo continua na tela, de lado)
  window.setTimeout(() => {
    if (navCurrent()?.matches('.hub-card.on .hub-play')) return;
    navReset();
    navEnsure();
  }, 380);
  return true;
}

/** tela sem nenhum botão ("toque para continuar / pular"): confirmar vira um toque no meio da tela */
function menuTap(): void {
  const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2) as HTMLElement | null;
  if (el && el !== document.documentElement) pressElement(el);
}
/** Confirmar em menu (A / ✕): aciona o foco; sem foco mostra o padrão; sem botões, toca no meio. */
function menuConfirm(): void {
  if (navCurrent()) navActivate();
  else if (!navEnsure()) menuTap();
}

function navKey(e: KeyboardEvent): void {
  const dir = ARROW[e.code];
  if (dir) {
    if (hubCarousel(dir)) return;
    if (navMove(dir)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    return;
  }
  if (e.code === 'Tab') {
    e.preventDefault();
    e.stopImmediatePropagation();
    navCycle(e.shiftKey);
    return;
  }
  if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
    if (!navVisible() || !navCurrent()) {
      // Enter sem foco à vista: primeiro mostra onde está o foco (o botão principal da tela); o próximo aciona
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.code !== 'Space' && !e.repeat && tag !== 'BUTTON' && tag !== 'A') {
        if (navEnsure()) {
          e.preventDefault();
          e.stopImmediatePropagation();
        } else menuTap();
      }
      return;
    }
    e.stopImmediatePropagation();
    // lista de escolha com foco: o navegador abre. O resto recebe o toque sintético completo
    // (pointerdown/up + click): botões de `bindButton` não respondem ao "click" nativo do Enter.
    if (navNativeKey() && navCurrent()!.tagName === 'SELECT') return;
    e.preventDefault();
    if (!e.repeat) navActivate();
  }
}

const rawSubs = new Set<(e: KeyboardEvent, down: boolean) => void>();
/** Teclas REAIS antes de qualquer tradução (InputSource do Studio). Devolve "desinscrever". */
export function onRawKey(fn: (e: KeyboardEvent, down: boolean) => void): () => void {
  rawSubs.add(fn);
  return () => rawSubs.delete(fn);
}

function onKey(e: KeyboardEvent): void {
  if (!e.isTrusted) return;
  const down = e.type === 'keydown';
  if (rawSubs.size) rawSubs.forEach((f) => f(e, down));
  const src = 'k' + e.code;
  if (!down && held.has(src)) {
    release(src);
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (capture && down) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const c = capture;
    capture = null;
    c(e.code);
    return;
  }
  if (!down) {
    // teclado-como-analógico: soltar sempre zera, mesmo se um menu abriu no meio
    const i = MOVE.indexOf(actionOf(e.code) as Action);
    if (i >= 0 && kb[i]) {
      kb[i] = false;
      kbAxis();
    }
  }
  if (editable(e.target)) return;
  if (down && vin.mode !== 'kbm' && !/^(Meta|OS|Alt|Control)/.test(e.code)) setInputMode('kbm');
  const play = inPlay() && !hudNav;
  if (!play) {
    if (down) navKey(e);
    return;
  }
  const a = actionOf(e.code);
  if (!a) return;
  const m = gameMap(game);
  if (m.raw && a !== 'camera' && a !== 'players') return;
  if (m.kbJoy) {
    // jogo que só anda pelo Joystick da tela: WASD/setas viram o analógico (src/ui/touch/joystick.ts lê `vin.kx/ky`)
    const i = MOVE.indexOf(a);
    if (i >= 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      kb[i] = down;
      kbAxis();
      return;
    }
  }
  // F5 / Tab nunca chegam ao navegador durante o jogo (recarregar a página, tirar o foco)
  const guard = a === 'camera' || a === 'players';
  if (a === 'hotNext' || a === 'hotPrev' || (a === 'players' && !m.acts?.players) || (/^hot[1-9]$/.test(a) && m.hot)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (down && !e.repeat) press(src, a);
    return;
  }
  const r = resolve(a);
  if (!r || r.k === 'pass' || (r.k === 'key' && r.code === e.code)) {
    if (guard) e.preventDefault();
    return; // identidade: o jogo recebe a tecla de verdade
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  if (down && !e.repeat) press(src, a);
}

/* ------------------------------ mouse ------------------------------ */

let mouseTravel = 0;
let mouseTravelAt = 0;
const eaten = new Set<number>();
let eatClickAt = 0;

function onPointer(e: PointerEvent): void {
  if (!e.isTrusted) return;
  const type = e.type;
  if (e.pointerType !== 'mouse') {
    if (type === 'pointerdown' && vin.mode !== 'touch') setInputMode('touch');
    return;
  }
  if (type === 'pointermove') {
    if (vin.mode === 'kbm') {
      if (navVisible() && !vin.locked && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) navShow(false);
      return;
    }
    // mouse mexeu de verdade (não um tremor): passa para teclado+mouse
    const now = performance.now();
    if (now - mouseTravelAt > 600) mouseTravel = 0;
    mouseTravelAt = now;
    mouseTravel += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
    if (mouseTravel > 24) setInputMode('kbm');
    return;
  }
  if (type === 'pointerdown') {
    if (vin.mode !== 'kbm') setInputMode('kbm');
    if (capture) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const c = capture;
      capture = null;
      c('Mouse' + e.button);
      return;
    }
    if (!vin.locked) {
      navShow(false);
      // primeiro clique no jogo 3D: prende o mouse na mira
      const t = e.target as HTMLElement | null;
      if (e.button === 0 && t && !t.closest('button,a,input,select,textarea,label,[role=button]') && inPlay(true) && look3d()) tryLock(playElement());
      return;
    }
  }
  if (!vin.locked) return;
  // mouse preso: botões viram ações
  const src = 'm' + e.button;
  if (type === 'pointerdown') {
    const a = actionOf('Mouse' + e.button);
    const r = a ? resolve(a) : null;
    if (!a || !r || r.k === 'pass') return;
    eaten.add(e.button);
    e.preventDefault();
    e.stopImmediatePropagation();
    press(src, a);
  } else if (type === 'pointerup' || type === 'pointercancel') {
    if (!eaten.has(e.button) && !held.has(src)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    release(src);
    eatClickAt = performance.now();
    // o mouseup/click nativos vêm logo depois
    window.setTimeout(() => eaten.delete(e.button), 0);
  }
}
/** mousedown/mouseup/click nativos dos botões que já viraram ação não chegam ao jogo */
function onMouse(e: MouseEvent): void {
  if (!e.isTrusted) return;
  if (e.type === 'contextmenu') {
    if (vin.locked || (vin.mode === 'kbm' && inPlay())) e.preventDefault();
    if (vin.locked && (eaten.has(2) || performance.now() - eatClickAt < 80)) e.stopImmediatePropagation();
    return;
  }
  if (!vin.locked) return;
  if (eaten.has(e.button) || ((e.type === 'click' || e.type === 'auxclick') && performance.now() - eatClickAt < 80)) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}
function onWheel(e: WheelEvent): void {
  if (!e.isTrusted || vin.mode !== 'kbm' || !e.deltaY) return;
  if (!vin.locked) return; // mouse solto: a roda rola listas/zoom do próprio jogo
  const a = actionOf(e.deltaY > 0 ? 'WheelDown' : 'WheelUp');
  if (!a) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  press('w', a);
  release('w');
}

/* ------------------------------ controle ------------------------------ */

const DIRS: NavDir[] = ['up', 'down', 'left', 'right'];
const MOVE: Action[] = ['forward', 'back', 'left', 'right'];
const HOT: Action[] = ['camera', 'drop', 'hotPrev', 'hotNext'];
let navDir: NavDir | null = null;
let navT = 0;
const dpadHeld = [false, false, false, false];
const stickDir = [false, false, false, false];
let cursorBtn = -1;

function navStep(dir: NavDir): void {
  if (hubCarousel(dir) || !navMove(dir)) {
    // sem vizinho naquele lado: ← → viram setas de verdade (carrossel do hub, abas)
    if (dir === 'left' || dir === 'right') pulseKey(dir === 'left' ? 'ArrowLeft' : 'ArrowRight');
  }
}

function padDown(b: number): void {
  const play = vin.play;
  if (!play) {
    if (b === PAD.A) menuConfirm();
    else if (b === PAD.B) {
      if (hudNav) setHudNav(false);
      else inputBack();
    } else if (b === PAD.START) inputBack();
    else if (b === PAD.R3 && hudNav) setHudNav(false);
    else if (b === PAD.LB) pulseKey('ArrowLeft');
    else if (b === PAD.RB) pulseKey('ArrowRight');
    else if (b >= 12 && b <= 15) {
      dpadHeld[b - 12] = true;
      navDir = DIRS[b - 12];
      navT = 0.38;
      navStep(navDir);
    }
    return;
  }
  const m = gameMap(game);
  const o = m.pad?.[b];
  if (o) return press('p' + b, o);
  if (b === PAD.R3) return setHudNav(true);
  if (b >= 12 && b <= 15) {
    dpadHeld[b - 12] = true;
    if (cursorOn()) return;
    return press('p' + b, ((m.dpad ?? 'hot') === 'move' ? MOVE : HOT)[b - 12]);
  }
  if (cursorOn()) {
    if (b === PAD.A || b === PAD.RT) {
      cursorBtn = b;
      return cursorPress(true);
    }
    if (b === PAD.B) return inputBack();
  }
  const a = PAD_ACTIONS[b];
  if (a) press('p' + b, a);
}
function padUp(b: number): void {
  if (b >= 12 && b <= 15) {
    dpadHeld[b - 12] = false;
    if (navDir === DIRS[b - 12]) navDir = null;
  }
  if (b === cursorBtn) {
    cursorBtn = -1;
    cursorPress(false);
  }
  release('p' + b);
}

function setHudNav(on: boolean): void {
  hudNav = on;
  slowAt = 0;
  slowTick();
  if (on) navEnsure();
  else navShow(false);
}

function padFrame(dt: number): void {
  slowTick();
  const lx = vin.lx,
    ly = vin.ly;
  if (!vin.play) {
    cursorFrame(false, 0, 0, dt);
    for (let i = 0; i < 4; i++) {
      if (stickDir[i]) {
        stickDir[i] = false;
        release('s' + i);
      }
    }
    // analógico navega o foco (com repetição)
    const m = Math.hypot(lx, ly);
    let d: NavDir | null = null;
    if (m > 0.6) d = Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? 'right' : 'left') : ly > 0 ? 'down' : 'up';
    else if (dpadHeld.some(Boolean)) d = navDir;
    if (!d) {
      if (m < 0.35) navDir = null;
      return;
    }
    if (d !== navDir) {
      navDir = d;
      navT = 0.38;
      navStep(d);
    } else {
      navT -= dt;
      if (navT <= 0) {
        navT = 0.14;
        navStep(d);
      }
    }
    return;
  }
  const now = performance.now();
  const joyLive = now - vin.joyReadAt < 350;
  const m = gameMap(game);
  const cur = !!m.cursor && !joyLive && !look3d();
  let sx = lx,
    sy = ly;
  if (cur) {
    // direcional = cursor devagar (precisão)
    sx += (dpadHeld[3] ? 0.45 : 0) - (dpadHeld[2] ? 0.45 : 0);
    sy += (dpadHeld[1] ? 0.45 : 0) - (dpadHeld[0] ? 0.45 : 0);
  }
  cursorFrame(cur, sx, sy, dt);
  // jogo sem Joystick compartilhado: o analógico vira as teclas de direção do jogo
  const dig = !cur && !joyLive;
  const want = [dig && ly < -0.5, dig && ly > 0.5, dig && lx < -0.5, dig && lx > 0.5];
  const keep = [dig && ly < -0.3, dig && ly > 0.3, dig && lx < -0.3, dig && lx > 0.3];
  for (let i = 0; i < 4; i++) {
    if (!stickDir[i] && want[i]) {
      stickDir[i] = true;
      press('s' + i, MOVE[i]);
    } else if (stickDir[i] && !keep[i]) {
      stickDir[i] = false;
      release('s' + i);
    }
  }
}

/* ------------------------------ relógio lento (contexto, mira, HUD) ------------------------------ */

function slowTick(): void {
  const now = performance.now();
  if (now - slowAt < 110) return;
  slowAt = now;
  const mode = vin.mode;
  if (mode === 'touch') {
    if (vin.play || held.size) releaseAll();
    vin.play = false;
    hudNav = false;
    lockTick(false, null, false, '');
    cursorFrame(false, 0, 0, 0);
    hooks.hud?.({ game, play: false, map: gameMap(game), look3d: false, hudNav: false });
    return;
  }
  const raw = inPlay();
  if (!raw) hudNav = false;
  const play = raw && !hudNav;
  if (vin.play && !play) releaseAll();
  vin.play = play;
  const m = gameMap(game);
  const l3 = look3d();
  const cam = document.querySelector<HTMLElement>('.camview-btn');
  const fp = !cam || !cam.dataset.mode || cam.dataset.mode === 'fp';
  lockTick(mode === 'kbm' && play && l3, playElement(), play && l3 && m.crosshair !== false && fp, hooks.clickHint?.() ?? '');
  if (mode === 'pad') {
    if (play) navShow(false);
    else navEnsure();
  } else if (play) navShow(false);
  hooks.hud?.({ game, play, map: m, look3d: l3, hudNav });
}

/* ------------------------------ API ------------------------------ */

/** Captura a PRÓXIMA tecla ou botão do mouse (tela de remapear). Devolve "cancelar". */
export function captureInput(cb: (code: string) => void): () => void {
  capture = cb;
  return () => {
    if (capture === cb) capture = null;
  };
}

/** Estado para testes/depuração (`window.__input` com ?debug). */
export function inputDebug(): { mode: string; game: string; play: boolean; locked: boolean; look3d: boolean; cursor: boolean; hudNav: boolean; held: string[]; family: string; mapCursor: boolean; moveHint: string; raw: boolean; joyLive: boolean } {
  const m = gameMap(game);
  return { mode: vin.mode, game, play: vin.mode === 'touch' ? inPlay() : vin.play, locked: vin.locked, look3d: look3d(), cursor: vin.cursor, hudNav, held: [...held.keys()], family: vin.family, mapCursor: !!m.cursor, moveHint: m.moveHint ?? 'all', raw: !!m.raw, joyLive: performance.now() - vin.joyReadAt < 400 };
}

let started = false;
export function initRouter(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const fine = window.matchMedia?.('(pointer: fine)').matches;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !fine);
  vin.mode = coarse ? 'touch' : 'kbm';
  document.documentElement.dataset.input = vin.mode;

  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'pointermove'] as const) window.addEventListener(t, onPointer, true);
  for (const t of ['mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu'] as const) window.addEventListener(t, onMouse, true);
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => document.hidden && releaseAll());

  initLock(() => {
    // Esc com o mouse preso: o navegador solta o mouse e engole a tecla → vira a pausa do jogo
    press('esc', 'pause');
    release('esc');
  });
  initGamepad({ down: padDown, up: padUp, frame: padFrame });
  // teclado+mouse não tem laço por quadro: relógio lento próprio
  window.setInterval(() => {
    if (vin.mode !== 'pad' || !held.size) slowTick();
  }, 125);

  bus.on('host-open', (id: string) => {
    releaseAll();
    game = String(id || '');
    hotIdx = 0;
    hudNav = false;
    navReset();
  });
  bus.on('host-close', () => {
    releaseAll();
    game = '';
    hudNav = false;
    navReset();
  });
}

export { holdMenu, MOUSE_L };
