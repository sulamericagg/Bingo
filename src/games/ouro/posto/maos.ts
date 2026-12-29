/* OURO TRUCK — MÃOS EM PRIMEIRA PESSOA fora do volante: os braços do motorista escolhido (manga e pele dele) presos à
 * câmera; quem usa diz onde está cada mão e o que ela segura. Espaço: olho em 0, +z para a frente, +x para a esquerda. */
import * as THREE from 'three';
import type { CabArms } from '../../../3d/people/cab';
import type { Look } from '../../../3d/people/look';
import type { HandP, Pose, V3 } from '../../../3d/people/pose';
import { gente } from './elenco';

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
export class Maos {
  readonly root: THREE.Group;
  private o: THREE.Vector3;
  private constructor(private a: CabArms, private mixP: <T>(a: T, b: T, k: number) => T, private base: Pose) {
    this.root = a.root;
    this.o = a.p.root.position;
  }
  static async make(look: Look, size: 512 | 1024 = 1024): Promise<Maos> {
    const G = await gente();
    const a = await G.CabArms.make(look, { size });
    a.fit({ at: [0, -0.42, 0.52], r: 0.2, tilt: 0.6, eye: [0, 0.02, -0.04] });
    const b = G.sitAt(a.rig.m);
    b.hipR = [-0.1, 0, 0];
    b.spine = [0.12, 0, 0];
    b.shL = [0.03, 0.2];
    b.shR = [0.03, 0.2];
    return new Maos(a, G.mix, b);
  }
  /** acompanha a câmera: gira com ela e inclina quase junto (o ombro não entra na tela) */
  segue(cam: THREE.Camera, tilt = 0.85, frente = 0): void {
    cam.updateMatrixWorld();
    this.root.position.setFromMatrixPosition(cam.matrixWorld);
    _e.setFromQuaternion(_q.setFromRotationMatrix(cam.matrixWorld), 'YXZ');
    this.root.rotation.set(-_e.x * tilt, _e.y + Math.PI, 0, 'YXZ');
    // corpo um pouco à frente do olho: o braço alcança o que está na mão sem mostrar o ombro
    if (frente) this.root.position.addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion), frente);
    this.root.updateMatrixWorld(true);
  }
  /** do chão da pessoa para o mundo (para `presa`, em dedos.ts) */
  get chao(): THREE.Matrix4 {
    return this.a.p.root.matrixWorld;
  }
  get rig(): CabArms['rig'] {
    return this.a.rig;
  }
  /** ponto do mundo no espaço das mãos */
  dentro(p: THREE.Vector3): THREE.Vector3 {
    return this.root.worldToLocal(p.clone());
  }
  private desce(h: HandP): HandP {
    const o = this.o;
    const f = (p: V3): V3 => [p[0] - o.x, p[1] - o.y, p[2] - o.z];
    return { ...h, at: f(h.at), ...(h.bar ? { bar: { ...h.bar, c: f(h.bar.c) } } : {}) };
  }
  static folga(g: 1 | -1): HandP {
    return { at: [g * 0.24, -0.72, 0.1], dir: [0, -0.7, 0.7], palm: [-g, 0, 0], elbow: [g * 0.6, -0.4, -1], curl: [0.2, 0.25, 0.3, 0.35, 0.4], fan: 0, hold: 0 };
  }
  poe(L: HandP | null, R: HandP | null): void {
    this.a.rig.apply({ ...this.base, L: this.desce(L ?? Maos.folga(1)), R: this.desce(R ?? Maos.folga(-1)) });
  }
  /** centro da palma no mundo (para pendurar o que está na mão) */
  palma(i: 'L' | 'R', out = new THREE.Vector3()): THREE.Vector3 {
    const h = this.a.rig.last[i];
    const k = this.a.rig.m.kn;
    out.set(...h.at).addScaledVector(new THREE.Vector3(...h.dir), k[0]).addScaledVector(new THREE.Vector3(...h.palm).normalize(), k[1] + 0.012);
    return this.root.localToWorld(out.add(this.o));
  }
  mistura(a: HandP, b: HandP, k: number): HandP {
    return this.mixP(a, b, k * k * (3 - 2 * k));
  }
  dispose(): void {
    this.a.dispose();
  }
}
