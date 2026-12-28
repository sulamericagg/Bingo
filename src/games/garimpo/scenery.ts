/* ============================================================
 *  GARIMPO BRUTO — miudezas do cenário com forma e material de verdade: poste de luz com braço,
 *  cúpula esmaltada e fio, tambor de 200 L amassado, cerca de mourão e arame, placa de aviso,
 *  caixote e pneu velho. Geometria pelo kit das máquinas (src/3d/model), uma chamada por peça.
 * ============================================================ */
import * as THREE from 'three';
import { geom, part, type P2, type P3 } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { K } from '../../3d/model/parts';

export const LAMP_H = 4.05;
/** a lâmpada fica na ponta do braço (referencial do poste) */
export const LAMP_X = 0.92;

/** poste de tronco roliço com braço de cano, mão-francesa, cúpula e isolador */
export function buildLampPost(): THREE.Group {
  return part((b) => {
    b.use(S.wood, 0x6d543c).lathe([[0, -0.6], [0.12, -0.6], [0.115, 0.02], [0.1, 1.6], [0.092, 3.2], [0.082, 4.5], [0.05, 4.56], [0, 4.57]], 'y', 0, 0, 0, 11, 0.2);
    b.fine(() => {
      // rachas do tronco e cintas
      b.use(S.wood, 0x3a2b1e);
      for (const [a, y, h] of [[0.4, 1.3, 1.5], [2.2, 2.6, 1.2], [4.1, 0.9, 1.1], [5.2, 3.3, 0.9]]) b.box(0.012, h, 0.012, Math.cos(a) * 0.1, y, Math.sin(a) * 0.1, 0);
      b.use(S.iron, 0x6a6660);
      for (const y of [4.16, 3.62]) b.lathe([[0.1, y - 0.03], [0.104, y - 0.03], [0.104, y + 0.03], [0.1, y + 0.03]], 'y', 0, 0, 0, 12);
    });
    b.use(S.concrete, 0x9a9184).lathe([[0.26, -0.3], [0.25, 0.05], [0.13, 0.12], [0.11, 0.12]], 'y', 0, 0, 0, 12);
    // braço curvo
    b.use(S.iron, 0x54585c).tube([[0.06, 4.16, 0], [0.45, 4.3, 0], [0.8, 4.3, 0], [LAMP_X, 4.2, 0]], 0.022, 8, 5);
    b.bar([0.08, 3.62, 0], [0.55, 4.27, 0], 0.013, 6);
    // cúpula esmaltada: verde por fora, branca por dentro
    b.use(S.paint, 0x2f5d46).lathe([[0.03, 4.24], [0.05, 4.2], [0.07, 4.16], [0.25, 4.05], [0.262, 4.02]], 'y', LAMP_X, 0, 0, 18, 0.5);
    b.use(S.paint, 0xf0ece0).lathe([[0.255, 4.018], [0.24, 4.045], [0.06, 4.15], [0, 4.155]], 'y', LAMP_X, 0, 0, 18);
    // caixa de ligação, eletroduto e isolador de louça
    b.use(S.steel, 0x8f949a).box(0.16, 0.24, 0.09, 0, 1.5, 0.13, 0.015);
    b.fine(() => b.use(S.plastic, 0x2a2c2e).tube([[0, 1.62, 0.12], [0, 2.4, 0.105], [0, 3.5, 0.1], [0.06, 4.12, 0.04]], 0.012, 6, 4));
    b.use(S.chrome, 0xf2eee4).lathe([[0.015, 4.55], [0.045, 4.58], [0.03, 4.62], [0.045, 4.66], [0, 4.7]], 'y', 0, 0, 0, 10);
  }, 26);
}

