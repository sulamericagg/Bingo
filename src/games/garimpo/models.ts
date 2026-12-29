/* ============================================================
 *  GARIMPO BRUTO — modelos procedurais (originais, marca própria "Bloop Máquinas").
 *  Peças arredondadas com normais suaves, vidro e cromados brilhantes, faróis acesos,
 *  adesivos (logo, zebrado, placa), sujeira de terra nas partes baixas e LOD (kit.setLod).
 * ============================================================ */
export { buildHouse, buildStall, houseWalk } from './models/camp';
export { buildPlant, buildPortal, waterTexture } from './models/plant';
export { buildFuel, buildGarage, buildStock, GARAGE_WALK, STOCK_WALK } from './models/yard';
import * as THREE from 'three';
import { Kit, lod, stretch } from './kit';
import { buildShovel } from './models/shovel';
import { buildBarrow, BW, poseBarrowHeap } from './models/barrow';
import { C, Ram, wheelMesh } from '../../3d/model/parts';
import { natureTexture, type TerrainLayer } from '../../3d/nature';

const SLAB_MAT = new Map<string, THREE.MeshLambertMaterial>();
/** laje/piso com textura da biblioteca (UV em metros: não estica), cantos escurecidos (AO) */
export function texSlab(w: number, h: number, d: number, layer: TerrainLayer, tint: number, tile = 2.6): THREE.Mesh {
  const key = layer + tint;
  let m = SLAB_MAT.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ map: natureTexture(layer), color: tint, vertexColors: true });
    SLAB_MAT.set(key, m);
  }
  const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / 1.5)), 1, Math.max(1, Math.round(d / 1.5)));
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const uv = g.attributes.uv;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.abs(nrm.getY(i));
    const nx = Math.abs(nrm.getX(i));
    // UV planar em metros pela face
    if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
    // AO: bordas da laje e faces laterais um pouco mais escuras (assenta no chão)
    const e = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z));
    let k = ny > 0.5 && y > 0 ? 0.78 + 0.22 * Math.min(1, e / 1.2) : 0.62;
    k = Math.max(0.5, k);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

export { stretch, C, Ram, wheelMesh, buildBarrow, BW, poseBarrowHeap };
export { buildShovel } from './models/shovel';
export { buildDozer } from './models/dozer';
export { buildPickup, PICK, posePickupHeap } from './models/pickup';
export { buildTruck, poseTruckHeap, TRUCK, type TeleRam } from './models/truck';
export { buildExcavator, EXC, linkBucket, type ExcavatorParts } from './models/excavator';



/** cabine com colunas, vidros e teto (frente em +z) */
function cab(k: Kit, w: number, h: number, d: number, x: number, y: number, z: number, color: number, slope = 0.12): void {
  const p = 0.07; // espessura das colunas
  // colunas (A frente, B meio, C atrás)
  for (const sx of [1, -1]) {
    k.rbox(p, h, p, 0.02, color, x + sx * (w / 2 - p / 2), y, z + d / 2 - p / 2 - slope * h * 0.5, -slope, 0, 0);
    k.rbox(p, h, p, 0.02, color, x + sx * (w / 2 - p / 2), y, z - d / 2 + p / 2);
    k.fine((kk) => kk.rbox(p, h, p, 0.02, color, x + sx * (w / 2 - p / 2), y, z));
  }
  k.rbox(w + 0.04, 0.1, d + 0.04, 0.04, color, x, y + h / 2 + 0.03, z - slope * h * 0.3);
  k.rbox(w, 0.14, d, 0.04, color, x, y - h / 2, z);
  // vidros (um pouco para dentro)
  k.use('shiny');
  k.box(w - p * 1.2, h * 0.92, 0.03, C.glass, x, y, z + d / 2 - 0.05 - slope * h * 0.5, -slope);
  k.box(w - p * 1.2, h * 0.88, 0.03, C.glass, x, y, z - d / 2 + 0.05);
  k.box(0.03, h * 0.88, d - p * 2, C.glassL, x + w / 2 - 0.04, y, z);
  k.box(0.03, h * 0.88, d - p * 2, C.glassL, x - w / 2 + 0.04, y, z);
  k.use('paint');
}
function lamp(k: Kit, x: number, y: number, z: number, w: number, h: number, col = C.light): void {
  k.rbox(w + 0.04, h + 0.04, 0.06, 0.02, C.black, x, y, z - 0.02);
  k.use('glow').box(w, h, 0.03, col, x, y, z + 0.015);
  k.use('paint');
}

