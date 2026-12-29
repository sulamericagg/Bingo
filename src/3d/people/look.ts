/* ============================================================
 *  GENTE — QUEM É: a pessoa inteira em poucos números. Daqui saem corpo, rosto, pele, cabelo e roupa.
 * ============================================================ */
import type { Kit } from './kit';
export type Sex = 'm' | 'f';
/** traços do rosto e do corpo, de -1 a 1 (ver TARGETS em scripts/people/recipes.py) */
export type Traits = Record<string, number>;
export interface Cloth {
  id: string;
  /** cor principal, segunda cor e desenho do pano */
  a: string;
  b?: string;
  c?: string;
  print?: 'liso' | 'xadrez' | 'listra';
  /** manga dobrada até aqui: 0 no cotovelo · 1 no pulso */
  roll?: number;
}
export interface Look {
  sex: Sex;
  /** anos */
  age: number;
  /** metros, descalço */
  height: number;
  /** 0 magro · 0,5 médio · 1 gordo */
  weight: number;
  /** 0 normal · 1 forte */
  muscle: number;
  /** formato de rosto herdado: europeu, africano, asiático (some 1) */
  mix: [number, number, number];
  /** cor da pele: 0 clara · 1 escura */
  tone: number;
  traits: Traits;
  eyes: 'castanho' | 'mel' | 'verde' | 'azul';
  hair: { id: string; color: string; grey?: number } | null;
  brow: { id: number; color: string };
  /** barba: 0 a 1 por parte; `len` em metros */
  beard?: { color: string; grey?: number; mous?: number; chin?: number; side?: number; stubble?: number; len?: number };
  /** `escudo`: o brasão da nossa polícia rodoviária no lugar do bordado */
  cap?: { a: string; b: string; c: string; escudo?: boolean };
  wear: Cloth[];
  /** roupa de trabalho na estrada: colete, capacete, cinto, mochila… (kit.ts) */
  kit?: Kit;
  /** queimado de sol nos braços e pelo no antebraço, de 0 a 1 (sem dizer, sai da idade e do sexo) */
  sun?: number;
  arms?: number;
  /** quanto sorri parado (0 sério · 1 aberto) */
  smile?: number;
}

/** o caminhoneiro: 57 anos, barriga, bigodão grisalho, boné e camisa xadrez */
export const TIOZAO: Look = {
  sex: 'm',
  age: 57,
  height: 1.75,
  weight: 0.72,
  muscle: 0.45,
  mix: [0.72, 0.18, 0.1],
  tone: 0.2,
  traits: {
    belly: 0.62, neckFat: 0.55, fat: 0.35, cheek: 0.42, cheekUp: 0.45, square: 0.3, round: 0.25, jaw: 0.2, chinW: 0.25,
    noseW: 0.2, noseVol: 0.15, noseTip: 0.15, noseHump: 0.25, nosePoint: -0.15, eyeBag: 0.35, eyeFold: -0.3, browOut: 0.3, browUp: 0.12, browAng: -0.25, eyeH: 0.45,
    laugh: 0.45, mouthAng: 1, mouthW: 0.1, earSize: 0.25, earLobe: 0.4, neckW: 0.35, foreFat: 0.3, handSize: 0.25, fingerW: 0.4, 'as-brown-1': 0.25, 'as-nose-4': 0.2, 'as-mouth-2': 0.25, 'as-jaw-2': 0.2,
  },
  eyes: 'castanho',
  hair: { id: 'short04', color: '#4a4038', grey: 0.65 },
  brow: { id: 0, color: '#5d5046' },
  beard: { color: '#5a4a3c', grey: 0.6, mous: 1, stubble: 0.45, len: 0.0125 },
  cap: { a: '#46525c', b: '#b9b09d', c: '#2b3238' },
  wear: [
    { id: 'shirt', a: '#7a5148', b: '#2f3840', c: '#a89c88', print: 'xadrez', roll: 0.34 },
    { id: 'jeans', a: '#c4bdb2' },
    { id: 'shoes', a: '#7f786a' },
  ],
  sun: 0.95, arms: 0.8, smile: 1,
};
