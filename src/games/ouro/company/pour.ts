/* ============================================================
 *  OURO TRUCK — COMPLETAR NO GALÃO: o bico segue o dedo; parou, o galão inclina e derrama. Em cima do bocal o nível
 *  sobe; fora dele suja o motor e gasta do mesmo jeito. Encheu, avisa e guarda.
 *    const p = new Pour(cena, 'agua', bocal, camera);  p.aim(x, y) / p.aim(null);  p.step(dt, H) → litros que saíram (0..1 do tanque)
 * ============================================================ */
import * as THREE from 'three';
import { Arms, gripTo } from '../../../3d/model/hands';
import { S } from '../../../3d/model/mats';
import { part, type Mb } from '../../../3d/model/mb';
import { sfx } from '../../../3d/common/sfx';
import type { Neck } from './bay';
import { Drops } from './drops';

const INK: Record<Neck, { can: number; liquid: number; drop: string }> = {
  agua: { can: 0x2563b8, liquid: 0x4fb4f2, drop: '#9fdcff' },
  oleo: { can: 0x24272a, liquid: 0xc98a1a, drop: '#d9a03a' },
};
/** ponta do bico, com a origem na alça; o bico sai para a esquerda */
const TIP = new THREE.Vector3(-0.31, 0.045, 0);
function can(b: Mb, n: Neck): void {
  b.edge = 0;
  const c = INK[n].can;
  b.use([0.5, 0, 0, 0], c).box(0.27, 0.27, 0.13, 0.02, -0.21, 0, 0.035);
  // ombro, com a alça vazada em cima
  b.box(0.1, 0.07, 0.11, -0.07, -0.06, 0, 0.03).box(0.05, 0.1, 0.09, 0.115, -0.045, 0, 0.022).box(0.24, 0.032, 0.05, 0.03, 0.0, 0, 0.015);
  // rótulo e régua de nível
  b.use([0.6, 0, 0, 0], n === 'agua' ? 0xf3f7fa : 0xe8b21c).box(0.17, 0.14, 0.133, 0.035, -0.22, 0, 0.012);
  b.use([0.6, 0, 0, 0], n === 'agua' ? 0x2f8fe0 : 0x24272a);
  // desenho da gota no rótulo
  b.ball(0.034, 0.035, -0.235, 0.066, 20, 1, 1, 0.12).loft([[[0.004, -0.222, 0.0665], [0.066, -0.222, 0.0665], [0.035, -0.17, 0.0665]], [[0.004, -0.222, 0.0695], [0.066, -0.222, 0.0695], [0.035, -0.17, 0.0695]]], 20);
  // gargalo e bico comprido
  b.use(S.plastic, 0x16181a).cyl(0.032, 0.035, 'x', -0.125, -0.035, 0, 24, 0.006);
  b.use(S.plastic, 0xe8b21c).tube([[-0.13, -0.035, 0], [-0.2, -0.02, 0], [-0.26, 0.02, 0], [TIP.x, TIP.y, 0]], 0.015, 14, 8);
}
const VS = /* glsl */ `varying float vE; varying float vY; uniform float uL; void main() { vec3 p = position; vY = p.y; float r = mix(0.011, 0.007, p.y); p.xz *= r; p.y *= -uL; vec4 m = modelViewMatrix * vec4(p, 1.0); vE = abs(dot(normalize(normalMatrix * vec3(position.x, 0.0, position.z)), normalize(-m.xyz))); gl_Position = projectionMatrix * m; }`;
const FS = /* glsl */ `varying float vE; varying float vY; uniform float uT; uniform vec3 uC; void main() { float w = 0.85 + 0.15 * sin(vY * 30.0 - uT * 40.0); gl_FragColor = vec4(mix(uC, vec3(1.0), pow(vE, 6.0) * 0.6) * w, 0.9);
#include <colorspace_fragment>
}`;
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();
const _ray = new THREE.Raycaster();
export class Pour {
  readonly group = new THREE.Group();
  /** 0 em pé … 1 deitado */
  tilt = 0;
  /** está caindo no bocal */
  on = false;
  /** o bico está em cima do bocal */
  over = false;
  /** quanto do tanque já se perdeu fora */
  lost = 0;
  private rig = new THREE.Group();
  /** ombros: ficam com a pessoa, não inclinam com o galão */
  private base = new THREE.Group();
  private arms = new Arms(0xe8a01c, [[0.68, -0.62, 0.62], [0.4, -0.6, 0.66]], 0.34, 0.32, 1.02, 0.02);
  private grips: THREE.Object3D[] = [];
  private tip: THREE.Vector3;
  private want: THREE.Vector3;
  private home: THREE.Vector3;
  private down = false;
  private still = 0;
  private stream: THREE.Mesh;
  private drops: Drops;
  private time = 0;
  private gl = 0;

