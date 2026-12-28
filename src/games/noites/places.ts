/* ============================================================
 *  NOITES — lugares do mundo grande: o que segura, onde ficam os baús e o que dá para pegar.
 *  Medidas no espaço do lugar (+z = frente, +x = esquerda de quem sai). Só dados; o desenho está em placemodels.ts.
 * ============================================================ */
import { NK } from './world';

export type PlaceKind = 'torre' | 'casa' | 'posto' | 'perdido' | 'pista' | 'caverna' | 'serraria';
export interface PlaceDef {
  /** raio plano e sem árvore */
  r: number;
  /** o que segura gente e máquina: x, z, raio, altura */
  solid: [number, number, number, number][];
  /** baús: x, z, rumo */
  chest: [number, number, number][];
  node: [number, number, NK][];
  /** luz acesa de noite */
  light?: [number, number, number];
}
/** parede como fila de círculos */
const wall = (x0: number, z0: number, x1: number, z1: number, h = 3): [number, number, number, number][] => {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(L / 0.5));
  return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, 0.28, h] as [number, number, number, number]);
};

export const PLACE: Record<PlaceKind, PlaceDef> = {
  torre: {
    r: 9,
    solid: [[-1.6, -1.6, 0.3, 6], [1.6, -1.6, 0.3, 6], [-1.6, 1.6, 0.3, 6], [1.6, 1.6, 0.3, 6]],
    chest: [[0, -0.4, 0]],
    node: [[4.6, 3.2, NK.Junk], [-5, 1.4, NK.Rock]],
    light: [0, 6.6, 0],
  },
  casa: {
    r: 13,
    solid: [...wall(-3.5, -2.8, 3.5, -2.8), ...wall(-3.5, -2.8, -3.5, 2.8), ...wall(3.5, -2.8, 3.5, 2.8), ...wall(-3.5, 2.8, -1, 2.8), ...wall(1, 2.8, 3.5, 2.8), [2.4, -1.9, 0.7, 1], [-7.2, 1.5, 0.95, 1]],
    chest: [[-2.2, -1.8, 0.7]],
    node: [[6.5, -1.5, NK.Junk], [7.2, 3.4, NK.Pumpkin], [8.3, 2.2, NK.Pumpkin], [6.9, 4.9, NK.Carrot], [-6.4, -4, NK.Apple]],
    light: [0, 2.3, 0],
  },
  posto: {
    r: 14,
    solid: [[-2.6, 1.5, 0.3, 4], [2.6, 1.5, 0.3, 4], [-0.9, 1.5, 0.5, 1.7], [0.9, 1.5, 0.5, 1.7], ...wall(-3, -6.4, 3, -6.4), ...wall(-3, -3.2, -0.8, -3.2), ...wall(0.8, -3.2, 3, -3.2), ...wall(-3, -6.4, -3, -3.2), ...wall(3, -6.4, 3, -3.2)],
    chest: [[1.9, -5.4, -0.6]],
    node: [[7, -4, NK.Junk], [-7.4, -2, NK.Junk], [6.4, 5.2, NK.Junk]],
    light: [0, 3.6, 1.5],
  },
  perdido: {
    r: 11,
    solid: [[-3.6, -2.2, 1.25, 1.6], [3.4, -2.8, 1.25, 1.6], [2.9, 2.2, 0.4, 0.5], [-2.8, 2.4, 0.4, 0.5]],
    chest: [[0.2, -4.6, 0]],
    node: [[6, 1.5, NK.Bush], [-6.2, 0.8, NK.Bush], [-5.4, 4.4, NK.Shroom], [5.2, 5, NK.Junk]],
  },
  pista: {
    r: 34,
    solid: [...wall(-13, -9, -13, -1, 4), ...wall(-21, -9, -13, -9, 4), ...wall(-21, -9, -21, -1, 4), [-6.6, 14, 0.2, 4], [7.6, 9.4, 1.1, 2], [8.6, 7, 1, 2], [9.6, 4.6, 0.8, 2]],
    chest: [[-19.6, -7.6, 0.8], [11.4, 8.6, -1.2]],
    node: [[-15, 3, NK.Junk], [12.5, 5.5, NK.Junk], [6, 12.6, NK.Junk], [-10.6, -6, NK.Junk]],
    light: [-17, 3.6, -1],
  },
  caverna: {
    r: 12,
    solid: [[-3.7, -1, 1.9, 4], [3.7, -1, 1.9, 4], [-3.4, -4.4, 2, 4], [3.4, -4.4, 2, 4], [0, -7.2, 2.6, 5], [-2.2, -6.4, 1.8, 5], [2.2, -6.4, 1.8, 5]],
    chest: [[0, -3.7, 0]],
    node: [[-6.4, 3, NK.Rock], [6.6, 2.4, NK.Rock], [7.4, -1.6, NK.Rock], [-7.2, -1, NK.Rock]],
    light: [0, 1.6, -3.4],
  },
  serraria: {
    r: 15,
    solid: [[-3.4, -3.4, 0.28, 3], [3.4, -3.4, 0.28, 3], [-3.4, 1.4, 0.28, 3], [3.4, 1.4, 0.28, 3], [-1, -1, 0.7, 1.1], [0.3, -1, 0.7, 1.1], [1.5, -1, 0.7, 1.1], [7.4, -2.4, 1.2, 1.6], [7.4, -0.2, 1.2, 1.6], [7.4, -4.4, 1.2, 1.6]],
    chest: [[-2.6, -2.7, 0.5]],
    node: [[-7, -3, NK.Sap], [-7.8, 1.4, NK.Sap], [6, 5, NK.Junk]],
    light: [0, 2.7, -1],
  },
};
/** ponto do lugar no mundo */
export function placePt(p: { x: number; z: number; yaw: number }, x: number, z: number): [number, number] {
  const s = Math.sin(p.yaw);
  const c = Math.cos(p.yaw);
  return [p.x + x * c + z * s, p.z - x * s + z * c];
}
