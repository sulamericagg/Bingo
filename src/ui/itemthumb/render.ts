/** Figurinhas: a própria peça (ou máquina) desenhada pela placa de vídeo do jogo num quadrinho. Sem imagem pronta. */
import * as THREE from 'three';

const N = 128;
let rt: THREE.WebGLRenderTarget | null = null;
let scene: THREE.Scene | null = null;
const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
const box = new THREE.Box3();
const mid = new THREE.Vector3();
const DIR = new THREE.Vector3(0.75, 0.62, 1).normalize();
const DIR2 = new THREE.Vector3(1, 0.5, 0.9).normalize();
const pv = new THREE.Matrix4();
const vv = new THREE.Vector3();
const buf = new Uint8Array(N * N * 4);
const GAMMA = new Uint8Array(256).map((_, i) => {
  // luz linear → tela, com um ombro suave no claro
  const v = i / 255;
  const m = (v * (2.51 * v * 1.5 + 0.03)) / (v * (2.43 * v * 1.5 + 0.59) + 0.14);
  return Math.round(Math.pow(Math.min(1, Math.max(0, m * 0.6 + v * 0.55)), 1 / 2.2) * 255);
});
/** desenha `o` em `out` (canvas 2D). O objeto não pode estar em outra cena */
export function thumb(R: THREE.WebGLRenderer, o: THREE.Object3D, out: HTMLCanvasElement, wide = false): void {
  rt ??= new THREE.WebGLRenderTarget(N, N, { samples: 4 });
  if (!scene) {
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x9a8468, 2.1));
    const s = new THREE.DirectionalLight(0xfff4e0, 2.6);
    s.position.set(3, 6, 4);
    scene.add(s);
  }
  scene.add(o);
  o.updateMatrixWorld(true);
  box.setFromObject(o);
  box.getCenter(mid);
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  cam.position.copy(mid).addScaledVector(wide ? DIR2 : DIR, (r / Math.sin((cam.fov * Math.PI) / 360)) * (wide ? 0.9 : 0.96));
  cam.lookAt(mid);
  cam.updateMatrixWorld();
  // enquadra pelo que aparece de verdade, não pela caixa (coisa comprida e inclinada enche o quadro)
  cam.updateProjectionMatrix();
  pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert());
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  o.traverse((q) => {
    const p = (q as THREE.Mesh).geometry?.getAttribute('position');
    if (!p || !q.visible) return;
    const st = Math.max(1, (p.count / 1500) | 0);
    for (let i = 0; i < p.count; i += st) {
      vv.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(q.matrixWorld).applyMatrix4(pv);
      x0 = Math.min(x0, vv.x);
      x1 = Math.max(x1, vv.x);
      y0 = Math.min(y0, vv.y);
      y1 = Math.max(y1, vv.y);
    }
  });
  const z = 1.88 / Math.max(0.05, x1 - x0, y1 - y0);
  cam.projectionMatrix.premultiply(pv.set(z, 0, 0, (-z * (x0 + x1)) / 2, 0, z, 0, (-z * (y0 + y1)) / 2, 0, 0, 1, 0, 0, 0, 0, 1));
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const was = R.getRenderTarget();
  const col = R.getClearColor(new THREE.Color());
  const a = R.getClearAlpha();
  const sh = R.shadowMap.enabled;
  R.shadowMap.enabled = false;
  R.setRenderTarget(rt);
  R.setClearColor(0x000000, 0);
  R.clear();
  R.render(scene, cam);
  R.readRenderTargetPixels(rt, 0, 0, N, N, buf);
  R.setRenderTarget(was);
  R.setClearColor(col, a);
  R.shadowMap.enabled = sh;
  scene.remove(o);
  out.width = out.height = N;
  const c = out.getContext('2d')!;
  const im = c.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const s = ((N - 1 - y) * N + x) * 4;
      const d = (y * N + x) * 4;
      const al = buf[s + 3];
      // cor vem multiplicada pela borda suave
      const k = al ? 255 / al : 0;
      im.data[d] = GAMMA[Math.min(255, buf[s] * k) | 0];
      im.data[d + 1] = GAMMA[Math.min(255, buf[s + 1] * k) | 0];
      im.data[d + 2] = GAMMA[Math.min(255, buf[s + 2] * k) | 0];
      im.data[d + 3] = al;
    }
  c.putImageData(im, 0, 0);
}
