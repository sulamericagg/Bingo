/* ============================================================
 *  JANGADA BLOOP — objetos de colocar em detalhe: baú, purificador, fogueira com grelha (níveis 1 a 3),
 *  vela e bancada. Perto é este modelo; de média distância em diante continua o antigo (pieceGeo/chestGeos).
 *  Mesmas medidas, frente e pivôs de antes: y = 0 é a água, o convés fica em DECK, no meio da célula.
 *    const p = buildProp('chest');  grupo.add(p.root);
 *      baú: p.lid.rotation.x < 0 abre        purificador: p.water sobe/some · p.flame = ponto do fogo
 *      vela: p.swing gira com o vento · p.cloth.scale.y enrola (topo fica em DECK + 4,3)
 * ============================================================ */
import * as THREE from 'three';
import { lod } from '../../3d/model/level';
import { S, type Surf } from '../../3d/model/mats';
import { mix, Mb, rpoly, type P2, type P3 } from '../../3d/model/mb';
import { CELL, CHEST, DECK, MAT, RAFT_CHEST, chestGeos, initMats, pieceGeo } from './models';

export type PropK = 'chest' | 'purifier' | 'fire' | 'sail' | 'bench';
export interface Prop {
  root: THREE.Group;
  lid?: THREE.Group;
  water?: THREE.Mesh;
  cloth?: THREE.Mesh;
  swing?: THREE.Group;
  /** onde a chama nasce (referencial da peça) */
  flame?: P3;
}
/** até onde vai o modelo detalhado (m) */
const NEAR = 13;
const WOOD: Surf = [0.82, 0, 0, 0.12];
const ROPE: Surf = [0.95, 0, 0.1, 0.05];
const IRON: Surf = [0.55, 0.6, 0.35, 0.2];
const HEMP = 0xd2ab6a;
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** perto: modelo novo (nível 0 ou 1); depois: a malha antiga */
function two(near: (b: Mb) => void, old: () => THREE.BufferGeometry, oldMat: THREE.Material): THREE.LOD {
  const L = new THREE.LOD();
  const b = new Mb(lod() ? 1 : 0, 0.05);
  wood = { p: [], n: [], u: [], c: [], i: [] };
  near(b);
  const g = new THREE.Group();
  for (const m of b.build()) g.add(m);
  if (wood.i.length) {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(wood.p, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(wood.n, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(wood.u, 2));
    q.setAttribute('color', new THREE.Float32BufferAttribute(wood.c, 3));
    q.setIndex(wood.i);
    const w = new THREE.Mesh(q, MAT.wood);
    w.castShadow = w.receiveShadow = true;
    g.add(w);
  }
  wood = null;
  L.addLevel(g, 0, 0.1);
  const m = new THREE.Mesh(old(), oldMat);
  m.castShadow = true;
  L.addLevel(m, NEAR, 0.1);
  return L;
}
const olds = new Map<string, THREE.BufferGeometry>();
const old = (k: string, make: () => THREE.BufferGeometry) => () => {
  let g = olds.get(k);
  if (!g) olds.set(k, (g = make()));
  return g;
};
/** malha das tábuas da peça em construção (textura de madeira da jangada, veio no comprimento) */
let wood: { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] } | null = null;
const _v = new THREE.Vector3();
const _q = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _c = new THREE.Color();
/** tábua chanfrada: tom sorteado, topo mais escuro na ponta */
function plank(b: Mb, w: number, h: number, d: number, x: number, y: number, z: number, c: number, i: number, rx = 0, ry = 0, rz = 0): void {
  const W = wood!;
  const D = [w / 2, h / 2, d / 2];
  const L = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
  const r = Math.min(w, h, d) * 0.2;
  _m.makeRotationFromEuler(_e.set(rx, ry, rz, 'XYZ')).setPosition(x, y, z).premultiply(b.M);
  const tone = 0.92 + ((i * 37) % 11) * 0.026;
  const shift = ((i * 0.371) % 1 + 1) % 1;
  const vert = (P: number[], N: number[], ax: number, k: number): number => {
    _v.set(P[0], P[1], P[2]).applyMatrix4(_m);
    _q.set(N[0], N[1], N[2]).transformDirection(_m);
    W.p.push(_v.x, _v.y, _v.z);
    W.n.push(_q.x, _q.y, _q.z);
    // veio corre no comprimento; o topo serrado fica com uma faixa curta
    const o = [0, 1, 2].find((q) => q !== L && q !== ax)!;
    const along = ax === L ? P[(L + 1) % 3] * 0.5 : P[L];
    const cross = ax === L ? P[(L + 2) % 3] : P[o];
    W.u.push(cross * 2.4 + shift, along * 0.8 + shift * 3);
    _c.setHex(c).multiplyScalar(tone * k * (ax === L ? 0.82 : 1) * 1.32);
    W.c.push(_c.r, _c.g, _c.b);
    return W.p.length / 3 - 1;
  };
  const quad = (a: number, q: number, e: number, f: number) => W.i.push(a, q, e, a, e, f);
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3;
    const v = (ax + 2) % 3;
    for (const s of [1, -1]) {
      const at = (su: number, sv: number): number[] => {
        const P = [0, 0, 0];
        P[ax] = s * D[ax];
        P[u] = su * (D[u] - r);
        P[v] = sv * (D[v] - r);
        return P;
      };
      const N = [0, 0, 0];
      N[ax] = s;
      const id = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)].map((P) => vert(P, N, ax, 1));
      s > 0 ? quad(id[0], id[1], id[2], id[3]) : quad(id[0], id[3], id[2], id[1]);
    }
    // chanfro nas quatro arestas paralelas a ax
    for (const su of [1, -1])
      for (const sv of [1, -1]) {
        const N = [0, 0, 0];
        N[u] = su * 0.707;
        N[v] = sv * 0.707;
        const at = (sa: number, k: 0 | 1): number[] => {
          const P = [0, 0, 0];
          P[ax] = sa * (D[ax] - r);
          P[u] = su * (D[u] - (k ? r : 0));
          P[v] = sv * (D[v] - (k ? 0 : r));
          return P;
        };
        const id = [at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)].map((P) => vert(P, N, u === L ? v : u, 1.12));
        su * sv > 0 ? quad(id[0], id[3], id[2], id[1]) : quad(id[0], id[1], id[2], id[3]);
      }
  }
}
/** corda torcida: miolo e duas pernas enroladas (de perto) */
function rope(b: Mb, pts: P3[], r: number, c = HEMP): void {
  b.use(ROPE, c).tube(pts, r, 7, 5);
}
/** voltas de corda em torno de um eixo y */
function wraps(b: Mb, x: number, y: number, z: number, R: number, n: number, r: number, axis: 'x' | 'y' | 'z' = 'y', c = HEMP): void {
  for (let i = 0; i < n; i++) {
    b.use(ROPE, shade(c, 0.92 + (i % 3) * 0.06));
    const o = (i - (n - 1) / 2) * r * 1.85;
    const p: P2[] = [];
    const m = b.lo ? 4 : 6;
    for (let k = 0; k <= m; k++) {
      const a = (k / m) * Math.PI * 2;
      p.push([R + Math.cos(a) * r, o - Math.sin(a) * r]);
    }
    b.lathe(p, axis, x, y, z, b.lo ? 10 : 18);
  }
}
const rivet = (b: Mb, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', r = 0.011) => b.ball(r, x, y, z, 6, axis === 'x' ? 0.6 : 1, axis === 'y' ? 0.6 : 1, axis === 'z' ? 0.6 : 1);

/* ------------------------------ baú ------------------------------ */
const BROWN = 0xb0703a;
const BAND = 0x5b5148;
function chestBody(b: Mb): void {
  const { W, D, H, T } = CHEST;
  const n = 3;
  const h = H / n;
  for (let i = 0; i < n; i++) {
    const y = (i + 0.5) * h;
    for (const s of [1, -1]) {
      plank(b, W - 0.01, h - 0.007, T, 0, y, s * (D / 2 - T / 2), BROWN, i * 3 + s + 2);
      plank(b, T, h - 0.007, D - 2 * T, s * (W / 2 - T / 2), y, 0, BROWN, i * 5 + s + 4);
    }
  }
  // miolo escuro por trás das frestas e o fundo de tábuas
  b.use(WOOD, 0x7a4c28);
  for (const s of [1, -1]) b.box(W - 2 * T - 0.002, H - 0.02, 0.008, 0, H / 2, s * (D / 2 - T - 0.004), 0).box(0.008, H - 0.02, D - 2 * T, s * (W / 2 - T - 0.004), H / 2, 0, 0);
  for (let i = 0; i < 4; i++) plank(b, W - 2 * T, 0.04, (D - 2 * T) / 4 - 0.006, 0, 0.04, -D / 2 + T + ((D - 2 * T) * (i + 0.5)) / 4, 0x9a6638, i);
  // pés
  for (const x of [-1, 1]) for (const z of [-1, 1]) plank(b, 0.12, 0.045, 0.12, x * (W / 2 - 0.08), -0.012, z * (D / 2 - 0.08), 0x6a4424, x + z + 3);
  // cintas de ferro com rebites
  b.use(IRON, BAND);
  for (const x of [-1, 1]) {
    const X = x * (W / 2 - 0.16);
    for (const s of [1, -1]) {
      b.use(IRON, BAND).box(0.07, H, 0.012, X, H / 2, s * (D / 2 + 0.006), 0.004);
      b.use(IRON, 0x8d8375);
      for (const y of [0.05, 0.17, 0.29, 0.41]) rivet(b, X, y, s * (D / 2 + 0.013), 'z');
    }
    b.use(IRON, BAND).box(0.075, 0.012, D + 0.02, X, -0.001, 0, 0.003);
    // cantoneiras em L, em cima e embaixo
    for (const z of [-1, 1])
      for (const y of [0.05, H - 0.05]) {
        b.use(IRON, BAND).box(0.13, 0.085, 0.012, x * (W / 2 - 0.059), y, z * (D / 2 + 0.006), 0.004).box(0.012, 0.085, 0.13, x * (W / 2 + 0.006), y, z * (D / 2 - 0.059), 0.004);
        b.use(IRON, 0x8d8375);
        rivet(b, x * (W / 2 - 0.09), y, z * (D / 2 + 0.013), 'z');
        rivet(b, x * (W / 2 + 0.013), y, z * (D / 2 - 0.09), 'x');
      }
    // alça de corda com olhais
    const Y = H * 0.63;
    for (const z of [-0.12, 0.12]) b.use(IRON, 0x8d8375).lathe([[0.018, -0.006], [0.03, 0], [0.018, 0.006], [0.012, 0], [0.018, -0.006]], 'x', x * (W / 2 + 0.012), Y, z, 12);
    rope(b, [[x * (W / 2 - 0.004), Y, -0.12], [x * (W / 2 + 0.035), Y - 0.012, -0.115], [x * (W / 2 + 0.05), Y - 0.075, -0.06], [x * (W / 2 + 0.05), Y - 0.09, 0], [x * (W / 2 + 0.05), Y - 0.075, 0.06], [x * (W / 2 + 0.035), Y - 0.012, 0.115], [x * (W / 2 - 0.004), Y, 0.12]], 0.013);
  }
  // espelho da fechadura em latão, com buraco de chave
  b.use(S.steel, 0xd9a62e).face(rpoly([[-0.075, H - 0.02], [0.075, H - 0.02], [0.075, H - 0.12], [0, H - 0.17], [-0.075, H - 0.12]], 0.018), 0.014, 0, 0, D / 2 + 0.007, 0.004);
  b.use(S.plastic, 0x1c130b).cyl(0.012, 0.004, 'z', 0, H - 0.095, D / 2 + 0.0145, 10, 0).box(0.009, 0.034, 0.004, 0, H - 0.115, D / 2 + 0.0145, 0);
  // bolachas de craca e uma estrela do mar no canto: veio do oceano
  b.fine(() => {
    b.use([0.8, 0, 0, 0], 0xe9e2cf);
    for (const [x, y, r] of [[-0.4, 0.09, 0.016], [-0.37, 0.115, 0.012], [-0.41, 0.13, 0.01]]) b.lathe([[r, 0], [r * 0.55, r], [r * 0.4, r * 0.8], [0, r * 0.4]], 'z', x, y, D / 2 - 0.001, 8);
  });
}
/** origem na dobradiça, estende-se para +z */
function chestLid(b: Mb): void {
  const { W, D } = CHEST;
  const R = D / 2;
  const K = 0.62;
  const at = (a: number, r: number): P2 => [R - Math.cos(a) * r, 0.03 + Math.sin(a) * r * K];
  const n = 7;
  const T = 0.034;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI + 0.012;
    const a1 = ((i + 1) / n) * Math.PI - 0.012;
    // cada aduela é uma tábua chanfrada deitada no arco
    const [z0, y0] = at(a0, R - T / 2);
    const [z1, y1] = at(a1, R - T / 2);
    plank(b, W - 0.01, T, Math.hypot(z1 - z0, y1 - y0) + 0.004, 0, (y0 + y1) / 2, (z0 + z1) / 2, BROWN, i * 5 + 2, -Math.atan2(y1 - y0, z1 - z0));
  }
  // moldura de baixo e tampos em meia-lua
  for (const x of [-1, 1]) {
    const p: P2[] = [[0.02, 0.004]];
    for (let i = 0; i <= 12; i++) p.push(at((i / 12) * Math.PI, R - 0.03));
    p.push([D - 0.02, 0.004]);
    b.use(WOOD, 0x8a5228).plate(p, 0.032, x * (W / 2 - 0.022), 0, 0, 0.004);
  }
  for (const z of [0.02, D - 0.02]) plank(b, W - 0.01, 0.036, 0.04, 0, 0.02, z, BROWN, 3);
  b.use(WOOD, 0x6e4322).surf((u, v) => {
    const [z, y] = at(v * Math.PI, R - T - 0.002);
    return [mix(-W / 2 + 0.03, W / 2 - 0.03, u), y, z];
  }, 1, 8, { crease: 60 });
  // cintas acompanhando o arco, com rebites, e a presilha que cai sobre a fechadura
  for (const x of [-(W / 2 - 0.16), W / 2 - 0.16]) {
    b.use(IRON, BAND).surf((u, v) => {
      const [z, y] = at(-0.05 + v * (Math.PI + 0.1), R + 0.012);
      return [x + (u - 0.5) * 0.07, y, z];
    }, 1, b.lo ? 8 : 16, { two: 0.012, crease: 60, flip: true });
    b.use(IRON, 0x8d8375);
    for (let i = 1; i < 7; i++) {
      const [z, y] = at((i / 7) * Math.PI, R + 0.014);
      rivet(b, x, y, z, 'y');
    }
    // dobradiça
    b.use(IRON, BAND).cyl(0.014, 0.09, 'x', x, 0.0, -0.014, 10, 0.003).box(0.07, 0.07, 0.008, x, -0.045, -0.006, 0.002);
  }
  b.use(S.steel, 0xd9a62e).box(0.07, 0.13, 0.012, 0, 0.0, D + 0.022, 0.004).cyl(0.02, 0.02, 'z', 0, -0.05, D + 0.03, 12, 0.004);
  b.box(0.09, 0.05, 0.018, 0, 0.055, D + 0.012, 0.004);
}

