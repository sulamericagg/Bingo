// Bancada do capim: ?tier=0..3&lot=casa  (window.__c mexe na câmera e corta)
import * as THREE from 'three';
import { createEnvironment, type Tier } from '../../src/3d/gfx';
import { makeLot } from '../../src/games/quintal/sim/lots';
import { dirByte, type Cmd } from '../../src/games/quintal/sim/field';
import { Turf } from '../../src/games/quintal/view/turf';
import { Grass } from '../../src/games/quintal/view/grass';
import { Ground } from '../../src/games/quintal/view/ground';
const q = new URLSearchParams(location.search);
const tier = Number(q.get('tier') ?? 2) as Tier;
const c = document.createElement('canvas');
document.body.append(c);
const r = new THREE.WebGLRenderer({ canvas: c, antialias: tier > 0, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight, false);
r.outputColorSpace = THREE.SRGBColorSpace;
r.toneMapping = THREE.ACESFilmicToneMapping;
r.shadowMap.enabled = true;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 400);
const lot = makeLot(q.get('lot') ?? 'casa');
const env = createEnvironment(r, scene, cam, { quality: tier, hour: Number(q.get('h') ?? lot.sky.hour), weather: lot.sky.weather, followCamera: false, weatherParticles: false });
env.sun.castShadow = true;
env.sun.shadow.mapSize.set(2048, 2048);
Object.assign(env.sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
const turf = new Turf(r, lot);
const grass = new Grass(lot, turf, tier, true);
const gr = new Ground(lot, turf, tier);
scene.add(grass.group, gr.group);
const box = new THREE.Mesh(new THREE.BoxGeometry(12, 4, 8), new THREE.MeshStandardMaterial({ color: '#d8c8a8' }));
box.position.set(-2, 2, -3);
box.castShadow = box.receiveShadow = true;
scene.add(box);
grass.occluders = [{ x0: -8, z0: -7, x1: 4, z1: 1, h: 4 }];
(window as any).__c = {
  lot, env, grass, turf, gr, cam, dirByte,
  cut: (l: Cmd[]) => l.forEach((x) => lot.f.cut(x)),
  look: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { cam.position.set(x, y + lot.gy(x, z), z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(); },
  draw: (n = 2, dt = 0.05) => { for (let i = 0; i < n; i++) { env.update(dt); turf.update(dt, env); grass.update(cam); gr.update(cam); env.render(); } return { ...grass.stats, ...env.stats(), pile: gr.pileTris }; },
};
document.title = 'ok';
