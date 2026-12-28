/* ============================================================
 *  "Controles" durante o jogo (estilo sandbox de blocos: Esc → Controles): abre a mesma seção dos
 *  Ajustes (idade, toque, teclado e mouse com teclas remapeáveis, controle) por cima do jogo pausado.
 *  O botão entra sozinho no "Sair do jogo?" do hub (sem mexer no hub): veja initControlsButton().
 * ============================================================ */
import { pushBack } from '../../core/back';
import { tap } from '../../core/haptics';
import { t } from '../../i18n';
import { renderControlsSettings } from '../touch/settings-ui';

const CSS = `
.pc-layer{position:fixed;inset:0;z-index:2147478500;display:grid;place-items:center;background:rgba(10,4,30,.74);padding:calc(var(--edge-t,8px) + 8px) calc(var(--edge-r,12px) + 8px) calc(var(--edge-b,8px) + 8px) calc(var(--edge-l,12px) + 8px);box-sizing:border-box}
.pc-panel{width:min(620px,100%);max-height:100%;display:flex;flex-direction:column;border-radius:22px;background:linear-gradient(180deg,#3a1b7a,#24104f);color:#fff;font-family:var(--font,'Fredoka',system-ui,sans-serif);box-shadow:0 14px 50px rgba(0,0,0,.5);border:3px solid rgba(255,255,255,.16);overflow:hidden}
.pc-head{display:flex;align-items:center;gap:10px;padding:10px 12px 8px 16px;flex:none}
.pc-head b{flex:1;font-size:19px;font-weight:800}
.pc-x{font:inherit;width:44px;height:44px;border-radius:14px;border:2px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;font-size:20px;font-weight:800;cursor:pointer;display:grid;place-items:center}
.pc-body{overflow:auto;padding:0 14px 14px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.pc-ctl-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px}
.pc-ctl-btn svg{flex:none}
`;
let cssDone = false;
function css(): void {
  if (cssDone) return;
  cssDone = true;
  const s = document.createElement('style');
  s.id = 'pc-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

let open: HTMLElement | null = null;
/** Abre/fecha o painel de Controles por cima de tudo. */
export function openControlsPanel(): void {
  if (open) return;
  css();
  const layer = document.createElement('div');
  layer.className = 'pc-layer';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.dataset.inputCtx = 'menu';
  layer.innerHTML = `<div class="pc-panel"><div class="pc-head"><b></b><button type="button" class="pc-x" aria-label="">✕</button></div><div class="pc-body"></div></div>`;
  layer.querySelector('b')!.textContent = t('controls.title', 'Controles');
  const x = layer.querySelector<HTMLButtonElement>('.pc-x')!;
  x.setAttribute('aria-label', t('in.close', 'Fechar'));
  let pop = (): void => undefined;
  const close = () => {
    if (!open) return;
    open = null;
    pop();
    layer.remove();
  };
  x.onclick = () => {
    tap('light');
    close();
  };
  layer.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (e.target === layer) close();
  });
  for (const ev of ['click', 'touchstart', 'mousedown', 'wheel', 'pointerup']) layer.addEventListener(ev, (e) => e.stopPropagation());
  renderControlsSettings(layer.querySelector<HTMLElement>('.pc-body')!);
  document.body.appendChild(layer);
  open = layer;
  pop = pushBack(close);
}

const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6.5 7h11a4.5 4.5 0 014.4 3.6l.9 4.6a2.6 2.6 0 01-4.6 2.1L16.5 15h-9l-1.7 2.3a2.6 2.6 0 01-4.6-2.1l.9-4.6A4.5 4.5 0 016.5 7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 9.6v3M6 11.1h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="16.6" cy="11.1" r="1.2" fill="currentColor"/></svg>';

/**
 * Garante o botão "Controles" dentro do "Sair do jogo?" do hub (chamado pelo relógio lento do HUD de PC
 * e também no toque): pausa → Controles, em qualquer jogo.
 */
export function ensureControlsButton(): void {
  const panel = document.querySelector<HTMLElement>('.gh-confirm.on .gh-panel');
  if (!panel || panel.querySelector('.pc-ctl-btn')) return;
  css();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-ghost pc-ctl-btn';
  b.innerHTML = ICON + '<span></span>';
  b.querySelector('span')!.textContent = t('controls.title', 'Controles');
  b.onclick = (e) => {
    e.stopPropagation();
    tap('light');
    openControlsPanel();
  };
  const exit = panel.querySelector('[data-gh=exit]');
  if (exit) panel.insertBefore(b, exit);
  else panel.appendChild(b);
}
