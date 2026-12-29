/* Estúdio da arte do aplicativo: o caminhão dourado do jogo, renderizado de verdade. Quem fotografa é arte.mjs. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { setLod } from '../../src/3d/model/level';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { LOOK_GOLD } from '../../src/3d/vehicle/custom/look';
import { Drive } from '../../src/games/ouro/drive';
import type { Job } from '../../src/games/ouro/freight';
import { estudio as studio, logo3d } from '../../src/ouro-app/logo/logo3d';

type V3 = [number, number, number];
interface Pose { de: V3; para: V3; fov: number }
const novo = (W: number, H: number): THREE.WebGLRenderer => {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(W, H);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.replaceChildren(r.domElement);
  return r;
};

/** caminhão recortado (fundo transparente), luz quente de fim de tarde e contraluz */
function estudio(W: number, H: number, p: Pose): void {
  setLod(0);
  const r = novo(W, H);
  r.setClearColor(0, 0);
  r.toneMappingExposure = 1.5;
  const sc = new THREE.Scene();
  sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture;
  sc.environmentIntensity = 1.05;
  const luz = (c: number, i: number, x: number, y: number, z: number): THREE.DirectionalLight => {
    const l = new THREE.DirectionalLight(c, i);
    l.position.set(x, y, z);
    sc.add(l);
    return l;
  };
  const sol = luz(0xffe3b0, 3.6, 7, 8, 14);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
  sol.shadow.bias = -0.0005;
  sol.shadow.normalBias = 0.014;
  luz(0xffb84a, 3.2, -9, 7, -4);
  const t = buildHauler(LOOK_GOLD);
  t.root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = o.receiveShadow = true) : 0));
  sc.add(t.root);
  const c = new THREE.PerspectiveCamera(p.fov, W / H, 0.1, 100);
  c.position.fromArray(p.de);
  c.lookAt(...p.para);
  // faróis acesos: miolo branco e um halo curto (o recorte precisa ficar dentro do caminhão)
  const g = document.createElement('canvas');
  g.width = g.height = 256;
  const x = g.getContext('2d')!;
  const q = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  q.addColorStop(0, 'rgba(255,255,255,1)');
  q.addColorStop(0.16, 'rgba(255,246,214,.95)');
  q.addColorStop(0.32, 'rgba(255,214,120,.3)');
  q.addColorStop(0.7, 'rgba(255,196,80,.05)');
  q.addColorStop(1, 'rgba(255,190,70,0)');
  x.fillStyle = q;
  x.fillRect(0, 0, 256, 256);
  const halo = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(g), blending: THREE.AdditiveBlending, depthTest: false, transparent: true, toneMapped: false });
  for (const s of [1, -1]) {
    const o = new THREE.Sprite(halo);
    o.position.set(s * 0.95, 0.98, 6.05);
    o.scale.setScalar(1.15);
    sc.add(o);
  }
  t.glass.update(0.1, 0, 0, { zenith: new THREE.Color(0x3a4a66), horizon: new THREE.Color(0xffc884), sunColor: new THREE.Color(0xffe3b0), dir: new THREE.Vector3(0.4, 0.4, 0.8) } as never);
  r.render(sc, c);
}

/** o jogo: caminhão e carreta na estrada; a câmera é dita em volta do caminhão (lado, altura, frente) */
async function estrada(W: number, H: number, p: Pose, hora: number, s: number): Promise<object> {
  const r = novo(W, H);
  const d = new Drive(r, LOOK_GOLD, 3);
  const job = { id: 1, seed: 7, km: 6, from: 0, to: 2, cargo: 'graos', hour: hora, sky: 'clear', pay: 1 } as unknown as Job;
  await d.open(job, s, async () => {});
  d.view = 'fora';
  const x = d as never as { feel: { at(a: number, b: number): number }; atmos: { render(dt: number): void }; land: { update(...a: unknown[]): void }; rain: number };
  for (let i = 0; i < 90; i++) {
    d.ctl.gas = 0.5;
    d.step(1 / 60);
    d.pose(1 / 60, i === 0);
  }
  const f = x.feel;
  const [px, py, pz, yaw] = [f.at(-1, 0), f.at(-1, 1), f.at(-1, 2), f.at(-1, 3)];
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  const em = (v: V3): V3 => [px + v[0] * cs + v[2] * sn, py + v[1], pz - v[0] * sn + v[2] * cs];
  const c = d.camera;
  for (let i = 0; i < 8; i++) {
    c.clearViewOffset();
    c.aspect = W / H;
    c.fov = p.fov;
    c.position.fromArray(em(p.de));
    c.lookAt(...em(p.para));
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
    x.land.update(c, 0.2, d.rig!.s, 0);
    x.atmos.render(0.4);
  }
  return { s: d.rig!.s, L: d.road.L };
}
/** a logo, com fundo transparente */
function logo(W: number, H: number, brilho = 0.33, dist = 11.2, ceu = true): void {
  const r = novo(W, H);
  r.setClearColor(0, 0);
  r.toneMappingExposure = 1.15;
  const sc = new THREE.Scene();
  const l = logo3d(studio(r));
  l.brilho.value = brilho;
  l.anda.value = 0.35;
  for (const e of l.estrelas) e.visible = ceu;
  sc.add(l.root);
  const c = new THREE.PerspectiveCamera(32, W / H, 0.1, 100);
  c.position.set(-1.1, -1.15, dist);
  c.lookAt(0.3, 0, 0);
  r.render(sc, c);
}
(window as never as Record<string, unknown>).arte = { estudio, estrada, logo };
