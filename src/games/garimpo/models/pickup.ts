/* ============================================================
 *  GARIMPO — PICAPE 4×4 (desenho próprio): lateral inteira curva com caixa de roda recortada,
 *  capô com ressalto, frente em arco com faróis redondos, cabine de vidro inclinado com interior,
 *  caçamba de verdade (com terra dentro), quebra-mato com guincho, santo-antônio e snorkel.
 *  Rodas da física: x ±.86, z 1.52 / −1.45, raio .44 (machines.ts).
 * ============================================================ */
import * as THREE from 'three';
import { archTrim, bumper, keys, side, well, type SideOpts } from '../../../3d/model/auto';
import { hull } from '../../../3d/model/hull';
import { clamp, mix, Mb, part, rpoly, rrect, type P2, type P3 } from '../../../3d/model/mb';
import { S } from '../../../3d/model/mats';
import { Cockpit } from './cockpit';
import { heapMesh, K, lamp, pile, seat, tailLamp } from '../../../3d/model/parts';

const TEAL = 0x14807a;
const CREAM = 0xf3ecd9;
const ARF: [number, number, number] = [1.52, -0.45, 0.55];
const ARR: [number, number, number] = [-1.45, -0.45, 0.55];
const ZF = 2.34;
const ZR = -2.5;
const SILL = -0.34;
export const PICK = { look: { w: 0.3, x: 0.89, rim: 0xc9cdd1, style: 'alloy' as const } };

/** linha de cima da lateral: capô desce para a frente, caçamba reta */
const hi = (z: number) => (z > 0.78 ? keys([[0.78, 0.45], [1.5, 0.43], [2.1, 0.385], [ZF, 0.34]], z)[1] : 0.45);
/** meia largura em planta */
const X = (z: number) => keys([[ZR, 0.885], [-2.1, 0.925], [-1, 0.935], [0.6, 0.935], [1.5, 0.925], [2.05, 0.895], [ZF, 0.83]], z)[1];
const RS = 0.075;
/** perfil da porta: barriga embaixo, vinco de cintura, ombro redondo */
const xAt = (z: number, y: number): number => {
  const h = hi(z);
  let x = X(z);
  x -= 0.055 * clamp((-0.02 - y) / 0.34, 0, 1) ** 2;
  // vinco: acima dele a lata entra um pouco
  const c = h - 0.165;
  if (y > c) x -= 0.018 + (y - c) * 0.06;
  else x -= 0.018 * clamp((y - (c - 0.03)) / 0.03, 0, 1);
  const t = clamp((y - (h - RS)) / RS, 0, 1);
  return x - RS * (1 - Math.sqrt(1 - t * t * 0.998));
};
const BODY: SideOpts = { z0: -0.69, z1: ZF, lo: () => SILL, hi, x: xAt, arches: [ARF], nz: 24, ny: 14 };
const BED: SideOpts = { z0: ZR, z1: -0.715, lo: () => SILL, hi, x: xAt, arches: [ARR], nz: 14, ny: 14 };
/** arco da frente em planta */
const nose = (x: number) => ZF + 0.13 * (1 - Math.pow(Math.min(1, Math.abs(x) / 0.755), 3.2));

