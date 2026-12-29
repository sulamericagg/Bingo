/* OURO TRUCK — LAVADORA: a pistola nas mãos, o jato até a lataria, o respingo e a névoa. */
import * as THREE from 'three';
import { Arms, gripTo } from '../../../3d/model/hands';
import { S } from '../../../3d/model/mats';
import { part, type Mb } from '../../../3d/model/mb';

/** bico da pistola, no referencial dela (aponta para −z) */
const TIP = new THREE.Vector3(0, 0.05, -0.62);
export function lance(b: Mb): void {
  b.edge = 0;
  // corpo, gatilho e punho
  b.use(S.plastic, 0xe8a01c).box(0.05, 0.075, 0.2, 0, 0.045, -0.02, 0.018).box(0.044, 0.05, 0.09, 0, 0.09, 0.03, 0.016);
  b.use(S.plastic, 0x17181b).box(0.036, 0.15, 0.05, 0, -0.055, 0.05, 0.014, 0.22).box(0.052, 0.018, 0.13, 0, 0.082, -0.03, 0.008);
  b.use(S.paint, 0xc2261c).box(0.014, 0.075, 0.016, 0, -0.03, -0.002, 0.005, -0.25);
  b.use(S.steel, 0x9aa3ac).cyl(0.012, 0.06, 'z', 0, 0.05, -0.14, 18);
  // cano, pegador da frente e bico
  b.use(S.chrome, 0xd5dade).cyl(0.0105, 0.42, 'z', 0, 0.05, -0.36, 20);
  b.use(S.rubber, 0x1b1d20).cyl(0.02, 0.14, 'z', 0, 0.05, -0.27, 20, 0.006);
  for (let i = 0; i < 6; i++) b.cyl(0.0225, 0.008, 'z', 0, 0.05, -0.22 - i * 0.02, 20, 0.002);
  b.use(S.worn, 0xc9962e).cyl(0.016, 0.03, 'z', 0, 0.05, -0.56, 18, 0.004, 0.013).cyl(0.011, 0.03, 'z', 0, 0.05, -0.59, 18, 0.003);
  // mangueira
  b.use(S.rubber, 0x202327).tube([[0, -0.125, 0.066], [0, -0.2, 0.09], [0.03, -0.32, 0.18], [0.12, -0.46, 0.4], [0.3, -0.6, 0.8]], 0.0125, 12, 8);
  b.use(S.steel, 0xb9a15a).cyl(0.017, 0.035, 'y', 0, -0.135, 0.068, 16, 0.004);
}
const JET_V = /* glsl */ `
uniform float uL; varying vec2 vQ; varying float vE;
void main() { vec3 p = position; float r = mix(0.007, 0.05, p.y * p.y) * (1.0 + 0.5 * uv.x * 0.0); p.xz *= r; p.y *= uL; vQ = vec2(uv.x, p.y); vec4 m = modelViewMatrix * vec4(p, 1.0); vec3 n = normalize(normalMatrix * vec3(position.x, 0.0, position.z)); vE = abs(dot(n, normalize(-m.xyz))); gl_Position = projectionMatrix * m; }`;
const JET_F = /* glsl */ `
uniform float uT; uniform float uL; varying vec2 vQ; varying float vE;
float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float k = vQ.y / uL; float s = n(vec2(vQ.x * 14.0, vQ.y * 2.4 - uT * 21.0)) * 0.6 + n(vec2(vQ.x * 31.0, vQ.y * 7.0 - uT * 34.0)) * 0.4;
  float a = mix(0.85, 0.3, k) * smoothstep(0.0, 0.6, vE) * (0.35 + 0.95 * s);
  gl_FragColor = vec4(mix(vec3(0.78, 0.88, 0.95), vec3(1.0), s), a);
  #include <colorspace_fragment>
}`;
const DROP_V = /* glsl */ `
attribute vec2 aS; uniform float uK; varying float vA;
void main() { vA = aS.y; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, aS.x * uK / -m.z); gl_Position = projectionMatrix * m; }`;
const DROP_F = /* glsl */ `
varying float vA;
void main() { vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vec3(0.86, 0.93, 0.98), vA * pow(1.0 - d, 1.3)); }`;

const N = 300;
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _u = new THREE.Vector3(0, 1, 0);
export class Jet {
  readonly group = new THREE.Group();
  private gun = new THREE.Group();
  private arms = new Arms(0xe8a01c, [[-0.3, -0.42, 0.5], [0.24, -0.4, 0.55]], 0.34, 0.32, 1.02, 0.02);
  private grips: THREE.Object3D[] = [];
  private jet: THREE.Mesh;
  private pts: THREE.Points;
  private P = new Float32Array(N * 3);
  private A = new Float32Array(N * 2);
  /** velocidade, vida, duração, névoa */
  private V = Array.from({ length: N }, () => ({ v: new THREE.Vector3(), t: 0, k: 1, fog: false }));
  private next = 0;
  private time = 0;
  private kick = 0;
  private aim = new THREE.Vector3(0, 1.6, 3);

