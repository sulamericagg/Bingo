/* OURO TRUCK — figurinhas da oficina: a própria peça do kit, solta, com a pintura e o acabamento dela. */
import * as THREE from 'three';
import { lod, setLod } from '../../../3d/model/level';
import { S, solidMat } from '../../../3d/model/mats';
import type { Mb, P2 } from '../../../3d/model/mb';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { itemMesh } from '../../../3d/vehicle/custom/item';
import { LOOK_GOLD, partsOf, type TruckLook } from '../../../3d/vehicle/custom/look';
import { FLIPS, PAINT, paintMat, type FinishKind, type FlipKind, type Livery, type PaintMat } from '../../../3d/vehicle/custom/paint';
import { truckSeat } from '../../../3d/vehicle/custom/seat';
import type { Quilt } from '../../../3d/vehicle/custom/soft';
import { type Layer, tr } from '../../../3d/vehicle/custom/trim';
import { buildKit, type Kit } from '../../../3d/vehicle/kit';
import { defineThumbs, itemThumb } from '../../../ui/itemthumb';
import { engine, one } from './cargo3d';
import { modelOf, newTruck, PAINTS, type CatId } from './trucks';

let pm: PaintMat | null = null;
let demo: Kit | null = null;
const tint = (l: Pick<TruckLook, 'body' | 'trim' | 'livery' | 'finish'> & Partial<Pick<TruckLook, 'flip' | 'flipK'>>) => {
  pm!.body.set(l.body);
  pm!.trim.set(l.trim);
  pm!.rim.set('#e4e8eb');
  pm!.set({ finish: l.finish, livery: l.livery, rimFinish: 'metalica', flip: l.flip, flipK: FLIPS[l.flipK ?? 'nada'] });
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

/** balde de lavagem com espuma e esponja */
function bucket(b: Mb): void {
  b.edge = 0;
  b.use([0.4, 0, 0, 0], 0x2f8fe0).lathe([[0, 0], [0.2, 0], [0.26, 0.4], [0.285, 0.41], [0.285, 0.44], [0.25, 0.44], [0.24, 0.36], [0, 0.36]], 'y', 0, 0, 0, 36);
  b.use(S.steel, 0xd0d5d9).tube([[-0.28, 0.42, 0], [-0.24, 0.66, 0.06], [0, 0.78, 0.1], [0.24, 0.66, 0.06], [0.28, 0.42, 0]], 0.012, 10, 8);
  b.use([0.25, 0, 0, 0.15], 0xffffff);
  for (let i = 0; i < 22; i++) {
    const r = 0.045 * Math.sqrt(i);
    b.ball(0.05 + (i % 4) * 0.014, Math.cos(i * 2.4) * r, 0.42 + (22 - i) * 0.005, Math.sin(i * 2.4) * r, 14);
  }
  b.use([0.9, 0, 0, 0], 0xffc93f).box(0.26, 0.12, 0.17, 0.1, 0.56, 0.12, 0.035, 0.3, 0.4, 0.3);
}
/** chave de boca e estria */
function spanner(b: Mb): void {
  b.edge = 0;
  b.at(0, 0, 0, () => {
    b.use(S.chrome, 0xdfe4e8).box(0.075, 0.62, 0.03, 0, 0, 0, 0.012);
    b.use(S.steel, 0xb8bfc5).box(0.03, 0.42, 0.034, 0, 0, 0, 0.004);
    const P: P2[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI / 2 + 0.52 + (i / 20) * (Math.PI * 2 - 1.04);
      P.push([Math.cos(a) * 0.13, 0.4 + Math.sin(a) * 0.13]);
    }
    P.push([0.062, 0.38], [0.03, 0.345], [-0.03, 0.345], [-0.062, 0.38]);
    b.use(S.chrome, 0xdfe4e8).face(P, 0.045, 0, 0, 0, 0.008);
    b.lathe([[0.066, -0.026], [0.115, -0.026], [0.12, 0], [0.115, 0.026], [0.066, 0.026], [0.066, -0.026]], 'z', 0, -0.39, 0, 30);
  }, 0, 0, -0.7);
}
export function defineParts(truck: Hauler): void {
  pm ??= paintMat();
  const tm = truck.trim.mat;
  defineThumbs('ouro-peca', 2, (key) => {
    const [cat, v] = key.split(':') as [CatId, string];
    tint({ body: '#e8a01c', trim: '#17181b', livery: 'liso', finish: 'brilho' });
    const [id] = v.split('-');
    if ((cat as string) === 'lava') return one(id === 'chave' ? spanner : bucket, 0, 0);
    if (cat === 'engine') return one((b) => engine(b, Number(id)), 0);
    const set = cat === 'paint' ? PAINTS.find((p) => p.id === id)?.look : null;
    if (set || cat === 'livery' || cat === 'finish' || cat === 'flipK') {
      demo ??= kitOf(newTruck(modelOf('carcara')).look);
      tint(set ?? { body: '#e8a01c', trim: '#17181b', livery: cat === 'livery' ? (id as Livery) : 'liso', finish: cat === 'finish' ? (id as FinishKind) : 'brilho', flip: '#7a3cff', flipK: cat === 'flipK' ? (id as FlipKind) : 'nada' });
      return demo.cab;
    }
    if (cat === 'quilt' || cat === 'seatMat') {
      const g = one((b) => truckSeat(b, 0, 0, 0, { quilt: (cat === 'quilt' ? id : 'gomos') as Quilt, mat: (cat === 'seatMat' ? id : 'couro') as Layer, core: (cat === 'seatMat' ? id : 'couro') as Layer }, 1), 0);
      return paintAll(g, tm);
    }
    if (cat === 'wood') return paintAll(one((b) => b.use(tr(id as Layer), id === 'madeira' ? 0xb8693a : id === 'fibra' ? 0x2a2c30 : id === 'escovado' ? 0xc4cad0 : 0x4d4740).box(1.5, 0.42, 0.08, 0, 0, 0, 0.05), 0), tm);
    const l = { ...LOOK_GOLD, body: '#e8a01c', trim: '#17181b', ...(cat === 'rimColor' ? { rimColor: v } : null) };
    const o = light(() => itemMesh((cat === 'rimColor' ? 'rim' : cat) as keyof TruckLook, cat === 'rimColor' ? 'liga' : v, l));
    o?.traverse((q) => (q as THREE.Mesh).geometry && (q.userData.own = true));
    return o;
  });
  defineThumbs('ouro-frota', 1, (key) => {
    // 'cometa' ou 'cometa|#b3201c' (cor de um usado ou de um da frota)
    const [id, cor] = key.split('|');
    const l = { ...newTruck(modelOf(id)).look, ...(cor ? { body: cor } : null) };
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
export const toolPic = (k: 'balde' | 'chave', size: number): string => itemThumb('ouro-peca', `lava:${k}`, size);
export const truckPic = (id: string, size: number, cor = ''): string => itemThumb('ouro-frota', cor ? `${id}|${cor}` : id, size);
export function dropParts(): void {
  demo?.dispose();
  demo = null;
}
