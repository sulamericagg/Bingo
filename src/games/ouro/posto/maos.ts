/* OURO TRUCK — MÃOS EM PRIMEIRA PESSOA fora do volante: os braços do motorista escolhido (manga e pele dele) presos à
 * câmera; quem usa diz onde está cada mão e o que ela segura. Espaço: olho em 0, +z para a frente, +x para a esquerda. */
import * as THREE from 'three';
import type { CabArms } from '../../../3d/people/cab';
import type { MaoR } from '../../../3d/people/dedos';
import type { Look } from '../../../3d/people/look';
import type { HandP, Pose, V3 } from '../../../3d/people/pose';
import { unhas } from '../../../3d/people/unha';
import { gente } from './elenco';

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(), _f = new THREE.Vector3();
export class Maos {
  readonly root: THREE.Group;
  private o: THREE.Vector3;
  private casa: THREE.Vector3;
  /** o Rig, para os testes */
  get rig(): CabArms['rig'] {
    return this.a.rig;
  }
  private constructor(private a: CabArms, private mixP: <T>(a: T, b: T, k: number) => T, private base: Pose) {
    this.root = a.root;
    this.o = a.p.root.position;
    this.casa = this.o.clone();
    a.rig.tatil();
  }
  /** `pontas`: usa o comprimento de verdade da ponta dos dedos. dedos.ts conta pelo menos 30 cm por ponta (`Math.max(0.3, …)` em metros),
   *  e aí o dedo fino nunca pousa em coisa chata; lá quem mexe é o dono do arquivo, aqui acerta só estas mãos */
  static async make(look: Look, size: 512 | 1024 = 1024, pontas = false): Promise<Maos> {
    const G = await gente();
    const a = await G.CabArms.make(look, { size });
    a.fit({ at: [0, -0.42, 0.52], r: 0.2, tilt: 0.6, eye: [0, 0.02, -0.04] });
    unhas(a.p, a.rig.hand);
    if (pontas) {
      const m = (a.rig.dedos as unknown as { m: Record<'L' | 'R', { dedo: { pts: THREE.Vector3[]; L: number; r: number }[][]; h: MaoR }> }).m;
      for (const s of ['L', 'R'] as const) m[s].dedo.forEach((D, i) => {
        const f = D[2], u = m[s].h.fin[i][2].d.clone().normalize(), n = f.pts.length, certo = f.L - f.r * 0.45;
        f.pts.forEach((p, k) => p.addScaledVector(u, (0.15 + (0.85 * (k + 1)) / n) * (certo - Math.max(0.3, certo))));
      });
    }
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
  /** ponto do mundo no espaço das mãos */
  dentro(p: THREE.Vector3): THREE.Vector3 {
    return this.root.worldToLocal(p.clone());
  }
  private desce(h: HandP): HandP {
    const o = this.o;
    const f = (p: V3): V3 => [p[0] - o.x, p[1] - o.y, p[2] - o.z];
    return { ...h, at: f(h.at), ...(h.bar ? { bar: { ...h.bar, c: f(h.bar.c) } } : {}), ...(h.forma ? { forma: ((q, x, y, z) => (a, b, c) => q(a + x, b + y, c + z))(h.forma, o.x, o.y, o.z) } : {}) };
  }
  static folga(g: 1 | -1): HandP {
    return { at: [g * 0.24, -0.72, 0.1], dir: [0, -0.7, 0.7], palm: [-g, 0, 0], elbow: [g * 0.6, -0.4, -1], curl: [0.2, 0.25, 0.3, 0.35, 0.4], fan: 0, hold: 0 };
  }
  /** quem se mexe até a mão alcançar é o corpo: a mão nunca fica no ar ao lado do que segura */
  poe(L: HandP | null, R: HandP | null): void {
    const { rig } = this.a, o = this.o;
    const pose = (): Pose => ({ ...this.base, L: this.desce(L ?? Maos.folga(1)), R: this.desce(R ?? Maos.folga(-1)) });
    o.lerp(this.casa, 0.04);
    rig.rascunho = true;
    for (let n = 0; n < 6; n++) {
      rig.apply(pose());
      let pior = 0;
      _s.set(0, 0, 0);
      for (const [i, h] of [['L', L], ['R', R]] as const) {
        if (!h || h.hold < 0.5) continue;
        _f.set(...rig.last[i].at).sub(rig.point('hand' + i));
        pior = Math.max(pior, _f.length());
        _s.add(_f);
      }
      if (pior < 0.0008) break;
      o.add(_s);
    }
    rig.rascunho = false;
    rig.apply(pose());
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
