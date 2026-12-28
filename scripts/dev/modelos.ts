/* Vitrine de modelos (dev): cada modelo sozinho, de perto, com luz de estúdio.
 * window.__m.ids · window.__m.show(id, yaw, pitch) — usada por scripts/dev/modelos-shots.mjs */
import * as THREE from 'three';
import * as G from '../../src/games/garimpo/models';
import * as H from '../../src/games/garimpo/haul/models';
import { setGeoQuality } from '../../src/games/pink/geo';
import { buildSemi, SEMI } from '../../src/games/garimpo/models/semi';
import * as R from '../../src/3d/model/rig';
import { buildCraneTruck, craneRest, type CraneState } from '../../src/games/garimpo/models/crane';
import { buildCar } from '../../src/games/garimpo/models/car';
import { buildBoxTruck, buildCargo, buildGrain, buildLowboy, buildTankTruck, CARGO, poseBox, type CargoKind } from '../../src/games/garimpo/models/trailers';
import { buildShovel } from '../../src/games/garimpo/models/shovel';
import { handMesh } from '../../src/3d/model/hands';
import { S } from '../../src/3d/model/mats';
import { part } from '../../src/3d/model/mb';
import { makeMachine, type Kind, type Machine } from '../../src/games/garimpo/machines';
import { setLod } from '../../src/games/garimpo/kit';
import { Kit } from '../../src/games/pink/mats';
import { buildFurniture } from '../../src/games/pink/furniture';
import { Builder } from '../../src/games/pink/shapes';
import { buildTruck as buildVan } from '../../src/games/pink/veiculos';
import { buildCarro } from '../../src/games/pink/carros';
import { bagModel } from '../../src/games/pink/vivos';
import { productMesh, SHAPES } from '../../src/games/pink/products';
import { PRODUCTS, useCatalog, type Product } from '../../src/games/pink/catalog';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.shadowMap.enabled = true;
r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const TQ = Number(new URLSearchParams(location.search).get('q') ?? 2);
setGeoQuality(TQ);
const kit = new Kit(TQ);
const env = kit.makeEnv(r);
const grp = (o: { body?: THREE.Object3D; root?: THREE.Object3D } | THREE.Object3D): THREE.Object3D => (o instanceof THREE.Object3D ? o : (o.body ?? o.root)!);
/** máquina inteira do jogo (rodas, pistões e carga nos lugares) */
const mach = (k: Kind, prep?: (m: never) => void): THREE.Object3D => {
  const m = makeMachine(k) as Machine;
  m.sync(0);
  prep?.(m as never);
  m.group.updateMatrixWorld(true);
  return m.group;
};
const barrow = (f: number): THREE.Object3D => {
  const b = G.buildBarrow();
  G.poseBarrowHeap(b.heap, f);
  return b.root;
};
/** rodas na altura de parado (suspensão carregada) */
const settle = (m: Machine): void => {
  const v = m.veh!;
  v.susp.fill(v.spec.rest - v.spec.sag);
  m.sync(0);
};
const trk = (tilt: number, fill: number): THREE.Object3D =>
  mach('truck', (m: never) => {
    const x = m as unknown as Machine & { tilt: number; poseBed(): void; poseHeap(): void };
    settle(x);
    x.tilt = tilt;
    x.cargo.vol = x.cargo.cap * fill;
    x.poseBed();
    x.poseHeap();
  });
const pic = (fill: number): THREE.Object3D =>
  mach('pickup', (m: never) => {
    const x = m as unknown as Machine & { pose(): void };
    settle(x);
    x.cargo.vol = x.cargo.cap * fill;
    x.pose();
  });
