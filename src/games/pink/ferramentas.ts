/* ============================================================
 *  FERRAMENTAS NA MÃO — vassoura, esfregão e rolo de pintura em 3D, com luvas e mangas.
 *  A cabeça encosta DE VERDADE na parede/chão mirado: o cabo vai da mão até o ponto tocado, a
 *  cabeça acompanha a superfície e o gesto (varrer, esfregar em círculo, rolar para cima e para
 *  baixo) é o que limpa/pinta — quem usa lê `tip` e aplica ali. Respingos e poeira num só desenho.
 * ============================================================ */
import * as THREE from 'three';
import type { Kit } from './mats';
import { Builder, rbox } from './shapes';

export type ToolKind = 'broom' | 'mop' | 'roller';
export interface ToolTarget {
  p: THREE.Vector3;
  n: THREE.Vector3;
}
interface Tool {
  g: THREE.Group;
  /** cabo de 1 m (esticado até a mão) */
  pole: THREE.Object3D;
  head: THREE.Object3D;
  /** pano/cerdas que dobram com o gesto */
  soft?: THREE.Object3D;
  roll?: THREE.Object3D;
}
const Y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const DROPS = 44;

export class MaoFerramenta {
  readonly root = new THREE.Group();
  readonly drops: THREE.InstancedMesh;
  /** onde a cabeça está tocando agora (mundo) */
  readonly tip = new THREE.Vector3();
  kind: ToolKind | null = null;
  private tools = new Map<ToolKind, Tool>();
  private hands: { g: THREE.Object3D; arm: THREE.Object3D }[] = [];
  private paintM: THREE.MeshStandardMaterial;
  private T = new THREE.Vector3(0.16, -0.05, -0.95);
  private N = new THREE.Vector3(0, 0, 1);
  private t = 0;
  private walk = 0;
  private press = 0;
  private lx = 0;
  private ly = 0;
  private show = 0;
  private dp: { p: THREE.Vector3; v: THREE.Vector3; life: number; s: number; g: number }[] = [];
  private next = 0;
  private lastS = 0;

