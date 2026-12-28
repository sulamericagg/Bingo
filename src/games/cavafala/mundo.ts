/* ============================================================
 *  CAVA & FALA — O MUNDO DA VILA (relevo contínuo de 128 m).
 *  No centro fica o morro que cobre a vila; em volta, cinco terras
 *  que se misturam sem emenda: montanha (com caverna de cristal atrás
 *  da cachoeira), floresta, cânion em degraus com arco de pedra,
 *  praia e lago. Um rio nasce na ravina da ponte e corre até o mar.
 *  Ilhas flutuantes por cima. Tudo sai da semente: igual em todo
 *  aparelho (co-op). Nada de DOM aqui: roda em teste no Node.
 * ============================================================ */
import * as THREE from 'three';
import { M, type Theme } from './data';
import { clamp, fbm2, lerp, noise2, noise3, smooth } from './noise';
import { Terrain } from './terrain';
import type { TownLayout } from './town';

/** lado do mapa (m), raio até onde se anda/nada e nível da água */
export const LADO = 128;
export const MUNDO_R = 61;
export const AGUA = 7;

export const enum Bio {
  Campina = 0,
  Montanha = 1,
  Floresta = 2,
  Canion = 3,
  Praia = 4,
  Lago = 5,
}

export interface Marco {
  k: 'arco' | 'cachoeira' | 'caverna' | 'pico' | 'ilha' | 'lago' | 'floresta' | 'praia' | 'canion';
  x: number;
  y: number;
  z: number;
}

export interface Mundo {
  /** colunas: nº por lado, passo e canto */
  n: number;
  vs: number;
  o: number;
  /** altura do relevo (antes de cavar), inclinação, bioma e cor da grama (rgb linear) */
  H: Float32Array;
  slope: Float32Array;
  bio: Uint8Array;
  tint: Float32Array;
  marcos: Marco[];
  /** quedas d'água: topo e pé */
  quedas: { x: number; z: number; y0: number; y1: number; w: number; yaw: number }[];
  /** lago de lava no topo (vulcão) */
  lava: { x: number; y: number; z: number; r: number } | null;
  /** salão da caverna de cristal (cristais e baú) */
  salao: { x: number; y: number; z: number; r: number };
}

/** cor da grama por bioma: campina, montanha, floresta, cânion, praia, lago */
const GRAMA: Record<string, string[]> = {
  pesca: ['#7fd35a', '#6fb458', '#4fa94a', '#e2a05a', '#b9d86c', '#74d070'],
  neve: ['#f4f9ff', '#e8f1ff', '#e2efff', '#bfe4ff', '#a4dc8e', '#eef7ff'],
  deserto: ['#f1d27a', '#c48a60', '#7cc65a', '#e8924c', '#f6dc90', '#98d46e'],
  caverna: ['#5ad6a0', '#7d6dd2', '#3fb8a0', '#c86ab0', '#86c8f0', '#58c2d2'],
};
const NEVE_PICO: Record<string, string> = { pesca: '#ffffff', neve: '#ffffff', deserto: '#6a4038', caverna: '#b9a4ff' };

/** terreiros dos marcos: (u, z, raio, altura) — ruínas, barco, árvore gigante */
const PLANOS: [number, number, number, number][] = [
  [-36, -30, 6, 14.6],
  [36, -34, 4, 8.3],
  [-37, 26, 4, 12.2],
];

export function tamanho(vs: number): { n: number; ny: number } {
  return { n: Math.round(LADO / vs / 16) * 16, ny: Math.round(32 / vs / 16) * 16 };
}

