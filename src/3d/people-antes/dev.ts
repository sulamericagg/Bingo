/* vitrine de testes da gente (só em desenvolvimento): dev-gente.html; window.G controla */
import * as THREE from 'three';
import { DRIVERS } from './cast';
import { shoot } from './portrait';
import * as aros from '../vehicle/custom/steer';
import type { SteerModel } from '../vehicle/custom/steer';
import type { Grips } from './motion';
import { Actor, CabArms, makePerson, TIOZAO, type Act, type ActO, type Look, type Person, type PersonO } from './index';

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
sun.shadow.normalBias = 0.005;
const rim = new THREE.DirectionalLight(0xbfd8ff, 1.3);
rim.position.set(-2.5, 2.4, -2.5);
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77828b, roughness: 0.95 }));
floor.receiveShadow = true;
scene.add(hemi, sun, rim, floor);
const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 50);
let who: Person | null = null;
let act: Actor | null = null;
const SEMI = { at: [0.56, 2.27, 5.08] as [number, number, number], r: 0.225, tilt: 0.62, eye: [0.56, 2.68, 4.29] as [number, number, number] };
let cab: CabArms | null = null;
let wheel: THREE.Group | null = null;
let ang = 0;
const props = new THREE.Group();
scene.add(props);
const G = {
  THREE, scene, cam, R, TIOZAO, DRIVERS, shoot, hemi, sun, rim,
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
  /** cabine de mentira: olho, volante e braços do caminhão de verdade */
  async cabin(l: Look = TIOZAO, m = 'classico', o: PersonO = {}) {
    who?.dispose();
    props.clear();
    const t = performance.now();
    cab = await CabArms.make(l, o);
    const ms = Math.round(performance.now() - t);
    who = cab.p;
    wheel = aros.steerWheel(m as SteerModel, SEMI.r, SEMI.tilt, new THREE.MeshStandardMaterial({ color: 0x2e2f33, roughness: 0.72 }));
    wheel.position.set(...SEMI.at);
    wheel.traverse((q) => { q.castShadow = q.receiveShadow = true; });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0x2b2c2e, roughness: 0.9 }));
    dash.position.set(0.3, 2.05, 5.55);
    dash.receiveShadow = true;
    props.add(wheel, dash, cab.root);
    const g = (aros as unknown as { gripAt?: (m: string, a: number, r: number) => ReturnType<Grips> }).gripAt;
    cab.fit({ ...SEMI, grip: g && ((a) => g(m, a, SEMI.r)) });
    sun.position.set(-1.2, 5.4, 7.6);
    sun.target.position.set(0.5, 2.2, 5);
    scene.add(sun.target);
    return { ms, tris: who.tris, verts: who.mesh.geometry.attributes.position.count };
  },
  /** gira o volante até o ângulo (graus) e devolve a dobra de cada pulso */
  turn(deg: number, vel = 1.6) {
    const to = (deg * Math.PI) / 180;
    let still = 0;
    for (let i = 0; i < 900; i++) {
      ang += Math.max(-vel / 60, Math.min(vel / 60, to - ang));
      cab!.update(1 / 60, ang);
      if (Math.abs(to - ang) < 1e-4 && ++still > 45) break;
    }
    (wheel!.userData.spin as THREE.Object3D).rotation.z = -ang;
    return cab!.bend.map((v) => Math.round((v * 180) / Math.PI));
  },
  /** varre o volante e devolve a maior dobra de cada pulso com a mão pegando o aro, e quanto custa um quadro */
  sweep(max = 200) {
    const top = [[0, 0], [0, 0]];
    let n = 0, ms = 0, peak = 0;
    for (const to of [max, -max, 0]) while (Math.abs((to * Math.PI) / 180 - ang) > 1e-3) {
      const d = (to * Math.PI) / 180 - ang;
      ang += Math.max(-0.03, Math.min(0.03, d));
      const t = performance.now();
      cab!.update(1 / 60, ang);
      const e = performance.now() - t;
      ms += e; peak = Math.max(peak, e); n++;
      cab!.bend.forEach((b, i) => { if (cab!.steer.hold[i] > 0.5 && b > top[i][0]) top[i] = [b, cab!.steer.h[i]]; });
    }
    const g = (v: number) => Math.round((v * 180) / Math.PI);
    return { top: top.map((v) => v.map(g)), ms: +(ms / n).toFixed(3), peak: +peak.toFixed(2) };
  },
  /** vista do motorista; `side` L ou R amplia aquele pulso */
  cabShot(w: number, h: number, side = '', fov = 62, down = 0) {
    R.setSize(w, h);
    cam.fov = side ? 15 : fov;
    cam.aspect = w / h;
    cam.position.set(...SEMI.eye);
    if (side) cam.lookAt(cab!.rig.point('hand' + side).add(cab!.p.root.position));
    else cam.rotation.set(-0.175 - down, Math.PI - 0.02, 0, 'YXZ');
    cam.updateProjectionMatrix();
    R.info.reset();
    R.render(scene, cam);
    return { calls: R.info.render.calls, bend: cab!.bend.map((v) => Math.round((v * 180) / Math.PI)), h: cab!.steer.h.map((v) => Math.round((v * 180) / Math.PI)) };
  },
  /** cadeira, volante ou mesa de mentira para conferir as mãos */
  prop(k: 'volante' | 'mesa' | 'cadeira' | '', o: ActO = {}) {
    props.clear();
    const M = (c: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number): void => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; props.add(m); };
    const seat = o.seat ?? (k === 'volante' ? 0.5 : 0.46);
    if (k) { box(0.5, 0.1, 0.48, 0, seat - 0.05, 0.02, 0x3a3f45); box(0.46, 0.62, 0.09, 0, seat + 0.36, -0.29, 0x3a3f45); }
    if (k === 'mesa') box(1.3, 0.03, 0.6, 0, (o.desk ?? 0.745) - 0.015, 0.68, 0x7a5a3c);
    if (k === 'volante' && o.wheel) {
      const w = o.wheel;
      const g = new THREE.Group();
      const T = new THREE.Mesh(new THREE.TorusGeometry(w.r, 0.0145, 14, 64), M(0x202326));
      const n = new THREE.Vector3(0, Math.sin(w.tilt), -Math.cos(w.tilt));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.03, 24).rotateX(Math.PI / 2), M(0x2a2e32));
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(w.r * 2, 0.035, 0.012), M(0x2a2e32));
      T.castShadow = true;
      g.add(T, hub, spoke);
      g.position.set(...w.at);
      g.lookAt(g.position.clone().add(n));
      g.rotateZ(w.turn);
      props.add(g);
    }
  },
  /** foto: alvo (altura em fração da pessoa), distância, giro e altura da câmera */
  shot(w: number, h: number, y: number | string, d: number, yaw: number, pitch = 0, fov = 24) {
    R.setSize(w, h);
    cam.fov = fov;
    cam.aspect = w / h;
    const t = typeof y === 'string' ? act!.rig.point(y) : new THREE.Vector3(0, y, 0.02); // altura no meio do corpo ou nome de um osso
    cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d).add(t);
    cam.lookAt(t);
    cam.updateProjectionMatrix();
    who?.flush();
    R.info.reset();
    R.render(scene, cam);
    return { calls: R.info.render.calls, tris: R.info.render.triangles };
  },
};
(window as unknown as { G: typeof G }).G = G;
