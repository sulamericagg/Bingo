/* CAMINHÃO DO AMIGO — o mesmo kit do caminhão completo (carroceria, peças, suspensão), sem o interior caro: leve para ter
 * vários na estrada. */
import * as THREE from 'three';
import { buildKit, type Kit } from '../kit';
import { partsOf, susOf, type TruckLook } from './look';
import { FLIPS, PAINT, paintMat } from './paint';
import { Texts } from './plate';
import { Skins } from '../skin/apply';

export interface Pal {
  root: THREE.Group;
  wheels: { o: THREE.Object3D; steer: boolean }[];
  mat: THREE.Material;
  skins: Skins;
  hoses: Kit['hoses'];
}
export function buildPal(l: TruckLook): Pal {
  const paint = paintMat();
  paint.body.set(l.body);
  paint.trim.set(l.trim);
  paint.rim.set(l.rimColor);
  paint.set({ finish: l.finish, livery: l.livery, rimFinish: l.rimFinish, trimFinish: l.trimFinish, flip: l.flip, flipK: FLIPS[l.flipK] });
  const kit = buildKit({ chassis: l.chassis, parts: partsOf(l), sus: susOf(l) }, { mat: paint.mat, body: PAINT.corpo, trim: PAINT.detalhe });
  const skins = new Skins(1, paint.mat);
  skins.set(l.skin, kit.skins, { cab: kit.cab, chassis: kit.chassis });
  new Texts().set(kit, l.plate, l.sign, l.led);
  return { root: kit.root, wheels: kit.wheels, mat: paint.mat, skins, hoses: kit.hoses };
}
