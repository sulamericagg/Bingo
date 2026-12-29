/* ============================================================
 *  OURO TRUCK — o motor de cada caminhão em números. Quem lê é nucleo.ts (som amostra a amostra).
 *  Mexa aqui, ou na página "Mesa de som" da versão de teste, que devolve esta tabela pronta para colar.
 * ============================================================ */
import type { Motor } from './nucleo';

/* ordem de queima em graus do ciclo (0..720) e de que lado do escape cada estouro sai */
/** 6 em linha (1-5-3-6-2-4): um estouro a cada 120°, tudo no mesmo cano: ronco liso */
const L6 = { fogo: [0, 120, 240, 360, 480, 600], cano: [0, 0, 0, 0, 0, 0] };
/** 5 em linha (1-2-4-5-3): a cada 144°, quebrado, nem 4 nem 6 */
const L5 = { fogo: [0, 144, 288, 432, 576], cano: [0, 0, 0, 0, 0] };
/** V8 (1-5-4-2-6-3-7-8): a cada 90°, mas cada lado recebe E D E E D E D D: é a falha que faz o borbulho */
const V8 = { fogo: [0, 90, 180, 270, 360, 450, 540, 630], cano: [0, 1, 0, 0, 1, 0, 1, 1] };

const base: Motor = {
  ...L6,
  litros: 12.4, lenta: 600, corte: 2300,
  // escape
  tubo: 3.4, tubo2: 3.4, eco: 0.55, abafa: 1500, rouco: 520, sopro: 0.4, seco: 0.5, grave: 1, peito: 58,
  // bloco
  bate: 0.5, bloco: 1350, tuchos: 0.25, treme: 0.5, folga: 0.09,
  // turbina e admissão
  turbo: 0.5, apitoMin: 700, apitoMax: 1900, atraso: 0.8, espirro: 0.5, vibra: 0.6, ar: 0.4,
  // freio-motor, câmbio, arranque
  freio: 0.7, cambio: 0.35, arranque: 0.6, vol: 1,
};
const m = (o: Partial<Motor>): Motor => ({ ...base, ...o });

