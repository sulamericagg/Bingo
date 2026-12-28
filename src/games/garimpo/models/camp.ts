/* ============================================================
 *  GARIMPO — construções do acampamento: quatro casinhas diferentes (tábua com telha de barro,
 *  oficina de zinco aberta, casa caiada, barraco de garimpeiro) e a barraca de comida.
 *  Frente em +z. Casinhas: chão do terreno em y = −0,4 (o mundo põe a origem 0,4 m acima) e tudo
 *  dentro do círculo de colisão de 3,1 m. Interior mobiliado, visto por porta e janelas.
 * ============================================================ */
import type * as THREE from 'three';
import { boardWall, deckBoards, doorUnit, downpipe, drum, gableRoof, type Hole, plasterWall, post, railing, rnd, type RoofOpts, sheetWall, steps, tone, toolRack, turn, type WallOpts, windowUnit, type WindowOpts, wallShape } from '../../../3d/model/build';
import { S } from '../../../3d/model/mats';
import { type Mb, part } from '../../../3d/model/mb';
import { K } from '../../../3d/model/parts';

const GY = -0.4;
/** corpo da casa: meia-largura, fundo, frente, piso */
const HW = 2.3;
const ZB = -2.0;
const ZF = 1.3;
const ZC = (ZB + ZF) / 2;
const DP = ZF - ZB;
const PITCH = 0.4;
const WOOD = 0x7a5436;

type Wall = (b: Mb, o: WallOpts) => void;
interface Shell {
  wall: Wall;
  color: number;
  inside: number;
  fy: number;
  h: number;
  front: Hole[];
  back?: Hole[];
  left?: Hole[];
  right?: Hole[];
}
/** quatro paredes com espessura, forro por dentro e cantoneiras */
function shell(b: Mb, o: Shell): void {
  const gable = (DP / 2) * Math.tan(PITCH);
  const put = (x: number, z: number, ry: number, w: number, holes: Hole[] = [], g = 0, seed = 1) =>
    turn(b, x, o.fy, z, ry, () => {
      o.wall(b, { w, h: o.h, color: o.color, holes, gable: g, seed });
      if (b.far) return;
      const q = wallShape(w, o.h, g, holes);
      b.use([0.95, 0, 0, 0], o.inside).face(q.out, 0.03, 0, 0, -0.125, 0, q.holes);
    });
  put(0, ZF, 0, HW * 2 - 0.08, o.front, 0, 1);
  put(0, ZB, Math.PI, HW * 2 - 0.08, o.back, 0, 2);
  put(HW, ZC, Math.PI / 2, DP - 0.08, o.left, gable, 3);
  put(-HW, ZC, -Math.PI / 2, DP - 0.08, o.right, gable, 4);
}
const corners = (b: Mb, fy: number, h: number, color: number) => {
  b.use([0.65, 0, 0.18, 0.05], color);
  for (const x of [HW, -HW]) for (const z of [ZF, ZB]) b.box(0.11, h, 0.11, x, fy + h / 2, z, b.lo ? 0 : 0.01);
};
const ridge = (fy: number, h: number) => fy + h + (DP / 2) * Math.tan(PITCH) + 0.09;
/** duas águas com a cumeeira no meio do corpo da casa */
const roof = (b: Mb, o: RoofOpts) => void b.at(0, 0, ZC, () => gableRoof(b, o));
/** pilaretes até o terreno */
const piers = (b: Mb, y1: number, zs: number[], stone = false) => {
  for (const x of [-2.15, 0, 2.15])
    for (const z of zs) {
      if (stone) b.use([0.95, 0, 0.1, 0.3], 0x9c9184).box(0.34, y1 - GY + 0.15, 0.34, x, (y1 + GY - 0.15) / 2, z, b.lo ? 0 : 0.04);
      else b.use([0.85, 0, 0.25, 0.35], 0x5d4430).cyl(0.11, y1 - GY + 0.2, 'y', x, (y1 + GY - 0.2) / 2, z, b.lo ? 6 : 12, 0.01);
    }
};

