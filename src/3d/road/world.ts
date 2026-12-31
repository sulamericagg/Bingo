/* ============================================================
 *  ESTRADA COMUM — o mundo em volta da pista, em pedaços carregados à frente: chão com asfalto,
 *  rio e ponte, guarda-corpo, placas, rede elétrica, cerca, mata e serra ao longe.
 *  Mundo contínuo: nada carrega de uma vez e nada some logo atrás. Com `tail`, viagem só para a frente:
 *  o chão que ficou para trás dele vira o chão da frente (a mesma malha, regravada).
 *  Quem usa: `stream()` por quadro, `update()` por quadro (chuva molha a pista) e
 *  `extra()` para pôr as próprias construções no pedaço.
 * ============================================================ */
import * as THREE from 'three';
import { Tomba } from './tomba';
import type { Tier } from '../../core/quality';
import { gfxTime, syncWater, type Environment } from '../gfx';
import { solidMat } from '../model/mats';
import { correnteza, marcaPonte, pilares, pontVelha, rabiscos, uCorre } from './pier';
import { chunkSteps, deckGeo, FarLand, riverGeo, riverMaterial, roadMaterial, cols } from './ground';
import { YARD, type Road, DS, HALF } from './road';
import { Sombra } from './sombra';
import { fence, Green, powerline, signs, structures, PLANTA } from './roadside';

export const CH = 160;
const BRANCO = new THREE.Color(1, 1, 0.96);
const PARDA = new THREE.Color(0.66, 0.46, 0.32);
interface Chunk {
  grp: THREE.Group;
  green: number[];
  ground: THREE.Mesh;
}
/** construções de quem usa, no pedaço [sA, sB): função simples ou gerador (em fatias) */
export type Extra = (sA: number, sB: number, grp: THREE.Group) => void | Generator<void, void>;
const O = [0, 0, 0, 0, 0];

const PT = { s: 0, lat: 0 };
export class RoadWorld {
  readonly mat: ReturnType<typeof roadMaterial>;
  readonly far: FarLand;
  readonly green: Green;
  readonly chunks = new Map<number, Chunk>();
  /** água dos rios e açudes (uma só para o mundo) */
  readonly water: THREE.ShaderMaterial;
  /** distância montada à frente */
  ahead: number;

  /** placas e mourões que o caminhão derruba */
  readonly tomba = new Tomba((x, z, s) => {
    this.road.project(x, z, s, PT);
    this.road.sample(PT.s, O);
    return this.road.terrain(PT.s, PT.lat, O[1]);
  });
  constructor(
    readonly road: Road,
    private scene: THREE.Scene,
    r: THREE.WebGLRenderer,
    readonly env: Environment,
    readonly tier: Tier,
    /** construções de quem usa, no pedaço [sA, sB) */
    private extra: Extra = () => undefined,
  ) {
    // o pedaço novo monta sempre depois do limite da planta: ela entra pela distância, nunca pelo pedaço
    this.ahead = [640, 800, 960, 1120][tier];
    road.malha = { c: cols(tier).filter((v) => v >= HALF), ds: tier >= 2 ? DS : DS * 2 };
    this.mat = roadMaterial(tier, !!road.plan?.look);
    this.mat.u.uOrg.value.set(road.ox % 16128, road.oz % 16128);
    this.water = riverMaterial(env.quality, env.sky, !!road.plan?.look?.barrenta);
    this.far = new FarLand(road, this.mat, tier);
    scene.add(this.far.mesh);
    this.green = new Green(road, scene, r, tier);
    if (road.plan?.look) this.carros = new Sombra(scene, 64);
  }

  /** sombra do sol dos veículos: begin(), veiculo() para cada um, end() */
  readonly carros: Sombra | null = null;
  veiculo(x: number, y: number, z: number, yaw: number, pitch: number, larg: number, comp: number, alt: number): void {
    const { sol } = this.green;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const inc = Math.tan(-pitch);
    const lado = c * sol.dx - s * sol.dz;
    const reto = s * sol.dx + c * sol.dz;
    // embaixo do veículo é escuro sempre; a caixa deitada para o lado do sol
    this.carros!.push(1, x, y + 0.05, z, yaw, larg + 0.7, comp + 0.8, 1.25, s * inc, c * inc);
    const k = alt * 0.5;
    const dx = sol.dx * k;
    const dz = sol.dz * k;
    this.carros!.push(1, x + dx, y + 0.04 + (dx * s + dz * c) * inc, z + dz, yaw, larg + Math.abs(lado) * alt * 0.86, comp + Math.abs(reto) * alt * 0.86, 1, s * inc, c * inc);
  }

  /** trabalho em andamento: um pedaço ou a serra, em fatias */
  private job: Generator<void, void> | null = null;
  private farAt = [1e9, 0, 0, 0];
  /** tempo por quadro para montar o que vem (ms) */
  budget = 2.2;
  private dir: 1 | -1 = 1;
  /** viagem só para a frente: quantos metros de pista ficam montados atrás (0 = igual para os dois lados) */
  tail = 0;
  private spare: THREE.Mesh[] = [];
  /** medição: pedaços montados e a fatia mais demorada (ms) por etapa */
  readonly stat = { built: 0, slice: 0, at: '', step: '' };

