/* ============================================================
 *  PALHEIRO MALUCO — muitas cópias da mesma coisa, desenhadas com o mínimo.
 *  A cada quadro a vista empurra as cópias (push); aqui cada uma é testada contra a câmera (fora = não vai),
 *  escolhe 1 de 3 níveis de detalhe com folga (não fica piscando) e troca com pontilhado de 0,25 s.
 * ============================================================ */
import * as THREE from 'three';

const _s = new THREE.Sphere();
const _v = new THREE.Vector3();
/** o que a câmera vê neste quadro (atualizado uma vez por quadro) */
export const VIEW = { fr: new THREE.Frustum(), cam: new THREE.Vector3(), dt: 0.016, k: 1 };
const _pm = new THREE.Matrix4();
export function setView(cam: THREE.Camera, dt: number, k: number): void {
  _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  VIEW.fr.setFromProjectionMatrix(_pm);
  cam.getWorldPosition(VIEW.cam);
  VIEW.dt = dt;
  VIEW.k = k;
}
export function inView(x: number, y: number, z: number, r: number): boolean {
  _s.center.set(x, y, z);
  _s.radius = r;
  return VIEW.fr.intersectsSphere(_s);
}

export class LodPool {
  readonly group = new THREE.Group();
  private lv: { m: THREE.InstancedMesh; fade: THREE.InstancedBufferAttribute; n: number }[] = [];
  private st = new Map<number, { l: number; from: number; t: number; f: number }>();
  private frame = 0;
  /** quantas entraram no último quadro */
  drawn = 0;
  constructor(geos: THREE.BufferGeometry[], mat: THREE.Material, private max: number, private dist: [number, number], private r: number, tint = false) {
    for (const g0 of geos) {
      const g = g0.clone();
      const m = new THREE.InstancedMesh(g, mat, max);
      const fade = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
      fade.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aFade', fade);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (tint) m.setColorAt(0, new THREE.Color(1, 1, 1));
      m.frustumCulled = false; // o corte é por cópia, em push()
      m.count = 0;
      m.visible = false;
      this.group.add(m);
      this.lv.push({ m, fade, n: 0 });
    }
  }
  begin(): void {
    this.frame++;
    this.drawn = 0;
    for (const l of this.lv) l.n = 0;
  }
  private put(l: number, M: THREE.Matrix4, fade: number, c?: THREE.Color): void {
    const q = this.lv[l];
    if (q.n >= this.max) return;
    q.m.setMatrixAt(q.n, M);
    q.fade.array[q.n] = fade;
    if (c && q.m.instanceColor) q.m.setColorAt(q.n, c);
    q.n++;
  }
  push(id: number, M: THREE.Matrix4, scale = 1, c?: THREE.Color): void {
    const e = M.elements;
    const r = this.r * scale;
    if (!inView(e[12], e[13] + r * 0.4, e[14], r)) return;
    this.drawn++;
    const d = _v.set(e[12], e[13], e[14]).distanceTo(VIEW.cam) / VIEW.k;
    const top = this.lv.length - 1;
    let s = this.st.get(id);
    const want = (k: number) => Math.min(top, d < this.dist[0] * k ? 0 : d < this.dist[1] * k ? 1 : 2);
    if (!s) this.st.set(id, (s = { l: want(1), from: -1, t: 1, f: 0 }));
    // sumiu de vista e voltou: entra direto no nível certo
    if (s.f !== this.frame - 1) (s.l = want(1)), (s.t = 1);
    s.f = this.frame;
    if (s.t >= 1) {
      const n = want(want(1) > s.l ? 0.92 : 1.08);
      if (n !== s.l) (s.from = s.l), (s.l = n), (s.t = 0);
    }
    if (s.t < 1) {
      s.t = Math.min(1, s.t + VIEW.dt * 4);
      if (s.t < 1) {
        this.put(s.l, M, Math.max(0.01, s.t), c);
        this.put(s.from, M, -Math.max(0.01, s.t), c);
        return;
      }
    }
    this.put(s.l, M, 0, c);
  }
  end(): void {
    for (const q of this.lv) {
      q.m.count = q.n;
      q.m.visible = q.n > 0;
      if (!q.n) continue;
      q.m.instanceMatrix.clearUpdateRanges();
      q.m.instanceMatrix.addUpdateRange(0, q.n * 16);
      q.m.instanceMatrix.needsUpdate = true;
      q.fade.needsUpdate = true;
      if (q.m.instanceColor) q.m.instanceColor.needsUpdate = true;
    }
    if (this.st.size > 400) for (const [k, s] of this.st) if (s.f < this.frame - 600) this.st.delete(k);
  }
  dispose(): void {
    for (const q of this.lv) {
      q.m.geometry.dispose();
      q.m.dispose();
    }
  }
}
