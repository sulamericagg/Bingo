/* ============================================================
 *  TREVO DE CIDADE — a rodovia passa reto; ao lado dela, a rotatória com o nome em letras 3D no canteiro,
 *  as alças, a avenida que entra na cidade e as casas atrás. Quem passa vê a cidade; não entra nela.
 *  Medidas em (s, d): s ao longo da pista, d = metros do eixo para o lado da cidade.
 * ============================================================ */
import * as THREE from 'three';
import { hash2 } from '../../3d/nature';
import { NL, setSplat, splatAttributes, TL } from '../../3d/nature/textures';
import { geom } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';
import { EDGE } from '../../3d/road/ground';
import { PECA, type Put } from '../../3d/road/look';
import { HALF, type Road } from '../../3d/road/road';
import type { RoadWorld } from '../../3d/road/world';
import { CASAS } from './casario';
import { largura, linhas, nome3d } from './letras3d';
import type { Ponto } from './rota';

/** centro e raio da rotatória */
export const CENTRO = 47;
const RAIO = 23;
const MEIA = 4.7;
const ILHA = RAIO - MEIA - 0.75;
/** ruas paralelas à rodovia */
const RUAS = [84, 124, 172];
const O = [0, 0, 0, 0, 0];
type Q = [number, number];

/** cores da bandeira do estado: a faixa do pedestal */
const UF_COR: Record<string, [number, number, number]> = {
  RS: [0x2f6b41, 0xa83a30, 0xcfa83a], SC: [0xa83a30, 0xe6e2d6, 0x3f7a4c], PR: [0x2f6b41, 0xe6e2d6, 0x34568c], SP: [0x2a2b2d, 0xe6e2d6, 0xa83a30], RJ: [0x34568c, 0xe6e2d6, 0x34568c], MG: [0xe6e2d6, 0xa83a30, 0xe6e2d6],
  ES: [0x7fa6c4, 0xe6e2d6, 0xd0a0ac], BA: [0xa83a30, 0xe6e2d6, 0x34568c], SE: [0x2f6b41, 0xcfa83a, 0x34568c], AL: [0xa83a30, 0xe6e2d6, 0x34568c], PE: [0x34568c, 0xe6e2d6, 0xcfa83a], PB: [0x2a2b2d, 0xa83a30, 0xa83a30],
  RN: [0x2f6b41, 0xe6e2d6, 0xcfa83a], CE: [0x2f6b41, 0xcfa83a, 0x34568c], PI: [0x2f6b41, 0xcfa83a, 0x34568c], MA: [0xa83a30, 0xe6e2d6, 0x2a2b2d], PA: [0xa83a30, 0xe6e2d6, 0xa83a30], AP: [0x34568c, 0xcfa83a, 0x2f6b41],
  AM: [0x34568c, 0xe6e2d6, 0xa83a30], RR: [0x7fa6c4, 0xe6e2d6, 0x2f6b41], RO: [0x34568c, 0xcfa83a, 0x2f6b41], AC: [0xcfa83a, 0x2f6b41, 0xa83a30], MT: [0x34568c, 0xe6e2d6, 0x2f6b41], MS: [0x2f6b41, 0xe6e2d6, 0x34568c],
  GO: [0x2f6b41, 0xcfa83a, 0x34568c], TO: [0x34568c, 0xe6e2d6, 0xcfa83a], DF: [0xe6e2d6, 0x2f6b41, 0xcfa83a],
};

/** ponto do chão desenhado em (s, lado) */
export function chao(road: Road, land: RoadWorld, s: number, lat: number): [number, number, number] {
  road.sample(s, O);
  const x = O[0] + Math.cos(O[3]) * lat;
  const z = O[2] - Math.sin(O[3]) * lat;
  return [x, Math.abs(lat) < EDGE - 4 ? road.terrain(s, lat, O[1]) : land.far.height(x, z, s)[0], z];
}
/** um trecho de rua: eixo e meia-largura em cada ponto (m, no papel (s, d)) */
interface Rua {
  p: Q[];
  w: number[];
}
/** onde a linha branca da beira fica na textura da rodovia */
const LINHA = 3.85;
/** a terra em volta entra por baixo do pasto */
const SAIA = 7.1;
/**
 *  O TREVO INTEIRO NUMA PEÇA SÓ. Cada ponto do papel sabe a que distância está da beira do asfalto mais perto; as ruas se
 *  juntam nessa conta, com o canto arredondado, e a malha sai já emendada: nenhuma pista passa por cima da outra (era o que
 *  piscava), a linha branca contorna a esquina em vez de atravessar, e a altura é uma só.
 */
