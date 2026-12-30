/* ============================================================
 *  GARIMPO — carros do trânsito (desenho próprio, sem marca): hatch, perua, furgão e caminhãozinho
 *  de baú. Lateral inteira com caixa de roda recortada, vidro de verdade, farol, lanterna, retrovisor
 *  e roda (src/3d/model). Origem no chão, no meio do carro; frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { archTrim, keys, side, well, wrapBumper, type SideOpts } from '../model/auto';
import { hull } from '../model/hull';
import { clamp, geom, mix, Mb, part, rpoly, type P2, type P3 } from '../model/mb';
import { lod } from '../model/level';
import { S, solidMat } from '../model/mats';
import { cabin } from '../model/cabin';
import { newPlate } from '../model/decals';
import { K, tailLamp, wheelMesh } from '../model/parts';
import { modelado, MODELOS, type Modelo } from './frota';
import { arcos, monta, type Onibus, type Tipo } from './onibus';
import { caminhaoBR, corCaminhao } from './caminhoes';
import { CAM, caminhao, farol, type Leito } from './pesados';

interface Look {
  /** meia largura, comprimento da frente ao meio, do meio à traseira */
  hw: number;
  zf: number;
  zr: number;
  /** eixos e raio da roda */
  af: number;
  ar: number;
  r: number;
  /** linha de cintura: [z, y][] */
  belt: number[][];
  /** contorno da cabine de vidro [z, y, raio][] do pé do para-brisa à traseira */
  cab: [number, number, number][];
  /** janelas da lateral */
  win: [number, number, number][][];
  /** altura do teto e base do vidro */
  y0: number;
  y1: number;
  cz: number;
  /** onde o capô começa (z do pé do para-brisa) */
  hood: number;
  rack?: boolean;
  tail: 'hatch' | 'flat';
  /** altura da soleira, quanto a cabine fecha para cima e onde senta o motorista (z) */
  sill?: number;
  narrow?: number;
  zs?: number;
}
const LOOKS: Record<'hatch' | 'wagon' | 'van' | 'suv' | 'furgao', Look> = {
  // utilitário alto de três janelas (viatura) e furgão de teto alto (ambulância)
  suv: {
    hw: 0.95, zf: 2.35, zr: -2.4, af: 1.45, ar: -1.45, r: 0.39, sill: 0.36,
    belt: [[-2.4, 1.16], [-1.4, 1.17], [0, 1.14], [1.0, 1.12], [1.75, 1.08], [2.35, 0.97]],
    cab: [[-2.32, 1.1, 0.02], [1.22, 1.09, 0.02], [1.2, 1.15, 0.04], [0.42, 1.7, 0.2], [-1.1, 1.8, 0.3], [-2.08, 1.74, 0.16], [-2.35, 1.16, 0.06]],
    win: [[[-2.08, 1.21, 0.05], [-1.3, 1.195, 0.04], [-1.3, 1.62, 0.04], [-1.94, 1.59, 0.1]], [[-1.21, 1.19, 0.04], [-0.26, 1.175, 0.04], [-0.26, 1.63, 0.04], [-1.21, 1.635, 0.04]], [[-0.17, 1.175, 0.04], [0.96, 1.16, 0.05], [0.31, 1.58, 0.1], [-0.17, 1.625, 0.04]]],
    y0: 1.18, y1: 1.64, cz: -0.5, hood: 1.16, rack: true, tail: 'flat',
  },
  furgao: {
    hw: 1.0, zf: 2.75, zr: -2.9, af: 1.85, ar: -1.75, r: 0.36, sill: 0.3, narrow: 0.05, zs: 0.86,
    belt: [[-2.9, 1.2], [0, 1.2], [1.7, 1.18], [2.25, 1.1], [2.75, 0.92]],
    cab: [[-2.83, 1.13, 0.02], [2.15, 1.13, 0.02], [2.13, 1.18, 0.04], [1.42, 2.02, 0.25], [0.85, 2.44, 0.3], [-2.4, 2.5, 0.2], [-2.79, 2.4, 0.14], [-2.85, 1.18, 0.05]],
    win: [[[0.5, 1.24, 0.05], [1.84, 1.2, 0.06], [1.3, 1.82, 0.12], [0.5, 1.88, 0.05]]],
    y0: 1.24, y1: 1.88, cz: -0.3, hood: 2.08, tail: 'flat',
  },
  hatch: {
    hw: 0.86, zf: 1.98, zr: -1.94, af: 1.24, ar: -1.26, r: 0.31,
    belt: [[-1.94, 0.98], [-1.2, 0.99], [0, 0.955], [0.9, 0.93], [1.5, 0.87], [1.98, 0.74]],
    cab: [[-1.86, 0.92, 0.02], [0.98, 0.9, 0.02], [0.96, 0.95, 0.04], [0.2, 1.43, 0.2], [-0.95, 1.48, 0.3], [-1.6, 1.36, 0.18], [-1.88, 0.98, 0.06]],
    win: [[[-1.2, 1.0, 0.06], [-0.28, 0.985, 0.04], [-0.28, 1.36, 0.04], [-1.02, 1.36, 0.12]], [[-0.2, 0.985, 0.04], [0.74, 0.975, 0.05], [0.13, 1.33, 0.1], [-0.2, 1.355, 0.04]]],
    y0: 0.98, y1: 1.36, cz: -0.4, hood: 0.94, tail: 'hatch',
  },
  wagon: {
    hw: 0.9, zf: 2.28, zr: -2.3, af: 1.42, ar: -1.44, r: 0.335,
    belt: [[-2.3, 1.04], [-1.4, 1.05], [0, 1.02], [1.0, 1.0], [1.7, 0.95], [2.28, 0.82]],
    cab: [[-2.22, 0.98, 0.02], [1.12, 0.97, 0.02], [1.1, 1.03, 0.04], [0.36, 1.55, 0.2], [-1.2, 1.62, 0.3], [-2.0, 1.56, 0.16], [-2.24, 1.04, 0.06]],
    win: [[[-2.02, 1.09, 0.05], [-1.22, 1.075, 0.04], [-1.22, 1.49, 0.04], [-1.88, 1.46, 0.1]], [[-1.13, 1.07, 0.04], [-0.24, 1.055, 0.04], [-0.24, 1.48, 0.04], [-1.13, 1.49, 0.04]], [[-0.15, 1.055, 0.04], [0.88, 1.04, 0.05], [0.26, 1.43, 0.1], [-0.15, 1.475, 0.04]]],
    y0: 1.06, y1: 1.5, cz: -0.5, hood: 1.08, rack: true, tail: 'flat',
  },
  van: {
    hw: 0.95, zf: 2.3, zr: -2.35, af: 1.52, ar: -1.45, r: 0.335,
    belt: [[-2.35, 1.12], [0, 1.12], [1.3, 1.1], [1.85, 1.04], [2.3, 0.86]],
    cab: [[-2.28, 1.05, 0.02], [1.76, 1.05, 0.02], [1.74, 1.1, 0.04], [1.02, 1.86, 0.22], [-1.9, 1.98, 0.2], [-2.24, 1.9, 0.14], [-2.3, 1.1, 0.05]],
    win: [[[0.12, 1.14, 0.05], [1.44, 1.12, 0.06], [0.9, 1.72, 0.12], [0.12, 1.76, 0.05]]],
    y0: 1.16, y1: 1.78, cz: -0.3, hood: 1.7, tail: 'flat',
  },
};

