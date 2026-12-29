/* ============================================================
 *  GARIMPO — objetos de verdade da loja, da mochila e do terreno (kit src/3d/model):
 *  dinamite, poço, bomba, cano, peças da oficina, comida, água, galão, lanterna, cinta,
 *  saco, pepita, vagonete e os conjuntos dos ajudantes.
 *  O MESMO modelo aparece no mundo e na figurinha da loja (shop.ts).
 * ============================================================ */
import * as THREE from 'three';
import { S, type Surf } from '../../3d/model/mats';
import { type Mb, part, type P2, type P3 } from '../../3d/model/mb';
import { K, steering, wheelMesh } from '../../3d/model/parts';
import { rnd, tone } from '../../3d/model/build';

const CLOTH: Surf = [0.95, 0, 0.1, 0];
const q = (b: Mb, n: number): number => (b.far ? 6 : b.lo ? Math.max(6, n >> 1) : n);
const ring = (n: number, rx: number, ry: number, z: number, y = 0): P3[] => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * 6.2832) * rx, y + Math.sin((k / n) * 6.2832) * ry, z] as P3);

/* ------------------------------ água e terreno ------------------------------ */
/** feixe de bananas de dinamite: papel encerado, fita, cordel e pavio trançado (pé em y = 0) */
export function dynamite(b: Mb): void {
  const R = 0.05;
  const at: P2[] = [[0, 0], [2 * R, 0], [-2 * R, 0], [R, 1.73 * R], [-R, 1.73 * R], [R, -1.73 * R], [-R, -1.73 * R]];
  at.forEach(([x, z], i) => {
    const h = 0.4 + (rnd(i) - 0.5) * 0.014;
    b.use([0.62, 0, 0.12, 0.04], tone(0xb5301f, 0.88 + 0.22 * rnd(i + 3)));
    b.lathe([[0, 0], [R * 0.8, 0], [R * 0.97, 0.012], [R * 0.97, h - 0.014], [R * 0.84, h - 0.002], [R * 0.7, h - 0.004], [R * 0.62, h - 0.014], [0, h - 0.016]], 'y', x, 0, z, q(b, 18));
    b.fine(() => b.use([0.7, 0, 0.1, 0], 0xe6d3a6).cyl(R * 0.995, 0.07, 'y', x, 0.19 + rnd(i) * 0.02, z, 18, 0));
  });
  // fita preta e cordel
  b.use([0.5, 0, 0.1, 0], 0x1f1e1d).lathe([[0.146, 0.285], [0.153, 0.29], [0.153, 0.335], [0.146, 0.34]], 'y', 0, 0, 0, q(b, 26));
  b.fine(() => {
    b.use(CLOTH, 0xc9ab74);
    for (const y of [0.075, 0.088, 0.101]) b.tube(Array.from({ length: 13 }, (_, k) => [Math.cos((k / 12) * 6.2832) * 0.151, y + 0.003 * Math.sin(k * 2), Math.sin((k / 12) * 6.2832) * 0.151] as P3), 0.0055, 6, 3);
  });
  // pavio
  b.use(CLOTH, 0xd8d2bd).tube([[0, 0.37, 0], [0.004, 0.46, 0.004], [0.05, 0.53, 0.02], [0.1, 0.52, 0.03], [0.13, 0.56, 0.02]], 0.0085, q(b, 9), b.lo ? 2 : 6);
  b.use([0.9, 0, 0, 0], 0x2a2521).ball(0.012, 0.131, 0.563, 0.02, 8);
}
export const buildDynamite = (): THREE.Group => part(dynamite, 26, 0.03);

/** poço de anel de concreto com roldana, corda, balde e telhadinho de tábua */
export function well(b: Mb): void {
  b.mud = { y0: 0, y1: 0.45, k: 0.5 };
  const n = q(b, 34);
  // dois anéis pré-moldados com junta, borda gasta e a água escura no fundo
  b.use([0.92, 0, 0.35, 0.25], 0xa8a196).lathe([[1.08, 0], [1.08, 0.37], [1.06, 0.385], [1.06, 0.4], [1.08, 0.415], [1.08, 0.78], [1.05, 0.82], [0.86, 0.82], [0.83, 0.78], [0.83, 0.1]], 'y', 0, 0, 0, n);
  b.use([0.06, 0, 0, 0], 0x14242a).cyl(0.84, 0.02, 'y', 0, 0.16, 0, n, 0);
  const wood = 0x7d5b3c;
  for (const s of [1, -1]) {
    b.use([0.85, 0, 0.2, 0.1], tone(wood, s > 0 ? 1 : 0.92)).box(0.13, 2.35, 0.13, s * 0.98, 1.17, 0, b.lo ? 0 : 0.016);
    if (!b.far) b.bar([s * 0.98, 1.7, 0], [s * 0.98, 2.08, 0.42], 0.03, q(b, 8)).bar([s * 0.98, 1.7, 0], [s * 0.98, 2.08, -0.42], 0.03, q(b, 8));
  }
  b.use([0.85, 0, 0.2, 0.1], wood).box(2.5, 0.1, 0.1, 0, 2.36, 0, b.lo ? 0 : 0.012);
  // telhado: tábuas sobrepostas, cada uma com seu tom
  for (const s of [1, -1])
    b.at(0, 2.42, 0, () => {
      const m = b.far ? 1 : 5;
      for (let i = 0; i < m; i++) b.use([0.88, 0, 0.25, 0.06], tone(0x8a6646, 0.78 + 0.34 * rnd(i + (s > 0 ? 9 : 2)))).box(2.62 + 0.05 * rnd(i), 0.026, (0.86 / m) * 1.16, 0.02 * (rnd(i + 4) - 0.5), 0.012 + (b.far ? 0 : 0.004), 0.1 + (0.86 / m) * (i + 0.42), b.lo ? 0 : 0.005, b.far ? 0 : -0.05);
    }, s > 0 ? 0.52 : -0.52, s > 0 ? 0 : 0, 0);
  // eixo com corda enrolada e manivela
  b.use([0.8, 0, 0.2, 0], 0x96714a).cyl(0.085, 1.72, 'x', 0, 1.62, 0, q(b, 16), 0.01);
  b.use(CLOTH, 0xbfa06a);
  if (b.lo) b.cyl(0.11, 0.42, 'x', 0.05, 1.62, 0, q(b, 14), 0);
  else for (let i = 0; i < 9; i++) b.lathe([[0.1, -0.02], [0.12, 0], [0.1, 0.02]], 'x', -0.13 + i * 0.042, 1.62, 0, 16);
  b.tube([[0.12, 1.6, 0.11], [0.12, 1.35, 0.11], [0.12, 1.12, 0.1]], 0.014, q(b, 7), 2);
  b.use([0.45, 0.8, 0.3, 0.05], 0x74797d).tube([[0.9, 1.62, 0], [1.16, 1.62, 0], [1.16, 1.36, 0.1], [1.34, 1.36, 0.1]], 0.017, q(b, 9), b.lo ? 1 : 4);
  if (b.far) return;
  // balde de aduelas com aros
  b.at(0.12, 0.84, 0.1, () => {
    b.use([0.85, 0, 0.2, 0.1], 0x8d6844).lathe([[0, 0], [0.12, 0], [0.15, 0.24], [0.134, 0.24], [0.106, 0.02], [0, 0.02]], 'y', 0, 0, 0, q(b, 18));
    b.use([0.45, 0.8, 0.3, 0], 0x5e6367);
    for (const [y, r] of [[0.05, 0.128], [0.19, 0.146]]) b.lathe([[r, y - 0.012], [r + 0.004, y - 0.012], [r + 0.006, y + 0.012], [r, y + 0.012]], 'y', 0, 0, 0, q(b, 18));
    b.tube([[0.147, 0.22, 0], [0.1, 0.32, 0], [0, 0.35, 0], [-0.1, 0.32, 0], [-0.147, 0.22, 0]], 0.006, 6, 3);
  });
}
export const buildWell = (): THREE.Group => part(well, 36, 0.1);

