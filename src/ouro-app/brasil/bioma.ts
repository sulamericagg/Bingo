/* ============================================================
 *  BIOMAS — a cara de cada pedaço do Brasil: relevo, mata, lavoura, cor da terra e árvores.
 *  Um bioma vira outro ao longo de meio quilômetro (média do que há em volta), nunca numa linha.
 *  O relevo grande dos lados é o de verdade (altitude medida); o miúdo é ruído preso no mundo.
 * ============================================================ */
import type * as THREE from 'three';
import { fbm2, hash2, NL, setSplat, splatAttributes, vnoise2, type TreeSpec } from '../../3d/nature';
import { tinta } from '../../3d/road/ground';
import { type Belt, type Crop, CROPS } from '../../3d/road/belts';
import { PECA, type Put, type RoadLook, type Soil, type Tree } from '../../3d/road/look';
import { solidMat } from '../../3d/model/mats';
import { HALF, type Road, type Stop } from '../../3d/road/road';
import { malhaBarral } from './barral';
import { CASAS, malhaCasa } from './casario';
import { casas } from './trevo';
import type { Bio } from './dados';
import * as F from './flora';
import type { Ponto, Rota } from './rota';

type RGB = [number, number, number];
interface Cara {
  /** ondinha, barranco, colina e serra (m) */
  rel: [number, number, number, number];
  /** quanto do relevo medido entra */
  real: number;
  /** mata: 0 campo aberto … 1 fechada; e o tamanho das manchas (m) */
  mata: number;
  mancha: number;
  solo: Soil;
  denso: [number, number, number];
  /** capim de perto: cor, quanto varia para seco, altura */
  capim: [RGB, RGB, number];
  faixas: Belt[];
  /** espécie, peso na mata, peso no aberto */
  arv: [string, number, number][];
  /** névoa: 1 = a de sempre; menor = enxerga mais longe */
  ar: number;
}
const chao = (grass: RGB, dry: RGB, dryK: number, dirt: RGB, bald: number, litter: RGB, far: RGB, farK: number, beira = 0.8, parda = false, palha = dryK): Soil => ({ grass, dry, dryK, dirt, bald, litter, far, farK, beira, parda, palha });

/** árvores que o jogo sabe modelar, com o porte de cada lugar */
export const ARV: Record<string, TreeSpec> = {
  eucalipto: { kind: 'eucalyptus', h: 19 },
  aroeira: { kind: 'broad', h: 6.4, leaf: '#6d8a45', leaf2: '#31481f' },
  espinilho: { kind: 'oak', h: 4.4, leaf: '#8a9a55', leaf2: '#4d5c30' },
  salso: { kind: 'willow', h: 8.5 },
  copada: { kind: 'broad', h: 13 },
  ipe: { kind: 'ipe', h: 10 },
  mangueira: { kind: 'mango', h: 9 },
  jeriva: { kind: 'palm', h: 11 },
  coqueiro: { kind: 'coconut', h: 11 },
  acai: { kind: 'acai', h: 13 },
  gigante: { kind: 'rubber', h: 27 },
  mataAlta: { kind: 'rubber', h: 17 },
  torta: { kind: 'twisty', h: 5.2, leaf: '#7f9150', leaf2: '#44562c' },
  cinza: { kind: 'twisty', h: 3.6, leaf: '#9a9a72', leaf2: '#6a6a4a', trunk: '#8a8074' },
  juazeiro: { kind: 'oak', h: 6.5, leaf: '#7da042', leaf2: '#3f5f22' },
  seca: { kind: 'dead', h: 4.2 },
  pinheiro: { kind: 'pine', h: 15 },
  araucaria: { kind: 'pine', h: 19, make: F.araucaria },
  pinus: { kind: 'pine', h: 23, make: F.pinus },
  mandacaru: { kind: 'acai', h: 5.2, make: F.mandacaru },
  xique: { kind: 'acai', h: 2.1, make: F.xique },
  buriti: { kind: 'palm', h: 15, make: F.buriti },
  carnauba: { kind: 'acai', h: 11, make: F.carnauba },
  babacu: { kind: 'palm', h: 15, make: F.babacu },
  butia: { kind: 'palm', h: 6, make: F.babacu, leaf: '#8fa08a' },
  embauba: { kind: 'acai', h: 12, make: F.embauba },
  bananeira: { kind: 'acai', h: 3.6, make: F.bananeira },
  cupim: { kind: 'acai', h: 1.5, make: F.cupim },
  castanheira: { kind: 'rubber', h: 34 },
  ipeRoxo: { kind: 'ipe', h: 11, leaf: '#b86aa0', leaf2: '#7d3f70' },
  velame: { kind: 'dead', h: 2.4 },
};
const CARA: Record<Bio, Cara> = {
  // coxilha suave, campo limpo até o horizonte, terra arenosa avermelhada
  pampa: {
    rel: [0.9, 3.4, 58, 70], real: 0.9, mata: 0.16, mancha: 210,
    solo: chao([0.225, 0.305, 0.088], [0.46, 0.42, 0.2], 0.62, [0.4, 0.265, 0.165], 0.3, [0.17, 0.2, 0.075], [0.25, 0.32, 0.115], 0.4, 0.4, true, 0.3),
    denso: [0.5, 0.36, 0.9], capim: [[0.26, 0.35, 0.095], [0.2, 0.08, 0.05], 0.72],
    faixas: ['campo', 'pasto', 'arroz', 'campo', 'pasto', 'soja', 'campo', 'pasto'],
    arv: [['aroeira', 1, 0.5], ['espinilho', 0.35, 0.8], ['salso', 0.45, 0.1], ['eucalipto', 0.12, 0.2]], ar: 0.3,
  },
  araucaria: {
    rel: [1.6, 5, 44, 130], real: 0.8, mata: 0.5, mancha: 190,
    solo: chao([0.2, 0.34, 0.08], [0.45, 0.43, 0.18], 0.35, [0.43, 0.18, 0.1], 0.4, [0.15, 0.19, 0.07], [0.17, 0.29, 0.1], 0.6),
    denso: [0.9, 0.8, 0.9], capim: [[0.22, 0.35, 0.09], [0.18, 0.06, 0.04], 0.8],
    faixas: ['mata', 'soja', 'campo', 'mata', 'milho', 'pasto'],
    arv: [['pinheiro', 0.8, 0.6], ['copada', 1, 0.4], ['aroeira', 0.5, 0.5], ['eucalipto', 0.2, 0.4]], ar: 0.6,
  },
  mata: {
    rel: [2.6, 9, 60, 300], real: 0.9, mata: 0.86, mancha: 260,
    solo: chao([0.17, 0.34, 0.075], [0.42, 0.43, 0.16], 0.35, [0.55, 0.27, 0.14], 0.5, [0.14, 0.18, 0.065], [0.14, 0.28, 0.085], 0.85),
    denso: [1.1, 1.1, 1], capim: [[0.18, 0.34, 0.085], [0.16, 0.06, 0.03], 0.95],
    faixas: ['mata', 'mata', 'pasto', 'mata', 'milho', 'campo'],
    arv: [['copada', 1, 0.5], ['mataAlta', 0.9, 0.2], ['jeriva', 0.5, 0.5], ['ipe', 0.35, 0.7], ['mangueira', 0.5, 0.6]], ar: 0.75,
  },
  cerrado: {
    rel: [1.4, 4, 26, 150], real: 0.75, mata: 0.4, mancha: 240,
    solo: chao([0.27, 0.34, 0.095], [0.53, 0.45, 0.18], 0.8, [0.62, 0.28, 0.13], 0.9, [0.24, 0.21, 0.09], [0.3, 0.32, 0.12], 0.5),
    denso: [0.8, 0.8, 1.1], capim: [[0.36, 0.36, 0.11], [0.22, 0.06, 0.04], 0.95],
    faixas: ['campo', 'soja', 'mata', 'pasto', 'milho', 'soja', 'campo', 'girassol'],
    arv: [['torta', 0.8, 1], ['ipe', 0.4, 0.7], ['copada', 0.7, 0.15], ['jeriva', 0.35, 0.3], ['mangueira', 0.3, 0.3]], ar: 0.45,
  },
  pantanal: {
    rel: [0.6, 1.2, 5, 20], real: 0.4, mata: 0.36, mancha: 170,
    solo: chao([0.2, 0.36, 0.09], [0.48, 0.45, 0.17], 0.45, [0.4, 0.29, 0.18], 0.4, [0.15, 0.19, 0.07], [0.2, 0.33, 0.1], 0.5),
    denso: [0.8, 0.9, 1.2], capim: [[0.24, 0.37, 0.1], [0.18, 0.05, 0.03], 1],
    faixas: ['campo', 'pasto', 'mata', 'campo'],
    arv: [['jeriva', 0.8, 0.9], ['ipe', 0.7, 0.7], ['copada', 1, 0.3], ['salso', 0.4, 0.2]], ar: 0.4,
  },
  caatinga: {
    rel: [1.5, 4, 22, 170], real: 0.8, mata: 0.5, mancha: 140,
    solo: chao([0.4, 0.36, 0.18], [0.56, 0.45, 0.24], 0.9, [0.6, 0.37, 0.21], 1.1, [0.36, 0.29, 0.17], [0.38, 0.33, 0.19], 0.6),
    denso: [0.75, 0.9, 0.7], capim: [[0.5, 0.42, 0.2], [0.12, 0.05, 0.04], 0.55],
    faixas: ['mata', 'campo', 'mata', 'pasto'],
    arv: [['cinza', 1, 1], ['seca', 0.4, 0.45], ['juazeiro', 0.35, 0.5]], ar: 0.45,
  },
  cocais: {
    rel: [1.4, 4, 24, 80], real: 0.8, mata: 0.6, mancha: 200,
    solo: chao([0.22, 0.36, 0.09], [0.5, 0.44, 0.17], 0.5, [0.6, 0.32, 0.16], 0.7, [0.18, 0.2, 0.075], [0.19, 0.31, 0.1], 0.6),
    denso: [0.9, 0.9, 1], capim: [[0.26, 0.37, 0.1], [0.2, 0.05, 0.03], 0.95],
    faixas: ['mata', 'pasto', 'mata', 'campo'],
    arv: [['jeriva', 1, 1], ['copada', 0.6, 0.2], ['mangueira', 0.4, 0.4]], ar: 0.6,
  },
  amazonia: {
    rel: [1.8, 5, 22, 60], real: 0.7, mata: 0.94, mancha: 420,
    solo: chao([0.17, 0.35, 0.07], [0.42, 0.42, 0.15], 0.25, [0.62, 0.27, 0.13], 0.5, [0.13, 0.17, 0.06], [0.12, 0.26, 0.075], 0.9),
    denso: [1.25, 1.25, 1], capim: [[0.18, 0.36, 0.08], [0.14, 0.05, 0.03], 1.05],
    faixas: ['mata', 'mata', 'mata', 'pasto', 'mata', 'campo'],
    arv: [['gigante', 0.8, 0.25], ['copada', 1, 0.4], ['acai', 0.8, 0.4], ['mataAlta', 0.9, 0.3], ['jeriva', 0.4, 0.4]], ar: 0.85,
  },
  lavrado: {
    rel: [0.7, 1.6, 9, 60], real: 0.6, mata: 0.16, mancha: 260,
    solo: chao([0.3, 0.36, 0.11], [0.54, 0.47, 0.2], 0.8, [0.58, 0.32, 0.17], 0.8, [0.22, 0.21, 0.09], [0.34, 0.36, 0.14], 0.4),
    denso: [0.55, 0.4, 1], capim: [[0.38, 0.38, 0.12], [0.2, 0.05, 0.03], 0.85],
    faixas: ['campo', 'campo', 'pasto', 'campo'],
    arv: [['torta', 0.7, 1], ['jeriva', 0.9, 0.35]], ar: 0.32,
  },
  restinga: {
    rel: [1, 2.4, 20, 240], real: 0.9, mata: 0.55, mancha: 150,
    solo: chao([0.24, 0.36, 0.1], [0.55, 0.5, 0.28], 0.5, [0.62, 0.52, 0.36], 0.6, [0.17, 0.2, 0.075], [0.15, 0.28, 0.09], 0.7),
    denso: [0.9, 1, 0.9], capim: [[0.25, 0.37, 0.1], [0.2, 0.07, 0.05], 0.8],
    faixas: ['mata', 'campo', 'mata'],
    arv: [['coqueiro', 1, 1], ['copada', 0.8, 0.4], ['jeriva', 0.4, 0.4]], ar: 0.55,
  },
};
/* Dentro de cada bioma há mais de uma paisagem: trechos de um a dois quilômetros de pista, cada um com a sua mistura.
 * `uf` prende a paisagem aos estados onde ela existe. A primeira de cada lista é o próprio bioma. */
