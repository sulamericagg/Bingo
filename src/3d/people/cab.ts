/* ============================================================
 *  GENTE — BRAÇOS NA CABINE (primeira pessoa): a mesma malha da pessoa, só ombro, braço e mão, sem emenda no pulso.
 *    const a = await CabArms.make(TIOZAO);  cabine.add(a.root);  a.fit(encaixe);
 *    a cada quadro: a.update(dt, giro)      giro em rad, + = direita (relógio visto do banco)
 *  Espaço do nó pai: +z para a frente do caminhão, +x para a esquerda do motorista.
 * ============================================================ */
import * as THREE from 'three';
import type { Look } from './look';
import { Volante, type Sdf } from './dedos';
import { rimHand, sitAt, Steer, type Grips } from './motion';
import { makeArms, type Person, type PersonO } from './person';
import { mix, Rig, type HandP, type Pose, type V3 } from './pose';

export interface CabSocket {
  /** centro do volante, raio do aro (m), inclinação (rad) */
  at: V3;
  r: number;
  tilt: number;
  /** grossura do aro (raio do tubo), se for diferente de 0,0158 */
  rim?: number;
  /** formato do aro: `(a) => gripAt(modelo, a, r)`; sem isso, é um círculo */
  grip?: Grips;
  /** peça que gira: dela saem as formas de raio e botão em que o dedo não entra */
  spin?: THREE.Object3D;
  /** olho do motorista */
  eye: V3;
}
const SIDE = ['L', 'R'] as const;