/** motobomba a diesel em patins: motor com aletas, tanque, escape, voluta, bocais com flange */
export function pump(b: Mb): void {
  b.mud = { y0: 0, y1: 0.4, k: 0.6 };
  const yel = K.yellow;
  b.use([0.5, 0.25, 0.3, 0.2], K.charD);
  for (const s of [1, -1]) {
    b.box(1.9, 0.1, 0.09, 0, 0.09, s * 0.42, b.lo ? 0 : 0.012);
    b.tube([[-0.95, 0.09, s * 0.42], [-1.04, 0.13, s * 0.42], [-1.08, 0.2, s * 0.42]], 0.045, q(b, 8), 3);
    b.tube([[0.95, 0.09, s * 0.42], [1.04, 0.13, s * 0.42], [1.08, 0.2, s * 0.42]], 0.045, q(b, 8), 3);
  }
  for (const x of [-0.8, -0.1, 0.5]) b.box(0.1, 0.06, 0.84, x, 0.15, 0, b.lo ? 0 : 0.008);
  // gaiola de tubo
  b.use([0.35, 0.1, 0.25, 0.1], yel);
  for (const s of [1, -1]) b.tube([[-0.92, 0.14, s * 0.42], [-0.92, 1.08, s * 0.42], [-0.86, 1.14, s * 0.42], [0.12, 1.14, s * 0.42], [0.18, 1.08, s * 0.42], [0.18, 0.14, s * 0.42]], 0.026, q(b, 10), b.lo ? 1 : 3);
  for (const x of [-0.86, 0.12]) b.bar([x, 1.14, -0.42], [x, 1.14, 0.42], 0.024, q(b, 9));
  // motor
  b.use([0.6, 0.35, 0.35, 0.1], 0x565b60).box(0.56, 0.4, 0.42, -0.4, 0.42, 0, b.lo ? 0 : 0.03);
  if (b.lo) b.box(0.4, 0.24, 0.36, -0.4, 0.72, 0, 0);
  else for (let i = 0; i < 9; i++) b.box(0.44, 0.012, 0.38, -0.4, 0.635 + i * 0.026, 0, 0.004);
  b.use([0.45, 0.6, 0.2, 0.1], 0x7d8387).box(0.34, 0.07, 0.3, -0.4, 0.9, 0, b.lo ? 0 : 0.02);
  // tanque com tampa, ventoinha com grade, filtro de ar, escape
  b.use([0.32, 0, 0.18, 0.05], yel).box(0.62, 0.17, 0.5, -0.4, 1.04, 0, b.lo ? 0.01 : 0.05);
  b.use(S.plastic, K.black).cyl(0.045, 0.04, 'y', -0.55, 1.14, 0.08, q(b, 16), 0.008);
  b.use([0.5, 0.1, 0.2, 0.1], yel).cyl(0.23, 0.12, 'x', -0.76, 0.5, 0, q(b, 26), 0.03);
  b.fine(() => {
    b.use(S.plastic, K.black);
    for (let i = 0; i < 5; i++) b.lathe([[0.05 + i * 0.034, -0.006], [0.062 + i * 0.034, -0.006], [0.062 + i * 0.034, 0.004], [0.05 + i * 0.034, 0.004]], 'x', -0.824, 0.5, 0, 22);
    b.use([0.55, 0, 0.1, 0], 0x1c1d1f).cyl(0.085, 0.2, 'z', -0.2, 0.8, 0.27, 18, 0.02);
    // mangueira do diesel, vela, plaquinha
    b.use(S.rubber, 0x1d1d1e).tube([[-0.3, 0.97, 0.25], [-0.24, 0.9, 0.34], [-0.2, 0.7, 0.33], [-0.26, 0.55, 0.24]], 0.012, 7, 5);
    b.use(S.steel, 0xd2d6d8).box(0.13, 0.07, 0.004, -0.42, 0.44, 0.214, 0.001);
  });
  b.use([0.7, 0.6, 0.5, 0], 0x6f4a38).tube([[-0.5, 0.78, -0.18], [-0.52, 0.82, -0.32], [-0.52, 1.0, -0.36], [-0.52, 1.3, -0.36], [-0.56, 1.36, -0.36]], 0.03, q(b, 10), b.lo ? 1 : 4);
  b.cyl(0.062, 0.26, 'y', -0.52, 1.06, -0.36, q(b, 14), 0.02);
  // voluta da bomba, bocais com flange e parafusos
  const blue = 0x2d6f86;
  b.use([0.42, 0.2, 0.25, 0.1], blue).lathe([[0, -0.13], [0.2, -0.13], [0.27, -0.09], [0.295, 0], [0.27, 0.09], [0.2, 0.13], [0, 0.13]], 'x', 0.32, 0.45, 0, q(b, 30));
  b.cyl(0.12, 0.16, 'x', 0.1, 0.45, 0, q(b, 18), 0.01);
  const flange = (x: number, y: number, z: number, ax: 'x' | 'y', r: number) => {
    b.use([0.42, 0.3, 0.25, 0.05], blue).cyl(r, 0.028, ax, x, y, z, q(b, 24), 0.005);
    b.fine(() => {
      b.use(S.steel, 0xb4b9bc);
      for (let i = 0; i < 6; i++) {
        const c = Math.cos(i * 1.0472) * r * 0.8;
        const s = Math.sin(i * 1.0472) * r * 0.8;
        if (ax === 'x') b.cyl(0.012, 0.046, 'x', x, y + c, z + s, 6, 0.002);
        else b.cyl(0.012, 0.046, 'y', x + c, y, z + s, 6, 0.002);
      }
    });
  };
  b.use([0.42, 0.2, 0.25, 0.1], blue).cyl(0.085, 0.24, 'x', 0.56, 0.45, 0, q(b, 18), 0).cyl(0.075, 0.34, 'y', 0.32, 0.86, 0.12, q(b, 18), 0);
  flange(0.67, 0.45, 0, 'x', 0.135);
  flange(0.32, 1.02, 0.12, 'y', 0.12);
  // mangote preto de sucção
  b.use([0.8, 0, 0.1, 0], 0x202123).tube([[0.69, 0.45, 0], [0.9, 0.44, 0.02], [1.06, 0.3, 0.12], [1.1, 0.1, 0.3]], 0.075, q(b, 14), b.lo ? 2 : 6);
}
export const buildPump = (): THREE.Group => part(pump, 36, 0.1);

