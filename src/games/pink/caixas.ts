/* ============================================================
 *  BLOOP PINK — caixa de papelão: formas (uma vez só, compartilhadas) e desenho em lote.
 *   · fechada: corpo + fita; aberta: por fora impressa, por dentro papelão liso, quatro abas com dobra;
 *   · Caixas: todas as caixas soltas (e os produtos parados) saem em poucas chamadas de desenho,
 *     então 200 caixas custam quase o mesmo que 5. A que está na mão continua inteira, com abas que mexem.
 * ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Product } from './catalog';
import { PROD } from './catalog';
import { SHAPE_DIM } from './data';
import type { Kit } from './mats';
import type { Loose } from './phys';
import { ProductField, type PlacedItem } from './products';
import { rbox } from './shapes';

export const BOX_W = 0.5;
export const BOX_H = 0.34;
export const BOX_D = 0.38;
const T = 0.007;
const FLAP = BOX_D / 2 - 0.002;
/** abertura final: caem para fora e não tapam a vista */
const OPEN = 3.98;

const own = <G extends THREE.BufferGeometry>(g: G): G => {
  g.userData.shared = true;
  return g;
};
const plane = (w: number, h: number, x: number, y: number, z: number, ry: number) => new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, z);
const slab = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();

let G: { body: THREE.BufferGeometry; tape: THREE.BufferGeometry; out: THREE.BufferGeometry; card: THREE.BufferGeometry; open: THREE.BufferGeometry; flapL: THREE.BufferGeometry; flapS: THREE.BufferGeometry } | null = null;
/** aba com a dobra na origem, deitada para +z */
const flap = (w: number) => new THREE.BoxGeometry(w - 0.006, T * 0.8, FLAP).translate(0, 0, FLAP / 2);
/** onde cada aba dobra: [x, z, giro, curta] */
const HINGE: [number, number, number, boolean][] = [
  [0, BOX_D / 2 - T / 2, Math.PI, false],
  [0, -BOX_D / 2 + T / 2, 0, false],
  [BOX_W / 2 - T / 2, 0, -Math.PI / 2, true],
  [-BOX_W / 2 + T / 2, 0, Math.PI / 2, true],
];
export function boxGeo(): NonNullable<typeof G> {
  if (G) return G;
  const [w, h, d] = [BOX_W, BOX_H, BOX_D];
  const e = 0.0006;
  // por fora: quatro lados impressos
  const out = mergeGeometries([plane(w, h, 0, 0, d / 2 + e, 0), plane(w, h, 0, 0, -d / 2 - e, Math.PI), plane(d, h, w / 2 + e, 0, 0, Math.PI / 2), plane(d, h, -w / 2 - e, 0, 0, -Math.PI / 2)])!;
  // paredes e fundo de papelão liso
  const card = mergeGeometries([slab(w, h, T, 0, 0, d / 2 - T / 2), slab(w, h, T, 0, 0, -d / 2 + T / 2), slab(T, h, d, w / 2 - T / 2, 0, 0), slab(T, h, d, -w / 2 + T / 2, 0, 0), slab(w, T, d, 0, -h / 2 + T / 2, 0)])!;
  const flapL = flap(w);
  const flapS = flap(d);
  const parts = [card];
  for (const [x, z, ry, s] of HINGE) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-OPEN * (s ? 0.96 : 1), ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    parts.push((s ? flapS : flapL).clone().applyMatrix4(m).toNonIndexed());
  }
  G = {
    body: own(rbox(w, h, d, 0.012, 1)),
    tape: own(new THREE.BoxGeometry(0.07, 0.004, d + 0.004).translate(0, h / 2 + 0.001, 0)),
    out: own(out),
    card: own(card),
    open: own(mergeGeometries(parts)!),
    flapL: own(flapL),
    flapS: own(flapS),
  };
  return G;
}

/** produtos que aparecem dentro da caixa aberta (espaço da caixa) */
export function inBox(p: Product, n: number): THREE.Matrix4[] {
  const out: THREE.Matrix4[] = [];
  const s = Math.min(1, (BOX_H * 0.95) / Math.max(0.05, SHAPE_DIM[p.shape][1]));
  for (let i = 0; i < Math.min(n, 6); i++) out.push(new THREE.Matrix4().makeScale(s, s, s).setPosition(-BOX_W * 0.3 + (i % 3) * BOX_W * 0.3, -BOX_H / 2 + 0.01, -BOX_D * 0.18 + Math.floor(i / 3) * BOX_D * 0.36));
  return out;
}

/** abas soltas da caixa que está na mão; k = 0 fechada … 1 aberta */
export function setFlaps(g: THREE.Object3D, k: number): void {
  const l = g.userData.flaps as { o: THREE.Object3D; s: boolean }[] | undefined;
  l?.forEach((f) => {
    // as compridas abrem primeiro; as curtas, que estão por baixo, logo depois
    const t = Math.max(0, Math.min(1, f.s ? (k - 0.3) / 0.7 : k / 0.75));
    const e = 1 - (1 - t) ** 3 * Math.cos(t * 7);
    f.o.rotation.x = -OPEN * (f.s ? 0.96 : 1) * e;
  });
}
/** caixa aberta com abas próprias */
export function openBoxGroup(side: THREE.Material, card: THREE.Material): THREE.Group {
  const q = boxGeo();
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    return o;
  };
  g.add(add(q.out, side), add(q.card, card));
  const flaps: { o: THREE.Object3D; s: boolean }[] = [];
  for (const [x, z, ry, s] of HINGE) {
    const o = add(s ? q.flapS : q.flapL, card);
    o.rotation.order = 'YXZ';
    o.position.set(x, BOX_H / 2, z);
    o.rotation.y = ry;
    g.add(o);
    flaps.push({ o, s });
  }
  g.userData.flaps = flaps;
  setFlaps(g, 1);
  return g;
}

