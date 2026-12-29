/* Vitrine dos bichos por molde: cada espécie do Mundo no desenho de verdade (lote, shader e níveis do jogo). */
import * as THREE from 'three';
import { ALL_MOBS } from '../../src/games/floresta/world/content/mobs/registry';
import { MobRenderer, mobTime, type Pose } from '../../src/games/floresta/world/content/mobs/render';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.append(r.domElement);
const sc = new THREE.Scene();
sc.background = new THREE.Color('#a9c9dc');
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.position.set(4, 7, 5);
sc.add(new THREE.HemisphereLight(0xcfe4ff, 0x7a6a50, 1.5), sun);
const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8c9a62' }));
sc.add(g);
const tier = +(new URLSearchParams(location.search).get('tier') ?? 2) as 0 | 1 | 2 | 3;
const R = new MobRenderer(sc, r, ALL_MOBS, tier);
const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 400);
const pose = (o: Partial<Pose>): Pose => ({ cycle: 0.9, gait: 0, sleep: 0, flash: 0, neck: 0, flap: 0, swim: 0, lunge: 0, ghost: 0, squash: 0, headYaw: 0.25, seed: 0.3, ...o });
/** folha de espécies: uma célula por bicho. nivel 0 perto, 1 médio, 2 cartaz */
async function folha(ids: string[], cols: number, w: number, h: number, o: { yaw?: number; pitch?: number; nivel?: number; p?: Partial<Pose>; velho?: boolean; t?: number } = {}): Promise<{ png: string; info: string[] }> {
  const L = ids.map((id) => ALL_MOBS.findIndex((d) => d.id === id));
  if (!o.velho) await Promise.all(L.map((i) => R.want(i)));
  const rows = Math.ceil(L.length / cols);
  r.setPixelRatio(1);
  r.setSize(cols * w, rows * h);
  r.setScissorTest(true);
  mobTime.value = o.t ?? 1.2;
  const info: string[] = [];
  L.forEach((sp, k) => {
    const d = ALL_MOBS[sp];
    const H = Math.max(R.models[sp].height, R.models[sp].halfW * 1.3, d.plan.body[2] * 1.4);
    const yaw = o.yaw ?? 0.75;
    const D = H * 2.75;
    cam.aspect = w / h;
    cam.position.set(Math.sin(yaw) * D, R.models[sp].height * 0.5 + D * (o.pitch ?? 0.2), Math.cos(yaw) * D);
    cam.lookAt(0, R.models[sp].height * 0.47, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const x = (k % cols) * w;
    const y = (rows - 1 - Math.floor(k / cols)) * h;
    r.setViewport(x, y, w, h);
    r.setScissor(x, y, w, h);
    const eye = new THREE.PerspectiveCamera();
    if (o.nivel === 1) eye.position.set(0, 0, 900);
    eye.updateMatrixWorld();
    R.begin(eye);
    if (o.nivel === 2) R.pushFar(sp, 0, 0, 0, 1, false);
    else R.pushNear(sp, 0, 0, 0, 0, 1, pose(o.p ?? {}));
    R.pushShadow(0, 0, 0, R.models[sp].halfW * 0.9);
    R.end();
    r.render(sc, cam);
    info.push(`${d.id} ${R.stats.tris}`);
  });
  r.setScissorTest(false);
  return { png: r.domElement.toDataURL('image/jpeg', 0.92), info };
}
Object.assign(window, { __m: { folha, ids: (k: string) => ALL_MOBS.filter((d) => d.kind === k).map((d) => d.id) } });