/** tubo de PVC azul com bolsa, joelho e borracha (só figurinha: no chão o cano segue o terreno) */
export function pipeBits(b: Mb): void {
  const blue = 0x2f6fa6;
  b.use([0.4, 0, 0.12, 0.02], blue);
  b.pipe(0.075, 0.064, 0.95, 'x', -0.05, 0.085, 0, 28).pipe(0.09, 0.076, 0.13, 'x', 0.45, 0.085, 0, 28);
  b.pipe(0.075, 0.064, 0.8, 'x', -0.12, 0.085, 0.2, 28).pipe(0.09, 0.076, 0.13, 'x', 0.3, 0.085, 0.2, 28);
  b.use(S.rubber, 0x1a1a1b).lathe([[0.09, -0.012], [0.098, 0], [0.09, 0.012]], 'x', 0.47, 0.085, 0, 26);
  b.use([0.38, 0, 0.12, 0.02], tone(blue, 1.12)).tube([[-0.28, 0.24, 0.1], [0, 0.24, 0.1], [0.11, 0.25, 0.1], [0.17, 0.32, 0.1], [0.18, 0.46, 0.1]], 0.078, 24, 7, false);
  b.pipe(0.094, 0.078, 0.1, 'x', -0.26, 0.24, 0.1, 28).pipe(0.094, 0.078, 0.1, 'y', 0.18, 0.44, 0.1, 28);
}

