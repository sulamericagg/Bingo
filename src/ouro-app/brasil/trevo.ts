/* ============================================================
 *  TREVO DE CIDADE — a rodovia passa reto; ao lado dela, a rotatória com o nome em letras 3D no canteiro,
 *  as alças, a avenida que entra na cidade e as casas atrás. Quem passa vê a cidade; não entra nela.
 *  Medidas em (s, d): s ao longo da pista, d = metros do eixo para o lado da cidade.
 * ============================================================ */
import * as THREE from 'three';
import { hash2 } from '../../3d/nature';
import { NL, setSplat, splatAttributes, TL } from '../../3d/nature/textures';
import { EDGE } from '../../3d/road/ground';
import { PECA, type Put } from '../../3d/road/look';
import { HALF, type Road } from '../../3d/road/road';
import type { RoadWorld } from '../../3d/road/world';
import { CASAS } from './casario';
import { aviso } from './placas';
import type { Ponto } from './rota';

/** ruas paralelas à rodovia */
const RUAS = [84, 124, 172];
const O = [0, 0, 0, 0, 0];
type Q = [number, number];

/** ponto do chão desenhado em (s, lado) */
export function chao(road: Road, land: RoadWorld, s: number, lat: number): [number, number, number] {
  road.sample(s, O);
  const x = O[0] + Math.cos(O[3]) * lat;
  const z = O[2] - Math.sin(O[3]) * lat;
  return [x, Math.abs(lat) < EDGE - 4 ? road.terrain(s, lat, O[1]) : land.far.height(x, z, s)[0], z];
}
/** faixa de asfalto por cima do chão, com saia de terra: usa o material da rodovia */
export function fita(road: Road, land: RoadWorld, sg: number, pts: Q[], meia: (t: number) => number, o: { fecha?: boolean; linha?: number; sobe?: number } = {}): THREE.Mesh {
  const C = [-1.16, -1, -0.5, 0, 0.5, 1, 1.16];
  const nc = C.length;
  const n = pts.length;
  const P = new Float32Array(n * nc * 3);
  const N = new Float32Array(n * nc * 3);
  const CC = new Float32Array(n * nc * 3);
  const A = new Float32Array(n * nc * 4);
  const g = new THREE.BufferGeometry();
  const sp = splatAttributes(g, n * nc);
  const W = new Float32Array(NL);
  const idx: number[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[o.fecha ? (i + n - 2) % (n - 1) : Math.max(0, i - 1)];
    const b = pts[o.fecha ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ns = -(b[1] - a[1]) / l;
    const nd = (b[0] - a[0]) / l;
    if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const w = meia(i / (n - 1));
    const xs = C.map((c) => chao(road, land, pts[i][0] + ns * c * w, sg * (pts[i][1] + nd * c * w)));
    // plana de lado a lado: a parte mais alta do chão manda
    let y = Math.max(xs[1][1], xs[3][1], xs[5][1]) + (o.sobe ?? 0.07);
    // encostando na rodovia, entra na altura dela
    const longe = Math.max(0, Math.min(1, (pts[i][1] - HALF - 1) / 9));
    road.sample(pts[i][0], O);
    y = O[1] + 0.045 + (Math.max(y, O[1] - 0.12) - O[1] - 0.045) * longe;
    C.forEach((c, k) => {
      const v = i * nc + k;
      const fora = k === 0 || k === nc - 1;
      P.set([xs[k][0], fora ? Math.min(y - 0.12, xs[k][1] - 0.15) : y, xs[k][2]], v * 3);
      N.set([0, 1, 0], v * 3);
      CC.set(fora ? [0.27, 0.27, 0.12] : [0.36, 0.3, 0.22], v * 3);
      W.fill(0);
      W[fora ? TL.dirt : TL.gravel] = 1;
      setSplat(sp, v, W);
      A.set([c * 5.25, run, 0, o.linha ?? -1], v * 4);
      if (i < n - 1 && k < nc - 1) {
        const q = [v, v + nc, v + 1, v + 1, v + nc, v + nc + 1];
        idx.push(...(sg > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]));
      }
    });
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(CC, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(A, 4));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, land.mat);
  m.userData.own = true;
  return m;
}
const reta = (a: Q, b: Q, passo: number): Q[] => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as Q);
};
/** tamanho da cidade: 0 vila · 1 pequena · 2 média · 3 grande · 4 capital */
export const porte = (p: Ponto): number => (p.pop > 700000 ? 4 : p.pop > 230000 ? 3 : p.pop > 60000 ? 2 : p.pop > 12000 ? 1 : 0);
const compr = (k: number) => [70, 104, 140, 165, 180][k];

/** cidade por onde só se passa, ou sem mapa bom: cruzamento simples em T, com a avenida que entra, PARE e as ruas atrás */
export function* trevo(road: Road, land: RoadWorld, p: Ponto, grp: THREE.Group): Generator<void, void> {
  const s0 = p.s;
  const sg = p.lado;
  const k = porte(p);
  grp.add(fita(road, land, sg, reta([s0, 4.1], [s0, k > 1 ? 200 : RUAS[1] + 6], 6), (t) => 4.6 + 5 * Math.max(0, 1 - t * 14) ** 2, { linha: 0, sobe: 0.09 }));
  yield;
  const L = compr(k);
  for (const d of RUAS.slice(0, k > 1 ? 3 : k ? 2 : 1)) {
    grp.add(fita(road, land, sg, reta([s0 - L * (d === RUAS[0] ? 1.5 : 1), d], [s0 + L * (d === RUAS[0] ? 1.5 : 1), d], 8), () => 3.7, { sobe: 0.06 }));
    yield;
  }
  // quem sai da cidade para na linha, com a placa à direita dele
  land.place(grp, aviso('pare'), s0 + sg * 6.4, sg * (HALF + 3.6), sg > 0 ? Math.PI / 2 : -Math.PI / 2);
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
