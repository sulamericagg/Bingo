/* ============================================================
 *  MONTAR MÁQUINAS — desenho de cada peça com o construtor de src/3d/model (metros, centro da peça
 *  em 0, sem giro). A mesma função serve para a peça solta na mão, para a figurinha da bandeja e
 *  para a máquina inteira numa malha só.
 *  half: 'all' peça inteira · 'base' só o lado preso · 'top' só o lado que se mexe (juntas).
 * ============================================================ */
import * as THREE from 'three';
import { Mb, rpoly, rrect, type P2, type P3 } from '../model/mb';
import { S } from '../model/mats';
import { K, lamp, seat, steering } from '../model/parts';
import { PAINT, PARTS, U } from './parts';

/** cor do canal de cada botão (1..7) */
export const CHANNEL = [0xf4f1e8, 0xff4d3d, 0x35b8ff, 0x59d943, 0xffc928, 0xc47bff, 0xff8a2a, 0xff7ac8] as const;
const WOOD = 0xb98550;
const WOOD2 = 0xa06f3e;
const BRASS = 0xe0b04a;
const _c = new THREE.Color();
const tone = (c: number, k: number): number => {
  _c.setHex(c);
  return (k < 1 ? _c.multiplyScalar(k) : _c.lerp(new THREE.Color(0xffffff), k - 1)).getHex();
};
const G = 0.006;

/** parafusos de cabeça sextavada nos pontos (só de perto) */
function bolts(b: Mb, pts: P3[], axis: 'x' | 'y' | 'z' = 'y', r = 0.018): void {
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (const p of pts) b.cyl(r, 0.018, axis, p[0], p[1], p[2], 6, 0.004);
  });
}
/** tábuas ao longo de z sobre uma área */
function planks(b: Mb, w: number, l: number, y: number, n: number, color: number): void {
  const p = w / n;
  for (let i = 0; i < n; i++) b.use(S.wood, i % 2 ? color : tone(color, 0.9)).box(p - 0.012, 0.05, l, -w / 2 + p * (i + 0.5), y, 0, 0.012);
}
function frame(b: Mb, w: number, h: number, l: number, c: number): void {
  const paint = PAINT[c] || 0x6d7680;
  const t = 0.09;
  b.use(S.paint, paint);
  for (const s of [1, -1]) {
    b.box(t, h - G, l - G, s * (w / 2 - t / 2 - G / 2), 0, 0, 0.022);
    b.box(w - t * 2, h - G, t, 0, 0, s * (l / 2 - t / 2 - G / 2), 0.022);
  }
  // friso rebaixado nas laterais compridas
  b.fine(() => {
    b.use(S.paint, tone(paint, 0.72));
    for (const s of [1, -1]) b.box(0.012, h * 0.34, l - 0.3, s * (w / 2 - 0.002), 0, 0, 0.004);
  });
  b.use(S.iron, K.charD).box(w - t * 2 + 0.01, 0.05, l - t * 2 + 0.01, 0, -h / 2 + 0.06, 0, 0);
  if (c === 0) planks(b, w - t * 2, l - t * 2, h / 2 - 0.035, Math.round(w / 0.27), WOOD);
  else {
    b.use(S.paintMatte, tone(paint, 0.62)).box(w - t * 2 + 0.01, 0.05, l - t * 2 + 0.01, 0, h / 2 - 0.045, 0, 0);
    // piso antiderrapante: frisos curtos
    b.fine(() => {
      b.use(S.steel, tone(paint, 0.85));
      const nx = Math.round(w / 0.2);
      const nz = Math.round(l / 0.2);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.box(0.075, 0.01, 0.018, ((i + 0.5) / nx - 0.5) * (w - t * 2), h / 2 - 0.018, ((j + 0.5) / nz - 0.5) * (l - t * 2), 0, 0, (i + j) % 2 ? 0.7 : -0.7);
    });
  }
  const q: P3[] = [];
  for (const x of [1, -1]) for (const z of [1, -1]) q.push([x * (w / 2 - t / 2), h / 2, z * (l / 2 - t / 2)]);
  bolts(b, q);
}
function steelBlock(b: Mb, w: number, h: number, l: number, c: number): void {
  const col = PAINT[c] || 0x9aa2aa;
  const sf = c ? S.paint : S.steel;
  b.use(c ? S.paint : S.iron, tone(col, 0.55)).box(w - 0.05, h - 0.05, l - 0.05, 0, 0, 0, 0);
  const t = 0.075;
  b.use(sf, col);
  // quadro de cantoneiras: 12 arestas grossas (as faces ficam rebaixadas)
  for (const x of [1, -1])
    for (const y of [1, -1]) b.box(t, t, l - G, x * (w / 2 - t / 2 - G / 2), y * (h / 2 - t / 2 - G / 2), 0, 0.014);
  const n = Math.max(1, Math.round(l / U));
  for (let i = 0; i <= n; i++) {
    const z = Math.max(-l / 2 + t / 2, Math.min(l / 2 - t / 2, -l / 2 + (i / n) * l));
    if (i > 0 && i < n && b.far) continue;
    for (const s of [1, -1]) {
      b.box(w - t * 2, t, t, 0, s * (h / 2 - t / 2 - G / 2), z, 0.012);
      b.box(t, h - t * 2, t, s * (w / 2 - t / 2 - G / 2), 0, z, 0.012);
    }
  }
}
function woodBlock(b: Mb, w: number, h: number, l: number, c: number): void {
  const col = PAINT[c] || WOOD;
  const beam = l > U * 1.5;
  b.use(S.wood, col).box(w - G, h - G, l - (beam ? 0.02 : G), 0, 0, 0, 0.03);
  b.fine(() => {
    b.use(S.wood, tone(col, 0.72));
    for (const s of [1, -1]) {
      for (const k of [-0.33, 0.33]) {
        b.box(0.006, 0.014, l - 0.08, s * (w / 2 - G / 2 + 0.001), k * h, 0, 0);
        b.box(0.014, 0.006, l - 0.08, k * w, s * (h / 2 - G / 2 + 0.001), 0, 0);
      }
    }
  });
  b.use(S.iron, K.charD);
  const zs = beam ? [l / 2 - 0.05, -l / 2 + 0.05] : [];
  for (const z of zs) b.box(w + 0.006, h + 0.006, 0.075, 0, 0, z, 0.012);
  if (!beam) for (const s of [1, -1]) for (const q of [1, -1]) b.box(0.07, h + 0.004, 0.07, s * (w / 2 - 0.034), 0, q * (l / 2 - 0.034), 0.01);
  bolts(b, zs.map((z) => [0, h / 2 + 0.004, z] as P3));
}

