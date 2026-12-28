/* ============================================================
 *  GARIMPO — PISOS E PAREDES das construções para quem anda a pé: varanda, degraus, laje e cômodo.
 *  O terreno continua sendo o chão de máquina; aqui ficam só retângulos por cima dele.
 *  Sem alocação por quadro.
 * ============================================================ */
import * as THREE from 'three';

/** pisos e paredes no referencial da construção (frente +z) */
export interface Walk {
  /** x0, z0, x1, z1, altura em z0, altura em z1 (iguais = plano; diferentes = escada), rampa em volta (m) */
  floors: [number, number, number, number, number, number, number?][];
  /** x0, z0, x1, z1 */
  walls: [number, number, number, number][];
}
interface Rect {
  x: number;
  z: number;
  s: number;
  c: number;
  hx: number;
  hz: number;
  y0: number;
  y1: number;
  soft: number;
  id: string;
}
export class Floors {
  private fl: Rect[] = [];
  private wl: Rect[] = [];
  constructor(private built: (id: string) => boolean) {}
  clear(): void {
    this.fl.length = this.wl.length = 0;
  }
  add(id: string, o: THREE.Object3D, w: Walk): void {
    const v = new THREE.Vector3();
    const s = Math.sin(o.rotation.y);
    const c = Math.cos(o.rotation.y);
    o.updateMatrixWorld(true);
    const rect = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, soft: number): Rect => {
      o.localToWorld(v.set((x0 + x1) / 2, 0, (z0 + z1) / 2));
      return { x: v.x, z: v.z, s, c, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, y0: v.y + y0, y1: v.y + y1, soft, id };
    };
    for (const f of w.floors) this.fl.push(rect(f[0], f[1], f[2], f[3], f[4], f[5], f[6] ?? 0));
    for (const f of w.walls) this.wl.push(rect(f[0], f[1], f[2], f[3], 0, 0, 0));
  }
  /** altura do piso em (x,z), nunca abaixo do terreno `h`. `wheel`: só lajes com rampa (o carrinho não sobe degrau) */
  at(x: number, z: number, h: number, wheel = false): number {
    let y = h;
    for (const f of this.fl) {
      const dx = x - f.x;
      const dz = z - f.z;
      const R = f.hx + f.hz + f.soft;
      if (dx > R || dx < -R || dz > R || dz < -R || (wheel && !f.soft) || !this.built(f.id)) continue;
      const lx = Math.abs(dx * f.c - dz * f.s) - f.hx;
      const lz = dx * f.s + dz * f.c;
      const oz = Math.abs(lz) - f.hz;
      const out = Math.max(lx, oz);
      if (out > f.soft) continue;
      let q = f.y0 + (f.y1 - f.y0) * Math.max(0, Math.min(1, (lz + f.hz) / (2 * f.hz)));
      if (out > 0) q = q + (h - q) * (out / f.soft);
      if (q > y) y = q;
    }
    return y;
  }
  /** tira um círculo de raio r de dentro das paredes; devolve em `p` */
  push(p: { x: number; z: number }, r: number): void {
    for (const f of this.wl) {
      const dx = p.x - f.x;
      const dz = p.z - f.z;
      const R = f.hx + f.hz + r;
      if (dx > R || dx < -R || dz > R || dz < -R || !this.built(f.id)) continue;
      let lx = dx * f.c - dz * f.s;
      let lz = dx * f.s + dz * f.c;
      const qx = Math.max(-f.hx, Math.min(f.hx, lx));
      const qz = Math.max(-f.hz, Math.min(f.hz, lz));
      const ex = lx - qx;
      const ez = lz - qz;
      const d = Math.hypot(ex, ez);
      if (d >= r) continue;
      if (d > 1e-5) {
        lx = qx + (ex / d) * r;
        lz = qz + (ez / d) * r;
      } else if (f.hx - Math.abs(lx) < f.hz - Math.abs(lz)) lx = (lx < 0 ? -1 : 1) * (f.hx + r);
      else lz = (lz < 0 ? -1 : 1) * (f.hz + r);
      p.x = f.x + lx * f.c + lz * f.s;
      p.z = f.z - lx * f.s + lz * f.c;
    }
  }
}
