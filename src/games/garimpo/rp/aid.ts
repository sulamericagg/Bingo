/* ============================================================
 *  GARIMPO BRUTO — vizinho pedindo ajuda DE VERDADE: a picape dele está atolada num ponto do mapa, com ele
 *  acenando ao lado. A seta leva até lá; cavar a lama da roda (3 pás) solta a picape, ele paga e vai embora.
 * ============================================================ */
import * as THREE from 'three';
import { npcSpec, PaperChar } from '../../../3d/paper';
import { buildPickup } from '../models/pickup';
import type { World } from '../world';

const NEED = 3;
/** lama até o eixo; roda de trás do lado de cá mais funda */
const SINK = 0.34;

export class Aid {
  readonly x: number;
  readonly z: number;
  done = 0;
  /** segundos desde que soltou (−1 = atolada) */
  out = -1;
  private yaw: number;
  private truck: THREE.Group;
  private mud: THREE.Mesh;
  private man: PaperChar;
  private circ: { x: number; z: number; r: number; off?: boolean };
  private digWas = false;
  private bump = 0;
  private go = 0;
  private t = 0;

  private constructor(private w: World, x: number, z: number, yaw: number) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.truck = buildPickup().body;
    // lama: calombo irregular em volta das rodas, colado no terreno
    const ring = new THREE.RingGeometry(0.01, 3.1, 40, 8);
    ring.rotateX(-Math.PI / 2);
    const p = ring.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i);
      const lz = p.getZ(i);
      const a = Math.atan2(lx, lz);
      const r = Math.hypot(lx, lz) * (0.86 + 0.09 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7));
      const px = x + Math.sin(a) * r;
      const pz = z + Math.cos(a) * r;
      const e = 1 - Math.hypot(lx, lz) / 3.1;
      const h = Math.sin(px * 3.1) * Math.sin(pz * 2.7) * 0.05 + Math.sin(px * 7.3 + pz * 5.1) * 0.02;
      p.setXYZ(i, px, w.T.heightAt(px, pz) + 0.02 + (0.08 + h) * Math.min(1, e * 2.2), pz);
      const k = 0.8 + h * 4;
      col.set([0.25 * k, 0.155 * k, 0.085 * k, Math.min(1, e * 3.2)], i * 4);
    }
    ring.setAttribute('color', new THREE.BufferAttribute(col, 4));
    ring.computeVertexNormals();
    this.mud = new THREE.Mesh(ring, new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, specular: 0x8a8074, shininess: 46, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mud.receiveShadow = true;
    this.man = new PaperChar(npcSpec('#4a7a3a', '#c98f5a', { head: 'h_cap' }), { radius: 0.5, cell: 96, shadow: true });
    const mx = x + Math.cos(yaw) * 2.3;
    const mz = z - Math.sin(yaw) * 2.3;
    this.man.root.position.set(mx, w.T.heightAt(mx, mz), mz);
    this.circ = { x, z, r: 1.7 };
    w.addCircle(this.circ);
    w.scene.add(this.truck, this.mud, this.man.root);
    this.pose();
  }
  /** acha um lugar seco, plano e livre a 22–48 m do jogador */
  static place(w: World, px: number, pz: number, avoid: { x: number; z: number }[]): Aid | null {
    const T = w.T;
    let best: [number, number, number] | null = null;
    let bs = 1e9;
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 6.283;
      const r = 22 + Math.random() * 26;
      const x = px + Math.sin(a) * r;
      const z = pz + Math.cos(a) * r;
      if (x < 14 || z < 14 || x > 178 || z > 178) continue;
      if (avoid.some((q) => Math.hypot(q.x - x, q.z - z) < 9)) continue;
      let free = true;
      w.near(x, z, (c) => {
        if (Math.hypot(c.x - x, c.z - z) < c.r + 2.8) free = false;
      });
      if (!free) continue;
      let lo = 1e9;
      let hi = -1e9;
      let wet = false;
      for (let q = 0; q < 8; q++) {
        const qx = x + Math.sin(q * 0.785) * 3;
        const qz = z + Math.cos(q * 0.785) * 3;
        const h = T.heightAt(qx, qz);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        if (w.waterY(qx, qz) > h - 0.1) wet = true;
      }
      if (wet) continue;
      const s = hi - lo + Math.random() * 0.15;
      if (s < bs) (bs = s), (best = [x, z, a]);
    }
    return best && bs < 1.1 ? new Aid(w, best[0], best[1], best[2]) : null;
  }
  private pose(): void {
    const k = 1 - this.done / NEED;
    const T = this.w.T;
    const x = this.x + Math.sin(this.yaw) * this.go;
    const z = this.z + Math.cos(this.yaw) * this.go;
    const y = T.heightAt(x, z);
    const f = T.heightAt(x + Math.sin(this.yaw) * 1.4, z + Math.cos(this.yaw) * 1.4);
    const b = T.heightAt(x - Math.sin(this.yaw) * 1.4, z - Math.cos(this.yaw) * 1.4);
    const free = this.out >= 0 ? 1 : 0;
    this.truck.position.set(x, y - SINK * k * (1 - free) + Math.abs(Math.sin(this.bump * 22)) * this.bump * 0.05, z);
    this.truck.rotation.set(-Math.atan2(f - b, 2.8) - 0.1 * k, this.yaw, 0.07 * k, 'YXZ');
  }
  /** true = acabou de soltar a picape */
  step(dt: number, cam: THREE.Camera, p: { x: number; z: number }, digging: boolean): 'dig' | 'free' | 'gone' | null {
    let ev: 'dig' | 'free' | 'gone' | null = null;
    const near = Math.hypot(p.x - this.x, p.z - this.z) < 5.4;
    if (digging && !this.digWas && near && this.out < 0) {
      this.done++;
      this.bump = 0.5;
      ev = 'dig';
      if (this.done >= NEED) {
        this.out = 0;
        ev = 'free';
        this.circ.off = true;
      }
    }
    this.digWas = digging;
    this.t += dt;
    this.bump = Math.max(0, this.bump - dt);
    if (this.out >= 0) {
      this.out += dt;
      if (this.out > 1.6) {
        this.man.setVisible(false);
        this.go += dt * Math.min(5, (this.out - 1.6) * 1.8);
      }
      if (this.out > 9) ev = 'gone';
    }
    this.pose();
    this.man.update(dt, cam, { yaw: Math.atan2(p.x - this.x, p.z - this.z), speed: 0, act: this.out < 0 && !near ? (this.t * 0.8) % 1 : -1, happy: this.out >= 0 || near });
    return ev;
  }
  get left(): number {
    return NEED - this.done;
  }
  dispose(): void {
    this.circ.off = true;
    for (const o of [this.truck, this.mud, this.man.root]) o.removeFromParent();
    this.mud.geometry.dispose();
    (this.mud.material as THREE.Material).dispose();
    this.man.dispose();
  }
}
