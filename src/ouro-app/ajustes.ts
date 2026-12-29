/* AJUSTES do aplicativo: os da pausa (games/ouro/ajustes.ts) mais idioma, privacidade e versão. */
import { CREDITO } from './brasil/credito';
import { audio } from '../core/audio';
import { bus } from '../core/events';
import { loadMode } from '../core/quality';
import { TESTE } from '../core/teste';
import { graficoHtml, ouveAjustes, somHtml } from '../games/ouro/ajustes';
import { getLang, t } from '../i18n';
import { changeLang, LANGUAGES } from '../i18n/langs';
import { daTexto, daVoz, pedeVoz, textoLigado, vozLigada } from './conversa';
import { esc, janela, type Janela } from './pecas';

const liga = (k: string, n: string, on: boolean): string => `<button class="ot-lin ot-liga${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-papo="${k}"><span>${esc(n)}</span><i></i></button>`;

export function ajustes(host: HTMLElement): Janela {
  const j = janela(host, t('sm.settings', 'Ajustes'), '', 'oa-ajustes');
  const c = j.el.querySelector<HTMLElement>('.oa-cont')!;
  const antes = loadMode();
  const desenha = () => {
    j.el.querySelector('h2')!.textContent = t('sm.settings', 'Ajustes');
    c.innerHTML = `<div class="oa-cols"><div>${somHtml()}<h3 class="ot-h3">${esc(t('otapp.talk', 'Conversa no comboio'))}</h3>${liga('voz', t('otapp.voice', 'Rádio (voz)'), vozLigada())}${liga('texto', t('otapp.text', 'Texto livre'), textoLigado())}</div>
      <div>${graficoHtml()}
      <h3 class="ot-h3">${esc(t('settings.lang', 'Idioma'))}</h3><div class="ot-seg oa-lgs">${LANGUAGES.map((l) => `<button data-lang="${l.code}" class="${l.code === getLang() ? 'on' : ''}">${esc(l.native)}</button>`).join('')}</div></div></div>
      <p class="oa-priv"><b>${esc(t('settings.privacy', 'Política de privacidade'))}</b> ${esc(t('otapp.privacy3', 'Sua empresa fica guardada só neste aparelho. O jogo não pede cadastro e não tem anúncio nesta versão. Ao abrir, ele busca ajustes no nosso servidor. No mural e no comboio, o servidor recebe seu apelido, números sorteados no aparelho, a aparência do caminhão, o frete e onde ele está na estrada, para mostrar aos outros. No comboio por código, passam pelo servidor os textos que você escreve e, só com o rádio ligado, a sua voz enquanto aperta o botão: a voz nunca é gravada. Se alguém denuncia, guardamos por 30 dias o apelido, o número do aparelho, o motivo e as últimas mensagens escritas. A lista de quem você bloqueou fica no servidor.'))}</p>
      <p class="oa-ver">Ouro Truck ${__APP_VERSION__}${TESTE ? ` · ${esc(t('otapp.test', 'versão de teste'))}` : ''} · TEAM Ross · Barlow (OFL 1.1) · three.js (MIT)<br>${CREDITO}</p>`;
  };
  desenha();
  ouveAjustes(c, desenha);
  c.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-lang]');
    if (b) audio.click(), void changeLang(b.dataset.lang as (typeof LANGUAGES)[number]['code']).then(desenha);
  });
  c.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-papo]')?.dataset.papo;
    if (!k) return;
    audio.click();
    if (k === 'texto') daTexto(!textoLigado());
    else if (vozLigada()) daVoz(false);
    else return void pedeVoz(host, desenha);
    desenha();
  });
  // o nível dos gráficos é lido quando o jogo abre: trocou, o jogo recomeça do menu
  const { fechar } = j;
  j.fechar = () => (fechar(), void (loadMode() !== antes && bus.emit('ouro-refazer')));
  return j;
}
