/* ============================================================
 *  HUD3D — kit de HUD com volume para os jogos (guia: docs/HUD3D.md)
 *   btn()/ring()       botão redondo e anel que enche em volta dele (texto HTML)
 *   pedals()           freio + acelerador desenhados como pedal (texto HTML)
 *   SteerWheel         volante de toque (dedo, controle); read() → -1..1
 *   Dash               painel do veículo: velocidade, combustível, carga, marcha
 *   H3I                ícones coloridos
 *  A raiz do HUD leva a classe `h3-root`. Toque: `bindButton` de src/ui/touch.
 * ============================================================ */
import './hud3d.css';
import { tap } from '../../core/haptics';
import { edges } from '../touch';
import { surfaceOf, type TouchClaimer } from '../touch/surface';
import { padStick, vin } from '../input/state';
import { ensureHudDefs, H3I, type H3Icon } from './icons';

export { ensureHudDefs, H3I, type H3Icon } from './icons';

const attr = (s: string) => s.replace(/[&"<]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;' })[c]!);

/** botão redondo. `cls`: classes do jogo + tamanho (sm|big) + cor (amber|green|blue|red) */
export function btn(cls: string, icon: H3Icon, aria: string, extra = ''): string {
  return `<button class="h3-b ${cls}" data-touch-ignore aria-label="${attr(aria)}">${H3I[icon]}${extra}</button>`;
}
/** anel em volta do botão; mude `--v` (0..1) e `--c` */
export const ring = (cls = '') => `<i class="h3-ring ${cls}" hidden></i>`;
/** troca só o desenho do botão (mantém anel, número e ouvintes) */
export function setIcon(b: HTMLElement, icon: H3Icon, aria?: string): void {
  if (b.dataset.ic === icon) return;
  b.dataset.ic = icon;
  b.querySelector(':scope>.h3-ic')?.remove();
  b.insertAdjacentHTML('afterbegin', H3I[icon]);
  if (aria) b.setAttribute('aria-label', aria);
}

/* ---------------- pedais ---------------- */
const pedSvg = (gas: boolean) => {
  const w = gas ? 62 : 78;
  const h = gas ? 132 : 92;
  const c = gas ? '#5fd84a' : '#ff5a3c';
  const id = gas ? 'g' : 'b';
  const ribs: string[] = [];
  // acelerador: frisos em ponta (para a frente); freio: barras retas
  if (gas) for (let y = 34; y < h - 20; y += 15) ribs.push(`<path d="M15 ${y + 6}L31 ${y - 2}L47 ${y + 6}" />`);
  else for (let y = 27; y < h - 18; y += 14) ribs.push(`<path d="M17 ${y}H61" />`);
  const r = ribs.join('');
  return `<svg viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><defs>
    <linearGradient id="h3p-m${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#aab3bc"/><stop offset=".55" stop-color="#e8edf1"/><stop offset="1" stop-color="#5b646d"/></linearGradient>
    <linearGradient id="h3p-r${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#575c63"/><stop offset=".35" stop-color="#31353a"/><stop offset="1" stop-color="#17191c"/></linearGradient></defs>
    <rect x="1.500" y="1.500" width="${w - 3}" height="${h - 3}" rx="${gas ? 15 : 17}" fill="url(#h3p-m${id})" stroke="#16100b" stroke-width="3"/>
    <rect x="7" y="7" width="${w - 14}" height="${h - 14}" rx="${gas ? 10 : 12}" fill="url(#h3p-r${id})" stroke="${c}" stroke-width="3"/>
    <g stroke="#0c0d0f" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 2)">${r}</g>
    <g stroke="#7d858e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${r}</g>
    <g stroke="#c9d0d6" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -1.600)">${r}</g>
    <circle cx="${w / 2}" cy="17" r="3.200" fill="#aab3bc" stroke="#16100b" stroke-width="1.500"/><circle cx="${w / 2}" cy="${h - 15}" r="3.200" fill="#aab3bc" stroke="#16100b" stroke-width="1.500"/>
    <g class="lit"><rect x="7" y="7" width="${w - 14}" height="${h - 14}" rx="11" fill="${c}" opacity=".32"/><rect x="5" y="5" width="${w - 10}" height="${h - 10}" rx="13" stroke="${c}" stroke-width="5"/></g></svg>`;
};
/** freio + acelerador. As classes extras ficam nos botões (o jogo liga com bindButton) */
export function pedals(brakeCls: string, gasCls: string, brakeAria: string, gasAria: string): string {
  return `<button class="h3-ped brk ${brakeCls}" data-touch-ignore aria-label="${attr(brakeAria)}">${pedSvg(false)}</button><button class="h3-ped gas ${gasCls}" data-touch-ignore aria-label="${attr(gasAria)}">${pedSvg(true)}</button>`;
}

/* ---------------- volante ---------------- */
const WHEEL = `<svg viewBox="-70 -70 140 140" fill="none" aria-hidden="true"><defs>
  <linearGradient id="h3w-r" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#6b7077"/><stop offset=".45" stop-color="#2e3237"/><stop offset="1" stop-color="#0f1113"/></linearGradient>
  <linearGradient id="h3w-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f5f7"/><stop offset=".5" stop-color="#a3acb5"/><stop offset="1" stop-color="#59626b"/></linearGradient></defs>
  <g stroke="#16100b" stroke-width="3" fill="url(#h3w-s)" stroke-linejoin="round"><path d="M-53-9C-34-3-28-10-18-13L-16 11C-28 7-38 9-53 7z"/><path d="M53-9C34-3 28-10 18-13L16 11C28 7 38 9 53 7z"/><path d="M-9 14L-7 54H7L9 14z"/></g>
  <circle r="57" stroke="#16100b" stroke-width="19"/><circle r="57" stroke="url(#h3w-r)" stroke-width="13.500"/>
  <path d="M-40.500-40.500A57.300 57.300 0 0 1 14-55.500" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>
  <g stroke="#0b0c0e" stroke-width="2"><path d="M-63.500 8l13-1.500M-63.500-10l13 1.500M63.500 8l-13-1.500M63.500-10l-13 1.500"/></g>
  <path d="M-6-63.500h12l-1 13H-5z" fill="#ff5a3c" stroke="#16100b" stroke-width="2"/>
  <circle r="19.500" fill="url(#h3w-r)" stroke="#16100b" stroke-width="3"/><circle r="13.500" fill="url(#h3-gold)" stroke="#16100b" stroke-width="2"/>
  <path d="M-7.500 4.500L-3-5l6-2.500L8 0 5.500 5.500-1.500 7.500z" fill="#fff3b0" stroke="#b87400" stroke-width="1.800" stroke-linejoin="round"/></svg>`;

export interface WheelOptions {
  /** onde o dedo pega o volante (coordenadas da superfície). Padrão: canto de baixo, à esquerda */
  zone?: (x: number, y: number, r: DOMRect) => boolean;
  /** raio em px (padrão acompanha a ergonomia) */
  radius?: () => number;
  /** folga acima da margem de baixo (px) */
  lift?: () => number;
}
/**
 * Volante de toque. O dedo pega em qualquer lugar da zona e arrasta para o lado; quem segura no
 * aro e puxa para baixo/cima também gira para o lado certo. Solta → volta ao centro.
 */
export class SteerWheel implements TouchClaimer {
  readonly priority = 11;
  readonly el: HTMLDivElement;
  private svg: SVGSVGElement;
  private pid = -1;
  private x0 = 0;
  private y0 = 0;
  /** posição do dedo no aro ao pegar: -1 (esquerda) … 1 (direita) */
  private side = 0;
  private tgt = 0;
  private cur = 0;
  private shown = 99;
  private last = 0;
  private enabled = true;
  private R = 66;
  constructor(
    private surface: HTMLElement,
    private o: WheelOptions = {},
  ) {
    ensureHudDefs();
    this.el = document.createElement('div');
    this.el.className = 'h3-wheel';
    this.el.innerHTML = WHEEL;
    this.svg = this.el.firstElementChild as SVGSVGElement;
    surface.appendChild(this.el);
    surfaceOf(surface).add(this);
    window.addEventListener('resize', this.layout);
    this.layout();
  }
  layout = (): void => {
    const s = parseFloat(getComputedStyle(this.surface).getPropertyValue('--tc-scale')) || 1;
    this.R = this.o.radius?.() ?? Math.round(66 * Math.max(0.9, Math.min(1.25, s)));
    const E = edges();
    const h = this.surface.clientHeight;
    const cx = E.l + this.R + 6;
    const cy = h - E.b - this.R - 4 - (this.o.lift?.() ?? 0);
    this.el.style.transform = `translate(${cx}px,${cy}px)`;
    Object.assign(this.svg.style, { width: this.R * 2.12 + 'px', height: this.R * 2.12 + 'px', left: -this.R * 1.06 + 'px', top: -this.R * 1.06 + 'px' });
    this.cx = cx;
  };
  private cx = 0;
  wants(e: PointerEvent, x: number, y: number, r: DOMRect): boolean {
    if (!this.enabled || this.pid >= 0 || e.pointerType === 'mouse') return false;
    return this.o.zone ? this.o.zone(x, y, r) : x < r.width * 0.42 && y > r.height * 0.3;
  }
  down(e: PointerEvent, x: number, y: number): void {
    this.pid = e.pointerId;
    this.x0 = x;
    this.y0 = y;
    this.side = Math.max(-1, Math.min(1, (x - this.cx) / this.R));
    this.el.classList.add('on');
    tap('light');
  }
  move(_e: PointerEvent, x: number, y: number): void {
    const d = x - this.x0 + (y - this.y0) * this.side * 0.8;
    const n = Math.max(-1, Math.min(1, d / (this.R * 0.95)));
    const a = Math.abs(n) < 0.05 ? 0 : (Math.abs(n) - 0.05) / 0.95;
    this.tgt = Math.sign(n) * (0.72 * a + 0.28 * a * a * a);
  }
  up(): void {
    this.pid = -1;
    this.tgt = 0;
    this.el.classList.remove('on');
  }
  /** -1 (esquerda) … 1 (direita). Chame uma vez por quadro; `force` = direção vinda do teclado */
  read(force?: number): number {
    if (!this.enabled) return 0;
    const now = performance.now();
    vin.joyReadAt = now;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    let t = force ?? this.tgt;
    if (this.pid < 0 && force === undefined) {
      const p = padStick('left');
      if (p) t = Math.abs(p.x) < 0.08 ? 0 : p.x * (0.6 + 0.4 * Math.abs(p.x));
    }
    this.cur += (t - this.cur) * (1 - Math.exp(-dt * (this.pid >= 0 ? 22 : 11)));
    if (Math.abs(this.cur) < 0.004) this.cur = 0;
    const deg = Math.round(this.cur * 115);
    if (deg !== this.shown) {
      this.shown = deg;
      this.svg.style.transform = `rotate(${deg}deg)`;
    }
    return this.cur;
  }
  setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    this.el.hidden = !on;
    if (!on) {
      this.up();
      this.cur = 0;
    } else this.layout();
  }
  destroy(): void {
    window.removeEventListener('resize', this.layout);
    surfaceOf(this.surface).remove(this);
    this.el.remove();
  }
}

/* ---------------- painel do veículo ---------------- */
export interface DashState {
  /** km/h */
  speed: number;
  /** 0..1 (null = este jogo não gasta combustível: mostrador apagado) */
  fuel: number | null;
  /** carga 0..1 (null = não tem); com `setup(…, 'health')` é o estado do veículo (1 = inteiro) */
  load: number | null;
  /** 'D', 'R', 'N', '1'… */
  gear: string;
  /** luz do freio de mão */
  hand?: boolean;
}
const pt = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
};
const arc = (cx: number, cy: number, r: number, a: number, b: number) => `M${pt(cx, cy, r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(cx, cy, r, b)}`;
const face = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#h3d-rim)" stroke="#16100b" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${r - 3.5}" fill="url(#h3d-face)" stroke="#0a0b0d" stroke-width="1.200"/>`;
const needle = (cls: string, cx: number, cy: number, len: number) => `<g class="nd ${cls}" style="transform-origin:${cx}px ${cy}px"><path d="M${cx - 2.6} ${cy + 5}L${cx} ${cy - len}L${cx + 2.6} ${cy + 5}z" fill="#ff5a3c" stroke="#7c140c" stroke-width=".800"/></g><circle cx="${cx}" cy="${cy}" r="4" fill="url(#h3-steel)" stroke="#16100b" stroke-width="1.200"/>`;
/** mostrador pequeno (combustível, carga): arco de -110° a 110° */
const small = (cls: string, cx: number, icon: string, bands: [number, number, string][]) =>
  `<g class="${cls}">${face(cx, 60, 26)}${bands.map(([a, b, c]) => `<path d="${arc(cx, 60, 18.5, a, b)}" stroke="${c}" stroke-width="4.500"/>`).join('')}<svg x="${cx - 9.500}" y="66" width="19" height="19">${icon}</svg>${needle('n', cx, 60, 15)}</g>`;