/* ------------------------------ fogo comum ------------------------------ */
function log(b: Mb, x: number, y: number, z: number, len: number, r: number, ry: number, rz: number, i: number): void {
  b.at(x, y, z, () => {
    const c = [0x5f3d20, 0x6d4826, 0x523419][i % 3];
    b.use([0.95, 0, 0.3, 0.2], c).lathe([[r * 0.94, -len / 2], [r * 1.04, -len * 0.3], [r * 0.97, -len * 0.05], [r * 1.05, len * 0.25], [r * 0.95, len / 2]], 'x', 0, 0, 0, b.lo ? 6 : 10);
    // ponta serrada clara; a do meio, carvão com brasa
    b.use(WOOD, 0xc99a5e).cyl(r * 0.93, 0.004, 'x', len / 2, 0, 0, b.lo ? 6 : 10, 0);
    b.use([1, 0, 0.3, 0.4], 0x1a1513).lathe([[0, -len / 2 - 0.006], [r * 0.96, -len / 2 - 0.004], [r * 1.07, -len * 0.42], [r * 1.07, -len * 0.2], [r * 0.98, -len * 0.12]], 'x', 0, 0, 0, b.lo ? 6 : 10);
    b.light(0xff6a1c, 0.55);
    for (let k = 0; k < (b.lo ? 2 : 5); k++) b.box(len * 0.07, 0.006, r * 0.5, -len * (0.2 + k * 0.05), r * Math.cos(k * 1.3) * 1.045, r * Math.sin(k * 1.3) * 1.045, 0, k * 1.3);
  }, 0, ry, rz);
}
function cobble(b: Mb, x: number, y: number, z: number, r: number, sd: number): void {
  b.at(x, y, z, () => {
    const w = b.warp;
    b.warp = (v) => {
      v.x += Math.sin(v.y * 9 / r * 0.12 + sd * 1.7) * r * 0.13 + v.y * 0.16 * Math.sin(sd);
      v.y += Math.sin(v.x / r * 1.6 + sd) * r * 0.1;
      v.z += Math.cos(v.x / r * 1.9 + sd * 2.3) * r * 0.1;
    };
    b.box(r * 1.9, r * 1.35, r * 1.5, 0, 0, 0, r * 0.42);
    b.warp = w;
  }, Math.sin(sd * 3) * 0.14, sd * 0.9, Math.cos(sd * 5) * 0.14);
}
function stones(b: Mb, R: number, n: number, r: number, c: number[], skip = 0): void {
  for (let i = 0; i < n; i++) {
    const a = skip + (i / (skip ? n - 1 : n)) * (Math.PI * 2 - skip * 2) + (skip ? 0 : 0.2);
    b.use([0.96, 0, 0, 0.25], c[(i * 5) % c.length]);
    b.at(Math.cos(a) * R, r * 0.62, Math.sin(a) * R, () => cobble(b, 0, 0, 0, r * (0.86 + ((i * 7) % 4) * 0.07), i * 1.9), 0, -a + Math.PI / 2);
  }
}
const ash = (b: Mb, r: number) => {
  b.use([1, 0, 0.3, 0.4], 0x4a4541).lathe([[0, 0.03], [r * 0.5, 0.028], [r * 0.85, 0.014], [r, 0.003]].reverse() as P2[], 'y', 0, 0, 0, 20);
  b.light(0xff5a14, 0.5);
  for (let i = 0; i < (b.lo ? 4 : 11); i++) b.box(0.03, 0.014, 0.024, Math.cos(i * 2.4) * r * 0.42 * ((i % 4) / 3), 0.034, Math.sin(i * 2.4) * r * 0.42 * ((i % 4) / 3), 0.004, 0, i);
};

