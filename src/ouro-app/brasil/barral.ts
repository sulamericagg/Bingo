/* ============================================================
 *  BARRAL — a forma do chão na estrada de terra: buraqueira no seco e atoleiro de trilho fundo onde a água junta.
 *  A mesma conta serve para a roda (Estrada.ground), para a malha do atoleiro (malhaBarral) e, nos buracos, para a cor
 *  da pista (src/3d/road/ground.ts: mudou aqui, muda lá). Medido na pista: s ao longo, lat para o lado (m).
 * ============================================================ */
import * as THREE from 'three';
import { mudProfile, type MudSample } from '../../3d/gfx/surface';

/** onde passam os trilhos: as rodas de dentro e de fora de cada mão */
export const SULCO = [-2.85, -0.95, 0.95, 2.85];
/** `meandro` = quanto o trilho serpenteia (1 = o de sempre): pouco, para a roda andar dentro dele */
export const PERFIL = { at: SULCO, rut: 0.15, width: 0.78, meandro: 0.25 };
/** o atoleiro é mais fundo do que a estrada molhada comum */
const FUNDO = 1.9;
export const VOLTA = 8192;
const volta = (s: number) => ((s % VOLTA) + VOLTA) % VOLTA;
const fr = (x: number) => x - Math.floor(x);
const P: MudSample = { h: 0, water: 0, track: 0, wet: 0, grip: 0, drag: 0, soft: 0 };

/** altura do seco: ondulação mansa e, aos trechos, buraco redondo no trilho da roda */
export function buraco(s: number, lat: number): number {
  const q = volta(s);
  const o = 0.011 * Math.sin(s * 0.41 - lat * 0.4) + 0.011 * Math.sin(s * 1.05 + lat * 1.1) + 0.006 * Math.sin(s * 2.7 + lat);
  const z = Math.sin(q * 0.0153398 + 2) * 0.6 + Math.sin(q * 0.0368155) * 0.5;
  const zona = Math.max(0, Math.min(1, (z - 0.05) * 3));
  if (!zona) return o;
  const c = Math.floor(q / 3);
  const u = fr(c * 0.618034);
  const v = fr(c * 0.7548777);
  const a = (q - (c + 0.5) * 3 - (v - 0.5) * 1.2) / 0.68;
  const b = (lat + 2.85 - 1.9 * Math.floor(u * 4) - (v - 0.5) * 0.4) / 0.42;
  const k = Math.max(0, 1 - a * a - b * b);
  return o - (0.05 + 0.05 * v) * zona * k * k * (3 - 2 * k);
}
/** atoleiro: altura do barro e da lâmina de água em cima dele (água < barro = não tem) */
export function atoleiro(s: number, lat: number, molhado: number, out: { h: number; agua: number }): void {
  const p = mudProfile(lat, volta(s), molhado, PERFIL, P);
  // fora dos trilhos o barro é revirado, em ondas curtas
  const solto = 0.03 * Math.sin(s * 1.7 + lat * 2.3) * Math.sin(s * 0.63 - lat * 1.1) * (1 - p.track);
  out.h = p.h * FUNDO + solto;
  out.agua = p.water > 0 ? (p.h + p.water) * FUNDO : -9;
}
const A = { h: 0, agua: 0 };
/** altura do chão de terra embaixo da roda; k = quanto ali é atoleiro (0..1) */
export function terra(s: number, lat: number, k: number): number {
  const b = buraco(s, lat);
  if (k <= 0) return b;
  atoleiro(s, lat, k, A);
  return b * (1 - k) + A.h * k;
}

