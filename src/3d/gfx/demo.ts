/* ============================================================
 *  DEMONSTRAÇÃO DO GFX (dev-gfx.html) — não entra no app.
 *  ?tier=0..3  &hour=0..24  &weather=clear|fair|cloudy|overcast|rain|storm|snow|fog|sandstorm|ash
 *  &view=sky|mats|geo|fx|water|all   &mb=0|1 (motion blur)   &spin=1 (câmera girando)
 *  &gfxnofloat (força o caminho sem alvo float)  &gfxno3d (força nuvens 2D)
 *  window.__gfx expõe tudo para o Playwright (scripts/qa/gfx.mjs).
 *  Textos de depuração (botões) não são traduzidos de propósito.
 * ============================================================ */
import * as THREE from 'three';
import { groundSurface, wheelSpray, mudLateral, mudMaterial, createMud, createSurf, setGroundLight, retro, setRetroLight, beachWet, ShallowWater, shallowWet, bevelBox, circleShape, cliffGeometry, createEnvironment, Fire, fireLogs, type FireOptions, disposeNoise, disposeParticleAtlas, disposePbr, disposeWater, extrudeShape, fbm2, fuselage, gfxQ, lathe, lavaMaterial, makeLOD, volcanoGeometry, mergeColored, pbrBakeMs, pbrMaterial, PBR_KINDS, rockGeometry, setMotionBlurPref, sweep, tube, Water, WEATHER, type Tier, type WeatherName } from './index';

const Q = new URLSearchParams(location.search);
const TIER = Math.max(0, Math.min(3, Number(Q.get('tier') ?? 3))) as Tier;
// depuração: &post=0 desliga a cadeia de pós, &pbr=0 força os materiais baratos, &vol=0 força nuvens 2D
const q = gfxQ(TIER, { ...(Q.get('pbr') === '0' ? { pbr: false } : {}), ...(Q.get('vol') === '0' ? { clouds: 'flat' as const } : {}) });
if (Q.has('mb')) setMotionBlurPref(Q.get('mb') !== '0');
const errors: string[] = [];
addEventListener('error', (e) => errors.push(String(e.message)));

const app = document.getElementById('app') ?? document.body;
const renderer = new THREE.WebGLRenderer({ antialias: !q.post && TIER >= 1, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, [0.75, 1, 1, 1.5][TIER]));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = TIER >= 2;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 900);

const env = createEnvironment(renderer, scene, camera, { preset: 'day', quality: q, hour: Number(Q.get('hour') ?? 10.5), weather: (Q.get('weather') as WeatherName) ?? 'fair', post: Q.get('post') !== '0' });
env.sun.castShadow = TIER >= 2;
env.sun.shadow.mapSize.set(TIER >= 3 ? 2048 : 1024, TIER >= 3 ? 2048 : 1024);
env.sun.shadow.bias = -0.0005;
env.sun.shadow.normalBias = 0.05;
{
  const c = env.sun.shadow.camera;
  c.left = c.bottom = -32;
  c.right = c.top = 32;
  c.far = 200;
}

/* ------------------------------ ilha ------------------------------ */
const LAKE = { x: 2, z: -34, r: 9 };
function beachK(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const a = Math.abs(Math.atan2(x, z));
  const ka = 1 - Math.min(1, Math.max(0, (a - 0.3) / 0.22));
  const kr = Math.min(1, Math.max(0, (r - 43) / 6));
  return ka * ka * (3 - 2 * ka) * kr * kr * (3 - 2 * kr);
}
function height(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const n = fbm2(x * 0.03 + 5, z * 0.03 + 9, 4, 0, 7);
  let h = 1.2 + n * 2.2 - Math.pow(Math.max(0, (r - 52) / 14), 2) * 2.4;
  if (r > 52) h -= (r - 52) * 0.12;
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (dl < LAKE.r + 4) h = Math.min(h, 0.9 - Math.pow(Math.max(0, 1 - dl / (LAKE.r + 4)), 1.5) * 3.2);
  // platôs das vitrines
  for (const [px, pz, pr] of [[-2, 5, 16], [34, 2, 13], [-34, 2, 12]] as const) {
    const d = Math.hypot(x - px, z - pz);
    const k = Math.min(1, Math.max(0, (pr + 5 - d) / 5));
    h = h + (1.6 - h) * k * k * (3 - 2 * k);
  }
  // enseada de areia voltada para +z: rampa suave de 1:13 (teste da onda que sobe e volta)
  const bk = beachK(x, z);
  if (bk > 0) h += ((60 - r) * 0.075 - h) * bk;
  return Math.max(h, -9);
}
let islandMat: THREE.Material | null = null;
{
  const N = Math.round(110 * Math.min(1, q.geoDetail + 0.25));
  const g = new THREE.PlaneGeometry(190, 190, N, N);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const sand = new THREE.Color('#e9d6a4');
  const grass = new THREE.Color('#ffffff');
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const h = height(p.getX(i), p.getZ(i));
    p.setY(i, h);
    const k = Math.min(1, Math.max(0, (h - 0.25) / 0.7));
    // variação larga pela cor do vértice (manchas mais secas/mais escuras): é ela que esconde a repetição da textura
    const px = p.getX(i);
    const pz = p.getZ(i);
    const m1 = fbm2(px * 0.045 + 3, pz * 0.045 + 8, 3, 0, 31);
    const m2 = fbm2(px * 0.16 + 11, pz * 0.16 + 5, 2, 0, 32);
    grass.setRGB(0.86 + m1 * 0.34 + m2 * 0.1, 0.9 + m1 * 0.14 + m2 * 0.1, 0.8 + m1 * 0.1);
    c.copy(sand).multiplyScalar(1.55).lerp(grass, k * (1 - Math.min(1, beachK(px, pz) * 1.6)));
    if (h < 0) c.multiplyScalar(Math.max(0.45, 1 + h * 0.12));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.22, p.getZ(i) * 0.22);
  const m = new THREE.Mesh(g, pbrMaterial('grass', q, { vertexColors: true }));
  m.receiveShadow = true;
  scene.add(m);
  islandMat = m.material as THREE.Material;
}