interface Bucket {
  m: THREE.InstancedMesh;
  n: number;
}
/** desenho em lote do que está solto no chão */
export class Caixas {
  readonly group = new THREE.Group();
  private bk = new Map<string, Bucket>();
  private field: ProductField;
  private fieldKey = -1;
  private mine = new Set<Loose>();
  private in6 = new Map<string, THREE.Matrix4[]>();
  constructor(
    private kit: Kit,
    private side: (p: Product | null) => THREE.Material,
    private card: () => THREE.Material,
    private tape: () => THREE.Material,
  ) {
    this.group.name = 'caixas';
    this.field = new ProductField(kit);
    this.group.add(this.field.group);
  }
  private put(key: string, geo: THREE.BufferGeometry, mat: () => THREE.Material, mx: THREE.Matrix4): void {
    let b = this.bk.get(key);
    if (!b || b.n >= b.m.instanceMatrix.count) {
      const cap = b ? b.m.instanceMatrix.count * 2 : 16;
      const m = new THREE.InstancedMesh(geo, b ? (b.m.material as THREE.Material) : mat(), cap);
      m.frustumCulled = false;
      m.castShadow = this.kit.tier >= 3;
      m.receiveShadow = true;
      if (b) {
        (m.instanceMatrix.array as Float32Array).set(b.m.instanceMatrix.array as Float32Array);
        b.m.removeFromParent();
        b.m.dispose();
        b.m = m;
      } else this.bk.set(key, (b = { m, n: 0 }));
      this.group.add(m);
    }
    b.m.setMatrixAt(b.n++, mx);
  }
  private give(l: Loose): void {
    l.mesh.visible = true;
  }
  /** uma vez por quadro, depois da física. `sees`: dá para ver daqui? */
  update(items: Loose[], cam: THREE.Camera, sees: (l: Loose) => boolean): void {
    for (const b of this.bk.values()) b.n = 0;
    const q = boxGeo();
    const now = new Set<Loose>();
    let key = 7;
    const still: Loose[] = [];
    for (const l of items) {
      const box = l.kind === 'box' || l.kind === 'parcel';
      if ((!box && l.kind !== 'item') || l.data.bag) continue;
      // caindo ou rolando: malha própria (com os produtos dentro); parada: lote
      const p = l.data.p ? PROD[l.data.p as string] : null;
      const n = Number(l.data.n) || 0;
      const asleep = l.body.sleepState === 2 || (l.calm ?? 0) > 0.25;
      if (!asleep && (l.kind === 'item' || (l.data.open && p && n > 0))) continue;
      now.add(l);
      l.mesh.visible = false;
      if (asleep && (l.kind === 'item' || (l.data.open && p && n > 0))) {
        still.push(l);
        key = (Math.imul(key, 31) + l.id * 64 + Math.min(n, 6)) | 0;
      }
      if (!box || !sees(l)) continue;
      const mx = l.mesh.matrix.compose(l.mesh.position, l.mesh.quaternion, l.mesh.scale);
      const c = p?.color ?? '-';
      if (l.data.open) {
        this.put('o' + c, q.out, () => this.side(p), mx);
        this.put('c', q.open, this.card, mx);
      } else {
        this.put('b' + c, q.body, () => this.side(p), mx);
        this.put('t', q.tape, this.tape, mx);
      }
    }
    for (const l of this.mine) if (!now.has(l)) this.give(l);
    this.mine = now;
    for (const b of this.bk.values()) {
      b.m.count = b.n;
      b.m.visible = b.n > 0;
      if (b.n) b.m.instanceMatrix.needsUpdate = true;
    }
    if (key !== this.fieldKey) {
      this.fieldKey = key;
      const out: PlacedItem[] = [];
      for (const l of still) {
        const p = PROD[l.data.p as string];
        if (!p) continue;
        const mx = new THREE.Matrix4().compose(l.mesh.position, l.mesh.quaternion, new THREE.Vector3(1, 1, 1));
        // a origem do produto é o pé; a do corpo solto é o meio
        if (l.kind === 'item') out.push({ p, m: mx.multiply(new THREE.Matrix4().makeTranslation(0, -SHAPE_DIM[p.shape][1] / 2, 0)) });
        else {
          const k = p.shape + Math.min(6, Number(l.data.n) || 0);
          let r = this.in6.get(k);
          if (!r) this.in6.set(k, (r = inBox(p, Number(l.data.n) || 0)));
          for (const a of r) out.push({ p, m: mx.clone().multiply(a) });
        }
      }
      this.field.rebuild(out);
    }
    this.field.update(cam);
  }
  dispose(): void {
    for (const l of this.mine) this.give(l);
    for (const b of this.bk.values()) b.m.dispose();
    this.bk.clear();
    this.field.dispose();
    this.group.removeFromParent();
  }
}
