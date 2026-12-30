/* OLHO DE GATO — tacha refletiva no asfalto: de dia é um calombinho; de noite só acende quando o SEU farol bate nela.
 * Amarela no eixo, branca nas beiras; a cada 16 m na reta e 8 m na curva. Na terra não tem. Farol alto alcança mais longe. */
import * as THREE from 'three';
import { Lamps } from './lamps';
import type { Road } from './road';

const O = [0, 0, 0, 0, 0];
const _o = new THREE.Object3D();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3(1, 1, 1);
export class Tachas {
  private brilho: Lamps;
  private corpo: THREE.InstancedMesh;
  constructor(cena: THREE.Object3D, private road: Road, private tem: (s: number) => boolean) {
    this.brilho = new Lamps(cena, 220);
    this.corpo = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.022, 0.1), new THREE.MeshLambertMaterial({ color: 0xd8d2bd }), 90);
    this.corpo.frustumCulled = false;
    this.corpo.count = 0;
    cena.add(this.corpo);
  }
  /** `f` = força do farol (0 apagado), `alto` 0..1, (hx, hz) = de onde sai a luz e (dx, dz) = para onde aponta */
  passo(s: number, f: number, alto: number, hx: number, hz: number, dx: number, dz: number, cam: THREE.Vector3): void {
    const { road, brilho, corpo } = this;
    brilho.begin();
    let n = 0;
    const longe = 75 + 170 * alto;
    for (let q = Math.floor((s - 24) / 8) * 8; q < s + (f > 0.02 ? longe * 1.5 : 60); q += 8) {
      if (q < 20 || q > road.L - 60 || !this.tem(q)) continue;
      road.sample(q, O);
      if (q % 16 && Math.abs(O[4]) < 1 / 900) continue;
      const [x, y, z, h] = O;
      const c = Math.cos(h), k = Math.sin(h);
      for (const lat of [0, -4.02, 4.02]) {
        _o.position.set(x + c * lat, y + 0.024, z - k * lat);
        _o.rotation.y = h;
        if (n < 90 && Math.abs(q - s) < 60) corpo.setMatrixAt(n++, _m.compose(_o.position, _o.quaternion, _s));
        if (f < 0.02) continue;
        const vx = _o.position.x - hx, vz = _o.position.z - hz;
        const d = Math.hypot(vx, vz);
        const cone = THREE.MathUtils.smoothstep((vx * dx + vz * dz) / Math.max(d, 0.1), 0.82, 0.97);
        const g = f * cone * Math.exp(-((d / longe) ** 2)) * 1.5;
        if (g > 0.02) brilho.put(_o, 0, 0.02, 0, 0.17, lat ? 0xf4f1e6 : 0xffb21e, Math.min(1.6, g), true, cam);
      }
    }
    brilho.end();
    corpo.count = n;
    corpo.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.brilho.mesh.removeFromParent();
    this.brilho.dispose();
    this.corpo.removeFromParent();
    this.corpo.geometry.dispose();
    (this.corpo.material as THREE.Material).dispose();
    this.corpo.dispose();
  }
}