/* ------------------------------ oficina ------------------------------ */
/** buchas de bronze com flange e pino temperado */
export function bushKit(b: Mb): void {
  b.use([0.3, 0.9, 0.15, 0], 0xb98a45);
  b.pipe(0.09, 0.062, 0.16, 'y', -0.12, 0.08, 0, 34).pipe(0.115, 0.062, 0.02, 'y', -0.12, 0.17, 0, 34);
  b.at(0.1, 0.09, 0.06, () => b.pipe(0.09, 0.062, 0.16, 'z', 0, 0, 0, 34).pipe(0.115, 0.062, 0.02, 'z', 0, 0, 0.09, 34), 0, 0.5, 0);
  b.use([0.18, 1, 0.05, 0], 0xd5d9dc);
  b.at(0.02, 0.05, 0.25, () => b.cyl(0.045, 0.4, 'x', 0, 0, 0, 26, 0.012).use([0.4, 0.8, 0.1, 0], 0x8a8f93).cyl(0.062, 0.03, 'x', -0.2, 0, 0, 6, 0.006), 0, -0.25, 0);
  b.use(S.rubber, 0x1b1b1c).lathe([[0.066, 0.186], [0.088, 0.186], [0.092, 0.194], [0.088, 0.202], [0.066, 0.202]], 'y', -0.12, 0, 0, 30);
}
/** cilindro hidráulico curto com olhais, haste cromada e mangueira */
export function hydraulic(b: Mb): void {
  b.at(0, 0.12, 0, () => {
    b.use([0.35, 0.1, 0.2, 0.08], K.yellow).lathe([[0, -0.36], [0.07, -0.36], [0.075, -0.35], [0.075, 0.14], [0.085, 0.145], [0.085, 0.2], [0.075, 0.21], [0.032, 0.21]], 'x', 0, 0, 0, 30);
    b.use(S.chrome, 0xe9edf0).cyl(0.032, 0.26, 'x', 0.33, 0, 0, 24, 0.004);
    b.use([0.45, 0.6, 0.2, 0.05], 0x5d6266);
    for (const x of [-0.42, 0.5]) b.pipe(0.066, 0.034, 0.07, 'z', x, 0, 0, 26).box(0.07, 0.07, 0.06, x + (x < 0 ? 0.055 : -0.055), 0, 0, 0.008);
    b.use(S.steel, 0xbec3c6).cyl(0.02, 0.05, 'y', -0.28, 0.09, 0, 6, 0.004).cyl(0.02, 0.05, 'y', 0.1, 0.09, 0, 6, 0.004);
    b.use([0.75, 0, 0.1, 0], 0x1e1f21).tube([[-0.28, 0.11, 0], [-0.26, 0.2, 0.03], [-0.1, 0.26, 0.08], [0.05, 0.2, 0.05], [0.1, 0.11, 0]], 0.018, 12, 7);
  });
}
/** chicote elétrico: feixe com espiral, ramais coloridos e conectores */
export function harness(b: Mb): void {
  const loop: P3[] = Array.from({ length: 15 }, (_, k) => [Math.cos(k * 0.5) * (0.2 - k * 0.003), 0.03 + k * 0.004, Math.sin(k * 0.5) * (0.2 - k * 0.003)] as P3);
  b.use([0.7, 0, 0.1, 0], 0x222325).tube(loop, 0.02, 12, 5);
  const end = loop[14];
  const cols = [0xd23c2a, 0xe8b21f, 0x2f7fd0, 0x3a9a4a, 0xe8e6df];
  cols.forEach((c, i) => b.use([0.45, 0, 0, 0], c).tube([end, [end[0] + 0.05 + i * 0.012, 0.1, end[2] + 0.02 + i * 0.03], [0.22 + i * 0.01, 0.12 + 0.012 * i, -0.02 + i * 0.05], [0.33, 0.1, -0.05 + i * 0.045]], 0.0075, 8, 7));
  b.use([0.5, 0, 0.1, 0], 0x2b2c2f).box(0.07, 0.06, 0.25, 0.36, 0.1, 0.04, 0.01);
  b.use([0.5, 0, 0.1, 0], 0x9a9da0);
  for (let i = 0; i < 5; i++) b.box(0.03, 0.03, 0.028, 0.4, 0.1, -0.05 + i * 0.045, 0.004);
  b.use(CLOTH, 0x101112);
  for (const k of [2, 5, 8]) b.at(loop[k][0], loop[k][1], loop[k][2], () => b.cyl(0.026, 0.045, 'x', 0, 0, 0, 14, 0.003), 0, -k * 0.5 - 1.57, 0);
}
/** disco de freio ventilado e duas pastilhas */
export function brakes(b: Mb): void {
  b.at(0, 0.22, 0, () => {
    b.use([0.28, 0.95, 0.1, 0], 0xc3c8cb).pipe(0.22, 0.12, 0.012, 'z', 0, 0, 0.014, 48).pipe(0.22, 0.12, 0.012, 'z', 0, 0, -0.014, 48);
    b.use([0.55, 0.6, 0.3, 0], 0x6d7174).pipe(0.215, 0.15, 0.018, 'z', 0, 0, 0, 40);
    b.lathe([[0.13, 0.02], [0.13, 0.05], [0.12, 0.062], [0.04, 0.062], [0.04, 0.052], [0.115, 0.048], [0.12, 0.02]], 'z', 0, 0, 0, 40);
    b.use(S.steel, 0xb9bec1);
    for (let i = 0; i < 5; i++) b.cyl(0.013, 0.03, 'z', Math.cos(i * 1.2566) * 0.08, Math.sin(i * 1.2566) * 0.08, 0.068, 6, 0.003);
  }, -0.12, 0.35, 0);
  for (const [x, z, r] of [[0.2, 0.18, 0.35], [-0.1, 0.24, -0.25]])
    b.at(x, 0.06, z, () => {
      const arc = (r0: number, r1: number, a: number): P2[] => [...Array.from({ length: 9 }, (_, i) => [Math.sin(-a + (i / 8) * 2 * a) * r1, Math.cos(-a + (i / 8) * 2 * a) * r1 - 0.2] as P2), ...Array.from({ length: 9 }, (_, i) => [Math.sin(a - (i / 8) * 2 * a) * r0, Math.cos(a - (i / 8) * 2 * a) * r0 - 0.2] as P2)];
      b.use([0.45, 0.6, 0.2, 0], 0x3b3e42).face(arc(0.15, 0.25, 0.42), 0.012, 0, 0, 0, 0.003);
      b.use([0.9, 0.1, 0.15, 0], 0x7b4a35).face(arc(0.16, 0.24, 0.36), 0.02, 0, 0, 0.016, 0.004);
    }, -0.25, r, 0);
}
/** caixa de ferramentas aberta com chaves (revisão) */
export function toolbox(b: Mb): void {
  const red = 0xb8291d;
  b.use([0.3, 0.1, 0.15, 0.04], red).box(0.56, 0.2, 0.26, 0, 0.1, 0, 0.012).box(0.55, 0.02, 0.25, 0, 0.21, 0, 0.004);
  b.use([0.6, 0.2, 0.1, 0], 0x2a2c2f).box(0.5, 0.012, 0.21, 0, 0.222, 0, 0.002);
  b.use([0.3, 0.1, 0.15, 0.04], red).at(0, 0.22, -0.13, () => b.box(0.56, 0.16, 0.03, 0, 0.08, 0, 0.008), -0.35);
  b.use(S.chrome, 0xd8dcdf);
  for (const x of [-0.16, 0.16]) b.box(0.05, 0.06, 0.012, x, 0.19, 0.135, 0.004);
  b.use([0.5, 0, 0, 0], 0x1c1c1e).tube([[-0.1, 0.1, 0.13], [-0.09, 0.12, 0.165], [0.09, 0.12, 0.165], [0.1, 0.1, 0.13]], 0.011, 9, 4);
  // chave combinada, chave de fenda e martelo
  b.at(0.02, 0.24, 0.02, () => {
    b.use([0.22, 1, 0.05, 0], 0xd9dde0).box(0.3, 0.012, 0.024, 0, 0, 0, 0.004).pipe(0.034, 0.019, 0.016, 'y', 0.17, 0, 0, 24);
    b.plan([[-0.14, -0.02], [-0.17, -0.036], [-0.215, -0.034], [-0.19, -0.012], [-0.19, 0.012], [-0.215, 0.034], [-0.17, 0.036], [-0.14, 0.02]], 0.014, 0, 0, 0, 0.003);
  }, 0, 0.3, 0);
  b.at(-0.06, 0.25, -0.05, () => b.use([0.35, 0, 0, 0], 0xe8a51c).cyl(0.02, 0.13, 'x', -0.1, 0, 0, 12, 0.006).use(S.chrome, 0xdfe3e6).cyl(0.006, 0.2, 'x', 0.06, 0, 0, 10, 0.001), 0, -0.15, 0);
}

