/* ============================================================
 *  Página de dev do VIDRO MOLHADO (dev-glass.html): cabine com para-brisa e dois limpadores, vidro da
 *  porta que sobe e desce e retrovisor de fora. `?tier=0..3`. QA: scripts/qa/glass.mjs.
 * ============================================================ */
import * as THREE from 'three';
import { createEnvironment, gfxQ, groundSurface, pbrMaterial, type WeatherName } from './index';
import { createWetGlass, glassCapture, Mirrors, type WetGlass } from './glass';

const Q = new URLSearchParams(location.search);
const TIER = Math.min(3, Math.max(0, Number(Q.get('tier') ?? 2))) as 0 | 1 | 2 | 3;
const q = gfxQ(TIER);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.getElementById('app')!.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 600);
const env = createEnvironment(renderer, scene, camera, { quality: TIER, preset: 'day' });

/* ---- mundo: pista e coisas para refletir/refratar ---- */
{
  const g = new THREE.PlaneGeometry(400, 400, 1, 1).rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 130, uv.getY(i) * 130);
  const m = new THREE.Mesh(g, groundSurface(pbrMaterial('asphalt', q), q, env.sky, env.ground));
  m.receiveShadow = true;
  scene.add(m);
  const cols = ['#b5523a', '#d9c7a0', '#5a7a94', '#8a9a5a', '#c9a24a', '#7a6a8a'];
  for (let i = 0; i < 26; i++) {
    const h = 4 + ((i * 37) % 9);
    const b = new THREE.Mesh(new THREE.BoxGeometry(6, h, 6), new THREE.MeshLambertMaterial({ color: cols[i % cols.length] }));
    b.position.set((i % 2 ? 1 : -1) * (11 + ((i * 13) % 7)), h / 2, 40 - i * 9);
    b.castShadow = true;
    scene.add(b);
  }
  for (let i = 0; i < 16; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5, 8), new THREE.MeshLambertMaterial({ color: '#d8d8d0' }));
    p.position.set(i % 2 ? 5.2 : -5.2, 2.5, 30 - i * 11);
    scene.add(p);
  }
}

/* ---- cabine ---- */
const cabin = new THREE.Group();
scene.add(cabin);
const dark = new THREE.MeshLambertMaterial({ color: '#23262b' });
const box = (w: number, h: number, l: number, x: number, y: number, z: number, m: THREE.Material = dark): THREE.Mesh => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m);
  b.position.set(x, y, z);
  cabin.add(b);
  return b;
};
box(2.5, 0.5, 0.6, 0, 1.3, -0.75); // painel
box(2.5, 0.1, 1.6, 0, 2.62, -0.2); // teto
box(0.1, 1.3, 0.1, -1.2, 2.0, -0.92); // colunas
box(0.1, 1.3, 0.1, 1.2, 2.0, -0.92);
const door = box(0.08, 0.75, 1.0, -1.2, 1.3, -0.3, new THREE.MeshLambertMaterial({ color: '#b0351f' }));
box(0.08, 0.08, 1.0, -1.2, 2.56, -0.3);

const WS = { w: 2.3, h: 0.95 };
const wsMesh = new THREE.Mesh(new THREE.PlaneGeometry(WS.w, WS.h));
wsMesh.position.set(0, 2.05, -0.95);
wsMesh.rotation.x = -0.14;
cabin.add(wsMesh);
const WIP = [
  { pivot: [0.24, -0.05] as [number, number], r0: 0.14, r1: 0.9 },
  { pivot: [0.7, -0.05] as [number, number], r0: 0.14, r1: 0.9 },
];
const windshield = createWetGlass(wsMesh, { quality: q, sky: env.sky, size: [WS.w, WS.h], wind: [0, 1], wipers: WIP });
const blades = WIP.map((w) => {
  const pivot = new THREE.Group();
  pivot.position.set((w.pivot[0] - 0.5) * WS.w, (w.pivot[1] - 0.5) * WS.h, 0.012);
  const len = (w.r1 - w.r0) * WS.h;
  const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.018, 0.012), new THREE.MeshLambertMaterial({ color: '#0c0c0d' }));
  b.position.x = w.r0 * WS.h + len / 2;
  pivot.add(b);
  wsMesh.add(pivot);
  return pivot;
});
// vidro da porta esquerda (desce para dentro da porta)
const DW = { w: 0.92, h: 0.62, y: 2.0 };
const dwMesh = new THREE.Mesh(new THREE.PlaneGeometry(DW.w, DW.h));
dwMesh.position.set(-1.2, DW.y, -0.3);
dwMesh.rotation.y = Math.PI / 2;
cabin.add(dwMesh);
// u do painel cresce para a FRENTE do veículo: o vento leva a água para trás (−u)
const doorGlass = createWetGlass(dwMesh, { quality: q, sky: env.sky, size: [DW.w, DW.h], wind: [-1, 0] });
// retrovisor de fora
const mirrors = new Mirrors(q);
const mirMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.46));
mirMesh.position.set(-1.66, 2.02, -0.8);
mirMesh.rotation.y = 0.58;
cabin.add(mirMesh);
box(0.34, 0.04, 0.04, -1.42, 2.0, -0.9);
const mi = mirrors.add(mirMesh, { fov: 34, hide: [wsMesh, dwMesh] });
const mirrorGlass = createWetGlass(mirMesh, { quality: q, sky: env.sky, size: [0.3, 0.46], back: mirrors.texture(mi) });
void door;
const glasses: WetGlass[] = [windshield, doorGlass, mirrorGlass];

