/* CARGAS — os bichos da gaiola: mesmos moldes dos bichos do jogo (src/3d/creature), parados e vivos
 * (rabo, orelha e cabeça mexem pelo relógio dos bichos: chame animateCargo(tempo)). */
import * as THREE from 'three';
import { BeastMesh, beastMat, mobTime, shareGeo, skinOf, stand } from '../../creature/flock';
import { moldAll, type BodyPlan } from '../../creature/plan';

const PLAN: Record<string, BodyPlan> = {
  vaca: { form: 'quad', body: [1.7, 1.0, 0.95], col: '#fbf6ea', pattern: 'patch', patCol: '#4a3428', belly: '#ffffff', udder: '#ffb0b8', head: { r: 0.33, snout: 1.1, snoutCol: '#ffb8bc', ears: 'tiny', earCol: '#4a3428', horns: 'stub', hornCol: '#efe2c4' }, neck: { len: 0.3, w: 0.27, tilt: 0.95 }, legs: { n: 4, len: 0.62, w: 0.18, col: '#efe6d6' }, tail: { kind: 'thin', len: 0.85, col: '#4a3428' } },
  ovelha: { form: 'quad', coat: 'la', body: [0.95, 0.72, 0.75], col: '#f7f2e6', belly: '#efe6d6', head: { r: 0.22, col: '#4b4350', snout: 0.8, ears: 'tiny' }, legs: { n: 4, len: 0.32, w: 0.1, col: '#4b4350' }, tail: { kind: 'puff', len: 0.16 } },
  porco: { form: 'quad', coat: 'porco', body: [1.05, 0.68, 0.7], col: '#f4b3b4', pattern: 'patch', patCol: '#c8865a', head: { r: 0.29, snout: 0.7, snoutCol: '#ee8f9c', ears: 'pointy' }, legs: { n: 4, len: 0.24, w: 0.13 }, tail: { kind: 'puff', len: 0.12 } },
} as Record<string, BodyPlan>;
/** quem, x, z, rumo, escala, cabeça */
const WHO: [string, number, number, number, number, number][] = [
  ['vaca', 0.56, 2.3, 0.05, 0.95, 0.3], ['vaca', -0.56, 2.35, 3.1, 0.9, -0.2],
  ['ovelha', 0.6, -0.45, 1.2, 0.95, 0.2], ['ovelha', -0.5, -0.75, 0.3, 0.9, -0.3], ['ovelha', 0.45, -1.85, -0.5, 0.86, 0.1],
  ['porco', -0.6, -2.85, 0.15, 0.9, 0.2], ['porco', 0.55, -3.3, 2.9, 0.85, -0.2],
];
const geos = new Map<string, THREE.BufferGeometry[]>();
const mats = new Map<string, THREE.Material>();
export function herd(lvl: number): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [k, plan] of Object.entries(PLAN)) {
    let l = geos.get(k);
    if (!l) geos.set(k, (l = moldAll({ plan, tri: [2600, 380], monster: false })));
    let mat = mats.get(k);
    if (!mat) {
      const bb = l[0].boundingBox ?? (l[0].computeBoundingBox(), l[0].boundingBox!);
      mats.set(k, (mat = beastMat({ neck: new THREE.Vector4().fromArray((l[0].userData as { neck: number[] }).neck), height: bb.max.y, halfW: Math.max(bb.max.x, bb.max.z, -bb.min.z) }, 0, skinOf(plan)).mat));
    }
    const b = new BeastMesh(shareGeo(l[lvl > 1 ? 1 : 0]), mat, g);
    WHO.forEach(([w, x, z, ry, s, hy], i) => {
      if (w !== k) return;
      b.write(b.n++, m.compose(new THREE.Vector3(x, 0.115, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(s, s, s)), 1 - (i % 3) * 0.05, stand({ headYaw: hy, seed: i * 0.37 }));
    });
    b.end();
    b.mesh.frustumCulled = true;
    b.mesh.castShadow = lvl < 2;
    b.mesh.computeBoundingSphere();
  }
  return g;
}
/** relógio dos bichos da carga (segundos) */
export const animateCargo = (time: number): void => void (mobTime.value = time);