/* ------------------------------ água ------------------------------ */
const ocean = Water.ocean(q, env.sky);
ocean.mesh.position.y = -0.05;
ocean.setDepth((x, z) => -0.05 - height(x, z), { x0: -95, z0: -95, x1: 95, z1: 95 }, 160);
ocean.setCalm(0, 0, 56, 90);
ocean.setBeach(0.24, 7);
if (islandMat) beachWet(islandMat, ocean);
{
  // areia da enseada: malha própria por cima do terreno (onde não é praia ela fica enterrada)
  const g = new THREE.PlaneGeometry(64, 40, 96, 60).rotateX(-Math.PI / 2);
  g.translate(0, 0, 58);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    p.setY(i, height(x, z) + (beachK(x, z) > 0.55 ? 0.03 : -0.4));
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.3, p.getZ(i) * 0.3);
  const m = new THREE.Mesh(g, beachWet(pbrMaterial('sand', q), ocean));
  m.receiveShadow = true;
  scene.add(m);
}
scene.add(ocean.mesh);
// barco de teste: boia na MESMA onda do shader (sampleAt) e recorta o mar dentro do casco (máscara)
const BOAT = { x: -8, z: 104, w: 2.4, h: 1.2, l: 5.2 };
const boat = new THREE.Group();
{
  const wood = pbrMaterial('planks', q, { color: '#b98a5a' });
  const t = 0.12;
  const parts: [number, number, number, number, number, number][] = [
    [BOAT.w, t, BOAT.l, 0, -BOAT.h / 2, 0],
    [t, BOAT.h, BOAT.l, -BOAT.w / 2, 0, 0],
    [t, BOAT.h, BOAT.l, BOAT.w / 2, 0, 0],
    [BOAT.w, BOAT.h, t, 0, 0, -BOAT.l / 2],
    [BOAT.w, BOAT.h, t, 0, 0, BOAT.l / 2],
  ];
  for (const [w, h, l, x, y, z] of parts) {
    const m = new THREE.Mesh(bevelBox(w, h, l, 0.03), wood);
    m.position.set(x, y, z);
    m.castShadow = true;
    boat.add(m);
  }
  scene.add(boat);
}
let plopT = 1.6;
// máscara medida do próprio modelo (vale para qualquer barco)
const boatMask = ocean.addHullMaskFor(boat);
const _bs = [ocean.sampleAt(0, 0), ocean.sampleAt(0, 0), ocean.sampleAt(0, 0), ocean.sampleAt(0, 0)];
function floatBoat(): void {
  const hx = BOAT.w / 2;
  const hz = BOAT.l / 2;
  ocean.sampleAt(BOAT.x - hx, BOAT.z, _bs[0]);
  ocean.sampleAt(BOAT.x + hx, BOAT.z, _bs[1]);
  ocean.sampleAt(BOAT.x, BOAT.z - hz, _bs[2]);
  ocean.sampleAt(BOAT.x, BOAT.z + hz, _bs[3]);
  boat.position.set(BOAT.x, (_bs[0].y + _bs[1].y + _bs[2].y + _bs[3].y) / 4 + BOAT.h * 0.18, BOAT.z);
  boat.rotation.set(Math.atan2(_bs[2].y - _bs[3].y, BOAT.l), 0, Math.atan2(_bs[1].y - _bs[0].y, BOAT.w));
  boat.updateMatrixWorld();
  boatMask.update();
}
// jangada de teste: planta em grade com formato qualquer (máscara de convés) — a onda não lava o piso nem aparece dentro
const RAFT = { x: 9, z: 106, cell: 1.5, n: 4 };
const RAFT_CELLS = ['XX..', 'XXX.', 'XXXX', '.XX.'];
const raftOn = (c: number, r: number): boolean => RAFT_CELLS[r]?.[c] === 'X';
const raft = new THREE.Group();
{
  const wood = pbrMaterial('planks', q, { color: '#c49a62' });
  const logM = pbrMaterial('wood', q, { color: '#7a5a3c' });
  const slab = bevelBox(RAFT.cell - 0.02, 0.14, RAFT.cell - 0.02, 0.02);
  const log = new THREE.CylinderGeometry(0.2, 0.2, RAFT.cell - 0.1, 10).rotateX(Math.PI / 2);
  for (let r = 0; r < RAFT.n; r++)
    for (let c = 0; c < RAFT.n; c++) {
      if (!raftOn(c, r)) continue;
      const x = (c + 0.5 - RAFT.n / 2) * RAFT.cell;
      const z = (r + 0.5 - RAFT.n / 2) * RAFT.cell;
      const m = new THREE.Mesh(slab, wood);
      m.position.set(x, 0.03, z);
      m.castShadow = m.receiveShadow = true;
      raft.add(m);
      for (const dx of [-0.45, 0.45]) {
        const l = new THREE.Mesh(log, logM);
        l.position.set(x + dx, -0.24, z);
        raft.add(l);
      }
    }
  const box = new THREE.Mesh(bevelBox(0.7, 0.6, 0.7, 0.03), pbrMaterial('planks', q, { color: '#8a6a44' }));
  box.position.set(-1.5, 0.4, -0.75);
  box.castShadow = true;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.6, 8), logM);
  mast.position.set(0.75, 1.4, 0.75);
  mast.castShadow = true;
  raft.add(box, mast);
  scene.add(raft);
}
const raftMask = ocean.addDeckMask({ cols: RAFT.n, rows: RAFT.n, cell: RAFT.cell, bottom: -0.6, top: 1.5, sink: -0.1 });
raftMask.setCells(raftOn);
function floatRaft(): void {
  const h = (RAFT.n * RAFT.cell) / 2;
  ocean.sampleAt(RAFT.x - h, RAFT.z, _bs[0]);
  ocean.sampleAt(RAFT.x + h, RAFT.z, _bs[1]);
  ocean.sampleAt(RAFT.x, RAFT.z - h, _bs[2]);
  ocean.sampleAt(RAFT.x, RAFT.z + h, _bs[3]);
  raft.position.set(RAFT.x, (_bs[0].y + _bs[1].y + _bs[2].y + _bs[3].y) / 4 + ocean.mesh.position.y + 0.04, RAFT.z);
  raft.rotation.set(Math.atan2(_bs[2].y - _bs[3].y, h * 2) * 0.7, 0.35, Math.atan2(_bs[1].y - _bs[0].y, h * 2) * 0.7);
  raft.updateMatrixWorld();
  raftMask.matrix.copy(raft.matrixWorld);
}
// abrigo seco meio afundado (cabine fechada com escotilhas): por dentro nunca há mar, por fora a onda passa na janela
const DRY = { x: -44, z: 112, w: 3, h: 2.4, l: 6 };
const dry = new THREE.Group();
{
  const steel = pbrMaterial('metal', q, { color: '#7d8a8c' });
  const t = 0.12;
  const W = DRY.w;
  const H = DRY.h;
  const Lz = DRY.l;
  // [largura, altura, comprimento, x, y, z]
  const parts: [number, number, number, number, number, number][] = [
    [W, t, Lz, 0, -H / 2, 0],
    [W, t, Lz, 0, H / 2, 0],
    [W, H, t, 0, 0, -Lz / 2],
    [W, H, t, 0, 0, Lz / 2],
  ];
  for (const sx of [-1, 1]) {
    const x = (sx * W) / 2;
    parts.push([t, 0.75, Lz, x, -H / 2 + 0.375, 0], [t, 0.75, Lz, x, H / 2 - 0.375, 0]);
    // montantes entre as escotilhas (vão de 0,9 m de altura)
    for (const z of [-Lz / 2 + 0.3, -1, 1, Lz / 2 - 0.3]) parts.push([t, 0.9, 0.6, x, 0, z]);
  }
  for (const [w, h, l, x, y, z] of parts) {
    const m = new THREE.Mesh(bevelBox(w, h, l, 0.02), steel);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    dry.add(m);
  }
  const bench = new THREE.Mesh(bevelBox(0.5, 0.45, 2.2, 0.03), pbrMaterial('planks', q, { color: '#a87f52' }));
  bench.position.set(-W / 2 + 0.45, -H / 2 + 0.3, 0.4);
  dry.add(bench);
  dry.position.set(DRY.x, -0.1, DRY.z);
  dry.rotation.y = 0.5;
  scene.add(dry);
  dry.updateMatrixWorld();
}
const dryMask = ocean.addHullMask({ half: [DRY.w / 2 - 0.05, DRY.h / 2, DRY.l / 2 - 0.05], power: 16 });
dryMask.matrix.copy(dry.matrixWorld);
// pista de teste: asfalto sem repetição, molhado com poça que espelha o céu, faixa e placa retrorrefletoras
const ROAD = { x: 70, z: -150, w: 9, l: 90, y: 6 };
{
  const g = new THREE.PlaneGeometry(ROAD.w + 14, ROAD.l, 2, 2).rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  const p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.5, p.getZ(i) * 0.5);
  // duas faixas de 3,9 m: as rodas passam a ~0,95 m do meio de cada faixa
  const road = new THREE.Mesh(g, groundSurface(pbrMaterial('asphalt', q), q, env.sky, env.ground, { tracks: { lat: `vGsW.x - ${ROAD.x.toFixed(1)}`, at: [-2.9, -1.0, 1.0, 2.9] } }));
  road.position.set(ROAD.x, ROAD.y, ROAD.z);
  road.receiveShadow = true;
  scene.add(road);
  const paint = retro(groundSurface(new THREE.MeshLambertMaterial({ color: 0xd8d4c4 }), q, env.sky, env.ground, { puddles: 0, darken: 0.2, noTile: false }));
  const yel = retro(groundSurface(new THREE.MeshLambertMaterial({ color: 0xc98a12 }), q, env.sky, env.ground, { puddles: 0, darken: 0.2, noTile: false }));
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(0.14, ROAD.l).rotateX(-Math.PI / 2), paint);
    e.position.set(ROAD.x + sx * 3.9, ROAD.y + 0.012, ROAD.z);
    scene.add(e);
  }
  for (let k = 0; k < 7; k++) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 5).rotateX(-Math.PI / 2), yel);
    d.position.set(ROAD.x, ROAD.y + 0.012, ROAD.z - ROAD.l / 2 + 8 + k * 12.5);
    scene.add(d);
  }
  // placa e balizadores na beira
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8), pbrMaterial('metal', q));
  post.position.set(ROAD.x + 5.6, ROAD.y + 1.2, ROAD.z - 4);
  const sign = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), retro(new THREE.MeshLambertMaterial({ color: 0xd8b21a })));
  sign.position.set(ROAD.x + 5.6, ROAD.y + 2.3, ROAD.z - 3.95);
  scene.add(post, sign);
  for (let k = 0; k < 6; k++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.04), retro(new THREE.MeshLambertMaterial({ color: 0xe8e4d8 })));
    b.position.set(ROAD.x + (k % 2 ? 4.9 : -4.9), ROAD.y + 0.45, ROAD.z + 30 - k * 9);
    scene.add(b);
  }
}
// estrada de terra (Transamazônica): do seco com poeira ao barral, sulco do pneu que enche d'água
const MUD = { x: ROAD.x + 21, w: 15, at: [-1.02, 1.02] };
const mud = createMud(q, env.sky, { at: MUD.at });
const mudState = mud.state;
/** s da pista de barro a partir do z do mundo (cresce para onde a vista olha) */
const mudS = (z: number): number => 300 - z;
{
  // malha com colunas finas só nos sulcos e uma fileira a cada 0,5 m ao longo
  const lat = mudLateral(MUD.w / 2, MUD.at);
  const NZ = Math.round(ROAD.l / 0.5);
  const pos = new Float32Array(lat.length * (NZ + 1) * 3);
  const idx: number[] = [];
  for (let k = 0; k <= NZ; k++)
    for (let c = 0; c < lat.length; c++) {
      const o = (k * lat.length + c) * 3;
      pos[o] = lat[c];
      pos[o + 2] = -ROAD.l / 2 + (k / NZ) * ROAD.l;
      if (k < NZ && c < lat.length - 1) {
        const a = k * lat.length + c;
        idx.push(a, a + lat.length, a + 1, a + 1, a + lat.length, a + lat.length + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const road = new THREE.Mesh(g, mud.material({ lat: `vGsW.x - ${MUD.x.toFixed(1)}`, along: '300.0 - vGsW.z', displace: q.tier >= 1 }));
  road.name = 'mudRoad';
  road.position.set(MUD.x, ROAD.y + 0.2, ROAD.z);
  road.receiveShadow = true;
  scene.add(road);
}
// orla de teste (Copacabana): calçadão em onda, areia, espraiamento e arrebentação numa malha só
const SURF = { x: 300, z: 300, y: 3 };
const surf = createSurf(q, env.sky, { line: [[SURF.x, SURF.z], [SURF.x + 90, SURF.z + 5], [SURF.x + 180, SURF.z], [SURF.x + 290, SURF.z - 6]], y: SURF.y, seaPoint: [SURF.x + 100, SURF.z + 100], promenade: 9 });
scene.add(surf.mesh);
// luzes da pista de noite: poste na beira e farol de quem vem (riscam o piso molhado)
const lampPos = new THREE.Vector3(ROAD.x - 5.4, ROAD.y + 7, ROAD.z + 2);
const carPos = new THREE.Vector3(ROAD.x + 1.9, ROAD.y + 0.9, ROAD.z - 12);
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 7, 8), pbrMaterial('metal', q));
  pole.position.set(lampPos.x, ROAD.y + 3.5, lampPos.z);
  scene.add(pole);
}
const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: 0x33302a }));
lampBulb.position.copy(lampPos);
const carBulbs = [-0.8, 0.8].map((dx) => {
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0x33302a }));
  b.position.set(carPos.x + dx, carPos.y, carPos.z);
  return b;
});
scene.add(lampBulb, ...carBulbs);
// ladeira de teste da lâmina que escoa: nascente no alto, vala, buraco cavado no meio e bacia embaixo
const PAD = { x: 0, z: -170, s: 28, y: 9 };
function padH(x: number, z: number): number {
  const u = (x - PAD.x) / PAD.s;
  const v = (z - PAD.z) / PAD.s;
  // desce para +z; vala que serpenteia; buraco; bacia com borda
  let h = PAD.y + 3.2 * (0.5 - v) + fbm2(x * 0.22, z * 0.22, 3) * 0.35;
  const cx = Math.sin(v * 7) * 0.12 + 0.06;
  h -= 0.45 * Math.exp(-(((u - cx) / 0.07) ** 2)) * (1 - Math.min(1, Math.max(0, (v - 0.22) / 0.1)));
  h -= 0.7 * Math.exp(-(((u + 0.02) ** 2 + (v - 0.02) ** 2) / 0.0022));
  const bd = Math.hypot(u - 0.08, v - 0.33);
  h -= 0.5 * Math.exp(-((bd / 0.13) ** 2));
  h += 0.28 * Math.exp(-(((bd - 0.2) / 0.035) ** 2)) * (u < 0.2 ? 1 : 0.2);
  return h;
}
const flow = new ShallowWater(q, env.sky, { rect: { x0: PAD.x - PAD.s / 2, z0: PAD.z - PAD.s / 2, x1: PAD.x + PAD.s / 2, z1: PAD.z + PAD.s / 2 }, ground: padH, cell: 0.2, silt: 0.12 });
scene.add(flow.mesh);
{
  const g = new THREE.PlaneGeometry(PAD.s, PAD.s, 140, 140).rotateX(-Math.PI / 2);
  g.translate(PAD.x, 0, PAD.z);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, padH(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.25, p.getZ(i) * 0.25);
  const m = new THREE.Mesh(g, shallowWet(pbrMaterial('dirt', q), flow));
  m.receiveShadow = true;
  scene.add(m);
}
const flowSrc = flow.addSource(PAD.x + 0.4, PAD.z - PAD.s / 2 + 2.2, 0);
const lake = Water.lake(q, env.sky, { radius: LAKE.r + 3.5 });
lake.mesh.position.set(LAKE.x, 0.55, LAKE.z);
lake.setDepth((x, z) => 0.55 - height(x, z), { x0: LAKE.x - 14, z0: LAKE.z - 14, x1: LAKE.x + 14, z1: LAKE.z + 14 }, 96);
scene.add(lake.mesh);
const riverPath = [new THREE.Vector3(14, 0.62, -30), new THREE.Vector3(24, 0.5, -34), new THREE.Vector3(36, 0.32, -30), new THREE.Vector3(47, 0.12, -36), new THREE.Vector3(58, -0.02, -40)];
const river = Water.river(q, env.sky, riverPath, (t) => 3.2 + t * 2.5);
scene.add(river.mesh);

