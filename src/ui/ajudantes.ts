/* ============================================================
 *  AJUDANTES — API única para bots / seguidores / funcionários automáticos.
 *
 *  Regra do dono (docs/DONO-LOTE-2.md §0): sempre opcionais, DESLIGADOS por padrão,
 *  com o nome "Ajudantes" e a quantidade escolhida pelo jogador. Uma escolha por jogo,
 *  guardada no aparelho (localStorage 'bw-ajudantes'); não mexe no save do jogo.
 *
 *    import { ajudantesCount, ajudantesControl, onAjudantes } from '../../ui/ajudantes';
 *
 *    // menu inicial padrão (src/ui/startmenu):
 *    p.custom(ajudantesControl('meujogo', { max: 3, onChange: (n) => lobby.setHelpers(n) }));
 *    // ao montar a partida:
 *    for (let i = 0; i < ajudantesCount('meujogo', 3); i++) spawnHelper(i);
 *
 *  0 = desligado. Jogadores online DE VERDADE não contam como ajudantes.
 *  Guia de adoção: docs/CONTROLES.md §"Ajudantes".
 * ============================================================ */
import { tap } from '../core/haptics';
import { t } from '../i18n';

const KEY = 'bw-ajudantes';
type Store = Record<string, number>;

let cache: Store | null = null;
function load(): Store {
  if (cache) return cache;
  cache = {};
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}') as Store;
    for (const k in o) {
      const n = Math.floor(Number(o[k]));
      if (n > 0 && n < 100) cache[k] = n;
    }
  } catch {
    /* sem storage: fica desligado */
  }
  return cache;
}
function store(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(load()));
  } catch {
    /* sem storage */
  }
}

const subs = new Set<(game: string, n: number) => void>();

export interface AjudantesState {
  /** ligado? (n > 0) */
  on: boolean;
  /** quantos (0 = desligado) */
  n: number;
}

/** Escolha guardada do jogo. Padrão: `{ on: false, n: 0 }`. */
export function getAjudantes(game: string): AjudantesState {
  const n = load()[game] || 0;
  return { on: n > 0, n };
}

/**
 * Quantos ajudantes criar nesta partida (0 = nenhum). `max` limita ao que o jogo suporta agora
 * (ex.: vagas que sobraram depois dos jogadores online de verdade).
 */
export function ajudantesCount(game: string, max = 99): number {
  return Math.max(0, Math.min(Math.floor(max), load()[game] || 0));
}

/** Liga/desliga rápido: `ajudantesOn('voo')`. */
export function ajudantesOn(game: string): boolean {
  return (load()[game] || 0) > 0;
}

/** Grava a quantidade (0 desliga) e avisa quem escuta. */
export function setAjudantes(game: string, n: number): void {
  const v = Math.max(0, Math.min(99, Math.floor(Number(n) || 0)));
  const s = load();
  if ((s[game] || 0) === v) return;
  if (v > 0) s[game] = v;
  else delete s[game];
  store();
  subs.forEach((f) => {
    try {
      f(game, v);
    } catch (e) {
      console.warn('[ajudantes]', e);
    }
  });
}

