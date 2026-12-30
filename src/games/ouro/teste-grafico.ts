/* TESTAR O GRÁFICO — 30 s no nível novo com um relógio na tela. Acabou o tempo, travou, ou o aplicativo fechou: volta
 * sozinho para o nível de antes. "Ficar" confirma. O nível de antes fica gravado no aparelho enquanto o teste corre, então
 * nem um travamento de verdade prende a pessoa num gráfico que o aparelho não aguenta. */
import { loadMode, saveMode, type QualityMode } from '../../core/quality';
import { t } from '../../i18n';

const K = 'ouro-grafico-teste';
const TEMPO = 30;
let refaz: (() => void) | null = null;
/** quem está com a cena aberta diz como trocar o nível dela */
export const aoTrocarGrafico = (f: (() => void) | null): void => void (refaz = f);
const le = (s: string): QualityMode => (s === 'auto' ? 'auto' : (Number(s) as QualityMode));
/** ao abrir o aplicativo: se um teste ficou no meio, o aparelho travou nele */
export function desfazTeste(): void {
  const a = localStorage.getItem(K);
  if (a === null) return;
  localStorage.removeItem(K);
  saveMode(le(a));
}
let el: HTMLElement | null = null;
let timer = 0;
function fim(volta: boolean): void {
  clearInterval(timer);
  el?.remove();
  el = null;
  const a = localStorage.getItem(K);
  localStorage.removeItem(K);
  if (!volta || a === null) return;
  saveMode(le(a));
  refaz?.();
}
export function aplicaGrafico(m: QualityMode): void {
  fim(false);
  if (m === loadMode()) return;
  saveMode(m);
  refaz?.();
}
export function testaGrafico(m: QualityMode, nome: string): void {
  const antes = localStorage.getItem(K) ?? String(loadMode());
  fim(false);
  localStorage.setItem(K, antes);
  saveMode(m);
  refaz?.();
  el = document.createElement('div');
  el.className = 'ot-teste';
  el.innerHTML = `<b></b><span></span><button data-v="1" data-touch-ignore></button><button class="go" data-v="0" data-touch-ignore></button>`;
  el.querySelector('span')!.textContent = t('ouro.gfx.testing', 'Testando: {n}', { n: nome });
  const [v, f] = el.querySelectorAll('button');
  v.textContent = t('ouro.gfx.back', 'Voltar');
  f.textContent = t('ouro.gfx.keep', 'Ficar com este');
  v.onclick = () => fim(true);
  f.onclick = () => fim(false);
  document.body.append(el);
  let falta = TEMPO;
  let ult = performance.now();
  const b = el.querySelector('b')!;
  b.textContent = String(falta);
  timer = window.setInterval(() => {
    const now = performance.now();
    // o segundo em que a cena está sendo montada não conta
    if (document.hidden || document.querySelector('.oa-carga:not(.sai)')) return void (ult = now);
    falta -= Math.min(2, (now - ult) / 1000);
    ult = now;
    b.textContent = String(Math.max(0, Math.ceil(falta)));
    if (falta <= 0) fim(true);
  }, 250);
}