/* ------------------------------ vitrine de materiais ------------------------------ */
const shadow = (m: THREE.Object3D) => {
  m.traverse((o) => {
    o.castShadow = TIER >= 2;
    o.receiveShadow = true;
  });
  return m;
};
{
  const sph = new THREE.SphereGeometry(0.85, Math.round(32 * q.geoDetail), Math.round(20 * q.geoDetail));
  // UV em "metros" para a textura não esticar na esfera
  const uv = sph.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.5);
  const cube = bevelBox(1.5, 1.5, 1.5, 0.08, 0.66);
  PBR_KINDS.forEach((k, i) => {
    const col = i % 7;
    const row = Math.floor(i / 7);
    const x = (col - 3) * 2.7 + (row ? 0 : 1.35);
    const z = 7 - row * 4.2;
    const y0 = 1.6 + row * 2.3;
    if (row) {
      const ped = new THREE.Mesh(bevelBox(1.9, 2.3, 1.9, 0.06, 0.6), pbrMaterial('concrete', q));
      ped.position.set(x, 1.6 + 1.15, z);
      scene.add(shadow(ped));
    }
    const s = new THREE.Mesh(sph, pbrMaterial(k, q));
    s.position.set(x, y0 + 2.45, z);
    const b = new THREE.Mesh(cube, pbrMaterial(k, q));
    b.position.set(x, y0 + 0.75, z);
    scene.add(shadow(s), shadow(b));
  });
  // lava: poça + esfera
  const lm = lavaMaterial({ scale: 0.3, world: false, edge: 0.3 });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40).rotateX(-Math.PI / 2), lm);
  pool.position.set(-13.5, 1.66, 9);
  const ball = new THREE.Mesh(sph, lavaMaterial({ world: false, scale: 1.4 }));
  ball.position.set(-13.5, 2.9, 9);
  scene.add(pool, ball);
  const rim = new THREE.Mesh(lathe([[3.1, 0], [3.7, 0.0], [3.9, 0.22], [3.5, 0.4], [3.15, 0.3], [3.1, 0.05]], { segments: 36, crease: 80 }), pbrMaterial('rock', q, { color: '#6a5a55' }));
  rim.position.set(-13.5, 1.55, 9);
  scene.add(shadow(rim));
}

