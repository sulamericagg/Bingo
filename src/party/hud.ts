/**
 * O CANTO ONLINE — um botãozinho sempre num canto livre (docs/ONLINE.md): convidar, turma, falar. Igual em todos os jogos.
 *   - acha sozinho um lugar da borda que não cobre nada do jogo e FICA nele: se o jogo abrir algo ali, some e volta
 *     no mesmo lugar (só procura outro se o lugar ficar ocupado de vez, no máximo MOVES vezes por partida)
 *   - falas e figurinhas dos amigos saem dele num balão que some sozinho
 *   - conexão caindo/voltando: a rodinha aparece no próprio botão (linkState)
 * Aparece em jogo com online ou quando estou em grupo. O painel é online-panel.ts.
 */
import { edges } from '../ui/touch/css';
import { bus } from '../core/events';
import { listGames } from '../hub/registry';
import { t } from '../i18n';
import { audio } from '../core/audio';
import { tap } from '../core/haptics';
import { FRIENDS_SVG } from './duel-link';
import { partyGame } from './contract';
import { bloopFace } from './face';
import { currentMatch } from './match';
import { squad, type SquadMsg } from './squad';
import './online.css';

let el: HTMLButtonElement | null = null;
let bub: HTMLElement | null = null;
let timer = 0;
let bubT = 0;
let game = '';
let link = '';
let linkT = 0;
const SIZE = 44;

/** jogos que desenham o próprio botão/código de convite num canto podem fixar o lugar: 'tl' 'tr' 'l' 'r' 'bl' 'br' */
const fixed = new Map<string, string>();
export const setPillSpot = (g: string, spot: string): void => void fixed.set(g, spot);

const host = (): HTMLElement | null => document.querySelector<HTMLElement>('#game-host.on');

