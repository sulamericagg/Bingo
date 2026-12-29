/* OURO TRUCK — figurinhas da oficina: a própria peça do kit, solta, com a pintura e o acabamento dela. */
import * as THREE from 'three';
import { lod, setLod } from '../../../3d/model/level';
import { solidMat } from '../../../3d/model/mats';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { trinket, type Trinket } from '../../../3d/vehicle/custom/interior';
import { FIN, partsOf, type Fit, type TruckLook } from '../../../3d/vehicle/custom/look';
import { PAINT, paintMat, type FinishKind, type Livery, type PaintMat } from '../../../3d/vehicle/custom/paint';
import { truckSeat } from '../../../3d/vehicle/custom/seat';
import type { Quilt } from '../../../3d/vehicle/custom/soft';
import { steerWheel, type SteerModel } from '../../../3d/vehicle/custom/steer';
import { truckWheel, type RimModel, type TyreModel } from '../../../3d/vehicle/custom/tyre';
import { buildKit, CHASSIS, type Kit } from '../../../3d/vehicle/kit';
import { DRAW } from '../../../3d/vehicle/kit/parts';
import { defineThumbs, itemThumb } from '../../../ui/itemthumb';
import { engine, one } from './cargo3d';
import { lance } from './jet';
import { modelOf, newTruck, type CatId } from './trucks';

let pm: PaintMat | null = null;
let demo: Kit | null = null;
const tint = (l: Pick<TruckLook, 'body' | 'trim' | 'livery' | 'finish'>) => {
  pm!.body.set(l.body);
  pm!.trim.set(l.trim);
  pm!.rim.set('#e4e8eb');
  pm!.set({ finish: l.finish, livery: l.livery, rimFinish: 'metalica' });
};
const dress = (o: THREE.Object3D, own = true): THREE.Object3D => {
  o.traverse((q) => {
    const m = q as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.material === solidMat()) m.material = pm!.mat;
    if (own) m.userData.own = true;
  });
  return o;
};
/** malha leve: a figurinha tem 128 pontos */
function light<T>(fn: () => T): T {
  const was = lod();
  setLod(1);
  try {
    return fn();
  } finally {
    setLod(was);
  }
}
const kitOf = (l: TruckLook): Kit => light(() => buildKit({ chassis: l.chassis, parts: partsOf(l) }, { mat: pm!.mat, body: PAINT.corpo, trim: PAINT.detalhe, inside: false }));

export function defineParts(truck: Hauler): void {
  pm ??= paintMat();
  const tm = truck.trim.mat;
  defineThumbs('ouro-peca', 1, (key) => {
    const [cat, v] = key.split(':') as [CatId, string];
    tint({ body: '#e8a01c', trim: '#17181b', livery: 'liso', finish: 'brilho' });
    const [id, f] = v.split('-');
    if (cat === 'rim' || cat === 'tyre' || cat === 'rimColor') {
      if (cat === 'rimColor') pm!.rim.set(v);
      const w = light(() => truckWheel((cat === 'tyre' ? id : 'estrada') as TyreModel, (cat === 'rim' ? id : 'liga') as RimModel, false, pm!.mat));
      w.rotation.y = -0.35;
      return dress(w);
    }
    if ((cat as string) === 'lava') {
      const g = one(lance, 0, 0);
      g.rotation.set(0.35, -0.9, 0);
      return g;
    }
    if (cat === 'engine') return one((b) => engine(b, Number(id)), 0);
    if (cat === 'livery' || cat === 'finish') {
      demo ??= kitOf(newTruck(modelOf('carcara')).look);
      tint({ body: '#e8a01c', trim: '#17181b', livery: cat === 'livery' ? (id as Livery) : 'liso', finish: cat === 'finish' ? (id as FinishKind) : 'brilho' });
      return demo.cab;
    }
    if (cat === 'steer') {
      const w = light(() => steerWheel(id as SteerModel, 0.225, 0.1, tm));
      const g = new THREE.Group();
      w.rotation.y += Math.PI + 0.3;
      g.add(w);
      return g;
    }
    if (cat === 'quilt') {
      const g = one((b) => truckSeat(b, 0, 0, 0, { quilt: id as Quilt, mat: 'couro', core: 'couro' }, 1), 0);
      return paintAll(g, tm);
    }
    if (cat === 'trinket') return paintAll(one((b) => trinket(b, id as Trinket), 0, 0), tm);
    const slot = cat === 'grille' ? 'grade' : (cat as Fit);
    const fn = DRAW[slot]?.[id];
    const at = CHASSIS.avancado.sockets[slot];
    if (!fn || !at) return null;
    return dress(one((b) => fn(b, at, 1, FIN[f] ?? (cat === 'grille' ? 'preto' : 'cromado'), { body: PAINT.corpo, trim: PAINT.detalhe, lamps: null }), 0));
  });
  defineThumbs('ouro-frota', 1, (id) => {
    const l = newTruck(modelOf(id)).look;
    const k = kitOf(l);
    tint(l);
    pm!.rim.set(l.rimColor);
    return dress(k.root);
  }, true);
}
const paintAll = (o: THREE.Object3D, m: THREE.Material): THREE.Object3D => {
  o.traverse((q) => (q as THREE.Mesh).isMesh && ((q as THREE.Mesh).material = m));
  return o;
};
export const partPic = (cat: CatId, v: string, size: number): string => itemThumb('ouro-peca', `${cat}:${v}`, size);
export const washPic = (size: number): string => itemThumb('ouro-peca', 'lava:jato', size);
export const truckPic = (id: string, size: number): string => itemThumb('ouro-frota', id, size);
export function dropParts(): void {
  demo?.dispose();
  demo = null;
}