const semiWith = (n: number, art: number): THREE.Object3D => {
  const g = new THREE.Group();
  const s = buildSemi();
  g.add(s.root);
  let yaw = 0;
  const p = new THREE.Vector3(0, 0, 0.35);
  for (let i = 0; i < n; i++) {
    const len = [10.5, 8.2, 7.2, 6.6][n - 1];
    const t = buildGrain(len, i === n - 1, i);
    yaw += art;
    t.setLoad(1);
    t.legs.visible = false;
    t.root.rotation.y = yaw;
    p.x -= Math.sin(yaw) * len;
    p.z -= Math.cos(yaw) * len;
    t.root.position.copy(p);
    g.add(t.root);
  }
  return g;
};
const box = (d: number, r: number): THREE.Object3D => {
  const b = buildBoxTruck();
  poseBox(b, d, r);
  if (d) {
    const put = (k: CargoKind, x: number, y: number, z: number) => {
      const c = buildCargo(k);
      c.position.set(x, y, z);
      b.cargo.add(c);
    };
    put('caixote', 0.55, 0, 2.4);
    put('caixote', -0.55, 0, 2.4);
    put('caixote', 0.55, 0.92, 2.4);
    put('sacos', -0.55, 0, 1.35);
    put('gerador', 0.55, 0, 1.1);
    put('fragil', -0.6, 0.8, 1.35);
    for (let i = 0; i < 3; i++) put('tambor', -0.75 + i * 0.68, 0, -0.1);
  }
  return b.root;
};
const low = (rp: number, load: boolean, b = 0.62, a = 1.95, c = 1.9): THREE.Object3D => {
  const l = buildLowboy(10.5);
  for (const q of l.ramps) q.rotation.x = -0.12 - rp * 2.0;
  if (load) {
    const e = exc(b, a, c);
    e.rotation.y = Math.PI;
    e.position.set(0, -new THREE.Box3().setFromObject(e).min.y - 0.02, 0.6);
    l.load.add(e);
  }
  return l.root;
};
const maos = (): THREE.Object3D => {
  const g = new THREE.Group();
  g.add(part((b) => b.use(S.rubber, 0x222326).cyl(0.018, 0.6, 'x', 0, 0, 0, 14, 0)));
  for (const s of [1, -1] as const) {
    const h = handMesh(s, 0xe05a9a);
    h.position.x = s * 0.13;
    g.add(h);
  }
  return g;
};
const cargas = (): THREE.Object3D => {
  const g = new THREE.Group();
  (Object.keys(CARGO) as CargoKind[]).forEach((k, i) => {
    const c = buildCargo(k);
    c.position.x = i * 1.25;
    g.add(c);
  });
  return g;
};
type Any = Record<string, never> & { [k: string]: unknown };
const exc = (b: number, a: number, c: number, fill = 0, swing = 0): THREE.Object3D =>
  mach('excavator', (m: never) => {
    const x = m as unknown as Any & { poseArm(): void; cargo: { vol: number; cap: number } };
    Object.assign(x, { boomA: b, armA: a, bucketA: c, swing });
    x.cargo.vol = x.cargo.cap * fill;
    x.poseArm();
  });