/* ------------------------------ fogueira (níveis 1–3) ------------------------------ */
function fire(b: Mb, lv: number): void {
  b.at(0, DECK, 0, () => {
    const r = 0.38 + lv * 0.06;
    // chapa de lata embaixo: fogo em cima de madeira não dá
    b.use(IRON, 0x5a534d).lathe([[r + 0.14, 0.004], [r + 0.15, 0.016], [r + 0.13, 0.02], [0, 0.014]], 'y', 0, 0, 0, b.lo ? 14 : 28);
    b.at(0, 0.014, 0, () => {
      ash(b, r * 0.9);
      stones(b, r, 10 + lv, 0.1 + lv * 0.006, lv >= 3 ? [0xb8755a, 0xa8674e, 0xc98a6c] : [0x8b8a92, 0x9d9a98, 0x787a84], lv >= 3 ? 0.62 : 0);
      for (let i = 0; i < 4; i++) log(b, Math.cos(i * 1.57 + 0.4) * 0.12, 0.075 + (i % 2) * 0.02, -Math.sin(i * 1.57 + 0.4) * 0.12, 0.36, 0.038, i * 1.57 + 0.4, -0.18, i);
    });
    // forquilhas e espeto de galho amarrados
    const X = r + 0.06;
    const px = (s: number) => (s > 0 && lv >= 3 ? 0.4 : s * X);
    for (const s of [1, -1]) {
      b.use([0.9, 0, 0.25, 0.15], 0x7a5230).tube([[px(s), 0, 0], [px(s) + s * 0.008, 0.25, 0.006], [px(s), 0.5, 0], [px(s), 0.56, 0]], 0.022, 8, 3);
      b.tube([[px(s), 0.5, 0], [px(s), 0.57, 0.03], [px(s), 0.66, 0.055]], 0.015, 7, 3).tube([[px(s), 0.5, 0], [px(s), 0.57, -0.03], [px(s), 0.65, -0.05]], 0.015, 7, 3);
      wraps(b, px(s), 0.49, 0, 0.024, 4, 0.006);
      b.use([0.96, 0, 0.22, 0.25], 0x8b8a92);
      cobble(b, px(s) + s * 0.02, 0.05, 0.062, 0.042, s + 3);
      cobble(b, px(s) + s * 0.02, 0.05, -0.062, 0.04, s + 6);
    }
    b.use(IRON, 0x6f6a66).bar([-X - 0.1, 0.58, 0], [px(1) + 0.07, 0.58, 0], 0.011, 8);
    // cabo do espeto: manivela de madeira
    b.bar([-X - 0.1, 0.58, 0], [-X - 0.1, 0.5, 0], 0.009, 6).use(WOOD, 0xb07a44).cyl(0.015, 0.09, 'x', -X - 0.14, 0.5, 0, 8, 0.004);
    if (lv >= 2) {
      // grelha: quadro de ferro, varetas, pés presos nas pedras e alças
      const Y = 0.44;
      const h = 0.25;
      b.use(IRON, 0x4d4a49);
      b.tube([[-h, Y, -h], [h, Y, -h]], 0.01, 6, 1).tube([[-h, Y, h], [h, Y, h]], 0.01, 6, 1).tube([[-h, Y, -h], [-h, Y, h]], 0.01, 6, 1).tube([[h, Y, -h], [h, Y, h]], 0.01, 6, 1);
      b.use(IRON, 0x77726e);
      const m = b.lo ? 7 : 12;
      for (let i = 1; i < m; i++) b.bar([-h + (i / m) * h * 2, Y + 0.006, -h], [-h + (i / m) * h * 2, Y + 0.006, h], 0.0055, b.lo ? 4 : 6);
      b.use(IRON, 0x4d4a49);
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * h, Y, z * h], [x * (h + 0.02), Y * 0.5, z * (h + 0.02)], [x * (h + 0.035), 0.02, z * (h + 0.035)]], 0.009, 6, 2);
      for (const z of [-1, 1]) b.tube([[-0.07, Y, z * h], [-0.07, Y + 0.025, z * (h + 0.06)], [0.07, Y + 0.025, z * (h + 0.06)], [0.07, Y, z * h]], 0.007, 6, 3);
    }
    if (lv >= 3) {
      // forninho de barro ao lado, com boca acesa e chaminé
      const cx = 0.5 + r * 0.5;
      const clay: Surf = [0.94, 0, 0.18, 0.15];
      b.at(cx, 0, 0, () => {
        b.use([0.96, 0, 0.22, 0.25], 0x8f8a86).lathe([[0.27, 0], [0.275, 0.05], [0.25, 0.06], [0, 0.06]], 'y', 0, 0, 0, 18);
        b.use(clay, 0xc4745a).lathe([[0.245, 0.05], [0.265, 0.13], [0.26, 0.25], [0.225, 0.37], [0.16, 0.46], [0.088, 0.505], [0.07, 0.515]], 'y', 0, 0, 0, b.lo ? 14 : 26);
        b.use(clay, 0xa9604a).lathe([[0.074, 0.49], [0.074, 0.58], [0.072, 0.86], [0.095, 0.88], [0.095, 0.92], [0.062, 0.92], [0.06, 0.6]], 'y', 0, 0, 0, b.lo ? 10 : 18);
        for (const y of [0.17, 0.33]) b.use(clay, 0xb56850).lathe([[0.255, y - 0.012], [0.272 - (y - 0.17) * 0.12, y], [0.255 - (y - 0.17) * 0.12, y + 0.012]], 'y', 0, 0, 0, b.lo ? 14 : 26);
        // chapeuzinho da chaminé
        b.use(IRON, 0x5a534d).lathe([[0.12, 0.98], [0.02, 1.04], [0, 1.045]], 'y', 0, 0, 0, 14).lathe([[0, 1.0], [0.02, 1.0], [0.12, 0.975]], 'y', 0, 0, 0, 14);
        for (let i = 0; i < 3; i++) b.bar([Math.cos(i * 2.1) * 0.082, 0.91, Math.sin(i * 2.1) * 0.082], [Math.cos(i * 2.1) * 0.085, 0.985, Math.sin(i * 2.1) * 0.085], 0.006, 5);
        // boca em arco virada para −z, com brasa dentro
        const arch = (k: number): P2[] => {
          const p: P2[] = [[-0.1 * k, 0.1], [-0.1 * k, 0.2]];
          for (let i = 0; i <= 8; i++) p.push([-Math.cos((i / 8) * Math.PI) * 0.1 * k, 0.2 + Math.sin((i / 8) * Math.PI) * 0.09 * k]);
          p.push([0.1 * k, 0.1]);
          return p;
        };
        b.use(clay, 0x9a5844).face(arch(1.28), 0.05, 0, 0, -0.243, 0.01);
        b.use([1, 0, 0, 0], 0x160d09).face(arch(0.98), 0.004, 0, 0, -0.27, 0);
        b.light(0xff7a24, 0.8).box(0.15, 0.02, 0.006, 0, 0.115, -0.274, 0.003).box(0.09, 0.03, 0.006, -0.01, 0.135, -0.274, 0.003);
      });
    }
  });
}

