/* ============================================================
 *  BLOOP PINK — móveis iguais em lote: seis prateleiras do mesmo tipo = uma chamada de desenho por
 *  material, em vez de seis. Portas, gavetas e esteiras continuam soltas (mexem sozinhas).
 *  A lista de quem aparece é refeita só quando muda (câmera + salas.ts).
 * ============================================================ */
import * as THREE from 'three';
import type { Furn } from './shop';

interface Lote {
  l: Furn[];
  m: THREE.InstancedMesh[];
  key: string;
}
const _s = new THREE.Sphere();
const _m = new THREE.Matrix4();

export class Lotes {
  readonly group = new THREE.Group();
  private lotes: Lote[] = [];
  private fr = new THREE.Frustum();
  constructor() {
    this.group.name = 'lotes';
  }
  private static fixas(f: Furn): THREE.Mesh[] {
    return f.g.children.filter((c) => c.userData.fixa) as THREE.Mesh[];
  }
  /** refaz os lotes (móvel novo, tirado ou mudado de lugar) */
  sync(furn: Furn[]): void {
    this.clear();
    const by = new Map<string, Furn[]>();
    for (const f of furn) {
      for (const m of Lotes.fixas(f)) m.visible = true;
      const l = by.get(f.sv.k);
      if (l) l.push(f);
      else by.set(f.sv.k, [f]);
    }
    for (const l of by.values()) {
      if (l.length < 2) continue;
      const base = Lotes.fixas(l[0]);
      if (!base.length || l.some((f) => Lotes.fixas(f).length !== base.length)) continue;
      const m = base.map((b) => {
        const im = new THREE.InstancedMesh(b.geometry, b.material, l.length);
        im.frustumCulled = false;
        im.receiveShadow = b.receiveShadow;
        im.renderOrder = b.renderOrder;
        im.count = 0;
        this.group.add(im);
        return im;
      });
      for (const f of l) {
        f.g.updateMatrixWorld(true);
        for (const c of Lotes.fixas(f)) c.visible = false;
      }
      this.lotes.push({ l, m, key: '' });
    }
  }
  /** quem aparece neste quadro; `cam` nulo = todos (foto e câmera de segurança) */
  update(cam: THREE.Camera | null, sees: (f: Furn) => boolean): void {
    if (cam) this.fr.setFromProjectionMatrix(_m.multiplyMatrices((cam as THREE.PerspectiveCamera).projectionMatrix, cam.matrixWorldInverse));
    for (const L of this.lotes) {
      let key = '';
      for (const f of L.l) {
        _s.center.set(f.sv.x, f.def.h / 2, f.sv.z);
        _s.radius = Math.hypot(f.def.w, f.def.d, f.def.h) / 2 + 0.35;
        key += f.g.visible && (!cam || (this.fr.intersectsSphere(_s) && sees(f))) ? '1' : '0';
      }
      if (key === L.key) continue;
      L.key = key;
      let n = 0;
      L.l.forEach((f, i) => {
        if (key[i] === '0') return;
        for (const m of L.m) m.setMatrixAt(n, f.g.matrixWorld);
        n++;
      });
      for (const m of L.m) {
        m.count = n;
        m.visible = n > 0;
        m.instanceMatrix.needsUpdate = true;
      }
    }
  }
  private clear(): void {
    // a geometria é do móvel: só solta os lotes
    for (const L of this.lotes) for (const m of L.m) (m.removeFromParent(), m.dispose());
    this.lotes = [];
  }
  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