export function drawPart(b: Mb, k: number, c: number, ch = 0, half: 'all' | 'base' | 'top' = 'all'): void {
  const d = PARTS[k];
  const w = d.size[0] * U;
  const h = d.size[1] * U;
  const l = d.size[2] * U;
  const paint = PAINT[c] || 0x9aa2aa;
  const y0 = -h / 2;
  if (half === 'top' && d.fn !== 'spin' && d.fn !== 'hinge' && d.fn !== 'ball' && d.fn !== 'piston') return;
  switch (d.id) {
    case 'base':
    case 'baseg':
      return frame(b, w, h, l, c);
    case 'bloco':
    case 'viga':
      return woodBlock(b, w, h, l, c);
    case 'ferro':
    case 'vferro':
      return steelBlock(b, w, h, l, c);
    case 'tampa': {
      b.use(S.iron, K.charD).box(w - 0.05, 0.08, l - 0.05, 0, y0 + 0.04, 0, 0);
      b.use(S.paint, paint).box(w - G, h - 0.05, l - G, 0, 0.022, 0, 0.075);
      b.use(S.paint, tone(paint, 1.18)).box(w * 0.42, 0.03, l * 0.8, 0, h / 2, 0, 0.012);
      b.fine(() => {
        b.use(S.paintMatte, tone(paint, 0.4));
        for (const s of [1, -1]) for (let i = 0; i < 4; i++) b.box(w * 0.15, 0.014, 0.035, s * w * 0.34, h / 2 - 0.004, (i - 1.5) * 0.1, 0.004);
        b.use(S.chrome, K.chrome);
        for (const s of [1, -1]) b.box(0.012, 0.05, 0.1, s * (w / 2), 0.02, l * 0.28, 0.004);
      });
      return;
    }
    case 'cunha': {
      const p: P2[] = rpoly([[-l / 2 + G, y0 + 0.01, 0.01], [l / 2 - 0.01, y0 + 0.01, 0.03], [l / 2 - 0.01, y0 + 0.15, 0.06], [-l / 2 + 0.2, h / 2 - 0.004, 0.16], [-l / 2 + G, h / 2 - 0.004, 0.01]], 0.03, 5);
      b.use(S.paint, paint).plate(p, w - G, 0, 0, 0, 0.03);
      b.use(S.paint, tone(paint, 1.25));
      const a = Math.atan2(h - 0.16, l - 0.21);
      b.box(w * 0.26, 0.018, Math.hypot(h - 0.16, l - 0.21) * 0.86, 0, 0.055, 0.1, 0.006, a);
      return;
    }
    case 'choque': {
      b.use(S.paint, paint).box(w + 0.02, h * 0.62, l * 0.6, 0, -0.02, 0.06, 0.06);
      b.use(S.rubber, K.rubber).box(w * 0.94, h * 0.24, 0.05, 0, -0.02, l * 0.36 + 0.03, 0.02);
      b.use(S.iron, K.charD);
      for (const s of [1, -1]) b.box(0.12, 0.14, l * 0.55, s * w * 0.3, -0.02, -l * 0.23, 0.01);
      b.decal('hazard', w * 0.86, h * 0.13, 0, h * 0.18, l * 0.36 + 0.005);
      return;
    }
    case 'vidro': {
      const t = 0.07;
      b.use(S.paint, paint);
      const o = rrect(0, 0, w - G, h - G, 0.09, 4);
      b.face(o, 0.1, 0, 0, -l / 2 + 0.1, 0.015, [rrect(0, 0.03, w - t * 2.4, h - t * 2.6, 0.07, 4)]);
      b.box(w - G, 0.09, l * 0.62, 0, y0 + 0.045, 0, 0.02);
      b.glass(0x9fc4cc, 0.22).box(w - t * 2, h - t * 2, 0.014, 0, 0.03, -l / 2 + 0.1, 0);
      b.fine(() => {
        b.use(S.rubber, K.black);
        for (const x of [-w * 0.2, w * 0.24]) b.bar([x, y0 + 0.11, -l / 2 + 0.165], [x + 0.26, y0 + 0.36, -l / 2 + 0.16], 0.009, 5);
      });
      return;
    }
    case 'teto': {
      const p: P2[] = [];
      for (let i = 0; i <= 10; i++) {
        const x = i / 5 - 1;
        p.push([(x * (l - G)) / 2, y0 + 0.13 + 0.15 * (1 - x * x) ** 0.6]);
      }
      b.use(S.paint, paint).plate([[l / 2 - G, y0], [-l / 2 + G, y0], ...p], w - G, 0, 0, 0, 0.045);
      b.fine(() => {
        b.use(S.paint, tone(paint, 0.7));
        for (const s of [-0.28, 0, 0.28]) b.box(0.035, 0.012, l * 0.66, s * w, y0 + 0.274, 0, 0.004);
      });
      return;
    }
    case 'banco':
    case 'carona': {
      b.use(S.iron, K.charD).box(w * 0.8, 0.05, l * 0.86, 0, y0 + 0.025, 0, 0.01);
      if (b.far) {
        b.use(S.leather, paint).box(w * 0.7, 0.14, 0.4, 0, y0 + 0.24, 0, 0).box(w * 0.7, 0.55, 0.12, 0, y0 + 0.5, -l * 0.34, 0);
        return;
      }
      seat(b, 0, y0 + 0.04, -0.06, { color: paint, base: 0.17, w: 0.56 });
      if (d.fn === 'seat') {
        b.use(S.plastic, K.black).box(w * 0.74, 0.17, 0.12, 0, y0 + 0.5, l / 2 - 0.08, 0.04);
        b.use(S.iron, K.charD);
        for (const s of [1, -1]) b.box(0.06, 0.46, 0.08, s * w * 0.29, y0 + 0.24, l / 2 - 0.08, 0.01);
        steering(b, 0, y0 + 0.55, 0.17, 0.15, -0.55);
        b.fine(() => {
          b.light(0x9fffd0, 0.35);
          for (const s of [-0.17, 0.17]) b.cyl(0.045, 0.012, 'z', s, y0 + 0.52, l / 2 - 0.143, 14, 0.002);
          b.light(K.red, 0.5).cyl(0.016, 0.012, 'z', 0, y0 + 0.55, l / 2 - 0.143, 8, 0.002);
        });
      }
      return;
    }
    case 'roda':
    case 'rodam':
    case 'rodag':
      // o eixo e o cubo; o pneu gira à parte (mesh.ts)
      b.use(S.iron, K.charD).cyl(0.075, w * 0.7, 'x', -w * 0.3, 0, 0, 12, 0.01);
      b.use(S.steel, K.steel).cyl(0.12, 0.05, 'x', -w / 2 + 0.03, 0, 0, 14, 0.01);
      return;
    case 'pedal': {
      b.use(S.paint, 0xe9b32a).box(0.09, h * 0.7, l * 0.86, 0, y0 + h * 0.35, 0, 0.03);
      b.use(S.iron, K.charD).box(w * 0.7, 0.04, l * 0.9, 0, y0 + 0.02, 0, 0.01);
      b.use(S.steel, K.steel).lathe([[0, -0.02], [0.17, -0.02], [0.185, 0], [0.17, 0.02], [0, 0.02]], 'x', 0.075, 0, 0.14, 22);
      b.use(S.steel, K.steel).lathe([[0, -0.016], [0.09, -0.016], [0.1, 0], [0.09, 0.016], [0, 0.016]], 'x', 0.075, -0.02, -0.26, 16);
      b.use(S.iron, 0x2a2c30).tube([[0.075, 0.185, 0.14], [0.075, 0.075, -0.26], [0.075, -0.115, -0.26], [0.075, -0.185, 0.14], [0.075, 0.185, 0.14]], 0.013, 5, 3, false);
      for (const s of [1, -1]) {
        b.use(S.chrome, K.chrome).bar([s * 0.1, 0, 0.14], [s * 0.15, s * 0.15, 0.14 + s * 0.1], 0.022, 8);
        b.use(S.rubber, 0xe8452c).box(0.16, 0.045, 0.13, s * 0.24, s * 0.155, 0.14 + s * 0.1, 0.012);
      }
      return;
    }
    case 'lenha': {
      b.use(S.iron, K.charD).box(w * 0.94, 0.08, l * 0.94, 0, y0 + 0.04, 0, 0.015);
      b.use(S.iron, 0x4a4038).cyl(0.29, l * 0.84, 'z', 0, y0 + 0.4, 0, 24, 0.05);
      b.use(S.steel, BRASS);
      for (const z of [-0.24, 0, 0.24]) b.lathe([[0.29, z - 0.022], [0.302, z - 0.018], [0.302, z + 0.018], [0.29, z + 0.022]], 'z', 0, y0 + 0.4, 0, 24);
      // fornalha com brasa
      b.use(S.iron, K.black).box(0.32, 0.26, 0.05, 0, y0 + 0.34, -l / 2 + 0.05, 0.02);
      b.light(0xff7a1a, 0.95).box(0.22, 0.13, 0.03, 0, y0 + 0.31, -l / 2 + 0.03, 0.01);
      b.use(S.iron, K.black);
      for (let i = 0; i < 4; i++) b.box(0.016, 0.15, 0.02, -0.075 + i * 0.05, y0 + 0.31, -l / 2 + 0.014, 0);
      b.use(S.iron, 0x3a322c).lathe([[0, 0], [0.075, 0], [0.075, 0.2], [0.12, 0.26], [0.12, 0.3], [0.07, 0.3], [0.06, 0.1], [0, 0.1]], 'y', 0, h / 2 - 0.3, 0.2, 16);
      b.use(S.steel, BRASS).ball(0.09, 0, h / 2 - 0.15, -0.1, 14);
      b.fine(() => {
        b.use(S.steel, BRASS).tube([[0.28, y0 + 0.4, 0.1], [0.36, y0 + 0.5, 0.05], [0.33, y0 + 0.66, -0.05], [0.08, h / 2 - 0.12, -0.1]], 0.018, 7, 5);
        b.use(S.plastic, 0xffffff).cyl(0.05, 0.02, 'x', 0.3, y0 + 0.42, -0.2, 14, 0.004);
      });
      return;
    }
    case 'gasolina':
    case 'motorzao': {
      const big = d.id === 'motorzao';
      b.use(S.iron, K.charD).box(w * 0.92, 0.05, l * 0.92, 0, y0 + 0.025, 0, 0.01);
      b.use(S.steel, 0x8d949b).box(w * 0.5, h * 0.42, l * 0.74, 0, y0 + h * 0.26, 0, 0.03);
      const n = big ? 4 : 2;
      for (const s of [1, -1])
        b.at(s * w * 0.21, y0 + h * 0.52, 0, () => {
          b.use(S.steel, 0x8d949b).box(w * 0.26, h * 0.34, l * 0.72, 0, 0, 0, 0.02);
          b.use(S.paint, paint).box(w * 0.28, h * 0.14, l * 0.76, 0, h * 0.2, 0, 0.03);
          b.fine(() => {
            b.use(S.chrome, K.chrome);
            for (let i = 0; i < n; i++) b.cyl(0.018, 0.03, 'y', 0, h * 0.28, ((i + 0.5) / n - 0.5) * l * 0.62, 8, 0.004);
          });
        }, 0, 0, -s * 0.5);
      // filtro de ar, ventoinha, escapes
      b.use(S.chrome, K.chrome).cyl(w * 0.17, h * 0.13, 'y', 0, h / 2 - h * 0.1, 0.02, 20, 0.02);
      b.use(S.rubber, K.black).cyl(w * 0.15, h * 0.1, 'y', 0, h / 2 - h * 0.2, 0.02, 18, 0);
      b.use(S.iron, K.black).cyl(w * 0.2, 0.03, 'z', 0, y0 + h * 0.4, l / 2 - 0.05, 18, 0.006);
      b.use(S.plastic, 0xe8d23a);
      for (let i = 0; i < 5; i++) b.at(0, y0 + h * 0.4, l / 2 - 0.02, () => b.box(0.05, w * 0.16, 0.012, 0, w * 0.1, 0, 0, 0, 0.35, 0), 0, 0, (i / 5) * Math.PI * 2);
      b.use(S.chrome, K.chrome);
      if (big) for (const s of [1, -1]) b.tube([[s * w * 0.36, y0 + h * 0.36, 0.1], [s * w * 0.46, y0 + h * 0.42, -0.1], [s * w * 0.44, h * 0.3, -0.26], [s * w * 0.44, h / 2 + 0.14, -0.3]], 0.035, 10, 5);
      else for (const s of [1, -1]) b.tube([[s * w * 0.34, y0 + h * 0.34, 0.16], [s * w * 0.45, y0 + h * 0.3, 0], [s * w * 0.42, y0 + h * 0.26, -l / 2 + 0.02]], 0.03, 9, 5);
      return;
    }
    case 'eletrico': {
      b.use(S.paint, paint).box(w * 0.94, h * 0.5, l * 0.94, 0, y0 + h * 0.26, 0, 0.04);
      b.light(0x7ce8ff, 0.8).box(w * 0.96, 0.035, l * 0.6, 0, y0 + h * 0.3, 0, 0.008);
      b.use(S.steel, 0xc9793a).cyl(h * 0.27, l * 0.5, 'z', 0, h * 0.17, -0.04, 20, 0.02);
      b.use(S.iron, K.black);
      for (const z of [-l * 0.3, l * 0.22]) b.cyl(h * 0.33, 0.06, 'z', 0, h * 0.17, z, 20, 0.012);
      b.use(S.chrome, K.chrome).cyl(0.035, 0.14, 'z', 0, h * 0.17, l * 0.34, 12, 0.006);
      b.fine(() => {
        b.use(S.iron, 0x8a4a1c);
        for (let i = 0; i < 9; i++) b.lathe([[h * 0.27, 0], [h * 0.285, 0.008], [h * 0.27, 0.016]], 'z', 0, h * 0.17, -l * 0.22 + i * 0.042, 18);
        b.use(S.rubber, 0xffa21a).tube([[w * 0.3, y0 + h * 0.5, l * 0.3], [w * 0.36, h * 0.2, l * 0.2], [w * 0.14, h * 0.2, l * 0.1]], 0.016, 6, 5);
      });
      return;
    }
    case 'tanque': {
      b.use(S.iron, K.charD);
      for (const s of [1, -1]) b.box(0.06, h * 0.3, l * 0.8, s * w * 0.28, y0 + h * 0.15, 0, 0.01);
      b.use(S.paint, paint).cyl(h * 0.42, w * 0.94, 'x', 0, 0.02, 0, 22, 0.06);
      b.use(S.steel, K.steel);
      for (const s of [1, -1]) b.lathe([[h * 0.42, -0.02], [h * 0.435, -0.016], [h * 0.435, 0.016], [h * 0.42, 0.02]], 'x', s * w * 0.28, 0.02, 0, 22);
      b.use(S.chrome, K.chrome).cyl(0.05, 0.05, 'y', w * 0.1, h * 0.42 + 0.03, 0, 14, 0.01);
      return;
    }
    case 'carga': {
      const t = 0.055;
      const wy = h * 0.42;
      b.use(S.wood, WOOD2);
      planks(b, w - t * 2, l - t * 2, y0 + 0.05, 5, WOOD2);
      b.use(S.iron, K.charD).box(w - 0.04, 0.03, l - 0.04, 0, y0 + 0.015, 0, 0);
      b.use(S.paintMatte, paint);
      for (const s of [1, -1]) {
        b.box(t, wy, l - G, s * (w / 2 - t / 2), y0 + wy / 2 + 0.02, 0, 0.014);
        b.box(w - t * 2, wy, t, 0, y0 + wy / 2 + 0.02, s * (l / 2 - t / 2), 0.014);
      }
      b.use(S.paint, tone(paint, 0.8));
      for (const s of [1, -1]) {
        b.box(0.085, 0.06, l + 0.01, s * (w / 2 - t / 2), y0 + wy + 0.03, 0, 0.018);
        b.box(w - 0.1, 0.06, 0.085, 0, y0 + wy + 0.03, s * (l / 2 - t / 2), 0.018);
        for (const z of [-0.36, 0, 0.36]) b.box(0.04, wy, 0.07, s * (w / 2 + 0.005), y0 + wy / 2 + 0.02, z * l, 0.012);
      }
      // fueiros altos: seguram as toras
      b.use(S.steel, K.steel);
      for (const s of [1, -1]) for (const z of [-0.34, 0.34]) b.cyl(0.026, h - 0.06, 'y', s * (w / 2 - 0.028), 0.03, z * l, 10, 0.008);
      return;
    }
    case 'caixa': {
      const t = 0.045;
      b.use(S.wood, WOOD);
      planks(b, w - t * 2, l - t * 2, y0 + 0.04, 3, WOOD);
      for (let i = 0; i < 3; i++) {
        const y = y0 + 0.11 + i * 0.2;
        b.use(S.wood, PAINT[c] || (i % 2 ? WOOD : tone(WOOD, 0.92)));
        for (const s of [1, -1]) b.box(t, 0.17, l - G, s * (w / 2 - t / 2), y, 0, 0.012).box(w - t * 2, 0.17, t, 0, y, s * (l / 2 - t / 2), 0.012);
      }
      b.use(S.iron, K.charD);
      for (const s of [1, -1]) for (const q of [1, -1]) b.box(0.075, 0.62, 0.075, s * (w / 2 - 0.03), y0 + 0.32, q * (l / 2 - 0.03), 0.012);
      return;
    }
    case 'farol':
      b.use(S.iron, K.charD).box(0.07, 0.07, 0.14, 0, -0.03, -0.14, 0.012).box(0.17, 0.17, 0.03, 0, -0.03, -l / 2 + 0.012, 0.01).box(0.05, 0.16, 0.05, 0, y0 + 0.05, -0.05, 0.01);
      lamp(b, 0, 0.02, 0.1, 0.145, { body: PAINT[c] || K.black, k: 0.6 });
      return;
    case 'buzina':
      b.use(S.iron, K.charD).box(0.14, 0.05, 0.2, 0, y0 - 0.02, -0.03, 0.012).box(0.045, 0.16, 0.05, 0, y0 + 0.08, -0.05, 0.01);
      b.use(S.chrome, BRASS).lathe([[0, -0.19], [0.05, -0.18], [0.055, -0.12], [0.028, -0.09], [0.034, 0.02], [0.07, 0.11], [0.14, 0.17], [0.13, 0.172], [0.06, 0.11], [0, 0.03]], 'z', 0, 0.03, 0, 20);
      b.use(S.rubber, 0x9a1f18).ball(0.075, 0, 0.03, -0.17, 12);
      return;
    case 'guincho': {
      b.use(S.iron, K.charD).box(w * 0.9, 0.05, l * 0.86, 0, y0 + 0.025, 0, 0.01);
      b.use(S.paint, 0xeda81a);
      for (const s of [1, -1]) b.box(0.09, h * 0.8, l * 0.72, s * w * 0.39, 0, 0, 0.03);
      b.use(S.steel, K.steel).cyl(0.075, w * 0.7, 'x', 0, 0.02, 0, 14, 0);
      b.use(S.iron, 0x6c7178);
      for (let i = 0; i < (b.lo ? 5 : 11); i++) b.lathe([[0.1, -0.022], [0.122, 0], [0.1, 0.022]], 'x', ((i + 0.5) / (b.lo ? 5 : 11) - 0.5) * w * 0.66, 0.02, 0, 14);
      b.use(S.chrome, 0xc33a24).tube([[0, 0.08, 0.13], [0, 0.0, 0.19], [0, -0.08, 0.2], [0.04, -0.13, 0.19], [0.07, -0.08, 0.19]], 0.018, 7, 5);
      return;
    }
    case 'rolamento':
      if (half !== 'top') {
        b.use(S.paint, 0xeda81a).cyl(0.195, 0.17, 'y', 0, y0 + 0.085, 0, 24, 0.02);
        bolts(b, [0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i * Math.PI) / 3) * 0.155, y0 + 0.176, Math.sin((i * Math.PI) / 3) * 0.155]), 'y', 0.016);
        b.use(S.iron, K.black).cyl(0.12, 0.2, 'y', 0, 0, 0, 18, 0);
      }
      if (half !== 'base') {
        b.use(S.chrome, K.chrome).cyl(0.185, 0.15, 'y', 0, h / 2 - 0.075, 0, 24, 0.018);
        b.use(S.paint, K.red).box(0.05, 0.02, 0.12, 0, h / 2 - 0.09, 0.15, 0.006);
      }
      return;
    case 'dobradica':
      if (half !== 'top') {
        b.use(S.paint, 0xeda81a).box(0.38, 0.08, 0.38, 0, y0 + 0.04, 0, 0.018);
        for (const s of [1, -1]) b.plate(rpoly([[-0.16, y0 + 0.06], [0.16, y0 + 0.06], [0.09, 0.2, 0.08], [-0.09, 0.2, 0.08]], 0.02), 0.07, s * 0.15, 0, 0, 0.012);
        b.use(S.chrome, K.chrome).cyl(0.045, 0.41, 'x', 0, 0.1, 0, 14, 0.008);
      }
      if (half !== 'base') {
        b.use(S.steel, K.steel).cyl(0.1, 0.2, 'x', 0, 0.1, 0, 18, 0.012).box(0.2, 0.1, 0.18, 0, h / 2 - 0.04, 0, 0.01);
      }
      return;
    case 'pistao':
      if (half !== 'top') {
        b.use(S.iron, K.charD).box(0.36, 0.06, 0.36, 0, y0 + 0.03, 0, 0.014);
        b.use(S.paint, 0xeda81a).cyl(0.13, h - 0.16, 'y', 0, y0 + 0.05 + (h - 0.16) / 2, 0, 20, 0.02);
        b.use(S.iron, K.charD).cyl(0.15, 0.07, 'y', 0, h / 2 - 0.13, 0, 20, 0.012);
        b.fine(() => b.use(S.steel, K.steel).tube([[0.13, y0 + 0.16, 0], [0.17, y0 + 0.24, 0], [0.17, h / 2 - 0.22, 0], [0.13, h / 2 - 0.16, 0]], 0.014, 6, 4));
      }
      if (half !== 'base') b.use(S.steel, K.steel).box(0.34, 0.08, 0.34, 0, h / 2 - 0.045, 0, 0.018);
      return;
    case 'engate':
      if (half !== 'top') {
        b.use(S.iron, K.charD).box(0.34, 0.07, 0.34, 0, y0 + 0.035, 0, 0.014);
        b.use(S.steel, K.steel).cyl(0.07, 0.16, 'y', 0, y0 + 0.13, 0, 14, 0.01, 0.045);
        b.use(S.chrome, K.chrome).ball(0.1, 0, 0.02, 0, 16);
      }
      if (half !== 'base') b.use(S.paint, K.red).lathe([[0.112, -0.05], [0.16, -0.05], [0.16, 0.05], [0.112, 0.05], [0.112, -0.05]], 'x', 0, 0.02, 0, 20).box(0.12, 0.12, 0.12, 0, h / 2 - 0.05, 0, 0.012);
      return;
    case 'botao':
      b.use(S.plastic, K.char).box(0.3, 0.14, 0.3, 0, y0 + 0.07, 0, 0.03);
      b.use(S.chrome, K.chrome).lathe([[0.1, 0], [0.135, 0], [0.135, 0.04], [0.1, 0.04]], 'y', 0, y0 + 0.14, 0, 18);
      b.light(CHANNEL[ch] ?? CHANNEL[0], 0.4).lathe([[0.1, 0], [0.105, 0.07], [0.07, 0.11], [0, 0.125]], 'y', 0, y0 + 0.14, 0, 18);
      return;
    case 'serra':
      b.use(S.paint, 0xf08a1e).box(w * 0.94, h * 0.44, l * 0.3, 0, 0, -l * 0.34, 0.03);
      b.box(w * 0.26, h * 0.2, l * 0.52, 0, h * 0.16, -l * 0.05, 0.02);
      b.use(S.iron, K.charD).cyl(0.07, 0.17, 'y', 0, 0.02, 0.08, 14, 0.012);
      b.decal('hazard', w * 0.8, h * 0.18, 0, h * 0.225, -l * 0.34, 0, -Math.PI / 2);
      return;
    case 'garra':
      b.use(S.paint, 0xf08a1e).cyl(0.15, 0.12, 'y', 0, y0 + 0.06, 0, 18, 0.02);
      b.use(S.iron, K.charD).cyl(0.1, 0.12, 'y', 0, y0 + 0.16, 0, 16, 0.014);
      return;
    case 'turbo':
      b.use(S.iron, K.charD).box(0.12, 0.08, l * 0.5, 0, y0 + 0.04, 0.05, 0.01);
      b.use(S.paint, paint).lathe([[0, l / 2 - 0.02], [0.07, l / 2 - 0.05], [0.16, l * 0.24], [0.17, 0], [0.14, -l * 0.24], [0.1, -l * 0.3]].reverse().map(([r, z]) => [r, z] as P2), 'z', 0, 0.02, 0, 22);
      b.use(S.steel, 0x5a5f66).lathe([[0, -l * 0.25], [0.08, -l * 0.3], [0.15, -l / 2 + 0.01], [0.165, -l / 2 + 0.01], [0.12, -l * 0.3], [0.12, -l * 0.27]], 'z', 0, 0.02, 0, 20);
      b.use(S.paint, 0xfff3da);
      for (const s of [1, -1]) b.box(0.012, 0.13, 0.2, s * 0.17, 0.06, -l * 0.14, 0.004, 0, 0, -s * 0.5);
      return;
    case 'bandeira': {
      b.use(S.iron, K.charD).cyl(0.06, 0.06, 'y', 0, y0 + 0.03, 0, 12, 0.01);
      b.use(S.steel, K.steel).cyl(0.018, h - 0.04, 'y', 0, 0, 0, 8, 0.004);
      b.use(S.plastic, BRASS).ball(0.035, 0, h / 2 - 0.02, 0, 10);
      b.use(S.plastic, paint).surf((u, v) => [Math.sin(u * 5) * 0.05 * u, h / 2 - 0.08 - v * 0.34 * (1 - u * 0.25) - u * 0.04, -0.02 - u * 0.52], 8, 3, { two: 0.01 });
      return;
    }
  }
}
/** tamanho em metros da peça */
export const partDims = (k: number): P3 => [PARTS[k].size[0] * U, PARTS[k].size[1] * U, PARTS[k].size[2] * U];