function shell(b: Mb): void {
  b.mud = { y0: -0.45, y1: 0.18, k: 0.62 };
  b.use(S.paint, TEAL);
  b.both(() => {
    side(b, BODY);
    side(b, BED);
  });
  // vão entre cabine e caçamba
  b.use(S.rubber, 0x121314).box(1.72, 0.7, 0.05, 0, 0.06, -0.703, 0);
  b.use(S.paint, TEAL);
  // capô: do para-brisa até o arco da frente
  const nu = b.lo ? 6 : 18;
  const nv = b.lo ? 8 : 24;
  b.surf(
    (u, v) => {
      const s = v * 2 - 1;
      const z0 = 0.74;
      const zz = mix(z0, ZF, u);
      const w = xAt(zz, hi(zz)) - 0.001;
      const x = s * w;
      const z = mix(z0, nose((x / w) * 0.755), u);
      const a = Math.abs(s);
      const bul = 0.028 * (1 - clamp((a - 0.44) / 0.1, 0, 1)) * clamp((1 - u) * 6, 0, 1);
      return [x, hi(zz) + 0.055 * (1 - s * s) * (1 - u * 0.55) + bul - 0.03 * Math.pow(u, 14), z];
    },
    nu,
    nv,
    { crease: 32 },
  );
  // frente: chapa em arco com a testa do capô
  const fr = (y0: number, y1: number, dz: number, w: number, n: number) =>
    b.surf(
      (u, v) => {
        const y = mix(y1, y0, u);
        // w = 0: vai até encostar na lateral
        const hw = w || xAt(ZF, Math.min(y, hi(ZF))) + 0.001;
        const x = (v * 2 - 1) * hw;
        return [x, y, nose(w ? x : (x / hw) * 0.755) + dz + 0.012 * Math.sin(u * Math.PI)];
      },
      n,
      nv,
      { crease: 40 },
    );
  fr(-0.16, 0.338, 0, 0, b.lo ? 3 : 10);
  // faixa preta da grade com faróis, frisos e nome
  b.use(S.plastic, 0x141618);
  fr(-0.035, 0.225, 0.014, 0.715, b.lo ? 1 : 3);
  b.use(S.chrome, K.chrome);
  for (const y of [-0.045, 0.235]) b.tube(Array.from({ length: 9 }, (_, i) => [-0.72 + i * 0.18, y, nose(-0.72 + i * 0.18) + 0.018] as P3), 0.011, 6, 2);
  b.fine(() => {
    b.use(S.plastic, 0x2b2e31);
    for (let i = 0; i < 4; i++) b.tube(Array.from({ length: 5 }, (_, q) => [-0.44 + q * 0.22, 0.005 + i * 0.06, nose(-0.44 + q * 0.22) + 0.018] as P3), 0.008, 5, 2);
  });
  b.decal('logoWideW', 0.78, 0.13, 0, 0.095, ZF + 0.162);
  b.both(() => {
    b.use(S.chrome, K.chrome).lathe([[0.118, -0.03], [0.128, 0.02], [0.118, 0.032], [0.104, 0.024]], 'z', 0.585, 0.095, nose(0.585) + 0.022, 28);
    lamp(b, 0.585, 0.095, nose(0.585) + 0.028, 0.1);
    b.light(K.amber, 0.3).box(0.05, 0.13, 0.03, 0.79, 0.1, ZF + 0.034, 0.012, 0, 0.62);
  });
  // caixas de roda: fundo, borda e alargador
  b.both(() => {
    for (const a of [ARF, ARR]) {
      well(b, X(a[0]) - 0.01, 0.46, a, SILL - 0.02);
      b.mud = null;
      archTrim(b, X(a[0]) - 0.012, [a[0], a[1], a[2] - 0.004], SILL - 0.05, 0.085, 0.085, [0.6, 0, 0, 0.12], 0x24262a);
      b.mud = { y0: -0.45, y1: 0.18, k: 0.62 };
    }
  });
  // borda da caçamba, tampa traseira com nome
  b.use(S.plastic, 0x1c1e20);
  b.both(() => b.box(0.115, 0.03, 1.78, 0.822, 0.455, -1.6, 0.012));
  b.use(S.paint, TEAL).box(1.5, 0.52, 0.055, 0, 0.17, ZR + 0.012, 0.022);
  b.both(() => b.box(0.14, 0.76, 0.05, 0.795, 0.05, ZR + 0.03, 0.02));
  b.use(S.plastic, 0x1c1e20).box(1.5, 0.028, 0.075, 0, 0.445, ZR + 0.012, 0.01).box(0.2, 0.06, 0.02, 0, 0.35, ZR - 0.018, 0.008);
  b.decal('logoWideW', 1.12, 0.187, 0, 0.17, ZR - 0.0175, Math.PI);
  b.both(() => {
    tailLamp(b, 0.805, 0.23, ZR + 0.004, 0.085, 0.24, K.red);
    tailLamp(b, 0.805, 0.03, ZR + 0.004, 0.085, 0.07, K.amber, 0.25);
  });
}