/* ---- estado ---- */
const S = { rain: 0, speed: 0, fog: 0, ac: 0, wiperOn: false, window: 0, view: 'front' as 'front' | 'door' };
let winNow = 0;
let wipPh = 0;
let frozen = false;
const REST = 0.16;
const SWEEP = 1.75;
function step(dt: number, draw = true): void {
  if (S.view === 'front') {
    camera.position.set(-0.45, 2.02, 0.05);
    camera.lookAt(-0.2, 1.98, -3);
  } else {
    camera.position.set(-0.35, 2.05, -0.12);
    camera.lookAt(-3, 1.98, -0.75);
  }
  camera.updateMatrixWorld();
  winNow += Math.max(-dt * 0.45, Math.min(dt * 0.45, S.window - winNow));
  dwMesh.position.y = DW.y - winNow * DW.h;
  doorGlass.window(winNow);
  if (S.wiperOn || wipPh % (Math.PI * 2) > 0.05) wipPh += dt * ((Math.PI * 2) / 1.5);
  if (!S.wiperOn && wipPh % (Math.PI * 2) <= 0.2) wipPh = 0;
  const ang = REST + (0.5 - 0.5 * Math.cos(wipPh)) * SWEEP;
  blades.forEach((b, i) => {
    b.rotation.z = ang;
    windshield.wiper(ang, i);
  });
  for (const g of glasses) {
    g.rain = S.rain * (g === windshield ? 1 : 0.6);
    g.speed = S.speed;
  }
  windshield.fog = doorGlass.fog = S.fog;
  windshield.ac = doorGlass.ac = S.ac;
  env.update(dt);
  for (const g of glasses) g.update(dt, renderer);
  if (!draw) return;
  mirrors.update(renderer, scene, camera);
  env.render();
  glassCapture(renderer, q);
}
let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (!frozen) step(dt);
}
requestAnimationFrame(frame);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
if (Q.get('ui') !== '0') {
  const ui = document.getElementById('ui')!;
  const btn = (t: string, f: () => void): void => {
    const b = document.createElement('button');
    b.textContent = t;
    b.onclick = f;
    ui.appendChild(b);
  };
  btn('chuva', () => ((S.rain = S.rain ? 0 : 0.8), env.setWeather(S.rain ? 'rain' : 'fair', 4)));
  btn('limpador', () => (S.wiperOn = !S.wiperOn));
  btn('embaçar', () => ((S.fog = S.fog ? 0 : 1), (S.ac = 0)));
  btn('ar', () => (S.ac = S.ac ? 0 : 1));
  btn('vidro', () => (S.window = S.window ? 0 : 0.55));
  btn('80 km/h', () => (S.speed = S.speed ? 0 : 22));
  btn('olhar', () => (S.view = S.view === 'front' ? 'door' : 'front'));
}
const api = {
  ready: true,
  tier: TIER,
  errors: [] as string[],
  freeze: (f: boolean) => (frozen = f),
  set: (o: Partial<typeof S> & { hour?: number; weather?: WeatherName }) => {
    if (o.hour != null) env.setTime(o.hour, 0);
    if (o.weather) env.setWeather(o.weather, 0);
    Object.assign(S, o);
  },
  /** avança `sec` segundos em passos de 1/30 s (simulação + desenho) */
  advance: (sec: number) => {
    const n = Math.round(sec * 30);
    // só os últimos quadros são desenhados (a simulação do vidro corre em todos)
    for (let i = 0; i < n; i++) step(1 / 30, i >= n - 3);
    renderer.getContext().finish();
  },
  stats: () => ({ ...env.stats(), map: [windshield.texture.image.width, windshield.texture.image.height], mirrors: mirrors.enabled }),
  /** tempo médio (ms) de um quadro com e sem os vidros: só serve para comparar na MESMA máquina */
  cost: (n = 40) => {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const run = (on: boolean): number => {
      for (const g of glasses) g.mesh.visible = on;
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        env.update(1 / 30);
        if (on) for (const g of glasses) g.update(1 / 20, renderer);
        if (on) mirrors.update(renderer, scene, camera);
        env.render();
        if (on) glassCapture(renderer, q);
        // ler 1 pixel obriga a esperar o desenho terminar (finish sozinho não espera)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      return (performance.now() - t0) / n;
    };
    const off = run(false);
    const on = run(true);
    return { off: +off.toFixed(2), on: +on.toFixed(2) };
  },
};
(window as unknown as { __glass: typeof api }).__glass = api;
