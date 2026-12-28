/* ============================================================
 *  NOITES — modelos dos itens (chão, mão e figurinha da barra: um modelo só).
 *  Uma malha com cor por vértice por item; y=0 é a base. Ferramentas: cabo no eixo y,
 *  fio do machado em +x, feixe da lanterna em +z.
 * ============================================================ */
import * as THREE from 'three';
import { axe } from '../../3d/model/camp';
import * as food from '../../3d/model/food';
import { geom, type Mb } from '../../3d/model/mb';
import { bevelBox, extrudeShape, lathe, mergeColored, rockGeometry, tube } from '../../3d/gfx/procgeo';
import { barkLog } from '../../3d/common/log';
import { ITEM } from './data';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4();
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

/** junta peças pintadas */
export class Kit {
  private p: { geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }[] = [];
  add(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): this {
    this.p.push({ geo, color, matrix: _m.clone().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)) });
    return this;
  }
  ball(color: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 12): this {
    return this.add(new THREE.SphereGeometry(1, seg, Math.max(6, (seg * 0.7) | 0)), color, x, y, z, 0, 0, 0, rx, ry, rz);
  }
  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, b = 0.02, rx = 0, ry = 0, rz = 0): this {
    return this.add(bevelBox(w, h, d, b), color, x, y, z, rx, ry, rz);
  }
  /** torno: perfil [raio, altura] de baixo para cima */
  turn(color: string, prof: [number, number][], x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 14): this {
    return this.add(lathe(prof, { segments: seg, capTop: true, capBottom: true }), color, x, y, z, rx, ry, rz);
  }
  rod(color: string, pts: [number, number, number][], r: number | ((t: number) => number), radial = 7, steps?: number): this {
    return this.add(tube(pts.map((q) => V(...q)), r, { radial, ...(steps ? { steps } : {}) }), color);
  }
  plate(color: string, outline: [number, number][], d: number, bevel: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    return this.add(extrudeShape(outline, d, { bevel, crease: 40 }), color, x, y, z, rx, ry, rz);
  }
  geo(): THREE.BufferGeometry {
    return mergeColored(this.p);
  }
}

const WOOD = '#9a6236';


