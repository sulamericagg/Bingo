/* ============================================================
 *  CHASSIS DO KIT — os caminhões base (mais três em rigs.ts), só com o que não troca, e a tabela de encaixes de cada um.
 *   avancado = cavalo 6×4 de cabine avançada com leito (medidas de garimpo/models/semi.ts)
 *   bicudo   = cavalo 6×4 de capô comprido com leito separado (lataria do caçamba)
 *   toco     = entregador 4×2 de cabine baixa com baú (cidade, mercadinho)
 *  Origem: chão, no centro do eixo (ou do tandem) traseiro; frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { access, grille, headlamp, inside as semiInside, SCREEN, shell } from '../../../games/garimpo/models/semi';
import { hood, snub, snubInside } from '../../../games/garimpo/models/truck';
import { hull } from '../../model/hull';
import { clamp, type Mb, rpoly, type P2, type P3 } from '../../model/mb';
import { S } from '../../model/mats';
import { K, seam, seat, tailLamp } from '../../model/parts';
import { quadrado, redondo } from './bicudos';
import { along, type Ctx, type Front, roundLamp, type Socket, spot, spotSheet } from './parts';
import { caixote, gota, tita, vovo } from './rigs';
import type { ChassisId, Slot } from './spec';

export interface Chassis {
  nome: string;
  /** raio da roda, eixos dianteiro e traseiros (z), afastamento das rodas (x) */
  r: number;
  front: number;
  rear: number[];
  xf: number;
  xr: number;
  /** olho, volante, largura/piso/teto por dentro (para quem monta o interior) */
  eye: P3;
  steer: P3;
  inner: { w: number; floor: number; roof: number; back: number; dash: number };
  /** pino-rei da 5ª roda, ganchos */
  king?: P3;
  /** onde as mangueiras do reboque prendem na parede de trás da cabine */
  hose?: P3;
  hooks: { front: P3[]; rear: P3[] };
  /** medidas do quadro e dos eixos */
  run: FrameOpts;
  /** o que fica no chassi e o que fica na cabine */
  frame: (b: Mb, c: Ctx) => void;
  cab: (b: Mb, c: Ctx) => void;
  inside: (b: Mb) => void;
  /** capô e para-lamas que o motorista vê pela frente */
  nose?: (b: Mb, c: { body: number }) => void;
  sockets: Partial<Record<Slot, Socket>>;
}
const CH = 0x1d1f22;

export interface FrameOpts {
  z0: number;
  z1: number;
  /** topo da longarina, meia distância entre elas, altura da viga */
  y: number;
  x: number;
  h: number;
  r: number;
  front: number;
  rear: number[];
  king?: number;
  /** fim do quadro com carroceria (z) */
  bedZ?: number;
  /** meia largura da traseira com lanternas */
  tail: number;
}
/** altura extra do quadro (m) na dianteira e na traseira */
export type Sus = [front: number, rear: number];
/** fim da carroceria (z) */
export const BED_Z = -3.1;
export const SUS_MIN = -0.1;
export const SUS_MAX = 0.42;
/** inclinação do quadro para a altura de cada eixo: gira em torno do chão no meio do tandem (z = 0) */
export const susPitch = (def: { front: number }, h: Sus): number => Math.asin(Math.max(-0.2, Math.min(0.2, (h[1] - h[0]) / def.front)));
/** põe quadro, cabine e carroceria na altura; as rodas e os eixos ficam no chão */
export function susPose(o: THREE.Object3D, def: { front: number }, h: Sus): void {
  o.position.set(0, h[1], 0);
  o.rotation.set(susPitch(def, h), 0, 0);
}
/** vão entre o pneu e o para-lama de trás com o quadro `rise` metros acima da altura de fábrica: 8 cm para a roda trabalhar;
 *  caminhão rebaixado tem menos (e por isso é mais duro) */
