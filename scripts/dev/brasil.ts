// Página de desenvolvimento: a estrada do Brasil sozinha (sem o jogo). Expõe window.__br
import '../../src/ui/styles.css';
import * as THREE from 'three';
import type { Tier } from '../../src/core/quality';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { LOOK_GOLD } from '../../src/3d/vehicle/custom/look';
import { Traffic } from '../../src/3d/road/traffic';
import { RoadWorld } from '../../src/3d/road/world';
import { Atmos } from '../../src/games/garimpo/atmos';
import { type Escala, Gado, viagem } from '../../src/ouro-app/brasil';

const q = new URLSearchParams(location.search);
const tier = +(q.get('n') ?? 2) as Tier;
const wrap = document.getElementById('app')!;
const cv = document.createElement('canvas');
cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
wrap.appendChild(cv);
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: tier >= 2, preserveDrawingBuffer: true });
r.setPixelRatio(+(q.get('pr') ?? 1));
r.setSize(innerWidth, innerHeight, false);
const FOG_OF = [0.0155, 0.0115, 0.0085, 0.0058];
const t0 = performance.now();
const V = viagem((q.get('ids') ?? 'livramento,rosario,santamaria').split(','), +(q.get('e') ?? 20) as Escala, +(q.get('s') ?? 0));
const tRota = performance.now() - t0;
const { rota, road, look, lugares } = V;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 1500);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
const hemi = new THREE.HemisphereLight(0xdfefff, 0x6a5a3a, 2);
scene.add(hemi, sun, sun.target);
const atmos = new Atmos(r, scene, camera, sun, hemi, tier, '#6a7048', (0.0021 / FOG_OF[tier]) * (+(q.get('ar') ?? 0) || look.ar(+(q.get('s') ?? 0)) / 0.6));
const hour = +(q.get('h') ?? 9.5);
const ceu = q.get('c') ?? 'clear';
const clima = { hour, rain: ceu === 'rain' ? 0.8 : 0, storm: 0, cloud: ceu === 'clear' ? 0.12 : 0.6, fog: 0, heat: 0, wind: 0.3, flash: 0 };
for (let i = 0; i < 4; i++) atmos.drive(clima);
const land = new RoadWorld(road, scene, r, atmos.env, tier, (a, b, g) => lugares.extra(a, b, g));
lugares.land = land;
land.tail = 520;
const gado = new Gado(scene, road, look, tier);
gado.tudo();
const truck = buildHauler(LOOK_GOLD);
scene.add(truck.root);
let traffic: Traffic | null = null;
const O = [0, 0, 0, 0, 0];
let tempo = 3;
const at = (s: number, lat: number, y: number, chao = true): THREE.Vector3 => {
  road.sample(s, O);
  return new THREE.Vector3(O[0] + Math.cos(O[3]) * lat, (chao ? road.terrain(s, lat, O[1]) : O[1]) + y, O[2] - Math.sin(O[3]) * lat);
};
/** vai até s com tudo montado; cam = [ds, lat, alt, ds2, lat2, alt2] ou 'cab' | 'fora' */
function vai(s: number, cam: string | number[], carros = true): Record<string, unknown> {
  const tb = performance.now();
  road.foco(s);
  const p = at(s, -1.9, 0, false);
  road.sample(s, O);
  truck.root.position.copy(p);
  truck.root.rotation.set(-Math.atan(road.ground(s + 3, -1.9, 0) * 0), O[3], 0);
  land.stream(s, p.x, p.z, true, 1);
  const ms = performance.now() - tb;
  if (!traffic) traffic = new Traffic(road, scene, [6, 8, 10, 12][tier], () => 22, s);
  traffic.cars.forEach((c, i) => {
    c.s = c.s0 = carros ? s + 46 + i * 62 : s - 900;
    c.v = 20;
  });
  traffic.draw(1, s - 260, s + land.ahead);
  if (cam === 'cab') {
    camera.position.copy(at(s + 4.6, -1.2, 2.65, false));
    camera.lookAt(at(s + 60, -1.6, 2.2, false));
  } else if (cam === 'fora') {
    camera.position.copy(at(s - 11, -0.6, 5, false));
    camera.lookAt(at(s + 22, -1.9, 2, false));
  } else {
    const c = cam as number[];
    camera.position.copy(at(s + c[0], c[1], c[2]));
    camera.lookAt(at(s + c[3], c[4], c[5]));
  }
  truck.root.visible = cam !== 'cab';
  quadro(1 / 60, s);
  for (let i = 0; i < 40; i++) land.update(camera, 0.05, s, clima.rain);
  gado.update(camera, 9, s, tempo);
  for (let i = 0; i < 3; i++) desenha();
  const st = atmos.env.stats();
  return { s: Math.round(s), km: +(rota.km(s) / 1000).toFixed(1), montar: Math.round(ms), calls: st.calls, tris: st.triangles };
}
function quadro(dt: number, s: number): void {
  tempo += dt;
  atmos.drive(clima);
  land.update(camera, dt, s, clima.rain);
  gado.update(camera, dt, s, tempo);
}
const desenha = () => {
  atmos.render(1 / 60);
};
/** passeio: anda a `v` m/s por `n` quadros medindo a CPU de montar e desenhar */
function passeio(s: number, v: number, n: number): Record<string, unknown> {
  vai(s, 'cab');
  const m: number[] = [];
  const w: number[] = [];
  for (let i = 0; i < n; i++) {
    s += v / 60;
    const p = at(s + 4.6, -1.2, 2.65, false);
    camera.position.copy(p);
    camera.lookAt(at(s + 60, -1.6, 2.2, false));
    const a = performance.now();
    road.foco(s);
    land.stream(s, p.x, p.z, false, 1);
    const b = performance.now();
    quadro(1 / 60, s);
    traffic!.step(1 / 60, [{ s, lat: -1.9, v, fore: 6, aft: 12 }]);
    traffic!.draw(1, s - 260, s + land.ahead);
    m.push(b - a);
    w.push(performance.now() - a);
    if (i % 20 === 0) desenha();
  }
  const o = (l: number[]) => {
    const q = [...l].sort((x, y) => x - y);
    return { media: +(l.reduce((x, y) => x + y, 0) / l.length).toFixed(2), p95: +q[Math.floor(q.length * 0.95)].toFixed(2), pior: +q[q.length - 1].toFixed(2) };
  };
  return { montar: o(m), quadro: o(w), pedacos: land.stat, geometrias: r.info.memory.geometries, texturas: r.info.memory.textures };
}
Object.assign(window, { __br: { ...V, land, vai, passeio, desenha, camera, scene, gado, atmos, r, THREE, at, tRota: Math.round(tRota) }, __ms: Math.round(performance.now() - t0) });
