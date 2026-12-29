/* ============================================================
 *  GENTE — ELENCO: motoristas prontos, com número, código, nome, rosto e corpo fixos. Todos inventados por nós.
 *  A ordem nunca muda: gente nova entra só no fim (o número fica gravado no jogo de quem escolheu).
 * ============================================================ */
import { TIOZAO, type Look, type Sex } from './look';

export interface Driver {
  /** posição na lista */
  n: number;
  id: string;
  name: string;
  sex: Sex;
  age: number;
  look: Look;
}
const P = (id: string, name: string, look: Look): Omit<Driver, 'n'> => ({ id, name, sex: look.sex, age: look.age, look });
export const DRIVERS: Driver[] = [
  P('anisio', 'Anísio Prates', TIOZAO),
  P('jussara', 'Jussara Menezes', {
    sex: 'f', age: 36, height: 1.68, weight: 0.58, muscle: 0.45, mix: [0.42, 0.42, 0.16], tone: 0.42,
    traits: { cheekBone: 0.3, cheek: 0.3, jaw: -0.15, chinW: -0.2, neckW: -0.25, oval: 0.3, noseW: 0.25, noseTip: 0.15, noseFlare: 0.15, lipUp: 0.4, lipLow: 0.45, mouthW: 0.15, eyeSize: 0.15, eyeOut: 0.25, browAng: 0.15, hipW: 0.35, shoulderW: 0.2, bust: 0.2, mouthAng: 0.15, 'as-mouth-2': 0.2, 'as-brown-1': 0.2 },
    eyes: 'castanho', hair: { id: 'ponytail', color: '#4a3323' }, brow: { id: 3, color: '#4a372a' },
    wear: [{ id: 'shirt', a: '#8a7f6e', b: '#5d6468', print: 'listra', roll: 0.2 }, { id: 'jeans', a: '#a9adb2' }, { id: 'botaf', a: '#a08a70' }],
    sun: 0.45,
  }),
  P('wesley', 'Wesley Damasceno', {
    sex: 'm', age: 24, height: 1.83, weight: 0.3, muscle: 0.4, mix: [0.12, 0.82, 0.06], tone: 0.86,
    traits: { headH: 0.2, cheekBone: 0.3, cheekIn: -0.2, jaw: 0.15, chinOut: 0.2, noseW: 0.35, noseFlare: 0.25, lipUp: 0.35, lipLow: 0.35, eyeSize: 0.15, earSize: 0.1, neckW: -0.15, vshape: 0.3, mouthAng: 0.1, 'as-eye-4': 0.15 },
    eyes: 'castanho', hair: null, brow: { id: 2, color: '#2c211b' },
    beard: { color: '#17110e', stubble: 0.22 }, cap: { a: '#5a4a44', b: '#5a4a44', c: '#3a322f' },
    wear: [{ id: 'macacao', a: '#6d7a80' }, { id: 'camisetam', a: '#7f776a', print: 'liso' }, { id: 'shoes', a: '#8b8378' }],
    sun: 0.2, arms: 0.25,
  }),
  P('ilse', 'Ilse Brandt', {
    sex: 'f', age: 63, height: 1.6, weight: 0.62, muscle: 0.35, mix: [1, 0, 0], tone: 0.04,
    traits: { round: 0.35, cheek: 0.35, neckFat: 0.35, eyeBag: 0.25, noseHump: 0.15, nosePoint: 0.15, noseW: 0.1, laugh: 0.35, mouthAng: 0.25, mouthW: 0.1, lipUp: -0.2, earLobe: 0.4, belly: 0.25, hipW: 0.3, eyeH: 0.2, 'as-jaw-2': 0.2, 'as-brown-1': 0.2 },
    eyes: 'azul', hair: { id: 'coque', color: '#8a8177', grey: 0.6 }, brow: { id: 3, color: '#8a7d70' },
    wear: [{ id: 'sueter', a: '#7c8b86' }, { id: 'jeansf', a: '#8d949c' }, { id: 'botaf', a: '#8a7765' }],
    sun: 0.3,
  }),
  P('tobias', 'Tobias Quirino', {
    sex: 'm', age: 45, height: 1.9, weight: 0.78, muscle: 0.85, mix: [0.2, 0.76, 0.04], tone: 0.68,
    traits: { square: 0.4, jaw: 0.35, chinW: 0.3, neckW: 0.5, neckFat: 0.3, foreH: 0.2, noseW: 0.4, noseVol: 0.25, noseFlare: 0.2, lipLow: 0.3, lipUp: 0.2, browOut: 0.35, eyeBag: 0.15, chestW: 0.3, shoulderW: 0.35, belly: 0.3, handSize: 0.3, fingerW: 0.35, foreFat: 0.2, mouthAng: 0.155, 'as-nose-4': 0.2, 'as-ear-2': 0.2 },
    eyes: 'castanho', hair: null, brow: { id: 0, color: '#2e231c' },
    beard: { color: '#2b211b', grey: 0.12, mous: 0.95, chin: 1, side: 0.9, stubble: 0.95, len: 0.0085 },
    wear: [{ id: 'shirt', a: '#55605f', print: 'liso', roll: 0.12 }, { id: 'jeans', a: '#7e8288' }, { id: 'bota', a: '#8d7a66' }],
    sun: 0.2, arms: 0.35,
  }),
  P('janaina', 'Janaína Cardoso', {
    sex: 'f', age: 27, height: 1.56, weight: 0.42, muscle: 0.45, mix: [0.18, 0.12, 0.7], tone: 0.36,
    traits: { round: 0.35, cheekBone: 0.45, cheek: 0.25, noseW: 0.25, noseHump: 0.1, lipLow: 0.25, lipUp: 0.15, eyeSize: 0.12, eyeFold: 0.2, chinW: 0.1, mouthW: 0.1, mouthAng: 0.15, hipW: 0.1, 'as-mouth-2': 0.15, 'as-cheek-2': 0.15 },
    eyes: 'castanho', hair: { id: 'long01', color: '#2e231e' }, brow: { id: 1, color: '#3d2f27' },
    wear: [{ id: 'teef', a: '#7c5f50', print: 'liso' }, { id: 'jeansf', a: '#7d838b' }, { id: 'botaf', a: '#77695f' }],
    sun: 0.4,
  }),
].map((d, n) => ({ ...d, n }));

export const driverOf = (n: number): Driver | undefined => DRIVERS[n];
export const driverById = (id: string): Driver | undefined => DRIVERS.find((d) => d.id === id);
/** quem pode ser contratado: todos menos o personagem do jogador */
export const hireable = (mine: string | null): Driver[] => DRIVERS.filter((d) => d.id !== mine);