export class CabArms {
  readonly root = new THREE.Group();
  readonly rig: Rig;
  readonly steer = new Steer();
  private s: CabSocket | null = null;
  private vol: Volante | null = null;
  private base: Pose;
  private away: ({ at: V3; k: number } | null)[] = [null, null];
  /** punho na última vez em que a mão estava no volante */
  private kept: { at: V3; dir: V3; palm: V3 }[] = [];
  private t = 0;
  private constructor(readonly p: Person) {
    this.rig = new Rig(p);
    this.base = sitAt(this.rig.m);
    this.root.add(p.root);
    // sempre perto da câmera: não vale testar se está na tela
    for (const m of [p.mesh, p.hair, p.soft]) m.frustumCulled = false;
  }
  static async make(look: Look, o: PersonO = {}): Promise<CabArms> {
    return new CabArms(await makeArms(look, o));
  }
  /** põe os ombros no lugar para este volante e este olho */
  fit(s: CabSocket): void {
    this.s = s;
    this.rig.tatil();
    this.vol = s.spin && s.grip ? Volante.de(s.spin, s.grip) : null;
    const vol = this.vol;
    // ângulo no volante de cada mão: 9h15 menos o quanto ela andou, mais o giro
    this.steer.livre = vol && ((q, h, a) => {
      const k = (q ? -1 : 1) * (Math.PI / 2) + Math.PI / 2 + a;
      return k - vol.livre(k - h);
    });
    this.steer.assenta();
    this.p.root.position.set(0, 0, 0);
    const b = this.base;
    b.hipR = [-0.1, 0, 0];
    b.spine = [0.12, 0, 0];
    b.shL = [0, 0.16];
    b.shR = [0, 0.16];
    this.rig.apply(b);
    const S = this.rig.point('armL').add(this.rig.point('armR')).multiplyScalar(0.5);
    // ombro abaixo do olho; se o olho fica longe do volante, o corpo chega para a frente até o braço ter folga
    const to = new THREE.Vector3(s.eye[0], s.eye[1] - 0.37, s.eye[2] - 0.02);
    const reach = this.rig.m.arm * 0.92 + this.rig.m.kn[0];
    const dy = s.at[1] - to.y;
    to.z = Math.max(to.z, s.at[2] - Math.sqrt(Math.max(0.04, reach * reach - dy * dy)));
    this.p.root.position.copy(to).sub(S);
    this.lean(to.z - s.eye[2] + 0.22);
    this.update(0, 0);
  }
  /** superfície do volante agora, no chão da pessoa (testes) */
  forma: Sdf | null = null;
  private rest: Float32Array | null = null;
  /** o tronco fica atrás do olho: a camisa escorrega para trás a partir da costura do ombro, senão a gola entra na tela */
  private lean(z: number): void {
    const g = this.p.mesh.geometry;
    const P = g.attributes.position as THREE.BufferAttribute, I = g.attributes.skinIndex, W = g.attributes.skinWeight;
    const a = P.array as Float32Array;
    if (this.rest) a.set(this.rest);
    this.rest ??= a.slice();
    const on = this.p.shape.joints.map((j) => /^(arm|armT|fore|foreT|hand|f\d\d)[LR]$/.test(j.n));
    for (let i = 0; i < P.count; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (on[I.getComponent(i, c)]) w += W.getComponent(i, c);
      const k = 1 - Math.min(1, w / 0.6);
      a[i * 3 + 2] -= Math.max(0, z) * k * k * (3 - 2 * k);
    }
    P.needsUpdate = true;
  }
  /** leva a mão (0 esquerda, 1 direita) até um ponto da cabine; quem chama leva k de 0 a 1 e de volta a 0 */
  reach(i: 0 | 1, at: V3 | null, k = 1): void {
    this.away[i] = at && k > 0 ? { at, k: Math.min(1, k) } : null;
  }
  show(on: boolean): void {
    this.root.visible = on;
  }
  /** dobra de pulso agora (rad): esquerda, direita */
  get bend(): [number, number] {
    return [this.rig.last.L.bend, this.rig.last.R.bend];
  }
  update(dt: number, angle: number): void {
    const s = this.s;
    if (!s || !this.root.visible) return;
    this.t += dt;
    const o = this.p.root.position;
    const w = { at: [s.at[0] - o.x, s.at[1] - o.y, s.at[2] - o.z] as V3, r: s.r, tilt: s.tilt, turn: angle, rim: s.rim, grip: s.grip };
    this.steer.tick(dt, angle);
    const q: Pose = { ...this.base };
    const br = Math.sin(this.t * 1.4) * 0.004;
    const forma = this.vol?.sdf(w.at, w.tilt, angle);
    this.forma = forma ?? null;
    SIDE.forEach((n, i) => {
      const g = i ? -1 : 1;
      const h = this.steer.h[i];
      let H: HandP = rimHand(g, h, w, this.steer.up[i], this.steer.hold[i]);
      if (forma) H.forma = forma;
      // o ombro sobe e avança um pouco quando a mão vai para o alto do aro
      const hi = Math.sin(Math.max(0, h * g));
      q[`sh${n}`] = [br + 0.1 * hi, 0.16 + 0.1 * hi];
      const a = this.away[i], L = this.kept[i];
      if (a && L) {
        const e = a.k * a.k * (3 - 2 * a.k);
        const p: V3 = [a.at[0] - o.x, a.at[1] - o.y, a.at[2] - o.z];
        const d = new THREE.Vector3(...p).sub(this.rig.point('arm' + n)).normalize();
        const palm = new THREE.Vector3(-g * 0.45, -1, 0);
        palm.addScaledVector(d, -palm.dot(d)).normalize();
        // indicador esticado: a ponta chega no botão
        const f = this.rig.m.kn[0] * 1.9;
        const touch: HandP = { ...H, bar: undefined, hold: 0, at: [p[0] - d.x * f, p[1] - d.y * f + 0.012, p[2] - d.z * f], dir: d.toArray(), palm: palm.toArray(), curl: [0.5, 0.05, 0.6, 0.7, 0.75] };
        H.forma = undefined;
        H = mix({ ...touch, at: L.at, dir: L.dir, palm: L.palm, curl: H.curl }, touch, e);
      }
      q[n] = H;
    });
    this.rig.apply(q);
    SIDE.forEach((n, i) => { if (!this.away[i]) this.kept[i] = this.rig.last[n]; });
  }
  dispose(): void {
    this.p.dispose();
    this.root.removeFromParent();
  }
}