  constructor(scene: THREE.Object3D) {
    this.gun.add(part(lance, 30, 0.003));
    const hold = (s: 1 | -1, p: [number, number, number], thumb: [number, number, number], wrist: [number, number, number]) => {
      const o = new THREE.Object3D();
      gripTo(o, s, p, thumb, wrist);
      this.gun.add(o);
      this.grips.push(o);
    };
    hold(1, [0, 0.05, -0.27], [0, 0, -1], [-0.55, -0.75, 0.35]);
    hold(-1, [0, -0.05, 0.05], [0, 1, -0.22], [0.18, -0.2, 1]);
    this.gun.add(this.arms.group);
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 8, true);
    g.translate(0, 0.5, 0);
    this.jet = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uL: { value: 1 } }, vertexShader: JET_V, fragmentShader: JET_F, transparent: true, depthWrite: false }));
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aS', new THREE.BufferAttribute(this.A, 2).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { uK: { value: 500 } }, vertexShader: DROP_V, fragmentShader: DROP_F, transparent: true, depthWrite: false }));
    this.jet.frustumCulled = this.pts.frustumCulled = false;
    this.jet.visible = false;
    this.group.add(this.gun, this.jet, this.pts);
    this.group.traverse((o) => ((o as THREE.Mesh).castShadow = false));
    scene.add(this.group);
  }
  private drop(p: THREE.Vector3, v: THREE.Vector3, size: number, life: number, fog = false): void {
    const i = (this.next = (this.next + 1) % N);
    p.toArray(this.P, i * 3);
    this.A[i * 2] = size;
    const q = this.V[i];
    q.v.copy(v);
    q.t = q.k = life;
    q.fog = fog;
  }
  /** respingo num ponto da lataria */
  splash(p: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, many: number): void {
    for (let i = 0; i < many; i++) {
      _v.copy(dir).reflect(n).multiplyScalar(0.8 + Math.random()).addScaledVector(n, 0.5);
      _v.x += (Math.random() - 0.5) * 3.2;
      _v.y += (Math.random() - 0.3) * 2.4;
      _v.z += (Math.random() - 0.5) * 3.2;
      this.drop(p, _v, 0.012 + Math.random() * 0.02, 0.35 + Math.random() * 0.4);
    }
    if (Math.random() < many * 0.12) this.drop(p, _v.copy(n).multiplyScalar(0.55).add(_d.set((Math.random() - 0.5) * 0.5, 0.15, (Math.random() - 0.5) * 0.5)), 0.32 + Math.random() * 0.3, 0.9, true);
  }
  /** um quadro. `to` = onde a água bate (nulo = gatilho solto); W/H em pontos da tela */
  step(cam: THREE.PerspectiveCamera, to: THREE.Vector3 | null, dt: number, H: number, wide: boolean): void {
    this.time += dt;
    // a pistola entra pelo canto de baixo e segue o ponto com um pouco de peso
    if (to) this.aim.lerp(to, 1 - Math.exp(-dt * 16));
    this.kick += ((to ? 1 : 0) - this.kick) * Math.min(1, dt * 12);
    _v.set(wide ? 0.34 : 0.3, wide ? -0.86 : -0.8, 0.5).unproject(cam).sub(cam.position).normalize();
    const near = wide ? 1.35 : 1.7;
    this.gun.position.copy(cam.position).addScaledVector(_v, near);
    this.gun.position.y += Math.sin(this.time * 1.7) * 0.004 + (to ? Math.sin(this.time * 61) * 0.0016 : 0);
    this.gun.up.set(0, 1, 0);
    // lookAt de objeto comum vira +z para o alvo; a pistola aponta para −z
    _d.copy(this.gun.position).multiplyScalar(2).sub(this.aim);
    this.gun.lookAt(_d);
    this.gun.translateZ(this.kick * 0.03);
    this.gun.updateMatrixWorld(true);
    this.arms.follow(0, this.grips[0]);
    this.arms.follow(1, this.grips[1]);
    this.arms.solve();
    const u = (this.jet.material as THREE.ShaderMaterial).uniforms;
    u.uT.value = this.time % 100;
    this.jet.visible = !!to;
    if (to) {
      const tip = this.gun.localToWorld(_v.copy(TIP));
      _d.subVectors(this.aim, tip);
      const L = Math.max(0.1, _d.length());
      u.uL.value = L;
      this.jet.position.copy(tip);
      this.jet.quaternion.setFromUnitVectors(_u, _d.multiplyScalar(1 / L));
    }
    (this.pts.material as THREE.ShaderMaterial).uniforms.uK.value = (H * cam.projectionMatrix.elements[5]) / 2;
    for (let i = 0; i < N; i++) {
      const q = this.V[i];
      if (q.t <= 0) {
        this.A[i * 2 + 1] = 0;
        continue;
      }
      q.t -= dt;
      q.v.y -= (q.fog ? -0.12 : 8.5) * dt;
      if (q.fog) {
        q.v.multiplyScalar(1 - dt * 1.4);
        this.A[i * 2] += dt * 0.55;
      }
      this.P[i * 3] += q.v.x * dt;
      this.P[i * 3 + 1] = Math.max(0.01, this.P[i * 3 + 1] + q.v.y * dt);
      this.P[i * 3 + 2] += q.v.z * dt;
      const k = Math.max(0, q.t / q.k);
      this.A[i * 2 + 1] = q.fog ? 0.16 * Math.sin(k * Math.PI) : 0.85 * Math.min(1, k * 2);
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.aS.needsUpdate = true;
  }
  dispose(): void {
    this.group.removeFromParent();
    for (const m of [this.jet, this.pts]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
