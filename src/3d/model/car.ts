/* ============================================================
 *  MODELAGEM — carro de passeio da rua (desenho próprio), comum aos jogos com cidade:
 *  lateral curva com caixa de roda, capô e frente em arco, cabine oca com vidro e bancos dentro,
 *  faróis, grade, frisos, vãos das portas, retrovisor, placas e rodas de liga.
 *  Frente = +z, chão em y = 0. Três chamadas de desenho por carro, mais as rodas.
 * ============================================================ */
import * as THREE from 'three';
import { newPlate } from './decals';
import { archTrim, bumper, keys, side, well, type SideOpts } from './auto';
import { hull } from './hull';
import { lod, setLod } from './level';
import { S, solidMat } from './mats';
import { clamp, geom, levels, mix, part, rpoly, type Mb, type P2, type P3 } from './mb';
import { K, lamp, seat, steering, tailLamp } from './parts';

const ZF = 1.9;
const ZR = -1.9;
const AF: P3 = [1.2, 0.3, 0.365];
const AR: P3 = [-1.2, 0.3, 0.365];
const SILL = 0.2;
const hi = (z: number) => keys([[ZR, 0.86], [-1.5, 0.915], [-0.8, 0.93], [0.6, 0.895], [1.1, 0.855], [1.6, 0.785], [ZF, 0.71]], z)[1];
const X = (z: number) => keys([[ZR, 0.735], [-1.6, 0.82], [-0.9, 0.85], [0.8, 0.85], [1.4, 0.825], [ZF, 0.715]], z)[1];
const RS = 0.085;
const xAt = (z: number, y: number): number => {
  const h = hi(z);
  let x = X(z) - 0.06 * clamp((0.46 - y) / 0.26, 0, 1) ** 2;
  // vinco da cintura
  const c = h - 0.14;
  if (y > c) x -= 0.014 + (y - c) * 0.08;
  else x -= 0.014 * clamp((y - (c - 0.03)) / 0.03, 0, 1);
  const t = clamp((y - (h - RS)) / RS, 0, 1);
  return x - RS * (1 - Math.sqrt(1 - t * t * 0.998));
};
const LAT: SideOpts = { z0: ZR, z1: ZF, lo: () => SILL, hi, x: xAt, arches: [AF, AR], nz: 30, ny: 12 };
const arco = (x: number, k: number, w = 0.715) => k * (1 - Math.pow(Math.min(1, Math.abs(x) / w), 2.6));

