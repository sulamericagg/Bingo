/* ============================================================
 *  BLOOP PINK — cliente de perto, do outro lado do balcão: retrato nítido (sem contorno de papel),
 *  dois braços de verdade apoiados no tampo, e um deles estica para entregar o cartão, o celular
 *  ou as notas. Vive no espaço do móvel do caixa (cliente em +z, atendente em −z).
 * ============================================================ */
import * as THREE from 'three';
import { FEET_K, paperBodyColor, paperPortrait, R_K, type PaperSpec } from '../../3d/paper/paperAvatar';
import type { Kit } from './mats';
import { Builder, rbox } from './shapes';

export type Mao = 'card' | 'old' | 'pix' | 'cash' | null;
const R = 0.4;
const BASE = 0.56;
const L1 = 0.27;
const L2 = 0.27;
const _d = new THREE.Vector3();
const _e = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

interface Arm {
  side: number;
  up: THREE.Mesh;
  fore: THREE.Mesh;
  hand: THREE.Group;
  sh: THREE.Vector3;
  p: THREE.Vector3;
}
export class ClienteBalcao {
  readonly group = new THREE.Group();
  private quad: THREE.Mesh;
  private tex: THREE.CanvasTexture;
  private arms: Arm[] = [];
  private props = new Map<string, THREE.Object3D>();
  private hold: Mao = null;
  private k = 0;
  private t = Math.random() * 9;
  private blink = 1.5;
  private frame = -1;
  private happyT = 0;
  /** o jogador pegou o que estava na mão */
  taken = false;
  constructor(
    kit: Kit,
    spec: PaperSpec,
    private depth: number,
  ) {
    this.tex = new THREE.CanvasTexture(paperPortrait(spec));
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.tex.repeat.set(1 / 3, 1);
    const S = R / R_K;
    const g = new THREE.PlaneGeometry(S, S).translate(0, S * (FEET_K - 0.5) - R * 1.04, 0);
    this.quad = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, alphaTest: 0.02, toneMapped: false }));
    this.quad.position.set(-0.06, BASE + R * 1.04, depth / 2 + 0.4);
    this.quad.renderOrder = 2;
    this.group.add(this.quad);
    const col = paperBodyColor(spec);
    const skin = kit.plain('braco' + col, col, 0.55, 0, { envK: 0.5 });
    const seg = (r0: number, r1: number, l: number) => {
      const b = new THREE.CylinderGeometry(r1, r0, l, 14, 1, true).translate(0, l / 2, 0);
      const m = new THREE.Mesh(b, skin);
      const j = new THREE.Mesh(new THREE.SphereGeometry(r1, 14, 10), skin);
      j.position.y = l;
      m.add(j);
      return m;
    };
    for (const side of [-1, 1]) {
      const hand = this.hand(skin, side);
      const a: Arm = { side, up: seg(0.046, 0.04, L1), fore: seg(0.04, 0.034, L2), hand, sh: new THREE.Vector3(-0.06 + side * R * 0.86, BASE + R * 0.86, depth / 2 + 0.36), p: this.rest(side) };
      this.arms.push(a);
      this.group.add(a.up, a.fore, a.hand);
    }
    this.makeProps(kit);
    this.pose();
  }
  /** mão gordinha: palma, três dedos fechando para baixo e polegar (dedos para −z, dorso para +y) */
  private hand(skin: THREE.Material, side: number): THREE.Group {
    const b = new Builder();
    b.add(new THREE.SphereGeometry(0.05, 18, 14), skin, 0, 0, 0, 0, 0, 0, 1, 0.66, 1.08);
    for (let i = -1; i <= 1; i++) {
      const l = i ? 0.03 : 0.036;
      b.add(new THREE.CapsuleGeometry(0.0155, l, 5, 10).rotateX(Math.PI / 2), skin, i * 0.029, 0.004, -0.058, -0.22, i * -0.12, 0);
      b.add(new THREE.CapsuleGeometry(0.0145, 0.018, 5, 10).rotateX(Math.PI / 2), skin, i * 0.032, -0.008, -0.088, -0.75, i * -0.1, 0);
    }
    b.add(new THREE.CapsuleGeometry(0.0165, 0.03, 5, 10).rotateX(Math.PI / 2), skin, -side * 0.05, -0.006, -0.03, 0, side * 0.55, 0);
    const g = new THREE.Group();
    g.add(b.build({ shadow: true }));
    return g;
  }
  private mk(k: string, f: (b: Builder) => void): void {
    const b = new Builder();
    f(b);
    const g = new THREE.Group();
    g.add(b.build({ shadow: true }));
    g.visible = false;
    // preso entre o polegar e os dedos, saindo da ponta da mão
    g.position.set(0.006, 0.018, -0.125);
    g.rotation.x = 0.1;
    this.arms[0].hand.add(g);
    this.props.set(k, g);
  }
  /** as notas que o cliente dá, em leque */
  notes(kit: Kit, cols: string[]): void {
    const l = cols.length ? cols.slice(0, 4) : ['#f0c040'];
    this.mk('cash', (b) =>
      l.forEach((c, i) => {
        const a = (i - (l.length - 1) / 2) * 0.24;
        b.add(rbox(0.082, 0.0016, 0.18, 0, 1), kit.plain('nota' + c, c, 0.85), Math.sin(a) * -0.05, i * 0.002, 0, 0, a);
        b.add(new THREE.CylinderGeometry(0.024, 0.024, 0.0006, 18), kit.plain('notaMeio', '#fbf8ee', 0.9), Math.sin(a) * -0.05, i * 0.002 + 0.0011, -0.01, 0, a);
      }),
    );
  }
  private makeProps(kit: Kit): void {
    const mk = this.mk.bind(this);
    const gold = kit.plain('chipCartao', '#e2bf62', 0.3, 0.8, { envK: 1 });
    const white = kit.plain('cartaoNum', '#eef3fa', 0.5);
    mk('card', (b) => {
      b.add(rbox(0.105, 0.003, 0.164, 0.0014, 1), kit.plain('cartao', '#123a80', 0.5, 0, { envK: 0.35 }), 0, 0, 0);
      b.add(rbox(0.024, 0.002, 0.03, 0.0008, 1), gold, -0.014, 0.0022, -0.036);
      for (let i = 0; i < 4; i++) b.add(rbox(0.009, 0.001, 0.026, 0, 1), white, 0.024, 0.0022, -0.054 + i * 0.034);
    });
    mk('old', (b) => {
      b.add(rbox(0.105, 0.003, 0.164, 0.0014, 1), kit.plain('cartaoVelho', '#6b4218', 0.5, 0, { envK: 0.35 }), 0, 0, 0);
      b.add(rbox(0.026, 0.001, 0.164, 0, 1), kit.plain('tarja', '#17120d', 0.4), -0.03, 0.0022, 0);
      for (let i = 0; i < 4; i++) b.add(rbox(0.009, 0.001, 0.026, 0, 1), white, 0.028, 0.0022, -0.054 + i * 0.034);
    });
    mk('pix', (b) => {
      b.add(rbox(0.094, 0.011, 0.19, 0.005, 2), kit.plain('fone', '#16191e', 0.3, 0.3, { envK: 1 }), 0, 0, 0);
      b.add(rbox(0.083, 0.001, 0.175, 0, 1), kit.plain('foneTela', '#bff3ea', 0.3, 0, { emissive: '#a9efe4', ei: 0.7 }), 0, 0.0056, 0);
      const teal = kit.plain('fonePix', '#14806f', 0.5, 0, { emissive: '#14806f', ei: 0.5 });
      for (const [x, z] of [[0, -0.017], [0, 0.017], [-0.017, 0], [0.017, 0]]) b.add(rbox(0.017, 0.001, 0.017, 0, 1), teal, x, 0.0064, z, 0, Math.PI / 4);
    });
  }
  private rest(side: number): THREE.Vector3 {
    return new THREE.Vector3(-0.06 + side * 0.2, 1.005, this.depth / 2 - 0.045);
  }
  give(h: Mao): void {
    this.hold = h;
    this.taken = false;
    for (const [k, g] of this.props) if (h) g.visible = k === h;
  }
  smile(): void {
    this.happyT = 1.2;
  }
  /** ponta do que está na mão (mundo) */
  tip(out: THREE.Vector3): THREE.Vector3 {
    return this.arms[0].hand.localToWorld(out.set(0.006, 0.02, -0.125));
  }
  private pose(): void {
    const e = this.k * this.k * (3 - 2 * this.k);
    for (const a of this.arms) {
      const rest = this.rest(a.side);
      const out = a.side < 0 ? e : 0;
      a.p.copy(rest);
      a.p.x += (-0.09 - rest.x) * out;
      a.p.y += 0.16 * out + Math.sin(e * Math.PI) * 0.05 + Math.sin(this.t * 1.7 + a.side) * 0.003;
      a.p.z += (0.02 - rest.z) * out;
      // cotovelo por dois ossos, dobrando para fora e para baixo
      _w.set(a.p.x, a.p.y, a.p.z + 0.045);
      _d.copy(_w).sub(a.sh);
      const D = Math.min(L1 + L2 - 0.002, _d.length());
      _d.normalize();
      const q = (L1 * L1 - L2 * L2 + D * D) / (2 * D);
      const h = Math.sqrt(Math.max(0, L1 * L1 - q * q));
      _e.set(a.side * 0.9, -0.55, 0);
      _e.addScaledVector(_d, -_e.dot(_d)).normalize();
      const el = _e.multiplyScalar(h).addScaledVector(_d, q).add(a.sh);
      a.up.position.copy(a.sh);
      a.up.quaternion.setFromUnitVectors(UP, _d.copy(el).sub(a.sh).normalize());
      a.fore.position.copy(el);
      const len = _d.copy(_w).sub(el).length();
      a.fore.quaternion.setFromUnitVectors(UP, _d.normalize());
      a.fore.scale.y = len / L2;
      a.hand.position.copy(a.p);
      a.hand.rotation.set(out * 0.12, a.side * -0.16 * (1 - out) + out * 0.1, 0);
    }
  }
  update(dt: number, cam: THREE.Camera): void {
    this.t += dt;
    const want = this.hold ? 1 : 0;
    this.k = Math.max(0, Math.min(1, this.k + Math.sign(want - this.k) * Math.min(Math.abs(want - this.k), dt / 0.45)));
    if (!this.hold && this.k < 0.05) for (const g of this.props.values()) g.visible = false;
    if (this.hold) this.props.get(this.hold)!.visible = !this.taken;
    // rosto virado para a câmera, respirando e piscando
    this.group.updateWorldMatrix(true, false);
    this.group.getWorldQuaternion(_q).invert();
    this.quad.quaternion.copy(_q).multiply(cam.quaternion);
    const br = Math.sin(this.t * 2.1) * 0.008;
    this.quad.scale.set(1 - br, 1 + br, 1);
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.8 + Math.random() * 2.4;
    this.happyT -= dt;
    const f = this.happyT > 0 ? 2 : this.blink < 0 ? 1 : 0;
    if (f !== this.frame) {
      this.frame = f;
      this.tex.offset.x = f / 3;
    }
    this.pose();
  }
  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    (this.quad.material as THREE.Material).dispose();
    this.tex.dispose();
  }
}