/* ------------------------------ mobília ------------------------------ */
function bed(b: Mb, x: number, y: number, z: number, blanket: number): void {
  b.use(S.wood, 0x6f4a2e).box(0.95, 0.12, 1.9, x, y + 0.28, z, 0.01).box(0.95, 0.75, 0.05, x, y + 0.42, z - 0.95, 0.01).box(0.95, 0.4, 0.05, x, y + 0.24, z + 0.95, 0.01);
  b.use([0.96, 0, 0, 0], 0xe9e2d2).box(0.88, 0.16, 1.82, x, y + 0.42, z, 0.05).box(0.6, 0.11, 0.32, x, y + 0.54, z - 0.7, 0.05);
  b.use([0.96, 0, 0, 0], blanket).box(0.94, 0.19, 1.2, x, y + 0.43, z + 0.3, 0.04);
  b.fine(() => b.use([0.96, 0, 0, 0], tone(blanket, 1.5)).box(0.95, 0.192, 0.09, x, y + 0.431, z - 0.16, 0.03).box(0.95, 0.192, 0.05, x, y + 0.431, z + 0.55, 0.03));
}
function table(b: Mb, x: number, y: number, z: number, w = 0.8, d = 0.6, h = 0.72, c = 0x8a6240): void {
  b.use(S.wood, c).box(w, 0.045, d, x, y + h, z, b.lo ? 0 : 0.008);
  for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.055, h, 0.055, x + sx * (w / 2 - 0.05), y + h / 2, z + sz * (d / 2 - 0.05), 0);
}
function lantern(b: Mb, x: number, y: number, z: number): void {
  b.use([0.4, 0.4, 0.2, 0], 0xb23a26).cyl(0.06, 0.05, 'y', x, y + 0.025, z, b.lo ? 6 : 14, 0.006).cyl(0.045, 0.03, 'y', x, y + 0.2, z, b.lo ? 6 : 14, 0.006);
  b.light(0xffd27a, 0.95).ball(0.04, x, y + 0.11, z, b.lo ? 5 : 10);
  b.fine(() => b.use(S.iron, K.charD).tube([[x - 0.05, y + 0.2, z], [x - 0.04, y + 0.3, z], [x + 0.04, y + 0.3, z], [x + 0.05, y + 0.2, z]], 0.005, 5, 4));
}
/** luminária de parede (parede em z = 0) */
function wallLamp(b: Mb, x: number, y: number, z: number): void {
  if (b.far) return;
  b.use(S.iron, K.charD).tube([[x, y, z], [x, y + 0.1, z + 0.05], [x, y + 0.08, z + 0.2]], 0.012, b.lo ? 3 : 6, b.lo ? 1 : 4);
  b.lathe([[0.02, 0.05], [0.04, 0.03], [0.12, -0.05], [0.115, -0.055], [0.03, 0.02]], 'y', x, y + 0.07, z + 0.2, b.lo ? 7 : 18);
  b.light(0xffe2a8, 0.95).ball(0.038, x, y + 0.03, z + 0.2, b.lo ? 5 : 10);
}
function bench(b: Mb, x: number, y: number, z: number, w = 1.1, c = 0x8a6240): void {
  b.use(S.wood, c).box(w, 0.04, 0.28, x, y + 0.43, z, b.lo ? 0 : 0.01);
  for (const s of [1, -1]) b.box(0.05, 0.42, 0.24, x + s * (w / 2 - 0.12), y + 0.21, z, 0);
}
function crate(b: Mb, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, c = 0xb08755): void {
  b.at(x, y, z, () => {
    if (b.lo) return void b.use(S.wood, c).box(w, h, d, 0, h / 2, 0, 0);
    b.use(S.wood, tone(c, 0.6)).box(w - 0.03, h - 0.02, d - 0.03, 0, h / 2 - 0.01, 0, 0);
    const n = Math.max(2, Math.round(h / 0.11));
    for (let i = 0; i < n; i++) {
      b.use([0.8, 0, 0.15, 0.05], tone(c, 0.85 + 0.25 * rnd(i + x * 9)));
      const yy = ((i + 0.5) / n) * h;
      for (const s of [1, -1]) b.box(w, h / n - 0.018, 0.014, 0, yy, (s * d) / 2, 0.003).box(0.014, h / n - 0.018, d, (s * w) / 2, yy, 0, 0.003);
    }
    b.use(S.wood, tone(c, 0.8));
    for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.035, h, 0.035, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02), 0);
  }, 0, ry, 0);
}
function tyre(b: Mb, x: number, y: number, z: number, r = 0.36): void {
  b.use(S.rubber, K.rubber).lathe([[r * 0.58, -0.09], [r * 0.9, -0.1], [r, -0.06], [r, 0.06], [r * 0.9, 0.1], [r * 0.58, 0.09], [r * 0.55, 0], [r * 0.58, -0.09]], 'y', x, y + 0.1, z, b.lo ? 16 : 24);
}
/** vaso de lata com planta */
function pot(b: Mb, x: number, y: number, z: number, c: number): void {
  if (b.far) return;
  b.use([0.6, 0.2, 0.3, 0.1], c).lathe([[0, 0], [0.09, 0], [0.12, 0.2], [0.105, 0.2], [0.1, 0.17], [0, 0.17]], 'y', x, y, z, b.lo ? 7 : 16);
  const n = b.lo ? 5 : 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rnd(i);
    const l = 0.16 + 0.1 * rnd(i + 3);
    b.use([0.75, 0, 0, 0], tone(0x4c8a3a, 0.8 + 0.4 * rnd(i + 8)));
    b.surf((u, v) => {
      const q = Math.sin(Math.min(1, v * 1.02) * Math.PI) * 0.045 * (u - 0.5) * 2;
      const r = v * l;
      return [x + Math.sin(a) * r + Math.cos(a) * q, y + 0.17 + Math.sin(v * 2) * (0.16 + 0.1 * rnd(i + 5)), z + Math.cos(a) * r - Math.sin(a) * q];
    }, 2, b.lo ? 2 : 5, { crease: 80, two: 0.002 });
  }
}
/** pilha de lenha: toras ao longo de z */
function firewood(b: Mb, x: number, y: number, z: number, cols = 5, rows = 4): void {
  if (b.far) return void b.use(S.wood, 0x7b5a3c).box(cols * 0.14, rows * 0.12, 0.45, x, y + rows * 0.06, z, 0);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols - (r % 2); c++) {
      const k = r * 9 + c;
      const px = x + (c - (cols - 1 - (r % 2)) / 2) * 0.14;
      const rr = 0.062 + 0.01 * rnd(k);
      b.use([0.95, 0, 0.1, 0.05], tone(0x6a4a33, 0.8 + 0.4 * rnd(k))).cyl(rr, 0.44, 'z', px, y + 0.07 + r * 0.122, z + 0.03 * rnd(k + 2), b.lo ? 5 : 9, 0);
      b.use([0.9, 0, 0, 0], tone(0xc79a63, 0.85 + 0.25 * rnd(k + 5))).cyl(rr * 0.86, 0.452, 'z', px, y + 0.07 + r * 0.122, z + 0.03 * rnd(k + 2), b.lo ? 5 : 9, 0);
    }
}

