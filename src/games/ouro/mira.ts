/* OURO TRUCK — moldura da câmera do helicóptero: cantos, mira fina e o relógio da reportagem. */
import { t } from '../../i18n';

let el: HTMLElement | null = null;
export function mira(on: boolean, hora = 0): void {
  if (!on) {
    el?.remove();
    el = null;
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.className = 'ot-mira';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3;color:#f1efe6;font:600 12px/1.2 system-ui,sans-serif;letter-spacing:.04em;text-shadow:0 1px 2px #0008';
    const canto = (x: string, y: string) => `<i style="position:absolute;${x}:5%;${y}:8%;width:26px;height:26px;border-${x}:2px solid;border-${y}:2px solid;opacity:.75"></i>`;
    el.innerHTML = `${canto('left', 'top')}${canto('right', 'top')}${canto('left', 'bottom')}${canto('right', 'bottom')}
<svg viewBox="-40 -40 80 80" width="72" height="72" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);opacity:.6" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M-34 0h22M12 0h22M0-34v22M0 12v22"/><circle r="1.4" fill="currentColor" stroke="none"/></svg>
<div style="position:absolute;left:calc(5% + 14px);top:calc(8% + 12px)"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#d8413a;margin-right:6px"></span>${t('ouro.aoVivo', 'AO VIVO')} · Estrada Viva no Ar</div><b style="position:absolute;right:calc(5% + 14px);top:calc(8% + 12px);font-variant-numeric:tabular-nums"></b>`;
    document.body.append(el);
  }
  const m = Math.floor(hora * 60);
  const txt = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const b = el.lastElementChild as HTMLElement;
  if (b.textContent !== txt) b.textContent = txt;
}
