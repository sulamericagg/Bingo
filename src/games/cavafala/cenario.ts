/* ============================================================
 *  CAVA & FALA — o que enfeita o mundo: árvores por bioma, pedras,
 *  flores e capim ao vento (tudo InstancedMesh por quadrante), água
 *  com fundo raso e espuma na beira, cachoeiras, lava, marcos
 *  (árvore gigante, barco encalhado, ruínas) e baús para descobrir.
 *  Cavou o chão embaixo? A planta cai.
 * ============================================================ */
import * as THREE from 'three';
import { GeoBuilder } from '../../3d/common/geo';
import type { Theme } from './data';
import { AGUA, Bio, type Mundo } from './mundo';
import { clamp, rng } from './noise';
import { OBox, type Postes } from './phys';
import type { Terrain } from './terrain';

type Planta = 'redonda' | 'pinho' | 'pinhoNeve' | 'palma' | 'cogumelo' | 'cacto' | 'cerejeira' | 'seca' | 'cristal' | 'gelo' | 'pedra' | 'arbusto' | 'flor' | 'capim' | 'nenufar';

/** tronco (raio do colisor, altura) — 0 = atravessa */
const TRONCO: Partial<Record<Planta, [number, number]>> = {
  redonda: [0.24, 2.4],
  pinho: [0.22, 3],
  pinhoNeve: [0.22, 3],
  palma: [0.2, 3.4],
  cogumelo: [0.32, 2.2],
  cacto: [0.32, 2.2],
  cerejeira: [0.24, 2.2],
  seca: [0.2, 2.2],
  cristal: [0.5, 1.4],
  gelo: [0.5, 2],
  pedra: [0.72, 0.8],
};

/** GeoBuilder converte a cor duas vezes: volta uma */
function pronta(b: GeoBuilder): THREE.BufferGeometry {
  const g = b.build();
  const a = (g.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;
  const c = new THREE.Color();
  for (let i = 0; i < a.length; i += 3) {
    c.setRGB(a[i], a[i + 1], a[i + 2]).convertLinearToSRGB();
    a[i] = c.r;
    a[i + 1] = c.g;
    a[i + 2] = c.b;
  }
  return g;
}

/** bola de folhas: icosaedro com calombos */
function folhas(b: GeoBuilder, r: number, x: number, y: number, z: number, col: string, seed: number, det = 1, sy = 0.86): void {
  const g = new THREE.IcosahedronGeometry(r, det);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const n = Math.sin(v.x * 5.1 / r + seed) * Math.cos(v.y * 4.3 / r + seed * 1.7) * Math.sin(v.z * 4.7 / r + seed * 0.6);
    v.multiplyScalar(1 + n * 0.16);
    p.setXYZ(i, v.x, v.y * sy, v.z);
  }
  g.computeVertexNormals();
  b.geo(g, col, x, y, z);
}

