/** vitrine do acampamento (?q=machado|bau|barraca|onibus|comida&lod=0|1) */
import * as THREE from 'three';
import * as camp from '../../src/3d/model/camp';
import { setLod } from '../../src/3d/model/level';
import { geom, part } from '../../src/3d/model/mb';
import { solidMat } from '../../src/3d/model/mats';
import { wheelMesh } from '../../src/3d/model/parts';
import { itemModel } from '../../src/games/noites/itemmodels';
import { vcMat } from '../../src/games/noites/models';
const Q = new URLSearchParams(location.search);
const q = Q.get('q') ?? 'bau';
setLod(+(Q.get('lod') ?? 0) as 0 | 1);
const R = new THREE.WebGLRenderer({ antialias: true });
R.setSize(innerWidth, innerHeight);
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(R.domElement);
const S = new THREE.Scene();
S.background = new THREE.Color('#a9cfe8');
S.add(new THREE.HemisphereLight('#dcecff', '#6a6048', 1.4));
const sun = new THREE.DirectionalLight('#fff0d4', 2.2);
sun.position.set(-3, 6, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
for (const [k, v] of Object.entries({ left: -9, right: 9, top: 9, bottom: -9 })) (sun.shadow.camera as never as Record<string, number>)[k] = v;
sun.shadow.normalBias = 0.02;
S.add(sun);
const G = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7d8a55' }));
S.add(G);
const C = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 200);
const add = (o: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0, rz = 0) => (o.position.set(x, y, z), (o.rotation.y = ry), (o.rotation.z = rz), S.add(o), o);
const mesh = (f: Parameters<typeof geom>[0]) => new THREE.Mesh(geom(f), solidMat());
if (q === 'machado') {
  [0xb23a26, 0x3a7ac0, 0xe0a81e].forEach((c, i) => add(mesh((b) => camp.axe(b, c)), -0.5 + i * 0.42, 0.12, 0, [0, -0.6, 0.7][i], [0, -0.35, 0.2][i]));
  C.position.set(0, 0.62, 1.25);
  C.lookAt(0, 0.45, 0);
} else if (q === 'bau') {
  add(mesh((b) => camp.chest(b, { wood: 0x8a5a32, iron: 0x4a4e54, open: 0 })), -1.5, 0, 0, 0.35);
  add(mesh((b) => camp.chest(b, { wood: 0x8a5a32, iron: 0x4a4e54, open: 1, full: true })), 0, 0, 0, -0.1);
  add(mesh((b) => camp.chest(b, { wood: 0x5d4a7a, iron: 0xc79a3a, open: 0.35, full: true })), 1.5, 0, 0, -0.4);
  C.position.set(0, 1.7, 3.6);
  C.lookAt(0, 0.4, 0);
} else if (q === 'comida') {
  const L = (Q.get('ids') ?? 'berry,apple,carrot,mush,meat,cooked,stew,juice').split(',');
  L.forEach((id, i) => {
    const g = itemModel(id);
    if (g) add(new THREE.Mesh(g, g.getAttribute('aM') ? solidMat() : vcMat()), ((i % 5) - 2) * 0.55, 0, Math.floor(i / 5) * 0.6 - 0.3);
  });
  C.position.set(0, 1.25, 2);
  C.lookAt(0, 0.05, 0);
} else {
  const ry = +(Q.get('ry') ?? 0.6);
  if (q === 'onibus') {
    const g = part((b) => camp.bus(b));
    for (const z of [camp.BUS.front, camp.BUS.back]) for (const s of [1, -1]) {
      const w = wheelMesh(camp.BUS.wheelR, camp.BUS.wheelW, 0xd8dade, 'truck');
      w.position.set(s * camp.BUS.track, camp.BUS.wheelR, z);
      w.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(w);
    }
    add(g, 0, 0, 0, ry);
  } else {
    add(part((b) => camp.tent(b, 0xc8553d, 0xf0d9a0)), -1.6, 0, 0, 0.35);
    add(part((b) => camp.tent(b, 0x3f7d8c, 0xf2c14e, { shut: true })), 1.8, 0, -0.6, -0.5);
    add(part((b) => camp.chair(b, 0x3f8f5a)), 0.2, 0, 1.6, 0.3);
  }
  const d = +(Q.get('d') ?? 7);
  C.position.set(0, d * 0.3, d);
  C.lookAt(0, +(Q.get('h') ?? 1), 0);
}
S.traverse((o) => (o.castShadow = o.receiveShadow = true));
R.render(S, C);
(window as never as { __ok: string }).__ok = `${R.info.render.calls} chamadas ${R.info.render.triangles} tri (com sombra)`;