export const susGap = (rise: number): number => Math.max(0.02 + rise, 0.08 + 0.5 * Math.min(0, rise));
/** ponto do quadro (repouso) → onde ele fica com a suspensão regulada (pino-rei, engates) */
export function susPoint(def: { front: number }, h: Sus, p: P3): P3 {
  const t = susPitch(def, h);
  return [p[0], h[1] + p[1] * Math.cos(t) - p[2] * Math.sin(t), p[1] * Math.sin(t) + p[2] * Math.cos(t)];
}
/** eixos, bolsas de ar, amortecedores, tirantes e cardã: ficam com as rodas e esticam até o quadro */
export function axles(b: Mb, o: FrameOpts, h: Sus): void {
  b.mud = { y0: 0.2, y1: 1.1, k: 0.5 };
  const up = (p: P3): P3 => susPoint(o, h, p);
  for (const z of [o.front, ...o.rear]) {
    const f = z === o.front;
    b.use(S.iron, 0x3a3d41).cyl(f ? 0.06 : 0.1, 1.5 * (o.x / 0.43), 'x', 0, o.r, z, 14, 0.01);
    if (!f) b.ball(0.24 * (o.r / 0.52), 0, o.r, z, 16).cyl(0.12, 0.3, 'z', 0, o.r + 0.03, z + 0.28, 14, 0.02);
    b.both(() => {
      const x = o.x + 0.09;
      const a = o.r + 0.09;
      const top = up([x, o.y - o.h + 0.1, z + 0.3]);
      const g = Math.max(0.06, top[1] - a);
      // bolsa: mais gomos quando estica
      const n = Math.max(2, Math.round(g / 0.12));
      const prof: P2[] = [[0.02, 0]];
      for (let i = 0; i < n; i++) prof.push([0.115, (g * (i + 0.08)) / n], [0.15, (g * (i + 0.5)) / n], [0.115, (g * (i + 0.92)) / n]);
      prof.push([0.02, g]);
      b.use(S.rubber, 0x17181a).lathe(prof, 'y', x, a, z + 0.3, 16);
      b.use(S.iron, 0x4a4d52).bar([x, o.r - 0.1, z - 0.35], up([x - 0.02, o.y - o.h, z - 0.12]), 0.03, 8);
      const d0: P3 = [x + 0.08, o.r - 0.07, z + 0.12];
      const d1 = up([x, o.y - 0.05, z + 0.05]);
      const mid = (k: number): P3 => [d0[0] + (d1[0] - d0[0]) * k, d0[1] + (d1[1] - d0[1]) * k, d0[2] + (d1[2] - d0[2]) * k];
      b.fine(() => b.use(S.chrome, K.chrome).bar(d0, mid(0.6), 0.02, 10).use(S.paint, 0xd8a01c).bar(mid(0.42), d1, 0.034, 12));
    });
  }
  // cardã com cruzetas, do câmbio (no quadro) ao primeiro diferencial (no eixo), e entre os dois eixos
  const rz = Math.max(...o.rear);
  const p0: P3 = [0, o.r + 0.05, rz + 0.42];
  const p1 = up([0, o.y - o.h / 2 - 0.08, o.front - 1.0]);
  b.use(S.iron, 0x55585c).bar(p0, p1, 0.05, 12);
  if (!b.far) {
    b.use(S.iron, 0x3f4247);
    for (const p of [p0, p1]) b.ball(0.075, p[0], p[1], p[2], 12);
    for (const z of o.rear) if (z < rz) b.use(S.iron, 0x55585c).bar([0, o.r + 0.05, z + 0.42], [0, o.r + 0.05, rz - 0.22], 0.045, 10);
  }
}
/** quadro: longarinas em U, travessas, motor, 5ª roda e lanternas */
export function frame(b: Mb, o: FrameOpts, c: Ctx): void {
  // com carroceria o quadro vai até a traseira dela e a 5ª roda sai
  if (c.bed) o = { ...o, z0: o.bedZ ?? BED_Z, king: undefined, tail: o.bedZ ? 0.8 : 0.95 };
  const L = o.z1 - o.z0;
  const zc = (o.z1 + o.z0) / 2;
  const ym = o.y - o.h / 2;
  b.mud = { y0: 0.2, y1: 1.1, k: 0.5 };
  b.use(S.paintMatte, CH);
  b.both(() => {
    b.box(0.03, o.h, L, o.x, ym, zc, 0.006).box(0.11, 0.025, L, o.x - 0.05, o.y - 0.012, zc, 0.006).box(0.11, 0.025, L, o.x - 0.05, o.y - o.h + 0.012, zc, 0.006);
    b.fine(() => {
      b.use(S.steel, K.steel);
      for (let z = o.z0 + 0.15; z < o.z1; z += 0.27) b.cyl(0.013, 0.014, 'x', o.x + 0.02, ym + (Math.round(z * 10) % 2 ? 0.06 : -0.06), z, 6, 0.002);
      // chicotes e mangueiras de freio correndo pela longarina
      b.use(S.rubber, 0x0e0f10).tube([[o.x + 0.03, ym + 0.02, o.z0 + 0.2], [o.x + 0.035, ym - 0.01, zc], [o.x + 0.03, ym + 0.03, o.z1 - 0.3]], 0.012, 7, 8);
      b.use(S.plastic, 0x8a1f18).tube([[o.x + 0.03, ym - 0.03, o.z0 + 0.2], [o.x + 0.035, ym - 0.05, zc - 0.4], [o.x + 0.03, ym - 0.02, o.z1 - 0.3]], 0.007, 6, 8);
      b.use(S.paintMatte, CH);
    });
  });
  for (let z = o.z0 + 0.1; z < o.z1 - 0.1; z += 0.95) b.box(o.x * 1.9, o.h * 0.66, 0.1, 0, ym, z, 0.012);
  b.use(S.iron, 0x4a4d50).box(o.x * 1.6, 0.5, 1.3, 0, ym + 0.02, o.front + 0.05, 0.06);
  b.fine(() => b.use(S.iron, 0x5c6064).box(o.x * 1.1, 0.16, 1.0, 0, ym - 0.3, o.front - 0.05, 0.05));
  if (o.king !== undefined) {
    const f: P2[] = rpoly([[-0.52, 0.18, 0.2], [-0.46, 0.55, 0.3], [0.46, 0.55, 0.3], [0.52, 0.18, 0.2], [0.42, -0.5, 0.06], [0.2, -0.56, 0.03], [0.06, -0.02, 0.05], [-0.06, -0.02, 0.05], [-0.2, -0.56, 0.03], [-0.42, -0.5, 0.06]], 0.05, b.lo ? 1 : 5);
    b.use([0.36, 0.85, 0.2, 0.2], 0x5b5e62).plan(f, 0.06, 0, 1.25, o.king, 0.012);
    b.use(S.iron, CH);
    b.both(() => {
      b.plate([[o.king! - 0.3, o.y], [o.king! + 0.3, o.y], [o.king! + 0.1, 1.24], [o.king! - 0.1, 1.24]], 0.06, 0.46, 0, 0, 0.01);
      b.box(0.13, 0.03, 0.55, o.x - 0.05, o.y - 0.09, o.z0 - 0.2, 0.006, -0.35);
    });
    b.fine(() => b.use([0.22, 0.1, 0, 0], 0x1a1613).cyl(0.2, 0.012, 'y', 0, 1.284, o.king! + 0.07, 24, 0.004));
  }
  // travessa de trás: placa no meio, seta e freio para fora dela
  const th = Math.max(o.tail, 0.66);
  b.use(S.paintMatte, CH).box(th * 2, 0.17, 0.07, 0, ym, o.z0 - 0.04, 0.012);
  b.both(() => {
    tailLamp(b, th - 0.1, ym, o.z0 - 0.095, 0.17, 0.11, K.red);
    c.lamps?.push({ kind: 'freio', p: b.mark(th - 0.1, ym, o.z0 - 0.14), d: [0, 0, -1], r: 0.07, color: K.red });
    tailLamp(b, th - 0.375, ym, o.z0 - 0.095, 0.1, 0.11, K.amber, 0.2);
  });
  b.decal('plate', 0.38, 0.14, 0, ym, o.z0 - 0.0765, Math.PI);
}
/** passarela de chapa atrás da cabine (as mangueiras são de hoses.ts) */
export function link(b: Mb, z0: number, z1: number, y: number): void {
  b.use([0.4, 0.8, 0.12, 0.15], 0xa4a8ac).box(0.8, 0.03, z1 - z0, 0, y, (z0 + z1) / 2, 0.006);
  b.fine(() => {
    const nz = Math.round((z1 - z0) / 0.085);
    for (let i = 0; i < 9; i++) for (let j = 0; j < nz; j++) b.box(0.05, 0.005, 0.012, -0.36 + i * 0.09, y + 0.017, z0 + ((j + 0.5) * (z1 - z0)) / nz, 0, 0, (i + j) % 2 ? 0.78 : -0.78);
  });
}