/* ------------------------------ vitrine de geometria ------------------------------ */
const GX = 34;
{
  const rockMat = pbrMaterial('rock', q, { vertexColors: true });
  for (let i = 0; i < 6; i++) {
    const lod = makeLOD((d) => rockGeometry({ radius: 0.7 + (i % 3) * 0.45, seed: 11 + i * 7, roughness: 0.25 + (i % 4) * 0.22, detail: Math.max(1, Math.round(3 * d * Math.min(1, q.geoDetail))) }), rockMat, [[1, 0], [0.5, 40], [0.3, 90]], { castShadow: TIER >= 2, receiveShadow: true });
    lod.position.set(GX - 9 + i * 2.3, 1.55, 9 - (i % 2) * 1.6);
    lod.rotation.y = i * 1.3;
    scene.add(lod);
  }
  // vulcão: encosta com barrancos, cratera, lago e rios de lava
  const vp = volcanoGeometry({ radius: 14, height: 17, spill: Math.PI * 0.6, seed: 5, detail: q.geoDetail });
  const volc = new THREE.Mesh(vp.rock, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }));
  volc.position.set(GX + 26, -0.4, -34);
  volc.add(new THREE.Mesh(vp.lava, lavaMaterial({ scale: 0.3, edge: 0.25, heat: 1.2, flow: [0, 1], side: THREE.DoubleSide })));
  scene.add(shadow(volc));
  env.particles.emitter('smoke', { rate: 5, size: 5, life: 1.9, speed: 1.5, radius: 1.6, color: 0x5a5050, dir: { x: 0, y: 1, z: 0 }, dirK: 0.6, pos: { x: GX + 26, y: vp.craterY + 0.4, z: -34 } });
  const cliff = new THREE.Mesh(cliffGeometry({ width: 22, height: 7, depth: 1.5, seed: 4, density: 1.3 * q.geoDetail }), rockMat);
  cliff.position.set(GX, 1.4, -8.5);
  scene.add(shadow(cliff));
  // avião de fuselagem por seções + asas extrudadas + motores de torno
  const body = fuselage(
    [
      { z: -4.2, w: 0, h: 0, y: 0.05 },
      { z: -3.7, w: 0.42, h: 0.42, y: 0.03, n: 2.2 },
      { z: -2.6, w: 0.78, h: 0.8, n: 2.4 },
      { z: -0.5, w: 0.86, h: 0.88, n: 2.5, belly: 0.1 },
      { z: 1.6, w: 0.8, h: 0.82, n: 2.4, belly: 0.1 },
      { z: 3.3, w: 0.42, h: 0.5, y: 0.22, n: 2.2 },
      { z: 4.5, w: 0.06, h: 0.12, y: 0.42 },
    ],
    { radial: Math.round(18 * Math.min(1, q.geoDetail)), between: Math.round(5 * Math.min(1, q.geoDetail)), capEnd: true },
  );
  const wingShape: [number, number][] = [[-1.0, 0], [-0.55, 0.11], [0.2, 0.13], [0.95, 0.03], [1.0, 0], [0.3, -0.05], [-0.6, -0.06]];
  const wing = (side: number, span: number, chord: number, sweepBack: number, y: number, z: number, dihedral: number) => {
    const g = sweep([new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * span, span * dihedral, sweepBack)], wingShape.map(([a, b]) => [a * chord, b * chord]) as [number, number][], { scale: (t) => 1 - t * 0.55, capEnd: true, steps: 1, up: new THREE.Vector3(0, 1, 0) });
    g.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2).translate(0, y, z);
    return g;
  };
  void wing;
  // asas: extrusão do aerofólio ao longo da envergadura (afilada)
  const mkWing = (side: number, span: number, chord: number, back: number, y: number, z: number, up = 0.06) => {
    const prof: [number, number][] = wingShape.map(([a, b]) => [b * chord * 6 * 0.16, -a * chord * 0.5]);
    const path = [new THREE.Vector3(0, y, z), new THREE.Vector3(side * span, y + span * up, z + back)];
    return sweep(path, prof.map(([py, pz]) => [pz, py]) as [number, number][], { scale: (t) => 1 - t * 0.6, capEnd: true, steps: 1 });
  };
  const fin = extrudeShape([[0, 0], [1.5, 0], [2.0, 1.7], [1.4, 1.7]], 0.12, { bevel: 0.04 });
  fin.rotateY(-Math.PI / 2).translate(0, 0.55, 2.6);
  const eng = () => lathe([[0.0, -0.75], [0.3, -0.7], [0.4, -0.35], [0.4, 0.45], [0.3, 0.7], [0.22, 0.7], [0.2, 0.3]], { segments: Math.round(14 * Math.min(1, q.geoDetail)), crease: 50 }).rotateX(Math.PI / 2);
  const plane = mergeColored([
    { geo: body, color: '#f2f4f8' },
    { geo: mkWing(1, 5.2, 1.9, 1.3, -0.25, -0.6), color: '#e8ecf2' },
    { geo: mkWing(-1, 5.2, 1.9, 1.3, -0.25, -0.6), color: '#e8ecf2' },
    { geo: mkWing(1, 2.0, 1.0, 0.6, 0.45, 3.4, 0.02), color: '#e8ecf2' },
    { geo: mkWing(-1, 2.0, 1.0, 0.6, 0.45, 3.4, 0.02), color: '#e8ecf2' },
    { geo: fin, color: '#e2574c' },
    { geo: eng().translate(2.1, -0.72, -0.9), color: '#8a94a8' },
    { geo: eng().translate(-2.1, -0.72, -0.9), color: '#8a94a8' },
  ]);
  const pm = new THREE.Mesh(plane, pbrMaterial('paint', q, { vertexColors: true }));
  pm.position.set(GX - 1, 4.4, 2);
  pm.rotation.set(0.06, -0.7, 0.08);
  scene.add(shadow(pm));
  // cano com curvas + trilho + vaso de torno + caixas chanfradas
  const pipe = new THREE.Mesh(tube([new THREE.Vector3(-4, 0.3, 0), new THREE.Vector3(-2, 0.3, 0), new THREE.Vector3(-1.2, 1.4, 0.4), new THREE.Vector3(0.5, 1.6, 1.6), new THREE.Vector3(2.5, 0.4, 1.4), new THREE.Vector3(4, 0.4, 0)], 0.22, { radial: Math.round(12 * Math.min(1, q.geoDetail)), steps: Math.round(40 * Math.min(1, q.geoDetail)) }), pbrMaterial('rust', q, { repeat: [1, 0.5] }));
  pipe.position.set(GX + 2, 1.6, 6.5);
  scene.add(shadow(pipe));
  const railShape: [number, number][] = [[-0.07, 0], [0.07, 0], [0.07, 0.03], [0.02, 0.05], [0.02, 0.12], [0.045, 0.14], [0.045, 0.18], [-0.045, 0.18], [-0.045, 0.14], [-0.02, 0.12], [-0.02, 0.05], [-0.07, 0.03]];
  const railPath = [new THREE.Vector3(-7, 0, 0), new THREE.Vector3(-3, 0, 1.2), new THREE.Vector3(1, 0.5, 1.5), new THREE.Vector3(5, 0.2, -0.5), new THREE.Vector3(8, 0, -1)];
  for (const off of [-0.45, 0.45]) {
    const r = new THREE.Mesh(sweep(railPath.map((p) => p.clone().add(new THREE.Vector3(0, 0, off))), railShape, { steps: Math.round(36 * Math.min(1, q.geoDetail)), capStart: true, capEnd: true }), pbrMaterial('metal', q, { roughness: 0.6 }));
    r.position.set(GX, 1.62, 11.5);
    scene.add(shadow(r));
  }
  const vase = new THREE.Mesh(lathe([[0.001, 0], [0.5, 0], [0.62, 0.15], [0.75, 0.7], [0.55, 1.3], [0.3, 1.6], [0.34, 1.9], [0.42, 1.95], [0.3, 1.9]], { segments: Math.round(24 * Math.min(1, q.geoDetail)) }), pbrMaterial('paint', q, { color: '#7ab0e8' }));
  vase.position.set(GX + 8, 1.6, 4);
  scene.add(shadow(vase));
  const crate = new THREE.Mesh(bevelBox(1.4, 1.4, 1.4, 0.07, 0.7), pbrMaterial('planks', q));
  crate.position.set(GX + 6, 2.3, 7.5);
  crate.rotation.y = 0.5;
  const block = new THREE.Mesh(bevelBox(2.4, 1.2, 1.2, 0.1, 0.5), pbrMaterial('concrete', q));
  block.position.set(GX + 8.5, 2.2, 9.5);
  block.rotation.y = -0.3;
  const wall = new THREE.Mesh(bevelBox(5, 2.6, 0.5, 0.05, 0.5), pbrMaterial('brick', q));
  wall.position.set(GX - 8, 2.9, 3);
  wall.rotation.y = 0.9;
  scene.add(shadow(crate), shadow(block), shadow(wall));
  void circleShape;
}