/** a pele da lataria de um modelo: altura da cintura, meia largura em z e na altura y (até a cintura) */
function perfil(L: Look) {
  const hi = (z: number) => keys(L.belt, z)[1];
  const X = (z: number) => keys([[L.zr, L.hw * 0.93], [L.zr + 0.4, L.hw * 0.985], [0, L.hw], [L.zf - 0.5, L.hw * 0.97], [L.zf, L.hw * 0.84]], z)[1];
  const xAt = (z: number, y: number): number => {
    const h = hi(z);
    let x = X(z) - 0.07 * clamp((0.52 - y) / 0.3, 0, 1) ** 2;
    const c = h - 0.2;
    x -= y > c ? 0.014 + (y - c) * 0.05 : 0.014 * clamp((y - (c - 0.04)) / 0.04, 0, 1);
    const t = clamp((y - (h - ARO)) / ARO, 0, 1);
    return x - ARO * (1 - Math.sqrt(1 - t * t * 0.998));
  };
  return { hi, X, xAt };
}
const ARO = 0.085;
/** lateral inteira de um modelo, da soleira ao teto: onde vai a faixa da viatura e da ambulância */
export function lateral(kind: 'suv' | 'furgao'): { zf: number; zr: number; af: number; ar: number; r: number; x: (z: number, y: number) => number } {
  const L = LOOKS[kind];
  const { hi, xAt } = perfil(L);
  const yb = L.belt[2][1];
  return { zf: L.zf, zr: L.zr, af: L.af, ar: L.ar, r: L.r, x: (z, y) => (y < hi(z) - 0.03 ? xAt(z, y) : (L.hw - 0.035) * (1 - (L.narrow ?? 0.2) * Math.max(0, y - yb))) };
}
/** motor à vista no cofre: bloco, tampa com velas, coletores, correia, radiador com ventoinha, bateria, reservatórios e mangueiras */
function motor(b: Mb, y: number, z: number, l: number): void {
  const k = Math.min(1, l / 1.15);
  b.at(0, y, z, () => {
    b.use([0.55, 0.6, 0.12, 0.25], 0x8a8f92).box(0.4, 0.22, 0.56 * k, 0.04, -0.02, -0.06, 0.03);
    b.use([0.38, 0.8, 0.08, 0.1], 0xb4b9bc).box(0.3, 0.07, 0.54 * k, 0.04, 0.11, -0.06, 0.02);
    b.use([0.45, 0.1, 0.1, 0.1], 0xa3322a).box(0.16, 0.045, 0.5 * k, 0.04, 0.16, -0.06, 0.018);
    // coletor de admissão com quatro bocas e filtro de ar redondo
    b.use([0.42, 0.8, 0.06, 0.15], 0xa9aeb1);
    for (let i = 0; i < 4; i++) b.tube([[0.2, 0.09, (-0.26 + i * 0.13) * k], [0.32, 0.12, (-0.26 + i * 0.13) * k], [0.4, 0.04, (-0.24 + i * 0.12) * k]], 0.026, 8, 5);
    b.use(S.plastic, 0x25282b).cyl(0.15, 0.075, 'y', -0.36, 0.13, -0.16 * k, 22, 0.015);
    b.use(S.steel, 0xc3c7c9).cyl(0.03, 0.03, 'y', -0.36, 0.18, -0.16 * k, 8, 0.006);
    b.use(S.rubber, 0x141516).tube([[-0.24, 0.12, -0.12 * k], [-0.14, 0.17, -0.02], [-0.02, 0.15, 0.04]], 0.04, 10, 6);
    // escape enferrujado
    b.use([0.8, 0.4, 0.3, 0.2], 0x7a4f38).box(0.07, 0.09, 0.46 * k, -0.19, 0.0, -0.06, 0.02);
    // velas e cabos
    b.fine(() => {
      for (let i = 0; i < 4; i++) {
        const q = (-0.24 + i * 0.13) * k;
        b.use(S.rubber, 0x1a1b1d).cyl(0.016, 0.06, 'y', -0.06, 0.16, q, 8, 0.003).tube([[-0.06, 0.19, q], [-0.1, 0.24, q * 0.7], [-0.14, 0.17, -0.3 * k]], 0.009, 5, 5);
      }
      b.use(S.chrome, 0xc9ced1).cyl(0.035, 0.018, 'y', 0.04, 0.19, 0.12 * k, 12, 0.005);
    });
    // correia, polias, alternador
    const f = 0.25 * k;
    b.use(S.steel, 0x9da2a5).cyl(0.075, 0.03, 'z', 0.04, -0.03, f, 16, 0.006).cyl(0.05, 0.03, 'z', 0.21, 0.07, f, 14, 0.006).cyl(0.045, 0.03, 'z', -0.11, 0.08, f, 14, 0.006);
    b.use([0.4, 0.8, 0.05, 0.1], 0xb0b5b7).cyl(0.075, 0.13, 'z', 0.23, 0.07, f - 0.09, 14, 0.015);
    b.use(S.rubber, 0x101112).tube([[0.04, -0.11, f + 0.012], [0.25, 0.04, f + 0.012], [0.21, 0.125, f + 0.012], [-0.12, 0.13, f + 0.012], [-0.155, 0.07, f + 0.012], [0.02, -0.11, f + 0.012]], 0.012, 5, 5);
    // radiador, tampa, ventoinha e mangueira grossa
    const r = 0.42 * k;
    b.use([0.6, 0.5, 0.1, 0.3], 0x3a3e41).box(0.82, 0.26, 0.06, 0, -0.03, r, 0.01).use([0.42, 0.7, 0.1, 0.1], 0x8f9497).box(0.84, 0.045, 0.075, 0, 0.1, r, 0.012).use(S.steel, 0xc0c4c6).cyl(0.034, 0.03, 'y', 0.24, 0.135, r, 12, 0.006);
    b.use(S.plastic, 0xe2e0d6);
    for (let i = 0; i < 5; i++) b.at(0.04, 0.0, r - 0.08, () => b.box(0.05, 0.13, 0.012, 0, 0.07, 0, 0.004, 0, 0.4), 0, 0, i * 1.2566);
    b.use(S.rubber, 0x131415).tube([[-0.02, 0.1, 0.2 * k], [-0.16, 0.18, 0.28 * k], [-0.24, 0.1, r]], 0.032, 9, 6);
    // bateria com cabos, reservatório de água e de freio
    b.use(S.plastic, 0x1d2023).box(0.26, 0.19, 0.17, 0.57, 0.03, 0.2 * k, 0.012).use(S.plastic, 0xc9c6b8).box(0.262, 0.03, 0.172, 0.57, 0.115, 0.2 * k, 0.008);
    b.use([0.4, 0.8, 0, 0], 0xb9b4a4).cyl(0.014, 0.03, 'y', 0.49, 0.145, 0.16 * k, 8, 0.003).cyl(0.014, 0.03, 'y', 0.65, 0.145, 0.16 * k, 8, 0.003);
    b.use(S.plastic, 0xa8241c).tube([[0.65, 0.16, 0.16 * k], [0.56, 0.22, 0.02], [0.34, 0.13, -0.06]], 0.012, 6, 6).use(S.rubber, 0x131415).tube([[0.49, 0.16, 0.16 * k], [0.46, 0.2, 0.3 * k], [0.62, 0.02, 0.36 * k]], 0.012, 6, 6);
    b.use([0.4, 0, 0, 0.05], 0xdfe3da).box(0.2, 0.15, 0.17, -0.58, 0.04, 0.22 * k, 0.035).use(S.plastic, 0x2d62a0).cyl(0.034, 0.035, 'y', -0.58, 0.13, 0.22 * k, 12, 0.006);
    b.use([0.4, 0, 0, 0.05], 0xd9cfae).box(0.12, 0.09, 0.09, 0.56, 0.08, -0.32 * k, 0.02).use(S.plastic, 0x1d1f21).cyl(0.03, 0.03, 'y', 0.56, 0.14, -0.32 * k, 12, 0.006).cyl(0.11, 0.09, 'z', 0.52, 0.03, -0.42 * k, 16, 0.02);
  });
}
/** `aberto` = capô levantado e porta-malas aberto (carro enguiçado) */
function body(b: Mb, L: Look, col: number, id: number, aberto = false): void {
  const { hi, X, xAt } = perfil(L);
  const SILL = L.sill ?? 0.24;
  const AF: [number, number, number] = [L.af, L.r, L.r + 0.075];
  const AR: [number, number, number] = [L.ar, L.r, L.r + 0.075];
  const B: SideOpts = { z0: L.zr, z1: L.zf, lo: (z) => (z > L.af + L.r + 0.09 || z < L.ar - L.r - 0.09 ? 0.33 : SILL), hi, x: xAt, arches: [AF, AR], nz: 26, ny: 10 };
  const bow = (x: number) => 0.2 * (1 - Math.pow(Math.min(1, Math.abs(x) / X(L.zf)), 2.6));
  b.mud = { y0: 0.2, y1: 0.75, k: 0.5 };
  b.use(S.paint, col);
  b.both(() => side(b, B));
  // capô até o arco da frente; aberto, gira na dobradiça do pé do para-brisa e mostra o motor
  const nu = b.lo ? 5 : 14;
  const nv = b.lo ? 6 : 18;
  const capo = (forro: boolean) =>
  b.surf(
    (u, v) => {
      const s = v * 2 - 1;
      // aberto, para antes da grade: a testa com os faróis fica no carro e a folha é do tamanho do vão
      const za = aberto ? L.zf - 0.13 : L.zf;
      const zz = mix(L.hood - 0.1, za, u);
      const x = s * (xAt(zz, hi(zz)) - (aberto ? 0.03 : 0.001));
      const z = mix(L.hood - 0.1, za + bow(s * X(L.zf)), u);
      const y0 = aberto ? mix(hi(L.hood - 0.1), hi(za), u) + (hi(zz) - mix(hi(L.hood - 0.1), hi(za), u)) * 0.3 : hi(zz);
      return [x, y0 + 0.05 * (1 - s * s) * (1 - u * 0.6) - (aberto ? 0.02 : 0.05) * Math.pow(u, 12) - (forro ? 0.03 : 0), z];
    },
    nu, nv, { crease: 34, flip: forro },
  );
  if (!aberto) capo(false);
  else {
    const AB = 0.86;
    const [yc, zc] = [hi(L.hood) - 0.02, L.hood + 0.02];
    // ponto do forro do capô já aberto: é nele que a vareta encosta
    const forro = (z: number): [number, number] => { const k = (z - L.hood + 0.1) / (L.zf - 0.03 - L.hood); const r = mix(hi(L.hood - 0.1), hi(L.zf - 0.13), k); const [y, q] = [r + (hi(z) - r) * 0.3 - 0.02 - yc, z - zc]; return [yc + y * Math.cos(AB) + q * Math.sin(AB), zc + q * Math.cos(AB) - y * Math.sin(AB)]; };
    b.at(0, yc, zc, () => b.at(0, -yc, -zc, () => { capo(false); b.use(S.paintMatte, 0x7d8184); capo(true); }), -AB);
    // beirada do vão: onde o capô assenta
    b.use(S.paint, col).surf((u, v) => { const x = (v * 2 - 1) * (xAt(L.zf, hi(L.zf)) - 0.001); return [x, hi(L.zf) - 0.05 * Math.pow(u, 3), L.zf - 0.13 + bow(x) + u * 0.13]; }, 4, nv, { crease: 40 });
    const zm = (L.hood + L.zf) / 2;
    const l = L.zf - L.hood;
    const yt = hi(L.zf) - 0.12;
    b.use([0.8, 0.1, 0, 0.3], 0x1a1b1d).box(L.hw * 1.72, 0.3, l + 0.05, 0, yt - 0.28, zm, 0.02);
    motor(b, yt, zm - 0.02, l);
    const [vy, vz] = forro(mix(L.hood, L.zf, 0.62));
    b.use(S.steel, 0x9aa0a5).bar([-L.hw * 0.72, yt + 0.02, L.zf - 0.2], [-L.hw * 0.7, vy, vz], 0.008, 6);
  }
  // frente e traseira em arco
  const cap = (z0: number, sg: 1 | -1, yT: number, yB: number, bulge: number) =>
    b.surf(
      (u, v) => {
        const y = mix(yT, yB, u);
        const s = v * 2 - 1;
        const x = s * (xAt(z0, Math.min(y, hi(z0))) + 0.001);
        return [x, y, z0 + sg * ((sg > 0 ? bow(x) : 0.09 * (1 - Math.abs(s) ** 3)) + bulge * Math.sin(u * Math.PI))];
      },
      b.lo ? 3 : 8, nv, { crease: 38, flip: sg < 0 },
    );
  cap(L.zf, 1, hi(L.zf) - 0.05, 0.4, 0.015);
  if (!aberto) cap(L.zr, -1, hi(L.zr), 0.4, 0.02);
  else {
    // porta-malas: soleira, fundo escuro com bagagem e a tampa erguida na dobradiça do teto
    cap(L.zr, -1, 0.68, 0.4, 0.02);
    const [w, d, h0] = [L.hw * 1.66, 0.78, hi(L.zr)];
    b.use([0.9, 0, 0, 0], 0x1d1c1b).box(w, 0.03, d, 0, 0.67, L.zr + d / 2, 0).box(w, h0 - 0.55, 0.03, 0, (h0 + 0.66) / 2, L.zr + d, 0);
    b.both(() => b.box(0.03, h0 - 0.62, d, w / 2, (h0 + 0.64) / 2, L.zr + d / 2, 0));
    b.use([0.8, 0, 0.1, 0], 0x5b2f2a).box(0.5, 0.32, 0.3, 0.3, 0.86, L.zr + 0.3, 0.06).use([0.8, 0, 0, 0], 0x31455c).box(0.42, 0.26, 0.34, -0.36, 0.83, L.zr + 0.34, 0.07);
    const t = L.cab[L.cab.length - 2];
    const comp = Math.hypot(t[0] - L.zr, t[1] - 0.68);
    b.at(0, t[1] + 0.01, t[0] - 0.02, () => {
      const g = L.y1 - L.y0;
      b.use(S.paint, col).box(L.hw * 1.6, 0.05, comp - g - 0.06, 0, 0, -(comp + g) / 2 - 0.03, 0.02).box(L.hw * 1.6, 0.05, 0.07, 0, 0, -0.03, 0.02);
      b.both(() => b.box(0.07, 0.05, g + 0.08, L.hw * 0.765, 0, -g / 2 - 0.05, 0.02));
      b.use([0.1, 0.1, 0, 0], 0x1a2227).box(L.hw * 1.46, 0.02, g + 0.04, 0, 0.005, -g / 2 - 0.05, 0);
      b.use(S.plastic, 0x2b2c2e).box(L.hw * 1.45, 0.02, comp - g - 0.14, 0, -0.03, -(comp + g) / 2 - 0.03, 0.01);
    }, 0.22);
    b.use(S.steel, 0x8f959a);
    b.both(() => b.bar([L.hw * 0.74, h0 - 0.02, L.zr + 0.12], [L.hw * 0.74, t[1] + 0.06, t[0] - 0.42], 0.011, 6));
  }
  // entre a cintura e o vidro: de perto só a beirada (o habitáculo fica aberto), depois tampa inteira
  const rim = (z0: number, z1: number, s0: number, s1: number, nz: number, nw: number) =>
    b.surf((u, v) => {
      const z = mix(z0, z1, u);
      const s = mix(s0, s1, v);
      return [s * (xAt(z, hi(z)) - 0.001), hi(z) + 0.004, u === 0 && z0 === L.zr ? z - 0.09 * (1 - Math.abs(s) ** 3) : z];
    }, nz, nw, { crease: 40 });
  if (b.lo) rim(L.zr, L.hood, -1, 1, 3, nv);
  else {
    const zb = L.cab[L.cab.length - 1][0] + 0.09;
    const k = 1 - 0.13 / L.hw;
    rim(L.zr, zb, -1, 1, 1, nv);
    rim(zb, L.hood, k, 1, 8, 1);
    rim(zb, L.hood, -1, -k, 8, 1);
  }
  // para-choques: plástico escuro que abraça
  b.use(S.plastic, 0x222427);
  const bp: P2[] = [[0.24, 0.0], [0.27, 0.035], [0.36, 0.06], [0.45, 0.055], [0.49, 0.0]];
  const nx = b.lo ? 4 : 9;
  const leg = (z0: number, z1: number): P2[] => [0.25, 0.6, 1].map((t) => [X(mix(z0, z1, t)), mix(z0, z1, t)] as P2);
  const cx = (z: number, i: number) => (i / nx) * X(z);
  wrapBumper(b, [...Array.from({ length: nx + 1 }, (_, i) => [cx(L.zf, i), L.zf + bow(cx(L.zf, i))] as P2), ...leg(L.zf, L.af + AF[2] + 0.07)], bp);
  wrapBumper(b, [...Array.from({ length: nx + 1 }, (_, i) => [cx(L.zr, i), L.zr - 0.09 * (1 - (i / nx) ** 3)] as P2), ...leg(L.zr, L.ar - AR[2] - 0.07)], bp, { back: true });
  // grade, faróis, placa
  const yG = hi(L.zf) - 0.17;
  b.use(S.plastic, 0x121315);
  b.surf((u, v) => {
    const x = (v * 2 - 1) * X(L.zf) * 0.5;
    return [x, mix(yG + 0.055, yG - 0.06, u), L.zf + bow(x) + 0.018];
  }, 1, b.lo ? 3 : 10);
  b.fine(() => {
    b.use(S.chrome, K.chrome);
    for (const y of [yG + 0.03, yG - 0.005, yG - 0.04]) b.tube(Array.from({ length: 7 }, (_, i) => { const x = (i / 6 * 2 - 1) * X(L.zf) * 0.48; return [x, y, L.zf + bow(x) + 0.022] as P3; }), 0.006, 5, 2);
  });
  b.both(() => {
    const x = X(L.zf) * 0.74;
    farol(b, x, yG + 0.005, L.zf + bow(x) + 0.014, 0.34, 0.15, 0.34);
    tailLamp(b, L.hw * 0.84, hi(L.zr) - 0.17, L.zr - 0.025, 0.13, L.tail === 'flat' ? 0.3 : 0.2, K.red);
  });
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.36, L.zf + 0.268, 0.004).box(0.42, 0.13, 0.012, 0, 0.6, L.zr - 0.115, 0.004);
  b.decal('plate', 0.4, 0.13, 0, 0.36, L.zf + 0.2755).decal('plate', 0.4, 0.13, 0, 0.6, L.zr - 0.1225, Math.PI);
  // caixas de roda, soleira
  b.both(() => {
    for (const a of [AF, AR]) {
      well(b, X(a[0]) - 0.012, L.hw - 0.36, a, SILL);
      b.mud = null;
      if (!b.far) archTrim(b, X(a[0]) - 0.014, [a[0], a[1], a[2] - 0.004], SILL - 0.02, 0.035, 0.03, S.plastic, 0x1c1d20);
      b.mud = { y0: 0.2, y1: 0.75, k: 0.5 };
    }
    b.use(S.plastic, 0x1f2123).box(0.05, 0.09, L.af - L.ar - 0.86, L.hw - 0.075, 0.27, (L.af + L.ar) / 2, 0.02);
  });
  b.use(S.plastic, 0x101113).box(L.hw * 1.7, 0.08, L.zf - L.zr - 0.5, 0, 0.27, (L.zf + L.zr) / 2, 0.02);
  // cabine de vidro
  const narrow = L.narrow ?? 0.2;
  const yb = L.belt[2][1];
  b.warp = (v) => {
    if (v.y > yb) v.x *= 1 - narrow * (v.y - yb);
    const k = Math.min(1, Math.abs(v.x) / L.hw);
    if (v.z > 0) v.z -= 0.1 * k ** 2.6 * clamp((v.y - yb + 0.2) / 0.2, 0, 1);
    if (v.y > L.y1) v.y -= 0.045 * k * k;
  };
  const win = L.win.map((w) => rpoly(w, 0.05, 4));
  hull(b, {
    sil: rpoly(L.cab, 0.08, b.lo ? 3 : 6), hw: L.hw - 0.035, r: 0.07, t: 0.04, color: col, inner: 0x3a3a3c, cz: L.cz, left: win, right: win, glass: b.lo ? 0x141b20 : 0x6f8a92, glassA: b.lo ? 0.92 : 0.34,
    open: [
      { by: 'y', a: L.y0, b: L.y1, side: 'f', hx: L.hw - 0.16 },
      { by: 'y', a: L.y0 + 0.02, b: L.y1 - 0.02, side: 'b', hx: L.hw - 0.2, bare: aberto },
      { by: 'z', a: L.zr + 0.2, b: L.hood - 0.15, side: 'd', hx: L.hw - 0.12, bare: true },
    ],
  });
  b.warp = null;
  b.mud = null;
  // dentro, só de perto: do médio em diante o vidro é escuro
  const van = !L.rack && L.tail === 'flat';
  const hip = van ? 0.86 : L.rack ? 0.68 : 0.56;
  const zs = L.zs ?? (van ? 0.42 : L.rack ? 0.06 : 0.0);
  cabin(b, { hw: L.hw - 0.1, floor: 0.32, hip, x: 0.36, z: zs, dash: [yb + (van ? 0.02 : -0.01), zs + 0.68], z0: van ? -0.12 : L.zr + 0.12, z1: L.hood - 0.06, belt: yb, bench: van ? undefined : zs - 0.95, seed: id });
  if (van && !b.lo) b.use(S.plastic, 0x4a4b4d).box(L.hw * 1.44, 0.72, 0.03, 0, yb + 0.33, -0.12, 0).use(S.rubber, 0x26272a).box(L.hw * 1.85, 0.03, 2.1, 0, yb - 0.2, -1.2, 0);
  // porta, maçaneta, espelho, limpador, antena
  b.both(() => {
    b.fine(() => {
      b.use(S.rubber, 0x101112);
      const line = (p: P2[]) => b.tube(p.map(([z, y]) => [xAt(z, y) + 0.0005, y, z] as P3), 0.005, 5, 3, false);
      const zd = L.win.length > 1 ? L.win[L.win.length - 1][0][0] - 0.04 : 0.02;
      line([[zd, hi(zd)], [zd, 0.62], [zd + 0.03, 0.36], [zd + 0.12, 0.31]]);
      line([[zd + 0.12, 0.31], [L.af - 0.52, 0.31], [L.af - 0.46, 0.45], [L.af - 0.4, 0.75], [L.af - 0.42, hi(L.af - 0.42)]]);
      b.use(S.chrome, K.chrome).box(0.022, 0.026, 0.13, xAt(zd + 0.14, 0.82) + 0.014, hi(zd) - 0.13, zd + 0.14, 0.009);
    });
    const zm = L.hood - 0.26;
    b.use(S.plastic, 0x1b1d1f).tube([[L.hw - 0.08, yb + 0.06, zm], [L.hw + 0.06, yb + 0.09, zm + 0.02]], 0.018, 6, 2).box(0.17, 0.12, 0.09, L.hw + 0.11, yb + 0.12, zm + 0.03, 0.04);
  });
  if (L.rack) {
    b.use([0.35, 0.7, 0.05, 0.1], 0x33363a);
    b.both(() => {
      const top = L.cab[4][1];
      b.tube([[0.62, top - 0.05, 0.2], [0.62, top + 0.05, 0.05], [0.62, top + 0.06, -0.8], [0.62, top + 0.05, -1.6], [0.62, top - 0.06, -1.75]], 0.018, 7, 4);
    });
    for (const z of [-0.2, -1.3]) b.bar([-0.62, L.cab[4][1] + 0.05, z], [0.62, L.cab[4][1] + 0.05, z], 0.014, 6);
  }
}

