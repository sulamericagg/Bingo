/* ============================================================
 *  CÂMERA COMUM — sólidos tirados das próprias malhas: caixa da peça no lugar e no rumo em que ela está,
 *  e a mata do módulo de natureza (tronco fino, copa que tapa).
 * ============================================================ */
import * as THREE from 'three';
import type { CamWorld, Solid } from './solids';

const I = new THREE.Matrix4();
const M = new THREE.Matrix4();
const B = new THREE.Box3();
const V = new THREE.Vector3();
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const E = new THREE.Euler();

/** caixa da peça nas medidas dela (sem posição, giro e escala da raiz); só conta malhas visíveis */
export function localBox(obj: THREE.Object3D, out = new THREE.Box3()): THREE.Box3 {
  obj.updateWorldMatrix(true, true);
  I.copy(obj.matrixWorld).invert();
  out.makeEmpty();
  obj.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry || (m.material as THREE.Material).blending === THREE.AdditiveBlending) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    out.union(B.copy(m.geometry.boundingBox!).applyMatrix4(M.multiplyMatrices(I, m.matrixWorld)));
  });
  return out;
}
/**
 * Põe a peça no mundo da câmera pela caixa dela (chame depois de posicioná-la). Placa, poste e balde viram "fino".
 * `from` = só o que está acima desta altura (cobertura de posto: embaixo é aberto).
 */
export function addObject(w: CamWorld, obj: THREE.Object3D, from = -1e9): Solid | null {
  const b = localBox(obj, new THREE.Box3());
  if (b.isEmpty()) return null;
  b.min.y = Math.max(b.min.y, from);
  obj.matrixWorld.decompose(V, Q, S);
  E.setFromQuaternion(Q, 'YXZ');
  const hx = ((b.max.x - b.min.x) / 2) * S.x;
  const hy = ((b.max.y - b.min.y) / 2) * S.y;
  const hz = ((b.max.z - b.min.z) / 2) * S.z;
  V.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2).applyMatrix4(obj.matrixWorld);
  return w.box(V.x, V.y, V.z, hx, hy, hz, E.y, E.x, Math.min(hx, hz) < 0.6 && Math.max(hx, hz) < 2);
}

interface Tree {
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
  cr: number;
  c0: number;
  c1: number;
}
/** dentro do `fill`: as árvores da mata (Forest.trunks) por perto. Moita e palmeira miúda entram como "fino" */
export function addTrees(w: CamWorld, trees: readonly Tree[], x: number, z: number, R: number): void {
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    const dx = t.x - x;
    const q = R + t.cr;
    if (dx > q || dx < -q) continue;
    const dz = t.z - z;
    if (dx * dx + dz * dz > q * q) continue;
    if (t.c0 > 1.5) w.cyl(t.x, t.z, t.r, t.y - 1, t.y + t.c0 + 0.5, true);
    w.cyl(t.x, t.z, t.cr, t.y + (t.c0 > 1.5 ? t.c0 : -1), t.y + t.c1, t.cr < 1.4);
  }
}
