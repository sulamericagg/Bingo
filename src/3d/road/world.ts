/* ============================================================
 *  ESTRADA COMUM — o mundo em volta da pista, em pedaços carregados à frente: chão com asfalto,
 *  rio e ponte, guarda-corpo, placas, rede elétrica, cerca, mata e serra ao longe.
 *  Mundo contínuo: nada carrega de uma vez e nada some logo atrás (dá para fazer meia-volta).
 *  Quem usa: `stream()` por quadro, `update()` por quadro (chuva molha a pista) e
 *  `extra()` para pôr as próprias construções no pedaço.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../core/quality';
import { gfxTime, syncWater, type Environment } from '../gfx';
import { solidMat } from '../model/mats';
import { chunkSteps, deckGeo, FarLand, riverGeo, riverMaterial, roadMaterial } from './ground';
import { YARD, type Road } from './road';
import { fence, Green, powerline, signs, structures } from './roadside';

export const CH = 160;
interface Chunk {
  grp: THREE.Group;
  green: number[];
}
const O = [0, 0, 0, 0, 0];

export class RoadWorld {
  readonly mat: ReturnType<typeof roadMaterial>;
  readonly far: FarLand;
  readonly green: Green;
  readonly chunks = new Map<number, Chunk>();
  private water: THREE.ShaderMaterial;
  /** distância montada à frente */
  ahead: number;

  constructor(
    readonly road: Road,
    private scene: THREE.Scene,
    r: THREE.WebGLRenderer,
    private env: Environment,
    readonly tier: Tier,
    /** construções de quem usa, no pedaço [sA, sB) */
    private extra: (sA: number, sB: number, grp: THREE.Group) => void = () => undefined,
  ) {
    this.ahead = [480, 560, 720, 800][tier];
    this.mat = roadMaterial(tier);
    this.water = riverMaterial(env.quality, env.sky);
    this.far = new FarLand(road, this.mat, tier);
    scene.add(this.far.mesh);
    this.green = new Green(road, scene, r, tier);
  }

  /** trabalho em andamento: um pedaço ou a serra, em fatias */
  private job: Generator<void, void> | null = null;
  private farAt = [1e9, 0, 0, 0];
  /** tempo por quadro para montar o que vem (ms) */
  budget = 2.2;
  private dir: 1 | -1 = 1;

  private span(): [number, number] {
    const k = [...this.chunks.keys()];
    return [Math.min(...k) * CH - YARD, Math.min(this.road.L + 240, (Math.max(...k) + 1) * CH - YARD)];
  }
  /** monta em volta de s: longe à frente (no sentido `dir`), um pouco atrás; o que ficou para trás continua
   *  montado até uma boa distância, então dá para voltar na hora. Tudo em fatias, menos com `force` */
  stream(s: number, x: number, z: number, force = false, dir: 1 | -1 = 1): void {
    this.dir = dir;
    const c0 = Math.floor((s + YARD) / CH);
    const nA = Math.ceil(this.ahead / CH);
    const last = Math.floor((this.road.L + 239 + YARD) / CH);
    if (force) {
      this.job = null;
      const a = Math.max(0, c0 - (dir > 0 ? 1 : nA));
      const b = Math.min(last, c0 + (dir > 0 ? nA : 1));
      for (const [i, c] of this.chunks)
        if (i < a - 2 || i > b + 2) {
          this.drop(c);
          this.chunks.delete(i);
        }
      for (let i = a; i <= b; i++) if (!this.chunks.has(i)) for (const g = this.build(i); !g.next().done; );
      const [p, q] = this.span();
      this.far.update(x, z, s, p, q, true);
      this.farAt = [x, z, p, q];
      return;
    }
    const end = performance.now() + this.budget;
    while (performance.now() < end) {
      if (!this.job) this.job = this.next(c0, nA, last, s, x, z);
      if (!this.job) return;
      if (this.job.next().done) this.job = null;
    }
  }
  private next(c0: number, nA: number, last: number, s: number, x: number, z: number): Generator<void, void> | null {
    for (let k = 0; k <= nA; k++)
      for (const d of k < 2 ? [this.dir, -this.dir] : [this.dir]) {
        const i = c0 + k * d;
        if (i >= 0 && i <= last && !this.chunks.has(i)) return this.build(i);
      }
    for (const [i, c] of this.chunks) if (Math.abs(i - c0) > nA + 2) return this.leave(i, c, s, x, z);
    const [p, q] = this.span();
    const f = this.farAt;
    if (f[2] !== p || f[3] !== q || Math.hypot(x - f[0], z - f[1]) > 90) return this.distant(s, x, z, p, q);
    return null;
  }
  private *distant(s: number, x: number, z: number, p: number, q: number): Generator<void, void> {
    yield* this.far.steps(x, z, s, p, q, true);
    this.farAt = [x, z, p, q];
  }
  /** a serra cobre o lugar antes de o pedaço sair: nunca aparece buraco */
  private *leave(i: number, c: Chunk, s: number, x: number, z: number): Generator<void, void> {
    this.chunks.delete(i);
    const [p, q] = this.span();
    yield* this.distant(s, x, z, p, q);
    this.drop(c);
  }
  private drop(c: Chunk): void {
    this.green.drop(c.green);
    // rodas, prédios e bombas dividem geometria: só o que é do pedaço vai embora
    c.grp.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && m.userData.own) m.geometry.dispose();
    });
    this.scene.remove(c.grp);
  }
  private *build(ci: number): Generator<void, void> {
    const { road, tier } = this;
    const grp = new THREE.Group();
    const sA = ci * CH - YARD;
    const sB = sA + CH;
    const own = (g: THREE.BufferGeometry | null, m: THREE.Material) => {
      if (!g) return;
      const q = new THREE.Mesh(g, m);
      q.userData.own = true;
      grp.add(q);
    };
    own(yield* chunkSteps(road, sA, CH, tier), this.mat);
    yield;
    own(structures(road, sA, sB, tier), solidMat());
    yield;
    for (const br of road.bridges) {
      if (br.s1 < sA - 20 || br.s0 > sB + 20) continue;
      own(deckGeo(road, br, sA, sB, sA), this.mat);
      const m = (br.s0 + br.s1) / 2;
      if (m >= sA && m < sB) own(riverGeo(road, br), this.water);
    }
    for (const f of [signs, powerline, fence]) {
      yield;
      for (const q of f(road, sA, sB, tier)) {
        q.userData.own = true;
        grp.add(q);
      }
    }
    yield;
    this.extra(sA, sB, grp);
    yield;
    const green = yield* this.green.steps(ci, sA, sB, this.far);
    this.scene.add(grp);
    this.chunks.set(ci, { grp, green });
  }

  /** mata, grama, água e pista molhada (rain 0..1) */
  update(cam: THREE.PerspectiveCamera, dt: number, s: number, rain: number): void {
    this.green.update(cam, dt, s);
    const u = this.mat.u;
    u.uWet.value += (Math.min(1, rain * 1.4) - u.uWet.value) * Math.min(1, dt * (rain > 0.1 ? 0.5 : 0.06));
    u.uSkyC.value.copy(this.env.sky.light.fogColor);
    syncWater(this.water, this.env.sky, gfxTime.value);
  }
  /** põe um objeto a `lat` m do eixo (+ = esquerda) em s, virado pela pista mais `rot` */
  place(grp: THREE.Object3D, o: THREE.Object3D, s: number, lat: number, rot = 0, dy = 0): void {
    this.road.sample(s, O);
    o.position.set(O[0] + Math.cos(O[3]) * lat, this.road.terrain(s, lat, O[1]) + dy, O[2] - Math.sin(O[3]) * lat);
    o.rotation.y = O[3] + rot;
    grp.add(o);
  }
  dispose(): void {
    for (const c of this.chunks.values()) this.drop(c);
    this.chunks.clear();
    this.green.dispose();
    this.far.dispose();
    this.mat.dispose();
    this.water.dispose();
  }
}