/** caçamba por dentro */
function tub(b: Mb): void {
  b.use([0.5, 0, 0.34, 0.35], 0x1a6f6a);
  b.both(() => b.box(0.03, 0.44, 1.76, 0.78, 0.225, -1.6, 0.006));
  b.box(1.56, 0.5, 0.04, 0, 0.21, -0.75, 0.008).box(1.5, 0.44, 0.02, 0, 0.225, ZR + 0.05, 0.004);
  b.use([0.45, 0.5, 0.25, 0.45], 0x6f7376).box(1.56, 0.03, 1.76, 0, 0.0, -1.6, 0.004);
  b.fine(() => {
    for (let i = 0; i < 9; i++) b.box(0.07, 0.014, 1.72, -0.64 + i * 0.16, 0.02, -1.6, 0.005);
    // ganchos
    b.use(S.iron, K.black);
    for (const z of [-1.0, -2.2]) b.both(() => b.tube([[0.77, 0.32, z - 0.03], [0.73, 0.31, z - 0.03], [0.73, 0.31, z + 0.03], [0.77, 0.32, z + 0.03]], 0.008, 6, 2));
  });
  // caixa de roda dentro da caçamba
  b.use([0.5, 0, 0.34, 0.35], 0x1a6f6a);
  b.both(() => b.box(0.2, 0.15, 0.86, 0.69, 0.085, ARR[0], 0.05));
}

