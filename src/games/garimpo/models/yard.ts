/* ============================================================
 *  GARIMPO — prédios de serviço do pátio: galpão do ouro, garagem das máquinas, tanque de diesel. Frente em +z, origem no chão. Medidas e colisão iguais às de world.ts.
 * ============================================================ */
import * as THREE from 'three';
import { boardWall, drum, gableRoof, iBeam, rnd, sheetWall, signBoard, tone, toolRack, truss, turn, wallShape } from '../../../3d/model/build';
import { S } from '../../../3d/model/mats';
import { geom, type Mb, part } from '../../../3d/model/mb';
import { K } from '../../../3d/model/parts';
import { solidMat } from '../../../3d/model/mats';
import type { Walk } from '../floors';
import { compressor, crate, gas, lantern, toolChest, tyre, workbench } from './props';

const STEEL = 0x46525a;
/** piso de concreto em placas, com meio-fio e manchas */
function floor(b: Mb, w: number, d: number, top: number, color = 0xb3aca0): void {
  b.use([0.95, 0, 0.1, 0.22], tone(color, 0.8)).box(w, top + 0.3, d, 0, top / 2 - 0.15, 0, b.lo ? 0 : 0.03);
  if (b.far) return void b.use([0.95, 0, 0, 0.1], color).box(w - 0.1, 0.02, d - 0.1, 0, top + 0.002, 0, 0);
  const nx = Math.round(w / 2.4);
  const nz = Math.round(d / 2.4);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) b.use([0.92, 0, 0.05, 0.1 + 0.18 * rnd(i * 7 + j)], tone(color, 0.93 + 0.12 * rnd(i * 3 + j * 11))).box(w / nx - 0.05, 0.03, d / nz - 0.05, ((i + 0.5) / nx - 0.5) * (w - 0.06), top, ((j + 0.5) / nz - 0.5) * (d - 0.06), b.lo ? 0 : 0.006);
}
/** luminária industrial pendurada */
function pendant(b: Mb, x: number, y0: number, y1: number, z: number): void {
  if (b.far) return;
  b.use(S.iron, K.charD).bar([x, y0, z], [x, y1 + 0.06, z], 0.008, 4);
  b.use([0.4, 0.4, 0.15, 0], 0x35584a).lathe([[0.03, 0.12], [0.06, 0.08], [0.26, -0.04], [0.255, -0.05], [0.05, 0.04]], 'y', x, y1, z, b.lo ? 10 : 22);
  b.light(0xffe2a8, 1).ball(0.07, x, y1 - 0.02, z, b.lo ? 6 : 12);
}

