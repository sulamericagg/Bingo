/* ============================================================
 *  PESADOS DO TRÂNSITO — ônibus de estrada, caminhão de cabine avançada com baú, tanque, caçamba de grão ou prancha
 *  de guincho. Desenho próprio, sem marca. Origem no chão, no meio do veículo; frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { cabin } from '../model/cabin';
import { hull } from '../model/hull';
import { S } from '../model/mats';
import { type Mb, type P2, rpoly } from '../model/mb';
import { K, lamp, tailLamp } from '../model/parts';

export const BUS = { len: 12.5, r: 0.5, eixos: [3.75, -2.75, -4.05] };
export const ESCOLAR = { len: 8.1, r: 0.41, eixos: [2.55, -2.1] };
export const CAM = { len: 10.6, r: 0.5, eixos: [3.75, -2.35, -3.65] };
export type Leito = 'bau' | 'tanque' | 'grao' | 'prancha';

const poli = (p: [number, number, number][], r: number, n: number): P2[] => rpoly(p, r, n);

/** abre as caixas de roda no contorno: a chapa da lateral recorta em arco e o túnel da roda sai junto */
export function arcos(sil: P2[], yb: number, cy: number, r: number, eixos: readonly number[], n: number): P2[] {
  const out: P2[] = [];
  const a0 = Math.asin(Math.max(-0.98, Math.min(0.98, (yb - cy) / r)));
  const w = Math.cos(a0) * r;
  const l = [...eixos].sort((p, q) => p - q);
  sil.forEach((p, i) => {
    out.push(p);
    const q = sil[(i + 1) % sil.length];
    if (Math.abs(p[1] - yb) > 0.02 || Math.abs(q[1] - yb) > 0.02 || q[0] <= p[0]) return;
    for (const c of l) {
      if (c - w < p[0] || c + w > q[0]) continue;
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((Math.PI - 2 * a0) * k) / n;
        out.push([c - Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
  });
  return out;
}
const mix = (a: number, c: number, k: number) => a + (c - a) * k;
const macio = (a: number, c: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (c - a))); return k * k * (3 - 2 * k); };
/** chapa atravessada que acompanha a curva da frente (sg 1) ou da traseira (−1): perfil [y, z][] de baixo para cima */
function curva(b: Mb, hx: number, perfil: P2[], sg: 1 | -1): void {
  const m = perfil.length - 1;
  b.surf((u, k) => { const q = perfil[Math.round(k * m)]; return [(u * 2 - 1) * hx, q[0], q[1]]; }, b.lo ? 6 : 14, m, { flip: sg < 0, crease: 40 });
}
/** fundo escuro do túnel de cada roda */
function tunel(b: Mb, w: number, r: number, cy: number, eixos: readonly number[]): void {
  b.use(S.rubber, 0x121314);
  for (const c of eixos) b.surf((u, k) => { const a = -0.15 + (Math.PI + 0.3) * u; return [(k * 2 - 1) * w, cy + Math.sin(a) * r, c - Math.cos(a) * r]; }, b.far ? 5 : b.lo ? 8 : 16, 1, { two: 0.003, crease: 60 });
}
/** farol de verdade: caixa preta, refletor redondo com lente, fio de luz e pisca na quina */
export function farol(b: Mb, x: number, y: number, z: number, w: number, h: number, ry: number): void {
  if (b.far) return void b.light(0xf6f3e6, 0.4).box(w * 0.8, h * 0.6, 0.05, x, y, z + 0.02, 0, 0, ry);
  b.use(S.plastic, 0x101214).box(w, h, 0.07, x, y, z - 0.015, b.lo ? 0 : 0.03, 0, ry);
  const r = h * 0.34;
  b.at(x, y, z, () => {
    lamp(b, w * 0.2, 0, 0.03, r, {});
    lamp(b, -w * 0.2, 0, 0.03, r * 0.82, {});
    b.light(0xf4f8ff, 0.6).box(w * 0.86, h * 0.07, 0.02, 0, h * 0.42, 0.022, 0);
    b.light(K.amber, 0.35).box(w * 0.1, h * 0.7, 0.05, w * 0.47, 0, 0.005, 0);
  }, 0, ry);
}
/** pintura em curva na lateral: entre duas linhas, desviando das caixas de roda */
function faixa(b: Mb, x: number, z0: number, z1: number, lo: (z: number) => number, hi: (z: number) => number, cor: number, rodas: readonly number[], r: number, cy: number): void {
  const topo = (z: number) => rodas.reduce((m, c) => (Math.abs(z - c) < r ? Math.max(m, cy + Math.sqrt(r * r - (z - c) ** 2)) : m), 0);
  b.use(S.paint, cor).surf((u, v) => {
    const z = mix(z0, z1, u);
    const y0 = Math.max(lo(z), topo(z));
    return [x, mix(y0, Math.max(y0, hi(z)), v), z];
  }, b.lo ? 26 : 72, 1, { flip: true });
}
/** viações inventadas: nome, fundo, curva grande, filete */
export const VIACAO: [string, number, number, number][] = [
  ['Viação Ipê Amarelo', 0xf0ece2, 0xe2a91a, 0x1f6b48],
  ['Expresso Quero-Quero', 0xdde1e4, 0x1f4f86, 0xc4281c],
  ['Rápido Tatu-Bola', 0x8e2a22, 0xefe2c4, 0xe0a81c],
];

/** ônibus rodoviário de três eixos: frente curva de vidro em duas peças, janela colada com poltrona e cortina, bagageiro, ar no teto */
export function onibus(b: Mb, v: number, id = 0): void {
  const [, base, A, C] = VIACAO[v % 3];
  const w = 1.27;
  const yb = 0.36;
  const n = b.lo ? 3 : 6;
  const J0 = 1.94;
  const J1 = 2.92;
  b.mud = { y0: 0.32, y1: 1.05, k: 0.55 };
  // a frente e a traseira curvam para os lados
  b.warp = (p) => {
    const k = Math.min(1, Math.abs(p.x) / w) ** 2.4;
    if (p.z > 4.3) p.z -= 0.3 * k * macio(4.3, 6, p.z);
    if (p.z < -5.2) p.z += 0.12 * k * macio(5.2, 6.1, -p.z);
  };
  const jan = (z0: number, z1: number): P2[] => rpoly([[z0, J0, 0.09], [z1, J0, 0.09], [z1, J1, 0.09], [z0, J1, 0.09]], 0.09, b.lo ? 2 : 4);
  const P = [-4.72, -3.12, -1.52, 0.08, 1.68, 3.28];
  const L = P.slice(0, 5).map((z, i) => jan(z + 0.035, P[i + 1] - 0.035));
  const frenteE = rpoly([[3.36, J0 - 0.12, 0.1], [5.28, J0 - 0.42, 0.14], [5.2, J1 - 0.12, 0.2], [3.36, J1, 0.1]], 0.1, b.lo ? 2 : 4);
  // na direita, a porta: vidro alto e estreito
  const porta = rpoly([[4.56, 1.2, 0.08], [5.3, 1.2, 0.08], [5.22, 2.72, 0.14], [4.56, 2.76, 0.08]], 0.08, b.lo ? 2 : 4);
  const frenteD = jan(3.36, 4.32);
  hull(b, {
    sil: arcos(rpoly([[-6.1, yb, 0.12], [6.0, yb, 0.14], [6.22, 0.95, 0.25], [6.2, 1.4, 0.25], [5.7, 3.28, 0.42], [5.24, 3.58, 0.3], [-5.9, 3.58, 0.24], [-6.17, 3.2, 0.24], [-6.2, 1.2, 0.3]], 0.2, n), yb, 0.5, 0.61, BUS.eixos, b.far ? 5 : b.lo ? 8 : 18),
    hw: w, r: 0.14, t: 0.05, color: base, inner: 0x4a4642, cz: 0, glass: b.lo ? 0x10181d : 0x35464c, glassA: b.lo ? 0.94 : 0.5, seal: 0x0e1012,
    left: [...L, frenteE], right: [...L, frenteD, porta],
    open: [{ by: 'y', a: 1.44, b: 2.86, side: 'f', hx: 1.17 }, { by: 'y', a: 2.0, b: 2.85, side: 'b', hx: 0.98 }],
  });
  tunel(b, w - 0.02, 0.605, 0.5, BUS.eixos);
  const x = w + (b.lo ? 0.014 : 0.006);
  // curva grande que sobe para a traseira e filete que a acompanha
  const base0 = (z: number) => mix(0.42, 1.52, Math.pow((z + 6.02) / 11.9, 0.62));
  const teto = (z: number) => mix(3.4, 1.8, macio(-5.35, -4.74, z));
  b.both(() => {
    faixa(b, x, -6.02, 5.3, base0, teto, A, BUS.eixos, 0.66, 0.5);
    faixa(b, x, -4.5, 5.5, (z) => base0(z) - 0.17, (z) => base0(z) - 0.06, C, BUS.eixos, 0.66, 0.5);
    // moldura preta corrida: as janelas parecem um vidro só
    b.use(S.plastic, 0x0f1214).box(0.012, 0.05, 8.1, w + 0.004, J0 - 0.03, -0.72, 0).box(0.012, 0.05, 8.1, w + 0.004, J1 + 0.03, -0.72, 0);
    for (const z of P) b.box(0.014, J1 - J0 + 0.04, 0.09, w + 0.004, (J0 + J1) / 2, z, 0);
    // bagageiros: vão, fecho e dobradiça
    if (!b.far) for (const z of [2.42, 1.0, -0.42, -1.72]) {
      const l = z < -1 ? 0.98 : 1.3;
      b.use(S.rubber, 0x15171a);
      for (const s of [1, -1]) b.box(0.012, 0.86, 0.022, x + 0.003, 0.88, z + (s * l) / 2, 0);
      b.box(0.012, 0.022, l, x + 0.003, 1.31, z, 0).box(0.012, 0.022, l, x + 0.003, 0.45, z, 0);
      b.use(S.chrome, 0xcfd3d5).box(0.03, 0.05, 0.16, x + 0.012, 0.56, z, b.lo ? 0 : 0.01);
    }
    // faixa refletiva: vermelho e branco, só entre as rodas
    if (!b.far) for (let i = 0; i < 9; i++) b.light(i % 2 ? 0xf2efe6 : 0xc4281c, 0.22).box(0.012, 0.055, 0.3, x + 0.004, 0.42, 2.9 - i * 0.62, 0);
    b.light(K.amber, 0.3).box(0.02, 0.06, 0.12, x + 0.006, 1.02, 0.3, 0);
    // borda da caixa de roda
    if (!b.far) for (const z of BUS.eixos) {
      const r = 0.61;
      b.use(S.rubber, 0x141618).surf((u, k) => { const a = -0.2 + (Math.PI + 0.4) * u; const q = r + k * 0.045; return [w + 0.012, 0.5 + Math.sin(a) * q, z - Math.cos(a) * q]; }, b.lo ? 10 : 26, 1, { flip: false, two: 0.004 });
      // para-barro
      b.use(S.rubber, 0x18191b).box(0.42, 0.34, 0.02, 0.98, 0.34, z - 0.66, 0);
    }
    // retrovisor de antena: desce da quina de cima
    b.use(S.plastic, 0x16181a).tube([[1.08, 3.22, 5.55], [1.34, 3.2, 6.05], [1.4, 3.02, 6.4], [1.4, 2.82, 6.42]], 0.032, b.lo ? 5 : 8, b.lo ? 3 : 5).box(0.24, 0.52, 0.12, 1.4, 2.56, 6.42, b.lo ? 0 : 0.045);
    b.fine(() => b.use(S.chrome, 0xaab4ba).box(0.19, 0.44, 0.01, 1.4, 2.57, 6.355, 0.004));
    // farol: caixa preta, dois refletores com lente, fio de luz e pisca
    farol(b, 0.86, 0.92, 6.24, 0.66, 0.3, 0.16);
    if (!b.far) b.light(0xf6f3e6, 0.3).cyl(0.06, 0.03, 'z', 0.86, 0.52, 6.22, b.lo ? 8 : 14, 0);
    // lanternas de trás em pé
    b.use(S.plastic, 0x121416).box(0.24, 0.92, 0.05, 1.08, 1.42, -6.18, b.lo ? 0 : 0.03);
    for (const [y, c] of [[1.72, K.red], [1.42, K.amber], [1.14, K.red]] as const) b.light(c, 0.34).box(0.18, 0.24, 0.04, 1.08, y, -6.205, b.lo ? 0 : 0.02);
    // cortina juntada nas colunas
    b.fine(() => { b.use(S.leather, 0x7a5a48); for (const z of P) for (const s of [0.11, -0.11]) b.box(0.03, J1 - J0, 0.12, w - 0.075, (J0 + J1) / 2, z + s, 0.012); });
  });
  // divisória do para-brisa, limpadores, grade e para-choque
  const inc = Math.atan2(0.5, 1.88);
  b.use(S.plastic, 0x0f1214).box(0.05, 1.5, 0.05, 0, 2.15, 6.03, 0, -inc);
  if (!b.far) for (const s of [1, -1]) b.use(S.plastic, 0x111315).bar([s * 0.12, 1.42, 6.24], [s * 0.86, 1.86, 6.06], 0.014, 5).bar([s * 0.5, 1.5, 6.22], [s * 1.0, 1.98, 5.98], 0.012, 4);
  b.use(S.plastic, 0x14171a);
  curva(b, 0.5, [[1.05, 6.235], [1.28, 6.235]], 1);
  curva(b, 1.2, [[0.33, 6.06], [0.36, 6.17], [0.44, 6.2], [0.46, 6.12]], 1);
  b.fine(() => { b.use(S.chrome, K.chrome); for (const y of [1.1, 1.16, 1.22]) b.box(0.8, 0.014, 0.012, 0, y, 6.24, 0.003); });
  if (!b.far) { b.use(S.rubber, 0x1a1c1e); curva(b, 1.12, [[0.7, 6.21], [0.722, 6.215]], 1); }
  // caixa do letreiro, por dentro da testa
  b.use(S.plastic, 0x0c0e10).box(1.86, 0.32, 0.06, 0, 3.04, 5.79, b.lo ? 0 : 0.03, -inc);
  // porta: vão, puxador e degrau (direita de quem dirige)
  b.at(-w - 0.006, 0, 0, () => {
    if (b.far) return;
    b.use(S.rubber, 0x121416);
    for (const z of [4.46, 5.4]) b.box(0.014, 2.42, 0.026, 0, 1.68, z, 0);
    b.box(0.014, 0.026, 0.94, 0, 2.88, 4.93, 0).box(0.014, 0.026, 0.94, 0, 0.48, 4.93, 0);
    b.use(S.chrome, 0xc9cdd0).box(0.03, 0.62, 0.03, -0.012, 1.5, 4.64, 0);
  });
  // traseira: tampa do motor com grelha, para-choque, terceira luz
  b.use(S.plastic, 0x16181a);
  curva(b, 0.86, [[0.74, -6.215], [1.3, -6.215]], -1);
  curva(b, 1.2, [[0.38, -6.12], [0.42, -6.24], [0.6, -6.25], [0.64, -6.14]], -1);
  b.fine(() => { b.use(S.plastic, 0x2a2e31); for (let i = 0; i < 7; i++) curva(b, 0.8, [[0.77 + i * 0.075, -6.222], [0.785 + i * 0.075, -6.24], [0.8 + i * 0.075, -6.222]], -1); });
  b.light(K.red, 0.3).box(0.6, 0.05, 0.03, 0, 3.22, -6.15, 0);
  // ar-condicionado: carenagem com grelha dos ventiladores, e escotilha
  b.use(S.plastic, 0xdad9d3).loft([[-2.9, 0.62, 0.0], [-2.5, 0.92, 0.2], [-0.2, 0.92, 0.22], [0.3, 0.66, 0.0]].map(([z, hw, h]) => [[-hw - 0.05, 3.52, z], [-hw, 3.58 + h * 0.8, z], [-hw * 0.7, 3.58 + h, z], [hw * 0.7, 3.58 + h, z], [hw, 3.58 + h * 0.8, z], [hw + 0.05, 3.52, z]] as [number, number, number][]), 32, true);
  if (!b.far) for (const z of [-2.1, -1.35, -0.6]) b.use(S.plastic, 0x1d2022).cyl(0.26, 0.03, 'y', 0, 3.8, z, b.lo ? 10 : 18, 0);
  b.use(S.plastic, 0xcac9c2).box(0.7, 0.08, 0.7, 0, 3.6, 3.0, b.lo ? 0 : 0.03);
  // salão: piso, poltronas, luz de teto e motorista
  b.fine(() => {
    b.use(S.rubber, 0x33302d).box(w * 2 - 0.14, 0.04, 9.6, 0, 1.42, -0.9, 0);
    for (let i = 0; i < 11; i++) for (const s of [0.86, 0.4, -0.4, -0.86]) {
      const z = 3.0 - i * 0.78;
      b.use(S.leather, (i + (s > 0 ? 1 : 0)) % 5 ? 0x3a4a5e : 0x44536a).box(0.42, 0.14, 0.44, s, 1.86, z, 0.03).box(0.42, 0.74, 0.12, s, 2.2, z - 0.26, 0.04, -0.16);
      b.use(S.leather, 0xe4ddcf).box(0.28, 0.16, 0.02, s, 2.5, z - 0.225, 0.004, -0.16);
    }
    b.light(0xfff0d0, 0.5).box(0.1, 0.03, 8.6, 0, 3.4, -0.9, 0);
  });
  const g = b.warp;
  b.warp = null;
  cabin(b, { hw: 1.12, floor: 0.9, hip: 1.5, x: 0.6, z: 4.5, dash: [1.5, 5.16], z0: 3.7, z1: 5.72, belt: 1.5, seed: id });
  b.warp = g;
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.58, 6.215, 0.004).box(0.42, 0.13, 0.012, 0, 0.52, -6.256, 0.004);
  b.warp = null;
  b.decal('plate', 0.4, 0.13, 0, 0.52, -6.264, Math.PI).decal('plate', 0.4, 0.13, 0, 0.58, 6.223);
  b.mud = null;
}

