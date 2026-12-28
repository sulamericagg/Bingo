/* ============================================================
 *  GARIMPO BRUTO — veículo do pátio: a física comum (src/3d/vehicle/body.ts) com as regras do
 *  terreno do garimpo (aderência por material, umidade e calibragem; sulco na terra molhada).
 * ============================================================ */
import { Vehicle as Body, type DriveGround, type WheelHit } from '../../3d/vehicle/body';
import { MAT_GRIP, type Terrain } from './terrain';

export type { DriveInput, VehSpec, WheelDef } from '../../3d/vehicle/body';

const G = 9.81;

/** terreno do garimpo visto pelas rodas */
class YardGround implements DriveGround {
  constructor(private T: Terrain) {}
  heightAt(x: number, z: number): number {
    return this.T.heightAt(x, z);
  }
  normalAt(x: number, z: number, out: Parameters<Terrain['normalAt']>[2]): ReturnType<Terrain['normalAt']> {
    return this.T.normalAt(x, z, out);
  }
  touch(v: Body, _i: number, x: number, z: number, o: WheelHit): void {
    const T = this.T;
    const k = T.idx(x, z);
    const w = T.wetK(k);
    let mu = MAT_GRIP[T.mat[k]] * v.spec.grip * (1 - 0.6 * w);
    const p = v.input.pressure;
    if (w > 0.35) mu *= p === 0 ? 1.28 : p === 2 ? 0.86 : 1;
    else mu *= p === 0 ? 0.96 : p === 2 ? 1.03 : 1;
    if (v.spec.tracked) mu *= 1.25;
    o.mu = mu;
    o.wet = w;
    o.sink = 0;
  }
  rolled(v: Body, i: number, x: number, z: number, vl: number, sx: number, sz: number, dt: number): void {
    const s = v.spec;
    const wW = v.wetW[i];
    // sulco: peso + patinada, na terra molhada
    if (wW > 0.12) {
      const p = v.input.pressure;
      const load = v.Fn[i] / ((v.mass * G) / s.wheels.length);
      const d = (0.02 + Math.abs(vl) * 0.03 + v.slip[i] * 0.25) * wW * wW * load * (p === 0 ? 0.45 : p === 2 ? 1.35 : 1) * (s.tracked ? 0.35 : 1) * dt;
      if (d > 0.0004) this.T.rutAt(x, z, d, sx, sz);
    } else if (Math.abs(vl) > 0.5 && (s.tracked || v.Fn[i] > 30000)) this.T.rutAt(x, z, 0.0006 * dt * 60, sx, sz);
  }
}
const YARD = new WeakMap<Terrain, YardGround>();
export function yardGround(T: Terrain): YardGround {
  let g = YARD.get(T);
  if (!g) YARD.set(T, (g = new YardGround(T)));
  return g;
}

export class Vehicle extends Body {
  place(x: number, z: number, yaw: number, T: Terrain | DriveGround): void {
    super.place(x, z, yaw, 'rutAt' in T ? yardGround(T) : T);
  }
  step(dt: number, T: Terrain | DriveGround, controlled: boolean): void {
    super.step(dt, 'rutAt' in T ? yardGround(T) : T, controlled);
  }
}
