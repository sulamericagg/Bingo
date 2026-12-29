/* ============================================================
 *  BLOOP PINK — vagas da prateleira enquanto você repõe:
 *   · contorno no chão de cada vaga: verde = cabe, amarelo = já tem deste produto, cinza = é de outro;
 *   · na vaga da mira, o produto "fantasma" em todos os lugares que faltam, e o próximo mais forte.
 *  Cada produto tem lugar fixo (a mesma conta de slotItems), então o fantasma cai exatamente em cima.
 *  Custo: 1 malha instanciada para os contornos + 1 para os fantasmas + 1 para o próximo.
 * ============================================================ */
import * as THREE from 'three';
import type { Product } from './catalog';
import { formGeo, type PlacedItem } from './products';
import type { Shape } from './forms';

export type VagaState = 'free' | 'same' | 'other' | 'full';
export interface Vaga {
  pos: THREE.Vector3;
  yaw: number;
  w: number;
  d: number;
  st: VagaState;
  aim: boolean;
}
const COL: Record<VagaState, string> = { free: '#4be08a', same: '#ffd23f', other: '#8a8f98', full: '#8a8f98' };
const MAX = 40;

function outline(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,.26)';
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.beginPath();
  g.roundRect(7, 7, 114, 114, 16);
  g.fill();
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Vagas {
  readonly group = new THREE.Group();
  private pads: THREE.InstancedMesh;
  private rest: THREE.InstancedMesh | null = null;
  private next: THREE.InstancedMesh | null = null;
  private shape: Shape | '' = '';
  private restM = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.4, depthWrite: false });
  private nextM = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.7, depthWrite: false });
  private key = '';
  constructor(scene: THREE.Object3D) {
    this.group.name = 'vagas';
    const m = new THREE.MeshBasicMaterial({ map: outline(), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.pads = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, MAX);
    this.pads.frustumCulled = false;
    this.pads.renderOrder = 4;
    this.pads.count = 0;
    this.group.add(this.pads);
    this.group.visible = false;
    scene.add(this.group);
  }
  hide(): void {
    this.group.visible = false;
    this.key = '';
  }
  /** `items` = lugares que faltam na vaga da mira, na ordem em que enchem */
  show(key: string, p: Product, vagas: Vaga[], items: PlacedItem[], t: number): void {
    this.group.visible = true;
    this.nextM.opacity = 0.62 + Math.sin(t * 6) * 0.2;
    if (key === this.key) return;
    this.key = key;
    const M = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    const v2 = new THREE.Vector3();
    let n = 0;
    for (const v of vagas.slice(0, MAX)) {
      const k = v.aim ? 1 : 0.86;
      M.compose(v2.copy(v.pos).setY(v.pos.y + 0.006), q.setFromAxisAngle(up, v.yaw), s.set(v.w * k, 1, v.d * k));
      this.pads.setMatrixAt(n, M);
      this.pads.setColorAt(n, c.set(v.aim && v.st !== 'other' && v.st !== 'full' ? '#ffffff' : COL[v.st]));
      n++;
    }
    this.pads.count = n;
    this.pads.instanceMatrix.needsUpdate = true;
    if (this.pads.instanceColor) this.pads.instanceColor.needsUpdate = true;
    if (this.shape !== p.shape) {
      for (const m of [this.rest, this.next]) {
        m?.removeFromParent();
        m?.dispose();
      }
      const geo = formGeo(p.shape, 1).body;
      this.shape = p.shape;
      this.rest = new THREE.InstancedMesh(geo, this.restM, 26);
      this.next = new THREE.InstancedMesh(geo, this.nextM, 1);
      for (const m of [this.rest, this.next]) {
        m.frustumCulled = false;
        m.renderOrder = 5;
        this.group.add(m);
      }
    }
    // cor do produto puxada para o verde do 'pode': lê como "vai ficar aqui", não como produto já posto
    c.set(p.color).lerp(new THREE.Color('#37d67a'), 0.45);
    this.restM.color.copy(c);
    this.nextM.color.copy(c);
    this.nextM.emissive.set('#1f7a45');
    const L = items.slice(0, 27);
    this.next!.count = L.length ? 1 : 0;
    if (L.length) this.next!.setMatrixAt(0, L[0].m);
    this.rest!.count = Math.max(0, L.length - 1);
    for (let i = 1; i < L.length; i++) this.rest!.setMatrixAt(i - 1, L[i].m);
    this.next!.instanceMatrix.needsUpdate = true;
    this.rest!.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.group.removeFromParent();
    this.pads.geometry.dispose();
    (this.pads.material as THREE.MeshBasicMaterial).map?.dispose();
    (this.pads.material as THREE.Material).dispose();
    this.restM.dispose();
    this.nextM.dispose();
  }
}