/* ------------------------------ 1. casa de tábua, telha de barro, varanda com rede ------------------------------ */
function plank(b: Mb): void {
  const fy = 0.08;
  const h = 2.5;
  b.mud = { y0: GY, y1: 0.75, k: 0.42 };
  const win: WindowOpts = { w: 0.9, h: 0.95, shutters: 0x2f6f62, curtain: 0xe8d9bf, open: true };
  const at = (x: number, y = 0.95): Hole => [x - 0.45, y, x + 0.45, y + 0.95];
  shell(b, { wall: boardWall, color: 0xd9a94e, inside: 0x7a5c3c, fy, h, front: [[-1.45, 0, -0.6, 2.05], at(0.95)], back: [at(0)], left: [at(0)], right: [at(0)] });
  corners(b, fy, h, 0xefe6d2);
  turn(b, 0, fy, ZF, 0, () => {
    doorUnit(b, -1.025, 0, { w: 0.85, h: 2.05, color: 0x2f6f62, lite: true });
    windowUnit(b, 0.95, 0.95, win);
    wallLamp(b, -0.28, 1.85, 0.02);
  });
  turn(b, 0, fy, ZB, Math.PI, () => windowUnit(b, 0, 0.95, win));
  turn(b, HW, fy, ZC, Math.PI / 2, () => windowUnit(b, 0, 0.95, win));
  turn(b, -HW, fy, ZC, -Math.PI / 2, () => windowUnit(b, 0, 0.95, win));
  // piso, vigas e pilaretes
  piers(b, fy - 0.2, [ZB + 0.1, ZC, 2.5]);
  b.use(S.wood, 0x5d4430);
  for (const z of [ZB + 0.1, ZC, ZF, 2.55]) b.box(4.7, 0.16, 0.1, 0, fy - 0.12, z, b.lo ? 0 : 0.01);
  deckBoards(b, 0, fy, ZC, 4.6, DP, 0x9a7148, 3);
  deckBoards(b, 0, fy, (ZF + 2.68) / 2, 4.8, 2.68 - ZF, 0xa87c50, 9);
  steps(b, -1.0, fy, 2.68, 1.1, 0x9a7148, GY);
  // varanda
  const ry = ridge(fy, h);
  const eave = (z: number) => ry - (z - ZC) * Math.tan(PITCH) - 0.1;
  const ph = eave(2.58) - 0.1;
  for (const x of [-2.28, -0.3, 2.28]) post(b, x, fy, ph, 2.58, 0.11, 0xefe6d2, x < -2 ? [1] : x > 2 ? [-1] : [1, -1]);
  b.use(S.wood, 0xefe6d2).box(4.75, 0.12, 0.1, 0, ph + 0.05, 2.58, b.lo ? 0 : 0.01);
  railing(b, [-0.24, fy, 2.58], [2.22, fy, 2.58], 0.8, 0xefe6d2);
  for (const s of [1, -1]) railing(b, [s * 2.28, fy, 2.52], [s * 2.28, fy, ZF + 0.06], 0.8, 0xefe6d2);
  roof(b, { w: 5.3, front: 2.86 - ZC, back: 2.25, y: ry, pitch: PITCH, kind: 'tile', color: 0xb4532f, wood: 0x6b4a30, gutter: false, seed: 2 });
  // rede de dormir listrada na varanda
  if (!b.far) {
    const n = b.lo ? 5 : 14;
    const A = [0.05, fy + 1.45, 2.05];
    const w = 1.95;
    for (let i = 0; i < n; i++) {
      b.use([0.95, 0, 0, 0], [0xd8412f, 0xf3e7cf, 0x2f7f9a, 0xf3e7cf, 0xe8a33a][i % 5]);
      b.surf((u, v) => {
        const t = (i + u) / n;
        const s = Math.sin(v * Math.PI);
        return [A[0] + v * w, A[1] - s * 0.72 + (2 * t - 1) ** 2 * 0.22 * s, A[2] + (t - 0.5) * 0.78 * s ** 0.6];
      }, 1, b.lo ? 5 : 16, { two: 0.006, crease: 80, flip: true });
    }
    b.use(S.wood, 0xd8c7a0).bar([A[0], A[1], A[2]], [-0.28, A[1] + 0.3, 2.52], 0.01, 5).bar([A[0] + w, A[1], A[2]], [2.24, A[1] + 0.3, 2.5], 0.01, 5);
  }
  pot(b, -1.75, fy, 2.42, 0xc0472c);
  pot(b, -1.78, fy, 1.55, 0x3e7ea6);
  // dentro
  bed(b, 1.65, fy, -0.95, 0x9a3b2c);
  table(b, -1.55, fy, -1.35);
  lantern(b, -1.5, fy + 0.745, -1.4);
  bench(b, -1.5, fy, -0.75, 0.7);
  // lado: lenha e tambor
  firewood(b, 2.68, GY, -0.9, 3, 5);
  drum(b, -2.68, GY, -1.2, 0x2f6fa0);
}

