/* ============================================================
 *  MUNDO — a mão em 1ª pessoa: braço e luva 3D (src/3d/model/hands) segurando o MODELO DO ITEM
 *  (itemobj.ts, o mesmo do chão, dos outros jogadores e da figurinha).
 *  Tudo é desenhado perto da câmera e menor na mesma proporção (NEAR): na tela fica igual,
 *  e o braço nunca entra na parede nem precisa de truque de profundidade.
 *  Atraso ao olhar, passo e golpe = fpkit HeldItem.
 * ============================================================ */
import * as THREE from 'three';
import { HeldItem, type FpController, type FpCamera } from '../../../3d/fpkit';
import { Arms, gripTo } from '../../../3d/model/hands';
import { itemHeld, isTool3 } from './itemobj';
import { ITEM } from './items';

const NEAR = 0.45;
const HALF = Math.PI / 2;
type Mode = 'tool' | 'palm' | 'fist' | 'swim';

export class HandView {
  readonly root = new THREE.Group();
  private item = new THREE.Group();
  /** nó da mão, preso ao item (segue o balanço e o golpe) */
  private grip = new THREE.Object3D();
  private free = [new THREE.Object3D(), new THREE.Object3D()];
  private shut: Arms;
  private open: Arms;
  private anim = new HeldItem(this.item, { base: [0.34, -0.3, -0.52], rot: [0, 0, 0], lag: 1, bob: 1.1, idle: 1 });
  private cur: THREE.Group | null = null;
  private cache = new Map<string, THREE.Group | null>();
  private id = '-';
  private mode: Mode = 'fist';
  private last = 0;

  constructor(cam: THREE.Camera, color: number) {
    const sh: [[number, number, number], [number, number, number]] = [[0.23, -0.4, -0.1], [-0.23, -0.4, -0.1]];
    this.shut = new Arms(color, sh, 0.32, 0.3, 1.1, 0.02);
    this.open = new Arms(color, sh, 0.32, 0.3, 1.1, 0.012, true);
    for (const a of [this.shut, this.open]) {
      a.group.rotation.y = Math.PI;
      // no seco só o braço direito aparece
      a.group.children.forEach((o, i) => (o.visible = i >= 3));
      this.root.add(a.group);
    }
    this.item.add(this.grip);
    this.root.add(this.item, ...this.free);
    this.root.scale.setScalar(NEAR);
    this.root.traverse((o) => {
      o.frustumCulled = false;
      o.castShadow = false;
    });
    cam.add(this.root);
  }

  private pick(id: string): void {
    this.id = id;
    if (this.cur) this.item.remove(this.cur);
    const it = id ? ITEM.get(id) : undefined;
    let m = this.cache.get(id);
    if (m === undefined) {
      m = id ? itemHeld(id, it?.place ? 0.2 : 0.17) : null;
      m?.traverse((o) => {
        o.frustumCulled = false;
        o.castShadow = false;
      });
      this.cache.set(id, m);
    }
    this.cur = m;
    this.mode = !m ? 'fist' : isTool3(it) ? 'tool' : 'palm';
    const r = this.anim.rot;
    if (this.mode === 'tool') {
      const k = it!.tool!;
      // o fio (+x) vai para a frente e um pouco para dentro; a pá mostra a concha
      const turn = k === 'shovel' ? 0.35 : k === 'sling' ? 0.25 : k === 'rod' ? 0.2 : HALF - 0.42;
      m!.rotation.set(0, turn, 0);
      const flat = k === 'rod';
      r[0] = flat ? -0.75 : k === 'sword' ? -0.32 : -0.24;
      r[1] = 0;
      r[2] = flat ? 0.12 : k === 'sword' ? 0.42 : 0.3;
      gripTo(this.grip, -1, [0, 0, 0], [0, 1, 0], [0.34, -0.1, 1]);
    } else if (this.mode === 'palm') {
      r[0] = r[1] = r[2] = 0;
      m!.rotation.set(0.12, -0.55, 0);
      m!.position.set(0, 0.018, -0.035);
      gripTo(this.grip, -1, [0, 0, 0], [1, 0.12, -0.1], [0.3, -0.3, 1]);
    } else {
      r[0] = r[1] = r[2] = 0;
      gripTo(this.grip, -1, [0, 0, 0], [-0.5, 1, 0], [0.3, -0.35, 1]);
    }
    if (m) this.item.add(m);
    this.anim.swing('raise', 0.28);
  }

  /** um quadro. `swing` sobe a cada golpe (0..1 caindo); `busy` = golpe atrás de golpe; `swim` = fase da braçada ou −1 */
  update(dt: number, on: boolean, id: string, cam: THREE.PerspectiveCamera, fp: FpController, fc: FpCamera, swing: number, busy: boolean, swim = -1): void {
    this.root.visible = on;
    if (!on) return;
    if (id !== this.id) this.pick(id);
    const sw = swim >= 0;
    this.item.visible = !sw;
    const palm = sw || this.mode === 'palm';
    this.open.group.visible = palm;
    this.shut.group.visible = !palm;
    const arms = palm ? this.open : this.shut;
    for (let i = 0; i < 3; i++) arms.group.children[i].visible = sw;
    if (swing > this.last + 0.25 || (busy && !this.anim.swinging)) this.anim.swing(this.mode === 'palm' ? 'thrust' : 'swing', this.mode === 'tool' ? 0.34 : 0.26);
    this.last = swing;
    // ~55% da meia-largura e rente à borda de baixo; tela em pé puxa para o meio
    const hh = 0.52 * Math.tan((cam.fov * Math.PI) / 360);
    const b = this.anim.base;
    b[0] = Math.min(0.42, Math.max(0.12, hh * cam.aspect * 0.52));
    b[1] = -hh * (this.mode === 'tool' ? 0.8 : 0.62);
    b[2] = -0.52;
    this.anim.update(dt, fp.speedK, fc.lookDX, fc.lookDY);
    if (sw) {
      // peito: estica as mãos juntas, abre empurrando a água e recolhe
      const k = 0.35 + fp.speedK * 0.65;
      const op = Math.max(0, Math.sin(swim)) * k;
      const z = -0.5 - 0.13 * Math.cos(swim) * k;
      const x = 0.1 + op * 0.26;
      const y = -0.2 - op * 0.05 + Math.sin(swim * 2) * 0.012;
      gripTo(this.free[0], 1, [-x, y, z], [1, -0.15 - op * 0.8, -op * 0.3], [0.1 + op * 0.35, -0.22, 1]);
      gripTo(this.free[1], -1, [x, y, z], [-1, -0.15 - op * 0.8, -op * 0.3], [-0.1 - op * 0.35, -0.22, 1]);
      arms.follow(0, this.free[0]);
      arms.follow(1, this.free[1]);
    } else arms.follow(1, this.grip);
    arms.solve();
  }

  dispose(): void {
    this.root.removeFromParent();
    this.cache.clear();
  }
}
