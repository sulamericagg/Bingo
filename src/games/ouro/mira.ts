/* OURO TRUCK — imagem do helicóptero de reportagem, como no telejornal: selo ao vivo, lugar, manchete, letreiro e hora. */
import { t } from '../../i18n';
import { esc } from '../../ui/dom';

let el: HTMLElement | null = null;
const CSS = `.ot-tv{position:fixed;inset:0;pointer-events:none;z-index:3;color:#fff;font:600 13px/1.2 var(--font,'Fredoka',sans-serif)}
.ot-tv *{box-sizing:border-box}
.ot-tv-t{position:absolute;right:calc(var(--edge-r,10px) + 60px);top:calc(var(--edge-t,8px) + 4px);display:flex;height:24px;line-height:24px;border-radius:4px;overflow:hidden}
.ot-tv-t span{padding:0 9px;background:rgba(12,18,30,.82)}
.ot-tv-t .v{background:#c8202a}
.ot-tv-b{position:absolute;left:24%;right:24%;bottom:calc(var(--edge-b,12px) + 58px);border-radius:4px;overflow:hidden}
.ot-tv-b h3{margin:0;padding:5px 12px;font:700 17px/1.2 var(--font,'Fredoka',sans-serif);background:rgba(245,246,248,.94);color:#141a26}
.ot-tv-b div{display:flex;height:22px;line-height:22px;background:rgba(16,34,74,.94);font-size:12px}
.ot-tv-b b{flex:none;padding:0 10px;background:#c8202a}
.ot-tv-b p{flex:1;margin:0;overflow:hidden;white-space:nowrap}
.ot-tv-b i{display:inline-block;padding-left:100%;font-style:normal;animation:otTv 26s linear infinite}
@keyframes otTv{to{transform:translateX(-100%)}}`;
export function mira(on: boolean, hora = 0, lugar: { br: string; km: number } | null = null, chuva = 0): void {
  if (!on) {
    el?.remove();
    el = null;
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.className = 'ot-tv';
    const onde = lugar ? `${lugar.br}, km ${lugar.km}` : t('ouro.tv.estrada', 'na rodovia');
    const letra = [t('ouro.tv.l1', 'Equipes de resgate trabalham no local'), t('ouro.tv.l2', 'Motoristas devem reduzir a velocidade e manter distância'), t('ouro.tv.l3', 'Trânsito lento nos dois sentidos')].join('   •   ');
    el.innerHTML = `<style>${CSS}</style><div class="ot-tv-t"><span class="v">${esc(t('ouro.aoVivo', 'AO VIVO'))}</span><span data-c></span><span data-h style="font-variant-numeric:tabular-nums"></span></div>
<div class="ot-tv-b"><h3>${esc(t('ouro.tv.titulo', 'Acidente: {n}', { n: onde }))}</h3><div><b>Estrada Viva</b><p><i>${esc(letra)}</i></p></div></div>`;
    document.body.append(el);
  }
  const m = Math.floor(hora * 60);
  const poe = (q: string, v: string) => {
    const e = el!.querySelector(q)!;
    if (e.textContent !== v) e.textContent = v;
  };
  poe('[data-h]', `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  poe('[data-c]', chuva > 0.15 ? t('ouro.tv.chuva', 'Chuva') : t('ouro.tv.seco', 'Tempo firme'));
}
