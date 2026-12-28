/* ============================================================
 *  NAVEGAÇÃO POR FOCO (jogar na TV): setas / direcional / analógico andam entre os botões de QUALQUER
 *  tela (hub, menu inicial padrão, ajustes, loja, diálogos, inventários, HUD) e um anel bem visível
 *  mostra onde está o foco. Confirmar = Enter/Espaço/A(✕) · Voltar = Esc/B(○) (sempre fecha: usa o
 *  mesmo "voltar" do Android).
 *
 *  Não precisa de marcação: os candidatos são os elementos clicáveis VISÍVEIS e NÃO COBERTOS
 *  (teste de acerto com elementFromPoint) — um diálogo por cima tira sozinho o que está atrás,
 *  então não há armadilha de foco nem foco "vazando" para trás do modal.
 *  Marcação opcional:  data-nav-default (foco inicial) · data-nav-skip (ignora o elemento e os filhos).
 *  Quem dirige: src/ui/input/router.ts.  Guia: docs/CONTROLES.md §"Navegação por foco".
 * ============================================================ */

import { synthDispatch } from '../input/synth';

export type NavDir = 'up' | 'down' | 'left' | 'right';

const SEL =
  'button,a[href],summary,input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=option],[role=checkbox],[role=switch],[tabindex]:not([tabindex="-1"]),.sm-slot,[data-nav],[data-open],[data-close]';
const DEFAULTS = ['[data-nav-default]', '.sm-dlg .sm-yes', '.sm-play', '[data-gh=resume]', '.hub-card.on .hub-play', '.hub-play', '.btn-play', '.pc-primary'];

const CSS = `
.nav-ring{position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none;box-sizing:border-box;border:4px solid #fff;border-radius:14px;box-shadow:0 0 0 3px #2a0b5c,0 0 0 6px #5ef0ff,0 0 22px 6px rgba(94,240,255,.75);opacity:0;transition:opacity .12s,transform .09s cubic-bezier(.2,.8,.3,1.2),width .09s,height .09s;will-change:transform}
.nav-ring.on{opacity:1;animation:navPulse 1.1s ease-in-out infinite alternate}
@keyframes navPulse{to{box-shadow:0 0 0 3px #2a0b5c,0 0 0 8px #ffd34a,0 0 26px 9px rgba(255,211,74,.7)}}
@media (prefers-reduced-motion:reduce){.nav-ring.on{animation:none}}
html[data-input=touch] .nav-ring{display:none}
`;

let ring: HTMLDivElement | null = null;
let cur: HTMLElement | null = null;
let shown = false;
let raf = 0;

function ensure(): HTMLDivElement {
  if (ring) return ring;
  const s = document.createElement('style');
  s.id = 'nav-css';
  s.textContent = CSS;
  document.head.appendChild(s);
  ring = document.createElement('div');
  ring.className = 'nav-ring';
  ring.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ring);
  return ring;
}

/* ------------------------------ candidatos ------------------------------ */

function styleVisible(el: Element): boolean {
  const cs = getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.pointerEvents !== 'none';
}

/** o ponto (x,y) acerta `el` (ou algo dentro / o rótulo que o contém)? */
function hits(el: Element, x: number, y: number): boolean {
  const top = document.elementFromPoint(x, y);
  return !!top && (el === top || el.contains(top) || (top.tagName === 'LABEL' && top.contains(el)));
}

function scrollParent(el: Element): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
    if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 4) return p;
  }
  return null;
}

interface Cand {
  el: HTMLElement;
  r: DOMRect;
}

