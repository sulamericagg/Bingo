// Vitrine das máquinas de montar: /scripts/dev/montar.html?v=prontos|pecas|<id>&tier=0..3&lvl=0..2&yaw=&pitch=&d=
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { PARTS, READY, ready } from '../../src/3d/builder';
import { MachineView, partObject } from '../../src/3d/builder/mesh';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? +q.get(k)! : d);
const v = q.get('v') ?? 'prontos';
setLod(num('tier', 3) <= 1 ? 1 : 0);
const R = new THREE.WebGLRenderer({ antialias: true });
R.setSize(innerWidth, innerHeight);
if (v === 'editor') void import('../../src/ui/input').then((m) => (m as { initInput?: () => void }).initInput?.());
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('app')!.appendChild(R.domElement);
const S = new THREE.Scene();
S.background = new THREE.Color(0xa9cbdc);
S.add(new THREE.HemisphereLight(0xdcecff, 0x6a5a44, 1.5));
const sun = new THREE.DirectionalLight(0xfff0d6, 3);
sun.position.set(7, 12, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
S.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x7f8c62, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
S.add(floor);
const cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 200);
let info = '';
let target = new THREE.Vector3(0, 0.8, 0);
let dist = num('d', 9);
if (v === 'pecas') {
  const n = 9;
  PARTS.forEach((p, i) => {
    const o = partObject(i, p.col ?? 0, 1);
    o.position.set((i % n) * 2 - 8, 0.8, Math.floor(i / n) * 2.3 - 3.5);
    S.add(o);
  });
  dist = num('d', 17);
} else if (v === 'prontos') {
  READY.forEach((r, i) => {
    const m = new MachineView(ready(r.id)!);
    m.group.position.set((i % 4) * 5 - 7.5, -m.low, i < 4 ? -3.6 : 4.4);
    m.group.rotation.y = 0.5;
    m.level(num('lvl', 0) as 0);
    m.pose();
    S.add(m.group);
  });
  dist = num('d', 24);
} else if (v !== 'editor') {
  const m = new MachineView(ready(v)!);
  m.group.position.y = -m.low;
  m.level(num('lvl', 0) as 0);
  S.add(m.group);
  target = new THREE.Vector3(0, 0.9, (m.spec.min[2] + m.spec.max[2]) / 2);
  info = `${v}: ${m.design.parts.length} peças · ${m.calls()} chamadas`;
}
if (v === 'editor') {
  // tela de montar sozinha, com preço de mentira
  const { MachineEditor } = await import('../../src/3d/builder/editor');
  const saved: import('../../src/3d/builder').Design[] = [];
  document.getElementById('lab')!.remove();
  document.getElementById('app')!.style.cssText = 'position:fixed;inset:0';
  const ed = new MachineEditor(R, document.getElementById('app')!, {
    saved: () => saved,
    save: (d) => void saved.unshift(d),
    forget: (id) => void saved.splice(saved.findIndex((d) => d.id === id), 1),
    done: (d) => (console.log('pronto', d.parts.length), null),
    close: () => console.log('fechou'),
    allowed: (k) => PARTS[k].id !== 'motorzao',
  }, q.get('d0') ? ready(q.get('d0')!) : null);
  Object.assign(window, { __ed: ed, __parts: PARTS, __ready: ready });
  let last = performance.now();
  let n = 0;
  const loop = (now: number) => {
    ed.frame(Math.min(0.1, (now - last) / 1000));
    last = now;
    if (++n === 60) document.title = 'ready';
    Object.assign(window, { __info: { calls: R.info.render.calls, tris: R.info.render.triangles } });
    requestAnimationFrame(loop);
  };
  addEventListener('resize', () => R.setSize(innerWidth, innerHeight));
  requestAnimationFrame(loop);
  await new Promise(() => 0);
}
const yaw = num('yaw', 0.7);
const pitch = num('pitch', 0.35);
cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
cam.lookAt(target);
R.render(S, cam);
document.getElementById('lab')!.textContent = `${info} · ${R.info.render.triangles} tri · ${R.info.render.calls} dc`;
document.title = 'ready';
