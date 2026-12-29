/* ============================================================
 *  PESADOS DO TRÂNSITO — ônibus de estrada, caminhão de cabine avançada com baú, tanque, caçamba de grão ou prancha
 *  de guincho. Desenho próprio, sem marca. Origem no chão, no meio do veículo; frente em +z.
 * ============================================================ */
import { hull } from '../model/hull';
import { S } from '../model/mats';
import { type Mb, type P2, rpoly } from '../model/mb';
import { K, lamp, tailLamp } from '../model/parts';

export const BUS = { len: 12.4, r: 0.5, eixos: [3.75, -2.75, -4.05] };
export const CAM = { len: 10.6, r: 0.5, eixos: [3.75, -2.35, -3.65] };
export type Leito = 'bau' | 'tanque' | 'grao' | 'prancha';

const poli = (p: [number, number, number][], r: number, n: number): P2[] => rpoly(p, r, n);

/** ônibus rodoviário: janela corrida escura, bagageiro embaixo e faixa pintada */
export function onibus(b: Mb, col: number, risca: number): void {
  const w = 1.27;
  const n = b.lo ? 2 : 5;
  b.mud = { y0: 0.4, y1: 1.2, k: 0.4 };
  const jan = (z0: number, z1: number): P2[] => poli([[z0, 1.72, 0.08], [z1, 1.72, 0.08], [z1, 2.78, 0.1], [z0, 2.78, 0.1]], 0.08, b.lo ? 2 : 4);
  const vidros = [jan(-5.75, -3.55), jan(-3.45, -1.25), jan(-1.15, 1.05), jan(1.15, 3.35), jan(3.45, 5.1)];
  hull(b, {
    sil: rpoly([[-6.12, 0.42, 0.12], [6.05, 0.42, 0.14], [6.2, 1.1, 0.2], [6.12, 1.5, 0.2], [5.72, 3.2, 0.35], [5.3, 3.42, 0.3], [-5.9, 3.42, 0.24], [-6.16, 3.1, 0.24], [-6.18, 1.2, 0.2]], 0.2, n),
    hw: w, r: 0.13, t: 0.05, color: col, inner: 0x24272a, cz: 0, glass: 0x10161b, glassA: 0.93,
    left: vidros, right: vidros,
    open: [{ by: 'y', a: 1.5, b: 3.08, side: 'f', hx: 1.12 }],
  });
  // montantes finos e escuros: a lateral de vidro parece inteira
  b.use(S.plastic, 0x14181b);
  b.both(() => {
    for (const z of [-3.5, -1.2, 1.1, 3.4]) b.box(0.012, 1.06, 0.12, w + 0.002, 2.25, z, 0.004);
    b.use(S.paint, risca).box(0.014, 0.24, 11.6, w + 0.001, 1.4, -0.1, 0.004);
    b.at(w + 0.003, 0.98, -0.9, () => b.box(0.012, 0.16, 5.6, 0, 0, 0, 0.004), 0.05);
    // tampas do bagageiro e portas
    b.use(S.plastic, 0x3a3e42);
    b.fine(() => { for (const z of [-1.7, -0.2, 1.3, 2.8]) b.box(0.01, 0.78, 0.018, w + 0.004, 0.86, z, 0.002); });
    for (const z of BUS.eixos) {
      b.use(S.rubber, 0x0c0d0e).cyl(0.61, 0.05, 'x', w - 0.01, 0.52, z, b.lo ? 12 : 24, 0.01);
    }
    b.use(S.plastic, 0x1b1d1f).tube([[1.1, 3.0, 5.75], [1.36, 3.05, 6.2], [1.36, 2.7, 6.3]], 0.035, 6, 3).box(0.07, 0.5, 0.24, 1.36, 2.45, 6.28, 0.03);
    lamp(b, 0.92, 0.86, 6.15, 0.13, { sq: 2.4, ry: 0.12 });
    b.light(K.amber, 0.25).box(0.08, 0.16, 0.03, 1.14, 0.86, 6.1, 0.01, 0, 0.5);
    tailLamp(b, 1.02, 1.25, -6.19, 0.2, 0.5, K.red);
  });
  b.use(S.plastic, 0x17191b).box(2.3, 0.3, 0.16, 0, 0.56, 6.16, 0.06).box(2.3, 0.26, 0.14, 0, 0.56, -6.16, 0.05);
  b.use(S.plastic, 0x101416).box(1.5, 0.95, 0.03, 0, 2.55, -6.15, 0.05).box(1.6, 0.42, 0.03, 0, 0.95, -6.2, 0.02);
  b.light(0xf0b045, 0.35).box(1.15, 0.2, 0.02, 0, 3.2, 5.77, 0.01, -0.5);
  // ar no teto
  b.use(S.plastic, 0xd9d8d2).box(1.7, 0.2, 2.2, 0, 3.5, -1.2, 0.08).box(1.2, 0.14, 0.9, 0, 3.47, 2.6, 0.06);
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.62, 6.25, 0.004).box(0.42, 0.13, 0.012, 0, 0.7, -6.24, 0.004);
  b.decal('plate', 0.4, 0.13, 0, 0.7, -6.248, Math.PI).decal('plate', 0.4, 0.13, 0, 0.62, 6.258);
  b.mud = null;
}

