/* ============================================================
 *  BLOOP PINK — produtos 3D.
 *  ProductField: todos os produtos parados (prateleiras, balcão). Agrupa por vaga e escolhe o
 *  detalhe pela distância (LOD com folga): uma InstancedMesh por forma × detalhe (+ uma de vidro
 *  perto). O que está atrás da câmera sai da conta. Chamar `update(camera)` por quadro.
 *  productMesh(): um produto solto (física, mão, abertura) com o mesmo material.
 * ============================================================ */
import * as THREE from 'three';
import type { Product } from './catalog';
import { FORMS, SHAPES, type Shape } from './forms';
import { GB } from './geo';
import type { Kit } from './mats';

export { SHAPES };
type Q = 0 | 1 | 2;
interface FormGeo {
  body: THREE.BufferGeometry;
  glass: THREE.BufferGeometry | null;
}
const GEO = new Map<string, FormGeo>();
/** geometria da forma num nível de detalhe (compartilhada pelo jogo todo; feita na primeira vez) */
export function formGeo(s: Shape, q: Q): FormGeo {
  const k = s + q;
  let g = GEO.get(k);
  if (!g) {
    const f = FORMS[s];
    const b = new GB(q);
    f.build(b, f.dim[0], f.dim[1], f.dim[2]);
    g = { body: b.geometry(), glass: b.glass ? b.glass.geometry() : null };
    g.body.userData.shared = true;
    if (g.glass) g.glass.userData.shared = true;
    GEO.set(k, g);
  }
  return g;
}
/** solta da placa de vídeo (ao fechar o jogo); a próxima abertura sobe de novo sozinha */
export function releaseFormGeo(): void {
  for (const g of GEO.values()) {
    g.body.dispose();
    g.glass?.dispose();
  }
}

export interface PlacedItem {
  p: Product;
  m: THREE.Matrix4;
  /** fileira (0 = frente): longe, em aparelho fraco, só as da frente aparecem */
  row?: number;
  /** dentro de caixa aberta: recebe menos luz */
  dim?: boolean;
  /** forma diferente da do produto (caixinha do perfume) */
  shape?: Shape;
}

const _c = new THREE.Color();
const e = (it: PlacedItem, i: number): number => it.m.elements[i];
const capBits = (hex: string): number => parseInt(hex.slice(1), 16);

interface Cell {
  key: string;
  shape: Shape;
  /** 16 números por item (matriz com a tampa e a célula do rótulo na última linha) */
  mat: Float32Array;
  n: number;
  /** quantos são das fileiras da frente (vêm primeiro) */
  front: number;
  c: THREE.Color;
  x: number;
  y: number;
  z: number;
  lod: number;
  hide: boolean;
  /** longe o bastante para o fundo da prateleira não aparecer (só aparelho fraco) */
  far: boolean;
}
/** só daqui para longe as fileiras de trás saem da conta: de perto o produto sumia ao dar um passo */
const FAR_CUT = 8;
interface Bucket {
  body: THREE.InstancedMesh;
  glass: THREE.InstancedMesh | null;
  cap: number;
}
/** distâncias (m) em que troca de detalhe, por nível de qualidade: [na cara, perto] */
const LODS: [number, number][] = [[0, 1.4], [0, 2.1], [1.4, 3.6], [1.9, 4.8]];
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();