/* ------------------------------ mochila ------------------------------ */
/** marmita de alumínio com arroz, feijão, bife e couve */
export function lunchbox(b: Mb): void {
  b.use([0.38, 0.9, 0.25, 0.02], 0xc3c8cb).lathe([[0, 0], [0.12, 0], [0.128, 0.008], [0.135, 0.075], [0.142, 0.078], [0.142, 0.084], [0.13, 0.084], [0.124, 0.014], [0, 0.012]], 'y', 0, 0, 0, 40);
  b.use([0.75, 0, 0, 0], 0xf0ead8);
  for (let i = 0; i < 90; i++) {
    const a = 1.7 + rnd(i) * 2.6;
    const r = 0.115 * Math.sqrt(rnd(i + 31));
    b.at(Math.cos(a) * r, 0.074 + 0.022 * (1 - r / 0.12) + 0.004 * rnd(i + 7), Math.sin(a) * r, () => b.ball(0.0055, 0, 0, 0, 5, 2, 0.8, 0.8), 0, rnd(i + 3) * 3, 0);
  }
  b.use([0.75, 0, 0, 0], 0xe9e2cc).ball(0.075, -0.045, 0.045, 0.01, 14, 1, 0.55, 1.25);
  b.use([0.35, 0, 0, 0], 0x3c2015).ball(0.06, 0.03, 0.05, 0.065, 14, 1.2, 0.42, 0.85);
  for (let i = 0; i < 26; i++) b.use([0.3, 0, 0, 0], tone(0x54301f, 0.8 + 0.5 * rnd(i))).ball(0.0085, 0.03 + (rnd(i) - 0.5) * 0.11, 0.072 + 0.006 * rnd(i + 2), 0.065 + (rnd(i + 9) - 0.5) * 0.07, 7, 1.4, 0.8, 0.9);
  b.at(0.06, 0.088, -0.035, () => {
    b.use([0.5, 0, 0.3, 0], 0x5e3420).surf((u, v) => {
      const a = u * 6.2832;
      const r = (0.05 + 0.008 * Math.sin(a * 3 + 1)) * Math.min(1, v * 1.15);
      return [Math.cos(a) * r * 1.25, 0.014 * Math.sqrt(Math.max(0, 1 - v * v)) + 0.0015 * Math.sin(a * 9 + v * 20), Math.sin(a) * r * 0.85];
    }, 26, 8, { crease: 60, flip: true });
    b.use([0.6, 0, 0.1, 0], 0x2e1a10);
    for (let i = -1; i < 2; i++) b.bar([-0.035, 0.015, i * 0.018], [0.035, 0.015, i * 0.018 + 0.008], 0.0025, 5);
  }, 0.15, 0.4, 0.1);
  for (let i = 0; i < 9; i++) b.use([0.5, 0, 0.1, 0], tone(0x3f7a2c, 0.7 + 0.6 * rnd(i))).tube([[-0.02 + 0.012 * i, 0.082, -0.09 + 0.012 * rnd(i)], [0 + 0.012 * i, 0.1 + 0.01 * rnd(i + 2), -0.075], [0.01 + 0.011 * i, 0.084, -0.05 - 0.02 * rnd(i + 5)]], 0.004, 5, 4);
}
/** pão francês com queijo e mortadela no papel */
export function sandwich(b: Mb): void {
  const half = (y: number, up: 1 | -1) =>
    b.use([0.62, 0, 0.35, 0.12], up > 0 ? 0xc98a45 : 0xd9a566).surf((u, v) => {
      const a = u * Math.PI;
      const z = (v - 0.5) * 0.25;
      const w = Math.sqrt(Math.max(0, 1 - ((v - 0.5) * 2) ** 4));
      const cut = up > 0 ? 0.008 * Math.exp(-(((u - 0.5) * 10) ** 2)) : 0;
      return [Math.cos(a) * 0.056 * w * up, y + up * (Math.sin(a) * (up > 0 ? 0.046 : 0.026) - cut) * w, z];
    }, 20, 22, { crease: 60 });
  half(0.052, 1);
  half(0.034, -1);
  b.use([0.8, 0, 0, 0], 0xf1dfb6).box(0.1, 0.004, 0.225, 0, 0.034, 0, 0.001).box(0.1, 0.004, 0.225, 0, 0.052, 0, 0.001);
  const leaf = (y: number, c: number, w: number, k: number, sf: Surf) => b.use(sf, c).surf((u, v) => [(u - 0.5) * w * (1 + 0.05 * Math.sin(v * 30)), y + 0.003 * Math.sin(v * k + u * 4) - Math.abs(u - 0.5) ** 4 * 0.12, (v - 0.5) * 0.225], 8, 24, { two: 0.0025, crease: 70 });
  leaf(0.038, 0x5f9a35, 0.142, 40, [0.5, 0, 0.1, 0]);
  leaf(0.043, 0xd98a80, 0.13, 26, [0.45, 0, 0.1, 0]);
  leaf(0.048, 0xf0bd3e, 0.128, 12, [0.42, 0, 0, 0]);
  // papel de pão
  b.use([0.9, 0, 0.1, 0], 0xe6dcc6).surf((u, v) => {
    const a = Math.PI * (0.93 + u * 1.14);
    return [Math.cos(a) * (0.068 + 0.004 * Math.sin(v * 21)), 0.052 + Math.sin(a) * 0.056 + 0.003 * Math.sin(v * 17 + u * 9), -0.04 + v * 0.19 + 0.006 * Math.sin(u * 20) * v];
  }, 26, 12, { two: 0.0012, crease: 40 });
}
/** garrafa de plástico com rótulo, gomos e água */
export function bottle(b: Mb): void {
  b.use([0.1, 0, 0, 0], 0x7fc4dc).lathe([[0, 0.006], [0.026, 0.006], [0.029, 0.014], [0.029, 0.135], [0, 0.136]], 'y', 0, 0, 0, 26);
  b.use([0.45, 0, 0, 0], 0x2471b8).cyl(0.0325, 0.055, 'y', 0, 0.092, 0, 32, 0.001);
  b.use([0.45, 0, 0, 0], 0xf4f6f7).cyl(0.0328, 0.012, 'y', 0, 0.092, 0, 32, 0.001);
  b.use([0.4, 0, 0, 0], 0x1f5fa3).cyl(0.0155, 0.018, 'y', 0, 0.219, 0, 24, 0.002);
  b.glass(0xd6eef6, 0.3).lathe([[0, 0], [0.027, 0], [0.032, 0.006], [0.032, 0.022], [0.0295, 0.026], [0.032, 0.03], [0.032, 0.044], [0.0295, 0.048], [0.032, 0.052], [0.032, 0.14], [0.03, 0.152], [0.02, 0.182], [0.013, 0.194], [0.013, 0.212]], 'y', 0, 0, 0, 32);
}
/** galão de 20 L de aço prensado com três alças */
export function jerrycan(b: Mb): void {
  const c = 0x9c2b1e;
  const body: P2[] = [[-0.17, 0.012], [-0.158, 0], [0.158, 0], [0.17, 0.012], [0.17, 0.33], [0.1, 0.42], [-0.158, 0.42], [-0.17, 0.408]];
  b.use([0.4, 0.2, 0.3, 0.1], c).face(body, 0.15, 0, 0, 0, 0.022);
  for (const s of [1, -1]) {
    b.use([0.4, 0.2, 0.3, 0.1], tone(c, 0.86));
    b.bar([-0.12, 0.08, s * 0.077], [0.12, 0.31, s * 0.077], 0.011, 8).bar([0.12, 0.08, s * 0.077], [-0.12, 0.31, s * 0.077], 0.011, 8);
  }
  b.use([0.45, 0.6, 0.3, 0.05], tone(c, 0.7)).box(0.33, 0.4, 0.008, 0, 0.21, 0, 0.002);
  b.use([0.4, 0.2, 0.3, 0.1], c);
  for (const z of [-0.05, 0, 0.05]) b.tube([[-0.13, 0.415, z], [-0.12, 0.462, z], [0.02, 0.462, z], [0.035, 0.415, z]], 0.0095, 9, 3);
  b.use([0.4, 0.8, 0.2, 0], 0x8f9599).at(0.135, 0.38, 0, () => b.cyl(0.033, 0.05, 'y', 0, 0.02, 0, 20, 0.004).box(0.1, 0.012, 0.05, -0.005, 0.05, 0, 0.004).cyl(0.007, 0.09, 'z', -0.04, 0.04, 0, 8, 0.001), 0, 0, -0.9);
}
/** cinta de reboque enrolada com catraca e ganchos */
export function strap(b: Mb): void {
  b.at(0, 0.1, 0, () => {
    for (let i = 0; i < 7; i++) b.use([0.85, 0, 0.08, 0], tone(0xe0801c, i % 2 ? 0.86 : 1.02)).pipe(0.1 - i * 0.011, 0.091 - i * 0.011, 0.06, 'z', 0, 0, 0, 34);
    b.use([0.85, 0, 0.08, 0], 0xe0801c).box(0.2, 0.007, 0.06, 0.09, -0.097, 0, 0.001);
  });
  b.use([0.3, 0.9, 0.15, 0], 0xb7bdc0);
  for (const s of [1, -1]) b.at(0.2, 0.02, s * 0.036, () => b.face([[-0.05, -0.016], [0.07, -0.016], [0.08, 0.02], [0.02, 0.05], [-0.05, 0.03]], 0.005, 0, 0, 0, 0.001).cyl(0.03, 0.008, 'z', 0.0, 0.016, 0, 14, 0.001));
  b.cyl(0.008, 0.085, 'z', 0.2, 0.036, 0, 12, 0.002).cyl(0.014, 0.075, 'z', 0.27, 0.01, 0, 12, 0.002);
  b.use([0.5, 0, 0.1, 0], 0x1f2022).at(0.2, 0.06, 0, () => b.box(0.1, 0.014, 0.075, 0.03, 0.01, 0, 0.005), 0, 0, 0.5);
  b.use([0.3, 0.9, 0.15, 0], 0xa8aeb2).tube([[0.27, 0.01, 0], [0.34, 0.012, 0], [0.39, 0.02, 0], [0.4, 0.055, 0], [0.365, 0.07, 0]], 0.011, 11, 6);
}
/** lanterna de alumínio com aletas, botão e refletor aceso */
export function torch(b: Mb): void {
  b.at(0, 0.045, 0, () => {
    b.use([0.38, 0.75, 0.12, 0], 0x2f3337).lathe([[0, -0.13], [0.021, -0.13], [0.0235, -0.125], [0.0235, -0.1], [0.0215, -0.097], [0.0215, 0.04], [0.026, 0.05], [0.026, 0.062], [0.0385, 0.092], [0.0405, 0.1], [0.0405, 0.122], [0.0375, 0.124], [0.035, 0.112]], 'x', 0, 0, 0, 34);
    b.use([0.45, 0.6, 0.1, 0], 0x24272a);
    for (let i = 0; i < 9; i++) b.lathe([[0.0215, -0.004], [0.0232, 0], [0.0215, 0.004]], 'x', -0.085 + i * 0.012, 0, 0, 26);
    b.use([0.5, 0, 0, 0], 0xd9481c).cyl(0.008, 0.008, 'y', 0.035, 0.024, 0, 14, 0.002);
    b.use([0.15, 0.6, 0, 0], 0xfff4d0, 0.75).lathe([[0, 0.088], [0.012, 0.09], [0.035, 0.114]], 'x', 0, 0, 0, 30);
    b.light(0xfffbe8, 1.4).ball(0.0095, 0.098, 0, 0, 12);
  }, 0, -0.5, 0.05);
}
/** saco de juta com boca amarrada e cascalho */
export function sack(b: Mb): void {
  b.use([1, 0, 0.35, 0.05], 0xb08d5c).loft(
    ([[0.0, 0.13, 0.1], [0.02, 0.17, 0.125], [0.14, 0.19, 0.145], [0.26, 0.17, 0.13], [0.34, 0.1, 0.085], [0.375, 0.045, 0.042], [0.4, 0.05, 0.046], [0.45, 0.085, 0.07]] as P3[]).map(([y, rx, rz], i) => Array.from({ length: 26 }, (_, k) => {
      const a = (k / 26) * 6.2832;
      const w = 1 + (0.05 + (i > 3 ? 0.07 : 0)) * Math.sin(a * 7 + i) * (i ? 1 : 0.3) + 0.03 * Math.sin(a * 3 + i * 1.7);
      return [Math.cos(a) * rx * w, y + 0.01 * Math.sin(a * 2 + i), -Math.sin(a) * rz * w] as P3;
    })),
    60,
  );
  b.use(CLOTH, 0x6e5230).lathe([[0.046, 0.362], [0.06, 0.37], [0.06, 0.385], [0.046, 0.392]], 'y', 0, 0, 0, 20);
  for (let i = 0; i < 16; i++) b.use([0.85, 0, 0.3, 0], tone(i % 5 ? 0x8a7f72 : 0xa35f3c, 0.75 + 0.5 * rnd(i))).ball(0.016 + 0.016 * rnd(i + 3), 0.17 + 0.15 * rnd(i + 1), 0.014, 0.04 + 0.15 * (rnd(i + 6) - 0.2), 8, 1.2, 0.75, 1);
}
/** pepitas de ouro: caroços amassados de verdade */
export function nuggets(b: Mb): void {
  const one = (x: number, y: number, z: number, r: number, sd: number) =>
    b.use([0.24, 1, 0.12, 0], tone(0xe5a92c, 0.9 + 0.2 * rnd(sd))).surf((u, v) => {
      const a = u * 6.2832;
      const p = v * Math.PI;
      const n = 1 + 0.16 * Math.sin(a * 2 + sd) * Math.sin(p) + 0.12 * Math.sin(a * 5 + p * 4 + sd * 2) * Math.sin(p) + 0.09 * Math.cos(p * 6 + sd);
      return [x + Math.sin(p) * Math.cos(a) * r * n * 1.2, y + Math.cos(p) * r * n * 0.78, z - Math.sin(p) * Math.sin(a) * r * n];
    }, 30, 18, { crease: 38 });
  one(0, 0.035, 0, 0.045, 1);
  one(0.075, 0.022, 0.03, 0.027, 4);
  one(-0.06, 0.02, 0.045, 0.024, 7);
  one(0.02, 0.014, 0.075, 0.017, 9);
}
/** balde de zinco com alça e pegador */
export function pail(b: Mb): void {
  b.use([0.35, 0.9, 0.25, 0.03], 0xaab4ba).lathe([[0, 0], [0.105, 0], [0.112, 0.006], [0.128, 0.11], [0.132, 0.114], [0.131, 0.12], [0.145, 0.235], [0.152, 0.242], [0.15, 0.25], [0.143, 0.25], [0.105, 0.012], [0, 0.012]], 'y', 0, 0, 0, 40);
  b.use(S.steel, 0x7f878c);
  for (const s of [1, -1]) b.box(0.012, 0.04, 0.045, s * 0.147, 0.215, 0, 0.004);
  b.tube([[0.153, 0.215, 0], [0.13, 0.33, 0.015], [0.05, 0.395, 0.02], [-0.05, 0.395, 0.02], [-0.13, 0.33, 0.015], [-0.153, 0.215, 0]], 0.0045, 8, 7);
  b.use(S.wood, 0xa9713c).cyl(0.014, 0.1, 'x', 0, 0.398, 0.02, 14, 0.004);
}