/* ------------------------------ purificador ------------------------------ */
function purifier(b: Mb): void {
  b.at(0, DECK, 0, () => {
    b.use(IRON, 0x5a534d).lathe([[0.36, 0.004], [0.37, 0.014], [0.35, 0.018], [0, 0.012]], 'y', 0, 0, 0, b.lo ? 14 : 26);
    b.at(0, 0.012, 0, () => {
      ash(b, 0.2);
      stones(b, 0.24, 9, 0.062, [0x8b8a92, 0x9d9a98, 0x787a84]);
      for (let i = 0; i < 3; i++) log(b, Math.cos(i * 2.09) * 0.075, 0.055, -Math.sin(i * 2.09) * 0.075, 0.24, 0.026, i * 2.09, -0.16, i);
    });
    // tripé de ferro com aro
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.use(IRON, 0x5b5a5e).tube([[c * 0.34, 0.012, s * 0.34], [c * 0.32, 0.04, s * 0.32], [c * 0.26, 0.46, s * 0.26], [c * 0.29, 0.56, s * 0.29]], 0.013, 7, 3).box(0.05, 0.012, 0.05, c * 0.345, 0.016, s * 0.345, 0.004, 0, -a);
    }
    b.lathe([[0.262, 0.452], [0.276, 0.46], [0.262, 0.468], [0.25, 0.46], [0.262, 0.452]], 'y', 0, 0, 0, b.lo ? 14 : 28);
    // panela de lata amassada, com friso, rebites e alças; por dentro também
    b.use([0.38, 0.8, 0.22, 0.25], 0xaeb7c2);
    b.lathe([[0, 0.462], [0.2, 0.462], [0.236, 0.48], [0.262, 0.56], [0.285, 0.72], [0.292, 0.8], [0.304, 0.808], [0.304, 0.82], [0.282, 0.82], [0.274, 0.72], [0.25, 0.56], [0.22, 0.5], [0, 0.5]], 'y', 0, 0, 0, b.lo ? 16 : 32);
    b.use([1, 0, 0.2, 0.2], 0x2a2624).lathe([[0, 0.46], [0.205, 0.46], [0.24, 0.478], [0.252, 0.51]], 'y', 0, 0, 0, b.lo ? 16 : 32);
    for (const s of [1, -1]) {
      b.use(IRON, 0x5b5a5e).box(0.02, 0.05, 0.12, s * 0.291, 0.72, 0, 0.005).tube([[s * 0.29, 0.73, -0.045], [s * 0.345, 0.735, -0.045], [s * 0.36, 0.735, 0], [s * 0.345, 0.735, 0.045], [s * 0.29, 0.73, 0.045]], 0.009, 7, 3);
    }
    // funil de plástico transparente em cima: o vapor bate, escorre pela calha e desce pelo cano
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.78;
      b.use([0.9, 0, 0.25, 0.15], 0xb58a4e).tube([[Math.cos(a) * 0.296, 0.76, Math.sin(a) * 0.296], [Math.cos(a) * 0.305, 0.93, Math.sin(a) * 0.305], [Math.cos(a) * 0.3, 0.985, Math.sin(a) * 0.3]], 0.011, 7, 2);
      wraps(b, Math.cos(a) * 0.3, 0.79, Math.sin(a) * 0.3, 0.012, 3, 0.004);
    }
    b.use([0.25, 0.1, 0, 0], 0x3a9ad8).lathe([[0.3, 0.965], [0.325, 0.965], [0.33, 0.985], [0.33, 1.0], [0.322, 1.0], [0.318, 0.98], [0.298, 0.978]], 'y', 0, 0, 0, b.lo ? 16 : 32);
    b.glass(0xc9efff, 0.24).lathe([[0.312, 0.985], [0.2, 1.1], [0.09, 1.2], [0.03, 1.25]], 'y', 0, 0, 0, b.lo ? 14 : 28);
    b.use([0.25, 0.1, 0, 0], 0x3a9ad8).lathe([[0.036, 1.235], [0.045, 1.25], [0.04, 1.285], [0.02, 1.295], [0, 1.297]], 'y', 0, 0, 0, 14);
    b.fine(() => {
      // gotinhas presas por dentro do funil
      b.use([0.05, 0, 0, 0], 0xbfeaff, 0.1);
      for (let i = 0; i < 22; i++) {
        const k = 0.12 + ((i * 7) % 10) * 0.075;
        const a = i * 2.4;
        b.ball(0.007, Math.cos(a) * (0.305 - k * 0.27), 0.99 + k * 0.26, Math.sin(a) * (0.305 - k * 0.27), 6, 1, 1.4, 1);
      }
    });
    // cano da calha até a garrafa pendurada, com o copo de coco embaixo
    b.use([0.3, 0.2, 0, 0], 0x57b7ea).tube([[0.325, 0.985, 0.03], [0.42, 0.97, 0.06], [0.5, 0.86, 0.09], [0.52, 0.7, 0.1], [0.52, 0.55, 0.1]], 0.014, 8, 5);
    b.at(0.52, 0, 0.1, () => {
      // caixotinho com a garrafa
      for (let i = 0; i < 3; i++) plank(b, 0.26, 0.022, 0.078, 0, 0.2, (i - 1) * 0.084, 0xb07a44, i);
      for (const x of [-1, 1]) for (const z of [-1, 1]) plank(b, 0.03, 0.19, 0.03, x * 0.105, 0.095, z * 0.1, 0x8a5a2a, x + z + 2);
      for (const z of [-1, 1]) plank(b, 0.21, 0.03, 0.014, 0, 0.09, z * 0.108, 0x9a6a3a, z + 1);
      b.glass(0xbfe8f4, 0.3).lathe([[0, 0.214], [0.074, 0.214], [0.082, 0.228], [0.082, 0.4], [0.064, 0.44], [0.032, 0.47], [0.03, 0.52]], 'y', 0, 0, 0, b.lo ? 12 : 22);
      b.use([0.05, 0, 0, 0], 0x56c4ee, 0.08).lathe([[0, 0.22], [0.07, 0.22], [0.076, 0.232], [0.076, 0.345], [0, 0.345]], 'y', 0, 0, 0, b.lo ? 12 : 22);
      b.use([0.9, 0, 0.1, 0.1], 0xb98a5a).cyl(0.031, 0.05, 'y', 0, 0.53, 0, 12, 0.006);
      wraps(b, 0, 0.478, 0, 0.034, 2, 0.005);
    });
    // concha de coco pendurada na alça
    b.use([0.85, 0, 0.2, 0.15], 0x5e3a20).lathe([[0, 0.565], [0.03, 0.57], [0.052, 0.6], [0.056, 0.632], [0.05, 0.632], [0.044, 0.604], [0.026, 0.582], [0, 0.578]], 'y', -0.37, 0, 0.0, 14);
    b.use(WOOD, 0xb07a44).bar([-0.345, 0.625, 0.02], [-0.375, 0.8, 0.03], 0.008, 6);
  });
}

