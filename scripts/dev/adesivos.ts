/* Adesivos (dev): folhas da biblioteca e o caminhão por trás, sem abrir o jogo. Usada por scripts/dev/adesivos-fotos.mjs */
import * as THREE from 'three';
import { setLod } from '../../src/3d/model/level';
import { buildHauler } from '../../src/3d/vehicle/custom/hauler';
import { LOOK_GOLD, type TruckLook } from '../../src/3d/vehicle/custom/look';
import * as data from '../../src/3d/vehicle/skin/data';
import { box, paint, ready } from '../../src/3d/vehicle/skin/draw';
import * as guard from '../../src/3d/vehicle/skin/guard';
import * as lib from '../../src/3d/vehicle/skin/lib';
import { usage } from '../../src/3d/vehicle/skin/tex';
import { dressCart } from '../../src/games/ouro/skin/cart';
import { PACKS, RATIO } from '../../src/games/ouro/skin/packs';
import { buildGrain, buildLowboy } from '../../src/games/garimpo/models/trailers';

const { layer } = data;
type L = data.Layer;
const q = new URLSearchParams(location.search);
setLod(q.get('leve') ? 1 : 0);
/** folha: uma célula por conjunto de camadas */
async function sheet(cells: L[][], cols: number, cw: number, ch: number, bg = '#5b6470'): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = cols * cw;
  c.height = Math.ceil(cells.length / cols) * ch;
  const x = c.getContext('2d')!;
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  for (const l of cells) await ready(l);
  cells.forEach((l, i) => {
    x.save();
    x.translate((i % cols) * cw + 3, Math.floor(i / cols) * ch + 3);
    x.beginPath();
    x.rect(0, 0, cw - 6, ch - 6);
    x.clip();
    paint(x, cw - 6, ch - 6, l);
    x.restore();
  });
  return c;
}
let R: THREE.WebGLRenderer;
let sc: THREE.Scene;
let truck: ReturnType<typeof buildHauler>;
let cart: ReturnType<typeof buildGrain>;
let low: ReturnType<typeof buildLowboy>;
function world(): void {
  if (R) return;
  R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.shadowMap.enabled = true;
  document.body.appendChild(R.domElement);
  sc = new THREE.Scene();
  sc.background = new THREE.Color(0x9fc3e2);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3);
  sun.position.set(5, 9, -9);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.9 }));
  g.rotation.x = -Math.PI / 2;
  sc.add(new THREE.HemisphereLight(0xdcecff, 0x8a7a66, 1.8), sun, g);
  truck = buildHauler(LOOK_GOLD);
  sc.add(truck.root);
}
const cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 200);
const api = {
  data, guard, lib, box, layer, usage, sheet, THREE, PACKS, RATIO,
  get truck() { return truck; },
  /** foto do caminhão com o código dado; from/to/fov da câmera; carreta opcional */
  /** troca de visual para as fotos: a.over = { chassis: 'bicudo' } */
  over: {} as Partial<TruckLook>,
  /** a.wind = velocidade (m/s) do balanço do para-barro; a.low = prancha no lugar da graneleira */
  wind: -1,
  low: false,
  shot(code: string, from: number[], to: number[], fov = 34, W = 1600, H = 900, withCart = false, dirt = 0) {
    world();
    truck.apply({ ...LOOK_GOLD, ...api.over, skin: code });
    truck.paint.grime(dirt);
    if (withCart && !cart) {
      cart = buildGrain(10.5, true, 3);
      cart.root.position.set(0, 0, 0.35 - 10.5);
      sc.add(cart.root);
    }
    if (withCart && api.low && !low) {
      low = buildLowboy(10.5);
      low.root.position.set(0, 0, 0.35 - 10.5);
      sc.add(low.root);
    }
    if (low) {
      low.root.visible = withCart && api.low;
      low.root.userData.k = dressCart(low.root, code, low.root.userData.k, 0, true);
    }
    const blow = (k: { sway(dt: number, v?: number): void }) => {
      if (api.wind >= 0) for (let i = 0; i < 90; i++) k.sway(1 / 30, api.wind);
    };
    blow(truck.skins);
    if (low) blow(low.root.userData.k);
    if (cart) {
      cart.root.visible = withCart && !api.low;
      const k = dressCart(cart.root, code, cart.root.userData.k);
      cart.root.userData.k = k;
      k.grime(dirt);
      blow(k);
    }
    R.setSize(W, H);
    cam.aspect = W / H;
    cam.fov = fov;
    cam.position.fromArray(from);
    cam.lookAt(to[0], to[1], to[2]);
    cam.updateProjectionMatrix();
    R.render(sc, cam);
    return R.domElement;
  },
};
export type Api = typeof api;
(window as unknown as { __a: Api }).__a = api;