function lata(b: Mb, cor: number): void {
  b.mud = { y0: 0.1, y1: 0.42, k: 0.22 };
  b.use(S.paint, cor);
  b.both(() => side(b, b.far ? LAT : { ...LAT, nzLo: 16, nyLo: 7 }));
  const nv = b.lo ? 8 : 22;
  // capô
  b.surf(
    (u, v) => {
      const s = v * 2 - 1;
      const zz = mix(0.62, ZF, u);
      const x = s * (xAt(zz, hi(zz)) - 0.001);
      const vinco = 0.014 * clamp((0.62 - Math.abs(s)) / 0.12, 0, 1);
      return [x, hi(zz) + (0.05 * (1 - s * s) + vinco) * (1 - u * 0.7), mix(0.62, ZF + arco(s * 0.715, 0.15), u)];
    },
    b.lo ? 5 : 14,
    nv,
    { crease: 34 },
  );
  // chapas da frente e de trás, em arco
  const chapa = (s: 1 | -1, y0: number, y1: number, d: number, w: number, n: number) =>
    b.surf(
      (u, v) => {
        const y = mix(y1, y0, u);
        const zz = s > 0 ? ZF : ZR;
        const hw = w || xAt(zz, Math.min(y, hi(zz))) + 0.001;
        const x = (v * 2 - 1) * hw * s;
        const q = w ? x : (x / hw) * 0.715;
        const inc = s > 0 ? -0.05 * clamp((y - 0.5) / 0.3, 0, 1) : 0;
        return [x, y, zz + s * (arco(q, s > 0 ? 0.15 : 0.09) + d + inc * 0)];
      },
      n,
      nv,
      { crease: 40 },
    );
  chapa(1, SILL, hi(ZF), 0, 0, b.lo ? 3 : 8);
  chapa(-1, SILL, hi(ZR), 0, 0, b.lo ? 3 : 8);
  // tampa de trás em cima do vinco (até o vidro)
  b.surf((u, v) => {
    const s = v * 2 - 1;
    const z = mix(ZR - arco(s * 0.715, 0.09), -1.5, u);
    const zz = mix(ZR, -1.5, u);
    return [s * (xAt(zz, hi(zz)) - 0.001), hi(zz) + 0.012 * (1 - s * s), z];
  }, b.lo ? 2 : 5, nv, { crease: 40 });
  // para-choques da cor do carro com faixa preta embaixo
  bumper(b, ZF + 0.14, 0.742, [[0.27, -0.03], [0.3, 0.04], [0.42, 0.055], [0.48, 0.035], [0.495, -0.03]], { bow: 0.12, wrap: 0.05 });
  bumper(b, ZR - 0.07, 0.755, [[0.27, -0.03], [0.3, 0.05], [0.42, 0.06], [0.48, 0.04], [0.495, -0.03]], { bow: 0.075, wrap: 0.035, back: true });
  b.use(S.plastic, 0x1b1d1f);
  bumper(b, ZF + 0.13, 0.73, [[0.16, -0.04], [0.19, 0.04], [0.27, 0.05], [0.29, -0.03]], { bow: 0.12, wrap: 0.05 });
  bumper(b, ZR - 0.06, 0.745, [[0.16, -0.04], [0.19, 0.04], [0.27, 0.05], [0.29, -0.03]], { bow: 0.075, wrap: 0.035, back: true });
  // grade com frisos cromados
  b.use(S.plastic, 0x121315);
  chapa(1, 0.52, 0.62, 0.008, 0.4, b.lo ? 1 : 2);
  b.use(S.chrome, K.chrome);
  for (const y of [0.515, 0.625]) b.tube(Array.from({ length: 7 }, (_, i) => [-0.4 + i * 0.1333, y, ZF + arco(-0.4 + i * 0.1333, 0.15) + 0.012] as P3), 0.008, 6, 2);
  b.fine(() => {
    b.use(S.steel, 0x8d9296);
    for (const y of [0.55, 0.585]) b.tube(Array.from({ length: 7 }, (_, i) => [-0.38 + i * 0.1267, y, ZF + arco(-0.38 + i * 0.1267, 0.15) + 0.012] as P3), 0.004, 5, 1);
    b.use(S.chrome, K.chrome).cyl(0.036, 0.016, 'z', 0, 0.57, ZF + 0.166, 20, 0.005);
  });
  b.both(() => {
    // faróis: caixa escura, refletor redondo e pisca
    const fz = ZF + arco(0.565, 0.15);
    b.use(S.plastic, 0x16181a).box(0.25, 0.125, 0.09, 0.56, 0.585, fz - 0.022, 0.035, 0, 0.42);
    lamp(b, 0.525, 0.587, fz + 0.034, 0.052, { ry: 0.3 });
    b.light(0xf2f7ff, 0.22).ball(0.034, 0.612, 0.587, fz + 0.006, 12, 1, 1, 0.5);
    b.light(K.amber, 0.2).box(0.07, 0.03, 0.03, 0.655, 0.545, fz - 0.03, 0.01, 0, 0.7);
    lamp(b, 0.55, 0.235, ZF + 0.115, 0.034, { ry: 0.25 });
    tailLamp(b, 0.625, 0.745, ZR - 0.012, 0.16, 0.1, K.red, 0.3);
    tailLamp(b, 0.625, 0.655, ZR - 0.012, 0.16, 0.045, K.amber, 0.2);
    for (const a of [AF, AR]) {
      well(b, X(a[0]) - 0.02, 0.42, a, SILL - 0.02);
      archTrim(b, X(a[0]) - 0.02, [a[0], a[1], a[2] - 0.004], SILL, 0.03, 0.022, S.plastic, 0x202225);
    }
    b.use(S.plastic, 0x1d1f21).box(0.05, 0.07, 1.62, 0.805, 0.215, 0, 0.02);
  });
  b.decal('plate', 0.36, 0.115, 0, 0.375, ZF + 0.2);
  b.decal('plate', 0.36, 0.115, 0, 0.385, ZR - 0.136, Math.PI);
  b.fine(() => {
    b.use(S.chrome, K.chrome).box(0.3, 0.022, 0.02, 0, 0.66, ZR - 0.095, 0.008);
    b.use(S.steel, 0x9a9ea2).pipe(0.028, 0.022, 0.12, 'z', -0.42, 0.185, ZR - 0.06, 14);
  });
}