/* ------------------------------ vitrine de partículas ------------------------------ */
const FX = new THREE.Vector3(-34, 1.6, 2);
const fires: Fire[] = [];
const fx = env.particles;
fx.floorY = 1.6;
{
  // fogueira: lenha em brasa + pedras + fogo do módulo
  const logs = fireLogs(q, { scale: 1.25 });
  logs.mesh.position.copy(FX);
  scene.add(shadow(logs.mesh));
  const stMat = pbrMaterial('rock', q, { vertexColors: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const s = new THREE.Mesh(rockGeometry({ radius: 0.3, seed: 60 + i, detail: 1, roughness: 0.3 }), stMat);
    s.position.set(FX.x + Math.cos(a) * 1.3, FX.y - 0.05, FX.z + Math.sin(a) * 1.3);
    scene.add(shadow(s));
  }
  const mk = (dx: number, dy: number, dz: number, o: FireOptions): Fire => {
    const f = new Fire(q, { particles: fx, post: env.post, ...o });
    f.object.position.set(FX.x + dx, FX.y + dy, FX.z + dz);
    scene.add(f.object);
    fires.push(f);
    return f;
  };
  mk(0, 0.02, 0, { scale: 1.25, size: 0.6, seed: 3 });
  // só brasa, tocha num poste, fogão a gás e frente de incêndio (parede em chamas)
  mk(-4.2, 0.02, 1.5, { scale: 0.8, size: 0.05, seed: 5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.7, 8), pbrMaterial('wood', q, { color: '#6a4a30' }));
  pole.position.set(FX.x + 3.6, FX.y + 0.85, FX.z + 1.8);
  scene.add(shadow(pole));
  mk(3.6, 1.7, 1.8, { scale: 0.3, size: 0.55, embers: false, seed: 9 });
  const stove = new THREE.Mesh(bevelBox(0.7, 0.8, 0.6, 0.03), pbrMaterial('metal', q, { color: '#d8dde4' }));
  stove.position.set(FX.x + 6, FX.y + 0.4, FX.z + 2.2);
  scene.add(shadow(stove));
  mk(6, 0.81, 2.2, { scale: 0.14, size: 0.5, blue: 1, embers: false, smoke: 0, seed: 11 });
  const wall = new THREE.Mesh(bevelBox(6, 2.6, 0.3, 0.03), pbrMaterial('planks', q, { color: '#3a2a20' }));
  wall.position.set(FX.x + 1, FX.y + 1.3, FX.z - 7);
  scene.add(shadow(wall));
  mk(1, 2.3, -6.8, { scale: 2, size: 0.8, width: 3, billboard: false, embers: false, seed: 13 });
  // chaminé soltando vapor e fonte de respingos
  const chim = new THREE.Mesh(lathe([[0.5, 0], [0.5, 2.2], [0.62, 2.2], [0.62, 2.5], [0.4, 2.5], [0.4, 2.0]], { segments: 14, crease: 30 }), pbrMaterial('brick', q, { repeat: [1, 1] }));
  chim.position.set(FX.x - 6, FX.y, FX.z - 4);
  scene.add(shadow(chim));
  const steam = fx.emitter('steam', { rate: 10 });
  steam.pos.set(FX.x - 6, FX.y + 2.6, FX.z - 4);
  const fountain = fx.emitter('splash', { rate: 60, speed: 1.4, dir: { x: 0, y: 1, z: 0 }, dirK: 0.75 });
  fountain.pos.set(FX.x + 6, FX.y + 0.3, FX.z - 3);
  const basin = new THREE.Mesh(lathe([[0.001, 0.1], [1.4, 0.1], [1.6, 0.5], [1.75, 0.5], [1.7, 0], [0.001, 0]], { segments: 24, crease: 50 }), pbrMaterial('concrete', q));
  basin.position.set(FX.x + 6, FX.y, FX.z - 3);
  scene.add(shadow(basin));
}
let burstT = 0;
let burstI = 0;
function bursts(dt: number): void {
  burstT -= dt;
  if (burstT > 0) return;
  burstT = 0.55;
  const p = new THREE.Vector3();
  switch (burstI++ % 5) {
    case 0:
      fx.burst('sparks', p.set(FX.x + 3.5, FX.y + 1.2, FX.z + 3), { count: 26 });
      fx.burst('flash', p, { size: 0.7 });
      break;
    case 1:
      fx.burst('debris', p.set(FX.x - 3.5, FX.y + 0.3, FX.z + 3.5), { count: 20, color: '#b07a50' });
      fx.burst('dust', p, { count: 12 });
      break;
    case 2:
      fx.burst('leaves', p.set(FX.x, FX.y + 4, FX.z + 5), { count: 14 });
      break;
    case 3:
      fx.burst('dust', p.set(FX.x + 6, FX.y + 0.2, FX.z + 4), { count: 16, speed: 1.6 });
      break;
    default:
      fx.burst('foam', p.set(FX.x - 6, FX.y + 0.4, FX.z + 5), { count: 12 });
      fx.burst('snowpuff', p.set(FX.x - 8, FX.y + 0.4, FX.z + 2), { count: 12 });
  }
}

/* ------------------------------ câmera/vistas ------------------------------ */
type View = 'surf' | 'surfNear' | 'surfTop' | 'road' | 'roadLow' | 'roadNear' | 'mud' | 'mudNear' | 'beach' | 'beachLow' | 'flow' | 'flowLow' | 'flowPit' | 'raft' | 'raftDeck' | 'raftLow' | 'raftUnder' | 'dryIn' | 'dryOut' | 'fire' | 'fireTop' | 'fires' | 'sky' | 'eye' | 'mats' | 'matsClose' | 'lava' | 'geo' | 'volcano' | 'boat' | 'boatIn' | 'fx' | 'water' | 'shore' | 'all';
const VIEWS: Record<View, { pos: [number, number, number]; look: [number, number, number] }> = {
  sky: { pos: [0, 3.2, 44], look: [-6, 9.5, 0] },
  eye: { pos: [-9, 3.3, 27], look: [1, 3.6, 0] },
  mats: { pos: [-1.5, 7.2, 20.5], look: [-1.5, 3.2, 5] },
  matsClose: { pos: [6.2, 4.7, 12.6], look: [5.4, 3.7, 6] },
  lava: { pos: [-13.5, 5.6, 15.5], look: [-13.5, 1.9, 9.2] },
  shore: { pos: [4, 2.1, 55.5], look: [-8, 0.2, 80] },
  geo: { pos: [GX + 1, 6.5, 21], look: [GX, 3, 3] },
  volcano: { pos: [GX + 9, 7.5, -10], look: [GX + 26, 8.5, -34] },
  boat: { pos: [-3.2, 3.1, 97.5], look: [-8, 0.1, 104] },
  road: { pos: [ROAD.x - 1.9, ROAD.y + 2.2, ROAD.z + 40], look: [ROAD.x + 0.4, ROAD.y + 0.3, ROAD.z + 10] },
  surf: { pos: [SURF.x + 40, SURF.y + 3.9, SURF.z - 53], look: [SURF.x + 95, SURF.y + 0.2, SURF.z + 4] },
  surfNear: { pos: [SURF.x + 60, SURF.y + 1.9, SURF.z - 11], look: [SURF.x + 84, SURF.y, SURF.z + 6] },
  surfTop: { pos: [SURF.x + 110, SURF.y + 34, SURF.z - 30], look: [SURF.x + 112, SURF.y, SURF.z + 8] },
  roadNear: { pos: [ROAD.x + 1.3, ROAD.y + 0.75, ROAD.z + 30], look: [ROAD.x + 0.7, ROAD.y, ROAD.z + 27.6] },
  mud: { pos: [MUD.x - 0.2, ROAD.y + 2.4, ROAD.z + 40], look: [MUD.x + 0.2, ROAD.y + 0.5, ROAD.z + 12] },
  mudNear: { pos: [MUD.x + 2.4, ROAD.y + 1.0, ROAD.z + 30], look: [MUD.x + 0.7, ROAD.y + 0.2, ROAD.z + 26.6] },
  roadLow: { pos: [ROAD.x + 1.9, ROAD.y + 1.1, ROAD.z + 36], look: [ROAD.x - 0.6, ROAD.y + 0.1, ROAD.z + 16] },
  beach: { pos: [9, 4.6, 50.5], look: [0, 0, 61] },
  beachLow: { pos: [-8, 0.95, 55.5], look: [4, -0.1, 61.5] },
  flow: { pos: [PAD.x + 9, PAD.y + 8.5, PAD.z + 13], look: [PAD.x, PAD.y - 0.6, PAD.z - 1] },
  flowLow: { pos: [PAD.x + 3.4, PAD.y + 1.75, PAD.z + 3.6], look: [PAD.x - 0.6, PAD.y + 0.75, PAD.z + 0.4] },
  flowPit: { pos: [PAD.x + 3.2, PAD.y + 3.4, PAD.z + 3.4], look: [PAD.x - 0.4, PAD.y + 1.2, PAD.z - 0.6] },
  raft: { pos: [RAFT.x + 6.5, 4.2, RAFT.z - 6.5], look: [RAFT.x, 0, RAFT.z] },
  raftDeck: { pos: [RAFT.x - 2.1, 1.75, RAFT.z + 1.3], look: [RAFT.x + 1.4, 0.05, RAFT.z - 2.4] },
  raftLow: { pos: [RAFT.x + 5.4, 0.75, RAFT.z + 2.2], look: [RAFT.x, 0.1, RAFT.z] },
  raftUnder: { pos: [RAFT.x + 3.5, -2.6, RAFT.z + 4], look: [RAFT.x, 0, RAFT.z] },
  dryIn: { pos: [DRY.x + 0.75, 0.25, DRY.z + 1.45], look: [DRY.x - 1.6, -0.25, DRY.z - 1.3] },
  dryOut: { pos: [DRY.x + 7, 2.2, DRY.z - 4.5], look: [DRY.x, 0, DRY.z] },
  boatIn: { pos: [-8, 0.55, 105.6], look: [-8, -0.2, 102] },
  fx: { pos: [FX.x + 1.5, 4.2, FX.z + 12], look: [FX.x, 2.9, FX.z] },
  fire: { pos: [FX.x + 0.4, FX.y + 1.25, FX.z + 4.6], look: [FX.x, FX.y + 0.95, FX.z] },
  fireTop: { pos: [FX.x + 0.3, FX.y + 6.5, FX.z + 1.6], look: [FX.x, FX.y, FX.z] },
  fires: { pos: [FX.x + 1.2, FX.y + 2.6, FX.z + 9.5], look: [FX.x + 1, FX.y + 1.3, FX.z - 2] },
  water: { pos: [-3, 6.5, -15], look: [8, 0.4, -36] },
  all: { pos: [-10, 24, 62], look: [0, 0, 0] },
};
let view: View = (Q.get('view') as View) in VIEWS ? (Q.get('view') as View) : 'all';
let yaw = 0;
let pitch = 0;
let spin = Q.get('spin') === '1';
function placeCamera(time: number): void {
  const v = VIEWS[view];
  const p = new THREE.Vector3(...v.pos);
  const l = new THREE.Vector3(...v.look);
  const d = p.clone().sub(l);
  const a = yaw + (spin ? time * 0.9 : 0);
  if (view === 'sky') {
    // a vista do céu fica parada no alto da ilha e vira para o sol (ou a lua, à noite), um pouco de lado
    const L = env.sky.light;
    const s = L.night > 0.5 ? L.moonDir : L.sunDir;
    const az = Math.atan2(s.x, s.z) + 0.3 + a;
    const el = Math.min(0.55, Math.max(0.2, Math.asin(Math.max(-1, Math.min(1, s.y))) - 0.12));
    camera.position.set(-2, 9.5, 5);
    camera.lookAt(-2 + Math.sin(az) * 10, 9.5 + Math.tan(el) * 10 + pitch * 6, 5 + Math.cos(az) * 10);
    return;
  }
  d.applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
  d.y += pitch * d.length() * 0.6;
  camera.position.copy(l).add(d);
  camera.lookAt(l);
}
{
  let down = false;
  let lx = 0;
  let ly = 0;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => ((down = true), (lx = e.clientX), (ly = e.clientY)));
  addEventListener('pointerup', () => (down = false));
  addEventListener('pointermove', (e) => {
    if (!down) return;
    yaw -= (e.clientX - lx) * 0.006;
    pitch = Math.max(-0.5, Math.min(1.2, pitch + (e.clientY - ly) * 0.004));
    lx = e.clientX;
    ly = e.clientY;
  });
}
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

