/* ============================================================
 *  OURO TRUCK — NÍVEL DA EMPRESA (lógica pura): o que cada nível libera e quanto falta. O nível sai do faturamento
 *  (`co.xp`, em reais) e nunca desce. Só coisa nova depende de nível: save antigo não perde nada do que já tinha.
 *    falta(s, 5) → reais que faltam     trava(s, frete) → '' ou o motivo de o jogador ainda não poder levar
 * ============================================================ */
import type { Job } from '../freight';
import { t } from '../../../i18n';
import type { Slot } from '../save';
import { companyLevel, type Driver } from './staff';
import { mine, modelOf, statsOf, type Owned } from './trucks';

export type Ganho = 'bitrem' | 'tritrem' | 'anuncio' | 'vistoria' | 'diesel';
export interface Libera {
  nv: number;
  k: Ganho;
}
export const LIBERA: Libera[] = [
  { nv: 2, k: 'anuncio' },
  { nv: 3, k: 'vistoria' },
  { nv: 4, k: 'diesel' },
  { nv: 5, k: 'bitrem' },
  { nv: 6, k: 'anuncio' },
  { nv: 8, k: 'tritrem' },
  { nv: 10, k: 'diesel' },
];
export const ganhoTxt = (g: Ganho): [string, string] =>
  ({
    bitrem: [t('ouro.nv.bi', 'Habilitação de bitrem'), t('ouro.nv.biP', 'Duas carretas engatadas: frete 55% maior')],
    tritrem: [t('ouro.nv.tri', 'Habilitação de tritrem'), t('ouro.nv.triP', 'Três carretas engatadas: paga o dobro')],
    anuncio: [t('ouro.nv.ad', 'Mais um usado à venda'), t('ouro.nv.adP', 'Mais opção no mercado de usados')],
    vistoria: [t('ouro.nv.vis', 'Vistoria de graça'), t('ouro.nv.visP', 'Seu mecânico olha o usado antes da compra')],
    diesel: [t('ouro.nv.die', 'Diesel mais barato'), t('ouro.nv.dieP', '4% a menos nas viagens dos motoristas')],
  })[g] as [string, string];
export const nivelDe = (s: Slot): number => companyLevel(s.co.xp);
/** faturamento em que o nível começa */
export const xpDe = (l: number): number => 6000 * (l - 1) ** 2;
export const falta = (s: Slot, l: number): number => Math.max(0, Math.ceil(xpDe(l) - s.co.xp));
export const NV_TREM: Record<2 | 3, number> = { 2: 5, 3: 8 };
/** nível que o motorista contratado precisa para puxar bitrem e tritrem */
export const NV_MOT: Record<2 | 3, number> = { 2: 3, 3: 5 };
/** tritrem pesa 74 t: pede motor */
export const CV_TRI = 500;
export const podeTrem = (s: Slot, n: 2 | 3): boolean => nivelDe(s) >= NV_TREM[n];
/** este caminhão puxa este frete? (caminhão inteiro não tem quinta roda) */
export const puxa = (o: Owned, j: Pick<Job, 'rigs'>): boolean => !j.rigs || (modelOf(o.m).look.chassis !== 'toco' && (j.rigs < 3 || statsOf(o).cv >= CV_TRI));
/** este motorista tem carteira para este frete? */
export const sabe = (d: Driver, j: Pick<Job, 'rigs'>): boolean => !j.rigs || d.lvl >= NV_MOT[j.rigs];
export type Trava = '' | 'nivel' | 'toco' | 'motor';
export function trava(s: Slot, j: Job, o: Owned = mine(s)): Trava {
  if (!j.rigs) return '';
  if (!podeTrem(s, j.rigs)) return 'nivel';
  return puxa(o, j) ? '' : modelOf(o.m).look.chassis === 'toco' ? 'toco' : 'motor';
}
/** nível novo desde o último aviso: o que ele liberou. Save antigo só ouve falar do que ganhou agora */
export function subiu(s: Slot): { nv: number; l: Libera[] } | null {
  const nv = nivelDe(s);
  const antes = (s.co.nv ??= nv >= NV_TREM[2] ? NV_TREM[2] - 1 : nv);
  if (nv <= antes) return null;
  s.co.nv = nv;
  return { nv, l: LIBERA.filter((q) => q.nv > antes && q.nv <= nv) };
}
