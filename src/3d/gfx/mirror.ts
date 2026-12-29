/* ============================================================
 *  GFX — ESPELHO DE CHÃO: a cena vista de baixo do plano y = 0, em imagem menor, para piso polido e poça.
 *    const m = new FloorMirror(640);  material.uniforms.tDiffuse.value = m.texture;  material.uniforms.textureMatrix.value = m.matrix;
 *    m.render(renderer, cena, camera, chao, [vidros, ...]);   // antes de desenhar a cena; `chao` e a lista somem no reflexo
 *  No shader: vU = textureMatrix * vec4(position, 1.0);  cor = texture2D(tDiffuse, vU.xy / vU.w)
 * ============================================================ */
import * as THREE from 'three';

const _f = new THREE.Vector3();
const _u = new THREE.Vector3();
const _q = new THREE.Vector4();
const _c = new THREE.Vector4();
const _pl = new THREE.Plane();
export class FloorMirror {
  readonly matrix = new THREE.Matrix4();
  private rt: THREE.WebGLRenderTarget;
  private under = new THREE.PerspectiveCamera();
  constructor(px: number, samples = 0) {
    this.rt = new THREE.WebGLRenderTarget(px, px >> 1, { type: THREE.HalfFloatType, samples });
    this.under.matrixAutoUpdate = this.under.matrixWorldAutoUpdate = false;
  }
  get texture(): THREE.Texture {
    return this.rt.texture;
  }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, c: THREE.PerspectiveCamera, floor: THREE.Object3D, hide: THREE.Object3D[] = []): void {
    const u = this.under;
    c.updateMatrixWorld();
    floor.updateWorldMatrix(true, false);
    u.position.setFromMatrixPosition(c.matrixWorld);
    u.position.y *= -1;
    _f.set(0, 0, -1).transformDirection(c.matrixWorld);
    _u.set(0, 1, 0).transformDirection(c.matrixWorld);
    _f.y *= -1;
    _u.y *= -1;
    u.up.copy(_u);
    u.lookAt(_f.add(u.position));
    u.updateMatrix();
    u.matrixWorld.copy(u.matrix);
    u.matrixWorldInverse.copy(u.matrixWorld).invert();
    u.projectionMatrix.copy(c.projectionMatrix);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(u.projectionMatrix).multiply(u.matrixWorldInverse).multiply(floor.matrixWorld);
    // plano de perto encostado no chão: nada de baixo dele aparece
    _pl.setComponents(0, 1, 0, -0.004).applyMatrix4(u.matrixWorldInverse);
    const e = u.projectionMatrix.elements;
    _q.set((Math.sign(_pl.normal.x) + e[8]) / e[0], (Math.sign(_pl.normal.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _c.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant).multiplyScalar(2 / (_pl.normal.x * _q.x + _pl.normal.y * _q.y + _pl.normal.z * _q.z + _pl.constant * _q.w));
    e[2] = _c.x;
    e[6] = _c.y;
    e[10] = _c.z + 1;
    e[14] = _c.w;
    u.projectionMatrixInverse.copy(u.projectionMatrix).invert();
    const off = [floor, ...hide];
    const was = off.map((o) => o.visible);
    for (const o of off) o.visible = false;
    const to = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, u);
    r.setRenderTarget(to);
    off.forEach((o, i) => (o.visible = was[i]));
  }
  dispose(): void {
    this.rt.dispose();
  }
}