const AXES = new Map<string, THREE.BufferGeometry>();
/** machado forjado do módulo de acampamento (cabo em y, fio em +x); `lvl` 1 = visto de longe, na mão dos outros */
export function axeGeo(col: string, lvl: 0 | 1 = 0): THREE.BufferGeometry {
  const k = col + lvl;
  let g = AXES.get(k);
  if (!g) AXES.set(k, (g = geom((b) => axe(b, new THREE.Color(col).getHex()), lvl)));
  return g.clone();
}
/** lanterna: corpo com frisos, botão, cabeça cônica com aro da cor, lente (+z) */
export function lampGeo(col: string): THREE.BufferGeometry {
  const k = new Kit()
    .turn('#39424e', [[0.034, -0.12], [0.044, -0.112], [0.046, 0.1], [0.05, 0.12], [0.078, 0.2], [0.08, 0.225]], 0, 0, 0, Math.PI / 2, 0, 0, 16)
    .turn(mix(col, '#c8901e', 0.35), [[0.083, 0.205], [0.09, 0.212], [0.09, 0.246], [0.083, 0.252]], 0, 0, 0, Math.PI / 2, 0, 0, 16)
    .turn('#fffbe2', [[0.074, 0.25], [0.05, 0.258], [0.001, 0.262]], 0, 0, 0, Math.PI / 2, 0, 0, 16)
    .box('#e2432f', 0, 0.05, 0.05, 0.026, 0.018, 0.045, 0.007);
  for (let i = 0; i < 5; i++) k.turn('#212830', [[0.048, -0.005], [0.05, 0], [0.048, 0.005]], 0, 0, -0.095 + i * 0.026, Math.PI / 2, 0, 0, 14);
  return k.rod('#c9a05a', [[0.03, 0.01, -0.118], [0.045, -0.02, -0.15], [0, -0.045, -0.16], [-0.045, -0.02, -0.15], [-0.03, 0.01, -0.118]], 0.007, 5).geo();
}
/** martelo de travesseiro: almofada com vivo e botão */
export function bonkGeo(col: string): THREE.BufferGeometry {
  return new Kit()
    .rod('#b98650', [[0, -0.03, 0], [0, 0.55, 0]], 0.027, 9)
    .turn('#7a4a28', [[0.033, 0], [0.034, 0.14]], 0, 0.02, 0, 0, 0, 0, 9)
    .ball(col, 0.02, 0.56, 0, 0.2, 0.13, 0.125, 18)
    .add(new THREE.TorusGeometry(1, 0.05, 7, 26), mix(col, '#ffffff', 0.6), 0.02, 0.56, 0, 0, 0, 0, 0.198, 0.128, 0.24)
    .ball('#ffffff', 0.02, 0.56, 0.12, 0.026, 0.026, 0.014, 8)
    .ball('#ffffff', 0.02, 0.56, -0.12, 0.026, 0.026, 0.014, 8)
    .geo();
}
/** tocha: graveto torto, pano amarrado e fogo de figurinha à parte (flame=true) */
export function torchGeo(flame = false): THREE.BufferGeometry {
  const k = new Kit().rod(WOOD, [[0.012, 0, 0], [-0.008, 0.18, 0.004], [0.008, 0.36, 0], [0, 0.5, 0]], (t) => 0.026 + t * 0.012, 8);
  for (let i = 0; i < 4; i++) k.turn(i % 2 ? '#c9a877' : '#ad8a58', [[0.044, -0.022], [0.054, 0], [0.044, 0.024]], 0, 0.42 + i * 0.04, 0, 0.08 * (i % 2 ? 1 : -1), 0, 0.1 * (i % 2 ? -1 : 1), 10);
  k.ball('#2b1a10', 0, 0.575, 0, 0.046, 0.03, 0.046, 9);
  if (flame) {
    k.turn('#ff6a1c', [[0.03, 0], [0.085, 0.07], [0.078, 0.13], [0.04, 0.22], [0.004, 0.31]], 0.004, 0.55, 0, 0, 0, 0, 12);
    k.turn('#ffd23a', [[0.02, 0], [0.056, 0.055], [0.044, 0.12], [0.004, 0.215]], 0.012, 0.555, 0.055, 0, 0, 0, 12);
    k.turn('#fff6c0', [[0.012, 0], [0.032, 0.04], [0.004, 0.12]], 0.014, 0.56, 0.1, 0, 0, 0, 10);
  }
  return k.geo();
}

/** tora deitada em x, centro na origem */
export function logModel(len = 0.8, r = 0.125, seed = 1): THREE.BufferGeometry {
  return barkLog(V(-len / 2, 0, 0), V(len / 2, 0, 0), r, { seed });
}
const bowl = (k: Kit, soup: string) =>
  k.turn('#a5673a', [[0.07, 0], [0.09, 0.012], [0.16, 0.08], [0.185, 0.14], [0.17, 0.142], [0.15, 0.115]], 0, 0, 0, 0, 0, 0, 18).turn(soup, [[0.155, 0.112], [0.1, 0.122], [0.001, 0.124]], 0, 0, 0, 0, 0, 0, 16);
const mug = (k: Kit, col: string, drink: string) =>
  k.turn(col, [[0.08, 0], [0.095, 0.01], [0.1, 0.18], [0.09, 0.182], [0.086, 0.155]], 0, 0, 0, 0, 0, 0, 16).turn(drink, [[0.088, 0.15], [0.001, 0.156]], 0, 0, 0, 0, 0, 0, 14).add(new THREE.TorusGeometry(0.05, 0.014, 7, 14), col, 0.115, 0.095, 0);
const rock = (r: number, seed: number, detail = 1) => rockGeometry({ radius: r, detail, seed, roughness: 0.35, squash: [1.1, 0.8, 1], flat: 0.15 });

