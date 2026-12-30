/* ============================================================
 *  OURO TRUCK — A PÉ NO POSTO. O motorista escolhido abre a porta, vira de costas e desce pelos degraus segurando nos
 *  pega-mãos; no chão, anda com o mesmo joystick do jogo. Só dentro do pátio da parada: a rodovia é barrada, assim como
 *  parede, bomba, caminhão e carreta. Tudo medido a partir da parada (`Stop`) e do caminhão, nada em ponto fixo do mapa.
 * ============================================================ */
import * as THREE from 'three';
import type { Actor, HandP, Metrics, Person, Pose, V3 } from '../../../3d/people';
import type { Look } from '../../../3d/people/look';
import { HALF, type Stop } from '../../../3d/road/road';
import { S } from '../../../3d/model/mats';
import { part } from '../../../3d/model/mb';
import type { Tier } from '../../../core/quality';
import { sfx } from '../../../3d/common/sfx';
import { prepara, toca } from '../som/gravado';
import { Joystick } from '../../../ui/touch/joystick';
import type { Drive } from '../drive';
import { gente } from './elenco';
import { Porta, type Vao } from './porta';

export interface Medidas {
  vao: Vao;
  /** altura do piso da cabine */
  piso: number;
  /** degraus de cima para baixo: x da beirada e altura */
  degrau: [number, number][];
  /** onde o corpo passa, no comprimento */
  z: number;
}
const TEMPO = 5.6;
/** pega-mão: distância da porta e quanto sai da lataria */
const PG = 0.075;
const PF = 0.05;
const PX = 1.325;
export const ss = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** caminho com pontos [tempo, x, y, z] e passagem macia; `sobe` levanta o pé no meio do passo */
const rota = (l: [number, number, number, number][], t: number, sobe = 0): V3 => {
  let i = 0;
  while (i < l.length - 2 && t > l[i + 1][0]) i++;
  const a = l[i], b = l[i + 1];
  const k = ss(a[0], b[0], t);
  const m = Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) > 0.02 ? Math.sin(k * Math.PI) * sobe : 0;
  return [a[1] + (b[1] - a[1]) * k + m * 0.6, a[2] + (b[2] - a[2]) * k + m, a[3] + (b[3] - a[3]) * k];
};
export interface Alvo {
  id: string;
  p: THREE.Vector3;
  r: number;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

export class Pe {
  estado: 'dentro' | 'desce' | 'pe' | 'sobe' = 'dentro';
  readonly pos = new THREE.Vector3();
  yaw = 0;
  /** lugar usável mais perto (porta do caminhão, loja, cozinha) */
  perto: Alvo | null = null;
  alvos: Alvo[] = [];
  /** anda sem dedo (testes) */
  empurra: { x: number; y: number } | null = null;
  private t = 0;
  private m: Medidas;
  private porta: Porta;
  private joy: Joystick | null = null;
  private cy = 0;
  private cp = 0.16;
  private dist = 3.4;
  private vel = 0;
  private camP = new THREE.Vector3(1e6, 0, 0);
  private camA = new THREE.Vector3();
  private pronto = false;
  private bate = { nx: 0, nz: 0, d: 0 };
  private pr = { s: 0, lat: 0 };
  private smp = new Float32Array(5);
  private sombra: THREE.Mesh;
  private pegas: THREE.Object3D;
  private escada: THREE.Object3D;
  /** um toque curto na metade direita da tela */
  toque: (() => void) | null = null;
  /** anda sozinho por estes pontos e termina olhando para `yaw` */
  guia: { pts: THREE.Vector3[]; yaw: number; t?: number } | null = null;
  /** outro dono mexe em `pos` (sentado) */
  travado = false;
  /** olho da pessoa, mira livre e passo de lado (lavando) */
  fps = false;
  /** roda depois de a câmera deste quadro estar pronta */
  depois: ((c: THREE.PerspectiveCamera, dt: number) => void) | null = null;
  /** altura do peito, para a câmera */
  altura = 1.5;
  /** câmera por cima do ombro direito (m): o que está na frente do corpo aparece */
  ombro = 0;
  private omb = 0;
  /** obstáculos redondos postos pelo jogador */
  pedras: { x: number; z: number; r: number }[] = [];
  readonly caixas: { o: THREE.Object3D; b: THREE.Box3 }[] = [];
  private arrasta: { id: number; x: number; y: number; t: number; d: number } | null = null;
  private bateu = false;
  private abriu = false;
  private raiz: V3 = [0, 0, 0];
  private giro = 0;
  private olhoSentado = 1.2;
  private chaoL = 0;