/* ------------------------------ 2. oficina de zinco, frente aberta ------------------------------ */
function workshop(b: Mb): void {
  const fy = GY + 0.12;
  const h = 2.9;
  b.mud = { y0: GY, y1: 0.7, k: 0.5 };
  b.use([0.95, 0, 0.1, 0.25], 0xa39d92).box(5.0, 0.4, 4.9, 0, fy - 0.2, 0.32, b.lo ? 0 : 0.03);
  shell(b, { wall: sheetWall, color: 0x4f8a66, inside: 0x8f9891, fy, h, front: [[-1.75, 0, 1.0, 2.35]], left: [[-0.5, 1.15, 0.6, 1.95]], right: [[-0.5, 1.15, 0.6, 1.95]] });
  corners(b, fy, h, 0x3a5e49);
  const win: WindowOpts = { w: 1.1, h: 0.8, frame: 0xd9ded8, open: true, bars: true, grid: [3, 1] };
  turn(b, HW, fy, ZC, Math.PI / 2, () => windowUnit(b, 0.05, 1.15, win));
  turn(b, -HW, fy, ZC, -Math.PI / 2, () => windowUnit(b, 0.05, 1.15, win));
  // portão: batente de aço, duas folhas abertas para fora
  b.use([0.5, 0.3, 0.2, 0.1], 0x2f4a3b).box(0.12, 2.4, 0.16, -1.79, fy + 1.2, ZF, 0).box(0.12, 2.4, 0.16, 1.04, fy + 1.2, ZF, 0).box(2.95, 0.12, 0.16, -0.375, fy + 2.41, ZF, 0);
  for (const [x, a] of [[-1.75, Math.PI - 0.1], [1.0, 0.07]] as const)
    b.at(x, fy + 0.04, ZF + 0.1, () => {
      const w = x < 0 ? 0.55 : 1.05;
      const c = w / 2;
      b.at(c, 0, 0, () => sheetWall(b, { w, h: 2.25, color: 0x5f9a76 }));
      if (b.far) return;
      b.use([0.5, 0.3, 0.2, 0.1], 0x2f4a3b).box(w, 0.07, 0.04, c, 0.06, -0.03, 0).box(w, 0.07, 0.04, c, 1.12, -0.03, 0).box(w, 0.07, 0.04, c, 2.2, -0.03, 0).box(0.06, 2.25, 0.05, w - 0.03, 1.12, -0.02, 0).box(0.06, 2.25, 0.05, 0.03, 1.12, -0.02, 0);
    }, 0, -a, 0);
  const ry = ridge(fy, h);
  roof(b, { w: 5.2, front: 2.8 - ZC, back: 2.25, y: ry, pitch: PITCH, kind: 'zinc', color: 0xa9adab, wood: 0x59605c, rafters: true, seed: 4 });
  const eave = (z: number) => ry - (z - ZC) * Math.tan(PITCH) - 0.1;
  b.use([0.5, 0.35, 0.22, 0.12], 0x2f4a3b);
  for (const x of [-2.3, 2.3]) b.cyl(0.05, eave(2.6) - fy, 'y', x, (eave(2.6) + fy) / 2, 2.6, b.lo ? 6 : 14, 0).box(0.2, 0.02, 0.2, x, fy + 0.01, 2.6, 0);
  b.box(4.8, 0.1, 0.07, 0, eave(2.6) - 0.04, 2.6, 0);
  // letreiro na testeira
  const sy = eave(2.8) - 0.03;
  b.use([0.5, 0, 0.12, 0.02], 0xf2b41f).box(2.7, 0.46, 0.05, 0, sy, 2.9, b.lo ? 0 : 0.012);
  b.use([0.5, 0.35, 0.22, 0.12], 0x2f4a3b);
  for (const s of [1, -1]) b.box(2.76, 0.035, 0.07, 0, sy + s * 0.23, 2.9, 0).box(0.035, 0.46, 0.07, s * 1.365, sy, 2.9, 0);
  b.decal('logoWide', 2.55, 0.425, 0, sy, 2.928);
  wallLamp(b, 1.55, fy + 2.05, ZF + 0.03);
  // dentro: bancada com morsa, ferramentas na parede, prateleira de latas, lâmpada pendurada
  const bz = ZB + 0.42;
  b.use(S.wood, 0x8a6240).box(3.0, 0.07, 0.62, -0.4, fy + 0.86, bz, b.lo ? 0 : 0.01).box(2.8, 0.04, 0.5, -0.4, fy + 0.25, bz, 0);
  for (const x of [-1.8, -0.4, 1.0]) b.box(0.09, 0.84, 0.5, x, fy + 0.42, bz, 0);
  turn(b, -0.4, fy + 2.25, ZB + 0.15, 0, () => {
    b.use([0.9, 0, 0.1, 0], 0xcfae7c).box(2.6, 1.5 - 0.3, 0.02, 0, -0.5, 0, 0);
    toolRack(b, 0, 0, 2.3);
  });
  b.use([0.45, 0.5, 0.2, 0], 0x2d5f94).box(0.16, 0.14, 0.24, -1.5, fy + 0.97, bz + 0.1, b.lo ? 0 : 0.01).box(0.2, 0.09, 0.05, -1.5, fy + 1.07, bz + 0.22, 0).box(0.2, 0.09, 0.05, -1.5, fy + 1.07, bz + 0.1, 0);
  b.use([0.45, 0.2, 0.2, 0], 0xc23a26).box(0.46, 0.2, 0.22, 0.3, fy + 1.0, bz + 0.05, b.lo ? 0 : 0.02);
  if (!b.far) {
    for (let i = 0; i < 7; i++) b.use([0.4, 0.4, 0.15, 0], [0xd8a02a, 0xc0392b, 0x2f7fb0, 0xd9dcdc, 0x3e8e5a, 0xe07a2a, 0x7b5aa0][i]).cyl(0.06, 0.15, 'y', -1.6 + i * 0.36, fy + 0.345, bz + 0.06, b.lo ? 6 : 14, 0.005);
    b.use(S.iron, K.charD).bar([-0.4, ry - 0.3, ZC], [-0.4, fy + 2.3, ZC], 0.007, 4).lathe([[0.02, 0.06], [0.05, 0.04], [0.2, -0.05], [0.195, -0.055], [0.04, 0.02]], 'y', -0.4, fy + 2.26, ZC, b.lo ? 8 : 20);
    b.light(0xffe2a8, 1).ball(0.055, -0.4, fy + 2.21, ZC, b.lo ? 5 : 12);
  }
  tyre(b, 1.75, fy, 0.55);
  tyre(b, 1.75, fy + 0.2, 0.55);
  tyre(b, 1.72, fy + 0.4, 0.57);
  // motor no cavalete
  b.use([0.5, 0.35, 0.25, 0.1], 0xe0a01c).box(0.7, 0.06, 0.5, 1.7, fy + 0.42, -0.75, 0).box(0.06, 0.42, 0.5, 1.4, fy + 0.21, -0.75, 0).box(0.06, 0.42, 0.5, 2.0, fy + 0.21, -0.75, 0);
  b.use([0.5, 0.6, 0.2, 0.05], 0x6e7579).box(0.5, 0.34, 0.36, 1.7, fy + 0.62, -0.75, b.lo ? 0 : 0.03).box(0.44, 0.1, 0.26, 1.7, fy + 0.83, -0.75, b.lo ? 0 : 0.03).cyl(0.13, 0.05, 'z', 1.7, fy + 0.6, -0.54, b.lo ? 8 : 20, 0.008);
  // fora
  drum(b, 2.0, fy, 1.85, 0xc0392b, 0.4);
  drum(b, 1.38, fy, 1.83, 0x2f6fa0, 1.4);
  tyre(b, -2.0, fy, 1.98, 0.42);
  tyre(b, -1.98, fy + 0.2, 1.97, 0.42);
}