/** só a tinta: num rótulo largo vale o tamanho do texto, não o da caixa */
function ink(e: Element): DOMRect {
  if (e.childElementCount || !e.textContent?.trim()) return e.getBoundingClientRect();
  const g = document.createRange();
  g.selectNodeContents(e);
  return g.getBoundingClientRect();
}
/** tem algo do jogo aqui? (o desenho em canvas não conta: por isso só bordas) */
function busyAt(x: number, y: number): boolean {
  for (const e of document.elementsFromPoint(x, y)) {
    if (e === el || el?.contains(e) || e === bub || bub?.contains(e)) continue;
    if (e.id === 'game-host' || e === document.body || e === document.documentElement) return false;
    if (e.tagName === 'CANVAS' || e.tagName === 'VIDEO') {
      const r = e.getBoundingClientRect();
      if (r.width < innerWidth * 0.5) return true;
      continue;
    }
    if (e.closest('button, a, input, [role=button], [data-touch], [class*=joy], [class*=stick]')) return true;
    const r = e.getBoundingClientRect();
    if (r.width * r.height > innerWidth * innerHeight * 0.55) continue; // fundo / camada inteira
    if (r.width > innerWidth * 0.9 && !e.textContent?.trim()) continue; // faixa vazia
    const s = getComputedStyle(e);
    // caixa invisível que só organiza os filhos (cabeçalho, linha): os filhos são medidos em hudRects
    if ((s.pointerEvents !== 'none' && !e.childElementCount && !e.textContent?.trim()) || s.backgroundColor !== 'rgba(0, 0, 0, 0)' || (s.backgroundImage !== 'none' && s.backgroundClip !== 'text')) return true;
    if (!e.childElementCount && e.textContent?.trim()) {
      const q = ink(e);
      if (x > q.left - 4 && x < q.right + 4 && y > q.top - 4 && y < q.bottom + 4) return true;
    }
  }
  return false;
}
/** os elementos com pointer-events:none não aparecem em elementsFromPoint: mede as peças pequenas do HUD à parte */
function hudRects(): DOMRect[] {
  const out: DOMRect[] = [];
  const h = host();
  if (!h) return out;
  const all = h.querySelectorAll<HTMLElement>('*');
  for (let i = 0; i < all.length && i < 1500; i++) {
    const e = all[i];
    if (e === el || el?.contains(e) || e === bub || bub?.contains(e)) continue;
    if (!(e.tagName === 'BUTTON' || e.tagName === 'IMG' || e.tagName === 'svg' || e.classList.contains('sm-stagewin') || e.classList.contains('sm-stage') || (e.childElementCount === 0 && e.textContent?.trim()) || /joy|stick/i.test(String(e.className)))) continue;
    const r = ['BUTTON', 'IMG', 'svg'].includes(e.tagName) || getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' ? e.getBoundingClientRect() : ink(e);
    if (!r.width || r.width > innerWidth * 0.7 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
    if (e.checkVisibility && !e.checkVisibility({ opacityProperty: true, visibilityProperty: true } as CheckVisibilityOptions)) continue;
    out.push(r);
  }
  return out;
}
function spots(): [number, number, string][] {
  const W = innerWidth;
  const H = innerHeight;
  const m = edges();
  const T = m.t;
  const B = H - SIZE - m.b;
  const L = m.l;
  const R = W - SIZE - m.r;
  const out: [number, number, string][] = [];
  const f = fixed.get(game);
  // cantos primeiro, depois desce/anda pelas bordas (nunca embaixo dos polegares antes de tentar o alto)
  for (const [x, y, k] of [[R, T, 'tr'], [L, T, 'tl']] as [number, number, string][]) out.push([x, y, k]);
  for (let y = T + 52; y < H * 0.6; y += 26) out.push([R, y, 'r'], [L, y, 'l']);
  for (let x = 60; x < W / 2 - SIZE; x += 26) out.push([R - x, T, 'tr'], [L + x, T, 'tl']);
  out.push([L, B, 'bl'], [R, B, 'br']);
  // em pé a pausa mora no alto à esquerda: tenta a borda direita inteira antes
  if (H > W) out.sort((p, q) => +(p[0] < W / 2) - +(q[0] < W / 2));
  return f ? [...out.filter((s) => s[2] === f), ...out.filter((s) => s[2] !== f)] : out;
}
const free = (x: number, y: number, hud: DOMRect[]): boolean =>
  !hud.some((r) => r.left < x + SIZE + 3 && r.right > x - 3 && r.top < y + SIZE + 3 && r.bottom > y - 3) &&
  ![[0.5, 0.5], [0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]].some(([a, b]) => busyAt(x + SIZE * a, y + SIZE * b));

let at: [number, number] | null = null;
let misses = 0;
/** lugares que o jogo ocupou: não volta neles (o botão acha um canto e fica parado) */
const bad = new Set<string>();
/** até quando o jogo ainda está arrumando a tela (abriu ou girou): aqui o botão pode trocar de canto na hora */
let settle = 0;
function arrange(): void {
  bad.clear();
  at = null;
  moves = 0;
  settle = performance.now() + 2500;
  for (const ms of [120, 400, 900, 1800]) window.setTimeout(place, ms);
}
let moves = 0;
/** quantas vezes pode trocar de lugar numa partida, e por quantas medidas (1,3 s) o lugar tem de estar tomado antes */
const MOVES = 2;
const TAKEN = 6;
function place(): void {
  if (!el) return;
  // o jogo limpou a tela dele ao trocar de menu: volta para o lugar
  if (!el.isConnected) host()?.appendChild(el);
  const cover = document.documentElement.classList.contains('cine-on') || !!document.querySelector('.on-start, .i3-root, .on-panel, .on-back, .oe-mod, .oe-room, [data-ov], .rp-scr');
  el.classList.toggle('hid', cover);
  if (cover) return;
  const hud = hudRects();
  if (at && at[0] + SIZE <= innerWidth && at[1] + SIZE <= innerHeight && free(at[0], at[1], hud)) {
    misses = 0;
    return;
  }
  // tomado: some na hora e volta quando liberar; não fica pulando pela tela
  if (at && at[0] + SIZE <= innerWidth && at[1] + SIZE <= innerHeight && performance.now() > settle) {
    misses++;
    el.classList.add('hid');
    if (misses < TAKEN || moves >= MOVES) return;
    moves++;
    bad.add(at.join());
  }
  misses = 0;
  const s = spots().find(([x, y]) => !bad.has(`${x},${y}`) && free(x, y, hud));
  if (!s) bad.clear();
  el.classList.toggle('hid', !s); // tela cheia de coisas (painel do jogo): some até abrir espaço
  if (!s) return void (at = null);
  at = [s[0], s[1]];
  el.style.left = s[0] + 'px';
  el.style.top = s[1] + 'px';
}

/** balão ao lado do botão: quem falou + a frase/figurinha */
function bubble(fill: (b: HTMLElement) => void, ms = 3200): void {
  if (el?.classList.contains('hid')) place(); // o painel acabou de fechar
  if (!el || el.classList.contains('hid') || !at) return;
  bub?.remove();
  bub = document.createElement('div');
  bub.className = 'on-say';
  fill(bub);
  el.parentElement!.appendChild(bub);
  const left = at[0] < innerWidth / 2;
  const w = bub.offsetWidth;
  const h = bub.offsetHeight;
  const edge = left ? at[0] : at[0] + SIZE - w;
  // ao lado; se ali tem coisa do jogo, embaixo ou em cima
  const hud = hudRects();
  const tries: [number, number][] = [[left ? at[0] + SIZE + 8 : at[0] - w - 8, at[1] + 4], [edge, at[1] + SIZE + 6], [edge, at[1] - h - 6]];
  for (let y = at[1] + SIZE + 6 + h; y < innerHeight * 0.6; y += 24) tries.push([edge, y]);
  const hit = ([x, y]: [number, number]) => y < 0 || hud.some((r) => r.left < x + w && r.right > x && r.top < y + h && r.bottom > y);
  const [x, y] = tries.find((p) => !hit(p)) ?? tries[0];
  bub.style.left = x + 'px';
  bub.style.top = y + 'px';
  bub.classList.toggle('r', !left);
  clearTimeout(bubT);
  bubT = window.setTimeout(() => (bub?.remove(), (bub = null)), ms);
}
async function heard(from: string, kind: 'q' | 'e' | 't', what: string): Promise<void> {
  const v = squad();
  const p = v?.members.find((x) => x.id === from) ?? currentMatch()?.players.find((x) => x.id === from);
  if (!p || !el) return;
  const [{ msgText }, sheet] = await Promise.all([import('./lobby'), import('../social/sheet')]);
  bubble((b) => {
    b.appendChild(bloopFace(p.skin, p.avatar, 32));
    if (kind === 'e') b.appendChild(sheet.emoteThumb(what, 30));
    else b.appendChild(document.createElement('span')).textContent = kind === 'q' ? msgText({ id: '', from, name: '', q: what, at: 0 }) : what;
  });
}

/** texto curto enquanto a conexão volta ('' = tudo certo). Fica só a rodinha depois de uns segundos. */
export function linkState(text: string): void {
  link = text;
  if (!el) return;
  el.classList.toggle('link', !!text);
  clearTimeout(linkT);
  if (text) linkT = window.setTimeout(() => link === text && bubble((b) => (b.appendChild(document.createElement('span')).textContent = text), 5000), 300);
}

function mount(id: string): void {
  unmount();
  game = id;
  const def = listGames().find((g) => g.id === id);
  const h = host();
  if (!h || !(squad() || currentMatch() || def?.online || partyGame(id))) return;
  el = document.createElement('button');
  el.className = 'on-pill hid' + (link ? ' link' : '');
  el.setAttribute('aria-label', t('on.invite', 'Convidar amigos'));
  el.innerHTML = `${FRIENDS_SVG}<i>+</i>`;
  // não deixa o toque virar tiro/câmera no jogo
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  el.onclick = (e) => {
    e.stopPropagation();
    audio.click();
    tap('light');
    const alone = !currentMatch()?.others().length && (squad()?.members.length ?? 0) < 2;
    void import('./online-panel').then((p) => p.openOnlinePanel({ tab: alone ? 'call' : 'say', game }));
  };
  h.appendChild(el);
  timer = window.setInterval(place, 1300);
  arrange();
}
function unmount(): void {
  clearInterval(timer);
  el?.remove();
  bub?.remove();
  el = null;
  bub = null;
  at = null;
  misses = moves = 0;
  link = '';
}

export function startOnlineHud(): void {
  // testes: por que cada lugar foi recusado
  if (location.search.includes('debug'))
    (window as unknown as { __pill: unknown }).__pill = () => {
      const hud = hudRects();
      return spots().map(([x, y]) => {
        const r = hud.find((r) => r.left < x + SIZE + 3 && r.right > x - 3 && r.top < y + SIZE + 3 && r.bottom > y - 3);
        return `${x | 0},${y | 0}:` + (r ? `peça ${r.left | 0},${r.top | 0} ${r.width | 0}x${r.height | 0}` : free(x, y, hud) ? 'livre' : 'camada');
      });
    };
  bus.on('host-ready', (id: string) => mount(id));
  // jogo que só termina de abrir depois de escolher no menu (Bosque, Mundo): entra quando o menu aparecer
  let wait = 0;
  bus.on('host-open', (id: string) => {
    clearInterval(wait);
    wait = window.setInterval(() => {
      if (el) return clearInterval(wait);
      if (host()?.querySelector('.sm, .sv-root')) clearInterval(wait), mount(id);
    }, 700);
  });
  bus.on('host-close', () => (clearInterval(wait), unmount()));
  bus.on('squad', () => !el && game && host() && mount(game));
  bus.on('match', () => !el && game && host() && mount(game));
  window.addEventListener('resize', arrange);
  bus.on('match-say', (m: { from: string; kind: 'q' | 'e'; code: string }) => void heard(m.from, m.kind, m.code));
  bus.on('squad-emote', (m: { from: string; code: string }) => m.from !== squad()?.you && void heard(m.from, 'e', m.code));
  bus.on('squad-chat', (m: SquadMsg | null) => m && m.from !== squad()?.you && void heard(m.from, m.q ? 'q' : 't', m.q ?? m.text ?? ''));
}
