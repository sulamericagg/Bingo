// Página de teste da câmera comum (camera-fotos.mjs): a cena de camera-cena.ts desenhada, com dedo de verdade e botões por cima.
import '../../src/ui/styles.css';
import * as THREE from 'three';
import { OrbitCam, OrbitTouch } from '../../src/3d/orbit';
import { height, parkedTruck, shapes, Truck, world } from './camera-cena';

const app = document.getElementById('app')!;
const cv = document.createElement('canvas');
cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
app.appendChild(cv);
app.insertAdjacentHTML('beforeend', '<button id="bt" style="position:absolute;right:20px;bottom:20px;width:70px;height:70px">OK</button><div id="painel" style="position:absolute;left:20px;top:20px;width:150px;height:60px;background:#0008;color:#fff">12 km/h</div>');
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight, false);
r.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9cfe8);
scene.fog = new THREE.Fog(0xa9cfe8, 60, 160);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.position.set(30, 50, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 160 });
scene.add(sun, new THREE.HemisphereLight(0xcfe6ff, 0x6a6a48, 1.6));
const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide });
const solid: THREE.Mesh[] = [];
const add = (g: THREE.BufferGeometry, c: number, x = 0, y = 0, z = 0, yaw = 0) => {
  const m = new THREE.Mesh(g, mat(c));
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  solid.push(m);
  return m;
};
// chão em pedaços de 20 m: o raio só testa o pedaço por onde passa
for (let cz = -90; cz <= 110; cz += 20)
  for (let cx = -90; cx <= 90; cx += 20) {
    const g = new THREE.PlaneGeometry(20, 20, 30, 30);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + cx;
      const z = p.getZ(i) + cz;
      p.setXYZ(i, x, height(x, z), z);
      const k = (Math.floor(x / 4) + Math.floor(z / 4)) % 2 ? 0.92 : 1;
      col.set([0.42 * k, 0.6 * k, 0.32 * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = add(g, 0xffffff);
    (m.material as THREE.MeshLambertMaterial).vertexColors = true;
    m.castShadow = false;
  }
for (const s of shapes) {
  if (s.t === 'box') add(new THREE.BoxGeometry(s.hx * 2, s.hy * 2, s.hz * 2), s.cor, s.x, s.y, s.z, s.yaw);
  else if (s.t === 'cyl') add(new THREE.CylinderGeometry(s.r, s.r, s.y1 - s.y0, 20), s.cor, s.x, (s.y0 + s.y1) / 2, s.z);
  else add(new THREE.SphereGeometry(s.r, 24, 16), s.cor, s.x, s.y, s.z);
}
const rig = (T: Truck, c: number) => T.parts.map((p, i) => add(new THREE.BoxGeometry(p.hx * 2, p.hy * 2, p.hz * 2), i ? 0xe8e4da : c, p.x, p.y, p.z, p.yaw));
rig(parkedTruck, 0x3f6fbf);
const w = world();
const T = new Truck(w);
T.pose(8, 8, 0.4, 0.2);
const mine = rig(T, 0xc0392b);
const me = add(new THREE.CapsuleGeometry(0.3, 0.9, 6, 16), 0xffd34a);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.3, 400);
const foot = { x: 0, y: 0, z: 0 };
const cams = { pe: new OrbitCam('pe', w), carreta: new OrbitCam('carreta', w) };
const st = { mode: 'carreta' as 'pe' | 'carreta', cam: cams.carreta, touch: null as unknown as OrbitTouch };
st.touch = new OrbitTouch(app, st.cam);
const place = (mode: 'pe' | 'carreta', x: number, z: number, yaw = 0, art = 0) => {
  st.mode = mode;
  st.cam = st.touch.cam = cams[mode];
  camera.near = mode === 'pe' ? 0.12 : 0.3;
  camera.updateProjectionMatrix();
  if (mode === 'pe') {
    w.rig(0);
    Object.assign(foot, { x, z, y: height(x, z) + 1.35 });
    me.position.set(x, height(x, z) + 0.75, z);
  } else {
    w.rig(2);
    T.pose(x, z, yaw, art);
    T.parts.forEach((p, i) => {
      mine[i].position.set(p.x, p.y, p.z);
      mine[i].rotation.y = p.yaw;
    });
  }
  st.cam.snap();
};
const frame = (dt: number) => {
  st.touch.update(dt);
  st.cam.update(dt, camera, st.mode === 'pe' ? foot : T.sub);
};
const draw = () => {
  me.visible = st.mode === 'pe' && st.cam.seen > 0.3;
  r.render(scene, camera);
};
/** vê o lado de dentro de alguma coisa? raios pelo centro e pela borda da tela, no desenho de verdade */
const ray = new THREE.Raycaster();
const v2 = new THREE.Vector2();
const dir = new THREE.Vector3();
const back = (): number => {
  let n = 0;
  for (const m of solid) m.updateMatrixWorld();
  const list = solid.filter((m) => m !== me);
  for (const [a, b] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ray.setFromCamera(v2.set(a, b), camera);
    const h = ray.intersectObjects(list, false)[0];
    if (!h?.face) continue;
    dir.copy(h.face.normal).transformDirection(h.object.matrixWorld);
    if (dir.dot(ray.ray.direction) > 0) n++;
  }
  return n;
};
let live = false;
let last = 0;
const loop = (t: number) => {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  if (!live) return;
  frame(dt);
  draw();
};
requestAnimationFrame(loop);
Object.assign(window, { __c: { r, st, place, frame, draw, back, camera, live: (on: boolean) => (live = on) } });
