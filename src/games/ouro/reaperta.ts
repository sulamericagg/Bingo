/* ============================================================
 *  OURO TRUCK — REAPERTAR AS CINTAS: parado, quem dirige anda pelo lado do acostamento, põe a alavanca em cada catraca e
 *  bombeia. Um toque por catraca; da frente para trás, três paradas.
 * ============================================================ */
import * as THREE from 'three';
import { sfx } from '../../3d/common/sfx';
import { S } from '../../3d/model/mats';
import { part } from '../../3d/model/mb';
import type { Actor, HandP, Metrics, Person, Pose } from '../../3d/people';
import type { Look } from '../../3d/people/look';
import type { Amarra } from './amarra';
import type { Drive } from './drive';
import { gente } from './posto/elenco';

const PARADAS = 3;
const BOMBA = 0.62;
const VEZES = 3;
/** corpo até a catraca */
const LONGE = 0.5;
const ss = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
export class Reaperta {
  readonly fov = 50;
  readonly near = 0.1;
  /** esperando o toque na catraca */
  pronto = false;
  feito = 0;
  onFim: (() => void) | null = null;
  private z: number[] = [];
  private zc: number;
  private x: number;
  private yaw = Math.PI;
  private t = 0;
  private fase: 'anda' | 'espera' | 'aperta' | 'fim' = 'anda';
  private entra = 0;
  private alca: THREE.Group;
  private camP = new THREE.Vector3();
  private camA = new THREE.Vector3();
  private corta = true;
  private pr = { s: 0, lat: 0 };
  private o = new Float32Array(5);
  /** altura da catraca, contada do chão de quem aperta */
  private alto = 1.4;
  private folga: number;
  private base: THREE.Object3D;

