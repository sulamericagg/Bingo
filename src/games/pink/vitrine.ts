/* ============================================================
 *  BLOOP PINK — vitrine 3D da loja de móveis: o móvel de verdade, já com produtos nas vagas,
 *  para girar com um dedo e aproximar com dois. Usa o mesmo renderizador do jogo: desenha num
 *  canto do quadro antes da cena e copia para o painel (sem segundo contexto de vídeo).
 *  furnThumb: foto pequena do próprio modelo para os cartões da lista.
 * ============================================================ */
import * as THREE from 'three';
import { PRODUCTS, unlocked } from './catalog';
import { capOf, FURN, type FurnKind } from './data';
import { buildFurniture } from './furniture';
import type { Kit } from './mats';
import { ProductField, type PlacedItem } from './products';
import { accepts, placesFor } from './regras';
import { slotItems } from './stack';
import { studioShot } from './thumb';

const BG = '#f3e9ee';

/** móvel com as vagas cheias (o que ele aceita, um produto por vaga) */
function dressed(kit: Kit, k: FurnKind, grocery: boolean, lvl: number): { g: THREE.Group; field: ProductField | null } {
  const g = new THREE.Group();
  const f = buildFurniture(kit, k);
  g.add(f.group);
  if (!f.slots.length) return { g, field: null };
  const kind = grocery ? 'grocery' : 'beauty';
  const can = PRODUCTS.filter((p) => p.kind === kind && accepts(p, k));
  const best = can.filter((p) => placesFor(p)[0] === k);
  const base = best.length > 3 ? best : can;
  const now = base.filter((p) => unlocked(p, Math.max(lvl, 6), []));
  const list = now.length > 3 ? now : base;
  if (!list.length) return { g, field: null };
  const items: PlacedItem[] = [];
  f.slots.forEach((s, i) => {
    const p = list[(i * 5 + (i >> 2)) % list.length];
    items.push(...slotItems(k, k === 'tableRound' ? { ...s, yaw: Math.atan2(s.x, s.z) } : s, p, capOf(p.shape, k)));
  });
  const field = new ProductField(kit);
  field.rebuild(items);
  g.add(field.group);
  return { g, field };
}
function lights(s: THREE.Scene): void {
  const hemi = new THREE.HemisphereLight('#ffffff', '#e8d2dc', 1.5);
  const key = new THREE.DirectionalLight('#fff4e6', 2.3);
  key.position.set(-1.6, 2.6, 2.4);
  const rim = new THREE.DirectionalLight('#e4eeff', 1);
  rim.position.set(2.4, 1.2, -1.6);
  s.add(hemi, key, rim);
}
const freeGroup = (g: THREE.Object3D) =>
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !m.geometry.userData.shared) m.geometry.dispose();
  });

const THUMB = new Map<string, string>();
export const hasThumb = (k: FurnKind, grocery: boolean): string | undefined => THUMB.get(k + grocery);
export function furnThumb(kit: Kit, k: FurnKind, grocery: boolean): string {
  const key = k + grocery;
  let u = THUMB.get(key);
  if (u) return u;
  const { g, field } = dressed(kit, k, grocery, 1);
  const d = FURN[k];
  const cv = studioShot(g, [d.w, d.h, d.d], 200, 150, 0.55, 0.28, (c) => field?.update(c));
  field?.dispose();
  freeGroup(g);
  u = cv?.toDataURL() ?? '';
  if (u) THUMB.set(key, u);
  return u;
}