/* ------------------------------ vela ------------------------------ */
function mast(b: Mb): void {
  b.at(0, DECK, 0, () => {
    // carlinga: quatro cunhas em volta do pé e duas travessas parafusadas
    for (const s of [1, -1]) {
      plank(b, 0.86, 0.09, 0.15, 0, 0.045, s * 0.19, 0x8a5a2a, s + 2);
      plank(b, 0.15, 0.1, 0.24, s * 0.21, 0.12, 0, 0x9a6a3a, s + 5);
      plank(b, 0.3, 0.1, 0.1, 0, 0.14, s * 0.16, 0xa8703a, s + 8);
      b.use(IRON, 0x8d8983);
      for (const x of [-0.34, 0.34]) b.cyl(0.02, 0.02, 'y', x, 0.1, s * 0.19, 6, 0.003).cyl(0.03, 0.006, 'y', x, 0.092, s * 0.19, 12, 0);
    }
    // mastro: tronco descascado, afina e é levemente torto
    b.use([0.85, 0, 0.18, 0.1], 0x9a6836).lathe([[0.105, 0.0], [0.108, 0.5], [0.1, 1.4], [0.095, 2.3], [0.086, 3.3], [0.072, 4.25], [0.066, 4.4], [0.03, 4.44], [0, 4.445]], 'y', 0, 0, 0, b.lo ? 9 : 16);
    b.fine(() => {
      b.use([0.95, 0, 0.2, 0.2], 0x6d4826);
      for (let i = 0; i < 6; i++) b.ball(0.022, Math.cos(i * 2.2) * 0.09, 0.6 + i * 0.6, Math.sin(i * 2.2) * 0.09, 7, 1, 1.5, 1);
    });
    wraps(b, 0, 0.24, 0, 0.112, 5, 0.012);
    wraps(b, 0, 4.22, 0, 0.078, 5, 0.011);
    wraps(b, 0, 1.02, 0, 0.107, 4, 0.011);
    // estais curtos, abaixo do pano (que gira com o vento): cantos → mastro, com olhal e esticador de madeira
    const h = CELL / 2 - 0.09;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const e: P3 = [x * h, 0.05, z * h];
        const at = (k: number): P3 => [e[0] * (1 - k) + x * 0.06 * k, mix(e[1], 1.02, k), e[2] * (1 - k) + z * 0.05 * k];
        rope(b, [at(0.1), at(1)], 0.0095);
        rope(b, [at(0.022), [at(0.06)[0] + 0.012, at(0.06)[1], at(0.06)[2]], at(0.1)], 0.007);
        rope(b, [at(0.022), [at(0.06)[0] - 0.012, at(0.06)[1], at(0.06)[2]], at(0.1)], 0.007);
        b.use([0.8, 0, 0.1, 0.05], 0x8a5a2a).ball(0.03, ...at(0.1), 10, 1, 0.8, 1);
        b.use(IRON, 0x8d8983).cyl(0.04, 0.012, 'y', e[0], 0.006, e[2], 12, 0.003).lathe([[0.018, -0.006], [0.026, 0], [0.018, 0.006], [0.012, 0], [0.018, -0.006]], 'x', e[0], 0.04, e[2], 12);
      }
    // cunho com a adriça enrolada
    b.use(WOOD, 0x7a4e26).box(0.03, 0.26, 0.036, 0, 1.4, -0.125, 0.012).box(0.03, 0.07, 0.04, 0, 1.4, -0.1, 0.008);
    for (let i = 0; i < 4; i++) rope(b, [[-0.022, 1.45 + i * 0.008, -0.13 - i * 0.004], [0.022, 1.4, -0.147 - i * 0.004], [-0.022, 1.35 - i * 0.008, -0.13 - i * 0.004], [0.0, 1.33 - i * 0.008, -0.122], [0.024, 1.36, -0.12], [-0.0, 1.47, -0.12]], 0.0085);
    rope(b, [[0.01, 1.35, -0.13], [0.05, 1.2, -0.14], [0.06, 1.0, -0.13], [0.0, 0.93, -0.14], [-0.06, 1.0, -0.14], [-0.04, 1.2, -0.14], [0, 1.34, -0.13]], 0.0085);
    rope(b, [[0.012, 1.46, -0.125], [0.03, 2.8, -0.105], [0.02, 4.12, -0.085]], 0.0085);
    // moitão no topo
    b.use(WOOD, 0x7a4e26).box(0.06, 0.1, 0.05, 0.02, 4.12, -0.1, 0.018).use(IRON, 0x8d8983).cyl(0.03, 0.066, 'x', 0.02, 4.12, -0.1, 12, 0.004);
    // birutinha dourada
    b.use(S.steel, 0xe8b53a).ball(0.045, 0, 4.49, 0, 12);
  });
}
/** verga de cima: gira com o pano. Origem no eixo do mastro, no convés */
function yard(b: Mb): void {
  const Y = 4.3;
  b.use([0.85, 0, 0.18, 0.1], 0xa8743c).lathe([[0, -1.36], [0.03, -1.35], [0.038, -1.2], [0.05, 0], [0.038, 1.2], [0.03, 1.35], [0, 1.36]], 'x', 0, Y - 0.02, 0.2, b.lo ? 7 : 12);
  wraps(b, 0, Y - 0.02, 0.2, 0.052, 7, 0.011, 'x');
  // estropo que abraça o mastro
  for (const d of [-0.03, 0.03]) rope(b, [[-0.02, Y - 0.05 + d, 0.24], [0.1, Y - 0.05 + d, 0.08], [0.06, Y - 0.05 + d, -0.09], [-0.06, Y - 0.05 + d, -0.09], [-0.1, Y - 0.05 + d, 0.08], [0.02, Y - 0.05 + d, 0.24]], 0.011);
  // envergues: volta de corda em cada ilhós
  for (let i = 0; i < 11; i++) wraps(b, -1.18 + i * 0.236, Y - 0.028, 0.21, 0.05, 2, 0.0065, 'x', 0xe8d2a0);
}
function sailCloth(): THREE.BufferGeometry {
  const lo = lod() === 1;
  const W = 2.5;
  const H = 3.2;
  const nx = lo ? 12 : 26;
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const c = new THREE.Color();
  // x, y em metros a partir do meio → ponto do pano inflado
  const at = (x: number, y: number, dz = 0): P3 => {
    const u = x / (W / 2);
    const v = y / (H / 2);
    const belly = (1 - Math.abs(u) ** 2.2) * (1 - v * v) + 0.06 * (1 - v) * (1 - u * u);
    const fold = Math.sin(u * 17 + v * 3) * 0.012 * (0.4 + Math.max(0, v)) + Math.sin(u * 7 - v * 9) * 0.01;
    return [x, v < -0.8 ? y + (1 - u * u) * 0.16 * ((-0.8 - v) / 0.2) : y, belly * 0.5 + fold + dz];
  };
  const sheet = (x0: number, x1: number, y0: number, y1: number, mx: number, my: number, hex: number, dz: number, hem: number) => {
    const o = P.length / 3;
    // a bainha e a costura são linhas próprias, com cor cheia
    const ys = [y0, y0 + hem, ...Array.from({ length: my - 1 }, (_, i) => mix(y0 + hem, y1 - hem, (i + 1) / my)), y1 - hem, y1];
    const xs = [x0, x0 + hem, ...Array.from({ length: mx - 1 }, (_, i) => mix(x0 + hem, x1 - hem, (i + 1) / mx)), x1 - hem, x1];
    ys.forEach((y, j) =>
      xs.forEach((x, i) => {
        P.push(...at(x, y, dz));
        const rim = i === 0 || j === 0 || i === xs.length - 1 || j === ys.length - 1;
        c.set(hex).multiplyScalar((rim ? 0.72 : 1) * (0.96 + 0.04 * Math.sin(x * 31) * Math.sin(y * 29)));
        C.push(c.r, c.g, c.b);
        if (i && j) {
          const a = o + j * xs.length + i;
          const q = xs.length;
          I.push(a - q - 1, a - q, a, a - q - 1, a, a - 1);
        }
      }),
    );
  };
  for (let i = 0; i < 6; i++) sheet(-W / 2, W / 2, -H / 2 + (i * H) / 6, -H / 2 + ((i + 1) * H) / 6, nx, lo ? 2 : 5, i % 2 ? 0xfff0d2 : 0xf58ca4, 0, 0.022);
  for (const d of [0.012, -0.012]) {
    sheet(0.42, 0.82, -0.97, -0.63, 4, 4, 0x7fc4c9, d, 0.02);
    sheet(-0.88, -0.54, 0.34, 0.74, 4, 4, 0xf2c25a, d, 0.02);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/* ------------------------------ bancada ------------------------------ */
function bench(b: Mb): void {
  b.at(0, DECK, 0, () => {
    const Y = 0.82;
    // tampo: quatro pranchas grossas com pinos, travessa embaixo
    for (let i = 0; i < 4; i++) {
      plank(b, 1.27, 0.07, 0.176, 0, Y, -0.27 + i * 0.18, 0xc8945a, i * 3 + 1);
      b.fine(() => {
        b.use(WOOD, 0x7a4e26);
        for (const x of [-0.55, 0.55]) for (const q of [-0.045, 0.045]) b.cyl(0.011, 0.004, 'y', x, Y + 0.0355, -0.27 + i * 0.18 + q, 8, 0);
      });
    }
    for (const x of [-0.55, 0.55]) {
      plank(b, 0.08, 0.07, 0.66, x, Y - 0.068, 0, 0x8a5a2a, x > 0 ? 2 : 6);
      for (const z of [-1, 1]) plank(b, 0.09, 0.8, 0.085, x, 0.39, z * 0.27, 0x9a6a3a, z + (x > 0 ? 3 : 7), z * -0.03);
      plank(b, 0.05, 0.07, 0.5, x, 0.2, 0, 0x8a5a2a, x > 0 ? 1 : 4);
      for (const z of [-1, 1]) wraps(b, x, 0.2, z * 0.27, 0.066, 3, 0.009);
    }
    // escoras em diagonal atrás
    plank(b, 1.2, 0.05, 0.03, 0, 0.47, 0.325, 0x8a5a2a, 3, 0, 0, 0.42);
    // prateleira de ripas
    for (let i = 0; i < 5; i++) plank(b, 1.1, 0.025, 0.096, 0, 0.255, -0.21 + i * 0.105, 0xa8703a, i * 2);
    // painel de ferramentas com moldura e pregos
    for (let i = 0; i < 4; i++) plank(b, 1.22, 0.142, 0.026, 0, 0.955 + i * 0.147, 0.345, 0xa8713c, i * 5 + 1);
    for (const x of [-1, 1]) plank(b, 0.055, 0.68, 0.05, x * 0.6, 1.17, 0.35, 0x7a4e26, x + 3);
    plank(b, 1.27, 0.04, 0.07, 0, 1.53, 0.345, 0x8a5a2a, 2);
    const Z = 0.325;
    const nail = (x: number, y: number) => b.use(IRON, 0x9a958e).cyl(0.007, 0.05, 'z', x, y, Z - 0.015, 6, 0.001);
    // serrote pendurado: lâmina com dentes e punho vazado
    const saw: P2[] = [[0, 0.03], [0.34, 0.0], [0.34, -0.035]];
    for (let i = 0; i <= 17; i++) saw.push([0.34 - i * 0.02, -0.035 - i * 0.0033 - (i % 2 ? 0.012 : 0)]);
    saw.push([0, -0.09]);
    b.at(0.02, 1.36, Z - 0.022, () => {
      b.use(S.steel, 0xc3c9cf).face(saw, 0.004, 0, 0, 0, 0);
      b.use(WOOD, 0x9a5a2a).face(rpoly([[-0.13, 0.045], [-0.02, 0.05], [0.02, 0.03], [0.02, -0.09], [-0.03, -0.11], [-0.12, -0.1], [-0.15, -0.04]], 0.022), 0.022, 0, 0, 0, 0.007, [rpoly([[-0.1, 0.015], [-0.04, 0.018], [-0.03, -0.05], [-0.09, -0.065]], 0.015)]);
      b.use(S.steel, 0xd9a62e).cyl(0.008, 0.026, 'z', -0.005, 0.01, 0, 8, 0.002).cyl(0.008, 0.026, 'z', -0.005, -0.06, 0, 8, 0.002);
    });
    nail(-0.045, 1.378);
    // martelo, chave e alicate
    b.at(-0.38, 1.27, Z - 0.025, () => {
      b.use(WOOD, 0xb07a44).lathe([[0, -0.2], [0.016, -0.2], [0.018, -0.12], [0.012, -0.02], [0.013, 0.1]], 'y', 0, 0, 0, 10);
      b.use(S.iron, 0x5f656c).box(0.075, 0.042, 0.036, 0, 0.115, 0, 0.007).cyl(0.021, 0.035, 'x', 0.052, 0.115, 0, 12, 0.004).plate([[-0.012, 0.008], [0.012, 0.008], [0.012, -0.008], [-0.012, -0.008]], 0.05, -0.058, 0.108, 0, 0.003);
    });
    nail(-0.36, 1.355);
    nail(-0.4, 1.355);
    b.at(-0.2, 1.28, Z - 0.02, () => b.use(S.steel, 0x9aa2ab).face(rpoly([[-0.012, -0.13], [0.012, -0.13], [0.012, 0.07], [0.034, 0.1], [0.03, 0.135], [0.011, 0.105], [-0.011, 0.105], [-0.03, 0.135], [-0.034, 0.1], [-0.012, 0.07]], 0.005), 0.009, 0, 0, 0, 0.002));
    nail(-0.2, 1.36);
    // rolo de corda no gancho
    for (let i = 0; i < 4; i++) {
      const R = 0.075 - i * 0.004;
      b.use(ROPE, shade(HEMP, 0.9 + i * 0.05)).lathe(Array.from({ length: 7 }, (_, k) => [R + Math.cos((k / 6) * 6.283) * 0.0085, -Math.sin((k / 6) * 6.283) * 0.0085] as P2), 'z', 0.48, 1.0 + 0.22 - i * 0.004, Z - 0.024 - i * 0.011, b.lo ? 12 : 22);
    }
    nail(0.48, 1.298);
    // morsa: corpo, mordente que corre, fuso e alavanca
    const Yt = Y + 0.035;
    b.at(-0.44, Yt, -0.2, () => {
      const IR = 0x49616e;
      b.use(S.paint, IR).box(0.15, 0.022, 0.15, 0, 0.011, 0, 0.006).lathe([[0.05, 0.02], [0.038, 0.045], [0.042, 0.06]], 'y', 0, 0, 0, 14);
      b.box(0.085, 0.05, 0.15, 0, 0.082, 0.01, 0.012).box(0.15, 0.075, 0.04, 0, 0.135, 0.035, 0.01);
      b.box(0.15, 0.09, 0.036, 0, 0.128, -0.075, 0.01).box(0.06, 0.036, 0.14, 0, 0.078, -0.09, 0.006);
      b.use(S.steel, 0xc3c9cf).box(0.14, 0.03, 0.008, 0, 0.155, 0.012, 0.001).box(0.14, 0.03, 0.008, 0, 0.155, -0.054, 0.001);
      b.cyl(0.013, 0.13, 'z', 0, 0.098, -0.155, 12, 0.002).cyl(0.022, 0.024, 'z', 0, 0.098, -0.215, 12, 0.004).cyl(0.0065, 0.17, 'x', 0.015, 0.098, -0.215, 8, 0.001).ball(0.011, 0.1, 0.098, -0.215, 8).ball(0.011, -0.07, 0.098, -0.215, 8);
      // ripa presa entre os mordentes
      b.use(WOOD, 0xe0bd84).box(0.05, 0.22, 0.05, 0.0, 0.21, -0.021, 0.004);
      for (const [x, z] of [[-0.055, 0.055], [0.055, 0.055], [-0.055, -0.055], [0.055, -0.055]]) b.use(IRON, 0x8d8983).cyl(0.009, 0.01, 'y', x, 0.025, z, 6, 0.001);
    });
    // plaina, aparas, projeto desenhado, lápis e lata de pregos
    b.at(0.02, Yt, -0.17, () => {
      b.use(WOOD, 0x8a4f26).box(0.24, 0.055, 0.065, 0, 0.028, 0, 0.01).ball(0.021, 0.085, 0.07, 0, 10).box(0.03, 0.06, 0.022, -0.075, 0.08, 0, 0.009, 0, 0, 0.3);
      b.use(S.steel, 0xc3c9cf).box(0.007, 0.075, 0.046, -0.002, 0.075, 0, 0.001, 0, 0, 0.7);
    }, 0, 0.25);
    b.use(WOOD, 0xf0d6a4);
    for (let i = 0; i < (b.lo ? 4 : 10); i++) {
      const x = 0.05 + Math.cos(i * 2.3) * 0.16;
      const z = -0.16 + Math.sin(i * 1.7) * 0.12;
      const R = 0.012 + (i % 3) * 0.004;
      b.surf((u, v) => {
        const a = u * 7;
        return [x + Math.cos(a) * R * (1 - u * 0.4) + v * 0.004, Yt + R + Math.sin(a) * R * (1 - u * 0.4), z + (v - 0.5) * 0.024 + u * 0.01];
      }, b.lo ? 5 : 9, 1, { two: 0.0012, crease: 70 });
    }
    b.at(0.37, Yt + 0.002, -0.1, () => {
      b.use([0.95, 0, 0, 0], 0xf3e6c4).box(0.32, 0.002, 0.24, 0, 0, 0, 0);
      b.use([0.95, 0, 0, 0], 0x4a78a8);
      const ln = (x0: number, z0: number, x1: number, z1: number) => b.box(Math.hypot(x1 - x0, z1 - z0), 0.0012, 0.004, (x0 + x1) / 2, 0.0014, (z0 + z1) / 2, 0, 0, -Math.atan2(z1 - z0, x1 - x0));
      ln(-0.11, 0.05, 0.11, 0.05);
      ln(-0.11, 0.05, -0.08, 0.085);
      ln(0.11, 0.05, 0.08, 0.085);
      ln(-0.08, 0.085, 0.08, 0.085);
      ln(0, 0.05, 0, -0.09);
      ln(0, -0.09, 0.075, 0.03);
      ln(0.075, 0.03, 0, 0.03);
      b.use(S.paint, 0xe8b21c).cyl(0.005, 0.13, 'x', 0.05, 0.006, -0.1, 6, 0);
      b.use(WOOD, 0xe0bd84).lathe([[0, 0.016], [0.005, 0]], 'x', 0.115, 0.006, -0.1, 6);
    }, 0, -0.2);
    b.at(0.55, Yt, 0.2, () => {
      b.use([0.35, 0.8, 0.15, 0.2], 0xb6bcc2).lathe([[0, 0], [0.045, 0], [0.047, 0.01], [0.045, 0.1], [0.048, 0.105], [0.04, 0.105], [0.04, 0.05], [0, 0.05]], 'y', 0, 0, 0, b.lo ? 10 : 18);
      b.use([0.6, 0, 0, 0], 0xd8543c).lathe([[0.0465, 0.03], [0.0465, 0.075]], 'y', 0, 0, 0, b.lo ? 10 : 18);
      b.use(IRON, 0xa7a39c);
      for (let i = 0; i < 9; i++) b.bar([Math.cos(i * 2.4) * 0.018, 0.05, Math.sin(i * 2.4) * 0.018], [Math.cos(i * 2.4) * 0.034, 0.125 + (i % 3) * 0.008, Math.sin(i * 2.4) * 0.034], 0.0024, 4);
    });
    // embaixo: caixa de ferramentas vermelha, balde e sarrafos
    b.at(0.3, 0.268, -0.02, () => {
      b.use(S.paint, 0xc3402f).box(0.36, 0.15, 0.2, 0, 0.075, 0, 0.012);
      b.loft([-1, 1].map((s) => [[s * 0.18, 0.152, -0.1], [s * 0.18, 0.152, 0.1], [s * 0.176, 0.2, 0.045], [s * 0.176, 0.2, -0.045]] as P3[]), 30);
      b.use(S.steel, 0xc3c9cf).tube([[-0.07, 0.198, 0], [-0.065, 0.24, 0], [0.065, 0.24, 0], [0.07, 0.198, 0]], 0.008, 7, 3);
      for (const x of [-0.1, 0.1]) b.box(0.035, 0.045, 0.01, x, 0.145, -0.103, 0.003);
    }, 0, 0.12);
    b.at(-0.28, 0.268, 0.02, () => {
      b.use([0.35, 0.8, 0.2, 0.25], 0x9fb0bc).lathe([[0, 0], [0.085, 0], [0.09, 0.008], [0.118, 0.2], [0.124, 0.206], [0.112, 0.206], [0.086, 0.02], [0, 0.016]], 'y', 0, 0, 0, b.lo ? 12 : 22);
      b.use(IRON, 0x6f6a66).tube([[-0.118, 0.195, 0], [-0.1, 0.13, 0.095], [0, 0.1, 0.125], [0.1, 0.13, 0.095], [0.118, 0.195, 0]], 0.005, 5, 4);
      b.use(WOOD, 0xb07a44);
      for (let i = 0; i < 3; i++) b.bar([-0.03 + i * 0.03, 0.02, 0.02 - i * 0.02], [-0.07 + i * 0.07, 0.38, 0.03 - i * 0.03], 0.012, 7);
    });
  });
}

/* ------------------------------ montagem ------------------------------ */
export function buildProp(k: PropK, lv = 1): Prop {
  initMats();
  const root = new THREE.Group();
  const o: Prop = { root };
  if (k === 'chest') {
    const g = new THREE.Group();
    g.rotation.y = Math.PI;
    g.position.y = DECK + 0.035;
    g.add(two(chestBody, old('chestB', () => chestGeos(RAFT_CHEST).body), MAT.wood));
    o.lid = new THREE.Group();
    o.lid.position.set(0, CHEST.H, -CHEST.D / 2);
    o.lid.add(two(chestLid, old('chestL', () => chestGeos(RAFT_CHEST).lid), MAT.wood));
    g.add(o.lid);
    root.add(g);
  } else if (k === 'sail') {
    root.add(two(mast, old('sail', () => pieceGeo('sail')), MAT.wood));
    o.swing = new THREE.Group();
    o.swing.position.y = DECK;
    o.swing.add(two(yard, old('yard', () => new THREE.CylinderGeometry(0.045, 0.045, 2.7, 6).rotateZ(Math.PI / 2).translate(0, 4.28, 0.2)), PLAIN()));
    o.cloth = new THREE.Mesh((CLOTH[lod()] ??= sailCloth()), MAT.cloth);
    o.cloth.position.set(0, 4.3 - 1.6, 0.22);
    o.cloth.castShadow = true;
    o.swing.add(o.cloth);
    root.add(o.swing);
  } else {
    const lvl = k === 'fire' ? Math.max(1, Math.min(3, lv)) : 0;
    root.add(two((b) => (k === 'fire' ? fire(b, lvl) : k === 'bench' ? bench(b) : purifier(b)), old(k + lvl, () => pieceGeo(k, lvl)), k === 'bench' ? MAT.wood : MAT.vc));
    if (k === 'fire') o.flame = [0, DECK + 0.06, 0];
    if (k === 'purifier') {
      o.flame = [0, DECK + 0.05, 0];
      o.water = new THREE.Mesh((WATER ??= new THREE.CylinderGeometry(0.268, 0.268, 0.012, 28)), MAT.water);
      o.water.position.y = DECK + 0.74;
      root.add(o.water);
    }
  }
  return o;
}
let WATER: THREE.BufferGeometry | undefined;
const CLOTH: THREE.BufferGeometry[] = [];
let plain: THREE.Material | null = null;
const PLAIN = () => (plain ??= new THREE.MeshLambertMaterial({ color: 0xa8743c }));