  private span(): [number, number] {
    const k = [...this.chunks.keys()];
    return [Math.min(...k) * CH - YARD, Math.min(this.road.end, (Math.max(...k) + 1) * CH - YARD)];
  }
  /** monta em volta de s: longe à frente (no sentido `dir`), um pouco atrás; o que ficou para trás continua
   *  montado até uma boa distância, então dá para voltar na hora. Tudo em fatias, menos com `force` */
  stream(s: number, x: number, z: number, force = false, dir: 1 | -1 = 1): void {
    this.dir = dir;
    const c0 = Math.floor((s + YARD) / CH);
    const nA = Math.ceil(this.ahead / CH);
    const last = Math.floor((this.road.end - 1 + YARD) / CH);
    if (force) {
      this.job = null;
      const a = Math.max(0, c0 - this.alcance(c0, -1, nA, last, x, z));
      const b = Math.min(last, c0 + this.alcance(c0, 1, nA, last, x, z));
      for (const [i, c] of this.chunks)
        if (i < a - 2 || i > b + 2) {
          this.drop(c);
          this.chunks.delete(i);
        }
      for (let i = a; i <= b; i++) if (!this.chunks.has(i)) for (const g = this.build(i); !g.next().done; );
      const [p, q] = this.span();
      this.far.update(x, z, s, p, q, true);
      for (const g = this.green.fundo(x, z, s, this.far); !g.next().done; );
      this.farAt = [x, z, p, q];
      return;
    }
    const end = performance.now() + this.budget;
    for (let now = performance.now(); now < end; ) {
      if (!this.job) this.job = this.next(c0, nA, last, s, x, z);
      if (!this.job) return;
      const at = this.stat.step;
      if (this.job.next().done) this.job = null;
      const t = performance.now();
      if (t - now > this.stat.slice) {
        this.stat.slice = t - now;
        this.stat.at = at;
      }
      now = t;
    }
  }
  /** até que pedaço vai a planta à vista: o alcance pela pista, ou mais, onde a estrada dá a volta e fica perto em linha reta */
  private alcance(c0: number, dir: 1 | -1, nA: number, last: number, x: number, z: number): number {
    const R = PLANTA[this.tier] + 170;
    let n = nA;
    for (let k = nA + 1; k <= nA + 9; k++) {
      const i = c0 + k * dir;
      if (i < 0 || i > last) break;
      for (const e of [0, 0.5, 1]) {
        this.road.sample((i + e) * CH - YARD, O);
        if (Math.hypot(O[0] - x, O[2] - z) < R) n = k;
      }
    }
    return n;
  }
  private next(c0: number, nA: number, last: number, s: number, x: number, z: number): Generator<void, void> | null {
    const frente = this.alcance(c0, this.dir, nA, last, x, z);
    const atras = this.alcance(c0, -this.dir as 1 | -1, nA, last, x, z);
    for (let k = 0; k <= Math.max(frente, atras); k++)
      for (const d of [this.dir, -this.dir]) {
        if (k > (d === this.dir ? frente : atras)) continue;
        const i = c0 + k * d;
        if (i >= 0 && i <= last && !this.chunks.has(i)) return this.build(i);
      }
    const back = Math.max(this.tail ? Math.ceil(this.tail / CH) : 0, atras + 2);
    for (const [i, c] of this.chunks) if ((i - c0) * this.dir > frente + 2 || (c0 - i) * this.dir > back) return this.leave(i, c, s, x, z);
    const [p, q] = this.span();
    const f = this.farAt;
    if (f[2] !== p || f[3] !== q || Math.hypot(x - f[0], z - f[1]) > 90) return this.distant(s, x, z, p, q);
    return null;
  }
  private *distant(s: number, x: number, z: number, p: number, q: number): Generator<void, void> {
    yield* this.far.steps(x, z, s, p, q, true);
    yield* this.green.fundo(x, z, s, this.far);
    this.farAt = [x, z, p, q];
  }
  /** a serra cobre o lugar antes de o pedaço sair: nunca aparece buraco */
  private *leave(i: number, c: Chunk, s: number, x: number, z: number): Generator<void, void> {
    this.chunks.delete(i);
    const [p, q] = this.span();
    yield* this.distant(s, x, z, p, q);
    this.stat.step = 'sair';
    while (c.green.length) {
      yield;
      this.green.drop(c.green.splice(-40));
    }
    yield;
    this.drop(c);
  }
  private drop(c: Chunk): void {
    this.tomba.larga(c.grp);
    this.green.drop(c.green);
    c.grp.remove(c.ground);
    this.spare.push(c.ground);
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
    const st = this.stat;
    const own = (g: THREE.BufferGeometry | null, m: THREE.Material) => {
      if (!g) return;
      const q = new THREE.Mesh(g, m);
      q.userData.own = true;
      grp.add(q);
    };
    st.step = 'chão';
    const ground = this.spare.pop() ?? new THREE.Mesh(undefined, this.mat);
    const had = ground.geometry.index ? ground.geometry : undefined;
    ground.geometry = yield* chunkSteps(road, sA, CH, tier, had);
    grp.add(ground);
    const lama = road.plan?.look?.malhaBarral;
    if (lama) own(yield* lama.call(road.plan!.look, sA, sB, tier), this.mat);
    st.step = 'fixo';
    yield;
    const fixo = structures(road, sA, sB, tier);
    const temPonte = !!fixo && road.bridges.some((br) => !br.feitio && br.s1 > sA - 20 && br.s0 < sB + 20);
    if (temPonte) marcaPonte(road, fixo!, sA, sB);
    own(fixo, temPonte ? pontVelha() : solidMat());
    st.step = 'ponte';
    yield;
    for (const br of road.bridges) {
      if (br.s1 < sA - 20 || br.s0 > sB + 20) continue;
      if (!br.feitio) own(deckGeo(road, br, sA, sB, sA), this.mat);
      const m = (br.s0 + br.s1) / 2;
      if (m >= sA && m < sB) {
        own(riverGeo(road, br), this.water);
        // esteio de madeira: os mesmos pés que ponteDeTabua crava (amazonia.ts)
        const w = (br.s1 - br.s0) / 2;
        const nt = Math.max(2, Math.round((w * 2 + 3) / 6));
        const pes = br.feitio === 'balsa' ? [] : br.feitio ? Array.from({ length: (nt + 1) * 4 }, (_, i) => ({ s: m - w + 0.3 + ((w * 2 - 0.6) * (i >> 2)) / nt, lat: [-5.75, -1.9, 1.9, 5.75][i & 3] })) : pilares(br);
        grp.add(correnteza(road, br, pes, tier));
        if (!br.feitio) for (const q of rabiscos(road, br)) grp.add(q);
      }
    }
    for (const f of [signs, powerline, fence]) {
      st.step = f.name;
      yield;
      const feito = f(road, sA, sB, tier);
      if (f === fence && feito.length) this.tomba.cerca(grp, feito[0] as THREE.Mesh, feito[1] as THREE.LineSegments, feito[0].userData.postes);
      for (const q of feito) {
        q.userData.own = true;
        grp.add(q);
      }
    }
    st.step = 'lugar';
    yield;
    const ex = this.extra(sA, sB, grp);
    if (ex) yield* ex;
    st.step = 'mata';
    yield;
    for (const q of yield* this.green.fields(sA, sB)) {
      q.userData.own = true;
      grp.add(q);
    }
    const green = yield* this.green.steps(ci, sA, sB, this.far);
    this.scene.add(grp);
    this.chunks.set(ci, { grp, green, ground });
    st.built++;
  }