/* ------------------------------ 3. casa caiada com barrado azul ------------------------------ */
function plaster(b: Mb): void {
  const fy = GY + 0.28;
  const h = 2.6;
  b.mud = { y0: GY, y1: 0.7, k: 0.5 };
  b.use([0.95, 0, 0.1, 0.35], 0x9a8f80).box(4.86, 0.5, DP + 0.24, 0, fy - 0.25, ZC, b.lo ? 0 : 0.03);
  b.use([0.92, 0, 0.12, 0.25], 0xa65a3c).box(4.86, 0.42, 1.36, 0, fy - 0.215, ZF + 0.72, b.lo ? 0 : 0.03);
  // piso de ladrilho na varanda
  b.fine(() => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) b.use([0.7, 0, 0.1, 0.1], tone((i + j) % 2 ? 0xb5603f : 0x9c4f35, 0.9 + 0.2 * rnd(i * 5 + j))).box(0.29, 0.012, 0.29, -2.25 + i * 0.3, fy + 0.001, ZF + 0.26 + j * 0.3, 0.004);
  });
  const win: WindowOpts = { w: 0.95, h: 1.0, frame: 0x2b5f94, shutters: 0x2f6aa5, curtain: 0xf4efe0, open: true, grid: [2, 3] };
  const at = (x: number, w = 0.95): Hole => [x - w / 2, 0.95, x + w / 2, 1.95];
  const wall: Wall = (q, o) => plasterWall(q, { ...o, band: 0x2f6aa5, bandH: 0.7 });
  shell(b, { wall, color: 0xf2ebdc, inside: 0xb9ab90, fy, h, front: [[-0.42, 0, 0.42, 2.05], at(-1.45, 0.8), at(1.45, 0.8)], back: [at(0.8)], left: [at(0)], right: [at(0)] });
  turn(b, 0, fy, ZF, 0, () => {
    doorUnit(b, 0, 0, { w: 0.84, h: 2.05, color: 0x2f6aa5, frame: 0x2b5f94, ajar: 1.15 });
    windowUnit(b, -1.45, 0.95, { ...win, w: 0.8 });
    windowUnit(b, 1.45, 0.95, { ...win, w: 0.8 });
    wallLamp(b, 0.62, 2.0, 0.02);
  });
  turn(b, 0, fy, ZB, Math.PI, () => windowUnit(b, 0.8, 0.95, win));
  turn(b, HW, fy, ZC, Math.PI / 2, () => windowUnit(b, 0, 0.95, win));
  turn(b, -HW, fy, ZC, -Math.PI / 2, () => windowUnit(b, 0, 0.95, win));
  const ry = ridge(fy, h);
  const eave = (z: number) => ry - (z - ZC) * Math.tan(PITCH) - 0.1;
  for (const x of [-2.2, -0.75, 0.75, 2.2]) post(b, x, fy, eave(2.5) - 0.1, 2.5, 0.12, 0x5d3f2a, x < -2 ? [1] : x > 2 ? [-1] : [1, -1]);
  b.use(S.wood, 0x5d3f2a).box(4.7, 0.13, 0.12, 0, eave(2.5) - 0.05, 2.5, b.lo ? 0 : 0.012);
  roof(b, { w: 5.3, front: 2.85 - ZC, back: 2.25, y: ry, pitch: PITCH, kind: 'tile', color: 0xc0623a, wood: 0x5d3f2a, gutter: true, seed: 6 });
  downpipe(b, 2.45, ry - Math.tan(PITCH) * (2.85 - ZC) - 0.08, 2.9, 2.62, GY + 0.1);
  steps(b, 0, fy, 2.7, 1.3, 0xa39a8c, GY);
  // chaminé
  b.use([0.95, 0, 0.1, 0.1], 0xa4583c).box(0.42, 1.0, 0.42, -1.5, ry + 0.02, ZC - 0.75, b.lo ? 0 : 0.012);
  b.use([0.95, 0, 0, 0.1], 0xcfc6b4).box(0.54, 0.08, 0.54, -1.5, ry + 0.54, ZC - 0.75, b.lo ? 0 : 0.015);
  b.fine(() => {
    b.use([0.95, 0, 0, 0.1], 0xd8cfbd);
    for (let i = 0; i < 6; i++) b.box(0.426, 0.012, 0.426, -1.5, ry - 0.32 + i * 0.14, ZC - 0.75, 0);
  });
  bench(b, 1.45, fy, ZF + 0.28, 1.2, 0x8a6240);
  pot(b, -2.0, fy, 2.3, 0xc0472c);
  pot(b, 2.0, fy, 2.3, 0xe0a23a);
  pot(b, -0.95, fy, ZF + 0.22, 0x3f8f7a);
  // dentro
  bed(b, 1.65, fy, -0.95, 0x2f7f9a);
  table(b, -1.3, fy, -0.9, 1.0, 0.7);
  bench(b, -1.3, fy, -0.3, 0.9);
  lantern(b, -1.3, fy + 0.745, -0.9);
  b.use(S.wood, 0x6f4a2e).box(1.0, 1.7, 0.36, -0.1, fy + 0.85, ZB + 0.36, b.lo ? 0 : 0.01);
}

