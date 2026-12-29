/* OURO TRUCK — adesivos na carreta: lonas nas laterais e atrás, e o mesmo para-barro do caminhão, que é o que se vê na estrada. */
import type * as THREE from 'three';
import { Skins } from '../../../3d/vehicle/skin/apply';
import { readSkin, type Skin } from '../../../3d/vehicle/skin/data';
import type { Spot } from '../../../3d/vehicle/skin/surf';

/** graneleira de três eixos (garimpo/models/trailers.ts): chapa ondulada, então o desenho vai numa lona esticada */
const cart = (w: number): Spot[] => [
  ...[1, -1].map((s): Spot => ({ surf: 'barro', p: [s * 0.95, 0.4, -1.9635], up: [0, 1, 0.04], out: [0, 0.04, -1], w: 0.5, h: 0.45, deep: 0, cab: false })),
  ...[1, -1].map((s): Spot => ({ surf: s > 0 ? 'bauE' : 'bauD', p: [s * 1.302, 2.05, 4.725], up: [0, 1, 0], out: [s, 0, 0], w, h: 1.36, deep: 0, cab: false, tarp: 0.028 })),
  { surf: 'tampa', p: [0, 2.25, -1.652], up: [0, 1, 0], out: [0, 0, -1], w: 2.26, h: 1.12, deep: 0, cab: false, tarp: 0.028 },
];
/** lona só no meio, ou de ponta a ponta entre os dois cantos da caixa. O desenho não estica: ganha espaço dos lados */
const MID = cart(8.4);
const FULL = cart(12.46);
/** prancha: não tem lateral; leva só o para-barro, com a borracha dele */
const LOW: Spot[] = [1, -1].map((s): Spot => ({ surf: 'barro', p: [s * 0.98, 0.37, -2.03], up: [0, 1, 0.04], out: [0, 0.04, -1], w: 0.5, h: 0.45, deep: 0, cab: false, bare: true }));
/** tanque: chapa polida sem lona; só o para-barro */
const TANK = MID.slice(0, 2);
export const cartOf = (k: Skin): Spot[] => (k.full ? FULL : MID);
export const cartSpots = (k: Skin, low: boolean | 'tanque' = false): Spot[] => (low === 'tanque' ? TANK : low ? LOW : cartOf(k));
export function dressCart(cart: THREE.Object3D, code: string, was: Skins | null = null, far = 0, low: boolean | 'tanque' = false): Skins {
  const k = was ?? new Skins(far);
  k.set(code, cartSpots(readSkin(code), low), { cab: cart, chassis: cart });
  return k;
}
