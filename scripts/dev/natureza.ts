/* Vitrine da natureza (dev): espécies de perto, na altura dos olhos, de longe e em mata,
 * no nível pedido (?tier=0..3), ao lado do caminhão de referência (?truck=<url do módulo>).
 * window.__n.* — usada por scripts/dev/natureza-shots.mjs */
import * as THREE from 'three';
import * as N from '../../src/3d/nature';
import type { TreeKind } from '../../src/3d/nature';

const P = new URLSearchParams(location.search);
const tier = Number(P.get('tier') ?? 3) as 0 | 1 | 2 | 3;
N.setNatureTier(tier);
const r = new THREE.WebGLRenderer({ antialias: tier >= 2, preserveDrawingBuffer: true });
r.setPixelRatio(1);
document.body.appendChild(r.domElement);
const W = Number(P.get('w') ?? 1280);
const H = Number(P.get('h') ?? 720);
r.setSize(W, H);
r.info.autoReset = false;
r.shadowMap.enabled = tier >= 3;
N.natureAnisotropy(r);

const sc = new THREE.Scene();
sc.fog = new THREE.Fog(0xcfe0e6, 60, 420);
const sky = new N.SkyDome();
sc.add(sky.mesh);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
const sd = new THREE.Vector3(0.55, 0.72, 0.42).normalize();
sky.sunDir.copy(sd);
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x7a6a4a, 1.25);
sun.castShadow = tier >= 3;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.04;
sun.shadow.bias = -0.0004;
sc.add(sun, sun.target, hemi);
const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 900);
const stage = new THREE.Group();
sc.add(stage);
const mat = N.natureMat({ amp: 0.0012, y0: 1.5, rustle: 0.03, wrap: 0.35 });
const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: N.natureTexture('grass'), color: '#b9c99a' }));
(ground.material as THREE.MeshLambertMaterial).map!.repeat.set(300, 300);
ground.receiveShadow = true;
sc.add(ground);

