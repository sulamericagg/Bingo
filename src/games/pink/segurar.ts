/* ============================================================
 *  BLOOP PINK — segurar o dedo parado em cima de uma coisa da cena.
 *  Não disputa com o olhar (que só anda quando o dedo anda) nem com botões:
 *  só vale toque que começou na cena, fora da área do controle de andar.
 * ============================================================ */
const WAIT = 160; // até aparecer o anel
const HOLD = 480; // até abrir
const SLOP = 11;

/** `find` diz o que está em (x, y); `open` abre o menu. Devolve como desligar. */
export function holdTouch<T>(root: HTMLElement, find: (x: number, y: number) => T | null, open: (o: T, x: number, y: number) => void): () => void {
  let id = -1;
  let x0 = 0;
  let y0 = 0;
  let t0 = 0;
  let raf = 0;
  let what: T | null = null;
  let el: HTMLElement | null = null;
  const stop = () => {
    id = -1;
    what = null;
    cancelAnimationFrame(raf);
    el?.remove();
    el = null;
  };
  const tick = () => {
    if (id < 0) return;
    const dt = performance.now() - t0;
    if (dt > WAIT && !el) {
      what = find(x0, y0);
      if (!what) return stop();
      const b = root.getBoundingClientRect();
      el = document.createElement('div');
      el.className = 'pk-hold';
      el.style.left = `${x0 - b.left}px`;
      el.style.top = `${y0 - b.top}px`;
      root.appendChild(el);
    }
    if (el) el.style.setProperty('--k', String(Math.min(1, (dt - WAIT) / (HOLD - WAIT))));
    if (dt >= HOLD && what) {
      const w = what;
      stop();
      return open(w, x0, y0);
    }
    raf = requestAnimationFrame(tick);
  };
  const down = (e: PointerEvent) => {
    if (id >= 0) return stop(); // segundo dedo: é outro gesto
    const el0 = e.target as HTMLElement;
    if (el0 !== root && el0.tagName !== 'CANVAS') return;
    const b = root.getBoundingClientRect();
    // zona do controle de andar
    if (e.pointerType !== 'mouse' && e.clientX - b.left < b.width * 0.42 && e.clientY - b.top > b.height * 0.2) return;
    id = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    t0 = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId === id && Math.hypot(e.clientX - x0, e.clientY - y0) > SLOP) stop();
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId === id) stop();
  };
  root.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  return () => {
    stop();
    root.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', up, true);
  };
}
