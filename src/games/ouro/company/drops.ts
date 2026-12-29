/* OURO TRUCK — gotas e névoa: pontos redondos com peso, para o jato, o galão e o que mais molhar. */
import * as THREE from 'three';

const VS = /* glsl */ `
attribute vec2 aS; uniform float uK; varying float vA;
void main() { vA = aS.y; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, aS.x * uK / -m.z); gl_Position = projectionMatrix * m; }`;
const FS = /* glsl */ `
uniform vec3 uC; varying float vA;
void main() { vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(uC, vA * pow(1.0 - d, 1.3)); }`;
export class Drops {
  readonly mesh: THREE.Points;
  private P: Float32Array;
  private A: Float32Array;
  private V: { v: THREE.Vector3; t: number; k: number; fog: boolean }[];
  private next = 0;
  constructor(
    private n: number,
    color: THREE.ColorRepresentation,
  ) {
    this.P = new Float32Array(n * 3);
    this.A = new Float32Array(n * 2);
    this.V = Array.from({ length: n }, () => ({ v: new THREE.Vector3(), t: 0, k: 1, fog: false }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.A, 2).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uK: { value: 500 }, uC: { value: new THREE.Color(color) } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }
  add(p: THREE.Vector3, v: THREE.Vector3, size: number, life: number, fog = false): void {
    const i = (this.next = (this.next + 1) % this.n);
    p.toArray(this.P, i * 3);
    this.A[i * 2] = size;
    const q = this.V[i];
    q.v.copy(v);
    q.t = q.k = life;
    q.fog = fog;
  }
  /** `H` = altura da tela em pontos; `floor` = altura do chão */
  step(cam: THREE.PerspectiveCamera, dt: number, H: number, floor = 0.01): void {
    const { P, A } = this;
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uK.value = (H * cam.projectionMatrix.elements[5]) / 2;
    for (let i = 0; i < this.n; i++) {
      const q = this.V[i];
      if (q.t <= 0) {
        A[i * 2 + 1] = 0;
        continue;
      }
      q.t -= dt;
      q.v.y -= (q.fog ? -0.12 : 8.5) * dt;
      if (q.fog) {
        q.v.multiplyScalar(1 - dt * 1.4);
        A[i * 2] += dt * 0.55;
      }
      P[i * 3] += q.v.x * dt;
      P[i * 3 + 1] = Math.max(floor, P[i * 3 + 1] + q.v.y * dt);
      P[i * 3 + 2] += q.v.z * dt;
      const k = Math.max(0, q.t / q.k);
      A[i * 2 + 1] = q.fog ? 0.16 * Math.sin(k * Math.PI) : 0.85 * Math.min(1, k * 2);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aS.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
