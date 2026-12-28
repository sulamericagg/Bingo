/* ============================================================
 *  QUEBRAR — carro que AMASSA: a mesma lataria do carro da rua, com teto, capô ou traseira afundados no
 *  ponto do golpe, chapa enrugada, vidro estourado e suspensão arriada.
 * ============================================================ */
import type * as THREE from 'three';
import { carAll } from '../model/car';
import { bend, model, type Model } from './mat';

export const carM = (cor: number): Model => model('carro' + cor, (b) => carAll(b, cor));
/** golpe em (cx,cy,cz) do carro, raio r, afundando k (0..1) */
function dent(v: THREE.Vector3, cx: number, cz: number, r: number, k: number, floor: number): void {
  const d = Math.hypot(v.x - cx, (v.z - cz) * 0.85) / r;
  const f = Math.exp(-d * d * 1.6) * k;
  const y0 = v.y;
  if (v.y > floor) {
    v.y = floor + (v.y - floor) * (1 - f);
    // a chapa enruga em volta do buraco e o lado abre para fora
    const w = Math.sin(v.x * 13 + v.z * 4.2) * Math.sin(v.z * 11 - v.x * 3.1);
    const rim = Math.exp(-((d - 1) ** 2) * 3.2) * k;
    v.y += w * 0.055 * (f + rim) + 0.05 * rim;
    v.x += Math.sign(v.x) * 0.14 * f * Math.min(1, Math.max(0, (y0 - floor) / 0.5)) * (1 + 0.4 * w);
    v.z += (v.z - cz) * 0.06 * f + 0.03 * w * f;
  }
  v.y -= 0.045 * k * Math.min(1, Math.max(0, (v.y - 0.25) / 0.3));
}
/** estragos possíveis: 0 teto · 1 capô · 2 traseira · 3 achatado */
export const carCrushed = (cor: number, i: number): Model =>
  bend(carM(cor), 'am' + i, (v) => {
    if (i === 0) dent(v, 0.12, -0.35, 1.05, 0.72, 0.62);
    else if (i === 1) dent(v, -0.15, 1.25, 0.85, 0.75, 0.34), dent(v, 0.3, 0.2, 0.7, 0.25, 0.7);
    else if (i === 2) dent(v, 0.1, -1.45, 0.85, 0.72, 0.36), dent(v, -0.2, -0.5, 0.7, 0.3, 0.7);
    else dent(v, 0, -0.2, 2.2, 0.86, 0.42);
  });