/** caminhão de três eixos, 10,6 m, cabine avançada */
export function caminhao(b: Mb, col: number, leito: Leito): void {
  const w = 1.2;
  const n = b.lo ? 2 : 5;
  b.mud = { y0: 0.4, y1: 1.3, k: 0.5 };
  const vidro: P2[] = poli([[3.75, 1.78, 0.06], [4.92, 1.72, 0.08], [4.74, 2.5, 0.12], [3.75, 2.52, 0.08]], 0.08, b.lo ? 2 : 4);
  hull(b, {
    sil: rpoly([[3.05, 0.82, 0.08], [5.2, 0.6, 0.1], [5.3, 1.3, 0.12], [5.12, 1.72, 0.12], [4.86, 2.78, 0.22], [4.5, 2.92, 0.2], [3.2, 2.92, 0.14], [3.05, 2.6, 0.1]], 0.12, n),
    hw: w, r: 0.12, t: 0.05, color: col, inner: 0x2c2f33, cz: 4.1, glass: 0x141b20, glassA: 0.9,
    left: [vidro], right: [vidro],
    open: [{ by: 'y', a: 1.7, b: 2.6, side: 'f', hx: 1.04 }],
  });
  b.use(S.plastic, 0x202225).box(2.36, 0.4, 0.26, 0, 0.66, 5.2, 0.08).box(1.7, 0.46, 0.04, 0, 1.2, 5.28, 0.03, -0.06).box(2.1, 0.07, 0.22, 0, 2.72, 5.06, 0.03, 0.3);
  b.both(() => {
    lamp(b, 0.9, 0.78, 5.34, 0.1, { sq: 2.2 });
    b.light(K.amber, 0.25).box(0.09, 0.12, 0.03, 1.12, 0.8, 5.28, 0.01, 0, 0.5);
    b.use(S.plastic, 0x1b1d1f).tube([[1.16, 2.5, 4.8], [1.42, 2.5, 4.95]], 0.022, 6, 2).box(0.08, 0.62, 0.24, 1.44, 2.2, 4.95, 0.03);
    b.box(0.34, 0.12, 0.9, 1.0, 0.72, 3.75, 0.04).box(0.34, 0.7, 0.08, 1.02, 0.86, 3.2, 0.03);
    b.box(0.5, 0.06, 2.6, 0.94, 1.08, -3.0, 0.03);
    b.use(S.rubber, 0x18191b).box(0.5, 0.5, 0.02, 0.92, 0.6, -4.45, 0.004);
    tailLamp(b, 0.92, 0.86, -5.28, 0.34, 0.13, K.red);
    b.use(S.iron, 0x2a2c2e).box(0.09, 0.22, 8.6, 0.4, 0.86, -0.9, 0.01);
    // tanque de diesel
    b.use(S.steel, 0x9aa0a2).cyl(0.28, 1.2, 'z', 0.9, 0.74, 1.6, b.lo ? 10 : 18, 0.04);
  });
  if (leito === 'bau') {
    b.use(S.paintMatte, 0xe6e3da).box(2.46, 2.5, 7.9, 0, 2.32, -1.25, 0.04);
    b.use([0.45, 0.8, 0.12, 0], 0xb6bbbf);
    b.both(() => {
      b.box(0.05, 0.1, 7.96, 1.23, 1.1, -1.25, 0.012).box(0.05, 0.08, 7.96, 1.23, 3.54, -1.25, 0.012);
      b.fine(() => { for (let i = 0; i < 18; i++) b.box(0.014, 2.3, 0.03, 1.236, 2.32, 2.5 - i * 0.44, 0.004); });
      b.bar([0.4, 1.15, -5.22], [0.4, 3.5, -5.22], 0.02, 6);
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
  b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.62, 5.34, 0.004).box(0.42, 0.13, 0.012, 0, 0.72, -5.26, 0.004);
  b.decal('plate', 0.4, 0.13, 0, 0.72, -5.268, Math.PI).decal('plate', 0.4, 0.13, 0, 0.62, 5.348);
  b.mud = null;
}
/** carro da fila ao longe: poucas faces, mesma silhueta */
export function carrinho(b: Mb): void {
  b.use(S.paint, 0xffffff).box(1.74, 0.56, 4.1, 0, 0.62, 0, 0.12);
  b.use(S.plastic, 0x10161b).box(1.5, 0.5, 2.1, 0, 1.1, -0.25, 0.16);
  b.use(S.paint, 0xffffff).box(1.36, 0.06, 1.5, 0, 1.38, -0.3, 0.03);
  b.both(() => {
    for (const z of [1.3, -1.3]) b.use(S.rubber, 0x141516).cyl(0.31, 0.2, 'x', 0.8, 0.31, z, 10, 0);
    b.light(0xd8d4c8, 0.3).box(0.3, 0.12, 0.03, 0.62, 0.72, 2.06, 0.01);
    b.light(0xb02a1c, 0.35).box(0.28, 0.14, 0.03, 0.66, 0.74, -2.06, 0.01);
  });
}