  static async make(d: Drive, st: Stop, look: Look, tier: Tier, el: HTMLElement): Promise<Pe> {
    const G = await gente();
    const p = await G.makePerson(look, { size: tier >= 1 ? 1024 : 512 });
    p.setLevel(tier >= 1 ? 0 : 1);
    return new Pe(d, st, new G.Actor(p, 3), p, G, el);
  }
  private constructor(private d: Drive, private st: Stop, readonly ator: Actor, private p: Person, private G: Awaited<ReturnType<typeof gente>>, private el: HTMLElement) {
    const M = (this.m = medidas(d));
    this.porta = new Porta(d.truck.cab, M.vao);
    p.root.visible = false;
    p.root.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = true));
    d.scene.add(p.root);
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,.62)');
    g.addColorStop(0.55, 'rgba(0,0,0,.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    this.sombra = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.sombra.visible = false;
    d.scene.add(this.sombra);
    // um pega-mão de cada lado do vão: as duas mãos ficam na largura do ombro, paradas, enquanto a porta se mexe
    this.pegas = part((b) => {
      for (const z of [M.vao.z0 - PG, M.vao.z1 + PF]) {
        b.use(S.steel, 0x9aa1a6).cyl(0.0145, 0.86, 'y', PX, 1.98, z, 14, 0.005);
        for (const y of [1.58, 2.38]) b.cyl(0.011, 0.09, 'x', PX - 0.045, y, z, 10, 0.003);
      }
    }, 40, 0.003);
    d.truck.cab.add(this.pegas);
    // escada que desce de baixo da soleira quando a porta abre: o pé sempre tem onde pisar, em qualquer cavalo
    const top = M.piso - 0.08;
    this.escada = part((b) => {
      for (const g of [-1, 1]) b.use(S.steel, 0x3a3f43).box(0.022, top - M.degrau[1][1] + 0.05, 0.05, M.degrau[0][0] + 0.03, (M.degrau[1][1] - 0.05 - top) / 2, M.z + g * 0.3, 0.006).box(0.17, 0.05, 0.018, M.degrau[0][0] + 0.09, M.degrau[1][1] - top - 0.025, M.z + g * 0.29, 0.005).box(0.17, 0.05, 0.018, M.degrau[0][0] + 0.09, M.degrau[0][1] - top - 0.025, M.z + g * 0.29, 0.005);
      for (const [x, y] of M.degrau) {
        b.use(S.steel, 0xb4bbbf).box(0.19, 0.026, 0.58, x + 0.095, y - top - 0.013, M.z, 0.006);
        b.fine(() => {
          b.use(S.worn, 0xd8b12c).box(0.022, 0.004, 0.56, x + 0.178, y - top + 0.001, M.z, 0.001);
          b.use(S.rubber, 0x25282a);
          for (let i = 0; i < 5; i++) b.box(0.014, 0.005, 0.52, x + 0.02 + i * 0.03, y - top + 0.001, M.z, 0.002);
        });
      }
    }, 40, 0.003);
    this.escada.position.y = top;
    this.escada.visible = false;
    d.truck.cab.add(this.escada);
    d.truck.root.updateWorldMatrix(true, true);
    d.carreta.root.updateWorldMatrix(true, true);
    for (const o of [d.truck.root, d.carreta.root]) {
      const inv = o.matrixWorld.clone().invert();
      const q = new THREE.Box3();
      o.traverseVisible((k) => {
        const h = k as THREE.Mesh;
        if (!h.isMesh || !h.geometry.attributes.position) return;
        h.geometry.computeBoundingBox();
        const w = h.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, h.matrixWorld));
        if (w.max.x - w.min.x < 4 && w.max.z - w.min.z < 20 && w.min.y < 2) q.union(w);
      });
      q.min.x = Math.max(-1.36, q.min.x);
      q.max.x = Math.min(1.36, q.max.x);
      if (!q.isEmpty()) this.caixas.push({ o, b: q });
    }
  }
  /** ponto da parada (ao longo, para fora do eixo) no mundo */
  static ponto(d: Drive, st: Stop, along: number, lat: number, out = new THREE.Vector3()): THREE.Vector3 {
    const O = new Float32Array(5);
    const s = st.s + along, l = lat * st.side;
    d.road.sample(s, O);
    return out.set(O[0] + Math.cos(O[3]) * l, d.road.ground(s, l, O[1]) + 0.012, O[2] - Math.sin(O[3]) * l);
  }
  chao(x: number, z: number): number {
    const { road } = this.d;
    road.project(x, z, this.st.s, this.pr);
    road.sample(this.pr.s, this.smp);
    return road.ground(this.pr.s, this.pr.lat, this.smp[1]) + 0.012;
  }
  /* ---------------- descer e subir ---------------- */
  desce(): void {
    prepara('passo', 'porta-abre', 'porta-fecha', 'mordida', 'mastiga', 'gole', 'talher', 'sopro');
    this.estado = 'desce';
    this.lado = null;
    this.t = 0;
    this.p.root.visible = true;
    this.pronto = this.bateu = this.abriu = false;
    this.ator.over = (q, m) => this.gesto(q, m);
    this.d.truck.cockpit.show(true);
    sfx.click();
  }
  sobe(): void {
    if (this.estado !== 'pe') return;
    this.fimPe();
    this.estado = 'sobe';
    this.lado = null;
    this.t = TEMPO;
    this.d.truck.cockpit.show(true);
    this.bateu = this.abriu = false;
    this.ator.play('parado');
    this.ator.over = (q, m) => this.gesto(q, m);
  }
  /** posição e pose na escada em função do tempo; de trás para a frente serve para subir */
  private gesto(q: Pose, m: Metrics): Pose {
    const { t, m: M, chaoL } = this;
    const { piso, z } = M;
    const [d1, d2] = M.degrau;
    const eixo = this.d.truck.cockpit.socket()!.eye;
    const FX = 0.15; // tornozelo atrás da ponta do pé
    const pe = 0.115;
    const fora = d2[0] + 0.3;
    const R = rota([[0, 0.98, piso, z], [2.1, 0.98, piso, z], [2.75, d1[0] + FX, d1[1], z], [3.4, d1[0] + FX, d1[1], z], [4.05, fora, chaoL, z], [9, fora, chaoL, z]], t, 0.08);
    const L = rota([[0, 1.0, piso, z], [2.55, 1.0, piso, z], [3.3, d2[0] + FX, d2[1], z], [3.85, d2[0] + FX, d2[1], z], [4.4, fora, chaoL, z], [9, fora, chaoL, z]], t, 0.08);
    const eu = rota([[0, 0.92, piso, z], [2.1, 1.02, piso, z], [2.8, d1[0] + 0.24, d1[1], z], [3.35, d2[0] + 0.28, d2[1], z], [4.05, fora + 0.05, chaoL, z], [9, fora + 0.05, chaoL, z]], t);
    // sai do banco: levanta, vira para dentro da cabine e chega na porta
    const k = ss(0.95, 2.1, t);
    const banco: V3 = [eixo[0], eixo[1] - this.olhoSentado, eixo[2] - 0.06];
    this.raiz = [banco[0] + (eu[0] - banco[0]) * k, banco[1] + (eu[1] - banco[1]) * k, banco[2] + (eu[2] - banco[2]) * k];
    const larga = ss(4.5, 5.2, t);
    this.giro = (-Math.PI / 2) * ss(0.95, 1.9, t) + Math.PI * ss(4.5, 5.6, t);
    const co = Math.cos(this.giro), si = Math.sin(this.giro);
    const dentro = (p: V3): V3 => {
      const x = p[0] - this.raiz[0], w = p[2] - this.raiz[2];
      return [x * co - w * si, p[1] - this.raiz[1], x * si + w * co];
    };
    const abaixa = ss(1.0, 1.6, t) * (1 - ss(2.3, 3.0, t));
    const esc: Pose = { ...this.G.standAt(m, this.ator.t, 3), hips: [0, -0.05 - 0.16 * abaixa, -0.06], hipR: [0.12, 0, 0], spine: [0.1 + 0.3 * abaixa, 0, 0], neck: [-0.05, 0, 0] };
    // de costas para fora: a esquerda do corpo aponta para a frente do caminhão
    const f = (p: V3, g: 1 | -1): Pose['fL'] => ({ at: dentro([p[0], p[1] + m.ankle, p[2] + g * pe]), yaw: -Math.PI / 2 - this.giro, tip: 0, knee: [g * 0.22, 0, 1] });
    esc.fL = f(L, 1);
    esc.fR = f(R, -1);
    const mao = (g: 1 | -1): HandP => {
      // escorrega pelo pega-mão conforme o corpo desce
      const y = Math.max(1.6, Math.min(2.42, this.raiz[1] + m.shoulder[1] - 0.06));
      const c = dentro([PX, y, g > 0 ? M.vao.z1 + PF : M.vao.z0 - PG]);
      return { at: c, dir: [-g * 0.3, 0.12, 0.95], palm: [-g * 0.95, 0, -0.3], elbow: [g * 0.8, -0.5, -0.4], curl: [0.4, 0.75, 0.8, 0.82, 0.84], fan: 0, hold: 1, bar: { c, t: [0, 1, 0], rim: 0.0145 } };
    };
    esc.L = mao(1);
    esc.R = mao(-1);
    const { mix, sitAt } = this.G;
    let o = k < 1 ? mix(sitAt(m), esc, k) : esc;
    if (larga > 0) o = mix(esc, q, larga);
    return o;
  }
  /* ---------------- joystick e câmera ---------------- */
  private comecaPe(): void {
    this.estado = 'pe';
    this.ator.over = null;
    this.ator.play('parado');
    this.joy = new Joystick(this.el, { zoneWidth: 0.5, zoneTop: 0.2, run: true, mouse: true });
    this.el.addEventListener('pointerdown', this.pd);
    this.el.addEventListener('pointermove', this.pm);
    this.el.addEventListener('pointerup', this.pu);
    this.el.addEventListener('pointercancel', this.pu);
  }
  private fimPe(): void {
    this.joy?.destroy();
    this.joy = null;
    this.arrasta = null;
    this.vel = 0;
    this.el.removeEventListener('pointerdown', this.pd);
    this.el.removeEventListener('pointermove', this.pm);
    this.el.removeEventListener('pointerup', this.pu);
    this.el.removeEventListener('pointercancel', this.pu);
  }
  private pd = (e: PointerEvent): void => {
    if (e.clientX - this.el.getBoundingClientRect().left > this.el.clientWidth * 0.5 && !this.arrasta) this.arrasta = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, d: 0 };
  };
  private pm = (e: PointerEvent): void => {
    const a = this.arrasta;
    if (!a || a.id !== e.pointerId) return;
    this.vira(e.clientX - a.x, e.clientY - a.y);
    a.d += Math.abs(e.clientX - a.x) + Math.abs(e.clientY - a.y);
    a.x = e.clientX;
    a.y = e.clientY;
  };
  /** arrasto da mira (px) */
  vira(dx: number, dy: number): void {
    this.cy -= dx * 0.0055;
    this.cp = Math.max(this.fps ? -0.95 : -0.12, Math.min(this.fps ? 0.9 : 0.75, this.cp + dy * (this.fps ? 0.0048 : 0.004)));
  }
  private pu = (e: PointerEvent): void => {
    const a = this.arrasta;
    if (a?.id !== e.pointerId) return;
    this.arrasta = null;
    if (e.type === 'pointerup' && a.d < 9 && e.timeStamp - a.t < 280) this.toque?.();
  };
  /* ---------------- quadro ---------------- */
  passo(dt: number): void {
    const { ator, p, d } = this;
    const T = d.truck.root;
    T.updateWorldMatrix(true, false);
    const ty = _e.setFromQuaternion(T.getWorldQuaternion(_q), 'YXZ').y;
    if (this.estado === 'desce' || this.estado === 'sobe') {
      const ida = this.estado === 'desce';
      // a porta abre antes de o corpo passar e fecha depois que ele saiu do arco dela
      const cheia = this.porta.passo(dt, this.t > 0.02 && this.t < 4.9 ? 1 : 0);
      this.escada.visible = this.porta.k > 0.02;
      this.escada.scale.y = Math.max(0.05, ss(0, 0.8, this.porta.k));
      const espera = (ida && this.t > 0.7 && this.t < 0.95 && !cheia) || (!ida && this.t > 4.2 && this.t < 4.85 && !cheia);
      if (!espera) this.t += ida ? dt : -dt;
      if (!this.bateu && ((ida && this.t > 4.95 && this.porta.k < 0.12) || (!ida && this.t < 0.1 && this.porta.k < 0.12))) {
        this.bateu = true;
        toca('porta-fecha', 0.9);
      }
      if (!this.abriu && this.porta.k > 0.03) (this.abriu = true), toca('porta-abre', 0.7);
      const at = this.portaChao;
      this.chaoL = T.worldToLocal(at).y;
      if (!this.pronto) {
        ator.over = null;
        ator.play('sentar', {}, true);
        this.olhoSentado = ator.rig.point('head').y + 0.1;
        ator.play('parado', {}, true);
        ator.over = (q, m) => this.gesto(q, m);
        this.pronto = true;
      }
      ator.update(dt);
      p.root.position.copy(T.localToWorld(_a.set(...this.raiz)));
      p.root.rotation.set(0, ty + this.giro, 0);
      this.pos.copy(p.root.position);
      this.yaw = ty + this.giro;
      this.sombra.visible = this.t > 3.7;
      if (ida && this.t >= TEMPO && this.porta.k === 0) {
        this.cy = ty + Math.PI;
        this.d.truck.cockpit.show(false);
        this.comecaPe();
      }
      if (!ida && this.t <= 0 && this.porta.passo(dt, 0)) {
        this.estado = 'dentro';
        this.d.truck.cockpit.show(false);
        p.root.visible = this.sombra.visible = false;
      }
    } else if (this.estado === 'pe') {
      this.anda(dt);
      ator.update(dt);
      p.root.position.copy(this.pos);
      p.root.rotation.set(0, this.yaw, 0);
      this.sombra.visible = p.root.visible;
      this.perto = null;
      let best = 1e9;
      for (const a of this.alvos) {
        const q = Math.hypot(a.p.x - this.pos.x, a.p.z - this.pos.z);
        if (q < a.r && q < best) {
          best = q;
          this.perto = a;
        }
      }
    }
    this.sombra.position.copy(p.root.position);
    this.sombra.position.y = (this.estado === 'pe' ? this.pos.y : this.chao(p.root.position.x, p.root.position.z)) + 0.012;
    p.root.updateMatrixWorld(true);
  }
  /** onde fica a porta do caminhão, no chão */
  get portaChao(): THREE.Vector3 {
    const v = this.d.truck.root.localToWorld(new THREE.Vector3(this.m.degrau[1][0] + 0.4, 0, this.m.z));
    v.y = this.chao(v.x, v.z);
    return v;
  }
  /** rumo da câmera, para onde a pessoa mira */
  get mirada(): number {
    return this.cy + Math.PI;
  }
  emPe(m: Metrics): Pose {
    return this.G.standAt(m, this.ator.t, 3);
  }
  /** cabe um objeto redondo aqui? no pátio, fora da pista, longe do caminhão, da parede e da bomba */
  cabe(p: THREE.Vector3, r: number): boolean {
    const { d, st } = this;
    for (const c of this.caixas) {
      const l = c.o.worldToLocal(_a.set(p.x, c.o.getWorldPosition(_b).y, p.z)), { min, max } = c.b;
      if (l.x > min.x - r - 0.12 && l.x < max.x + r + 0.12 && l.z > min.z - r - 0.12 && l.z < max.z + r + 0.12) return false;
    }
    if (d.lugar.solids.hit(p.x, p.z, r, st.s, this.bate)) return false;
    d.road.project(p.x, p.z, st.s, this.pr);
    const lat = this.pr.lat * st.side;
    return Math.abs(this.pr.s - st.s) < (st.half ?? 45) - 5 && lat > HALF + 2.6 && lat < HALF + (st.deep ?? 32) - 2;
  }
  private segue(dt: number): void {
    const g = this.guia!, fim = g.pts.length === 1, a = g.pts[0];
    g.t = (g.t ?? 0) + dt;
    const l = a ? Math.hypot(a.x - this.pos.x, a.z - this.pos.z) : 0;
    // travou em alguma coisa: chega assim mesmo
    if (a && g.t > 7) this.pos.copy(a), g.pts.shift();
    else if (a && l > (fim ? 0.015 : 0.12)) {
      const v = Math.min(1.35, fim ? 0.25 + l * 2.6 : 1.35);
      this.vel += (v - this.vel) * Math.min(1, dt * 9);
      const n = Math.min(l, this.vel * dt);
      this.pos.x += ((a.x - this.pos.x) / l) * n;
      this.pos.z += ((a.z - this.pos.z) / l) * n;
      const q = (l > 0.28 ? Math.atan2(a.x - this.pos.x, a.z - this.pos.z) : g.yaw) - this.yaw;
      this.yaw += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 8);
    } else if (a) g.pts.shift();
    else {
      this.vel = 0;
      const q = g.yaw - this.yaw, e = Math.atan2(Math.sin(q), Math.cos(q));
      this.yaw += Math.sign(e) * Math.min(Math.abs(e), dt * (1.2 + Math.abs(e) * 5));
      if (Math.abs(e) < 0.02) this.guia = null;
    }
    if (this.vel > 0.12) this.ator.play('andar', { speed: this.vel });
    else this.ator.play('parado');
    this.pos.y += (this.chao(this.pos.x, this.pos.z) - this.pos.y) * Math.min(1, dt * 14);
  }
  private anda(dt: number): void {
    if (this.travado) return;
    if (this.guia) return this.segue(dt);
    const e = this.empurra;
    const j = e ? { x: e.x, y: e.y, mag: Math.hypot(e.x, e.y), run: false } : (this.joy?.read() ?? { x: 0, y: 0, mag: 0, run: false });
    const alvo = j.mag > 0.05 ? Math.min(1, j.mag) * (j.run ? 2.7 : 1.55) : 0;
    this.vel += (alvo - this.vel) * Math.min(1, dt * 8);
    if (this.fps) {
      // anda para onde o dedo manda sem virar a mira
      this.yaw = this.cy + Math.PI;
      const a = this.yaw + Math.atan2(-j.x, -j.y), v = this.vel * dt;
      this.pos.x += Math.sin(a) * v;
      this.pos.z += Math.cos(a) * v;
      this.barra(this.pos, 0.4);
      this.pos.y += (this.chao(this.pos.x, this.pos.z) - this.pos.y) * Math.min(1, dt * 14);
      this.pisa(dt);
      return;
    }
    if (j.mag > 0.05) {
      // para cima no joystick = para longe da câmera
      let q = this.cy + Math.PI + Math.atan2(-j.x, -j.y) - this.yaw;
      q = Math.atan2(Math.sin(q), Math.cos(q));
      this.yaw += q * Math.min(1, dt * 9);
      // a câmera vai se pondo atrás, devagar
      if (!this.arrasta) {
        let c = this.yaw + Math.PI - this.cy;
        c = Math.atan2(Math.sin(c), Math.cos(c));
        this.cy += c * Math.min(1, dt * 0.7) * Math.max(0, Math.cos(c * 0.5));
      }
    }
    if (this.vel > 0.12) this.ator.play('andar', { speed: this.vel });
    else this.ator.play('parado');
    if (this.vel > 0.02) {
      this.pos.x += Math.sin(this.yaw) * this.vel * dt;
      this.pos.z += Math.cos(this.yaw) * this.vel * dt;
    }
    this.pisa(dt);
    this.barra(this.pos, 0.34);
    this.pos.y += (this.chao(this.pos.x, this.pos.z) - this.pos.y) * Math.min(1, dt * 14);
  }
  private anda1 = 0;
  /** som do passo: um a cada 74 cm de chão */
  private pisa(dt: number): void {
    if (this.vel < 0.25) return void (this.anda1 = 0.5);
    if ((this.anda1 += this.vel * dt) < 0.74) return;
    this.anda1 = 0;
    toca('passo', Math.min(0.55, 0.22 + this.vel * 0.12));
  }
  /** empurra para fora de parede, bomba e caminhão; não deixa sair do pátio nem pisar na rodovia */
  private barra(p: THREE.Vector3, r: number): void {
    const { d, st, bate } = this;
    for (let i = 0; i < 2; i++) {
      for (const c of this.caixas) {
        const l = c.o.worldToLocal(_a.set(p.x, c.o.getWorldPosition(_b).y, p.z));
        const { min, max } = c.b;
        if (l.x < min.x - r || l.x > max.x + r || l.z < min.z - r || l.z > max.z + r) continue;
        const e = [l.x - (min.x - r), max.x + r - l.x, l.z - (min.z - r), max.z + r - l.z];
        const k = e.indexOf(Math.min(...e));
        if (k === 0) l.x = min.x - r;
        else if (k === 1) l.x = max.x + r;
        else if (k === 2) l.z = min.z - r;
        else l.z = max.z + r;
        c.o.localToWorld(l);
        p.x = l.x;
        p.z = l.z;
      }
      for (const q of this.pedras) {
        const l = Math.hypot(p.x - q.x, p.z - q.z), m = q.r + r * 0.7;
        if (l < m && l > 1e-4) (p.x += ((p.x - q.x) / l) * (m - l)), (p.z += ((p.z - q.z) / l) * (m - l));
      }
      if (d.lugar.solids.hit(p.x, p.z, r, st.s, bate)) {
        p.x += bate.nx * bate.d;
        p.z += bate.nz * bate.d;
      }
    }
    d.road.project(p.x, p.z, st.s, this.pr);
    const meia = (st.half ?? 45) - 5, fundo = HALF + (st.deep ?? 32) - 2;
    const s = Math.max(st.s - meia, Math.min(st.s + meia, this.pr.s));
    const lat = this.pr.lat * st.side;
    const l = Math.max(HALF + 2.6, Math.min(fundo, lat));
    if (s !== this.pr.s || l !== lat) {
      Pe.ponto(d, st, s - st.s, l, _a);
      p.x = _a.x;
      p.z = _a.z;
    }
  }
  private tapa(q: THREE.Vector3): boolean {
    for (const c of this.caixas) {
      const l = c.o.worldToLocal(q.clone());
      if (l.x > c.b.min.x - 0.2 && l.x < c.b.max.x + 0.2 && l.z > c.b.min.z - 0.2 && l.z < c.b.max.z + 0.2 && l.y < c.b.max.y + 0.2) return true;
    }
    return this.d.lugar.solids.hit(q.x, q.z, 0.2, this.st.s, this.bate);
  }
  /** de onde se vê a pessoa descer sem a câmera cair dentro da carreta da vaga ao lado (escolhido uma vez por descida) */
  private lado: THREE.Vector3 | null = null;
  private livre(): THREE.Vector3 {
    if (this.lado) return this.lado;
    const T = this.d.truck.root;
    const z = this.m.z;
    const tenta: [number, number, number][] = [[4.5, 1.95, z - 2.5], [3.4, 1.95, z - 2.7], [2.6, 2.0, z - 2.9], [3.2, 2.1, z + 5.2], [2.2, 2.2, z + 5.6], [1.9, 2.3, z - 3]];
    const q = new THREE.Vector3();
    const bom = tenta.find(([x, y, w]) => {
      for (const k of [1, 0.75, 0.5]) {
        T.localToWorld(q.set(1.5 + (x - 1.5) * k, y, z + (w - z) * k));
        if (this.d.lugar.solids.hit(q.x, q.z, 0.45, this.st.s, this.bate)) return false;
      }
      return true;
    });
    return (this.lado = new THREE.Vector3(...(bom ?? tenta[tenta.length - 1])));
  }
  /** câmera: de fora da cabine enquanto desce; depois, atrás dos ombros */
  readonly olho = {
    fov: 50,
    near: 0.12,
    cam: (c: THREE.PerspectiveCamera, dt: number): void => {
      if (this.estado === 'pe' && this.fps) {
        c.position.set(this.pos.x, this.pos.y + 1.64 + Math.sin(this.anda1 * 8.5) * 0.012 * Math.min(1, this.vel), this.pos.z);
        c.rotation.set(-this.cp, this.cy, 0, 'YXZ');
        this.camP.copy(c.position);
        this.camA.copy(c.position).add(_a.set(-Math.sin(this.cy), 0, -Math.cos(this.cy)));
        c.updateMatrixWorld(true);
        this.depois?.(c, dt);
        return;
      }
      if (this.estado === 'pe') {
        const ch = _a.copy(this.pos);
        ch.y += this.altura;
        this.omb += (this.ombro - this.omb) * Math.min(1, dt * 2.5);
        ch.x += Math.cos(this.cy) * this.omb;
        ch.z -= Math.sin(this.cy) * this.omb;
        const cp = Math.cos(this.cp);
        const v = _b.set(Math.sin(this.cy) * cp, Math.sin(this.cp), Math.cos(this.cy) * cp);
        let livre = 3.4;
        const q = new THREE.Vector3();
        for (let k = 0.8; k <= 3.4; k += 0.35)
          if (this.tapa(q.copy(ch).addScaledVector(v, k))) {
            livre = Math.max(0.9, k - 0.45);
            break;
          }
        this.dist += (livre - this.dist) * Math.min(1, dt * (livre < this.dist ? 14 : 3));
        const go = q.copy(ch).addScaledVector(v, this.dist);
        go.y = Math.max(go.y, this.chao(go.x, go.z) + 0.3);
        const k = dt ? 1 - Math.exp(-dt * 12) : 1;
        this.camP.lerp(go, k);
        this.camA.lerp(ch, k);
      } else {
        const T = this.d.truck.root;
        const e = ss(3.4, 5.6, this.t);
        const a = T.localToWorld(this.livre().clone().add(_a.set(-0.2 * e, -0.25 * e, -0.6 * e)));
        const b = T.localToWorld(new THREE.Vector3(1.0 + 0.5 * e, 1.75 - 0.6 * e, this.m.z));
        const k = dt && this.camP.distanceToSquared(a) < 60 ? 1 - Math.exp(-dt * 5) : 1;
        this.camP.lerp(a, k);
        this.camA.lerp(b, k);
      }
      c.position.copy(this.camP);
      c.lookAt(this.camA);
    },
  };
  /** põe de pé num lugar (saiu da loja) */
  poe(p: THREE.Vector3, yaw: number): void {
    this.pos.copy(p);
    this.pos.y = this.chao(p.x, p.z);
    this.yaw = yaw;
    this.cy = yaw + Math.PI;
    this.vel = 0;
    this.olho.cam(this.d.camera, 0);
  }
  some(sim: boolean): void {
    this.p.root.visible = !sim;
    this.sombra.visible = !sim;
    if (sim) this.fimPe();
    else if (!this.joy) this.comecaPe();
  }
  dispose(): void {
    this.fimPe();
    this.porta.fecha();
    for (const q of [this.pegas, this.escada]) {
      q.removeFromParent();
      q.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.p.root.removeFromParent();
    this.p.dispose();
    this.sombra.removeFromParent();
    this.sombra.geometry.dispose();
    const m = this.sombra.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.dispose();
  }
}
/** medidas da porta e da escada deste modelo de cavalo */
export function medidas(d: Drive): Medidas {
  const { inner } = d.truck.kit().def as unknown as { inner: { floor: number; roof: number; back: number; dash: number } };
  const eye = d.truck.cockpit.socket()!.eye;
  const z0 = eye[2] - 0.12, z1 = Math.min(inner.dash + 0.05, z0 + 1.02);
  return { vao: { z0, z1, y0: inner.floor - 0.06, y1: Math.min(inner.roof - 0.42, inner.floor + 2.0), x: 0.98 }, piso: inner.floor, degrau: [[1.27, 0.9], [1.29, 0.48]], z: (z0 + z1) / 2 - 0.05 };
}