function onTop(el: HTMLElement, r: DOMRect, scrollOk: Map<HTMLElement, boolean>): boolean {
  const W = innerWidth,
    H = innerHeight;
  const inView = r.right > 2 && r.bottom > 2 && r.left < W - 2 && r.top < H - 2;
  if (inView) {
    const x0 = Math.max(1, r.left + 2),
      x1 = Math.min(W - 1, r.right - 2),
      y0 = Math.max(1, r.top + 2),
      y1 = Math.min(H - 1, r.bottom - 2);
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    if (hits(el, cx, cy) || hits(el, x0 + (x1 - x0) * 0.2, cy) || hits(el, x0 + (x1 - x0) * 0.8, cy) || hits(el, cx, y0 + (y1 - y0) * 0.25)) return true;
  }
  // fora da área visível de uma lista que rola: vale se a lista está por cima
  const sp = scrollParent(el);
  if (!sp) return false;
  let ok = scrollOk.get(sp);
  if (ok === undefined) {
    const s = sp.getBoundingClientRect();
    const x = Math.max(1, Math.min(W - 1, (Math.max(0, s.left) + Math.min(W, s.right)) / 2));
    const y = Math.max(1, Math.min(H - 1, (Math.max(0, s.top) + Math.min(H, s.bottom)) / 2));
    const top = document.elementFromPoint(x, y);
    ok = !!top && (sp === top || sp.contains(top));
    scrollOk.set(sp, ok);
  }
  if (!ok) return false;
  // dentro da lista, mas escondido por rolagem (não por estar atrás de outra coisa)
  const s = sp.getBoundingClientRect();
  return r.bottom <= s.top + 4 || r.top >= s.bottom - 4 || r.right <= s.left + 4 || r.left >= s.right - 4 || !inView;
}

function candidates(): Cand[] {
  const out: Cand[] = [];
  const seen = new Set<HTMLElement>();
  const scrollOk = new Map<HTMLElement, boolean>();
  const list = document.querySelectorAll<HTMLElement>(SEL);
  for (let i = 0; i < list.length; i++) {
    let el = list[i];
    // caixa de marcar dentro de um rótulo: o alvo é o rótulo inteiro
    if (el.tagName === 'INPUT' && /checkbox|radio/.test((el as HTMLInputElement).type)) el = (el.closest('label') as HTMLElement) || el;
    if (seen.has(el)) continue;
    seen.add(el);
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' || el.hidden) continue;
    if (el.closest('[data-nav-skip],.in-hide,.nav-ring')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) continue;
    if (!styleVisible(el)) continue;
    if (!onTop(el, r, scrollOk)) continue;
    out.push({ el, r });
  }
  // botão dentro de outro candidato (cartão clicável com botões): fica só o de dentro e o de fora, sem duplicar rótulos
  return out;
}

function valid(el: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4 || !styleVisible(el)) return false;
  return onTop(el, r, new Map());
}

/* ------------------------------ anel ------------------------------ */

function place(): void {
  raf = 0;
  if (!shown || !ring) return;
  if (!cur || !cur.isConnected) {
    ring.classList.remove('on');
    return;
  }
  const r = cur.getBoundingClientRect();
  if (r.width < 2) {
    ring.classList.remove('on');
  } else {
    const pad = 5;
    ring.style.width = r.width + pad * 2 + 'px';
    ring.style.height = r.height + pad * 2 + 'px';
    ring.style.transform = `translate(${r.left - pad}px,${r.top - pad}px)`;
    const br = parseFloat(getComputedStyle(cur).borderTopLeftRadius) || 0;
    ring.style.borderRadius = Math.min(Math.max(r.width, r.height), Math.max(10, br + pad)) + 'px';
    ring.classList.add('on');
  }
  raf = requestAnimationFrame(place);
}

/** Mostra/esconde o anel (some ao tocar/mexer o mouse; o foco é lembrado). */
export function navShow(on: boolean): void {
  if (on === shown) return;
  shown = on;
  const el = ensure();
  if (!on) {
    el.classList.remove('on');
    cancelAnimationFrame(raf);
    raf = 0;
  } else if (!raf) raf = requestAnimationFrame(place);
}
export function navVisible(): boolean {
  return shown;
}
export function navCurrent(): HTMLElement | null {
  return valid(cur) ? cur : null;
}

