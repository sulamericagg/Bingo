/* ============================================================
 *  ADESIVOS — PACOTES PRONTOS: caminhão e carreta inteiros, num toque; depois dá para mexer em cada pedaço.
 *    PACKS[0].make() → Skin
 *  Feitos com a mesma biblioteca do editor, então pesam só o código (uns 600 a 1500 sinais).
 * ============================================================ */
import { layer, mirrored, toPos, toSize, type Layer, type Skin } from '../../../3d/vehicle/skin/data';
import type { Surf } from '../../../3d/vehicle/skin/surf';
import { t } from '../../../i18n';

/** proporção de cada peça para a qual o pacote foi desenhado */
export const RATIO: Record<Surf, number> = { barro: 4.44, bauE: 9.16, bauD: 9.16, bauT: 1.1, portaE: 1.65, portaD: 1.65, capo: 0.72, brisa: 9, tampa: 2.02 };
/** largura média de uma letra, em alturas, por fonte */
const LW = [0.5, 0.67, 0.5, 0.63, 0.53, 0.66, 0.71, 0.7, 0.58, 0.44, 0.92, 0.58];
type O = Partial<Layer>;
type Put = {
  /** fundo */
  bg(i: number, c: number, d: number, h?: number, o?: O): Put;
  deg(i: number, c: number, d: number, r?: number, o?: O): Put;
  /** faixa na altura y, com a altura h */
  fx(i: number, c: number, d: number, y: number, h: number, o?: O): Put;
  /** texto que cabe em `w` da largura e `h` da altura */
  txt(s: string, font: number, c: number, x: number, y: number, w: number, h: number, o?: O): Put;
  adv(i: number, c: number, x: number, y: number, h: number, o?: O): Put;
  emo(i: number, x: number, y: number, h: number, o?: O): Put;
  fig(i: number, c: number, x: number, y: number, h: number, o?: O): Put;
};
function on(s: Surf, fn: (p: Put) => void): Layer[] {
  const L: Layer[] = [];
  const p: Put = {
    bg: (i, c, d, h = 1, o = {}) => (L.push(layer('tex', { i, c, d, s: toSize(h), ...o })), p),
    deg: (i, c, d, r = 64, o = {}) => (L.push(layer('deg', { i, c, d, r, s: toSize(1), ...o })), p),
    fx: (i, c, d, y, h, o = {}) => (L.push(layer('fx', { i, c, d, y: toPos(y), s: toSize(h), ...o })), p),
    txt: (q, i, c, x, y, w, h, o = {}) => (L.push(layer('txt', { t: q, i, c, x: toPos(x), y: toPos(y), s: toSize(Math.min(h, (w * RATIO[s]) / (q.length * LW[i]))), ...o })), p),
    adv: (i, c, x, y, h, o = {}) => (L.push(layer('adv', { i, c, x: toPos(x), y: toPos(y), s: toSize(h), ...o })), p),
    emo: (i, x, y, h, o = {}) => (L.push(layer('emo', { i, x: toPos(x), y: toPos(y), s: toSize(h), ...o })), p),
    fig: (i, c, x, y, h, o = {}) => (L.push(layer('fig', { i, c, x: toPos(x), y: toPos(y), s: toSize(h), ...o })), p),
  };
  fn(p);
  return L;
}
type Draw = Partial<Record<'barro' | 'lado' | 'tampa' | 'porta' | 'capo' | 'brisa', (p: Put) => void>>;
const make = (d: Draw) => (): Skin => {
  const s: Skin['s'] = {};
  // na lataria, adesivo leva a beirada branca do recorte: aparece em caminhão de qualquer cor
  const cut = (L: Layer[]) => L.map((l) => (l.k === 'adv' && !l.e ? { ...l, e: 2, d: 0 } : l));
  if (d.barro) s.barro = on('barro', d.barro);
  if (d.lado) s.bauD = mirrored((s.bauE = on('bauE', d.lado)));
  if (d.tampa) s.tampa = on('tampa', d.tampa);
  if (d.porta) s.portaD = mirrored((s.portaE = cut(on('portaE', d.porta))));
  if (d.capo) s.capo = cut(on('capo', d.capo));
  if (d.brisa) s.brisa = on('brisa', d.brisa);
  return { flap: 1, full: 1, s };
};
/** as duas pontas da peça */
const both = (fn: (x: number, m: number) => void, x = 0.09) => (fn(x, 0), fn(1 - x, 1));

