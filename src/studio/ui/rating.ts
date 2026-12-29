/* ============================================================
 *  BLOOP STUDIO — etiqueta de idade, gênero e estilo visual (textos e desenho).
 *  A etiqueta é NOSSA: não é a classificação oficial de nenhum país. A idade sai de
 *  três perguntas ao autor (format.ts: ageOf) e o ADM confirma ao aprovar.
 * ============================================================ */
import { t } from '../../i18n';
import { AGES, type AgeRate, type Look } from '../format';
import { sicon } from './sicons';

export const tagName = (g: string): string =>
  ({
    corrida: t('studio.tag.race', 'Corrida'),
    obstaculos: t('studio.tag.obby', 'Obstáculos'),
    fisica: t('studio.tag.physics', 'Física'),
    captura: t('studio.tag.ctf', 'Captura'),
    enigma: t('studio.tag.puzzle', 'Enigma'),
    festa: t('studio.tag.party', 'Festa'),
    aventura: t('studio.tag.adventure', 'Aventura'),
    coleta: t('studio.tag.collect', 'Coleta'),
    terror: t('studio.tag.horror', 'Terror'),
    tiro: t('studio.tag.shooting', 'Tiro ao alvo'),
    magnata: t('studio.tag.tycoon', 'Magnata'),
    historia: t('studio.tag.story', 'História'),
    sobrevivencia: t('studio.tag.survival', 'Sobrevivência'),
  })[g] ?? g;

export const lookName = (l: Look = 'kids'): string =>
  ({ kids: t('studio.look.kids', 'Infantil'), real: t('studio.look.real', 'Realista'), anime: t('studio.look.anime', 'Anime'), lowpoly: t('studio.look.lowpoly', 'Low poly') })[l];

export const ageName = (n = 0): string => (n ? t('studio.age.n', '{n}+', { n }) : t('studio.age.all', 'Todos'));
/** balãozinho da idade */
export const ageTag = (n = 0): string => `<i class="bs-age a${AGES.find((x) => x === n) ?? 13}" role="img" aria-label="${t('studio.age.label', 'Idade indicada')}: ${ageName(n)}">${ageName(n)}</i>`;

type Key = keyof AgeRate;
const QS = (): [Key, string, string, string[]][] => [
  ['scare', 'skull', t('studio.rate.scare', 'Dá susto?'), [t('studio.rate.no', 'Não'), t('studio.rate.little', 'Um pouco'), t('studio.rate.much', 'Muito')]],
  ['fight', 'sword', t('studio.rate.fight', 'Tem luta?'), [t('studio.rate.no', 'Não'), t('studio.rate.play', 'De brincadeira'), t('studio.rate.much', 'Muito')]],
  ['chat', 'chat', t('studio.rate.chat', 'Tem conversa entre jogadores?'), [t('studio.rate.no', 'Não'), t('studio.rate.yes', 'Sim')]],
];

/** Perguntas da idade. `floor` = o que o jogo já tem: respostas abaixo disso ficam travadas. */
export function rateForm(rate: Partial<AgeRate>, floor: AgeRate): string {
  return `<div class="bs-rate">${QS()
    .map(([k, ic, q, a]) => {
      const cur = rate[k] === undefined && !floor[k] ? -1 : Math.max(rate[k] ?? 0, floor[k]);
      return `<div><span>${sicon(ic, 16)}${q}</span><div class="bs-seg">${a.map((x, i) => `<button data-rate="${k}" data-n="${i}" class="${cur === i ? 'on' : ''}"${i < floor[k] ? ' disabled' : ''}>${x}</button>`).join('')}</div></div>`;
    })
    .join('')}</div>`;
}