  /** Puxa a origem do desenho (dx, dz): quem anda dezenas de km longe do zero vê a imagem tremer. Só em múltiplos de 48 m
   *  e só com nada em montagem (devolve false: tente no quadro seguinte). Quem chama desloca o resto (caminhão, câmera). */
  shift(dx: number, dz: number): boolean {
    if (this.job) return false;
    const R = this.road;
    for (let i = 0; i < R.n; i++) {
      R.X[i] -= dx;
      R.Z[i] -= dz;
    }
    R.ox += dx;
    R.oz += dz;
    // a cada 16 km a textura do chão recomeça a conta (senão perde o fino)
    this.mat.u.uOrg.value.set(R.ox % 16128, R.oz % 16128);
    for (const c of this.chunks.values()) {
      c.grp.position.x -= dx;
      c.grp.position.z -= dz;
      c.grp.updateMatrixWorld(true);
    }
    this.far.shift(dx, dz);
    this.farAt[0] = 1e9;
    this.green.shift(dx, dz);
    return true;
  }
  /** mata, grama, água e pista molhada (rain 0..1) */
  update(cam: THREE.PerspectiveCamera, dt: number, s: number, rain: number): void {
    this.green.luz = this.env.sky.light;
    this.green.update(cam, dt, s);
    const u = this.mat.u;
    u.uWet.value += (Math.min(1, rain * 1.4) - u.uWet.value) * Math.min(1, dt * (rain > 0.1 ? 0.5 : 0.06));
    u.uSkyC.value.copy(this.env.sky.light.fogColor);
    syncWater(this.water, this.env.sky, gfxTime.value);
    const L = this.env.sky.light;
    uCorre.uT.value = gfxTime.value % 4096;
    uCorre.uLuz.value.copy(L.fogColor).lerp(BRANCO, 0.35).multiplyScalar(0.95);
    // espuma de rio de barro é parda
    if (this.road.plan?.look?.barrenta) uCorre.uLuz.value.multiply(PARDA);
    uCorre.uAgua.value.set(this.road.plan?.look?.barrenta ? '#6b4a2a' : '#6f7350').multiply(L.fogColor);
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
    for (const m of this.spare) m.geometry.dispose();
    this.green.dispose();
    this.carros?.dispose();
    this.far.dispose();
    this.mat.dispose();
    this.water.dispose();
  }
}
