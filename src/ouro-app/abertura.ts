/* ABERTURA — faróis acendem no escuro, "TEAM Ross", e o menu aparece por trás. Um toque pula.
 * Só CSS (transform e opacity): não disputa o aparelho com o teste de gráficos da primeira vez. */
import { t } from '../i18n';
import { esc } from './pecas';
import './abertura.css';

/** marca da TEAM Ross: T e R dividem a barra de cima */
const TR = '<svg viewBox="0 0 120 104" aria-hidden="true"><path d="M6 12H68A24 24 0 0 1 68 60H54M32 12V94M54 12V94M66 60L94 94" fill="none" stroke="currentColor" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/></svg>';

export function abertura(): { fim(espera: Promise<unknown>): Promise<void> } {
  const el = document.createElement('div');
  el.className = 'oa-abre';
  el.dataset.musica = 'abertura';
  el.innerHTML = `<div class="oa-farol e"></div><div class="oa-farol d"></div><div class="oa-tr">${TR}<b>TEAM Ross</b><small>${esc(t('otapp.presents', 'apresenta'))}</small></div>`;
  document.body.appendChild(el);
  let pula = () => {};
  const toque = new Promise<void>((r) => (pula = r));
  el.addEventListener('pointerdown', () => pula(), { once: true });
  const minimo = new Promise((r) => setTimeout(r, 2300));
  return {
    async fim(espera) {
      // nada aqui pode prender a pessoa: 8 s é o máximo, mesmo que algo não responda
      await Promise.race([Promise.all([espera, Promise.race([minimo, toque])]), new Promise((r) => setTimeout(r, 8000))]);
      el.classList.add('sai');
      setTimeout(() => el.remove(), 480);
    },
  };
}
