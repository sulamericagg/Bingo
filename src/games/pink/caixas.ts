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

export const BOX_W = 0.5;
export const BOX_H = 0.34;
export const BOX_D = 0.38;
const T = 0.007;
const FLAP = BOX_D / 2 - 0.0005;
/** abertura final: caem para fora e não tapam a vista */
const OPEN = 3.98;

const own = <G extends THREE.BufferGeometry>(g: G): G => {
  g.userData.shared = true;
  return g;
};
const plane = (w: number, h: number, x: number, y: number, z: number, ry: number) => new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, z);
const slab = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();

let G: { tape: THREE.BufferGeometry; out: THREE.BufferGeometry; card: THREE.BufferGeometry; open: THREE.BufferGeometry; shut: THREE.BufferGeometry; div: THREE.BufferGeometry; flapL: THREE.BufferGeometry; flapS: THREE.BufferGeometry } | null = null;
/** aba com a dobra na origem, deitada para +z */
const flap = (w: number) => new THREE.BoxGeometry(w - 0.006, T * 0.8, FLAP).translate(0, 0, FLAP / 2);
/** onde cada aba dobra: [x, z, giro, curta] */
const HINGE: [number, number, number, boolean][] = [
  [0, BOX_D / 2 + 0.001, Math.PI, false],
  [0, -BOX_D / 2 - 0.001, 0, false],
  [BOX_W / 2, 0, -Math.PI / 2, true],
  [-BOX_W / 2, 0, Math.PI / 2, true],
];
/** as curtas apoiam na borda das paredes; as compridas, em cima delas */
const hingeY = (short: boolean) => BOX_H / 2 + T * (short ? 0.42 : 1.25);
export function boxGeo(): NonNullable<typeof G> {
  if (G) return G;
  const [w, h, d] = [BOX_W, BOX_H, BOX_D];
  const e = 0.0006;
  // por fora: quatro lados impressos
  const out = mergeGeometries([plane(w, h + T * 0.85, 0, T * 0.425, d / 2 + e, 0), plane(w, h + T * 0.85, 0, T * 0.425, -d / 2 - e, Math.PI), plane(d, h, w / 2 + e, 0, 0, Math.PI / 2), plane(d, h, -w / 2 - e, 0, 0, -Math.PI / 2)])!;
  // paredes e fundo de papelão liso
  const card = mergeGeometries([slab(w, h, T, 0, 0, d / 2 - T / 2), slab(w, h, T, 0, 0, -d / 2 + T / 2), slab(T, h, d, w / 2 - T / 2, 0, 0), slab(T, h, d, -w / 2 + T / 2, 0, 0), slab(w, T, d, 0, -h / 2 + T / 2, 0)])!;
  const flapL = flap(w);
  const flapS = flap(d + 0.004);
  const parts = [card];
  const shut = [card];
  for (const [x, z, ry, s] of HINGE)
    for (const [to, a] of [
      [parts, OPEN * (s ? 0.96 : 1)],
      [shut, 0],
    ] as const) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, hingeY(s), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-a, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
      to.push((s ? flapS : flapL).clone().applyMatrix4(m).toNonIndexed());
    }
  G = {
    tape: own(new THREE.BoxGeometry(0.07, 0.004, d + 0.004).translate(0, h / 2 + 0.0135, 0)),
    out: own(out),
    card: own(card),
    open: own(mergeGeometries(parts)!),
    shut: own(mergeGeometries(shut)!),
    div: own(new THREE.BoxGeometry(w - T * 2.4, 0.004, d - T * 2.4)),
    flapL: own(flapL),
    flapS: own(flapS),
  };
  return G;
}

/** como o produto se arruma na caixa: o que é alto vai deitado (rótulo para cima, tampa para o fundo) em camadas
 *  desencontradas; o resto vai em pé, em fileiras */