export class Vitrine {
  /** o painel recebe este desenho */
  readonly canvas = document.createElement('canvas');
  private x = this.canvas.getContext('2d')!;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(28, 1, 0.05, 40);
  private cur: { g: THREE.Group; field: ProductField | null } | null = null;
  private k: FurnKind | null = null;
  private yaw = 0.6;
  private pitch = 0.24;
  private zoom = 1;
  private free = true;
  private pts = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private vel = 0;
  private floor: THREE.Mesh;
  constructor(
    private r: THREE.WebGLRenderer,
    private kit: Kit,
    env: THREE.Texture | null,
    private grocery: boolean,
    private lvl: number,
  ) {
    this.scene.environment = env;
    lights(this.scene);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), kit.contactMat());
    this.scene.add(this.floor);
    const c = this.canvas;
    c.className = 'pk-vit';
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* segue pelo movimento */
      }
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.free = false;
      this.pinch = 0;
      this.vel = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pts.size === 1) {
        this.yaw += dx * 0.011;
        this.vel = dx * 0.011 * 60;
        this.pitch = Math.max(-0.1, Math.min(1.2, this.pitch + dy * 0.008));
      } else {
        const [a, b] = [...this.pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoomBy(d / this.pinch);
        this.pinch = d;
      }
    });
    const up = (e: PointerEvent) => {
      this.pts.delete(e.pointerId);
      this.pinch = 0;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.free = false;
      this.zoomBy(Math.exp(-e.deltaY * 0.0014));
    }, { passive: false });
  }
  zoomBy(k: number): void {
    this.zoom = Math.max(0.7, Math.min(3, this.zoom * k));
  }
  /** volta a mostrar de frente e inteiro */
  front(): void {
    this.zoom = 1;
    this.yaw = 0.6;
    this.vel = 0;
    this.free = true;
  }
  get state(): { yaw: number; zoom: number; k: FurnKind | null } {
    return { yaw: this.yaw, zoom: this.zoom, k: this.k };
  }
  show(k: FurnKind): void {
    if (k === this.k) return;
    this.k = k;
    this.drop();
    this.cur = dressed(this.kit, k, this.grocery, this.lvl);
    this.scene.add(this.cur.g);
    const d = FURN[k];
    this.floor.visible = !d.wall && d.h > 0.05;
    this.floor.scale.set(d.w * 1.4 + 0.12, 1, d.d * 1.4 + 0.14);
    this.zoom = 1;
    this.yaw = 0.6;
    this.pitch = d.h < 0.1 ? 0.7 : 0.24;
    this.free = true;
  }
  /** chamado pelo jogo antes de desenhar a cena (o quadro é coberto logo em seguida) */
  draw(dt: number): void {
    const c = this.canvas;
    if (!this.cur || !c.isConnected) return;
    const b = c.getBoundingClientRect();
    if (b.width < 8 || b.height < 8) return;
    const src = this.r.domElement;
    const pr = this.r.getPixelRatio();
    const dpr = Math.max(pr, Math.min(2, window.devicePixelRatio || 1));
    const k = Math.min(dpr, src.width / b.width, src.height / b.height);
    const w = Math.floor(b.width * k);
    const h = Math.floor(b.height * k);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    if (this.free) this.yaw += dt * 0.5;
    else if (!this.pts.size) {
      this.yaw += this.vel * dt;
      this.vel *= Math.exp(-dt * 4);
    }
    const d = FURN[this.k!];
    const mid = d.h / 2;
    const rad = 0.5 * Math.hypot(d.w, d.h, d.d);
    const cam = this.cam;
    cam.aspect = w / h;
    const f = (cam.fov * Math.PI) / 360;
    const dist = (rad * 0.98) / Math.sin(Math.min(f, Math.atan(Math.tan(f) * cam.aspect))) / this.zoom;
    const cp = Math.cos(this.pitch);
    cam.position.set(-Math.sin(this.yaw) * cp * dist, mid + Math.sin(this.pitch) * dist, Math.cos(this.yaw) * cp * dist);
    cam.lookAt(0, mid, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.cur.field?.update(cam);
    const r = this.r;
    const col = r.getClearColor(new THREE.Color());
    const al = r.getClearAlpha();
    const sh = r.shadowMap.enabled;
    const auto = r.autoClear;
    r.shadowMap.enabled = false;
    r.autoClear = true;
    r.setRenderTarget(null);
    r.setClearColor(BG, 1);
    r.setScissorTest(true);
    r.setViewport(0, 0, w / pr, h / pr);
    r.setScissor(0, 0, w / pr, h / pr);
    r.render(this.scene, cam);
    this.x.drawImage(src, 0, src.height - h, w, h, 0, 0, w, h);
    r.setScissorTest(false);
    r.setViewport(0, 0, src.width / pr, src.height / pr);
    r.setScissor(0, 0, src.width / pr, src.height / pr);
    r.setClearColor(col, al);
    r.shadowMap.enabled = sh;
    r.autoClear = auto;
  }
  private drop(): void {
    if (!this.cur) return;
    this.cur.field?.dispose();
    this.cur.g.removeFromParent();
    freeGroup(this.cur.g);
    this.cur = null;
  }
  dispose(): void {
    this.drop();
    this.floor.geometry.dispose();
    this.canvas.remove();
  }
}
