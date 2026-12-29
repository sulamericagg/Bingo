/* CAMINHÃO DO AMIGO — a mesma carroceria do caminhão completo, sem o interior: leve para ter vários na estrada. */
import * as THREE from 'three';
import { newPlate } from '../../model/decals';
import { cab, chassis, grille, SEMI } from '../../../games/garimpo/models/semi';
import { solidMat } from '../../model/mats';
import { part } from '../../model/mb';
import type { TruckLook } from './look';
import { PAINT, paintMat } from './paint';
import { Skins } from '../skin/apply';
import type { Spot } from '../skin/surf';
import { truckWheel } from './tyre';

export interface Pal {
  root: THREE.Group;
  wheels: { o: THREE.Object3D; steer: boolean }[];
  mat: THREE.Material;
  skins: Skins;
}
/** para-barros e portas de semi.ts */
const SPOTS: Spot[] = [1, -1].flatMap((s): Spot[] => [{ surf: 'barro', p: [s * 0.96, 0.42, -1.4145], up: [0, 1, -0.04], out: [0, -0.04, -1], w: 0.5, h: 0.49, deep: 0, cab: false }, { surf: s > 0 ? 'portaE' : 'portaD', p: [s * 1.245, 1.76, 4.96], up: [0, 1, 0], out: [s, 0, 0], w: 1.26, h: 0.76, deep: 0.2, cab: true }]);
export function buildPal(l: TruckLook): Pal {
  newPlate();
  const root = new THREE.Group();
  const paint = paintMat();
  const dress = (o: THREE.Object3D) => {
    o.traverse((q) => {
      const k = q as THREE.Mesh;
      if (k.isMesh && k.material === solidMat()) k.material = paint.mat;
    });
    return o;
  };
  root.add(dress(part((b) => chassis(b, false), 40)), dress(part((b) => cab(b, PAINT.corpo, false), 40)), dress(part((b) => grille(b, PAINT.corpo, l.grille), 40)));
  paint.body.set(l.body);
  paint.trim.set(l.trim);
  paint.rim.set(l.rimColor);
  paint.set({ finish: l.finish, livery: l.livery, rimFinish: l.rimFinish });
  const wheels = [[SEMI.front, true] as const, ...SEMI.rear.map((z) => [z, false] as const)].flatMap(([z, steer]) =>
    [1, -1].map((s) => {
      const o = new THREE.Group();
      o.position.set(s * (steer ? 1.05 : 0.93), SEMI.r, z);
      const q = truckWheel(l.tyre, l.rim, !steer, paint.mat);
      if (s < 0) q.rotation.y = Math.PI;
      o.add(q);
      root.add(o);
      return { o, steer };
    }),
  );
  // skins: com o caminhão montado pelo kit, trocar SPOTS por kit.skins
  const skins = new Skins(1, paint.mat);
  skins.set(l.skin, SPOTS, { cab: root, chassis: root });
  return { root, wheels, mat: paint.mat, skins };
}
