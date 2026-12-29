/* Peças da moldura do aplicativo: marca, ícones e janela pequena. */
export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const MARCA = '<span>Ouro</span> <em>Truck</em>';

const D = {
  engrenagem: '<path d="M10.300 3h3.400l.5 2.500 1.700.7 2.100-1.400 2.400 2.400-1.400 2.100.7 1.700 2.300.5v3l-2.300.5-.7 1.700 1.400 2.100-2.400 2.400-2.100-1.400-1.700.7-.5 2.500h-3.400l-.5-2.500-1.700-.7L6 21.200l-2.400-2.400L5 16.700 4.300 15 2 14.500v-3l2.300-.5L5 9.300 3.600 7.200 6 4.800l2.100 1.400 1.700-.7z"/><circle cx="12" cy="13" r="3.200"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  lapis: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/>',
  lixo: '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13"/>',
  ir: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const svg = (k: keyof typeof D): string => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${D[k]}</svg>`;

export interface Janela {
  el: HTMLElement;
  fechar(): void;
  fim: (() => void) | null;
}
/** janela por cima do menu; toque fora ou no X fecha */
export function janela(host: HTMLElement, titulo: string, html: string, classe = ''): Janela {
  const el = document.createElement('div');
  el.className = `oa-jan ${classe}`;
  el.innerHTML = `<section role="dialog" aria-modal="true"><header><h2>${esc(titulo)}</h2><button class="oa-ib" data-x>${svg('fechar')}</button></header><div class="oa-cont">${html}</div></section>`;
  const j: Janela = {
    el,
    fim: null,
    fechar: () => {
      if (!el.isConnected) return;
      el.remove();
      j.fim?.();
    },
  };
  el.addEventListener('click', (e) => (e.target === el || (e.target as HTMLElement).closest('[data-x]')) && j.fechar());
  host.appendChild(el);
  return j;
}
