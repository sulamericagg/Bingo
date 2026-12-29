/* AJUSTES do aplicativo: som, música, vibração, gráficos, idioma, privacidade e versão. */
import { CREDITO } from './brasil/credito';
import { engine } from '../audio/engine';
import { audio } from '../core/audio';
import { batterySaver, loadMode, saveMode, setBatterySaver, type QualityMode } from '../core/quality';
import { persist, save } from '../core/storage';
import { TESTE } from '../core/teste';
import { bus } from '../core/events';
import { getLang, t } from '../i18n';
import { changeLang, LANGUAGES } from '../i18n/langs';
import { esc, janela, type Janela } from './pecas';

export function ajustes(host: HTMLElement): Janela {
  const j = janela(host, t('sm.settings', 'Ajustes'), '', 'oa-ajustes');
  const c = j.el.querySelector<HTMLElement>('.oa-cont')!;
  const bar = (k: 'sfx' | 'music', n: string) => `<label class="oa-lin"><span>${esc(n)}</span><input type="range" min="0" max="100" step="5" data-mix="${k}" value="${Math.round(engine.mix[k] * 100)}"></label>`;
  const liga = (k: string, n: string, on: boolean) => `<button class="oa-lin oa-liga${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-liga="${k}"><span>${esc(n)}</span><i></i></button>`;
  const antes = loadMode();
  const desenha = () => {
    const m = loadMode();
    const nivel: [QualityMode, string][] = [['auto', t('cin.dub.auto', 'Automático')], [0, t('quality.0', 'Mínimo')], [1, t('quality.1', 'Baixo')], [2, t('quality.2', 'Médio')], [3, t('quality.3', 'Alto')]];
    j.el.querySelector('h2')!.textContent = t('sm.settings', 'Ajustes');
    c.innerHTML = `<div class="oa-cols"><div>${bar('sfx', t('settings.sound', 'Efeitos sonoros'))}${bar('music', t('settings.music', 'Música'))}${liga('haptics', t('settings.haptics', 'Vibração'), save.haptics)}${liga('bateria', t('gfx.battery', 'Economia de bateria'), batterySaver())}</div>
      <div><h3>${esc(t('settings.gfx', 'Gráficos'))}</h3><div class="oa-seg">${nivel.map(([v, n]) => `<button data-gfx="${v}" class="${v === m ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
      <h3>${esc(t('settings.lang', 'Idioma'))}</h3><div class="oa-seg oa-lgs">${LANGUAGES.map((l) => `<button data-lang="${l.code}" class="${l.code === getLang() ? 'on' : ''}">${esc(l.native)}</button>`).join('')}</div></div></div>
      <p class="oa-priv"><b>${esc(t('settings.privacy', 'Política de privacidade'))}</b> ${esc(t('otapp.privacy', 'Tudo o que você faz fica guardado só neste aparelho. O jogo não pede cadastro, não envia seus dados e não tem anúncio nesta versão.'))}</p>
      <p class="oa-ver">Ouro Truck ${__APP_VERSION__}${TESTE ? ` · ${esc(t('otapp.test', 'versão de teste'))}` : ''} · TEAM Ross · Barlow (OFL 1.1) · three.js (MIT)<br>${CREDITO}</p>`;
  };
  desenha();
  c.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    const k = i.dataset.mix as 'sfx' | 'music' | undefined;
    if (!k) return;
    engine.unlock();
    engine.setMix({ [k]: Number(i.value) / 100 });
  });
  c.addEventListener('change', (e) => (e.target as HTMLElement).dataset.mix === 'sfx' && audio.click());
  c.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const { liga: l, gfx, lang } = b.dataset;
    audio.click();
    if (l === 'haptics') (save.haptics = !save.haptics), persist();
    else if (l === 'bateria') setBatterySaver(!batterySaver());
    else if (gfx) saveMode(gfx === 'auto' ? 'auto' : (Number(gfx) as QualityMode));
    else if (lang) return void changeLang(lang as (typeof LANGUAGES)[number]['code']).then(desenha);
    desenha();
  });
  // o nível dos gráficos é lido quando o jogo abre: trocou, o jogo recomeça do menu
  const { fechar } = j;
  j.fechar = () => (fechar(), void (loadMode() !== antes && bus.emit('ouro-refazer')));
  return j;
}