type Muda = Partial<Omit<Cara, 'solo'>> & { solo?: Partial<Soil>; uf?: string };
const MUDA: Record<Bio, Muda[]> = {
  pampa: [
    {},
    { rel: [0.5, 1.4, 13, 34], mata: 0.08, faixas: ['arroz', 'arroz', 'campo', 'arroz', 'pasto'], solo: { grass: [0.2, 0.31, 0.085], dryK: 0.4 }, arv: [['salso', 1, 0.7], ['aroeira', 0.6, 0.3], ['eucalipto', 0.1, 0.25]] },
    { rel: [1, 4.2, 78, 95], mata: 0.12, faixas: ['soja', 'campo', 'soja', 'pasto', 'campo'], solo: { grass: [0.25, 0.305, 0.09], dryK: 0.78 } },
    { rel: [1.1, 4.6, 50, 80], mata: 0.36, mancha: 130, faixas: ['campo', 'mata', 'pasto', 'campo'], arv: [['aroeira', 1, 0.5], ['espinilho', 0.5, 0.7], ['butia', 0.15, 0.75], ['copada', 0.5, 0.05]] },
  ],
  araucaria: [
    {},
    { mata: 0.22, rel: [1.2, 4, 58, 150], faixas: ['campo', 'pasto', 'campo', 'soja'], arv: [['araucaria', 1, 1], ['aroeira', 0.4, 0.25]], solo: { grass: [0.25, 0.33, 0.095], dryK: 0.7 }, ar: 0.4 },
    { mata: 0.9, faixas: ['mata', 'mata', 'mata', 'campo'], arv: [['pinus', 1, 0.7], ['eucalipto', 0.12, 0.3]], denso: [1.15, 0.5, 0.9], solo: { dirt: [0.5, 0.16, 0.08], bald: 0.9 } },
    { mata: 0.8, rel: [2.6, 9, 62, 240], faixas: ['mata', 'mata', 'milho', 'mata'], arv: [['araucaria', 0.8, 0.7], ['copada', 1, 0.3], ['embauba', 0.12, 0.2]], ar: 0.75 },
    { mata: 0.14, rel: [0.9, 3, 40, 70], faixas: ['soja', 'milho', 'soja', 'pasto'], solo: { dirt: [0.5, 0.15, 0.075], bald: 0.8 } },
  ],
  mata: [
    { arv: [['copada', 1, 0.5], ['mataAlta', 0.9, 0.2], ['jeriva', 0.5, 0.5], ['embauba', 0.45, 0.6], ['ipe', 0.14, 0.3]] },
    { mata: 0.3, mancha: 160, rel: [2.2, 11, 92, 300], faixas: ['pasto', 'campo', 'pasto', 'mata', 'pasto'], solo: { grass: [0.24, 0.35, 0.09], dryK: 0.6, dirt: [0.6, 0.25, 0.12], bald: 0.9 }, arv: [['copada', 1, 0.3], ['jeriva', 0.4, 0.7], ['mangueira', 0.3, 0.5], ['embauba', 0.3, 0.2]], ar: 0.6 },
    { mata: 0.62, faixas: ['mata', 'milho', 'pasto', 'mata'], arv: [['bananeira', 0.9, 1], ['copada', 0.8, 0.2], ['jeriva', 0.5, 0.5], ['embauba', 0.5, 0.3]], denso: [1.3, 1, 1] },
    { mata: 0.96, rel: [3.4, 13, 92, 420], faixas: ['mata'], arv: [['mataAlta', 1, 0.6], ['copada', 1, 0.6], ['embauba', 0.55, 0.7], ['jeriva', 0.35, 0.4], ['ipe', 0.1, 0.1]], denso: [1.3, 1.25, 1], ar: 0.95 },
    { uf: 'AL PE PB RN SE BA', mata: 0.24, rel: [1.4, 6, 54, 90], faixas: ['milho', 'milho', 'campo', 'milho', 'mata'], arv: [['coqueiro', 0.7, 1], ['mangueira', 0.6, 0.5], ['copada', 0.8, 0.2]], solo: { grass: [0.23, 0.36, 0.09], dirt: [0.6, 0.3, 0.17] }, ar: 0.55 },
    { uf: 'SP PR MS', mata: 0.12, rel: [1, 3.4, 44, 60], faixas: ['milho', 'soja', 'milho', 'pasto', 'milho'], solo: { dirt: [0.52, 0.17, 0.085], bald: 0.9, dryK: 0.55 }, arv: [['copada', 1, 0.4], ['eucalipto', 0.4, 0.6], ['ipe', 0.15, 0.35]], ar: 0.45 },
  ],
  cerrado: [
    { arv: [['torta', 0.8, 1], ['ipe', 0.3, 0.5], ['cupim', 0.1, 1.1], ['copada', 0.5, 0.1], ['jeriva', 0.25, 0.2]] },
    { mata: 0.06, rel: [0.5, 1.2, 9, 34], faixas: ['soja', 'soja', 'milho', 'soja', 'girassol'], solo: { dirt: [0.62, 0.24, 0.11], bald: 1.1 }, arv: [['torta', 0.6, 0.7], ['ipe', 0.3, 0.6]], ar: 0.3 },
    { mata: 0.74, mancha: 180, faixas: ['mata', 'mata', 'campo', 'mata'], arv: [['torta', 1, 0.9], ['copada', 0.6, 0.15], ['ipe', 0.22, 0.4], ['ipeRoxo', 0.16, 0.3], ['cupim', 0.05, 0.6]], solo: { litter: [0.27, 0.2, 0.1] } },
    { mata: 0.3, mancha: 120, rel: [0.7, 2, 20, 60], faixas: ['campo', 'campo', 'pasto'], arv: [['buriti', 1.2, 0.5], ['torta', 0.2, 0.6]], solo: { grass: [0.21, 0.37, 0.085], dryK: 0.4 }, denso: [0.9, 0.5, 1.3] },
    { rel: [2, 7, 74, 360], mata: 0.3, faixas: ['campo', 'mata', 'pasto', 'campo'], solo: { grass: [0.33, 0.33, 0.11], dryK: 1, dirt: [0.66, 0.26, 0.12], bald: 1.2 }, arv: [['torta', 1, 1], ['cupim', 0.1, 0.9], ['ipe', 0.2, 0.3]] },
  ],
  pantanal: [
    { arv: [['ipeRoxo', 0.6, 0.6], ['jeriva', 0.6, 0.6], ['copada', 1, 0.3], ['salso', 0.4, 0.2]] },
    { mata: 0.16, faixas: ['campo', 'campo', 'pasto'], arv: [['carnauba', 1, 1.1], ['ipeRoxo', 0.2, 0.2], ['cupim', 0.05, 0.6]], solo: { grass: [0.19, 0.38, 0.085], dryK: 0.3 }, ar: 0.32 },
    { mata: 0.76, faixas: ['mata', 'mata', 'campo'], arv: [['copada', 1, 0.5], ['ipeRoxo', 0.4, 0.5], ['mataAlta', 0.5, 0.1], ['jeriva', 0.5, 0.5], ['embauba', 0.25, 0.2]] },
  ],
  caatinga: [
    { arv: [['cinza', 1, 1], ['mandacaru', 0.3, 0.6], ['seca', 0.3, 0.3], ['velame', 0.4, 0.4], ['juazeiro', 0.18, 0.3]] },
    { mata: 0.2, faixas: ['campo', 'pasto', 'campo'], arv: [['xique', 0.3, 1.1], ['mandacaru', 0.3, 0.5], ['juazeiro', 0.5, 0.45], ['cinza', 0.6, 0.35]], solo: { grass: [0.45, 0.37, 0.19], bald: 1.4, dirt: [0.64, 0.4, 0.24] }, ar: 0.35 },
    { rel: [2, 8, 60, 420], mata: 0.6, arv: [['cinza', 1, 1], ['seca', 0.4, 0.4], ['mandacaru', 0.25, 0.4], ['xique', 0.1, 0.4]], ar: 0.5 },
    { uf: 'CE PI RN', mata: 0.4, rel: [0.7, 2, 12, 60], faixas: ['campo', 'mata', 'pasto', 'campo'], arv: [['carnauba', 1.2, 1], ['juazeiro', 0.25, 0.3], ['cinza', 0.3, 0.3]], solo: { grass: [0.31, 0.37, 0.13], dryK: 0.6 } },
    { uf: 'BA PE MG', mata: 0.7, faixas: ['mata', 'campo', 'mata'], solo: { grass: [0.3, 0.36, 0.13], dryK: 0.5 }, arv: [['juazeiro', 0.8, 0.7], ['cinza', 0.8, 0.8], ['mandacaru', 0.15, 0.35], ['ipe', 0.08, 0.15]] },
  ],
  cocais: [
    { arv: [['babacu', 1.4, 1.2], ['copada', 0.5, 0.15], ['mangueira', 0.3, 0.3]] },
    { mata: 0.22, faixas: ['pasto', 'campo', 'pasto', 'mata'], arv: [['babacu', 1, 1.3], ['mangueira', 0.2, 0.2]], solo: { dryK: 0.6 }, ar: 0.45 },
    { mata: 0.4, rel: [0.5, 1.2, 7, 24], faixas: ['campo', 'arroz', 'campo'], arv: [['carnauba', 1, 1], ['buriti', 0.7, 0.4], ['babacu', 0.3, 0.2]], solo: { grass: [0.2, 0.38, 0.085] } },
    { mata: 0.86, faixas: ['mata', 'mata', 'pasto'], arv: [['babacu', 1, 0.8], ['copada', 1, 0.5], ['mataAlta', 0.5, 0.2], ['embauba', 0.4, 0.4]], denso: [1.2, 1.2, 1] },
  ],
  amazonia: [
    { arv: [['gigante', 0.8, 0.25], ['copada', 1, 0.4], ['acai', 0.7, 0.4], ['mataAlta', 0.9, 0.3], ['embauba', 0.4, 0.8]] },
    { mata: 0.14, mancha: 220, rel: [1.6, 5, 26, 70], faixas: ['pasto', 'pasto', 'campo', 'mata'], arv: [['castanheira', 0.5, 0.35], ['babacu', 0.5, 0.6], ['copada', 1, 0.2], ['seca', 0.1, 0.25]], solo: { grass: [0.24, 0.36, 0.085], dryK: 0.5, bald: 0.9 }, ar: 0.55 },
    { mata: 0.9, faixas: ['mata', 'mata', 'mata', 'campo'], rel: [0.7, 1.6, 8, 24], arv: [['acai', 1.4, 1], ['buriti', 0.5, 0.5], ['copada', 1, 0.4], ['mataAlta', 0.6, 0.2]], solo: { litter: [0.1, 0.14, 0.05] } },
    { mata: 0.6, mancha: 150, faixas: ['mata', 'pasto', 'mata', 'mata'], arv: [['embauba', 1.1, 1], ['copada', 1, 0.5], ['babacu', 0.5, 0.4], ['gigante', 0.35, 0.1], ['bananeira', 0.1, 0.3]], solo: { dirt: [0.66, 0.25, 0.115], bald: 1 } },
  ],
  lavrado: [
    { arv: [['torta', 0.7, 0.9], ['cupim', 0.1, 0.9], ['buriti', 0.6, 0.06]] },
    { mata: 0.26, mancha: 110, faixas: ['campo', 'campo'], arv: [['buriti', 1.3, 0.25], ['torta', 0.1, 0.4]], solo: { grass: [0.22, 0.38, 0.09], dryK: 0.4 } },
    { rel: [1.6, 5, 48, 330], mata: 0.1, solo: { grass: [0.36, 0.36, 0.13], dryK: 1 }, arv: [['torta', 1, 0.8], ['cupim', 0.1, 0.6]] },
  ],
  restinga: [
    {},
    { mata: 0.3, faixas: ['campo', 'mata'], arv: [['coqueiro', 1, 1.2], ['aroeira', 0.6, 0.3]], solo: { dirt: [0.72, 0.63, 0.47], bald: 1.2, grass: [0.3, 0.37, 0.13] }, ar: 0.42 },
    { mata: 0.86, rel: [2, 8, 64, 380], faixas: ['mata'], arv: [['copada', 1, 0.5], ['mataAlta', 0.8, 0.3], ['embauba', 0.5, 0.6], ['coqueiro', 0.12, 0.8]], ar: 0.75 },
  ],
};
/** pasto de verdade é verde-oliva: tira o tom de limão sem perder a diferença entre as regiões */
const fosco = (c: Cara): Cara => ({ ...c, solo: { ...c.solo, grass: [c.solo.grass[0] * 0.86, c.solo.grass[1] * 0.77, c.solo.grass[2] * 0.95] }, capim: [[c.capim[0][0] * 0.88, c.capim[0][1] * 0.8, c.capim[0][2]], c.capim[1], c.capim[2]] });
const PAISAGEM = Object.fromEntries(
  (Object.keys(CARA) as Bio[]).map((b) => [b, MUDA[b].map((m) => ({ uf: m.uf, cara: fosco({ ...CARA[b], ...m, solo: { ...CARA[b].solo, ...m.solo, ...(m.solo?.dryK !== undefined && b !== 'pampa' ? { palha: m.solo.dryK } : {}) } } as Cara) }))]),
) as Record<Bio, { uf?: string; cara: Cara }[]>;
/** a casa de roça de cada lugar */
const SITIO: Record<Bio, string[]> = {
  pampa: ['estancia', 'estancia', 'galpao2', 'terrea3', 'curral'],
  araucaria: ['colono1', 'colono2', 'silos', 'colono2', 'capela'],
  mata: ['fazenda', 'terrea1', 'capela', 'curral', 'terrea2'],
  cerrado: ['silos', 'terrea3', 'silos', 'curral', 'fazenda'],
  pantanal: ['palafita2', 'curral', 'palafita1'],
  caatinga: ['taipa1', 'taipa1', 'capela', 'taipa2', 'terrea2'],
  cocais: ['taipa2', 'taipa2', 'taipa1', 'curral'],
  amazonia: ['palafita1', 'palafita2', 'palafita1', 'curral'],
  lavrado: ['maloca', 'maloca', 'terrea3', 'curral'],
  restinga: ['pescador', 'pescador', 'terrea1', 'capela'],
};
const WET = new Float32Array(64);
const OPEN = new Float32Array(64);
/** cada paisagem dura isto de pista (m) */
const TRECHO = 1700;
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const VAO = 460;
/** açude: um a cada tanto de campo, do lado que o sorteio der */
export interface Acude {
  s: number;
  lat: number;
  r: number;
  /** altura da água, depois de montado */
  nivel?: number;
}
const CADA = 860;