/** caminhãozinho 3/4 de baú */
function boxTruck(b: Mb, col: number, id: number): void {
  const w = 1.02;
  b.mud = { y0: 0.4, y1: 1.1, k: 0.5 };
  b.use(S.paint, col);
  hull(b, {
    sil: arcos(rpoly([[1.1, 0.62, 0.05], [2.72, 0.62, 0.08], [2.8, 1.18, 0.1], [2.52, 2.12, 0.2], [1.2, 2.2, 0.14], [1.08, 1.4, 0.06]], 0.1, b.lo ? 3 : 6), 0.62, 0.42, 0.52, [1.92], b.far ? 5 : b.lo ? 8 : 16),
    hw: w, r: 0.1, t: 0.05, color: col, inner: 0x3a3a3c, cz: 1.9, glass: b.lo ? 0x141b20 : 0x6f8a92, glassA: b.lo ? 0.92 : 0.34,
    left: [rpoly([[1.5, 1.36, 0.06], [2.52, 1.3, 0.06], [2.36, 1.98, 0.1], [1.5, 2.0, 0.06]], 0.06, 4)],
    right: [rpoly([[1.5, 1.36, 0.06], [2.52, 1.3, 0.06], [2.36, 1.98, 0.1], [1.5, 2.0, 0.06]], 0.06, 4)],
    open: [{ by: 'y', a: 1.34, b: 2.0, side: 'f', hx: 0.86 }, { by: 'z', a: 1.3, b: 2.6, side: 'd', hx: 0.86, bare: true }],
  });
  b.use(S.plastic, 0x202225).box(1.96, 0.32, 0.24, 0, 0.62, 2.78, 0.08).box(1.2, 0.24, 0.04, 0, 0.98, 2.79, 0.02, -0.06);
  b.both(() => {
    farol(b, 0.78, 0.94, 2.82, 0.4, 0.2, 0.12);
    b.use(S.plastic, 0x1b1d1f).tube([[0.98, 1.95, 2.45], [1.2, 1.95, 2.55]], 0.018, 6, 2).box(0.06, 0.36, 0.2, 1.22, 1.72, 2.55, 0.03);
    // para-lama da frente e de trás
    b.use(S.plastic, 0x1f2123);
    if (!b.far) b.use(S.plastic, 0x1c1d20).surf((u, k) => { const a = 0.2 + (Math.PI - 0.4) * u; return [mix(0.7, w + 0.02, k), 0.42 + Math.sin(a) * 0.5, 1.92 - Math.cos(a) * 0.5]; }, b.lo ? 7 : 14, 1, { two: 0.03 }).surf((u, k) => { const a = 0.2 + (Math.PI - 0.4) * u; return [mix(0.55, 1.03, k), 0.42 + Math.sin(a) * 0.49, -1.78 - Math.cos(a) * 0.49]; }, b.lo ? 7 : 14, 1, { two: 0.012 });
    b.use(S.rubber, 0x18191b).box(0.38, 0.42, 0.02, 0.78, 0.52, -2.42, 0.004);
    tailLamp(b, 0.82, 0.84, -2.86, 0.22, 0.1, K.red);
  });
  b.use(S.iron, 0x2a2c2e);
  b.both(() => b.box(0.09, 0.17, 5.2, 0.36, 0.66, -0.2, 0.01));
  // baú: chapa com nervura, cantoneira e portas
  b.use(S.paintMatte, 0xf1efe8).box(2.1, 2.05, 3.76, 0, 1.9, -0.98, 0.03);
  b.use([0.45, 0.8, 0.12, 0], 0xb6bbbf);
  b.both(() => {
    b.box(0.05, 0.09, 3.82, 1.05, 0.9, -0.98, 0.012).box(0.05, 0.07, 3.82, 1.05, 2.9, -0.98, 0.012);
    for (const z of [0.89, -2.85]) b.box(0.05, 2.08, 0.05, 1.045, 1.9, z, 0.012);
    b.fine(() => { for (let i = 0; i < 12; i++) b.box(0.014, 1.9, 0.03, 1.053, 1.9, 0.6 - i * 0.29, 0.004); });
    b.bar([0.32, 0.95, -2.88], [0.32, 2.8, -2.88], 0.016, 6);
  });
  b.use(S.rubber, 0x101112).box(0.014, 1.96, 0.012, 0, 1.9, -2.862, 0.002);
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.62, -2.86, 0.004).box(0.42, 0.13, 0.012, 0, 0.62, 2.9, 0.004);
  b.decal('plate', 0.4, 0.13, 0, 0.62, -2.868, Math.PI).decal('plate', 0.4, 0.13, 0, 0.62, 2.9075);
  b.decals2('logoWide', 2.6, 0.43, 1.0645, 2.1, -0.98);
  b.mud = null;
  cabin(b, { hw: 0.94, floor: 0.7, hip: 1.12, x: 0.44, z: 1.88, dash: [1.38, 2.42], z0: 1.16, z1: 2.62, belt: 1.34, seed: id });
}

