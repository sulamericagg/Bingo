/* OURO TRUCK — BITREM E TRITREM graneleiros: as carretas da frente terminam em quinta roda e a última é a comum. */
import { buildGrain } from '../garimpo/models/trailers';
import type { Job } from './freight';
import { type Cart, haulOf, Rake } from './loads';

/** comprimento pino-rei → eixo de cada carreta: o conjunto fica entre 24 e 28 m */
export const LEN: Record<2 | 3, number> = { 2: 8.2, 3: 7.2 };
/** folga entre as caixas, para uma não entrar na outra na curva fechada (m) */
export const FOLGA = 0.45;
export function buildTrem(c: Job['cargo'], n: 2 | 3): Cart[] {
  const len = LEN[n];
  return Array.from({ length: n }, (_, i) => {
    const fim = i === n - 1;
    const cart = buildGrain(len, fim, 3, true);
    return { haul: { ...haulOf(c), len }, cart, rake: new Rake(cart, len, -0.09), boat: null, rear: fim ? -1.72 : -1.41, lamp: 1.12 };
  });
}
