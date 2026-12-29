/* OURO TRUCK — peças comuns das telas da empresa. */
import { conteudo } from '../conteudo';
import { sfx } from '../../../3d/common/sfx';
import type { Slot } from '../save';
import type { Job } from '../freight';
import type { Garage } from './garage';
import type { Lot } from './market';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const fmt = (n: number): string => Math.round(n).toLocaleString('pt-BR');
/** 5.0.0 → 5 mi (onde não cabe) */
export const short = (n: number): string => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',').replace(',0', '')} mi` : fmt(n));
export const COIN = '<svg class="oe-cash" viewBox="0 0 34 24" aria-hidden="true"><rect x="4" y="7" width="28" height="15" rx="2.5" fill="#0d7a36"/><rect x="1.5" y="2" width="29" height="16" rx="2.5" fill="#2fc064" stroke="#0a5a28" stroke-width="1.5"/><ellipse cx="16" cy="10" rx="5" ry="5.4" fill="#d9ffe4"/><path d="M16 6v8M18.2 7.6c-1.2-1-4.2-.9-4.2.7 0 1.9 4.3.9 4.3 2.9 0 1.7-3.3 1.8-4.5.6" fill="none" stroke="#0d7a36" stroke-width="1.3" stroke-linecap="round"/></svg>';
/** desenhos finos de uma cor só, para os botões e linhas da empresa */
const L = (d: string) => `<svg class="oe-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const I = {
  back: L('<path d="M14.5 5 8 12l6.5 7"/>'),
  close: L('<path d="M6 6l12 12M18 6 6 18"/>'),
  box: L('<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>'),
  pin: L('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.2"/>'),
  arrow: L('<path d="M5 12h13M13 7l5 5-5 5"/>'),
  crew: '<svg class="oe-i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><circle cx="12" cy="7" r="3.6"/><path d="M1.5 19c0-4 2.5-6 5.5-6 1 0 1.7.2 2.3.5C7.5 14.8 6.5 17 6.5 19zM22.5 19c0-4-2.5-6-5.5-6-1 0-1.7.2-2.3.5 1.8 1.3 2.8 3.5 2.8 5.5zM7.7 20c0-4.5 1.8-7 4.3-7s4.3 2.5 4.3 7z"/></svg>',
  car: L('<path d="M3 16v-4l2.5-1L8 7h8l2.5 4 2.5 1v4zM9 3.5h6"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>'),
  clock: L('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
  video: L('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>'),
  sun: L('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/>'),
  moon: L('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'),
  rain: L('<path d="M7 14a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17 14zM8 17l-1 3M12.5 17l-1 3M17 17l-1 3"/>'),
  dice: L('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="3"/>'),
  check: L('<path d="M5 12.5 10 17.5 19.5 7"/>'),
  plus: L('<path d="M12 5v14M5 12h14"/>'),
  up: L('<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>'),
  wrench: L('<path d="M15 4.5a5 5 0 0 0-5.8 6.7L4 16.5 7.5 20l5.3-5.2A5 5 0 0 0 19.5 9l-3 2.5-3-3z"/>'),
  drop: '<svg class="oe-i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.500c4 5.200 6.500 8.400 6.500 12a6.500 6.500 0 0 1-13 0c0-3.600 2.500-6.800 6.500-12z"/></svg>',
  bolt: L('<path d="M13 3 5.500 13.500H12L11 21l7.500-10.500H12z"/>'),
  hand: L('<path d="M9 12V5.500a1.600 1.600 0 0 1 3.200 0V11l5 1.200c1.300.3 1.900 1.300 1.700 2.600L18 20.500h-7L6.500 15c-.8-1.200.7-2.500 1.800-1.700z"/>'),
  star: '<svg class="oe-i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
};
/** o que cada aba recebe */
export interface Desk {
  s: Slot;
  garage: Garage;
  /** nome da empresa */
  firm: string;
  /** mudou dinheiro ou empresa: grava e atualiza o topo (`again` refaz os avisos do celular) */
  sync(again?: boolean): void;
  /** janela por cima de tudo; devolve o elemento e quem fecha */
  modal(html: string, cls?: string, onClose?: () => void): { el: HTMLElement; close(): void };
  /** aviso pequeno em cima */
  say(text: string, tone?: 'good' | 'bad'): void;
  go(tab: Tab): void;
  /** janela do clima (ou a sala de espera, no comboio) e, depois, a estrada. `lot` = lugar no mural */
  leave(j: Job, lot?: Lot): void;
  /** fretes que dá para passar a um motorista: os do mural agora e os ganhos no leilão */
  board(): { job: Job; lot?: Lot }[];
  /** pega o frete do mural. Falso = outra pessoa levou (já avisa) */
  grab(lot?: Lot): Promise<boolean>;
}
/** aba Online, sala de espera e etiqueta de comboio */
export const juntos = (): boolean => conteudo.juntos?.() ?? false;
export type Tab = 'fretes' | 'oficina' | 'empresa' | 'online';
export interface Page {
  el: HTMLElement;
  show(): void;
  hide(): void;
  tick?(dt: number): void;
  /** botão de voltar do aparelho: volta um passo dentro da aba. Falso = já está no começo */
  back?(): boolean;
  dispose?(): void;
  /** cena própria no lugar da garagem */
  view?: { render(W: number, H: number, dt: number): void; drag(dx: number, dy: number, H: number): void; pinch(k: number): void; tap(x: number, y: number): void };
  /** espaço ocupado em volta do caminhão: [esquerda, topo, direita, baixo] */
  free(W: number, H: number): [number, number, number, number];
}
export const h = (cls: string, html = ''): HTMLElement => {
  const e = document.createElement('div');
  e.className = cls;
  e.innerHTML = html;
  return e;
};
/** toque delegado: chama com o elemento [data-k] tocado */
export function taps(el: HTMLElement, fn: (k: string, v: string, b: HTMLElement) => void): void {
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]');
    if (!b || !el.contains(b) || (b as HTMLButtonElement).disabled) return;
    sfx.click();
    fn(b.dataset.k!, b.dataset.v ?? '', b);
  });
}
/** quanto falta para poder comprar aparece tremendo */
export const nope = (b: HTMLElement): void => {
  b.classList.remove('oe-no');
  void b.offsetWidth;
  b.classList.add('oe-no');
};