function planta(k: Planta, th: Theme, lite: boolean): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.jitter = 0.12;
  const det = lite ? 0 : 1;
  const T1 = '#8a5a3a',
    T2 = '#6e452b';
  switch (k) {
    case 'redonda':
      b.cyl(0.13, 0.24, 1.9, 0, 0.9, 0, T1, 7).cyl(0.06, 0.1, 0.9, 0.36, 1.75, 0.05, T2, 5, 0, -0.8);
      folhas(b, 1.02, 0, 2.55, 0, '#5cbf57', 1, det);
      folhas(b, 0.72, 0.72, 2.2, 0.22, '#4eae4c', 2, det);
      folhas(b, 0.68, -0.62, 2.3, -0.3, '#54b651', 3, det);
      folhas(b, 0.6, 0.05, 3.2, 0.12, '#76d468', 4, det);
      break;
    case 'cerejeira':
      b.cyl(0.12, 0.23, 1.7, 0, 0.85, 0, '#6a4436', 7).cyl(0.06, 0.1, 1, -0.4, 1.65, 0, '#6a4436', 5, 0, 0.8);
      folhas(b, 0.95, 0.1, 2.35, 0, '#ff9ecb', 5, det, 0.75);
      folhas(b, 0.7, -0.8, 2.15, 0.15, '#ff86bd', 6, det, 0.75);
      folhas(b, 0.65, 0.75, 2.05, -0.3, '#ffb4d8', 7, det, 0.75);
      folhas(b, 0.55, 0, 2.95, 0.1, '#ffd0e6', 8, det, 0.75);
      break;
    case 'pinho':
    case 'pinhoNeve': {
      b.cyl(0.12, 0.2, 1.1, 0, 0.5, 0, T2, 7);
      const n = lite ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const R = 1.25 - f * 0.8,
          h = 1.25 - f * 0.25,
          y = 1.35 + f * 2.1;
        b.cyl(0.05, R, h, 0, y, 0, i % 2 ? '#37865a' : '#2f7a50', 9);
        if (k === 'pinhoNeve') b.cyl(0.03, R * 0.8, h * 0.62, 0, y + h * 0.23, 0, '#f7fbff', 9);
      }
      break;
    }
    case 'palma': {
      b.bevel = 0;
      for (let i = 0; i < 5; i++) b.cyl(0.13 - i * 0.012, 0.16 - i * 0.012, 0.74, 0.03 * i * i, 0.35 + i * 0.68, 0, i % 2 ? '#a9764a' : '#97683f', 7, 0, -0.07 * i);
      const tx = 0.5,
        ty = 3.38;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        // folha em 3 lances que caem
        for (let s = 0; s < 3; s++) {
          const d = 0.38 + s * 0.52;
          b.sharp(0.58, 0.035, 0.44 - s * 0.1, tx + Math.cos(a) * d, ty + 0.12 - s * s * 0.17, Math.sin(a) * d, s === 2 ? '#5fc45a' : '#46a94e', -a, 0, -0.12 - s * 0.34);
        }
      }
      b.sph(0.13, tx + 0.12, ty - 0.1, 0.1, '#7a4a2a', 1, 1, 1, 7).sph(0.13, tx - 0.1, ty - 0.12, -0.08, '#7a4a2a', 1, 1, 1, 7);
      break;
    }
    case 'cogumelo': {
      const c = th.id === 'caverna' ? '#ff6aa8' : '#e8504a';
      b.lathe([[0.34, 0], [0.24, 0.5], [0.2, 1.2], [0.26, 1.7]], 0, 0, 0, '#fff0e0', 10);
      b.lathe([[0.2, 1.62], [1.05, 1.5], [1.18, 1.72], [0.9, 2.2], [0.45, 2.5], [0, 2.58]], 0, 0, 0, c, lite ? 9 : 14);
      for (const [x, y, z, r] of [[0.55, 2.28, 0.4, 0.15], [-0.62, 2.22, 0.25, 0.17], [0.1, 2.5, -0.35, 0.14], [-0.15, 2.18, -0.88, 0.12], [0.9, 1.98, -0.3, 0.12]]) b.sph(r, x, y, z, '#fff6ea', 1, 0.5, 1, 5);
      break;
    }
    case 'cacto':
      b.rcyl(0.28, 2.2, 0, 1.1, 0, '#4a9a58', 9, 0.24);
      b.rcyl(0.17, 0.6, 0.46, 1.1, 0, '#55a862', 8, 0.15, 0, 1.35).rcyl(0.17, 0.95, 0.72, 1.5, 0, '#55a862', 8, 0.15);
      b.rcyl(0.15, 0.5, -0.42, 0.85, 0, '#55a862', 8, 0.13, 0, 1.35).rcyl(0.15, 0.7, -0.62, 1.15, 0, '#55a862', 8, 0.13);
      b.sph(0.13, 0, 2.28, 0, '#ff7ab0', 1.2, 0.7, 1.2, 7).sph(0.09, 0.72, 2.02, 0, '#ffd34a', 1.2, 0.7, 1.2, 7);
      break;
    case 'seca':
      b.cyl(0.1, 0.22, 1.8, 0, 0.9, 0, '#5a4238', 6).cyl(0.04, 0.09, 1.1, 0.4, 1.9, 0, '#5a4238', 5, 0, -0.75).cyl(0.04, 0.09, 0.95, -0.35, 1.75, 0.1, '#5a4238', 5, 0.2, 0.8).cyl(0.03, 0.07, 0.8, 0.05, 2.1, -0.2, '#5a4238', 5, -0.4);
      break;
    case 'cristal':
    case 'gelo': {
      const C = k === 'gelo' ? ['#c8f0ff', '#9fdcff', '#e6faff'] : ['#7ff0ff', '#b48cff', '#ff9ce6'];
      const L: [number, number, number, number, number, number][] = [[0, 0, 0.34, 2, 0, 0], [0.42, 0.1, 0.22, 1.3, 0.1, -0.42], [-0.4, 0.15, 0.24, 1.45, 0.12, 0.4], [0.05, -0.42, 0.2, 1.1, -0.5, 0.05], [0.12, 0.42, 0.18, 0.9, 0.55, -0.1]];
      L.forEach(([x, z, r, h, rx, rz], i) => {
        const kh = k === 'gelo' ? 1.35 : 1;
        b.geo(new THREE.CylinderGeometry(r * 0.8, r, h * kh, 6).toNonIndexed(), C[i % 3], x, h * kh * 0.42, z, rx, 0, rz);
        b.geo(new THREE.ConeGeometry(r * 0.8, r * 1.5, 6).toNonIndexed(), C[i % 3], x - Math.sin(rz) * h * kh * 0.5, h * kh * 0.42 + Math.cos(rz) * Math.cos(rx) * (h * kh * 0.5 + r * 0.74), z + Math.sin(rx) * h * kh * 0.5, rx, 0, rz);
      });
      break;
    }
    case 'pedra':
      folhas(b, 0.8, 0, 0.3, 0, '#9a9ca8', 9, 1, 0.72);
      folhas(b, 0.42, 0.75, 0.12, 0.3, '#8a8c98', 10, 1, 0.7);
      break;
    case 'arbusto':
      folhas(b, 0.5, 0, 0.32, 0, '#62bb58', 11, det, 0.8);
      folhas(b, 0.36, 0.42, 0.22, 0.12, '#55ab50', 12, det, 0.8);
      for (const [x, y, z] of [[0.2, 0.6, 0.3], [-0.3, 0.45, 0.25], [0.1, 0.5, -0.4], [0.6, 0.35, 0.3]]) b.sph(0.07, x, y, z, '#ff5a7a', 1, 1, 1, 5);
      break;
    case 'nenufar':
      b.ao = false;
      b.cyl(0.55, 0.55, 0.03, 0, 0.04, 0, '#4fb45a', 12).cyl(0.34, 0.34, 0.03, 0.72, 0.03, 0.3, '#5fc468', 10);
      for (let i = 0; i < 6; i++) b.sph(0.12, Math.cos(i * 1.047) * 0.12, 0.13, Math.sin(i * 1.047) * 0.12, '#ffb4dc', 0.7, 1, 0.7, 4);
      b.sph(0.08, 0, 0.17, 0, '#ffe27a', 1, 1, 1, 6);
      break;
    case 'flor':
    case 'capim':
      break;
  }
  return pronta(b);
}