export const STOCK_WALK: Walk = {
  floors: [[-4.5, -3.5, 4.5, 3.5, 0.3, 0.3, 0.4]],
  walls: [[1.5, 3.25, 4.25, 3.36], [-4.25, 3.25, -1.5, 3.36], [4.12, -3.2, 4.28, 1.05], [-4.28, -3.2, -4.12, 1.05], [4.05, 3.0, 4.35, 3.3], [-4.35, 3.0, -4.05, 3.3], [3.4, 0.05, 4.1, 1.3], [-4.0, 0.0, -3.2, 0.7]],
};
export const GARAGE_WALK: Walk = {
  floors: [[-6.1, -4.6, 6.1, 4.6, 0.16, 0.16, 0.3]],
  walls: [[-5.4, -4.2, 5.5, -3.4], [-5.95, -2.5, -5.05, 2.0], [5.7, 4.0, 6.0, 4.4], [-6.0, 4.0, -5.7, 4.4], [5.7, -4.3, 6.0, -4.0]],
};
/* ------------------------------ galpão do ouro ------------------------------ */
export function buildStock(): { root: THREE.Group; bars: THREE.InstancedMesh } {
  const root = part((b) => {
    b.mud = { y0: 0, y1: 0.8, k: 0.4 };
    const fy = 0.3;
    floor(b, 9.0, 7.0, fy);
    // três pórticos de aço com tesoura
    const E = 3.35;
    for (const x of [-4.2, 0, 4.2]) {
      for (const z of [3.15, -3.15]) {
        if (x === 0 && z > 0) continue;
        iBeam(b, x, (E + fy) / 2, z, 0.2, 0.18, E - fy, STEEL, 'y');
        b.use([0.5, 0.4, 0.2, 0.2], STEEL).box(0.32, 0.03, 0.34, x, fy + 0.025, z, 0);
      }
      turn(b, x, E - 0.12, 0, Math.PI / 2, () => truss(b, 0, 0, 6.5, 0.95, 0x5a666e));
    }
    iBeam(b, 0, E - 0.05, 3.15, 0.2, 0.14, 8.6, STEEL, 'x');
    iBeam(b, 0, E - 0.05, -3.15, 0.2, 0.14, 8.6, STEEL, 'x');
    gableRoof(b, { w: 9.5, front: 3.85, back: 3.85, y: E + 1.12, pitch: 0.285, kind: 'zinc', color: 0xa8332a, alt: 0x8f2c25, wood: 0x46525a, rafters: false, gutter: true, seed: 3 });
    // fundo e lados: tábua embaixo, tela em cima
    turn(b, 0, fy, -3.28, 0, () => boardWall(b, { w: 8.5, h: 2.75, color: 0xa5794d, seed: 5 }));
    for (const s of [1, -1])
      turn(b, s * 4.2, fy, -1.0, (s * Math.PI) / 2, () => {
        boardWall(b, { w: 4.1, h: 1.15, color: 0xa5794d, seed: 6 + s });
        if (b.far) return;
        b.use(S.steel, 0x8b9399);
        const n = b.lo ? 10 : 22;
        for (let i = 0; i <= n; i++) b.bar([(i / n - 0.5) * 4.1, 1.15, 0], [(i / n - 0.5) * 4.1, 2.75, 0], 0.011, b.lo ? 3 : 5);
        for (const y of [1.22, 1.95, 2.72]) b.box(4.1, 0.045, 0.03, 0, y, 0, 0);
      });
    // guarda-corpo da frente com passagem no meio
    b.use([0.45, 0.3, 0.2, 0.05], 0xe0a21c);
    for (const s of [1, -1]) {
      for (const y of [0.55, 1.0]) b.bar([s * 1.5, fy + y, 3.3], [s * 4.2, fy + y, 3.3], 0.03, b.lo ? 5 : 10);
      for (const x of [1.5, 2.4, 3.3]) b.cyl(0.032, 1.0, 'y', s * x, fy + 0.5, 3.3, b.lo ? 6 : 12, 0);
    }
    // bancada das barras: tampo de aço, pés em cavalete (barras em y = 0,96)
    b.use([0.4, 0.6, 0.2, 0.02], 0x7d858b).box(6.0, 0.05, 2.1, -0.05, 0.935, -1.7, b.lo ? 0 : 0.01);
    b.use(S.wood, 0x7a5436).box(5.9, 0.1, 2.0, -0.05, 0.86, -1.7, 0);
    for (const x of [-2.8, -0.05, 2.7]) for (const z of [-0.85, -2.55]) b.box(0.14, 0.55, 0.14, x, fy + 0.27, z, b.lo ? 0 : 0.012);
    for (const x of [-2.8, -0.05, 2.7]) b.box(0.09, 0.12, 1.7, x, fy + 0.16, -1.7, 0);
    // cofre com volante
    b.at(3.6, fy, -2.35, () => {
      b.use([0.4, 0.4, 0.2, 0.05], 0x3c4a45).box(0.95, 1.35, 0.85, 0, 0.7, 0, b.lo ? 0 : 0.03);
      b.use([0.38, 0.4, 0.15, 0], 0x4c5d56).box(0.8, 1.15, 0.05, 0, 0.7, 0.44, b.lo ? 0 : 0.015);
      if (b.far) return;
      b.use(S.steel, 0xd3b25a).cyl(0.07, 0.05, 'z', 0.12, 0.72, 0.49, 16, 0.006);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        b.bar([0.12 - Math.cos(a) * 0.16, 0.72 - Math.sin(a) * 0.16, 0.51], [0.12 + Math.cos(a) * 0.16, 0.72 + Math.sin(a) * 0.16, 0.51], 0.013, b.lo ? 4 : 8);
      }
      b.use(S.steel, 0xb9bec2).cyl(0.06, 0.03, 'z', -0.18, 0.95, 0.48, 18, 0.004);
      for (const y of [0.35, 1.05]) b.cyl(0.03, 0.16, 'y', -0.42, y, 0.46, 10, 0);
    });
    // balança de dois pratos, caixotes, tambores
    b.at(-3.65, fy, -2.45, () => {
      b.use(S.wood, 0x7a5436).box(0.9, 0.06, 0.6, 0, 0.72, 0, b.lo ? 0 : 0.01);
      for (const sx of [1, -1]) for (const sz of [1, -1]) b.box(0.07, 0.7, 0.07, sx * 0.38, 0.35, sz * 0.24, 0);
      if (b.far) return;
      b.use(S.steel, 0xd3b25a).cyl(0.12, 0.03, 'y', 0, 0.765, 0, 18, 0.006).cyl(0.014, 0.42, 'y', 0, 0.98, 0, 8, 0).bar([-0.28, 1.17, 0], [0.28, 1.2, 0], 0.012, b.lo ? 4 : 8);
      for (const s of [1, -1]) {
        const y = 0.9 + s * 0.015;
        b.lathe([[0, 0], [0.09, 0.012], [0.12, 0.035], [0.112, 0.035], [0.085, 0.018], [0, 0.006]], 'y', s * 0.27, y, 0, b.lo ? 9 : 20);
        for (const q of [-0.1, 0.1]) b.bar([s * 0.27 + q, y + 0.035, 0], [s * 0.27, 1.185, 0], 0.003, 3);
      }
    });
    crate(b, -3.6, fy, 0.35, 0.75, 0.5, 0.6, 0.1);
    crate(b, -3.55, fy + 0.5, 0.33, 0.62, 0.4, 0.5, -0.12, 0xa07a4c);
    drum(b, 3.75, fy, 0.35, 0xd8a02a, 0.5);
    drum(b, 3.7, fy, 1.0, 0x2f6fa0, 2);
    lantern(b, 2.75, 0.96, -1.0);
    pendant(b, -2.1, E + 0.5, E - 0.55, 0.2);
    pendant(b, 2.1, E + 0.5, E - 0.55, 0.2);
    // letreiro no beiral
    signBoard(b, 0, E + 0.18, 3.98, 2.7, 0.9, 0x2a2017, 2);
    b.decal('gold', 2.4, 0.82, 0, E + 0.18, 4.008);
  }, 34, 0.14);
  // barra de ouro: tronco de pirâmide
  const bg = geom((b) => {
    b.use([0.24, 1, 0, 0], 0xffc52e, 0.1);
    b.loft([0, 1].map((k) => {
      const [w, d] = k ? [0.18, 0.072] : [0.21, 0.1];
      const y = k * 0.14 - 0.07;
      return [[-w, y, -d], [w, y, -d], [w, y, d], [-w, y, d], [-w, y, -d]] as [number, number, number][];
    }), 20);
    b.box(0.36, 0.004, 0.144, 0, 0.07, 0, 0);
  }, 0);
  const bars = new THREE.InstancedMesh(bg, solidMat(), 200);
  bars.count = 0;
  bars.frustumCulled = false;
  root.add(bars);
  return { root, bars };
}