/** fio frouxo entre pontos (catenária) numa malha só */
export function buildWire(a: THREE.Vector3[], sag = 0.5): THREE.Line {
  const p: number[] = [];
  for (let i = 0; i + 1 < a.length; i++) {
    const n = 14;
    for (let j = 0; j < n; j++)
      for (const u of [j / n, (j + 1) / n]) {
        const d = a[i].distanceTo(a[i + 1]);
        p.push(a[i].x + (a[i + 1].x - a[i].x) * u, a[i].y + (a[i + 1].y - a[i].y) * u - sag * (d / 12) * 4 * u * (1 - u), a[i].z + (a[i + 1].z - a[i].z) * u);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x17181a }));
}

/** tambor de aço de 200 L: dois frisos, borda dobrada, tampa com bujões, um amassado */
function drum(color: number, lvl: 0 | 1 | 2): THREE.BufferGeometry {
  return geom((b) => {
    const f = (x: number, y: number, z: number): P3 => {
      const d = Math.max(0, 1 - Math.hypot(x - 0.26, y - 0.34, z - 0.1) / 0.24);
      return [x * (1 - d * 0.28), y, z * (1 - d * 0.28)];
    };
    const prof: P2[] = [[0, 0.02], [0.27, 0.02], [0.285, 0], [0.295, 0.02], [0.286, 0.05], [0.286, 0.27], [0.299, 0.295], [0.286, 0.32], [0.286, 0.56], [0.299, 0.585], [0.286, 0.61], [0.286, 0.84], [0.297, 0.87], [0.288, 0.885], [0.272, 0.875], [0.27, 0.855], [0, 0.86]];
    // a parede leva o amassado; a tampa fica redonda
    const n = b.seg(26);
    const pos: number[] = [];
    const idx: number[] = [];
    prof.forEach(([r, y]) => {
      for (let i = 0; i < n; i++) pos.push(...f(Math.cos((i / n) * 6.28319) * Math.max(r, 0.001), y, Math.sin((i / n) * 6.28319) * Math.max(r, 0.001)));
    });
    for (let j = 0; j + 1 < prof.length; j++)
      for (let i = 0; i < n; i++) {
        const a = j * n + i;
        const c = j * n + ((i + 1) % n);
        idx.push(a, a + n, c, c, a + n, c + n);
      }
    b.use([0.42, 0.1, 0.62, 0.35], color).raw(pos, idx, 38, true);
    b.fine(() => b.use(S.steel, 0x9a9fa5).cyl(0.03, 0.02, 'y', 0.16, 0.868, 0, 10).cyl(0.018, 0.02, 'y', -0.17, 0.868, 0.03, 8));
  }, lvl);
}

/** caixote de tábua com travessas */
function crate(lvl: 0 | 1 | 2): THREE.BufferGeometry {
  return geom((b) => {
    b.use(S.wood, 0x4a3624).box(0.8, 0.52, 0.52, 0, 0.29, 0, 0.01);
    b.use(S.wood, 0xa98253);
    for (const s of [1, -1]) {
      for (let i = 0; i < 4; i++) b.box(0.9, 0.125, 0.025, 0, 0.1 + i * 0.138, s * 0.28, 0.006, 0, 0, i * 0.004 - 0.006);
      for (const x of [-0.38, 0.38]) b.box(0.08, 0.58, 0.028, x, 0.3, s * 0.305, 0.006);
      for (let i = 0; i < 4; i++) b.box(0.025, 0.125, 0.54, s * 0.44, 0.1 + i * 0.138, 0, 0.006);
    }
    for (let i = 0; i < 4; i++) b.box(0.9, 0.025, 0.138, 0, 0.59, -0.222 + i * 0.148, 0.006);
  }, lvl);
}

/** pneu velho deitado */
function tyre(lvl: 0 | 1 | 2): THREE.BufferGeometry {
  return geom((b) => {
    b.use([0.88, 0, 0, 0.5], K.rubber).lathe([[0.27, 0.05], [0.33, 0.01], [0.46, 0.02], [0.52, 0.07], [0.525, 0.21], [0.46, 0.26], [0.33, 0.27], [0.27, 0.23], [0.25, 0.14], [0.27, 0.05]], 'y', 0, 0, 0, 22);
    b.fine(() => {
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * 6.283;
        b.box(0.02, 0.17, 0.07, Math.cos(a) * 0.525, 0.14, Math.sin(a) * 0.525, 0.004, 0, -a, 0);
      }
    });
  }, lvl);
}

