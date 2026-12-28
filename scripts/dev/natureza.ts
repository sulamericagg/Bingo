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
const api = {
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