/* ------------------------------ garagem ------------------------------ */
export function buildGarage(): THREE.Group {
  return part((b) => {
    b.mud = { y0: 0, y1: 0.9, k: 0.45 };
    const fy = 0.16;
    floor(b, 12.2, 9.2, fy, 0xa9a49a);
    // faixas amarelas de vaga e mancha de óleo
    if (!b.far) {
      b.use([0.8, 0, 0.35, 0.1], 0xe8b21e);
      for (const x of [-1.95, 1.95]) b.box(0.12, 0.006, 6.4, x, fy + 0.018, 0.9, 0);
      b.decal('hazard', 11.8, 0.22, 0, fy + 0.02, 4.42, 0, -Math.PI / 2);
      for (let i = 0; i < 3; i++) b.use([0.25, 0, 0, 0], 0x38342f).cyl(0.35 + 0.2 * rnd(i + 2), 0.004, 'y', [0.2, -3.4, 3.7][i], fy + 0.017 + i * 0.0005, [0.6, 1.1, -0.2][i], 18, 0);
    }
    const E = 4.0;
    const xs = [-5.85, 0, 5.85];
    for (const x of xs) {
      for (const z of [4.2, -4.15]) {
        if (x === 0 && z > 0) continue;
        iBeam(b, x, (E + fy) / 2, z, 0.26, 0.2, E - fy, 0x2f6f73, 'y');
        b.use([0.5, 0.4, 0.2, 0.2], 0x2f6f73).box(0.36, 0.035, 0.4, x, fy + 0.03, z, 0);
      }
      turn(b, x, E - 0.12, 0, Math.PI / 2, () => truss(b, 0, 0, 8.6, 1.0, 0x3f8387));
    }
    iBeam(b, 0, E - 0.02, 4.2, 0.28, 0.16, 11.9, 0x2f6f73, 'x');
    iBeam(b, 0, E - 0.02, -4.15, 0.22, 0.14, 11.9, 0x2f6f73, 'x');
    gableRoof(b, { w: 12.6, front: 4.85, back: 4.75, y: E + 1.24, pitch: 0.235, kind: 'zinc', color: 0x9fa6a8, alt: 0x86a9a6, wood: 0x2f6f73, rafters: false, gutter: true, seed: 7 });
    // fundo e lado de zinco com janelas compridas; barrado de alvenaria
    const win: [number, number, number, number][] = [[-4.6, 2.2, -1.2, 3.1], [1.2, 2.2, 4.6, 3.1]];
    const wall = (w: number, holes: [number, number, number, number][]) => {
      sheetWall(b, { w, h: E - fy + 0.1, color: 0x5f8f92, holes });
      b.use([0.95, 0, 0.12, 0.25], 0xa39d92).box(w, 0.6, 0.14, 0, 0.3, 0.02, b.lo ? 0 : 0.02);
      if (b.far) return;
      const q = wallShape(w, E - fy + 0.05, 0, holes);
      b.use([0.9, 0, 0.1, 0.05], 0xb9bfba).face(q.out, 0.02, 0, 0, -0.07, 0, q.holes);
      for (const [x0, y0, x1, y1] of holes) {
        const c = (x0 + x1) / 2;
        const ww = x1 - x0;
        b.use([0.5, 0.3, 0.15, 0], 0x2f4a4c).box(ww + 0.12, 0.08, 0.16, c, y0, 0, 0).box(ww + 0.12, 0.08, 0.16, c, y1, 0, 0);
        for (let i = 0; i <= 4; i++) b.box(0.055, y1 - y0, 0.12, x0 + (i / 4) * ww, (y0 + y1) / 2, 0, 0);
        b.glass(0xa9c8cc, 0.25).box(ww, y1 - y0, 0.006, c, (y0 + y1) / 2, 0, 0);
      }
    };
    turn(b, 0, fy, -4.32, Math.PI, () => wall(11.9, win));
    turn(b, -5.98, fy, 0, -Math.PI / 2, () => wall(8.3, [[-2.6, 2.2, 0.8, 3.1]]));
    // fundo: bancada, painel de ferramentas, armário, prateleira de peças, pneus
    workbench(b, -3.7, fy, -3.75, 3.4);
    turn(b, -3.7, fy + 1.98, -4.2, 0, () => {
      b.use([0.9, 0, 0.1, 0], 0xcfae7c).box(3.2, 0.95, 0.02, 0, -0.42, 0, 0);
      b.at(0, 0, 0, () => toolRack(b, 0, 0, 3.0));
    });
    toolChest(b, -1.45, fy, -3.8);
    toolChest(b, -0.5, fy, -3.8, 0, 0x2a5f9a);
    b.use([0.5, 0.35, 0.25, 0.05], 0x5b6a72);
    for (const x of [0.5, 2.9]) for (const z of [-3.55, -4.05]) b.box(0.05, 2.0, 0.05, x, fy + 1.0, z, 0);
    for (const y of [0.35, 1.0, 1.65]) b.box(2.45, 0.04, 0.56, 1.7, fy + y, -3.8, 0);
    if (!b.far)
      for (let i = 0; i < 6; i++) {
        const c = [0xd8a02a, 0x3a78a8, 0xc0392b, 0x9aa1a4, 0x3e8e5a, 0xe07a2a][i];
        b.use([0.5, 0.2, 0.2, 0.03], c).box(0.3, 0.2 + 0.12 * rnd(i), 0.36, 0.72 + i * 0.39, fy + 1.14, -3.8, b.lo ? 0 : 0.015);
        b.use([0.5, 0.6, 0.2, 0], tone(0x8b9298, 0.8 + 0.4 * rnd(i + 9))).cyl(0.11, 0.2, 'y', 0.75 + i * 0.39, fy + 1.77, -3.8, 16, 0.01);
      }
    tyre(b, 1.15, fy + 0.37, -3.8, 0.3);
    tyre(b, 2.2, fy + 0.37, -3.8, 0.3);
    for (let i = 0; i < 4; i++) tyre(b, 4.0, fy + i * 0.2, -3.65, 0.46);
    for (let i = 0; i < 3; i++) tyre(b, 5.0, fy + i * 0.2, -3.6, 0.46);
    compressor(b, -5.2, fy, -1.9, Math.PI / 2);
    gas(b, -5.65, fy, -0.75, 0x2f6fa0, 1.35);
    gas(b, -5.65, fy, -0.48, 0xb8342a, 1.1);
    drum(b, -5.4, fy, 0.35, 0xc0392b, 0.3);
    drum(b, -5.4, fy, 1.0, 0x2f6fa0, 2.0);
    drum(b, -5.38, fy, 1.65, 0x3e7e4f, 1.1);
    // talha de corrente num trilho sob a tesoura do meio
    if (!b.far) {
      iBeam(b, 0, E - 0.35, 0, 0.18, 0.12, 7.6, 0xe0a21c, 'z');
      b.use([0.4, 0.3, 0.15, 0], 0xe0a21c).box(0.26, 0.24, 0.34, 0, E - 0.58, 1.2, b.lo ? 0 : 0.03);
      b.use(S.steel, 0x9aa1a6).bar([0, E - 0.7, 1.2], [0, 2.25, 1.2], 0.016, b.lo ? 4 : 8).tube([[0, 2.25, 1.2], [0.09, 2.14, 1.2], [0.05, 2.02, 1.2], [-0.07, 2.04, 1.2], [-0.085, 2.12, 1.2]], 0.024, b.lo ? 5 : 10, b.lo ? 2 : 5);
    }
    pendant(b, -3, E + 0.7, E - 0.6, 0.4);
    pendant(b, 3, E + 0.7, E - 0.6, 0.4);
    // letreiro sobre o beiral da frente, em pé
    b.use([0.5, 0.35, 0.2, 0.05], 0x2f4a4c);
    for (const x of [-2.2, 2.2]) b.box(0.08, 1.0, 0.08, x, E + 0.6, 4.78, 0);
    signBoard(b, 0, E + 0.78, 4.86, 5.4, 0.92, 0x23282b, 3);
    b.decal('logoWideW', 5.1, 0.85, 0, E + 0.78, 4.888);
  }, 44, 0.16);
}