function cabine(b: Mb, cor: number): void {
  b.mud = null;
  b.warp = (v) => {
    const k = Math.min(1, Math.abs(v.x) / 0.78);
    if (v.y > 0.9) v.x *= 1 - 0.27 * (v.y - 0.9);
    if (v.z > 0) v.z -= 0.11 * k ** 2.4 * clamp(v.z / 0.3, 0, 1);
    if (v.z < -1.2) {
      v.z += 0.07 * k ** 3;
      v.x *= 1 - 0.015 * clamp((-1.2 - v.z) / 0.6, 0, 1) ** 2;
    }
    if (v.y > 1.2) v.y -= 0.045 * k * k * clamp((v.y - 1.2) / 0.15, 0, 1);
  };
  const w1: P2[] = rpoly([[-0.36, 0.945, 0.03], [0.55, 0.92, 0.03], [0.07, 1.315, 0.07], [-0.36, 1.345, 0.03]], 0.05, 4);
  const w2: P2[] = rpoly([[-1.3, 0.965, 0.05], [-0.45, 0.945, 0.03], [-0.45, 1.345, 0.03], [-1.0, 1.32, 0.09]], 0.05, 4);
  hull(b, {
    sil: rpoly([[-1.78, 0.8, 0.02], [0.84, 0.76, 0.02], [0.8, 0.86, 0.04], [0.1, 1.4, 0.16], [-0.8, 1.45, 0.4], [-1.42, 1.34, 0.16], [-1.8, 0.93, 0.05]], 0.1, b.lo ? 3 : 7),
    hw: 0.785,
    r: 0.07,
    t: 0.04,
    color: cor,
    inner: 0x4a453f,
    cz: -0.4,
    glass: 0x8fb0ba,
    glassA: 0.24,
    left: [w1, w2],
    right: [w1, w2],
    open: [
      { by: 'y', a: 0.905, b: 1.335, side: 'f', hx: 0.68 },
      { by: 'y', a: 0.975, b: 1.3, side: 'b', hx: 0.6 },
      { by: 'z', a: -1.74, b: 0.78, side: 'd', hx: 0.7, bare: true },
    ],
  });
  b.fine(() => {
    // coluna entre as portas, calha, limpadores, antena
    b.use(S.plastic, 0x141618).both(() => b.box(0.01, 0.4, 0.09, 0.787, 1.145, -0.405, 0.003));
    b.use(S.rubber, 0x101113);
    b.both(() => b.tube([[0.79, 0.9, 0.7], [0.79, 1.12, 0.4], [0.786, 1.33, 0.12], [0.784, 1.385, -0.3], [0.784, 1.37, -0.95], [0.782, 1.25, -1.4]], 0.007, 5, 3));
    for (const x of [0.34, -0.22]) b.bar([x, 0.885, 0.77], [x - 0.36, 0.99, 0.63], 0.006, 5);
  });
  b.warp = null;
  b.use(S.plastic, 0x141618).bar([0, 1.44, -1.2], [0, 1.62, -1.42], 0.005, 5);
  b.both(() => {
    b.fine(() => {
      b.use(S.rubber, 0x0e0f10);
      const risco = (p: P2[]) => b.tube(p.map(([z, y]) => [xAt(z, y) + 0.0005, y, z] as P3), 0.0045, 5, 3, false);
      risco([[0.66, 0.88], [0.7, 0.7], [0.72, 0.5], [0.66, 0.3], [0.55, 0.27], [-0.3, 0.27], [-0.4, 0.3]]);
      risco([[-0.4, 0.92], [-0.4, 0.7], [-0.4, 0.5], [-0.4, 0.3]]);
      risco([[-0.4, 0.3], [-0.6, 0.27], [-0.74, 0.27], [-0.84, 0.46], [-0.98, 0.62], [-1.16, 0.72], [-1.2, 0.9]]);
      b.use(S.chrome, K.chrome);
      for (const z of [-0.24, -1.0]) b.box(0.024, 0.024, 0.13, xAt(z, 0.8) + 0.014, 0.8, z, 0.009);
      // friso cromado na base dos vidros
      b.tube([[0.8, 0.905, 0.62], [0.803, 0.93, 0.1], [0.803, 0.94, -0.6], [0.798, 0.945, -1.3]], 0.006, 5, 3);
      b.use(S.plastic, 0x1d1f21).box(0.022, 0.05, 1.42, xAt(0, 0.5) + 0.004, 0.5, -0.02, 0.009);
      // tampa do tanque
    });
    b.use(S.paint, cor).box(0.16, 0.11, 0.09, 0.925, 0.965, 0.52, 0.04);
    b.use(S.plastic, 0x17191b).tube([[0.79, 0.91, 0.56], [0.87, 0.94, 0.54]], 0.018, 6, 2);
    b.use([0.05, 1, 0, 0], 0xbfd4e2).box(0.13, 0.085, 0.005, 0.925, 0.967, 0.473, 0);
  });
  // por dentro: assoalho, forro das portas, painel, bancos e volante
  b.use(S.rubber, 0x2a2a2c).box(1.44, 0.04, 2.5, 0, 0.3, -0.5, 0);
  b.use(S.plastic, 0x4a453f);
  b.both(() => b.box(0.04, 0.62, 2.4, 0.755, 0.6, -0.5, 0.01));
  b.box(1.46, 0.62, 0.05, 0, 0.6, 0.7, 0.01).box(1.46, 0.6, 0.05, 0, 0.6, -1.62, 0.01);
  b.use(S.plastic, 0x2c2a29).box(1.42, 0.2, 0.32, 0, 0.82, 0.52, 0.07);
  if (!b.far) {
    const est = 0x8a7a68;
    seat(b, 0.36, 0.32, -0.16, { color: est, w: 0.46, base: 0.2 });
    seat(b, -0.36, 0.32, -0.16, { color: est, w: 0.46, base: 0.2 });
    b.use(S.leather, est).box(1.3, 0.16, 0.46, 0, 0.5, -1.05, 0.06).box(1.3, 0.52, 0.14, 0, 0.8, -1.33, 0.06, -0.2);
    b.fine(() => steering(b, 0.36, 0.86, 0.26, 0.17));
    b.fine(() => b.use(S.plastic, 0x17191b).box(0.2, 0.05, 0.02, 0, 1.27, 0.12, 0.01));
  }
  b.use(S.rubber, 0x141516).box(1.3, 0.1, 3.4, 0, 0.2, 0, 0.02);
}

