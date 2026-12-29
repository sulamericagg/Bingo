/* Elenco de mentira do teste de comboio cheio (muitos.mjs): 19 caminhões bem diferentes e a rede ruim que traz cada um. */
import { layer, toPos, toSize, writeSkin } from '../../src/3d/vehicle/skin/data';
import { LOOK_GOLD, type TruckLook } from '../../src/3d/vehicle/custom/look';
export { Track } from '../../src/net/smooth';

const CH = ['avancado', 'bicudo', 'vovo', 'caixote', 'gota', 'tita', 'redondo', 'quadrado', 'toco'] as const;
const COR = ['#c2261c', '#2358c9', '#249a45', '#f2d21e', '#ffffff', '#0a0b0c', '#e2521a', '#9a2fbd', '#14a097', '#d62a86'];
const NOMES = ['Zé da Boleia', 'Carreteira', 'Tonhão', 'Nena', 'Bigode', 'Paraná', 'Ceará', 'Dona Lu', 'Mineiro', 'Gaúcha', 'Sereno', 'Trovão', 'Pingo', 'Formiga', 'Capixaba', 'Duda', 'Jacaré', 'Estrela', 'Coruja'];
const LIV = ['liso', 'onda', 'chama', 'faixas', 'lapidado', 'nobre'] as const;
export const nome = (i: number): string => NOMES[i % NOMES.length];
export function look(i: number): TruckLook {
  const t = nome(i).toUpperCase();
  const txt = (o = {}) => layer('txt', { t, c: 16 + ((i * 5) % 40), d: 7, e: 3, s: toSize(0.5), ...o });
  const lado = [layer('fx', { i: i % 16, c: 9 + ((i * 7) % 48), s: toSize(1.2) }), txt({ i: i % 12, x: toPos(0.45) }), layer('emo', { i: (i * 3) % 64, x: toPos(0.88), s: toSize(0.7) })];
  const skin = i % 5 === 4 ? '' : writeSkin({ flap: i % 2, ...(i % 3 ? {} : { full: 1 }), s: { bauE: lado, bauD: lado, tampa: [txt({ s: toSize(0.35) })], barro: [txt({ s: toSize(0.45), c: 0 })], ...(i % 2 ? { portaE: [layer('adv', { i: i % 44, s: toSize(0.7) })], portaD: [layer('adv', { i: i % 44, s: toSize(0.7) })] } : {}), ...(i % 4 === 1 ? { brisa: [txt({ s: toSize(0.6) })], capo: [layer('emo', { i: i % 64, s: toSize(0.6) })] } : {}) } });
  return {
    ...LOOK_GOLD, chassis: CH[i % CH.length], body: COR[i % COR.length], trim: COR[(i * 3 + 4) % COR.length], livery: LIV[i % LIV.length],
    finish: (['brilho', 'metalica', 'perola', 'fosca', 'espelho'] as const)[i % 5], rimColor: i % 3 ? '#cfd3d6' : COR[(i + 5) % 10], rimFinish: i % 2 ? 'espelho' : 'brilho',
    luzteto: i % 2 ? 'ambar' : 'nada', defletor: i % 3 ? 'alto-p' : 'nada', milha: 'nada', bed: i % 9 === 8 || i % 7 === 5 ? 'graneleiro-p' : 'nada', susF: i % 6 === 2 ? '-6' : '0', susR: i % 6 === 2 ? '20' : '0',
    plate: 'OTR' + (1000 + i * 37), sign: i % 3 === 1 ? 'BOA_VIAGEM' : 'nada', skin,
  };
}
export const elenco = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 'v' + String(i + 1).padStart(32, '0'), name: nome(i), look: look(i) }));