export class ProductField {
  readonly group = new THREE.Group();
  private buckets = new Map<string, Bucket>();
  private cells: Cell[] = [];
  private kind: 'beauty' | 'grocery' = 'beauty';
  private seen = false;
  /** bola visível daqui? (oclusão por salas) */
  sees: ((x: number, y: number, z: number, r: number) => boolean) | null = null;
  constructor(
    private kit: Kit,
    private shadows = false,
  ) {
    this.group.name = 'products';
  }
  private bucket(s: Shape, q: Q, need: number): Bucket {
    const key = this.kind + s + q;
    let e = this.buckets.get(key);
    if (e && e.cap >= need) return e;
    const cap = Math.max(24, Math.ceil(need * 1.4));
    if (e) this.drop(e);
    const g = formGeo(s, q);
    const mk = (geo: THREE.BufferGeometry, glass: boolean) => {
      const m = new THREE.InstancedMesh(geo, this.kit.product(this.kind, glass), cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      m.castShadow = this.shadows && !glass && q > 0;
      m.customDepthMaterial = this.kit.productDepth();
      m.receiveShadow = false;
      m.frustumCulled = false;
      m.count = 0;
      if (glass) m.renderOrder = 2;
      this.group.add(m);
      return m;
    };
    e = { body: mk(g.body, false), glass: g.glass ? mk(g.glass, true) : null, cap };
    this.buckets.set(key, e);
    return e;
  }
  private drop(e: Bucket): void {
    for (const m of [e.body, e.glass]) {
      if (!m) continue;
      this.group.remove(m);
      m.dispose();
    }
  }
  /** refaz as vagas (chame quando algo mudou) */
  rebuild(items: PlacedItem[]): void {
    if (items.length) this.kind = items[0].p.kind;
    const atlas = this.kit.labels(this.kind);
    const by = new Map<string, PlacedItem[]>();
    for (const it of items) {
      const e = it.m.elements;
      const k = `${it.p.id}|${it.shape ?? ''}|${Math.round(e[12] * 1.6)}|${Math.round(e[13] * 2.4)}|${Math.round(e[14] * 1.6)}`;
      const l = by.get(k);
      if (l) l.push(it);
      else by.set(k, [it]);
    }
    const old = new Map(this.cells.map((c) => [c.key, c]));
    this.cells = [];
    for (const [key, l] of by) {
      l.sort((a, b) => (a.row ?? 0) - (b.row ?? 0));
      const p = l[0].p;
      const shape = l[0].shape ?? p.shape;
      const id = atlas.need(p, shape);
      const code = (id % atlas.n) + Math.floor(id / atlas.n) * 32;
      const cap = capBits(p.cap);
      const mat = new Float32Array(l.length * 16);
      let x = 0;
      let y = 0;
      let z = 0;
      let front = 0;
      l.forEach((it, i) => {
        mat.set(it.m.elements, i * 16);
        mat[i * 16 + 3] = cap;
        mat[i * 16 + 7] = code;
        // fruta e verdura: cada uma mais madura ou mais verde que a vizinha
        if (FORMS[shape].loose) mat[i * 16 + 11] = Math.round((((Math.sin((e(it, 12) * 37 + e(it, 13) * 91 + e(it, 14) * 53) * 9) * 43758.5) % 1) + 0.0) * 100) / 100;
        if (it.dim) mat[i * 16 + 11] -= 4;
        x += it.m.elements[12];
        y += it.m.elements[13];
        z += it.m.elements[14];
        if ((it.row ?? 0) < 2) front++;
      });
      const n = l.length;
      const o = old.get(key);
      this.cells.push({ key, shape, mat, n, front, c: new THREE.Color(p.color), x: x / n, y: y / n, z: z / n, lod: o?.lod ?? 0, hide: o?.hide ?? false, far: o?.far ?? false });
    }
    this.fill(null);
  }
  /** escolhe detalhe e visibilidade pela câmera (barato: só refaz as formas que mudaram) */
  update(cam: THREE.Camera): void {
    if (!this.group.visible || !this.cells.length) return;
    this.group.updateWorldMatrix(true, false);
    cam.getWorldPosition(_v);
    cam.getWorldDirection(_f);
    const wm = this.group.matrixWorld.elements;
    // o campo só é transladado (nunca girado): basta subtrair
    const cx = _v.x - wm[12];
    const cy = _v.y - wm[13];
    const cz = _v.z - wm[14];
    const pc = cam as THREE.PerspectiveCamera;
    const hv = ((pc.fov ?? 60) * Math.PI) / 360;
    const half = Math.atan(Math.tan(hv) * Math.hypot(1, pc.aspect ?? 1.8));
    const [d2, d1] = LODS[this.kit.tier] ?? LODS[3];
    const cut = this.kit.tier <= 1;
    let dirty: Set<Shape> | null = this.seen ? null : new Set(this.cells.map((c) => c.shape));
    this.seen = true;
    for (const c of this.cells) {
      const dx = c.x - cx;
      const dy = c.y - cy;
      const dz = c.z - cz;
      const d = Math.hypot(dx, dy, dz);
      // folga de 12% para não ficar trocando de detalhe na divisa
      const g2 = d2 * (c.lod >= 2 ? 1.12 : 1);
      const g1 = d1 * (c.lod >= 1 ? 1.12 : 1);
      const lod = d < g2 ? 2 : d < g1 ? 1 : 0;
      const dot = (dx * _f.x + dy * _f.y + dz * _f.z) / (d || 1);
      // a vaga tem uns 60 cm: perto da câmera ela ocupa um ângulo grande e não pode sumir na beirada
      const wide = Math.asin(Math.min(1, 0.6 / d));
      const lim = c.hide ? half + wide + 0.06 : half + wide + 0.3;
      const hide = d < 0.9 ? false : (lim < Math.PI && dot < Math.cos(lim)) || (this.sees !== null && !this.sees(c.x + wm[12], c.y + wm[13], c.z + wm[14], 0.75));
      const far = cut && d > (c.far ? FAR_CUT * 0.85 : FAR_CUT);
      if (lod !== c.lod || hide !== c.hide || far !== c.far) {
        c.lod = lod;
        c.hide = hide;
        c.far = far;
        (dirty ??= new Set()).add(c.shape);
      }
    }
    if (dirty) this.fill(dirty);
  }
  private fill(only: Set<Shape> | null): void {
    const need = new Map<string, number>();
    const num = (c: Cell) => (c.far ? c.front : c.n);
    for (const c of this.cells) if (!c.hide && (!only || only.has(c.shape))) need.set(c.shape + c.lod, (need.get(c.shape + c.lod) ?? 0) + num(c));
    for (const [k, e] of this.buckets) if (!only || only.has(k.slice(this.kind.length, -1) as Shape) || !k.startsWith(this.kind)) {
      e.body.count = 0;
      if (e.glass) e.glass.count = 0;
    }
    for (const [k, n] of need) this.bucket(k.slice(0, -1) as Shape, +k.slice(-1) as Q, n);
    for (const c of this.cells) {
      if (c.hide || (only && !only.has(c.shape))) continue;
      const e = this.buckets.get(this.kind + c.shape + c.lod)!;
      const n = num(c);
      const at = e.body.count;
      for (const m of [e.body, e.glass]) {
        if (!m) continue;
        (m.instanceMatrix.array as Float32Array).set(n === c.n ? c.mat : c.mat.subarray(0, n * 16), at * 16);
        const col = m.instanceColor!.array as Float32Array;
        for (let i = at; i < at + n; i++) {
          col[i * 3] = c.c.r;
          col[i * 3 + 1] = c.c.g;
          col[i * 3 + 2] = c.c.b;
        }
        m.count = at + n;
      }
    }
    for (const [k, e] of this.buckets)
      for (const m of [e.body, e.glass]) {
        if (!m) continue;
        m.visible = m.count > 0;
        if (m.count && (!only || only.has(k.slice(this.kind.length, -1) as Shape))) {
          m.instanceMatrix.needsUpdate = true;
          m.instanceColor!.needsUpdate = true;
        }
      }
  }
  dispose(): void {
    for (const e of this.buckets.values()) this.drop(e);
    this.buckets.clear();
    this.cells = [];
    this.group.removeFromParent();
  }
}

/** um produto solto (mesmo material e rótulo da prateleira) */
export function productMesh(kit: Kit, p: Product, o: { shape?: Shape; q?: Q; dim?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const shape = o.shape ?? p.shape;
  const atlas = kit.labels(p.kind);
  const id = atlas.need(p, shape);
  const f = formGeo(shape, o.q ?? (kit.tier >= 2 ? 2 : 1));
  for (const [geo, glass] of [[f.body, false], [f.glass, true]] as [THREE.BufferGeometry | null, boolean][]) {
    if (!geo) continue;
    const m = new THREE.InstancedMesh(geo, kit.product(p.kind, glass), 1);
    const e = m.instanceMatrix.array as Float32Array;
    e.set([1, 0, 0, capBits(p.cap), 0, 1, 0, (id % atlas.n) + Math.floor(id / atlas.n) * 32, 0, 0, 1, o.dim ? -4 : 0, 0, 0, 0, 1]);
    _c.set(p.color);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([_c.r, _c.g, _c.b]), 3);
    m.frustumCulled = false;
    // a matriz leva dados na última linha: a caixa vem direto da forma
    if (!geo.boundingBox) geo.computeBoundingBox();
    m.boundingBox = geo.boundingBox!.clone();
    m.castShadow = !glass;
    m.customDepthMaterial = kit.productDepth();
    if (glass) m.renderOrder = 2;
    g.add(m);
  }
  return g;
}

/** libera as geometrias próprias de um grupo (as formas de produto são compartilhadas e ficam) */
export function disposeGroupGeo(o: THREE.Object3D): void {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    if ((x as THREE.InstancedMesh).isInstancedMesh) (x as THREE.InstancedMesh).dispose();
  });
}