/** quanto de árvore solta tem o campo aberto de cada bioma */
const SOLTA: Record<Bio, number> = { pampa: 0.035, araucaria: 0.06, mata: 0.06, cerrado: 0.24, pantanal: 0.13, caatinga: 0.36, cocais: 0.16, amazonia: 0.08, lavrado: 0.12, restinga: 0.12 };
const PAREDE: Record<Bio, number> = { pampa: 0.2, araucaria: 0.6, mata: 0.95, cerrado: 0.35, pantanal: 0.45, caatinga: 0.75, cocais: 0.55, amazonia: 1, lavrado: 0.25, restinga: 0.6 };

/** quanto do fundo é campo (0 = tudo mata) */
const ABERTO: Record<Bio, number> = { pampa: 0.68, araucaria: 0.42, mata: 0.36, cerrado: 0.56, pantanal: 0.55, caatinga: 0.6, cocais: 0.5, amazonia: 0.12, lavrado: 0.7, restinga: 0.5 };

export class Look implements RoadLook {
  readonly species: Tree[] = [];
  readonly crops: Crop[] = [];
  readonly ownSigns = true;
  readonly pecas = CASAS.map((c, i) => ({ id: c.id, mat: solidMat() as THREE.Material, malha: (n: 0 | 1 | 2) => malhaCasa(i, n) }));
  private bairros = new Map<Ponto, Parameters<Put>[]>();
  /** preenchido depois que a estrada existe: precisa do rumo dela para saber o lado */
  road: (Road & { readonly todasParadas: readonly Stop[] }) | null = null;
  private mixes = new Map<number, [Cara, number][]>();
  private solos = new Map<number, Soil>();
  private arvs: Map<Cara, [number, number, number][]> = new Map();
  /** Cerro Palomas, o morro de topo chato na saída de Livramento (lugar aproximado) */
  private cerro: Acude | null = null;
  constructor(readonly rota: Rota) {
    this.semente = Math.round(rota.total) % 9973;
    // em ordem, para o sorteio não depender de onde a viagem foi aberta
    for (let s = -240; s <= rota.L + 1200; s += 60) this.cara(s);
    const liv = rota.pontos.find((p) => p.id === 'livramento');
    if (liv && rota.real.nos.some((q) => q.id === 'rosario')) {
      const dir = liv.s < rota.L / 2 ? 1 : -1;
      let s = liv.s + dir * 760;
      while (Math.abs(rota.km(s) - liv.r) < 17000 && s > 800 && s < rota.L - 800) s += dir * 50;
      this.cerro = { s, lat: -liv.lado * 330, r: 88 };
    }
    for (const c of new Set([...rota.biomas().map((b) => PAISAGEM[b][0].cara), ...this.sorte.values()])) {
      const l: [number, number, number][] = [];
      for (const [id, wet, open] of c.arv) {
        let i = this.species.findIndex((t) => t.id === id);
        if (i < 0) i = this.species.push({ id, spec: ARV[id], wet, open }) - 1;
        l.push([i, wet, open]);
      }
      this.arvs.set(c, l);
      for (const f of c.faixas) if ((f === 'milho' || f === 'girassol' || f === 'arroz' || f === 'soja') && !this.crops.includes(f)) this.crops.push(f);
    }
    for (const b of rota.biomas()) {
      if (this.massas.length > 3) break;
      const l = PAISAGEM[b].flatMap((p) => p.cara.arv).map(([id]) => this.species.findIndex((t) => t.id === id)).filter((i) => i >= 0 && (this.species[i].spec.h ?? 9) > 6);
      if (l.length) this.qual.set(b, this.massas.push([...new Set(l)].slice(0, 5)) - 1);
    }
    // as altas de tronco comprido que passam por cima da mata
    if (rota.temTerra) for (const id of ['castanheira', 'gigante', 'embauba', 'acai']) if (!this.species.some((t) => t.id === id)) this.species.push({ id, spec: ARV[id], wet: 0, open: 0 });
  }
  /** paisagem do lugar: sorteada por trecho, nunca a mesma duas vezes seguidas */
  private cara(s: number): Cara {
    const b = this.rota.bio(s);
    const l = PAISAGEM[b];
    // a ponta do trecho não cai em número redondo
    const i = Math.floor((s + hash2(Math.floor(s / 400), this.semente) * 60) / TRECHO);
    let c = this.sorte.get(b + i);
    if (c) return c;
    const uf = this.rota.uf(s);
    // na estrada de terra é mata alta dos dois lados; o pasto aberto fica para o trecho asfaltado
    const alta = b === 'amazonia' && this.rota.barro(s);
    const pode = l.filter((q) => (!alta || q.cara.mata > 0.88) && (!q.uf || q.uf.includes(uf)) && q.cara !== this.sorte.get(b + (i - 1)) && q.cara !== this.sorte.get(b + (i + 1)));
    c = (pode[Math.floor(hash2(i, this.semente, 3) * pode.length)] ?? l[0]).cara;
    this.sorte.set(b + i, c);
    return c;
  }
  private sorte = new Map<string, Cara>();
  private semente: number;
  /** quem manda no lugar s, com peso */
  private mix(s: number): [Cara, number][] {
    const k = Math.round(s / 50);
    let m = this.mixes.get(k);
    if (m) return m;
    if (this.mixes.size > 4000) this.mixes.clear();
    m = [];
    for (let i = -4; i <= 4; i++) {
      const c = this.cara(k * 50 + i * 60);
      const q = m.find((e) => e[0] === c);
      if (q) q[1] += 1 / 9;
      else m.push([c, 1 / 9]);
    }
    m.sort((a, b) => b[1] - a[1]);
    this.mixes.set(k, m);
    return m;
  }
  /** a mistura entre as duas amostras vizinhas: o morro não pode andar em degraus de 50 m */
  private meio(s: number): [Cara, number][] {
    const f = s / 50;
    const i = Math.floor(f);
    const a = this.mix(i * 50);
    const b = this.mix((i + 1) * 50);
    if (a.length === 1 && b.length === 1 && a[0][0] === b[0][0]) return a;
    const t = f - i;
    return [...a.map(([c, w]) => [c, w * (1 - t)] as [Cara, number]), ...b.map(([c, w]) => [c, w * t] as [Cara, number])];
  }
  /** lado (com sinal) de um ponto do mundo em relação à pista */
  private side(x: number, z: number, s: number): number {
    const R = this.road!;
    const i = R.idx(s);
    return (x - R.ox - R.X[i]) * Math.cos(R.H[i]) - (z - R.oz - R.Z[i]) * Math.sin(R.H[i]);
  }
  /** perto de trevo o terreno é de cidade: quase plano */
  private urbano(s: number, a: number): number {
    let k = 0;
    for (const st of this.road!.stops) if (st.kind === 'trevo' && st.deep! > 40) k = Math.max(k, 1 - ss(150, 420, Math.abs(s - st.s)));
    return k ? k * (1 - ss(260, 620, a)) : 0;
  }
  relief(x: number, z: number, a: number, s: number): number {
    let g = 0;
    const u = 1 - 0.93 * this.urbano(s, a);
    let real = 0;
    let n: number[] | null = null;
    for (const [c, w] of this.meio(s)) {
n ??= [(vnoise2(x / 34, z / 34, 5) - 0.5) * ss(9, 30, a), ss(9.5, 46, a)];
      const p1 = 105 * Math.max(1, c.rel[1] / 6);
      g += (c.rel[0] * n[0] + c.rel[1] * (vnoise2(x / p1, z / p1, 6) - 0.42) * n[1]) * w;
      // morro mais alto é também mais largo: a encosta nunca passa de uns 25 graus
      const p2 = 340 * Math.max(1, c.rel[2] / 27);
      const p3 = 820 * Math.max(1, c.rel[3] / 125);
      if (a > 30) g += c.rel[2] * (fbm2(x / p2, z / p2, 7, 3) - 0.42) * ss(30, 230, a) * w;
      if (a > 170) g += c.rel[3] * Math.max(0, fbm2(x / p3, z / p3, 8, 3) - 0.36) * ss(170, 1000, a) * w;
      real += c.real * w;
    }
    if (a > 25) {
      const l = this.side(x, z, s) > 0;
      const p = this.rota.lado(s, l ? 1 : 2);
      const q = this.rota.lado(s, l ? 0 : 3);
      const h = a < 450 ? p * ss(0, 1, a / 450) : p + (q - p) * Math.min(1, (a - 450) / 1050);
      g += Math.max(-46, Math.min(190, h)) * real * ss(25, 265, a);
    }
    g *= u;
    if (a > 10.5 && a < 120) g += this.corte(s, a, this.side(x, z, s) > 0 ? 1 : -1);
    if (a > 20 && a < 118 && !this.seco) {
      const q = this.acude(s);
      if (q) {
        const d = Math.hypot(s - q.s, this.side(x, z, s) - q.lat) / q.r;
        // cova funda e larga: a beira que se vê é a malha própria do açude (acude.ts), posta por cima
        if (d < 1.25) g -= 6 * (1 - ss(0.95, 1.25, d));
      }
    }
    return g;
  }
  /** barranco: onde a pista corta a encosta, um ou dois degraus de terra com banqueta; morre no campo mais acima */
  private corte(s: number, a: number, sg: 1 | -1): number {
    const [b1, b2] = this.degraus(s, sg);
    if (b1 < 0.05) return 0;
    const k = 0.84 + 0.3 * vnoise2(s / 13, sg * 9, 31);
    return (b1 * k * Math.max(0, Math.min(1, (a - 11) / 2.2)) + b2 * k * Math.max(0, Math.min(1, (a - 16) / 4))) * (1 - ss(26, 118, a));
  }
  private cortes = new Map<number, [number, number]>();
  private degraus(s: number, sg: 1 | -1): [number, number] {
    const at = (i: number): [number, number] => {
      const key = i * 2 + (sg > 0 ? 1 : 0);
      let v = this.cortes.get(key);
      if (v) return v;
      if (this.cortes.size > 3000) this.cortes.clear();
      const q = i * 12;
      const f = this.belt(q, sg);
      // quanto a encosta sobe perto da pista; lavoura e rio não têm barranco
      const alto = this.rota.lado(q, sg > 0 ? 1 : 2) * (PAISAGEM[this.rota.bio(q)][0].cara.real ?? 0);
      const livre = !['milho', 'girassol', 'arroz', 'soja'].includes(f) && !this.rota.pontes.some((b) => q > b.s0 - 150 && q < b.s1 + 150) && !(this.acude(q) && Math.sign(this.acude(q)!.lat) === sg);
      const quer = livre ? ss(0.34, 0.6, vnoise2(q / 210, sg * 5, 47)) : 0;
      if (this.rota.barro(q)) {
        // a máquina rasgou a estrada na terra: barranco vermelho baixo, um lado de cada vez
        const rio = this.rota.pontes.some((b) => q > b.s0 - 45 && q < b.s1 + 45);
        v = [rio ? 0 : 2.5 * ss(0.4, 0.58, vnoise2(q / 120, sg * 5, 47)), 0];
        this.cortes.set(key, v);
        return v;
      }
      v = [2.1 * ss(5, 16, alto) * quer, 2.5 * ss(24, 52, alto) * quer];
      this.cortes.set(key, v);
      return v;
    };
    // média de cinco amostras: o degrau nasce e some em 40 m, sem quina
    let x = 0;
    let y = 0;
    const f = s / 12;
    const i = Math.floor(f);
    const t = f - i;
    for (let j = -2; j <= 3; j++) {
      const w = (j === -2 ? 1 - t : j === 3 ? t : 1) / 5;
      const v = at(i + j);
      x += v[0] * w;
      y += v[1] * w;
    }
    return [x, y];
  }
  /** morro conhecido da rota (lugares.ts põe a malha dele) */
  get palomas(): Acude | null {
    return this.cerro;
  }
  /** ligado, o relevo responde como se não houvesse açude (para montar a beira dele) */
  seco = false;
  ocupado(s: number, lat: number): boolean {
    const q = this.acude(s);
    if (q && Math.hypot(s - q.s, lat - q.lat) < q.r * 1.3) return true;
    for (const p of this.rota.pontos) {
      if ((p.tipo !== 'cidade' && p.tipo !== 'passa') || Math.abs(p.s - s) > 480) continue;
      for (const c of this.bairro(p)) if (c[0] >= PECA && Math.abs(c[1] - s) < 14 && Math.abs(c[2] - lat) < 14) return true;
    }
    return false;
  }
acude(s: number): Acude | null {
    for (const i of [Math.floor(s / CADA), Math.floor(s / CADA) - 1, Math.floor(s / CADA) + 1]) {
      const at = (i + 0.25 + hash2(i, 77) * 0.5) * CADA;
      if (Math.abs(at - s) > 45) continue;
      let q = this.agua.get(i);
      if (q === undefined) this.agua.set(i, (q = this.cava(i, at)));
      return q;
    }
    return null;
  }
  /** a resposta é uma só por viagem: não pode depender de quais paradas estão abertas agora */
  private agua = new Map<number, Acude | null>();
  private cava(i: number, at: number): Acude | null {
    const b = this.rota.bio(at);
    if (hash2(i, 81) > 0.72 || (b !== 'pampa' && b !== 'pantanal' && b !== 'cerrado' && b !== 'lavrado' && b !== 'amazonia') || at < 700 || at > this.rota.L - 900) return null;
    if (this.rota.pontos.some((p) => Math.abs(p.s - at) < 330) || this.rota.pontes.some((p) => at > p.s0 - 220 && at < p.s1 + 220) || this.road?.todasParadas.some((p) => Math.abs(p.s - at) < 190)) return null;
    const lado = hash2(i, 78) < 0.5 ? 1 : -1;
    for (const sg of [lado, -lado]) {
      const f = this.belt(at, sg);
      if ((f !== 'campo' && f !== 'pasto') || CROPS.includes(this.belt(at - 40, sg)) || CROPS.includes(this.belt(at + 40, sg))) continue;
      return { s: at, lat: sg * (46 + hash2(i, 79) * 18), r: 17 + hash2(i, 80) * 9 };
    }
    return null;
  }
  woods(x: number, z: number, s: number): number {
    let w = 0;
    for (const [c, k] of this.mix(s)) {
      const n = fbm2(x / c.mancha, z / c.mancha, 30, 3) * 0.72 + vnoise2(x / 41, z / 41, 13) * 0.28;
      // `mata` é a fração do chão coberta
      const t = 0.76 - c.mata * 0.5;
      w += ss(t - 0.07, t + 0.17, n) * k;
    }
    // mata de beira de rio
    for (const b of this.road!.bridges) {
      const m = (b.s0 + b.s1) / 2;
      const d = Math.abs(s - m) - (b.s1 - b.s0) / 2;
      if (d < 70) w = Math.max(w, 0.95 * (1 - ss(18, 70, d)));
    }
    if (this.fechada(s)) w = Math.max(w, 0.96);
    return w * (1 - this.urbano(s, 0) * 0.8);
  }
  /** mata alta encostada na estrada de terra: nem pasto nem cerca */
  private fechada(s: number): boolean {
    return this.rota.barro(s) && this.rota.bio(s) === 'amazonia' && !this.rota.pontes.some((b) => b.feitio && s > b.s0 - (b.feitio === 'balsa' ? 34 : 7) && s < b.s1 + (b.feitio === 'balsa' ? 34 : 7));
  }
  get barrenta(): boolean {
    return this.rota.temTerra;
  }
  capim(s: number): number {
    if (this.rota.barro(s)) return 1;
    const b = this.rota.bio(s);
    return (b === 'caatinga' ? 0.1 : b === 'pampa' || b === 'cerrado' ? 0.62 : 0.8) * (1 - this.urbano(s, 0));
  }
  semCerca(s: number): boolean {
    return this.rota.barro(s);
  }
  belt(s: number, side: number): Belt {
    if (this.fechada(s)) return 'mata';
    const c = this.mix(s)[0][0];
    const l = c.faixas;
    const i = Math.floor((s + (side > 0 ? 0 : VAO * 0.45)) / VAO);
    let k = Math.floor(hash2(i >> 3, side > 0 ? 3 : 4) * l.length);
    for (let q = (i >> 3) << 3; q <= i; q++) k = (k + 1 + Math.floor(hash2(q, side, 9) * 2)) % l.length;
    const f = l[k];
    // lavoura não encosta na cidade nem no rio
    if (f !== 'mata' && f !== 'campo' && f !== 'pasto') {
      if (this.rota.pontos.some((p) => Math.abs(p.s - s) < 320) || this.rota.pontes.some((b) => s > b.s0 - 90 && s < b.s1 + 90)) return 'campo';
    }
    return f;
  }
  readonly cerca = true;
  piso(s: number): number {
    return this.rota.barro(s) ? 1 : 0;
  }
  barral(s: number): number {
    return this.rota.barral(s);
  }
  *malhaBarral(a: number, b: number, tier: number): Generator<void, THREE.BufferGeometry | null> {
    const q = this.rota.atoleiros.find((o) => o.s0 < b && o.s1 > a);
    const road = this.road;
    if (!q || !road) return null;
    const w = new Float32Array(NL);
    const EM = [0, 0, 0, 0, 0];
    return yield* malhaBarral({
      s0: Math.max(a, q.s0 - 2), s1: Math.min(b, q.s1 + 2), passo: tier >= 2 ? 1 : 2, colunas: [21, 33, 45, 57][tier], meia: HALF, forma: tier < 2,
      quanto: (s) => this.rota.barral(s),
      em: (s) => (road.sample(s, EM), EM),
      tinta: (s, lat, cor) => {
        road.sample(s, EM);
        tinta(road, EM[0] + Math.cos(EM[3]) * lat, EM[2] - Math.sin(EM[3]) * lat, EM[1], Math.abs(lat), s, w, cor);
        return w;
      },
      camadas: splatAttributes, poe: setSplat,
    });
  }
  roca(s: number, lat: number): number {
    const a = Math.abs(lat);
    const sd = Math.sign(lat);
    const n = vnoise2(s / 13, sd * 31 + a / 19, 17);
    // some perto da pista e no fundo em linha torta, e nas pontas da roça
    // a roça começa e acaba onde o terreno deixou: nas duas beiras a linha anda dezenas de metros
    const lo = vnoise2(s / 92, sd * 13, 18);
    const lo2 = vnoise2(s / 70, sd * 17, 19);
    let k = ss(0, 5, a - 13.4 - n * 4 - lo * 16) * (1 - ss(0, 9, a - 46 - lo2 * 20 - n * 8));
    const f = this.belt(s, sd);
    for (const d of [5, 11, 18]) {
      const j = d * (0.5 + n * 0.9) + lo * 14;
      if (this.belt(s + j, sd) !== f) k = Math.min(k, (d - 5) / 18);
      if (this.belt(s - j, sd) !== f) k = Math.min(k, (d - 5) / 18);
    }
    const ac = this.acude(s);
    if (ac && ac.lat * lat > 0) k = 0;
    return k;
  }
  dense(s: number): { tree: number; shrub: number; tuft: number; solta: number; parede: number } {
    let a = 0;
    let b = 0;
    let c = 0;
    for (const [q, w] of this.mix(s)) {
      a += q.denso[0] * w;
      b += q.denso[1] * w;
      c += q.denso[2] * w;
    }
    return { tree: a, shrub: b, tuft: c, solta: SOLTA[this.rota.bio(s)], parede: PAREDE[this.rota.bio(s)] };
  }
  soil(s: number): Soil {
    const o = this.solo(s);
    if (!this.rota.barro(s)) return o;
    // estrada de terra: a beira é a mesma terra vermelha da pista, sem brita
    let q = this.vermelho.get(o);
    if (!q) this.vermelho.set(o, (q = { ...o, brita: 0, beira: 0.75, dirt: [0.5, 0.2, 0.095], grass: [o.grass[0] * 0.86, o.grass[1] * 0.9, o.grass[2] * 0.9] }));
    return q;
  }
  private vermelho = new WeakMap<Soil, Soil>();
  private solo(s: number): Soil {
    const m = this.mix(s);
    if (m.length === 1) return m[0][0].solo;
    const k = Math.round(s / 50);
    let o = this.solos.get(k);
    if (o) return o;
    if (this.solos.size > 2000) this.solos.clear();
    o = chao([0, 0, 0], [0, 0, 0], 0, [0, 0, 0], 0, [0, 0, 0], [0, 0, 0], 0, 0, !!m[0][0].solo.parda, 0);
    for (const [c, w] of m) {
      for (const q of ['grass', 'dry', 'dirt', 'litter', 'far'] as const) for (let i = 0; i < 3; i++) o[q][i] += c.solo[q][i] * w;
      for (const q of ['dryK', 'bald', 'farK', 'beira', 'palha'] as const) o[q] = (o[q] ?? 0) + c.solo[q]! * w;
    }
    this.solos.set(k, o);
    return o;
  }
  trees(s: number, wet: Float32Array, open: Float32Array): void {
    wet.fill(0);
    open.fill(0);
    for (const [c, w] of this.mix(s))
      for (const [i, a, b] of this.arvs.get(c) ?? this.tardia(c)) {
        wet[i] += a * w;
        open[i] += b * w;
      }
  }
  /** paisagem que só aparece num limite de bioma e a varredura do começo não viu: usa as espécies já carregadas */
  private tardia(c: Cara): [number, number, number][] {
    const l = c.arv.map(([id, a, b]): [number, number, number] => [this.species.findIndex((t) => t.id === id), a, b]).filter(([i]) => i >= 0);
    this.arvs.set(c, l);
    return l;
  }
  blade(s: number, n: number, d: number, out: Float32Array): void {
    out.fill(0);
    for (const [c, w] of this.mix(s)) {
      const [a, b, h] = c.capim;
      for (let i = 0; i < 3; i++) out[i] += (a[i] + b[i] * d) * w;
      out[3] += (0.6 + n * 0.8) * h * w;
    }
  }
  /** sítios e fazendas entre as cidades: a família de casa é a da região, com curral, árvore de sombra e, às vezes, capela */
  private sitios(s0: number, s1: number, put: Put): void {
    const C = 640;
    for (let i = Math.floor((s0 - 200) / C); i <= Math.floor((s1 + 200) / C); i++) {
      const at = (i + 0.2 + hash2(i, 60) * 0.6) * C;
      if (hash2(i, 61) > 0.68 || at < 420 || at > this.rota.L - 420) continue;
      const sd = hash2(i, 62) < 0.5 ? 1 : -1;
      if (this.rota.pontos.some((p) => Math.abs(p.s - at) < 420) || this.rota.pontes.some((p) => at > p.s0 - 90 && at < p.s1 + 90) || this.road?.todasParadas.some((p) => Math.abs(p.s - at) < (p.half ?? 45) + 70)) continue;
      const l = SITIO[this.rota.bio(at)];
      const id = l[Math.floor(hash2(i, 63) * l.length)];
      const k = CASAS.findIndex((c) => c.id === id);
      const m = CASAS[k].meia;
      const lat = sd * (24 + m * 0.75 + hash2(i, 64) * 26);
      const ac = this.acude(at);
      if ((ac && Math.hypot(ac.s - at, ac.lat - lat) < ac.r + m + 6) || this.rota.perto(...this.rota.ponto(at, lat), HALF + 3 + m)) continue;
      const poe = (t: number, s: number, a: number, k = 1, g = 0, tom = 1) => s >= s0 && s < s1 && put(t, s, a, k, g, tom);
      // de frente para a estrada, nunca bem paralela
      poe(PECA + k, at, lat, 0.94 + hash2(i, 65) * 0.12, -sd * (Math.PI / 2) + (hash2(i, 66) - 0.5) * 0.7, 0.82 + hash2(i, 67) * 0.18);
      if (hash2(i, 68) < 0.5 && ['estancia', 'fazenda', 'palafita2', 'taipa1'].includes(id)) poe(PECA + CASAS.findIndex((c) => c.id === 'curral'), at + (hash2(i, 69) < 0.5 ? -1 : 1) * (m + 24), lat + sd * 6, 0.9, hash2(i, 70) * 6.2, 0.9);
      // sombra em volta da casa
      this.trees(at, WET, OPEN);
      const boas = this.species.map((_, q) => [q, OPEN[q] + WET[q] * 0.4]).filter((q) => q[1] > 0.08);
      for (let q = 0; q < 6 && boas.length; q++) {
        const a = q * 1.05 + hash2(i, 71) * 6;
        poe(boas[Math.floor(hash2(i * 8 + q, 72) * boas.length)][0], at + Math.cos(a) * (m + 5 + hash2(i * 8 + q, 73) * 8), lat + sd * (Math.abs(Math.sin(a)) * (m * 0.8 + 6) + 1), 0.7 + hash2(i * 8 + q, 74) * 0.5);
      }
    }
  }
  /** todas as casas da viagem (para quem precisa delas como parede) */
  construcoes(put: Put): void {
    this.sitios(0, this.rota.L, put);
    for (const p of this.rota.pontos) if (p.tipo === 'cidade' || p.tipo === 'passa') for (const q of this.bairro(p)) put(...q);
  }
  private bairro(p: Ponto): Parameters<Put>[] {
    let l = this.bairros.get(p);
    if (!l) {
      l = [];
      casas(p, (...q) => void l!.push(q));
      const ponte = (s: number) => this.rota.pontes.some((b) => s > b.s0 - 60 && s < b.s1 + 60);
      l = l.filter((q) => !ponte(q[1]) && !this.rota.pontos.some((o) => o !== p && Math.abs(o.s - q[1]) < 210));
      // a pista que passa por trás da cidade (laço de serra) não ganha casa em cima
      const longe = (q: Parameters<Put>, r: number) => !this.rota.perto(...this.rota.ponto(q[1], q[2]), r);
      l = l.filter((q) => longe(q, HALF + 1 + CASAS[q[0] - PECA].meia));
      this.quintais(p, l);
      l = l.filter((q) => q[0] >= PECA || longe(q, HALF + 2));
      this.bairros.set(p, l);
    }
    return l;
  }
  /** árvore de quintal e de calçada: cidade brasileira é verde por cima dos telhados */
  private quintais(p: Ponto, l: Parameters<Put>[]): void {
    const casa = l.filter((q) => q[0] >= PECA);
    const open = new Float32Array(this.species.length);
    const wet = new Float32Array(this.species.length);
    this.trees(p.s, wet, open);
    const boas = this.species.map((t, i) => [i, open[i] * ((t.spec.h ?? 9) < 14 ? 1 : 0.2)]).filter((q) => q[1] > 0.05 && this.species[q[0]].id !== 'eucalipto');
    casa.forEach(([, s, lat], i) => {
      const r = hash2(i + Math.round(p.s), 41);
      if (!boas.length || r > 0.62) return;
      const sg = Math.sign(lat);
      const fundo = sg * (Math.abs(lat) + 11);
      const x = s + (hash2(i, 42) - 0.5) * 9;
      if (casa.some((q) => Math.hypot(q[1] - x, q[2] - fundo) < 6.5) || Math.abs(x - p.s) < 9) return;
      l.push([boas[Math.floor(hash2(i, 43) * boas.length)][0], x, fundo, 0.7 + r * 0.6]);
    });
  }
  /** fileira de eucalipto: quebra-vento de fazenda, atravessando o campo ou na linha da cerca */
  /** capão: árvores juntas no meio do campo, altas no miolo e baixas na borda; de vez em quando uma sozinha, de sombra */
  private capoes(s0: number, s1: number, put: Put): void {
    const C = 170;
    for (const sg of [1, -1] as const)
      for (let i = Math.floor((s0 - 60) / C); i <= Math.floor((s1 + 60) / C); i++) {
        const R = (k: number) => hash2(i * 2 + (sg > 0 ? 1 : 0) + 900, k);
        const at = (i + 0.15 + R(1) * 0.7) * C;
        const f = this.belt(at, sg);
        if (R(2) > (this.rota.bio(at) === 'pampa' ? 0.72 : 0.9) || at < 260 || at > this.rota.L - 200 || (f !== 'campo' && f !== 'pasto')) continue;
        if (this.rota.pontos.some((p) => Math.abs(p.s - at) < 260) || this.rota.pontes.some((p) => at > p.s0 - 60 && at < p.s1 + 60) || this.road?.todasParadas.some((p) => Math.abs(p.s - at) < (p.half ?? 45) + 60)) continue;
        this.trees(at, WET, OPEN);
        const boas = this.species.map((_, q) => [q, WET[q] + OPEN[q] * 0.5] as [number, number]).filter((q) => q[1] > 0.1);
        if (!boas.length) continue;
        const so = R(3) < 0.4;
        const meio = 34 + R(4) ** 1.3 * 82;
        const rs = so ? 0 : 9 + R(5) * 15;
        const rl = rs * (0.5 + R(6) * 0.5);
        const n = so ? 1 + Math.floor(R(7) * 2) : 7 + Math.floor(R(7) * 13);
        for (let k = 0; k < n; k++) {
          const a = k * 2.4 + R(8) * 6;
          const d = Math.sqrt((k + 0.4) / n);
          const s = at + Math.cos(a) * rs * d;
          const lat = sg * Math.max(23, meio + Math.sin(a) * rl * d);
          if (s < s0 || s >= s1 || this.ocupado(s, lat)) continue;
          let w = hash2(i * 40 + k, 121 + sg) * boas.reduce((p, q) => p + q[1], 0);
          const t = (boas.find((q) => (w -= q[1]) <= 0) ?? boas[0])[0];
          put(t, s, lat, (1.12 - d * 0.42) * (0.85 + hash2(i * 40 + k, 131 + sg) * 0.25));
        }
      }
  }
  /** uma massa de mata por bioma da viagem, com as espécies de lá */
  readonly massas: number[][] = [];
  private qual = new Map<Bio, number>();
  massa(x: number, z: number, s: number, d: number): number {
    const b = this.rota.bio(s);
    const q = this.qual.get(b) ?? -1;
    if (q < 0) return -1;
    if (this.fechada(s)) return d > 40 ? q : -1;
    if (this.urbano(s, d) > 0.35 || (d < 135 && this.belt(s, 1) !== 'mata' && this.belt(s, -1) !== 'mata')) return -1;
    // manchas grandes com borda torta; na pampa sobra só o capão e a mata da sanga
    const n = vnoise2(x / 210, z / 210, 83) * 0.62 + vnoise2(x / 64, z / 64, 84) * 0.38;
    return n > ABERTO[b] ? q : -1;
  }
  /** fim do campo: linha de mata que fecha o horizonte, baixa e cheia na frente, alta de tronco comprido atrás.
   *  Na pampa ela só aparece de vez em quando (mata de sanga); no resto, só abre em clareira. */
  private fundo(s0: number, s1: number, put: Put): void {
    const id = (n: string) => this.species.findIndex((q) => q.id === n);
    const alt = ['araucaria', 'pinus', 'eucalipto', 'gigante', 'castanheira', 'mataAlta'].map(id).filter((i) => i >= 0);
    const bx = ['copada', 'aroeira', 'mataAlta', 'embauba', 'salso', 'jeriva'].map(id).filter((i) => i >= 0);
    if (!bx.length) return;
    for (const sg of [1, -1] as const)
      for (const [f, C] of [6.5, 8, 10.5].entries())
        for (let i = Math.floor(s0 / C) - 1; i <= s1 / C + 1; i++) {
          const R = (k: number) => hash2(i * 3 + f, k + (sg > 0 ? 400 : 440));
          const s = (i + 0.1 + R(1) * 0.8) * C;
          if (s < s0 || s >= s1 || s < 60 || s > this.rota.L - 60) continue;
          const b = this.rota.bio(s);
          if (b === 'caatinga' || b === 'lavrado' || this.fechada(s) || this.belt(s, sg) === 'mata') continue;
          const v = vnoise2(s / 95, sg * 19, 71);
          if (v < (b === 'pampa' ? 0.56 : b === 'cerrado' || b === 'pantanal' ? 0.45 : 0.24)) continue;
          // a linha anda para lá e para cá: não é cerca viva
          const lat = sg * (70 + (vnoise2(s / 60, sg * 23, 73) - 0.5) * 22 + f * 8 + R(2) * 6);
          if (this.ocupado(s, lat) || this.rota.pontos.some((p) => Math.abs(p.s - s) < 230) || this.rota.pontes.some((p) => s > p.s0 - 40 && s < p.s1 + 40)) continue;
          const l = f === 2 && alt.length && R(3) < 0.8 ? alt : bx;
          // uma espécie manda em cada trecho
          const t = l[Math.floor((R(4) < 0.7 ? hash2(Math.floor(s / 240), 77 + sg) : R(5)) * l.length)];
          put(t, s, lat, (f ? 0.78 : 0.5) + R(6) * 0.36);
        }
  }
  /** as duas paredes de mata da estrada de terra: palmeira e embaúba na beira, copa alta logo atrás */
  private paredao(s0: number, s1: number, put: Put): void {
    if (!this.rota.temTerra) return;
    const id = (n: string) => this.species.findIndex((q) => q.id === n);
    const F = [['embauba', 'acai', 'copada', 'babacu', 'bananeira'], ['mataAlta', 'copada', 'gigante', 'mataAlta', 'acai'], ['castanheira', 'gigante', 'mataAlta', 'castanheira', 'gigante']].map((l) => l.map(id).filter((i) => i >= 0));
    const PASSOS = [7.5, 8.5, 12];
    const LATS = [13.4, 20.5, 31];
    for (const sg of [1, -1] as const)
      F.forEach((l, f) => {
        const C = PASSOS[f];
        for (let i = Math.floor(s0 / C) - 1; l.length && i <= s1 / C + 1; i++) {
          const R = (k: number) => hash2(i * 3 + f, k + (sg > 0 ? 300 : 340));
          const s = (i + 0.15 + R(1) * 0.7) * C;
          const lat = sg * (LATS[f] + (R(2) - 0.35) * [4, 7, 12][f]);
          if (s < s0 || s >= s1 || R(3) < 0.1 || !this.fechada(s) || this.ocupado(s, lat)) continue;
          if (this.rota.pontos.some((p) => Math.abs(p.s - s) < 190) || this.road?.todasParadas.some((p) => Math.abs(p.s - s) < (p.half ?? 45) + 30)) continue;
          put(l[Math.floor(R(4) * l.length)], s, lat, 0.72 + R(5) * 0.5);
        }
      });
  }
  rows(s0: number, s1: number, put: Put): void {
    this.sitios(s0, s1, put);
    this.capoes(s0, s1, put);
    this.paredao(s0, s1, put);
    this.fundo(s0, s1, put);
    for (const p of this.rota.pontos) {
      if ((p.tipo !== 'cidade' && p.tipo !== 'passa') || p.s < s0 - 480 || p.s > s1 + 480) continue;
      const l = this.bairro(p);
      for (const q of l) if (q[1] >= s0 && q[1] < s1) put(...q);
    }
    const e = this.species.findIndex((t) => t.id === 'eucalipto');
    if (e < 0) return;
    const C = 760;
    for (let i = Math.floor((s0 - 400) / C); i <= Math.floor((s1 + 400) / C); i++) {
      const at = (i + 0.2 + hash2(i, 90) * 0.6) * C;
      const b = this.rota.bio(at);
      if ((b !== 'pampa' && b !== 'araucaria') || hash2(i, 91) > 0.72 || this.rota.pontos.some((p) => Math.abs(p.s - at) < 420)) continue;
      const sd = hash2(i, 92) < 0.5 ? 1 : -1;
      const longa = hash2(i, 93) < 0.45;
      const n = 14 + Math.floor(hash2(i, 94) * 16);
      for (let q = 0; q < n; q++) {
        const r = hash2(i * 64 + q, 95);
        // ao longo da pista, ou de atravessado morro acima
        const s = longa ? at + (q - n / 2) * 5.2 + r : at + (r - 0.5) * 1.6 + q * 1.1;
        const lat = sd * (longa ? 23 + (r - 0.5) * 1.4 + (q % 2) * 3.4 : 34 + q * 6.2);
        if (s < s0 || s >= s1 || r < 0.07) continue;
        if (this.rota.pontes.some((p) => s > p.s0 - 70 && s < p.s1 + 70) || this.road?.stops.some((p) => Math.abs(p.s - s) < (p.half ?? 45) + 30)) continue;
        const ac = this.acude(s);
        if (ac && Math.hypot(ac.s - s, ac.lat - lat) < ac.r + 8) continue;
        put(e, s, lat, 0.82 + r * 0.4);
      }
    }
  }
  /** quanto a névoa encolhe aqui (1 = a de sempre) */
  ar(s: number): number {
    return this.mix(s).reduce((a, [c, w]) => a + c.ar * w, 0);
  }
}