export const KINDS: Record<string, [TreeKind, number]> = {
  ipe: ['ipe', 9], mango: ['mango', 9], eucalyptus: ['eucalyptus', 17], coconut: ['coconut', 10], acai: ['acai', 10], pine: ['pine', 11], rubber: ['rubber', 17], cherry: ['cherry', 6.5],
  dead: ['dead', 8], oak: ['oak', 9], birch: ['birch', 10], acacia: ['acacia', 8], willow: ['willow', 8.5], twisty: ['twisty', 7], palm: ['palm', 9], bamboo: ['bamboo', 9], snowpine: ['snowpine', 10],
};
let truck: THREE.Object3D | null = null;
async function loadTruck(): Promise<void> {
  const u = P.get('truck');
  if (!u || truck) return;
  const m = (await import(/* @vite-ignore */ u)) as { buildTruck: () => { body: THREE.Object3D } };
  truck = m.buildTruck().body;
  truck.traverse((c) => ((c.castShadow = true), (c.receiveShadow = false)));
}
const clear = () => {
  for (const c of [...stage.children]) stage.remove(c);
};
let T = 0;
function render(sh = 20): { calls: number; tris: number; ms: number } {
  N.windTime.value = T;
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(sd, sh * 2.5);
  Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 0.1, far: sh * 5 });
  sun.shadow.camera.updateProjectionMatrix();
  sky.follow(cam);
  r.info.reset();
  const t0 = performance.now();
  r.render(sc, cam);
  return { calls: r.info.render.calls, tris: r.info.render.triangles, ms: performance.now() - t0 };
}
const focus = new THREE.Vector3();
function tree(k: string, detail: 0 | 1 | 2, seed: number, x: number, z: number, ry = 0): THREE.Mesh {
  const [kind, h] = KINDS[k];
  const m = new THREE.Mesh(N.natureTree({ kind, h, seed, detail }), mat);
  m.position.set(x, 0, z);
  m.rotation.y = ry;
  m.castShadow = m.receiveShadow = true;
  stage.add(m);
  return m;
}
let F: N.Forest | null = null;
let Fk = '';
let A: N.Forest | null = null;
let made = { geo: 0, foto: 0 };
let C: { root: THREE.Group; F: N.Forest; gr: N.GrassField; h: (x: number, z: number) => number } | null = null;
const pathD = (x: number, z: number) => Math.abs(x - 3 * Math.sin(z * 0.07) + 1);
function scene(): NonNullable<typeof C> {
  if (C) return C;
  const root = new THREE.Group();
  const H = (x: number, z: number) => {
    const d = Math.max(0, Math.hypot(x, z) - 16);
    return (N.fbm2(x * 0.03 + 5, z * 0.03, 3) - 0.5) * 3 * Math.min(1, d / 20) + Math.pow(Math.max(0, -z - 26) / 34, 1.5) * 16 * (0.6 + N.vnoise2(x * 0.05, z * 0.05, 9) * 0.8) - Math.max(0, 1 - pathD(x, z) / 3) * 0.14;
  };
  const NN = 170;
  const S = 150;
  const g = new THREE.PlaneGeometry(S, S, NN, NN).rotateX(-Math.PI / 2);
  const pa = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) pa.setY(i, H(pa.getX(i), pa.getZ(i)));
  g.computeVertexNormals();
  const F = new N.Forest(root, r, tier, { models: 16 });
  const sp = (['mango', 'rubber', 'ipe', 'acai', 'oak', 'eucalyptus'] as const).map((k) => F.species({ kind: KINDS[k][0], h: KINDS[k][1] }, 2));
  let s = 11;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const bag = [0, 0, 0, 1, 1, 2, 3, 3, 4, 4, 5];
  const nrmAt = (x: number, z: number) => new THREE.Vector3(H(x - 0.4, z) - H(x + 0.4, z), 0.8, H(x, z - 0.4) - H(x, z + 0.4)).normalize();
  for (let i = 0, n = 0; i < 4000 && n < 330; i++) {
    const x = (R() - 0.5) * S * 0.96;
    const z = (R() - 0.5) * S * 0.96;
    if (pathD(x, z) < 4 || Math.hypot(x, z - 8) < 10 || N.vnoise2(x * 0.04, z * 0.04, 3) < 0.3) continue;
    if (F.trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
    F.plant(sp[bag[Math.floor(R() * bag.length)]], x, H(x, z) - 0.05, z);
    n++;
  }
  const shade = (x: number, z: number) => Math.min(1, F.trunks.reduce((a, t) => a + Math.max(0, 1 - Math.hypot(t.x - x, t.z - z) / 5), 0));
  const sa = N.splatAttributes(g, pa.count);
  const col = new Float32Array(pa.count * 3);
  const w = new Float32Array(12);
  const c = new THREE.Color();
  const na = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i);
    const z = pa.getZ(i);
    N.naturalSplat(w, x, z, { slope: 1 - na.getY(i), shade: shade(x, z), path: Math.max(0, 1.25 - pathD(x, z) / 2.1), wet: 0.3 });
    N.setSplat(sa, i, w);
    c.set('#5f7a34').lerp(new THREE.Color('#7a5c3c'), Math.min(1, w[N.TL.dirt] + w[N.TL.forestFloor] + w[N.TL.mud])).lerp(new THREE.Color('#8c8880'), w[N.TL.stone]);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const gm = new THREE.Mesh(g, N.terrainMaterial({ tier }));
  gm.receiveShadow = true;
  root.add(gm);
  const P = { bush: F.prop(N.natureBush(3), N.natureBush(3, 1)), bush2: F.prop(N.natureBush(4), N.natureBush(4, 1)), fern: F.prop(N.natureFern(9), N.natureFern(9, 1), 14), rock: F.prop(N.natureBoulder(3), N.natureBoulder(3, { lod: 1 })), log: F.prop(N.natureLog(), N.natureLog(3.2, 0.24, 2, 1)), ban: F.prop(N.natureBanana(), N.natureBanana(2.6, 3, 1)), tuft: F.prop(N.natureTuft('#5a7a30', '#a8b060', 9, 0.9), null, 12), fl: F.prop(N.natureFlowers(5), null, 14) };
  const anc: [number, number, number][] = F.trunks.map((t) => [t.x, t.z, t.r]);
  const put = (k: keyof typeof P, n: number, s0: number, s1: number, cols: string[], ok: (x: number, z: number) => boolean, a = 0, sink = 0) => {
    for (let i = 0, q = 0; i < n * 30 && q < n; i++) {
      const x = (R() - 0.5) * 90;
      const z = (R() - 0.5) * 90;
      if (pathD(x, z) < 2.6 || !ok(x, z)) continue;
      const sc2 = s0 + R() * (s1 - s0);
      F.place(P[k], x, H(x, z) - sink * sc2, z, sc2, R() * 6.28, c.set(cols[Math.floor(R() * cols.length)]), nrmAt(x, z));
      if (a) anc.push([x, z, a * sc2]);
      q++;
    }
  };
  const near = (x: number, z: number) => shade(x, z) > 0.35;
  put('bush', 90, 0.7, 1.5, ['#4f7a34', '#5f8a3a', '#48702f'], near);
  put('bush2', 60, 0.7, 1.4, ['#587f36', '#6a8f40'], () => true);
  put('fern', 220, 0.8, 1.4, ['#4f8436', '#5f9040'], near);
  put('rock', 46, 0.25, 1.1, ['#a8a49a', '#98948c', '#b0a898'], () => true, 0.95, 0.1);
  put('log', 9, 0.8, 1.3, ['#ffffff'], near);
  put('ban', 16, 0.8, 1.2, ['#ffffff'], near, 0.12);
  put('tuft', 160, 0.6, 1.3, ['#ffffff'], (x, z) => !near(x, z));
  put('fl', 60, 0.8, 1.3, ['#ffffff', '#f0d060', '#d8a0d0'], (x, z) => !near(x, z));
  const gr = new N.GrassField(root, { height: H, cell: (x, z, o) => {
    N.naturalSplat(w, x, z, { slope: 1 - nrmAt(x, z).y, shade: shade(x, z), path: Math.max(0, 1.25 - pathD(x, z) / 2.1), wet: 0.3 });
    c.set('#5f7a34').lerp(new THREE.Color('#8a8046'), w[N.TL.dryGrass] * 0.8);
    o[0] = c.r; o[1] = c.g; o[2] = c.b; o[3] = 1;
    return w[N.TL.grass] + w[N.TL.dryGrass] * 0.8 + w[N.TL.forestFloor] * 0.25;
  } }, N.natureQ(tier).grass ?? null);
  gr.setAnchors(anc);
  F.ready();
  return (C = { root, F, gr, h: H });
}
const api = {
  /** cena completa: chão misturado, caminho, mata, moita, pedra, tronco caído, capim */
  cena(px = 1, pz = 16, tx = -3, ty = 2.2, tz = -8, withTruck = false, push = false): Record<string, number> {
    clear();
    const q = scene();
    ground.visible = false;
    stage.add(q.root);
    if (withTruck && truck) {
      truck.position.set(-0.5, q.h(-0.5, 3) + 1, 3);
      truck.rotation.y = 0.5;
      stage.add(truck);
    }
    cam.fov = 58;
    cam.updateProjectionMatrix();
    cam.position.set(px, q.h(px, pz) + 1.7, pz);
    focus.set(tx, ty, tz);
    cam.lookAt(focus);
    N.setNaturePush(0, tx, q.h(tx, tz), tz, push ? 1.4 : 0);
    for (let i = 0; i < 160; i++) q.gr.update(px, cam.position.y, pz);
    q.F.field.invalidate();
    q.F.update(cam, 1);
    const i = render(34);
    ground.visible = true;
    return { ...i, malhas: q.F.field.stats.calls, tMata: q.F.field.stats.tris, cpu: q.F.field.stats.ms };
  },
  /** plantas baixas lado a lado, de perto */
  baixas(): Record<string, number> {
    clear();
    const L: [THREE.BufferGeometry, string][] = [[N.natureBush(3), '#4f7a34'], [N.natureBush(4), '#5f8a3a'], [N.natureBush(5), '#48702f'], [N.natureBerryBush('#c02a3a'), '#ffffff'], [N.natureFern(9), '#4f8436'], [N.natureBanana(), '#ffffff'], [N.natureTuft('#5a7a30', '#a8b060', 9, 0.9), '#ffffff'], [N.natureTuft('#5a7a30', '#a8b060', 11, 0.95, '#d8c8a0'), '#ffffff'], [N.natureFlowers(5), '#ffffff'], [N.natureBoulder(3), '#a8a49a'], [N.natureBoulder(7, { mossK: 0 }), '#a8a49a'], [N.natureRock(4), '#a8a49a'], [N.natureLog(), '#ffffff'], [N.natureVine(), '#ffffff']];
    const lm = N.natureMat({ amp: 0.02, y0: 0.15, rustle: 0.012, wrap: 0.4, tintGray: true });
    L.forEach(([g, cl], i) => {
      const m = new THREE.InstancedMesh(g, lm, 1);
      m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(((i % 5) - 2) * 2.7, i === 13 ? 2.2 : 0, 2 - Math.floor(i / 5) * 3.4));
      m.setColorAt(0, new THREE.Color(cl));
      m.castShadow = m.receiveShadow = true;
      stage.add(m);
    });
    cam.fov = 50;
    cam.updateProjectionMatrix();
    cam.position.set(0, 4.2, 9.5);
    focus.set(0, 0.4, -1.4);
    cam.lookAt(focus);
    return render(9);
  },
  kinds: Object.keys(KINDS),
  /** o atlas cru, para conferir folha e casca */
  atlas(normal = false): void {
    const a = N.natureAtlas();
    const t = (normal ? a.normal : a.map)!;
    clear();
    const im = t.image as { data: Uint8Array; width: number; height: number };
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const x = c.getContext('2d')!;
    x.putImageData(new ImageData(new Uint8ClampedArray(im.data), im.width, im.height), 0, 0);
    c.id = 'atlas';
    c.style.cssText = 'position:absolute;left:0;top:0;background:#5a7a9a;z-index:9';
    document.body.appendChild(c);
  },
  /** uma espécie: view 'inteira' | 'olhos' | 'tronco' | 'copa' | 'longe' */
  one(k: string, view: string, detail: 0 | 1 | 2 = 0, seed = 3, withTruck = false): { calls: number; tris: number } {
    clear();
    const h = KINDS[k][1];
    tree(k, detail, seed, 0, 0);
    if (withTruck && truck) {
      truck.position.set(-h * 0.55 - 2, 1, 2);
      truck.rotation.y = 0.9;
      stage.add(truck);
    }
    cam.fov = 50;
    if (view === 'inteira') {
      focus.set(0, h * 0.48, 0);
      cam.position.set(h * 0.25, h * 0.35, h * 1.62);
    } else if (view === 'olhos') {
      focus.set(0, h * 0.42, 0);
      cam.position.set(1, 1.65, Math.max(5, h * 0.62));
    } else if (view === 'tronco') {
      focus.set(0, 0.9, 0);
      cam.position.set(1.2, 1.5, 3);
    } else if (view === 'copa') {
      focus.set(0, h * 0.68, 0);
      cam.position.set(h * 0.2, h * 0.62, h * 0.55);
    } else {
      focus.set(0, h * 0.45, 0);
      cam.position.set(6, 3, 70);
      cam.fov = 20;
    }
    cam.updateProjectionMatrix();
    cam.lookAt(focus);
    return render(h * 0.8);
  },
  /** os três níveis lado a lado */
  levels(k: string): { calls: number; tris: number } {
    clear();
    const h = KINDS[k][1];
    for (const d of [0, 1, 2] as const) tree(k, d, 3, (d - 1) * h * 0.85, 0);
    focus.set(0, h * 0.45, 0);
    cam.position.set(0, h * 0.3, h * 1.9);
    cam.fov = 50;
    cam.updateProjectionMatrix();
    cam.lookAt(focus);
    return render(h * 1.6);
  },
  /** mata fechada de n árvores: view 'dentro' | 'cima' | 'longe'; devolve números */
  forest(n = 1000, view = 'dentro', ks = 'mango,rubber,ipe,acai,oak,coconut,eucalyptus,bamboo', withTruck = false): Record<string, number> {
    clear();
    if (F && Fk !== n + ks) {
      F.dispose();
      F = null;
    }
    if (!F) {
      F = new N.Forest(stage, r, tier, { models: 16 });
      Fk = n + ks;
      const t0 = performance.now();
      const sp = ks.split(',').map((k) => F!.species({ kind: KINDS[k][0], h: KINDS[k][1] }, 2));
      const t1 = performance.now();
      const side = Math.sqrt(n) * 6.2;
      let s = 7;
      const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const w = [4, 3, 1, 3, 3, 1, 2, 1];
      const bag = sp.flatMap((q, i) => Array(w[i] ?? 1).fill(q) as number[]);
      for (let i = 0; i < n; i++) {
        const x = (R() - 0.5) * side;
        const z = (R() - 0.5) * side;
        if (Math.hypot(x, z) < 7 || (Math.abs(x) < 4 && z > 0)) continue;
        F.plant(bag[Math.floor(R() * bag.length)], x, 0, z);
      }
      F.ready();
      made = { geo: t1 - t0, foto: F.atlas.ms };
    }
    stage.add(F.field.group);
    if (withTruck && truck) {
      truck.position.set(-1.5, 1, -4);
      truck.rotation.y = 0.9;
      stage.add(truck);
    }
    cam.fov = 55;
    if (view === 'dentro') {
      cam.position.set(0, 1.7, 9);
      focus.set(0, 3, -8);
    } else if (view === 'cima') {
      cam.position.set(20, 48, 90);
      focus.set(0, 0, -20);
    } else {
      cam.position.set(0, 6, 190);
      focus.set(0, 8, 0);
    }
    cam.updateProjectionMatrix();
    cam.lookAt(focus);
    F.field.invalidate();
    F.update(cam, 1);
    const i = render(40);
    return { ...i, ...F.field.stats, ...made };
  },
  /**
   * Entrar no jogo e teleportar, quadro a quadro (só a mata, com o corte automático dos jogos).
   * prep: fotos na montagem do mundo; sem prep: pior caso, tudo em fatias com o jogo andando.
   */
  entrada(prep = true, n = 1000): Record<string, unknown> {
    clear();
    F?.dispose();
    F = null;
    const W = new N.Forest(stage, r, tier, { models: 16 }).auto(scene);
    r.info.autoReset = false;
    r.info.reset();
    const t0 = performance.now();
    const sp = ['mango', 'rubber', 'ipe', 'acai', 'oak', 'coconut', 'eucalyptus', 'bamboo'].map((k) => W.species({ kind: KINDS[k][0], h: KINDS[k][1] }, 2));
    let q = 7;
    const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
    const side = Math.sqrt(n) * 6.2;
    for (let i = 0; i < n; i++) W.plant(sp[Math.floor(R() * sp.length)], (R() - 0.5) * side, 0, (R() - 0.5) * side);
    if (prep) W.ready();
    const row = () => [r.info.render.calls, Math.round(r.info.render.triangles / 1000)].join('/');
    const out: Record<string, unknown> = { montagem: row(), ms: Math.round(performance.now() - t0) };
    cam.fov = 55;
    cam.updateProjectionMatrix();
    const run = (name: string, x: number, y: number, z: number, tx: number, tz: number) => {
      cam.position.set(x, y, z);
      cam.lookAt(tx, 4, tz);
      const v: string[] = [];
      let max = 0;
      for (let f = 1; f <= 60; f++) {
        r.info.reset();
        r.render(scene, cam);
        max = Math.max(max, r.info.render.triangles);
        if ([1, 3, 10, 20, 60].includes(f)) v.push(row());
      }
      out[name] = v.join(' ') + ' max ' + Math.round(max / 1000);
    };
    run('entrada', 0, 1.7, 9, 0, -8);
    run('teleporte', 70, 1.7, -60, 0, 0);
    run('de_cima', -60, 40, 90, 0, 0);
    out['fotosPendentes'] = W.atlas.pending;
    r.info.autoReset = true;
    W.dispose();
    return out;
  },
  impostor(k: string): void {
    // o atlas de fotos como imagem
    const a = F!.atlas.color;
    const px = new Uint8Array(a.width * a.height * 4);
    r.readRenderTargetPixels(a, 0, 0, a.width, a.height, px);
    const c = document.createElement('canvas');
    c.width = a.width;
    c.height = a.height;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), a.width, a.height), 0, 0);
    c.style.cssText = 'position:absolute;left:0;top:0;background:#5a7a9a;z-index:9;width:1024px';
    document.body.appendChild(c);
    void k;
  },
  /** quadro q (0..3) da chegada numa árvore: a troca de nível no meio */
  approach(k: string, dist: number, dt: number): Record<string, number> {
    if (!A) {
      clear();
      A = new N.Forest(stage, r, tier, { models: 4 });
      A.plant(A.species({ kind: KINDS[k][0], h: KINDS[k][1] }, 1), 0, 0, 0, { s: 1, rot: 0.4, lean: 0 });
      A.ready();
    }
    cam.fov = 50;
    cam.updateProjectionMatrix();
    cam.position.set(1, 1.7, dist);
    focus.set(0, KINDS[k][1] * 0.45, 0);
    cam.lookAt(focus);
    A.update(cam, dt);
    return { ...render(14), ...A.field.stats, nivel: A.field.levelOf(0) };
  },
  endApproach(): void {
    A?.dispose();
    A = null;
  },
  tri(): string[] {
    return Object.keys(KINDS).map((k) => k + ' ' + ([0, 1, 2] as const).map((d) => N.natureTree({ kind: KINDS[k][0], h: KINDS[k][1], seed: 3, detail: d }).index!.count / 3).join('/'));
  },
};
void loadTruck().then(() => ((window as never as { __n: unknown }).__n = api));