/* ------------------------------ mina e ajudantes ------------------------------ */
/** vagonete em V: caçamba rebitada, travessa, engates e rodas de flange (cabe no lugar do antigo: 1,2 × 1,6 m) */
export function mineCart(b: Mb): void {
  const st: Surf = [0.55, 0.65, 0.5, 0.25];
  b.use(st, 0x6a5a4e);
  const n = b.lo ? 1 : 0;
  // caçamba: casca aberta com fundo arredondado
  const sec = (z: number, k: number): P3[] => ([[-0.6, 1.14], [-0.56, 0.78], [-0.36, 0.5], [0, 0.43], [0.36, 0.5], [0.56, 0.78], [0.6, 1.14]] as P2[]).map(([x, y]) => [x * k, y + (1 - k) * 0.2, z] as P3);
  b.surf((u, v) => {
    const s = sec(0, 1);
    const f = u * 6;
    const i = Math.min(5, Math.floor(f));
    const t = f - i;
    const x = s[i][0] + (s[i + 1][0] - s[i][0]) * t;
    const y = s[i][1] + (s[i + 1][1] - s[i][1]) * t;
    return [x, y, (v - 0.5) * 1.5];
  }, 6, n ? 1 : 3, { two: 0.02, crease: 20 });
  for (const s of [1, -1]) b.face([[-0.6, 1.14], [-0.56, 0.78], [-0.36, 0.5], [0, 0.43], [0.36, 0.5], [0.56, 0.78], [0.6, 1.14]], 0.022, 0, 0, s * 0.75, 0.004);
  // borda, cintas e rebites
  b.use(st, 0x4b4440);
  for (const s of [1, -1]) b.box(0.05, 0.05, 1.58, s * 0.61, 1.15, 0, b.lo ? 0 : 0.01).box(1.26, 0.05, 0.05, 0, 1.15, s * 0.765, b.lo ? 0 : 0.01);
  b.fine(() => {
    b.use(st, 0x837265);
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) b.ball(0.014, -0.5 + i * 0.125, 1.09, s * 0.766, 7).ball(0.014, s * 0.612, 1.06, -0.62 + i * 0.155, 7);
    b.use(st, 0x4b4440);
    for (const z of [-0.36, 0.36]) b.tube([[-0.625, 1.12, z], [-0.585, 0.77, z], [-0.375, 0.48, z], [0, 0.41, z], [0.375, 0.48, z], [0.585, 0.77, z], [0.625, 1.12, z]], 0.018, 7, 2);
  });
  // chassi, engate e rodas
  b.use([0.6, 0.5, 0.4, 0.3], 0x3a3b3d);
  for (const s of [1, -1]) b.box(0.09, 0.12, 1.5, s * 0.3, 0.34, 0, b.lo ? 0 : 0.012);
  for (const z of [-0.6, 0.6]) b.box(0.7, 0.1, 0.1, 0, 0.36, z, b.lo ? 0 : 0.012);
  for (const s of [1, -1]) {
    b.box(0.3, 0.12, 0.08, 0, 0.34, s * 0.79, b.lo ? 0 : 0.015);
    if (!b.far) b.at(0, 0.32, s * 0.88, () => b.lathe([[0.045, -0.014], [0.06, 0], [0.045, 0.014], [0.034, 0]], 'x', 0, 0, 0, q(b, 16)));
  }
  b.both(() => {
    for (const z of [-0.45, 0.45]) {
      b.use([0.4, 0.85, 0.3, 0.2], 0x74797d).lathe([[0, -0.05], [0.205, -0.05], [0.205, -0.034], [0.172, -0.03], [0.17, 0.04], [0.155, 0.04], [0.13, 0.015], [0.06, 0.02], [0.05, 0.05], [0, 0.05]], 'x', 0.44, 0.205, z, q(b, 22));
      b.use([0.6, 0.5, 0.4, 0.3], 0x3a3b3d).box(0.05, 0.16, 0.12, 0.35, 0.24, z, b.lo ? 0 : 0.01);
    }
  });
}
export const buildMineCart = (): THREE.Group => part(mineCart, 26, 0.08);

