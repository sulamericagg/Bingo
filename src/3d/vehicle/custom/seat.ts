/** BANCO DE CAMINHÃO com suspensão a ar: almofadas costuradas, abas, encosto de cabeça, braço e cinto. */
import type { Mb, P3 } from '../../model/mb';
import { pad, type Quilt, smooth } from './soft';
import { type Layer, tr } from './trim';

export interface SeatLook {
  quilt: Quilt;
  /** couro das abas · do miolo */
  mat: Layer;
  core: Layer;
}
/** pé no chão em (x, y, z), olhando para +z; assento a ~0,55 m do piso */
export function truckSeat(b: Mb, x: number, y: number, z: number, o: SeatLook, inner: 1 | -1, armUp = false): void {
  if (b.far) return;
  b.edge = 0;
  b.at(x, y, z, () => {
    // base: trilhos, coluna, sanfona e capa
    b.use(tr('escovado', 'direto', 0.45), 0x6d7277);
    for (const s of [1, -1]) b.box(0.045, 0.03, 0.56, s * 0.17, 0.02, 0.02, 0.006);
    b.use(tr('plastico'), 0x17181a).box(0.42, 0.05, 0.42, 0, 0.06, 0, 0.015);
    b.use(tr('liso', 'direto', 0.8), 0x141516);
    smooth(b, (u, v) => {
      const a = v * Math.PI * 2;
      const k = 1 + 0.07 * Math.abs(Math.sin(u * Math.PI * 5));
      const e = 0.62;
      const c = Math.cos(a);
      const s = Math.sin(a);
      return [Math.sign(c) * Math.abs(c) ** e * 0.17 * k, 0.08 + u * 0.24, -Math.sign(s) * Math.abs(s) ** e * 0.17 * k];
    }, 50, 40);
    b.use(tr('plastico', 'painel2'), 0xffffff);
    // saia lateral com comandos
    for (const s of [1, -1]) {
      b.loft([[0, 0.0], [0.035, 0.012]].map(([dx, k]) => [[0.27, 0.33 + k], [0.29, 0.4], [0.2, 0.455], [-0.2, 0.455], [-0.27, 0.42], [-0.25, 0.34 + k]].map(([zz, yy]) => [s * (0.235 + dx), yy, zz - k] as P3)), 30);
    }
    b.use(tr('plastico'), 0x1a1b1d).box(0.44, 0.05, 0.5, 0, 0.35, 0.0, 0.02);
    b.fine(() => {
      for (let i = 0; i < 3; i++) b.use(tr('plastico'), i === 1 ? 0xb03a20 : 0x34373b).box(0.012, 0.026, 0.05, inner * -1 * 0.276, 0.395, 0.12 - i * 0.075, 0.005);
      b.use(tr('escovado'), 0xc4c8cc).cyl(0.012, 0.014, 'x', inner * -1 * 0.277, 0.395, -0.12, 14, 0.003);
    });
    // assento
    pad(b, {
      line: [[-0.25, 0.445], [-0.1, 0.44], [0.08, 0.452], [0.2, 0.465], [0.268, 0.448], [0.292, 0.4], [0.292, 0.365]],
      w: (v) => 0.262 + 0.012 * Math.sin(v * Math.PI),
      t: 0.06, back: 0.05, side: 0.034, split: 0.6, quilt: o.quilt, n: 5, mat: o.mat, core: o.core, pipe: true, end: 11,
    });
    // encosto
    pad(b, {
      line: [[-0.215, 0.5], [-0.222, 0.62], [-0.24, 0.76], [-0.275, 0.9], [-0.31, 1.02], [-0.33, 1.1]],
      flip: true,
      w: (v) => 0.245 + 0.03 * Math.sin(Math.min(1, v * 1.5) * Math.PI * 0.7) - 0.055 * Math.max(0, v - 0.62) * 2.2,
      t: 0.058, back: 0.055, side: 0.04, split: 0.6, quilt: o.quilt, n: 7, mat: o.mat, core: o.core, pipe: true, end: 10,
    });
    // capa das costas
    b.use(tr('plastico', 'painel2'), 0xffffff);
    smooth(b, (u, v) => {
      const s = v * 2 - 1;
      const w = 0.225 - 0.03 * u;
      const yy = 0.52 + u * 0.55;
      return [s * w, yy, -0.272 - 0.115 * u ** 1.4 - 0.018 * (1 - s ** 6) * (1 - (2 * u - 1) ** 8)];
    }, 20, 24, false);
    // encosto de cabeça em duas hastes
    b.use(tr('liso', 'direto', 0.1, 1), 0xd9dde0);
    for (const s of [1, -1]) b.bar([s * 0.07, 1.06, -0.345], [s * 0.07, 1.2, -0.36], 0.0065, 12);
    pad(b, {
      line: [[-0.345, 1.15], [-0.35, 1.21], [-0.362, 1.28], [-0.378, 1.33]],
      flip: true,
      w: (v) => 0.142 - 0.016 * v,
      t: 0.05, back: 0.045, side: 0.012, split: 0.66, quilt: 'liso', mat: o.mat, core: o.core, end: 7,
    });
    // braço dobrável do lado de dentro
    b.use(tr('plastico', 'painel2'), 0xffffff).cyl(0.036, 0.05, 'x', inner * 0.285, 0.69, -0.19, 22, 0.008);
    b.at(inner * 0.315, 0.69, -0.19, () =>
      pad(b, { line: [[-0.03, 0], [0.14, 0.005], [0.29, 0.01], [0.34, 0]], w: () => 0.034, t: 0.024, back: 0.026, split: 0.66, side: 0.002, quilt: 'liso', mat: o.mat, core: o.mat, coreSlot: 'banco', end: 6 }), armUp ? -1.45 : 0,
    );
    // cinto: fita, passador e fecho vermelho
    b.fine(() => {
      const out = -inner;
      const strap: P3[] = [[out * 0.225, 1.02, -0.2], [out * 0.232, 0.95, -0.165], [out * 0.24, 0.8, -0.135], [out * 0.252, 0.62, -0.14], [out * 0.268, 0.5, -0.17], [out * 0.27, 0.36, -0.2]];
      b.use(tr('tecido', 'direto', 0.7), 0x26282b);
      for (let i = 0; i < strap.length - 1; i++) {
        const p = strap[i];
        const q = strap[i + 1];
        smooth(b, (u, v) => [p[0] + (q[0] - p[0]) * u + out * 0.0005, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u + (0.5 - v) * 0.046], 1, 2, out > 0);
      }
      b.use(tr('plastico'), 0x17181a).box(0.03, 0.09, 0.05, inner * 0.262, 0.47, -0.14, 0.01, -0.25);
      b.use(tr('liso', 'direto', 0.4), 0xc41f16).box(0.024, 0.014, 0.036, inner * 0.262, 0.519, -0.152, 0.005, -0.25);
    });
  });
}
