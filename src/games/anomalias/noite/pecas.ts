/* ============================================================
 *  NOITE — PEÇAS: móveis e objetos modelados (Mb), de frente para +z, com o pé em y = 0.
 * ============================================================ */
import type { Mb, P3 } from '../../../3d/model/mb';
import { rrect } from '../../../3d/model/mb';
import { sf } from './lugar';

const TAU = Math.PI * 2;
export const M = {
  aco: sf('metal', 0.42, 0.3),
  esmalte: sf('liso', 0.32, 0.45),
  tinta: sf('liso', 0.5, 0.5),
  plast: sf('liso', 0.55, 0.3),
  borracha: sf('liso', 0.85, 0.4),
  pano: sf('tecido', 0.6, 0.35),
  lencol: sf('tecido', 0.55, 0.12),
  pau: sf('madeira', 0.45, 0.3),
  louca: sf('liso', 0.14, 0.4),
  couro: sf('liso', 0.62, 0.3),
  oxido: sf('ferrugem', 0.6, 0.6),
};
const STEEL = 0xb9bfbe,
  DARK = 0x23272a;

const caster = (b: Mb, x: number, z: number, r = 0.055) => {
  b.use(M.borracha, 0x1c1d1f).cyl(r, 0.034, 'x', x, r, z, 14, 0.008);
  b.use(M.aco, STEEL).cyl(r * 0.45, 0.04, 'x', x, r, z, 8, 0.004);
  b.box(0.012, r * 1.5, 0.05, x + 0.026, r * 1.55, z, 0.004).box(0.012, r * 1.5, 0.05, x - 0.026, r * 1.55, z, 0.004);
  b.cyl(0.018, 0.05, 'y', x, r * 2.4, z, 8, 0.004);
};
/** pano que cai: superfície com dobras */
export function cloth(b: Mb, w: number, h: number, x: number, y: number, z: number, o: { fold?: number; n?: number; ry?: number; seed?: number; rag?: number } = {}): void {
  const f = o.fold ?? 0.03,
    n = o.n ?? 7,
    s = o.seed ?? 1;
  b.at(x, y, z, () =>
    b.surf(
      (u, v) => {
        const k = 0.35 + 0.65 * v;
        const rag = v === 1 ? (o.rag ?? 0) * (Math.sin(u * 41 + s) * 0.5 + Math.sin(u * 17 + s * 2) * 0.5) : 0;
        return [(u - 0.5) * w * (1 - 0.04 * v), -v * h + rag, (Math.sin(u * n * TAU + s + v * 0.7) * f + Math.sin(u * n * 0.43 * TAU + s * 3) * f * 0.7) * k];
      },
      Math.max(10, n * 6),
      7,
      { two: 0.006 },
    ), 0, o.ry ?? 0, 0);
}