/** um por modelo de company/trucks.ts (o `toco` chega com as carrocerias) */
export const MOTORES: Record<string, Motor> = {
  // 5 cilindros, 9,3 litros: leve, rápido, batida quebrada, pouco escape e muito tucho
  toco: m({ ...L5, litros: 9.3, lenta: 680, corte: 2500, tubo: 2.3, tubo2: 2.3, eco: 0.42, abafa: 2300, rouco: 760, sopro: 0.3, seco: 0.62, grave: 0.7, peito: 76, bate: 0.72, bloco: 1750, tuchos: 0.42, treme: 0.62, folga: 0.13, turbo: 0.4, apitoMin: 950, apitoMax: 2700, atraso: 0.45, espirro: 0.35, vibra: 0.15, ar: 0.5, freio: 0.4, cambio: 0.5, vol: 0.86 }),
  // 6 em linha, 12,4 litros: o de serviço, escape bem abafado
  carcara: m({}),
  // bicudo antigo: 14 litros, bomba injetora, canhões abertos, giro baixo, bate muito e freia berrando
  bicudo: m({ litros: 14, lenta: 560, corte: 2100, tubo: 4.3, tubo2: 4.3, eco: 0.7, abafa: 2700, rouco: 430, sopro: 0.66, seco: 0.85, grave: 1.15, peito: 50, bate: 0.8, bloco: 1080, tuchos: 0.4, treme: 0.8, folga: 0.16, turbo: 0.62, apitoMin: 520, apitoMax: 1450, atraso: 1.25, espirro: 0.7, vibra: 0.9, ar: 0.45, freio: 1, cambio: 0.45, arranque: 0.75, vol: 1.02 }),
  // 6 em linha moderno, 12,9 litros, dois estágios de turbina: liso, apito alto, resposta rápida
  cometa: m({ litros: 12.9, lenta: 540, corte: 2250, tubo: 2.8, tubo2: 2.8, eco: 0.48, abafa: 1900, rouco: 640, sopro: 0.34, seco: 0.42, grave: 0.95, peito: 66, bate: 0.36, bloco: 1550, tuchos: 0.16, treme: 0.28, folga: 0.06, turbo: 0.95, apitoMin: 900, apitoMax: 3100, atraso: 0.55, espirro: 0.95, vibra: 0.2, ar: 0.6, freio: 0.65, cambio: 0.3, vol: 0.96 }),
  // V8 de 16,4 litros: borbulha na lenta e abre em trovão
  trovao: m({ ...V8, litros: 16.4, lenta: 520, corte: 2100, tubo: 3.7, tubo2: 4.6, eco: 0.66, abafa: 2100, rouco: 380, sopro: 0.55, seco: 0.7, grave: 1.2, peito: 46, bate: 0.5, bloco: 1200, tuchos: 0.22, treme: 0.6, folga: 0.1, turbo: 0.6, apitoMin: 640, apitoMax: 1900, atraso: 0.9, espirro: 0.75, vibra: 0.7, ar: 0.5, freio: 0.9, cambio: 0.3, vol: 1.05 }),
  // V8 de 18,1 litros com um canhão por lado: o mais pesado e o mais lento de giro
  coronel: m({ ...V8, litros: 18.1, lenta: 470, corte: 1950, tubo: 5.4, tubo2: 6.1, eco: 0.76, abafa: 2900, rouco: 300, sopro: 0.72, seco: 0.78, grave: 1.4, peito: 38, bate: 0.62, bloco: 920, tuchos: 0.3, treme: 0.75, folga: 0.12, turbo: 0.7, apitoMin: 430, apitoMax: 1250, atraso: 1.45, espirro: 0.8, vibra: 1, ar: 0.55, freio: 1, cambio: 0.4, arranque: 0.85, vol: 1.08 }),
};
/** trânsito: vira laço pronto (transito.ts) */
export const TRANSITO: Record<'carro' | 'pesado' | 'onibus' | 'moto', { m: Motor; rpm: number; carga: number }> = {
  carro: { m: m({ fogo: [0, 180, 360, 540], cano: [0, 0, 0, 0], litros: 1.8, lenta: 850, corte: 6000, tubo: 1.7, eco: 0.35, abafa: 1300, rouco: 420, sopro: 0.25, seco: 0.3, grave: 0.6, peito: 95, bate: 0.1, bloco: 1900, tuchos: 0.15, folga: 0.04, turbo: 0, espirro: 0, ar: 0.5, cambio: 0.2, vol: 0.8 }), rpm: 2600, carga: 0.4 },
  pesado: { m: m({ litros: 12, tubo: 3.1, abafa: 1800, turbo: 0.5 }), rpm: 1500, carga: 0.7 },
  onibus: { m: m({ litros: 10, tubo: 2.6, abafa: 1200, peito: 70, bate: 0.4, turbo: 0.7, apitoMin: 900, apitoMax: 2300 }), rpm: 1600, carga: 0.6 },
  moto: { m: m({ fogo: [0, 360], cano: [0, 0], litros: 0.7, lenta: 1200, corte: 9000, tubo: 1.1, eco: 0.4, abafa: 3200, rouco: 900, sopro: 0.5, seco: 0.8, grave: 0.4, peito: 130, bate: 0.05, tuchos: 0.3, turbo: 0, espirro: 0, ar: 0.6, cambio: 0.2, vol: 0.8 }), rpm: 5200, carga: 0.6 },
};
/** motor preparado na oficina (0..3): sopra mais, abafa menos */
export function preparado(id: string, eng: number): Motor {
  const o = MOTORES[id] ?? MOTORES.carcara;
  return eng ? { ...o, turbo: Math.min(1, o.turbo * (1 + 0.12 * eng)), abafa: o.abafa * (1 + 0.14 * eng), espirro: Math.min(1, o.espirro * (1 + 0.1 * eng)), seco: Math.min(1, o.seco * (1 + 0.07 * eng)) } : o;
}