/** micro-ônibus escolar amarelo com a faixa preta */
export function escolar(b: Mb, id = 0): void {
  const w = 1.08;
  const yb = 0.4;
  const Y = 0xe6a817;
  b.mud = { y0: 0.34, y1: 1.0, k: 0.6 };
  b.warp = (p) => {
    const k = Math.min(1, Math.abs(p.x) / w) ** 2.6;
    if (p.z > 2.9) p.z -= 0.22 * k * macio(2.9, 3.9, p.z);
    if (p.z < -3.3) p.z += 0.08 * k * macio(3.3, 3.95, -p.z);
  };
  const J0 = 1.62;
  const J1 = 2.36;
  const P = [-3.5, -2.3, -1.1, 0.1, 1.3];
  const jan = (z0: number, z1: number): P2[] => rpoly([[z0, J0, 0.08], [z1, J0, 0.08], [z1, J1, 0.08], [z0, J1, 0.08]], 0.08, b.lo ? 2 : 4);
  const L = P.slice(0, 4).map((z, i) => jan(z + 0.05, P[i + 1] - 0.05));
  const mot = rpoly([[1.4, J0, 0.08], [2.95, J0 - 0.18, 0.12], [2.82, J1 - 0.04, 0.16], [1.4, J1, 0.08]], 0.08, b.lo ? 2 : 4);
  const porta = rpoly([[1.52, 0.8, 0.06], [2.3, 0.98, 0.06], [2.3, J1, 0.08], [1.52, J1, 0.08]], 0.06, b.lo ? 2 : 4);
  hull(b, {
    sil: arcos(rpoly([[-3.94, yb, 0.1], [3.86, yb, 0.12], [4.02, 0.9, 0.2], [3.98, 1.3, 0.2], [3.6, 2.6, 0.36], [3.2, 2.88, 0.26], [-3.75, 2.88, 0.22], [-3.98, 2.5, 0.2], [-4, 1.1, 0.2]], 0.18, b.lo ? 3 : 6), yb, 0.41, 0.52, ESCOLAR.eixos, b.far ? 5 : b.lo ? 8 : 16),
    hw: w, r: 0.13, t: 0.045, color: Y, inner: 0x55524c, cz: 0, glass: b.lo ? 0x10181d : 0x3c4c52, glassA: b.lo ? 0.92 : 0.42, seal: 0x101214,
    left: [...L, mot], right: [...L, porta],
    open: [{ by: 'y', a: 1.34, b: 2.42, side: 'f', hx: 0.97 }, { by: 'y', a: 1.62, b: 2.3, side: 'b', hx: 0.78 }],
  });
  tunel(b, w - 0.02, 0.515, 0.41, ESCOLAR.eixos);
  const x = w + (b.lo ? 0.014 : 0.006);
  b.both(() => {
    b.use(S.paint, 0x15171a).box(0.012, 0.3, 7.0, x - 0.002, 1.3, -0.35, 0);
    b.use(S.plastic, 0x101214);
    for (const z of P) b.box(0.014, J1 - J0, 0.07, w + 0.004, (J0 + J1) / 2, z, 0);
    if (!b.far) {
      for (const z of ESCOLAR.eixos) {
        b.use(S.rubber, 0x141618).surf((u, k) => { const a = -0.05 + (Math.PI + 0.1) * u; const q = 0.52 + k * 0.045; return [w + 0.012, 0.41 + Math.sin(a) * q, z - Math.cos(a) * q]; }, b.lo ? 10 : 24, 1, { two: 0.004 });
        b.use(S.rubber, 0x18191b).box(0.34, 0.3, 0.02, 0.85, 0.32, z - 0.56, 0);
      }
      for (let i = 0; i < 6; i++) b.light(i % 2 ? 0xf2efe6 : 0xc4281c, 0.22).box(0.012, 0.05, 0.26, x + 0.004, 0.52, 1.6 - i * 0.56, 0);
    }
    b.use(S.plastic, 0x16181a).tube([[0.95, 2.5, 3.3], [1.24, 2.46, 3.62], [1.28, 2.3, 3.74]], 0.024, 6, 3).box(0.2, 0.36, 0.1, 1.28, 2.1, 3.74, b.lo ? 0 : 0.04);
    farol(b, 0.78, 0.92, 4.04, 0.44, 0.27, 0.2);
    b.use(S.plastic, 0x121416).box(0.2, 0.62, 0.05, 0.92, 1.05, -3.98, 0);
    for (const [y, c] of [[1.24, K.red], [1.04, K.amber], [0.85, K.red]] as const) b.light(c, 0.34).box(0.15, 0.17, 0.04, 0.92, y, -4.0, b.lo ? 0 : 0.02);
    // luzes de aviso em cima, na frente e atrás
    b.light(K.amber, 0.35).box(0.14, 0.09, 0.05, 0.86, 2.7, 3.46, 0).light(K.red, 0.35).box(0.14, 0.09, 0.05, 0.86, 2.66, -3.92, 0);
  });
  const inc = Math.atan2(0.38, 1.3);
  b.use(S.plastic, 0x0f1214).box(1.2, 0.24, 0.05, 0, 2.6, 3.62, b.lo ? 0 : 0.02, -inc);
  if (!b.far) for (const s of [1, -1]) b.bar([s * 0.1, 1.32, 4.02], [s * 0.72, 1.7, 3.88], 0.012, 5);
  b.use(S.plastic, 0x15181b);
  curva(b, 0.5, [[0.88, 4.03], [1.12, 4.025]], 1);
  curva(b, 1.05, [[0.38, 3.88], [0.41, 4.03], [0.6, 4.045], [0.64, 3.96]], 1);
  curva(b, 1.05, [[0.38, -3.92], [0.41, -4.03], [0.6, -4.04], [0.64, -3.96]], -1);
  curva(b, 0.62, [[0.86, -4.012], [1.2, -4.012]], -1);
  b.fine(() => { b.use(S.chrome, K.chrome); for (let i = 0; i < 4; i++) b.box(0.94, 0.014, 0.012, 0, 0.92 + i * 0.055, 4.025, 0.003); });
  if (!b.far) b.at(-w - 0.006, 0, 0, () => { b.use(S.rubber, 0x121416); for (const z of [1.42, 1.91, 2.4]) b.box(0.014, 1.95, 0.024, 0, 1.44, z, 0); b.box(0.014, 0.024, 0.98, 0, 2.42, 1.91, 0); });
  b.fine(() => {
    b.use(S.rubber, 0x33302d).box(w * 2 - 0.12, 0.04, 5.2, 0, 0.95, -1.1, 0);
    for (let i = 0; i < 6; i++) for (const s of [0.52, -0.52]) b.use(S.leather, 0x2f4a6a).box(0.82, 0.12, 0.4, s, 1.34, 1.0 - i * 0.78, 0.03).box(0.82, 0.62, 0.08, s, 1.66, 0.78 - i * 0.78, 0.03, -0.1);
  });
  const g = b.warp;
  b.warp = null;
  cabin(b, { hw: 0.98, floor: 0.7, hip: 1.18, x: 0.48, z: 2.2, dash: [1.36, 2.86], z0: 1.5, z1: 3.5, belt: 1.34, seed: id });
  b.warp = g;
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.51, 4.05, 0.004).box(0.42, 0.13, 0.012, 0, 0.51, -4.045, 0.004);
  b.warp = null;
  b.decal('plate', 0.4, 0.13, 0, 0.51, -4.053, Math.PI).decal('plate', 0.4, 0.13, 0, 0.51, 4.058);
  b.mud = null;
}

