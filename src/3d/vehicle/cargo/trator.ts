/* ============================================================
 *  CARGA: TRATOR DE ROÇA — cabine fechada, capô inclinado, paralamas, engate de três pontos e pneu agrícola alto atrás.
 *  Amarrado na prancha com corrente nas quatro pontas e calço em cada roda. y = 0 no piso.
 * ============================================================ */
import * as THREE from 'three';
import { S } from '../../model/mats';
import { part, type Mb, type P3 } from '../../model/mb';
import { chain, RING, wedge, wide } from './tie';

const TINTA = 0xc2431a;
const ARO = 0xe4dcc6;
const PRETO = 0x17191b;
/** pneu agrícola: carcaça de ombro alto e garras em V bem saltadas; aro fundo pintado */
function pneu(b: Mb, r: number, w: number): void {
  const h = w / 2;
  const a = r * 0.6;
  b.use(S.rubber, 0x1c1c1c).lathe([[a, -h * 0.8], [a + 0.05, -h * 0.96], [r * 0.8, -h], [r * 0.92, -h * 0.94], [r * 0.955, -h * 0.7], [r * 0.96, 0], [r * 0.955, h * 0.7], [r * 0.92, h * 0.94], [r * 0.8, h], [a + 0.05, h * 0.96], [a, h * 0.8]], 'x', 0, 0, 0, b.far ? 18 : 44);
  if (!b.far) {
    const n = Math.round(r * 24);
    for (let i = 0; i < n; i++)
      for (const s of [1, -1]) b.at(0, 0, 0, () => b.box(h * 1.12, r * 0.055, r * 0.085, s * h * 0.48, r * 0.968, 0, 0.012, 0, s * 0.62), ((i + (s > 0 ? 0.5 : 0)) / n) * Math.PI * 2);
  }
  b.use(S.paint, ARO).lathe([[a, -h * 0.8], [a, h * 0.8], [a * 0.92, h * 0.74], [a * 0.86, h * 0.2], [a * 0.4, h * 0.05], [0.02, h * 0.1]], 'x', 0, 0, 0, b.far ? 16 : 36);
  // disco por dentro: visto do outro lado do trator o aro não pode ficar furado
  b.lathe([[0.02, -h * 0.1], [a * 0.4, -h * 0.12], [a * 0.86, h * 0.02], [a * 0.92, -h * 0.7], [a, -h * 0.8]], 'x', 0, 0, 0, b.far ? 16 : 36);
  b.use(S.iron, 0x3a3d40).cyl(a * 0.3, 0.12, 'x', h * 0.16, 0, 0, 20, 0.015);
  if (!b.lo) for (let i = 0; i < 8; i++) b.use(S.chrome, 0xb9bfc5).cyl(0.022, 0.05, 'x', h * 0.2, Math.cos((i * Math.PI) / 4) * a * 0.56, Math.sin((i * Math.PI) / 4) * a * 0.56, 6, 0.004);
}
const RT = 0.95;
const RF = 0.66;
function corpo(b: Mb): void {
  // chassi: caixa de câmbio, motor e eixo da frente
  b.use(S.iron, 0x2b2e31).box(0.62, 0.6, 1.9, 0, 0.98, -0.75, 0.06).box(0.5, 0.42, 1.9, 0, 0.92, 1.0, 0.05).box(1.5, 0.2, 0.24, 0, RF, 1.5, 0.05).cyl(0.17, 1.5, 'x', 0, RT, -1.1, 18, 0.02);
  // capô em cunha, com grade preta na frente e respiro do lado
  const sec = (z: number, w: number, y0: number, y1: number): P3[] => {
    const q = Math.min(0.13, w * 0.4);
    return [[-w, y0, z], [w, y0, z], [w, y1 - q, z], [w - q * 0.35, y1 - q * 0.3, z], [w - q, y1, z], [-w + q, y1, z], [-w + q * 0.35, y1 - q * 0.3, z], [-w, y1 - q, z]];
  };
  b.use(S.paint, TINTA).loft([sec(0.22, 0.41, 1.1, 1.8), sec(0.9, 0.4, 1.08, 1.75), sec(1.6, 0.37, 1.06, 1.63), sec(2.05, 0.33, 1.06, 1.5), sec(2.16, 0.27, 1.12, 1.4)], 34);
  b.use(S.plastic, PRETO).box(0.5, 0.36, 0.03, 0, 1.2, 2.165, 0.01).box(0.62, 0.3, 0.3, 0, 0.93, 2.0, 0.04);
  b.both(() => {
    b.use(S.plastic, PRETO).box(0.02, 0.36, 0.95, 0.402, 1.34, 0.95, 0.006);
    b.fine(() => { for (let i = 0; i < 9; i++) b.use(S.plastic, 0x33373a).box(0.014, 0.018, 0.88, 0.416, 1.2 + i * 0.035, 0.95, 0.003); });
    b.use(S.paint, ARO).box(0.012, 0.055, 1.5, 0.405, 1.585, 0.98, 0.004, 0.09);
    b.light(0xfff2cf, 0.35).box(0.15, 0.09, 0.03, 0.18, 1.43, 2.13, 0.012);
    // paralama de trás largo, com lanterna; o da frente fino, preso no eixo
    b.use(S.paint, TINTA);
    b.surf((u, v) => { const a = -0.55 + 3 * u; return [0.62 + 0.66 * v, RT + Math.sin(a) * (RT + 0.1), -1.1 + Math.cos(a) * (RT + 0.1)]; }, b.far ? 8 : 22, 3, { two: 0.02 });
    b.plate(Array.from({ length: 13 }, (_, i) => { const a = -0.55 + (3 * i) / 12; return [-1.1 + Math.cos(a) * (RT + 0.09), RT + Math.sin(a) * (RT + 0.09)] as [number, number]; }), 0.03, 0.62, 0, 0, 0.006);
    b.use(S.plastic, PRETO).surf((u, v) => { const a = 0.35 + 2.1 * u; return [0.66 + 0.46 * v, RF + Math.sin(a) * (RF + 0.09), 1.5 + Math.cos(a) * (RF + 0.09)]; }, b.far ? 6 : 16, 2, { two: 0.018 });
    b.bar([0.62, RF + 0.1, 1.5], [0.72, RF * 2 + 0.06, 1.5], 0.025);
    b.light(0xd01d14, 0.3).box(0.12, 0.17, 0.05, 1.12, 1.7, -1.9, 0.012);
    // degraus da cabine
    b.use(S.iron, PRETO);
    for (let i = 0; i < 3; i++) b.box(0.34, 0.03, 0.24, 0.78, 0.5 + i * 0.28, 0.1, 0.008);
    b.bar([0.94, 0.48, 0.2], [0.94, 1.22, 0.16], 0.016).bar([0.94, 0.48, 0], [0.94, 1.22, 0], 0.016);
    // colunas, corrimão e espelho
    b.use(S.paintMatte, PRETO);
    for (const [y, z, z2] of [[1.2, 0.2, 0.04], [1.2, -1.2, -1.24]]) b.tube([[0.68, y, z], [0.74, 1.9, (z + z2) / 2], [0.66, 2.66, z2]], 0.036, 8, 4);
    b.tube([[0.7, 1.95, 0.12], [0.98, 2.1, 0.3], [1.02, 2.3, 0.3]], 0.013, 6, 4).box(0.04, 0.34, 0.2, 1.03, 2.2, 0.3, 0.02);
    b.use(S.iron, 0x2b2e31).bar([0.3, 0.72, -1.5], [0.42, 0.5, -2.3], 0.04).bar([0.36, 1.12, -1.6], [0.41, 0.54, -2.15], 0.022);
    b.light(0xfff2cf, 0.3).box(0.16, 0.1, 0.05, 0.44, 2.72, 0.16, 0.015);
  });
  // cabine: piso, banco, volante e painel
  b.use(S.plastic, 0x25282b).box(1.36, 0.1, 1.5, 0, 1.22, -0.5, 0.02).box(0.5, 0.62, 0.22, 0, 1.55, 0.1, 0.05);
  b.use(S.leather, 0x2f3438).box(0.5, 0.14, 0.5, 0, 1.6, -0.68, 0.05).box(0.5, 0.62, 0.13, 0, 1.95, -0.94, 0.05, -0.1).cyl(0.11, 0.32, 'y', 0, 1.4, -0.68, 12, 0.02);
  b.at(0, 1.98, -0.12, () => b.use(S.rubber, PRETO).tube(Array.from({ length: 17 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 0.19, Math.sin((i / 8) * Math.PI) * 0.19, 0] as P3), 0.014, 6, 2).cyl(0.03, 0.4, 'z', 0, 0, 0.18, 8, 0.005), 0.95);
  // teto com aba e giroflex; escape em pé
  b.use(S.paint, TINTA).loft([[-1.42, 0.5, 2.68], [-1.34, 0.72, 2.7], [-0.6, 0.78, 2.72], [0.18, 0.74, 2.7], [0.28, 0.56, 2.68]].map(([z, w, y]) => [[-w, y, z], [w, y, z], [w - 0.05, y + 0.1, z], [w * 0.55, y + 0.17, z], [-w * 0.55, y + 0.17, z], [-w + 0.05, y + 0.1, z]] as P3[]), 40);
  b.light(0xff9a1c, 0.4).cyl(0.06, 0.12, 'y', -0.45, 2.95, -1.0, 14, 0.02);
  b.use(S.iron, 0x3b3733).cyl(0.075, 0.62, 'y', 0.48, 2.0, 0.42, 14, 0.02).tube([[0.48, 1.6, 0.42], [0.48, 2.5, 0.42], [0.48, 2.7, 0.36]], 0.04, 10, 4);
  // vidros em volta
  b.glass(0x8fb6bd, 0.28).surf((u, v) => [-0.68 + 1.36 * u, 1.34 + 1.32 * v, 0.19 - 0.14 * v + 0.05 * Math.sin(u * Math.PI)], 6, 3);
  b.surf((u, v) => [0.66 - 1.32 * u, 1.62 + 1.04 * v, -1.2 - 0.04 * v], 4, 3);
  for (const s of [1, -1]) b.surf((u, v) => [s * (0.69 + 0.035 * Math.sin(v * Math.PI) - 0.02 * v), 1.3 + 1.36 * v, s > 0 ? 0.17 - 1.37 * u - 0.08 * v : -1.2 + 1.37 * u - 0.04 * v], 4, 4);
  // rodas
  b.both(() => {
    b.at(0.98, RT, -1.1, () => pneu(b, RT, 0.56));
    b.at(0.92, RF, 1.5, () => pneu(b, RF, 0.42));
  });
}
export function tractorLoad(): THREE.Group {
  const g = new THREE.Group();
  g.userData.pesado = true;
  g.add(part((b) => void b.at(0, 0, 0.1, () => corpo(b)), 30, 0.1));
  const c = part((b) => {
    b.both(() => {
      for (const [z, d, x] of [[-0.62, -1, 0.98], [-1.38, 1, 0.98], [1.9, -1, 0.92], [1.3, 1, 0.92]] as const) wedge(b, x, z + 0.1, d, 0.44, 0.24);
      chain(b, [0.34, 0.86, 1.95], [RING[0], RING[1], 3.0]);
      chain(b, [0.34, 0.86, -1.5], [RING[0], RING[1], -2.8]);
    });
    wide(b, 1.3, 0.32, -2.7, 2.9);
  }, 30, 0.1);
  c.userData.calco = true;
  g.add(c);
  return g;
}
