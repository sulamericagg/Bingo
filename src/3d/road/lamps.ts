/* Luzes pequenas de veículo (freio, pisca, farol, semáforo) num desenho só: um brilho redondo por lâmpada acesa,
 * virado para onde a lâmpada aponta e um pouco maior ao longe para continuar visível. */
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const BACK = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
let tex: THREE.DataTexture | null = null;
function spot(): THREE.DataTexture {
  if (tex) return tex;
  const n = 48;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2;
      const v = Math.max(0, 1 - r) ** 2.4 * 0.75 + (r < 0.24 ? 1 : Math.max(0, 1 - (r - 0.24) * 9));
      const i = (y * n + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = Math.min(255, v * 255);
      d[i + 3] = 255;
    }
  tex = new THREE.DataTexture(d, n, n);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
/** densidade da névoa: a luz some mais devagar que o carro e fica com um halo maior */
export const lampU = { nevoa: 0 };
export class Lamps {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(
    scene: THREE.Object3D,
    private max = 160,
  ) {
    const mat = new THREE.MeshBasicMaterial({ map: spot(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  begin(): void {
    this.n = 0;
  }
  /** lâmpada no referencial de `o`, virada para trás ou para a frente do veículo */
  put(o: THREE.Object3D, x: number, y: number, z: number, size: number, color: number, k: number, back: boolean, cam: THREE.Vector3): void {
    if (this.n >= this.max || k <= 0.01) return;
    _p.set(x, y, z).applyQuaternion(o.quaternion).add(o.position);
    const d = _p.distanceTo(cam);
    const g = size * (1 + Math.min(3, d / 70)) * (1 + lampU.nevoa * 30);
    if (lampU.nevoa > 0.004) k *= Math.exp(-d * (lampU.nevoa - 0.004) * 0.75);
    _q.copy(o.quaternion);
    if (back) _q.multiply(BACK);
    this.mesh.setMatrixAt(this.n, _m.compose(_p, _q, _s.setScalar(g)));
    this.mesh.setColorAt(this.n++, _c.set(color).multiplyScalar(k));
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
