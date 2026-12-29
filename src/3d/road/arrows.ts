/* ============================================================
 *  SETAS NO CHÃO — fileira de setas verdes que correm até onde o caminhão tem de ir. Assentadas no piso, brilham
 *  à noite e somem perto do caminhão. Pontos em (s, lat) da estrada.
 *    const a = new Arrows(grupo, estrada); a.line([[s, lat], …]);  a.step(dt, s, lat);  a.line(null);
 * ============================================================ */
import * as THREE from 'three';
import type { Road } from './road';

const GAP = 3;
const MAX = 48;
const O = [0, 0, 0, 0, 0];
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _k = new THREE.Vector3();
const _c = new THREE.Color();
/** seta própria: ponta larga de cantos cortados e um risco solto atrás */
function shape(): THREE.BufferGeometry {
  const a = new THREE.Shape();
  a.moveTo(0, 0.62);
  a.lineTo(0.62, -0.02);
  a.lineTo(0.62, -0.36);
  a.lineTo(0, 0.24);
  a.lineTo(-0.62, -0.36);
  a.lineTo(-0.62, -0.02);
  const b = new THREE.Shape();
  b.moveTo(-0.2, -0.3);
  b.lineTo(0, -0.1);
  b.lineTo(0.2, -0.3);
  b.lineTo(0, -0.5);
  return new THREE.ShapeGeometry([a, b]).rotateX(-Math.PI / 2).rotateY(Math.PI);
}
export class Arrows {
  private mesh: THREE.InstancedMesh;
  private at: [number, number, number][] = [];
  private key = '';
  private t = 0;
  private wide: number[] = [];
  constructor(
    group: THREE.Object3D,
    private road: Road,
  ) {
    const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.InstancedMesh(shape(), m, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, _c.set(0));
    group.add(this.mesh);
  }
  get on(): boolean {
    return this.at.length > 0;
  }
  /** caminho novo (curva macia entre os pontos); null apaga */
  line(p: [number, number][] | null): void {
    const key = p ? p.map((q) => q.map((v) => v.toFixed(1)).join()).join(';') : '';
    if (key === this.key) return;
    this.key = key;
    this.at.length = 0;
    this.mesh.count = 0;
    this.wide.length = 0;
    if (!p) return;
    const smooth = (k: number) => k * k * (3 - 2 * k);
    let left = GAP * 0.5;
    for (let i = 1; i < p.length; i++) {
      const [s0, l0] = p[i - 1];
      const [s1, l1] = p[i];
      const n = Math.max(1, Math.ceil(Math.hypot(s1 - s0, l1 - l0) / 0.2));
      let ps = s0;
      let pl = l0;
      for (let k = 1; k <= n; k++) {
        const s = s0 + ((s1 - s0) * k) / n;
        const l = l0 + (l1 - l0) * smooth(k / n);
        left -= Math.hypot(s - ps, l - pl);
        if (left <= 0 && this.at.length < MAX) {
          left += GAP;
          this.at.push([s, l, Math.atan2(l - pl, s - ps)]);
        }
        ps = s;
        pl = l;
      }
    }
    const { road, mesh } = this;
    this.at.forEach(([s, l, a], i) => {
      road.sample(s, O);
      const y = road.ground(s, l, O[1]);
      const h = 0.6;
      road.sample(s + h, O);
      const pitch = Math.atan2(road.ground(s + h, l, O[1]) - y, h) * Math.cos(a);
      road.sample(s, O);
      _q.setFromEuler(_e.set(-pitch, O[3] + a, 0, 'YXZ'));
      mesh.setMatrixAt(i, _m.compose(_p.set(O[0] + Math.cos(O[3]) * l, y + 0.05, O[2] - Math.sin(O[3]) * l), _q, _k.set(1.7, 1, 1.9)));
    });
    mesh.count = this.at.length;
    mesh.instanceMatrix.needsUpdate = true;
  }
  step(dt: number, s: number, lat: number): void {
    if (!this.at.length) return;
    this.t += dt;
    this.at.forEach(([a, l], i) => {
      const run = 0.5 + 0.5 * Math.cos(((i / 6 - this.t * 1.1) % 1) * Math.PI * 2);
      const near = Math.min(1, Math.max(0, (Math.hypot(a - s, l - lat) - 1.5) / 3));
      // perto do caminhão encolhe até sumir
      const e = this.mesh.instanceMatrix.array as Float32Array;
      const w = this.wide[i] ?? 1;
      const q = Math.max(0.001, near) / w;
      if (Math.abs(q - 1) > 0.01) {
        for (const o of [0, 1, 2, 8, 9, 10]) e[i * 16 + o] *= q;
        this.wide[i] = Math.max(0.001, near);
        this.mesh.instanceMatrix.needsUpdate = true;
      }
      this.mesh.setColorAt(i, _c.setRGB(0.05, 0.95, 0.3).multiplyScalar(0.62 + 0.38 * run));
    });
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
