/* OURO TRUCK — janelas do nível: o que cada um libera, quanto falta, e o aviso de quem acabou de subir. */
import { success } from '../../../core/haptics';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import { speak } from '../../voo/voice';
import { falta, ganhoTxt, LIBERA, nivelDe, type Ganho, type Libera } from './nivel';
import { levelPart } from './staff';
import { esc, fmt, I, taps, type Desk } from './ui';

/** silhueta do conjunto: cavalo e n carretas */
const conj = (n: number): string => {
  const L = n === 3 ? 13 : 20;
  const c = Array.from({ length: n }, (_, i) => { const x = 16 + i * (L + 1.5); return `<path d="M${x} 5.500h${L}v8H${x}z"/><circle cx="${x + L - 6}" cy="16" r="2"/><circle cx="${x + L - 1.5}" cy="16" r="2"/>`; }).join('');
  return `<svg class="oe-cj" viewBox="0 0 62 20" fill="currentColor" aria-hidden="true"><path d="M2.500 15V9.500q0-1.200.9-2L6 5q.6-.5 1.500-.500H12V15z"/><circle cx="5.500" cy="16" r="2"/><circle cx="13" cy="16" r="2"/>${c}</svg>`;
};
const PIC: Record<Ganho, string> = { bitrem: conj(2), tritrem: conj(3), anuncio: I.car, vistoria: I.wrench, diesel: I.drop };
const linha = (q: Libera, s: Desk['s']): string => {
  const f = falta(s, q.nv);
  const [a, b] = ganhoTxt(q.k);
  return `<div class="${f ? 'no' : 'ok'}"><em>${q.nv}</em><i>${PIC[q.k]}</i><span><b>${esc(a)}</b><small>${esc(b)}</small></span><small class="f">${f ? `${I.lock}${esc(t('ouro.nv.falta', 'Faltam R$ {n}', { n: fmt(f) }))}` : I.check}</small></div>`;
};
export function nivelTela(d: Desk): void {
  const { s } = d;
  const nv = nivelDe(s);
  const m = d.modal(`<button class="oe-x" data-k="x" aria-label="${esc(t('ouro.close', 'Fechar'))}">${I.close}</button><h3>${esc(t('ouro.level', 'Nível {n}', { n: nv }))}</h3><div class="oe-nb"><i><u style="width:${Math.round(levelPart(s.co.xp) * 100)}%"></u></i><b>${esc(t('ouro.nv.prox', 'Faltam R$ {n} em fretes para o nível {k}', { n: fmt(falta(s, nv + 1)), k: nv + 1 }))}</b><small>${esc(t('ouro.nv.conta', 'Seu frete conta inteiro; o dos motoristas conta metade.'))}</small></div><div class="oe-nl">${LIBERA.map((q) => linha(q, s)).join('')}</div>`, 'oe-nm');
  taps(m.el, () => m.close());
  m.el.querySelector('.oe-nl .no')?.scrollIntoView({ block: 'center' });
}
export function nivelNovo(d: Desk, nv: number, l: Libera[]): void {
  const m = d.modal(`<h3>${esc(t('ouro.nv.novo', 'Sua empresa chegou ao nível {n}!', { n: nv }))}</h3>${l.length ? `<div class="oe-nl">${l.map((q) => linha(q, d.s)).join('')}</div>` : `<p class="oe-p">${esc(t('ouro.nv.segue', 'Continue assim: o próximo prêmio está perto.'))}</p>`}<button class="oe-go" data-k="ok">${esc(t('ouro.nv.ok', 'Vamos!'))}</button>`, 'oe-nm');
  taps(m.el, () => m.close());
  sfx.sparkle();
  success();
  speak(t('ouro.nv.novo', 'Sua empresa chegou ao nível {n}!', { n: nv }));
}
