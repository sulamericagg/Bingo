/* ============================================================
 *  MOUSE PRESO NA MIRA (Pointer Lock) + ponto de mira padrão.
 *  - prende quando o jogo 3D está valendo no modo teclado+mouse (no primeiro clique; depois sozinho);
 *  - solta sozinho quando abre menu / inventário / diálogo (./context.ts) e prende de novo ao fechar;
 *  - Esc (o navegador solta o mouse e engole a tecla) vira a ação "pausa" do jogo;
 *  - o movimento do mouse preso vai para `vin.mdx/mdy`, lido pelo LookDrag de src/ui/touch.
 * ============================================================ */
import { vin } from './state';

let onEscape: (() => void) | null = null;
let weExited = false;
/** depois de o JOGADOR soltar (Esc) o navegador só deixa prender de novo com um clique */
let needGesture = true;
let wanted = false;
let failAt = 0;
let dot: HTMLDivElement | null = null;
let hint: HTMLDivElement | null = null;

function change(): void {
  const was = vin.locked;
  vin.locked = !!document.pointerLockElement;
  document.documentElement.classList.toggle('in-locked', vin.locked);
  if (!vin.locked) vin.mdx = vin.mdy = 0;
  if (was && !vin.locked) {
    if (weExited) needGesture = false;
    else {
      needGesture = true;
      if (wanted) onEscape?.();
    }
    weExited = false;
  }
}

function move(e: MouseEvent): void {
  if (!vin.locked || !e.isTrusted) return;
  // alguns navegadores mandam um salto enorme no primeiro evento depois de prender
  const dx = e.movementX || 0,
    dy = e.movementY || 0;
  if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
  vin.mdx += dx;
  vin.mdy += dy;
}

export function initLock(escape: () => void): void {
  onEscape = escape;
  document.addEventListener('pointerlockchange', change);
  document.addEventListener('pointerlockerror', () => {
    failAt = performance.now();
    needGesture = true;
  });
  document.addEventListener('mousemove', move, true);
}

/** Tenta prender o mouse em `target` (chame dentro de um clique quando `needsGesture()`). */
export function tryLock(target: HTMLElement | null): void {
  if (!target || vin.locked || !target.requestPointerLock) return;
  if (performance.now() - failAt < 1300) return;
  try {
    // movimento cru (sem aceleração do sistema) quando o navegador tem; senão o normal
    const p = (target.requestPointerLock as (o?: { unadjustedMovement?: boolean }) => Promise<void> | void).call(target, { unadjustedMovement: true });
    if (p && typeof (p as Promise<void>).catch === 'function')
      (p as Promise<void>).catch(() => {
        try {
          const q = target.requestPointerLock() as unknown as Promise<void> | void;
          if (q && typeof (q as Promise<void>).catch === 'function') (q as Promise<void>).catch(() => (failAt = performance.now()));
        } catch {
          failAt = performance.now();
        }
      });
  } catch {
    failAt = performance.now();
  }
}

export function unlock(): void {
  if (!document.pointerLockElement) return;
  weExited = true;
  try {
    document.exitPointerLock();
  } catch {
    /* já soltou */
  }
}

export function needsGesture(): boolean {
  return needGesture;
}

/**
 * Chamado pelo roteador ~8×/s: `want` = modo teclado+mouse, jogo 3D valendo. Prende/solta conforme.
 * `cross` = mostrar o ponto de mira padrão (jogo sem mira própria, câmera em 1ª pessoa).
 */
export function lockTick(want: boolean, target: HTMLElement | null, cross: boolean, clickHint: string): void {
  wanted = want;
  if (want && !vin.locked && !needGesture) tryLock(target);
  else if (!want && vin.locked) unlock();
  // ponto de mira
  if (cross) {
    if (!dot) {
      dot = document.createElement('div');
      dot.className = 'in-xhair';
      dot.setAttribute('aria-hidden', 'true');
      document.body.appendChild(dot);
    }
    dot.style.display = '';
  } else if (dot) dot.style.display = 'none';
  // "clique para mirar" (só quando o navegador exige o clique)
  const showHint = want && !vin.locked && needGesture;
  if (showHint) {
    if (!hint) {
      hint = document.createElement('div');
      hint.className = 'in-clickhint';
      document.body.appendChild(hint);
    }
    hint.textContent = clickHint;
    hint.style.display = '';
  } else if (hint) hint.style.display = 'none';
}
