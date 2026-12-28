/* ============================================================
 *  HUD DO MODO TECLADO+MOUSE / CONTROLE (por cima de qualquer jogo, sem mexer nele):
 *   - esconde os botões que só fazem sentido no toque (pular, correr… + `hide` do mapa do jogo);
 *   - põe o desenho da tecla / do botão do controle no canto de cada botão de ação que ficou;
 *   - dicas curtas no canto de baixo (andar, olhar, pular, correr) que somem sozinhas;
 *   - lista de jogadores (Tab / Select) para os jogos que não têm a sua;
 *   - botão de pulo no lugar padrão (classe tc-ergo-jump) nos jogos marcados com `ergoJump`.
 *  Alimentado pelo roteador (src/ui/input/router.ts) ~8×/s.
 * ============================================================ */
import { t } from '../../i18n';
import { squad } from '../../party/squad';
import { actionLabel, codesOf, keyGlyph, onBindings, type Action } from '../input/bindings';
import type { GameMap, Native } from '../input/gamemap';
import { gameMap } from '../input/gamemap';
import { PAD, glyphFamily, padButtonOf, padGlyph } from '../input/gamepad';
import { currentGame, setRouterHooks } from '../input/router';
import { onInputMode, vin } from '../input/state';
import { controls, onControlsChange } from '../touch/settings';
import { ensureControlsButton } from './controls-panel';

const HIDE_ACTS: Action[] = ['jump', 'run'];
const BADGE_ACTS: Action[] = ['primary', 'interact', 'secondary', 'inventory', 'drop', 'camera', 'pause'];

function gameRoot(): ParentNode {
  return document.querySelector('#game-host .gh-root') || document;
}
function sels(m: GameMap, a: Action): string[] {
  const v = m.acts?.[a];
  const list: (Native | null | undefined)[] = Array.isArray(v) ? v : [v];
  const out: string[] = [];
  for (const n of list) if (n && typeof n === 'object') out.push(n.sel);
  return out;
}
function q(sel: string): HTMLElement[] {
  try {
    return [...gameRoot().querySelectorAll<HTMLElement>(sel)];
  } catch {
    return [];
  }
}
function glyph(a: Action): string {
  if (vin.mode === 'pad') {
    const b = padButtonOf(a);
    return b >= 0 ? padGlyph(b) : '';
  }
  const c = codesOf(a)[0];
  return c ? keyGlyph(c) : '';
}

/* ------------------------------ esconder botões de toque ------------------------------ */
function syncHide(m: GameMap): void {
  const list = [...HIDE_ACTS.flatMap((a) => sels(m, a)), ...(m.hide ? [m.hide] : [])];
  for (const s of list) for (const el of q(s)) el.classList.add('in-hide');
}

/* ------------------------------ pulo no lugar padrão ------------------------------ */
function syncErgo(m: GameMap): void {
  if (!m.ergoJump) return;
  for (const el of q(m.ergoJump)) {
    el.classList.add('tc-ergo-jump');
    el.classList.toggle('tc-ergo-l', controls.lefty);
  }
}

/* ------------------------------ selos de tecla nos botões ------------------------------ */
let badges: HTMLDivElement | null = null;
const pool: HTMLElement[] = [];
let sig = '';

function syncBadges(m: GameMap, on: boolean): void {
  if (!badges) {
    badges = document.createElement('div');
    badges.className = 'in-badges';
    badges.setAttribute('aria-hidden', 'true');
    document.body.appendChild(badges);
  }
  let n = 0;
  if (on) {
    const done = new Set<HTMLElement>();
    for (const a of BADGE_ACTS) {
      const g = glyph(a);
      if (!g) continue;
      let el: HTMLElement | null = null;
      for (const s of sels(m, a)) {
        el = q(s).find((x) => x.getClientRects().length > 0 && !x.classList.contains('in-hide') && getComputedStyle(x).visibility !== 'hidden') ?? null;
        if (el) break;
      }
      if (!el || done.has(el)) continue;
      done.add(el);
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.bottom < 0 || r.top > innerHeight) continue;
      let b = pool[n];
      if (!b) {
        b = document.createElement('i');
        badges.appendChild(b);
        pool[n] = b;
      }
      const key = a + vin.mode + glyphFamily() + (codesOf(a)[0] || '');
      if (b.dataset.k !== key) {
        b.dataset.k = key;
        b.innerHTML = g;
      }
      b.style.display = '';
      b.style.transform = `translate(${Math.round(r.left - 4)}px,${Math.round(r.top - 6)}px)`;
      n++;
    }
    // barra de itens: o número da tecla em cada espaço (1–9), como no sandbox de blocos
    if (vin.mode === 'kbm' && m.hot) {
      const slots = q(m.hot.sel).filter((x) => x.getClientRects().length > 0).slice(0, 9);
      slots.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        if (r.width < 8) return;
        let b = pool[n];
        if (!b) {
          b = document.createElement('i');
          badges!.appendChild(b);
          pool[n] = b;
        }
        const code = codesOf(('hot' + (i + 1)) as Action)[0] || '';
        const key = 'hot' + i + code;
        if (b.dataset.k !== key) {
          b.dataset.k = key;
          b.innerHTML = `<span class="in-hotnum">${code.replace(/^(Digit|Numpad|Key)/, '')}</span>`;
        }
        b.style.display = '';
        b.style.transform = `translate(${Math.round(r.left + 3)}px,${Math.round(r.top + 2)}px)`;
        n++;
      });
    }
  }
  for (let i = n; i < pool.length; i++) pool[i].style.display = 'none';
}