function* malhaTrevo(road: Road, land: RoadWorld, sg: number, s0: number, ruas: Rua[], d0: number, CEL: number): Generator<void, THREE.Mesh> {
  // caixa de cada pedaço, para a conta só olhar o que está perto
  const segs: number[][] = [];
  for (const r of ruas) for (let i = 1; i < r.p.length; i++) segs.push([r.p[i - 1][0] - s0, r.p[i - 1][1], r.p[i][0] - s0, r.p[i][1], r.w[i - 1], r.w[i], ruas.indexOf(r)]);
  const perto = SAIA - LINHA + CEL + 4;
  const G = 12;
  const casa = new Map<number, number[]>();
  segs.forEach((q, i) => {
    const m = Math.max(q[4], q[5]) + perto;
    for (let a = Math.floor((Math.min(q[0], q[2]) - m) / G); a <= Math.floor((Math.max(q[0], q[2]) + m) / G); a++)
      for (let b = Math.floor((Math.min(q[1], q[3]) - m) / G); b <= Math.floor((Math.max(q[1], q[3]) + m) / G); b++) {
        const k = a * 4096 + b;
        const l = casa.get(k);
        if (l) l.push(i);
        else casa.set(k, [i]);
      }
  });
  const D = new Float64Array(ruas.length);
  /** distância até a beira: negativa dentro do asfalto; canto da esquina com raio */
  const beira = (u: number, d: number): number => {
    const l = casa.get(Math.floor(u / G) * 4096 + Math.floor(d / G));
    if (!l) return 99;
    D.fill(99);
    for (const i of l) {
      const q = segs[i];
      const [vx, vy] = [q[2] - q[0], q[3] - q[1]];
      const t = Math.max(0, Math.min(1, ((u - q[0]) * vx + (d - q[1]) * vy) / (vx * vx + vy * vy || 1)));
      const e = Math.hypot(u - q[0] - vx * t, d - q[1] - vy * t) - (q[4] + (q[5] - q[4]) * t);
      if (e < D[q[6]]) D[q[6]] = e;
    }
    let m = 99;
    for (let i = 0; i < D.length; i++) {
      if (D[i] > 98) continue;
      const K = 5;
      const h = Math.max(0, K - Math.abs(m - D[i])) / K;
      m = Math.min(m, D[i]) - h * h * K * 0.25;
    }
    return m;
  };
  const P: number[] = [];
  const A: number[] = [];
  const F: number[] = [];
  const idx: number[] = [];
  const vs = new Map<number, number>();
  const LIM = SAIA - LINHA;
  const vert = (u: number, d: number, e: number, k: number): number => {
    const ja = vs.get(k);
    if (ja !== undefined) return ja;
    const v = P.length / 3;
    vs.set(k, v);
    const [x, y0, z] = chao(road, land, s0 + u, sg * d);
    road.sample(s0 + u, O);
    const yR = O[1];
    // asfalto um palmo acima do pasto; perto da rodovia entra na altura dela
    const longe = Math.max(0, Math.min(1, (d - HALF - 0.8) / 10));
    const pista = yR + 0.05 + (Math.max(y0, yR - 0.35) + 0.1 - yR - 0.05) * longe * longe * (3 - 2 * longe);
    // da beira para fora desce até sumir debaixo do pasto
    const f = Math.max(0, Math.min(1, (e - 1.1) / (LIM - 1.1)));
    P.push(x, pista + (Math.min(pista, y0) - 0.22 - pista) * f, z);
    // miolo da avenida: linha amarela pelo eixo dela, longe das esquinas
    const av = Math.abs(u) < 5.6 && d > d0 && !cruza(d);
    A.push(av ? Math.abs(u) : Math.max(0.6, LINHA + e), d, 0, av ? 2 : -1);
    F.push(f);
    return v;
  };
  const cruza = (d: number) => RUAS.some((r) => Math.abs(d - r) < 11);
  let [u0, u1, d1] = [1e9, -1e9, 0];
  for (const r of ruas) r.p.forEach(([s, d], i) => ((u0 = Math.min(u0, s - s0 - r.w[i])), (u1 = Math.max(u1, s - s0 + r.w[i])), (d1 = Math.max(d1, d + r.w[i]))));
  // uma coluna da grade cai bem no eixo da avenida: é ali que passa a linha amarela
  u0 = -Math.ceil((4 - u0) / CEL) * CEL + 4;
  const D0 = HALF - 0.35;
  const nu = Math.ceil((u1 - u0 + 8) / CEL);
  const nd = Math.ceil((d1 + 5 - D0) / CEL);
  const U = (i: number) => u0 - 4 + i * CEL;
  const V = (j: number) => D0 + j * CEL;
  const E = new Float32Array((nu + 1) * (nd + 1));
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nd; j++) E[i * (nd + 1) + j] = beira(U(i), V(j));
    if (i % 24 === 23) yield;
  }
  const at = (i: number, j: number) => E[i * (nd + 1) + j];
  const id = (i: number, j: number) => vert(U(i), V(j), at(i, j), i * (nd + 1) + j);
  // recorta cada quadrado na linha onde a terra acaba: contorno liso, sem escada
  const corte = (i: number, j: number, k: number, l: number): number => {
    const [a, b] = [at(i, j), at(k, l)];
    const t = Math.max(0.02, Math.min(0.98, (LIM - a) / (b - a)));
    const lado = i !== k ? 1 : 2;
    return vert(U(i) + (U(k) - U(i)) * t, V(j) + (V(l) - V(j)) * t, LIM, 1e7 * lado + Math.min(i, k) * (nd + 1) + Math.min(j, l));
  };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nd; j++) {
      const c: Q[] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      if (c.every(([a, b]) => at(a, b) >= LIM)) continue;
      const poli: number[] = [];
      for (let q = 0; q < 4; q++) {
        const [a, b] = c[q];
        const [e, f] = c[(q + 1) & 3];
        const [x, y] = [at(a, b) < LIM, at(e, f) < LIM];
        if (x) poli.push(id(a, b));
        if (x !== y) poli.push(x ? corte(a, b, e, f) : corte(e, f, a, b));
      }
      for (let q = 2; q < poli.length; q++) idx.push(...(sg < 0 ? [poli[0], poli[q], poli[q - 1]] : [poli[0], poli[q - 1], poli[q]]));
    }
    if (i % 24 === 23) yield;
  }
  const n = P.length / 3;
  const g = new THREE.BufferGeometry();
  const sp = splatAttributes(g, n);
  const W = new Float32Array(NL);
  const C = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    W.fill(0);
    W[TL.dirt] = F[v];
    W[TL.gravel] = 1 - F[v];
    setSplat(sp, v, W);
    C.set([0.36 - 0.09 * F[v], 0.3 - 0.03 * F[v], 0.22 - 0.1 * F[v]], v * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(new Float32Array(A), 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, land.mat);
  m.userData.own = true;
  return m;
}
const bez = (p: Q[], n: number): Q[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const c = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [c.reduce((s, k, j) => s + k * p[j][0], 0), c.reduce((s, k, j) => s + k * p[j][1], 0)] as Q;
  });
