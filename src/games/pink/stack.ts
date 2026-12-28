/* ============================================================
 *  BLOOP PINK — como os produtos ficam arrumados numa vaga:
 *   prateleira = fileiras certinhas; caixote da feira/cesto da padaria = monte inclinado e bagunçado;
 *   balcão do açougue = bandejas inclinadas para o cliente; perfume = frasco na frente, caixinhas atrás.
 * ============================================================ */
import * as THREE from 'three';
import type { Product } from './catalog';
import { capOf, PILE, pileCap, SHAPE_DIM, slotCap, SLOT_D, type FurnKind, type SlotSpec } from './data';
import { FORMS } from './forms';
import type { PlacedItem } from './products';

/** inclinação do fundo do caixote/cesto */
export const PILE_TILT = 0.3;
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const X = new THREE.Vector3(1, 0, 0);
const rnd = (i: number, k: number): number => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** pequenas posições fixas de cada forma no monte (fruta redonda se encaixa entre as de baixo) */
export function slotItems(kind: FurnKind, sp: Pick<SlotSpec, 'x' | 'y' | 'z' | 'face'> & { yaw?: number }, p: Product, count: number, parent?: THREE.Matrix4): PlacedItem[] {
  const out: PlacedItem[] = [];
  const [w, h, d] = SHAPE_DIM[p.shape];
  const f = FORMS[p.shape];
  const n = Math.min(count, capOf(p.shape, kind));
  const yaw = sp.yaw ?? (sp.face > 0 ? 0 : Math.PI);
  const base = new THREE.Matrix4().makeRotationY(yaw).setPosition(sp.x, sp.y, sp.z);
  if (parent) base.premultiply(parent);
  const push = (m: THREE.Matrix4, row: number, shape?: PlacedItem['shape']) => out.push({ p, m: m.premultiply(base), row, shape });
  if (PILE.has(kind) && f.loose) {
    const c = pileCap(p.shape);
    const sx = c.nx > 1 ? Math.min(0.385 / c.nx, w * 1.12) : 0;
    const sz = c.nz > 1 ? Math.min(0.32 / c.nz, d * 1.12) : 0;
    const per = c.nx * c.nz;
    _q2.setFromAxisAngle(X, PILE_TILT);
    for (let i = 0; i < n; i++) {
      const lay = Math.floor(i / per);
      const k = i % per;
      const off = lay % 2 ? 0.5 : 0;
      const nx = c.nx;
      const x = ((k % nx) - (nx - 1) / 2) * sx * (1 - lay * 0.06) + (off ? sx * 0.22 * (k % 2 ? 1 : -1) : 0) + (rnd(i, 1) - 0.5) * w * 0.1;
      const z = ((c.nz - 1) / 2 - Math.floor(k / nx)) * sz * (1 - lay * 0.08) + (off ? -sz * 0.2 : 0) + (rnd(i, 2) - 0.5) * d * 0.08;
      const y = lay * h * (c.ny > 1 ? 0.78 : 1) + rnd(i, 3) * h * 0.06;
      const round = Math.abs(w - d) < 0.02;
      _e.set((rnd(i, 4) - 0.5) * (round ? 0.6 : 0.16), round ? rnd(i, 5) * 6.28 : (rnd(i, 5) - 0.5) * 0.34 + (rnd(i, 7) > 0.5 && f.dim[0] < 0.15 ? Math.PI : 0), (rnd(i, 6) - 0.5) * (round ? 0.6 : 0.12));
      _p.set(x, y, z).applyQuaternion(_q2);
      push(new THREE.Matrix4().compose(_p, _q.copy(_q2).multiply(new THREE.Quaternion().setFromEuler(_e)), ONE), Math.floor(k / nx) + lay);
    }
    return out;
  }
  const c = slotCap(p.shape);
  const tilt = kind === 'butcher' ? 0.2 : 0;
  _q.setFromAxisAngle(X, tilt);
  for (let i = 0; i < n; i++) {
    const col = i % c.nx;
    const row = Math.floor(i / c.nx) % c.nz;
    const lay = Math.floor(i / (c.nx * c.nz));
    const wob = kind === 'freezer' ? 0.14 : 0.05;
    _p.set((col - (c.nx - 1) / 2) * (w + 0.01), lay * h, SLOT_D / 2 - d / 2 - 0.02 - row * (d + 0.012));
    if (tilt) _p.applyQuaternion(_q);
    _e.set(tilt, (rnd(i + p.n * 7, 8) - 0.5) * wob, 0);
    const boxed = p.cat === 'perfume' && row > 0;
    push(new THREE.Matrix4().compose(_p, new THREE.Quaternion().setFromEuler(_e), ONE), row, boxed ? 'pfBox' : undefined);
  }
  return out;
}