/** roda de rua: pneu de sulco reto, aro fundo com cinco raios duplos e disco de freio */
let RODA: { lvl: number; g: THREE.BufferGeometry[] } | null = null;
function roda(b: Mb): void {
  const r = 0.3;
  const h = 0.095;
  const ri = 0.2;
  b.use(S.rubber, 0x222326);
  const pr: P2[] = [[ri * 0.98, -h * 0.8], [ri * 1.05, -h * 0.95], [r * 0.82, -h], [r * 0.93, -h * 0.94], [r * 0.985, -h * 0.78], [r, -h * 0.5], [r, -h * 0.42], [r * 0.975, -h * 0.4], [r * 0.975, -h * 0.3], [r, -h * 0.28], [r, h * 0.28], [r * 0.975, h * 0.3], [r * 0.975, h * 0.4], [r, h * 0.42], [r, h * 0.5], [r * 0.985, h * 0.78], [r * 0.93, h * 0.94], [r * 0.82, h], [ri * 1.05, h * 0.95], [ri * 0.98, h * 0.8]];
  b.lathe(b.lo ? pr.filter((_, i) => [0, 2, 4, 15, 17, 19].includes(i)) : pr, 'x', 0, 0, 0, b.lo ? 20 : 36);
  b.use(S.steel, 0xc3c8cd).lathe([[ri * 1.03, h * 0.78], [ri * 1.02, h * 0.93], [ri * 0.96, h * 0.93], [ri * 0.9, h * 0.74], [ri * 0.88, h * 0.05]], 'x', 0, 0, 0, b.lo ? 16 : 30);
  b.use(S.iron, 0x17181a).lathe([[ri * 0.95, h * 0.06], [0, h * 0.06]], 'x', 0, 0, 0, 16);
  b.lathe([[0, -h * 0.8], [ri, -h * 0.8]], 'x', 0, 0, 0, 14);
  if (b.far) return void b.use(S.steel, 0xaab0b6).cyl(ri * 0.8, 0.02, 'x', h * 0.6, 0, 0, 10, 0);
  b.fine(() => b.use(S.steel, 0x8b8f93).cyl(ri * 0.62, 0.012, 'x', h * 0.22, 0, 0, 20, 0.002));
  b.use(S.steel, 0xccd1d6);
  for (let i = 0; i < 5; i++)
    for (const q of [-1, 1])
      b.at(0, 0, 0, () => b.box(0.02, ri * 0.8, ri * 0.12, h * 0.66, ri * 0.52, q * ri * 0.12, 0.004, 0, 0, 0.09), (i / 5) * Math.PI * 2 + q * 0.09);
  b.cyl(ri * 0.25, 0.03, 'x', h * 0.68, 0, 0, 16, 0.006);
  b.use(S.chrome, K.chrome).cyl(ri * 0.13, 0.012, 'x', h * 0.88, 0, 0, 14, 0.004);
  b.fine(() => {
    b.use(S.iron, 0x3a3d41);
    for (let i = 0; i < 5; i++) b.cyl(0.008, 0.012, 'x', h * 0.86, Math.cos(i * 1.2566 + 0.63) * ri * 0.19, Math.sin(i * 1.2566 + 0.63) * ri * 0.19, 6, 0);
  });
}
function rodaMesh(): THREE.Object3D {
  if (RODA?.lvl !== lod()) RODA = { lvl: lod(), g: [0, 1, 2].map((l) => (l < lod() ? new THREE.BufferGeometry() : geom(roda, l as 0 | 1 | 2, 0.1))) };
  const { g } = RODA;
  return levels((l) => [new THREE.Mesh(g[l], solidMat())], 18);
}