  constructor(private kit: Kit) {
    this.paintM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, envMap: kit.env, envMapIntensity: 0.6 });
    for (let i = 0; i < 2; i++) this.hands.push(this.hand(i));
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.35, envMap: kit.env }), DROPS);
    this.drops.frustumCulled = false;
    this.drops.castShadow = false;
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < DROPS; i++) {
      this.drops.setMatrixAt(i, _m);
      this.drops.setColorAt(i, new THREE.Color('#ffffff'));
      this.dp.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0, g: 9 });
    }
    this.root.visible = false;
  }

  /** luva de borracha segurando o cabo (eixo Y = cabo) e a manga que sai do quadro */
  private hand(i: number): { g: THREE.Object3D; arm: THREE.Object3D } {
    const k = this.kit;
    const glove = k.plain('luva', '#f2b92e', 0.42, 0, { envK: 0.9 });
    const sleeve = k.surf('manga', 'fabric', { color: '#3f5f86', rough: 0.95 });
    const s = i ? -1 : 1;
    const b = new Builder();
    b.add(rbox(0.05, 0.088, 0.075, 0.022, 3), glove, s * 0.034, 0, 0.004);
    for (let f = 0; f < 4; f++) {
      const y = -0.033 + f * 0.022;
      const r = 0.0118 - Math.abs(f - 1.5) * 0.0006;
      b.add(new THREE.CapsuleGeometry(r, 0.034, 4, 10), glove, s * 0.016, y, -0.03, 0, 0, Math.PI / 2 + s * 0.12);
      b.add(new THREE.CapsuleGeometry(r * 0.96, 0.026, 4, 10), glove, s * -0.018, y, -0.016, Math.PI / 2 - 0.25, 0, s * 0.35);
    }
    b.add(new THREE.CapsuleGeometry(0.0135, 0.04, 4, 10), glove, s * -0.004, 0.045, 0.026, 0.3, 0, s * 1.15);
    const g = b.build();
    const c = new Builder();
    c.add(new THREE.CylinderGeometry(0.038, 0.046, 0.1, 18), glove, 0, 0.05, 0);
    c.add(new THREE.TorusGeometry(0.046, 0.007, 8, 20), glove, 0, 0.1, 0, Math.PI / 2);
    c.add(new THREE.CylinderGeometry(0.052, 0.075, 0.62, 18), sleeve, 0, 0.4, 0);
    const arm = c.build();
    this.root.add(g, arm);
    return { g, arm };
  }

  private make(kind: ToolKind): Tool {
    const k = this.kit;
    const g = new THREE.Group();
    const wood = k.surf('hammerWood', 'wood', { rough: 0.7, color: '#c8905a' });
    const p = new Builder();
    const poleM = kind === 'broom' ? wood : kind === 'mop' ? k.plain('caboAzul', '#2f77b8', 0.35, 0.2, { envK: 1 }) : k.plain('caboAlu', '#c3c8cc', 0.32, 0.85, { envK: 1.1 });
    p.add(new THREE.CylinderGeometry(0.0135, 0.0135, 1, 14), poleM, 0, 0.5, 0);
    const pole = p.build();
    const head = new THREE.Group();
    const h = new Builder();
    let soft: THREE.Object3D | undefined;
    let roll: THREE.Object3D | undefined;
    // cabeça: +Y = para longe da superfície, X = largura
    if (kind === 'broom') {
      h.add(rbox(0.34, 0.05, 0.07, 0.016, 3), k.plain('vassCorpo', '#c23b2e', 0.45), 0, 0.125, 0);
      h.add(new THREE.CylinderGeometry(0.02, 0.026, 0.07, 14), k.plain('vassCorpo', '#c23b2e', 0.45), 0, 0.17, 0);
      const s = new Builder();
      const straw = [k.plain('palha1', '#d9a94e', 0.95), k.plain('palha2', '#c08c38', 0.95), k.plain('palha3', '#e6bf6e', 0.95)];
      for (let r = 0; r < 4; r++)
        for (let i = 0; i < 17; i++) {
          const x = (i - 8) * 0.0195;
          const z = (r - 1.5) * 0.017;
          const l = 0.105 + ((i * 7 + r * 5) % 5) * 0.003;
          s.add(new THREE.CylinderGeometry(0.0062, 0.0098, l, 5), straw[(i * 3 + r) % 3], x * 1.06, 0.105 - l / 2, z * 1.25, z * 3.2, 0, -x * 0.55);
        }
      soft = s.build();
    } else if (kind === 'mop') {
      const base = k.plain('mopBase', '#e8ecef', 0.4);
      h.add(rbox(0.32, 0.022, 0.1, 0.01, 3), base, 0, 0.05, 0);
      h.add(rbox(0.05, 0.04, 0.05, 0.012, 2), k.plain('caboAzul', '#2f77b8', 0.35, 0.2), 0, 0.075, 0);
      const s = new Builder();
      const cloth = k.surf('panoMop', 'fabric', { color: '#f3f1ea', rough: 1 });
      const cloth2 = k.surf('panoMop2', 'fabric', { color: '#9fd0ea', rough: 1 });
      s.add(rbox(0.33, 0.03, 0.115, 0.013, 3), cloth, 0, 0.026, 0);
      // franja grossa de algodão em volta
      for (let i = 0; i < 30; i++) {
        const side = i < 15 ? 1 : -1;
        const x = ((i % 15) - 7) * 0.0225;
        s.add(new THREE.CapsuleGeometry(0.0105, 0.05, 3, 7), i % 4 ? cloth : cloth2, x, 0.014, side * (0.066 + (i % 3) * 0.004), side * 1.25, 0, ((i * 37) % 7) * 0.05 - 0.15);
      }
      soft = s.build();
    } else {
      const metal = k.plain('caboAlu', '#c3c8cc', 0.32, 0.85, { envK: 1.1 });
      // garfo de arame do rolo
      h.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.13, 8), metal, 0.075, 0.13, 0, 0, 0, Math.PI / 2);
      h.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.1, 8), metal, 0.14, 0.084, 0);
      h.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.03, 8), metal, 0.127, 0.036, 0, 0, 0, Math.PI / 2);
      h.add(new THREE.CylinderGeometry(0.0165, 0.02, 0.07, 14), k.plain('luvaCabo', '#d8412f', 0.5), 0, 0.15, 0);
      roll = new THREE.Group();
      const nap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.23, 22, 1).rotateZ(Math.PI / 2), this.paintM);
      roll.add(nap);
      const e = new Builder();
      for (const s of [-1, 1]) e.add(new THREE.CylinderGeometry(0.024, 0.024, 0.006, 18), k.plain('mopBase', '#e8ecef', 0.4), s * 0.117, 0, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) e.add(rbox(0.2, 0.004, 0.006, 0.0015, 1), k.plain('mopBase', '#e8ecef', 0.4), 0, Math.cos(i * 1.257) * 0.02, Math.sin(i * 1.257) * 0.02);
      roll.add(e.build());
      roll.position.y = 0.036;
      head.add(roll);
    }
    if (soft) head.add(soft);
    head.add(h.build());
    g.add(pole, head);
    g.traverse((o) => ((o as THREE.Mesh).castShadow = false));
    this.root.add(g);
    return { g, pole, head, soft, roll };
  }

  set(kind: ToolKind | null, paint?: string): void {
    if (paint) this.paintM.color.set(paint);
    if (kind === this.kind) return;
    if (kind && !this.kind) this.show = 0;
    this.kind = kind;
    if (kind && !this.tools.has(kind)) this.tools.set(kind, this.make(kind));
    for (const [k, t] of this.tools) t.g.visible = k === kind;
    if (kind) this.press = 0;
  }

  /** `using`: botão segurado e há o que fazer. `look` = giro da câmera no quadro */
  update(dt: number, cam: THREE.Camera, speed: number, target: ToolTarget | null, using: boolean, lookX = 0, lookY = 0, visible = true): void {
    this.moveDrops(dt);
    const tool = this.kind ? this.tools.get(this.kind) : undefined;
    this.root.visible = !!tool && visible;
    if (!tool || !visible) return;
    this.t += dt;
    this.show = Math.min(1, this.show + dt * 4);
    this.walk += dt * (5.2 + speed * 5) * (speed > 0.04 ? 1 : 0);
    const f = (r: number) => 1 - Math.exp(-dt * r);
    this.press += ((using && target ? 1 : 0) - this.press) * f(12);
    this.lx += (Math.max(-0.05, Math.min(0.05, -lookX * 0.8)) - this.lx) * f(10);
    this.ly += (Math.max(-0.05, Math.min(0.05, lookY * 0.8)) - this.ly) * f(10);
    const kind = this.kind!;
    const w = this.t * (kind === 'broom' ? 5.2 : kind === 'mop' ? 8.5 : 4.4);
    // alvo no espaço da câmera
    cam.updateMatrixWorld();
    _m.copy(cam.matrixWorld).invert();
    if (target) {
      const n = target.n;
      // eixos da superfície: "lado" da tela e "para longe"
      _a.setFromMatrixColumn(cam.matrixWorld, 0).addScaledVector(n, -_a.dot(n)).normalize();
      _b.crossVectors(n, _a).normalize();
      if (_b.y < 0 && Math.abs(n.y) < 0.5) _b.negate();
      this.tip.copy(target.p);
      const P = this.press;
      if (kind === 'broom') this.tip.addScaledVector(_a, Math.sin(w) * 0.26 * P).addScaledVector(n, Math.max(0, -Math.cos(w)) * 0.05 * P);
      else if (kind === 'mop') this.tip.addScaledVector(_a, Math.sin(w) * 0.17 * P).addScaledVector(_b, Math.sin(w * 2) * 0.07 * P);
      else this.tip.addScaledVector(_b, Math.sin(w) * 0.3 * P).addScaledVector(_a, Math.sin(w * 0.31) * 0.06 * P);
      _c.copy(this.tip).addScaledVector(n, 0.2 * (1 - P)).applyMatrix4(_m);
      this.T.lerp(_c, f(P > 0.4 ? 26 : 11));
      _c.copy(n).transformDirection(_m);
      this.N.lerp(_c, f(14)).normalize();
      if (tool.roll) {
        const s = Math.sin(w) * 0.3 * P;
        tool.roll.rotation.x += (s - this.lastS) / 0.034;
        this.lastS = s;
      }
      if (tool.soft) tool.soft.rotation.set(0, 0, (kind === 'broom' ? -Math.cos(w) * 0.3 : -Math.cos(w) * 0.05) * P);
    } else {
      // parada: cabeça à vista na frente, balançando com o passo
      const sp = speed;
      _c.set(0.2 + this.lx + Math.sin(this.walk) * 0.02 * sp, 0.0 + this.ly - Math.abs(Math.cos(this.walk)) * 0.03 * sp + Math.sin(this.t * 1.7) * 0.006, -0.92);
      this.T.lerp(_c, f(9));
      this.N.lerp(_c.set(-0.35, -0.55, 0.75).normalize(), f(9)).normalize();
      if (tool.soft) tool.soft.rotation.set(0, 0, 0);
    }
    // mão direita: fixa perto do corpo, acompanha um pouco o gesto
    const H = _a.set(0.27 + this.lx * 0.5 + this.T.x * 0.05, -0.33 + this.ly * 0.5 - (1 - this.show) * 0.5, -0.4);
    if (kind === 'broom' && target) H.x += Math.sin(w) * 0.05 * this.press;
    const dir = _b.subVectors(H, this.T);
    const dist = dir.length();
    dir.multiplyScalar(1 / dist);
    // cabeça assentada na superfície, largura para o lado da tela
    const hp = kind === 'broom' ? 0.17 : kind === 'mop' ? 0.08 : 0.15;
    tool.head.position.copy(this.T);
    _c.set(1, 0, 0).addScaledVector(this.N, -this.N.x);
    if (_c.lengthSq() < 0.05) _c.set(0, 0, 1);
    _c.normalize();
    const z = new THREE.Vector3().crossVectors(_c, this.N);
    tool.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_c, this.N, z));
    // cabo: do pescoço da cabeça até atrás da mão
    const neck = new THREE.Vector3().copy(this.T).addScaledVector(this.N, hp);
    const pd = new THREE.Vector3().subVectors(H, neck);
    const pl = pd.length();
    pd.multiplyScalar(1 / pl);
    tool.pole.position.copy(neck);
    tool.pole.quaternion.setFromUnitVectors(Y, pd);
    tool.pole.scale.set(1, Math.max(1.05, pl + 0.16), 1);
    // luvas
    _q.setFromUnitVectors(Y, pd);
    for (let i = 0; i < 2; i++) {
      const hd = this.hands[i];
      const at = i ? Math.min(pl * 0.55, 0.36) : 0;
      hd.g.position.copy(H).addScaledVector(pd, -at);
      hd.g.quaternion.copy(_q);
      hd.arm.position.copy(hd.g.position).add(_c.set(i ? -0.035 : 0.035, -0.01, 0.01));
      _c.set(i ? -0.62 : 0.42, -0.86, 0.34).normalize();
      hd.arm.quaternion.setFromUnitVectors(Y, _c);
    }
  }
  /** respingos: água/espuma (esfregão), poeira e farelo (vassoura), tinta (rolo) */
  splash(color: string, n: number, normal: THREE.Vector3): void {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const j = this.next++ % DROPS;
      const d = this.dp[j];
      d.p.copy(this.tip).add(_a.set((Math.random() - 0.5) * 0.26, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.26)).addScaledVector(normal, 0.03);
      d.v.set((Math.random() - 0.5) * 1.1, Math.random() * 0.9, (Math.random() - 0.5) * 1.1).addScaledVector(normal, 0.5 + Math.random() * 0.6);
      d.life = 0.45 + Math.random() * 0.4;
      d.s = 0.004 + Math.random() * 0.007;
      this.drops.setColorAt(j, c);
    }
    if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
  }
  private live = false;
  private moveDrops(dt: number): void {
    let any = false;
    for (let i = 0; i < DROPS; i++) {
      const d = this.dp[i];
      if (d.life <= 0 && d.s === 0) continue;
      any = true;
      d.life -= dt;
      d.v.y -= 7 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.006) {
        d.p.y = 0.006;
        d.v.set(0, 0, 0);
      }
      const s = d.life > 0 ? d.s * Math.min(1, d.life * 6) : 0;
      if (d.life <= 0) d.s = 0;
      _m.makeScale(s, s, s).setPosition(d.p);
      this.drops.setMatrixAt(i, _m);
    }
    if (any || this.live) this.drops.instanceMatrix.needsUpdate = true;
    this.live = any;
    this.drops.visible = any;
  }
  dispose(): void {
    this.root.removeFromParent();
    this.drops.removeFromParent();
    this.drops.geometry.dispose();
    (this.drops.material as THREE.Material).dispose();
    this.paintM.dispose();
  }
}
