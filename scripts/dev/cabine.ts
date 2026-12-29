/* Cabine do Ouro Truck sozinha, vista do motorista (dev): volante em qualquer giro, dia ou noite, sem abrir o jogo.
 * window.__cab(giro −1..1, noite, quadros) e window.__bend() = maior dobra de pulso (graus). Fotos: scripts/dev/cabine-shots.mjs */
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { LOOK_GOLD } from '../../src/3d/vehicle/custom/look';
import { drawNav } from '../../src/games/ouro/nav';
import { Phone } from '../../src/games/ouro/phone';
import { G } from '../../src/games/ouro/glyphs';

setLod(0);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.toneMapping = THREE.ACESFilmicToneMapping;
r.setPixelRatio(devicePixelRatio);
r.setSize(innerWidth, innerHeight);
document.body.appendChild(r.domElement);
const sc = new THREE.Scene();
const hemi = new THREE.HemisphereLight(0xdcecff, 0x8a7a66, 1.7);
const sun = new THREE.DirectionalLight(0xfff0d8, 3);
sun.position.set(30, 50, -20);
sc.add(hemi, sun);
const gr = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x5d6163 }));
gr.rotation.x = -Math.PI / 2;
sc.add(gr);
const t = buildHauler(LOOK_GOLD);
sc.add(t.root);
t.sw.draw({ radio: G.music, hazard: G.hazard, air: G.air, lamp: G.lamp, key: G.key, window: G.window, hand: G.hand, ret: G.retarder } as never);
const phone = new Phone([0.905, 2.475, 5.2], 0.36);
t.sw.root.add(phone.root);
const cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.03, 500);
t.cockpit.show(true);
const pts: [number, number, number][] = Array.from({ length: 16 }, (_, i) => [-((i * 26 - 60) ** 2) * 0.0009 * (i > 3 ? 1 : 0), 0, i * 26 - 60]);
const cab = (st: number, night: boolean, n = 1, from = st) => {
  sc.background = new THREE.Color(night ? 0x0a1020 : 0x9cc4e8);
  hemi.intensity = night ? 0.25 : 1.7;
  sun.intensity = night ? 0.1 : 3;
  for (let i = 0; i < n; i++) {
    const s = from + (st - from) * Math.min(1, (i + 1) / Math.max(1, n * 0.6));
    t.cockpit.tick(1 / 60, { steer: s, exact: true, gauges: { kmh: 62, max: 120, rpm: 0.5, gear: '7', fuel: 0.7, temp: 0.5, load: 1 } });
  }
  t.doors.tick();
  t.cluster.update(0.2, { kmh: 62, rpm: 0.5, gear: '7', fuel: 0.7, temp: 0.5, tell: [false, false, night, false, false, false, false, false], km: 12, goal: 'Campo Belo' }, night ? 1 : 0);
  t.nav.draw(9, (x, w, h) => drawNav(x, w, h, night, pts, '7.0 km', { side: 1, m: 400 }, 60));
  phone.draw(9, pts, { kind: 'radar', m: 480, limit: 60 });
  t.cockpit.camera(cam);
  cam.fov = t.cockpit.o.fov ?? 62;
  cam.updateProjectionMatrix();
  r.render(sc, cam);
};
Object.assign(window, { __t: t, THREE, __cab: cab, __bend: () => (t.cockpit.bend * 180) / Math.PI });
