/* página de prova do elenco da estrada (só em desenvolvimento): dev-elenco.html; window.G controla */
import * as THREE from 'three';
import { combinacoes, elencoCerto, veste } from './confere';
import { daEstrada, passageiros, TIPOS } from './elenco';
import { Actor, DRIVERS, makePerson, TIOZAO, type Look, type Person, type PersonO } from './index';

const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.append(R.domElement);
R.toneMapping = THREE.ACESFilmicToneMapping;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8d9aa5);
const hemi = new THREE.HemisphereLight(0xdde9f5, 0x8a7660, 1.5);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.1);
sun.position.set(2.2, 5, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 3.5, bottom: -2.5, near: 0.5, far: 16 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.008;
const rim = new THREE.DirectionalLight(0xbfd8ff, 1.1);
rim.position.set(-2.5, 2.4, -2.5);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77828b, roughness: 0.95 }));
floor.receiveShadow = true;
scene.add(hemi, sun, rim, floor);
const cam = new THREE.PerspectiveCamera(20, 1, 0.05, 200);
let gente: { p: Person; a: Actor }[] = [];
const G = {
  THREE, R, scene, cam, hemi, sun, rim, floor, TIOZAO, DRIVERS, TIPOS, daEstrada, passageiros, combinacoes, elencoCerto, veste,
  saida: null as HTMLCanvasElement | null,
  gente: () => gente,
  clear() { gente.forEach((g) => g.p.dispose()); gente = []; },
  /** pessoas lado a lado; `gap` em metros */
  async row(looks: Look[], gap = 1, o: PersonO = { size: 1024 }) {
    G.clear();
    const r = [];
    for (const [i, l] of looks.entries()) {
      const t = performance.now();
      const p = await makePerson(l, o);
      p.root.position.x = (i - (looks.length - 1) / 2) * gap;
      scene.add(p.root);
      const a = new Actor(p, i + 1);
      a.update(0.5);
      gente.push({ p, a });
      r.push({ ms: Math.round(performance.now() - t), tris: p.tris });
    }
    return r;
  },
  /** 'estudio' ou a luz do jogo ao ar livre (drive.ts: sol 2,4 e céu 2) */
  luz(q: 'estudio' | 'jogo' | 'jogo-lado') {
    const j = q !== 'estudio';
    sun.color.set(j ? 0xfff0d0 : 0xfff0dc); sun.intensity = j ? 2.4 : 3.1;
    hemi.color.set(j ? 0xdfefff : 0xdde9f5); hemi.groundColor.set(j ? 0x6a5a3a : 0x8a7660); hemi.intensity = j ? 2 : 1.5;
    rim.visible = !j;
    sun.position.set(q === 'jogo-lado' ? -5 : 2.2, q === 'jogo-lado' ? 4 : 5, q === 'jogo-lado' ? 1.5 : 5);
    (scene.background as THREE.Color).set(j ? 0x9db4c6 : 0x8d9aa5);
  },
  /** folha de rostos: uma linha por vista [giro, luz, distância, altura] */
  async rostos(looks: Look[], vistas: [number, 'estudio' | 'jogo' | 'jogo-lado', number?, number?][], w = 420, h = 500, cols = looks.length) {
    const c = document.createElement('canvas'), rows = Math.ceil(looks.length / cols);
    c.width = w * cols; c.height = h * vistas.length * rows;
    const x = c.getContext('2d')!, r: unknown[] = [];
    for (const [i, l] of looks.entries()) {
      G.clear();
      const t = performance.now(), p = await makePerson(l, { size: 2048 }), ms = Math.round(performance.now() - t), a = new Actor(p, i + 1);
      scene.add(p.root);
      gente.push({ p, a });
      const e = a.rig.point('eyeL').add(a.rig.point('eyeR')).multiplyScalar(0.5);
      vistas.forEach(([yaw, luz, d = 1.75, dy = -0.03], k) => {
        G.luz(luz);
        const q = new THREE.Vector3(Math.sin(yaw) * d, 0, Math.cos(yaw) * d).add(e);
        a.look = new THREE.Vector3(Math.sin(yaw * 0.8) * d + e.x, e.y, Math.cos(yaw * 0.8) * d + e.z);
        for (let n = 0; n < 60; n++) a.update(1 / 60);
        p.face.blinkL = Math.min(p.face.blinkL, 0.2); p.face.blinkR = Math.min(p.face.blinkR, 0.2); p.flush();
        G.shot(w, h, [q.x, q.y + dy, q.z], [e.x, e.y + dy, e.z - 0.05], 12.5);
        x.drawImage(R.domElement, (i % cols) * w, (Math.floor(i / cols) * vistas.length + k) * h);
      });
      r.push([ms, ...p.tris]);
    }
    G.saida = c;
    return r;
  },
  turn(y: number) { for (const g of gente) g.p.root.rotation.y = y; },
  shot(w: number, h: number, pos: number[], at: number[], fov = 20) {
    R.setSize(w, h);
    cam.fov = fov;
    cam.aspect = w / h;
    cam.position.set(pos[0], pos[1], pos[2]);
    cam.lookAt(at[0], at[1], at[2]);
    cam.updateProjectionMatrix();
    R.info.reset();
    R.render(scene, cam);
    return [R.info.render.calls, R.info.render.triangles];
  },
};
export type Prova = typeof G;
(window as unknown as { G: Prova }).G = G;