/* --------------------------- pickup 4x4 --------------------------- */

/* --------------------------- helicóptero --------------------------- */
export function buildHeli(): { body: THREE.Group; rotor: THREE.Object3D; tail: THREE.Object3D; bucket: THREE.Object3D; water: THREE.Mesh } {
  const k = new Kit();
  // fuselagem torneada (gota), cabine de vidro
  const prof: THREE.Vector2[] = [];
  const N = lod() ? 8 : 16;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = Math.sin(Math.PI * Math.pow(t, 0.75)) * 1.05 * (1 - t * 0.35);
    prof.push(new THREE.Vector2(Math.max(0.02, r), -1.9 + t * 4.2));
  }
  k.add(new THREE.LatheGeometry(prof, lod() ? 10 : 20), C.red, 0, 0.95, 0.15, Math.PI / 2, 0, 0, 1, 1, 0.82);
  k.use('shiny').ball(0.9, 0x4f7890, 0, 1.15, 1.3, 0.9, 0.72, 0.95, 2).use('paint');
  k.rbox(1.3, 0.3, 1.9, 0.12, C.white, 0, 0.42, 0.2);
  k.rbox(1.1, 0.55, 1.4, 0.2, C.white, 0, 1.82, -0.35); // capô do motor
  k.decal('logoDark', 1.3, 0.65, 0.985, 0.95, -0.25, Math.PI / 2);
  k.decal('logoDark', 1.3, 0.65, -0.985, 0.95, -0.25, -Math.PI / 2);
  k.decal('stripe', 2.2, 0.12, 0.99, 0.5, 0.2, Math.PI / 2);
  k.decal('stripe', 2.2, 0.12, -0.99, 0.5, 0.2, -Math.PI / 2);
  // cone de cauda, deriva, estabilizador
  k.cyl(0.14, 0.38, 4.6, C.red, 0, 1.25, -3.6, 12, Math.PI / 2 - 0.05);
  k.profile([[-0.5, 0], [0.2, 0], [0.5, 1.2], [0.15, 1.3], [-0.35, 0.3]], 0.1, C.red, 0, 1.25, -5.85, 0.02);
  k.rbox(1.7, 0.07, 0.5, 0.03, C.white, 0, 1.3, -5.0);
  k.decal('num2', 0.5, 0.5, 0.06, 1.85, -5.95, Math.PI / 2);
  lamp(k, 0, 0.35, 2.1, 0.22, 0.12);
  k.fine((kk) => kk.use('glow').ball(0.06, C.redL, 0, 2.15, -0.9).use('paint'));
  // esquis
  for (const s of [1, -1]) {
    k.use('shiny').cylZ(0.055, 3.0, C.steel, s * 0.9, -0.2, 0.3).use('paint');
    k.use('shiny').cyl(0.05, 0.05, 0.3, C.steel, s * 0.9, -0.2, 1.83, 6, 0.9).use('paint');
    k.cyl(0.04, 0.04, 0.75, C.steelD, s * 0.72, 0.15, 1.0, 6, 0, 0, s * 0.45);
    k.cyl(0.04, 0.04, 0.75, C.steelD, s * 0.72, 0.15, -0.5, 6, 0, 0, s * 0.45);
  }
  k.cyl(0.12, 0.16, 0.5, C.dark, 0, 2.22, 0.15, 10); // mastro
  const body = k.build();
  // rotor: pás + disco borrado
  const rotor = new THREE.Group();
  const rk = new Kit();
  for (let i = 0; i < 4; i++) rk.rbox(0.26, 0.04, 5.3, 0.02, C.dark, 0, 0, 0, 0, (i * Math.PI) / 2 + Math.PI / 4);
  rk.cyl(0.18, 0.18, 0.14, C.steelD, 0, 0, 0, 10);
  rotor.add(rk.build(false));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.4, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blurTexture(), transparent: true, depthWrite: false, opacity: 0.55 }));
  disc.name = 'blur';
  rotor.add(disc);
  rotor.position.set(0, 2.5, 0.15);
  body.add(rotor);
  const tail = new THREE.Group();
  const tk = new Kit();
  tk.rbox(0.05, 1.3, 0.14, 0.02, C.dark, 0, 0, 0);
  tk.rbox(0.05, 0.14, 1.3, 0.02, C.dark, 0, 0, 0);
  tail.add(tk.build(false));
  const tdisc = new THREE.Mesh(new THREE.CircleGeometry(0.72, 24).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: blurTexture(), transparent: true, depthWrite: false, opacity: 0.5, side: THREE.DoubleSide }));
  tdisc.name = 'blur';
  tail.add(tdisc);
  tail.position.set(0.16, 1.85, -5.75);
  body.add(tail);
  // balde d'água (lona laranja com aro)
  const bkk = new Kit();
  bkk.cyl(0.75, 0.52, 1.0, C.orange, 0, 0, 0, 16);
  bkk.cyl(0.78, 0.78, 0.08, C.dark, 0, 0.5, 0, 16);
  bkk.cyl(0.55, 0.55, 0.06, C.dark, 0, -0.5, 0, 16);
  bkk.fine((kk) => {
    for (let i = 0; i < 4; i++) kk.cyl(0.015, 0.015, 1.2, C.dark, Math.cos((i * Math.PI) / 2) * 0.35, 1.0, Math.sin((i * Math.PI) / 2) * 0.35, 4, Math.sin((i * Math.PI) / 2) * 0.35, 0, -Math.cos((i * Math.PI) / 2) * 0.35);
  });
  const bucket = bkk.build();
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 16), new THREE.MeshPhongMaterial({ color: 0x3d8bd6, shininess: 90, transparent: true, opacity: 0.85 }));
  water.position.y = 0.35;
  bucket.add(water);
  return { body, rotor, tail, bucket, water };
}

