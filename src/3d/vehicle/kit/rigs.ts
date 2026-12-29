/* ============================================================
 *  MAIS CAMINHÕES DO KIT, do antigo ao moderno, cada um com silhueta própria e desenho nosso.
 *   vovo   = narigudo redondo, para-lamas soltos, farol em cima do para-lama, vidro partido ao meio
 *   caixote = cara-chata quadrada, frente de chapa frisada e quatro faróis redondos
 *   tita   = cara-chata moderno de cabine alta, grade funda de lâminas largas e faróis em cunha com vidro
 *   gota   = elétrico: proa inclinada, para-brisa enorme, risco de luz de lado a lado
 * ============================================================ */
import * as THREE from 'three';
import { bonnet, wing } from '../../model/auto';
import { hull } from '../../model/hull';
import { clamp, type Mb, rpoly, type P2, type P3 } from '../../model/mb';
import { S } from '../../model/mats';
import { K, seam, seat } from '../../model/parts';
import { type Chassis, frame, link } from './chassis';
import { along, type Ctx, fin, type Front, marker, roundLamp, spot, sweep } from './parts';
import type { Finish } from './spec';

const dark = (b: Mb) => b.use(S.plastic, 0x121416);
const chrome = (b: Mb) => b.use(S.chrome, K.chrome);
/** interior visto pelo vidro: piso, painel, volante e bancos */
export function inner(b: Mb, w: number, y: number, dz: number, sx: number, seats: number): void {
  if (b.far) return;
  b.use(S.rubber, 0x26282b).box(w * 2, 0.05, dz - seats + 0.75, 0, y + 0.02, (dz + seats - 0.55) / 2, 0.01);
  b.use([0.6, 0, 0, 0.05], 0x2b2a2b).loft([-w, w].map((x) => [[x, y, dz + 0.2], [x, y + 0.76, dz + 0.2], [x, y + 0.78, dz + 0.04], [x, y + 0.7, dz - 0.08], [x, y + 0.45, dz - 0.08], [x, y, dz + 0.06]] as P3[]), 30);
  b.use(S.plastic, 0x17181a).bar([sx, y + 0.3, dz + 0.04], [sx, y + 0.8, dz - 0.2], 0.035, 10);
  b.at(sx, y + 0.84, dz - 0.22, () => b.lathe([[0.2, -0.014], [0.214, 0], [0.2, 0.014], [0.186, 0], [0.2, -0.014]], 'y', 0, 0, 0, 26).bar([-0.2, 0, 0], [0.2, 0, 0], 0.012, 6), -0.6);
  for (const s of [1, -1]) seat(b, s * sx, y + 0.04, seats, { color: 0x6a3f26, w: 0.54 });
}
/** fundo da cabine: parede acolchoada, forro, armário sobre o para-brisa, cortina e cama (se couber atrás dos bancos) */
export function room(b: Mb, o: { w: number; roof: number; back: number }, floor: number, seats: number, shelf?: P2): void {
  if (b.far) return;
  const w = o.w * 0.95;
  // folga da curva do teto
  const top = o.roof - 0.16;
  const h = top - floor;
  const n = b.lo ? 1 : 6;
  b.use([0.62, 0, 0.02, 0.06], 0x5b5148);
  for (let i = 0; i < n; i++) b.box((w * 2) / n - 0.006, h - 0.08, 0.05, -w + ((i + 0.5) * w * 2) / n, floor + h / 2, o.back + 0.05, 0.022);
  b.use([0.9, 0, 0.02, 0.05], 0x8a8278).box(w * 1.7, 0.03, seats - o.back + 0.1, 0, top, (o.back + seats + 0.1) / 2, 0.012);
  b.light(0xffe6bf, 0.35).box(0.22, 0.018, 0.09, 0, top - 0.022, seats - 0.1, 0.008);
  if (shelf) {
    // armário de teto: três portas
    b.use(S.plastic, 0x3b3733).box(w * 2 - 0.04, 0.34, 0.34, 0, shelf[1], shelf[0], 0.05);
    b.fine(() => { b.use(S.plastic, 0x57514a); for (const x of [-0.7, 0, 0.7]) b.box(0.62, 0.24, 0.02, x, shelf[1] + 0.01, shelf[0] - 0.17, 0.012); });
  }
  const free = seats - 0.42 - o.back;
  if (free < 0.5) return;
  const d = Math.min(0.82, free);
  const y = floor + 0.42;
  const z = o.back + 0.09 + d / 2;
  b.use(S.plastic, 0x2f2c29).box(w * 2, 0.38, d, 0, floor + 0.2, z, 0.02);
  b.use([0.85, 0, 0.03, 0.05], 0xcfc7b8).box(w * 2 - 0.05, 0.17, d - 0.03, 0, y + 0.07, z, 0.055);
  b.use([0.92, 0, 0.05, 0.08], 0x7d2a24).box(w * 1.25, 0.06, d + 0.01, -w * 0.32, y + 0.15, z, 0.028);
  b.use([0.85, 0, 0.02, 0.05], 0xe8e2d6).box(0.38, 0.13, d * 0.7, w - 0.26, y + 0.2, z, 0.06);
  // cortina recolhida dos dois lados
  b.use([0.95, 0, 0.03, 0.06], 0x39424c);
  b.both(() => b.surf((u, v) => [w - 0.02 - 0.3 * v, top - 0.05 - (h - 0.55) * u, seats - 0.4 + 0.035 * Math.sin(v * 30) * (0.5 + 0.5 * u)], 3, b.lo ? 6 : 26, { two: 0.006, crease: 60 }));
}
/** arco de para-lama de plástico em volta da roda dianteira */
export function arch(b: Mb, z: number, r: number, R: number, x0: number, x1: number, col?: number): void {
  if (col === undefined) b.use(S.plastic, 0x1f2124);
  else b.use(S.paint, col);
  const P: P2[] = [[x0, 0], [x1 - 0.06, 0.004], [x1 - 0.012, -0.006], [x1, -0.03], [x1 - 0.004, -0.07]];
  b.surf((u, v) => { const t = 0.05 + (Math.PI - 0.1) * u; const [x, e] = P[Math.round(v * 4)]; return [x, r + Math.sin(t) * (R + e), z + Math.cos(t) * (R + e)]; }, b.lo ? 9 : 26, 4, { two: 0.014, crease: 45, flip: true });
}
/** degraus de alumínio numa caixa preta */
export function steps(b: Mb, x: number, ys: number[], z: number, len: number): void {
  const a = Math.min(...ys) - 0.08;
  const c = Math.max(...ys) + 0.2;
  dark(b).box(0.26, c - a, len, x - 0.1, (a + c) / 2, z, 0.03);
  for (const y of ys) b.use([0.38, 0.85, 0.05, 0.1], 0xaeb2b6).box(0.2, 0.022, len * 0.9, x - 0.02, y, z, 0.005);
}

