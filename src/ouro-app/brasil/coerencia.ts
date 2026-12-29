/* ============================================================
 *  COERÊNCIA — a tabela única do que pode existir na paisagem: tempo, hora, névoa, região e época do ano.
 *  Ninguém pesca no temporal, não há incêndio debaixo de chuva, ave de dia não voa à noite. Quem quer pôr alguma
 *  coisa viva no mundo pergunta aqui (`pode`), e quem já está vivo pergunta de novo a cada instante: quando deixa
 *  de poder, vai embora do seu jeito (o barco encosta, o fogo apaga). Só contas: roda também sem tela.
 * ============================================================ */
import type { Bio } from './dados';

export type Coisa =
  | 'incendio' | 'capim' | 'bombeiro' | 'pescador' | 'barco' | 'canoa'
  | 'bando' | 'urubu' | 'garca' | 'papagaio' | 'andorinha' | 'jato' | 'agricola' | 'balao'
  | 'colheita' | 'trator' | 'parado' | 'pivo' | 'chamine' | 'palha' | 'peao' | 'bicho' | 'abrigo' | 'cachorro' | 'trem' | 'chuvaLonge' | 'relampago' | 'vagalume' | 'luzCasa';
export interface Clima {
  /** 0..24 */
  hora: number;
  /** 0 seco … 1 temporal */
  chuva: number;
  /** 0 limpo … 1 não se vê 100 m */
  nevoa: number;
  bio: Bio;
  /** 1..12 */
  mes: number;
}
type Janela = readonly [number, number];
interface Regra {
  /** quanta chuva aguenta: [de, até] */
  chuva: Janela;
  /** horas em que existe (pode virar a meia-noite) */
  hora: Janela;
  /** névoa máxima: o que se vê de longe some cedo */
  nevoa: number;
  /** só nestas regiões */
  bio?: readonly Bio[];
  /** meses, por região; sem isto, o ano todo */
  mes?: (b: Bio) => Janela;
}
const SEMPRE: Janela = [0, 24];
const DIA: Janela = [6.2, 18.2];
const SECO: Janela = [0, 0.12];
const NORTE: readonly Bio[] = ['amazonia', 'lavrado', 'cocais'];
const SUL: readonly Bio[] = ['pampa', 'araucaria'];
const INTERIOR: readonly Bio[] = ['cerrado', 'pantanal'];
/** estiagem: no Sul há capim seco do inverno (geada) ao verão; no meio e no Norte, a seca do meio do ano */
const seca = (b: Bio): Janela => (SUL.includes(b) ? [6, 4] : NORTE.includes(b) ? [7, 12] : INTERIOR.includes(b) ? [5, 10] : [5, 3]);
/** verão no Sul e no Sudeste; na linha do Equador, a virada das águas */
const quente = (b: Bio): Janela => (NORTE.includes(b) ? [11, 5] : [10, 3]);
const TABELA: Record<Coisa, Regra> = {
  incendio: { chuva: SECO, hora: SEMPRE, nevoa: 0.35, mes: seca },
  capim: { chuva: SECO, hora: SEMPRE, nevoa: 0.6, mes: seca },
  bombeiro: { chuva: SECO, hora: SEMPRE, nevoa: 0.6 },
  pescador: { chuva: SECO, hora: [5.4, 18.8], nevoa: 0.6 },
  barco: { chuva: SECO, hora: [5.6, 18.6], nevoa: 0.45 },
  canoa: { chuva: SECO, hora: [5.4, 18.8], nevoa: 0.6 },
  bando: { chuva: SECO, hora: DIA, nevoa: 0.4 },
  urubu: { chuva: SECO, hora: [8.5, 17.4], nevoa: 0.3 },
  garca: { chuva: SECO, hora: [5.8, 18.3], nevoa: 0.45 },
  papagaio: { chuva: SECO, hora: [6, 18.2], nevoa: 0.4, bio: ['amazonia', 'pantanal', 'cerrado', 'cocais', 'lavrado'] },
  andorinha: { chuva: SECO, hora: [6, 18.6], nevoa: 0.6, mes: (b) => (SUL.includes(b) ? [9, 4] : [1, 12]) },
  jato: { chuva: SECO, hora: [5.5, 19], nevoa: 0.2 },
  agricola: { chuva: SECO, hora: [6.6, 17.8], nevoa: 0.25 },
  balao: { chuva: SECO, hora: [6, 9.2], nevoa: 0.2, bio: ['pampa', 'araucaria', 'mata', 'cerrado'] },
  colheita: { chuva: SECO, hora: [7, 18.4], nevoa: 0.5 },
  trator: { chuva: SECO, hora: [6.4, 18.2], nevoa: 0.5 },
  parado: { chuva: [0.2, 1], hora: SEMPRE, nevoa: 1 },
  pivo: { chuva: SECO, hora: [5, 19.5], nevoa: 0.4 },
  chamine: { chuva: [0, 0.7], hora: [5, 21.5], nevoa: 0.6 },
  palha: { chuva: SECO, hora: [8, 17.6], nevoa: 0.4, mes: seca },
  peao: { chuva: [0, 0.35], hora: DIA, nevoa: 0.6 },
  bicho: { chuva: [0, 0.3], hora: SEMPRE, nevoa: 1 },
  abrigo: { chuva: [0.2, 1], hora: SEMPRE, nevoa: 1 },
  cachorro: { chuva: [0, 0.3], hora: SEMPRE, nevoa: 1 },
  trem: { chuva: [0, 0.6], hora: SEMPRE, nevoa: 0.35 },
  chuvaLonge: { chuva: SECO, hora: [7, 18], nevoa: 0.2, mes: quente },
  relampago: { chuva: [0.45, 1], hora: SEMPRE, nevoa: 0.6 },
  vagalume: { chuva: SECO, hora: [19.2, 3], nevoa: 0.5, mes: quente },
  luzCasa: { chuva: [0, 1], hora: [18.4, 23.4], nevoa: 0.8 },
};
/** x dentro de [a, b], dando a volta (22 às 3; outubro a março) */
const dentro = (x: number, [a, b]: Janela): boolean => (a <= b ? x >= a && x <= b : x >= a || x <= b);
/** folga: o que já está vivo aguenta um pouco mais do que o que ia nascer, senão pisca na fronteira */
export function pode(q: Coisa, c: Clima, vivo = false): boolean {
  const r = TABELA[q];
  const f = vivo ? 0.08 : 0;
  if (c.chuva < r.chuva[0] - f || c.chuva > r.chuva[1] + f || c.nevoa > r.nevoa + f) return false;
  if (r.hora !== SEMPRE && !dentro(c.hora, vivo ? [r.hora[0], (r.hora[1] + 0.35) % 24] : r.hora)) return false;
  if (r.bio && !r.bio.includes(c.bio)) return false;
  return !r.mes || dentro(c.mes, r.mes(c.bio));
}
/** todas as coisas da tabela (teste) */
export const COISAS = Object.keys(TABELA) as Coisa[];