export class Dash {
  readonly el: HTMLDivElement;
  private v: Record<string, string | number> = {};
  private health = false;
  private q: (s: string) => SVGElement;
  /** `max`: fundo de escala do velocímetro (km/h); `loadIcon`: desenho do mostrador da direita */
  constructor(private max = 60, loadIcon: H3Icon = 'dirt') {
    ensureHudDefs();
    this.el = document.createElement('div');
    this.el.className = 'h3-dash';
    this.q = (s) => this.el.querySelector(s) as SVGElement;
    this.build(loadIcon);
  }
  private build(loadIcon: H3Icon): void {
    this.v = {};
    const ticks: string[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = -120 + i * 20;
      ticks.push(`<path d="M${pt(125, 48, 35.5, a)}L${pt(125, 48, i % 2 ? 32 : 28.5, a)}" stroke="${i > 9 ? '#ff7a5c' : '#e9edf0'}" stroke-width="${i % 2 ? 1.3 : 2.2}"/>`);
      if (i === 4 || i === 8) ticks.push(`<text x="${pt(125, 48, 21.5, a).replace(' ', '" y="')}" dy="2.800" font-size="8" fill="#cfd6dc" text-anchor="middle">${Math.round((this.max * i) / 12)}</text>`);
    }
    this.el.innerHTML = `<svg viewBox="0 0 250 92" fill="none" aria-hidden="true"><defs>
      <linearGradient id="h3d-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a5442"/><stop offset=".16" stop-color="#46362a"/><stop offset="1" stop-color="#1b130d"/></linearGradient>
      <linearGradient id="h3d-rim" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#9aa3ac"/><stop offset=".7" stop-color="#dfe4e8"/><stop offset="1" stop-color="#4d555d"/></linearGradient>
      <radialGradient id="h3d-face" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#2c333b"/><stop offset="1" stop-color="#0b0e11"/></radialGradient></defs>
      <path d="M14 32H70C80 9 101 2 125 2S170 9 180 32H236a12 12 0 0 1 12 12V79a11 11 0 0 1-11 11H13A11 11 0 0 1 2 79V44A12 12 0 0 1 14 32z" fill="url(#h3d-body)" stroke="#16100b" stroke-width="3"/>
      <path d="M14 35H72C82 12 102 5 125 5S168 12 178 35H236" stroke="#fff" stroke-width="1.600" opacity=".28"/>
      ${small('fu', 34, H3I.fuel, [[-110, -62, '#ff5a3c'], [-62, 0, '#ffcf2e'], [0, 110, '#5fd84a']])}
      ${small('lo', 216, H3I[loadIcon], this.health ? [[-110, -44, '#ff5a3c'], [-44, 10, '#ffcf2e'], [10, 110, '#5fd84a']] : [[-110, 40, '#c98350'], [40, 84, '#ffcf2e'], [84, 110, '#ff7a2a']])}
      ${face(125, 48, 42)}${ticks.join('')}
      ${needle('sp', 125, 48, 31)}
      <rect x="107" y="59" width="36" height="20" rx="5" fill="#0a1512" stroke="#3b454e" stroke-width="1.200"/><text class="kn" x="125" y="74.500" font-size="16" fill="#8dffc0" text-anchor="middle">0</text>
      <g><rect x="67" y="62" width="17" height="20" rx="5" fill="#0a1512" stroke="#3b454e" stroke-width="1.200"/><text class="ge" x="75.500" y="77" font-size="14" fill="#ffd23a" text-anchor="middle">N</text></g>
      <g class="hb"><circle cx="174.500" cy="72" r="9" fill="#2a1512" stroke="#3b454e" stroke-width="1.200"/><text x="174.500" y="76.300" font-size="12" fill="#6a3a34" text-anchor="middle">P</text></g></svg>`;
  }
  /** outro veículo: troca o fundo de escala e o desenho da carga */
  setup(max: number, loadIcon: H3Icon, right: 'load' | 'health' = 'load'): void {
    const k = max + loadIcon + right;
    if (this.v.cfg === k) return;
    this.max = max;
    this.health = right === 'health';
    this.build(loadIcon);
    this.v.cfg = k;
  }
  private rot(sel: string, deg: number): void {
    const d = Math.round(deg);
    if (this.v[sel] === d) return;
    this.v[sel] = d;
    this.q(sel).style.transform = `rotate(${d}deg)`;
  }
  private txt(sel: string, s: string): void {
    if (this.v[sel] === s) return;
    this.v[sel] = s;
    this.q(sel).textContent = s;
  }
  set(s: DashState): void {
    const k = Math.abs(s.speed);
    this.rot('.sp', -120 + 240 * Math.min(1.04, k / this.max));
    this.txt('.kn', String(Math.round(k)));
    this.txt('.ge', s.gear);
    const f = s.fuel;
    this.rot('.fu .n', -110 + 220 * Math.max(0, Math.min(1, f ?? 1)));
    this.cls('.fu', 'low', f !== null && f < 0.18);
    this.rot('.lo .n', -110 + 220 * Math.max(0, Math.min(1, s.load ?? 0)));
    this.cls('.lo', 'full', !this.health && (s.load ?? 0) > 0.97);
    this.cls('.lo', 'low', this.health && (s.load ?? 1) < 0.3);
    if (this.v.hb !== +!!s.hand) {
      this.v.hb = +!!s.hand;
      const g = this.q('.hb');
      g.querySelector('circle')!.setAttribute('fill', s.hand ? '#ff3b28' : '#2a1512');
      g.querySelector('text')!.setAttribute('fill', s.hand ? '#fff' : '#6a3a34');
    }
  }
  private cls(sel: string, c: string, on: boolean): void {
    const k = sel + c;
    if (this.v[k] === +on) return;
    this.v[k] = +on;
    this.q(sel).classList.toggle(c, on);
  }
}
