// Prova de que a estrada do Garimpo e a da demonstração não mudaram: soma tudo o que é montado e tira foto
import * as THREE from 'three';
import { RoadWorld } from 'jogo/3d/road/world';
import { Road } from 'jogo/3d/road/road';
import { route } from 'jogo/games/ouro/route';
import { Atmos } from 'jogo/games/garimpo/atmos';
import { Traffic } from 'jogo/3d/road/traffic';

const cv = document.createElement('canvas');
document.body.appendChild(cv);
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight, false);
function soma(a: ArrayLike<number>, h: number): number {
  const q = a as Float32Array;
  const b = ArrayBuffer.isView(q) ? new Uint8Array(q.buffer, q.byteOffset, q.byteLength) : Uint8Array.from(q as never);
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) >>> 0;
  return h;
}
let atual: { scene: THREE.Scene; land: RoadWorld } | null = null;
function monta(qual: 'garimpo' | 'demo', semente: number, km: number, s: number, tier: 1 | 2) {
  if (atual) atual.land.dispose();
  const road = qual === 'demo' ? route(semente, km) : new Road(semente, km);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 1500);
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
  const hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
  scene.add(hemi, sun, sun.target);
  const at = new Atmos(r, scene, cam, sun, hemi, tier);
  const c = { hour: 9.5, rain: 0, storm: 0, cloud: 0.1, fog: 0, heat: 0, wind: 0, flash: 0 };
  for (let i = 0; i < 4; i++) at.drive(c);
  const land = new RoadWorld(road, scene, r, at.env, tier);
  const O = [0, 0, 0, 0, 0];
  road.sample(s, O);
  land.stream(s, O[0], O[2], true, 1);
  const tr = new Traffic(road, scene, 8, () => 22, s);
  tr.draw(1, s - 200, s + 700);
  cam.position.set(O[0], O[1] + 3.4, O[2]);
  road.sample(s + 50, O);
  cam.lookAt(O[0], O[1] + 1.5, O[2]);
  for (let i = 0; i < 30; i++) land.update(cam, 0, s, 0);
  scene.updateMatrixWorld(true);
  let g = 2166136261;
  let n = 0;
  let v = 0;
  scene.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.geometry) return;
    n++;
    for (const k of Object.keys(m.geometry.attributes).sort()) {
      const a = m.geometry.attributes[k] as THREE.BufferAttribute;
      if (!a.array) continue;
      v += a.count;
      g = soma(a.array, g);
    }
    if (m.geometry.index) g = soma(m.geometry.index.array, g);
    g = soma(new Float32Array(m.matrixWorld.elements), g);
    if (m.isInstancedMesh) g = soma(m.instanceMatrix.array.subarray(0, m.count * 16) as Float32Array, g);
  });
  const est = { L: road.L, pontes: soma(Float32Array.from(road.bridges.flatMap((b) => [b.s0, b.s1])), 1), X: soma(Float32Array.from(road.X), 1), Y: soma(Float32Array.from(road.Y), 1), Z: soma(Float32Array.from(road.Z), 1) };
  atual = { scene, land };
  for (let i = 0; i < 3; i++) at.render(1e-9);
  return { qual, s, tier, malhas: n, vertices: v, soma: g.toString(16), estrada: JSON.stringify(est) };
}
Object.assign(window, { __n: monta });