/** Avisa quando a escolha de QUALQUER jogo mudar (filtre pelo id). Devolve "desinscrever". */
export function onAjudantes(fn: (game: string, n: number) => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

/* ------------------------------ componente "Ajudantes: − N +" ------------------------------ */

export interface AjudantesControlOpts {
  /** máximo que o jogo aceita (padrão 3) */
  max?: number;
  /** rótulo (padrão "Ajudantes") — ex.: "Comissários" continua sendo "Ajudantes" para o dono; evite trocar */
  label?: string;
  /** detalhe curto embaixo do rótulo (ex.: "cozinheiros robôs") */
  sub?: string;
  /** ícone (SVG/HTML) à esquerda; padrão: robozinho */
  icon?: string;
  /** chamado na hora em que o jogador muda (n = 0 → desligou) */
  onChange?: (n: number) => void;
  /** travado (ex.: sala online onde só o líder escolhe) */
  disabled?: boolean;
}

const ICON = `<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true"><path d="M24 5v6" stroke="#2a0b5c" stroke-width="3.5" stroke-linecap="round"/><circle cx="24" cy="5" r="3.2" fill="#ffd34a" stroke="#2a0b5c" stroke-width="2.5"/><rect x="8" y="11" width="32" height="24" rx="9" fill="#8ad8ff" stroke="#2a0b5c" stroke-width="3.5"/><circle cx="18" cy="22" r="3.6" fill="#fff" stroke="#2a0b5c" stroke-width="2.5"/><circle cx="30" cy="22" r="3.6" fill="#fff" stroke="#2a0b5c" stroke-width="2.5"/><path d="M18 29h12" stroke="#2a0b5c" stroke-width="3" stroke-linecap="round"/><path d="M14 35v5M34 35v5" stroke="#2a0b5c" stroke-width="3.5" stroke-linecap="round"/></svg>`;

const CSS = `
.aju{display:flex;align-items:center;gap:8px;min-height:52px;box-sizing:border-box;border:3px solid var(--ink,#2a0b5c);border-radius:18px;background:linear-gradient(var(--paper1,#fff8e8),var(--paper2,#ffe9b8));color:var(--ink,#2a0b5c);padding:4px 8px 4px 10px;box-shadow:0 4px 0 rgba(42,11,92,.55);font:800 16px/1.1 var(--font,'Fredoka',system-ui,sans-serif);user-select:none;-webkit-user-select:none;touch-action:manipulation}
.aju>svg{flex:0 0 auto;width:30px;height:30px}
.aju-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;text-align:left}
.aju-t b{font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aju-t small{font-size:11.5px;font-weight:700;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aju-t small:empty{display:none}
.aju-b{flex:0 0 auto;width:44px;height:44px;border-radius:50%;border:3px solid var(--ink,#2a0b5c);background:#fff;color:var(--ink,#2a0b5c);font:900 26px/1 inherit;display:grid;place-items:center;padding:0;cursor:pointer;box-shadow:0 3px 0 rgba(42,11,92,.45);-webkit-tap-highlight-color:transparent}
.aju-b:active{transform:translateY(2px);box-shadow:0 1px 0 rgba(42,11,92,.45)}
.aju-b:disabled{opacity:.35;box-shadow:none;cursor:default}
.aju-b svg{width:20px;height:20px}
.aju-n{flex:0 0 auto;min-width:30px;text-align:center;font-size:24px;font-weight:900;font-variant-numeric:tabular-nums}
.aju.off .aju-n{opacity:.45}
.aju.on{background:linear-gradient(#eafff1,#bff5d2)}
.aju.pop .aju-n{animation:ajuPop .18s ease-out}
@keyframes ajuPop{0%{transform:scale(1.35)}100%{transform:none}}
@media (max-height:430px){.aju{min-height:44px}.aju-b{width:38px;height:38px;font-size:22px}}
`;
let cssDone = false;
function css(): void {
  if (cssDone || typeof document === 'undefined') return;
  cssDone = true;
  const s = document.createElement('style');
  s.id = 'aju-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>';

export interface AjudantesControl extends HTMLDivElement {
  /** relê a escolha guardada (ex.: outro lugar mudou) */
  sync(): void;
  /** trava/destrava os botões */
  setDisabled(on: boolean): void;
  /** troca o máximo (ex.: entrou mais um jogador de verdade) */
  setMax(max: number): void;
}

/**
 * Componente pronto "Ajudantes: − N +" para os menus iniciais (cabe no `p.custom()` do startmenu
 * e em qualquer painel). Começa em 0 (desligado). Navegável por foco (botões de verdade).
 */
export function ajudantesControl(game: string, o: AjudantesControlOpts = {}): AjudantesControl {
  css();
  let max = Math.max(1, Math.floor(o.max ?? 3));
  let disabled = !!o.disabled;
  const el = document.createElement('div') as AjudantesControl;
  el.className = 'aju';
  el.dataset.touchIgnore = '';
  el.dataset.game = game;
  el.setAttribute('role', 'group');
  const label = o.label ?? t('aju.label', 'Ajudantes');
  el.setAttribute('aria-label', label);
  el.innerHTML = `${o.icon ?? ICON}<span class="aju-t"><b></b><small></small></span><button type="button" class="aju-b" data-d="-1">${MINUS}</button><span class="aju-n" aria-live="polite">0</span><button type="button" class="aju-b" data-d="1">${PLUS}</button>`;
  el.querySelector('b')!.textContent = label;
  el.querySelector('small')!.textContent = o.sub ?? '';
  const [less, more] = [...el.querySelectorAll<HTMLButtonElement>('.aju-b')];
  less.setAttribute('aria-label', t('aju.less', 'Menos ajudantes'));
  more.setAttribute('aria-label', t('aju.more', 'Mais ajudantes'));
  const num = el.querySelector('.aju-n') as HTMLElement;
  const draw = () => {
    const n = ajudantesCount(game, max);
    num.textContent = String(n);
    el.classList.toggle('on', n > 0);
    el.classList.toggle('off', n === 0);
    less.disabled = disabled || n <= 0;
    more.disabled = disabled || n >= max;
  };
  const step = (d: number) => {
    if (disabled) return;
    const n = Math.max(0, Math.min(max, ajudantesCount(game, max) + d));
    if (n === ajudantesCount(game, max)) return;
    setAjudantes(game, n);
    tap('light');
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    draw();
    o.onChange?.(n);
  };
  less.onclick = () => step(-1);
  more.onclick = () => step(1);
  // dentro de superfícies de toque (joystick/olhar) e cartões clicáveis: o toque fica aqui
  ['pointerdown', 'touchstart'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
  el.sync = draw;
  el.setDisabled = (on: boolean) => {
    disabled = on;
    draw();
  };
  el.setMax = (m: number) => {
    max = Math.max(1, Math.floor(m));
    draw();
  };
  draw();
  return el;
}
