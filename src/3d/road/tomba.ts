/* ============================================================
 *  O QUE CAI QUANDO O CAMINHÃO PASSA POR CIMA — placa e mourão de cerca. Cai para o lado da pancada, dobrado no pé,
 *  acelera como coisa que tomba e assenta no chão que estiver ali (barranco inclusive). O arame desce junto.
 * ============================================================ */
import * as THREE from 'three';

export interface Corpo {
  x: number;
  z: number;
  yaw: number;
  /** do eixo para trás e para a frente (m) */
  re: number;
  frente: number;
}
interface Cai {
  /** eixo do tombo (deitado no chão), ângulo, velocidade e até onde vai */
  ax: number;
  az: number;
  a: number;
  w: number;
  fim: number;
}
interface Placa {
  dono: THREE.Object3D;
  o: THREE.Object3D;
  s: number;
  meia: number;
  q0: THREE.Quaternion;
  cai?: Cai;
}
interface Cerca {
  dono: THREE.Object3D;
  malha: THREE.Mesh;
  fio: THREE.LineSegments;
  postes: [[number, number, number], number][];
  /** o que já caiu: vértices do mourão e do arame com a posição de pé */
  queda: Map<number, { cai: Cai; v: { a: THREE.BufferAttribute; i: number; p: THREE.Vector3 }[] }>;
}
const MEIA = 1.32;
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _e = new THREE.Vector3();
export class Tomba {
  private placas: Placa[] = [];
  private cercas: Cerca[] = [];
  constructor(private chao: (x: number, z: number, s: number) => number) {}
  placa(dono: THREE.Object3D, o: THREE.Object3D, s: number, meia: number): void {
    this.placas.push({ dono, o, s, meia, q0: o.quaternion.clone() });
  }
  cerca(dono: THREE.Object3D, malha: THREE.Mesh, fio: THREE.LineSegments, postes: Cerca['postes']): void {
    this.cercas.push({ dono, malha, fio, postes, queda: new Map() });
  }
  larga(dono: THREE.Object3D): void {
    this.placas = this.placas.filter((p) => p.dono !== dono);
    this.cercas = this.cercas.filter((c) => c.dono !== dono);
  }
  private dentro(l: Corpo[], x: number, z: number): Corpo | null {
    for (const b of l) {
      const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), k = Math.sin(b.yaw);
      if (Math.abs(dx * c - dz * k) < MEIA && dx * k + dz * c > -b.re && dx * k + dz * c < b.frente) return b;
    }
    return null;
  }
  private cai(b: Corpo, v: number, x: number, y: number, z: number, s: number): Cai {
    const g = v < 0 ? -1 : 1;
    const dx = Math.sin(b.yaw) * g, dz = Math.cos(b.yaw) * g;
    // para onde tomba o chão sobe ou desce: a peça deita nele
    const alto = Math.atan2(this.chao(x + dx * 2, z + dz * 2, s) - y, 2);
    return { ax: dz, az: -dx, a: 0, w: Math.min(5, 1.2 + Math.abs(v) * 0.28), fim: Math.PI / 2 - Math.max(-0.5, Math.min(0.6, alto)) - 0.03 };
  }
  private anda(c: Cai, dt: number): boolean {
    if (c.a >= c.fim && c.w === 0) return false;
    c.w += Math.sin(Math.max(0.15, c.a)) * 9 * dt;
    c.a += c.w * dt;
    if (c.a > c.fim) {
      c.a = c.fim;
      // um pulinho no chão e para
      c.w = c.w > 1.6 ? -c.w * 0.18 : 0;
    }
    return true;
  }
  /** devolve quanta pancada levou neste passo: 0 nada, 1 mourão, 3 placa */
  passo(dt: number, s: number, v: number, corpos: Corpo[]): number {
    if (!(dt > 0)) return 0;
    let bateu = 0;
    for (const p of this.placas) {
      if (Math.abs(p.s - s) > 60) continue;
      if (!p.cai && Math.abs(v) > 0.3 && Math.abs(p.s - s) < 32) {
        p.o.getWorldPosition(_v);
        _e.set(1, 0, 0).applyQuaternion(p.o.quaternion);
        for (const k of [0, -1, 1]) {
          const b = this.dentro(corpos, _v.x + _e.x * p.meia * k, _v.z + _e.z * p.meia * k);
          if (!b) continue;
          p.cai = this.cai(b, v, _v.x, _v.y, _v.z, p.s);
          bateu = Math.max(bateu, 3);
          break;
        }
      }
      if (p.cai && this.anda(p.cai, dt)) p.o.quaternion.setFromAxisAngle(_e.set(p.cai.ax, 0, p.cai.az), p.cai.a).multiply(p.q0);
    }
    for (const c of this.cercas) {
      const o = c.dono.position;
      if (Math.abs(v) > 0.3)
        for (let i = 0; i < c.postes.length; i++) {
          const [p, ps] = c.postes[i];
          if (Math.abs(ps - s) > 32 || c.queda.has(i)) continue;
          const b = this.dentro(corpos, p[0] + o.x, p[2] + o.z);
          if (!b) continue;
          const v3: { a: THREE.BufferAttribute; i: number; p: THREE.Vector3 }[] = [];
          for (const a of [c.malha.geometry.attributes.position, c.fio.geometry.attributes.position] as THREE.BufferAttribute[])
            for (let k = 0; k < a.count; k++) if (Math.abs(a.getX(k) - p[0]) < 0.45 && Math.abs(a.getZ(k) - p[2]) < 0.45) v3.push({ a, i: k, p: new THREE.Vector3().fromBufferAttribute(a, k) });
          c.queda.set(i, { cai: this.cai(b, v, p[0] + o.x, p[1] + o.y, p[2] + o.z, ps), v: v3 });
          bateu = Math.max(bateu, 1);
        }
      for (const [i, f] of c.queda) {
        if (!this.anda(f.cai, dt)) continue;
        const [p] = c.postes[i];
        _q.setFromAxisAngle(_e.set(f.cai.ax, 0, f.cai.az), f.cai.a);
        for (const k of f.v) {
          _v.set(k.p.x - p[0], k.p.y - p[1], k.p.z - p[2]).applyQuaternion(_q);
          k.a.setXYZ(k.i, p[0] + _v.x, p[1] + Math.max(_v.y, -0.3) + 0.03, p[2] + _v.z);
          k.a.needsUpdate = true;
        }
      }
    }
    return bateu;
  }
}
