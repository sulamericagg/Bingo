/* ============================================================
 *  AÇÕES LÓGICAS + TECLAS (padrão do sandbox de blocos mais famoso) — remapeáveis nos Ajustes.
 *    WASD andar · Espaço pular · Shift correr/agachar · E mochila · Q largar · 1–9 e roda do mouse = barra
 *    · Tab jogadores · Esc pausa · F5 câmera · clique esquerdo/direito = ação principal/secundária · F usar.
 *  O que cada ação faz em cada jogo fica em ./gamemap.ts. Guardado em localStorage 'bw-keys'.
 * ============================================================ */
import { t } from '../../i18n';

export const ACTIONS = [
  'forward',
  'back',
  'left',
  'right',
  'jump',
  'run',
  'primary',
  'secondary',
  'interact',
  'inventory',
  'drop',
  'hotNext',
  'hotPrev',
  'hot1',
  'hot2',
  'hot3',
  'hot4',
  'hot5',
  'hot6',
  'hot7',
  'hot8',
  'hot9',
  'players',
  'camera',
  'pause',
] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Código de entrada: `KeyboardEvent.code` ou um destes do mouse.
 * (Botões do controle não são remapeáveis: seguem o padrão de console — ver ./gamepad.ts.)
 */
export type InCode = string;
export const MOUSE_L = 'Mouse0';
export const MOUSE_M = 'Mouse1';
export const MOUSE_R = 'Mouse2';
export const WHEEL_UP = 'WheelUp';
export const WHEEL_DOWN = 'WheelDown';

export const KEY_DEFAULTS: Readonly<Record<Action, readonly InCode[]>> = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  run: ['ShiftLeft'],
  primary: [MOUSE_L],
  secondary: [MOUSE_R],
  interact: ['KeyF'],
  inventory: ['KeyE'],
  drop: ['KeyQ'],
  hotNext: [WHEEL_DOWN],
  hotPrev: [WHEEL_UP],
  hot1: ['Digit1'],
  hot2: ['Digit2'],
  hot3: ['Digit3'],
  hot4: ['Digit4'],
  hot5: ['Digit5'],
  hot6: ['Digit6'],
  hot7: ['Digit7'],
  hot8: ['Digit8'],
  hot9: ['Digit9'],
  players: ['Tab'],
  camera: ['F5'],
  pause: ['Escape'],
};

/** Ações que aparecem na lista de teclas dos Ajustes (a barra 1–9 e a roda ficam fixas). */
export const REMAPPABLE: Action[] = ['forward', 'back', 'left', 'right', 'jump', 'run', 'primary', 'secondary', 'interact', 'inventory', 'drop', 'players', 'camera'];

const KEY = 'bw-keys';
type Binds = Record<Action, InCode[]>;

function defaults(): Binds {
  const o = {} as Binds;
  for (const a of ACTIONS) o[a] = [...KEY_DEFAULTS[a]];
  return o;
}

let binds: Binds = defaults();
let byCode = new Map<InCode, Action>();
function reindex(): void {
  byCode = new Map();
  // primeira ação da lista ganha em caso de tecla repetida (não deveria haver: rebind() tira do outro)
  for (const a of ACTIONS) for (const c of binds[a]) if (!byCode.has(c)) byCode.set(c, a);
}
(function load() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const o = JSON.parse(raw) as Partial<Record<Action, InCode[]>>;
      for (const a of ACTIONS) {
        const v = o[a];
        if (Array.isArray(v) && v.every((c) => typeof c === 'string' && c.length < 24)) binds[a] = v.slice(0, 2);
      }
    }
  } catch {
    binds = defaults();
  }
  reindex();
})();

