/* OURO TRUCK — adesivos na carreta: lonas nas laterais e atrás, e o mesmo para-barro do caminhão, que é o que se vê na estrada. */
import type * as THREE from 'three';
import { Skins } from '../../../3d/vehicle/skin/apply';
import type { Spot } from '../../../3d/vehicle/skin/surf';

/** graneleira de três eixos (garimpo/models/trailers.ts): chapa ondulada, então o desenho vai numa lona esticada */
export const CART: Spot[] = [
  ...[1, -1].map((s): Spot => ({ surf: 'barro', p: [s * 0.95, 0.4, -1.9635], up: [0, 1, -0.04], out: [0, -0.04, -1], w: 0.5, h: 0.45, deep: 0, cab: false })),
  ...[1, -1].map((s): Spot => ({ surf: s > 0 ? 'bauE' : 'bauD', p: [s * 1.302, 2.05, 4.725], up: [0, 1, 0], out: [s, 0, 0], w: 8.4, h: 1.36, deep: 0, cab: false, tarp: 0.014 })),
  { surf: 'tampa', p: [0, 2.25, -1.652], up: [0, 1, 0], out: [0, 0, -1], w: 2.26, h: 1.12, deep: 0, cab: false, tarp: 0.014 },
];
export function dressCart(cart: THREE.Object3D, code: string, was: Skins | null = null, far = 0): Skins {
  const k = was ?? new Skins(far);
  k.set(code, CART, { cab: cart, chassis: cart });
  return k;
}