/* ------------------------------ dicas que somem ------------------------------ */
let hints: HTMLDivElement | null = null;
let hintT = 0;
let wasPlay = false;
let lastShownFor = '';

const MOUSE_MOVE = `<i class="in-key in-mouse"><svg viewBox="0 0 30 26" width="22" height="20" aria-hidden="true"><rect x="7" y="2" width="16" height="22" rx="8" fill="#fff" stroke="#2a0b5c" stroke-width="2"/><path d="M15 2v9M7 11h16" stroke="#2a0b5c" stroke-width="1.6"/><path d="M1 13l4-3v6zM29 13l-4-3v6z" fill="#fff" stroke="#2a0b5c" stroke-width="1"/></svg></i>`;

function hintRows(m: GameMap, look3d: boolean): string {
  const pad = vin.mode === 'pad';
  const rows: string[] = [];
  const row = (g: string, label: string) => rows.push(`<span><b>${g}</b>${label}</span>`);
  if (m.cursor && !look3d) {
    if (pad) {
      row(padGlyph(PAD.L3), t('in.h.cursor', 'Mover o cursor'));
      row(padGlyph(PAD.A), t('in.h.tap', 'Tocar / arrastar'));
    }
    return rows.join('');
  }
  if (!m.raw) {
    const mh = m.moveHint ?? 'all';
    const keys: Action[] = mh === 'lr' ? ['left', 'right'] : ['forward', 'left', 'back', 'right'];
    if (mh !== 'none') row(pad ? padGlyph(PAD.L3) : keys.map((a) => keyGlyph(codesOf(a)[0] || '')).join(''), mh === 'lr' ? t('in.h.turn', 'Girar') : t('in.h.move', 'Andar'));
    if (look3d) row(pad ? padGlyph(PAD.R3) : MOUSE_MOVE, t('in.h.look', 'Olhar'));
    const acts = m.acts ?? {};
    for (const a of (mh === 'all' && m.runHint !== false ? ['jump', 'run'] : ['jump']) as Action[]) if (acts[a]) row(glyph(a), actionLabel(a));
    if (look3d && acts.primary) row(glyph('primary'), actionLabel('primary'));
  }
  if (pad) row(padGlyph(PAD.R3), t('in.h.hud', 'Botões da tela'));
  return rows.join('');
}

function syncHints(game: string, play: boolean, m: GameMap, look3d: boolean): void {
  if (!hints) {
    hints = document.createElement('div');
    hints.className = 'in-hints';
    hints.setAttribute('aria-hidden', 'true');
    document.body.appendChild(hints);
  }
  const key = game + '|' + vin.mode + '|' + glyphFamily() + '|' + (look3d ? 1 : 0);
  if (play && (!wasPlay || key !== lastShownFor) && key !== sig) {
    // entrou no jogo / trocou de aparelho: mostra por alguns segundos
    sig = key;
    lastShownFor = key;
    hints.innerHTML = hintRows(m, look3d);
    hints.classList.add('on');
    clearTimeout(hintT);
    hintT = window.setTimeout(() => hints?.classList.remove('on'), 9000);
  }
  if (!play && wasPlay) hints.classList.remove('on');
  if (!game) sig = '';
  wasPlay = play;
}

/* ------------------------------ lista de jogadores (Tab) ------------------------------ */
let players: HTMLDivElement | null = null;
function showPlayers(on: boolean): void {
  if (!on) {
    players?.remove();
    players = null;
    return;
  }
  if (players) return;
  players = document.createElement('div');
  players.className = 'in-players';
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const v = squad();
  const rows = v ? v.members.map((p) => `<div class="${p.on ? '' : 'off'}${p.id === v.you ? ' me' : ''}"><i></i><b>${esc(p.name || p.handle || '?')}</b></div>`).join('') : `<div class="me"><i></i><b>${esc(t('in.you', 'Você'))}</b></div>`;
  players.innerHTML = `<h4>${esc(t('in.players', 'Jogadores'))} · ${v ? v.members.length : 1}</h4>${rows}`;
  document.body.appendChild(players);
}

/* ------------------------------ liga tudo ------------------------------ */
let started = false;
export function initPcHud(): void {
  if (started) return;
  started = true;
  setRouterHooks({
    players: showPlayers,
    clickHint: () => t('in.clickToAim', 'Clique para mirar'),
    hud: (s) => {
      if (vin.mode === 'touch') {
        syncBadges(s.map, false);
        return;
      }
      if (s.game) syncHide(s.map);
      syncBadges(s.map, !!s.game && (s.play || s.hudNav));
      syncHints(s.game, s.play, s.map, s.look3d);
    },
  });
  // pulo padrão: vale no toque, então tem relógio próprio (leve) enquanto há jogo aberto
  window.setInterval(() => {
    const g = currentGame();
    if (!g) return;
    if (vin.mode === 'touch') syncErgo(gameMap(g));
    ensureControlsButton(); // pausa → Controles, em qualquer jogo e aparelho
  }, 600);
  const redraw = () => {
    sig = '';
    for (const b of pool) b.dataset.k = '';
  };
  onInputMode(redraw);
  onBindings(redraw);
  onControlsChange(redraw);
}
