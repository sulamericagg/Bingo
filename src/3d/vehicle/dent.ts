/* ============================================================
 *  LATARIA QUE AMASSA — empurra os vértices perto da pancada para dentro, com dobras irregulares, e guarda a forma
 *  original para desamassar na oficina. Só mexe na hora da batida: por quadro não custa nada.
 *    const d = new Dents(caminhao, (o) => o === interior);  d.hit(ponto, direcao, 0.6);  d.reset();
 * ============================================================ */
import * as THREE from 'three';
import { lump } from '../model/mb';

const _p = new THREE.Vector3();
const _d = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
/** o quanto um ponto pode sair do lugar (m) */
const MAX = 0.5;
interface Skin {
  m: THREE.Mesh;
  /** posições e normais de fábrica (só depois da primeira pancada) */
  p: Float32Array | null;
  n: Float32Array | null;
  /** vidro: nunca entorta. Quebra (some o pedaço) ou fica como está; aqui a lista de triângulos de fábrica */
  vidro: boolean;
  ix: ArrayLike<number> | null;
}
export class Dents {
  private list: Skin[] = [];
  /** `estilhaca`: o vidro perto da pancada quebra e some (carros do trânsito) */
  constructor(private root: THREE.Object3D, skip: (o: THREE.Object3D) => boolean = () => false, private estilhaca = false) {
    const walk = (o: THREE.Object3D) => {
      if (skip(o)) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && m.geometry.attributes.normal) this.list.push({ m, p: null, n: null, ix: null, vidro: m.renderOrder === 1 && (m.material as THREE.Material).transparent === true });
      o.children.forEach(walk);
    };
    walk(root);
  }
  /** pedaços de vidro que sumiram na última pancada */
  quebrou = 0;
  private quebra(s: Skin, r: number): number {
    const g = s.m.geometry, ix = g.index, p = g.attributes.position as THREE.BufferAttribute;
    if (!ix) return 0;
    let n = 0;
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
      if (a === b) continue;
      const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3 - _p.x, y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3 - _p.y, z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 - _p.z;
      if (x * x + y * y + z * z > r * r) continue;
      s.ix ??= (ix.array as Uint16Array).slice();
      ix.setX(i + 1, a);
      ix.setX(i + 2, a);
      n++;
    }
    if (n) ix.needsUpdate = true;
    return n;
  }
  /** ponto e direção no mundo; k = força 0..1. Devolve quantos vértices saíram do lugar */
  hit(at: THREE.Vector3, dir: THREE.Vector3, k: number, wide = 1): number {
    let moved = 0;
    this.quebrou = 0;
    const R = (0.75 + k * 0.95) * wide;
    const deep = 0.1 + k * 0.42;
    for (const s of this.list) {
      const { m } = s;
      m.updateWorldMatrix(true, false);
      const g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      _m.copy(m.matrixWorld).invert();
      _p.copy(at).applyMatrix4(_m);
      const size = _s.setFromMatrixScale(_m).x;
      const r = R * size;
      if (_p.distanceTo(g.boundingSphere!.center) > g.boundingSphere!.radius + r) continue;
      if (s.vidro) {
        if (this.estilhaca && k > 0.16) this.quebrou += this.quebra(s, r * 1.25);
        continue;
      }
      _d.copy(dir).transformDirection(_m);
      const pos = g.attributes.position as THREE.BufferAttribute;
      const nor = g.attributes.normal as THREE.BufferAttribute;
      const fresh = this.keep(s);
      const o = s.p!;
      let any = false;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const q = ((x - _p.x) ** 2 + (y - _p.y) ** 2 + (z - _p.z) ** 2) / (r * r);
        if (q >= 1) continue;
        const f = (1 - q) * (1 - q);
        const a = lump(x * 0.9, y * 0.9, z * 0.9);
        const b = lump(z * 1.3 + 4, x * 1.3, y * 1.3 + 2);
        const push = deep * size * f * (0.75 + a * 0.55);
        const fold = deep * size * f * 0.28;
        let nx = x + _d.x * push + b * fold;
        let ny = y + _d.y * push + a * fold * 0.7;
        let nz = z + _d.z * push + (a - b) * fold * 0.6;
        const ex = nx - o[i * 3];
        const ey = ny - o[i * 3 + 1];
        const ez = nz - o[i * 3 + 2];
        const l = Math.hypot(ex, ey, ez);
        const top = MAX * size;
        if (l > top) {
          nx = o[i * 3] + (ex / l) * top;
          ny = o[i * 3 + 1] + (ey / l) * top;
          nz = o[i * 3 + 2] + (ez / l) * top;
        }
        pos.setXYZ(i, nx, ny, nz);
        // a luz quebra nas dobras
        const t = f * (0.35 + k * 0.5);
        const vx = nor.getX(i) + b * t;
        const vy = nor.getY(i) + a * t;
        const vz = nor.getZ(i) + (a - b) * t;
        const w = Math.hypot(vx, vy, vz) || 1;
        nor.setXYZ(i, vx / w, vy / w, vz / w);
        any = true;
        moved++;
      }
      if (any) pos.needsUpdate = nor.needsUpdate = true;
      else if (fresh) s.p = s.n = null;
    }
    return moved;
  }
  /** guarda a forma de fábrica; true = foi agora */
  private keep(s: Skin): boolean {
    if (s.p) return false;
    const pos = s.m.geometry.attributes.position as THREE.BufferAttribute;
    const nor = s.m.geometry.attributes.normal as THREE.BufferAttribute;
    s.p = new Float32Array(pos.count * 3);
    s.n = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      s.p[i * 3] = pos.getX(i);
      s.p[i * 3 + 1] = pos.getY(i);
      s.p[i * 3 + 2] = pos.getZ(i);
      s.n[i * 3] = nor.getX(i);
      s.n[i * 3 + 1] = nor.getY(i);
      s.n[i * 3 + 2] = nor.getZ(i);
    }
    return true;
  }
  /** entorta livre: `f` recebe cada ponto no referencial da peça inteira, muda no lugar e diz se mexeu */
  bend(f: (p: THREE.Vector3) => boolean): void {
    this.root.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const to = new THREE.Matrix4();
    for (const s of this.list) {
      to.multiplyMatrices(inv, s.m.matrixWorld);
      _m.copy(to).invert();
      const pos = s.m.geometry.attributes.position as THREE.BufferAttribute;
      const fresh = this.keep(s);
      let any = false;
      for (let i = 0; i < pos.count; i++) {
        _p.fromBufferAttribute(pos, i).applyMatrix4(to);
        if (!f(_p)) continue;
        _p.applyMatrix4(_m);
        pos.setXYZ(i, _p.x, _p.y, _p.z);
        any = true;
      }
      if (any) pos.needsUpdate = true;
      else if (fresh) s.p = s.n = null;
    }
  }
  reset(): void {
    for (const s of this.list) {
      if (s.ix) {
        (s.m.geometry.index!.array as Uint16Array).set(s.ix);
        s.m.geometry.index!.needsUpdate = true;
        s.ix = null;
      }
      if (!s.p) continue;
      const pos = s.m.geometry.attributes.position as THREE.BufferAttribute;
      const nor = s.m.geometry.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(i, s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]);
        nor.setXYZ(i, s.n![i * 3], s.n![i * 3 + 1], s.n![i * 3 + 2]);
      }
      pos.needsUpdate = nor.needsUpdate = true;
      s.p = s.n = null;
    }
  }
}
