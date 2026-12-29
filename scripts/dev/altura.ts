// Altura de cada carga em cima da carreta e de cada caminhão com a antena e o teto mais altos. Quem roda e reprova: altura.mjs. Expõe window.__alt
import * as THREE from 'three';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { LOOK_GOLD, type TruckLook } from '../../src/3d/vehicle/custom/look';
import { CHASSIS } from '../../src/3d/vehicle/kit/chassis';
import { PARTS } from '../../src/3d/vehicle/kit/spec';
import { CARGO, KINDS, RIG_OF, SPECIAL, type Cargo, type RigKind } from '../../src/games/ouro/freight';
import { buildCart, wagons } from '../../src/games/ouro/loads';

const b = new THREE.Box3();
function size(root: THREE.Object3D): [number, number] {
  root.updateMatrixWorld(true);
  let top = -9;
  let lado = 0;
  root.traverseVisible((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    b.setFromObject(o);
    if (Number.isFinite(b.max.y)) (top = Math.max(top, b.max.y)), (lado = Math.max(lado, b.max.x, -b.min.x));
  });
  return [+top.toFixed(2), +(lado * 2).toFixed(2)];
}
const cargas: [string, number, number][] = [];
for (const c of Object.keys(CARGO) as Cargo[]) {
  const k = buildCart(c, 2);
  k.cart.setLoad(1);
  cargas.push([c + (KINDS.includes(c) || SPECIAL.includes(c) ? '' : ' (fora do mural)'), ...size(k.cart.root)]);
}
for (const [c, L] of Object.entries(RIG_OF) as [Cargo, RigKind[]][])
  for (const r of L) {
    const k = buildCart(c, 2, null, r);
    for (const u of wagons(k)) if (!u.dolly) u.cart.setLoad(1), cargas.push([`${c} no ${r}`, ...size(u.cart.root)]);
  }
const cavalos: [string, number, number][] = [];
for (const chassis of Object.keys(CHASSIS)) {
  const t = buildHauler({ ...LOOK_GOLD, chassis } as TruckLook);
  const try1 = (o: Record<string, string>) => (t.apply({ ...LOOK_GOLD, chassis, ...o } as TruckLook), size(t.root));
  // a peça mais alta de cada lugar do teto, uma por vez
  for (const [campo, slot] of [['antena', 'antena'], ['buzina', 'buzina'], ['luzteto', 'luzteto'], ['defletor', 'defletor']] as const)
    for (const p of (PARTS as Record<string, { id: string }[]>)[slot] ?? []) cavalos.push([`${chassis} + ${p.id} (${campo})`, ...try1({ [campo]: p.id })]);
}
const ord = (l: [string, number, number][]) => l.sort((a, c) => c[1] - a[1]);
Object.assign(window, { __alt: { cargas: ord(cargas), cavalos: ord(cavalos) } });
