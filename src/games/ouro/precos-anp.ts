/* gerado por scripts/ouro-app/precos.py. Fonte: ANP, Levantamento de Preços de Combustíveis, preço médio de revenda, 2026-12-20 a 2026-12-26.
 * Ordem: diesel S10, diesel S500, gasolina comum, etanol; reais por litro; 0 = a cidade não teve pesquisa desse produto (vale o do estado). */
export type Quatro = [number, number, number, number];
export const SEMANA = '2026-12-20 a 2026-12-26';
export const ESTADOS: Record<string, Quatro> = {
  AM: [7.0, 6.97, 6.3, 4.6],
  PA: [7.18, 7.16, 6.26, 4.58],
  PR: [7.05, 6.6, 6.67, 4.54],
  RS: [6.99, 6.81, 6.37, 4.87],
  SC: [7.09, 6.77, 6.31, 4.67],
};
export const CIDADE: Record<string, Quatro> = {
  altamira: [7.96, 7.79, 7.21, 5.59],
  belem: [6.97, 0, 6.22, 4.49],
  chapeco: [7.03, 6.83, 6.41, 4.87],
  cruzalta: [7.1, 7.01, 6.06, 4.89],
  curitiba: [7.11, 6.49, 6.94, 4.94],
  erechim: [7.06, 6.87, 6.29, 5.35],
  floripa: [7.35, 0, 6.39, 4.73],
  beltrao: [7.1, 6.72, 6.38, 4.37],
  itajai: [7.28, 6.92, 6.55, 4.58],
  joinville: [7.09, 6.65, 5.9, 4.48],
  manaus: [6.96, 6.96, 6.22, 4.6],
  maraba: [6.89, 6.91, 6.31, 4.78],
  osorio: [6.75, 6.57, 6.21, 4.89],
  passofundo: [6.93, 6.55, 6.44, 5.01],
  pontagrossa: [6.9, 6.58, 6.15, 4.37],
  poa: [6.84, 6.82, 6.36, 4.81],
  santacruz: [6.89, 6.74, 6.51, 5.41],
  santamaria: [7.21, 7.09, 6.19, 4.93],
  livramento: [7.47, 7.47, 6.96, 5.81],
  platina: [6.84, 6.45, 6.67, 4.49],
  saogabriel: [6.87, 6.64, 6.33, 5.19],
  tubarao: [6.6, 6.37, 6.28, 4.84],
};
