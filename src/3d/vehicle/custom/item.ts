/* PEÇA SOZINHA — para a miniatura da oficina: centrada na origem, com 1 m no maior lado. Nulo = o campo não tem malha. */
import * as THREE from 'three';
import { solidMat } from '../../model/mats';
import { dice, fob, glasses, mug, px, strip } from './bits';
import { interiorPart, navCase, trinket } from './interior';
import { loosePart } from '../kit';
import type { Slot } from '../kit/spec';
import { PAINT, paintMat, type PaintMat } from './paint';
import { pickOf, type TruckLook } from './look';
import { steerWheel, type SteerModel } from './steer';
import { trimMat, type TrimMat } from './trim';
import { type NutModel, type RimModel, truckWheel, type TyreModel } from './tyre';
import type { Trinket } from './interior';

const SLOT: Partial<Record<keyof TruckLook, Slot>> = { grille: 'grade', guard: 'guarda', antena: 'antena', buzina: 'buzina', milha: 'milha', parachoque: 'parachoque', defletor: 'defletor', escape: 'escape', tanque: 'tanque', saia: 'saia', retrovisor: 'retrovisor', clima: 'clima', pala: 'pala', luzteto: 'luzteto', paralama: 'paralama', bed: 'carroceria' };
let trim: TrimMat | null = null;
let paint: PaintMat | null = null;
export function itemMesh(cat: keyof TruckLook, id: string, l: TruckLook): THREE.Object3D | null {
  if (!id || id === 'nada') return null;
  let o: THREE.Object3D | null = null;
  const slot = SLOT[cat];
  if (slot || cat === 'rim' || cat === 'tyre' || cat === 'nut') {
    paint ??= paintMat();
    paint.body.set(l.body);
    paint.trim.set(l.trim);
    paint.rim.set(l.rimColor);
    paint.set({ finish: l.finish, livery: 'liso', rimFinish: l.rimFinish, trimFinish: l.trimFinish });
    const mat = paint.mat;
    if (slot) {
      const p = pickOf(id);
      o = p && loosePart(l.chassis, slot, p, { body: PAINT.corpo, trim: PAINT.detalhe });
      o?.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && m.material === solidMat()) m.material = mat; });
    } else o = truckWheel((cat === 'tyre' ? id : l.tyre) as TyreModel, (cat === 'rim' ? id : l.rim) as RimModel, false, mat, 0.52, (cat === 'nut' ? id : l.nut) as NutModel);
  } else {
    trim ??= trimMat();
    const P = trim.pal;
    P.volante.set(l.steerColor);
    P.raio.set(l.spoke);
    P.costura.set(l.stitch);
    P.led.set(l.led);
    P.friso.set(l.woodColor);
    P.painel.set(l.dash);
    const fn = cat === 'steer' ? null : ({ gps: navCase, mug, glasses, dice, fob, px, strip, trinket: (b, k) => trinket(b, k as Trinket) } as Partial<Record<keyof TruckLook, typeof mug>>)[cat];
    if (cat === 'steer') o = steerWheel(id as SteerModel, 0.225, 0, trim.mat);
    else if (fn) o = interiorPart((b) => fn(b, id), trim.mat);
  }
  if (!o) return null;
  // só o nível de perto conta para o tamanho
  o.updateMatrixWorld(true);
  const box = new THREE.Box3();
  o.traverse((q) => { if ((q as THREE.LOD).isLOD) box.expandByObject((q as THREE.LOD).levels[0].object); });
  if (box.isEmpty()) box.setFromObject(o);
  const c = box.getCenter(new THREE.Vector3());
  const s = box.getSize(new THREE.Vector3());
  const k = 1 / Math.max(s.x, s.y, s.z, 1e-3);
  const g = new THREE.Group();
  o.position.sub(c);
  const f = new THREE.Group();
  f.scale.setScalar(k);
  // as peças de dentro olham para o motorista (−z)
  if (!slot && cat !== 'rim' && cat !== 'tyre' && cat !== 'nut' && cat !== 'gps') f.rotation.y = Math.PI;
  else if (!slot && cat !== 'gps') f.rotation.y = -Math.PI / 2;
  f.add(o);
  g.add(f);
  return g;
}