const subs = new Set<() => void>();
function changed(): void {
  reindex();
  try {
    localStorage.setItem(KEY, JSON.stringify(binds));
  } catch {
    /* sem storage */
  }
  subs.forEach((f) => f());
}
/** Avisa quando alguma tecla mudar. */
export function onBindings(fn: () => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** Ação ligada a este código (tecla/botão do mouse/roda), ou undefined. */
export function actionOf(code: InCode): Action | undefined {
  return byCode.get(code);
}
/** Códigos ligados à ação (o 1º é o principal, mostrado nas dicas). */
export function codesOf(a: Action): readonly InCode[] {
  return binds[a];
}
/** Troca a tecla PRINCIPAL da ação. A tecla sai de qualquer outra ação que a usava (sem conflito). */
export function rebind(a: Action, code: InCode): void {
  if (code === 'Escape' && a !== 'pause') return; // Esc é sempre pausa/voltar
  for (const o of ACTIONS) if (o !== a) binds[o] = binds[o].filter((c) => c !== code);
  const rest = binds[a].slice(1).filter((c) => c !== code);
  binds[a] = [code, ...rest];
  changed();
}
export function resetBindings(): void {
  binds = defaults();
  changed();
}
export function isDefaultBindings(): boolean {
  return ACTIONS.every((a) => binds[a].length === KEY_DEFAULTS[a].length && binds[a].every((c, i) => c === KEY_DEFAULTS[a][i]));
}

/* ------------------------------ nomes para a tela ------------------------------ */

/** Nome curto da ação (dicas e Ajustes). */
export function actionLabel(a: Action): string {
  switch (a) {
    case 'forward':
      return t('in.a.forward', 'Frente');
    case 'back':
      return t('in.a.back', 'Trás');
    case 'left':
      return t('in.a.left', 'Esquerda');
    case 'right':
      return t('in.a.right', 'Direita');
    case 'jump':
      return t('in.a.jump', 'Pular');
    case 'run':
      return t('in.a.run', 'Correr');
    case 'primary':
      return t('in.a.primary', 'Ação');
    case 'secondary':
      return t('in.a.secondary', 'Ação 2');
    case 'interact':
      return t('in.a.interact', 'Usar');
    case 'inventory':
      return t('in.a.inventory', 'Mochila');
    case 'drop':
      return t('in.a.drop', 'Largar');
    case 'players':
      return t('in.a.players', 'Jogadores');
    case 'camera':
      return t('in.a.camera', 'Câmera');
    case 'pause':
      return t('in.a.pause', 'Pausa');
    case 'hotNext':
    case 'hotPrev':
      return t('in.a.hotbar', 'Itens');
    default:
      return t('in.a.hotbar', 'Itens') + ' ' + a.slice(3);
  }
}

const SHORT: Record<string, string> = {
  Space: '␣',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'Esc',
  Enter: 'Enter',
  Backspace: '⌫',
  Tab: 'Tab',
  CapsLock: 'Caps',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
};
/** Texto da tecla para a tela ("W", "Shift", "␣", "F5"); mouse devolve '' (use keyGlyph). */
export function codeLabel(code: InCode): string {
  if (code === 'Space') return t('in.k.space', 'Espaço');
  if (SHORT[code]) return SHORT[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  if (code.startsWith('Mouse') || code.startsWith('Wheel')) return '';
  return code;
}

const MOUSE_SVG = (fill: 'l' | 'r' | 'm' | 'w') =>
  `<svg viewBox="0 0 20 26" width="15" height="20" aria-hidden="true"><rect x="2" y="2" width="16" height="22" rx="8" fill="#fff" stroke="#2a0b5c" stroke-width="2"/><path d="M10 2v9M2 11h16" stroke="#2a0b5c" stroke-width="1.6"/>${
    fill === 'l' ? '<path d="M10 3v8H3V10a7 7 0 0 1 7-7z" fill="#ff5a7a"/>' : fill === 'r' ? '<path d="M10 3v8h7V10a7 7 0 0 0-7-7z" fill="#ff5a7a"/>' : '<rect x="8.2" y="4.5" width="3.6" height="6" rx="1.8" fill="#ff5a7a" stroke="#2a0b5c" stroke-width="1"/>'
  }</svg>`;

/** Desenho da tecla/botão do mouse (HTML) para dicas e Ajustes. */
export function keyGlyph(code: InCode): string {
  if (code === MOUSE_L) return `<i class="in-key in-mouse">${MOUSE_SVG('l')}</i>`;
  if (code === MOUSE_R) return `<i class="in-key in-mouse">${MOUSE_SVG('r')}</i>`;
  if (code === MOUSE_M) return `<i class="in-key in-mouse">${MOUSE_SVG('m')}</i>`;
  if (code === WHEEL_UP || code === WHEEL_DOWN) return `<i class="in-key in-mouse">${MOUSE_SVG('w')}</i>`;
  const s = codeLabel(code);
  return `<i class="in-key${s.length > 2 ? ' wide' : ''}">${s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</i>`;
}

/** `KeyboardEvent.key` equivalente a um `code` (para jogos que leem e.key). */
export function keyOfCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3).toLowerCase();
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return ' ';
  if (code.startsWith('Shift')) return 'Shift';
  if (code.startsWith('Control')) return 'Control';
  if (code.startsWith('Alt')) return 'Alt';
  return code;
}
