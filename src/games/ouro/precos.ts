/* PREÇO DO COMBUSTÍVEL, em reais por litro. Vale nesta ordem: o que o dono pôs no painel para o estado (remoto.ts), o da
 * cidade na pesquisa da ANP, o médio do estado (precos-anp.ts). Totem, bomba e conta do tanque usam só isto. */
import { CIDADE, ESTADOS, type Quatro } from './precos-anp';
import { remoto } from './remoto';

export interface Preco {
  s10: number;
  s500: number;
  gasolina: number;
  etanol: number;
}
export function precoDe(uf: string, cidade = ''): Preco {
  const base: Quatro = ESTADOS[uf] ?? ESTADOS.RS;
  const c = CIDADE[cidade];
  const meu = remoto().precos[uf];
  const [s10, s500, gasolina, etanol] = base.map((v, i) => meu?.[i] || c?.[i] || v);
  return { s10, s500, gasolina, etanol };
}
/** 6.99 → "6,99" */
export const porLitro = (v: number): string => v.toFixed(2).replace('.', ',');