function focus(el: HTMLElement | null): void {
  cur = el;
  if (!el) return;
  try {
    if (el.tabIndex < 0 && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  } catch {
    /* não focável: o anel basta */
  }
  // dentro de lista que rola: traz para a vista
  const r = el.getBoundingClientRect();
  if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth || scrollParent(el)) {
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch {
      /* navegador velho */
    }
  }
  navShow(true);
}

/** Foco inicial da tela atual: marcação, botão principal conhecido ou o maior botão visível. */
export function navDefault(): HTMLElement | null {
  const c = candidates();
  if (!c.length) return null;
  for (const s of DEFAULTS) {
    const hit = c.find((x) => x.el.matches(s));
    if (hit) return hit.el;
  }
  let best: Cand | null = null;
  let score = -1;
  const W = innerWidth,
    H = innerHeight;
  for (const x of c) {
    if (x.r.bottom < 0 || x.r.top > H || x.r.right < 0 || x.r.left > W) continue;
    const s = Math.min(x.r.width * x.r.height, W * H * 0.2);
    if (s > score) {
      score = s;
      best = x;
    }
  }
  return (best ?? c[0]).el;
}

/** Garante que há um foco válido e o anel aparece (controle ligado / primeira seta). true = tem foco. */
export function navEnsure(): boolean {
  if (valid(cur)) {
    navShow(true);
    return true;
  }
  focus(navDefault());
  return !!cur;
}

/**
 * Anda o foco. Devolve false se não há para onde ir naquela direção (quem chama pode deixar a tecla
 * seguir, ex.: ← → trocam o jogo no carrossel do hub).
 */