const roof = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 0.82);
  if (v.z > -0.1) v.z -= 0.13 * k ** 2.6 * clamp((v.z + 0.1) / 0.3, 0, 1);
  if (v.z < -0.5) v.z += 0.04 * k ** 3;
  if (v.y > 0.9) v.y -= 0.05 * k * k * clamp((v.y - 0.9) / 0.15, 0, 1);
  if (v.y > 0.44) v.x *= 1 - 0.19 * (v.y - 0.44);
};
function cabin(b: Mb): void {
  b.warp = roof;
  const win: P2[] = rpoly([[-0.56, 0.485, 0.05], [0.69, 0.485, 0.04], [0.14, 1.03, 0.08], [-0.48, 1.05, 0.09]], 0.07, 5);
  hull(b, {
    sil: rpoly([[-0.72, 0.38, 0.02], [0.84, 0.38, 0.02], [0.82, 0.455, 0.04], [0.16, 1.1, 0.14], [-0.46, 1.145, 0.16], [-0.68, 0.98, 0.14]], 0.1, b.lo ? 3 : 7),
    hw: 0.845,
    r: 0.075,
    t: 0.045,
    color: CREAM,
    inner: 0x857a6c,
    cz: 0.05,
    left: [win],
    right: [win],
    open: [
      { by: 'y', a: 0.5, b: 1.03, side: 'f', hx: 0.785 },
      { by: 'y', a: 0.5, b: 0.96, side: 'b', hx: 0.6 },
      { by: 'z', a: -0.66, b: 0.76, side: 'd', hx: 0.76, bare: true },
    ],
  });
  b.fine(() => {
    // coluna entre os vidros e calha
    b.use(S.plastic, 0x17191b).box(0.012, 0.6, 0.075, 0.838, 0.76, -0.24, 0.004).box(0.012, 0.6, 0.075, -0.838, 0.76, -0.24, 0.004);
    b.use(S.rubber, K.black);
    for (const s of [1, -1]) b.tube([[s * 0.842, 0.5, 0.74], [s * 0.842, 0.85, 0.39], [s * 0.842, 1.055, 0.13], [s * 0.842, 1.1, -0.1], [s * 0.842, 1.095, -0.46]], 0.009, 5, 3);
  });
  b.warp = null;
  // ombro entre a lateral e o vidro
  b.use(S.paint, TEAL);
  b.both(() => b.box(0.075, 0.02, 1.56, 0.845, 0.443, 0.03, 0.004));
  b.both(() => {
    b.fine(() => {
      // porta: emenda, maçaneta
      const z0 = -0.6;
      b.use(S.rubber, 0x101112);
      const line = (p: P2[]) => b.tube(p.map(([z, y]) => [xAt(z, y) + 0.0005, y, z] as P3), 0.0055, 5, 3, false);
      line([[z0, 0.44], [z0, 0.25], [z0, 0.0], [z0, -0.2], [z0 + 0.04, -0.29], [z0 + 0.14, -0.31]]);
      line([[z0 + 0.14, -0.31], [0.4, -0.31], [0.66, -0.3], [0.72, -0.24]]);
      line([[0.72, -0.24], [0.75, 0.0], [0.755, 0.2], [0.75, 0.44]]);
      b.use(S.chrome, K.chrome).box(0.026, 0.03, 0.15, xAt(-0.42, 0.33) + 0.018, 0.33, -0.42, 0.011);
      b.use(S.plastic, 0x17191b).box(0.01, 0.05, 0.18, xAt(-0.42, 0.33) + 0.003, 0.33, -0.42, 0.005);
    });
    // espelho
    b.use(S.plastic, 0x1b1d1f).tube([[0.86, 0.5, 0.56], [0.95, 0.54, 0.6]], 0.022, 7, 2);
    b.box(0.17, 0.15, 0.1, 1.02, 0.6, 0.61, 0.045);
    b.use([0.05, 1, 0, 0], 0xbfd4e2).box(0.135, 0.115, 0.006, 1.02, 0.6, 0.558, 0);
    // estribo de tubo
    b.use([0.35, 0.6, 0.05, 0.25], 0x2a2d30).tube([[0.7, -0.4, 0.78], [0.95, -0.42, 0.7], [1.0, -0.42, 0.55], [1.0, -0.42, -0.45], [0.95, -0.42, -0.62], [0.7, -0.4, -0.7]], 0.036, 10, 4);
    b.fine(() => b.use(S.rubber, 0x101112).box(0.07, 0.012, 0.36, 1.0, -0.386, 0.32, 0.004).box(0.07, 0.012, 0.36, 1.0, -0.386, -0.24, 0.004));
  });
  b.decals2('logo', 0.56, 0.28, xAt(0.1, 0.02) + 0.004, 0.06, 0.08);
  // interior
  b.use(S.rubber, 0x26282b).box(1.6, 0.04, 1.5, 0, -0.27, 0.03, 0);
  b.use(S.plastic, 0x3a3632);
  for (const s of [1, -1]) b.box(0.05, 0.72, 1.46, s * 0.83, 0.07, 0.03, 0.01);
  b.box(1.62, 0.7, 0.05, 0, 0.08, 0.76, 0.01).box(1.62, 0.7, 0.05, 0, 0.08, -0.67, 0.01);
  b.box(1.6, 0.2, 0.34, 0, 0.36, 0.6, 0.07);
  b.use(S.plastic, 0x17181a).loft([[0.16, 0.46], [0.21, 0.525], [0.55, 0.525], [0.6, 0.46]].map(([x, y]) => [[x, 0.38, 0.43], [x, y, 0.455], [x, y - 0.015, 0.6], [x, 0.38, 0.6]] as P3[]), 30);
  b.use(S.plastic, 0x101214).box(0.25, 0.17, 0.03, -0.03, 0.5, 0.425, 0.014, 0.08, -0.28);
  b.use(S.plastic, 0x17181a).bar([0.38, 0.1, 0.52], [0.38, 0.42, 0.27], 0.028, 8);
  seat(b, 0.38, -0.24, -0.26, { color: 0x7a4a2c, w: 0.5, base: 0.26 });
  seat(b, -0.38, -0.24, -0.26, { color: 0x7a4a2c, w: 0.5, base: 0.26 });
  b.fine(() => {
    b.use(S.plastic, 0x0f1012);
    for (const x of [-0.3, -0.68, 0.7]) b.lathe([[0.024, 0], [0.042, 0.0], [0.045, 0.01], [0.037, 0.013], [0.034, 0.003], [0, 0.003]], 'z', x, 0.41, 0.425, 16);
    b.use(S.plastic, 0x17191b).box(0.215, 0.072, 0.022, 0.056, 0.915, 0.299, 0.012, 0, -0.38);
    // limpadores
    b.use(S.rubber, K.black);
    for (const x of [0.42, -0.2]) b.bar([x, 0.475, 0.815 - 0.13 * (x / 0.82) ** 2], [x - 0.36, 0.6, 0.72 - 0.13 * ((x - 0.36) / 0.82) ** 2], 0.007, 5);
  });
}

