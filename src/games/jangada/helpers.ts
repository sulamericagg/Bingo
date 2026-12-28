/* ============================================================
 *  JANGADA BLOOP — AJUDANTES (opcionais, DESLIGADOS por padrão).
 *  O jogador escolhe quantos quer (0..HELP_MAX) na Pausa. Com o número
 *  acima de zero e cama sobrando, de vez em quando passa um náufrago
 *  boiando numa tábua: resgatou, ele mora na jangada e trabalha:
 *    - espanta o Mordelão quando ele morde (pancadinha de brinquedo);
 *    - conserta piso estragado;
 *    - pesca o que passa boiando e guarda no baú;
 *    - esvazia estufa/dessalinizador/rede cheios para o baú.
 *  O anfitrião simula; todos veem a mesma coisa (pose no pacote 's').
 *  Aqui ficam só os bonecos e o estado; as regras ficam no mundo
 *  (precisam da jangada, do mar e do tubarão).
 * ============================================================ */
import * as THREE from 'three';
import { PaperChar, npcSpec } from '../../3d/paper';
import { box, cyl, merge, MAT } from './models';

export const HELP_SKINS: [string, string][] = [
  ['#ff8ab8', '#ffd34a'],
  ['#5ec8ff', '#ffffff'],
  ['#7ad86a', '#ffd34a'],
  ['#c89aff', '#5ec8ff'],
  ['#ffb03a', '#ff5c6a'],
];
export type HelpJob = 'idle' | 'walk' | 'bonk' | 'fix' | 'fish' | 'stock';
export class Helper {
  readonly paper: PaperChar;
  x = 0;
  z = 0;
  y = 0;
  yaw = 0;
  /** destino (mundo) */
  tx = 0;
  tz = 0;
  job: HelpJob = 'idle';
  /** trabalho que começa quando chegar */
  next: HelpJob = 'idle';
  /** alvo do trabalho (id da peça / do resto boiando) */
  ref = 0;
  t = 1;
  /** convidados: pose recebida */
  nx = 0;
  nz = 0;
  moving = false;
  working = false;
  constructor(
    readonly skin: number,
    scene: THREE.Scene,
  ) {
    const c = HELP_SKINS[skin % HELP_SKINS.length];
    this.paper = new PaperChar(npcSpec(c[0], c[1], { head: skin % 2 ? 'h_none' : 'h_none' }), { radius: 0.36, cell: 96, shadow: true });
    scene.add(this.paper.root);
  }
  /** caminho até o destino (pontos no mundo), refeito quando o destino ou a jangada mudam */
  private path: [number, number][] = [];
  private pk = '';
  /**
   * Anda até o destino; devolve true quando chegou. Com `nav` vai pelo caminho livre
   * (contorna parede e móvel, não corta por cima da água); sem ele, em linha reta.
   */
  walk(dt: number, speed = 1.7, nav?: { ver: number; route: (x: number, z: number, tx: number, tz: number) => [number, number][] }): boolean {
    let gx = this.tx;
    let gz = this.tz;
    if (nav) {
      const k = `${Math.round(this.tx * 4)}|${Math.round(this.tz * 4)}|${nav.ver}`;
      if (k !== this.pk) {
        this.pk = k;
        this.path = nav.route(this.x, this.z, this.tx, this.tz);
      }
      while (this.path.length > 1 && Math.hypot(this.path[0][0] - this.x, this.path[0][1] - this.z) < 0.14) this.path.shift();
      if (!this.path.length) {
        this.moving = false;
        return true;
      }
      gx = this.path[0][0];
      gz = this.path[0][1];
    }
    const dx = gx - this.x;
    const dz = gz - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.12) {
      this.moving = false;
      if (nav) this.path.length = 0;
      return true;
    }
    const s = Math.min(d, speed * dt);
    this.x += (dx / d) * s;
    this.z += (dz / d) * s;
    this.yaw = Math.atan2(dx, dz);
    this.moving = true;
    return false;
  }
  view(dt: number, cam: THREE.Camera, bob: number): void {
    this.paper.root.position.set(this.x, this.y + bob, this.z);
    this.paper.setTool(this.job === 'fix' ? 'hammer' : null);
    this.paper.update(dt, cam, { yaw: this.yaw + Math.PI, speed: this.moving ? 1.7 : 0, act: this.working ? 0.5 : -1 });
  }
  dispose(scene: THREE.Scene): void {
    scene.remove(this.paper.root);
    this.paper.dispose();
  }
}

/** náufrago boiando numa tábua com bandeirinha (para ver de longe) */
export class Castaway {
  readonly root = new THREE.Group();
  readonly paper: PaperChar;
  constructor(
    readonly skin: number,
    public x: number,
    public z: number,
    scene: THREE.Scene,
  ) {
    const c = HELP_SKINS[skin % HELP_SKINS.length];
    const raftG = merge([
      box(1.5, 0.12, 0.34, '#c89860', 0, 0, -0.36),
      box(1.5, 0.12, 0.34, '#b8824a', 0, 0, 0),
      box(1.5, 0.12, 0.34, '#c89860', 0, 0, 0.36),
      box(0.12, 0.1, 1.1, '#8a5a2a', -0.5, 0.08, 0),
      box(0.12, 0.1, 1.1, '#8a5a2a', 0.5, 0.08, 0),
      cyl(0.03, 0.03, 1.7, '#8a5a2a', 0.6, 0.85, 0.3, 0, 0, 0, 5),
      box(0.42, 0.28, 0.02, '#ff4f4f', 0.82, 1.5, 0.3),
      box(0.14, 0.09, 0.025, '#ffffff', 0.82, 1.5, 0.3),
    ]);
    this.root.add(new THREE.Mesh(raftG, MAT.vc));
    this.paper = new PaperChar(npcSpec(c[0], c[1]), { radius: 0.36, cell: 96, shadow: false });
    this.root.add(this.paper.root);
    this.paper.root.position.set(-0.1, 0.06, 0);
    scene.add(this.root);
  }
  view(dt: number, cam: THREE.Camera, water: number, time: number): void {
    this.root.position.set(this.x, water + 0.03, this.z);
    this.root.rotation.set(Math.sin(time * 1.3) * 0.06, 0.4, Math.cos(time * 1.1) * 0.06);
    // acena pedindo ajuda
    this.paper.update(dt, cam, { yaw: Math.sin(time * 0.6) * 0.6, speed: 0, act: (time * 1.4) % 1 });
  }
  dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    this.paper.dispose();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && m.parent === this.root) m.geometry.dispose();
    });
  }
}
