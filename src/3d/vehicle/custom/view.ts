/* CÂMERA DA OFICINA — para cada campo da aparência, o ponto e o ângulo de onde se vê a peça. Só números: quem move é a tela.
 * Câmera = p + dist · (sen yaw · cos pitch, sen pitch, cos yaw · cos pitch), com +z = frente e +x = motorista. */
import type * as THREE from 'three';
import { type Kit, type Sus, susPoint } from '../kit';
import type { P3 } from '../../model/mb';
import type { Slot } from '../kit/spec';
import type { TruckLook } from './look';

export interface View {
  p: P3;
  yaw: number;
  pitch: number;
  dist: number;
}
type K = keyof TruckLook;
/** peça de fora: encaixe, yaw, pitch, distância */
const OUT: Partial<Record<K, [Slot, number, number, number]>> = {
  grille: ['grade', 0.25, 0.06, 3.2], tyre: ['pneu', 1.15, 0.02, 2.3], rim: ['roda', 1.35, 0.02, 2.0], rimColor: ['roda', 1.35, 0.02, 2.0], rimFinish: ['roda', 1.35, 0.02, 2.0], nut: ['porca', 1.2, 0.05, 1.25],
  antena: ['antena', 0.7, 0.1, 3.4], buzina: ['buzina', 0.5, 0.3, 2.6], milha: ['milha', 0.3, 0.02, 2.8], parachoque: ['parachoque', 0.45, 0.05, 3.4], guard: ['guarda', 0.5, 0.06, 3.4],
  defletor: ['defletor', 0.8, 0.22, 4.4], escape: ['escape', 1.7, 0.1, 4.2], tanque: ['tanque', 1.45, 0.05, 3.2], saia: ['saia', 1.4, 0.05, 4.2], retrovisor: ['retrovisor', 0.75, 0.06, 2.4],
  clima: ['clima', 0.7, 0.35, 3.0], pala: ['pala', 0.4, 0.05, 3.2], luzteto: ['luzteto', 0.35, 0.2, 3.0], paralama: ['paralama', 2.1, 0.18, 4.0], head: ['milha', 0.3, 0.06, 3.4],
};
/** peça de dentro, no referencial do interior do Avançado (vai junto com o banco nos outros) */
const IN: Partial<Record<K, [P3, number, number, number]>> = {
  gps: [[0.03, 2.32, 5.22], Math.PI - 0.35, 0.3, 0.72], fob: [[0.0, 2.1, 5.2], Math.PI - 0.3, 0.3, 0.5], mug: [[-0.37, 2.24, 5.45], Math.PI + 0.45, 0.5, 0.6], trinket: [[-0.5, 2.24, 5.45], Math.PI - 0.8, 0.4, 0.65],
  glasses: [[-0.66, 2.2, 5.42], Math.PI - 0.8, 0.45, 0.55], dice: [[-0.5, 3.03, 5.47], Math.PI - 0.4, 0.05, 0.6], px: [[0.03, 3.2, 5.1], Math.PI - 0.3, -0.12, 0.72], strip: [[0, 2.1, 5.25], Math.PI - 0.2, 0.3, 1.25],
};
const WHEEL: [P3, number, number, number] = [[0.56, 2.27, 5.05], Math.PI - 0.12, 0.45, 0.8];
const SEAT: [P3, number, number, number] = [[0.56, 2.0, 4.45], 0.85, 0.3, 1.5];
const DASH: [P3, number, number, number] = [[0.1, 2.2, 5.3], Math.PI - 0.15, 0.35, 1.15];
for (const k of ['steer', 'steerColor', 'steerFin', 'spoke', 'spokeFin'] as K[]) IN[k] = WHEEL;
for (const k of ['quilt', 'seatMat', 'seat', 'core', 'piping', 'stitch', 'seatFin', 'coreFin', 'stitchFin'] as K[]) IN[k] = SEAT;
for (const k of ['dash', 'dash2', 'dashFin', 'dash2Fin', 'wood', 'woodColor', 'woodFin', 'nums', 'needle', 'led', 'inFlip', 'inFlipK'] as K[]) IN[k] = DASH;
IN.door = IN.doorFin = [[1.1, 2.05, 4.95], -1.9, 0.25, 1.1];
IN.roof = IN.roofFin = [[0.2, 3.7, 4.4], 2.6, -0.5, 1.2];
IN.floor = IN.mat = [[0.6, 1.4, 4.95], Math.PI - 0.4, 0.95, 1.1];
IN.curtain = [[1.0, 2.8, 4.25], -1.9, 0.05, 1.3];

/** peça de dentro? (a tela esconde o motorista e mostra a cabine) */
export const isInside = (k: K): boolean => !!IN[k];
export function viewOf(k: K, kit: Kit, h: Sus, seat: THREE.Object3D): View {
  const i = IN[k];
  if (i) {
    const s = seat.position;
    return { p: susPoint(kit.def, h, [i[0][0] + s.x, i[0][1] + s.y, i[0][2] + s.z]), yaw: i[1], pitch: i[2], dist: i[3] };
  }
  const o = OUT[k];
  if (o) {
    const v = kit.where(o[0]);
    const wheel = o[0] === 'roda' || o[0] === 'pneu' || o[0] === 'porca';
    return { p: wheel ? [v.x + 0.15, v.y, v.z] : susPoint(kit.def, h, [v.x, v.y, v.z]), yaw: o[1], pitch: o[2], dist: o[3] };
  }
  if (k === 'plate') {
    const q = kit.plates.find((r) => r.out[2] > 0) ?? kit.plates[0];
    if (q) return { p: susPoint(kit.def, h, q.p), yaw: q.out[2] > 0 ? 0.2 : Math.PI - 0.2, pitch: 0.05, dist: 1.3 };
  }
  if (k === 'sign') {
    const e = kit.def.eye;
    return { p: susPoint(kit.def, h, [0, e[1] - 0.2, e[2] + 1]), yaw: 0.2, pitch: 0.04, dist: 3 };
  }
  if (k === 'bed') return { p: [0, 1.9, -0.4], yaw: 0.95, pitch: 0.18, dist: 10.5 };
  if (k === 'susR') return { p: [1, 0.9, 0], yaw: 1.75, pitch: 0.06, dist: 5.5 };
  // pintura, suspensão, carroceria: o caminhão inteiro
  return { p: [0, 1.75, kit.def.front / 2 + 0.3], yaw: k === 'susF' ? 1.45 : 0.72, pitch: 0.1, dist: 12 };
}