function gear(b: Mb): void {
  b.mud = { y0: -0.7, y1: 0.0, k: 0.75 };
  // chassi, eixos, amortecedores
  b.use(S.paintMatte, K.charD);
  b.both(() => b.box(0.09, 0.13, 4.6, 0.38, -0.36, -0.05, 0.012));
  for (const z of [-2.2, -0.8, 0.5, 2.0]) b.box(0.8, 0.08, 0.1, 0, -0.36, z, 0.01);
  b.use(S.iron, 0x4a4d50).box(0.5, 0.36, 0.7, 0, -0.22, 1.35, 0.04).box(0.32, 0.26, 0.7, 0, -0.32, 0.7, 0.04);
  for (const z of [1.52, -1.45]) {
    b.use(S.iron, 0x3c3f42).cyl(0.045, 1.5, 'x', 0, -0.53, z, 12, 0.006).ball(0.14, 0.12, -0.53, z, 14, 1.1, 1, 1);
    b.both(() => {
      b.use(S.paint, 0xf0b21c).bar([0.6, -0.5, z - 0.1], [0.52, -0.08, z - 0.04], 0.032, 10);
      b.use(S.chrome, K.chrome).bar([0.52, -0.08, z - 0.04], [0.5, 0.02, z - 0.03], 0.014, 8);
      b.fine(() => {
        b.use(S.iron, 0x33363a);
        const co: P3[] = [];
        for (let i = 0; i <= 40; i++) co.push([0.5 + Math.cos((i / 40) * 31) * 0.055, -0.46 + (i / 40) * 0.4, z + 0.09 + Math.sin((i / 40) * 31) * 0.055]);
        b.tube(co, 0.009, 5, 1);
      });
    });
  }
  b.use(S.iron, 0x55585c).bar([0.12, -0.48, -1.35], [0.02, -0.38, 0.4], 0.03, 10);
  // escapamento
  b.use(S.steel, 0x8d9195).cyl(0.09, 0.6, 'z', -0.3, -0.42, -0.4, 14, 0.03).tube([[-0.3, -0.42, -0.7], [-0.5, -0.36, -1.2], [-0.5, -0.4, -2.2], [-0.62, -0.42, -2.62]], 0.028, 9, 5);
  // para-choque dianteiro com guincho e quebra-mato
  b.use([0.5, 0.2, 0.14, 0.1], 0x232528);
  bumper(b, 2.56, 0.98, [[-0.34, -0.05], [-0.31, 0.0], [-0.18, 0.02], [-0.11, 0.005], [-0.1, -0.05]], { bow: 0.07, wrap: 0.3 });
  b.use(S.iron, K.steel).cyl(0.06, 0.34, 'x', 0, -0.045, 2.52, 16, 0.008);
  b.use(S.paintMatte, 0x232528);
  for (const s of [1, -1]) b.cyl(0.085, 0.09, 'x', s * 0.2, -0.045, 2.52, 16, 0.012);
  b.use([0.35, 0.6, 0.05, 0.05], 0x2a2d30);
  b.tube([[0.46, -0.1, 2.6], [0.45, 0.12, 2.63], [0.4, 0.3, 2.61], [0.3, 0.35, 2.6], [-0.3, 0.35, 2.6], [-0.4, 0.3, 2.61], [-0.45, 0.12, 2.63], [-0.46, -0.1, 2.6]], 0.027, 10, 4);
  b.both(() => {
    b.use(S.iron, K.red).tube([[0.52, -0.23, 2.54], [0.52, -0.23, 2.63], [0.52, -0.3, 2.64], [0.52, -0.31, 2.57]], 0.015, 7, 3);
    lamp(b, 0.2, 0.42, 2.6, 0.07);
    lamp(b, 0.76, -0.22, 2.52, 0.045, { ry: 0.35 });
  });
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (let i = 0; i < 7; i++) b.lathe([[0.061, -0.012], [0.066, 0], [0.061, 0.012]], 'x', -0.13 + i * 0.043, -0.045, 2.52, 12);
    b.use(S.iron, K.red).tube([[0, -0.03, 2.585], [0, -0.16, 2.6], [0.02, -0.2, 2.62], [-0.02, -0.21, 2.62]], 0.011, 6, 3);
  });
  b.decal('plate', 0.36, 0.13, 0, -0.235, 2.583);
  // traseira: para-choque com degrau, placa, engate, lameiras
  b.use([0.5, 0.2, 0.14, 0.1], 0x232528);
  bumper(b, -2.6, 0.92, [[-0.34, -0.04], [-0.31, 0.01], [-0.22, 0.015], [-0.2, 0.0], [-0.19, -0.05]], { bow: 0.03, wrap: 0.16, back: true });
  b.decal('plate', 0.4, 0.145, 0, -0.265, -2.618, Math.PI);
  b.use(S.chrome, K.chrome).ball(0.032, 0, -0.3, -2.7, 12).use(S.iron, K.black).box(0.07, 0.03, 0.2, 0, -0.355, -2.64, 0.006);
  b.both(() => b.use(S.rubber, 0x191a1c).box(0.3, 0.3, 0.014, 0.88, -0.5, -2.06, 0.004, 0.06).box(0.26, 0.22, 0.014, 0.88, -0.48, 0.92, 0.004, 0.06));
}