/* ------------------------------ painel ------------------------------ */
const ui = document.createElement('div');
ui.id = 'gfx-ui';
ui.style.cssText = 'position:fixed;left:8px;top:8px;display:flex;flex-direction:column;gap:5px;font:600 12px system-ui;color:#fff;max-width:min(96vw,560px);z-index:5;user-select:none';
const row = (label: string, items: [string, () => void, boolean?][]) => {
  const r = document.createElement('div');
  r.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:center;background:rgba(10,8,30,.55);padding:4px 6px;border-radius:9px';
  const s = document.createElement('span');
  s.textContent = label;
  s.style.minWidth = '46px';
  r.appendChild(s);
  for (const [t, f, on] of items) {
    const b = document.createElement('button');
    b.textContent = t;
    b.style.cssText = `font:inherit;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:7px;padding:3px 7px;background:${on ? '#2f86e0' : 'rgba(255,255,255,.1)'}`;
    b.onclick = f;
    r.appendChild(b);
  }
  ui.appendChild(r);
  return r;
};
const go = (k: string, v: string) => {
  const u = new URLSearchParams(location.search);
  u.set(k, v);
  u.set('hour', env.sky.hour.toFixed(2));
  u.set('view', view);
  location.search = u.toString();
};
row('nível', ([0, 1, 2, 3] as const).map((t) => [['Mínimo', 'Baixo', 'Médio', 'Alto'][t], () => go('tier', String(t)), t === TIER]));
row('vista', (Object.keys(VIEWS) as View[]).map((v) => [v, () => ((view = v), (yaw = pitch = 0), env.post.resetMotion())]));
row('clima', (Object.keys(WEATHER) as WeatherName[]).map((w) => [w, () => env.setWeather(w, 6)]));
row('hora', [
  ['6h', () => env.setTime(6.2, 4)],
  ['10h', () => env.setTime(10.5, 4)],
  ['14h', () => env.setTime(14, 4)],
  ['pôr do sol', () => env.setTime(17.8, 4)],
  ['noite', () => env.setTime(22.5, 4)],
  ['dia em 40 s', () => (env.sky.timeScale = env.sky.timeScale ? 0 : 0.6)],
]);
row('efeitos', [
  ['motion blur', () => (setMotionBlurPref(!env.post.motionBlurActive), void 0)],
  ['bloom ±', () => (env.post.bloom = env.post.bloom > 0.1 ? 0 : 0.55)],
  ['girar', () => (spin = !spin)],
  ['folhas', () => fx.setWeather({ leaves: 1 })],
  ['brasas', () => fx.setWeather({ embers: 1 })],
]);
const stat = document.createElement('div');
stat.style.cssText = 'background:rgba(10,8,30,.55);padding:4px 6px;border-radius:9px;font-weight:500;white-space:pre-wrap';
ui.appendChild(stat);
if (Q.get('ui') !== '0') document.body.appendChild(ui);