/* ------------------------------ letreiros ------------------------------ */
const DESTINO = ['GOIÂNIA', 'CUIABÁ', 'BELÉM', 'CAMPO GRANDE', 'PORTO ALEGRE', 'FEIRA DE SANTANA', 'CASCAVEL', 'MONTES CLAROS'];
let placa: THREE.Material | null = null;
/** uma textura só para todos os ônibus: destinos em luz âmbar, nome das viações e ESCOLAR */
function matPlaca(): THREE.Material {
  if (placa) return placa;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const x = cv.getContext('2d')!;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const t = (s: string, cx: number, cy: number, h: number, mw: number, cor: string, f: string) => { x.font = `${f} ${h}px Fredoka, system-ui, sans-serif`; x.fillStyle = cor; x.fillText(s, cx, cy, mw); };
  DESTINO.forEach((d, i) => {
    const X = (i % 2) * 512;
    const Y = (i >> 1) * 80;
    x.fillStyle = '#0a0b0c';
    x.fillRect(X, Y, 512, 80);
    t(d, X + 256, Y + 43, 62, 480, '#ffb52e', '700');
    // pontinhos do painel de luz
    x.fillStyle = 'rgba(10,11,12,.5)';
    for (let k = 0; k < 512; k += 6) x.fillRect(X + k, Y, 1.6, 80);
    for (let k = 0; k < 80; k += 6) x.fillRect(X, Y + k, 512, 1.6);
  });
  VIACAO.forEach(([n, , , c], i) => t(n, 512, 370 + i * 96, 76, 1000, '#' + c.toString(16).padStart(6, '0'), 'italic 700'));
  t('ESCOLAR', 512, 658, 88, 700, '#f2b51c', '700');
  const m = new THREE.CanvasTexture(cv);
  m.colorSpace = THREE.SRGBColorSpace;
  m.anisotropy = 4;
  return (placa = new THREE.MeshLambertMaterial({ map: m, alphaTest: 0.4, emissive: 0xffffff, emissiveMap: m, emissiveIntensity: 0.4 }));
}
/** letreiros de um ônibus numa malha só */
export function letreiros(q: 'onibus' | 'escolar', id: number): THREE.Mesh {
  const P: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  const v = new THREE.Vector3();
  const e = new THREE.Euler();
  /** quadro de w × h no ponto, virado (rx, ry), com o recorte [x, y, w, h] da textura em pontos */
  const poe = (w: number, h: number, x: number, y: number, z: number, ry: number, rx: number, c: [number, number, number, number]) => {
    const j = P.length / 3;
    e.set(rx, ry, 0, 'YXZ');
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set((a * w) / 2, (b * h) / 2, 0).applyEuler(e);
      P.push(x + v.x, y + v.y, z + v.z);
      U.push((c[0] + ((a + 1) / 2) * c[2]) / 1024, 1 - (c[1] + ((1 - b) / 2) * c[3]) / 1024);
    }
    I.push(j, j + 1, j + 2, j, j + 2, j + 3);
  };
  if (q === 'onibus') {
    const d = id % DESTINO.length;
    poe(1.7, 0.25, 0, 3.05, 5.835, 0, -Math.atan2(0.5, 1.88), [(d % 2) * 512, (d >> 1) * 80, 512, 80]);
    const n: [number, number, number, number] = [0, 322 + (id % 3) * 96, 1024, 94];
    for (const s of [1, -1]) poe(3.5, 0.32, s * 1.292, 3.2, 0.6, (s * Math.PI) / 2, 0, n);
    poe(1.8, 0.165, 0, 1.62, -6.225, Math.PI, 0, n);
  } else {
    const n: [number, number, number, number] = [312, 612, 400, 92];
    for (const s of [1, -1]) for (const z of [-1.0, 1.0 - (s < 0 ? 0.3 : 0)]) poe(1.05, 0.24, s * 1.105, 1.3, z, (s * Math.PI) / 2, 0, n);
    poe(0.95, 0.2, 0, 2.6, 3.655, 0, -Math.atan2(0.38, 1.3), n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, matPlaca());
  m.userData.own = true;
  return m;
}

