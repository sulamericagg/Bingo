/** vitrine do corte de árvore: golpes acumulando, toco, árvore caída e tora de cada espécie (?q=0..3 espécie, ?cam=perto|queda|toras) */
import * as THREE from 'three';
import { bendMat, ChopTree, fallAngle, groundPlane, natureMat, natureTree, setNatureTier, terrainMaterial, trunkLog, windTime } from '../../src/3d/nature';
import { treeSpec } from '../../src/games/noites/models';
const Q = new URLSearchParams(location.search);
const k = +(Q.get('q') ?? 0);
const cam = Q.get('cam') ?? 'perto';
setNatureTier(3);
const R = new THREE.WebGLRenderer({ antialias: true });
R.shadowMap.enabled = true;
R.setSize(innerWidth, innerHeight);
document.body.append(R.domElement);
const S = new THREE.Scene();
S.background = new THREE.Color('#a8d4f0');
S.add(new THREE.HemisphereLight('#d8f0ff', '#4a6a3a', 1.05));
const sun = new THREE.DirectionalLight('#fff2d8', 1.3);
sun.position.set(-4, 8, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.03;
S.add(sun);
const hgt = (x: number, z: number) => Math.sin(x * 0.4) * 0.12 + Math.sin(z * 0.5) * 0.1;
const g = new THREE.PlaneGeometry(40, 40, 80, 80).rotateX(-Math.PI / 2);
const pa = g.getAttribute('position');
for (let i = 0; i < pa.count; i++) pa.setY(i, hgt(pa.getX(i), pa.getZ(i)));
g.computeVertexNormals();
g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pa.count * 3).map((_, i) => [0.3, 0.45, 0.2][i % 3]), 3));
S.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })));
void terrainMaterial;
const wind = { amp: 0.004, y0: 1, rustle: 0.03, wrap: 0.45 };
const mat = natureMat(wind);
const geo = natureTree({ ...treeSpec(k), seed: treeSpec(k).seed! * 17 + 1, detail: 0 });
// vitrine: tira a folhagem que tapa o tronco
if (cam === 'perto') {
  const ix = geo.index!;
  const w = geo.getAttribute('aWind');
  const keep: number[] = [];
  for (let i = 0; i < ix.count; i += 3) if (w.getW(ix.getX(i)) > 0.5) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  geo.setIndex(keep);
}
const t0 = performance.now();
const show = (x: number, bites: [number, number, number][]) => {
  const c = new ChopTree(geo);
  for (const [a, y, d] of bites) c.bite({ a, y, d });
  for (const q of [c.geo, c.crown]) {
    const m = new THREE.Mesh(q, mat);
    m.position.set(x, hgt(x, 0) - 0.1, 0);
    S.add(m);
  }
  return c;
};
if (cam === 'perto') {
  show(-1.6, [[0, 0.8, 0.12]]);
  show(-0.4, [[0.1, 0.8, 0.35]]);
  show(0.8, [[0, 0.8, 0.7], [0.5, 1.25, 0.15]]);
  const c = show(40, [[0, 0.8, 0.95]]);
  const p = c.split()!;
  const st = new THREE.Mesh(p.stump, mat);
  st.position.set(2, hgt(2, 0) - 0.1, 0);
  S.add(st);
}
let tris = 0;
if (cam === 'queda') {
  const c = new ChopTree(geo);
  c.bite({ a: Math.PI / 2 - 0.3, y: 0.7, d: 0.95 });
  const p = c.split()!;
  const st = new THREE.Mesh(p.stump, mat);
  const y = hgt(-2, 0) - 0.1;
  st.position.set(-2, y, 0);
  S.add(st);
  const b = bendMat(wind);
  b.axis.value.set(p.pivot.x, p.pivot.z, p.r);
  const m = new THREE.Group();
  for (const q of [c.geo, c.crown]) m.add(new THREE.Mesh(q, b.mat));
  for (const q of m.children) q.position.copy(p.pivot).negate();
  m.position.copy(p.pivot).add(st.position);
  const dx = Math.sin(Math.PI / 2 - 0.3);
  const dz = Math.cos(Math.PI / 2 - 0.3);
  const L = 4;
  const A = fallAngle(hgt, m.position.x, m.position.y, m.position.z, dx, dz, L, p.r);
  groundPlane(b.ground.value, hgt, m.position.x, m.position.z, dx, dz, L);
  m.quaternion.setFromAxisAngle(new THREE.Vector3(dz, 0, -dx), A);
  S.add(m);
  tris = c.geo.getAttribute('position').count / 3;
}
if (cam === 'toras')
  for (let q = 0; q < 4; q++) {
    const gq = natureTree({ ...treeSpec(q), seed: treeSpec(q).seed! * 17 + 1, detail: 0 });
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(trunkLog(gq, 0.75, 1.35, 0.13), mat);
      m.position.set(-1.8 + q * 1.2, 0.12, i * 0.5);
      m.rotation.y = 0.5 + i * 0.7;
      S.add(m);
    }
  }
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 100);
if (cam === 'perto') C.position.set(0.2, 1.3, 1.9), C.lookAt(0.2, 0.75, 0);
else if (cam === 'queda') C.position.set(0.3, 2.1, 5.2), C.lookAt(0.2, 0.5, 0);
else C.position.set(0, 1.4, 2.6), C.lookAt(0, 0.1, 0.2);
windTime.value = 1;
S.traverse((o) => (o.castShadow = o.receiveShadow = true));
R.render(S, C);
(window as never as { __ok: string }).__ok = JSON.stringify({ ms: Math.round(performance.now() - t0), tris, all: R.info.render.triangles });