/* ------------------------------ laço ------------------------------ */
let last = performance.now();
let time = 0;
let frames = 0;
let fpsT = 0;
let fps = 0;
let frozen = false;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (frozen) return;
  step(dt);
  frames++;
  fpsT += dt;
  if (fpsT > 0.5) {
    fps = frames / fpsT;
    frames = 0;
    fpsT = 0;
    const s = env.stats();
    stat.textContent = `${fps.toFixed(0)} fps · ${s.calls} desenhos · ${(s.triangles / 1000).toFixed(1)}k tri · ${s.passes} passes · escala ${s.post.scale.toFixed(2)}\nnuvens ${s.clouds.mode}${s.clouds.width ? ` ${s.clouds.width}×${s.clouds.height}` : ''} · partículas ${s.particles.pool}/${s.particles.max} (${s.particles.drawCalls} desenhos) · ${s.textures} texturas · ${env.sky.hour.toFixed(1)}h`;
  }
}
function step(dt: number): void {
  time += dt;
  placeCamera(time);
  camera.updateMatrixWorld();
  bursts(dt);
  for (const f of fires) f.update(dt, camera);
  floatBoat();
  floatRaft();
  // água viva: um "pleft" de 60 kg a cada 2,4 s ao lado do barco e vento de hélice mais adiante
  plopT += dt;
  if (plopT > 2.4) {
    plopT = 0;
    ocean.splash(env.particles, BOAT.x + 4.5, BOAT.z - 1, 60, 9);
  }
  ocean.rotorWash(env.particles, BOAT.x - 7, BOAT.z + 4, 5, 0.9, dt);
  ocean.update(dt, camera);
  flow.update(dt, camera);
  surf.update(dt);
  lake.update(dt, camera);
  river.update(dt, camera);
  env.update(dt);
  env.render();
}
requestAnimationFrame(frame);

