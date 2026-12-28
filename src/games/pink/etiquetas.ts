/* ============================================================
 *  BLOOP PINK — etiquetas de preço de verdade: uma por vaga ocupada, com o nome e o preço que
 *  o caixa cobra (mudou no tablet, muda na prateleira). Todas numa InstancedMesh = 1 chamada.
 * ============================================================ */
import * as THREE from 'three';
import { gameFont } from '../../i18n/font';
import type { Product } from './catalog';
import { FURN, slotSpecs, type FurnKind } from './data';
import type { Kit } from './mats';
import { PILE_TILT } from './stack';

const CW = 128;
const CH = 46;
const COLS = 8;
const ROWS = 22;
const TW = COLS * CW;
const TH = ROWS * CH;

const SPECS = new Map<FurnKind, THREE.Matrix4[]>();
/** onde fica a etiqueta de cada vaga (espaço local do móvel; a escala é o tamanho da etiqueta) */
export function tagSpecs(kind: FurnKind): THREE.Matrix4[] {
  let l = SPECS.get(kind);
  if (l) return l;
  const { d: D } = FURN[kind];
  const mk = (x: number, y: number, z: number, rx: number, ry: number, w: number) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(w, (w * CH) / CW, 1));
  l = slotSpecs(kind).map((s, i) => {
    switch (kind) {
      case 'shelf':
      case 'shelfLux':
        return mk(s.x, s.y - 0.027, D / 2 - 0.0065, 0, 0, 0.108);
      case 'gondola':
        return mk(s.x, s.y - 0.027, s.face * (D / 2 - 0.0085), 0, s.face > 0 ? 0 : Math.PI, 0.108);
      case 'fridge':
        return mk(s.x, s.y - 0.02, D / 2 - 0.126, 0, 0, 0.1);
      case 'crate':
      case 'bakery': {
        const cr = kind === 'crate';
        const base = new THREE.Matrix4().makeRotationX(PILE_TILT).setPosition(s.x, s.y, s.z);
        return base.multiply(mk(cr ? 0.08 * (i % 2 ? 1 : -1) : -0.1, cr ? 0.095 : 0.05, cr ? 0.196 : 0.202, 0, 0, cr ? 0.172 : 0.148));
      }
      case 'freezer':
        return mk(s.x + (i < 4 ? -0.085 : 0.085), 0.775, D / 2 + 0.0035, 0, 0, 0.132);
      case 'butcher':
        return mk(s.x, s.y + 0.03, s.z + 0.136, -0.5, 0, 0.098);
      case 'table':
        return mk(s.x, 0.838, s.face * (D / 2 - 0.035), -0.45, s.face > 0 ? 0 : Math.PI, 0.12);
      default: {
        const a = Math.atan2(s.x, s.z);
        const top = s.y > 1;
        const r = top ? 0.232 : 0.565;
        return mk(Math.sin(a) * r, s.y + 0.018, Math.cos(a) * r, -0.45, a, top ? 0.09 : 0.12);
      }
    }
  });
  SPECS.set(kind, l);
  return l;
}

export interface TagItem {
  p: Product;
  price: number;
  m: THREE.Matrix4;
}

export class PriceTags {
  readonly mesh: THREE.InstancedMesh;
  private cv = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private cell = new Map<string, number>();
  private shown = new Map<string, string>();
  private at: THREE.InstancedBufferAttribute;
  constructor(kit: Kit, cap = 900) {
    this.cv.width = TW;
    this.cv.height = TH;
    this.tex = kit.track(new THREE.CanvasTexture(this.cv));
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = kit.tier >= 2 ? 8 : 4;
    const g = new THREE.BoxGeometry(1, 1, 0.003);
    // só a frente mostra a arte; os outros lados pegam a cor da beirada do cartão
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < 24; i++) if (i < 16 || i > 19) uv.setXY(i, 0.02, 0.06);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    this.at.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aCell', this.at);
    const mat = kit.track(new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.42, envMap: kit.env, envMapIntensity: 0.3, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: 0.12 }));
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;').replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
vec2 cu = vec2((mod(aCell, ${COLS}.) + uv.x) / ${COLS}., 1. - (floor(aCell / ${COLS}.) + 1. - uv.y) / ${ROWS}.);
vMapUv = cu; vEmissiveMapUv = cu;`,
      );
    };
    mat.customProgramCacheKey = () => 'pkTag1';
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.name = 'tags';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }
  private draw(i: number, p: Product, price: number): void {
    const x = this.cv.getContext('2d')!;
    const gro = p.kind === 'grocery';
    const promo = price < p.mkt * 0.97;
    const ox = (i % COLS) * CW;
    const oy = Math.floor(i / COLS) * CH;
    x.save();
    x.translate(ox, oy);
    x.beginPath();
    x.rect(0, 0, CW, CH);
    x.clip();
    x.fillStyle = promo ? '#ffd83a' : '#ffffff';
    x.fillRect(0, 0, CW, CH);
    x.fillStyle = promo ? '#d8281e' : gro ? '#3f9a45' : '#e0568f';
    x.fillRect(0, 0, CW, 14);
    x.fillStyle = '#ffffff';
    x.textBaseline = 'middle';
    x.textAlign = 'left';
    let s = 12;
    x.font = gameFont(700, s);
    const nw = x.measureText(p.name).width;
    if (nw > CW - 8) x.font = gameFont(700, (s = Math.max(7.5, (s * (CW - 8)) / nw)));
    x.fillText(p.name, 4, 7.8, CW - 8);
    // código de barras + preço grande
    x.fillStyle = promo ? '#8a1a10' : '#4a3a42';
    let bx = 5;
    for (let k = 0; bx < 30; k++) {
      const w = 1 + ((p.n * 7 + k * 5) % 3) * 0.7;
      x.fillRect(bx, 20, w, 20);
      bx += w + 1.6;
    }
    const txt = price.toFixed(2).replace('.', ',');
    x.fillStyle = promo ? '#c81a10' : '#2c1c26';
    x.textAlign = 'right';
    x.font = gameFont(700, 30);
    x.fillText(txt, CW - 5, 31.5, 68);
    const tw = Math.min(68, x.measureText(txt).width);
    x.font = gameFont(700, 12);
    x.fillText('B$', CW - 7 - tw, 25);
    x.restore();
  }
  rebuild(items: TagItem[]): void {
    const M = this.mesh.instanceMatrix.array as Float32Array;
    const A = this.at.array as Float32Array;
    const max = A.length;
    // atlas cheio (catálogo novo): recomeça só com o que está à venda
    const ids = new Set(items.map((q) => q.p.id));
    if ([...ids].filter((q) => !this.cell.has(q)).length + this.cell.size > COLS * ROWS) {
      this.cell.clear();
      this.shown.clear();
    }
    let dirty = false;
    let n = 0;
    for (const it of items) {
      if (n >= max) break;
      let c = this.cell.get(it.p.id);
      if (c === undefined) {
        c = this.cell.size;
        if (c >= COLS * ROWS) continue;
        this.cell.set(it.p.id, c);
      }
      const k = it.price + it.p.name;
      if (this.shown.get(it.p.id) !== k) {
        this.shown.set(it.p.id, k);
        this.draw(c, it.p, it.price);
        dirty = true;
      }
      M.set(it.m.elements, n * 16);
      A[n++] = c;
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.at.needsUpdate = true;
    if (dirty) this.tex.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