/** o carro inteiro numa peça só (quem quebra coisas usa: chão em y = 0, frente +z) */
export function carAll(b: Mb, cor: number): void {
  lata(b, cor);
  cabine(b, cor);
  b.mud = null;
  for (const [wx, wz, r] of [[0.735, AF[0], 0], [-0.735, AF[0], 1], [0.735, AR[0], 2], [-0.735, AR[0], 3]] as const) b.at(wx, 0.3, wz, () => roda(b), r * 1.3, wx < 0 ? Math.PI : 0, 0);
}

/** carro pronto no lugar; `yaw` 0 = frente para +x (a mão da rua) */
export function buildCarro(tier: number, x: number, z: number, cor: number, yaw = 0): THREE.Group {
  newPlate();
  setLod(tier >= 2 ? 0 : 1);
  const g = new THREE.Group();
  g.add(
    part((b) => {
      lata(b, cor);
      cabine(b, cor);
    }, 22, 0.1),
  );
  for (const [wx, wz, r] of [[0.735, AF[0], 0], [-0.735, AF[0], 1], [0.735, AR[0], 2], [-0.735, AR[0], 3]] as const) {
    const w = new THREE.Group();
    w.add(rodaMesh());
    w.position.set(wx, 0.3, wz);
    w.rotation.set(r * 1.3, wx < 0 ? Math.PI : 0, 0);
    g.add(w);
  }
  g.position.set(x, -0.15, z);
  g.rotation.y = yaw + Math.PI / 2;
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = tier >= 3;
  });
  g.updateMatrixWorld(true);
  return g;
}