const api = {
  env,
  /** QA da pista: molhado 0..1 na hora e farol do caminhão (0 = apagado) */
  roadSet: (wet: number, head = 0, mirage = 0) => {
    env.ground.wet.value = wet;
    mudState.wet.value = wet;
    mudState.rain.value = env.ground.rain.value;
    mud.field.update(0, mudS(ROAD.z + 18));
    env.post.mirage = mirage;
    // de noite: poste aceso e um carro vindo
    const on = head > 0 ? 1 : 0;
    setGroundLight(0, lampPos, 0xffd9a0, on * 1.4);
    carBulbs.forEach((b, i) => setGroundLight(1 + i, b.position, 0xfff4e0, on * 1.0));
    (lampBulb.material as THREE.MeshBasicMaterial).color.set(on ? 0xffe2b0 : 0x33302a).multiplyScalar(on ? 3 : 1);
    for (const b of carBulbs) (b.material as THREE.MeshBasicMaterial).color.set(on ? 0xfff6e6 : 0x33302a).multiplyScalar(on ? 3 : 1);
    setRetroLight(0, camera.position.clone().add(new THREE.Vector3(0, -0.6, 0)), camera.getWorldDirection(new THREE.Vector3()), head);
  },
  /** QA do barro: poeira/torrão que a roda levanta na frente da vista `mud` */
  mudSpray: (wet: number, n = 30) => {
    for (let i = 0; i < n; i++) for (const sx of MUD.at) wheelSpray(env.particles, mud, { x: MUD.x + sx, y: ROAD.y + 0.2, z: ROAD.z + 33 - i * 0.2 }, { x: 0, z: -1 }, 14, wet, 1 / 30, { slip: wet > 0.5 ? 0.6 : 0 });
  },
  /**
   * QA do barro: um caminhão (2 rodas por lado) sai do sulco antigo e anda `len` m fora dele a 6 m/s, e no fim patina
   * parado por `spin` segundos. Devolve o que a física leria no fim: fundo, água, aderência, arrasto.
   */
  mudDrive: (len = 26, spin = 0) => {
    const dt = 1 / 30;
    const z0 = ROAD.z + 31;
    let last = null as null | Record<string, number>;
    const wheels = [2.7, 4.75];
    mud.field.update(dt, mudS(z0 - len / 2));
    for (let d = 0; d < len; d += 6 * dt) {
      const sway = Math.sin(d * 0.21) * 0.35;
      for (const w of wheels) mud.roll(mudS(z0 - d), w + sway, 0.55, 1, dt, undefined, 0, 6);
    }
    for (let t = 0; t < spin; t += dt) for (const w of wheels) mud.roll(mudS(z0 - len), w + Math.sin(len * 0.21) * 0.35, 0.55, 1, dt, undefined, 1, 0);
    mud.field.update(dt, mudS(z0 - len / 2));
    const p = mud.sample(mudS(z0 - len), wheels[0] + Math.sin(len * 0.21) * 0.35);
    const q0 = mud.sample(mudS(z0 - 6), 0);
    const r0 = mud.sample(mudS(z0 - 6), MUD.at[0]);
    const f3 = (v: number): number => +v.toFixed(3);
    last = { fimH: f3(p.h), fimAgua: f3(p.water), fimGrip: f3(p.grip), fimDrag: f3(p.drag), meioH: f3(q0.h), meioGrip: f3(q0.grip), sulcoH: f3(r0.h), sulcoAgua: f3(r0.water), wet: f3(p.wet) };
    return last;
  },
  mudReset: () => mud.field.reset(),
  /** tempo médio (ms) de um quadro na vista `mud`: sem a pista, com a pista lisa (mesmo material sem remendo) e com o barro. Só compara na MESMA máquina. */
  mudCost: (n = 30) => {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const road = scene.getObjectByName('mudRoad') as THREE.Mesh;
    const real = road.material;
    const plain = mudMaterial(q);
    const run = (mode: number): number => {
      road.visible = mode > 0;
      road.material = mode === 1 ? plain : real;
      for (let i = 0; i < 3; i++) step(1 / 30);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        step(1 / 30);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      }
      return +((performance.now() - t0) / n).toFixed(2);
    };
    const out = { semPista: run(0), lisa: run(1), barro: run(2) };
    road.visible = true;
    road.material = real;
    plain.dispose();
    return out;
  },
  flow,
  /** QA da lâmina: vazão da nascente (m³/s) e avanço rápido de `sec` segundos de simulação */
  flowRun: (rate: number, sec: number) => {
    flowSrc.rate = rate;
    for (let i = 0; i < sec * 60; i++) flow.update(1 / 60);
    return +flow.volume.toFixed(3);
  },
  flowAdd: (x: number, z: number, v: number) => flow.add(PAD.x + x, PAD.z + z, v, 0.4),
  ocean,
  /** QA: altura do mar (1 = calmo, 1,8 = tempestade) */
  seaAmp: (a: number) => (ocean.amplitude = a),
  /** QA: a câmera está num volume seco? */
  dryAt: (x: number, y: number, z: number) => ocean.dryAt(x, y, z),
  fires,
  /** QA do fogo: tamanho da fogueira (0..1), vento (m/s em x) e chuva (0..1) */
  fireSet: (size: number, wind = 0, rain = 0) => {
    fires[0].size = size;
    for (const f of fires) {
      f.wind.set(wind, 0);
      f.rain = rain;
    }
  },
  renderer,
  scene,
  camera,
  errors,
  tier: TIER,
  pbrBakeMs,
  setView: (v: View) => ((view = v), (yaw = pitch = 0), env.post.resetMotion(), env.clouds.invalidate()),
  /** avança `n` quadros de `dt` s de forma síncrona (QA determinístico, sem depender do rAF) */
  advance: (n: number, dt = 1 / 30) => {
    for (let i = 0; i < n; i++) step(dt);
  },
  freeze: (f: boolean) => {
    frozen = f;
    // QA: quadros de passo fixo não medem tempo de verdade; sem resolução dinâmica
    env.post.dynamic = !f;
    if (f) env.post.setScale(1);
  },
  setSpin: (s: boolean) => (spin = s),
  stats: () => ({ ...env.stats(), fps, gl: renderer.getContext().getError(), shaderErrors: errors.length }),
  /** solta tudo (ambiente, águas, caches e a cena de vitrine) e devolve o que sobrou na GPU: deve dar 0 */
  dispose: () => {
    mud.dispose();
    surf.dispose();
    frozen = true;
    for (const f of fires) f.dispose();
    env.dispose();
    ocean.dispose();
    flow.dispose();
    lake.dispose();
    river.dispose();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) mat.dispose();
      (o as THREE.DirectionalLight).shadow?.dispose?.();
    });
    disposePbr();
    disposeNoise();
    disposeParticleAtlas();
    disposeWater();
    renderer.renderLists.dispose();
    return { textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries };
  },
  /**
   * CPU × GPU: refaz em JS a soma do vertex shader a partir dos uniforms REAIS do material (ponto de repouso →
   * ponto deslocado) e pergunta a `sampleAt` a altura naquele ponto do mundo. Devolve o maior erro (m).
   */
  waterCheck: (n = 400) => {
    const u = ocean.material.uniforms;
    const W = u.uW.value as THREE.Vector4[];
    const W2 = u.uW2.value as THREE.Vector4[];
    const NW = ocean.material.defines.NW as number;
    const calmU = u.uCalm.value as THREE.Vector4;
    const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const cx = camera.matrixWorld.elements[12];
    const cz = camera.matrixWorld.elements[14];
    let max = 0;
    let maxPhys = 0;
    const out = ocean.sampleAt(0, 0);
    for (let i = 0; i < n; i++) {
      const rx = cx + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 60;
      const rz = cz + (Math.sin(i * 78.233) * 12543.123 % 1) * 60;
      const dist = Math.hypot(rx - cx, rz - cz);
      const calm = calmU.w > 0 ? ss(calmU.z, calmU.w, Math.hypot(rx - calmU.x, rz - calmU.y)) * 0.9 + 0.1 : 1;
      let dx = 0, dy = 0, dz = 0;
      for (let k = 0; k < NW; k++) {
        const a = W[k], b = W2[k];
        const fade = (1 - ss(b.z * 6, b.z * 16, dist)) * calm;
        const A = b.x * (u.uAmp.value as number) * fade;
        const Q = Math.min(b.y, 0.9 / (a.z * Math.max(A, 1e-4) * NW));
        const th = a.z * (a.x * (rx + ocean.offset.x) + a.y * (rz + ocean.offset.y)) - a.w * (u.uTime.value as number);
        dx += Q * A * a.x * Math.cos(th); dz += Q * A * a.y * Math.cos(th); dy += A * Math.sin(th);
      }
      const y = ocean.mesh.position.y + dy;
      max = Math.max(max, Math.abs(ocean.sampleAt(rx + dx, rz + dz, out, true).y - y));
      maxPhys = Math.max(maxPhys, Math.abs(ocean.sampleAt(rx + dx, rz + dz, out, false).y - y));
    }
    return { exact: +max.toFixed(4), phys: +maxPhys.toFixed(4), waves: NW };
  },
  ready: true,
};
(window as unknown as { __gfx: typeof api }).__gfx = api;
