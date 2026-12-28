/* ============================================================
 *  BLOOP PINK — o que dá para ver de cada sala (oclusão por salas e portas).
 *  Paredes, laje e divisória são fechadas; só se vê a rua, o salão ou o estoque através da frente
 *  (portas e vitrines contam sempre como abertas: são de vidro), do vão do estoque e da porta de
 *  enrolar quando não está toda abaixada. Na dúvida (câmera perto de um vão, dentro de parede, no
 *  alto) desenha tudo. Só mexe em desenho, e só durante o desenho: `before` esconde, `after`
 *  devolve. Colisão, som, simulação e rede nem ficam sabendo.
 *  Prova automática: scripts/dev/pink-oclusao.mjs (com × sem, em ~200 posições).
 * ============================================================ */
import * as THREE from 'three';

export interface Planta {
  x0: number;
  x1: number;
  /** fundo do salão e do prédio */
  zB: number;
  zBack: number;
  stock: boolean;
  /** vão da divisória e da porta de enrolar */
  part: [number, number];
  back: number;
}
type Vao = { x0: number; x1: number; y0: number; y1: number; z: number; t: number };
type Sala = 'frente' | 'salao' | 'estoque' | 'beco' | 'livre';
const _o = new THREE.Vector3();
const _b = new THREE.Box3();
const _a = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** pirâmide que sai do olho e passa pelo vão */
class Janela {
  open = false;
  private pl = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private all = false;
  private side = 1;
  private z = 0;
  set(o: THREE.Vector3, v: Vao, fr: THREE.Frustum): void {
    const m = 0.06;
    const near = Math.abs(o.z - v.z) < 0.7 && o.x > v.x0 - 0.7 && o.x < v.x1 + 0.7 && o.y < v.y1 + 0.7;
    this.all = near;
    _b.min.set(v.x0 - m, v.y0 - m, v.z - v.t);
    _b.max.set(v.x1 + m, v.y1 + m, v.z + v.t);
    this.open = near || fr.intersectsBox(_b);
    if (!this.open || near) return;
    this.side = Math.sign(v.z - o.z) || 1;
    // a parede tem espessura: o vão é medido na face mais perto do olho (a mais larga vista daqui)
    this.z = v.z - this.side * v.t;
    const P: [number, number][] = [[v.x0 - m, v.y0 - m], [v.x1 + m, v.y0 - m], [v.x1 + m, v.y1 + m], [v.x0 - m, v.y1 + m]];
    const cx = (v.x0 + v.x1) / 2 - o.x;
    const cy = (v.y0 + v.y1) / 2 - o.y;
    for (let i = 0; i < 4; i++) {
      const a = P[i];
      const b = P[(i + 1) % 4];
      _a.set(a[0] - o.x, a[1] - o.y, this.z - o.z);
      _c.set(b[0] - o.x, b[1] - o.y, this.z - o.z);
      _n.crossVectors(_a, _c).normalize();
      if (_n.x * cx + _n.y * cy + _n.z * (this.z - o.z) < 0) _n.negate();
      this.pl[i].copy(_n);
    }
  }
  /** a bola (x,y,z,r) pode aparecer por este vão? */
  sees(o: THREE.Vector3, x: number, y: number, z: number, r: number): boolean {
    if (!this.open) return false;
    if (this.all) return true;
    if ((z - this.z) * this.side < -r) return false;
    for (const n of this.pl) if (n.x * (x - o.x) + n.y * (y - o.y) + n.z * (z - o.z) < -r) return false;
    return true;
  }
}

export class Salas {
  /** desligado = desenha tudo (prova e emergência) */
  on = true;
  sala: Sala = 'livre';
  rua = true;
  /** alguma parte de dentro do prédio aparece? */
  get dentro(): boolean {
    return this.sala === 'frente' ? this.F.open : this.sala === 'beco' ? this.B.open : true;
  }
  private p: Planta | null = null;
  private fr = new THREE.Frustum();
  private F = new Janela();
  private D = new Janela();
  private B = new Janela();
  private hid: THREE.Object3D[] = [];
  private eye = new THREE.Vector3();
  setPlan(p: Planta): void {
    this.p = p;
  }
  /** de onde se olha agora; `back` = porta de enrolar aberta (0..1) */
  look(cam: THREE.Camera, back: number, home: boolean): void {
    const p = this.p;
    cam.updateMatrixWorld();
    const o = this.eye.copy(cam.getWorldPosition(_o));
    this.sala = 'livre';
    this.rua = true;
    if (!this.on || !p || home) return;
    if (o.z > 0.25 && o.y < 12) this.sala = 'frente';
    else if (o.z < p.zBack - 0.45 && o.y < 12) this.sala = 'beco';
    else if (o.y < 3.35 && o.y > 0.05 && o.x > p.x0 + 0.05 && o.x < p.x1 - 0.05) {
      if (o.z < -0.12 && o.z > p.zB + 0.05) this.sala = 'salao';
      else if (p.stock && o.z < p.zB - 0.25 && o.z > p.zBack + 0.05) this.sala = 'estoque';
    }
    if (this.sala === 'livre') return;
    this.fr.setFromProjectionMatrix(_m.multiplyMatrices((cam as THREE.PerspectiveCamera).projectionMatrix, cam.matrixWorldInverse));
    this.F.set(o, { x0: p.x0, x1: p.x1, y0: 0, y1: 2.86, z: 0, t: 0.14 }, this.fr);
    this.D.open = this.B.open = false;
    if (p.stock) {
      this.D.set(o, { x0: p.part[0], x1: p.part[1], y0: 0, y1: 2.46, z: p.zB - 0.1, t: 0.14 }, this.fr);
      if (back > 0.004) this.B.set(o, { x0: -p.back, x1: p.back, y0: 0, y1: 2.86, z: p.zBack - 0.1, t: 0.2 }, this.fr);
    }
    if (this.sala === 'salao') this.rua = this.F.open || (this.D.open && this.B.open);
    else if (this.sala === 'estoque') this.rua = this.B.open || (this.D.open && this.F.open);
  }
  /** algo dentro do prédio (bola) aparece daqui? */
  sees(x: number, y: number, z: number, r: number): boolean {
    const p = this.p;
    if (!p || this.sala === 'livre' || z > -0.2 || z < p.zBack) return true;
    const o = this.eye;
    const est = p.stock && z < p.zB - 0.1;
    // encostado na divisória vale pelos dois lados
    if (p.stock && Math.abs(z - p.zB + 0.1) < r) return this.seesIn(o, x, y, z, r, true) || this.seesIn(o, x, y, z, r, false);
    return this.seesIn(o, x, y, z, r, est);
  }
  private seesIn(o: THREE.Vector3, x: number, y: number, z: number, r: number, est: boolean): boolean {
    const { F, D, B } = this;
    switch (this.sala) {
      case 'frente':
        return F.sees(o, x, y, z, r) && (!est || D.sees(o, x, y, z, r));
      case 'salao':
        return !est || D.sees(o, x, y, z, r);
      case 'estoque':
        return est || D.sees(o, x, y, z, r);
      case 'beco':
        return B.sees(o, x, y, z, r) && (est || D.sees(o, x, y, z, r));
      default:
        return true;
    }
  }
  hide(o: THREE.Object3D): void {
    if (!o.visible) return;
    o.visible = false;
    this.hid.push(o);
  }
  after(): void {
    for (const o of this.hid) o.visible = true;
    this.hid.length = 0;
  }
}