/* ------------------------------ 4. barraco: tábua sem pintura, zinco remendado, caixa-d'água ------------------------------ */
function shack(b: Mb): void {
  const fy = 0;
  const h = 2.45;
  b.mud = { y0: GY, y1: 0.8, k: 0.55 };
  const win: WindowOpts = { w: 0.9, h: 0.85, frame: 0x9c7a52, open: true, curtain: 0xb84a34 };
  const at = (x: number): Hole => [x - 0.45, 1.0, x + 0.45, 1.85];
  shell(b, { wall: boardWall, color: 0x9b8468, inside: 0x6d5a45, fy, h, front: [[0.45, 0, 1.35, 2.0], at(-1.1)], back: [at(0)], left: [at(0)], right: [at(0)] });
  corners(b, fy, h, 0x6d5338);
  // remendos de chapa
  if (!b.far) {
    turn(b, HW + 0.02, fy, ZC, Math.PI / 2, () => b.at(-1.1, 0.15, 0, () => sheetWall(b, { w: 0.9, h: 1.1, color: 0x8a5a3c, surf: [0.7, 0.3, 0.5, 0.1] })));
    turn(b, 0, fy, ZF + 0.02, 0, () => b.at(-2.0, 0.1, 0, () => sheetWall(b, { w: 0.55, h: 0.75, color: 0x7e9298, surf: [0.5, 0.5, 0.35, 0.1] })));
  }
  turn(b, 0, fy, ZF, 0, () => {
    doorUnit(b, 0.9, 0, { w: 0.88, h: 2.0, color: 0x8f4a30, frame: 0x9c7a52 });
    windowUnit(b, -1.1, 1.0, win);
    wallLamp(b, 0.12, 1.85, 0.02);
  });
  turn(b, 0, fy, ZB, Math.PI, () => windowUnit(b, 0, 1.0, win));
  turn(b, HW, fy, ZC, Math.PI / 2, () => windowUnit(b, 0, 1.0, win));
  turn(b, -HW, fy, ZC, -Math.PI / 2, () => windowUnit(b, 0, 1.0, win));
  piers(b, fy - 0.2, [ZB + 0.1, ZC, 2.45], true);
  b.use(S.wood, 0x5d4430);
  for (const z of [ZB + 0.1, ZC, ZF, 2.5]) b.box(4.7, 0.16, 0.1, 0, fy - 0.12, z, 0);
  deckBoards(b, 0, fy, ZC, 4.6, DP, 0x7f6346, 13);
  deckBoards(b, 0, fy, (ZF + 2.6) / 2, 4.7, 2.6 - ZF, 0x8f7050, 19);
  steps(b, 0.9, fy, 2.6, 1.1, 0x7f6346, GY);
  const ry = ridge(fy, h);
  const eave = (z: number) => ry - (z - ZC) * Math.tan(PITCH) - 0.1;
  for (const x of [-2.2, 0.1, 2.2]) post(b, x, fy, eave(2.5) - 0.08, 2.5, 0.12, WOOD, x < -2 ? [1] : x > 2 ? [-1] : [1, -1]);
  b.use(S.wood, WOOD).box(4.7, 0.12, 0.1, 0, eave(2.5) - 0.04, 2.5, 0);
  roof(b, { w: 5.2, front: 2.8 - ZC, back: 2.25, y: ry, pitch: PITCH, kind: 'zinc', color: 0xa3a6a4, alt: 0x9a6547, seed: 8 });
  // varanda: banco, caixotes, balde
  bench(b, -1.1, fy, ZF + 0.32, 1.2, 0x7f6346);
  b.use([0.45, 0.6, 0.25, 0.1], 0x9aa1a4).lathe([[0, 0], [0.11, 0], [0.15, 0.27], [0.158, 0.27], [0.14, 0.25], [0.1, 0.03], [0, 0.03]], 'y', 1.85, fy, 2.2, b.lo ? 8 : 20);
  crate(b, -1.85, fy, 2.15, 0.5, 0.34, 0.38, 0.2);
  crate(b, -1.82, fy + 0.34, 2.13, 0.42, 0.28, 0.34, -0.15, 0xa07a4c);
  // caixa-d'água no cavalete, ao lado
  b.use(S.wood, WOOD);
  for (const x of [-2.72, -2.42]) for (const z of [-1.65, -0.95]) b.box(0.07, 1.6, 0.07, x, GY + 0.8, z, 0);
  b.box(0.6, 0.06, 0.95, -2.62, GY + 1.6, -1.3, 0);
  b.use([0.5, 0, 0.05, 0.05], 0x2f7fc0).lathe([[0, 0], [0.33, 0], [0.4, 0.42], [0.42, 0.44], [0.42, 0.5], [0.36, 0.54], [0.12, 0.62], [0, 0.62]], 'y', -2.66, GY + 1.63, -1.3, b.lo ? 10 : 26);
  firewood(b, 2.68, GY, -0.4, 3, 6);
  bed(b, -1.65, fy, -0.95, 0x6f8a3a);
  table(b, 1.4, fy, -1.35);
  lantern(b, 1.4, fy + 0.745, -1.35);
}
const KIND = [plank, workshop, plaster, shack];
export function buildHouse(color: number): THREE.Group {
  const k = KIND[((color % 4) + 4) % 4];
  return part(k, 34, 0.13);
}

