/* ============================================================
 *  Eventos de ponteiro SINTÉTICOS (teclado/controle apertando um botão do HUD, cursor virtual).
 *  Muitos botões fazem `el.setPointerCapture(e.pointerId)` no pointerdown; com um ponteiro que o
 *  navegador não conhece isso lança InvalidStateError e ABORTA o resto do tratador do jogo.
 *  Aqui a captura falha em silêncio — só enquanto um evento sintético nosso está sendo entregue.
 * ============================================================ */
let depth = 0;
let patched = false;

function patch(): void {
  if (patched || typeof Element === 'undefined') return;
  patched = true;
  const P = Element.prototype as Element & { setPointerCapture(id: number): void; releasePointerCapture(id: number): void };
  for (const k of ['setPointerCapture', 'releasePointerCapture'] as const) {
    const orig = P[k];
    if (typeof orig !== 'function') continue;
    P[k] = function (this: Element, id: number): void {
      if (!depth) return orig.call(this, id);
      try {
        orig.call(this, id);
      } catch {
        /* ponteiro sintético: não há o que capturar */
      }
    };
  }
}

/** Entrega um evento sintético a `el` (capturas de ponteiro dentro dos tratadores não lançam). */
export function synthDispatch(el: EventTarget, ev: Event): boolean {
  patch();
  depth++;
  try {
    return el.dispatchEvent(ev);
  } finally {
    depth--;
  }
}
