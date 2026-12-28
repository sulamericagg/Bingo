/* ============================================================
 *  CONTEXTO: o jogo está "valendo" (mouse preso na mira, teclas/controle vão para o jogo) ou há um
 *  menu / inventário / diálogo por cima (mouse solto, setas e direcional navegam o foco)?
 *
 *  Sem marcação nos jogos: olha o que está por cima em 3 pontos do meio da tela. Se for o canvas do
 *  jogo ou uma superfície de toque (data-tc-surface, posta por src/ui/touch/surface.ts), é jogo;
 *  qualquer painel clicável por cima (ou as telas conhecidas em OVERLAY) é menu. Vale a maioria.
 *  Um jogo pode forçar: `<div data-input-ctx="menu|play">` em volta da tela.
 * ============================================================ */

const OVERLAY = '.sm-root,.gh-confirm.on,.modal-screen.on,[role=dialog],[aria-modal=true],.i3-root,.gh-loading,.ob-root,.pc-layer,[data-input-ctx=menu]';
const PTS: [number, number][] = [
  [0.5, 0.5],
  [0.5, 0.34],
  [0.36, 0.52],
];

let at = 0;
let play = false;
let el: HTMLElement | null = null;
let forcedMenu = 0;

function probe(x: number, y: number): HTMLElement | null {
  const top = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!top) return null;
  if (top.closest(OVERLAY)) return null;
  if (top.closest('[data-input-ctx=play]')) return top;
  if (top.tagName === 'CANVAS' || top.dataset.tcSurface !== undefined) return top;
  return null;
}

/** Recalcula (no máximo a cada ~90 ms; `force` ignora o cache). true = jogo valendo. */
export function inPlay(force = false): boolean {
  const now = performance.now();
  if (!force && now - at < 90) return play;
  at = now;
  if (forcedMenu > 0 || typeof document === 'undefined' || document.hidden) {
    play = false;
    return play;
  }
  // hub visível sem jogo aberto: é menu (o canvas de fundo não conta)
  const menu = document.getElementById('menu');
  const host = document.getElementById('game-host');
  if (menu?.classList.contains('on') && !host?.classList.contains('on')) {
    play = false;
    el = null;
    return play;
  }
  const W = innerWidth,
    H = innerHeight;
  let n = 0;
  let first: HTMLElement | null = null;
  for (const [fx, fy] of PTS) {
    const p = probe(W * fx, H * fy);
    if (p) {
      n++;
      first ??= p;
    }
  }
  play = n >= 2;
  el = play ? first : null;
  return play;
}

/** Elemento do jogo no centro da tela (canvas/superfície) — alvo do pointer lock e dos cliques do controle. */
export function playElement(): HTMLElement | null {
  return el && el.isConnected ? el : null;
}

/** Telas da própria camada (pausa do PC, pergunta da idade) forçam "menu" enquanto abertas. Devolve "soltar". */
export function holdMenu(): () => void {
  forcedMenu++;
  at = 0;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    forcedMenu = Math.max(0, forcedMenu - 1);
    at = 0;
  };
}