export function genMundo(th: Theme, vs: number, detail: boolean, variant: number): { T: Terrain; L: TownLayout; W: Mundo } {
  const { n, ny } = tamanho(vs);
  const o = (-n * vs) / 2;
  const T = new Terrain({ nx: n, ny, nz: n, vs, ox: o, oy: 0, oz: o }, th, detail);
  const seed = th.seed + variant * 7919;
  const floorY = 8;
  const ravZ = 14.5 + ((variant % 3) - 1) * 0.6;
  const ravHalf = 2.1;
  const plateau = floorY + 6.6 + th.cover;
  /** espelho: metade das partidas tem a montanha do outro lado */
  const mx = (variant >> 1) % 2 ? -1 : 1;
  const ceil = th.cave ? 31.6 : 999;

  const nn = n * n;
  const H = new Float32Array(nn);
  const slope = new Float32Array(nn);
  const bio = new Uint8Array(nn);
  const tint = new Float32Array(nn * 3);
  const teto = th.cave ? new Float32Array(nn) : null;
  const rio = new Float32Array(nn);
  const cor = (GRAMA[th.id] ?? GRAMA.pesca).map((c) => new THREE.Color(c));
  const pico = new THREE.Color(NEVE_PICO[th.id] ?? '#ffffff');
  const linhaNeve = th.id === 'deserto' ? 20 : th.id === 'neve' ? 12 : 21.5;
  const TC = new THREE.Color();
  const zRio = (x: number): number => {
    const a = Math.abs(x);
    return ravZ - 9 * smooth(13, 40, a) + Math.sin(x * 0.16) * 2.2 * smooth(15, 28, a);
  };

  // ---------------- 1. colunas ----------------
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++) {
      const x = o + i * vs,
        z = o + k * vs;
      const c = k * n + i;
      const u = x * mx;
      const wob = (fbm2(x * 0.05, z * 0.05, seed + 21, 3) - 0.5) * 14;
      const dist = (a: number, b: number) => Math.hypot(u - a, z - b) + wob;
      const wM = smooth(25, 9, dist(34, 31));
      const wF = smooth(27, 14, dist(-36, 25));
      const wC = smooth(27, 14, dist(-34, -28));
      const wP = smooth(28, 14, dist(32, -30));
      const wL = smooth(17, 9, dist(-3, 45) - wob * 0.6);
      const r = Math.hypot(x, z);
      const hill = smooth(29.5, 20, Math.hypot(x, (z - 4) * 0.92));
      const bruto = fbm2(x * 0.045, z * 0.045, seed, 4);
      const fino = fbm2(x * 0.16, z * 0.16, seed + 7, 2) - 0.5;
      // planície ondulada
      let h = 9.2 + (bruto - 0.42) * 9 + fino * 0.9;
      // floresta: colinas mais altas; praia: baixinha com dunas
      h += wF * (1.6 + Math.sin(x * 0.16 + 1) * Math.cos(z * 0.14) * 1.8);
      h = lerp(h, 7.9 + Math.max(0, bruto - 0.4) * 5 + Math.sin(x * 0.4 + z * 0.22) * 0.25, wP);
      // cânion: degraus de argila
      if (wC > 0) {
        const s = fbm2(x * 0.075 + 40, z * 0.075, seed + 31, 3) * 5.4 - 0.9;
        const f = Math.floor(s);
        const step = f + smooth(0.72, 1, s - f);
        h = lerp(h, 8.4 + clamp(step, 0, 4) * 3.5 + fino * 0.7, wC);
      }
      // montanha: cristas
      if (wM > 0) {
        const cr = 1 - Math.abs(2 * fbm2(x * 0.07, z * 0.07, seed + 41, 4) - 1);
        const cone = smooth(23, 1, Math.hypot(u - 34, z - 31));
        h += wM * (cone * 13 + cr * cr * 7.5 * (0.35 + cone * 0.65));
      }
      // lago no pé do morro
      h = lerp(h, 4.3, smooth(10.5, 6, Math.hypot(u + 3, (z - 45) * 1.15) + wob * 0.18));
      // morro da vila por cima de tudo
      h = lerp(h, plateau + (bruto - 0.5) * 2.6, hill);
      if (th.id === 'deserto') h += Math.sin(x * 0.35 + z * 0.12) * 0.3 * (1 - wM) * (1 - wC);
      // costa recortada (na caverna, parede de pedra até o teto)
      const ang = Math.atan2(z, x);
      const Rc = 49 + fbm2(Math.cos(ang) * 2.2 + 9, Math.sin(ang) * 2.2 + 9, seed + 3, 3) * 13;
      if (!th.cave) h = lerp(h, 3.2, smooth(Rc - 9, Rc + 3, r));
      // o rio: canal com margem que abre longe da ponte
      const ax = Math.abs(x);
      const half = ravHalf + (noise2(x * 0.2, 3, seed + 9) - 0.5) * 0.7 + smooth(16, 50, ax) * 2.6;
      rio[c] = Math.abs(z - zRio(x)) - half;
      const abre = smooth(14, 26, ax);
      if (abre > 0) h = Math.min(h, lerp(99, Math.max(4.4, 6.3 + (rio[c] > 0 ? rio[c] * 0.95 : rio[c] * 0.85) + Math.max(0, rio[c] - 5) ** 2 * 0.2), abre > 0.02 ? 1 : 0) + (1 - abre) * 14);
      // terreiros planos onde ficam os marcos
      for (const [a, b, rr, hh] of PLANOS) {
        const dd = Math.hypot(u - a, z - b);
        if (dd < rr + 4) h = lerp(h, hh, smooth(rr + 4, rr, dd));
      }
      if (th.cave) {
        const par = smooth(Rc - 6, Rc - 1, r);
        h = lerp(h, 34, par);
        rio[c] += par * 12;
      }
      H[c] = h;
      if (teto) teto[c] = ceil - fbm2(x * 0.09, z * 0.09, seed + 5, 3) * 3 - smooth(0.6, 0.92, noise2(x * 0.32, z * 0.32, seed + 3)) * 4.5;
      // bioma dominante + cor da grama misturada
      const ws = [0.35 + hill * 0.8, wM, wF, wC, wP, wL * 0.9];
      let b = 0;
      let tot = 0;
      TC.setRGB(0, 0, 0);
      for (let q = 0; q < 6; q++) {
        if (ws[q] > ws[b]) b = q;
        const w = ws[q] ** 3;
        tot += w;
        TC.r += cor[q].r * w;
        TC.g += cor[q].g * w;
        TC.b += cor[q].b * w;
      }
      bio[c] = b;
      const man = (th.snow ? 0.97 : 0.86) + (th.snow ? 0.1 : 0.28) * fbm2(x * 0.13, z * 0.13, seed + 51, 3);
      TC.multiplyScalar(man / tot);
      const nv = smooth(linhaNeve - 1, linhaNeve + 1.6, h + fino * 4) * smooth(0.1, 0.5, wM);
      TC.lerp(pico, nv);
      tint[c * 3] = TC.r;
      tint[c * 3 + 1] = TC.g;
      tint[c * 3 + 2] = TC.b;
    }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++) {
      const a = H[k * n + Math.min(n - 1, i + 1)] - H[k * n + Math.max(0, i - 1)];
      const b = H[Math.min(n - 1, k + 1) * n + i] - H[Math.max(0, k - 1) * n + i];
      slope[k * n + i] = Math.hypot(a, b) / (2 * vs);
    }

  // ---------------- 2. voxels ----------------
  const D = T.d;
  const Mm = T.m;
  // ruído dos materiais: um valor a cada 2×2×2 blocos (8× menos conta)
  const m2 = n >> 1;
  const nA = new Float32Array(m2);
  const nB = new Float32Array(m2);
  for (let k = 0; k < n; k++)
    for (let j = 0; j < ny; j++) {
      const y = j * vs;
      const kc = k >> 1,
        jc = j >> 1;
      for (let i = 0; i < m2; i++) {
        const x = o + i * 2 * vs;
        nA[i] = y > 30 ? 0.5 : noise3(x * 0.2, jc * 2 * vs * 0.2, (o + kc * 2 * vs) * 0.2, seed + 4);
        nB[i] = y > 30 ? 0.5 : noise3(x * 0.3, jc * 2 * vs * 0.3, (o + kc * 2 * vs) * 0.3, seed + 6);
      }
      const row = (k * ny + j) * n;
      for (let i = 0; i < n; i++) {
        const c = k * n + i;
        const h = H[c];
        const sl = slope[c];
        let d = (h - y) / Math.sqrt(1 + Math.min(9, sl * sl) * 0.8);
        if (y > 4.2) {
          const ax = Math.abs(o + i * vs);
          if (ax < 27) d = Math.min(d, rio[c] - Math.max(0, y - 6.5) * smooth(12, 24, ax) * 0.7);
        }
        const v = nA[i >> 1],
          v2 = nB[i >> 1];
        let m: number;
        if (j < 2) {
          m = M.Base;
          d = Math.max(d, 1);
        } else {
          const depth = h - y;
          const b = bio[c];
          if (depth < 0.75) {
            if (h < AGUA + 0.75 || rio[c] < 0.6) m = M.Areia;
            else if (y < floorY - 0.1) m = M.Pedra;
            else if (b === Bio.Praia) m = h < 9.4 ? M.Areia : M.Grama;
            else if (b === Bio.Canion) m = sl > 0.9 ? M.Argila : th.id === 'neve' ? M.Grama : v > 0.52 ? M.Grama : M.Areia;
            else if (b === Bio.Montanha && sl > 1.25) m = M.Pedra;
            else m = M.Grama;
          } else if (teto && y > teto[c] - 3.5) m = v2 > 0.68 ? M.Cristal : M.Pedra;
          else if (y < floorY - 0.1 && y > floorY - 0.7 && h > plateau - 4) m = M.Pedra; // calçamento da vila
          else if (y < floorY - 3.5) m = v > 0.78 ? M.Cristal : v < 0.13 ? M.Ouro : M.Pedra;
          else if (v2 > 0.87 && depth > 2.5) m = M.Ouro;
          else if (v2 < 0.09 && depth > 2) m = M.Cristal;
          else if (b === Bio.Montanha) m = depth > 1.6 || sl > 1.25 ? M.Pedra : M.Terra;
          else if (b === Bio.Canion) m = Math.sin(y * 1.7 + v * 1.5) > 0.45 ? M.Areia : M.Argila;
          else if (b === Bio.Praia) m = depth < 3.5 ? M.Areia : M.Terra;
          else if (v > 0.7) m = M.Areia;
          else if (Math.sin(y * 1.3 + v2 * 5) > 0.6) m = M.Argila;
          else if (depth > 7 && v < 0.27) m = M.Pedra;
          else m = th.id === 'deserto' && depth < 2.5 ? M.Areia : M.Terra;
        }
        if (teto) d = Math.max(d, y - teto[c]);
        D[row + i] = d < -3 ? -3 : d > 3 ? 3 : d;
        Mm[row + i] = m;
      }
    }

  // ---------------- 3. cavernas, arco e ilhas no ar ----------------
  /** elipsoide que tira (corta) ou põe terra; borda irregular */
  const bola = (x: number, y: number, z: number, rx: number, ry: number, rz: number, mat: number, casca = 0, tosco = 0.5): void => {
    const e = Math.max(rx, ry, rz) + 2.5;
    const i0 = Math.max(0, Math.floor((x - e - o) / vs)),
      i1 = Math.min(n - 1, Math.ceil((x + e - o) / vs));
    const j0 = Math.max(2, Math.floor((y - ry - 2.5) / vs)),
      j1 = Math.min(ny - 1, Math.ceil((y + ry + 2.5) / vs));
    const k0 = Math.max(0, Math.floor((z - e - o) / vs)),
      k1 = Math.min(n - 1, Math.ceil((z + e - o) / vs));
    const rm = Math.min(rx, ry, rz);
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const wx = o + i * vs,
            wy = j * vs,
            wz = o + k * vs;
          const q = (k * ny + j) * n + i;
          const s = (Math.hypot((wx - x) / rx, (wy - y) / ry, (wz - z) / rz) - 1) * rm + (tosco ? (noise3(wx * 0.45, wy * 0.45, wz * 0.45, seed + 61) - 0.5) * 2 * tosco : 0);
          if (mat === 0) {
            if (s < D[q]) D[q] = Math.max(-3, s);
            if (casca && s < 1.4 && D[q] > -0.2 && noise3(wx * 0.5, wy * 0.5, wz * 0.5, seed + 71) < casca) Mm[q] = M.Cristal;
          } else if (-s > D[q]) {
            if (D[q] <= 0) Mm[q] = mat;
            D[q] = Math.min(3, -s);
          }
        }
  };
  const alt = (x: number, z: number): number => {
    const i = clamp(Math.round((x - o) / vs), 0, n - 1),
      k = clamp(Math.round((z - o) / vs), 0, n - 1);
    return H[k * n + i];
  };
  const tubo = (pts: [number, number, number, number][], casca: number): void => {
    for (let a = 0; a < pts.length - 1; a++) {
      const p = pts[a],
        q = pts[a + 1];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const st = Math.max(1, Math.ceil(L / 1.1));
      for (let s = 0; s <= st; s++) {
        const f = s / st;
        const r = lerp(p[3], q[3], f);
        bola(lerp(p[0], q[0], f) * mx, lerp(p[1], q[1], f), lerp(p[2], q[2], f), r, r, r, 0, casca, 0.35);
      }
    }
  };
  const marcos: Marco[] = [];
  const quedas: Mundo['quedas'] = [];
  // poço da cachoeira no pé da montanha, ligado ao rio
  const px = 30,
    pz = 16.5;
  for (let y = 6; y < 30; y += 2.2) bola(px * mx, y, pz, 5.2, 2.6, 4.4, 0, 0, 0.3);
  bola(px * mx, 6.4, pz, 5.6, 2.6, 5, 0, 0, 0.3);
  bola(px * mx, 6.6, pz - 5, 4, 2.4, 5, 0, 0, 0.3);
  const topoQ = Math.min(24, Math.max(13, alt(px * mx, pz + 6.4)));
  quedas.push({ x: px * mx, z: pz + 4.3, y0: topoQ + 0.1, y1: AGUA, w: 3.4, yaw: 0 });
  // canaleta do riacho em cima
  tubo([[px, topoQ + 0.9, pz + 3.5, 1.5], [px + 1.5, topoQ + 1.6, pz + 9, 1.3]], 0);
  marcos.push({ k: 'cachoeira', x: px * mx, y: AGUA, z: pz });
  // caverna de cristal: entra por trás da cachoeira, salão, e sai do outro lado
  const sal = { x: 35 * mx, y: 10.6, z: 31, r: 6 };
  tubo([[px, 9.2, pz + 3, 1.8], [px + 0.5, 9.3, pz + 8, 1.6], [35, 9.8, 30, 2]], 0.3);
  bola(sal.x, sal.y + 0.8, sal.z, 6.6, 4.4, 5.8, 0, 0.42, 0.7);
  tubo([[36, 9.9, 32, 2], [44, 10.6, 36, 1.7], [56, 10.4, 37, 2]], 0.25);
  // chaminé: do salão até perto do pico
  tubo([[34, 13, 32, 1.7], [30, 17.5, 34, 1.5], [26, 20.5, 31, 1.6], [21, 21.5, 29, 1.8]], 0.22);
  marcos.push({ k: 'caverna', x: sal.x, y: sal.y - 3, z: sal.z });
  // pico (vulcão no deserto: cratera)
  const pk = { x: 34 * mx, z: 31 };
  let py = alt(pk.x, pk.z);
  for (let a = -5; a <= 5; a++)
    for (let b = -5; b <= 5; b++) {
      const y = alt(34 * mx + a, 31 + b);
      if (y > py) (py = y), (pk.x = 34 * mx + a), (pk.z = 31 + b);
    }
  let lava: Mundo['lava'] = null;
  if (th.id === 'deserto') {
    bola(pk.x, py + 1, pk.z, 4.6, 4, 4.6, 0, 0, 0.4);
    lava = { x: pk.x, y: py - 1.6, z: pk.z, r: 4 };
  }
  marcos.push({ k: 'pico', x: pk.x, y: py, z: pk.z });
  // túnel que atravessa o cânion
  tubo([[-20, 10, -34, 1.9], [-30, 10.2, -36, 1.8], [-37, 10.4, -31, 2.4], [-46, 10, -28, 1.9]], 0.1);
  // arco de pedra
  const ac = { x: -31 * mx, z: -17 };
  const ay = alt(ac.x, ac.z) - 0.5;
  for (let a = 0; a <= 26; a++) {
    const t = (a / 26) * Math.PI;
    bola(ac.x + Math.cos(t) * 6.2 * 0.8, ay + Math.sin(t) * 7.4, ac.z + Math.cos(t) * 6.2 * 0.6, 1.5 + Math.abs(Math.cos(t)) * 0.7, 1.35, 1.5 + Math.abs(Math.cos(t)) * 0.7, M.Argila, 0, 0.35);
  }
  marcos.push({ k: 'arco', x: ac.x, y: ay, z: ac.z });
  // pedras altas no mar
  if (!th.cave)
    for (let a = 0; a < 7; a++) {
      const t = a * 0.9 + 0.35 + noise2(a, 1, seed) * 0.5;
      const R = 55 + noise2(a, 7, seed) * 3;
      const hh = 5 + noise2(a, 13, seed) * 6;
      const x = Math.cos(t) * R,
        z = Math.sin(t) * R;
      if (Math.abs(z - zRio(x)) < 6) continue;
      bola(x, 5, z, 1.9, hh, 1.8, M.Pedra, 0, 0.6);
      bola(x, 5 + hh - 0.6, z, 1.7, 0.9, 1.6, M.Grama, 0, 0.2);
    }
  // ilhas no ar (fundo em cone), alcançáveis falando "escada", "balão", "jetpack"…
  const ilha = (u: number, y: number, z: number, r: number): void => {
    const x = u * mx;
    bola(x, y - 1.1, z, r, 1.6, r, M.Terra, 0, 0.35);
    bola(x, y - 2.6, z, r * 0.7, 2.6, r * 0.7, M.Pedra, 0, 0.6);
    bola(x, y - 4.4, z, r * 0.36, 2.6, r * 0.36, M.Pedra, 0, 0.5);
    for (let k = 0; k < n; k++) {
      const wz = o + k * vs - z;
      if (Math.abs(wz) > r + 1) continue;
      for (let i = 0; i < n; i++) {
        const wx = o + i * vs - x;
        if (Math.abs(wx) > r + 1) continue;
        for (let j = 0; j < ny; j++) {
          const wy = j * vs;
          const q = (k * ny + j) * n + i;
          if (wy > y - 0.9 && wy < y + 3 && D[q] > -0.6) Mm[q] = M.Grama;
        }
      }
    }
    marcos.push({ k: 'ilha', x, y: y + 0.5, z });
  };
  const yi = th.cave ? 21 : 25;
  ilha(-12, yi, 41, 5.2);
  ilha(1, yi - 1.8, 50, 3.4);
  ilha(12, yi - 0.6, 43, 3);
  quedas.push({ x: -8.6 * mx, z: 44.6, y0: yi + 0.2, y1: AGUA, w: 1.3, yaw: 0.6 * mx });
  marcos.push({ k: 'lago', x: -3 * mx, y: AGUA, z: 45 });
  marcos.push({ k: 'floresta', x: -37 * mx, y: alt(-37 * mx, 26), z: 26 });
  marcos.push({ k: 'praia', x: 36 * mx, y: alt(36 * mx, -34), z: -34 });
  marcos.push({ k: 'canion', x: -36 * mx, y: alt(-36 * mx, -30), z: -30 });

  T.tint = tint;
  T.recount();
  T.markMixed();
  const L: TownLayout = { cx: 0, cz: 0, floorY, ravZ, ravHalf, spawn: acharNascimento(T, H, n, vs, o, plateau, mx) };
  return { T, L, W: { n, vs, o, H, slope, bio, tint, marcos, quedas, lava, salao: sal } };
}

