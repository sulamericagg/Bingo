/* ============================================================
 *  FLORA DO BRASIL — as plantas que dizem em que bioma se está: araucária em candelabro, pinus de fuste alto,
 *  mandacaru, buriti, carnaúba, babaçu, embaúba, bananeira, cupinzeiro. Mesma malha e mesmo atlas da natureza do
 *  jogo (src/3d/nature), três níveis de detalhe a partir do mesmo esqueleto.
 * ============================================================ */
import * as THREE from 'three';
import { rng } from '../../3d/nature/noise';
import { PlantMesh, type RGB3 } from '../../3d/nature/plant';

type D = 0 | 1 | 2;
type Faz = (d: D, seed: number, h: number) => THREE.BufferGeometry;
const TAU = Math.PI * 2;
const GOLD = 2.399963;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = (a: RGB3, b: RGB3, t: number): RGB3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** tronco quase reto com um fio de curva */
function fuste(m: PlantMesh, R: () => number, h: number, r0: number, r1: number, d: D, casca: 'furrow' | 'peel' | 'rings' | 'plates', c: RGB3, torto = 0.02): THREE.Vector3[] {
  const n = [10, 5, 3][d];
  const a = R() * TAU;
  const b = R() * TAU;
  const pts: THREE.Vector3[] = [];
  const r: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(v3((Math.cos(a) * t * t + Math.cos(b) * Math.sin(t * 3.1) * 0.5) * h * torto, i ? h * t : -0.4, (Math.sin(a) * t * t + Math.sin(b) * Math.sin(t * 3.1) * 0.5) * h * torto));
    r.push(r0 + (r1 - r0) * t + r0 * 0.7 * Math.exp(-t * 16));
  }
  m.tube(pts, r, [12, 7, 4][d], casca, d === 2 ? 1 : 2, c, { ao: (j) => (j ? 0.95 : 0.6), cap: true });
  return pts;
}
const no = (p: THREE.Vector3[], t: number): THREE.Vector3 => {
  const f = Math.min(p.length - 1.001, Math.max(0, t * (p.length - 1)));
  const i = Math.floor(f);
  return p[i].clone().lerp(p[i + 1], f - i);
};
/** tufo: cartões cruzados em volta de um ponto */
function tufo(m: PlantMesh, R: () => number, p: THREE.Vector3, z: number, n: number, cel: 'pine' | 'feather' | 'glossy' | 'oval' | 'mango', c: RGB3, C: THREE.Vector3, sobe: number, d: D): void {
  for (let i = 0; i < n; i++) {
    const a = i * GOLD + R() * 1.2;
    const e = sobe + (R() - 0.5) * 0.9;
    const dir = v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
    const sd = v3(-Math.sin(a), (R() - 0.5) * 0.7, Math.cos(a)).normalize();
    const nv = p.clone().sub(C).normalize();
    const luz = 0.62 + 0.38 * Math.max(0, Math.min(1, 0.5 + nv.y * 0.6));
    m.card(cel, [p.x - dir.x * z * 0.25, p.y - dir.y * z * 0.25, p.z - dir.z * z * 0.25], [dir.x, dir.y, dir.z], [sd.x, sd.y, sd.z], z, z * 0.95, [nv.x, nv.y + 0.5, nv.z], mix(c, [c[0] * 1.35, c[1] * 1.22, c[2] * 1.1], R()), luz * 0.62, luz, R(), 0.5, d ? 1 : 2, 0.16, R() < 0.5);
  }
}
/** araucária: fuste limpo e a taça de galhos que sobem na ponta, mais larga em cima */
export const araucaria: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const t = fuste(m, R, h * 0.95, h * 0.03, h * 0.013, d, 'plates', [0.3, 0.235, 0.185], 0.012);
  const C = v3(0, h * 0.84, 0);
  const andares = 4;
  const verde: RGB3 = [0.085, 0.155, 0.062];
  for (let k = 0; k < andares; k++) {
    const y = 0.72 + k * 0.078;
    const L = h * (0.25 + 0.075 * Math.sin((k / (andares - 1)) * Math.PI * 0.8)) * (0.92 + R() * 0.16);
    const n = [9, 7, 5][d];
    const a0 = R() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + (R() - 0.5) * 0.3;
      const o = no(t, y + (R() - 0.5) * 0.018);
      const l = L * (0.85 + R() * 0.3);
      const pts = [0, 0.4, 0.75, 1].map((u) => v3(o.x + Math.cos(a) * l * u, o.y + l * (-0.05 * u + 0.36 * u ** 3.2), o.z + Math.sin(a) * l * u));
      m.tube(d === 2 ? [pts[0], pts[3]] : pts, d === 2 ? [h * 0.006, h * 0.003] : [h * 0.0075, h * 0.006, h * 0.0045, h * 0.003], [5, 3, 3][d], 'plates', 1, [0.24, 0.19, 0.15], { ao: () => 0.75 });
      // a pinha de folhas fica na ponta: é o vão entre galho e galho que faz o desenho
      const z = h * 0.088;
      tufo(m, R, pts[3].clone().add(v3(0, z * 0.2, 0)), z * [1, 1.15, 1.7][d], [7, 4, 2][d], 'pine', verde, C, 0.7, d);
      if (d < 2) tufo(m, R, pts[2].clone().add(v3(0, z * 0.12, 0)), z * 0.8, [4, 2, 0][d], 'pine', verde, C, 0.6, d);
    }
  }
  tufo(m, R, no(t, 1), h * 0.08, [8, 5, 3][d], 'pine', verde, C, 1, d);
  return m.build();
};
/** pinus de reflorestamento: fuste alto e nu, copa em camadas soltas lá em cima */
export const pinus: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const t = fuste(m, R, h * 0.98, h * 0.0155, h * 0.005, d, 'plates', [0.34, 0.235, 0.17], 0.02);
  const C = v3(0, h * 0.78, 0);
  const n = [26, 16, 9][d];
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    const y = 0.56 + f * 0.42;
    const a = i * GOLD + R() * 0.6;
    const l = h * (0.17 * (1 - f) ** 0.6 + 0.03) * (0.7 + R() * 0.6);
    const o = no(t, y);
    const p = v3(o.x + Math.cos(a) * l, o.y + l * (0.12 + R() * 0.3), o.z + Math.sin(a) * l);
    m.tube([o, p], [h * 0.0042, h * 0.0016], [4, 3, 3][d], 'plates', 1, [0.24, 0.17, 0.12], { ao: () => 0.7 });
    const z = h * (0.072 + 0.03 * (1 - f));
    tufo(m, R, p, z * [1, 1.25, 1.75][d], [7, 4, 2][d], 'pine', [0.1, 0.17, 0.07], C, 0.45, d);
    if (d === 0) tufo(m, R, o.clone().lerp(p, 0.6), z * 0.75, 3, 'pine', [0.085, 0.145, 0.06], C, 0.4, d);
  }
  return m.build();
};
/** mandacaru: tronco curto e braços em candelabro, com gomos */
export const mandacaru: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const verde: RGB3 = [0.16, 0.24, 0.13];
  const gomo = (_: number, a: number) => (d === 2 ? 1 : 1 + 0.2 * Math.cos(a * 6));
  const braco = (p: THREE.Vector3, a: number, fora: number, alt: number, r: number) => {
    const pts = [p.clone(), p.clone().add(v3(Math.cos(a) * fora * 0.7, fora * 0.2, Math.sin(a) * fora * 0.7)), p.clone().add(v3(Math.cos(a) * fora, fora * 0.75, Math.sin(a) * fora)), p.clone().add(v3(Math.cos(a) * fora * 1.06, alt * 0.6, Math.sin(a) * fora * 1.06)), p.clone().add(v3(Math.cos(a) * fora * 1.02, alt, Math.sin(a) * fora * 1.02))];
    m.tube(d === 2 ? [pts[0], pts[2], pts[4]] : pts, d === 2 ? [r, r, r * 0.6] : [r * 0.8, r * 0.95, r, r * 0.95, r * 0.55], [18, 12, 5][d], 'peel', 1, mix(verde, [0.24, 0.29, 0.15], R() * 0.6), { flare: gomo, ao: (j) => 0.72 + j * 0.07, cap: true });
    return pts;
  };
  const tr = h * 0.045;
  const topo = v3(0, h * 0.34, 0);
  m.tube([v3(0, -0.3, 0), v3(0, h * 0.16, 0), topo], [tr * 1.25, tr, tr * 0.95], [14, 9, 5][d], 'furrow', 1, [0.3, 0.26, 0.18], { flare: gomo, ao: (j) => 0.65 + j * 0.15 });
  braco(topo.clone().add(v3(0, -h * 0.02, 0)), R() * TAU, h * 0.02, h * 0.62, h * 0.036);
  const n = 5 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    const a = i * GOLD + R() * 0.5;
    const y = h * (0.18 + 0.2 * R());
    const p = braco(v3(0, y, 0), a, h * (0.1 + R() * 0.12), h * (0.3 + R() * 0.36), h * (0.026 + R() * 0.008));
    if (R() < 0.55 && d < 2) braco(p[2], a + 1 + R() * 2, h * 0.07, h * (0.18 + R() * 0.2), h * 0.024);
  }
  return m.build();
};
/** xique-xique: touceira de colunas finas que se abrem do chão */
export const xique: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const n = [13, 10, 6][d];
  for (let i = 0; i < n; i++) {
    const a = i * GOLD;
    const e = 0.16 + 0.16 * (i / n);
    const l = h * (0.55 + R() * 0.45);
    const pts = [0, 0.35, 0.7, 1].map((u) => v3(Math.cos(a) * (0.1 + l * e * u ** 0.7 * 2), u ? l * u ** 1.25 : -0.1, Math.sin(a) * (0.1 + l * e * u ** 0.7 * 2)));
    const r = h * 0.055;
    m.tube(d === 2 ? [pts[0], pts[3]] : pts, d === 2 ? [r, r * 0.6] : [r * 0.8, r, r, r * 0.55], [12, 8, 4][d], 'peel', 1, mix([0.2, 0.27, 0.15], [0.31, 0.3, 0.17], R()), { flare: (_, q) => (d === 2 ? 1 : 1 + 0.2 * Math.cos(q * 5)), ao: (j) => 0.55 + j * 0.14, cap: true });
  }
  return m.build();
};
/** palmeira de leque: haste comprida e a mão aberta de folíolos */
function leque(m: PlantMesh, R: () => number, T: THREE.Vector3, yaw: number, el: number, haste: number, raio: number, c: RGB3, d: D, luz: number): void {
  const p = v3(T.x + Math.cos(yaw) * Math.cos(el) * haste, T.y + Math.sin(el) * haste, T.z + Math.sin(yaw) * Math.cos(el) * haste);
  if (d < 2) m.tube([T.clone(), p], [raio * 0.03, raio * 0.018], 3, 'peel', 1, [0.24, 0.27, 0.11], { ao: () => 0.7 });
  const n = [13, 8, 5][d];
  const F = v3(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el));
  const S = v3(-Math.sin(yaw), 0, Math.cos(yaw));
  const N = v3(0, 0, 0).crossVectors(S, F).normalize();
  if (N.y < 0) N.negate();
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n - 0.5) * 4.6;
    const cai = -0.28 - 0.22 * Math.abs(a / 2.3);
    const dir = F.clone().multiplyScalar(Math.cos(a)).addScaledVector(S, Math.sin(a)).addScaledVector(N, 0.2);
    dir.y += cai;
    dir.normalize();
    const sd = v3(0, 0, 0).crossVectors(N, dir).normalize();
    const l = raio * (0.86 + 0.2 * Math.cos(a)) * (0.92 + R() * 0.16);
    m.card('bamboo', [p.x, p.y, p.z], [dir.x, dir.y, dir.z], [sd.x, sd.y, sd.z], l, l * [0.42, 0.62, 0.95][d], [N.x + F.x * 0.3, N.y + 0.3, N.z + F.z * 0.3], mix(c, [c[0] * 1.4, c[1] * 1.25, c[2]], R() * 0.6), luz * 0.75, luz, R(), 0.7, d ? 1 : 2, 0.12);
  }
}
const palmeiraLeque = (esp: { tr: RGB3; fo: RGB3; r: number; copa: number; saia: number; n: number }): Faz => (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const t = fuste(m, R, h * 0.84, h * esp.r, h * esp.r * 0.85, d, 'rings', esp.tr, 0.014);
  const T = t[t.length - 1];
  const n = [Math.round(esp.n * 1.0), Math.round(esp.n * 0.8), Math.round(esp.n * 0.6)][d];
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const el = 1.25 - f * 1.75 + (R() - 0.5) * 0.2;
    leque(m, R, T, i * GOLD, el, h * esp.copa * (0.62 + 0.25 * f), h * esp.copa * 0.86, mix(esp.fo, [0.3, 0.27, 0.12], f > 0.88 ? 0.6 : 0), d, 1 - f * 0.4);
  }
  // folha seca que não cai: a saia
  for (let i = 0; i < esp.saia && d < 2; i++) leque(m, R, T.clone().add(v3(0, -h * 0.02 - R() * h * 0.05, 0)), i * GOLD + 1, -1.15, h * esp.copa * 0.3, h * esp.copa * 0.7, [0.33, 0.26, 0.15], 1, 0.7);
  return m.build();
};
export const buriti = palmeiraLeque({ tr: [0.4, 0.37, 0.31], fo: [0.17, 0.27, 0.075], r: 0.0165, copa: 0.19, saia: 5, n: 17 });
export const carnauba = palmeiraLeque({ tr: [0.36, 0.33, 0.28], fo: [0.21, 0.29, 0.15], r: 0.0125, copa: 0.105, saia: 6, n: 22 });
/** babaçu: palmeira de folha comprida que sobe em pé e só verga na ponta */
export const babacu: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const t = fuste(m, R, h * 0.62, h * 0.02, h * 0.0165, d, 'rings', [0.36, 0.32, 0.26], 0.012);
  const T = t[t.length - 1];
  const n = [24, 17, 11][d];
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const el = 1.42 - f ** 0.9 * 1.25 + (R() - 0.5) * 0.12;
    const l = h * 0.52 * (0.85 + R() * 0.25);
    const c = mix([0.16, 0.26, 0.07], [0.09, 0.17, 0.05], f);
    m.blade('frond', [T.x, T.y, T.z], i * GOLD, el, l, l * [0.24, 0.26, 0.3][d], 0.75 + f * 0.75, -0.5, [8, 5, 3][d], c, 0.5, 0.95 - f * 0.15, R(), 0.8, { along: 'u' });
  }
  if (d < 2) for (let i = 0; i < 2; i++) m.ball(T.x + Math.cos(i * 2.6) * h * 0.035, T.y - h * 0.03, T.z + Math.sin(i * 2.6) * h * 0.035, h * 0.02, [0.3, 0.2, 0.1], d ? 5 : 8);
  return m.build();
};
/** embaúba: fuste claro e fino, poucos braços e folha enorme prateada só na ponta */
export const embauba: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const t = fuste(m, R, h * 0.86, h * 0.014, h * 0.008, d, 'peel', [0.55, 0.53, 0.47], 0.03);
  const C = v3(0, h * 0.8, 0);
  const pontas = [no(t, 1)];
  for (let i = 0; i < 6; i++) {
    const o = no(t, 0.62 + i * 0.055);
    const a = i * GOLD + R();
    const l = h * (0.2 - i * 0.012);
    const p = v3(o.x + Math.cos(a) * l * 0.85, o.y + l * 0.75, o.z + Math.sin(a) * l * 0.85);
    m.tube([o, o.clone().lerp(p, 0.5).add(v3(0, -l * 0.08, 0)), p], [h * 0.007, h * 0.006, h * 0.004], [5, 4, 3][d], 'peel', 1, [0.5, 0.48, 0.42], { ao: () => 0.85 });
    pontas.push(p);
  }
  for (const p of pontas) for (let i = 0; i < [9, 6, 3][d]; i++) leque(m, R, p, i * GOLD + R(), 0.35 - R() * 0.7, h * 0.035, h * 0.075 * [1, 1.15, 1.5][d], mix([0.2, 0.3, 0.12], [0.36, 0.42, 0.3], R() * 0.6), 2, 0.7 + 0.3 * Math.min(1, (p.y - C.y) / (h * 0.1) + 0.6));
  return m.build();
};
/** touceira de bananeira */
export const bananeira: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  for (let q = 0; q < 4; q++) {
    const a = q * GOLD + R();
    const bx = q ? Math.cos(a) * h * 0.24 : 0;
    const bz = q ? Math.sin(a) * h * 0.24 : 0;
    const hh = h * (q ? 0.38 + R() * 0.26 : 0.58);
    const T = v3(bx + Math.cos(a) * hh * 0.08, hh, bz + Math.sin(a) * hh * 0.08);
    m.tube([v3(bx, -0.15, bz), T], [h * 0.045, h * 0.026], [9, 6, 4][d], 'peel', 1, [0.3, 0.33, 0.14], { ao: (j) => 0.6 + j * 0.3 });
    const n = [9, 7, 5][d];
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const l = h * 0.5 * (0.8 + R() * 0.35);
      m.blade('banana', [T.x, T.y, T.z], i * GOLD + q, 1.25 - f * 0.95, l, l * 0.3, 1.3 + f * 0.6, 0.35, [6, 4, 2][d], mix([0.2, 0.34, 0.075], [0.34, 0.33, 0.1], f > 0.8 ? 0.7 : R() * 0.2), 0.6, 1, R(), 0.8);
    }
  }
  return m.build();
};
/** cupinzeiro: torre de barro torta, com ombros */
export const cupim: Faz = (d, seed, h) => {
  const m = new PlantMesh();
  const R = rng(seed);
  const n = [9, 6, 4][d];
  const f1 = R() * TAU;
  for (let q = 0; q < (d === 2 ? 1 : 3); q++) {
    const a = q * GOLD + f1;
    const hh = h * (q ? 0.3 + R() * 0.35 : 1);
    const bx = q ? Math.cos(a) * h * 0.24 : 0;
    const bz = q ? Math.sin(a) * h * 0.24 : 0;
    const pts: THREE.Vector3[] = [];
    const r: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(v3(bx + Math.sin(t * 4 + f1) * h * 0.035, i ? hh * t : -0.2, bz + Math.cos(t * 3.4 + f1) * h * 0.035));
      r.push(h * (q ? 0.17 : 0.27) * (1 - t ** 1.7 * 0.84) * (0.9 + R() * 0.2));
    }
    m.tube(pts, r, [14, 9, 6][d], 'furrow', 1, mix([0.42, 0.21, 0.115], [0.36, 0.23, 0.15], R()), { ao: (j) => 0.62 + 0.36 * Math.min(1, j / 2), flare: (j, k) => 1 + 0.13 * Math.sin(k * 3 + j * 1.3 + f1) + 0.07 * Math.sin(k * 7 - j), cap: true });
  }
  return m.build();
};