/* ------------------------------ barraca de comida ------------------------------ */
export function buildStall(): THREE.Group {
  return part((b) => {
    b.mud = { y0: 0, y1: 0.7, k: 0.45 };
    const HX = 1.75;
    const zb = -1.15;
    const zf = 1.05;
    deckBoards(b, 0, 0.12, (zb + zf) / 2, HX * 2 + 0.1, zf - zb + 0.1, 0x9a7148, 5);
    b.use(S.wood, 0x5d4430);
    for (const z of [zb, zf]) b.box(HX * 2 + 0.1, 0.14, 0.1, 0, 0.02, z, 0);
    for (const x of [HX, -HX]) {
      post(b, x, 0.1, 2.55, zb, 0.1, WOOD, []);
      post(b, x, 0.1, 2.07, zf, 0.1, WOOD, [x > 0 ? -1 : 1]);
      b.use(S.wood, WOOD).bar([x, 2.5, zb - 0.1], [x, 1.99, zf + 0.4], 0.035, b.lo ? 4 : 8);
    }
    b.use(S.wood, WOOD).box(HX * 2 + 0.1, 0.09, 0.08, 0, 2.5, zb, 0).box(HX * 2 + 0.1, 0.09, 0.08, 0, 2.06, zf, 0);
    // fundo e lados de tábua
    turn(b, 0, 0.12, zb, 0, () => boardWall(b, { w: HX * 2, h: 2.3, color: 0xa9824f, seed: 7 }));
    turn(b, HX, 0.12, (zb + zf) / 2, Math.PI / 2, () => boardWall(b, { w: zf - zb, h: 0.85, color: 0xc0472c, seed: 8 }));
    turn(b, -HX, 0.12, (zb + zf) / 2, -Math.PI / 2, () => boardWall(b, { w: zf - zb, h: 0.85, color: 0xc0472c, seed: 9 }));
    // balcão: frente de ripas em pé, tampo grosso
    turn(b, 0, 0.12, zf, 0, () => {
      const n = b.far ? 1 : b.lo ? 9 : 22;
      for (let i = 0; i < n; i++) b.use([0.7, 0, 0.16, 0.05], tone(i % 2 ? 0xc0472c : 0xc94f32, 0.9 + 0.2 * rnd(i))).box((HX * 2) / n - 0.008, 0.86, 0.035, ((i + 0.5) / n - 0.5) * HX * 2, 0.43, 0, b.lo ? 0 : 0.005);
    });
    b.use([0.55, 0, 0.16, 0.02], 0xb98a55).box(HX * 2 + 0.2, 0.06, 0.55, 0, 1.01, zf + 0.02, b.lo ? 0 : 0.014);
    // toldo listrado com barriga e franja recortada
    const st = 14;
    const slope = (x: number, v: number) => {
      const y = 2.66 - v * 0.52 - Math.sin(v * Math.PI) * 0.05;
      return y - 0.03 * Math.sin(((x / (HX * 2 + 0.5)) * 4 + 0.5) * Math.PI) ** 2;
    };
    for (let i = 0; i < st; i++) {
      b.use([0.94, 0, 0, 0], i % 2 ? 0xf4ecd9 : 0xd23a2a);
      const w = HX * 2 + 0.5;
      const X = (u: number) => ((i + u) / st - 0.5) * w;
      const z = (v: number) => zb - 0.2 + v * (zf - zb + 0.85);
      if (b.far) {
        b.surf((u, v) => [X(u), slope(X(u), v), z(v)], 1, 1, { flip: true, two: 0.01 });
        continue;
      }
      b.surf((u, v) => [X(u), slope(X(u), v), z(v)], b.lo ? 1 : 4, b.lo ? 3 : 10, { flip: true, two: 0.008, crease: 70 });
      b.surf((u, v) => [X(u), slope(X(u), 1) - v * (0.12 + 0.09 * Math.sin(u * Math.PI)), z(1) + 0.01 * Math.sin(v * 3)], b.lo ? 2 : 8, 1, { flip: true, two: 0.006, crease: 70 });
    }
    // prateleiras com garrafas, latas e potes
    if (!b.far) {
      for (const [y, n] of [[1.25, 9], [1.7, 9]] as const) {
        b.use(S.wood, 0x7f5a38).box(3.1, 0.035, 0.24, 0, y, zb + 0.17, 0);
        for (let i = 0; i < n; i++) {
          const x = -1.4 + i * 0.35;
          const k = Math.floor(rnd(i + y * 10) * 3);
          const c = [0x3f8f5a, 0xd8902a, 0x8a3b2a, 0x3a78a8, 0xd9c36a][Math.floor(rnd(i * 3 + y) * 5)];
          if (k === 0) b.use([0.15, 0, 0, 0], c).lathe([[0, 0], [0.04, 0], [0.042, 0.15], [0.016, 0.21], [0.016, 0.27], [0, 0.27]], 'y', x, y + 0.02, zb + 0.18, b.lo ? 6 : 14);
          else if (k === 1) b.use([0.35, 0.5, 0.1, 0], c).cyl(0.055, 0.14, 'y', x, y + 0.09, zb + 0.18, b.lo ? 6 : 14, 0.004);
          else {
            b.use([0.2, 0, 0, 0], c).cyl(0.06, 0.13, 'y', x, y + 0.085, zb + 0.18, b.lo ? 6 : 14, 0.012);
            b.use([0.5, 0, 0, 0], 0xe8e2d2).cyl(0.052, 0.03, 'y', x, y + 0.165, zb + 0.18, b.lo ? 6 : 14, 0.004);
          }
        }
      }
    }
    // sobre o balcão: caixotes de fruta, chapa com panela, lanterna, balança
    crate(b, -1.25, 1.04, zf, 0.58, 0.16, 0.4, 0.05);
    crate(b, -0.55, 1.04, zf + 0.02, 0.58, 0.16, 0.4, -0.06);
    if (!b.far)
      for (let g = 0; g < 2; g++)
        for (let i = 0; i < 12; i++)
          b.use([0.45, 0, 0, 0], tone(g ? 0x6fa83a : 0xf08c22, 0.9 + 0.2 * rnd(i + g * 20))).ball(0.062, -1.46 + g * 0.7 + (i % 4) * 0.135, 1.215 + 0.02 * rnd(i + 4), zf - 0.12 + Math.floor(i / 4) * 0.125, b.lo ? 5 : 10);
    b.use([0.5, 0.5, 0.15, 0], 0x3a3d40).box(0.7, 0.09, 0.42, 0.6, 1.085, zf, b.lo ? 0 : 0.012);
    b.use([0.35, 0.75, 0.15, 0], 0xaeb4b7).lathe([[0, 0], [0.15, 0], [0.165, 0.03], [0.165, 0.19], [0.175, 0.2], [0.155, 0.2], [0.15, 0.13], [0, 0.13]], 'y', 0.45, 1.13, zf, b.lo ? 9 : 24);
    b.use([0.7, 0, 0, 0], 0xb5522a).cyl(0.15, 0.01, 'y', 0.45, 1.265, zf, b.lo ? 9 : 24, 0);
    if (!b.far) for (let i = 0; i < 3; i++) b.use([0.6, 0, 0, 0], 0xb9743a).cyl(0.035, 0.18, 'z', 0.72 + i * 0.085, 1.165, zf, b.lo ? 5 : 10, 0.03);
    lantern(b, 1.4, 1.04, zf - 0.05);
    // varal de lâmpadas
    if (!b.far) {
      const p: [number, number, number][] = [];
      for (let i = 0; i <= 8; i++) p.push([-1.85 + i * 0.4625, 1.94 + (i % 4 ? -0.07 * Math.sin(((i % 4) / 4) * Math.PI) : 0.02) - 0.02, zf + 0.44]);
      b.use(S.plastic, K.black).tube(p, 0.007, b.lo ? 3 : 5, b.lo ? 1 : 3);
      for (let i = 1; i < 8; i++) b.light([0xffd76a, 0xff9a5a, 0xfff0c0][i % 3], 1).ball(0.038, p[i][0], p[i][1] - 0.05, p[i][2], b.lo ? 5 : 10);
    }
    // na frente: banquinhos, botijão, engradado
    for (const x of [-0.9, 0.1, 1.05]) {
      b.use([0.6, 0, 0.18, 0.05], 0x2f7f9a).cyl(0.17, 0.045, 'y', x, 0.62, zf + 0.62, 20, b.lo ? 0 : 0.012);
      b.use(S.wood, WOOD);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.09 + 0.4;
        b.bar([x + Math.sin(a) * 0.1, 0.6, zf + 0.62 + Math.cos(a) * 0.1], [x + Math.sin(a) * 0.19, 0, zf + 0.62 + Math.cos(a) * 0.19], 0.02, b.lo ? 4 : 7);
      }
    }
    b.use([0.42, 0.2, 0.2, 0.1], 0x2f6fb5).lathe([[0, 0.03], [0.13, 0.03], [0.13, 0], [0.14, 0], [0.14, 0.05], [0.19, 0.12], [0.19, 0.42], [0.14, 0.52], [0.05, 0.55], [0.05, 0.6], [0, 0.6]], 'y', HX + 0.32, 0, -0.55, b.lo ? 14 : 24);
    crate(b, HX + 0.36, 0, 0.35, 0.42, 0.34, 0.5, 0.15);
  }, 30, 0.11);
}
