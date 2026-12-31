/* ============================================================
 *  CARGAS — máquinas do Garimpo em posição de viagem na prancha: mesmas malhas do jogo (nível médio),
 *  com calços, correntes com tensionador e aviso de carga larga. y = 0 no piso.
 * ============================================================ */
import * as THREE from 'three';
import { buildDozer } from '../../../games/garimpo/models/dozer';
import { buildExcavator, EXC, linkBucket } from '../../../games/garimpo/models/excavator';
import { buildTruck, TRUCK } from '../../../games/garimpo/models/truck';
import { part, type Mb, type P3 } from '../../model/mb';
import { wheelMesh, type Ram } from '../../model/parts';
import { chain, RING, sleeper, strap, wedge, wide } from './tie';

const V = new THREE.Vector3();
/** pistão entre dois pinos de peças diferentes */
function pin(root: THREE.Object3D, c: Ram, par: THREE.Object3D, a: P3, other: THREE.Object3D, b: P3): void {
  root.updateMatrixWorld(true);
  par.worldToLocal(other.localToWorld(V.fromArray(b)));
  c.set(...a, V.x, V.y, V.z);
}
const wrap = (m: THREE.Object3D, y: number, z: number, tie: (b: Mb) => void): THREE.Group => {
  const g = new THREE.Group();
  const h = new THREE.Group();
  h.userData.pesado = true;
  h.position.set(0, y, z);
  h.add(m);
  const c = part(tie, 30, 0.1);
  c.userData.calco = true;
  g.add(h, c);
  return g;
};
/** quatro correntes: gancho da máquina [x, y, z] → argola da prancha em z ± d */
const four = (b: Mb, x: number, y: number, z0: number, z1: number, d: number) =>
  b.both(() => {
    chain(b, [x, y, z1], [RING[0], RING[1], z1 + d]);
    chain(b, [x, y, z0], [RING[0], RING[1], z0 - d]);
  });

export function excavatorLoad(): THREE.Group {
  const p = buildExcavator();
  p.heap.visible = false;
  // posição de viagem: lança baixa, braço recolhido e concha deitada no berço, tudo dentro da prancha
  p.boom.rotation.x = 0.07;
  p.arm.rotation.x = 2.6;
  p.bucket.rotation.x = 1.8;
  const [[hy, hz], [by, bz]] = EXC.boomPin;
  const [[ay, az], [ry, rz]] = EXC.armPin;
  pin(p.body, p.cylBoom, p.house, [0, hy, hz], p.boom, [0, by, bz]);
  pin(p.body, p.cylArm, p.boom, [0, ay, az], p.arm, [0, ry, rz]);
  const [qy, qz] = linkBucket(p, 1.8);
  p.cylBucket.set(0, EXC.bucketPin[0], EXC.bucketPin[1], 0, qy, qz);
  // o berço sai da própria malha: encosta por baixo da concha, sem entrar nela
  p.body.updateMatrixWorld(true);
  const bx = new THREE.Box3().setFromObject(p.bucket);
  const [z0, z1] = [bx.min.z - 1.3, bx.max.z - 1.3];
  const y = Math.max(0.02, bx.min.y + 1.035);
  return wrap(p.body, 1.035, -1.3, (b) => {
    four(b, 0.8, 0.42, -3.2, 0.6, 0.75);
    b.both(() => {
      wedge(b, 1.15, 0.62, -1);
      wedge(b, 1.15, -3.22, 1);
    });
    // berço: pranchas embaixo da concha e um dormente travando na frente e atrás
    for (const q of [-0.45, 0, 0.45]) b.use([0.88, 0, 0.14, 0.25], q ? 0x94683c : 0xa87a48).box(0.24, y, z1 - z0 + 0.5, q, y / 2, (z0 + z1) / 2, 0);
    for (const z of [z0 - 0.12, z1 + 0.12]) b.use([0.88, 0, 0.14, 0.25], 0x7d5630).box(1.7, 0.17, 0.2, 0, y + 0.085, z, 0.012);
    b.both(() => chain(b, [0.62, y + 0.45, (z0 + z1) / 2], [RING[0], RING[1], (z0 + z1) / 2 + 0.5]));
    wide(b, 1.5, 0.35, -4.4, 4.2);
  });
}
export function dozerLoad(): THREE.Group {
  const d = buildDozer();
  const lift = -0.32;
  d.blade.position.y = lift;
  d.blade.rotation.x = 0.02;
  d.blade.updateMatrix();
  d.rams.forEach((r, i) => {
    const x = i ? -0.62 : 0.62;
    V.set(x, 0.25, -0.2).applyMatrix4(d.blade.matrix);
    r.set(x, 0.62, 1.55, V.x, V.y, V.z);
  });
  return wrap(d.body, 1.07, -0.2, (b) => {
    four(b, 0.75, 0.5, -1.75, 1.35, 0.8);
    b.both(() => {
      wedge(b, 1.08, 1.5, -1);
      wedge(b, 1.08, -1.9, 1);
    });
    sleeper(b, 2.5, 2.4, 0.12);
    wide(b, 1.62, 0.32, -2.9, 3.05);
  });
}
export function haulerLoad(): THREE.Group {
  const k = buildTruck();
  k.heap.visible = false;
  k.body.updateMatrixWorld(true);
  k.body.worldToLocal(k.bed.localToWorld(V.set(0, TRUCK.ramB[0], TRUCK.ramB[1])));
  k.ram.set(0, TRUCK.ramA[0], TRUCK.ramA[1], V.x, V.y, V.z);
  for (const [z, w, st] of [[2.6, TRUCK.front, 'truck'], [-1.35, TRUCK.rear, 'dual'], [-2.75, TRUCK.rear, 'dual']] as const)
    for (const s of [1, -1]) {
      const g = wheelMesh(0.56, w.w, 0xd9d4c6, st);
      g.position.set(s * w.x, -0.4, z);
      if (s < 0) g.rotation.y = Math.PI;
      k.body.add(g);
    }
  return wrap(k.body, 0.96, 0, (b) => {
    b.both(() => {
      for (const [z, d] of [[2.6 - 0.36, 1], [2.6 + 0.36, -1], [-1.35 + 0.36, -1], [-2.75 - 0.36, 1]] as const) wedge(b, 1.08, z, d, 0.42, 0.24);
      chain(b, [0.36, 0.55, 3.85], [RING[0], RING[1], 3.1]);
      chain(b, [0.3, 0.6, -4.05], [RING[0], RING[1], -4.5]);
    });
    strap(b, -2.05, [[-1.42, 0.7], [-1.42, 2.55], [1.42, 2.55], [1.42, 0.7]]);
  });
}
