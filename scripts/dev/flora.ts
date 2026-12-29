// Página de desenvolvimento: as plantas do Brasil em fila, no campo de instâncias de verdade (nível de detalhe e cartaz)
import * as THREE from 'three';
import type { Tier } from '../../src/core/quality';
import { Forest } from '../../src/3d/nature';
import { ARV } from '../../src/ouro-app/brasil/bioma';
import { Atmos } from '../../src/games/garimpo/atmos';
const q = new URLSearchParams(location.search);
const tier = +(q.get('n') ?? 2) as Tier;
const cv = document.createElement('canvas');
cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
document.getElementById('app')!.appendChild(cv);
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight, false);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 1500);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
const hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
scene.add(hemi, sun, sun.target);
const atmos = new Atmos(r, scene, camera, sun, hemi, tier, '#6a7048', 0.3);
const clima = { hour: 9.5, rain: 0, storm: 0, cloud: 0.1, fog: 0, heat: 0, wind: 0.2, flash: 0 };
for (let i = 0; i < 4; i++) atmos.drive(clima);
const chao = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5d6b33 }));
scene.add(chao);
const F = new Forest(scene, r, tier, { models: 49, far: 800 });
const nomes = (q.get('ids') ?? '').split(',').filter(Boolean);
const l = (nomes.length ? nomes : Object.keys(ARV)) as (keyof typeof ARV)[];
let x = 0;
const xs: number[] = [];
for (const id of l) {
  const e = ARV[id];
  const w = Math.max(4, e.h * 0.62);
  x += w / 2 + 1;
  F.plant(F.species({ seed: 5, ...e }, 1), x, 0, 0, { s: 1, lean: 0 });
  xs.push(x);
  x += w / 2 + 1;
}
F.ready();
function vai(i: number, d: number, alto: number): void {
  const cx = xs[i] ?? x / 2;
  camera.position.set(cx, alto * 0.45 + 1.2, d);
  camera.lookAt(cx, alto * 0.45, 0);
  for (let k = 0; k < 20; k++) (atmos.drive(clima), F.update(camera, 0.05));
  for (let k = 0; k < 3; k++) atmos.render(1 / 60);
}
Object.assign(window, { __br: { vai, xs, l, total: x, tRota: 0 }, __ms: 0 });
