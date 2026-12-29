/* vitrine de testes da gente (só em desenvolvimento): dev-gente.html; window.G controla */
import * as THREE from 'three';
import { DRIVERS } from './cast';
import { shoot } from './portrait';
import * as aros from '../vehicle/custom/steer';
import type { SteerModel } from '../vehicle/custom/steer';
import type { Grips } from './motion';
import { Maos } from '../../games/ouro/posto/maos';
import { forma as fPistola, pega, pistola } from '../../games/ouro/posto/pistola';
import { part } from '../model/mb';
import type { HandP } from './pose';
import { caixa, presa, type Sdf } from './dedos';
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
/** pontos da superfície de uma peça, no espaço dela: a conferência não usa a mesma conta que a mão usou */
function nuvem(o: THREE.Object3D): Float32Array {
  o.updateWorldMatrix(true, true);
  const inv = o.matrixWorld.clone().invert(), M = new THREE.Matrix4(), out: number[] = [];
  const [a, b, c, q] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  let top = 0;
  o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (g) top = Math.max(top, g.attributes.position.count); });
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry;
    if (!g || ((m.parent as THREE.LOD | null)?.isLOD && g.attributes.position.count < top * 0.5)) return;
    const p = g.attributes.position, ix = g.index;
    M.multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0; i + 2 < (ix ? ix.count : p.count); i += 3) {
      const at = (k: number, v: THREE.Vector3) => v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(M);
      at(0, a); at(1, b); at(2, c);
      const s = Math.min(20, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), a.distanceTo(c)) / 0.004)));
      for (let u = 0; u <= s; u++) for (let w = 0; w <= s - u; w++) { q.copy(a).multiplyScalar((s - u - w) / s).addScaledVector(b, u / s).addScaledVector(c, w / s); out.push(q.x, q.y, q.z); }
    }
  });
  return new Float32Array(out);
}
const daNuvem = (N: Float32Array, m: THREE.Matrix4): Sdf => {
  const e = m.elements;
  return (x, y, z) => {
    const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
    let d = 1;
    for (let i = 0; i < N.length; i += 3) d = Math.min(d, (N[i] - X) ** 2 + (N[i + 1] - Y) ** 2 + (N[i + 2] - Z) ** 2);
    return Math.sqrt(d);
  };
};
const mm = (v: number): number => Math.round(v * 1e4) / 10;
let maos: Maos | null = null;
let gun: THREE.Object3D | null = null;
const G = {
  /** volante de -540 a +540: pior falange dentro (forma e malha), pior dedo solto com a mão fechada, custo por quadro */
  provaVolante() {
    const N = nuvem(wheel!.userData.spin), d = cab!.rig.dedos!, spin = wheel!.userData.spin as THREE.Object3D;
    let dentro = 9, malha = 9, longe = -9, entre = 9, ms = 0, n = 0, pico = 0, tarde = 0, onde: unknown = 0, ondeM: unknown = 0, ondeL: unknown = 0;
    for (const to of [540, -540, 0]) while (Math.abs((to * Math.PI) / 180 - ang) > 1e-3) {
      ang += Math.max(-0.045, Math.min(0.045, (to * Math.PI) / 180 - ang));
      const t0 = performance.now();
      cab!.update(1 / 60, ang);
      const t = performance.now() - t0;
      if (n > 30) (ms += t), (pico = Math.max(pico, t));
      n++;
      spin.rotation.z = -ang;
      (['L', 'R'] as const).forEach((s, i) => {
        const c = d.confere(s, cab!.forma!), g = Math.round((ang * 180) / Math.PI);
        const pior = Math.min(...c.dedo);
        if (pior < dentro) (dentro = pior), (onde = [s, g, c.falange.map((q) => q.map(mm)), +cab!.steer.hold[i].toFixed(2)]);
        entre = Math.min(entre, c.entre);
        if (cab!.steer.hold[i] > 0.99) {
          const l = Math.max(...c.dedo);
          if (l > 0.005) tarde++;
          if (l > longe) (longe = l), (ondeL = [s, g, c.dedo.map(mm)]);
        }
        if (n % 24 === i * 12) {
          spin.updateWorldMatrix(true, false);
          const m = cab!.p.root.matrixWorld.clone().premultiply(spin.matrixWorld.clone().invert());
          const e = d.confere(s, daNuvem(N, m)), w = Math.min(...e.dedo);
          if (w < malha) (malha = w), (ondeM = [s, g, e.falange.map((q) => q.map(mm))]);
        }
      });
    }
    return { dentro: mm(dentro), onde, malha: mm(malha), ondeM, longe: mm(longe), ondeL, soltos: `${tarde}/${n * 2}`, entre: mm(entre), ms: +(ms / (n - 31)).toFixed(3), pico: +pico.toFixed(2), quadros: n };
  },
  /** foto de perto do volante no ângulo pedido; `lado` 0 = as duas mãos */
  fotoVolante(deg: number, w: number, h: number, lado = "", fov = 40): number[] {
    G.turn(deg, 3.2);
    R.setSize(w, h);
    cam.fov = fov;
    cam.aspect = w / h;
    cam.position.set(SEMI.eye[0], SEMI.eye[1] + 0.02, SEMI.eye[2] + 0.12);
    if (lado) cam.lookAt(cab!.rig.point('hand' + lado).add(cab!.p.root.position)); else cam.lookAt(SEMI.at[0], SEMI.at[1] + 0.0, SEMI.at[2]);
    cam.updateProjectionMatrix();
    R.render(scene, cam);
    return cab!.steer.h.map((v) => Math.round((v * 180) / Math.PI));
  },
  /** pistola, copo e sanduíche nas mãos em primeira pessoa */
  async pegas(l: Look, k: 'pistola' | 'copo' | 'sanduiche', vira = 0) {
    maos?.dispose();
    maos?.root.removeFromParent();
    gun?.removeFromParent();
    who?.dispose();
    props.clear();
    maos = await Maos.make(l);
    scene.add(maos.root);
    cam.position.set(0, 1.6, 0);
    cam.rotation.set(-0.1, Math.PI, 0, 'YXZ');
    const M = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
    const g = new THREE.Vector3(), b = new THREE.Matrix4();
    let L: HandP | null = null, Rr: HandP | null = null, f: Sdf;
    if (k === 'pistola') {
      g.set(-0.15, -0.222, 0.33);
      b.makeRotationFromEuler(new THREE.Euler(-0.05 - 0.25 * Math.abs(vira), 0.12 + vira, 0));
      gun = part(pistola, 30, 0.003);
      ({ L, R: Rr } = pega(g, b));
      f = presa(b.clone().setPosition(g).invert(), fPistola);
    } else if (k === 'copo') {
      g.set(-0.12, -0.2, 0.36);
      gun = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.1, 40), M(0xe8e2d2));
      f = (x, y, z) => { const e = Math.hypot(x - g.x, z - g.z) - (0.033 + (y - g.y) * 0.06), u = Math.abs(y - g.y) - 0.05; return Math.min(Math.max(e, u), 0) + Math.hypot(Math.max(e, 0), Math.max(u, 0)); };
      Rr = { at: g.toArray(), dir: [0.35, 0, 0.94], palm: [0.94, 0, -0.35], elbow: [-0.6, -0.7, -0.4], curl: [0, 0, 0, 0, 0], fan: 0, hold: 1, bar: { c: g.toArray(), t: [0, 1, 0], rim: 0.033 }, forma: f };
    } else {
      g.set(0, -0.2, 0.36);
      gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.042, 0.1), M(0xc98f4a));
      f = (x, y, z) => caixa(x - g.x, y - g.y, z - g.z, 0.06, 0.021, 0.05, 0.006);
      const h = (s: number): HandP => { const c: [number, number, number] = [s * 0.05, g.y, g.z]; return { at: c, dir: [-s * 0.75, 0.05, 0.62], palm: [-s * 0.35, 0.85, -0.35], elbow: [s * 0.7, -0.8, -0.2], curl: [0, 0, 0, 0, 0], fan: 0, hold: 1, bar: { c, t: [s * 0.25, 0, 1], rim: 0.021 }, forma: f }; };
      L = h(1); Rr = h(-1);
    }
    maos.segue(cam, 0.9, k === 'pistola' ? 0.2 : 0.1);
    gun.position.copy(maos.root.localToWorld(g.clone()));
    gun.quaternion.setFromRotationMatrix(b).premultiply(maos.root.quaternion);
    gun.traverse((q) => { q.castShadow = q.receiveShadow = true; });
    scene.add(gun);
    let ms = 0;
    for (let i = 0; i < 40; i++) { const t = performance.now(); maos.poe(L, Rr); if (i > 9) ms += performance.now() - t; }
    const o = maos.rig, base = (o as unknown as { p: Person }).p.root.position;
    const F: Sdf = (x, y, z) => f(x + base.x, y + base.y, z + base.z);
    const r: Record<string, unknown> = { ms: +(ms / 30).toFixed(3) };
    for (const [s, h] of [['L', L], ['R', Rr]] as const) if (h) { const c = o.dedos!.confere(s, F); r[s] = { dentro: mm(Math.min(...c.dedo)), folga: c.dedo.map(mm), fal: c.falange.map((q) => q.map(mm)), entre: mm(c.entre), pulso: mm(new THREE.Vector3(...o.last[s].at).distanceTo(o.point('hand' + s))) }; }
    return r;
  },
  /** a câmera olha o objeto de um lado: giro em volta e distância */
  fotoPega(w: number, h: number, giro: number, sobe: number, dist: number, fov = 30, y = 0) {
    R.setSize(w, h);
    const c = gun!.position.clone();
    c.y += y;
    cam.fov = fov;
    cam.aspect = w / h;
    cam.position.set(c.x + Math.sin(giro) * Math.cos(sobe) * dist, c.y + Math.sin(sobe) * dist, c.z - Math.cos(giro) * Math.cos(sobe) * dist);
    cam.lookAt(c);
    cam.updateProjectionMatrix();
    R.render(scene, cam);
  },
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
    cab.fit({ ...SEMI, spin: wheel.userData.spin, grip: g && ((a) => g(m, a, SEMI.r)) });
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
