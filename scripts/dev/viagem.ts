// Página de desenvolvimento da Grande Viagem (viagem/), sem o garimpo. Expõe window.__j (Journey), __v (JourneyView) e __r
import '../../src/ui/styles.css';
import '../../src/games/garimpo/garimpo.css';
import * as THREE from 'three';
import { weather } from '../../src/games/garimpo/weather';
import { DT, Journey } from '../../src/games/garimpo/viagem/sim';
import { JourneyView } from '../../src/games/garimpo/viagem/view';

const q = new URLSearchParams(location.search);
const tier = +(q.get('n') ?? 2) as 0 | 1 | 2 | 3;
const wrap = document.getElementById('app')!;
const cv = document.createElement('canvas');
cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
wrap.appendChild(cv);
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: tier >= 2, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight, false);
weather.reset(5, 1);
weather.frozen = true;
weather.hour = +(q.get('h') ?? 9.5);
if (q.get('c') === 'rain') {
  weather.rain = 0.8;
  weather.cloud = 0.85;
}
const t0 = performance.now();
const j = new Journey({ buddy: !!q.get('b') });
const v = new JourneyView(j, r, tier, 0x2f6fbf);
j.onEvent = (e, x, y, z, k) => {
  v.event(e, x, y, z, k);
  ((window as unknown as { __ev: string[] }).__ev ??= []).push(e);
};
Object.assign(window, { __j: j, __v: v, __r: r, THREE, __DT: DT, __ms: Math.round(performance.now() - t0) });
