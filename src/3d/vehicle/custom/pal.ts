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
  kit: Kit;
  textos: Texts;
}
export function buildPal(l: TruckLook): Pal {
  const g = palSteps(l);
  for (;;) {
    const q = g.next();
    if (q.done) return q.value;
  }
}
/** o mesmo, aos pedaços: quem monta no meio da viagem faz um por quadro */
export function* palSteps(l: TruckLook): Generator<void, Pal> {
  const paint = paintMat();
  paint.body.set(l.body);
  paint.trim.set(l.trim);
  paint.rim.set(l.rimColor);
  paint.set({ finish: l.finish, livery: l.livery, rimFinish: l.rimFinish, trimFinish: l.trimFinish, flip: l.flip, flipK: FLIPS[l.flipK] });
  const kit = buildKit({ chassis: l.chassis, parts: partsOf(l), sus: susOf(l) }, { mat: paint.mat, body: PAINT.corpo, trim: PAINT.detalhe });
  yield;
  const skins = new Skins(1, paint.mat);
  skins.set(l.skin, kit.skins, { cab: kit.cab, chassis: kit.chassis });
  yield;
  const textos = new Texts();
  textos.set(kit, l.plate, l.sign, l.led);
  return { root: kit.root, wheels: kit.wheels, mat: paint.mat, skins, hoses: kit.hoses, kit, textos };
}