export interface Car {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  r: number;
  /** caminhãozinho de baú */
  box?: boolean;
  /** comprimento, onde ficam as luzes (meia-distância, altura e z da frente e de trás) e se é caminhão ou ônibus */
  len: number;
  luz: { x: number; yf: number; zf: number; yr: number; zr: number };
  pesado?: boolean;
  /** só nos ônibus: porta, pisca-alerta, tampa do motor, degraus e corredor */
  onibus?: Onibus;
  /** caminhão de baú grande: pode levar a pintura de uma empresa (parceiros.ts) */
  bau?: boolean;
  /** o Uno da internet: escada no teto (cai na pancada) e adesivo da porta */
  escada?: THREE.Group;
  firma?: THREE.Object3D;
  /** cavalo com carreta (caminhoes.ts) */
  br?: boolean;
  engate?: import('./caminhoes').Engate;
  /** troca a cor da lataria (só os carros do trânsito) */
  paint?: (hex: number) => void;
}
const KINDS = ['hatch', 'wagon', 'van', 'truck'] as const;
/** o que roda na estrada, nesta ordem: carro, pesado, carro… (o nível baixo usa os primeiros) */
const FROTA: ((typeof KINDS)[number] | Tipo | Leito | 'rigido' | 'carreta')[] = ['hatch', 'carreta', 'wagon', 'onibus', 'hatch', 'rigido', 'van', 'escolar', 'carreta', 'truck', 'rigido', 'hatch', 'rigido', 'bau', 'van'];
/** no lugar de quais entram os carros modelados (frota.ts): vaga da FROTA → modelo */
const MODELADO: Record<number, Modelo> = { 0: 'uninho', 2: 'seda', 4: 'besouro', 6: 'chev', 9: 'bau', 11: 'h147' };
/** veículo nº i do trânsito da estrada */
export function frota(i: number, viagem = 0): Car {
  const q = FROTA[i % FROTA.length];
  if (q === 'rigido' || q === 'carreta') {
    // cada viagem tem os seus caminhões
    const car = caminhaoBR(viagem * 17 + i, KEY, lod() ? 1 : 2, q === 'carreta');
    repaintable(car);
    car.paint!(corCaminhao((viagem * 0.377 + i * 0.618034) % 1));
    return car;
  }
  const m = MODELADO[i % FROTA.length];
  const car = (m && modelado(m, KEY, i)) || (q === 'hatch' || q === 'wagon' || q === 'van' || q === 'truck' ? buildRoadCar(q, KEY, i) : pesado(q, KEY, i));
  repaintable(car);
  car.paint!(fleetColor((i * 0.618034 + 0.13) % 1, car.box));
  return car;
}
/** carro da fila ao longe: a mesma lataria numa peça só, com vidro escuro e roda lisa (um desenho por carro) */
export function carroFila(i: number): Car {
  const kind = (['hatch', 'wagon', 'van'] as const)[i % 3];
  const L = LOOKS[kind];
  const g = geom((b) => {
    body(b, L, fleetColor((i * 0.618034 + 0.3) % 1), i);
    const a = L.cab[0][0] + 0.2;
    const z = L.hood - 0.25;
    b.use(S.plastic, 0x12181d).box(L.hw * 2 - 0.34, L.y1 - L.y0 + 0.2, z - a, 0, (L.y0 + L.y1) / 2, (a + z) / 2, 0.16);
    b.both(() => { for (const q of [L.af, L.ar]) b.use(S.rubber, 0x17191b).cyl(L.r, 0.2, 'x', L.hw - 0.115, L.r, q, 14, 0.02).use(S.steel, 0x8d9396).cyl(L.r * 0.6, 0.21, 'x', L.hw - 0.115, L.r, q, 10, 0.01); });
  }, 1);
  const root = new THREE.Group();
  root.add(new THREE.Mesh(g, solidMat()));
  return { root, wheels: [], r: L.r, len: L.zf - L.zr + 0.1, luz: { x: L.hw - 0.27, yf: 0.72, zf: L.zf + 0.06, yr: 0.86, zr: L.zr - 0.05 } };
}
/** ônibus ou caminhão grande */
export function pesado(q: Tipo | Leito, col: number, id = 90): Car {
  newPlate(id * 7 + 3);
  if (q === 'onibus' || q === 'urbano' || q === 'escolar') {
    const o = monta(q, id);
    return { root: o.root, wheels: o.wheels, r: o.r, box: true, bau: false, pesado: true, len: o.len, luz: o.luz, onibus: o };
  }
  const root = new THREE.Group();
  // malha boa até uns 60 m; a simples só depois disso
  root.add(part((b) => caminhao(b, col, q, id), lod() ? 56 : 46, 0.1));
  const wheels: THREE.Object3D[] = [];
  for (const s of [1, -1])
    CAM.eixos.forEach((z, k) => {
      const w = k ? 0.5 : 0.28;
      const m = wheelMesh(CAM.r, w, 0xb9bec2, k ? 'roadDual' : 'road', lod() ? 56 : 46);
      m.position.set(s * (1.2 - w / 2), CAM.r, z);
      if (s < 0) m.rotation.y = Math.PI;
      const g = new THREE.Group();
      root.add(g);
      g.add(m);
      wheels.push(m);
    });
  return { root, wheels, r: CAM.r, box: true, bau: q === 'bau', pesado: true, len: CAM.len, luz: { x: 0.92, yf: 0.82, zf: 5.42, yr: 0.86, zr: -5.34 } };
}
/** cores de frota de verdade: quase tudo branco, prata, cinza e preto; as outras são poucas e apagadas (cor viva entrega defeito) */
const FLEET: [number, number][] = [
  [0xd3d1ca, 22], [0x9da0a1, 20], [0x74777a, 13], [0x4a4d50, 11], [0x232528, 13], [0xb4aa97, 5], [0x5f2623, 5], [0x2b394c, 5], [0x3c4a42, 2], [0x51483f, 2], [0x55616b, 2],
];
const BOXES: [number, number][] = [[0xd3d1ca, 70], [0x9da0a1, 14], [0x3f4c5e, 8], [0x6a3a34, 8]];
/** cor da frota para um sorteio r (0..1), com o tom um pouco diferente em cada carro */
export function fleetColor(r: number, boxTruck = false): number {
  const L = boxTruck ? BOXES : FLEET;
  let k = (r % 1) * L.reduce((a, c) => a + c[1], 0);
  let i = 0;
  while (i < L.length - 1 && k >= L[i][1]) k -= L[i++][1];
  const t = 0.92 + 0.14 * (k / L[i][1]);
  const ch = (n: number) => Math.min(255, Math.round(((L[i][0] >> n) & 255) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/** carro nº i do trânsito. Repinta com `car.paint(fleetColor(sorteio, car.box))` */
export function buildTraffic(i: number): Car {
  const kind = KINDS[[0, 3, 1, 2, 0, 1][i % 6]];
  const car = modelado(MODELOS[i % MODELOS.length], KEY, i) ?? buildRoadCar(kind, KEY, i);
  repaintable(car);
  car.paint!(fleetColor((i * 0.618034 + 0.13) % 1, car.box));
  return car;
}
/** cor-chave que nenhuma outra peça usa: marca quais pontos são lataria */
const KEY = 0x5b6d7f;
function repaintable(car: Car): void {
  const c = new THREE.Color();
  const q = (v: number) => Math.round(v * 65535);
  c.setHex(KEY);
  const [r, g, b] = [q(c.r), q(c.g), q(c.b)];
  const skins: { at: THREE.BufferAttribute; ix: Uint32Array }[] = [];
  car.root.traverse((o) => {
    const at = (o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).geometry.attributes.color as THREE.BufferAttribute | undefined) : undefined;
    if (!(at?.array instanceof Uint16Array)) return;
    const a = at.array;
    const ix: number[] = [];
    for (let i = 0; i < a.length; i += 4) if (a[i] === r && a[i + 1] === g && a[i + 2] === b) ix.push(i);
    if (ix.length) skins.push({ at, ix: Uint32Array.from(ix) });
  });
  car.paint = (hex) => {
    c.setHex(hex);
    for (const { at, ix } of skins) {
      const a = at.array as Uint16Array;
      for (const i of ix) {
        a[i] = q(c.r);
        a[i + 1] = q(c.g);
        a[i + 2] = q(c.b);
      }
      at.needsUpdate = true;
    }
  };
}
/** carro do trânsito por tipo e cor (o furgão de escolta parte daqui); `id` escolhe a placa e quem dirige */
export function buildRoadCar(kind: (typeof KINDS)[number] | 'suv' | 'furgao', col: number, id = 90, aberto = false, vazio = aberto): Car {
  newPlate(id * 7 + 3);
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const put = (x: number, z: number, r: number, w: number, dual = false) => {
    const m = wheelMesh(r, w, kind === 'suv' ? 0x4a4e52 : 0xb9bec2, dual ? 'roadDual' : kind === 'truck' ? 'road' : 'alloy', 20);
    m.position.set(x, r, z);
    if (x < 0) m.rotation.y = Math.PI;
    const g = new THREE.Group();
    g.position.set(0, 0, 0);
    root.add(g);
    g.add(m);
    wheels.push(m);
  };
  if (kind === 'truck') {
    root.add(part((b) => boxTruck(b, col, id), 30, 0.12));
    for (const s of [1, -1]) {
      put(s * 0.84, 1.92, 0.42, 0.24);
      put(s * 0.78, -1.78, 0.42, 0.44, true);
    }
    return { root, wheels, r: 0.42, box: true, pesado: true, len: 6.4, luz: { x: 0.8, yf: 0.92, zf: 2.9, yr: 0.84, zr: -2.92 } };
  }
  const L = LOOKS[kind];
  root.add(part((b) => body(b, L, col, vazio ? -1 : id, aberto), 28, 0.12));
  for (const s of [1, -1]) for (const z of [L.af, L.ar]) put(s * (L.hw - 0.115), z, L.r, 0.2);
  return { root, wheels, r: L.r, len: L.zf - L.zr + 0.1, luz: { x: L.hw - 0.27, yf: 0.72, zf: L.zf + 0.06, yr: 0.86, zr: L.zr - 0.05 } };
}