/** tufo de capim: 5 lâminas curvas (15 triângulos) */
function capim(): THREE.BufferGeometry {
  const P: number[] = [],
    N: number[] = [],
    C: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.27;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const h = 0.34 + (i % 3) * 0.09;
    const w = 0.035;
    const ox = dx * 0.07,
      oz = dz * 0.07;
    const sx = -dz * w,
      sz = dx * w;
    const m = [ox + dx * 0.05, h * 0.55, oz + dz * 0.05];
    const tip = [ox + dx * 0.17, h, oz + dz * 0.17];
    const v = [
      [ox - sx, 0, oz - sz, 0.55], [ox + sx, 0, oz + sz, 0.55], [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8, 0.9],
      [ox - sx, 0, oz - sz, 0.55], [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8, 0.9], [m[0] - sx * 0.8, m[1], m[2] - sz * 0.8, 0.9],
      [m[0] - sx * 0.8, m[1], m[2] - sz * 0.8, 0.9], [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8, 0.9], [tip[0], tip[1], tip[2], 1.2],
    ];
    for (const q of v) {
      P.push(q[0], q[1], q[2]);
      N.push(0, 1, 0);
      C.push(q[3], q[3], q[3]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}

/** três florzinhas (pétalas brancas: a cor vem da instância) */
function flor(): THREE.BufferGeometry {
  const P: number[] = [],
    N: number[] = [],
    C: number[] = [];
  const tri = (a: number[], b: number[], c: number[], col: [number, number, number]): void => {
    P.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) N.push(0, 1, 0), C.push(...col);
  };
  for (const [x, z, h] of [[0, 0, 0.44], [0.24, 0.12, 0.34], [-0.18, 0.2, 0.3]]) {
    tri([x - 0.02, 0, z], [x + 0.02, 0, z], [x, h, z], [0.12, 0.42, 0.1]);
    tri([x, 0, z - 0.02], [x, 0, z + 0.02], [x, h, z], [0.12, 0.42, 0.1]);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566,
        d = 0.42;
      const pt = (an: number, r: number, y: number) => [x + Math.cos(an) * r, h + y, z + Math.sin(an) * r];
      tri(pt(a, 0.02, 0), pt(a - d, 0.11, 0.035), pt(a, 0.15, 0.03), [1, 1, 1]);
      tri(pt(a, 0.02, 0), pt(a, 0.15, 0.03), pt(a + d, 0.11, 0.035), [0.92, 0.92, 0.92]);
      tri(pt(a, 0.045, 0.02), pt(a + 1.2566, 0.045, 0.02), [x, h + 0.05, z], [1, 0.72, 0.08]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}

interface Pe {
  x: number;
  y: number;
  z: number;
  im: THREE.InstancedMesh;
  i: number;
  k: Planta;
  posts: { on: boolean }[];
  dead: boolean;
}

export interface Bau {
  x: number;
  y: number;
  z: number;
  g: THREE.Group;
  tampa: THREE.Object3D;
  aberto: boolean;
  t: number;
}

export interface CenarioOpts {
  th: Theme;
  T: Terrain;
  W: Mundo;
  seed: number;
  /** 0..3 */
  tier: number;
  scene: THREE.Scene;
  /** o morro da vila: prédios embaixo, nada de pedra grande em cima da cabeça de quem nasce */
  spawn: THREE.Vector3;
}

export class Cenario {
  readonly posts: Postes = { cell: 4, map: new Map() };
  readonly boxes: OBox[] = [];
  readonly baus: Bau[] = [];
  private pes: Pe[] = [];
  private g = new THREE.Group();
  private mats: THREE.Material[] = [];
  private uT = { value: 0 };
  private uLuz = { value: 1 };
  private wmat: THREE.ShaderMaterial | null = null;
  private seaTex: THREE.DataTexture | null = null;
  private ck = 0;
  private bichos: { im: THREE.InstancedMesh; p: { x: number; y: number; z: number; r: number; a: number; s: number; k: number }[] } | null = null;

  constructor(private o: CenarioOpts) {
    o.scene.add(this.g);
    this.plantar();
    this.agua();
    this.quedas();
    this.marcos();
    this.enterraBaus();
    this.voadores();
  }

  /* ---------------------------- plantas ---------------------------- */
  private kinds(b: Bio): [Planta, number][] {
    const id = this.o.th.id;
    if (id === 'caverna')
      return b === Bio.Canion ? [['cristal', 0.6], ['cogumelo', 0.3], ['pedra', 0.3]] : b === Bio.Floresta ? [['cogumelo', 2.6], ['arbusto', 0.6]] : b === Bio.Montanha ? [['cristal', 0.5], ['pedra', 0.4]] : [['cogumelo', 0.6], ['cristal', 0.16], ['pedra', 0.2]];
    if (id === 'neve')
      return b === Bio.Canion ? [['gelo', 0.9], ['pedra', 0.2]] : b === Bio.Praia ? [['cerejeira', 1.2], ['arbusto', 0.5]] : b === Bio.Floresta ? [['pinhoNeve', 3], ['pedra', 0.2]] : [['pinhoNeve', 0.8], ['pedra', 0.25]];
    if (id === 'deserto')
      return b === Bio.Floresta ? [['palma', 1.3], ['redonda', 1.1], ['arbusto', 1]] : b === Bio.Montanha ? [['seca', 0.5], ['pedra', 0.8]] : b === Bio.Canion ? [['cacto', 0.9], ['pedra', 0.4]] : b === Bio.Lago ? [['palma', 1]] : [['cacto', 0.35], ['palma', 0.3], ['pedra', 0.2]];
    return b === Bio.Canion ? [['cacto', 0.8], ['pedra', 0.4], ['seca', 0.2]] : b === Bio.Praia ? [['palma', 1.1], ['pedra', 0.2]] : b === Bio.Floresta ? [['redonda', 2.5], ['pinho', 0.8], ['cogumelo', 0.25], ['arbusto', 0.8]] : b === Bio.Montanha ? [['pinho', 1.1], ['pedra', 0.7]] : [['redonda', 0.45], ['arbusto', 0.5], ['pedra', 0.14]];
  }

  private plantar(): void {
    const { W, T, th, tier } = this.o;
    const r = rng(this.o.seed * 13 + 5);
    const lite = tier <= 1;
    type I = { x: number; y: number; z: number; s: number; ry: number; c: THREE.Color };
    const groups = new Map<string, { k: Planta; l: I[] }>();
    const at = (x: number, z: number) => clamp(Math.round((z - W.o) / W.vs), 0, W.n - 1) * W.n + clamp(Math.round((x - W.o) / W.vs), 0, W.n - 1);
    const put = (k: Planta, x: number, y: number, z: number, s: number, c: THREE.Color): void => {
      const q = k + (x < 0 ? 'a' : 'b') + (z < 0 ? 'a' : 'b');
      let g = groups.get(q);
      if (!g) groups.set(q, (g = { k, l: [] }));
      g.l.push({ x, y, z, s, ry: r() * 6.28, c });
    };
    const firme = (x: number, y: number, z: number) => T.sample(x, y - 0.35, z) > 0 && T.sample(x, y + 0.6, z) < 0;
    const big = lite ? 0.62 : 1;
    const taken: [number, number, number][] = [[this.o.spawn.x, this.o.spawn.z, 4]];
    for (const m of W.marcos) if (m.k !== 'ilha' && m.k !== 'pico') taken.push([m.x, m.z, m.k === 'lago' ? 2 : 6]);
    // árvores, pedras e arbustos: sorteio com espaçamento
    for (let tr = 0; tr < 2600; tr++) {
      const a = r() * Math.PI * 2,
        R = Math.sqrt(r()) * 56;
      const x = Math.cos(a) * R,
        z = Math.sin(a) * R;
      const c = at(x, z);
      const y = W.H[c];
      const roll = r(),
        sr = r(),
        cr = r(),
        cr2 = r();
      if (y < AGUA + 0.9 || W.slope[c] > 0.75) continue;
      const list = this.kinds(W.bio[c]);
      // em cima da vila: pouca coisa
      const naVila = Math.hypot(x, z - 4) < 21;
      let acc = 0;
      let k: Planta | null = null;
      for (const [kk, w] of list) if (roll * 4 < (acc += w * big * (naVila ? 0.25 : 1))) {
        k = kk;
        break;
      }
      if (!k) continue;
      const sp = k === 'arbusto' ? 1.4 : k === 'pedra' ? 2 : 2.5;
      if (taken.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < Math.max(sp, t[2]) ** 2) || !firme(x, y, z)) continue;
      taken.push([x, z, sp]);
      put(k, x, y - 0.12, z, (k === 'pedra' ? 0.6 : 0.85) + sr * sr * (k === 'pedra' ? 1.3 : 0.75), new THREE.Color().setHSL(0, 0, 0.5).setRGB(0.88 + cr * 0.2, 0.88 + cr2 * 0.2, 0.9));
      if (taken.length > 420 * big) break;
    }
    // flores e capim
    const FL = ['#ff8fc0', '#ffffff', '#ffd34a', '#b08aff', '#ff7a5a', '#8fd0ff'].map((c) => new THREE.Color(c));
    const nc = [500, 1100, 2600, 4200][tier] ?? 1100;
    const capimC = new THREE.Color();
    for (let tr = 0, q = 0; q < nc && tr < nc * 4; tr++) {
      const a = r() * Math.PI * 2,
        R = Math.sqrt(r()) * 54;
      const x = Math.cos(a) * R,
        z = Math.sin(a) * R;
      const c = at(x, z);
      const y = W.H[c];
      const f = r(),
        s = r(),
        fc = Math.floor(r() * 6);
      const b = W.bio[c];
      if (y < AGUA + 0.8 || W.slope[c] > 0.8 || y > 21) continue;
      if ((b === Bio.Praia && y < 9.4) || (b === Bio.Canion && f > 0.25) || (th.id === 'deserto' && b !== Bio.Floresta && b !== Bio.Lago && f > 0.12)) continue;
      if (!firme(x, y, z)) continue;
      q += th.snow && b !== Bio.Praia ? 3 : 1;
      if (f < 0.07 && b !== Bio.Canion) put('flor', x, y - 0.06, z, 0.9 + s * 0.6, FL[fc]);
      else put('capim', x, y - 0.05, z, 0.8 + s * 0.9, capimC.setRGB(W.tint[c * 3], W.tint[c * 3 + 1], W.tint[c * 3 + 2]).multiplyScalar(0.98).clone());
    }
    // vitórias-régias no lago
    const lago = W.marcos.find((m) => m.k === 'lago')!;
    if (th.id !== 'neve')
      for (let i = 0; i < 14; i++) {
        const a = r() * 6.28,
          R = 2.5 + r() * 5;
        const x = lago.x + Math.cos(a) * R,
          z = lago.z + Math.sin(a) * R * 0.85;
        if (W.H[at(x, z)] < AGUA - 0.6) put('nenufar', x, AGUA + 0.02, z, 0.8 + r() * 0.7, new THREE.Color('#ffffff'));
      }
    // cristais no salão da caverna
    const S = W.salao;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.28 + r() * 0.3;
      const R = S.r * (0.62 + r() * 0.3);
      const x = S.x + Math.cos(a) * R,
        z = S.z + Math.sin(a) * R * 0.9;
      const y = T.groundY(x, z, S.y + 1.5, S.y - 5);
      if (y === -Infinity || T.sample(x, y + 1, z) > -0.3 || T.sample(x, S.y + 1.5, z) > 0) continue;
      put('cristal', x, y - 0.15, z, 0.6 + r() * 0.9, new THREE.Color(['#ffffff', '#ffd9f6', '#d9f6ff'][i % 3]));
    }
    // pequenas árvores nas ilhas do ar
    const ki = this.kinds(Bio.Floresta)[0][0];
    for (const m of W.marcos.filter((q) => q.k === 'ilha'))
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + r();
        const x = m.x + Math.cos(a) * 2,
          z = m.z + Math.sin(a) * 2;
        const y = T.groundY(x, z, m.y + 3, m.y - 4);
        if (y > 0) put(i ? 'arbusto' : ki, x, y - 0.1, z, 0.8, new THREE.Color('#ffffff'));
      }

    // vento compartilhado
    const vento = (forca: string) => (sh: THREE.WebGLProgramParametersWithUniforms) => {
      sh.uniforms.uT = this.uT;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float wk = ${forca};
  float wp = uT * 1.6 + instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.28;
  transformed.x += (sin(wp) + 0.4 * sin(wp * 2.3)) * wk;
  transformed.z += cos(wp * 0.8) * wk * 0.6;
#endif`);
    };
    const mt = new THREE.MeshLambertMaterial({ vertexColors: true });
    mt.onBeforeCompile = vento('max(position.y - 1.0, 0.0) * 0.018');
    const mc = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const vc = vento('position.y * 0.16');
    mc.onBeforeCompile = (sh) => {
      vc(sh);
      // lâmina de dois lados com a luz do chão (sem virar a normal no verso)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    mc.customProgramCacheKey = () => 'cf-capim';
    mt.customProgramCacheKey = () => 'cf-folha';
    const mf = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mx = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#3f6f9a'), flatShading: true });
    this.mats.push(mt, mc, mf, mx);
    const geos = new Map<Planta, THREE.BufferGeometry>();
    const m4 = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      E = new THREE.Euler(),
      P = new THREE.Vector3(),
      SC = new THREE.Vector3();
    for (const { k, l } of groups.values()) {
      let geo = geos.get(k);
      if (!geo) geos.set(k, (geo = k === 'capim' ? capim() : k === 'flor' ? flor() : planta(k, th, lite)));
      const im = new THREE.InstancedMesh(geo, k === 'capim' || k === 'flor' ? mc : k === 'cristal' || k === 'gelo' ? mx : k === 'pedra' || k === 'cacto' || k === 'nenufar' || k === 'cogumelo' ? mf : mt, l.length);
      l.forEach((p, i) => {
        const tr = TRONCO[k];
        E.set(tr ? (r() - 0.5) * 0.1 : 0, p.ry, tr ? (r() - 0.5) * 0.1 : 0);
        m4.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E), SC.set(p.s, p.s * (0.92 + r() * 0.2), p.s));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, p.c);
        const posts: { on: boolean }[] = [];
        if (tr) posts.push(this.poste(p.x, p.z, tr[0] * p.s, p.y, p.y + tr[1] * p.s));
        if (k !== 'nenufar') this.pes.push({ x: p.x, y: p.y + 0.1, z: p.z, im, i, k, posts, dead: false });
      });
      im.castShadow = k !== 'capim' && k !== 'flor';
      im.receiveShadow = true;
      im.computeBoundingSphere();
      this.g.add(im);
    }
  }

  private poste(x: number, z: number, r: number, y0: number, y1: number): { on: boolean } {
    const p = { x, z, r, y0, y1, on: true };
    const c = this.posts.cell;
    const key = Math.floor(x / c) * 4096 + Math.floor(z / c);
    const l = this.posts.map.get(key);
    if (l) l.push(p);
    else this.posts.map.set(key, [p]);
    return p;
  }

  /* ---------------------------- água ---------------------------- */
  private agua(): void {
    const { W, th, scene } = this.o;
    // profundidade por coluna (256² no máximo): raso claro, fundo escuro, espuma na beira
    const N = W.n;
    const data = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) data[i] = clamp(((AGUA - W.H[i]) / 4) * 200 + 40, 0, 255);
    const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.seaTex = tex;
    const cor: Record<string, [string, string]> = { pesca: ['#5fe0dc', '#1b7fd0'], neve: ['#a9ecff', '#3f8fd0'], deserto: ['#6fe6cf', '#1f8fb8'], caverna: ['#7af0ff', '#4a50c8'] };
    const [ra, fu] = cor[th.id] ?? cor.pesca;
    this.wmat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { ra: { value: new THREE.Color(ra) }, fu: { value: new THREE.Color(fu) }, lado: { value: N * W.vs } }]),
      vertexShader: `varying vec3 vP;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `varying vec3 vP; uniform sampler2D tD; uniform vec3 ra, fu; uniform float uT, luz, lado;