export function navMove(dir: NavDir): boolean {
  if (!valid(cur)) {
    focus(navDefault());
    return !!cur;
  }
  // ajuste de valor: ← → num controle deslizante ou numa lista de escolha
  if (dir === 'left' || dir === 'right') {
    const inp = cur.tagName === 'INPUT' ? (cur as HTMLInputElement) : null;
    if (inp && inp.type === 'range') {
      const step = Number(inp.step) || (Number(inp.max) - Number(inp.min)) / 20 || 1;
      const v = Math.max(Number(inp.min), Math.min(Number(inp.max), Number(inp.value) + (dir === 'right' ? step : -step)));
      inp.value = String(v);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    if (cur.tagName === 'SELECT') {
      const s = cur as HTMLSelectElement;
      const n = Math.max(0, Math.min(s.options.length - 1, s.selectedIndex + (dir === 'right' ? 1 : -1)));
      if (n !== s.selectedIndex) {
        s.selectedIndex = n;
        s.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }
  }
  const from = cur.getBoundingClientRect();
  const fx = from.left + from.width / 2,
    fy = from.top + from.height / 2;
  const horiz = dir === 'left' || dir === 'right';
  const sign = dir === 'right' || dir === 'down' ? 1 : -1;
  let best: HTMLElement | null = null;
  let bs = Infinity;
  let beam: HTMLElement | null = null;
  let bsBeam = Infinity;
  for (const c of candidates()) {
    if (c.el === cur || c.el.contains(cur) || cur.contains(c.el)) continue;
    const r = c.r;
    const cx = r.left + r.width / 2,
      cy = r.top + r.height / 2;
    // avanço no eixo da seta (entre bordas) e desvio no outro eixo
    const adv = horiz ? (sign > 0 ? r.left - from.right : from.left - r.right) : sign > 0 ? r.top - from.bottom : from.top - r.bottom;
    const cAdv = horiz ? (cx - fx) * sign : (cy - fy) * sign;
    if (cAdv < 4) continue; // não está naquele lado
    // ainda "em cima" do atual no eixo da seta (vizinho na diagonal, colado): não é para lá —
    // numa barra, → segue a fileira em vez de cair no botão de baixo
    const side = Math.min(horiz ? from.width : from.height, horiz ? r.width : r.height);
    if (adv < -side * 0.35) continue;
    const lo = horiz ? Math.max(r.top, from.top) : Math.max(r.left, from.left);
    const hi = horiz ? Math.min(r.bottom, from.bottom) : Math.min(r.right, from.right);
    const overlap = hi - lo;
    const off = overlap > 0 ? 0 : horiz ? Math.abs(cy - fy) : Math.abs(cx - fx);
    const a = Math.max(0, adv);
    // quase na diagonal oposta: só se não houver nada melhor
    if (off > a * 4 + Math.max(from.width, from.height) * 2 + 40) continue;
    const s = a + off * 2.4 + (overlap > 0 ? 0 : 24) + (adv < -2 ? 30 : 0);
    if (s < bs) {
      bs = s;
      best = c.el;
    }
    // "na faixa": alinhado com o atual no eixo da seta. Quem está na fileira/coluna ganha de um vizinho
    // mais perto na diagonal (na barra de cima, → vai até o fim da barra em vez de descer)
    if (overlap > 0 && adv >= -2 && a < bsBeam) {
      bsBeam = a;
      beam = c.el;
    }
  }
  if (beam) best = beam;
  if (!best) {
    navShow(true);
    return false;
  }
  focus(best);
  return true;
}

/** Depuração/QA: o que o foco enxerga agora. */
export function navCandidates(): { text: string; x: number; y: number }[] {
  return candidates().map((c) => ({ text: (c.el.textContent || c.el.getAttribute('aria-label') || c.el.className || '').trim().replace(/\s+/g, ' ').slice(0, 24), x: Math.round(c.r.left + c.r.width / 2), y: Math.round(c.r.top + c.r.height / 2) }));
}

/** Tab / Shift+Tab: próximo/anterior na ordem do documento (dá a volta). */
export function navCycle(back: boolean): void {
  const c = candidates().map((x) => x.el);
  if (!c.length) return;
  const i = cur ? c.indexOf(cur) : -1;
  focus(c[(i + (back ? -1 : 1) + c.length) % c.length] ?? c[0]);
}

/** O elemento com foco responde sozinho a Enter/Espaço do teclado? (botão/âncora/campo de verdade) */
export function navNativeKey(): boolean {
  return !!cur && document.activeElement === cur && /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(cur.tagName);
}

/** Toque sintético num elemento (pointerdown/up + click) — serve para botões de `bindButton` e de `onclick`. */
export function pressElement(el: HTMLElement, phase: 'down' | 'up' | 'tap' = 'tap'): void {
  const r = el.getBoundingClientRect();
  const o: PointerEventInit = { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window };
  if (phase !== 'up') synthDispatch(el, new PointerEvent('pointerdown', { ...o, buttons: 1 }));
  if (phase !== 'down') {
    synthDispatch(el, new PointerEvent('pointerup', { ...o, buttons: 0 }));
    // rótulo com caixa de marcar, botões comuns, cartões: o clique faz o trabalho
    el.click();
  }
}

/** Confirmar (A / ✕ / Enter em elemento não-nativo). false = não havia foco. */
export function navActivate(): boolean {
  if (!valid(cur)) {
    focus(navDefault());
    return false;
  }
  const el = cur;
  if (el.tagName === 'INPUT' && !/checkbox|radio|button|submit|range/.test((el as HTMLInputElement).type)) {
    el.focus();
    return true;
  }
  if (el.tagName === 'SELECT' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'range')) return true;
  pressElement(el);
  // a tela pode ter mudado (abriu diálogo, trocou de página): revalida no próximo quadro
  requestAnimationFrame(() => {
    if (shown && !valid(cur)) focus(navDefault());
  });
  return true;
}

/** Esquece o foco (trocou de tela/jogo). */
export function navReset(): void {
  cur = null;
  if (ring) ring.classList.remove('on');
}
