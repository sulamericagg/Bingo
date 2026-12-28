/* ============================================================
 *  MONTAR MÁQUINAS — 8 projetos prontos, escritos peça por peça na ordem em que se monta.
 *  Cada linha passa pela mesma regra de encaixe do dedo (fromLines), com o par espelhado.
 *  O modo de montar usa a mesma ordem para a "sombra" que mostra onde vai a próxima peça.
 * ============================================================ */
import { t } from '../../i18n';
import { fromLines, type Design, type Line } from './design';

/** base da peça contra a face de trás / da frente */
const BACK = 20;
const FRONT = 16;

export interface Ready {
  id: string;
  name: () => string;
  lines: Line[];
}
export const READY: Ready[] = [
  {
    id: 'kart',
    name: () => t('mont.r.kart', 'Kart de pedal'),
    lines: [
      ['base', -1, 1, 0, { c: 1 }],
      ['base', -1, 1, -4, { c: 1 }],
      ['roda', 1, 0, 2],
      ['roda', 1, 0, -4],
      ['banco', -1, 2, -3],
      ['pedal', -1, 2, 0],
      ['cunha', -1, 2, 2, { c: 1 }],
      ['farol', 0, 1, 4],
      ['bandeira', -1, 2, -4, { one: true }],
    ],
  },
  {
    id: 'buggy',
    name: () => t('mont.r.buggy', 'Buggy da lama'),
    lines: [
      ['base', -1, 1, 0, { c: 7 }],
      ['base', -1, 1, -4, { c: 7 }],
      ['rodam', 1, 0, 2],
      ['rodam', 1, 0, -5],
      ['eletrico', -1, 2, -5],
      ['banco', -1, 2, -2, { c: 3 }],
      ['cunha', -1, 2, 2, { c: 7 }],
      ['ferro', 0, 2, -3],
      ['ferro', 0, 3, -3],
      ['ferro', 0, 4, -3],
      ['vferro', 0, 4, -2],
      ['farol', 0, 5, 1],
      ['farol', 0, 1, 4],
      ['buzina', 0, 2, 1, { one: true }],
    ],
  },
  {
    id: 'picape',
    name: () => t('mont.r.picape', 'Picape'),
    lines: [
      ['baseg', -2, 1, 2, { c: 6 }],
      ['baseg', -2, 1, -2, { c: 6 }],
      ['baseg', -2, 1, -6, { c: 6 }],
      ['rodam', 2, 0, 2],
      ['rodam', 2, 0, -6],
      ['gasolina', -1, 2, 3],
      ['tampa', 0, 3, 3, { c: 6 }],
      ['banco', 0, 2, -1, { one: true }],
      ['carona', -2, 2, -1, { one: true }],
      ['vidro', -2, 2, 2, { c: 6 }],
      ['teto', -2, 4, -1, { c: 6 }],
      ['carga', -2, 2, -6],
      ['choque', -2, 1, 6],
      ['farol', 1, 2, 5],
      ['buzina', -2, 2, 1, { one: true }],
    ],
  },
  {
    id: 'trator',
    name: () => t('mont.r.trator', 'Trator com reboque'),
    lines: [
      ['base', -1, 2, 2, { c: 4 }],
      ['base', -1, 2, -2, { c: 4 }],
      ['rodag', 1, 0, -2],
      ['roda', 1, 1, 4],
      ['lenha', -1, 3, 3],
      ['cunha', -1, 5, 3, { c: 4 }],
      ['banco', -1, 3, -2],
      ['farol', 0, 2, 6],
      ['engate', 0, 2, -3, { r: BACK, one: true }],
      ['baseg', -2, 2, -7, { c: 4 }],
      ['baseg', -2, 2, -11, { c: 4 }],
      ['rodam', 2, 1, -9],
      ['carga', -2, 3, -11, { c: 3 }],
      ['buzina', 0, 3, 5, { one: true }],
    ],
  },
  {
    id: 'carregadao',
    name: () => t('mont.r.carregadao', 'Carregadão'),
    lines: [
      ['baseg', -2, 1, 4, { c: 2 }],
      ['baseg', -2, 1, 0, { c: 2 }],
      ['baseg', -2, 1, -4, { c: 2 }],
      ['baseg', -2, 1, -8, { c: 2 }],
      ['rodam', 2, 0, 4],
      ['rodam', 2, 0, -4],
      ['rodam', 2, 0, -8],
      ['motorzao', -1, 2, 5],
      ['tampa', 0, 4, 5, { c: 2 }],
      ['banco', 0, 2, 1, { one: true }],
      ['carona', -2, 2, 1, { one: true }],
      ['vidro', -2, 2, 3, { c: 2 }],
      ['teto', -2, 4, 0, { c: 2 }],
      ['carga', -2, 2, -4, { c: 10 }],
      ['carga', -2, 2, -8, { c: 10 }],
      ['choque', -2, 1, 8],
      ['guincho', -1, 2, 7],
      ['farol', 1, 2, 7],
      ['tanque', 0, 2, 0],
    ],
  },
  {
    id: 'guindaste',
    name: () => t('mont.r.guindaste', 'Guindaste'),
    lines: [
      ['baseg', -2, 1, 2, { c: 3 }],
      ['baseg', -2, 1, -2, { c: 3 }],
      ['baseg', -2, 1, -6, { c: 3 }],
      ['rodam', 2, 0, 3],
      ['rodam', 2, 0, -6],
      ['gasolina', -1, 2, 4],
      ['tampa', 0, 3, 4, { c: 3 }],
      ['banco', 0, 2, 0, { one: true }],
      ['caixa', -2, 2, 0, { one: true }],
      ['farol', 1, 1, 6],
      ['tanque', -1, 2, 3],
      ['rolamento', 0, 2, -4, { one: true, ch: 1 }],
      ['ferro', 0, 3, -4, { one: true }],
      ['dobradica', 0, 4, -4, { one: true, m: 1, ch: 2 }],
      ['ferro', 0, 5, -4, { one: true }],
      ['vferro', 0, 5, -3, { one: true, c: 3 }],
      ['vferro', 0, 5, 1, { one: true, c: 3 }],
      ['garra', 0, 4, 4, { r: 4, one: true, ch: 3 }],
      ['ferro', 0, 5, -5, { one: true }],
      ['ferro', 0, 5, -6, { one: true }],
      ['botao', 1, 2, 2, { one: true, ch: 1 }],
      ['botao', 0, 2, 2, { one: true, ch: 2 }],
      ['botao', -1, 2, 2, { one: true, ch: 3 }],
    ],
  },
  {
    id: 'lenhador',
    name: () => t('mont.r.lenhador', 'Lenhador'),
    lines: [
      ['baseg', -2, 2, 2, { c: 5 }],
      ['baseg', -2, 2, -2, { c: 5 }],
      ['baseg', -2, 2, -6, { c: 5 }],
      ['rodag', 2, 0, 2],
      ['rodag', 2, 0, -6],
      ['motorzao', 0, 3, 3, { one: true }],
      ['tanque', -2, 3, 4, { one: true }],
      ['banco', -2, 3, 1, { one: true }],
      ['carga', -2, 3, -5, { c: 5 }],
      ['choque', -2, 2, 6],
      ['dobradica', 0, 2, 7, { r: FRONT + 2 }],
      ['serra', -1, 2, 8],
      ['farol', 0, 3, 6],
      ['buzina', -2, 3, 3, { one: true }],
    ],
  },
  {
    id: 'foguete',
    name: () => t('mont.r.foguete', 'Foguetinho'),
    lines: [
      ['base', -1, 1, 1, { c: 9 }],
      ['base', -1, 1, -3, { c: 9 }],
      ['base', -1, 1, -7, { c: 9 }],
      ['roda', 1, 0, 3],
      ['roda', 1, 0, -6],
      ['cunha', -1, 1, 5, { c: 1 }],
      ['cunha', -1, 2, 3, { c: 9 }],
      ['banco', -1, 2, 0],
      ['gasolina', -1, 2, -4],
      ['tampa', -1, 3, -4, { c: 9 }],
      ['turbo', 0, 2, -6],
      ['tampa', 1, 1, -1, { c: 1 }],
      ['farol', 0, 2, 5],
      ['tampa', -1, 2, -2, { c: 1 }],
      ['tampa', -1, 3, -2, { c: 1 }],
    ],
  },
];
const made = new Map<string, Design>();
/** projeto pronto pelo id (cópia de uma montagem conferida) */
export function ready(id: string): Design | null {
  const r = READY.find((q) => q.id === id);
  if (!r) return null;
  let d = made.get(id);
  if (!d) made.set(id, (d = fromLines(id, r.lines)));
  return { ...d, parts: d.parts.map((p) => ({ ...p })) };
}