#include <fog_pars_fragment>
float on(vec2 p, float t){ return sin(p.x * 1.1 + t) + sin(p.y * 1.3 - t * 1.1 + 1.0) + sin((p.x + p.y) * 0.8 + t * 0.7) + 0.6 * sin((p.x * 2.1 - p.y * 1.7) + t * 1.6); }
void main(){
  vec2 uv = vP.xz / lado + 0.5;
  float dt = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? 1.0 : texture2D(tD, uv).r;
  float dp = (dt * 255.0 - 40.0) / 50.0;
  vec2 p = vP.xz;
  float h = on(p, uT), e = 0.35;
  vec3 n = normalize(vec3((h - on(p + vec2(e, 0.0), uT)) * 0.09, 1.0, (h - on(p + vec2(0.0, e), uT)) * 0.09));
  vec3 v = normalize(cameraPosition - vP);
  float fr = pow(1.0 - abs(dot(n, v)), 3.0);
  vec3 c = mix(ra, fu, smoothstep(0.1, 2.6, dp));
  c = mix(c, vec3(0.86, 0.96, 1.0), fr * 0.55);
  float cau = smoothstep(2.1, 3.1, on(p * 1.9, uT * 1.3));
  c += cau * 0.16 * (1.0 - smoothstep(0.5, 3.0, dp));
  vec3 hv = normalize(v + normalize(vec3(0.48, 0.62, 0.36)));
  c += vec3(1.0, 0.95, 0.8) * pow(max(dot(n, hv), 0.0), 180.0) * 0.9;
  float borda = 1.0 - smoothstep(0.0, 0.42 + 0.1 * sin(uT * 1.4 + (p.x + p.y) * 0.5), dp);
  float fo = borda * (0.55 + 0.45 * sin(dp * 16.0 - uT * 2.0 + h));
  c = mix(c, vec3(1.0), clamp(fo, 0.0, 1.0) * 0.85);
  gl_FragColor = vec4(c * (0.28 + 0.72 * luz), mix(0.74, 0.95, smoothstep(0.0, 2.2, dp)));
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    });
    Object.assign(this.wmat.uniforms, { uT: this.uT, luz: this.uLuz, tD: { value: tex } });
    const g = new THREE.PlaneGeometry(520, 520);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, this.wmat);
    m.position.y = AGUA;
    m.renderOrder = 2;
    this.g.add(m);
    this.mats.push(this.wmat);
    void scene;
  }

  /* ---------------------------- cachoeiras e lava ---------------------------- */
  private quedas(): void {
    const { W } = this.o;
    const mt = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `varying vec2 vU; varying float vY; uniform float uT;
#include <fog_pars_vertex>
void main(){ vU = uv; vY = position.y; vec3 q = position; q.z += sin(uv.x * 9.0 + uT * 3.0 + position.y) * 0.06; vec4 mvPosition = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `varying vec2 vU; varying float vY; uniform float uT, luz;
#include <fog_pars_fragment>
float hs(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + 1.0), f.x), f.y); }
void main(){
  float a = ns(vec2(vU.x * 11.0, vY * 0.55 + uT * 3.4)) * 0.6 + ns(vec2(vU.x * 26.0, vY * 1.3 + uT * 5.2)) * 0.4;
  vec3 c = mix(vec3(0.24, 0.62, 0.9), vec3(1.0), smoothstep(0.35, 0.8, a));
  c = mix(c, vec3(1.0), smoothstep(0.14, 0.0, vU.y) * 0.8);
  float e = smoothstep(0.0, 0.16, vU.x) * smoothstep(1.0, 0.84, vU.x);
  gl_FragColor = vec4(c * (0.3 + 0.7 * luz), e * (0.62 + 0.34 * a));
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    });
    Object.assign(mt.uniforms, { uT: this.uT, luz: this.uLuz });
    this.mats.push(mt);
    for (const q of W.quedas) {
      const h = q.y0 - q.y1 + 0.3;
      const g = new THREE.PlaneGeometry(q.w, h, 8, 10);
      const p = g.getAttribute('position');
      // a lâmina abre na base e se afasta da parede
      for (let i = 0; i < p.count; i++) {
        const f = 0.5 - p.getY(i) / h;
        p.setXYZ(i, p.getX(i) * (1 + f * 0.25), p.getY(i), -Math.sqrt(Math.max(0, f)) * 0.9 - Math.cos((p.getX(i) / q.w) * 3.14) * 0.25);
      }
      const m = new THREE.Mesh(g, mt);
      m.position.set(q.x, (q.y0 + q.y1) / 2, q.z);
      m.rotation.y = q.yaw;
      m.renderOrder = 3;
      this.g.add(m);
    }
    if (W.lava) {
      const lm = new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 p; uniform float uT;
float hs(vec2 q){ return fract(sin(dot(q, vec2(12.98, 78.23))) * 43758.5); }
float ns(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + 1.0), f.x), f.y); }
void main(){ vec2 q = p * 1.1 + vec2(sin(uT * 0.3), cos(uT * 0.22)); float a = ns(q + ns(q * 1.7 + uT * 0.25) * 1.8); float v = smoothstep(0.32, 0.62, a);
gl_FragColor = vec4(mix(mix(vec3(0.32, 0.03, 0.01), vec3(1.0, 0.24, 0.02), v), vec3(1.0, 0.86, 0.3), smoothstep(0.62, 0.86, a)), 1.0);
#include <colorspace_fragment>
}`,
      });
      lm.uniforms.uT = this.uT;
      this.mats.push(lm);
      const l = new THREE.Mesh(new THREE.CircleGeometry(W.lava.r, 24).rotateX(-Math.PI / 2), lm);
      l.position.set(W.lava.x, W.lava.y, W.lava.z);
      this.g.add(l);
    }
  }

  /* ---------------------------- marcos ---------------------------- */
  private marcos(): void {
    const { W, T, th } = this.o;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mats.push(mat);
    const poe = (b: GeoBuilder, x: number, y: number, z: number, yaw: number, cols: [number, number, number, number, number, number][]): void => {
      const m = new THREE.Mesh(pronta(b), mat);
      m.position.set(x, y, z);
      m.rotation.y = yaw;
      m.castShadow = m.receiveShadow = true;
      this.g.add(m);
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (const [cx, cy, cz, hx, hy, hz] of cols) this.boxes.push(new OBox(x + cx * c + cz * s, y + cy, z - cx * s + cz * c, hx, hy, hz, yaw));
    };
    const chao = (x: number, z: number) => T.groundY(x, z, Math.min(30, W.H[clamp(Math.round((z - W.o) / W.vs), 0, W.n - 1) * W.n + clamp(Math.round((x - W.o) / W.vs), 0, W.n - 1)] + 1), 3);
    // árvore gigante com plataformas em caracol
    {
      const m = W.marcos.find((q) => q.k === 'floresta')!;
      const y = chao(m.x, m.z);
      const cog = th.id === 'caverna';
      const b = new GeoBuilder();
      b.jitter = 0.08;
      const tr = cog ? '#ffe9d6' : '#7a4f33';
      b.lathe([[2.5, -1], [1.75, 0.6], [1.35, 2.5], [1.15, 6], [1.3, 9.2]], 0, 0, 0, tr, 14);
      for (let i = 0; i < 6; i++) b.cyl(0.18, 0.5, 2.6, Math.cos(i * 1.05) * 2.1, 0.2, Math.sin(i * 1.05) * 2.1, tr, 6, Math.sin(i * 1.05) * 0.95, -Math.cos(i * 1.05) * 0.95);
      const cols: [number, number, number, number, number, number][] = [[0, 4.4, 0, 1, 5, 1]];
      for (let i = 0; i < 9; i++) {
        const a = i * 0.72;
        const px = Math.cos(a) * 2.05,
          pz = Math.sin(a) * 2.05,
          py = 0.7 + i * 0.86;
        b.rcyl(0.72, 0.18, px, py, pz, i % 2 ? '#c98f55' : '#b67f49', 9, 0.05);
        cols.push([px, py, pz, 0.6, 0.1, 0.6]);
      }
      if (cog) {
        b.lathe([[1.2, 9], [5.4, 8.5], [5.9, 9.3], [4.6, 11], [2.2, 12.1], [0, 12.4]], 0, 0, 0, '#ff5a9a', 20);
        for (let i = 0; i < 9; i++) b.sph(0.6, Math.cos(i * 2.4) * (1.5 + (i % 4)), 11.9 - (i % 4) * 0.55, Math.sin(i * 2.4) * (1.5 + (i % 4)), '#fff2ea', 1, 0.45, 1, 8);
        cols.push([0, 9.6, 0, 3.8, 1.1, 3.8]);
      } else {
        const F = th.id === 'neve' ? ['#3f8a63', '#f4faff', '#56a47a'] : ['#4fae4c', '#63c25a', '#7ed66c'];
        const L: [number, number, number, number][] = [[0, 11.4, 0, 3.5], [3, 10.2, 0.8, 2.5], [-2.8, 10.4, 1.2, 2.6], [0.6, 10.1, -3, 2.5], [-0.8, 10, 3.2, 2.4], [1.6, 13, 0.4, 2.2], [-1.6, 12.9, -1, 2.1]];
        L.forEach(([x, yy, z, r], i) => folhas(b, r, x, yy, z, F[i % 3], 20 + i, 2, 0.72));
        // deque lá em cima
        b.rcyl(2.3, 0.22, 0, 8.55, 0, '#c98f55', 16, 0.06);
        cols.push([0, 8.55, 0, 1.9, 0.12, 1.9]);
      }
      poe(b, m.x, y, m.z, 0.4, cols);
      this.baus.push(this.bau(m.x + 0.2, y + (cog ? 10.85 : 8.7), m.z + (cog ? 0 : 1.45), 0));
    }
    // barco encalhado na praia
    {
      const m = W.marcos.find((q) => q.k === 'praia')!;
      const y = chao(m.x, m.z);
      const b = new GeoBuilder();
      b.jitter = 0.16;
      b.bevel = 0;
      const w = ['#9a6238', '#8a5630', '#a96e42'];
      for (let i = 0; i < 9; i++) {
        const f = (i - 4) / 4;
        const hw = 1.55 * Math.sqrt(1 - f * f * 0.82);
        for (const s of [-1, 1]) {
          if (i === 6 && s === 1) continue;
          for (let j = 0; j < 4; j++) b.box(1.0, 0.42, 0.14, f * 4, 0.35 + j * 0.42 + f * f * 0.5, s * (hw * (0.62 + j * 0.13)), w[(i + j) % 3], s * -f * 0.36, s * (0.32 - j * 0.05));
        }
        b.box(0.92, 0.12, hw * 1.7, f * 4, 1.25 + f * f * 0.4, 0, w[i % 3]);
      }
      b.bevel = 0;
      b.cyl(0.13, 0.17, 5.4, 0.3, 3.6, 0, '#7a4a2a', 8, 0, 0.12).box(0.1, 0.1, 3.4, 0.05, 5.2, 0, '#7a4a2a');
      b.box(0.05, 2.1, 1.5, 0.08, 4.1, -0.75, '#fff0d8', 0, 0.05).box(0.05, 1.5, 1.2, 0.1, 4.4, 0.85, '#ffe2c4', 0, -0.12);
      b.box(0.06, 0.5, 0.8, -0.05, 6.1, 0.4, '#ff6aa8');
      poe(b, m.x, y - 0.35, m.z, 0.7, [[0, 0.75, 0, 3.6, 0.6, 1.2]]);
      this.baus.push(this.bau(m.x + Math.cos(0.7) * -1.9, y - 0.35 + 1.42, m.z + Math.sin(0.7) * 1.9, 0.7 + Math.PI / 2));
    }
    // ruínas no cânion: roda de colunas com altar
    {
      const m = W.marcos.find((q) => q.k === 'canion')!;
      const y = chao(m.x, m.z);
      const pc = th.id === 'neve' ? '#cfe2f2' : th.id === 'caverna' ? '#a99ad6' : '#ead9b8';
      const r = rng(this.o.seed + 3);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283;
        const x = m.x + Math.cos(a) * 4.3,
          z = m.z + Math.sin(a) * 4.3;
        const yy = chao(x, z);
        const h = i === 2 || i === 5 ? 1.2 + r() : 3.4;
        const b = new GeoBuilder();
        b.jitter = 0.08;
        b.box(1.1, 0.35, 1.1, 0, 0.1, 0, pc).rcyl(0.36, h, 0, 0.25 + h / 2, 0, pc, 12, 0.03);
        for (let j = 1; j < h / 0.9; j++) b.torus(0.36, 0.03, 0, 0.25 + j * 0.9, 0, '#cbb48c', Math.PI / 2, 12);
        if (h > 3) b.box(1, 0.3, 1, 0, 0.4 + h, 0, pc);
        poe(b, x, yy, z, -a, [[0, 0.2 + h / 2, 0, 0.36, h / 2 + 0.2, 0.36]]);
      }
      const b = new GeoBuilder();
      b.cyl(1.7, 1.9, 0.4, 0, 0.1, 0, pc, 16).cyl(1.1, 1.3, 0.35, 0, 0.45, 0, '#d9c49c', 16);
      poe(b, m.x, y, m.z, 0, [[0, 0.1, 0, 1.4, 0.2, 1.4], [0, 0.45, 0, 0.9, 0.18, 0.9]]);
      this.baus.push(this.bau(m.x, y + 0.64, m.z, 0));
    }
  }

  /* ---------------------------- baús ---------------------------- */
  private bau(x: number, y: number, z: number, yaw: number): Bau {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mats.push(mat);
    const a = new GeoBuilder();
    a.box(0.8, 0.42, 0.52, 0, 0.21, 0, '#a5612f').box(0.1, 0.44, 0.56, -0.28, 0.21, 0, '#ffc93a').box(0.1, 0.44, 0.56, 0.28, 0.21, 0, '#ffc93a').box(0.16, 0.18, 0.06, 0, 0.36, 0.28, '#ffe27a');
    const l = new GeoBuilder();
    l.ao = false;
    l.box(0.82, 0.2, 0.54, 0, 0.1, 0.27, '#b86f38').box(0.1, 0.22, 0.57, -0.28, 0.1, 0.27, '#ffc93a').box(0.1, 0.22, 0.57, 0.28, 0.1, 0.27, '#ffc93a');
    const g = new THREE.Group();
    const tampa = new THREE.Mesh(pronta(l), mat);
    tampa.position.set(0, 0.42, -0.27);
    g.add(new THREE.Mesh(pronta(a), mat), tampa);
    // facho de luz para achar de longe
    const fm = new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.mats.push(fm);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.36, 6, 10, 1, true), fm);
    f.position.y = 3.3;
    f.name = 'facho';
    g.add(f);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    this.g.add(g);
    return { x, y, z, g, tampa, aberto: false, t: 0 };
  }
  private enterraBaus(): void {
    const { W, T } = this.o;
    const S = W.salao;
    const sy = T.groundY(S.x, S.z, S.y + 1.5, S.y - 5);
    if (sy > 0) this.baus.push(this.bau(S.x, sy - 0.05, S.z, 0));
    const pk = W.marcos.find((m) => m.k === 'pico')!;
    if (!W.lava) {
      const y = T.groundY(pk.x, pk.z, 31, 10);
      if (y > 0 && y < 30.5) this.baus.push(this.bau(pk.x, y - 0.05, pk.z, 0.5));
    }
    const il = W.marcos.filter((m) => m.k === 'ilha')[0];
    const y = T.groundY(il.x, il.z, il.y + 3, il.y - 4);
    if (y > 0) this.baus.push(this.bau(il.x, y - 0.05, il.z, 0.3));
    const ar = W.marcos.find((m) => m.k === 'arco')!;
    const ya = T.groundY(ar.x, ar.z, ar.y + 3.5, 5);
    if (ya > 0) this.baus.push(this.bau(ar.x, ya - 0.05, ar.z, 1));
  }

  /* ---------------------------- borboletas e gaivotas ---------------------------- */
  private voadores(): void {
    const { W, th, tier } = this.o;
    const n = tier <= 0 ? 0 : tier === 1 ? 16 : 34;
    if (!n) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, 0.3, 0.02, 0.1, 0, 0, -0.12, 0.26, 0.02, -0.2, 0.3, 0.02, 0.1, 0, 0, -0.12, 0, 0, 0.12, -0.3, 0.02, 0.1, -0.26, 0.02, -0.2, 0, 0, -0.12, -0.3, 0.02, 0.1], 3));
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this.uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += abs(position.x) * sin(uT * 13.0 + float(gl_InstanceID)) * 0.9;');
    };
    this.mats.push(m);
    const im = new THREE.InstancedMesh(g, m, n);
    const r = rng(this.o.seed + 9);
    const p: { x: number; y: number; z: number; r: number; a: number; s: number; k: number }[] = [];
    const C = ['#ff8fd0', '#ffd34a', '#8fd0ff', '#ff9a4a', '#c8a0ff'];
    for (let i = 0; i < n; i++) {
      const gaiv = !th.cave && i % 4 === 0;
      const a = r() * 6.28,
        R = r() * 48;
      const x = Math.cos(a) * R,
        z = Math.sin(a) * R;
      const c = clamp(Math.round((z - W.o) / W.vs), 0, W.n - 1) * W.n + clamp(Math.round((x - W.o) / W.vs), 0, W.n - 1);
      p.push({ x, z, y: gaiv ? 27 + r() * 7 : Math.max(AGUA, W.H[c]) + 0.9 + r(), r: gaiv ? 9 + r() * 14 : 1.4 + r() * 2, a: r() * 6, s: gaiv ? 0.25 : 0.7 + r() * 0.5, k: gaiv ? 2.6 : 0.55 });
      im.setColorAt(i, new THREE.Color(gaiv ? '#ffffff' : C[i % 5]));
    }
    im.frustumCulled = false;
    this.g.add(im);
    this.bichos = { im, p };
  }

  /* ---------------------------- vida ---------------------------- */
  update(dt: number, luz: number, caiu: (p: { x: number; y: number; z: number; k: Planta }) => void): void {
    this.uT.value += dt;
    this.uLuz.value = luz;
    // plantas sem chão caem (confere um punhado por quadro)
    const M = new THREE.Matrix4();
    const n = Math.min(this.pes.length, 120);
    for (let i = 0; i < n; i++) {
      const p = this.pes[this.ck++ % this.pes.length];
      if (p.dead || this.o.T.sample(p.x, p.y - 0.4, p.z) > 0) continue;
      p.dead = true;
      for (const q of p.posts) q.on = false;
      p.im.setMatrixAt(p.i, M.makeScale(0, 0, 0));
      p.im.instanceMatrix.needsUpdate = true;
      caiu(p);
    }
    for (const b of this.baus) {
      if (!b.aberto) continue;
      b.t = Math.min(1, b.t + dt * 2.5);
      b.tampa.rotation.x = -1.9 * (1 - (1 - b.t) ** 3);
    }
    if (this.bichos) {
      const { im, p } = this.bichos;
      const t = this.uT.value;
      const E = new THREE.Euler(),
        Q = new THREE.Quaternion(),
        P = new THREE.Vector3(),
        S = new THREE.Vector3();
      p.forEach((b, i) => {
        const a = b.a + t * b.s;
        P.set(b.x + Math.cos(a) * b.r, b.y + Math.sin(t * 1.3 + b.a) * 0.5, b.z + Math.sin(a * (b.k > 1 ? 1 : 1.3)) * b.r);
        M.compose(P, Q.setFromEuler(E.set(0, -a, 0.2)), S.setScalar(b.k));
        im.setMatrixAt(i, M);
      });
      im.instanceMatrix.needsUpdate = true;
    }
  }

  abre(b: Bau): void {
    b.aberto = true;
    const f = b.g.getObjectByName('facho');
    if (f) f.visible = false;
  }

  dispose(): void {
    this.g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    for (const m of this.mats) m.dispose();
    this.seaTex?.dispose();
    this.g.parent?.remove(this.g);
  }
}
