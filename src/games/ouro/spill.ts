/* ============================================================
 *  OURO TRUCK — CARGA NO CHÃO: areia, brita e grão que caem da carreta numa batida. Mancha, montinhos e grãos soltos;
 *  três chamadas de desenho e só depois da primeira batida. O mais antigo some quando a fila enche.
 *  Líquido (`wet`) só mancha e pinga.
 *    s.drop(raizDaCarreta, x, z, cor, chao, wet);  s.step(dt);  s.shift(dx, dz);
 * ============================================================ */
import * as THREE from 'three';

const STAIN = 10;
const PILE = 26;
const BIT = 60;
const rnd = (i: number) => { const v = Math.sin(i * 91.7 + 47.3) * 43758.5453; return v - Math.floor(v); };
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _t = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/** mancha de borda macia e irregular */
function stain(): THREE.BufferGeometry {
  const N = 22;
  const P: number[] = [0, 0, 0];
  const C: number[] = [1, 1, 1, 0.85];
  const I: number[] = [];
  for (const [r, a] of [[0.62, 0.7], [1, 0]])
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2;
      const k = r * (0.78 + 0.22 * Math.sin(t * 3 + 1) * Math.cos(t * 2) + 0.16 * rnd(i));
      P.push(Math.cos(t) * k, 0, Math.sin(t) * k);
      C.push(1, 1, 1, a);
    }
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    I.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + N + i, 1 + j, 1 + N + j, 1 + N + i);
  }
  return shape(P, I, C);
}
/** montinho baixo, com a encosta torta */
function pile(): THREE.BufferGeometry {
  const N = 9;
  const P: number[] = [0.05, 0.36, -0.03];
  const I: number[] = [];
  for (const [r, y] of [[0.5, 0.22], [1, -0.02]])
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2;
      const k = r * (0.82 + 0.34 * rnd(i + r * 10));
      P.push(Math.cos(t) * k, y * (0.85 + 0.3 * rnd(i + 40)), Math.sin(t) * k);
    }
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    I.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + N + i, 1 + j, 1 + N + j, 1 + N + i);
  }
  return shape(P, I);
}
function shape(P: number[], I: number[], C?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
export class Spill {
  private g: THREE.InstancedMesh[] = [];
  /** grãos no ar: posição, velocidade, chão */
  private fly = new Float32Array(BIT * 7);
  private air = 0;
  private at = [0, 0, 0];
  private n = 0;
  /** líquido: a gota some quando chega no chão */
  private wet = false;
  constructor(private parent: THREE.Object3D) {}
  private make(): void {
    const lam = () => new THREE.MeshLambertMaterial({ color: 0xffffff });
    const flat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.g = [new THREE.InstancedMesh(stain(), flat, STAIN), new THREE.InstancedMesh(pile(), lam(), PILE), new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.05), lam(), BIT)];
    _m.makeScale(0, 0, 0);
    for (const q of this.g) {
      for (let i = 0; i < q.count; i++) q.setMatrixAt(i, _m);
      q.frustumCulled = false;
      q.receiveShadow = true;
      this.parent.add(q);
    }
    this.g[0].renderOrder = 1;
  }
  /** cai no lado x, na altura z da carreta; `ground` = altura do chão no mundo */
  drop(root: THREE.Object3D, x: number, z: number, color: number, ground: (x: number, z: number) => number, wet = false): void {
    if (!this.g.length) this.make();
    const [flat, heap, bit] = this.g;
    for (const [q, k] of [[flat, 0.86], [heap, 1], [bit, 1.05]] as const) (q.material as THREE.MeshLambertMaterial).color.set(color).multiplyScalar(k);
    this.wet = wet;
    const seed = this.n++ * 13;
    const side = Math.sign(x) || 1;
    const put = (q: THREE.InstancedMesh, k: number, dx: number, dz: number, sx: number, sy: number, lift: number) => {
      _p.set(x + side * dx, 0, z + dz).applyMatrix4(root.matrixWorld);
      _p.y = ground(_p.x, _p.z) + lift;
      root.getWorldQuaternion(_q).multiply(_t.setFromAxisAngle(UP, rnd(seed + k) * 6.28));
      _s.set(sx, sy, sx * (0.8 + 0.5 * rnd(seed + k + 3)));
      const i = this.at[k] % q.count;
      this.at[k]++;
      q.setMatrixAt(i, _m.compose(_p, _q, _s));
      q.instanceMatrix.needsUpdate = true;
    };
    put(flat, 0, wet ? -0.1 + rnd(seed + 9) * 0.5 : 0.35, 0, (wet ? 0.7 : 1.1) + rnd(seed) * 0.5, 1, 0.025);
    for (let i = 0; i < (wet ? 0 : 3); i++) put(heap, 1, rnd(seed + i) * 0.7 - 0.05, (rnd(seed + i + 7) - 0.5) * 1.5, 0.2 + rnd(seed + i + 2) * 0.26, 0.3 + rnd(seed + i + 5) * 0.35, 0);
    for (let i = 0; i < 12; i++) {
      const k = this.at[2] % BIT;
      this.at[2]++;
      _p.set(x + side * (wet ? -0.25 : 0.1), wet ? 1.5 : 2.7, z + (rnd(seed + i) - 0.5) * (wet ? 0.3 : 1.4)).applyMatrix4(root.matrixWorld);
      _s.set(side * (0.6 + rnd(seed + i + 1) * 1.8), 0, 0).applyQuaternion(root.getWorldQuaternion(_q));
      this.fly.set([_p.x, _p.y, _p.z, _s.x, 0.4 + rnd(seed + i + 4), _s.z, ground(_p.x + _s.x * 0.8, _p.z + _s.z * 0.8) + 0.03], k * 7);
    }
    this.air = 1.4;
  }
  step(dt: number): void {
    if (this.air <= 0) return;
    this.air -= dt;
    const f = this.fly;
    const q = this.g[2];
    for (let i = 0; i < BIT; i++) {
      const o = i * 7;
      if (!f[o + 1] && !f[o]) continue;
      if (f[o + 1] > f[o + 6]) {
        f[o + 4] -= 9.8 * dt;
        for (let k = 0; k < 3; k++) f[o + k] += f[o + 3 + k] * dt;
        f[o + 1] = Math.max(f[o + 6], f[o + 1]);
      }
      const s = this.wet ? (f[o + 1] > f[o + 6] + 0.02 ? 0.35 + rnd(i) * 0.4 : 0) : 0.7 + rnd(i) * 1.1;
      q.setMatrixAt(i, _m.compose(_p.set(f[o], f[o + 1], f[o + 2]), _q.setFromAxisAngle(UP, i), _s.set(s, s, s)));
    }
    q.instanceMatrix.needsUpdate = true;
  }
  shift(dx: number, dz: number): void {
    for (let i = 0; i < BIT; i++) (this.fly[i * 7] -= dx), (this.fly[i * 7 + 2] -= dz);
    for (const q of this.g) {
      const a = q.instanceMatrix.array as Float32Array;
      for (let i = 12; i < a.length; i += 16) (a[i] -= dx), (a[i + 2] -= dz);
      q.instanceMatrix.needsUpdate = true;
    }
  }
  dispose(): void {
    for (const q of this.g) {
      q.removeFromParent();
      q.geometry.dispose();
      (q.material as THREE.Material).dispose();
      q.dispose();
    }
    this.g = [];
    this.at = [0, 0, 0];
    this.air = 0;
    this.fly.fill(0);
  }
}
