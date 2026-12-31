/* veículo parado ou andando fora do asfalto: mede o chão nas quatro rodas e inclina junto, em vez de ficar reto e entrar na terra */
import type * as THREE from 'three';
import type { Road } from './road';

const O = [0, 0, 0, 0, 0];
/** `ry` = rumo em relação à pista; hw, hl = meia bitola e meia distância entre eixos */
export function pousa(road: Road, o: THREE.Object3D, s: number, lat: number, ry: number, hw = 0.72, hl = 1.25): void {
  const c = Math.cos(ry), n = Math.sin(ry);
  const y = (x: number, z: number): number => {
    const q = s + z * c - x * n;
    road.sample(q, O);
    return road.ground(q, lat + z * n + x * c, O[1]);
  };
  const [a, b, d, e] = [y(hw, hl), y(-hw, hl), y(hw, -hl), y(-hw, -hl)];
  road.sample(s, O);
  o.position.set(O[0] + Math.cos(O[3]) * lat, (a + b + d + e) / 4, O[2] - Math.sin(O[3]) * lat);
  o.rotation.set(-Math.atan((a + b - d - e) / (4 * hl)), O[3] + ry, Math.atan((a + d - b - e) / (4 * hw)), 'YXZ');
}