  constructor(
    scene: THREE.Object3D,
    kind: Neck,
    /** centro do bocal, no mundo */
    private neck: THREE.Vector3,
    private cam: THREE.PerspectiveCamera,
  ) {
    this.rig.add(part((b) => can(b, kind), 30, 0.003));
    const hold = (s: 1 | -1, p: [number, number, number], thumb: [number, number, number], wrist: [number, number, number]) => {
      const o = new THREE.Object3D();
      gripTo(o, s, p, thumb, wrist);
      this.rig.add(o);
      this.grips.push(o);
    };
    hold(1, [0.1, -0.34, 0.02], [0, 0.4, -1], [1, -0.35, 0.35]);
    hold(-1, [0.04, 0.0, 0], [-1, 0, 0], [0.3, 0.45, 1]);
    this.base.add(this.arms.group);
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 6, true);
    g.translate(0, 0.5, 0);
    this.stream = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uL: { value: 0.1 }, uT: { value: 0 }, uC: { value: new THREE.Color(INK[kind].liquid) } }, vertexShader: VS, fragmentShader: FS, transparent: true }));
    this.stream.frustumCulled = false;
    this.drops = new Drops(160, INK[kind].drop);
    this.group.add(this.rig, this.base, this.stream, this.drops.mesh);
    scene.add(this.group);
    this.right(_a);
    this.home = neck.clone().addScaledVector(_a, 0.3).add(_b.set(0, 0.24, 0));
    this.tip = this.home.clone().addScaledVector(_a, 0.5);
    this.want = this.home.clone();
  }
  /** direita da tela, deitada no chão */
  private right(v: THREE.Vector3): THREE.Vector3 {
    v.setFromMatrixColumn(this.cam.matrixWorld, 0);
    v.y = 0;
    return v.normalize();
  }
  /** dedo na tela (−1..1), nulo = soltou */
  aim(x: number | null, y = 0): void {
    if (x === null) {
      this.down = false;
      return;
    }
    // plano em pé que passa pelo bocal, de frente para a câmera
    this.cam.getWorldDirection(_n);
    _n.y = 0;
    _n.normalize();
    _ray.setFromCamera(new THREE.Vector2(x, y), this.cam);
    const k = _a.subVectors(this.neck, _ray.ray.origin).dot(_n) / _ray.ray.direction.dot(_n);
    if (!(k > 0) || k > 30) return;
    // o bico fica um pouco acima do dedo, para dar para ver
    _b.copy(_ray.ray.origin).addScaledVector(_ray.ray.direction, k).add(_a.set(0, 0.05, 0));
    _b.y = Math.max(this.neck.y + 0.05, Math.min(this.neck.y + 0.45, _b.y));
    this.want.copy(_b);
    this.down = true;
  }
  /** um quadro: devolve [entrou, caiu fora], em fração do tanque. `full` = não cabe mais: transborda */
  step(dt: number, H: number, full: boolean, rate: number): [number, number] {
    this.time += dt;
    if (!this.down) this.want.copy(this.home);
    const far = this.tip.distanceTo(this.want);
    this.tip.lerp(this.want, 1 - Math.exp(-dt * 11));
    this.still = this.down && far < 0.045 ? this.still + dt : 0;
    const go = this.still > 0.12 ? 1 : 0;
    this.tilt += Math.sign(go - this.tilt) * Math.min(Math.abs(go - this.tilt), dt * (go ? 1.5 : 3));
    // o galão gira em volta da ponta do bico
    const a = this.tilt * 1.02;
    const r = this.right(_a);
    this.base.quaternion.setFromRotationMatrix(_m.makeBasis(r, _u, _b.crossVectors(r, _u)));
    this.rig.quaternion.copy(this.base.quaternion).multiply(_q.setFromAxisAngle(_z, a));
    this.rig.position.copy(this.tip).sub(_b.copy(TIP).applyQuaternion(this.rig.quaternion));
    this.rig.position.y += Math.sin(this.time * 1.9) * 0.002;
    this.base.position.copy(this.rig.position);
    this.rig.updateMatrixWorld(true);
    this.base.updateMatrixWorld(true);
    this.arms.follow(0, this.grips[0]);
    this.arms.follow(1, this.grips[1]);
    this.arms.solve();
    const flow = Math.max(0, Math.min(1, (this.tilt - 0.45) / 0.4));
    const dx = Math.abs(_b.subVectors(this.tip, this.neck).dot(r));
    this.over = dx < 0.055;
    this.on = flow > 0 && this.over && !full;
    this.stream.visible = flow > 0;
    const u = (this.stream.material as THREE.ShaderMaterial).uniforms;
    u.uT.value = this.time % 100;
    let inn = 0;
    let out = 0;
    if (flow > 0) {
      const end = this.over ? this.neck.y - (full ? 0 : 0.03) : this.neck.y - 0.16;
      u.uL.value = Math.max(0.02, this.tip.y - end);
      this.stream.position.copy(this.tip);
      this.stream.scale.set(0.5 + flow * 0.6, 1, 0.5 + flow * 0.6);
      const q = rate * flow * dt;
      if (this.on) inn = q;
      else {
        out = q;
        this.lost += q;
        _b.copy(this.tip).setY(end);
        for (let i = 0; i < 3; i++) this.drops.add(_b, _n.set((Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.9, (Math.random() - 0.5) * 1.5), 0.012 + Math.random() * 0.016, 0.5);
      }
      this.gl -= dt;
      if (this.gl <= 0) {
        this.gl = this.on ? 0.24 : 0.17;
        if (this.on) sfx.water();
        else sfx.splat();
      }
    }
    this.drops.step(this.cam, dt, H);
    return [inn, out];
  }
  dispose(): void {
    this.group.removeFromParent();
    this.drops.dispose();
    this.stream.geometry.dispose();
    (this.stream.material as THREE.Material).dispose();
  }
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _u = new THREE.Vector3(0, 1, 0);
const _z = new THREE.Vector3(0, 0, 1);