/* ------------------------------ avançado ------------------------------ */
const FA: Front = { hw: 1.25, z: 6.0, bow: 0.2, rc: 0.17, wrap: 0.34 };
const avancado: Chassis = {
  nome: 'Avançado',
  r: 0.52, front: 4.3, rear: [0.65, -0.65], xf: 1.05, xr: 0.93,
  eye: [0.56, 2.8, 4.5], steer: [0.56, 2.27, 5.08],
  inner: { w: 1.18, floor: 1.32, roof: 3.9, back: 3.48, dash: 5.3 },
  king: [0, 1.28, 0.35], hose: [0, 2.1, 3.25],
  hooks: { front: [[0.42, 0.62, 6.12], [-0.42, 0.62, 6.12]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.5, y: 1.08, x: 0.43, h: 0.3, r: 0.52, front: 4.3, rear: [0.65, -0.65], king: 0.35, tail: 0.48 },
  frame(b, c) {
    frame(b, avancado.run, c);
    if (!c.bed) link(b, 1.35, 2.65, 1.1);
    b.both(() => {
      headlamp(b);
      for (const [x, r] of [[0.77, 0.088], [0.96, 0.07]] as P2[]) c.lamps?.push({ kind: 'farol', p: b.mark(x, 0.88, 6.0 - 0.2 * (x / 1.245) ** 3 + 0.1), d: b.mark(0.08, -0.03, 1, 0), r, color: 0xfff3d8 });
    });
  },
  cab(b, c) {
    shell(b, c.body, true);
    // adesivos: portas e faixa no alto do para-brisa
    for (const q of [1, -1]) spot(b, c, q > 0 ? 'portaE' : 'portaD', 1.26, 0.76, q * 1.245, 1.76, 4.96, (q * Math.PI) / 2, 0, 0.2);
    spotSheet(b, c, 'brisa', 2.16, 0.24, (u, v) => {
      const x = (u - 0.5) * 2.16;
      const y = 2.98 + v * 0.24;
      return [x, y, SCREEN.z(x, y) + 0.004];
    });
    b.both(() => access(b));
    b.both(() => b.use(S.paint, c.body).box(0.03, 2.3, 0.34, 1.215, 2.42, 3.27, 0.012));
  },
  inside: semiInside,
  sockets: {
    antena: { at: [1.12, 3.62, 5.02], both: true },
    buzina: { at: [0, 4.09, 4.95] },
    milha: { at: [0, 0.6, 0], w: 0.92, front: FA },
    parachoque: { at: [0, 0.5, 0], h: 0.66, front: FA },
    defletor: { at: [0, 3.96, 4.72], w: 1.0, len: 1.24, crown: 0.1 },
    escape: { at: [1.04, 1.62, 3.05], both: true, h: 2.55, len: 0.45 },
    tanque: { at: [0.9, 0.75, 2.28], both: true, len: 1.72, w: 0.31, h: 0.62 },
    saia: { at: [0, 0.4, 3.12], w: 1.235, len: 1.72, h: 0.72 },
    retrovisor: { at: [1.215, 2.8, 5.78], both: true },
    clima: { at: [0, 4.1, 4.62] },
    pala: { at: [0, 3.42, 0], w: 1.1, crown: 0.05, front: { ...FA, z: 5.66 } },
    grade: { at: [0, 1.2, 0], own: (b, c, kind) => grille(b, c.body, kind as 'laminas') },
    luzteto: { at: [0, 3.86, 5.27], w: 0.95, crown: 0.08, front: FA },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
  },
};

/* ------------------------------ bicudo ------------------------------ */
const DY = 1.23;
const DZ = 2.05;
const FB: Front = { hw: 1.25, z: 5.9, bow: 0.1, rc: 0.2, wrap: 0.42 };
const up = (b: Mb, fn: () => void) => b.at(0, DY, DZ, fn);
/** leito: casco à parte, mais alto que a cabine, com janelinha e bagageiro */
function sleeper(b: Mb, c: Ctx): void {
  const win: P2[] = rpoly([[1.52, 2.42, 0.07], [1.98, 2.42, 0.07], [1.98, 2.82, 0.07], [1.52, 2.82, 0.07]], 0.07, b.lo ? 2 : 6);
  b.warp = (v: THREE.Vector3) => {
    const k = Math.min(1, Math.abs(v.x) / 1.13);
    if (v.y > 3.2) v.y -= 0.12 * k * k * clamp((v.y - 3.2) / 0.3, 0, 1);
  };
  hull(b, {
    sil: rpoly([[1.22, 1.13, 0.08], [2.46, 1.13, 0.05], [2.5, 3.2, 0.25], [2.32, 3.56, 0.3], [1.36, 3.62, 0.22], [1.22, 3.1, 0.4]], 0.1, b.lo ? 2 : 6),
    hw: 1.13, r: 0.12, t: 0.05, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 1.85, left: [win], right: [win],
  });
  b.warp = null;
  b.both(() => {
    b.fine(() => {
      seam(b, 1.132, 1, rpoly([[1.34, 1.25], [2.28, 1.25], [2.28, 1.92], [1.34, 1.92]], 0.06, 5), 0.013);
      b.use(S.chrome, K.chrome).box(0.02, 0.05, 0.1, 1.142, 1.58, 2.18, 0.008);
      for (let i = 0; i < 9; i++) b.ball(0.0085, 1.131, 2.05, 1.36 + i * 0.12, 6);
      for (let i = 0; i < 9; i++) b.ball(0.0085, 1.131, 3.16, 1.36 + i * 0.12, 6);
    });
    b.use(S.chrome, K.chrome).box(0.012, 0.045, 1.14, 1.134, 1.22, 1.85, 0.005);
  });
}
const bicudo: Chassis = {
  nome: 'Bicudo',
  r: 0.52, front: 4.65, rear: [0.65, -0.65], xf: 1.07, xr: 0.93,
  eye: [0.42, 2.75, 2.95], steer: [0.42, 2.33, 3.47],
  inner: { w: 1.0, floor: 1.48, roof: 3.2, back: 2.4, dash: 3.68 },
  king: [0, 1.28, 0.15], hose: [0, 2.0, 1.2],
  hooks: { front: [[0.42, 0.66, 6.0], [-0.42, 0.66, 6.0]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.6, y: 1.1, x: 0.43, h: 0.3, r: 0.52, front: 4.65, rear: [0.65, -0.65], king: 0.15, tail: 0.48 },
  frame(b, c) {
    frame(b, bicudo.run, c);
  },
  cab(b, c) {
    up(b, () => {
      hood(b, c.body);
      for (const s of [1, -1]) c.lamps?.push({ kind: 'farol', p: b.mark(s * 0.86, 0.12, 3.6), d: [s * 0.05, -0.03, 1], r: 0.135, color: 0xfff3d8 });
      snub(b, c.body);
      b.both(() => b.use(S.chrome, K.chrome).tube([[1.065, 0.42, 0.45], [1.13, 0.45, 0.45], [1.13, 1.3, 0.44], [1.05, 1.34, 0.44]], 0.016, 9, 4));
      b.decals2('logo', 0.7, 0.35, 1.0625, 0.4, 1.2);
      // adesivos: portas, capô (visto de frente) e faixa no alto do para-brisa
      for (const q of [1, -1]) spot(b, c, q > 0 ? 'portaE' : 'portaD', 1.2, 0.8, q * 1.06, 0.53, 1.2, (q * Math.PI) / 2, 0, 0.16);
      spot(b, c, 'capo', 1.04, 1.45, 0, 1.0, 2.86, 0, -Math.PI / 2, 0.4);
      spotSheet(b, c, 'brisa', 1.76, 0.2, (u, v) => {
        const x = (u - 0.5) * 1.76;
        const y = 1.67 + v * 0.2;
        const k = Math.min(1, Math.abs(x) / 1.06);
        return [x * (1 - 0.085 * (y - 1.05) ** 1.15), y - 0.02 * k * k, 2.02 - (y - 1.1) * 0.444 - 0.15 * k * k * k + 0.024];
      });
    });
    b.mud = { y0: 0.63, y1: 1.5, k: 0.4 };
    sleeper(b, c);
    // coifa de borracha entre cabine e leito
    b.use(S.rubber, 0x141517).box(1.9, 1.7, 0.12, 0, 2.15, 2.42, 0.04);
    b.both(() => {
      // caixa de degraus sob a porta e filtro de ar cromado
      b.use(S.plastic, 0x1f2124).box(0.34, 0.5, 0.78, 0.92, 0.92, 3.42, 0.04);
      for (const y of [0.72, 1.06]) b.use([0.38, 0.85, 0.05, 0.1], 0xaeb2b6).box(0.26, 0.022, 0.66, 1.08, y, 3.42, 0.005);
      b.use(S.chrome, 0xe2e5e8).cyl(0.15, 0.6, 'y', 1.16, 2.02, 3.98, 28, 0.03);
      b.lathe([[0.1, 0], [0.1, 0.05], [0.165, 0.07], [0.172, 0.14], [0.12, 0.2], [0, 0.21]], 'y', 1.16, 2.32, 3.98, 24);
      b.fine(() => { for (const y of [1.84, 2.2]) b.lathe([[0.151, -0.014], [0.16, -0.014], [0.16, 0.014], [0.151, 0.014]], 'y', 1.16, y, 3.98, 28); });
      b.use(S.iron, 0x202327).bar([1.1, 1.75, 4.0], [0.8, 1.72, 4.05], 0.035, 10).box(0.12, 0.04, 0.03, 1.02, 2.2, 3.98, 0.006);
    });
  },
  inside(b) {
    if (b.far) return;
    up(b, () => snubInside(b));
    b.use(S.leather, 0x9a2f24).box(2.0, 0.2, 0.8, 0, 2.0, 1.76, 0.07);
    b.use(S.leather, 0xf2ead8).box(0.5, 0.13, 0.5, 0.68, 2.14, 1.76, 0.06);
  },
  nose: (b, c) => up(b, () => hood(b, c.body)),
  sockets: {
    antena: { at: [1.0, 3.17, 2.86], both: true },
    buzina: { at: [0, 3.31, 2.98] },
    milha: { at: [0, 0.6, 0], w: 0.88, front: FB },
    parachoque: { at: [0, 0.48, 0], h: 0.48, len: 1.05, front: FB },
    defletor: { at: [0, 3.58, 2.3], w: 0.98, len: 1.06, crown: 0.1 },
    escape: { at: [1.2, 1.35, 2.42], both: true, h: 2.6, len: 0.45 },
    tanque: { at: [0.9, 0.74, 2.2], both: true, len: 1.5, w: 0.31, h: 0.62 },
    saia: { at: [0, 0.4, 2.95], w: 1.225, len: 1.72, h: 0.68 },
    retrovisor: { at: [1.06, 2.66, 3.88], both: true, h: 0.8 },
    clima: { at: [0, 3.55, 1.85] },
    pala: { at: [0, 3.24, 0], w: 0.93, crown: 0.06, front: { hw: 1.06, z: 3.73, bow: 0.14, rc: 0.2, wrap: 0 } },
    grade: { at: [0, 1.2, 0], w: 0.53, h: 0.72, len: 0.92, front: { hw: 1.06, z: 5.82, bow: 0.22, rc: 0.2, wrap: 0 } },
    luzteto: { at: [0, 3.28, 3.42], w: 0.84, crown: 0.055, front: { hw: 1.06, z: 0, bow: 0.16, rc: 0.2, wrap: 0 } },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
  },
};

/* ------------------------------ toco ------------------------------ */
const FT: Front = { hw: 1.02, z: 4.17, bow: 0.13, rc: 0.17, wrap: 0.36 };
const TW = 1.0;
export const tocoW = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / TW);
  if (v.z > 3.5) v.z -= 0.13 * k ** 3 * clamp((v.z - 3.5) / 0.4, 0, 1);
  if (v.y > 2.35) v.y -= 0.07 * k * k * clamp((v.y - 2.35) / 0.25, 0, 1);
  if (v.y > 1.5) v.x *= 1 - 0.05 * (v.y - 1.5) ** 1.3;
};
/** baú de alumínio com cantoneiras, porta de enrolar e faixa refletiva */
function box(b: Mb, c: Ctx): void {
  const z0 = -1.5;
  const z1 = 2.28;
  const y0 = 0.92;
  const y1 = 3.02;
  const w = 1.06;
  const zc = (z0 + z1) / 2;
  const L = z1 - z0;
  b.use(S.paint, c.trim).box(w * 2, y1 - y0, L, 0, (y0 + y1) / 2, zc, 0.03);
  b.both(() => {
    // painel lateral com frisos verticais e rebites
    b.use([0.3, 0.9, 0.04, 0.05], 0xc3c8cc).box(0.05, 0.13, L + 0.02, w - 0.005, y0 + 0.05, zc, 0.012).box(0.05, 0.07, L + 0.02, w - 0.005, y1 - 0.025, zc, 0.015);
    for (const z of [z0 + 0.03, z1 - 0.03]) b.box(0.06, y1 - y0, 0.07, w - 0.01, (y0 + y1) / 2, z, 0.02);
    b.fine(() => {
      b.use(S.paint, c.trim);
      for (const i of [1, 2, 7, 8]) b.box(0.014, y1 - y0 - 0.2, 0.035, w + 0.002, (y0 + y1) / 2 + 0.03, z0 + (i / 9) * L, 0.006);
      b.use([0.3, 0.9, 0, 0], 0xd6dadd);
      for (let i = 0; i < 20; i++) for (const y of [y0 + 0.05, y1 - 0.03]) b.ball(0.008, w + 0.021, y, z0 + 0.1 + i * ((L - 0.2) / 19), 6);
    });
    b.decal('reflect', 1.5, 0.06, w + 0.0215, y0 + 0.05, zc, Math.PI / 2);
    // grade de proteção lateral
    b.use([0.3, 0.9, 0.04, 0.05], 0xaeb3b8).box(0.03, 0.07, 0.62, w - 0.06, 0.44, 1.98 - 0.3, 0.01);
    b.light(K.amber, 0.5).box(0.02, 0.035, 0.1, w + 0.012, y0 - 0.05, 1.9, 0.005).box(0.02, 0.035, 0.1, w + 0.012, y0 - 0.05, -1.2, 0.005);
  });
  b.decals2('logo', 1.5, 0.75, w + 0.004, 2.1, zc);
  // traseira: moldura e porta de enrolar
  const zb = z0 - 0.012;
  b.use([0.32, 0.9, 0.05, 0.08], 0xaab0b5).box(w * 2 + 0.02, 0.12, 0.06, 0, y1 - 0.05, zb, 0.014).box(w * 2 + 0.02, 0.13, 0.08, 0, y0 + 0.03, zb, 0.014);
  b.both(() => b.box(0.12, y1 - y0, 0.06, w - 0.05, (y0 + y1) / 2, zb, 0.014));
  const n = b.far ? 3 : 10;
  b.use([0.34, 0.6, 0, 0.05], 0xd9dcde);
  for (let i = 0; i < n; i++) b.box(w * 2 - 0.22, (y1 - y0 - 0.22) / n - 0.008, 0.03, 0, y0 + 0.1 + ((i + 0.5) * (y1 - y0 - 0.22)) / n, zb, 0.008);
  b.use(S.chrome, K.chrome).box(0.34, 0.03, 0.04, 0, y0 + 0.2, zb - 0.03, 0.01);
  b.decal('gear', 0.5, 0.5, 0, 2.05, zb - 0.0165, Math.PI);
  // para-choque traseiro com degrau
  b.use(S.paintMatte, CH).box(2.0, 0.12, 0.09, 0, 0.5, z0 - 0.02, 0.015);
  b.both(() => b.box(0.05, 0.34, 0.05, 0.5, 0.68, z0 + 0.02, 0.008));
  b.decal('reflect', 1.8, 0.08, 0, 0.5, z0 - 0.0665, Math.PI);
}
const toco: Chassis = {
  nome: 'Toco',
  r: 0.42, front: 3.28, rear: [0], xf: 0.84, xr: 0.78,
  eye: [0.45, 1.98, 3.2], steer: [0.45, 1.56, 3.62],
  inner: { w: 0.94, floor: 0.86, roof: 2.5, back: 2.62, dash: 3.82 },
  hooks: { front: [[0.34, 0.42, 4.24], [-0.34, 0.42, 4.24]], rear: [[0.28, 0.5, -1.62]] },
  run: { z0: -1.45, z1: 3.9, y: 0.82, x: 0.36, h: 0.2, r: 0.42, front: 3.28, rear: [0], tail: 0.98, bedZ: -1.8 },
  frame(b, c) {
    frame(b, toco.run, c);
    b.mud = { y0: 0.2, y1: 0.95, k: 0.35 };
    // baú de fábrica; qualquer carroceria escolhida entra no lugar dele
    if (!c.bed) box(b, c);
  },
  cab(b, c) {
    b.mud = { y0: 0.35, y1: 1.05, k: 0.4 };
    b.warp = tocoW;
    const door: P2[] = rpoly([[2.86, 1.56, 0.06], [3.98, 1.5, 0.08], [3.68, 2.32, 0.09], [2.86, 2.36, 0.08]], 0.07, b.lo ? 2 : 6);
    hull(b, {
      sil: rpoly([[2.5, 0.8, 0.06], [2.74, 0.8, 0.02], [2.9, 0.95, 0.03], [3.66, 0.95, 0.03], [3.82, 0.8, 0.02], [4.12, 0.8, 0.06], [4.17, 1.12, 0.25], [4.12, 1.5, 0.16], [3.78, 2.42, 0.2], [3.45, 2.66, 0.3], [2.62, 2.68, 0.16], [2.5, 2.4, 0.2]], 0.1, b.lo ? 2 : 7),
      hw: TW, r: 0.13, t: 0.045, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 3.2, left: [door], right: [door],
      open: [{ by: 'y', a: 1.54, b: 2.36, side: 'f', hx: 0.9 }, { by: 'y', a: 1.62, b: 2.28, side: 'b', hx: 0.5 }],
    });
    b.fine(() => {
      for (const s of [1, -1]) seam(b, TW + 0.002, s, rpoly([[2.76, 0.98, 0.05], [3.0, 1.0, 0.3], [3.5, 1.02, 0.3], [3.86, 0.98, 0.1], [4.02, 1.45, 0.1], [3.7, 2.4, 0.12], [2.76, 2.44, 0.1]], 0.07, 5), 0.013);
      // faixa de detalhe na linha de cintura
      for (const s of [1, -1]) { b.use(S.paint, c.trim); b.surf((u, v) => [s * (TW + 0.0035), 1.16 + v * 0.1 + u * u * 0.05, 2.56 + u * 1.42], 12, 1, { flip: s > 0 }); }
    });
    b.warp = null;
    // cara: moldura preta com faróis grandes e limpadores
    const N: P2[] = [[1.16, -0.01], [1.155, 0.014], [1.08, 0.02], [0.9, 0.02], [0.84, 0.014], [0.835, -0.01]];
    b.use(S.plastic, 0x121416);
    b.surf((u, v) => { const s = (v * 2 - 1) * 0.72; const q = along(FT, s); const [y, d] = N[Math.round(u * 5)]; return [q.x + q.nx * d, y, q.z + q.nz * d]; }, 5, b.lo ? 10 : 30, { two: 0.01, crease: 45 });
    b.both(() => {
      const q = along(FT, 0.56);
      b.at(q.x, 1.0, q.z + 0.035, () => roundLamp(b, c, 0.118, 'cromado', { kind: 'farol' }), -0.03, 0.12);
      b.light(K.amber, 0.45).box(0.05, 0.13, 0.05, 0.955, 1.0, 3.98, 0.014);
      // para-lama, degrau, maçaneta
      b.use(S.plastic, 0x1f2124);
      const R = 0.52;
      const P: P2[] = [[0.66, 0], [0.96, 0.004], [1.02, -0.006], [1.035, -0.03], [1.03, -0.06]];
      b.surf((u, v) => { const t = 0.05 + (Math.PI - 0.1) * u; const [x, e] = P[Math.round(v * 4)]; return [x, 0.42 + Math.sin(t) * (R + e), 3.28 + Math.cos(t) * (R + e)]; }, b.lo ? 8 : 20, 4, { two: 0.012, crease: 45, flip: true });
      b.use(S.plastic, 0x1f2124).box(0.24, 0.3, 0.2, 0.89, 0.64, 2.64, 0.03);
      b.use([0.38, 0.85, 0.05, 0.1], 0xaeb2b6).box(0.22, 0.02, 0.2, 0.93, 0.56, 2.64, 0.005);
      b.use(S.plastic, 0x141618).box(0.03, 0.04, 0.16, 1.012, 1.4, 2.95, 0.012);
    });
    b.fine(() => b.use(S.rubber, 0x101113).bar([0.62, 1.52, 4.09], [0.08, 1.62, 4.1], 0.009, 6).bar([-0.12, 1.52, 4.13], [-0.66, 1.62, 4.05], 0.009, 6));
    b.decal('logoWideW', 0.72, 0.12, 0, 1.36, 4.172);
  },
  inside(b) {
    if (b.far) return;
    b.use(S.rubber, 0x26282b).box(1.86, 0.05, 1.4, 0, 0.87, 3.3, 0.01);
    b.use(S.plastic, 0x35322f).box(0.5, 0.28, 1.0, 0, 1.02, 3.1, 0.06);
    b.use([0.6, 0, 0, 0.05], 0x2b2a2b).loft([-0.92, 0.92].map((x) => [[x, 0.95, 4.0], [x, 1.48, 4.0], [x, 1.5, 3.86], [x, 1.42, 3.74], [x, 1.2, 3.74], [x, 0.95, 3.88]] as P3[]), 30);
    b.use(S.plastic, 0x141618).loft([[0.22, 1.5], [0.28, 1.6], [0.62, 1.6], [0.68, 1.5]].map(([x, y]) => [[x, 1.4, 3.73], [x, y, 3.76], [x, y - 0.02, 3.92], [x, 1.42, 3.92]] as P3[]), 30);
    b.use(S.plastic, 0x17181a).bar([0.45, 1.1, 3.86], [0.45, 1.56, 3.62], 0.035, 10);
    b.at(0.45, 1.58, 3.61, () => b.lathe([[0.17, -0.014], [0.184, 0], [0.17, 0.014], [0.156, 0], [0.17, -0.014]], 'y', 0, 0, 0, 26).bar([-0.17, 0, 0], [0.17, 0, 0], 0.012, 6), -0.5);
    seat(b, 0.45, 0.88, 3.08, { color: 0x3a4a5a, w: 0.5 });
    seat(b, -0.45, 0.88, 3.08, { color: 0x3a4a5a, w: 0.5 });
  },
  sockets: {
    carroceria: { at: [0, 1.085, 2.24], len: 5, k: 0.83 },
    antena: { at: [0.82, 2.57, 3.4], both: true },
    buzina: { at: [0, 2.68, 3.28] },
    milha: { at: [0, 0.5, 0], w: 0.74, front: FT },
    parachoque: { at: [0, 0.38, 0], h: 0.42, len: 0.62, front: FT },
    defletor: { at: [0, 2.62, 3.42], w: 0.84, len: 0.86, h: 0.78, crown: 0.07 },
    escape: { at: [0.94, 0.95, 2.36], both: false, h: 2.05, len: 0.34 },
    tanque: { at: [0.72, 0.56, 1.3], both: true, len: 0.95, w: 0.2, h: 0.4 },
    saia: { at: [0, 0.3, 2.2], w: 1.05, len: 1.62, h: 0.5 },
    retrovisor: { at: [0.985, 1.95, 3.86], both: true, h: 0.78 },
    clima: { at: [0, 2.66, 3.06] },
    pala: { at: [0, 2.5, 0], w: 0.88, crown: 0.05, front: { hw: 1.0, z: 3.74, bow: 0.12, rc: 0.15, wrap: 0 } },
    grade: { at: [0, 0.86, 0], w: 0.44, h: 0.28, len: 0.94, front: { ...FT, z: 4.21 } },
    luzteto: { at: [0, 2.68, 3.5], w: 0.78, crown: 0.055, front: FT },
    paralama: { at: [0.79, 0, 0], w: 0.86, r: 0.42, axles: [0] },
  },
};
export const CHASSIS: Record<ChassisId, Chassis> = { avancado, bicudo, toco, vovo, caixote, gota, tita, redondo, quadrado };