const reta = (a: Q, b: Q, passo: number): Q[] => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as Q);
};
/** tamanho da cidade: 0 vila · 1 pequena · 2 média · 3 grande · 4 capital */
export const porte = (p: Ponto): number => (p.pop > 700000 ? 4 : p.pop > 230000 ? 3 : p.pop > 60000 ? 2 : p.pop > 12000 ? 1 : 0);
const compr = (k: number) => [70, 104, 140, 165, 180][k];

/** ruas, rotatória, canteiro e letreiro; cada peça numa fatia */
export function* trevo(road: Road, land: RoadWorld, p: Ponto, grp: THREE.Group): Generator<void, void> {
  const s0 = p.s;
  const sg = p.lado;
  const k = porte(p);
  const N = 56;
  const rua = (pts: Q[], w: number | ((t: number) => number)): Rua => ({ p: pts, w: pts.map((_, i) => (typeof w === 'number' ? w : w(i / (pts.length - 1)))) });
  const ruas: Rua[] = [rua(Array.from({ length: N + 1 }, (_, i) => [s0 + Math.cos((i / N) * 6.28318) * RAIO, CENTRO + Math.sin((i / N) * 6.28318) * RAIO] as Q), MEIA - 0.75)];
  // alças: saem da rodovia abrindo devagar e entram de frente na rotatória
  for (const d of [-1, 1]) ruas.push(rua(bez([[s0 + d * 118, 5.2], [s0 + d * 64, 6.2], [s0 + d * 29, 9], [s0 + d * 14.5, CENTRO - RAIO + 1]], 30), (t) => 0.4 + 2.7 * Math.min(1, t * 2.4)));
  const fim = k > 1 ? 200 : RUAS[k ? 1 : 0] + (k ? 6 : 0);
  ruas.push(rua(reta([s0, CENTRO + RAIO - 1], [s0, fim], 14), LINHA));
  const L = compr(k);
  for (const d of RUAS.slice(0, k > 1 ? 3 : k ? 2 : 1)) ruas.push(rua(reta([s0 - L * (d === RUAS[0] ? 1.5 : 1), d], [s0 + L * (d === RUAS[0] ? 1.5 : 1), d], 20), 2.7));
  grp.add(yield* malhaTrevo(road, land, sg, s0, ruas, CENTRO + RAIO + 10, land.tier >= 2 ? 1.5 : 2));
  yield;
  yield* canteiro(road, land, p, grp);
}
function* canteiro(road: Road, land: RoadWorld, p: Ponto, grp: THREE.Group): Generator<void, void> {
  const sg = p.lado;
  const [cx, cy, cz] = chao(road, land, p.s, sg * CENTRO);
  // gramado aparado, em lombada baixa
  const R = 7;
  const T = 40;
  const n = 1 + R * T;
  const P = new Float32Array(n * 3);
  const Nn = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  const A = new Float32Array(n * 4);
  const g = new THREE.BufferGeometry();
  const sp = splatAttributes(g, n);
  const W = new Float32Array(NL);
  W[TL.grass] = 1;
  const idx: number[] = [];
  const alto = 0.75;
  const put = (v: number, r: number, a: number) => {
    const u = r / ILHA;
    P.set([Math.cos(a) * r, 0.16 + alto * (1 - u * u), Math.sin(a) * r], v * 3);
    const m = (2 * alto * u) / ILHA;
    const l = Math.hypot(1, m);
    Nn.set([(Math.cos(a) * m) / l, 1 / l, (Math.sin(a) * m) / l], v * 3);
    const t = 0.9 + 0.2 * hash2(v, 5);
    C.set([0.2 * t, 0.33 * t, 0.085 * t], v * 3);
    A.set([999, 0, 0, 0], v * 4);
    setSplat(sp, v, W);
  };
  put(0, 0, 0);
  for (let r = 1; r <= R; r++)
    for (let i = 0; i < T; i++) {
      const v = 1 + (r - 1) * T + i;
      put(v, (r / R) * ILHA, (i / T) * 6.28318);
      const j = 1 + (r - 1) * T + ((i + 1) % T);
      if (r === 1) idx.push(0, j, v);
      else idx.push(v - T, j - T, v, v, j - T, j);
    }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(A, 4));
  g.setIndex(idx);
  const ilha = new THREE.Mesh(g, land.mat);
  ilha.position.set(cx, cy + 0.05, cz);
  ilha.userData.own = true;
  grp.add(ilha);
  yield;
  // letreiro: virado para quem vem pela rodovia
  road.sample(p.s, O);
  const ry = O[3] + Math.atan2(-sg * 0.8, -0.6);
  const ls = linhas(p.nome);
  const w = Math.max(...ls.map(largura));
  const muro = ls.length > 1;
  const h = Math.min(muro ? 2.3 : 3.1, 27 / w);
  const L = w * h + 1.8;
  const alto2 = (muro ? h * 2.5 : h * 1.25) + 0.5;
  const [c1, c2, c3] = UF_COR[p.uf] ?? UF_COR.RS;
  const G = new THREE.Group();
  const base = geom((b) => {
    // meio-fio caiado em volta da ilha
    b.use([0.9, 0, 0.1, 0.15], 0xd6d1c4).lathe([[ILHA - 0.12, -0.3], [ILHA - 0.12, 0.2], [ILHA + 0.16, 0.2], [ILHA + 0.2, -0.3]], 'y', 0, 0, 0, b.lo ? 32 : 64);
    b.use(S.concrete, 0xb9b3a6).box(L + 1.4, 1.1, 3.4, 0, 0.55, 0.1, 0.05);
    b.use(S.concrete, 0xaaa396).box(L + 0.5, 0.45, 2.3, 0, 1.3, 0, 0.05);
    [c1, c2, c3].forEach((c, i) => b.use([0.75, 0, 0.1, 0.08], c).box(L + 1.42, 0.24, 0.04, 0, 0.98 - i * 0.24, 1.81, 0.008));
    b.use([0.85, 0, 0.08, 0.06], muro ? 0xddd7c8 : c1 === 0xe6e2d6 ? c2 : c1).box(L, alto2, 0.34, 0, 1.5 + alto2 / 2, -0.35, 0.06);
    b.use(S.concrete, 0xb9b3a6).box(L + 0.16, 0.14, 0.5, 0, 1.5 + alto2, -0.35, 0.03);
    // canteiro de flor na frente
    for (let i = 0; i < (b.lo ? 26 : 70); i++) {
      const x = (hash2(i, 1) - 0.5) * L;
      const z = 2.25 + hash2(i, 2) * 1.2;
      const r = 0.16 + hash2(i, 3) * 0.13;
      b.use([0.8, 0, 0, 0], 0x4a6433).ball(r * 1.25, x, 0.75, z, 6, 1, 0.7, 1);
      b.use([0.8, 0, 0, 0], [0xb0607a, 0xc9a94a, 0xd9d4c4, 0xa8483c][i % 4]).ball(r * 0.62, x + 0.05, 0.75 + r * 0.7, z + 0.08, 5, 1, 0.6, 1);
    }
  }, land.tier >= 2 ? 0 : 1);
  yield;
  const bm = new THREE.Mesh(base, solidMat());
  bm.userData.own = true;
  G.add(bm);
  for (let i = 0; i < ls.length; i++) {
    const m = new THREE.Mesh(muro ? nome3d(ls[i], h, 0xa3483a, 0x8a4035) : nome3d(ls[i], h, 0xe6e2d6, 0xb9b3a6), solidMat());
    m.userData.own = true;
    m.position.set(0, 1.52 + 0.3 + (ls.length - 1 - i) * h * 1.25, -0.18);
    G.add(m);
    yield;
  }
  G.position.set(cx, cy, cz);
  G.rotation.y = ry;
  grp.add(G);
}
/** casas, igreja, prédios e caixa d'água: tudo no campo de instâncias */
export function casas(p: Ponto, put: Put): void {
  const k = porte(p);
  const sg = p.lado;
  const s0 = p.s;
  const L = compr(k);
  const R = (a: number, b: number) => hash2(a + Math.round(s0) * 7, b);
  const id = (n: string) => PECA + CASAS.findIndex((c) => c.id === n);
  const baixas = ['terrea1', 'plati1', 'terrea2', 'sobrado1', 'terrea3', 'plati2', 'sobrado2', 'loja1', 'loja2'];
  const matriz: Q = k > 1 ? [s0, 214] : k ? [s0, 152] : [s0 - 26, RUAS[0] + 22];
  const caixa: Q = [s0 + (R(1, 60) < 0.5 ? -1 : 1) * L * 0.62, k ? 150 : 118];
  // [distância, frente para a rodovia?]
  const filas: [number, number][] = [[RUAS[0] + 13, 1], [RUAS[1] - 13, 0], [RUAS[1] + 14, 1], [RUAS[2] - 14, 0], [RUAS[2] + 15, 1], [214, 0], [240, 1], [268, 1]];
  const livre = (s: number, d: number, m: number) => Math.abs(s - s0) > 7 + m && Math.hypot(s - matriz[0], d - matriz[1]) > m + (k ? 20 : 17) && Math.hypot(s - caixa[0], d - caixa[1]) > m + 8;
  const nome = (n: string) => CASAS.find((c) => c.id === n)!.meia;
  const arrabalde = L * 1.75;
  for (let f = 0; f < [2, 5, 6, 7, 8][k]; f++) {
    const [d, frente] = filas[f];
    let s = s0 - arrabalde + 6 + R(f, 1) * 8;
    let antes = -1;
    for (let i = 0; s < s0 + arrabalde; i++) {
      const r = R(f * 97 + i, 2);
      // prédio só no miolo; em volta sobrado e casa; na ponta, casa com terreno vazio dos lados
      const longe = Math.max(0, (Math.abs(s - s0) - L * 0.8) / (arrabalde - L * 0.8));
      const alto = k >= 2 && f > 1 && Math.abs(s - s0) < L * 0.6 && r > [1, 1, 0.8, 0.6, 0.46][k];
      let b = Math.floor(R(f * 31 + i, 3) * (longe ? 5 : f === 0 ? 9 : 7));
      // nunca duas iguais lado a lado
      if (b === antes) b = (b + 2) % 7;
      antes = b;
      const q = alto ? (r > 0.93 && k > 3 ? 'predio14' : r > 0.84 && k > 2 ? 'predio9' : ['predio4', 'predio3', 'predio6'][Math.floor(R(i, f + 31) * (k > 2 ? 3 : 2))]) : baixas[b];
      const m = nome(q);
      s += m;
      if (livre(s, d, m) && R(i, f + 20) > (k ? 0.08 : 0.3) + longe * 0.75) put(id(q), s, sg * (d + (R(i, f + 9) - 0.5) * (2 + longe * 9)), 0.94 + R(i, f + 4) * 0.14, (frente ? -sg : sg) * (Math.PI / 2) + (R(i, 6) - 0.5) * (0.05 + longe * 0.3), 0.8 + R(i, f + 5) * 0.2);
      s += m + 0.8 + R(i, f + 7) * (k > 1 ? 2.5 : 7) + longe * 9;
    }
  }
  // entre a cidade e a rodovia: galpão, oficina e casa baixa chegando até o trevo
  const beira = ['galpao1', 'loja1', 'galpao2', 'terrea2', 'terrea1', 'loja2', 'terrea3'];
  for (const dir of [1, -1])
    for (const [n, d, de, ate, chance] of [[0, 69, 46, L * 1.2, 0.8], [1, 27, 138, 210 + k * 45, 0.62], [2, -27, 150, 170 + k * 45, 0.4]] as const) {
      let s = de + R(n + dir * 3, 71) * 14;
      for (let i = 0; s < ate; i++) {
        const q = beira[Math.floor(R(i * 5 + n + dir * 11, 72) * beira.length)];
        const m = nome(q);
        s += m;
        const rala = chance * (1 - (0.55 * (s - de)) / (ate - de));
        if (R(i + n * 9 + dir * 40, 73) < rala && livre(s0 + dir * s, d, m)) put(id(q), s0 + dir * s, sg * (d + (n ? Math.sign(d) * (q[0] === 'g' ? 8 : 2 + R(i, 75) * 5) : 0)), 0.92 + R(i, 74) * 0.16, -Math.sign(d) * sg * (Math.PI / 2), 0.78 + R(i, 76) * 0.2);
        s += m + 3 + R(i + n, 77) * (n ? 26 : 9);
      }
    }
  put(id(k > 1 ? 'igreja2' : 'igreja1'), matriz[0], sg * matriz[1], k > 1 ? 1.15 : 0.8, -sg * (Math.PI / 2));
  put(id('caixa'), caixa[0], sg * caixa[1], k > 1 ? 1.1 : 0.8);
}