/** caminhão de três eixos, 10,6 m, cabine avançada */
export function caminhao(b: Mb, col: number, leito: Leito, id = 0): void {
  const W = 1.23;
  b.mud = { y0: 0.4, y1: 1.2, k: 0.55 };
  const cabine = b.warp;
  b.warp = (p) => {
    const k = Math.min(1, Math.abs(p.x) / W) ** 2.4;
    if (p.z > 4.3 && Math.abs(p.x) < 1.3) p.z -= 0.2 * k * macio(4.3, 5.1, p.z);
  };
  const vidro: P2[] = poli([[3.5, 1.78, 0.08], [5.0, 1.66, 0.12], [4.84, 2.5, 0.16], [3.5, 2.54, 0.08]], 0.08, b.lo ? 2 : 4);
  hull(b, {
    sil: arcos(rpoly([[2.94, 0.62, 0.06], [5.16, 0.62, 0.1], [5.34, 1.15, 0.16], [5.24, 1.66, 0.14], [4.94, 2.74, 0.3], [4.52, 3.0, 0.26], [3.16, 3.0, 0.18], [2.94, 2.6, 0.1]], 0.12, b.lo ? 3 : 6), 0.62, 0.5, 0.61, [3.75], b.far ? 5 : b.lo ? 8 : 18),
    hw: W, r: 0.13, t: 0.05, color: col, inner: 0x3a3a3c, cz: 4.1, glass: b.lo ? 0x141b20 : 0x5f7880, glassA: b.lo ? 0.92 : 0.36,
    left: [vidro], right: [vidro],
    open: [{ by: 'y', a: 1.66, b: 2.62, side: 'f', hx: 1.08 }],
  });
  tunel(b, W - 0.02, 0.605, 0.5, [3.75]);
  // grade em curva com frisos, para-choque da cor com boca preta, quebra-sol e luzes de teto
  b.use(S.plastic, 0x14171a);
  curva(b, 0.92, [[1.04, 5.335], [1.2, 5.352], [1.5, 5.29]], 1);
  curva(b, 1.21, [[0.36, 5.1], [0.38, 5.32], [0.52, 5.34]], 1);
  b.use(S.paint, col);
  curva(b, 1.22, [[0.5, 5.35], [0.56, 5.4], [0.9, 5.4], [0.95, 5.34], [0.95, 5.2]], 1);
  b.fine(() => { b.use(S.chrome, K.chrome); for (const y of [1.12, 1.22, 1.32, 1.42]) curva(b, 0.88, [[y - 0.012, 5.34 - (y - 1.2) * 0.17], [y, 5.375 - (y - 1.2) * 0.17], [y + 0.012, 5.34 - (y - 1.2) * 0.17]], 1); });
  b.use(S.plastic, 0x1a1c1f);
  curva(b, 1.12, [[2.66, 5.02], [2.72, 5.24], [2.76, 5.24], [2.8, 4.98]], 1);
  if (!b.far) {
    for (const q of [-0.7, -0.35, 0, 0.35, 0.7]) b.light(K.amber, 0.35).box(0.1, 0.05, 0.06, q, 3.02, 4.58, 0);
    for (const q of [1, -1]) b.use(S.plastic, 0x111315).bar([q * 0.1, 1.68, 5.29], [q * 0.78, 2.06, 5.14], 0.013, 5);
  }
  b.warp = null;
  b.both(() => {
    farol(b, 0.9, 0.74, 5.32, 0.42, 0.24, 0.3);
    if (!b.far) {
      // borda da caixa de roda, porta, maçaneta, degraus
      b.use(S.rubber, 0x141618).surf((u, k) => { const a = -0.05 + (Math.PI + 0.1) * u; const q = 0.605 + k * 0.05; return [W + 0.014, 0.5 + Math.sin(a) * q, 3.75 - Math.cos(a) * q]; }, b.lo ? 10 : 26, 1, { two: 0.004 });
      b.use(S.rubber, 0x121416).box(0.012, 1.42, 0.02, W + 0.002, 1.86, 3.38, 0).box(0.012, 0.62, 0.02, W + 0.002, 1.36, 4.98, 0);
      b.use(S.chrome, 0xc9cdd0).box(0.03, 0.04, 0.18, W + 0.014, 1.56, 3.56, 0);
      b.use(S.steel, 0x8f9598).box(0.05, 0.03, 0.34, W + 0.006, 0.72, 4.78, 0);
    }
    b.use(S.plastic, 0x1b1d1f).tube([[1.16, 2.6, 4.72], [1.42, 2.56, 5.0], [1.46, 2.4, 5.05]], 0.024, 6, b.lo ? 2 : 4).box(0.09, 0.62, 0.24, 1.46, 2.1, 5.05, b.lo ? 0 : 0.035);
    // para-lamas do tandem em arco, com para-barro
    for (const z of CAM.eixos.slice(1)) {
      b.use(S.plastic, 0x1a1c1e).surf((u, k) => { const a = 0.25 + (Math.PI - 0.5) * u; return [mix(0.68, 1.23, k), 0.5 + Math.sin(a) * 0.585, z - Math.cos(a) * 0.585]; }, b.lo ? 7 : 14, 1, { two: 0.012 });
    }
    b.use(S.rubber, 0x18191b).box(0.5, 0.5, 0.02, 0.95, 0.5, -4.42, 0);
    tailLamp(b, 0.92, 0.86, -5.28, 0.38, 0.14, K.red);
    if (!b.far) b.light(K.amber, 0.34).box(0.1, 0.13, 0.03, 0.66, 0.86, -5.296, 0);
    b.use(S.iron, 0x2a2c2e).box(0.09, 0.22, 8.1, 0.4, 0.92, -1.15, 0);
    b.use(S.steel, 0x9aa0a2).cyl(0.29, 1.2, 'z', 0.9, 0.74, 2.1, b.lo ? 12 : 22, 0.05);
    if (!b.far) {
      b.use(S.rubber, 0x1c1e20).box(0.03, 0.6, 0.05, 1.2, 0.74, 1.76, 0).box(0.03, 0.6, 0.05, 1.2, 0.74, 2.44, 0);
      // proteção lateral e faixa refletiva
      b.use(S.steel, 0xb4b9bc).box(0.04, 0.09, 2.7, 1.2, 0.86, -0.1, 0).box(0.04, 0.09, 2.7, 1.2, 0.6, -0.1, 0).box(0.05, 0.5, 0.06, 1.17, 0.78, 1.0, 0).box(0.05, 0.5, 0.06, 1.17, 0.78, -1.2, 0);
      for (let i = 0; i < 12; i++) b.light(i % 2 ? 0xf2efe6 : 0xc4281c, 0.22).box(0.012, 0.055, 0.3, leito === 'tanque' ? 0.885 : 1.265, 1.1, 2.4 - i * 0.66, 0);
    }
  });
  cabin(b, { hw: 1.1, floor: 0.82, hip: 1.34, x: 0.56, z: 3.78, dash: [1.62, 4.44], z0: 3.02, z1: 4.94, belt: 1.66, seed: id });
  b.warp = cabine;
  if (leito === 'bau') {
    b.use(S.paintMatte, 0xe6e3da).box(2.46, 2.5, 7.9, 0, 2.32, -1.25, 0.04);
    b.use([0.45, 0.8, 0.12, 0], 0xb6bbbf);
    b.both(() => {
      b.box(0.05, 0.1, 7.96, 1.23, 1.1, -1.25, 0.012).box(0.05, 0.08, 7.96, 1.23, 3.54, -1.25, 0.012);
      const nr = b.far ? 0 : b.lo ? 14 : 24;
      b.use(S.paintMatte, 0xd2cfc5);
      for (let i = 0; i < nr; i++) b.box(0.02, 2.3, 0.05, 1.236, 2.32, 2.5 - (i * 7.5) / (nr - 1), 0);
      // portas de trás: folha, varões de trava com punho, dobradiças
      if (!b.far) {
        b.use(S.rubber, 0x1a1c1e).box(0.02, 2.4, 0.02, 0.01, 2.32, -5.205, 0);
        b.use([0.45, 0.8, 0.12, 0], 0xb6bbbf);
        for (const q of [0.3, 0.85]) b.bar([q, 1.15, -5.235], [q, 3.5, -5.235], 0.02, 6).box(0.3, 0.05, 0.03, q - 0.1, 1.75, -5.25, 0);
        for (const y of [1.4, 2.1, 2.8, 3.4]) b.box(0.12, 0.09, 0.03, 1.15, y, -5.225, 0);
        b.light(K.red, 0.34).box(0.12, 0.07, 0.03, 1.1, 3.6, -5.2, 0);
      }
    });
  } else if (leito === 'tanque') {
    b.use(S.steel, 0xb9bdbd).cyl(1.12, 7.5, 'z', 0, 2.28, -1.3, b.lo ? 16 : 32, 0.16);
    b.use(S.iron, 0x5a5f62);
    for (const z of [1.7, 0.2, -1.3, -2.8, -4.3]) b.cyl(1.135, 0.07, 'z', 0, 2.28, z, b.lo ? 16 : 32, 0.01);
    b.box(0.6, 0.05, 6.6, 0, 3.43, -1.3, 0.01);
    for (const z of [0.6, -1.3, -3.2]) b.cyl(0.24, 0.14, 'y', 0, 3.48, z, 14, 0.02);
    b.both(() => b.use(S.iron, 0x33373a).box(0.5, 0.34, 7.2, 0.62, 1.16, -1.3, 0.03));
  } else if (leito === 'grao') {
    b.use(S.wood, 0x6d5136).box(2.44, 0.12, 7.9, 0, 1.12, -1.25, 0.02);
    b.both(() => {
      b.use(S.paintMatte, col).box(0.05, 1.25, 7.9, 1.21, 1.78, -1.25, 0.01);
      b.use(S.wood, 0x4a3726);
      for (let i = 0; i < 9; i++) b.box(0.07, 1.3, 0.09, 1.25, 1.78, 2.5 - i * 0.93, 0.01);
    });
    b.use(S.paintMatte, col).box(2.44, 1.25, 0.05, 0, 1.78, 2.68, 0.01).box(2.44, 1.25, 0.05, 0, 1.78, -5.2, 0.01);
    // lona esticada por cima da carga
    b.use([0.92, 0, 0.05, 0.08], 0x55604f).surf((u, v) => [(u - 0.5) * 2.5, 2.4 + Math.sin(u * Math.PI) * 0.34 + Math.sin(v * 40) * 0.012, 2.72 - v * 7.96], b.lo ? 6 : 12, b.lo ? 6 : 24, { flip: true, two: 0.02 });
  } else {
    // prancha de guincho com quinas zebradas e guincho atrás da cabine
    b.use(S.iron, 0x4a5054).box(2.44, 0.14, 7.9, 0, 1.12, -1.25, 0.02);
    b.use(S.steel, 0x7c8285).box(2.2, 0.02, 7.7, 0, 1.2, -1.25, 0.004);
    b.both(() => { b.use(S.paint, 0xc89a28).box(0.08, 0.16, 7.9, 1.22, 1.2, -1.25, 0.01); b.bar([0.9, 1.2, 2.7], [0.9, 2.7, 2.7], 0.05, 6); });
    b.bar([-0.9, 2.7, 2.7], [0.9, 2.7, 2.7], 0.05, 6).use(S.iron, 0x33373a).cyl(0.2, 0.9, 'x', 0, 1.42, 2.4, 14, 0.02);
    b.light(0xffa21c, 0.6).box(1.3, 0.13, 0.26, 0, 3.0, 4.0, 0.04);
  }
  b.use(S.iron, 0x2a2c2e).box(2.36, 0.12, 0.1, 0, 0.62, -5.2, 0.02);
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.68, 5.41, 0.004).box(0.42, 0.13, 0.012, 0, 0.72, -5.26, 0.004);
  b.decal('plate', 0.4, 0.13, 0, 0.72, -5.268, Math.PI).decal('plate', 0.4, 0.13, 0, 0.68, 5.418);
  b.mud = null;
}
