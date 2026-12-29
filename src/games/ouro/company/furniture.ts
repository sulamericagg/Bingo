/* ============================================================
 *  OURO TRUCK — MÓVEIS DO ESCRITÓRIO. Cada função desenha um móvel no nível pedido (0 = o velho que já vinha; vazio se
 *  não havia nada). Origem no chão, no meio da parte de trás; a frente olha para +z.
 * ============================================================ */
import { S, type Surf } from '../../../3d/model/mats';
import type { Mb } from '../../../3d/model/mb';
import type { ItemId } from './premises';

const SOFT: Surf = [0.9, 0, 0, 0];
const LACQ: Surf = [0.34, 0, 0, 0];
const GLOSS: Surf = [0.16, 0, 0, 0];
const OLD: Surf = [0.85, 0, 0.5, 0.12];
const RUST: Surf = [0.8, 0.25, 0.7, 0.2];
/** madeira por nível: compensado velho, laminado claro, freijó, nogueira */
const WOOD = [0x8b7a5e, 0xb99a6b, 0x9a6a3c, 0x4c2f1d];
const METAL = [0x7d8588, 0x9aa3a9, 0x59636b, 0x23282d];
const SEAT = [0x6b6f6a, 0x3f5a72, 0x2c3e50, 0x1b1c1f];
const GOLD = 0xb08d4a;
const W = (l: number): Surf => (l === 0 ? OLD : l === 3 ? LACQ : S.wood);