function arruma(p: Product): { flat: boolean; s: number; w: number; h: number; d: number; cols: number; rows: number } {
  const [w, h, d] = SHAPE_DIM[p.shape];
  const flat = h > 1.25 * Math.max(w, d);
  const [ew, eh, ed] = flat ? [w, d, h] : [w, h, d];
  const s = Math.min(1, 0.36 / ed, 0.48 / ew, 0.3 / eh);
  return { flat, s, w: ew * s, h: eh * s, d: ed * s, cols: Math.max(1, Math.floor(0.487 / (ew * s + 0.004))), rows: Math.max(1, Math.floor(0.364 / (ed * s + 0.003))) };
}
/** o que aparece dentro da caixa aberta: camadas à vista (as duas de cima) e a altura da divisória embaixo delas */
export function boxFill(p: Product, n: number): { n: number; y: number } {
  if (n <= 0) return { n: 0, y: 0 };
  const q = arruma(p);
  const per = q.cols * q.rows;
  const full = Math.min(1, n / Math.max(1, p.box));
  const alt = Math.min(2, Math.ceil(Math.max(n, p.box) / per)) * q.h;
  // cheia: chega perto da boca; vai baixando conforme esvazia
  const room = Math.max(0, BOX_H * 0.86 - alt);
  return { n, y: room * (0.45 + 0.55 * full) };
}
/** produtos que aparecem dentro da caixa aberta (espaço da caixa) */
export function inBox(p: Product, n: number): THREE.Matrix4[] {
  const out: THREE.Matrix4[] = [];
  if (n <= 0) return out;
  const q = arruma(p);
  const per = q.cols * q.rows;
  const camadas = Math.ceil(n / per);
  const de = Math.max(0, camadas - 2);
  const y0 = -BOX_H / 2 + 0.01 + boxFill(p, n).y;
  const folga = q.rows === 1 && camadas > 1 ? (0.362 - q.d) / 2 : 0;
  const rot = q.flat ? new THREE.Matrix4().makeRotationX(-Math.PI / 2) : new THREE.Matrix4();
  for (let i = de * per; i < n; i++) {
    const c = Math.floor(i / per);
    const na = Math.min(per, n - c * per);
    const k = i - c * per;
    // a primeira fileira é a do fundo; a que não enche fica centralizada
    const linha = Math.floor(k / q.cols);
    const nl = Math.min(q.cols, na - linha * q.cols);
    const x = ((k % q.cols) - (nl - 1) / 2) * Math.min(0.487 / q.cols, 0.487 / nl);
    const z = (linha - (q.rows - 1) / 2) * (0.364 / q.rows) + (c === camadas - 1 ? folga : -folga);
    // deitado: o pé do produto fica para a frente e as costas embaixo
    const m = new THREE.Matrix4().makeTranslation(x, y0 + (c - de) * q.h + (q.flat ? q.h / 2 : 0), z + (q.flat ? q.d / 2 : 0));
    out.push(m.multiply(rot).multiply(new THREE.Matrix4().makeScale(q.s, q.s, q.s)));
  }
  return out;
}

/** uma aba da caixa (0 e 1 compridas, 2 e 3 curtas); e = 0 fechada … 1 aberta (passa de 1 no balanço) */
export function setFlap(g: THREE.Object3D, i: number, e: number): void {
  const f = (g.userData.flaps as { o: THREE.Object3D; s: boolean }[] | undefined)?.[i];
  if (f) f.o.rotation.x = -OPEN * (f.s ? 0.96 : 1) * e;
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
    // a aba é fina demais para o mapa de sombra (sairia pontilhada na dobra)
    o.castShadow = false;
    o.rotation.order = 'YXZ';
    o.position.set(x, hingeY(s), z);
    o.rotation.y = ry;
    g.add(o);
    flaps.push({ o, s });
  }
  g.userData.flaps = flaps;
  for (let i = 0; i < 4; i++) setFlap(g, i, 1);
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
        key = (Math.imul(key, 31) + l.id * 64 + Math.min(n, 63)) | 0;
      }
      if (!box || !sees(l)) continue;
      const mx = l.mesh.matrix.compose(l.mesh.position, l.mesh.quaternion, l.mesh.scale);
      const c = p?.color ?? '-';
      if (l.data.open) {
        this.put('o' + c, q.out, () => this.side(p), mx);
        this.put('c', q.open, this.card, mx);
        const y = p && n > 0 ? boxFill(p, n).y : 0;
        if (y > 0.03) this.put('d', q.div, this.card, new THREE.Matrix4().makeTranslation(0, y - BOX_H / 2 + 0.005, 0).premultiply(mx));
      } else {
        this.put('o' + c, q.out, () => this.side(p), mx);
        this.put('s', q.shut, this.card, mx);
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
          const k = p.id + (Number(l.data.n) || 0);
          let r = this.in6.get(k);
          if (!r) this.in6.set(k, (r = inBox(p, Number(l.data.n) || 0)));
          for (const a of r) out.push({ p, m: mx.clone().multiply(a), dim: true });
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
