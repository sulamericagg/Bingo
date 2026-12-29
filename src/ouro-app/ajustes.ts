/* AJUSTES do aplicativo: os da pausa (games/ouro/ajustes.ts) mais idioma, privacidade e versão. */
import { CREDITO } from './brasil/credito';
import { audio } from '../core/audio';
import { bus } from '../core/events';
import { loadMode } from '../core/quality';
import { TESTE } from '../core/teste';
import { graficoHtml, ouveAjustes, somHtml } from '../games/ouro/ajustes';
import { getLang, t } from '../i18n';
import { changeLang, LANGUAGES } from '../i18n/langs';
import { esc, janela, type Janela } from './pecas';

export function ajustes(host: HTMLElement): Janela {
  const j = janela(host, t('sm.settings', 'Ajustes'), '', 'oa-ajustes');
  const c = j.el.querySelector<HTMLElement>('.oa-cont')!;
  const antes = loadMode();
  const desenha = () => {
    j.el.querySelector('h2')!.textContent = t('sm.settings', 'Ajustes');
    c.innerHTML = `<div class="oa-cols"><div>${somHtml()}</div>
      <div>${graficoHtml()}
      <h3 class="ot-h3">${esc(t('settings.lang', 'Idioma'))}</h3><div class="ot-seg oa-lgs">${LANGUAGES.map((l) => `<button data-lang="${l.code}" class="${l.code === getLang() ? 'on' : ''}">${esc(l.native)}</button>`).join('')}</div></div></div>
      <p class="oa-priv"><b>${esc(t('settings.privacy', 'Política de privacidade'))}</b> ${esc(t('otapp.privacy3', 'Sua empresa fica guardada só neste aparelho. O jogo não pede cadastro e não tem anúncio nesta versão. Ao abrir, ele busca ajustes no nosso servidor. No comboio com amigos, o servidor recebe seu apelido, um número de visitante, a aparência do caminhão e onde ele está na estrada, só para mostrar aos outros da sala; nada disso é guardado depois que a sala acaba. Se o jogo der erro, travar ou perder a conexão, ele manda um aviso sem nome: o erro, a versão e o modelo do aparelho, guardado por até 60 dias.'))}</p>
      <p class="oa-ver">Ouro Truck ${__APP_VERSION__}${TESTE ? ` · ${esc(t('otapp.test', 'versão de teste'))}` : ''} · TEAM Ross · Barlow (OFL 1.1) · three.js (MIT)<br>${CREDITO}</p>`;
  };
  desenha();
  ouveAjustes(c, desenha);
  c.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-lang]');
    if (b) audio.click(), void changeLang(b.dataset.lang as (typeof LANGUAGES)[number]['code']).then(desenha);
  });
  // o nível dos gráficos é lido quando o jogo abre: trocou, o jogo recomeça do menu
  const { fechar } = j;
  j.fechar = () => (fechar(), void (loadMode() !== antes && bus.emit('ouro-refazer')));
  return j;
}