const leg = (b: Mb, w: number, d: number, h: number, r = 0.022, dz = 0): void => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(r, h, 'y', x * (w / 2 - 0.05), h / 2, dz + z * (d / 2 - 0.05), 10);
};
/** tela com a imagem acesa; olha para +z */
function screen(b: Mb, w: number, h: number, x: number, y: number, z: number, thin = 0.03): void {
  b.use(S.plastic, 0x16191c).box(w, h, thin, x, y, z, 0.008);
  b.use(GLOSS, 0x2d5f86, 0.35).box(w - 0.03, h - 0.03, 0.004, x, y, z + thin / 2 + 0.001, 0);
  b.use(GLOSS, 0x9fc3d8, 0.45);
  for (let i = 0; i < 4; i++) b.box((w - 0.1) * (0.3 + ((i * 37) % 60) / 100), h * 0.05, 0.003, x - (w - 0.1) * 0.1, y + h * (0.28 - i * 0.16), z + thin / 2 + 0.003, 0);
}
/** cadeira de escritório; quem senta olha para +z */
export function chair(b: Mb, x: number, z: number, l: number, ry = 0): void {
  b.at(x, 0, z, () => {
    if (l === 0) {
      b.use(RUST, 0x767c7e);
      leg(b, 0.42, 0.42, 0.44, 0.014);
      b.use(OLD, 0x7a5a44).box(0.42, 0.05, 0.42, 0, 0.45, 0, 0.02).box(0.4, 0.3, 0.035, 0, 0.78, -0.2, 0.015, 0.12);
      b.use(RUST, 0x767c7e).box(0.025, 0.46, 0.025, -0.18, 0.68, -0.2, 0).box(0.025, 0.46, 0.025, 0.18, 0.68, -0.2, 0);
      return;
    }
    b.use(l === 3 ? S.chrome : S.plastic, l === 3 ? 0xc8ced3 : 0x22262a);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.bar([0, 0.1, 0], [Math.sin(a) * 0.27, 0.06, Math.cos(a) * 0.27], 0.018, 6);
    }
    b.use(S.plastic, 0x16181a);
    for (let i = 0; i < 5; i++) b.ball(0.032, Math.sin((i / 5) * Math.PI * 2) * 0.28, 0.032, Math.cos((i / 5) * Math.PI * 2) * 0.28, 8);
    b.use(S.steel, 0x8d959b).cyl(0.025, 0.32, 'y', 0, 0.27, 0, 10);
    const c = SEAT[l];
    b.use(l === 3 ? S.leather : SOFT, c).box(0.5, 0.09, 0.48, 0, 0.47, 0, 0.04);
    if (l === 3) for (let i = 0; i < 4; i++) b.box(0.48, 0.2, 0.09, 0, 0.66 + i * 0.19, -0.22 - i * 0.012, 0.045);
    else b.box(0.45, l === 2 ? 0.6 : 0.46, 0.06, 0, l === 2 ? 0.86 : 0.8, -0.23, 0.03, -0.06);
    b.use(S.plastic, 0x22262a);
    for (const s of [-1, 1]) b.box(0.05, 0.03, 0.28, s * 0.28, 0.68, 0, 0.012).box(0.03, 0.2, 0.04, s * 0.28, 0.58, 0, 0.008);
  }, 0, ry);
}
function papers(b: Mb, x: number, y: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) b.use(SOFT, i % 3 === 1 ? 0xe3ddc9 : 0xf1f1ec).box(0.21, 0.008, 0.29, x + ((i * 13) % 7) * 0.004, y + 0.005 + i * 0.008, z, 0, 0, ((i * 29) % 9) * 0.03 - 0.12);
}
function mug(b: Mb, x: number, y: number, z: number, c = 0xdedad0): void {
  b.use(GLOSS, c).lathe([[0, 0], [0.032, 0], [0.036, 0.08], [0.031, 0.08], [0.028, 0.012], [0, 0.012]], 'y', x, y, z, 14);
}
/** folhas arqueadas saindo do vaso */
export function leaves(b: Mb, x: number, y: number, z: number, n: number, len: number, wide: number, cols: number[]): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.399;
    const up = 0.35 + 0.65 * ((i * 0.618) % 1);
    b.use([0.62, 0, 0, 0], cols[i % cols.length]);
    b.at(x, y, z, () => b.surf((u, v) => {
      const s = (v - 0.5) * wide * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.08)) ** 0.7;
      const k = u * len;
      return [s, k * up + Math.sin(u * 2.6) * len * 0.22 * (1 - up * 0.5) - Math.abs(s) * 0.25, k * (1.05 - up) + u * u * len * 0.25];
    }, 8, 2, { two: 0.004 }), 0, a);
  }
}
/** divisória de vaso, prateleira com caixas… */
function cartons(b: Mb, L: [number, number, number, number, number, number][]): void {
  for (const [x, y, z, w, h, ry] of L) {
    b.at(x, y, z, () => {
      b.use(SOFT, 0xa98457).box(w, h, w * 0.8, 0, h / 2, 0, 0.006);
      b.use(SOFT, 0xc4a878).box(0.05, 0.004, w * 0.8 + 0.004, 0, h + 0.001, 0, 0).box(0.05, h * 0.35, 0.004, 0, h * 0.83, w * 0.4 + 0.002, 0);
    }, 0, ry);
  }
}
/** mesa de trabalho com computador; quem trabalha fica atrás (−z) e olha para +z */
export function workDesk(b: Mb, x: number, z: number, l: number, k = 0): void {
  b.at(x, 0, z, () => {
    b.use(W(l), WOOD[l]).box(1.22, 0.035, 0.6, 0, 0.735, 0.3, 0.008);
    if (l < 2) {
      b.use(l ? S.paintMatte : RUST, METAL[l]);
      leg(b, 1.2, 0.58, 0.72, 0.018, 0.3);
      b.box(1.1, 0.3, 0.02, 0, 0.56, 0.55, 0);
    } else {
      b.use(S.paintMatte, METAL[l]).box(0.04, 0.72, 0.56, -0.58, 0.36, 0.3, 0.008).box(0.04, 0.72, 0.56, 0.58, 0.36, 0.3, 0.008);
      b.use(SOFT, l === 3 ? 0x3c4a52 : 0x7f93a0).box(1.2, 0.42, 0.025, 0, 0.92, 0.6, 0.008);
    }
    b.use(l > 1 ? LACQ : S.paintMatte, l === 3 ? WOOD[3] : METAL[l]).box(0.36, 0.5, 0.48, 0.38, 0.44, 0.3, 0.01);
    b.use(S.steel, 0xb9c0c5);
    for (let i = 0; i < 3; i++) b.box(0.12, 0.014, 0.014, 0.38, 0.6 - i * 0.16, 0.05, 0);
    // monitor de costas para quem olha de frente
    b.at(-0.1, 0, 0.36, () => {
      if (l === 1) {
        b.use(S.plastic, 0xc9c4b4).box(0.36, 0.32, 0.12, 0, 0.98, 0, 0.02).box(0.26, 0.24, 0.16, 0, 0.98, -0.12, 0.04).box(0.22, 0.05, 0.2, 0, 0.78, 0, 0.01);
        b.use(GLOSS, 0x2d5f86, 0.35).box(0.29, 0.24, 0.004, 0, 0.99, 0.061, 0);
      } else if (l > 1) {
        for (const s of l === 3 ? [-0.29, 0.29] : [0]) screen(b, 0.54, 0.32, s, 1.03, 0, 0.022);
        b.use(S.steel, 0x9aa1a6).box(0.05, 0.22, 0.03, 0, 0.86, -0.03, 0.005).box(0.24, 0.012, 0.16, 0, 0.758, -0.02, 0.004);
      }
    }, 0, Math.PI);
    if (l) {
      b.use(S.plastic, l === 1 ? 0xbdb8a8 : 0x2a2e32).box(0.4, 0.016, 0.13, -0.1, 0.762, 0.12, 0.004).ball(0.022, 0.18, 0.763, 0.12, 8, 1, 0.6, 1.5);
    }
    papers(b, 0.45, 0.752, 0.32, 2 + ((k * 7) % 5));
    if (k % 3 === 0) mug(b, -0.48, 0.752, 0.2, l === 3 ? 0x2a2d30 : 0xd8d4c8);
    if (k % 4 === 1 && l > 1) {
      b.use(SOFT, 0x8d5b3a).cyl(0.045, 0.08, 'y', -0.5, 0.79, 0.42, 12, 0.006, 0.055);
      leaves(b, -0.5, 0.82, 0.42, 7, 0.16, 0.05, [0x4d7a49, 0x3b6a3f]);
    }
    chair(b, -0.08, -0.22, l);
  });
}
const shelf = (b: Mb, l: number): void => {
  const w = l === 3 ? 1.9 : 1.2;
  const h = 1.9;
  if (l === 0) {
    b.use(RUST, 0x6c7577);
    for (const x of [-0.5, 0.5]) for (const z of [0.05, 0.4]) b.box(0.03, 1.7, 0.03, x, 0.85, z, 0);
    for (const y of [0.2, 0.75, 1.3, 1.68]) b.box(1.04, 0.025, 0.4, 0, y, 0.22, 0);
    cartons(b, [[-0.25, 0.22, 0.22, 0.36, 0.26, 0.1], [0.22, 0.77, 0.22, 0.4, 0.3, -0.1]]);
    papers(b, -0.3, 0.765, 0.2, 12);
    return;
  }
  b.use(W(l), WOOD[l]).box(w, h, 0.03, 0, h / 2, 0.02, 0);
  for (const s of [-1, 1]) b.box(0.035, h, 0.34, s * (w / 2 - 0.018), h / 2, 0.18, 0.004);
  for (let i = 0; i < 6; i++) b.box(w - 0.05, 0.028, 0.33, 0, 0.05 + i * 0.365, 0.18, 0.003);
  const C = [0x3f5668, 0x6e4b3a, 0x59664f, 0x8b8577, 0x2f3438, 0x7a6a4a];
  for (let r = 0; r < 5; r++) {
    let x = -w / 2 + 0.07;
    for (let i = 0; x < w / 2 - 0.1; i++) {
      const q = (r * 31 + i * 17) % 11;
      if (q > 8) {
        x += 0.16;
        continue;
      }
      const t = 0.035 + (q % 4) * 0.012;
      b.use(SOFT, C[(q + r) % C.length]).box(t, 0.2 + (q % 5) * 0.018, 0.2, x, 0.065 + 0.365 * r + 0.1 + (q % 5) * 0.009, 0.2, 0.003);
      x += t + 0.004;
    }
  }
  if (l > 1) {
    b.use(S.chrome, GOLD).lathe([[0, 0], [0.05, 0], [0.05, 0.015], [0.012, 0.03], [0.012, 0.09], [0.05, 0.12], [0.065, 0.2], [0.055, 0.2], [0, 0.13]], 'y', w / 2 - 0.22, 1.525, 0.2, 18);
    if (l === 3) b.use([0.3, 0, 0, 0], 0xffe2b0, 0.9).box(w - 0.1, 0.012, 0.02, 0, 1.86, 0.33, 0);
  }
};
function couch(b: Mb, l: number, w: number): void {
  if (l === 0) return;
  const c = [0, 0x55707f, 0x5f6b58, 0x3b2a22][l];
  const m = l === 3 ? S.leather : SOFT;
  b.use(m, c).box(w, 0.2, 0.8, 0, 0.24, 0.42, 0.05);
  const n = Math.round((w - 0.3) / 0.62);
  const cw = (w - 0.34) / n;
  for (let i = 0; i < n; i++) {
    const x = -(w - 0.34) / 2 + cw * (i + 0.5);
    b.box(cw - 0.015, 0.16, 0.62, x, 0.41, 0.48, 0.06).box(cw - 0.015, 0.42, 0.17, x, 0.64, 0.17, 0.07, -0.14);
  }
  for (const s of [-1, 1]) b.box(0.16, 0.5, 0.8, s * (w / 2 - 0.08), 0.33, 0.42, 0.06);
  b.box(w, 0.66, 0.12, 0, 0.45, 0.07, 0.05);
  b.use(l === 3 ? S.chrome : S.wood, l === 3 ? 0xb9bfc4 : 0x3a2b20);
  leg(b, w - 0.1, 0.72, 0.14, 0.02, 0.42);
  if (l > 1) {
    b.use(SOFT, l === 3 ? 0xa08a62 : 0xb8a88a).box(0.38, 0.36, 0.12, -w / 2 + 0.36, 0.63, 0.36, 0.05, -0.35, 0.25, 0.1);
    b.use(W(l), WOOD[l]).box(0.8, 0.035, 0.46, 0, 0.38, 1.25, 0.01);
    b.use(S.steel, METAL[l]);
    leg(b, 0.78, 0.44, 0.37, 0.013, 1.25);
    papers(b, 0.1, 0.4, 1.25, 3);
  }
}
const FNS: Record<ItemId, (b: Mb, l: number) => void> = {
  balcao(b, l) {
    if (!l) return;
    const w = 2.2;
    b.use(W(l), WOOD[l]).box(w, 0.045, 0.62, 0, 0.76, 0.3, 0.008).box(w, 1.05, 0.05, 0, 0.525, 0.64, 0.01);
    b.box(0.05, 0.76, 0.6, -w / 2 + 0.025, 0.38, 0.3, 0.006).box(0.05, 0.76, 0.6, w / 2 - 0.025, 0.38, 0.3, 0.006);
    b.use(l === 3 ? GLOSS : LACQ, [0, 0xc9c4b6, 0xe3e2dc, 0xd9d6cf][l]).box(w + 0.08, 0.04, 0.3, 0, 1.07, 0.58, 0.012);
    if (l > 1) {
      // frente em ripas, com luz embaixo no nível alto
      b.use(W(l), l === 3 ? 0x3a2416 : 0x865a32);
      for (let i = 0; i < 27; i++) b.box(0.045, 0.9, 0.02, -w / 2 + 0.06 + i * 0.08, 0.57, 0.672, 0.004);
      if (l === 3) b.use([0.3, 0, 0, 0], 0xffdca8, 0.9).box(w - 0.06, 0.018, 0.015, 0, 0.1, 0.675, 0);
    }
    b.at(-0.35, 0, 0.36, () => {
      screen(b, 0.5, 0.3, 0, 0.98, 0, 0.022);
      b.use(S.steel, 0x8d959b).box(0.04, 0.12, 0.03, 0, 0.82, -0.02, 0).box(0.2, 0.012, 0.14, 0, 0.785, 0, 0);
    }, 0, Math.PI);
    b.use(S.plastic, 0x24282c).box(0.38, 0.016, 0.13, -0.35, 0.79, 0.12, 0.004).box(0.2, 0.05, 0.2, 0.35, 0.8, 0.25, 0.015).box(0.06, 0.04, 0.22, 0.29, 0.84, 0.25, 0.015);
    papers(b, 0.75, 0.785, 0.28, 5);
    b.use(S.chrome, GOLD).lathe([[0, 0], [0.05, 0], [0.045, 0.03], [0.012, 0.045], [0, 0.05]], 'y', 0.7, 1.09, 0.56, 14);
    chair(b, -0.35, -0.3, Math.max(1, l));
  },
  sofa(b, l) {
    if (l) return couch(b, l, 1.9);
    // cadeiras de plástico empilhadas e uma sozinha
    for (const [x, n] of [[-0.4, 1], [0.35, 1]] as [number, number][])
      for (let i = 0; i < n; i++) b.at(x, i * 0.08, 0.35, () => {
        b.use(OLD, 0xb9b6aa);
        for (const s of [-1, 1]) for (const z of [-1, 1]) b.bar([s * 0.2, 0, z * 0.2], [s * 0.17, 0.42, z * 0.16], 0.017, 6);
        b.box(0.42, 0.03, 0.42, 0, 0.43, 0, 0.012).box(0.4, 0.4, 0.025, 0, 0.66, -0.21, 0.01, -0.15);
      });
  },
  bebida(b, l) {
    if (!l) return;
    if (l === 1) {
      b.use(LACQ, 0xd8dadb).box(0.32, 0.95, 0.32, 0, 0.475, 0.18, 0.02);
      b.use(S.plastic, 0x3c4348).box(0.24, 0.2, 0.06, 0, 0.72, 0.33, 0.01);
      b.glass(0x7fb6d6, 0.55).lathe([[0, 0], [0.05, 0], [0.13, 0.07], [0.13, 0.34], [0.1, 0.4], [0, 0.4]], 'y', 0, 0.95, 0.18, 18);
      return;
    }
    const w = l === 3 ? 1.5 : 0.85;
    for (let q = 0; q < l - 1; q++) {
      const x = l === 3 ? -0.36 + q * 0.74 : 0;
      b.use(LACQ, l === 3 ? 0x20262b : 0x34546b).box(0.72, 1.85, 0.68, x, 0.925, 0.36, 0.02);
      b.use([0.3, 0, 0, 0], 0xf3efe2, 0.5).box(0.46, 1.3, 0.01, x - 0.08, 1.05, 0.705, 0);
      const C = q ? [0x7a5a3a, 0xa8844c, 0x59463a] : [0x8c3a30, 0x3a6b57, 0xb08a3e, 0x35536b];
      for (let r = 0; r < 5; r++) for (let i = 0; i < 5; i++) {
        b.use(GLOSS, C[(r + i * 2) % C.length]);
        if (q) b.box(0.07, 0.15, 0.04, x - 0.25 + i * 0.088, 0.55 + r * 0.26, 0.73, 0.008);
        else b.cyl(0.03, 0.15, 'y', x - 0.25 + i * 0.088, 0.55 + r * 0.26, 0.735, 10, 0.006);
      }
      b.use(S.steel, 0x8e969b);
      for (let r = 0; r < 5; r++) b.box(0.46, 0.012, 0.06, x - 0.08, 0.465 + r * 0.26, 0.725, 0);
      b.use(S.plastic, 0x14171a).box(0.12, 0.34, 0.012, x + 0.26, 1.25, 0.705, 0.004).box(0.48, 0.14, 0.012, x - 0.08, 0.26, 0.705, 0.004);
      b.light(0x9fd8a8, 0.7).box(0.08, 0.04, 0.004, x + 0.26, 1.34, 0.713, 0);
    }
    void w;
  },
  tv(b, l) {
    if (!l) return;
    const w = [0, 0.7, 1.1, 1.6][l];
    if (l === 1) {
      b.use(S.steel, 0x5d666c).box(0.5, 0.03, 0.4, 0, 1.55, 0.22, 0.006).bar([0, 1.54, 0.02], [0, 1.4, 0.02], 0.02).bar([-0.2, 1.53, 0.38], [0, 1.32, 0.02], 0.012).bar([0.2, 1.53, 0.38], [0, 1.32, 0.02], 0.012);
      b.use(S.plastic, 0x33383b).box(0.6, 0.46, 0.4, 0, 1.8, 0.24, 0.03);
      b.use(GLOSS, 0x40718f, 0.4).box(0.46, 0.36, 0.01, -0.03, 1.8, 0.443, 0.004);
      return;
    }
    screen(b, w, w * 0.57, 0, 1.68, 0.06, 0.035);
  },
  planta(b, l) {
    if (!l) return;
    const pot = [0, 0x9c5b3c, 0x4a4f52, 0xd8d5cc][l];
    const n = l;
    for (let i = 0; i < n; i++) {
      const [x, z] = [[0, 0.3], [-0.5, 0.2], [0.05, -0.3]][i];
      const h = [0.34, 0.26, 0.22][i];
      b.use(l === 3 ? GLOSS : SOFT, pot).lathe([[0, 0], [0.12, 0], [0.17, h], [0.15, h], [0.14, h - 0.04], [0, h - 0.04]], 'y', x, 0, z, 20);
      b.use(S.soil, 0x3a2a1e).cyl(0.138, 0.01, 'y', x, h - 0.035, z, 16, 0);
      leaves(b, x, h - 0.04, z, 12 - i * 2, 0.75 - i * 0.18, 0.13 - i * 0.02, [0x3f6b42, 0x4f7d4b, 0x335a3a]);
    }
  },
  mesa(b, l) {
    const w = [1.2, 1.5, 1.8, 2.2][l];
    const d = [0.65, 0.7, 0.8, 0.95][l];
    b.use(W(l), WOOD[l]).box(w, l === 3 ? 0.07 : 0.04, d, 0, 0.74, d / 2, l === 3 ? 0.02 : 0.008);
    if (l === 0) {
      b.use(RUST, METAL[0]);
      leg(b, w, d, 0.72, 0.02, d / 2);
      papers(b, 0.35, 0.76, 0.3, 14);
      papers(b, -0.4, 0.76, 0.35, 6);
    } else {
      b.box(0.42, 0.7, d - 0.08, -w / 2 + 0.24, 0.35, d / 2, 0.01).box(0.42, 0.7, d - 0.08, w / 2 - 0.24, 0.35, d / 2, 0.01).box(w - 0.9, 0.45, 0.03, 0, 0.48, d - 0.08, 0);
      if (l === 3) {
        b.use(S.chrome, GOLD).box(w - 0.02, 0.012, 0.006, 0, 0.695, d - 0.02, 0);
        b.use(S.leather, 0x23312b).box(0.9, 0.004, 0.5, 0, 0.777, d / 2 - 0.08, 0);
      }
      b.use(S.steel, 0xb5bcc1);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.13, 0.014, 0.014, s * (w / 2 - 0.24), 0.58 - i * 0.2, 0.035, 0);
      const y = l === 3 ? 0.775 : 0.76;
      b.at(0, 0, d * 0.62, () => {
        screen(b, l === 3 ? 0.78 : 0.52, l === 3 ? 0.36 : 0.32, 0, y + 0.28, 0, 0.022);
        b.use(S.steel, 0x8d959b).box(0.05, 0.2, 0.03, 0, y + 0.1, -0.03, 0).box(0.26, 0.012, 0.16, 0, y + 0.006, -0.01, 0);
      }, 0, Math.PI);
      b.use(S.plastic, 0x24282c).box(0.42, 0.016, 0.13, 0, y + 0.008, 0.16, 0.004);
      papers(b, w / 2 - 0.4, y, d * 0.5, 6);
      mug(b, -w / 2 + 0.35, y, d * 0.4);
      if (l > 1) {
        // luminária e caminhãozinho de enfeite
        b.use(S.steel, l === 3 ? GOLD : 0x2f3438).cyl(0.08, 0.02, 'y', -w / 2 + 0.22, y + 0.01, d * 0.72, 16).bar([-w / 2 + 0.22, y, d * 0.72], [-w / 2 + 0.22, y + 0.32, d * 0.72], 0.01).bar([-w / 2 + 0.22, y + 0.32, d * 0.72], [-w / 2 + 0.38, y + 0.36, d * 0.62], 0.009);
        b.use([0.4, 0, 0, 0], 0xffe6bd, 0.5).lathe([[0, 0.05], [0.03, 0.05], [0.07, 0]], 'y', -w / 2 + 0.4, y + 0.31, d * 0.61, 16);
        b.at(w / 2 - 0.45, y, d * 0.8, () => {
          b.use(LACQ, 0xa8842f).box(0.07, 0.09, 0.07, -0.13, 0.065, 0, 0.012);
          b.use(LACQ, 0xe2e0da).box(0.22, 0.1, 0.075, 0.03, 0.075, 0, 0.006);
          b.use(S.rubber, 0x17191b);
          for (const x of [-0.13, 0.05, 0.11]) b.cyl(0.018, 0.085, 'z', x, 0.018, 0, 12, 0.003);
        });
      }
    }
    chair(b, 0, -0.34, l);
    if (l > 0) {
      chair(b, -0.42, d + 0.5, Math.min(2, l), Math.PI + 0.2);
      if (l > 1) chair(b, 0.42, d + 0.5, Math.min(2, l), Math.PI - 0.2);
    }
  },
  estante: shelf,
  poltrona(b, l) {
    couch(b, l, l === 3 ? 1.9 : 1.35);
  },
  quadro(b, l) {
    if (!l) return;
    const w = [0, 0.7, 1.0, 1.5][l];
    b.use(l === 3 ? S.chrome : S.wood, l === 3 ? GOLD : 0x3c2a1e).box(w, w * 0.62, 0.035, 0, 1.6, 0.03, 0.006);
    b.use(SOFT, 0xc7b490).box(w - 0.07, w * 0.62 - 0.07, 0.01, 0, 1.6, 0.047, 0);
    // paisagem de estrada
    const y = 1.6 - (w * 0.62 - 0.07) / 2;
    const h = w * 0.62 - 0.07;
    b.use(SOFT, 0xd9a56a).box(w - 0.07, h * 0.45, 0.004, 0, y + h * 0.77, 0.054, 0);
    b.use(SOFT, 0x5d6d4a).box(w - 0.07, h * 0.3, 0.004, 0, y + h * 0.4, 0.054, 0);
    b.use(SOFT, 0x7d5a3d).box(w - 0.07, h * 0.26, 0.004, 0, y + h * 0.13, 0.054, 0);
    b.use(SOFT, 0x3b3f42).face([[-w * 0.16, y], [w * 0.16, y], [w * 0.02, y + h * 0.54], [-w * 0.02, y + h * 0.54]], 0.003, 0, 0, 0.058, 0);
    b.use(SOFT, 0xf4dfae).cyl(h * 0.09, 0.004, 'z', w * 0.2, y + h * 0.72, 0.058, 18, 0);
  },
  mesas() {
    /* desenhadas uma a uma, com quem trabalha nelas (house.ts) */
  },
  arquivo(b, l) {
    if (!l) return cartons(b, [[-0.1, 0, 0.3, 0.5, 0.36, 0.1], [-0.05, 0.36, 0.3, 0.42, 0.3, -0.15], [0.42, 0, 0.42, 0.38, 0.28, 0.4]]);
    for (let i = 0; i < l; i++) {
      const x = (i - (l - 1) / 2) * 0.44;
      b.use(l === 3 ? LACQ : S.paintMatte, [0, 0x8d979c, 0x5a6a75, 0x2b3136][l]).box(0.42, 1.3, 0.5, x, 0.65, 0.27, 0.01);
      for (let k = 0; k < 4; k++) {
        b.use(l === 3 ? LACQ : S.paintMatte, [0, 0x9ca6ab, 0x687984, 0x363d43][l]).box(0.38, 0.29, 0.015, x, 0.17 + k * 0.315, 0.525, 0.004);
        b.use(S.steel, 0xc9cfd3).box(0.13, 0.016, 0.02, x, 0.2 + k * 0.315, 0.54, 0.003);
        b.use(SOFT, 0xeeeae0).box(0.09, 0.035, 0.003, x, 0.26 + k * 0.315, 0.534, 0);
      }
    }
    papers(b, 0, 1.3, 0.25, 9);
  },
  impressora(b, l) {
    if (!l) return;
    if (l < 3) b.use(W(l), WOOD[l]).box(0.7, 0.6, 0.5, 0, 0.3, 0.28, 0.01);
    const y = l < 3 ? 0.6 : 0;
    const h = [0, 0.24, 0.36, 1.05][l];
    b.use(S.plastic, l === 1 ? 0xcfcabb : 0xdfe2e3).box(0.56, h, 0.48, 0, y + h / 2, 0.28, 0.02);
    b.use(S.plastic, 0x33393d).box(0.57, 0.05, 0.49, 0, y + h + 0.02, 0.28, 0.015).box(0.4, 0.025, 0.16, 0, y + h * 0.55, 0.56, 0.004);
    if (l === 3) for (let i = 0; i < 3; i++) b.use(S.plastic, 0xc7cbcd).box(0.5, 0.14, 0.012, 0, 0.14 + i * 0.17, 0.523, 0.004);
    b.light(0x9fd0e8, 0.6).box(0.12, 0.05, 0.006, 0.18, y + h - 0.02, 0.523, 0);
    papers(b, 0, y + h * 0.57, 0.58, 4);
  },
  mapa(b, l) {
    if (!l) return;
    const w = [0, 1.2, 1.7, 2.6][l];
    const h = w * 0.55;
    if (l < 3) {
      b.use(S.wood, 0x6b4a2f).box(w, h, 0.03, 0, 1.55, 0.025, 0.006);
      b.use(SOFT, 0xb08a5c).box(w - 0.06, h - 0.06, 0.01, 0, 1.55, 0.04, 0);
    } else {
      b.use(S.plastic, 0x16191c).box(w, h, 0.05, 0, 1.55, 0.035, 0.01);
      b.use(GLOSS, 0x17303f, 0.5).box(w - 0.05, h - 0.05, 0.004, 0, 1.55, 0.062, 0);
    }
    const g = l === 3 ? 0.055 : 0.043;
    // estradas ligando cidades
    const P: [number, number][] = [[-0.4, -0.35], [-0.22, -0.1], [-0.3, 0.2], [0.02, 0.05], [0.12, 0.36], [0.3, 0.12], [0.4, -0.2], [0.15, -0.28]];
    const at = ([x, y]: [number, number]): [number, number, number] => [x * w, 1.55 + y * h, 0.03 + g - 0.02];
    if (l < 3) b.use(SOFT, 0xe6e0cc).box(w * 0.9, h * 0.86, 0.004, 0, 1.55, 0.047, 0);
    b.use(SOFT, l === 3 ? 0x5fa8c9 : 0x8a8f8c, l === 3 ? 0.7 : 0);
    for (const [i, j] of [[0, 1], [1, 2], [1, 3], [3, 4], [3, 5], [5, 6], [3, 7], [7, 6]]) b.bar(at(P[i]), at(P[j]), l === 3 ? 0.008 : 0.006, 5);
    for (let i = 0; i < P.length; i++) b.use(GLOSS, i % 3 ? 0xb0483a : 0xc99a3a, l === 3 ? 0.7 : 0).ball(l === 3 ? 0.026 : 0.02, ...at(P[i]), 10);
  },
  ar(b, l) {
    if (!l) return;
    if (l === 1) {
      // ventilador de parede
      b.use(S.steel, 0x7c858a).box(0.12, 0.16, 0.06, 0, 1.95, 0.04, 0.01).bar([0, 1.95, 0.05], [0, 1.95, 0.22], 0.02);
      b.use(S.steel, 0xaab1b5);
      for (const r of [0.08, 0.15, 0.22]) b.tube(Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * 6.283) * r, 1.95 + Math.sin((i / 12) * 6.283) * r, 0.3] as [number, number, number]), 0.005, 5, 2);
      b.use(S.plastic, 0x4d6478);
      for (let i = 0; i < 3; i++) b.at(0, 1.95, 0.25, () => b.box(0.09, 0.18, 0.012, 0, 0.1, 0, 0.004, 0, 0.4), 0, 0, i * 2.094);
      return;
    }
    const w = l === 3 ? 1.25 : 0.85;
    b.use(LACQ, l === 3 ? 0x2a2f33 : 0xe6e7e4).box(w, 0.28, 0.22, 0, 2.18, 0.12, 0.05);
    b.use(S.plastic, 0x1c2023).box(w - 0.1, 0.03, 0.05, 0, 2.06, 0.205, 0.006);
    b.light(0x8fd6b4, 0.8).box(0.05, 0.014, 0.004, w / 2 - 0.14, 2.17, 0.232, 0);
  },
  geladeira(b, l) {
    const w = [0.52, 0.6, 0.72, 0.95][l];
    const h = [1.15, 1.6, 1.8, 1.85][l];
    b.use(l === 0 ? RUST : l === 3 ? S.steel : LACQ, [0xb7b3a4, 0xe1e2de, 0xc9cdcf, 0x9aa1a6][l]).box(w, h, 0.62, 0, h / 2 + 0.03, 0.34, 0.03);
    b.use(S.plastic, 0x2b3034);
    if (l === 3) b.box(0.008, h - 0.06, 0.01, 0, h / 2 + 0.03, 0.651, 0);
    else b.box(w, 0.012, 0.01, 0, h * 0.7, 0.651, 0);
    b.use(S.chrome, 0xc5cbcf);
    if (l === 3) for (const s of [-1, 1]) b.box(0.022, 0.8, 0.03, s * 0.06, 1.05, 0.675, 0.008);
    else b.box(0.022, 0.32, 0.03, -w / 2 + 0.07, h * 0.52, 0.675, 0.008).box(0.022, 0.18, 0.03, -w / 2 + 0.07, h * 0.8, 0.675, 0.008);
    if (l < 2) for (let i = 0; i < 3; i++) b.use(SOFT, [0xc9a14a, 0x8c3a30, 0x3f6f86][i]).box(0.05, 0.06, 0.004, 0.02 + i * 0.09, h * 0.84 - (i % 2) * 0.06, 0.653, 0);
  },
  fogao(b, l) {
    const w = 2.5;
    b.use(l === 0 ? OLD : l === 1 ? S.paintMatte : LACQ, [0x9a948a, 0xcfcabc, 0x6f7f86, 0x2e2a27][l]).box(w, 0.8, 0.56, 0, 0.46, 0.3, 0.008);
    b.use(S.plastic, 0x24282b).box(w - 0.04, 0.08, 0.5, 0, 0.04, 0.28, 0);
    b.use([[0.7, 0, 0.3, 0.1], [0.5, 0, 0, 0], GLOSS, GLOSS][l] as Surf, [0x7f7c74, 0xa7a49b, 0xd5d3cc, 0x2f3134][l]).box(w + 0.02, 0.04, 0.6, 0, 0.88, 0.31, 0.008);
    b.use(S.plastic, l === 3 ? 0x5a4a34 : 0x5d5850);
    for (let i = 0; i < 4; i++) b.box(0.008, 0.68, 0.004, -w / 2 + (i + 1) * 0.5, 0.48, 0.581, 0);
    b.use(S.steel, l === 3 ? GOLD : 0xaeb5ba);
    for (let i = 0; i < 5; i++) b.box(0.014, 0.12, 0.018, -w / 2 + 0.44 + i * 0.5, 0.7, 0.588, 0.003);
    // cuba e torneira
    b.use(S.worn, 0xaab1b6).box(0.5, 0.015, 0.36, -0.65, 0.901, 0.32, 0.004);
    b.use(S.steel, 0x6c7479).box(0.44, 0.01, 0.3, -0.65, 0.907, 0.32, 0);
    b.use(S.chrome, 0xc9cfd3).tube([[-0.65, 0.9, 0.09], [-0.65, 1.14, 0.09], [-0.65, 1.2, 0.16], [-0.65, 1.14, 0.24]], 0.014, 8, 5);
    // fogão
    b.use(l > 1 ? GLOSS : S.paintMatte, l > 1 ? 0x15181a : 0x3c4246).box(0.58, 0.02, 0.5, 0.6, 0.905, 0.32, 0.004);
    b.use(S.iron, 0x2a2d2f);
    for (const x of [0.46, 0.74]) for (const z of [0.2, 0.43]) b.cyl(0.075, 0.018, 'y', x, 0.922, z, 14, 0.003);
    b.use(S.steel, 0x9ba2a7).lathe([[0, 0], [0.1, 0], [0.11, 0.13], [0.1, 0.13], [0.095, 0.01], [0, 0.01]], 'y', 0.46, 0.932, 0.43, 18);
    if (l > 1) {
      b.use(LACQ, l === 3 ? 0x2e2a27 : 0x8b979c);
      for (let i = 0; i < 5; i++) if (i !== 3) b.box(0.49, 0.58, 0.32, -w / 2 + 0.25 + i * 0.5, 1.85, 0.17, 0.006);
      b.use(S.steel, 0x9aa1a6).lathe([[0.28, 0], [0.28, 0.05], [0.1, 0.22], [0.1, 0.5], [0, 0.5]], 'y', 0.6, 1.62, 0.24, 4);
    }
  },
  jantar(b, l) {
    const w = [0.8, 1.2, 1.5, 1.8][l];
    if (l === 0) return cartons(b, [[0, 0, 0, 0.5, 0.4, 0.3]]);
    b.use(W(l), WOOD[l]).box(w, 0.04, 0.8, 0, 0.74, 0, l === 3 ? 0.02 : 0.008);
    b.use(S.steel, METAL[l]);
    leg(b, w, 0.8, 0.72, 0.022);
    const n = l === 1 ? 1 : l;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) b.at((i - (n - 1) / 2) * 0.55, 0, s * 0.58, () => {
      b.use(l === 1 ? S.plastic : SOFT, [0, 0xb8b4a6, 0x6b7a72, 0x3b3a38][l]).box(0.4, 0.045, 0.4, 0, 0.45, 0, 0.018).box(0.38, 0.36, 0.03, 0, 0.72, -0.19, 0.014, -0.1);
      b.use(S.steel, METAL[l]);
      leg(b, 0.38, 0.38, 0.44, 0.013);
    }, 0, s > 0 ? Math.PI : 0);
    b.use(GLOSS, 0xcfcabc).lathe([[0, 0.01], [0.07, 0], [0.15, 0.06], [0.14, 0.06], [0.07, 0.015], [0, 0.015]], 'y', 0, 0.76, 0, 20);
    for (let i = 0; i < 4; i++) b.use([0.5, 0, 0, 0], [0xb0622f, 0x8a3a2a, 0x8f9a4a, 0xc08a3a][i]).ball(0.042, Math.cos(i * 1.6) * 0.055, 0.81, Math.sin(i * 1.6) * 0.055, 12);
    mug(b, w * 0.3, 0.76, 0.18);
  },
  cafe(b, l) {
    if (!l) return;
    b.use(W(l), WOOD[l]).box(l === 3 ? 1.1 : 0.7, 0.82, 0.42, 0, 0.41, 0.23, 0.008);
    const x = l === 3 ? -0.25 : 0;
    if (l === 1) {
      b.use(S.plastic, 0x2a2e31).box(0.2, 0.3, 0.22, x, 0.97, 0.22, 0.02);
      b.glass(0x3a2416, 0.75).cyl(0.06, 0.12, 'y', x, 0.9, 0.36, 14);
    } else {
      b.use(S.steel, l === 3 ? 0xaab0b4 : 0x6a7278).box(0.42, 0.36, 0.34, x, 1.0, 0.23, 0.03);
      b.use(S.plastic, 0x17191b).box(0.34, 0.14, 0.02, x, 0.94, 0.4, 0.006);
      b.use(S.chrome, 0xd0d5d8).cyl(0.03, 0.06, 'y', x - 0.08, 1.04, 0.42, 12).cyl(0.03, 0.06, 'y', x + 0.08, 1.04, 0.42, 12);
    }
    for (let i = 0; i < 3; i++) mug(b, x + 0.32 - i * 0.012, 0.82, 0.12 + i * 0.1, 0xe5e2d8);
    if (l === 3) {
      b.use(S.wood, 0x8a6238).box(0.34, 0.02, 0.24, 0.32, 0.84, 0.24, 0.006);
      for (let i = 0; i < 5; i++) b.use(SOFT, 0xb87a3c).ball(0.045, 0.22 + (i % 3) * 0.09, 0.88, 0.19 + Math.floor(i / 3) * 0.1, 10, 1.1, 0.7, 1);
    }
  },
  vaso(b, l) {
    const c = [0xb5ae9b, 0xe9e8e2, 0xf1f1ee, 0xf4f4f2][l];
    const m = l ? GLOSS : OLD;
    b.use(m, c).lathe([[0, 0], [0.11, 0], [0.1, 0.15], [0.17, 0.34], [0.19, 0.4], [0.15, 0.4], [0.1, 0.3], [0, 0.26]], 'y', 0, 0, 0.42, 22);
    b.box(0.36, 0.035, 0.44, 0, 0.415, 0.4, 0.016);
    if (l < 3) b.box(0.38, 0.36, 0.17, 0, 0.6, 0.12, 0.03);
    else b.use(S.chrome, 0xc9cfd3).box(0.22, 0.14, 0.012, 0, 0.95, 0.02, 0.006);
    b.use(GLOSS, 0xf2f1ec).cyl(0.055, 0.1, 'x', -0.36, 0.68, 0.1, 16);
    if (l > 0) b.use(l === 3 ? LACQ : S.paintMatte, [0, 0x8a959a, 0x5f7078, 0x33302d][l]).box(0.03, 1.5, 1.1, -0.55, 0.88, 0.56, 0.006);
  },
  pia(b, l) {
    const w = [0.5, 0.6, 1.1, 1.6][l];
    if (l < 2) {
      b.use(l ? GLOSS : OLD, l ? 0xe9e8e2 : 0xb5ae9b).lathe([[0, 0], [0.09, 0], [0.06, 0.1], [0.06, 0.66], [0, 0.66]], 'y', 0, 0, 0.22, 16);
      b.box(w, 0.14, 0.42, 0, 0.76, 0.24, 0.05);
      b.use(S.steel, 0x7f878b).cyl(0.13, 0.008, 'y', 0, 0.832, 0.26, 18, 0);
    } else {
      b.use(l === 3 ? LACQ : S.wood, WOOD[l]).box(w, 0.42, 0.44, 0, 0.58, 0.24, 0.008);
      b.use(GLOSS, l === 3 ? 0x2f3134 : 0xdcdad3).box(w + 0.03, 0.035, 0.48, 0, 0.81, 0.25, 0.006);
      for (const x of l === 3 ? [-0.4, 0.4] : [0]) {
        b.use(GLOSS, 0xf2f2ef).lathe([[0, 0.02], [0.13, 0], [0.19, 0.12], [0.175, 0.12], [0.12, 0.03], [0, 0.03]], 'y', x, 0.828, 0.27, 24);
        b.use(l === 3 ? S.chrome : S.steel, l === 3 ? GOLD : 0xb9c0c5).tube([[x, 0.83, 0.06], [x, 1.08, 0.06], [x, 1.1, 0.12], [x, 1.07, 0.19]], 0.013, 8, 5);
      }
    }
    b.use(S.steel, 0x8a9297).box(w * 0.85, 0.6, 0.02, 0, 1.45, 0.02, 0.004);
    b.use([0.04, 1, 0, 0], l ? 0xc7d3d8 : 0x8f9a9c).box(w * 0.85 - 0.05, 0.55, 0.006, 0, 1.45, 0.034, 0);
  },
  chuveiro(b, l) {
    if (!l) {
      b.use(RUST, 0x7d8588).tube([[0, 0.3, 0.05], [0, 1.95, 0.05], [0, 2.02, 0.2], [0, 1.96, 0.3]], 0.014, 8, 4);
      b.use(OLD, 0x6f7478).cyl(0.16, 0.01, 'y', 0, 0.005, 0.5, 16, 0);
      return;
    }
    b.use(GLOSS, [0, 0xd4d2c8, 0xb9c2c4, 0x3a3d3f][l]).box(1.1, 0.06, 1.0, 0, 0.03, 0.55, 0.01);
    b.use(S.steel, 0x565d61).cyl(0.05, 0.008, 'y', 0, 0.063, 0.55, 14, 0);
    b.use(l === 3 ? S.chrome : S.steel, l === 3 ? GOLD : 0xaab1b6).tube([[0, 0.95, 0.04], [0, 1.95, 0.04], [0, 2.0, 0.14], [0, 2.0, 0.34]], 0.013, 8, 4).cyl(l === 3 ? 0.15 : 0.08, 0.025, 'y', 0, 1.98, 0.36, 20).box(0.12, 0.12, 0.03, 0, 1.05, 0.04, 0.01);
    b.glass(0xbfe0e6, l === 1 ? 0.4 : 0.16).box(0.012, 1.8, 0.95, -0.55, 0.96, 0.55, 0).box(1.08, 1.8, 0.012, 0, 0.96, 1.04, 0);
    b.use(l === 3 ? S.chrome : S.steel, l === 3 ? GOLD : 0x9aa1a6).box(0.025, 1.84, 0.025, -0.55, 0.95, 1.04, 0.004).box(1.1, 0.025, 0.025, 0, 1.87, 1.04, 0.004).box(0.025, 0.025, 1, -0.55, 1.87, 0.55, 0.004);
  },
};
export const drawItem = (b: Mb, i: ItemId, l: number): void => FNS[i](b, l);
/** móvel sozinho para a figurinha: as mesas mostram uma */
export const drawPic = (b: Mb, i: ItemId, l: number): void => (i === 'mesas' ? workDesk(b, 0, 0, Math.max(1, Math.min(3, l)), 1) : FNS[i](b, l));