  static async make(d: Drive, a: Amarra, look: Look, leve: boolean): Promise<Reaperta> {
    const G = await gente();
    const p = await G.makePerson(look, { size: leve ? 512 : 1024 });
    p.setLevel(leve ? 1 : 0);
    return new Reaperta(d, a, p, new G.Actor(p, 3), G);
  }
  private constructor(private d: Drive, private a: Amarra, private p: Person, private ator: Actor, private G: Awaited<ReturnType<typeof gente>>) {
    const T = a.tiras!;
    this.base = T.raiz.parent!;
    this.folga = a.folga;
    const L = T.z1 - T.z0;
    for (let i = 0; i < PARADAS; i++) {
      const m = T.z1 - (L * (i + 0.5)) / PARADAS;
      this.z.push(T.zs.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), m + 1));
    }
    this.x = -(Math.max(1.36, T.hw) + LONGE);
    this.zc = this.z[0] + 3;
    p.root.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = true));
    d.scene.add(p.root);
    // alavanca de apertar: cano com punho atravessado, encaixa na catraca
    this.alca = part((b) => {
      b.use(S.steel, 0xb9bec2).cyl(0.03, 0.1, 'x', 0, 0, 0, 14, 0.004).bar([0, 0, 0], [0, 0, -0.34], 0.013, 10);
      b.use(S.rubber, 0x1d1f21).cyl(0.0165, 0.27, 'x', 0, 0, -0.35, 14, 0.005);
    }, 40, 0.002);
    this.alca.visible = false;
    d.scene.add(this.alca);
    d.olho = this;
    this.passo(1 / 60);
  }
  toque(): void {
    if (!this.pronto) return;
    this.pronto = false;
    this.fase = 'aperta';
    this.t = 0;
  }
  private chao(x: number, z: number): number {
    const { road, rig } = this.d;
    road.project(x, z, rig.s, this.pr);
    road.sample(this.pr.s, this.o);
    return road.ground(this.pr.s, this.pr.lat, this.o[1]) + 0.012;
  }
  /** ângulo da alavanca: quase deitada para a pessoa, sobe quando empurra */
  private get ang(): number {
    if (this.fase !== 'aperta') return 0.25;
    const k = (this.t / BOMBA) % 1;
    return 0.25 + 0.95 * (k < 0.45 ? ss(0, 0.45, k) : 1 - ss(0.5, 0.95, k));
  }
  private pose(q: Pose, m: Metrics): Pose {
    const k = this.entra * this.entra * (3 - 2 * this.entra);
    const a = this.ang;
    const y = this.alto + Math.sin(a) * 0.35;
    const z = LONGE - 0.03 - Math.cos(a) * 0.35;
    const mao = (g: number): HandP => {
      const c: [number, number, number] = [g * 0.075, y, z];
      return { at: c, dir: [0, 0.1 - Math.sin(a) * 0.4, 0.95], palm: [0, -0.9, 0.3], elbow: [g * 0.75, -0.7, -0.35], curl: [0.4, 0.75, 0.8, 0.82, 0.84], fan: 0, hold: 1, bar: { c, t: [-g, 0, 0], rim: 0.0165 } };
    };
    const f = (a - 0.25) / 0.95;
    const p: Pose = { ...this.G.standAt(m, this.ator.t, 3), hips: [0, -0.05 - 0.03 * f, -0.12], hipR: [0.1, 0, 0], spine: [0.14 - 0.1 * f, 0, 0], neck: [0.12, 0, 0], head: [0.12, 0, 0], L: mao(1), R: mao(-1) };
    p.fL = { at: [0.13, m.ankle, 0.1], yaw: 0.15, tip: 0, knee: [0.15, 0, 1] };
    p.fR = { at: [-0.13, m.ankle, -0.2], yaw: -0.3, tip: 0, knee: [-0.2, 0, 1] };
    return k < 1 ? this.G.mix(q, p, k) : p;
  }
  passo(dt: number): void {
    const { p, ator, a, base, d } = this;
    const T = a.tiras!;
    base.updateWorldMatrix(true, false);
    const giro = d.rig.tl[0].yaw;
    if (this.fase === 'anda') {
      this.entra = Math.max(0, this.entra - dt * 3);
      const l = this.z[this.feito] - this.zc;
      if (Math.abs(l) > 0.02) {
        if (this.entra < 0.3) {
          const v = Math.min(1.35, 0.3 + Math.abs(l) * 2.4);
          this.zc += Math.sign(l) * Math.min(Math.abs(l), v * dt);
          ator.play('andar', { speed: v });
        }
      } else ator.play('parado');
      const quer = Math.abs(l) < 0.45 ? Math.PI / 2 : Math.PI;
      const e = quer - this.yaw;
      this.yaw += e * Math.min(1, dt * 7);
      if (Math.abs(l) <= 0.02 && Math.abs(e) < 0.06) {
        this.fase = 'espera';
        this.pronto = true;
      }
    } else {
      if (this.fase !== 'fim') this.entra = Math.min(1, this.entra + dt * 3);
      this.yaw += (Math.PI / 2 - this.yaw) * Math.min(1, dt * 7);
    }
    if (this.fase === 'aperta') {
      const antes = Math.floor(this.t / BOMBA + 0.55);
      this.t += dt;
      if (Math.floor(this.t / BOMBA + 0.55) > antes && antes < VEZES) sfx.thunk();
      const n = Math.min(VEZES, Math.floor(this.t / BOMBA) + ss(0, 0.45, (this.t / BOMBA) % 1));
      const L = (T.z1 - T.z0) / PARADAS;
      const zA = T.z1 - L * this.feito;
      T.pedaco(this.feito ? zA : 98, zA - L, this.folga * (1 - n / VEZES));
      if (this.t >= BOMBA * VEZES) {
        this.feito++;
        T.pedaco(zA - L, zA - L, 0);
        this.t = 0;
        if (this.feito >= PARADAS) {
          a.firma();
          this.fase = 'fim';
        } else this.fase = 'anda';
      }
    } else if (this.fase === 'fim') {
      this.t += dt;
      this.entra = Math.max(0, this.entra - dt * 3);
      if (this.t > 1.2) return this.onFim?.();
    }
    _a.set(this.x, 0, this.zc);
    base.localToWorld(_a);
    _a.y = this.chao(_a.x, _a.z);
    p.root.position.copy(_a);
    p.root.rotation.set(0, giro + this.yaw, 0);
    // a catraca fica um palmo acima do piso da carreta
    this.alto = Math.max(0.95, Math.min(1.34, base.localToWorld(_b.set(this.x + LONGE, 0.02, this.zc)).y - _a.y));
    ator.over = this.entra > 0 ? (q, m) => this.pose(q, m) : null;
    ator.update(dt);
    p.root.updateMatrixWorld(true);
    this.alca.visible = this.entra > 0.7;
    if (this.alca.visible) {
      this.alca.position.copy(p.root.localToWorld(_b.set(0, this.alto, LONGE - 0.03)));
      this.alca.rotation.set(this.ang, giro + this.yaw, 0, 'YXZ');
    }
  }
  /** câmera por cima do ombro de quem aperta */
  cam(cam: THREE.PerspectiveCamera, dt: number): void {
    const b = this.base;
    b.updateWorldMatrix(true, false);
    const p = this.p.root.position;
    const perto = this.fase === 'anda' ? 0 : 1;
    b.localToWorld(_a.set(this.x - 2.4 + 0.5 * perto, 0, this.zc - 2.8 + 0.8 * perto));
    _a.y = Math.max(this.chao(_a.x, _a.z) + 0.6, p.y + 2.05);
    b.localToWorld(_b.set(this.x + 0.55, 0, this.zc + 0.4));
    _b.y = p.y + 1.32;
    const k = this.corta ? 1 : Math.min(1, dt * 3.2);
    this.corta = false;
    this.camP.lerp(_a, k);
    this.camA.lerp(_b, k);
    cam.position.copy(this.camP);
    cam.lookAt(this.camA);
  }
  dispose(): void {
    if (this.d.olho === this) this.d.olho = null;
    this.p.root.removeFromParent();
    this.alca.removeFromParent();
    this.alca.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.p.dispose();
  }
}