/* ------------------------------ tanque de diesel do pátio ------------------------------ */
/** frente (bico) em −x; tanque deitado ao longo de z */
export function buildFuel(): THREE.Group {
  return part((b) => {
    b.mud = { y0: 0, y1: 0.8, k: 0.45 };
    b.use([0.95, 0, 0.1, 0.25], 0xa39d92).box(2.7, 0.34, 3.6, 0, -0.03, 0, b.lo ? 0 : 0.03);
    // berço
    b.use([0.55, 0.3, 0.25, 0.1], 0x46525a);
    for (const z of [-0.95, 0.95]) {
      for (const x of [0.75, -0.35]) b.box(0.1, 0.95, 0.12, x, 0.6, z, 0);
      b.box(1.3, 0.1, 0.12, 0.2, 1.08, z, 0);
      b.at(0, 0, z, () => b.bar([0.75, 0.25, 0], [-0.35, 1.0, 0], 0.025, b.lo ? 4 : 8));
    }
    // tanque com cintas, boca de visita, visor
    const r = 0.58;
    b.use([0.38, 0.2, 0.22, 0.05], 0xe6b325).lathe([[0, -1.45], [0.3, -1.43], [0.5, -1.36], [r, -1.24], [r, 1.24], [0.5, 1.36], [0.3, 1.43], [0, 1.45]], 'z', 0.2, 1.66, 0, b.lo ? 28 : 36);
    if (b.far) return;
    b.use([0.45, 0.4, 0.2, 0.05], 0x46525a);
    for (const z of [-0.95, 0.95]) b.cyl(r + 0.012, 0.08, 'z', 0.2, 1.66, z, 36, 0);
    b.use(S.steel, 0x9aa1a6).cyl(0.17, 0.1, 'y', 0.2, 2.27, 0.1, 20, 0.01).cyl(0.2, 0.025, 'y', 0.2, 2.33, 0.1, 20, 0.004).tube([[0.2, 2.2, -0.5], [0.2, 2.6, -0.5], [0.08, 2.68, -0.5], [0.0, 2.6, -0.5]], 0.025, b.lo ? 5 : 10, b.lo ? 1 : 4);
    b.decal('warn', 0.62, 0.62, 0.2 - r - 0.012, 1.7, 0.02, -Math.PI / 2);
    // escadinha
    b.use([0.5, 0.4, 0.2, 0.05], 0xc9ced1);
    for (const z of [0.42, 0.72]) b.bar([-0.55, 0.15, z + 0.35], [-0.18, 2.25, z + 0.35], 0.018, b.lo ? 4 : 8);
    for (let i = 0; i < 7; i++) b.bar([-0.5 + i * 0.053, 0.42 + i * 0.29, 0.77], [-0.5 + i * 0.053, 0.42 + i * 0.29, 1.07], 0.013, b.lo ? 3 : 6);
    // bomba com mostrador, mangueira e bico
    b.at(-0.85, 0.14, -0.55, () => {
      b.use([0.38, 0.2, 0.18, 0.08], 0xc0281e).box(0.42, 1.28, 0.56, 0, 0.64, 0, b.lo ? 0 : 0.04);
      b.use([0.4, 0.2, 0.12, 0], 0xf0eadc).box(0.44, 0.34, 0.58, 0, 1.16, 0, b.lo ? 0 : 0.03);
      b.use(S.plastic, 0x14201a).box(0.02, 0.2, 0.42, -0.222, 1.18, 0, 0);
      b.light(0x7dff9a, 0.8);
      for (let i = 0; i < 4; i++) b.box(0.006, 0.1, 0.045, -0.235, 1.18, -0.13 + i * 0.085, 0);
      b.use(S.plastic, K.black).box(0.08, 0.2, 0.09, -0.24, 0.78, 0.2, b.lo ? 0 : 0.015);
      b.use([0.35, 0.5, 0.1, 0], 0x2fa84a).box(0.16, 0.05, 0.05, -0.3, 0.86, 0.2, b.lo ? 0 : 0.012);
      b.use(S.steel, 0xc3c8cc).tube([[-0.36, 0.86, 0.2], [-0.44, 0.84, 0.2], [-0.49, 0.74, 0.2]], 0.014, b.lo ? 4 : 8, b.lo ? 1 : 3);
      b.use(S.rubber, K.black).tube([[-0.24, 0.84, 0.2], [-0.34, 0.6, 0.27], [-0.36, 0.18, 0.36], [-0.24, 0.12, 0.42], [-0.05, 0.35, 0.36], [0.0, 0.5, 0.28]], 0.022, b.lo ? 5 : 10, b.lo ? 2 : 6);
    });
    b.use(S.steel, 0x8b9298).tube([[-0.7, 1.3, -0.55], [-0.7, 1.55, -0.55], [-0.45, 1.62, -0.55], [-0.3, 1.62, -0.55]], 0.03, b.lo ? 5 : 10, b.lo ? 1 : 4);
    drum(b, 0.95, 0.14, 1.35, 0x3e7e4f, 0.6);
    gas(b, -1.05, 0.14, 1.45, 0xc0281e, 0.55, 0.085);
  }, 30, 0.12);
}
