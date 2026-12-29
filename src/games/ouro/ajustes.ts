/* AJUSTES que valem com o jogo aberto: som, música, vibração, bateria e gráficos. Usado na pausa (os dois aplicativos)
 * e, junto com idioma e privacidade, no menu do aplicativo próprio (src/ouro-app/ajustes.ts). Estilo em ouro.css.
 *   el.innerHTML = somHtml() + graficoHtml();  ouveAjustes(el, desenhaDeNovo) */
import { engine } from '../../audio/engine';
import { audio } from '../../core/audio';
import { batterySaver, loadMode, saveMode, setBatterySaver, type QualityMode } from '../../core/quality';
import { persist, save } from '../../core/storage';
import { t } from '../../i18n';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const barra = (k: 'sfx' | 'music', n: string): string => `<label class="ot-lin"><span>${esc(n)}</span><input type="range" min="0" max="100" step="5" data-mix="${k}" value="${Math.round(engine.mix[k] * 100)}"></label>`;
const liga = (k: string, n: string, on: boolean): string => `<button class="ot-lin ot-liga${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-liga="${k}" data-touch-ignore><span>${esc(n)}</span><i></i></button>`;
export const somHtml = (): string => `${barra('sfx', t('settings.sound', 'Efeitos sonoros'))}${barra('music', t('settings.music', 'Música'))}${liga('haptics', t('settings.haptics', 'Vibração'), save.haptics)}${liga('bateria', t('gfx.battery', 'Economia de bateria'), batterySaver())}`;
export function graficoHtml(): string {
  const m = loadMode();
  const nivel: [QualityMode, string][] = [['auto', t('cin.dub.auto', 'Automático')], [0, t('quality.0', 'Mínimo')], [1, t('quality.1', 'Baixo')], [2, t('quality.2', 'Médio')], [3, t('quality.3', 'Alto')]];
  return `<h3 class="ot-h3">${esc(t('settings.gfx', 'Gráficos'))}</h3><div class="ot-seg">${nivel.map(([v, n]) => `<button data-gfx="${v}" data-touch-ignore class="${v === m ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`;
}
/** toque nos ajustes dentro de `c`; o nível dos gráficos só é gravado: quem abriu decide quando refazer a cena */
export function ouveAjustes(c: HTMLElement, desenha: () => void): void {
  c.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    const k = i.dataset.mix as 'sfx' | 'music' | undefined;
    if (!k) return;
    engine.unlock();
    engine.setMix({ [k]: Number(i.value) / 100 });
  });
  c.addEventListener('change', (e) => (e.target as HTMLElement).dataset.mix === 'sfx' && audio.click());
  c.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-liga],[data-gfx]');
    if (!b) return;
    const { liga: l, gfx } = b.dataset;
    audio.click();
    if (l === 'haptics') (save.haptics = !save.haptics), persist();
    else if (l === 'bateria') setBatterySaver(!batterySaver());
    else if (gfx) saveMode(gfx === 'auto' ? 'auto' : (Number(gfx) as QualityMode));
    desenha();
  });
}
