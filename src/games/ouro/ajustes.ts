/* AJUSTES que valem com o jogo aberto: som, música, vibração, bateria e gráficos. Usado na pausa (os dois aplicativos)
 * e, junto com idioma e privacidade, no menu do aplicativo próprio (src/ouro-app/ajustes.ts). Estilo em ouro.css.
 *   el.innerHTML = somHtml() + graficoHtml();  ouveAjustes(el, desenhaDeNovo) */
import { engine } from '../../audio/engine';
import { audio } from '../../core/audio';
import { batterySaver, loadMode, setBatterySaver, type QualityMode } from '../../core/quality';
import { persist, save } from '../../core/storage';
import { t } from '../../i18n';
import { manual, trocaCambio } from './cambio';
import { aplicaGrafico, testaGrafico } from './teste-grafico';
import { camera, guardaCamera, modoDirecao, setasNoChao, trocaDirecao, trocaSetas, trocaVoltas, type Modo, voltas, VOLTAS } from './direcao';


/** nível tocado e ainda não aplicado */
let novo: QualityMode | null = null;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const barra = (k: 'sfx' | 'music', n: string): string => `<label class="ot-lin"><span>${esc(n)}</span><input type="range" min="0" max="100" step="5" data-mix="${k}" value="${Math.round(engine.mix[k] * 100)}"></label>`;
const liga = (k: string, n: string, on: boolean): string => `<button class="ot-lin ot-liga${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-liga="${k}" data-touch-ignore><span>${esc(n)}</span><i></i></button>`;
export const somHtml = (): string => `${barra('sfx', t('settings.sound', 'Efeitos sonoros'))}${barra('music', t('settings.music', 'Música'))}${liga('haptics', t('settings.haptics', 'Vibração'), save.haptics)}${liga('bateria', t('gfx.battery', 'Economia de bateria'), batterySaver())}`;
export function graficoHtml(): string {
  const m = novo ?? loadMode();
  const mudou = m !== loadMode();
  const nivel: [QualityMode, string][] = [['auto', t('cin.dub.auto', 'Automático')], [0, t('quality.0', 'Mínimo')], [1, t('quality.1', 'Baixo')], [2, t('quality.2', 'Médio')], [3, t('quality.3', 'Alto')]];
  const d = modoDirecao();
  const dir: [Modo, string][] = [['volante', t('ouro.dir.wheel', 'Volante')], ['botoes', t('ouro.dir.btn', 'Botões')]];
  const cx: [string, string][] = [['auto', t('cin.dub.auto', 'Automático')], ['manual', t('ouro.box.man', 'Manual')]];
  return `<h3 class="ot-h3">${esc(t('ouro.gear', 'Câmbio'))}</h3><div class="ot-seg">${cx.map(([v, n]) => `<button data-cx="${v}" data-touch-ignore class="${(v === 'manual') === manual() ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
    <h3 class="ot-h3">${esc(t('ouro.dir', 'Direção'))}</h3><div class="ot-seg">${dir.map(([v, n]) => `<button data-dir="${v}" data-touch-ignore class="${v === d ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>${d === 'volante' ? `<h3 class="ot-h3">${esc(t('ouro.dir.turns', 'Voltas do volante'))}</h3><div class="ot-seg">${VOLTAS.map((v) => `<button data-voltas="${v}" data-touch-ignore class="${v === voltas() ? 'on' : ''}">${v === 0.5 ? '½' : v}</button>`).join('')}</div>` : ''}
    <h3 class="ot-h3">${esc(t('ouro.cam', 'Câmera'))}</h3><label class="ot-lin"><span>${esc(t('ouro.cam.sens', 'Sensibilidade'))}</span><input type="range" min="30" max="200" step="10" data-camsens value="${Math.round(camera.sens * 100)}"></label>${liga('caminv', t('ouro.cam.invD', 'Inverter cima e baixo: dentro'), camera.inv)}${liga('caminvf', t('ouro.cam.invF', 'Inverter cima e baixo: fora'), camera.invF)}${liga('setas', t('ouro.setas', 'Setas no chão'), setasNoChao())}
    <h3 class="ot-h3">${esc(t('settings.gfx', 'Gráficos'))}</h3><div class="ot-seg">${nivel.map(([v, n]) => `<button data-gfx="${v}" data-touch-ignore class="${v === m ? 'on' : ''}">${esc(n)}</button>`).join('')}</div><div class="ot-gfxb"><button data-gfxv="testa" data-touch-ignore${mudou ? '' : ' disabled'}>${esc(t('ouro.gfx.test', 'Testar 30 s'))}</button><button class="go" data-gfxv="aplica" data-touch-ignore${mudou ? '' : ' disabled'}>${esc(t('ouro.gfx.apply', 'Aplicar'))}</button></div>`;
}
/** toque nos ajustes dentro de `c`; o nível dos gráficos só muda em Testar ou Aplicar (teste-grafico.ts) */
export function ouveAjustes(c: HTMLElement, desenha: () => void): void {
  novo = null;
  c.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    if ('camsens' in i.dataset) return void ((camera.sens = Number(i.value) / 100), guardaCamera());
    const k = i.dataset.mix as 'sfx' | 'music' | undefined;
    if (!k) return;
    engine.unlock();
    engine.setMix({ [k]: Number(i.value) / 100 });
  });
  c.addEventListener('change', (e) => (e.target as HTMLElement).dataset.mix === 'sfx' && audio.click());
  c.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-liga],[data-gfx],[data-gfxv],[data-dir],[data-voltas],[data-cx]');
    if (!b) return;
    const { liga: l, gfx, gfxv, dir, voltas: v, cx } = b.dataset;
    audio.click();
    if (l === 'haptics') (save.haptics = !save.haptics), persist();
    else if (l === 'caminv') (camera.inv = !camera.inv), guardaCamera();
    else if (l === 'caminvf') (camera.invF = !camera.invF), guardaCamera();
    else if (l === 'setas') trocaSetas();
    else if (l === 'bateria') setBatterySaver(!batterySaver());
    else if (v) trocaVoltas(Number(v));
    else if (dir) trocaDirecao(dir as Modo);
    else if (cx) trocaCambio(cx === 'manual');
    else if (gfx) novo = gfx === 'auto' ? 'auto' : (Number(gfx) as QualityMode);
    else if (gfxv && novo !== null) {
      const m = novo;
      novo = null;
      if (gfxv === 'testa') return testaGrafico(m, c.querySelector(`[data-gfx="${m}"]`)?.textContent ?? '');
      return aplicaGrafico(m);
    }
    desenha();
  });
}