/** terra firme, plana e seca no alto do morro, com a torre de lado (nunca tapando a vista) */
function acharNascimento(T: Terrain, H: Float32Array, n: number, vs: number, o: number, plateau: number, mx: number): THREE.Vector3 {
  let best: THREE.Vector3 | null = null;
  let bs = -Infinity;
  for (let z = -21; z <= -11; z += 0.75)
    for (let u = 6; u <= 15; u += 0.75) {
      const x = -u * mx;
      const h = H[Math.round((z - o) / vs) * n + Math.round((x - o) / vs)];
      const y = T.groundY(x, z, Math.min(30, h + 1.5), h - 3);
      if (y === -Infinity || y < AGUA + 3) continue;
      let flat = 0;
      for (const [dx, dz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) flat = Math.max(flat, Math.abs(T.groundY(x + dx, z + dz, y + 3, y - 6) - y));
      if (flat > 0.7 || T.sample(x, y + 1, z) > 0 || T.sample(x, y + 1.9, z) > 0) continue;
      const s = -Math.max(0, plateau - 1 - y) * 4 - flat * 2 - Math.abs(Math.hypot(x, z) - 19) * 0.5;
      if (s > bs) (bs = s), (best = new THREE.Vector3(x, y + 0.25, z));
    }
  return best ?? new THREE.Vector3(0, T.groundY(0, -16, 30) + 0.25, -16);
}