export const PACKS: { id: string; name: () => string; make: () => Skin }[] = [
  {
    id: 'ouro', name: () => t('ouro.sk.p0', 'Rei da serra'),
    make: make({
      barro: (p) => (p.fx(1, 17, 7, 0.93, 0.1, { m: 2, g: 1 }).txt('REI DA SUBIDA', 1, 17, 0.5, 0.47, 0.7, 0.5, { g: 1, e: 2, d: 7 }), both((x, m) => p.adv(29, 17, x, 0.46, 0.44, { m }))),
      lado: (p) => (p.bg(0, 7, 0).fx(1, 17, 7, 0.9, 0.12, { m: 2 }).fx(1, 17, 7, 0.1, 0.12).txt('REI DA SUBIDA', 1, 17, 0.5, 0.5, 0.5, 0.5, { g: 1, e: 1, d: 56 }), both((x, m) => p.adv(43, 17, x, 0.5, 0.52, { m }), 0.12)),
      tampa: (p) => (p.bg(0, 7, 0).adv(25, 58, 0.5, 0.34, 0.5, { g: 1 }).txt('REI DA SUBIDA', 1, 17, 0.5, 0.74, 0.86, 0.3, { g: 1 }).fx(0, 17, 7, 0.95, 0.05)),
      porta: (p) => (p.adv(29, 17, 0.5, 0.36, 0.4, { e: 2, d: 7 }).txt('REI', 1, 17, 0.5, 0.76, 0.6, 0.28, { g: 1, e: 2, d: 7 })),
      brisa: (p) => (p.bg(0, 7, 0).txt('REI DA SUBIDA', 0, 17, 0.5, 0.5, 0.8, 0.62)),
    }),
  },
  {
    id: 'fogo', name: () => t('ouro.sk.p1', 'Pé na brasa'),
    make: make({
      barro: (p) => p.fx(6, 13, 7, 0.72, 0.62, { g: 3 }).txt('DIESEL E CORAGEM', 8, 0, 0.5, 0.42, 0.88, 0.46, { e: 4, d: 7 }),
      lado: (p) => p.deg(0, 7, 8, 64).fx(6, 13, 7, 0.68, 0.68, { g: 3 }).txt('DIESEL E CORAGEM', 8, 0, 0.5, 0.42, 0.62, 0.42, { e: 4, d: 7 }),
      tampa: (p) => p.deg(0, 7, 8, 64).fx(6, 13, 7, 0.76, 0.5, { g: 3 }).txt('DIESEL E', 8, 0, 0.5, 0.26, 0.7, 0.28, { e: 3, d: 7 }).txt('CORAGEM', 8, 0, 0.5, 0.58, 0.8, 0.32, { e: 3, d: 7 }),
      porta: (p) => p.adv(27, 13, 0.52, 0.55, 0.62),
      capo: (p) => p.adv(27, 13, 0.5, 0.55, 0.36, { r: 64 }),
      brisa: (p) => p.bg(0, 7, 0).fx(6, 13, 7, 0.7, 0.62, { g: 3 }),
    }),
  },
  {
    id: 'sertao', name: () => t('ouro.sk.p2', 'Sertão'),
    make: make({
      barro: (p) => (p.deg(0, 18, 13).fx(14, 57, 56, 0.9, 0.28).txt('INTERIOR NO CORAÇÃO', 5, 56, 0.5, 0.42, 0.72, 0.42), both((x, m) => p.adv(23, 28, x, 0.55, 0.78, { m }), 0.08)),
      lado: (p) => p.deg(0, 18, 13).fig(2, 19, 0.74, 0.55, 0.62).fx(14, 56, 56, 0.84, 0.44).adv(23, 28, 0.07, 0.55, 0.82).adv(23, 28, 0.93, 0.6, 0.7, { m: 1 }).adv(1, 9, 0.74, 0.76, 0.26).txt('INTERIOR NO CORAÇÃO', 5, 56, 0.38, 0.38, 0.5, 0.4),
      tampa: (p) => p.deg(0, 18, 13).fig(2, 19, 0.5, 0.46, 0.6).fx(14, 56, 56, 0.86, 0.36).adv(23, 28, 0.12, 0.55, 0.7).adv(23, 28, 0.88, 0.6, 0.6, { m: 1 }).txt('SERTÃO', 5, 56, 0.5, 0.44, 0.6, 0.3),
      porta: (p) => p.adv(24, 0, 0.5, 0.5, 0.86),
      brisa: (p) => p.deg(0, 13, 18, 0).txt('INTERIOR NO CORAÇÃO', 5, 56, 0.5, 0.5, 0.82, 0.6),
    }),
  },
  {
    id: 'lama', name: () => t('ouro.sk.p3', 'Lameiro'),
    make: make({
      barro: (p) => p.fx(13, 5, 7, 0.86, 0.26).txt('SUJO SIM, PARADO NUNCA', 7, 21, 0.5, 0.42, 0.92, 0.42).bg(11, 0, 57, 1.1),
      lado: (p) => p.bg(0, 62, 0).fx(13, 6, 7, 0.82, 0.26).txt('SUJO SIM, PARADO NUNCA', 7, 6, 0.5, 0.4, 0.8, 0.44).bg(11, 0, 57, 1.3),
      tampa: (p) => p.bg(0, 62, 0).txt('SUJO SIM', 7, 6, 0.5, 0.27, 0.84, 0.32).txt('PARADO NUNCA', 7, 9, 0.5, 0.56, 0.88, 0.24).fx(13, 6, 7, 0.86, 0.2).bg(11, 0, 57, 1),
      porta: (p) => p.adv(2, 4, 0.5, 0.5, 0.72).bg(11, 0, 57, 1.2),
      capo: (p) => p.bg(11, 0, 57, 0.8),
    }),
  },
  {
    id: 'roca', name: () => t('ouro.sk.p4', 'Da roça'),
    make: make({
      barro: (p) => (p.bg(0, 28, 0).fx(8, 21, 0, 0.94, 0.14, { m: 2 }).txt('FILHO DA ESTRADA', 2, 23, 0.5, 0.44, 0.66, 0.5), p.adv(15, 57, 0.09, 0.45, 0.56).adv(32, 29, 0.91, 0.45, 0.72)),
      lado: (p) => p.deg(5, 39, 29, 64, { y: toPos(0.72) }).adv(20, 28, 0.07, 0.44, 0.78).adv(20, 28, 0.15, 0.5, 0.6).adv(15, 57, 0.86, 0.56, 0.62).adv(32, 29, 0.95, 0.56, 0.66).txt('FILHO DA ESTRADA', 2, 0, 0.5, 0.46, 0.56, 0.56, { e: 3, d: 28 }),
      tampa: (p) => p.deg(5, 39, 29, 64, { y: toPos(0.74) }).adv(14, 58, 0.5, 0.42, 0.66).txt('É DA ROÇA!', 2, 0, 0.5, 0.84, 0.7, 0.24, { e: 2, d: 28 }),
      porta: (p) => p.adv(15, 57, 0.5, 0.5, 0.74),
      brisa: (p) => p.bg(0, 28, 0).txt('FILHO DA ESTRADA', 2, 23, 0.5, 0.5, 0.7, 0.7),
    }),
  },
  {
    id: 'corrida', name: () => t('ouro.sk.p5', 'Bandeirada'),
    make: make({
      barro: (p) => p.bg(0, 9, 0).fx(3, 0, 7, 0.88, 0.2).txt('SEGUE O BONDE', 8, 0, 0.5, 0.4, 0.8, 0.5, { e: 2, d: 7 }),
      lado: (p) => p.deg(5, 9, 0, 8, { x: toPos(0.62) }).fx(3, 0, 7, 0.9, 0.18).adv(40, 5, 0.86, 0.42, 0.62).txt('SEGUE O BONDE', 8, 0, 0.33, 0.42, 0.5, 0.5, { e: 2, d: 7 }),
      tampa: (p) => p.bg(0, 9, 0).fx(3, 0, 7, 0.91, 0.16).adv(40, 5, 0.5, 0.28, 0.46).txt('SEGUE O BONDE', 8, 0, 0.5, 0.65, 0.9, 0.3, { e: 2, d: 7 }),
      porta: (p) => p.fig(2, 0, 0.5, 0.5, 0.84, { e: 2, d: 7 }).txt('22', 8, 7, 0.5, 0.51, 0.4, 0.54),
      capo: (p) => p.fx(2, 0, 7, 0.5, 0.3, { r: 64, w: 22 }),
      brisa: (p) => p.fx(3, 0, 7, 0.5, 1.05),
    }),
  },
  {
    id: 'capivara', name: () => t('ouro.sk.p6', 'Capivara Expressa'),
    make: make({
      barro: (p) => p.bg(0, 35, 0).fx(5, 34, 7, 0.94, 0.24).adv(36, 57, 0.13, 0.5, 0.62).txt('DEVAGAR EU CHEGO', 3, 32, 0.6, 0.45, 0.68, 0.44),
      lado: (p) => p.deg(0, 39, 35).fx(5, 33, 7, 0.92, 0.36).adv(36, 57, 0.1, 0.58, 0.58).adv(36, 57, 0.23, 0.66, 0.4).adv(36, 57, 0.32, 0.71, 0.28).txt('DEVAGAR EU CHEGO', 3, 32, 0.67, 0.42, 0.58, 0.46),
      tampa: (p) => p.deg(0, 39, 35).fx(5, 33, 7, 0.95, 0.26).adv(36, 57, 0.5, 0.42, 0.58).fig(2, 21, 0.86, 0.2, 0.26).txt('DEVAGAR EU CHEGO', 3, 32, 0.5, 0.82, 0.84, 0.2),
      porta: (p) => p.adv(36, 57, 0.5, 0.5, 0.62),
      brisa: (p) => p.bg(0, 33, 0).txt('CAPIVARA EXPRESSA', 3, 0, 0.5, 0.5, 0.74, 0.62),
    }),
  },
  {
    id: 'filete', name: () => t('ouro.sk.p7', 'Filete antigo'),
    make: make({
      barro: (p) => (p.bg(0, 8, 0).fx(10, 18, 7, 0.86, 0.22).txt('SAUDADE DE CASA', 2, 19, 0.5, 0.4, 0.6, 0.5, { e: 1, d: 56 }), both((x, m) => p.adv(31, 10, x, 0.4, 0.44, { m }), 0.1)),
      lado: (p) => (p.bg(4, 58, 56, 0.9).fx(10, 19, 7, 0.86, 0.2).fx(10, 19, 7, 0.14, 0.2, { m: 2 }).txt('SAUDADE DE CASA', 2, 19, 0.5, 0.5, 0.46, 0.48, { e: 3, d: 8 }), both((x, m) => p.adv(31, 9, x, 0.5, 0.5, { m }), 0.12)),
      tampa: (p) => (p.bg(4, 58, 56, 0.9).fx(10, 19, 7, 0.87, 0.18).txt('SAUDADE', 2, 19, 0.5, 0.3, 0.6, 0.36, { e: 3, d: 8 }).txt('DE CASA', 2, 19, 0.5, 0.62, 0.5, 0.3, { e: 3, d: 8 }), both((x, m) => p.adv(43, 18, x, 0.46, 0.2, { m, r: m ? 192 : 64 }), 0.08)),
      porta: (p) => p.adv(31, 9, 0.5, 0.42, 0.6).fx(10, 18, 7, 0.86, 0.16),
      capo: (p) => p.adv(31, 9, 0.5, 0.5, 0.3),
      brisa: (p) => p.bg(0, 8, 0).fx(10, 18, 7, 0.5, 0.7),
    }),
  },
  {
    id: 'neon', name: () => t('ouro.sk.p8', 'Neon'),
    make: make({
      barro: (p) => p.deg(2, 48, 7, 0).fx(0, 54, 7, 0.93, 0.05, { g: 6 }).fx(0, 34, 7, 0.07, 0.05, { g: 6 }).txt('NASCI PRA RODAR', 10, 54, 0.5, 0.5, 0.88, 0.5, { g: 6 }),
      lado: (p) => p.deg(2, 44, 7, 0).fx(0, 54, 7, 0.9, 0.05, { g: 6 }).fx(0, 34, 7, 0.1, 0.05, { g: 6 }).txt('NASCI PRA RODAR', 10, 34, 0.5, 0.5, 0.7, 0.46, { g: 6 }).adv(26, 54, 0.07, 0.5, 0.5).adv(26, 54, 0.93, 0.5, 0.5),
      tampa: (p) => p.deg(3, 48, 7, 0).fig(2, 54, 0.5, 0.42, 0.62, { g: 5 }).fx(12, 7, 7, 0.64, 0.02).fx(0, 7, 7, 0.55, 0.02).txt('NASCI PRA RODAR', 10, 34, 0.5, 0.82, 0.86, 0.3, { g: 6 }),
      porta: (p) => p.adv(26, 54, 0.5, 0.5, 0.8),
      brisa: (p) => p.deg(2, 54, 44, 0),
    }),
  },
  {
    id: 'mato', name: () => t('ouro.sk.p9', 'Camuflado'),
    make: make({
      barro: (p) => p.bg(6, 61, 56, 1.4).txt('LAMEIRO DE RESPEITO', 7, 19, 0.5, 0.48, 0.9, 0.46, { e: 4, d: 7 }),
      lado: (p) => p.bg(6, 61, 56, 1.4).adv(38, 19, 0.08, 0.5, 0.5).txt('LAMEIRO DE RESPEITO', 7, 19, 0.54, 0.5, 0.74, 0.46, { e: 4, d: 7 }),
      tampa: (p) => p.bg(6, 61, 56, 1).adv(38, 19, 0.5, 0.33, 0.44).txt('RESPEITA!', 7, 19, 0.5, 0.76, 0.84, 0.3, { e: 4, d: 7 }),
      porta: (p) => p.bg(6, 61, 56, 1.3).adv(38, 19, 0.5, 0.5, 0.6),
      capo: (p) => p.bg(6, 61, 56, 0.7),
      brisa: (p) => p.bg(6, 61, 56, 3),
    }),
  },
  {
    id: 'bravo', name: () => t('ouro.sk.p10', 'Cara de bravo'),
    make: make({
      barro: (p) => p.adv(42, 9, 0.5, 0.5, 0.86).txt('SAI', 11, 21, 0.1, 0.5, 0.17, 0.5, { r: 246 }).txt('FORA!', 11, 21, 0.9, 0.5, 0.19, 0.4, { r: 10 }),
      lado: (p) => p.deg(0, 21, 13).adv(42, 9, 0.5, 0.54, 0.84).adv(41, 25, 0.16, 0.42, 0.62).adv(41, 25, 0.84, 0.42, 0.62),
      tampa: (p) => p.deg(0, 21, 13).adv(41, 25, 0.5, 0.3, 0.5).adv(42, 9, 0.5, 0.74, 0.46),
      porta: (p) => p.adv(26, 21, 0.5, 0.5, 0.8),
      brisa: (p) => p.bg(0, 7, 0).adv(41, 21, 0.2, 0.55, 0.96).adv(41, 21, 0.8, 0.55, 0.96).txt('GRRR!', 11, 9, 0.5, 0.5, 0.3, 0.8),
    }),
  },
  {
    id: 'viola', name: () => t('ouro.sk.p11', 'Moda de viola'),
    make: make({
      barro: (p) => (p.bg(12, 1, 41, 0.56).fig(1, 40, 0.5, 0.5, 0.72, { w: 31 }).fig(1, 40, 0.33, 0.5, 0.72, { w: 24 }).fig(1, 40, 0.67, 0.5, 0.72, { w: 24 }).txt('MODA BOA, FRETE BOM', 4, 19, 0.5, 0.5, 0.62, 0.4), both((x, m) => p.adv(19, 58, x, 0.5, 0.86, { m, r: m ? 236 : 20 }), 0.08)),
      lado: (p) => p.bg(12, 1, 41, 0.5).fx(0, 40, 7, 0.5, 0.66).fx(0, 18, 7, 0.17, 0.03).fx(0, 18, 7, 0.83, 0.03).adv(19, 58, 0.1, 0.5, 0.94, { r: 24 }).adv(17, 57, 0.89, 0.5, 0.42).txt('MODA BOA, FRETE BOM', 4, 19, 0.5, 0.5, 0.56, 0.46),
      tampa: (p) => p.bg(12, 1, 41, 0.5).fig(2, 40, 0.5, 0.5, 0.92, { e: 2, d: 18 }).adv(19, 58, 0.5, 0.5, 0.86, { r: 24 }),
      porta: (p) => p.adv(19, 58, 0.5, 0.5, 0.9, { r: 24 }),
      brisa: (p) => p.bg(12, 1, 41, 1.02),
    }),
  },
];
