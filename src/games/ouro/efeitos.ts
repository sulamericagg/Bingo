/* OURO TRUCK — efeitos em volta de quem dirige: fumaça do escapamento, avião passando no alto e mosquinhas do campo. */
import * as THREE from 'three';
import type { Emitter } from '../../3d/gfx/particles';

type Fonte = { emitter(k: 'smoke', o: object): Emitter } | null | undefined;
const _v = new THREE.Vector3();
function aviao(): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color: 0xe9ecee, emissive: 0x55595c, fog: false });
  const cor = new THREE.MeshLambertMaterial({ color: 0xd9861f, emissive: 0x3a2408, fog: false });
  const poe = (geo: THREE.BufferGeometry, x: number, y: number, z: number, q = m) => {
    const o = new THREE.Mesh(geo, q);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  poe(new THREE.CapsuleGeometry(1.9, 28, 6, 12).rotateX(Math.PI / 2), 0, 0, 0);
  for (const s of [1, -1]) {
    poe(new THREE.BoxGeometry(16, 0.35, 3.6), s * 8, -0.8, -2.6).rotation.y = s * 0.42;
    poe(new THREE.BoxGeometry(5.6, 0.25, 2), s * 2.8, 0.7, -14.4).rotation.y = s * 0.42;
    poe(new THREE.CylinderGeometry(0.95, 0.8, 3.6, 12).rotateX(Math.PI / 2), s * 5.6, -1.9, 0.4);
  }
  poe(new THREE.BoxGeometry(0.3, 5.6, 3.2), 0, 3.6, -14.6, cor).rotation.x = -0.35;
  return g;
}
export class Efeitos {
  private tubo: Emitter[] = [];
  private voo: THREE.Group | null = null;
  private falta = 25;
  private t = 0;
  private rumo = 0;
  private moscas: THREE.Points;
  private n = 26;
  /** onde os efeitos estavam (vai no registro de fechamento) */
  nota = '';
  private morto = false;
  constructor(private cena: THREE.Object3D, fx: Fonte, private nivel = 2) {
    if (fx) for (let i = 0; i < (nivel > 1 ? 2 : 1); i++) this.tubo.push(fx.emitter('smoke', { rate: 0, size: 0.75, life: 1.7, radius: 0.07, speed: 1.6, dir: { x: 0, y: 1, z: 0 }, color: 0x4a4744 }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    this.moscas = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x2a251d, size: 0.035, sizeAttenuation: true }));
    this.moscas.frustumCulled = false;
    this.moscas.visible = false;
    cena.add(this.moscas);
  }
  /** `forca` 0..1 = pé no acelerador com o motor ligado (negativo = desligado); `alvo` = o cavalo */
  update(dt: number, cam: THREE.Vector3, alvo: THREE.Object3D, forca: number, v: number, o: { noite: number; chuva: number; dentro: boolean }): void {
    if (this.morto) return;
    try {
      this.passa(dt, cam, alvo, forca, v, o);
    } catch {
      // efeito nunca derruba a viagem
      this.morto = true;
      this.moscas.visible = false;
    }
  }
  private passa(dt: number, cam: THREE.Vector3, alvo: THREE.Object3D, forca: number, v: number, o: { noite: number; chuva: number; dentro: boolean }): void {
    this.t += dt;
    this.nota = `fumaca ${this.tubo.length} voo ${this.voo ? 1 : 0}`;
    this.tubo.forEach((e, i) => {
      e.pos.copy(alvo.localToWorld(_v.set(i ? -1.04 : 1.04, 4.0, 2.9)));
      e.rate = forca < 0 ? 0 : (this.nivel > 1 ? 1 : 0.5) * (3 + 14 * forca);
    });
    // avião: cruza o céu de tempos em tempos
    if (this.nivel > 1 && !this.voo && (this.falta -= dt) < 0 && o.chuva < 0.2) {
      this.voo = aviao();
      this.rumo = Math.random() * Math.PI * 2;
      const d = (Math.random() - 0.5) * 260;
      this.voo.position.set(cam.x - Math.sin(this.rumo) * 760 + Math.cos(this.rumo) * d, cam.y + 170 + Math.random() * 70, cam.z - Math.cos(this.rumo) * 760 - Math.sin(this.rumo) * d);
      this.voo.rotation.y = this.rumo;
      this.cena.add(this.voo);
    } else if (this.voo) {
      this.voo.position.x += Math.sin(this.rumo) * 72 * dt;
      this.voo.position.z += Math.cos(this.rumo) * 72 * dt;
      if (Math.hypot(this.voo.position.x - cam.x, this.voo.position.z - cam.z) > 1100) this.pousa();
    }
    // mosquinhas em volta de quem está parado ou devagar, de dia e no seco
    this.moscas.visible = this.nivel > 1 && !o.dentro && Math.abs(v) < 5 && o.noite < 0.6 && o.chuva < 0.1;
    if (!this.moscas.visible) return;
    const a = this.moscas.geometry.attributes.position as THREE.BufferAttribute;
    const c = alvo.localToWorld(_v.set(0, 1.9, 7.4));
    for (let i = 0; i < this.n; i++) {
      const k = i * 1.7;
      const w = this.t * (1.3 + (i % 5) * 0.35) + k;
      a.setXYZ(i, c.x + Math.sin(w) * (0.7 + (i % 4) * 0.5) + Math.sin(w * 5.3) * 0.12, c.y + Math.sin(w * 1.7 + k) * 0.7 + Math.sin(w * 7) * 0.06, c.z + Math.cos(w * 0.9 + k) * (0.8 + (i % 3) * 0.6));
    }
    a.needsUpdate = true;
  }
  private pousa(): void {
    this.voo?.removeFromParent();
    this.voo?.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    this.voo = null;
    this.falta = 70 + Math.random() * 80;
  }
  dispose(): void {
    this.pousa();
    for (const e of this.tubo) e.remove();
    this.moscas.removeFromParent();
    this.moscas.geometry.dispose();
  }
}
