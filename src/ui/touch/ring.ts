/* ============================================================
 *  ANEL DE PROGRESSO em volta de um botão (segurar, carregar força, interagir) — UM desenho só
 *  para todos os jogos, sempre CENTRADO e do formato do botão, em qualquer tamanho de tela e DPR.
 *
 *  Por que existe: os anéis antigos eram desenhados com medidas fixas em px (`inset:-5px` + máscara
 *  radial de 31px, SVG de 100px…) e ancorados na caixa de PADDING do botão. Bastava o botão mudar de
 *  tamanho (mínimo de 56px do .tc-btn, rótulo traduzido mais largo, escala por idade, media query)
 *  ou ter borda mais grossa embaixo para o anel ficar torto/descentrado. Aqui o anel MEDE o botão
 *  (ResizeObserver) e se ancora no centro da caixa de BORDA.
 *
 *    const ring = holdRing(botao, { color: '#ff3e6a' });
 *    ring.set(0.4);   // 0..1 (0 esconde)
 *    ring.destroy();
 *
 *  O botão precisa deixar o filho passar da borda (sem `overflow:hidden`); se for `position:static`
 *  vira `relative`.
 * ============================================================ */
const NS = 'http://www.w3.org/2000/svg';

export interface HoldRingOpts {
  /** espaço entre a borda do botão e o anel (px, padrão 3) */
  gap?: number;
  /** espessura do traço (px, padrão 5) */
  width?: number;
  /** cor do progresso (padrão branco) */
  color?: string;
  /** cor do trilho de fundo (padrão: sem trilho) */
  track?: string;
}
export interface HoldRing {
  readonly el: SVGSVGElement;
  /** progresso 0..1 (≤ 0 esconde) */
  set(p: number): void;
  /** remede o botão agora (normalmente automático) */
  refresh(): void;
  destroy(): void;
}

let cssDone = false;
function css(): void {
  if (cssDone || typeof document === 'undefined') return;
  cssDone = true;
  const s = document.createElement('style');
  s.id = 'tc-hold-css';
  s.textContent = `.tc-hold{position:absolute;transform:translate(-50%,-50%);pointer-events:none;overflow:visible;display:block;max-width:none;max-height:none;opacity:0;transition:opacity .12s}
.tc-hold.on{opacity:1}
.tc-hold rect{fill:none;stroke-linecap:round}
.tc-hold .tc-hold-bar{transition:stroke-dashoffset .07s linear}`;
  document.head.appendChild(s);
}

export function holdRing(btn: HTMLElement, o: HoldRingOpts = {}): HoldRing {
  css();
  const gap = o.gap ?? 3;
  const w = o.width ?? 5;
  if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'tc-hold');
  svg.setAttribute('aria-hidden', 'true');
  const mk = (cls: string, color: string): SVGRectElement => {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('class', cls);
    r.setAttribute('stroke', color);
    r.setAttribute('stroke-width', String(w));
    r.setAttribute('pathLength', '100');
    svg.appendChild(r);
    return r;
  };
  const track = o.track ? mk('tc-hold-track', o.track) : null;
  const bar = mk('tc-hold-bar', o.color ?? '#fff');
  bar.setAttribute('stroke-dasharray', '100 100');
  bar.setAttribute('stroke-dashoffset', '100');
  btn.appendChild(svg);

  let lw = 0,
    lh = 0,
    lr = -1;
  const layout = (): void => {
    const W = btn.offsetWidth,
      H = btn.offsetHeight;
    if (!W || !H) return;
    const cs = getComputedStyle(btn);
    const raw = cs.borderTopLeftRadius;
    let r = parseFloat(raw) || 0;
    if (raw.includes('%')) r = (Math.min(W, H) * r) / 100;
    r = Math.min(r, Math.min(W, H) / 2);
    // centro da caixa de BORDA, em coordenadas da caixa de padding (onde o absolute se ancora)
    svg.style.left = W / 2 - btn.clientLeft + 'px';
    svg.style.top = H / 2 - btn.clientTop + 'px';
    if (W === lw && H === lh && r === lr) return;
    lw = W;
    lh = H;
    lr = r;
    const sw = W + 2 * (gap + w),
      sh = H + 2 * (gap + w);
    svg.setAttribute('width', String(sw));
    svg.setAttribute('height', String(sh));
    // inline: ganha de regras do jogo como `.hud svg{width:24px}`
    svg.style.width = sw + 'px';
    svg.style.height = sh + 'px';
    svg.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
    for (const el of [track, bar]) {
      if (!el) continue;
      el.setAttribute('x', String(w / 2));
      el.setAttribute('y', String(w / 2));
      el.setAttribute('width', String(sw - w));
      el.setAttribute('height', String(sh - w));
      el.setAttribute('rx', String(r + gap + w / 2));
    }
  };
  layout();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(layout) : null;
  ro?.observe(btn);
  let last = -1;
  return {
    el: svg,
    set(p: number): void {
      const v = Math.max(0, Math.min(1, p || 0));
      if (v === last) return;
      if (last <= 0 && v > 0) layout(); // apareceu agora (o botão pode ter estado escondido)
      last = v;
      svg.classList.toggle('on', v > 0);
      bar.setAttribute('stroke-dashoffset', String(100 * (1 - v)));
    },
    refresh: layout,
    destroy(): void {
      ro?.disconnect();
      svg.remove();
    },
  };
}