export function cama(b: Mb, cor = 0x8fb3a8): void {
  const L = 1.96,
    W = 0.92;
  b.use(M.esmalte, 0xd6dbd4);
  b.box(W, 0.05, L, 0, 0.46, 0, 0.012);
  for (const sx of [-1, 1]) {
    b.box(0.05, 0.07, L, sx * (W / 2 - 0.01), 0.42, 0, 0.012);
    for (const sz of [-1, 1]) {
      b.use(M.esmalte, 0xd6dbd4).cyl(0.022, 0.3, 'y', sx * (W / 2 - 0.05), 0.27, sz * (L / 2 - 0.12), 10);
      caster(b, sx * (W / 2 - 0.05), sz * (L / 2 - 0.12));
    }
    // grade lateral
    b.use(M.aco, STEEL);
    const z0 = -0.72,
      z1 = 0.28,
      y0 = 0.56,
      y1 = 0.92,
      x = sx * (W / 2 + 0.025);
    b.tube([[x, y0, z0], [x, y1 - 0.06, z0], [x, y1, z0 + 0.07], [x, y1, z1 - 0.07], [x, y1 - 0.06, z1], [x, y0, z1]], 0.013, 8, 4);
    for (let i = 1; i < 6; i++) b.bar([x, y0, z0 + (i * (z1 - z0)) / 6], [x, y1, z0 + (i * (z1 - z0)) / 6], 0.007, 6);
    b.bar([x, y0, z0], [x, y0, z1], 0.012, 6);
  }
  // cabeceira e peseira
  for (const [z, h] of [[-L / 2 - 0.02, 1.12], [L / 2 + 0.02, 0.86]] as const) {
    b.use(M.aco, STEEL).tube([[-W / 2, 0.12, z], [-W / 2, h - 0.1, z], [-W / 2 + 0.1, h, z], [W / 2 - 0.1, h, z], [W / 2, h - 0.1, z], [W / 2, 0.12, z]], 0.018, 10, 5);
    b.use(M.plast, cor).face(rrect(0, 0, W - 0.12, h - 0.62, 0.06), 0.026, 0, (h + 0.5) / 2 - 0.02, z, 0.008);
  }
  // colchão, lençol esticado com sobra e travesseiro amassado
  b.use(M.lencol, 0xe9ebe6).box(W - 0.05, 0.15, L - 0.06, 0, 0.56, 0, 0.05);
  b.use(M.pano, cor).surf((u, v) => {
    const x = (u - 0.5) * 1.18;
    const ov = Math.max(0, Math.abs(x) - 0.435);
    const z = -0.36 + v * 1.32;
    const w = Math.sin(z * 9 + x * 5) * 0.006 + Math.sin(z * 21 - x * 13) * 0.003;
    return [Math.sign(x) * Math.min(0.445 + ov * 0.12, Math.abs(x)) + (ov > 0 ? Math.sin(z * 14) * 0.012 * Math.sign(x) : 0), 0.65 - ov * 1.7 + w, z];
  }, 22, 26, { two: 0.012 });
  b.use(M.lencol, 0xf2f2ee).box(W - 0.02, 0.022, 0.24, 0, 0.665, -0.28, 0.01);
  b.surf((u, v) => {
    const a = u * 2 - 1,
      c = v * 2 - 1;
    const e = (1 - a ** 6) * (1 - c ** 6);
    return [a * 0.29, 0.65 + e * (0.085 - 0.03 * Math.exp(-(a * a + c * c) * 6)) + Math.sin(a * 9 + c * 4) * 0.004, -0.72 + c * 0.18];
  }, 14, 10);
}
export function maca(b: Mb): void {
  b.use(M.aco, STEEL);
  for (const sz of [-1, 1]) {
    b.tube([[-0.26, 0.13, sz * 0.72], [-0.24, 0.72, sz * 0.6], [0.24, 0.72, sz * 0.6], [0.26, 0.13, sz * 0.72]], 0.016, 8, 3);
    for (const sx of [-1, 1]) caster(b, sx * 0.26, sz * 0.74, 0.065);
  }
  b.bar([0.25, 0.3, -0.7], [0.25, 0.3, 0.7], 0.012).bar([-0.25, 0.3, -0.7], [-0.25, 0.3, 0.7], 0.012);
  b.box(0.5, 0.02, 1.2, 0, 0.29, 0, 0.006);
  b.tube([[-0.31, 0.76, -0.95], [-0.31, 0.76, 0.95], [0.31, 0.76, 0.95], [0.31, 0.76, -0.95], [-0.31, 0.76, -0.95]], 0.015, 8, 3);
  b.use(M.couro, 0x2c3a3c).box(0.58, 0.09, 1.86, 0, 0.82, 0, 0.035);
  b.use(M.lencol, 0xdfe2da);
  b.surf((u, v) => {
    const x = (u - 0.5) * 1.1,
      z = (v - 0.5) * 1.7;
    const ov = Math.max(0, Math.abs(x) - 0.3);
    return [Math.sign(x) * Math.min(0.305 + ov * 0.12, Math.abs(x)) + (ov > 0 ? Math.sin(z * 12 + 1) * 0.02 * Math.sign(x) * ov * 4 : 0), 0.874 - ov * 1.9 + Math.sin(z * 11 + x * 7) * 0.004, z];
  }, 20, 22, { two: 0.008 });
  b.box(0.4, 0.07, 0.26, 0, 0.9, -0.7, 0.032);
}
export function cadeiraRodas(b: Mb): void {
  for (const s of [-1, 1]) {
    const x = s * 0.27;
    b.use(M.borracha, 0x1a1b1d).at(x + s * 0.045, 0.3, -0.06, () => b.lathe([[0.272, -0.014], [0.3, -0.014], [0.305, 0], [0.3, 0.014], [0.272, 0.014], [0.272, -0.014]], 'x', 0, 0, 0, 36));
    b.use(M.aco, STEEL).at(x + s * 0.045, 0.3, -0.06, () => {
      b.lathe([[0.262, -0.01], [0.273, -0.01], [0.273, 0.01], [0.262, 0.01], [0.262, -0.01]], 'x', 0, 0, 0, 30);
      b.lathe([[0.244, 0.034 * s], [0.252, 0.026 * s], [0.26, 0.034 * s], [0.252, 0.042 * s], [0.244, 0.034 * s]], 'x', 0, 0, 0, 30);
      b.cyl(0.026, 0.05, 'x', 0, 0, 0, 12);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        b.bar([0, Math.cos(a) * 0.02, Math.sin(a) * 0.02], [0, Math.cos(a + 0.12) * 0.265, Math.sin(a + 0.12) * 0.265], 0.0022, 4);
      }
    });
    caster(b, x, 0.36, 0.075);
    b.use(M.aco, STEEL);
    b.tube([[x, 0.98, -0.42], [x, 0.94, -0.3], [x, 0.5, -0.24], [x, 0.24, -0.2]], 0.013, 8, 4);
    b.tube([[x, 0.74, -0.27], [x, 0.74, 0.14], [x, 0.68, 0.2], [x, 0.48, 0.24], [x, 0.16, 0.44]], 0.013, 8, 4);
    b.bar([x, 0.48, -0.24], [x, 0.48, 0.24], 0.012).bar([x, 0.24, -0.2], [x, 0.24, 0.28], 0.011);
    b.use(M.couro, DARK).box(0.05, 0.03, 0.28, x, 0.765, -0.02, 0.012).cyl(0.019, 0.1, 'z', x, 0.985, -0.46, 10);
    b.use(M.plast, 0x3a4144).box(0.15, 0.018, 0.13, x - s * 0.09, 0.13, 0.5, 0.008);
  }
  b.use(M.aco, STEEL).bar([-0.27, 0.46, -0.05], [0.27, 0.24, -0.05], 0.011).bar([0.27, 0.46, -0.05], [-0.27, 0.24, -0.05], 0.011);
  b.use(M.couro, 0x24353b);
  b.surf((u, v) => [(u - 0.5) * 0.52, 0.5 - Math.sin(u * Math.PI) * 0.035, -0.22 + v * 0.44], 8, 3, { two: 0.02 });
  b.surf((u, v) => [(u - 0.5) * 0.52, 0.56 + v * 0.36, -0.265 - v * 0.05 - Math.sin(u * Math.PI) * 0.04], 8, 3, { two: 0.018 });
}
export function soro(b: Mb, h = 1.85): void {
  b.use(M.aco, STEEL);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    b.tube([[0, 0.13, 0], [Math.cos(a) * 0.12, 0.12, Math.sin(a) * 0.12], [Math.cos(a) * 0.28, 0.09, Math.sin(a) * 0.28]], 0.013, 6, 3);
    caster(b, Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0.032);
  }
  b.cyl(0.013, h - 0.1, 'y', 0, h / 2 + 0.05, 0, 10).cyl(0.022, 0.05, 'y', 0, 1.02, 0, 10);
  b.tube([[-0.14, h - 0.05, 0], [-0.13, h - 0.08, 0], [-0.06, h - 0.02, 0], [0, h, 0], [0.06, h - 0.02, 0], [0.13, h - 0.08, 0], [0.14, h - 0.05, 0]], 0.006, 6, 4);
  b.use(sf('liso', 0.12, 0), 0xb9c8c4).face(rrect(0, 0, 0.13, 0.22, 0.03), 0.045, 0.13, h - 0.22, 0, 0.02);
  b.use(M.plast, 0x6fa7b0).box(0.09, 0.07, 0.048, 0.13, h - 0.22, 0, 0.006);
  b.use(sf('liso', 0.12, 0), 0x9fb0ac).tube([[0.13, h - 0.33, 0], [0.13, h - 0.5, 0.02], [0.09, h - 0.85, 0.06], [0.12, h - 1.1, 0.02], [0.02, 1.02, 0.02]], 0.0045, 6, 5);
  b.use(M.plast, 0xe2e4de).box(0.11, 0.19, 0.09, 0, 1.12, 0.06, 0.018).use(M.plast, 0x1f2a24).box(0.08, 0.05, 0.004, 0, 1.17, 0.106, 0.001);
}
/** banco de sala de espera: n assentos de concha numa viga */
export function banco(b: Mb, n = 3, cor = 0x2f6f73): void {
  const w = 0.54;
  b.use(M.aco, 0x7c8482).box(n * w, 0.05, 0.06, 0, 0.36, 0, 0.01);
  for (const s of [-1, 1]) {
    const x = s * (n * w * 0.5 - 0.22);
    b.bar([x, 0.36, 0], [x, 0.03, 0], 0.022, 8).tube([[x, 0.02, -0.26], [x, 0.05, 0], [x, 0.02, 0.26]], 0.02, 8, 4);
  }
  for (let i = 0; i < n; i++) concha(b, (i - (n - 1) / 2) * w, cor);
}
export function concha(b: Mb, x: number, cor: number): void {
  b.use(sf('liso', 0.42, 0.4), cor).surf((u, v) => {
    const a = (u - 0.5) * 2;
    const t = v * 2.05;
    const z = t < 0.95 ? 0.24 - t * 0.4 : -0.14 - (t - 0.95) * 0.13;
    const y = t < 0.8 ? 0.42 - 0.03 * Math.sin(t * 2) : 0.41 + Math.max(0, t - 0.86) * 0.4;
    const e = a * a;
    const wd = 0.235 * (1 - 0.16 * Math.max(0, v - 0.55) - 0.35 * Math.max(0, v - 0.88));
    return [x + a * wd, y + e * 0.045 * (t < 0.95 ? 1 : 0.2), z + (t > 0.9 ? e * 0.05 : 0)];
  }, 10, 14, { two: 0.012 });
}
export function vaso(b: Mb, seco = false): void {
  b.use(sf('cimento', 0.5, 0.5), 0x9a6b52).lathe([[0, 0.01], [0.14, 0.01], [0.17, 0.1], [0.2, 0.33], [0.22, 0.34], [0.22, 0.38], [0.19, 0.38], [0.18, 0.34], [0, 0.33]], 'y', 0, 0, 0, 20);
  b.use(M.borracha, 0x1b130d).cyl(0.18, 0.02, 'y', 0, 0.335, 0, 16, 0.004);
  const c = seco ? 0x3a2c1c : 0x3f6b34;
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      l = 0.55 + ((i * 37) % 10) * 0.045,
      ln = seco ? 0.75 : 0.36 + (i % 4) * 0.09;
    b.use(sf('liso', 0.4, 0.2), i % 3 ? c : seco ? 0x4a3820 : 0x55823f);
    b.surf((u, v) => {
      const t = v;
      const wd = (seco ? 0.018 : 0.05) * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.94 + 0.12) * (u - 0.5) * 2;
      const r = Math.sin(t * 1.5) * ln * l;
      const y = 0.36 + t * l - (seco ? 1.1 : 0.55) * t * t * ln;
      return [Math.cos(a) * r - Math.sin(a) * wd, y + Math.abs(u - 0.5) * 0.02, Math.sin(a) * r + Math.cos(a) * wd];
    }, 2, 8, { two: 0.003 });
  }
}
export function extintor(b: Mb, cor = 0xb3201c): void {
  b.use(M.esmalte, cor).lathe([[0, 0.02], [0.07, 0.02], [0.08, 0.04], [0.08, 0.36], [0.065, 0.42], [0.03, 0.45], [0.03, 0.48], [0, 0.48]], 'y', 0, 0, 0, 18);
  b.use(M.aco, 0x3a3d3e).cyl(0.022, 0.06, 'y', 0, 0.5, 0, 10).box(0.03, 0.02, 0.15, 0, 0.54, 0.03, 0.005).box(0.03, 0.016, 0.13, 0, 0.575, 0.035, 0.005, -0.25);
  b.use(M.borracha, 0x15161a).tube([[0, 0.5, 0.02], [0.07, 0.47, 0.05], [0.1, 0.32, 0.03], [0.095, 0.16, 0.03]], 0.011, 8, 4).cyl(0.018, 0.09, 'y', 0.095, 0.13, 0.03, 10, 0.004, 0.026);
  b.use(M.plast, 0xe9e6d8).box(0.1, 0.15, 0.004, 0, 0.23, 0.08, 0.002);
}
/** folha de porta: dobradiça em x = 0, a folha vai para +x. h x w. visor e chapa de chute */
export function porta(b: Mb, w = 0.96, h = 2.08, cor = 0x4f7f78, visor = true): void {
  b.use(sf('liso', 0.5, 0.75), cor);
  const W = w - 0.012,
    H = h - 0.02,
    vx = w * 0.7,
    vy = h * 0.74;
  if (visor) {
    const l = vx - 0.085,
      r = vx + 0.085,
      lo = vy - 0.25,
      hi = vy + 0.25;
    b.box(l - 0.006, H, 0.045, (l + 0.006) / 2, h / 2, 0.008, 0.003).box(W + 0.006 - r, H, 0.045, (W + 0.006 + r) / 2, h / 2, 0.008, 0.003);
    b.box(0.17, lo - 0.01, 0.045, vx, (lo + 0.01) / 2, 0.008, 0.001).box(0.17, H + 0.01 - hi, 0.045, vx, (H + 0.01 + hi) / 2, 0.008, 0.001);
  } else b.box(W, H, 0.045, w / 2, h / 2, 0.008, 0.003);
  for (const s of [-1, 1]) {
    b.use(M.aco, 0x9ba19f).box(w - 0.1, 0.24, 0.003, w / 2, 0.17, s * 0.0245, 0.001);
    b.box(0.06, 0.16, 0.006, w - 0.09, 1.02, s * 0.025, 0.002).tube([[w - 0.09, 1.04, s * 0.03], [w - 0.09, 1.04, s * 0.07], [w - 0.12, 1.04, s * 0.078], [w - 0.2, 1.035, s * 0.075]], 0.0095, 8, 4);
    if (visor) {
      b.use(M.aco, 0x80878a);
      const x = w * 0.7,
        y = h * 0.74;
      b.box(0.21, 0.022, 0.01, x, y + 0.258, s * 0.026, 0.003).box(0.21, 0.022, 0.01, x, y - 0.258, s * 0.026, 0.003).box(0.022, 0.52, 0.01, x - 0.094, y, s * 0.026, 0.003).box(0.022, 0.52, 0.01, x + 0.094, y, s * 0.026, 0.003);
    }
  }
  if (visor) b.use(sf('liso', 0.06, 0), 0x0d1416).box(0.17, 0.5, 0.006, w * 0.7, h * 0.74 + 0.008, 0, 0.001);
  b.use(M.aco, 0x8a8f8e);
  for (const y of [0.25, 1.05, 1.85]) b.cyl(0.011, 0.1, 'y', 0.002, y, 0.026, 8);
}
/** calha fluorescente no forro; `g` = brilho da lâmpada */
export function calha(b: Mb, x: number, y: number, z: number, g: number, col = 0xdfeeff, ry = 0): void {
  b.at(x, y, z, () => {
    b.use(M.esmalte, 0xd8dad4).box(0.34, 0.05, 1.26, 0, -0.025, 0, 0.01).box(0.3, 0.012, 1.22, 0, -0.052, 0, 0.004);
    b.use(M.aco, 0xc9ccc6);
    for (let i = -8; i <= 8; i++) b.box(0.29, 0.03, 0.004, 0, -0.072, i * 0.07, 0.001);
    b.use(M.plast, col, g);
    for (const s of [-1, 1]) b.cyl(0.013, 1.16, 'z', s * 0.075, -0.066, 0, 8, 0.004);
  }, 0, ry, 0);
}
export function mesaPosto(b: Mb): void {
  // balcão em L do posto de enfermagem
  b.use(sf('madeira', 0.4, 0.4), 0x9c8468).box(3.0, 0.05, 0.7, 0, 1.04, 0.02, 0.014);
  b.use(sf('parede', 0.45, 0.6), 0x5d8c86).box(2.9, 1.0, 0.09, 0, 0.51, 0.24, 0.01);
  b.use(sf('madeira', 0.4, 0.4), 0x7e6a52);
  for (let i = -3; i <= 3; i++) b.box(0.05, 0.9, 0.02, i * 0.44, 0.53, 0.295, 0.006);
  b.use(M.aco, 0x8b908f).box(2.9, 0.09, 0.012, 0, 0.06, 0.292, 0.003);
  b.use(sf('parede', 0.5, 0.6), 0x6b7f7a).box(0.05, 1.0, 0.6, -1.47, 0.5, -0.05, 0.008).box(0.05, 1.0, 0.6, 1.47, 0.5, -0.05, 0.008);
  b.use(sf('madeira', 0.4, 0.4), 0x9c8468).box(2.9, 0.035, 0.6, 0, 0.74, -0.18, 0.01);
}
export function monitor(b: Mb, g: number): void {
  b.use(M.plast, 0x9d9a8c).box(0.42, 0.34, 0.06, 0, 0.32, 0.12, 0.014);
  b.loft([[[-0.2, 0.16, 0.1], [0.2, 0.16, 0.1], [0.2, 0.48, 0.1], [-0.2, 0.48, 0.1]], [[-0.13, 0.19, -0.22], [0.13, 0.19, -0.22], [0.13, 0.42, -0.22], [-0.13, 0.42, -0.22]]] as P3[][]);
  b.box(0.26, 0.04, 0.24, 0, 0.02, 0, 0.012).cyl(0.06, 0.12, 'y', 0, 0.1, 0, 12);
  b.use(sf('liso', 0.1, 0), 0x16302a, g).box(0.34, 0.25, 0.01, 0, 0.33, 0.151, 0.004);
}
export function radio(b: Mb, g: number): void {
  b.use(M.pau, 0x6a4526).box(0.36, 0.22, 0.13, 0, 0.11, 0, 0.02);
  b.use(M.pano, 0x8b7a55).box(0.18, 0.16, 0.01, -0.07, 0.11, 0.066, 0.004);
  b.use(M.plast, 0xd98b2e, g).box(0.12, 0.045, 0.008, 0.1, 0.155, 0.066, 0.002);
  b.use(M.aco, STEEL).cyl(0.02, 0.025, 'z', 0.075, 0.07, 0.075, 14).cyl(0.02, 0.025, 'z', 0.13, 0.07, 0.075, 14).bar([0.15, 0.22, -0.04], [0.26, 0.62, -0.06], 0.003, 5);
}
export function telefone(b: Mb): void {
  b.use(M.plast, 0x8f2f2a);
  b.loft([[[-0.11, 0, 0.1], [0.11, 0, 0.1], [0.11, 0.03, 0.1], [-0.11, 0.03, 0.1]], [[-0.11, 0, -0.1], [0.11, 0, -0.1], [0.08, 0.1, -0.08], [-0.08, 0.1, -0.08]]] as P3[][]);
  b.use(M.plast, 0xe6e2d2).at(0, 0.066, 0.03, () => b.cyl(0.055, 0.012, 'y', 0, 0, 0, 20), 0.34);
}
export function gancho(b: Mb): void {
  b.use(M.plast, 0x8f2f2a).tube([[-0.11, 0.0, 0], [-0.08, 0.035, 0], [0.08, 0.035, 0], [0.11, 0.0, 0]], 0.019, 10, 4).cyl(0.032, 0.035, 'y', -0.11, -0.012, 0, 14, 0.008).cyl(0.032, 0.035, 'y', 0.11, -0.012, 0, 14, 0.008);
}
export function lixeira(b: Mb, cor = 0xb9bfbe): void {
  b.use(M.aco, cor).lathe([[0, 0.01], [0.13, 0.01], [0.15, 0.04], [0.16, 0.46], [0.17, 0.47], [0.12, 0.56], [0, 0.58]], 'y', 0, 0, 0, 22);
  b.use(M.borracha, 0x202324).box(0.07, 0.02, 0.08, 0, 0.03, 0.17, 0.008);
}
export function armario(b: Mb, w = 0.9, h = 1.85, cor = 0xb7bdb0): void {
  b.use(sf('parede', 0.4, 0.55), cor).box(w, h - 0.08, 0.42, 0, h / 2 + 0.04, 0, 0.01);
  b.use(M.borracha, 0x24282a).box(w - 0.06, 0.08, 0.36, 0, 0.04, -0.01, 0.004);
  for (const s of [-1, 1]) {
    b.use(sf('parede', 0.4, 0.5), cor).box(w / 2 - 0.012, h - 0.12, 0.018, (s * w) / 4, h / 2 + 0.04, 0.218, 0.006);
    b.use(M.aco, 0x7f8584).box(0.014, 0.16, 0.02, s * 0.03, h * 0.55, 0.235, 0.005);
    b.use(M.borracha, 0x2b2f30);
    for (let i = 0; i < 5; i++) b.box(w / 2 - 0.16, 0.008, 0.004, (s * w) / 4, h - 0.16 - i * 0.03, 0.228, 0.001);
  }
}
export function criado(b: Mb): void {
  b.use(sf('madeira', 0.42, 0.35), 0xa38a6a).box(0.46, 0.03, 0.42, 0, 0.72, 0, 0.01).box(0.42, 0.62, 0.38, 0, 0.4, 0, 0.008);
  b.use(sf('madeira', 0.42, 0.35), 0xb59a78).box(0.38, 0.17, 0.016, 0, 0.6, 0.195, 0.005).box(0.38, 0.36, 0.016, 0, 0.31, 0.195, 0.005);
  b.use(M.aco, STEEL).bar([-0.05, 0.6, 0.215], [0.05, 0.6, 0.215], 0.006).bar([0.14, 0.38, 0.215], [0.14, 0.28, 0.215], 0.006);
  for (const s of [-1, 1]) caster(b, s * 0.17, 0.12, 0.03), caster(b, s * 0.17, -0.12, 0.03);
}
export function abajur(b: Mb, g: number, cor = 0xffd9a0): void {
  b.use(M.louca, 0x8aa0a8).lathe([[0, 0], [0.07, 0], [0.075, 0.015], [0.03, 0.04], [0.045, 0.1], [0.05, 0.14], [0.02, 0.19], [0.012, 0.24], [0, 0.24]], 'y', 0, 0, 0, 18);
  b.use(M.pano, cor, g).lathe([[0.075, 0.38], [0.13, 0.2], [0.126, 0.2], [0.072, 0.378]], 'y', 0, 0, 0, 22);
}
export function pia(b: Mb): void {
  b.use(M.louca, 0xe8e9e2).loft([[[-0.27, 0.72, 0.42], [0.27, 0.72, 0.42], [0.29, 0.84, 0.45], [-0.29, 0.84, 0.45]], [[-0.29, 0.7, 0.02], [0.29, 0.7, 0.02], [0.3, 0.86, 0.02], [-0.3, 0.86, 0.02]]] as P3[][]);
  b.use(M.louca, 0xb9bdb6).at(0, 0.846, 0.24, () => b.surf((u, v) => [Math.cos(u * TAU) * 0.21 * v, -0.0 - (1 - v * v) * 0.0 + 0.002 - (1 - v) * 0.001, Math.sin(u * TAU) * 0.14 * v], 20, 3));
  b.use(sf('liso', 0.1, 0.2), 0x2a3230).cyl(0.02, 0.004, 'y', 0, 0.852, 0.24, 12, 0.001);
  b.use(M.louca, 0xdcded6).lathe([[0, 0], [0.11, 0], [0.09, 0.08], [0.065, 0.3], [0.08, 0.72]], 'y', 0, 0, 0.15, 14);
  b.use(M.aco, STEEL).tube([[0, 0.86, 0.06], [0, 1.0, 0.06], [0, 1.04, 0.1], [0, 1.03, 0.18], [0, 0.98, 0.2]], 0.012, 10, 5);
  for (const s of [-1, 1]) b.cyl(0.02, 0.05, 'y', s * 0.09, 0.885, 0.06, 10).box(0.07, 0.012, 0.014, s * 0.09, 0.915, 0.06, 0.004, 0, 0.5 * s);
  b.use(M.oxido, 0x7c6a58).tube([[0, 0.7, 0.2], [0, 0.55, 0.2], [0, 0.5, 0.12], [0, 0.5, -0.02]], 0.02, 8, 4);
}
export function privada(b: Mb): void {
  b.use(M.louca, 0xe4e6df).lathe([[0, 0], [0.13, 0], [0.12, 0.05], [0.09, 0.14], [0.12, 0.28], [0.19, 0.38], [0.2, 0.41], [0.15, 0.41], [0.1, 0.34], [0, 0.3]], 'y', 0, 0, 0.3, 24);
  b.box(0.4, 0.34, 0.17, 0, 0.6, 0.09, 0.03).box(0.42, 0.035, 0.19, 0, 0.785, 0.09, 0.012).box(0.2, 0.3, 0.2, 0, 0.25, 0.12, 0.03);
  b.use(M.plast, 0x3d4344).at(0, 0.42, 0.3, () => b.lathe([[0.12, 0], [0.2, 0], [0.2, 0.02], [0.12, 0.02], [0.12, 0]], 'y', 0, 0, 0, 26));
}
export function raioX(b: Mb): void {
  // mesa, coluna e canhão articulado
  b.use(M.esmalte, 0x8f968f).box(0.62, 0.12, 1.95, 0, 0.74, 0, 0.03).box(0.4, 0.68, 0.7, 0, 0.35, 0, 0.03);
  b.use(M.couro, 0x1f2c30).box(0.56, 0.04, 1.86, 0, 0.82, 0, 0.018);
  b.use(M.aco, 0xa9afad).box(0.14, 2.5, 0.12, -0.72, 1.28, -0.2, 0.012).box(0.5, 0.05, 0.4, -0.72, 0.03, -0.2, 0.01);
  b.use(M.esmalte, 0x9aa19a).box(0.2, 0.3, 0.24, -0.68, 1.72, -0.2, 0.03).box(0.62, 0.11, 0.12, -0.36, 1.76, -0.2, 0.02);
  b.box(0.3, 0.24, 0.42, 0.02, 1.74, -0.2, 0.05).cyl(0.12, 0.2, 'y', 0.02, 1.56, -0.2, 20, 0.02, 0.09);
  b.use(sf('liso', 0.08, 0), 0x0b1012).cyl(0.075, 0.01, 'y', 0.02, 1.455, -0.2, 18, 0.002);
  b.use(M.borracha, 0x16181a).tube([[0.02, 1.86, -0.38], [-0.1, 2.3, -0.5], [-0.5, 2.55, -0.4], [-0.72, 2.45, -0.24]], 0.022, 8, 6);
}
export function negatoscopio(b: Mb, g: number): void {
  b.use(M.esmalte, 0xb9beb6).box(1.5, 0.64, 0.1, 0, 0, 0.05, 0.012);
  b.use(M.plast, 0xe8f4ff, g).box(1.4, 0.54, 0.012, 0, 0, 0.102, 0.002);
  b.use(M.aco, 0x7e8584).box(1.44, 0.02, 0.022, 0, 0.27, 0.11, 0.004).box(0.012, 0.56, 0.02, 0, 0, 0.11, 0.003);
}
export function urso(b: Mb, cor = 0x8a5a34): void {
  const c2 = 0xc79a68;
  b.use(M.pano, cor).ball(0.2, 0, 0.24, 0, 20, 1, 1.15, 0.92).ball(0.155, 0, 0.56, 0.02, 20, 1.05, 0.95, 0.95);
  for (const s of [-1, 1]) {
    b.ball(0.055, s * 0.12, 0.69, 0, 12, 1, 1, 0.6).ball(0.075, s * 0.2, 0.33, 0.06, 12, 1, 1.7, 1, );
    b.at(s * 0.14, 0.08, 0.16, () => b.ball(0.08, 0, 0, 0.05, 14, 1, 1, 1.75), 0, s * 0.35, 0);
    b.use(M.pano, c2).at(s * 0.14, 0.08, 0.16, () => b.ball(0.055, 0, 0.01, 0.158, 12, 1, 1, 0.35), 0, s * 0.35, 0).ball(0.034, s * 0.12, 0.69, 0.024, 10, 1, 1, 0.5);
    b.use(sf('liso', 0.1, 0), 0x0c0a0a).ball(0.019, s * 0.055, 0.59, 0.158, 10);
    b.use(M.pano, cor);
  }
  b.use(M.pano, c2).ball(0.062, 0, 0.525, 0.145, 14, 1.15, 0.85, 0.8).ball(0.13, 0, 0.23, 0.1, 16, 1, 1.15, 0.7);
  b.use(sf('liso', 0.3, 0), 0x1c1312).ball(0.02, 0, 0.55, 0.192, 10, 1.3, 0.8, 0.7).tube([[0, 0.53, 0.194], [0, 0.505, 0.193], [-0.022, 0.492, 0.187]], 0.0035, 5, 3).tube([[0, 0.505, 0.193], [0.022, 0.492, 0.187]], 0.0035, 5, 3);
  b.use(M.pano, 0x9a2f36).tube([[-0.11, 0.425, 0.05], [0, 0.415, 0.12], [0.11, 0.425, 0.05], [0, 0.42, -0.1], [-0.11, 0.425, 0.05]], 0.018, 8, 5).ball(0.03, 0.04, 0.4, 0.13, 8, 1.4, 0.9, 0.6).ball(0.03, -0.04, 0.4, 0.13, 8, 1.4, 0.9, 0.6);
}
export function boneca(b: Mb, roupa = 0x8f3f55, cabelo = 0x2b1c14): void {
  b.use(M.pano, roupa).lathe([[0, 0.06], [0.15, 0.05], [0.13, 0.12], [0.075, 0.25], [0.06, 0.32], [0, 0.34]], 'y', 0, 0, 0, 18);
  b.use(M.louca, 0xe7c7ae).ball(0.075, 0, 0.42, 0, 18, 1, 1.08, 0.95).cyl(0.025, 0.06, 'y', 0, 0.345, 0, 10);
  b.use(M.pano, cabelo).ball(0.083, 0, 0.44, -0.018, 16, 1.02, 1.03, 0.96).both(() => b.ball(0.035, 0.085, 0.37, -0.01, 10, 0.9, 1.8, 0.9));
  b.use(sf('liso', 0.08, 0), 0x0b0b10).both(() => b.ball(0.012, 0.027, 0.425, 0.068, 8, 1, 1.25, 0.5));
  b.use(M.louca, 0xb55a5a).ball(0.008, 0, 0.385, 0.069, 8, 1.5, 0.7, 0.5);
  b.use(M.louca, 0xe7c7ae).both(() => {
    b.tube([[0.06, 0.3, 0], [0.12, 0.23, 0.03], [0.13, 0.15, 0.07]], 0.019, 8, 4);
    b.tube([[0.05, 0.06, 0.05], [0.055, 0.045, 0.15], [0.055, 0.04, 0.2]], 0.024, 8, 3);
    b.use(sf('liso', 0.2, 0.1), 0x1f1a1e).ball(0.03, 0.055, 0.045, 0.22, 10, 0.9, 0.9, 1.4).use(M.louca, 0xe7c7ae);
  });
}
export function cavalinho(b: Mb): void {
  b.use(M.pau, 0xb98a55).both(() => {
    b.tube([[0.17, 0.12, -0.5], [0.17, 0.03, -0.25], [0.17, 0.0, 0], [0.17, 0.03, 0.25], [0.17, 0.12, 0.5]], 0.022, 8, 5);
    b.bar([0.17, 0.06, 0.24], [0.09, 0.5, 0.17], 0.024).bar([0.17, 0.06, -0.24], [0.09, 0.5, -0.17], 0.024);
  });
  b.bar([-0.17, 0.04, 0.27], [0.17, 0.04, 0.27], 0.016).bar([-0.17, 0.04, -0.27], [0.17, 0.04, -0.27], 0.016);
  b.use(M.esmalte, 0xd9d3c3).ball(0.15, 0, 0.56, 0, 18, 0.85, 0.85, 1.75);
  b.tube([[0, 0.6, 0.2], [0, 0.78, 0.3], [0, 0.9, 0.34]], 0.075, 12, 5).at(0, 0.92, 0.4, () => b.ball(0.075, 0, 0, 0.03, 14, 0.8, 0.9, 1.75), 0.55);
  b.use(M.pano, 0x5a2b22).box(0.18, 0.03, 0.24, 0, 0.7, -0.02, 0.014);
  for (let i = 0; i < 6; i++) b.ball(0.045, 0, 0.7 + i * 0.055, 0.17 + i * 0.022, 8, 0.45, 1, 0.9);
  b.tube([[0, 0.62, -0.25], [0, 0.6, -0.36], [0, 0.42, -0.42]], 0.03, 8, 4);
  b.use(sf('liso', 0.1, 0), 0x0a0a0c).both(() => b.ball(0.013, 0.055, 0.96, 0.42, 8));
  b.use(M.esmalte, 0x9a3a34).bar([-0.16, 0.8, 0.27], [0.16, 0.8, 0.27], 0.013);
}
export function cubo(b: Mb, x: number, y: number, z: number, cor: number, ry = 0, t = 0.16): void {
  b.use(sf('madeira', 0.42, 0.25), cor).box(t, t, t, x, y + t / 2, z, 0.014, 0, ry, 0);
}
export function estante(b: Mb, w = 1.3, h = 1.1): void {
  b.use(sf('madeira', 0.42, 0.35), 0xb08d62);
  b.box(0.03, h, 0.32, -w / 2, h / 2, 0, 0.006).box(0.03, h, 0.32, w / 2, h / 2, 0, 0.006).box(w, h, 0.014, 0, h / 2, -0.15, 0.003);
  for (let i = 0; i < 4; i++) b.box(w - 0.03, 0.028, 0.32, 0, 0.05 + (i * (h - 0.06)) / 3, 0, 0.006);
}
export function quadroLuz(b: Mb, g: number): void {
  b.use(M.oxido, 0x8a8f8a).box(0.86, 1.16, 0.2, 0, 1.4, 0.1, 0.012);
  b.use(sf('metal', 0.5, 0.7), 0x7d8584).box(0.76, 1.06, 0.01, 0, 1.4, 0.203, 0.003);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) b.use(M.plast, 0x1b1d1f).box(0.075, 0.12, 0.05, -0.27 + i * 0.108, 1.72 - r * 0.2, 0.22, 0.008).use(M.plast, r === 0 && i < 2 ? 0xc4362c : 0x5c6466).box(0.03, 0.05, 0.03, -0.27 + i * 0.108, 1.73 - r * 0.2, 0.255, 0.006);
  b.use(M.plast, 0xff4a2a, g).ball(0.02, 0.32, 1.9, 0.21, 10);
  b.use(M.aco, 0x9aa09e);
  for (const x of [-0.3, -0.1, 0.12, 0.3]) b.tube([[x, 1.98, 0.1], [x, 2.5, 0.08], [x + 0.03, 2.88, 0.08]], 0.018, 8, 4);
}
export function placaMolhado(b: Mb): void {
  for (const s of [-1, 1]) b.use(M.plast, 0xe0a818).at(0, 0.3, s * 0.09, () => b.face([[-0.15, -0.3], [0.15, -0.3], [0.1, 0.3], [-0.1, 0.3]], 0.014, 0, 0, 0, 0.004), s * -0.28);
}
export function bebedouro(b: Mb): void {
  b.use(M.esmalte, 0xd3d6ce).box(0.32, 0.98, 0.32, 0, 0.5, 0, 0.02).use(M.plast, 0x2c3234).box(0.2, 0.18, 0.05, 0, 0.78, 0.15, 0.008);
  b.use(sf('liso', 0.06, 0), 0x5d93a8).lathe([[0, 0.98], [0.06, 0.98], [0.07, 1.03], [0.135, 1.1], [0.135, 1.36], [0.12, 1.4], [0, 1.41]], 'y', 0, 0, 0, 22);
  b.use(M.plast, 0x3a78c0).box(0.03, 0.05, 0.04, -0.05, 0.84, 0.19, 0.006).use(M.plast, 0xc0443a).box(0.03, 0.05, 0.04, 0.05, 0.84, 0.19, 0.006);
}
export function cortina(b: Mb, w: number, cor = 0x9fb8ae): void {
  b.use(M.aco, STEEL).bar([-w / 2, 0, 0], [w / 2, 0, 0], 0.011, 8);
  for (let i = 0; i <= 8; i++) b.lathe([[0.012, -0.004], [0.018, -0.004], [0.018, 0.004], [0.012, 0.004]], 'x', -w / 2 + (i * w) / 8, -0.012, 0, 10);
  b.use(M.pano, cor);
  cloth(b, w, 1.65, 0, -0.03, 0, { fold: 0.05, n: Math.round(w * 5) });
}
export function carrinho(b: Mb): void {
  b.use(M.aco, STEEL);
  for (const y of [0.18, 0.52, 0.86]) b.box(0.44, 0.02, 0.66, 0, y, 0, 0.005).box(0.44, 0.05, 0.012, 0, y + 0.02, 0.33, 0.003).box(0.44, 0.05, 0.012, 0, y + 0.02, -0.33, 0.003);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) (b.use(M.aco, STEEL).cyl(0.012, 0.8, 'y', sx * 0.21, 0.5, sz * 0.31, 8), caster(b, sx * 0.21, sz * 0.31, 0.045));
  const c = [0xe8e6da, 0x9a5a2e, 0xdfe7ea, 0x7c4a86];
  for (let i = 0; i < 9; i++) b.use(sf('liso', 0.2, 0.1), c[i % 4]).lathe([[0, 0], [0.026, 0], [0.028, 0.06], [0.014, 0.075], [0.014, 0.095], [0, 0.095]], 'y', -0.14 + (i % 3) * 0.13, i < 6 ? 0.87 : 0.53, -0.2 + Math.floor(i / 3) * 0.16, 12);
  b.use(M.lencol, 0xe3e6df).box(0.28, 0.12, 0.3, 0, 0.25, 0.1, 0.04).box(0.26, 0.07, 0.28, 0.01, 0.34, 0.1, 0.03);
}