/* ------------------------------ vovô ------------------------------ */
const FV: Front = { hw: 1.2, z: 6.02, bow: 0.16, rc: 0.18, wrap: 0.3 };
const VW = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 1.0);
  if (v.y > 2.5) v.y -= 0.13 * k * k * clamp((v.y - 2.5) / 0.35, 0, 1);
  if (v.z > 3.3) v.z -= 0.13 * k * k * clamp((v.z - 3.3) / 0.4, 0, 1);
};
export function vovoNose(b: Mb, c: { body: number }): void {
  b.use(S.paint, c.body);
  bonnet(b, {
    k: [[3.72, 0.66, 1.15, 2.1, 0.34, 0.05], [4.3, 0.57, 1.12, 2.07, 0.33, 0.06], [4.9, 0.47, 1.08, 1.99, 0.31, 0.07], [5.4, 0.39, 1.04, 1.87, 0.28, 0.07], [5.66, 0.35, 1.02, 1.74, 0.25, 0.06], [5.76, 0.31, 1.03, 1.62, 0.22, 0.05]],
    lean: 0.03, n: 20, nose: 0.07,
  });
  b.both(() => {
    b.use(S.paint, c.body);
    wing(b,
      [[5.66, 0.6], [5.66, 0.86], [5.5, 1.14], [5.16, 1.34], [4.72, 1.4], [4.28, 1.31], [3.94, 1.08], [3.68, 0.82], [3.4, 0.7]],
      b.lo ? [[0.4, -0.04], [0.72, 0.05], [1.08, -0.02], [1.2, -0.24]] : [[0.36, -0.1], [0.5, 0.0], [0.64, 0.045], [0.8, 0.055], [0.95, 0.035], [1.08, -0.02], [1.165, -0.1], [1.205, -0.2], [1.2, -0.27], [1.18, -0.28]],
      { two: 0.02, sub: 6 });
    // farol em bala em cima do para-lama
    b.lathe([[0, -0.3], [0.05, -0.285], [0.1, -0.21], [0.135, -0.09], [0.145, 0.0]], 'z', 0.8, 1.5, 5.16, 26);
    b.box(0.05, 0.1, 0.12, 0.8, 1.38, 5.08, 0.018);
    chrome(b);
    b.fine(() => b.tube([[0.44, 1.98, 4.0], [0.44, 1.93, 4.9], [0.36, 1.8, 5.5]], 0.011, 14, 3));
    for (let i = 0; i < (b.lo ? 2 : 4); i++) b.box(0.014, 0.022, 0.62 - i * 0.07, 0.555 - 0.0 * i, 1.72 - i * 0.075, 4.5, 0.006, 0, -0.155);
  });
  chrome(b);
  b.tube([[0, 2.165, 3.85], [0, 2.14, 4.4], [0, 2.07, 4.95], [0, 1.96, 5.4], [0, 1.83, 5.66], [0, 1.7, 5.82]], 0.013, 24, 3);
}
export const vovo: Chassis = {
  nome: 'Vovô',
  r: 0.52, front: 4.68, rear: [0.65, -0.65], xf: 1.0, xr: 0.93,
  eye: [0.42, 2.4, 2.86], steer: [0.42, 1.98, 3.4],
  inner: { w: 0.94, floor: 1.16, roof: 2.86, back: 2.3, dash: 3.62 },
  king: [0, 1.28, 0.15], hose: [0, 1.95, 2.18],
  hooks: { front: [[0.42, 0.62, 6.08], [-0.42, 0.62, 6.08]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.7, y: 1.04, x: 0.4, h: 0.28, r: 0.52, front: 4.68, rear: [0.65, -0.65], king: 0.15, tail: 0.48 },
  frame(b, c) {
    frame(b, vovo.run, c);
    if (!c.bed) link(b, 1.3, 2.1, 1.08);
    b.both(() => {
      // estribo corrido entre os para-lamas
      b.use(S.paint, c.trim).box(0.42, 0.05, 1.46, 0.98, 0.69, 2.75, 0.02);
      b.fine(() => { b.use(S.rubber, 0x1a1b1d); for (let i = 0; i < 6; i++) b.box(0.03, 0.012, 1.3, 0.84 + i * 0.055, 0.719, 2.75, 0.004); });
      dark(b).box(0.04, 0.46, 1.4, 0.78, 0.92, 2.75, 0.01);
    });
  },
  cab(b, c) {
    b.mud = { y0: 0.55, y1: 1.4, k: 0.4 };
    vovoNose(b, c);
    b.both(() => b.at(0.8, 1.5, 5.16, () => roundLamp(b, c, 0.14, 'cromado', { kind: 'farol' })));
    b.warp = VW;
    const n = b.lo ? 3 : 9;
    const door: P2[] = rpoly([[2.62, 1.98, 0.08], [3.62, 1.95, 0.08], [3.42, 2.56, 0.14], [2.62, 2.62, 0.14]], 0.1, b.lo ? 2 : 6);
    hull(b, {
      sil: rpoly([[2.2, 1.08, 0.1], [3.84, 1.08, 0.08], [3.88, 1.88, 0.16], [3.6, 2.66, 0.26], [3.2, 2.92, 0.42], [2.62, 2.92, 0.4], [2.26, 2.6, 0.4], [2.2, 1.9, 0.3]], 0.12, n),
      hw: 1.0, r: 0.24, t: 0.05, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 3.0, left: [door], right: [door],
      open: [{ by: 'y', a: 2.0, b: 2.58, side: 'f', hx: 0.8 }, { by: 'y', a: 2.08, b: 2.5, side: 'b', hx: 0.5 }],
    });
    b.fine(() => {
      for (const s of [1, -1]) seam(b, 1.002, s, rpoly([[2.52, 1.2, 0.08], [3.74, 1.2, 0.12], [3.78, 1.85, 0.12], [3.5, 2.66, 0.16], [2.52, 2.72, 0.14]], 0.1, 6), 0.014);
    });
    b.warp = null;
    // coluna no meio do vidro
    chrome(b).bar([0, 1.96, 3.865], [0, 2.62, 3.64], 0.02, 8);
    b.both(() => {
      chrome(b).box(0.03, 0.035, 0.16, 1.03, 1.78, 2.72, 0.012);
      b.use(S.paint, c.trim).box(0.012, 0.07, 1.42, 1.002, 1.68, 3.0, 0.005);
      b.fine(() => { chrome(b).box(0.012, 0.012, 1.42, 1.006, 1.725, 3.0, 0.004).box(0.012, 0.012, 1.42, 1.006, 1.635, 3.0, 0.004); });
      b.use(S.iron, 0x1d1f22).bar([0.9, 1.3, 3.8], [0.6, 1.35, 3.9], 0.03, 8);
    });
    b.decals2('logo', 0.6, 0.3, 1.0035, 1.42, 2.98);
    b.fine(() => b.both(() => b.use(S.rubber, 0x101113).bar([0.5, 1.97, 3.8], [0.18, 2.2, 3.79], 0.008, 6)));
  },
  inside: (b) => { inner(b, 0.92, 1.14, 3.5, 0.42, 2.8); room(b, vovo.inner, 1.14, 2.8); },
  nose: vovoNose,
  sockets: {
    antena: { at: [0.9, 2.6, 3.5], both: true },
    buzina: { at: [0, 2.9, 2.95] },
    milha: { at: [0, 0.76, 0], w: 0.8, front: FV },
    parachoque: { at: [0, 0.46, 0], h: 0.3, len: 0.7, front: FV },
    defletor: { at: [0, 2.9, 2.75], w: 0.8, len: 0.8, h: 0.8, crown: 0.1 },
    escape: { at: [0.9, 1.2, 2.06], both: true, h: 2.3, len: 0.42 },
    tanque: { at: [0.88, 0.74, 1.62], both: true, len: 0.72, w: 0.3, h: 0.6 },
    saia: { at: [0, 0.36, 2.75], w: 1.2, len: 1.4, h: 0.3 },
    retrovisor: { at: [0.97, 2.2, 3.6], both: true, h: 0.6 },
    clima: { at: [0, 2.9, 2.75] },
    pala: { at: [0, 2.72, 0], w: 0.76, crown: 0.09, front: { hw: 1.0, z: 3.58, bow: 0.16, rc: 0.2, wrap: 0 } },
    grade: { at: [0, 0.92, 0], w: 0.3, h: 0.72, len: 1.2, front: { hw: 0.5, z: 5.87, bow: 0.12, rc: 0.1, wrap: 0 } },
    luzteto: { at: [0, 2.9, 3.18], w: 0.6, crown: 0.07, front: { hw: 1.0, z: 0, bow: 0.12, rc: 0.2, wrap: 0 } },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
  },
};

/* ------------------------------ caixote ------------------------------ */
const FC: Front = { hw: 1.22, z: 5.56, bow: 0.05, rc: 0.13, wrap: 0.4 };
const CWp = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 1.22);
  if (v.z > 5) v.z -= 0.05 * k ** 3 * clamp((v.z - 5) / 0.3, 0, 1);
  if (v.y > 3) v.y -= 0.05 * k * k * clamp((v.y - 3) / 0.2, 0, 1);
};
export const caixote: Chassis = {
  nome: 'Caixote',
  r: 0.52, front: 4.3, rear: [0.65, -0.65], xf: 1.03, xr: 0.93,
  eye: [0.56, 2.72, 4.2], steer: [0.56, 2.28, 4.78],
  inner: { w: 1.14, floor: 1.32, roof: 3.16, back: 3.08, dash: 5.0 },
  king: [0, 1.28, 0.35], hose: [0, 2.1, 2.98],
  hooks: { front: [[0.42, 0.6, 5.7], [-0.42, 0.6, 5.7]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.2, y: 1.08, x: 0.43, h: 0.3, r: 0.52, front: 4.3, rear: [0.65, -0.65], king: 0.35, tail: 0.48 },
  frame(b, c) {
    frame(b, caixote.run, c);
    if (!c.bed) link(b, 1.35, 2.65, 1.1);
    // saia da frente com quatro faróis em molduras quadradas
    b.use(S.paint, c.trim);
    sweep(b, FC, [[1.17, -0.02], [1.165, 0.006], [0.8, 0.012], [0.76, -0.01]], { two: 0.02 });
    b.both(() => {
      const q = along(FC, 0.47);
      b.at(q.x, 0.98, q.z + 0.012, () => {
        chrome(b).box(0.46, 0.24, 0.04, 0, 0, 0, 0.03);
        dark(b).box(0.42, 0.2, 0.02, 0, 0, 0.014, 0.02);
        for (const s of [1, -1]) b.at(s * 0.103, 0, 0.045, () => roundLamp(b, c, 0.082, 'cromado', { kind: 'farol' }));
      });
      b.light(K.amber, 0.45).box(0.1, 0.1, 0.03, 1.09, 0.98, 5.5, 0.012, 0, 0.5);
      arch(b, 4.3, 0.52, 0.64, 0.72, 1.2);
      steps(b, 1.17, [0.56, 0.86], 3.42, 0.46);
    });
  },
  cab(b, c) {
    b.mud = { y0: 0.8, y1: 1.6, k: 0.35 };
    b.warp = CWp;
    const q = b.lo ? 1 : 5;
    const door: P2[] = rpoly([[4.12, 2.18, 0.05], [5.3, 2.14, 0.06], [5.16, 2.92, 0.07], [4.12, 2.95, 0.05]], 0.06, q);
    const bunk: P2[] = rpoly([[3.32, 2.4], [3.78, 2.4], [3.78, 2.84], [3.32, 2.84]], 0.05, q);
    hull(b, {
      sil: rpoly([[3.0, 1.2, 0.05], [5.52, 1.18, 0.05], [5.56, 1.5, 0.1], [5.54, 2.16, 0.06], [5.32, 3.02, 0.12], [5.16, 3.18, 0.14], [3.12, 3.18, 0.1], [3.0, 3.04, 0.1]], 0.08, q),
      hw: 1.22, r: 0.09, t: 0.045, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 4.2, left: [door, bunk], right: [door, bunk],
      open: [{ by: 'y', a: 2.22, b: 2.94, side: 'f', hx: 1.09 }],
    });
    b.fine(() => { for (const s of [1, -1]) seam(b, 1.2215, s, rpoly([[4.02, 1.32], [5.4, 1.3], [5.44, 2.1], [5.22, 3.02], [4.02, 3.04]], 0.06, 4), 0.014); });
    b.warp = null;
    // coluna do meio, chapa frisada e faixa de detalhe
    b.use(S.paint, c.body).bar([0, 2.17, 5.535], [0, 3.0, 5.325], 0.03, 8);
    b.use([0.3, 0.92, 0.03, 0.05], 0xc9ced2);
    if (!b.far) for (let i = 0; i < (b.lo ? 3 : 7); i++) { const y = 1.3 + i * (b.lo ? 0.26 : 0.115); sweep(b, FC, [[y + 0.026, 0.0], [y + 0.013, 0.02], [y - 0.013, 0.02], [y - 0.026, 0.0]], { two: 0, s0: -0.86, s1: 0.86, n: 24 }); }
    b.both(() => {
      b.use(S.paint, c.trim).box(0.008, 0.2, 2.42, 1.222, 1.76, 4.24, 0.003);
      b.fine(() => { chrome(b).box(0.012, 0.018, 2.42, 1.223, 1.87, 4.24, 0.004).box(0.012, 0.018, 2.42, 1.223, 1.65, 4.24, 0.004); });
      dark(b).box(0.03, 0.05, 0.17, 1.235, 2.03, 4.22, 0.012);
      chrome(b).tube([[1.225, 1.45, 3.96], [1.285, 1.48, 3.96], [1.285, 2.5, 3.96], [1.225, 2.53, 3.96]], 0.014, 8, 4);
      b.fine(() => { b.use(S.rubber, 0x101113).bar([0.95, 2.2, 5.52], [0.28, 2.3, 5.52], 0.009, 6); });
    });
    b.decals2('logo', 0.6, 0.3, 1.2235, 1.46, 4.7);
  },
  inside: (b) => { inner(b, 1.12, 1.26, 5.0, 0.56, 4.1); room(b, caixote.inner, 1.26, 4.1); },
  sockets: {
    antena: { at: [1.1, 3.1, 4.9], both: true },
    buzina: { at: [0, 3.18, 4.7] },
    milha: { at: [0, 0.6, 0], w: 0.9, front: FC },
    parachoque: { at: [0, 0.44, 0], h: 0.32, len: 0.8, front: FC },
    defletor: { at: [0, 3.17, 4.4], w: 1.0, len: 1.15, h: 0.95, crown: 0.05 },
    escape: { at: [1.04, 1.4, 2.8], both: true, h: 2.3, len: 0.45 },
    tanque: { at: [0.9, 0.75, 2.24], both: true, len: 1.5, w: 0.31, h: 0.62 },
    saia: { at: [0, 0.4, 2.3], w: 1.235, len: 1.6, h: 0.72 },
    retrovisor: { at: [1.215, 2.55, 5.3], both: true, h: 0.8 },
    clima: { at: [0, 3.18, 4.2] },
    pala: { at: [0, 3.0, 0], w: 1.08, crown: 0.05, front: { ...FC, z: 5.31 } },
    grade: { at: [0, 1.36, 0], w: 0.56, h: 0.6, len: 1, front: { ...FC, z: 5.615 } },
    luzteto: { at: [0, 3.17, 5.08], w: 0.98, crown: 0.05, front: FC },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
  },
};

/* ------------------------------ gota ------------------------------ */
const FG: Front = { hw: 1.22, z: 6.16, bow: 0.42, rc: 0.3, wrap: 0.5 };
const GWp = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 1.22);
  if (v.z > 4.4) v.z -= 0.42 * k ** 3 * clamp((v.z - 4.4) / 1.4, 0, 1);
  if (v.y > 3.1) v.y -= 0.14 * k * k * clamp((v.y - 3.1) / 0.6, 0, 1);
  if (v.y > 2) v.x *= 1 - 0.055 * clamp((v.y - 2) / 1.8, 0, 1);
};
export const gota: Chassis = {
  nome: 'Gota',
  r: 0.52, front: 4.42, rear: [0.65, -0.65], xf: 1.04, xr: 0.93,
  eye: [0.5, 2.62, 4.3], steer: [0.5, 2.16, 4.88],
  inner: { w: 1.12, floor: 1.16, roof: 3.6, back: 2.72, dash: 5.1 },
  king: [0, 1.28, 0.35], hose: [0, 2.1, 2.6],
  hooks: { front: [[0.42, 0.5, 6.2], [-0.42, 0.5, 6.2]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.4, y: 1.0, x: 0.43, h: 0.28, r: 0.52, front: 4.42, rear: [0.65, -0.65], king: 0.35, tail: 0.48 },
  frame(b, c) {
    frame(b, gota.run, c);
    // caixa das baterias entre os eixos
    b.use(S.plastic, 0x1b1d20).box(2.2, 0.62, 1.5, 0, 0.66, 2.24, 0.06);
    b.both(() => {
      b.use(S.paint, c.body).box(0.05, 0.66, 2.42, 1.195, 0.72, 2.52, 0.03);
      b.use(S.paint, c.trim).box(0.012, 0.1, 2.3, 1.224, 0.52, 2.52, 0.004);
      b.light(0x59e0ff, 0.6).box(0.008, 0.014, 2.2, 1.2235, 0.62, 2.52, 0.003);
      arch(b, 4.42, 0.52, 0.65, 0.74, 1.225);
    });
    b.use(S.paint, c.body);
    sweep(b, FG, [[1.06, -0.03], [1.05, 0.0], [0.86, 0.012], [0.8, 0.0]], { two: 0.02, n: 50 });
  },
  cab(b, c) {
    b.mud = { y0: 0.6, y1: 1.3, k: 0.25 };
    b.warp = GWp;
    const q = b.lo ? 2 : 9;
    const win: P2[] = rpoly([[4.05, 1.98, 0.1], [5.52, 1.92, 0.12], [4.98, 2.86, 0.3], [4.05, 2.94, 0.16]], 0.1, q);
    hull(b, {
      sil: rpoly([[2.62, 1.04, 0.05], [3.86, 1.04, 0.02], [4.02, 1.15, 0.03], [4.82, 1.15, 0.03], [4.98, 1.03, 0.02], [5.96, 1.02, 0.12], [6.16, 1.3, 0.3], [5.96, 1.86, 0.6], [5.12, 3.1, 0.9], [4.2, 3.78, 0.9], [3.1, 4.0, 0.4], [2.62, 4.02, 0.06]], 0.1, q),
      hw: 1.22, r: 0.2, t: 0.05, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 4.0, left: [win], right: [win],
      open: [{ by: 'y', a: 1.92, b: 3.0, side: 'f', hx: 1.0 }],
    });
    b.fine(() => { for (const s of [1, -1]) seam(b, 1.2215, s, rpoly([[3.92, 1.22, 0.1], [5.0, 1.22, 0.2], [5.3, 1.7, 0.2], [5.1, 1.86, 0.1], [3.92, 1.92, 0.08]], 0.08, 6), 0.012); });
    b.warp = null;
    // risco de luz de lado a lado e faróis finos dentro da faixa escura
    dark(b);
    sweep(b, FG, [[1.5, -0.03], [1.49, -0.004], [1.36, 0.022], [1.3, 0.012], [1.29, -0.02]], { two: 0.01, n: 60, s0: -0.93, s1: 0.93 });
    b.light(0xf4fbff, 0.9);
    sweep(b, FG, [[1.462, 0.0], [1.456, 0.014], [1.44, 0.014], [1.434, 0.004]], { two: 0, n: 60, s0: -0.92, s1: 0.92 });
    b.both(() => {
      for (const s of [0.5, 0.58, 0.66]) {
        const p = along(FG, s);
        b.at(p.x + p.nx * 0.018, 1.36, p.z + p.nz * 0.018, () => { chrome(b).box(0.085, 0.062, 0.012, 0, 0, 0, 0.012); b.light(0xf4fbff, 0.8).box(0.066, 0.042, 0.01, 0, 0, 0.006, 0.01); }, 0, Math.atan2(p.nx, p.nz));
      }
      const p = along(FG, 0.58);
      c.lamps?.push({ kind: 'farol', p: b.mark(p.x, 1.36, p.z + 0.04), d: b.mark(0.08, -0.03, 1, 0), r: 0.12, color: 0xeef6ff });
      b.use(S.paint, c.trim).box(0.008, 0.05, 1.2, 1.222, 1.98, 3.28, 0.003);
      b.use(S.paint, c.body).box(0.04, 2.7, 0.22, 1.16, 2.45, 2.56, 0.016);
      steps(b, 1.2, [0.62], 3.5, 0.4);
      dark(b).box(0.012, 0.03, 0.2, 1.224, 1.78, 4.06, 0.005);
    });
    b.decals2('logo', 0.8, 0.4, 1.2235, 1.55, 3.3);
    b.fine(() => b.use(S.rubber, 0x101113).bar([0.75, 1.9, 5.72], [0.05, 1.96, 5.9], 0.009, 6));
  },
  inside: (b) => { inner(b, 1.1, 1.1, 5.1, 0.5, 4.2); room(b, gota.inner, 1.1, 4.2); },
  sockets: {
    antena: { at: [0.86, 3.72, 3.7], both: true },
    buzina: { at: [0, 3.92, 3.6] },
    milha: { at: [0, 0.64, 0], w: 0.86, front: FG },
    parachoque: { at: [0, 0.4, 0], h: 0.44, front: FG },
    defletor: { at: [0, 3.94, 3.5], w: 0.9, len: 0.8, h: 0.3, crown: 0.1 },
    escape: { at: [1.04, 1.4, 2.42], both: true, h: 2.4, len: 0.4 },
    tanque: { at: [0.9, 0.7, 2.2], both: true, len: 1.1, w: 0.24, h: 0.48 },
    saia: { at: [0, 0.34, 2.5], w: 1.245, len: 2.4, h: 0.6 },
    retrovisor: { at: [1.17, 2.42, 5.28], both: true, h: 0.62 },
    clima: { at: [0, 3.94, 3.4] },
    pala: { at: [0, 3.02, 0], w: 0.94, crown: 0.06, front: { hw: 1.22, z: 5.2, bow: 0.3, rc: 0.3, wrap: 0 } },
    grade: { at: [0, 0.98, 0], w: 0.5, h: 0.22, len: 0.9, front: { ...FG, z: 6.2 } },
    luzteto: { at: [0, 3.82, 4.05], w: 0.84, crown: 0.1, front: { ...FG, bow: 0.12 } },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
  },
};

/* ------------------------------ titã ------------------------------ */
const FT: Front = { hw: 1.25, z: 6.06, bow: 0.12, rc: 0.2, wrap: 0.34 };
const TWp = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 1.25);
  if (v.z > 5) v.z -= 0.17 * k ** 3 * clamp((v.z - 5) / 0.8, 0, 1);
  if (v.y > 3.2) v.y -= 0.1 * k * k * clamp((v.y - 3.2) / 0.6, 0, 1);
  if (v.y > 2.2) v.x *= 1 - 0.045 * clamp((v.y - 2.2) / 1.7, 0, 1);
};
/** ponto na frente: s −1..1 pela largura, y, saliência */
const face = (s: number, y: number, d = 0): P3 => {
  const q = along(FT, s);
  return [q.x + q.nx * d, y, q.z + q.nz * d];
};
const L0 = 0.47;
const L1 = 0.93;
const lampTop = (s: number) => 1.24 + 0.17 * clamp((s - L0) / (L1 - L0), 0, 1);
/** farol em cunha (lado +x): carcaça preta, dois canhões, risco de luz em L e vidro na frente */
function wedge(b: Mb, c: Ctx): void {
  // canto de dentro baixo, canto de fora subindo pela quina
  const bot = (s: number) => 0.928 + 0.07 * (s - L0) / (L1 - L0);
  const P = (u: number, v: number, d: number): P3 => { const s = L0 + (L1 - L0) * u; return face(s, bot(s) + (lampTop(s) - bot(s)) * v, d); };
  b.use(S.plastic, 0x07080a);
  b.surf((u, v) => P(v, 1 - u, -0.02), 2, b.lo ? 4 : 12, {});
  b.use(S.plastic, 0x15171a).tube([P(0, 0, 0.004), P(0.5, 0, 0.004), P(1, 0, 0.004), P(1, 0.5, 0.004), P(1, 1, 0.004), P(0.5, 1, 0.004), P(0, 1, 0.004), P(0, 0.5, 0.004), P(0, 0, 0.004)], 0.013, 6, 2);
  b.light(0xf6fbff, 0.75).tube([P(0.05, 0.88, 0.0), P(0.5, 0.88, 0.0), P(0.93, 0.88, 0.0), P(0.95, 0.5, 0.0), P(0.95, 0.16, 0.0)], 0.012, 6, 3);
  for (const [u, k] of [[0.2, 1], [0.47, 1.08]] as P2[]) {
    const p = P(u, 0.42, 0);
    const q = along(FT, L0 + (L1 - L0) * u);
    b.at(p[0], p[1], p[2], () => {
      b.use(S.chrome, 0xb9c0c6).lathe([[0.088 * k, 0.014], [0.094 * k, 0.004], [0.072 * k, -0.014]].reverse() as P2[], 'z', 0, 0, 0, b.lo ? 10 : 24);
      b.light(0xfff8ea, 0.95).lathe([[0.073 * k, -0.006], [0.05 * k, 0.014], [0, 0.024]].reverse() as P2[], 'z', 0, 0, 0, b.lo ? 10 : 24);
    }, 0, Math.atan2(q.nx, q.nz));
    c.lamps?.push({ kind: 'farol', p: b.mark(p[0], p[1], p[2] + 0.03), d: b.mark(0.06, -0.03, 1, 0), r: 0.105, color: 0xfff6e2 });
  }
  // luz de posição deitada na ponta que abraça a quina
  b.light(0xf2f8ff, 0.6);
  for (const u of [0.68, 0.76, 0.84]) b.tube([P(u, 0.24, 0), P(u + 0.015, 0.68, 0)], 0.012, 6, 1);
  b.light(K.amber, 0.4).tube([P(0.1, 0.1, 0.0), P(0.5, 0.1, 0.0), P(0.86, 0.1, 0.0)], 0.007, 6, 2);
  if (!b.far) b.glass(0xdfeaf2, 0.2).surf((u, v) => P(v, 1 - u, 0.008), 2, b.lo ? 4 : 12, {});
}
/** grade funda: caixa preta, tela atrás e lâminas largas em arco, com aro na cor do detalhe */
function deepGrille(b: Mb, c: Ctx, kind: string, f: Finish): void {
  const y0 = 0.94;
  const y1 = 1.94;
  const half = (y: number) => 0.3 + 0.2 * clamp((y - y0) / (y1 - y0), 0, 1) ** 0.8;
  b.use(S.plastic, 0x060708);
  b.surf((u, v) => { const y = y1 + (y0 - y1) * u; return face((v * 2 - 1) * half(y), y, -0.028); }, 6, b.lo ? 6 : 16, {});
  // aro
  const rim: P3[] = [];
  for (let i = 0; i <= 12; i++) rim.push(face((i / 6 - 1) * half(y0), y0, 0.012));
  for (let i = 1; i <= 6; i++) rim.push(face(half(y0 + ((y1 - y0) * i) / 6), y0 + ((y1 - y0) * i) / 6, 0.012));
  for (let i = 1; i <= 12; i++) rim.push(face((1 - i / 6) * half(y1), y1, 0.012));
  for (let i = 1; i <= 6; i++) rim.push(face(-half(y1 + ((y0 - y1) * i) / 6), y1 + ((y0 - y1) * i) / 6, 0.012));
  b.use(S.paint, c.trim).tube(rim, 0.018, b.lo ? 5 : 8, 1);
  if (!b.lo) {
    // tela em losangos lá no fundo
    b.use(S.plastic, 0x1c1e21);
    for (let i = -9; i <= 9; i++) for (const e of [1, -1]) {
      const pts: P3[] = [];
      for (let k = 0; k <= 8; k++) { const y = y0 + ((y1 - y0) * k) / 8; const s = i * 0.055 + e * (k / 8 - 0.5) * 0.5; if (Math.abs(s) < half(y) - 0.01) pts.push(face(s, y, -0.02)); }
      if (pts.length > 1) b.tube(pts, 0.0035, 4, 1);
    }
  }
  if (kind === 'colmeia') return;
  fin(b, f === 'preto' ? 'aco' : f, c);
  if (kind === 'barras') {
    const n = b.lo ? 7 : 15;
    for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * 2 - 1; b.tube([0, 0.33, 0.66, 1].map((k) => face(t * (half(y0 + (y1 - y0) * k) - 0.02), y0 + 0.03 + (y1 - y0 - 0.06) * k, 0.002)), 0.011, 6, 1); }
    return;
  }
  const n = b.far ? 3 : 5;
  for (let i = 0; i < n; i++) {
    const y = y0 + ((i + 0.62) * (y1 - y0)) / n;
    const w = half(y) - 0.012;
    // lâmina de perfil em asa, com vinco: a de cima some para dentro
    const pr: P2[] = [[0.045, -0.02], [0.05, 0.006], [0.02, 0.026], [-0.03, 0.02], [-0.042, -0.012]];
    b.surf((u, v) => { const s = (v * 2 - 1) * w; const [h, d] = pr[Math.round(u * 4)]; return face(s, y + h + 0.03 * (Math.abs(v * 2 - 1) ** 2), d); }, 4, b.lo ? 6 : 22, { two: 0.008, crease: 30 });
  }
}
export const tita: Chassis = {
  nome: 'Titã',
  r: 0.52, front: 4.36, rear: [0.65, -0.65], xf: 1.05, xr: 0.93,
  eye: [0.56, 2.86, 4.56], steer: [0.56, 2.33, 5.14],
  inner: { w: 1.18, floor: 1.32, roof: 3.8, back: 2.8, dash: 5.4 },
  king: [0, 1.28, 0.3], hose: [0, 2.1, 2.7],
  hooks: { front: [[0.42, 0.56, 6.14], [-0.42, 0.56, 6.14]], rear: [[0.3, 0.78, -1.5]] },
  run: { z0: -1.35, z1: 5.5, y: 1.06, x: 0.43, h: 0.3, r: 0.52, front: 4.36, rear: [0.65, -0.65], king: 0.3, tail: 0.48 },
  frame(b, c) {
    frame(b, tita.run, c);
    if (!c.bed) link(b, 1.3, 2.4, 1.08);
    b.both(() => {
      // caixa de roda preta, escada de três degraus à frente da roda e outra caixa atrás
      // para-lama inteiro, do para-choque ao tanque, com a escada embutida
      const R = 0.632;
      const cut: P2[] = [];
      const N = b.lo ? 8 : 24;
      for (let i = 0; i <= N; i++) { const a = Math.PI + 0.24 - ((Math.PI + 0.58) * i) / N; cut.push([4.36 + Math.cos(a) * R, 0.52 + Math.sin(a) * R]); }
      const pit = [[0.4, 0.6], [0.68, 0.88], [0.96, 1.13]] as P2[];
      const hole = (y0: number, y1: number) => rpoly([[5.075, y0], [5.425, y0], [5.425, y1], [5.075, y1]], 0.03, b.lo ? 1 : 4);
      b.use(S.paint, c.body).plate([[5.76, 0.31], [5.76, 0.9], [5.52, 0.93], [5.52, 1.285], [3.3, 1.285], [3.27, 1.24], [3.27, 0.37], ...cut], 0.034, 1.233, 0, 0, 0.012, pit.map(([p, q]) => hole(p, q)));
      arch(b, 4.36, 0.52, R - 0.006, 0.7, 1.268);
      // poço da escada e pisos de alumínio
      dark(b).box(0.03, 0.86, 0.42, 1.0, 0.77, 5.25, 0).box(0.24, 0.86, 0.02, 1.11, 0.77, 5.05, 0).box(0.24, 0.86, 0.02, 1.11, 0.77, 5.45, 0);
      for (const [p] of pit) {
        b.use([0.38, 0.85, 0.05, 0.1], 0xb3b8bc).box(0.225, 0.024, 0.36, 1.118, p + 0.004, 5.25, 0.006);
        b.fine(() => { b.use(S.rubber, 0x17181a); for (let i = 0; i < 6; i++) b.box(0.18, 0.008, 0.016, 1.12, p + 0.018, 5.12 + i * 0.052, 0.002); });
        dark(b).box(0.24, 0.05, 0.4, 1.1, p - 0.035, 5.25, 0);
      }
      dark(b).box(0.3, 0.6, 0.34, 1.06, 0.82, 3.5, 0.04);
      b.light(K.amber, 0.45).box(0.012, 0.045, 0.12, 1.252, 1.08, 3.44, 0.006);
      c.lamps?.push({ kind: 'marca', p: b.mark(1.29, 1.08, 3.44), d: b.mark(1, 0, 0, 0), r: 0.035, color: K.amber });
    });
  },
  cab(b, c) {
    b.mud = { y0: 0.6, y1: 1.4, k: 0.3 };
    b.warp = TWp;
    const q = b.lo ? 2 : 7;
    const door: P2[] = rpoly([[4.52, 2.2, 0.06], [5.7, 2.1, 0.08], [5.62, 3.02, 0.1], [4.52, 3.06, 0.07]], 0.08, q);
    const bunk: P2[] = rpoly([[3.0, 2.56], [3.72, 2.56], [3.66, 3.0], [3.06, 3.0]], 0.1, q);
    hull(b, {
      sil: rpoly([[2.72, 1.14, 0.05], [5.76, 1.14, 0.06], [5.93, 1.32, 0.1], [5.96, 2.2, 0.08], [5.84, 3.2, 0.14], [5.68, 3.56, 0.3], [5.1, 3.86, 0.5], [3.3, 3.98, 0.4], [2.72, 3.94, 0.12]], 0.09, q),
      hw: 1.25, r: 0.15, t: 0.05, color: c.body, inner: 0x4a453f, glass: 0x0c1215, glassA: b.lo ? 0.82 : 0.56, cz: 4.4, left: [door, bunk], right: [door, bunk],
      open: [{ by: 'y', a: 2.28, b: 3.12, side: 'f', hx: 1.1 }],
    });
    b.fine(() => {
      for (const s of [1, -1]) {
        seam(b, 1.2515, s, rpoly([[4.42, 1.31, 0.08], [5.78, 1.31, 0.08], [5.84, 2.05, 0.08], [5.72, 3.1, 0.12], [4.42, 3.14, 0.08]], 0.08, 6), 0.014);
        seam(b, 1.2515, s, rpoly([[2.96, 1.31], [4.24, 1.31], [4.24, 2.03], [2.96, 2.03]], 0.06, 5), 0.012);
      }
    });
    b.both(() => {
      // folhas estampadas da porta e do bagageiro, com borda dobrada
      b.use(S.paint, c.body).plate(rpoly([[4.48, 1.37, 0.07], [5.68, 1.37, 0.07], [5.72, 1.98, 0.06], [4.48, 2.03, 0.06]], 0.06, q), 0.034, 1.246, 0, 0, 0.014);
      b.plate(rpoly([[3.03, 1.38], [4.17, 1.38], [4.17, 1.96], [3.03, 1.96]], 0.06, q), 0.034, 1.246, 0, 0, 0.014);
      // vinco do ombro, da coluna à traseira
      const V: P2[] = [[2.215, -0.004], [2.17, 0.024], [2.15, 0.026], [2.085, -0.004]];
      b.surf((u, v) => { const [y, d] = V[Math.round(u * 3)]; const z = 5.74 - v * 2.94; const e = clamp((5.74 - z) / 0.3, 0, 1) * clamp((z - 2.8) / 0.2, 0, 1); return [1.25 + d * (d < 0 ? 1 : e), y, z]; }, 3, b.lo ? 6 : 24, { crease: 30 });
      // vinco alto que sobe para o teto e emenda da capota
      const A: P2[] = [[0.05, -0.004], [0.012, 0.016], [-0.02, -0.004]];
      b.surf((u, v) => { const [y, d] = A[Math.round(u * 2)]; const z = 5.3 - v * 2.5; return [1.25 + d * Math.sin(Math.min(1, v * 6) * Math.PI / 2), 3.3 + 0.06 * v + y, z]; }, 2, b.lo ? 5 : 16, { crease: 30 });
      b.fine(() => {
        b.use(S.rubber, 0x101113).tube([0, 1, 2, 3, 4].map((i) => [1.251, 3.44 + i * 0.012, 5.2 - i * 0.6] as P3), 0.004, 5, 1);
        // dobradiças
        for (const y of [1.52, 1.9]) dark(b).box(0.03, 0.1, 0.075, 1.262, y, 5.775, 0.01).cyl(0.012, 0.12, 'y', 1.278, y, 5.79, 10, 0.003);
        // fechos do bagageiro
        for (const z of [3.3, 3.9]) dark(b).box(0.012, 0.05, 0.13, 1.266, 1.88, z, 0.008).box(0.014, 0.024, 0.09, 1.274, 1.875, z, 0.006);
        // persiana de ar na coluna de trás
        dark(b).plate(rpoly([[2.8, 2.36], [2.93, 2.36], [2.93, 3.16], [2.8, 3.16]], 0.03, 4), 0.014, 1.248, 0, 0, 0.004);
        b.use(S.plastic, 0x24272b);
        for (let i = 0; i < 9; i++) b.box(0.014, 0.03, 0.1, 1.258, 2.42 + i * 0.085, 2.865, 0.004, 0, 0, 0.5);
      });
      // maçaneta: concha funda com aro e alça
      dark(b).plate(rpoly([[4.52, 1.81], [4.77, 1.81], [4.77, 1.93], [4.52, 1.93]], 0.05, q), 0.006, 1.2645, 0, 0, 0.002);
      b.fine(() => b.use(S.plastic, 0x25282c).tube([[1.267, 1.81, 4.57], [1.267, 1.81, 4.72], [1.267, 1.87, 4.775], [1.267, 1.93, 4.72], [1.267, 1.93, 4.57], [1.267, 1.87, 4.515], [1.267, 1.81, 4.57]], 0.006, 6, 4));
      b.use(S.paint, c.body).box(0.018, 0.03, 0.2, 1.284, 1.885, 4.645, 0.009);
      // defletor lateral: continua a cabine, fecha para dentro e termina em borracha
      const F: P2[] = [[1.246, 2.77], [1.256, 2.68], [1.256, 2.52], [1.246, 2.38], [1.232, 2.3]];
      b.surf((u, v) => { const [x, z] = F[Math.round(v * 4)]; const t = 3.74 - 0.34 * ((2.77 - z) / 0.47) ** 2; return [x, t + (1.2 - t) * u, z]; }, b.lo ? 3 : 10, 4, { two: 0.02, crease: 40 });
      b.use(S.rubber, 0x141517).tube([[1.225, 1.2, 2.295], [1.225, 2.2, 2.295], [1.225, 2.9, 2.295], [1.225, 3.39, 2.295]], 0.016, 6, 2);
    });
    b.warp = null;
    // testeira preta sob o vidro, rente à cabine nas quinas
    const flush = (q: number) => 1 - 0.8 * Math.abs(q) ** 8;
    b.use([0.2, 0, 0, 0.05], 0x0a0b0d);
    const T: P2[] = [[2.33, -0.13], [2.3, -0.02], [2.285, 0.008], [2.2, 0.02], [2.1, 0.022], [2.03, 0.016], [2.012, -0.02]];
    b.surf((u, v) => { const q = v * 2 - 1; const [y, d] = T[Math.round(u * 6)]; return face(q, y - (y < 2.15 ? 0.05 * (1 - Math.min(1, Math.abs(q) * 1.9)) : 0), d < 0 ? d : d * flush(q)); }, 6, b.lo ? 14 : 44, { two: 0.004, crease: 40 });
    b.both(() => {
      wedge(b, c);
      // painel pintado em volta da grade e do farol, com vinco que desce da testeira
      b.use(S.paint, c.body);
      const half = (y: number) => 0.3 + 0.2 * clamp((y - 0.94) / 1, 0, 1) ** 0.8 + 0.012;
      const lamp = (q: number) => lampTop(q) + 0.012;
      const skin = (q: number, y: number): P3 => face(q, y, (0.012 + 0.012 * Math.exp(-(((q - 0.62 - (y - 1.3) * 0.12) / 0.07) ** 2)) * clamp((y - 1.3) / 0.2, 0, 1)) * flush(q));
      const n = b.lo ? 4 : 12;
      const zone = (x0: (y: number) => number, x1: number, y0: (q: number) => number, y1: number) => b.surf((u, v) => { const g = y1 + (y0(x0(y1) + (x1 - x0(y1)) * v) - y1) * u; const q = x0(g) + (x1 - x0(g)) * v; return skin(q, y1 + (y0(q) - y1) * u); }, n, n + 4, { two: 0.02, crease: 50 });
      zone(half, 1, () => 1.44, 2.02);
      zone(() => L0 - 0.015, L1 + 0.015, lamp, 1.442);
      zone(half, L0 - 0.012, () => 0.9, 1.442);
      zone(() => L1 + 0.01, 1, () => 0.9, 1.442);
      // tomada de ar vertical na quina
      dark(b).surf((u, v) => face(0.905 + 0.05 * v, 1.94 - 0.52 * u, 0.004 + 0.012 * Math.sin(v * Math.PI)), b.lo ? 2 : 10, 5, { two: 0.004 });
      b.fine(() => { b.use(S.rubber, 0x101113).tube([face(0.44, 1.455, 0.0125), face(0.6, 1.455, 0.0125), face(0.8, 1.455, 0.0125), face(0.98, 1.455, 0.004)], 0.004, 5, 3); });
      // luzes de teto em cunha, encaixadas na testa
      b.at(0.8, 3.44, 5.69, () => {
        dark(b).box(0.3, 0.13, 0.05, 0, 0, 0, 0.03, 0, 0.12, -0.12);
        b.light(0xfff6e2, 0.45).box(0.24, 0.075, 0.03, 0, 0, 0.018, 0.02, 0, 0.12, -0.12);
      }, -0.42);
      c.lamps?.push({ kind: 'teto', p: b.mark(0.8, 3.44, 5.75), d: [0, 0, 1], r: 0.1, color: 0xfff6e2 });
      // aleta lateral, puxador, corrimão
      dark(b).tube([[1.24, 1.42, 5.56], [1.3, 1.46, 5.56], [1.3, 1.96, 5.54], [1.24, 2.0, 5.54]], 0.014, 8, 4);
      b.use(S.paint, c.trim).box(0.008, 0.026, 1.1, 1.265, 1.67, 3.6, 0.003);
      spot(b, c, 'portaE', 1.1, 0.6, 1.266, 1.68, 5.1, Math.PI / 2, 0, 0.08);
    });
    for (const x of [-0.42, -0.14, 0.14, 0.42]) b.at(x, 3.66, 5.56, () => marker(b, c, 0.1), -0.5);
    b.fine(() => {
      b.use(S.rubber, 0x101113);
      for (const [x0, x1] of [[0.98, 0.42], [0.3, -0.26], [-0.4, -0.94]] as P2[]) b.tube([[x0, 2.24, along(FT, 0.5 * x0).z + 0.012], [x0 - 0.12, 2.3, along(FT, 0.5 * x0).z - 0.004], [x1, 2.38, along(FT, 0.5 * x1).z - 0.02]], 0.008, 6, 3);
    });
    spot(b, c, 'brisa', 2.0, 0.17, 0, 3.05, 5.9, 0, -0.21, 0.1);
    spot(b, c, 'capo', 1.1, 0.24, 0, 2.1, 6.09, 0, 0, 0.06);
    b.decal('plate', 0.4, 0.14, 0, 0.62, 6.125, 0);
  },
  inside: (b) => { inner(b, 1.16, 1.55, 5.4, 0.56, 4.44); room(b, tita.inner, 1.55, 4.44, [5.32, 3.42]); },
  sockets: {
    antena: { at: [1.1, 3.5, 5.3], both: true },
    buzina: { at: [0, 3.96, 4.5] },
    milha: { at: [0, 0.6, 0], w: 0.98, front: FT },
    parachoque: { at: [0, 0.38, 0], h: 0.54, front: FT },
    defletor: { at: [0, 3.94, 4.3], w: 1.0, len: 1.2, h: 0.5, crown: 0.08 },
    escape: { at: [1.04, 1.5, 2.44], both: true, h: 2.5, len: 0.42 },
    tanque: { at: [0.9, 0.74, 2.28], both: true, len: 1.6, w: 0.32, h: 0.64 },
    saia: { at: [0, 0.4, 2.5], w: 1.245, len: 1.7, h: 0.72 },
    retrovisor: { at: [1.225, 2.72, 5.76], both: true },
    clima: { at: [0, 3.96, 4.3] },
    pala: { at: [0, 3.24, 0], w: 1.1, crown: 0.05, front: { ...FT, z: 5.82 } },
    grade: { at: [0, 0.94, 0], own: deepGrille },
    luzteto: { at: [0, 3.86, 5.0], w: 0.95, crown: 0.08, front: { ...FT, z: 0 } },
    paralama: { at: [0.95, 0, 0], w: 1, r: 0.52, axles: [0.65, -0.65] },
  },
};