/** mourão de cerca (madeira roliça lascada) */
function stake(lvl: 0 | 1 | 2): THREE.BufferGeometry {
  return geom((b) => {
    b.use(S.wood, 0x7a634a).lathe([[0, -0.35], [0.075, -0.35], [0.072, 0.6], [0.062, 1.24], [0.03, 1.31], [0, 1.3]], 'y', 0, 0, 0, 9, 0.2);
    b.fine(() => {
      b.use(S.iron, 0x6a6660);
      for (const y of [0.42, 0.78, 1.12]) b.box(0.03, 0.02, 0.15, 0.03, y, 0, 0.004);
    });
  }, lvl);
}

/** placa de aviso: dois mourões, chapa amarela com triângulo */
export function buildWarnSign(): THREE.Group {
  const g = part((b) => {
    b.use(S.wood, 0x7a634a);
    for (const x of [-0.42, 0.42]) b.box(0.09, 2.3, 0.07, x, 0.85, -0.03, 0.012);
    b.use([0.45, 0, 0.3, 0.1], 0xf0b51c).box(1.24, 0.8, 0.02, 0, 1.55, 0.02, 0.008);
    b.use(S.paint, K.black).box(1.16, 0.72, 0.004, 0, 1.55, 0.031, 0).use([0.45, 0, 0.3, 0.1], 0xf0b51c).box(1.1, 0.66, 0.005, 0, 1.55, 0.033, 0);
    b.decal('warn', 0.6, 0.6, 0, 1.55, 0.04);
    b.use(S.steel, K.steel);
    for (const x of [-0.42, 0.42]) for (const y of [1.28, 1.82]) b.cyl(0.018, 0.02, 'z', x, y, 0.04, 8);
  }, 40);
  return g;
}

export interface Spot {
  x: number;
  y: number;
  z: number;
  ry?: number;
  rx?: number;
  s?: number;
}
export type PropKind = 'drumB' | 'drumR' | 'drumRust' | 'crate' | 'tyre' | 'stake';
/** muitas peças iguais numa chamada só */
export function scatter(kind: PropKind, at: Spot[], tier: number): THREE.InstancedMesh {
  const lvl: 0 | 1 | 2 = tier >= 2 ? 0 : 1;
  const g = kind === 'crate' ? crate(lvl) : kind === 'tyre' ? tyre(lvl) : kind === 'stake' ? stake(lvl) : drum(kind === 'drumB' ? 0x2a5c94 : kind === 'drumR' ? 0xa8301e : 0x7a4a30, lvl);
  const im = new THREE.InstancedMesh(g, solidMat(), at.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  at.forEach((p, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx ?? 0, p.ry ?? 0, 0, 'YXZ')), new THREE.Vector3().setScalar(p.s ?? 1))));
  im.castShadow = im.receiveShadow = true;
  im.computeBoundingSphere();
  return im;
}

/** cerca de arame farpado: mourões já postos → três fios */
export function buildFenceWire(top: THREE.Vector3[]): THREE.Line {
  const p: number[] = [];
  for (let i = 0; i + 1 < top.length; i++)
    for (const y of [0.42, 0.78, 1.12]) {
      const a = top[i];
      const b = top[i + 1];
      const n = 10;
      for (let j = 0; j < n; j++) {
        for (const u of [j / n, (j + 1) / n]) p.push(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + y - 0.16 * u * (1 - u), a.z + (b.z - a.z) * u);
        // farpa
        const u = (j + 0.5) / n;
        const x = a.x + (b.x - a.x) * u;
        const yy = a.y + (b.y - a.y) * u + y - 0.16 * u * (1 - u);
        const z = a.z + (b.z - a.z) * u;
        p.push(x, yy - 0.035, z, x + 0.02, yy + 0.035, z);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6f6a62 }));
}
