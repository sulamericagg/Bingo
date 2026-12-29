/* ============================================================
 *  LIXEIRA de rodinhas (contêiner de plástico de rua): corpo afunilado com frisos e aba,
 *  tampa abaulada com dobradiça que abre quando alguém chega com lixo, e o que é jogado
 *  voa em arco, cai lá dentro e a tampa bate.
 * ============================================================ */
import * as THREE from 'three';
import { sfx } from '../../audio';
import { isGrocery } from './brand';
import type { Kit } from './mats';
import { disposeGroupGeo } from './products';
import { Builder, rbox } from './shapes';

const W = 0.6;
const D = 0.68;
const H = 0.94;
export class Lixeira {
  readonly group = new THREE.Group();
  private lid = new THREE.Group();
  private a = 0;
  private v = 0;
  private hold = 0;
  private bump = 0;
  private fly: { m: THREE.Object3D; p: THREE.Vector3; s: number; t: number }[] = [];
  constructor(k: Kit) {
    const corpo = k.plain('lixo1', isGrocery() ? '#2f6b45' : '#3b4a55', 0.55, 0, { envK: 0.7 });
    const esc = k.plain('lixo2', isGrocery() ? '#245538' : '#2d3942', 0.6, 0, { envK: 0.6 });
    const preto = k.plain('lixoPneu', '#17181b', 0.85);
    const fundo = k.plain('lixoDentro', '#0c0d0f', 1);
    const metal = k.plain('caboAlu', '#c3c8cc', 0.32, 0.85, { envK: 1.1 });
    const b = new Builder();
    const taper = (g: THREE.BufferGeometry, h: number, z0: number) => {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const t = (p.getY(i) + h / 2) / h;
        p.setX(i, p.getX(i) * (0.8 + 0.2 * t));
        p.setZ(i, p.getZ(i) * (0.74 + 0.26 * t) + z0 * (1 - t));
      }
      g.computeVertexNormals();
      return g;
    };
    const h = H - 0.08;
    // quatro paredes finas (dá para ver o fundo quando a tampa abre)
    const t = 0.022;
    const wall = (w: number, d: number, x: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d, 1, 6, 1).translate(x, 0, z);
      b.add(taper(g, h, 0.03), corpo, 0, h / 2 + 0.08, 0);
    };
    wall(W, t, 0, D / 2 - t / 2);
    wall(W, t, 0, -D / 2 + t / 2);
    wall(t, D, W / 2 - t / 2, 0);
    wall(t, D, -W / 2 + t / 2, 0);
    b.add(new THREE.BoxGeometry(W * 0.86, 0.02, D * 0.8), fundo, 0, 0.32, 0.01);
    b.add(rbox(W * 0.8, 0.05, D * 0.74, 0.02, 2), esc, 0, 0.09, 0.03);
    // frisos na frente e dos lados, aba grossa em volta da boca
    for (const x of [-0.17, 0, 0.17]) b.add(taper(rbox(0.04, h * 0.8, 0.018, 0.007, 2).translate(x, 0, D / 2 + 0.004), h, 0.03), esc, 0, h / 2 + 0.07, 0);
    for (const s of [-1, 1]) for (const z of [-0.18, 0, 0.18]) b.add(taper(rbox(0.018, h * 0.8, 0.04, 0.007, 2).translate(s * (W / 2 + 0.004), 0, z), h, 0.03), esc, 0, h / 2 + 0.07, 0);
    for (const s of [-1, 1]) {
      b.add(rbox(W + 0.07, 0.045, 0.045, 0.014, 2), corpo, 0, H, s * (D / 2 + 0.008));
      b.add(rbox(0.045, 0.045, D + 0.05, 0.014, 2), corpo, s * (W / 2 + 0.012), H, 0);
    }
    // alça de trás, eixo e rodas
    for (const s of [-1, 1]) b.add(rbox(0.04, 0.07, 0.11, 0.012, 2), corpo, s * 0.2, H - 0.01, -D / 2 - 0.06);
    b.add(new THREE.CylinderGeometry(0.016, 0.016, 0.5, 12).rotateZ(Math.PI / 2), corpo, 0, H, -D / 2 - 0.1);
    b.add(new THREE.CylinderGeometry(0.011, 0.011, W + 0.06, 10).rotateZ(Math.PI / 2), metal, 0, 0.1, -D / 2 + 0.1);
    for (const s of [-1, 1]) {
      b.add(new THREE.TorusGeometry(0.078, 0.024, 10, 26).rotateY(Math.PI / 2), preto, s * (W / 2 + 0.01), 0.102, -D / 2 + 0.1);
      b.add(new THREE.CylinderGeometry(0.068, 0.068, 0.026, 22).rotateZ(Math.PI / 2), esc, s * (W / 2 + 0.01), 0.102, -D / 2 + 0.1);
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 12).rotateZ(Math.PI / 2), metal, s * (W / 2 + 0.012), 0.102, -D / 2 + 0.1);
    }
    this.group.add(b.build({ shadow: true }));
    // tampa: abaulada, com pega na frente e nervuras
    const l = new Builder();
    const cap = rbox(W + 0.1, 0.05, D + 0.1, 0.02, 3);
    const p = cap.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.035 * Math.max(0, 1 - (p.getX(i) / 0.36) ** 2) * Math.max(0, 1 - (p.getZ(i) / 0.4) ** 2));
    cap.computeVertexNormals();
    l.add(cap, esc, 0, 0.025, D / 2 + 0.02);
    for (const x of [-0.16, 0.16]) l.add(rbox(0.05, 0.03, D * 0.78, 0.012, 2), esc, x, 0.06, D / 2 + 0.02);
    l.add(rbox(0.24, 0.035, 0.05, 0.014, 2), corpo, 0, 0.022, D + 0.09);
    for (const s of [-1, 1]) l.add(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 12).rotateZ(Math.PI / 2), preto, s * 0.2, 0.01, -0.03);
    this.lid.add(l.build({ shadow: true }));
    this.lid.position.set(0, H + 0.02, -D / 2 - 0.02);
    this.group.add(this.lid);
  }
  /** joga a peça (já na cena, posição do mundo) dentro da lixeira */
  toss(m: THREE.Object3D): void {
    this.fly.push({ m, p: m.position.clone(), s: m.scale.x, t: -0.12 * this.fly.length });
    this.hold = 1.1;
  }
  /** `near`: tem alguém do lado segurando lixo */
  update(dt: number, near: boolean): void {
    this.hold -= dt;
    const open = near || this.hold > 0 || this.fly.length > 0;
    const goal = open ? -1.95 : 0;
    this.v += (goal - this.a) * (open ? 90 : 60) * dt;
    this.v *= Math.exp(-dt * (open ? 11 : 4));
    this.a += this.v * dt;
    if (this.a > 0) {
      if (this.v > 1.2) {
        sfx.play('drop');
        this.bump = 1;
      }
      this.a = 0;
      this.v *= -0.25;
    }
    this.lid.rotation.x = this.a;
    this.bump = Math.max(0, this.bump - dt * 4);
    const q = Math.sin(this.bump * 9) * this.bump * 0.025;
    this.group.scale.set(1 + q, 1 - q, 1 + q);
    const g = this.group.position;
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i];
      f.t += dt / 0.62;
      const k = Math.max(0, Math.min(1, f.t));
      // arco por cima da borda e queda reta lá dentro (não atravessa a parede de plástico)
      const h = Math.min(1, k / 0.66);
      const y = k < 0.66 ? f.p.y + (1.35 - f.p.y) * h + Math.sin(h * Math.PI) * 0.25 : 1.35 - 0.95 * ((k - 0.66) / 0.34) ** 2;
      f.m.position.set(f.p.x + (g.x - f.p.x) * h, y, f.p.z + (g.z - f.p.z) * h);
      f.m.rotation.x += dt * 3;
      f.m.scale.setScalar(f.s * (1 - 0.38 * h));
      if (k >= 1) {
        f.m.removeFromParent();
        disposeGroupGeo(f.m);
        this.fly.splice(i, 1);
        this.bump = 1;
        sfx.play('bag');
      }
    }
  }
}
