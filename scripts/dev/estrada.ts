// Página de desenvolvimento: só a estrada das viagens (haul/), sem o garimpo. Expõe window.__hw e __r
import '../../src/ui/styles.css';
import '../../src/games/garimpo/garimpo.css';
import * as THREE from 'three';
import { Highway } from '../../src/games/garimpo/haul/level';
import { weather } from '../../src/games/garimpo/weather';
import { buildTraffic } from '../../src/games/garimpo/haul/cars';

const q = new URLSearchParams(location.search);
const tier = +(q.get('n') ?? 2) as 0 | 1 | 2 | 3;
const wrap = document.getElementById('app')!;
const cv = document.createElement('canvas');
cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
wrap.appendChild(cv);
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: tier >= 2, preserveDrawingBuffer: true });
r.setPixelRatio(+(q.get('pr') ?? 1));
r.setSize(innerWidth, innerHeight, false);
weather.reset(5, 1);
weather.frozen = true;
weather.hour = +(q.get('h') ?? 9.5);
const sky = q.get('c') ?? 'clear';
if (sky === 'rain') {
  weather.rain = 0.8;
  weather.cloud = 0.85;
} else if (sky === 'cloudy') weather.cloud = 0.6;
const t0 = performance.now();
const hw = new Highway(
  {
    root: wrap, renderer: r, diff: 1, expert: () => false, tier, seed: +(q.get('seed') ?? 12345), money: () => 9999, spend: () => true, dieselPrice: 0, fuelOn: false,
    event: async () => undefined, actions: () => undefined, sleep: async () => undefined, eat: () => undefined, energyLow: () => false, pause: () => undefined, arrive: () => undefined, say: () => undefined, color: 0x2f6fbf,
  },
  { dest: +(q.get('d') ?? 1), combo: +(q.get('combo') ?? 0), gold: 1000, s: q.get('eng') ? 0 : 300, dmg: 0, day: 1, hour: 8, fuel: 400, coupled: !q.get('eng'), night: 0, job: (q.get('job') || 'gold') as never },
);
hw.noEvents = true;
Object.assign(window, { __hw: hw, __r: r, __ms: Math.round(performance.now() - t0), __weather: weather, __traffic: buildTraffic, THREE });
if (q.has('play')) {
  let l = performance.now();
  const loop = () => {
    const n = performance.now();
    hw.frame(Math.min(0.05, (n - l) / 1000), false);
    hw.render(r, innerWidth, innerHeight);
    l = n;
    requestAnimationFrame(loop);
  };
  loop();
}