const crane = (s: Partial<CraneState>, load = false) => {
  const c = buildCraneTruck();
  c.pose({ ...craneRest(), ...s });
  if (load) {
    const l = R.buildLog(4.2, 0.24, 3);
    const b = c.block.position;
    l.position.set(b.x, b.y - 2.1, b.z);
    c.root.add(l);
    c.sling([1.1, -1.1].flatMap((z) => [0.2, -0.2].map((x) => new THREE.Vector3(b.x + x, b.y - 2.0, b.z + z))));
  }
  return c.root;
};
const gear = () => {
  const g = new THREE.Group();
  const put = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0) => (o.position.set(x, y, z), (o.rotation.y = ry), g.add(o), o);
  put(R.buildWinch(0.56).root, -0.75, 0.12, 0);
  put(R.buildSnatch().root, -0.2, 0.33, 0, 0.6);
  put(R.buildStake().root, 0.35, 0, -0.1, 0.5);
  put(R.buildHook(1.4), -0.2, 0.42, 0.45, 0.9);
  const j = R.buildJack();
  j.pose(0.14);
  put(j.root, 0.95, 0, 0.35, -0.4);
  put(R.buildWrench(), 0.75, 0.21, 0.75, 1.1);
  put(R.buildChock(), -0.85, 0, 0.7, 0.8);
  const c = new R.Chain(80);
  c.lay([new THREE.Vector3(-0.5, 0.02, 0.9), new THREE.Vector3(0, 0.02, 1.05), new THREE.Vector3(0.5, 0.02, 0.85)]);
  g.add(c);
  const r = new R.Rope(3);
  r.lay([new THREE.Vector3(-0.75, 0.12, 0.17), new THREE.Vector3(-0.6, 0.02, 0.6), new THREE.Vector3(-0.3, 0.02, 0.8)]);
  g.add(r);
  return g;
};
const M: Record<string, () => THREE.Object3D> = {
  'g-picape': () => pic(0),
  'g-picape-cheia': () => pic(0.9),
  'g-caminhao': () => trk(0, 0),
  'g-caminhao-cheio': () => trk(0, 1),
  'g-caminhao-despeja': () => trk(0.8, 0.3),
  'g-ganchos-picape': () => pic(0),
  'g-ganchos-caminhao': () => trk(0, 0),
  'g-ganchos-cavalo': () => buildSemi().root,
  'g-ganchos-trator': () => grp(G.buildDozer()),
  'g-guindaste': () => crane({}),
  'g-guindaste-ergue': () => crane({ swing: 1.25, luff: 0.8, ext: 0.75, rope: 5.2, out: [1, 1, 1, 1], down: [1, 1, 1, 1] }, true),
  'g-puxar': () => gear(),
  'g-toras': () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const l = R.buildLog(4.2, 0.2 + i * 0.015, i + 1); l.position.set(i * 0.47 - 0.7, 0.22, 0); l.rotation.z = i; g.add(l); } return g; },
  'g-carro': () => buildCar(0xb52a1e),
  'g-trator': () => grp(G.buildDozer()),
  'g-escavadeira': () => exc(0.35, 1.35, 0.9),
  'g-escavadeira-cava': () => exc(0.02, 1.25, 0.75, 0.4),
  'g-escavadeira-cheia': () => exc(0.75, 1.5, 1.7, 1),
  'g-escavadeira-aberta': () => exc(0.6, 0.7, -0.5),
  'g-escavadeira-fecha': () => exc(0.5, 1.9, 2.4, 1),
  'g-helicoptero': () => grp(G.buildHeli()),
  'g-carrinho': () => barrow(0),
  'g-carrinho-meio': () => barrow(0.45),
  'g-carrinho-cheio': () => barrow(1),
  'g-lavadora': () => grp(G.buildPlant()),
  'g-casa-tabua': () => G.buildHouse(0),
  'g-casa-oficina': () => G.buildHouse(1),
  'g-casa-caiada': () => G.buildHouse(2),
  'g-casa-barraco': () => G.buildHouse(3),
  'g-casa-barraca': () => G.buildStall(),
  'g-garagem': () => G.buildGarage(),
  'g-portal': () => G.buildPortal(),
  'g-galpao': () => G.buildStock().root,
  'g-diesel': () => G.buildFuel(),
  'g-poste': () => G.buildLampPost(),
  'g-exportacao': () => G.buildExportTruck(),
  'g-cavalo': () => buildSemi().root,
  'g-graneleira': () => buildGrain(10.5, true, 0).root,
  'g-carreta': () => semiWith(1, 0.25),
  'g-tritrem': () => semiWith(3, 0.22),
  'g-prancha': () => low(0, true),
  'g-prancha-rampa': () => low(1, false),
  'g-bau': () => box(0, 0),
  'g-bau-aberto': () => box(1, 1),
  'g-pipa': () => buildTankTruck().root,
  'g-cargas': cargas,
  'g-maos': maos,
  'g-pa': () => buildShovel(),
  'g-garimpeiro': () => grp(G.buildWorker() as never),
};
for (const f of ['shelf', 'shelfLux', 'gondola', 'table', 'checkout', 'selfcheck', 'testPerfume', 'testMakeup', 'testNails', 'crate', 'bakery', 'carts', 'fridge', 'freezer', 'butcher', 'tableRound', 'desk', 'rack', 'safe', 'sofa', 'pouf', 'plant', 'flowers', 'mirror', 'lamp', 'neon', 'balloons', 'art', 'bin']) M['p-' + f] = () => buildFurniture(kit, f as never).group;
M['r-carro'] = () => {
  const g = buildCarro(3, 0, 0, 0x3f86bd);
  return g;
};
M['r-carro-costas'] = () => {
  const g = new THREE.Group();
  const c = M['r-carro']();
  c.rotation.y += Math.PI;
  g.add(c);
  return g;
};
M['r-caminhao'] = () => buildVan(kit).g;
M['r-caminhao-costas'] = () => {
  const t = buildVan(kit);
  t.doors(0.8);
  t.g.rotation.y = Math.PI;
  const g = new THREE.Group();
  g.add(t.g);
  return g;
};
M['r-sacola'] = () => bagModel(kit);
// cada forma com um produto do catálogo certo (mercado = cores e rótulos do mercado)
const ALL: Product[] = [...PRODUCTS];
useCatalog('grocery');
ALL.push(...PRODUCTS);
useCatalog('beauty');
const Q = Number(new URLSearchParams(location.search).get('q') ?? 2) as 0 | 1 | 2;
for (const s of SHAPES) {
  const p = ALL.find((x) => x.shape === s) ?? ALL.find((x) => x.cat === 'perfume')!;
  M['x-' + s] = () => productMesh(kit, p, { shape: s, q: Q });
}
const sun = new THREE.DirectionalLight('#fff2dc', 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.02;
/** ângulos por modelo: [guinada, inclinação, aproximação, alvo x,y,z em −1..1 da caixa] */
type View = [number, number, number, number?, number?, number?];
const VIEWS: Record<string, View[]> = {
  '': [[0.7, 0.3, 1], [2.5, 0.35, 1], [-0.9, 0.18, 1], [0.35, 0.12, 0.5, 0, 0.1, 0.5]],
  'g-casa-oficina': [[0.7, 0.2, 0.75], [0.1, 0.1, 0.5, -0.1, -0.2, 0.2], [-0.8, 0.12, 0.6, -0.2, -0.2, 0.3]],
  'g-casa-barraca': [[0.7, 0.2, 0.8], [0.15, 0.2, 0.55, 0, 0, 0.3], [-0.9, 0.15, 0.6]],
  'g-casa': [[0.7, 0.25, 0.8], [0.25, 0.08, 0.5, 0, -0.1, 0.4], [1.35, 0.1, 0.5, 0.3, 0, -0.1]],
  'g-lavadora': [[0.75, 0.25, 0.7], [-0.9, 0.2, 0.6], [2.4, 0.3, 0.7], [-1.3, 0.12, 0.35, -0.1, 0, 0.1], [0.5, 0.35, 0.38, 0, 0.1, 0.6], [1.6, 0.1, 0.45, 0.2, 0, 0.2]],
  'g-portal': [[0.1, 0.05, 0.5, -0.5, 0, -0.5], [0.8, 0.25, 0.8], [-0.7, 0.2, 0.6]],
  'g-garagem': [[0.6, 0.18, 0.7], [0, 0.06, 0.42, 0, -0.1, 0], [-0.8, 0.25, 0.5, -0.3, -0.2, -0.3]],
  'g-galpao': [[0.6, 0.18, 0.75], [0, 0.1, 0.45, 0, -0.1, 0], [2.4, 0.2, 0.75]],
  'g-diesel': [[-0.9, 0.2, 0.85], [-1.6, 0.1, 0.6], [1.9, 0.25, 0.85]],
  'g-ganchos': [[0.35, 0.1, 0.3, 0, -0.5, 1], [2.8, 0.15, 0.3, 0, -0.5, -1]],
  'g-puxar': [[0.6, 0.35, 0.8], [2.6, 0.5, 0.8], [0.5, 0.3, 0.35, -0.6, 0, 0], [0.5, 0.3, 0.4, 0.7, 0, 0.3]],
  'g-escavadeira': [[0.75, 0.22, 0.8], [-0.95, 0.3, 0.8], [2.6, 0.3, 0.62, 0, 0, -0.5], [1.45, 0.06, 0.8], [0.95, 0.12, 0.3, 0.45, 0.1, -0.35], [0.5, 0.2, 0.3, 0, -0.5, 0.75], [2.2, 0.25, 0.3, 0, -0.5, 0.75], [-1.3, 0.25, 0.34, -0.4, -0.4, -0.5], [1.2, 0.02, 0.32, 0.5, -0.75, -0.4]],
  'g-caminhao': [[0.7, 0.2, 0.85], [-0.6, 0.12, 0.85], [2.5, 0.3, 0.85], [1.57, 0.04, 0.85], [0.75, 0.15, 0.36, 0.2, 0, 0.6], [0.1, 0.1, 0.4, 0, -0.1, 0.8], [-1.9, 0.35, 0.45, -0.4, -0.1, 0.05], [2.9, 0.15, 0.4, 0, -0.3, -0.8], [1.25, 0.12, 0.3, 0.4, 0.3, 0.45]],
  'g-picape': [[0.7, 0.2, 0.85], [-0.75, 0.1, 0.85], [2.5, 0.35, 0.85], [1.57, 0.03, 0.85], [0.6, 0.15, 0.45, 0.1, -0.1, 0.55], [0.05, 0.08, 0.6, 0, 0, 0.6], [3.0, 0.2, 0.6, 0, 0, -0.6], [1.2, 0.2, 0.36, 0.4, 0.3, 0.1]],
  'g-cavalo': [[0.65, 0.12, 0.8], [-0.75, 0.2, 0.8], [2.5, 0.3, 0.8], [1.57, 0.03, 0.8], [0.35, 0.05, 0.5, 0, 0, 0.7], [2.3, 0.35, 0.45, 0, -0.3, -0.6], [1.0, 0.1, 0.4, 0.3, 0.2, 0.6], [0, 0.25, -1], [-0.6, 0.35, -1]],
  'g-bau': [[2.55, 0.22, 0.75], [0.8, 0.12, 0.75], [3.14, 0.12, 0.42, 0, 0.1, -0.7], [-2.5, 0.3, 0.5, 0, 0, -0.6]],
  'g-pipa': [[2.5, 0.3, 0.75], [0.8, 0.1, 0.75], [3.3, 0.2, 0.42, 0, 0.0, -0.7], [1.57, 0.7, 0.5, 0, 0.2, -0.2]],
  'g-graneleira': [[2.45, 0.25, 0.6, 0, 0, -0.3], [0.8, 0.35, 0.5, 0, 0, 0.4], [1.57, 0.02, 0.4, 0, -0.1, -0.7], [0.7, -0.1, 0.4, 0, -0.2, 0.6]],
  'g-tritrem': [[-0.9, 0.3, 0.62], [2.3, 0.35, 0.62], [0.8, 0.12, 0.3, 0.4, 0, 0.5], [2.2, 0.3, 0.3, 0.2, 0, 0.1]],
  'g-prancha': [[2.45, 0.22, 0.62], [0.85, 0.15, 0.6], [1.0, 0.25, 0.34, 0, -0.5, 0.75], [2.9, 0.25, 0.4, 0, -0.5, -0.7]],
  'g-pa': [[0.9, 0.6, 0.8], [0.6, 0.5, 0.3, 0, 0, 0.45], [0.6, 0.5, 0.3, 0, 0, -0.45], [3.6, -0.5, 0.35, 0, 0, 0.4]],
  'g-maos': [[0.5, 0.5, 0.8], [3.5, 0.5, 0.8], [2.6, -0.5, 0.8], [0.0, 0.1, 0.8]],
  'g-carrinho': [[0.75, 0.42, 0.85], [2.7, 0.5, 0.85], [1.57, 0.04, 0.8], [0.6, 0.12, 0.4, 0, -0.5, 0.75], [Math.PI, 0.75, 0.75], [2.2, -0.12, 0.7]],
};
const viewsOf = (id: string): View[] => VIEWS[id] ?? VIEWS[Object.keys(VIEWS).find((k) => k && id.startsWith(k)) ?? ''];
/** olho do motorista (mundo do modelo) para a vista de dentro: guinada, inclinação */
const EYES: Record<string, number[]> = { 'g-cavalo': SEMI.eye };
let last: { id: string; lo: boolean; o: THREE.Object3D } | null = null;
const show = (id: string, yaw = 0.7, pitch = 0.32, w = 640, h = 400, v?: View, lo = false, lvl = -1): { tris: number; calls: number; size: number[] } => {
  const game = id.startsWith('g-');
  setLod(lo ? 1 : 0);
  if (last?.id !== id || last.lo !== lo) last = { id, lo, o: M[id]() };
  const o = last.o;
  const sc = new THREE.Scene();
  sc.background = new THREE.Color('#a9c6e2');
  // máquinas do Garimpo: a MESMA luz do jogo (sem tone mapping, sem ambiente na cena)
  r.toneMapping = game ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  if (!game) {
    sc.environment = env;
    sc.environmentIntensity = 0.6;
  }
  sun.intensity = game ? 2.6 : 3;
  sun.color.set(game ? 0xfff0d0 : '#fff2dc');
  o.traverse((c) => ((c.castShadow = true), game || (c.receiveShadow = true)));
  o.traverse((c) => {
    const L = c as THREE.LOD;
    if (!L.isLOD) return;
    L.autoUpdate = lvl < 0;
    if (lvl >= 0) L.levels.forEach((q, i) => (q.object.visible = i === Math.min(lvl, L.levels.length - 1)));
  });
  sc.add(o);
  o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o);
  const c = b.getCenter(new THREE.Vector3());
  const hs = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const s = b.getBoundingSphere(new THREE.Sphere()).radius;
  const fl = new THREE.Mesh(new THREE.CircleGeometry(s * 6, 48), new THREE.MeshStandardMaterial({ color: game ? '#86705a' : '#8d9298', roughness: 0.95 }));
  fl.rotation.x = -Math.PI / 2;
  fl.position.y = b.min.y;
  fl.receiveShadow = true;
  sc.add(fl, game ? new THREE.HemisphereLight(0xdfefff, 0x8a6a4a, 2) : new THREE.HemisphereLight('#dfeeff', '#8a7a66', 0.9), sun, sun.target);
  sun.position.copy(c).add(new THREE.Vector3(1.2, 2, 1.5).multiplyScalar(s));
  sun.target.position.copy(c);
  Object.assign(sun.shadow.camera, { left: -s * 1.5, right: s * 1.5, top: s * 1.5, bottom: -s * 1.5, near: 0.01, far: s * 8 });
  sun.shadow.camera.updateProjectionMatrix();
  const cam = new THREE.PerspectiveCamera(32, w / h, 0.02, s * 40);
  let d = (s / Math.sin((16 * Math.PI) / 180)) * 0.86;
  const eye = v && v[2] < 0 ? EYES[id] : null;
  if (v && !eye) {
    yaw = v[0];
    pitch = v[1];
    d *= v[2];
    c.add(new THREE.Vector3((v[3] ?? 0) * hs.x, (v[4] ?? 0) * hs.y, (v[5] ?? 0) * hs.z));
  }
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d);
  cam.lookAt(c);
  if (eye && v) {
    cam.fov = 58;
    cam.near = 0.05;
    cam.updateProjectionMatrix();
    cam.position.set(eye[0], eye[1], eye[2]);
    cam.lookAt(eye[0] + Math.sin(v[0]), eye[1] - v[1], eye[2] + Math.cos(v[0]));
  }
  r.setSize(w, h);
  r.render(sc, cam);
  // só o modelo: desenhos do passe principal sem o chão (o passe de sombra é medido à parte)
  r.shadowMap.enabled = false;
  fl.visible = false;
  r.render(sc, cam);
  const out = { tris: r.info.render.triangles, calls: r.info.render.calls, size: b.getSize(new THREE.Vector3()).toArray() };
  r.shadowMap.enabled = true;
  fl.visible = true;
  r.render(sc, cam);
  return out;
};
(window as never as { __m: unknown }).__m = { ids: Object.keys(M), show, views: viewsOf, parts: () => {
  const a: string[] = [];
  last!.o.traverse((c) => {
    const m = c as THREE.InstancedMesh;
    let v = true;
    for (let q: THREE.Object3D | null = c; q; q = q.parent) v &&= q.visible;
    if (m.isMesh && v) a.push(`${Math.round((m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3)}${m.isInstancedMesh ? '×' + m.count : ''}`);
  });
  return a.join(' ');
} };
