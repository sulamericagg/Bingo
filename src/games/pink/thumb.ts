/* ============================================================
 *  BLOOP PINK — miniaturas dos produtos (tablet, caixa, pedidos, provador): foto de estúdio do
 *  próprio modelo 3D, tirada uma vez e guardada em cache (dataURL). Sem 3D ligado ainda
 *  (não deve acontecer), cai para um cartãozinho com o desenho do rótulo.
 * ============================================================ */
import * as THREE from 'three';
import type { Product } from './catalog';
import { SHAPE_DIM } from './data';
import { emblem, emblemOf } from './labels';
import type { Kit } from './mats';
import { productMesh } from './products';

const CACHE = new Map<string, HTMLCanvasElement>();
const URLS = new Map<string, string>();
let R: THREE.WebGLRenderer | null = null;
let K: Kit | null = null;
let scene: THREE.Scene | null = null;
let cam: THREE.PerspectiveCamera | null = null;
const RT = new Map<number, THREE.WebGLRenderTarget>();
/** linear → sRGB (o alvo de textura sai linear) */
const LUT = new Uint8ClampedArray(256);
for (let i = 0; i < 256; i++) LUT[i] = Math.round(255 * Math.min(1, 1.055 * Math.pow(i / 255, 1 / 2.4) - 0.055));

/** liga o estúdio ao renderizador do jogo (Engine) — null ao fechar */
export function setThumbStudio(r: THREE.WebGLRenderer | null, kit: Kit | null): void {
  if (!r || r !== R) {
    for (const t of RT.values()) t.dispose();
    RT.clear();
    scene = null;
  }
  R = r;
  K = kit;
}
function studio(): void {
  if (scene) return;
  scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight('#ffffff', '#ffe2ee', 1.5);
  const key = new THREE.DirectionalLight('#fff6ea', 2.4);
  key.position.set(-1.4, 2, 2.2);
  const rim = new THREE.DirectionalLight('#e8f0ff', 1.1);
  rim.position.set(2, 1, -1.5);
  scene.add(hemi, key, rim);
  cam = new THREE.PerspectiveCamera(22, 1, 0.01, 5);
}

function shoot(p: Product, w: number, h: number): HTMLCanvasElement | null {
  if (!R || !K) return null;
  const g = productMesh(K, p, { q: 2 });
  const [a, b, d] = SHAPE_DIM[p.shape];
  // três quartos para o que é deitado; quase de frente para frasco e caixa
  const flat = b < Math.max(a, d) * 0.75;
  const cv = studioShot(g, [a, b, d], w, h, flat ? 0.5 : 0.28, flat ? 0.5 : 0.16);
  g.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose());
  return cv;
}
/** foto de estúdio de qualquer modelo (pés em y = 0), fundo transparente e sombra macia */
export function studioShot(g: THREE.Object3D, [a, b, d]: [number, number, number], w: number, h: number, yaw: number, el: number, before?: (c: THREE.Camera) => void): HTMLCanvasElement | null {
  if (!R || !K) return null;
  studio();
  const s = scene!;
  const c = cam!;
  const flat = b < Math.max(a, d) * 0.75;
  g.rotation.y = yaw;
  s.add(g);
  const rad = 0.5 * Math.hypot(a, b, d) * (flat ? 0.88 : 0.93);
  c.aspect = w / h;
  const fov = (c.fov * Math.PI) / 360;
  const dist = rad / Math.sin(fov) / Math.min(1, c.aspect) / 1.02;
  c.far = dist + 10;
  c.position.set(0, b / 2 + Math.sin(el) * dist, Math.cos(el) * dist);
  c.lookAt(0, b / 2, 0);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  before?.(c);
  const key = w * 10000 + h;
  let rt = RT.get(key);
  if (!rt) RT.set(key, (rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 })));
  const old = R.getRenderTarget();
  const ocol = R.getClearColor(new THREE.Color());
  const oa = R.getClearAlpha();
  const oshadow = R.shadowMap.enabled;
  R.shadowMap.enabled = false;
  R.setRenderTarget(rt);
  R.setClearColor(0x000000, 0);
  R.clear();
  R.render(s, c);
  const px = new Uint8Array(w * h * 4);
  R.readRenderTargetPixels(rt, 0, 0, w, h, px);
  R.setRenderTarget(old);
  R.setClearColor(ocol, oa);
  R.shadowMap.enabled = oshadow;
  s.remove(g);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const x = cv.getContext('2d')!;
  const im = x.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const q = ((h - 1 - j) * w + i) * 4;
      const o = (j * w + i) * 4;
      const al = px[q + 3];
      if (!al) continue;
      for (let k = 0; k < 3; k++) im.data[o + k] = LUT[Math.min(255, Math.round((px[q + k] * 255) / al))];
      im.data[o + 3] = al;
    }
  x.putImageData(im, 0, 0);
  // sombrinha no chão, por trás
  x.globalCompositeOperation = 'destination-over';
  const gy = h * (flat ? 0.7 : 0.94);
  const gr = x.createRadialGradient(w / 2, gy, 1, w / 2, gy, w * 0.36);
  gr.addColorStop(0, 'rgba(60,20,45,.28)');
  gr.addColorStop(1, 'rgba(60,20,45,0)');
  x.save();
  x.translate(0, gy * 0.84);
  x.scale(1, 0.16);
  x.translate(0, 0);
  x.fillStyle = gr;
  x.fillRect(0, gy - w, w, w * 2);
  x.restore();
  return cv;
}
function card(p: Product, w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const x = cv.getContext('2d')!;
  x.fillStyle = p.color;
  x.beginPath();
  x.roundRect(w * 0.14, h * 0.06, w * 0.72, h * 0.88, w * 0.12);
  x.fill();
  x.fillStyle = 'rgba(255,255,255,.88)';
  x.beginPath();
  x.arc(w / 2, h / 2, Math.min(w, h) * 0.3, 0, 7);
  x.fill();
  emblem(x, emblemOf(p), w / 2, h / 2, Math.min(w, h) * 0.2, p.cap);
  return cv;
}
function photo(p: Product, w: number, h: number): HTMLCanvasElement {
  const k = `${p.kind}|${p.id}|${w}x${h}`;
  let c = CACHE.get(k);
  if (c) return c;
  try {
    c = shoot(p, w, h) ?? undefined;
  } catch {
    c = undefined;
  }
  if (!c) return card(p, w, h);
  CACHE.set(k, c);
  return c;
}

export function drawProduct(x: CanvasRenderingContext2D, p: Product, w = 120, h = 100): void {
  x.drawImage(photo(p, 144, 120), 0, 0, w, h);
}
/** endereço da miniatura (padrão 144×120; `big` = retrato grande para o provador) */
export function thumbUrl(p: Product, big = false): string {
  const k = `${p.kind}|${p.id}|${big}`;
  let u = URLS.get(k);
  if (!u) {
    u = (big ? photo(p, 208, 264) : photo(p, 144, 120)).toDataURL();
    if (CACHE.has(`${p.kind}|${p.id}|${big ? '208x264' : '144x120'}`)) URLS.set(k, u);
  }
  return u;
}
