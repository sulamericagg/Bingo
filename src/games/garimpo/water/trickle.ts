/* ============================================================
 *  GARIMPO BRUTO — água derramada no chão: um fio que desce pelo terreno a partir de onde caiu, abre
 *  poça onde para e seca em alguns segundos. É só a pele (o volume de verdade está em sim.ts).
 *  Uma malha só para todos os fios (1 desenho), alocada uma vez.
 * ============================================================ */
import * as THREE from 'three';
import type { Terrain } from '../terrain';

const STREAMS = 5;
const PTS = 34;
const STEP = 0.22;
const DRY = 7;

interface Stream {
  on: boolean;
  /** pontos do caminho (x, z) */
  p: Float32Array;
  n: number;
  /** ponta: distância já andada; idade desde a última água */
  head: number;
  age: number;
  vol: number;
}
const _n = new THREE.Vector3();

export class Trickle {
  readonly mesh: THREE.Mesh;
  private s: Stream[] = [];
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;
  constructor(private T: Terrain) {
    const V = STREAMS * PTS * 3;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(V * 3), 3);
    this.nor = new THREE.BufferAttribute(new Float32Array(V * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(V * 4), 4);
    const ix: number[] = [];
    for (let s = 0; s < STREAMS; s++) {
      for (let i = 0; i < PTS - 1; i++) {
        const a = (s * PTS + i) * 3;
        for (const o of [0, 1]) ix.push(a + o, a + o + 3, a + o + 1, a + o + 1, a + o + 3, a + o + 4);
      }
      this.s.push({ on: false, p: new Float32Array(PTS * 2), n: 0, head: 0, age: 0, vol: 0 });
    }
    g.setIndex(ix);
    for (const a of [this.pos, this.nor, this.col]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('color', this.col);
    this.mesh = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, specular: 0xbfd4e0, shininess: 160, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }
  add(x: number, z: number, vol: number): void {
    let best: Stream | null = null;
    for (const q of this.s) if (q.on && q.age < 2 && Math.hypot(q.p[0] - x, q.p[1] - z) < 0.7) best = q;
    if (!best) {
      best = this.s.find((q) => !q.on) ?? this.s.reduce((a, b) => (a.age > b.age ? a : b));
      best.on = true;
      best.vol = 0;
      best.head = 0;
      this.path(best, x, z);
    }
    best.vol = Math.min(0.12, best.vol + vol);
    best.age = 0;
  }
  /** desce pelo terreno em passos curtos; para no fundo de um buraco ou no plano */
  private path(q: Stream, x: number, z: number): void {
    const T = this.T;
    let dx = 0;
    let dz = 0;
    q.n = 0;
    for (let i = 0; i < PTS; i++) {
      q.p[i * 2] = x;
      q.p[i * 2 + 1] = z;
      q.n = i + 1;
      T.normalAt(x, z, _n);
      const s = Math.hypot(_n.x, _n.z);
      if (s < 0.035 && i > 1) break;
      // inércia pequena + um tremido: não desce em linha de régua
      const w = Math.sin(i * 1.7 + x * 3) * 0.25;
      dx = dx * 0.45 + (_n.x - _n.z * w) * (0.55 / Math.max(0.04, s));
      dz = dz * 0.45 + (_n.z + _n.x * w) * (0.55 / Math.max(0.04, s));
      const l = Math.hypot(dx, dz) || 1;
      const nx = x + (dx / l) * STEP;
      const nz = z + (dz / l) * STEP;
      if (T.heightAt(nx, nz) > T.heightAt(x, z) + 0.004) break;
      x = nx;
      z = nz;
    }
  }
  update(dt: number, waterY: (x: number, z: number) => number): void {
    let any = false;
    const P = this.pos.array as Float32Array;
    const C = this.col.array as Float32Array;
    const N = this.nor.array as Float32Array;
    const T = this.T;
    this.s.forEach((q, si) => {
      const v0 = si * PTS * 3;
      if (q.on) {
        q.age += dt;
        q.head += dt * (1.1 + q.vol * 8);
        if (q.age > DRY) q.on = false;
      }
      if (!q.on) {
        for (let i = v0; i < v0 + PTS * 3; i++) C[i * 4 + 3] = 0;
        return;
      }
      any = true;
      // comprimento que o volume molha: fio mais comprido com mais água
      const reach = Math.min((q.n - 1) * STEP, 0.25 + q.vol * 90, q.head);
      const fade = Math.min(1, (DRY - q.age) / 3);
      const W = 0.1 + Math.sqrt(q.vol) * 0.75;
      for (let i = 0; i < PTS; i++) {
        const d = Math.min(i * STEP, reach);
        const f = Math.min(q.n - 1, d / STEP);
        const a = Math.floor(f);
        const b = Math.min(q.n - 1, a + 1);
        const k = f - a;
        const x = q.p[a * 2] + (q.p[b * 2] - q.p[a * 2]) * k;
        const z = q.p[a * 2 + 1] + (q.p[b * 2 + 1] - q.p[a * 2 + 1]) * k;
        let tx = q.p[b * 2] - q.p[a * 2];
        let tz = q.p[b * 2 + 1] - q.p[a * 2 + 1];
        const l = Math.hypot(tx, tz);
        if (l < 1e-4) {
          tx = q.n > 1 ? q.p[(q.n - 1) * 2] - q.p[(q.n - 2) * 2] : 1;
          tz = q.n > 1 ? q.p[(q.n - 1) * 2 + 1] - q.p[(q.n - 2) * 2 + 1] : 0;
        }
        const L = Math.hypot(tx, tz) || 1;
        // poça onde cai e onde para; fio no meio
        const e0 = Math.max(0, 1 - d / 0.5);
        const e1 = Math.max(0, 1 - (reach - d) / 0.55);
        const past = i * STEP > reach + STEP ? 0 : 1;
        const w = past * W * (0.4 + 0.12 * Math.sin(i * 2.1) + Math.sqrt(Math.max(0, 1 - (1 - e0) ** 2)) * 0.8 + Math.sqrt(Math.max(0, 1 - (1 - e1) ** 2)) * 1.0) * (i === 0 || i * STEP >= reach ? 0.25 : 1);
        for (let j = 0; j < 3; j++) {
          const o = v0 + i * 3 + j;
          const sd = (j - 1) * w * 0.5;
          const px = x + (-tz / L) * sd;
          const pz = z + (tx / L) * sd;
          const y = T.heightAt(px, pz);
          P[o * 3] = px;
          P[o * 3 + 1] = y + 0.012 + (j === 1 ? 0.012 : 0);
          P[o * 3 + 2] = pz;
          T.normalAt(px, pz, _n);
          N[o * 3] = _n.x + (-tz / L) * (j - 1) * 0.35;
          N[o * 3 + 1] = _n.y;
          N[o * 3 + 2] = _n.z + (tx / L) * (j - 1) * 0.35;
          C[o * 4] = 0.36;
          C[o * 4 + 1] = 0.44;
          C[o * 4 + 2] = 0.46;
          C[o * 4 + 3] = past * fade * (j === 1 ? 0.72 : 0.1) * (waterY(px, pz) > y ? 0 : 1);
        }
      }
    });
    this.mesh.visible = any;
    if (any) this.pos.needsUpdate = this.nor.needsUpdate = this.col.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
