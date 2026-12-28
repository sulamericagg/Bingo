/* ============================================================
 *  JANGADA BLOOP — CARTAZES (impostores) das árvores de longe.
 *  De perto a árvore é a malha 3D; de longe vira uma "foto" dela mesma,
 *  tirada uma vez no aparelho e colada num cartaz que sempre olha para a
 *  câmera. Some o tronco picotado e os pontinhos que piscam na linha do
 *  mar (triângulos menores que 1 pixel), e uma ilha inteira de árvores
 *  vira 1 desenho com 2 triângulos por árvore.
 * ============================================================ */
import * as THREE from 'three';

const SW = 128;
const SH = 256;
const COLS = 8;
const ROWS = 2;
export interface Slot {
  /** canto do recorte na textura (0…1) */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** tamanho do cartaz (m) e onde fica o pé */
  w: number;
  h: number;
  y0: number;
}
let rend: THREE.WebGLRenderer | null = null;
let rt: THREE.WebGLRenderTarget | null = null;
let mat: THREE.MeshBasicMaterial | null = null;
const slots = new Map<string, Slot>();
let scene: THREE.Scene | null = null;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);

export function impostorInit(r: THREE.WebGLRenderer): void {
  if (rend === r) return;
  rend = r;
  rt?.dispose();
  rt = null;
  mat?.dispose();
  mat = null;
  slots.clear();
}
/** tira a "foto" da malha (uma vez por tipo) e devolve o recorte */
export function impostorSlot(key: string, geo: THREE.BufferGeometry, material: THREE.Material): Slot | null {
  const got = slots.get(key);
  if (got) return got;
  if (!rend || slots.size >= COLS * ROWS) return null;
  rt ??= new THREE.WebGLRenderTarget(SW * COLS, SH * ROWS, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  if (!scene) {
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a9a78', 2.2));
    const d = new THREE.DirectionalLight('#fff4dc', 1.6);
    d.position.set(-0.5, 1, 0.8);
    scene.add(d);
  }
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const half = Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z)) * 1.02;
  const y0 = b.min.y;
  const h = (b.max.y - b.min.y) * 1.02;
  const m = new THREE.Mesh(geo, material);
  scene.add(m);
  cam.left = -half;
  cam.right = half;
  cam.bottom = y0;
  cam.top = y0 + h;
  cam.near = 0.1;
  cam.far = half * 4 + 10;
  cam.position.set(0, 0, half * 2 + 5);
  cam.lookAt(0, 0, 0);
  cam.position.y = 0;
  cam.rotation.set(0, 0, 0);
  cam.updateProjectionMatrix();
  const i = slots.size;
  const cx = (i % COLS) * SW;
  const cy = Math.floor(i / COLS) * SH;
  const prevRT = rend.getRenderTarget();
  const prevAuto = rend.autoClear;
  const prevCol = new THREE.Color();
  rend.getClearColor(prevCol);
  const prevA = rend.getClearAlpha();
  const prevSh = rend.shadowMap.autoUpdate;
  rend.shadowMap.autoUpdate = false;
  rend.setRenderTarget(rt);
  rt.viewport.set(cx + 2, cy + 2, SW - 4, SH - 4);
  rt.scissor.set(cx, cy, SW, SH);
  rt.scissorTest = true;
  rend.autoClear = false;
  // fundo verde-folha com alfa 0: a borda do recorte não escurece
  rend.setClearColor('#3f8a48', 0);
  rend.clear(true, true, false);
  rend.render(scene, cam);
  rend.setRenderTarget(prevRT);
  rend.autoClear = prevAuto;
  rend.setClearColor(prevCol, prevA);
  rend.shadowMap.autoUpdate = prevSh;
  scene.remove(m);
  const s: Slot = { u0: (cx + 2) / (SW * COLS), v0: (cy + 2) / (SH * ROWS), u1: (cx + SW - 2) / (SW * COLS), v1: (cy + SH - 2) / (SH * ROWS), w: half * 2, h, y0 };
  slots.set(key, s);
  return s;
}
/** material único dos cartazes: gira para a câmera no eixo vertical */
export function impostorMat(): THREE.MeshBasicMaterial | null {
  if (!rt) return null;
  if (mat) return mat;
  mat = new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.3, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec2 aOff;\nvoid main() {')
      .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\nmvPosition.xyz += vec3(aOff.x, 0.0, 0.0) + (viewMatrix * vec4(0.0, aOff.y, 0.0, 0.0)).xyz;\ngl_Position = projectionMatrix * mvPosition;');
  };
  return mat;
}
/** claridade do dia nos cartazes (a foto foi tirada ao meio-dia) */
export function impostorLight(r: number, g: number, b: number): void {
  mat?.color.setRGB(r, g, b);
}
/** uma malha só com todos os cartazes de uma ilha */
export function impostorGeo(items: { x: number; y: number; z: number; s: Slot }[]): THREE.BufferGeometry {
  const n = items.length;
  const pos = new Float32Array(n * 12);
  const off = new Float32Array(n * 8);
  const uv = new Float32Array(n * 8);
  const idx: number[] = [];
  items.forEach((it, i) => {
    const s = it.s;
    for (let k = 0; k < 4; k++) {
      pos[i * 12 + k * 3] = it.x;
      pos[i * 12 + k * 3 + 1] = it.y + s.y0;
      pos[i * 12 + k * 3 + 2] = it.z;
      off[i * 8 + k * 2] = (k % 2 ? 0.5 : -0.5) * s.w;
      off[i * 8 + k * 2 + 1] = k >= 2 ? s.h : 0;
      uv[i * 8 + k * 2] = k % 2 ? s.u1 : s.u0;
      uv[i * 8 + k * 2 + 1] = k >= 2 ? s.v1 : s.v0;
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aOff', new THREE.BufferAttribute(off, 2));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