/** capacete com jugular e lanterna */
export function helmet(b: Mb, x: number, y: number, z: number, color: number, lamp = true): void {
  b.at(x, y, z, () => {
    b.use([0.3, 0, 0.15, 0.03], color).surf((u, v) => {
      const a = u * 6.2832;
      const p = v * 1.5708;
      const rib = 1 + 0.03 * Math.exp(-((Math.cos(a) * Math.sin(p) * 9) ** 2)) * (v < 0.9 ? 1 : 0);
      return [Math.sin(p) * Math.cos(a) * 0.125 * rib, Math.cos(p) * 0.115 * rib, -Math.sin(p) * Math.sin(a) * 0.15 * rib];
    }, 44, 16, { crease: 50, two: 0.004 });
    b.plan(Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * 6.2832;
      return [Math.cos(a) * 0.145, Math.sin(a) * 0.17 + (Math.sin(a) > 0 ? 0.045 * Math.sin(a) ** 2 : 0)] as P2;
    }), 0.007, 0, 0, 0, 0.002);
    if (lamp) {
      b.use([0.5, 0, 0.1, 0], 0x202225).cyl(0.036, 0.05, 'z', 0, 0.05, 0.155, 22, 0.006);
      b.light(0xfff3c4, 1.1).cyl(0.029, 0.006, 'z', 0, 0.05, 0.182, 20, 0.002);
    }
  });
}
/** picareta deitada ou em pé: cabo ao longo de y (0 → 0,85) */
export function pickaxe(b: Mb): void {
  b.use(S.wood, 0xa8763f).loft([0, 0.1, 0.4, 0.7, 0.86].map((y, i) => ring(12, [0.02, 0.0165, 0.017, 0.019, 0.024][i], [0.015, 0.0125, 0.0125, 0.014, 0.018][i], 0).map(([x, z]) => [x, y, -z] as P3)), 60);
  b.use([0.4, 0.85, 0.25, 0.05], 0x6a7176).loft([[-0.31, 0.7, 0.004], [-0.2, 0.775, 0.014], [-0.06, 0.82, 0.021], [0, 0.828, 0.028], [0.06, 0.82, 0.021], [0.18, 0.78, 0.016], [0.28, 0.72, 0.024]].map(([x, y, r], i) => [[x, y + r, r * (i > 5 ? 1.6 : 1)], [x, y + r, -r * (i > 5 ? 1.6 : 1)], [x, y - r * (i > 5 ? 0.15 : 1), -r * (i > 5 ? 1.6 : 1)], [x, y - r * (i > 5 ? 0.15 : 1), r * (i > 5 ? 1.6 : 1)]] as P3[]), 30);
}
/** mineiro: capacete + picareta */
export function minerSet(b: Mb): void {
  helmet(b, -0.06, 0.02, 0.06, 0xe9b21c);
  b.at(0.2, 0.02, -0.1, () => pickaxe(b), 0.12, -0.5, 0.42);
}
/** ajudante: chapéu de palha + bateia com ouro */
export function helperSet(b: Mb): void {
  b.use([0.9, 0, 0.25, 0], 0xd9b56a);
  for (let i = 0; i < 9; i++) b.lathe([[0.1 + i * 0.013, 0.012 - i * 0.001], [0.107 + i * 0.013, 0.018 - i * 0.001], [0.114 + i * 0.013, 0.011 - i * 0.001], [0.107 + i * 0.013, 0.004 - i * 0.001]], 'y', 0, 0, 0, 34);
  for (let i = 0; i < 9; i++) b.lathe([[0.104 - i * i * 0.0011, 0.016 + i * 0.011], [0.108 - i * i * 0.0011, 0.022 + i * 0.011], [0.1 - i * i * 0.0011, 0.029 + i * 0.011]], 'y', 0, 0, 0, 30);
  b.ball(0.04, 0, 0.1, 0, 16, 1.1, 0.4, 1.1);
  b.use(CLOTH, 0x8c2f22).lathe([[0.105, 0.018], [0.111, 0.02], [0.108, 0.042], [0.102, 0.044]], 'y', 0, 0, 0, 34);
  b.at(0.2, 0.09, 0.16, () => {
    b.use([0.4, 0.8, 0.3, 0.05], 0x59605f).lathe([[0, 0], [0.07, 0.004], [0.16, 0.055], [0.166, 0.058], [0.156, 0.06], [0.07, 0.012], [0, 0.01]], 'y', 0, 0, 0, 36);
    b.use(S.soil, 0x4a3c30).cyl(0.075, 0.006, 'y', 0, 0.013, 0, 22, 0.002);
    for (let i = 0; i < 12; i++) b.use([0.25, 1, 0, 0], 0xeab332).ball(0.004 + 0.006 * rnd(i), (rnd(i + 2) - 0.5) * 0.09, 0.02, (rnd(i + 5) - 0.5) * 0.09, 7, 1.2, 0.7, 1);
  }, 0.55, 0, -0.25);
}
/** motorista: volante com coluna */
export function driverSet(b: Mb): void {
  steering(b, 0, 0, 0, 0.23, -0.35);
}

/** peça por nome (figurinhas da loja e da mochila) */
export const THING: Record<string, (b: Mb) => void> = {
  dynamite, well, pump, pipe: pipeBits, bush: bushKit, hyd: hydraulic, wire: harness, pad: brakes, service: toolbox,
  marmita: lunchbox, lanche: sandwich, agua: bottle, jerry: jerrycan, cinta: strap, lanterna: torch, saco: sack, pepita: nuggets, balde: pail,
  cart: mineCart, ugbot: minerSet, miner: helperSet, driver: driverSet,
};
/** remendo de pneu: roda + caixinha */
export const tyreObj = (): THREE.Object3D => wheelMesh(0.4, 0.3, K.steel, 'truck', 1e6);
