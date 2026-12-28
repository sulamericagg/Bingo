/* Vitrine de modelos (dev): cada modelo sozinho, de perto, com luz de estúdio.
 * window.__m.ids · window.__m.show(id, yaw, pitch) — usada por scripts/dev/modelos-shots.mjs */
import * as THREE from 'three';
import * as G from '../../src/games/garimpo/models';
import * as H from '../../src/games/garimpo/haul/models';
import { setGeoQuality } from '../../src/games/pink/geo';
import { Kit } from '../../src/games/pink/mats';
import { buildFurniture } from '../../src/games/pink/furniture';
import { Builder } from '../../src/games/pink/shapes';
import { buildCar, buildTruck as buildVan } from '../../src/games/pink/veiculos';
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
const M: Record<string, () => THREE.Object3D> = {
  'g-picape': () => grp(G.buildPickup()),
  'g-caminhao': () => grp(G.buildTruck()),
  'g-trator': () => grp(G.buildDozer()),
  'g-escavadeira': () => grp(G.buildExcavator() as never),
  'g-helicoptero': () => grp(G.buildHeli()),
  'g-carrinho': () => grp(G.buildBarrow()),
  'g-lavadora': () => grp(G.buildPlant()),
  'g-casa': () => G.buildHouse(0xd8a24a),
  'g-garagem': () => G.buildGarage(),
  'g-exportacao': () => G.buildExportTruck(),
  'g-carreta': () => H.buildTractor(),
  'g-garimpeiro': () => grp(G.buildWorker() as never),
};
for (const f of ['shelf', 'shelfLux', 'gondola', 'table', 'checkout', 'selfcheck', 'testPerfume', 'testMakeup', 'testNails', 'crate', 'bakery', 'carts', 'fridge', 'freezer', 'butcher', 'tableRound', 'desk', 'rack', 'safe', 'sofa', 'pouf', 'plant', 'flowers', 'mirror', 'lamp', 'neon', 'balloons', 'art', 'bin']) M['p-' + f] = () => buildFurniture(kit, f as never).group;
M['r-carro'] = () => {
  const b = new Builder();
  buildCar(kit, b, 0, 0, '#7ab8e8');
  return b.build();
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
const show = (id: string, yaw = 0.7, pitch = 0.32, w = 640, h = 400): { tris: number; calls: number; size: number[] } => {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color('#a9c6e2');
  sc.environment = env;
  sc.environmentIntensity = 0.6;
  const o = M[id]();
  o.traverse((c) => ((c.castShadow = true), (c.receiveShadow = true)));
  sc.add(o);
  o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o);
  const c = b.getCenter(new THREE.Vector3());
  const s = b.getBoundingSphere(new THREE.Sphere()).radius;
  const fl = new THREE.Mesh(new THREE.CircleGeometry(s * 6, 48), new THREE.MeshStandardMaterial({ color: '#8d9298', roughness: 0.95 }));
  fl.rotation.x = -Math.PI / 2;
  fl.position.y = b.min.y;
  fl.receiveShadow = true;
  sc.add(fl, new THREE.HemisphereLight('#dfeeff', '#8a7a66', 0.9), sun, sun.target);
  sun.position.copy(c).add(new THREE.Vector3(1.2, 2, 1.5).multiplyScalar(s));
  sun.target.position.copy(c);
  Object.assign(sun.shadow.camera, { left: -s * 1.5, right: s * 1.5, top: s * 1.5, bottom: -s * 1.5, near: 0.01, far: s * 8 });
  sun.shadow.camera.updateProjectionMatrix();
  const cam = new THREE.PerspectiveCamera(32, w / h, s * 0.02, s * 40);
  const d = (s / Math.sin((16 * Math.PI) / 180)) * 0.86;
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d);
  cam.lookAt(c);
  r.setSize(w, h);
  r.render(sc, cam);
  return { tris: r.info.render.triangles, calls: r.info.render.calls, size: b.getSize(new THREE.Vector3()).toArray() };
};
(window as never as { __m: unknown }).__m = { ids: Object.keys(M), show };