/** comida: módulo src/3d/model/food */
const FOOD: Record<string, (b: Mb) => void> = {
  berry: (b) => food.berries(b),
  mush: food.mushroom,
  apple: food.apple,
  carrot: food.carrot,
  pumpkin: food.pumpkin,
  meat: (b) => food.roastMeat(b),
  salad: food.salad,
  skewer: food.skewer,
  roast: food.roastPumpkin,
  tea: (b) => food.mug(b, 0xe9e4d6, 0x9c4a18, false),
  cocoa: (b) => food.mug(b, 0x3f6f8c, 0x4a2412, true),
  stew: food.stew,
  soup: food.soup,
  pie: (b) => food.pie(b),
  feast: food.feast,
  heal: food.balm,
};
const MK: Record<string, (k: Kit, c: string) => Kit> = {
  twig: (k) =>
    k
      .rod('#8a5c34', [[-0.36, 0.04, 0.02], [-0.1, 0.05, -0.02], [0.14, 0.045, 0.02], [0.36, 0.06, -0.01]], (t) => 0.034 - t * 0.014, 6)
      .rod('#7a4e2a', [[0.02, 0.05, 0], [0.12, 0.09, 0.1], [0.2, 0.1, 0.2]], (t) => 0.02 - t * 0.01, 5)
      .rod('#7a4e2a', [[-0.14, 0.05, -0.01], [-0.2, 0.08, -0.12], [-0.2, 0.09, -0.2]], (t) => 0.018 - t * 0.009, 5)
      .ball('#6ab344', 0.22, 0.11, 0.22, 0.06, 0.014, 0.036, 8)
      .ball('#7cc552', 0.36, 0.08, 0, 0.055, 0.014, 0.034, 8),
  stone: (k) => k.add(rock(0.19, 3), '#a3a7ab', 0, 0.12, 0).add(rock(0.1, 8), '#8b9096', 0.17, 0.06, 0.1),
  coal: (k) => k.add(rock(0.16, 5), '#3c3f46', 0, 0.1, 0).add(rock(0.1, 9), '#2b2d33', 0.14, 0.06, 0.08).add(rock(0.08, 11), '#4a4e57', -0.11, 0.05, 0.1),
  scrap: (k) =>
    k
      .add(new THREE.TorusGeometry(0.13, 0.045, 6, 10), '#9aa4af', -0.05, 0.07, 0, Math.PI / 2 - 0.15)
      .box('#b0703c', 0.1, 0.09, 0.06, 0.32, 0.03, 0.12, 0.008, 0.1, 0.7, 0.18)
      .turn('#c3ccd5', [[0.055, 0], [0.055, 0.05], [0.03, 0.05], [0.03, 0]], 0.12, 0.02, -0.12, 0.3, 0, 0, 6),
  fiber: (k) => {
    for (let i = 0; i < 7; i++) k.rod(i % 2 ? '#8fbf4a' : '#6f9f38', [[-0.3, 0.03 + (i % 3) * 0.025, (i - 3) * 0.035], [0, 0.05 + (i % 3) * 0.02, (i - 3) * 0.016], [0.3, 0.03 + ((i + 1) % 3) * 0.03, (i - 3) * 0.042]], (t) => 0.02 * Math.sin(0.4 + t * 2.4), 5, 6);
    return k.turn('#c9a05a', [[0.07, -0.025], [0.076, 0], [0.07, 0.025]], 0, 0.055, 0, 0, 0, Math.PI / 2, 10);
  },
  spark: (k) => k.add(new THREE.OctahedronGeometry(0.17, 0), '#ffe45c', 0, 0.22, 0, 0, 0.4, 0, 0.8, 1.25, 0.8).add(new THREE.OctahedronGeometry(0.08, 0), '#fff6b0', 0.15, 0.1, 0.06, 0, 0, 0.3),
  berry: (k) => {
    for (const [x, y, z] of [[-0.07, 0.075, 0], [0.07, 0.075, 0.03], [0, 0.17, 0.02]] as const) k.ball('#e2335f', x, y, z, 0.082, 0.08, 0.082, 12).ball('#ff9db4', x - 0.03, y + 0.04, z + 0.05, 0.016, 0.016, 0.012, 6);
    return k.rod('#5a8a34', [[0, 0.23, 0.02], [0.01, 0.3, 0.01]], 0.009, 5).ball('#5cb04a', 0.06, 0.29, 0.02, 0.07, 0.014, 0.036, 8).ball('#6cc25a', -0.05, 0.285, 0.02, 0.06, 0.014, 0.034, 8);
  },
  mush: (k) => k.turn('#f3ead6', [[0.045, 0], [0.052, 0.03], [0.038, 0.12], [0.045, 0.19]]).turn('#fbf3e2', [[0.05, 0.17], [0.15, 0.185]]).turn('#d8382f', [[0.165, 0.18], [0.158, 0.215], [0.12, 0.275], [0.06, 0.31], [0.001, 0.32]], 0, 0, 0, 0, 0, 0, 18).ball('#fff', 0.07, 0.285, 0.05, 0.03, 0.014, 0.03, 7).ball('#fff', -0.07, 0.28, 0.06, 0.026, 0.014, 0.026, 7).ball('#fff', 0.01, 0.255, 0.128, 0.024, 0.022, 0.014, 7),
  apple: (k) => k.turn('#dd2f2c', [[0.03, 0.012], [0.09, 0.005], [0.142, 0.08], [0.158, 0.16], [0.13, 0.245], [0.07, 0.272], [0.001, 0.24]], 0, 0, 0, 0, 0, 0, 18).rod('#5b3a20', [[0, 0.24, 0], [0.012, 0.3, 0], [0.03, 0.335, 0]], 0.011, 6).ball('#5cb04a', 0.09, 0.32, 0, 0.066, 0.012, 0.034, 8).ball('#ffb0a2', -0.06, 0.2, 0.118, 0.03, 0.04, 0.012, 7),
  carrot: (k) => {
    k.turn('#f2802a', [[0.004, 0], [0.03, 0.1], [0.055, 0.25], [0.068, 0.37], [0.04, 0.41]], 0.2, 0.07, 0, 0, 0, Math.PI / 2 - 0.05, 12);
    for (let i = 0; i < 3; i++) k.turn('#c9601a', [[0.045 + i * 0.008, -0.003], [0.05 + i * 0.008, 0], [0.045 + i * 0.008, 0.003]], 0.02 - i * 0.07, 0.078, 0, 0, 0, Math.PI / 2, 10);
    for (const a of [-0.5, 0, 0.5]) k.rod('#4fa53e', [[-0.2, 0.085, 0], [-0.29, 0.13, a * 0.12], [-0.38, 0.14, a * 0.3]], (t) => 0.016 - t * 0.004, 5, 5);
    return k;
  },
  pumpkin: (k) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      k.ball(i % 2 ? '#f28a1e' : '#e67c14', Math.cos(a) * 0.12, 0.19, Math.sin(a) * 0.12, 0.13, 0.19, 0.13, 8);
    }
    return k.rod('#5f7a2c', [[0, 0.34, 0], [0.01, 0.42, 0], [0.05, 0.47, 0.01]], (t) => 0.036 - t * 0.012, 6);
  },
  roast: (k) => MK.pumpkin(k, '').turn('#fff0c0', [[0.05, 0.36], [0.06, 0.372], [0.001, 0.376]], 0.02, 0, 0).turn('#7a4a2a', [[0.2, 0], [0.24, 0.02], [0.001, 0.022]], 0, -0.01, 0, 0, 0, 0, 18),
  fuel: (k) => k.box('#cf3a2a', 0, 0.19, 0, 0.32, 0.36, 0.16, 0.025).box('#a82a1e', 0, 0.19, 0.081, 0.2, 0.03, 0.012, 0.004, 0, 0, 0.75).box('#a82a1e', 0, 0.19, 0.081, 0.2, 0.03, 0.012, 0.004, 0, 0, -0.75).rod('#a82a1e', [[-0.1, 0.37, 0], [-0.09, 0.44, 0], [0.04, 0.44, 0], [0.05, 0.37, 0]], 0.014, 6).turn('#f3c73a', [[0.032, 0], [0.032, 0.05]], 0.11, 0.36, 0, 0, 0, -0.5, 10),
  battery: (k) => k.box('#2d3742', 0, 0.11, 0, 0.36, 0.2, 0.2, 0.018).box('#58c94a', 0, 0.215, 0, 0.365, 0.035, 0.205, 0.01).turn('#e2432f', [[0.026, 0], [0.022, 0.04]], -0.11, 0.23, 0, 0, 0, 0, 10).turn('#4a90e8', [[0.026, 0], [0.022, 0.04]], 0.11, 0.23, 0, 0, 0, 0, 10).plate('#ffe45c', [[-0.01, -0.065], [0.05, 0.015], [0.012, 0.015], [0.03, 0.07], [-0.045, -0.01], [-0.004, -0.01]], 0.012, 0.003, 0, 0.115, 0.102),
  sap: (k) => k.turn('#f0a01e', [[0.05, 0.005], [0.1, 0.03], [0.125, 0.1], [0.1, 0.18], [0.045, 0.27], [0.002, 0.36]], 0, 0, 0, 0, 0, 0, 16).ball('#ffe3a0', -0.045, 0.15, 0.09, 0.018, 0.035, 0.012, 7),
  meat: (k) => k.ball('#b8452f', 0.06, 0.13, 0, 0.19, 0.125, 0.14, 14).ball('#e8907a', 0.14, 0.155, 0.05, 0.09, 0.075, 0.08, 10).rod('#f6ecd6', [[-0.08, 0.12, 0], [-0.3, 0.11, 0]], 0.026, 7).ball('#f6ecd6', -0.32, 0.135, 0, 0.042, 0.036, 0.036, 8).ball('#f6ecd6', -0.32, 0.085, 0, 0.042, 0.036, 0.036, 8),
  seed: (k) => k.ball('#c4935a', -0.05, 0.07, 0, 0.06, 0.085, 0.045, 9).ball('#a9763f', 0.07, 0.06, 0.05, 0.055, 0.075, 0.04, 9).ball('#d3a568', 0.03, 0.06, -0.07, 0.05, 0.07, 0.04, 9).rod('#5cb04a', [[-0.05, 0.14, 0], [-0.04, 0.22, 0]], 0.009, 5).ball('#6cc25a', 0.0, 0.23, 0, 0.05, 0.012, 0.026, 7).ball('#6cc25a', -0.09, 0.225, 0, 0.045, 0.012, 0.026, 7),
  salad: (k) => bowl(k, '#8fc75a').ball('#dd2f2c', -0.06, 0.14, 0.03, 0.05, 0.045, 0.05, 10).ball('#e2335f', 0.06, 0.14, 0.05, 0.04, 0.04, 0.04, 9).ball('#6a4ac0', 0.02, 0.14, -0.07, 0.038, 0.038, 0.038, 9).ball('#5cb04a', 0.09, 0.15, -0.04, 0.06, 0.012, 0.035, 8),
  stew: (k) => bowl(k, '#a85a2a').ball('#f2802a', -0.06, 0.128, 0.04, 0.035, 0.024, 0.035, 8).ball('#f3ead6', 0.05, 0.13, 0.05, 0.04, 0.024, 0.03, 8).ball('#5cb04a', 0.02, 0.134, -0.06, 0.03, 0.01, 0.02, 7).rod('#c8d0d8', [[0.08, 0.13, -0.05], [0.24, 0.26, -0.12]], 0.011, 6),
  soup: (k) => bowl(k, '#f2932a').ball('#fff3d6', 0.02, 0.128, 0.02, 0.06, 0.008, 0.03, 9).ball('#5cb04a', -0.07, 0.13, 0.03, 0.022, 0.01, 0.022, 7).rod('#c8d0d8', [[0.08, 0.13, -0.05], [0.24, 0.26, -0.12]], 0.011, 6),
  tea: (k) => mug(k, '#5aa7c9', '#b0602a').ball('#5cb04a', 0, 0.16, 0.02, 0.03, 0.006, 0.018, 7),
  cocoa: (k) => mug(k, '#d8503e', '#5a3018').ball('#fff', -0.03, 0.165, 0.02, 0.028, 0.02, 0.028, 8).ball('#fff', 0.035, 0.165, -0.015, 0.026, 0.02, 0.026, 8),
  skewer: (k) => {
    k.rod('#b98650', [[-0.32, 0.08, 0], [0.32, 0.12, 0]], 0.011, 6);
    for (let i = 0; i < 4; i++) k.ball(i % 2 ? '#e2b07a' : '#c0532e', -0.18 + i * 0.115, 0.09 + i * 0.007, 0, 0.05, 0.062, 0.062, 10);
    return k;
  },
  pie: (k) => {
    k.turn('#c98a4a', [[0.14, 0], [0.19, 0.06], [0.205, 0.085], [0.18, 0.1], [0.001, 0.115]], 0, 0, 0, 0, 0, 0, 20);
    for (const a of [-0.08, 0, 0.08]) k.box('#e8b368', a, 0.112, 0, 0.028, 0.018, 0.33 - Math.abs(a), 0.006).box('#dda254', 0, 0.12, a, 0.33 - Math.abs(a), 0.018, 0.028, 0.006);
    return k;
  },
  feast: (k) => k.turn('#e9e4d8', [[0.12, 0], [0.24, 0.025], [0.25, 0.035], [0.001, 0.03]], 0, 0, 0, 0, 0, 0, 20).ball('#b8602a', 0, 0.12, 0, 0.13, 0.1, 0.11, 14).ball('#c87236', 0.1, 0.1, 0.08, 0.06, 0.045, 0.045, 9).rod('#f6ecd6', [[0.13, 0.1, 0.1], [0.21, 0.12, 0.14]], 0.014, 6).ball('#dd2f2c', -0.16, 0.07, 0.06, 0.045, 0.042, 0.045, 9).ball('#f28a1e', -0.1, 0.07, 0.13, 0.05, 0.042, 0.05, 9).ball('#5cb04a', 0.02, 0.05, 0.17, 0.05, 0.02, 0.03, 8),
  heal: (k) => k.box('#f3ead6', 0, 0.05, 0, 0.42, 0.045, 0.16, 0.02, 0, 0.35).box('#dccaa4', 0, 0.066, 0, 0.15, 0.03, 0.15, 0.01, 0, 0.35).ball('#4fae44', 0, 0.09, 0, 0.055, 0.014, 0.03, 8).ball('#6cc25a', 0.03, 0.093, 0.03, 0.045, 0.012, 0.025, 8),
  flare: (k, c) => k.turn(c, [[0.036, -0.2], [0.042, -0.19], [0.042, 0.13]], 0, 0.06, 0, 0, 0, Math.PI / 2 - 0.35, 12).turn('#f4efe4', [[0.044, -0.06], [0.044, 0.02]], 0, 0.06, 0, 0, 0, Math.PI / 2 - 0.35, 12).turn('#5b3a20', [[0.044, 0.12], [0.044, 0.16], [0.02, 0.19]], 0, 0.06, 0, 0, 0, Math.PI / 2 - 0.35, 12).ball('#ffd84a', -0.21, 0.135, 0, 0.05, 0.05, 0.05, 8),
  bubble: (k, c) => k.ball(c, 0, 0.17, 0, 0.16, 0.16, 0.16, 18).ball('#ffffff', -0.06, 0.24, 0.115, 0.035, 0.026, 0.014, 8).ball('#ffe45c', 0, 0.02, 0, 0.07, 0.02, 0.07, 10),
  orb: (k, c) => k.ball(c, 0, 0.24, 0, 0.15, 0.15, 0.15, 18).ball('#fff', -0.05, 0.31, 0.105, 0.03, 0.022, 0.014, 8).turn('#c99a3a', [[0.11, 0], [0.12, 0.02], [0.06, 0.06], [0.09, 0.115], [0.1, 0.12]], 0, 0, 0, 0, 0, 0, 14),
  scarf: (k, c) => k.add(new THREE.TorusGeometry(0.17, 0.062, 9, 20), c, 0, 0.12, 0, Math.PI / 2 - 0.15).box(c, 0.1, 0.09, 0.2, 0.11, 0.035, 0.26, 0.014, 0.25, 0.2).box('#fff', 0.115, 0.066, 0.26, 0.113, 0.037, 0.035, 0.01, 0.25, 0.2),
  beanie: (k, c) => k.turn(c, [[0.18, 0.08], [0.178, 0.17], [0.13, 0.27], [0.06, 0.32], [0.001, 0.33]], 0, 0, 0, 0, 0, 0, 18).turn(mix(c, '#ffffff', 0.55), [[0.18, 0], [0.2, 0.02], [0.2, 0.08], [0.18, 0.1]], 0, 0, 0, 0, 0, 0, 18).ball('#ffffff', 0, 0.37, 0, 0.06, 0.06, 0.06, 10),
  coat: (k, c) => {
    k.plate(c, [[-0.17, 0], [0.17, 0], [0.16, 0.24], [0.15, 0.36], [0.06, 0.41], [-0.06, 0.41], [-0.15, 0.36], [-0.16, 0.24]], 0.16, 0.04, 0, 0.02).rod(c, [[-0.15, 0.35, 0], [-0.24, 0.24, 0.02], [-0.26, 0.1, 0.04]], 0.058, 9).rod(c, [[0.15, 0.35, 0], [0.24, 0.24, 0.02], [0.26, 0.1, 0.04]], 0.058, 9);
    k.add(new THREE.TorusGeometry(0.085, 0.036, 7, 14), '#fff3dc', 0, 0.42, 0, Math.PI / 2 - 0.25).box('#7a4a20', 0, 0.2, 0.082, 0.014, 0.32, 0.01, 0.003);
    for (let i = 0; i < 3; i++) k.ball('#5b3a20', 0.035, 0.1 + i * 0.09, 0.088, 0.015, 0.015, 0.008, 7);
    return k;
  },
  sack: (k, c) => k.turn(c, [[0.1, 0], [0.19, 0.03], [0.225, 0.14], [0.19, 0.28], [0.09, 0.36], [0.07, 0.385], [0.12, 0.45]], 0, 0, 0, 0, 0, 0, 16).turn('#6a4424', [[0.082, 0.36], [0.094, 0.378], [0.082, 0.396]], 0, 0, 0, 0, 0, 0, 12).box(mix(c, '#3a2412', 0.35), 0.03, 0.16, 0.213, 0.11, 0.1, 0.016, 0.005, -0.12, 0.1),
  boots: (k, c) => {
    for (const x of [-0.1, 0.1]) k.turn(c, [[0.06, 0.05], [0.066, 0.14], [0.075, 0.26]], x, 0, -0.04, 0, 0, 0, 12).ball(c, x, 0.075, 0.045, 0.07, 0.06, 0.12, 12).box('#3a2a1c', x, 0.018, 0.03, 0.14, 0.036, 0.27, 0.014).turn('#fff3dc', [[0.078, 0.23], [0.088, 0.25], [0.078, 0.275]], x, 0, -0.04, 0, 0, 0, 12);
    return k;
  },
  cape: (k, c) => k.plate(c, [[-0.2, 0], [-0.07, 0.03], [0.07, 0], [0.2, 0.03], [0.1, 0.4], [-0.1, 0.4]], 0.05, 0.02).add(new THREE.TorusGeometry(0.09, 0.028, 7, 14), mix(c, '#3a5a1c', 0.4), 0, 0.41, 0, Math.PI / 2).ball('#ffd23a', 0, 0.39, 0.085, 0.032, 0.032, 0.016, 9),
  lantern: (k, c) => {
    k.turn('#8a6a2c', [[0.1, 0], [0.105, 0.045], [0.075, 0.06]]).turn(c, [[0.062, 0.06], [0.08, 0.12], [0.08, 0.2], [0.062, 0.25]]).turn('#8a6a2c', [[0.09, 0.25], [0.09, 0.27], [0.05, 0.33], [0.02, 0.345]]).add(new THREE.TorusGeometry(0.07, 0.01, 6, 16), '#5a4420', 0, 0.37, 0);
    for (let i = 0; i < 4; i++) k.rod('#8a6a2c', [[Math.cos(i * 1.57) * 0.09, 0.04, Math.sin(i * 1.57) * 0.09], [Math.cos(i * 1.57) * 0.085, 0.26, Math.sin(i * 1.57) * 0.085]], 0.008, 5);
    return k;
  },
  ring: (k) => {
    for (let i = 0; i < 8; i++) k.add(rock(0.09, i + 2), i % 2 ? '#a3a7ab' : '#8b9096', Math.cos(i * 0.785) * 0.2, 0.05, Math.sin(i * 0.785) * 0.2);
    return k;
  },
  bellows: (k) => k.plate('#a5673a', [[-0.22, 0], [-0.12, -0.12], [0.08, -0.11], [0.2, 0], [0.08, 0.11], [-0.12, 0.12]], 0.03, 0.008, 0, 0.12, 0.05, -1.2).plate('#a5673a', [[-0.22, 0], [-0.12, -0.12], [0.08, -0.11], [0.2, 0], [0.08, 0.11], [-0.12, 0.12]], 0.03, 0.008, 0, 0.06, 0, -1.57).plate('#6a3a20', [[-0.18, 0], [-0.1, -0.1], [0.07, -0.09], [0.17, 0], [0.07, 0.09], [-0.1, 0.1]], 0.07, 0.02, 0, 0.09, 0.02, -1.4).rod('#8b939c', [[0.17, 0.08, 0.01], [0.32, 0.07, 0.01]], (t) => 0.03 - t * 0.016, 8),
  bigfire: (k) => {
    for (let i = 0; i < 5; i++) k.rod('#7d5230', [[Math.cos(i * 1.256) * 0.2, 0.03, Math.sin(i * 1.256) * 0.2], [Math.cos(i * 1.256) * 0.02, 0.2, Math.sin(i * 1.256) * 0.02]], 0.032, 7);
    return k.turn('#ff6a1c', [[0.05, 0.08], [0.13, 0.17], [0.1, 0.28], [0.04, 0.42], [0.002, 0.52]], 0, 0, 0, 0, 0, 0, 14).turn('#ffd23a', [[0.03, 0], [0.08, 0.08], [0.05, 0.17], [0.002, 0.28]], 0.01, 0.12, 0.085, 0, 0, 0, 12);
  },
  compass: (k) => k.turn('#c99a3a', [[0.17, 0], [0.18, 0.02], [0.18, 0.05], [0.16, 0.06]], 0, 0.17, -0.02, 1.15, 0, 0, 22).turn('#fbf6ea', [[0.158, 0.05], [0.001, 0.052]], 0, 0.17, -0.02, 1.15, 0, 0, 22).plate('#e2432f', [[-0.026, 0], [0.026, 0], [0, 0.12]], 0.01, 0.003, 0, 0.196, 0.036, -0.42, 0, -0.5).plate('#4a5a6a', [[0.026, 0], [-0.026, 0], [0, -0.12]], 0.01, 0.003, 0, 0.196, 0.036, -0.42, 0, -0.5),
};
/** modelo do item; null = este item é uma construção (use structModel) */
export function itemModel(id: string): THREE.BufferGeometry | null {
  const d = ITEM[id];
  if (id === 'wood') return logModel(0.8, 0.125).translate(0, 0.13, 0) as THREE.BufferGeometry;
  if (d?.axe) return axeGeo(d.col).translate(0, 0.05, 0) as THREE.BufferGeometry;
  if (d?.lamp) return lampGeo(d.col).translate(0, 0.1, 0) as THREE.BufferGeometry;
  if (d?.bonk) return bonkGeo(d.col).translate(0, 0.05, 0) as THREE.BufferGeometry;
  if (id === 'torch') return torchGeo().rotateZ(-Math.PI / 2 + 0.06).translate(-0.28, 0.06, 0) as THREE.BufferGeometry;
  if (FOOD[id]) return geom(FOOD[id]);
  const key = d?.wear?.slots ? 'sack' : d?.icon === 'boots' ? 'boots' : d?.icon === 'flare' ? 'flare' : id;
  const f = MK[key];
  return f ? f(new Kit(), d?.col ?? '#ffffff').geo() : null;
}
/** o que vai na figurinha: ferramentas inclinadas como na mão, tocha acesa */
export function itemPose(id: string): { geo: THREE.BufferGeometry; rot: [number, number, number] } | null {
  const d = ITEM[id];
  if (d?.axe) return { geo: axeGeo(d.col), rot: [0, -0.35, -0.6] };
  if (d?.bonk) return { geo: bonkGeo(d.col), rot: [0, -0.3, -0.55] };
  if (d?.lamp) return { geo: lampGeo(d.col), rot: [-0.45, 0.95, 0] };
  if (id === 'torch') return { geo: torchGeo(true), rot: [0, 0, -0.35] };
  const g = itemModel(id);
  return g ? { geo: g, rot: [0, 0, 0] } : null;
}