/** malha do atoleiro num pedaço da pista: trilhos de verdade, água na altura dela. Usa o material da pista (mesmos atributos) */
export function* malhaBarral(o: {
  s0: number;
  s1: number;
  /** pedaços por metro ao longo e colunas de lado a lado */
  passo: number;
  colunas: number;
  meia: number;
  quanto(s: number): number;
  /** ponto da pista: x, y, z, rumo */
  em(s: number): ArrayLike<number>;
  /** cor e camadas do chão na beira */
  tinta(s: number, lat: number, cor: number[]): Float32Array;
  camadas(g: THREE.BufferGeometry, n: number): Uint8Array[];
  poe(l: Uint8Array[], v: number, w: Float32Array): void;
  /** luz pela forma (níveis sem relevo no pixel) */
  forma: boolean;
}): Generator<void, THREE.BufferGeometry> {
  const nr = Math.max(2, Math.round((o.s1 - o.s0) / o.passo) + 1);
  const nc = o.colunas;
  const n = nr * nc;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const cor = new Float32Array(n * 3);
  const via = new Float32Array(n * 4);
  const cam = o.camadas(g, n);
  const c3 = [0, 0, 0];
  for (let r = 0; r < nr; r++) {
    if (r % 4 === 3) yield;
    const s = o.s0 + ((o.s1 - o.s0) * r) / (nr - 1);
    const k = o.quanto(s);
    const q = o.em(s);
    const [x, y, z, h] = [q[0], q[1], q[2], q[3]];
    const cx = Math.cos(h);
    const sz = -Math.sin(h);
    for (let c = 0; c < nc; c++) {
      const v = r * nc + c;
      const lat = -o.meia + (2 * o.meia * c) / (nc - 1);
      const beira = Math.min(1, (o.meia - Math.abs(lat)) / 0.9);
      let a = 0;
      if (k > 0 && beira > 0) {
        atoleiro(s, lat, k, A);
        a = Math.max(A.h, A.agua) * k * beira;
      }
      pos[v * 3] = x + cx * lat;
      pos[v * 3 + 1] = y - 0.02 * beira + a;
      pos[v * 3 + 2] = z + sz * lat;
      nor[v * 3 + 1] = 1;
      const w = o.tinta(s, lat, c3);
      cor.set(c3, v * 3);
      o.poe(cam, v, w);
      via[v * 4] = lat;
      via[v * 4 + 1] = volta(o.s0) + (s - o.s0);
      via[v * 4 + 2] = 0;
      via[v * 4 + 3] = -20 * (1 + k);
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < nr - 1; r++)
    for (let c = 0; c < nc - 1; c++) {
      const a = r * nc + c;
      idx.push(a, a + nc, a + 1, a + 1, a + nc, a + nc + 1);
    }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(via, 4));
  if (o.forma) g.computeVertexNormals();
  return g;
}

/** onde ficam os atoleiros: um logo no começo da terra e outros ao longo, sempre na baixada, na reta e longe de ponte */
export function ondeAtola(L: number, barro: (s: number) => boolean, y: (s: number) => number, curva: (s: number) => number, longe: (s: number) => boolean): { s0: number; s1: number }[] {
  const out: { s0: number; s1: number }[] = [];
  const cabe = (m: number, w: number) => {
    for (let q = m - w - 40; q <= m + w + 40; q += 10) if (!barro(q) || !longe(q) || Math.abs(curva(q)) > 1 / 190) return false;
    return Math.abs(y(m + w) - y(m - w)) < w * 2 * 0.04;
  };
  let de = 0;
  while (de < L && !barro(de)) de += 10;
  let n = 0;
  for (let s = de + 90; s < L - 200; ) {
    const w = n ? 24 + fr(Math.round(s) * 0.37) * 28 : 46;
    let m = 0;
    let lo = 1e9;
    // a poça se junta no ponto mais baixo por ali
    for (let q = s; q < s + (n ? 420 : 240); q += 10) if (cabe(q, w) && y(q) < lo) (lo = y(q)), (m = q);
    if (!m) {
      s += 120;
      continue;
    }
    out.push({ s0: m - w, s1: m + w });
    n++;
    s = m + 650 + fr(Math.round(m) * 0.618) * 650;
  }
  return out;
}