function extras(b: Mb): void {
  // santo-antônio com faróis
  b.use([0.35, 0.6, 0.05, 0], 0x26292c);
  b.tube([[0.74, 0.44, -0.9], [0.72, 0.8, -0.9], [0.66, 1.13, -0.9], [0.52, 1.21, -0.9], [-0.52, 1.21, -0.9], [-0.66, 1.13, -0.9], [-0.72, 0.8, -0.9], [-0.74, 0.44, -0.9]], 0.034, 10, 5);
  b.both(() => b.tube([[0.67, 1.1, -0.9], [0.72, 0.8, -1.25], [0.76, 0.46, -1.62]], 0.03, 10, 5));
  b.bar([-0.7, 0.72, -0.9], [0.7, 0.72, -0.9], 0.022, 9);
  for (const x of [-0.42, -0.14, 0.14, 0.42]) lamp(b, x, 1.3, -0.87, 0.075);
  b.fine(() => {
    b.use(S.iron, K.black);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) b.box(0.03, 0.05, 0.03, x, 1.235, -0.9, 0.004);
  });
  // snorkel do lado direito
  b.use(S.plastic, 0x1a1c1e).tube([[-0.9, 0.3, 1.0], [-0.925, 0.4, 0.86], [-0.88, 0.58, 0.68], [-0.8, 0.9, 0.36], [-0.785, 1.18, 0.24]], 0.04, 10, 5);
  b.box(0.13, 0.15, 0.13, -0.785, 1.24, 0.25, 0.035);
  b.fine(() => {
    b.use(S.rubber, 0x0b0b0c);
    for (let i = 0; i < 4; i++) b.box(0.1, 0.014, 0.01, -0.785, 1.2 + i * 0.027, 0.316, 0);
    // antena com bandeirinha
    b.use(S.steel, K.steel).bar([0.8, 0.45, -0.78], [0.82, 1.9, -0.98], 0.005, 5);
    b.use(S.paintMatte, 0xff6a1a).surf((u, v) => [0.82 + Math.sin(u * 5) * 0.02, 1.88 - v * 0.16 * (1 - u * 0.5) - u * 0.03, -0.98 - u * 0.24], 6, 2, { two: 0.004, crease: 60 });
  });
}

const HL = 0.82;
const HW = 0.755;
export function buildPickup(): { body: THREE.Group; heap: THREE.Object3D; cockpit: Cockpit } {
  const body = new THREE.Group();
  body.add(
    part((b) => {
      shell(b);
      b.mud = null;
      tub(b);
      cabin(b);
      gear(b);
      b.mud = null;
      extras(b);
    }, 26, 0.12),
  );
  const heap = heapMesh((b) => {
    const lp = rrect(0, 0, HW * 2, HL * 2, 0.06, b.lo ? 2 : 4).map(([x, z]) => [x, 0, z] as P3);
    pile(b, lp, 0.36, { seed: 5, skirt: 0.12, taper: 1, clods: 80, size: 0.055 });
  });
  body.add(heap);
  const cockpit = new Cockpit(body, {
    eye: [0.38, 0.83, -0.17],
    pitch: 0.19,
    yaw: -0.06,
    mirror: { at: [0.06, 0.915, 0.285], w: 0.2, h: 0.058, ry: Math.PI - 0.38, from: [0, 1.36, -1.0], out: 0, fov: 24 },
    wheel: { at: [0.38, 0.46, 0.22], r: 0.185, rx: 0.5, turn: 5 },
    lever: { at: [0.0, -0.02, 0.17], h: 0.27, color: 0x101112 },
    dash: { at: [0.38, 0.452, 0.4425], w: 0.32, h: 0.115, rx: -0.22 },
    screen: { at: [-0.0262, 0.5, 0.4085], w: 0.215, h: 0.14, rx: -0.08, ry: Math.PI - 0.28 },
  });
  return { body, heap, cockpit };
}
export function posePickupHeap(heap: THREE.Object3D, f: number): void {
  heap.visible = f > 0.01;
  const k = clamp(f, 0, 1);
  const s = 0.62 + 0.38 * Math.sqrt(k);
  heap.scale.set(0.8 + 0.2 * Math.sqrt(k), 0.4 + 0.6 * k, s);
  heap.position.set(0, 0.02 + 0.32 * k, -0.77 - HL * s);
}