let blurT: THREE.Texture | null = null;
function blurTexture(): THREE.Texture {
  if (blurT) return blurT;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(30,30,32,0.9)');
  g.addColorStop(0.15, 'rgba(30,30,32,0.15)');
  g.addColorStop(0.85, 'rgba(30,30,32,0.28)');
  g.addColorStop(0.97, 'rgba(30,30,32,0.45)');
  g.addColorStop(1, 'rgba(30,30,32,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  blurT = new THREE.CanvasTexture(c);
  return blurT;
}

/* --------------------------- garimpeiro + carrinho de mão --------------------------- */
export interface WorkerParts {
  root: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  barrow: THREE.Group;
  heap: THREE.Object3D;
  shovel: THREE.Object3D;
  bucket: THREE.Object3D;
}
export function buildWorker(shirt = C.shirt): WorkerParts {
  const root = new THREE.Group();
  const tk = new Kit();
  tk.add(new THREE.CapsuleGeometry(0.21, 0.36, 3, lod() ? 6 : 10), shirt, 0, 1.2, 0, 0, 0, 0, 1.1, 1, 0.75);
  tk.rbox(0.44, 0.08, 0.3, 0.03, 0x3a2a1a, 0, 0.95, 0); // cinto
  tk.box(0.06, 0.06, 0.02, C.gold, 0, 0.95, 0.16);
  tk.rbox(0.4, 0.2, 0.28, 0.06, C.jeans, 0, 0.85, 0);
  tk.ball(0.16, C.skin, 0, 1.6, 0.02, 1, 1.12, 1, 2);
  tk.ball(0.05, 0x5a3a20, 0, 1.53, 0.16, 1.4, 0.5, 0.6, 1); // bigode
  tk.add(new THREE.SphereGeometry(0.19, lod() ? 8 : 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), C.hat, 0, 1.68, 0.02, 0, 0, 0, 1, 0.85, 1.08);
  tk.cyl(0.24, 0.24, 0.025, C.hat, 0, 1.68, 0.04, 16);
  tk.box(0.05, 0.05, 0.02, C.dark, 0.06, 1.63, 0.15);
  tk.box(0.05, 0.05, 0.02, C.dark, -0.06, 1.63, 0.15);
  tk.box(0.09, 0.4, 0.02, 0xd8e04a, 0.1, 1.24, 0.17); // colete refletivo
  tk.box(0.09, 0.4, 0.02, 0xd8e04a, -0.1, 1.24, 0.17);
  root.add(tk.build());
  const limb = (x: number, y: number, len: number, w: number, c: number, end: number, boot: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const lk = new Kit();
    lk.add(new THREE.CapsuleGeometry(w / 2, len - w, 2, 8), c, 0, -len / 2, 0);
    if (boot) lk.rbox(w * 1.15, 0.12, w * 1.8, 0.04, end, 0, -len, 0.06);
    else lk.ball(w * 0.6, end, 0, -len, 0);
    g.add(lk.build());
    root.add(g);
    return g;
  };
  const legL = limb(0.11, 0.8, 0.74, 0.16, C.jeans, 0x4a3020, true);
  const legR = limb(-0.11, 0.8, 0.74, 0.16, C.jeans, 0x4a3020, true);
  const armL = limb(0.29, 1.42, 0.6, 0.12, shirt, C.skin, false);
  const armR = limb(-0.29, 1.42, 0.6, 0.12, shirt, C.skin, false);
  // carrinho de mão: objeto à parte (o garimpeiro empurra ou larga no chão)
  const { root: barrow, heap } = buildBarrow();
  barrow.visible = true;
  const shovel = buildShovel();
  shovel.position.set(-0.3, 1.0, 0.25);
  shovel.visible = false;
  root.add(shovel);
  const bkk = new Kit();
  bkk.use('shiny').cyl(0.18, 0.13, 0.3, C.steel, 0, 0, 0, 10);
  const bucket = bkk.build();
  bucket.position.set(0.32, 0.65, 0.2);
  bucket.visible = false;
  root.add(bucket);
  return { root, legL, legR, armL, armR, barrow, heap, shovel, bucket };
}

/* --------------------------- prédios --------------------------- */

/** caminhão-forte de exportação */
export function buildExportTruck(): THREE.Group {
  const k = new Kit({ y: 0.6, k: 0.4 });
  k.rbox(2.2, 0.35, 7, 0.04, C.dark, 0, 0.75, 0);
  k.rbox(2.4, 1.2, 1.9, 0.14, C.white, 0, 1.55, 2.4);
  cab(k, 2.34, 0.8, 1.7, 0, 2.55, 2.4, C.white, 0.1);
  k.rbox(2.5, 2.6, 4.6, 0.12, 0x3b5f8a, 0, 2.25, -1.3);
  k.decal('gold', 2.2, 1.0, 1.26, 2.5, -1.3, Math.PI / 2);
  k.decal('gold', 2.2, 1.0, -1.26, 2.5, -1.3, -Math.PI / 2);
  k.decal('grille', 1.6, 0.6, 0, 1.3, 3.36);
  lamp(k, 0.9, 1.0, 3.36, 0.3, 0.16);
  lamp(k, -0.9, 1.0, 3.36, 0.3, 0.16);
  const g = k.build();
  for (const z of [2.4, -1.0, -2.6])
    for (const s of [1, -1]) {
      const w = wheelMesh(0.5, 0.38);
      w.position.set(s * 1.05, 0.5, z);
      g.add(w);
    }
  return g;
}

export function buildFlag(color: number): THREE.Group {
  const k = new Kit();
  k.cyl(0.04, 0.05, 2.4, C.woodL, 0, 1.2, 0, 6);
  k.box(0.03, 0.5, 0.8, color, 0, 2.1, 0.42);
  return k.build();
}
