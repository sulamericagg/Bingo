/* ============================================================
 *  CARGAS — junta um modelo montado (peças com níveis, esteiras em instâncias, pistões) numa malha só
 *  por material e por nível: a carga inteira custa 1 a 3 chamadas de desenho.
 *  Um grupo com userData.pesado = true entra no nível médio já de perto (máquinas do Garimpo).
 * ============================================================ */
import * as THREE from 'three';
import { decalMat } from '../../model/decals';
import { lod } from '../../model/level';
import { glassMat, solidMat } from '../../model/mats';

const M = new THREE.Matrix4();
const NM = new THREE.Matrix3();
const V = new THREE.Vector3();
type Item = [THREE.BufferGeometry, THREE.Matrix4];

function join(items: Item[], uv: boolean): THREE.BufferGeometry {
  let n = 0;
  let k = 0;
  for (const [g] of items) {
    n += g.attributes.position.count;
    k += g.index!.count;
  }
  const P = new Float32Array(n * 3);
  const N = new Int8Array(n * 4);
  const C = uv ? null : new Uint16Array(n * 4);
  const A = uv ? null : new Uint8Array(n * 4);
  const U = uv ? new Float32Array(n * 2) : null;
  const I = n > 65535 ? new Uint32Array(k) : new Uint16Array(k);
  let v0 = 0;
  let i0 = 0;
  for (const [g, m] of items) {
    const p = g.attributes.position;
    const q = g.attributes.normal;
    NM.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, (v0 + i) * 3);
      V.fromBufferAttribute(q, i).applyMatrix3(NM).normalize();
      N[(v0 + i) * 4] = Math.round(V.x * 127);
      N[(v0 + i) * 4 + 1] = Math.round(V.y * 127);
      N[(v0 + i) * 4 + 2] = Math.round(V.z * 127);
    }
    if (C) C.set(g.attributes.color.array as Uint16Array, v0 * 4);
    if (A) A.set(g.attributes.aM.array as Uint8Array, v0 * 4);
    if (U) U.set(g.attributes.uv.array as Float32Array, v0 * 2);
    const id = g.index!;
    const flip = m.determinant() < 0;
    for (let i = 0; i < id.count; i += 3) {
      I[i0 + i] = v0 + id.getX(i);
      I[i0 + i + 1] = v0 + id.getX(i + (flip ? 2 : 1));
      I[i0 + i + 2] = v0 + id.getX(i + (flip ? 1 : 2));
    }
    v0 += p.count;
    i0 += id.count;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P, 3));
  o.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  if (C) o.setAttribute('color', new THREE.BufferAttribute(C, 4, true));
  if (A) o.setAttribute('aM', new THREE.BufferAttribute(A, 4, true));
  if (U) o.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  o.setIndex(new THREE.BufferAttribute(I, 1));
  o.computeBoundingSphere();
  return o;
}

/** as malhas de um nível (0 perto, 1 médio, 2 longe): sólido, vidro e adesivo */
function gather(root: THREE.Object3D, lvl: number, calco: boolean): [THREE.Material, THREE.BufferGeometry][] {
  const mats = [solidMat(), glassMat(), decalMat()];
  const bag: Item[][] = [[], [], []];
  let dentro = false;
  const walk = (o: THREE.Object3D, l: number): void => {
    if (!o.visible) return;
    if (o.userData.calco && !dentro) {
      if (!calco) return;
      dentro = true;
      walk(o, l);
      dentro = false;
      return;
    }
    if (o.userData.pesado) l = Math.max(1, l);
    const L = o as THREE.LOD;
    if (L.isLOD) {
      const n = L.levels.length;
      walkAll(L.levels[Math.min(n - 1, n === 3 ? l : Math.max(0, l - 1))].object, l);
      return;
    }
    const m = o as THREE.InstancedMesh;
    const at = m.isMesh ? mats.indexOf(m.material as THREE.Material) : -1;
    if (at >= 0 && dentro === calco) {
      if (m.isInstancedMesh)
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, M);
          bag[at].push([m.geometry, m.matrixWorld.clone().multiply(M)]);
        }
      else bag[at].push([m.geometry, m.matrixWorld.clone()]);
    }
    walkAll(o, l);
  };
  const walkAll = (o: THREE.Object3D, l: number) => {
    for (const c of o.children) walk(c, l);
  };
  walk(root, lvl);
  return bag.flatMap((b, i) => (b.length ? [[mats[i], join(b, i === 2)] as [THREE.Material, THREE.BufferGeometry]] : []));
}

export type Fused = [THREE.Material, THREE.BufferGeometry][][] & { calco?: Fused };
export function fuse(make: () => THREE.Object3D): Fused {
  const r = make();
  r.traverse((o) => ((o as THREE.LOD).isLOD ? (o as THREE.LOD).levels.forEach((q) => (q.object.visible = true)) : 0));
  r.updateMatrixWorld(true);
  const ls = lod() ? [1, 2] : [0, 1, 2];
  const out: Fused = ls.map((l) => gather(r, l, false));
  let tem = false;
  r.traverse((o) => void (tem ||= !!o.userData.calco));
  if (tem) out.calco = ls.map((l) => gather(r, l, true));
  // o molde só serviu de forma: solta o que foi montado à parte
  r.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose());
  return out;
}
/** malha pronta (geometria dividida entre cópias); extra = o que não se funde (bichos), por nível */
export function show(f: Fused, far: number, extra?: (lvl: number) => THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const L = new THREE.LOD();
  const D = f.length === 3 ? [0, far, far * 2.6] : [0, far * 1.8];
  f.forEach((ms, i) => {
    const q = new THREE.Group();
    for (const [m, geo] of ms) {
      const h = new THREE.Mesh(geo, m);
      h.castShadow = m === solidMat() && i < f.length - 1;
      h.receiveShadow = h.castShadow && !lod();
      if (m === glassMat()) h.renderOrder = 1;
      q.add(h);
    }
    if (extra) q.add(extra(i === f.length - 1 ? 2 : i));
    L.addLevel(q, D[i], 0.1);
  });
  g.add(L);
  return g;
}
