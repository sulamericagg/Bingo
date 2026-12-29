/* vitrine de testes da gente (só em desenvolvimento): dev-gente.html; window.G controla */
import * as THREE from 'three';
import { Actor, makePerson, TIOZAO, type Act, type ActO, type Look, type Person, type PersonO } from './index';

const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.append(R.domElement);
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 1.0;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8d9aa5);
const hemi = new THREE.HemisphereLight(0xdde9f5, 0x8a7660, 1.5);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.1);
sun.position.set(1.6, 3.4, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -0.6, near: 0.5, far: 9 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.012;
const rim = new THREE.DirectionalLight(0xbfd8ff, 1.3);
rim.position.set(-2.5, 2.4, -2.5);
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77828b, roughness: 0.95 }));
floor.receiveShadow = true;
scene.add(hemi, sun, rim, floor);
const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 50);
let who: Person | null = null;
let act: Actor | null = null;
const G = {
  THREE, scene, cam, R, TIOZAO, hemi, sun, rim,
  who: () => who,
  async load(l: Look = TIOZAO, o: PersonO = { size: 2048 }) {
    who?.dispose();
    const t = performance.now();
    who = await makePerson(l, o);
    scene.add(who.root);
    act = new Actor(who);
    act.look = new THREE.Vector3(0, 1.6, 6);
    G.play('parado');
    return { ms: Math.round(performance.now() - t), tris: who.tris, verts: [who.mesh.geometry.attributes.position.count, who.hair.geometry.attributes.position.count] };
  },
  actor: () => act,
  /** põe num movimento e adianta o tempo */
  play(a: Act, sec = 0.6, o: ActO = {}) {
    act!.play(a, o, true);
    for (let i = 0; i < sec * 60; i++) act!.update(1 / 60);
  },
  /** foto: alvo (altura em fração da pessoa), distância, giro e altura da câmera */
  shot(w: number, h: number, y: number, d: number, yaw: number, pitch = 0, fov = 24) {
    R.setSize(w, h);
    cam.fov = fov;
    cam.aspect = w / h;
    const t = new THREE.Vector3(0, y, 0.02);
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * d, y + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d + 0.02);
    cam.lookAt(t);
    cam.updateProjectionMatrix();
    who?.flush();
    R.info.reset();
    R.render(scene, cam);
    return { calls: R.info.render.calls, tris: R.info.render.triangles };
  },
};
(window as unknown as { G: typeof G }).G = G;
