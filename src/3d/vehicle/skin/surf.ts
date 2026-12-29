/* ============================================================
 *  ADESIVOS — superfícies que aceitam desenho. O modelo só diz ONDE cada uma fica: `spot()` em kit/parts.ts.
 *    spot(b, c, 'bauT', 2.3, 2.4, 0, 2.2, z0 - 0.004, Math.PI);
 *  Chapa plana (ou com frisos de até 4 mm) ganha um quadro por cima; chapa curva passa `deep` (m) e o desenho é
 *  projetado na pintura, só onde a cor é PAINT.corpo.
 * ============================================================ */
export const SURFS = ['barro', 'bauE', 'bauD', 'bauT', 'portaE', 'portaD', 'capo', 'brisa', 'tampa'] as const;
export type Surf = (typeof SURFS)[number];
type P3 = [number, number, number];
/** lugar de uma superfície, no referencial da malha em repouso */
export interface Spot {
  surf: Surf;
  /** centro, para cima e para fora (unitários). A direita de quem olha é up × out, então nunca sai espelhado */
  p: P3;
  up: P3;
  out: P3;
  w: number;
  h: number;
  /** 0 = chapa plana; >0 = profundidade da projeção em chapa curva */
  deep: number;
  /** balança com a cabine ou fica no chassi */
  cab: boolean;
  /** chapa curva sem projeção (vidro): pontos [coluna][linha], da esquerda para a direita de quem olha e de baixo para cima */
  grid?: P3[][];
  /** não tem borracha no lugar: monta uma junto com o desenho (para-barro da prancha) */
  bare?: boolean;
  /** o lugar não é liso: estica uma lona desta grossura (m) por baixo do desenho */
  tarp?: number;
}
export const TARP = '#e3e6e8';
