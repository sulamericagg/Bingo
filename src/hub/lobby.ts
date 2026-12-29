/* LOBBY: o menu deitado. Cena do jogo escolhido no fundo, o Bloop (e a turma) em pé no centro, abas em cima,
 * jogo + JOGAR no canto e, descendo, todos os jogos em fileiras de capas.
 * Reaproveita as peças do hub (carta ativa, barra de painéis, saguão do grupo); aqui só muda o lugar delas.
 * Em pé o hub continua com o carrossel. */
import './lobby.css';
import { bus } from '../core/events';
import { t } from '../i18n';
import { icon } from '../ui/icons';
import { edges } from '../ui/touch/css';
import { CAPAS, capaUrl } from './capas';
import type { MiniGameDef } from './registry';

interface Api {
  menu: HTMLElement;
  nav: HTMLElement;
  games(): MiniGameDef[];
  selected(): string;
  pick(id: string): void;
  /** desenho do jogo, para quem ainda não tem capa */
  draw(def: MiniGameDef, x: CanvasRenderingContext2D, w: number, h: number): void;
}

const ROWS: { id: string; name: () => string; ids: string[] }[] = [
  { id: 'sobreviver', name: () => t('lb.survive', 'Aventura e sobrevivência'), ids: ['noites', 'jangada', 'mundo', 'disaster', 'anomalias', 'floresta'] },
  { id: 'dirigir', name: () => t('lb.drive', 'Dirigir, cavar e voar'), ids: ['ouro', 'garimpo', 'voo', 'montaleva', 'rally'] },
  { id: 'loja', name: () => t('lb.shop', 'Loja e cozinha'), ids: ['mercadinho', 'pink', 'fabrica', 'cozinha', 'tycoon'] },
  { id: 'rapidos', name: () => t('lb.quick', 'Esporte e partidas rápidas'), ids: ['volei', 'orbit', 'tubo', 'band', 'lugar', 'cor'] },
  { id: 'criar', name: () => t('lb.make', 'Criar'), ids: ['studio', 'cinema', 'desenho'] },
];

let api: Api;
let on = false;
let photo: HTMLElement;
let shelves: HTMLElement;
let more: HTMLButtonElement;
let shown = '';

export const lobbyOn = (): boolean => on;

export function initLobby(a: Api): void {
  api = a;
  photo = document.createElement('div');
  photo.className = 'lb-photo';
  a.menu.querySelector('.hub-bg')!.append(photo);
  shelves = document.createElement('div');
  shelves.className = 'lb-shelves';
  more = document.createElement('button');
  more.className = 'lb-more';
  more.onclick = () => a.menu.scrollTo({ top: a.menu.scrollTop > 40 ? 0 : a.menu.clientHeight * 0.72, behavior: 'smooth' });
  a.menu.append(more, shelves);
  a.menu.addEventListener('scroll', () => a.menu.classList.toggle('lb-down', a.menu.scrollTop > 40), { passive: true });
  bus.on('hub-select', () => paint());
  place();
}

let lastW = 0;
/** deitado = lobby; em pé = carrossel */
export function place(): void {
  if (!api) return;
  const want = innerWidth > innerHeight * 1.1;
  const was = on;
  if (want !== on) {
    on = want;
    api.menu.classList.toggle('lb', on);
    const top = api.menu.querySelector('.hub-top')!;
    if (on) top.querySelector('.spacer')!.before(api.nav);
    else {
      api.menu.querySelector('.lb-more')!.before(api.nav);
      api.menu.scrollTop = 0;
    }
  }
  if (!on) return;
  // rolado, o anúncio sai: guarda as medidas para as fileiras não pularem debaixo do dedo
  if (want === was && api.menu.classList.contains('lb-down') && lastW === innerWidth) return paint();
  lastW = innerWidth;
  const cs = getComputedStyle(api.menu);
  // sem anúncio embaixo, o que é de tocar fica acima da barra do Android
  const ad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ad-bottom')) || 0;
  // com anúncio: tudo que é de tocar fica acima dele, com um respiro (toque sem querer)
  const h = api.menu.clientHeight - (ad ? ad + 6 : Math.max(parseFloat(cs.paddingBottom) || 0, edges().b));
  api.menu.style.setProperty('--lh', `${h}px`);
  api.menu.style.setProperty('--mh', `${api.menu.clientHeight}px`);
  api.menu.style.setProperty('--k', String(Math.max(0.9, Math.min(1.7, h / 400)).toFixed(3)));
  paint();
}

/** cena do jogo escolhido, trocando com esmaecido */
function paint(): void {
  if (!on) return;
  const id = api.selected();
  for (const e of shelves.querySelectorAll<HTMLElement>('.lb-card')) e.classList.toggle('on', e.dataset.game === id);
  if (id === shown) return;
  shown = id;
  const next = document.createElement('i');
  const bg = CAPAS.has(id) ? id : CAPAS.has('lobby') ? 'lobby' : '';
  if (bg) next.style.backgroundImage = `url(${capaUrl(bg)})`;
  else next.className = 'plain';
  photo.append(next);
  requestAnimationFrame(() => next.classList.add('in'));
  const old = [...photo.children].slice(0, -1);
  setTimeout(() => old.forEach((o) => o.remove()), 700);
}

export function buildShelves(): void {
  if (!api) return;
  more.innerHTML = `<span>${t('lb.all', 'Todos os jogos')}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>`;
  const games = api.games();
  const used = new Set(ROWS.flatMap((r) => r.ids));
  const rows = ROWS.map((r) => ({ id: r.id, name: r.name(), defs: r.ids.map((i) => games.find((g) => g.id === i)).filter((g): g is MiniGameDef => !!g) }));
  const rest = games.filter((g) => !used.has(g.id) && !g.id.startsWith('__'));
  if (rest.length) rows.push({ id: 'mais', name: t('lb.moreGames', 'Mais jogos'), defs: rest });
  shelves.innerHTML = '';
  for (const r of rows) {
    if (!r.defs.length) continue;
    const sec = document.createElement('section');
    sec.className = 'lb-row';
    sec.innerHTML = `<h3></h3><div class="lb-cards"></div>`;
    sec.querySelector('h3')!.textContent = r.name;
    const line = sec.querySelector('.lb-cards')!;
    for (const g of r.defs) line.append(card(g));
    shelves.append(sec);
  }
  shown = '';
  paint();
}

function card(g: MiniGameDef): HTMLElement {
  const b = document.createElement('button');
  b.className = 'lb-card';
  b.dataset.game = g.id;
  b.style.setProperty('--c1', g.theme.bg[0]);
  b.style.setProperty('--c2', g.theme.bg[1]);
  b.innerHTML = `<span class="lb-art"></span>${g.online ? `<em>${icon('user', { size: 14 })}</em>` : ''}<b></b>`;
  b.querySelector('b')!.textContent = g.name;
  const art = b.querySelector('.lb-art')!;
  if (CAPAS.has(g.id)) {
    const im = new Image();
    im.loading = 'lazy';
    im.decoding = 'async';
    im.alt = '';
    im.src = capaUrl(g.id);
    art.append(im);
  } else {
    // sem capa ainda: um quadro do desenho do jogo, feito só quando a capa aparece na tela
    const cv = document.createElement('canvas');
    cv.width = 400;
    cv.height = 225;
    art.append(cv);
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const x = cv.getContext('2d')!;
      x.scale(1.25, 1.25);
      api.draw(g, x, 320, 180);
    });
    io.observe(cv);
  }
  b.onclick = () => {
    api.pick(g.id);
    api.menu.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return b;
}
