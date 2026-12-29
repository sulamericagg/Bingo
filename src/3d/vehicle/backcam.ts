/* ============================================================
 *  CÂMERA DE RÉ — um quadro com o que está atrás do último corpo, com a guia de para onde ele vai (verde, amarela e
 *  vermelha perto) desenhada no chão só para esta câmera.
 *    const c = new BackCam(cena); c.look(corpo, z, y); c.guide(curva, meiaLargura); c.take(renderer, cena, tier);
 *    c.draw(renderer, W, H, [x, y, w, h]);
 * ============================================================ */
import * as THREE from 'three';

const LAYER = 5;
const N = 16;
const LEN = 11;
export class BackCam {
  private cam = new THREE.PerspectiveCamera(64, 2.1, 0.2, 140);
  private rt: THREE.WebGLRenderTarget | null = null;
  private lines: THREE.Mesh;
  private n = 0;
  private quad: { s: THREE.Scene; c: THREE.OrthographicCamera; m: THREE.MeshBasicMaterial } | null = null;
  constructor(scene: THREE.Object3D) {
    this.cam.layers.enable(LAYER);
    const g = new THREE.BufferGeometry();
    const col: number[] = [];
    const idx: number[] = [];
    for (let sd = 0; sd < 2; sd++)
      for (let i = 0; i <= N; i++) {
        const z = (i / N) * LEN;
        const c = z < 1.6 ? [1, 0.18, 0.1] : z < 4 ? [1, 0.75, 0.1] : [0.15, 1, 0.35];
        col.push(...c, ...c);
        if (i < N) {
          const a = sd * (N + 1) * 2 + i * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
    // travessas a 1,6, 4 e 8 m
    [1.6, 4, 8].forEach((_, k) => {
      const a = (N + 1) * 4 + k * 4;
      const c = [[1, 0.18, 0.1], [1, 0.75, 0.1], [0.15, 1, 0.35]][k];
      for (let i = 0; i < 4; i++) col.push(...c);
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(col.length), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    this.lines = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    this.lines.layers.set(LAYER);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 20;
    this.lines.visible = false;
    scene.add(this.lines);
  }
  /** pendura no corpo: `z` da traseira dele, altura da câmera; `k` = curva da ré (1/raio, + = vai para +x), `hw` meia-largura */
  look(o: THREE.Object3D, z: number, y: number, k: number, hw: number): void {
    o.updateWorldMatrix(true, false);
    const { cam, lines } = this;
    cam.position.set(0, y, z - 0.1).applyMatrix4(o.matrixWorld);
    const r = new THREE.Euler().setFromQuaternion(o.getWorldQuaternion(new THREE.Quaternion()), 'YXZ');
    // a câmera já nasce olhando para −z, que é a traseira do corpo
    cam.rotation.set(r.x - 0.5, r.y, 0, 'YXZ');
    lines.position.set(o.position.x, o.position.y, o.position.z);
    lines.rotation.copy(o.rotation);
    const p = lines.geometry.attributes.position as THREE.BufferAttribute;
    const at = (i: number, d: number, x: number) => {
      const a = k * d;
      const cx = Math.abs(k) > 1e-4 ? (1 - Math.cos(a)) / k : 0;
      const cz = Math.abs(k) > 1e-4 ? Math.sin(a) / k : d;
      p.setXYZ(i, cx + x * Math.cos(a), 0.06, z - cz + x * Math.sin(a));
    };
    let i = 0;
    for (const sd of [1, -1]) for (let q = 0; q <= N; q++) {
      at(i++, (q / N) * LEN, sd * hw);
      at(i++, (q / N) * LEN, sd * (hw - 0.13));
    }
    for (const d of [1.6, 4, 8]) {
      at(i++, d, hw);
      at(i++, d, -hw);
      at(i++, d + 0.13, hw);
      at(i++, d + 0.13, -hw);
    }
    p.needsUpdate = true;
  }
  private last = 0;
  take(r: THREE.WebGLRenderer, scene: THREE.Scene, tier: number): void {
    // acabou de abrir: a imagem guardada é de outro lugar
    const now = performance.now();
    if (now - this.last > 400) this.n = 0;
    this.last = now;
    if (this.n++ % (tier >= 2 ? 2 : 3)) return;
    const w = [220, 280, 380, 520][tier];
    this.rt ??= new THREE.WebGLRenderTarget(w, Math.round(w / 2.1), { type: THREE.HalfFloatType });
    const was = r.getRenderTarget();
    const su = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    this.lines.visible = true;
    r.setRenderTarget(this.rt);
    r.render(scene, this.cam);
    r.setRenderTarget(was);
    this.lines.visible = false;
    r.shadowMap.autoUpdate = su;
  }
  /** retângulo em pontos da tela, a partir do canto de cima à esquerda */
  draw(r: THREE.WebGLRenderer, W: number, H: number, [x, y, w, h]: number[]): void {
    if (!this.rt) return;
    if (!this.quad) {
      const m = new THREE.MeshBasicMaterial({ map: this.rt.texture, depthTest: false, side: THREE.DoubleSide });
      const s = new THREE.Scene();
      const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x3a4048, depthTest: false }));
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2 - 3 / w, 2 - 3 / h), m);
      q.renderOrder = 1;
      // como no espelho: o que está à esquerda do motorista aparece à esquerda
      q.scale.x = -1;
      s.add(back, q);
      this.quad = { s, c: new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), m };
    }
    const auto = r.autoClear;
    r.autoClear = false;
    r.setScissorTest(true);
    r.setViewport(x, H - y - h, w, h);
    r.setScissor(x, H - y - h, w, h);
    r.render(this.quad.s, this.quad.c);
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    r.autoClear = auto;
  }
  dispose(): void {
    this.rt?.dispose();
    this.lines.removeFromParent();
    this.lines.geometry.dispose();
  }
}
