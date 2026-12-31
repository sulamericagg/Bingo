/* OURO TRUCK — BRAÇOS NA CABINE: as mãos do motorista escolhido (pele e manga dele) no volante de verdade. */
import type * as THREE from 'three';
import { gripAt, type SteerModel } from '../../../3d/vehicle/custom/steer';
import type { CabArms } from '../../../3d/people/cab';
import type { Tier } from '../../../core/quality';
import type { Drive } from '../drive';
import { eu, gente } from './elenco';

export class Bracos {
  private no: unknown = null;
  private constructor(private d: Drive, readonly a: CabArms) {
    d.truck.cockpit.parent.add(a.root);
    a.root.visible = false;
    a.root.userData.intacta = true;
  }
  static async make(d: Drive, face: number, tier: Tier): Promise<Bracos> {
    const [G, look] = await Promise.all([gente(), eu(face)]);
    return new Bracos(d, await G.CabArms.make(look, { size: tier >= 2 ? 1024 : 512 }));
  }
  update(dt: number, inCab: boolean): void {
    const { a, d } = this;
    const on = inCab && !d.olho;
    a.root.visible = on;
    if (!on) return;
    const s = d.truck.cockpit.socket();
    if (!s) return void (a.root.visible = false);
    // trocou de volante na oficina: mede de novo
    if (s.node !== this.no) {
      this.no = s.node;
      let g: THREE.Object3D | null = s.node;
      while (g && !g.userData.modelo) g = g.parent;
      const m = g?.userData.modelo as SteerModel | undefined;
      a.fit({ ...s, spin: g?.userData.spin, grip: m && ((k) => gripAt(m, k, s.r)) });
    }
    a.update(dt, s.angle);
  }
  dispose(): void {
    this.a.root.removeFromParent();
    this.a.dispose();
  }
}
