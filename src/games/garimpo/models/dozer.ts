/* ============================================================
 *  GARIMPO — TRATOR DE ESTEIRA: esteira de garra alta, capô que desce para a frente (a lâmina
 *  aparece da cabine), radiador blindado, cabine com posto de comando, tanque atrás, lâmina
 *  curva com fio aparafusado e escarificador de um dente.
 *  Medidas da física: fio da lâmina em (±1.72, −0.66, 0.16) da lâmina, que fica em z = 2.55;
 *  pinos dos pistões (±0.62, 0.62, 1.55) no corpo e (±0.62, 0.25, −0.2) na lâmina.
 * ============================================================ */
import * as THREE from 'three';
import { hull } from '../../../3d/model/hull';
import { S } from '../../../3d/model/mats';
import { type Mb, mix, part, type P2, type P3, rpoly } from '../../../3d/model/mb';
import { beacon, K, lamp, louvers, mirror, Ram, rail, seam, seat, Track, trackFrame, type TrackSpec } from '../../../3d/model/parts';
import { addHooks } from '../../../3d/model/rig';
import { Cockpit } from './cockpit';

export interface DozerParts {
  body: THREE.Group;
  blade: THREE.Group;
  rams: Ram[];
  track: Track;
  cockpit: Cockpit;
}
const TRK: TrackSpec = { gauge: 1.08, len: 3.2, y: -0.62, h: 0.8, w: 0.6, grouser: 1, color: K.charD };
const ORG = 0xe8781a;
const ORGD = 0xb9560e;

/** altura do capô em z */
const hoodY = (z: number) => mix(0.9, 0.62, Math.max(0, Math.min(1, (z + 0.2) / 2.0)) ** 1.5);

function body(b: Mb): void {
  b.mud = { y0: -1.0, y1: 0.05, k: 0.85 };
  trackFrame(b, TRK);
  // carcaça entre as esteiras, barra equalizadora
  b.use(S.paintMatte, K.char).box(1.35, 0.56, 3.3, 0, -0.38, 0.0, 0.08);
  b.box(2.0, 0.16, 0.2, 0, -0.42, 0.95, 0.03);
  b.mud = { y0: -0.4, y1: 0.55, k: 0.5 };
  // para-lamas sobre as esteiras com chapa antiderrapante
  b.use(S.paint, ORG);
  b.both(() => {
    b.plate(rpoly([[-1.95, -0.1, 0.05], [0.1, -0.1, 0.04], [0.42, -0.17, 0.05], [0.42, -0.12, 0.03], [0.1, -0.02, 0.05], [-1.95, -0.02, 0.05]], 0.02, 3), 0.62, 1.09, 0, 0, 0.012);
    b.use([0.42, 0.8, 0.12, 0.25], 0x9ea2a6).box(0.5, 0.012, 1.5, 1.09, -0.012, -0.72, 0.003);
    b.fine(() => {
      for (let i = 0; i < 5; i++) for (let j = 0; j < 15; j++) b.box(0.05, 0.006, 0.012, 0.9 + i * 0.095, -0.003, -1.42 + j * 0.1, 0, 0, (i + j) % 2 ? 0.78 : -0.78);
    });
    b.use(S.paint, ORG);
  });
  // motor: laterais do capô com portas e grade
  const n = b.lo ? 3 : 10;
  const w = (z: number) => mix(0.56, 0.52, (z + 0.2) / 2.0);
  b.surf((u, v) => {
    // casca do capô: lado, quina redonda, topo abaulado, lado
    const z = mix(-0.24, 1.72, v);
    const W = w(z);
    const H = hoodY(z);
    const s = u * 2 - 1;
    const a = Math.abs(s);
    if (a > 0.62) return [Math.sign(s) * W, mix(H - 0.1, 0.0, (a - 0.62) / 0.38), z];
    if (a > 0.5) {
      const q = ((a - 0.5) / 0.12) * (Math.PI / 2);
      return [Math.sign(s) * (W - 0.1 + 0.1 * Math.sin(q)), H - 0.1 + 0.1 * Math.cos(q), z];
    }
    return [(a / 0.5) * Math.sign(s) * (W - 0.1), H + 0.022 * (1 - (a / 0.5) ** 2), z];
  }, b.lo ? 12 : 34, n, { crease: 48, flip: true });
  b.use(S.paintMatte, K.char).box(1.0, 0.3, 1.9, 0, 0.1, 0.72, 0.03);
  b.both(() => {
    louvers(b, 0.545, 0.44, 0.78, 0.5, 0.34, 8, K.char);
    b.fine(() => {
      b.use(S.rubber, 0x14161a);
      for (const z of [0.42, 1.14]) b.box(0.006, 0.62, 0.012, 0.557 - (z > 1 ? 0.018 : 0), 0.38, z, 0);
      b.use(S.iron, K.black).box(0.03, 0.05, 0.14, 0.56, 0.62, 1.3, 0.01).box(0.03, 0.05, 0.14, 0.572, 0.62, 0.2, 0.01);
    });
    b.decal('gearW', 0.26, 0.26, 0.575, 0.36, 0.1, Math.PI / 2);
  });
  b.fine(() => {
    // grelha e tampas no topo do capô
    b.use(S.plastic, 0x111214).box(0.5, 0.01, 0.5, 0, hoodY(1.05) + 0.022, 1.05, 0.004, 0.13);
    b.use(S.paintMatte, K.char);
    for (let i = 0; i < 8; i++) b.box(0.48, 0.02, 0.026, 0, hoodY(0.84 + i * 0.06) + 0.032, 0.84 + i * 0.06, 0.004, 0.13);
  });
  // radiador blindado com barras
  b.use(S.paint, ORG).face(rpoly([[-0.68, -0.32, 0.05], [0.68, -0.32, 0.05], [0.68, 0.56, 0.1], [0.56, 0.7, 0.08], [-0.56, 0.7, 0.08], [-0.68, 0.56, 0.1]], 0.05, 4), 0.24, 0, 0, 1.8, 0.025, b.lo ? [] : [rpoly([[-0.53, -0.18], [0.53, -0.18], [0.53, 0.5], [-0.53, 0.5]], 0.05, 3)]);
  b.use(S.rubber, 0x0d0e10).box(1.08, 0.7, 0.03, 0, 0.16, 1.8, 0);
  b.use(S.paintMatte, K.char);
  for (let i = 0; i < (b.lo ? 5 : 11); i++) b.box(0.03, 0.68, 0.05, (i / (b.lo ? 4 : 10) - 0.5) * 0.96, 0.16, 1.875, 0.008);
  b.both(() => {
    b.plate(rpoly([[1.44, 0.5], [1.7, 0.5], [1.64, 0.7], [1.48, 0.7]], 0.05, 4), 0.05, 0.69, 0, 0, 0.01);
    b.plate(rpoly([[1.44, 0.5], [1.7, 0.5], [1.64, 0.7], [1.48, 0.7]], 0.05, 4), 0.04, 0.55, 0, 0, 0.01);
  });
  b.decal('logoWideW', 0.9, 0.15, 0, 0.6, 1.9225);
  // escape com chapéu e pré-filtro
  b.use(S.steel, 0x7f8489).cyl(0.075, 0.34, 'y', 0.3, hoodY(0.4) + 0.14, 0.42, 18, 0.02);
  b.use(S.chrome, 0xc9cdd1).tube([[0.3, hoodY(0.4) + 0.28, 0.42], [0.3, 1.5, 0.42], [0.3, 1.62, 0.39], [0.3, 1.7, 0.32]], 0.045, b.lo ? 8 : 14, b.lo ? 1 : 4, false);
  b.use(S.plastic, 0x17181a).cyl(0.045, 0.3, 'y', -0.3, hoodY(0.4) + 0.14, 0.42, 14, 0.01).lathe([[0.05, 0], [0.12, 0.02], [0.12, 0.13], [0.07, 0.17], [0, 0.18]], 'y', -0.3, hoodY(0.4) + 0.28, 0.42, 20);
  // casa de trás: transmissão, tanque arredondado, faixa refletiva
  b.use(S.paintMatte, K.char).box(1.36, 0.46, 1.9, 0, 0.12, -1.02, 0.05);
  b.use(S.paint, ORG);
  const tk = rpoly([[-0.72, 0.1, 0.05], [0.72, 0.1, 0.05], [0.72, 0.9, 0.16], [-0.72, 0.9, 0.16]], 0.1, b.lo ? 2 : 5);
  b.loft([[-1.68, 1], [-2.02, 1], [-2.1, 0.94], [-2.12, 0.86]].map(([z, k]) => tk.map(([x, y]) => [x * k, 0.5 + (y - 0.5) * k, z] as P3)), 35);
  b.use(S.chrome, K.chrome).cyl(0.06, 0.05, 'y', 0.42, 0.92, -1.86, 18, 0.01);
  b.decal('reflect', 1.1, 0.09, 0, 0.28, -2.125, Math.PI);
  b.decal('logoWideW', 1.1, 0.183, 0, 0.62, -2.125, Math.PI);
  // degraus e corrimãos
  b.both(() => {
    b.use(S.paintMatte, K.charD).box(0.12, 0.05, 0.34, 1.42, -0.42, -0.62, 0.012).box(0.03, 0.4, 0.03, 1.42, -0.24, -0.47, 0.006).box(0.03, 0.4, 0.03, 1.42, -0.24, -0.77, 0.006);
    rail(b, [[1.34, -0.02, -1.55], [1.34, 0.62, -1.55], [1.3, 0.72, -1.6], [0.8, 0.76, -1.66]], 0.02, 0xf0b01a);
  });
  b.mud = null;
  cab(b);
  ripper(b);
}
const CZ = -0.92;
function cab(b: Mb): void {
  b.at(0, 0, CZ, () => {
    const side: P2[] = rpoly([[-0.58, 0.72], [-0.1, 0.72], [0.62, 0.98], [0.515, 1.82], [-0.58, 1.84]], 0.07, 4);
    hull(b, {
      sil: rpoly([[-0.72, 0.32, 0.05], [0.6, 0.32, 0.06], [0.72, 0.8, 0.2], [0.56, 1.92, 0.12], [-0.66, 1.96, 0.12], [-0.74, 1.0, 0.4]], 0.1, b.lo ? 2 : 5),
      hw: 0.69,
      r: 0.08,
      t: 0.05,
      color: ORG,
      inner: 0x77736c,
      cz: 0,
      left: [side],
      right: [side],
      open: [
        { by: 'y', a: 0.84, b: 1.86, side: 'f', hx: 0.645 },
        { by: 'y', a: 0.96, b: 1.8, side: 'b', hx: 0.52 },
      ],
    });
    // teto ROPS com abas, faróis e giroflex
    b.use(S.paint, ORGD).box(1.62, 0.09, 1.6, 0, 1.985, -0.04, 0.04);
    b.use(S.paintMatte, K.char).both(() => b.box(0.09, 1.56, 0.12, 0.745, 1.2, -0.62, 0.015));
    b.both(() => {
      lamp(b, 0.56, 1.93, 0.79, 0.075, { sq: 1.3 });
      lamp(b, 0.28, 1.93, 0.79, 0.075, { sq: 1.3 });
      b.at(0, 0, 0, () => lamp(b, 0.5, 1.92, 0.86, 0.07, { sq: 1.3 }), 0, Math.PI, 0);
      mirror(b, [0.72, 1.6, 0.5], [0.2, 0.0, 0.12], 0.16, 0.26);
      b.fine(() => {
        seam(b, 0.6915, 1, rpoly([[-0.62, 0.42], [0.54, 0.42], [0.62, 0.86], [0.48, 1.86], [-0.6, 1.88]], 0.08, 4));
        b.use(S.chrome, K.chrome).box(0.03, 0.03, 0.16, 0.71, 0.66, -0.42, 0.01);
        b.use(S.rubber, K.black).bar([0.695, 0.86, 0.12], [0.695, 1.77, 0.1], 0.012, 6);
      });
    });
    beacon(b, 0.5, 2.03, -0.5, 0.065);
    b.decals2('logo', 0.42, 0.21, 0.6935, 0.54, 0.0);
    b.fine(() => b.use(S.rubber, K.black).bar([0.1, 0.92, 0.735], [-0.34, 1.32, 0.68], 0.009, 5).bar([-0.12, 1.12, 0.708], [-0.42, 1.44, 0.665], 0.012, 5));
    // por dentro
    if (b.far) return;
    b.use(S.rubber, 0x26282b).box(1.26, 0.04, 1.2, 0, 0.4, 0, 0.008);
    seat(b, 0, 0.42, -0.2, { color: 0x3a3e44, base: 0.36, arms: true, sticks: false, w: 0.5 });
    b.use(S.plastic, 0x2c2f34);
    for (const s of [1, -1]) b.box(0.15, 0.1, 0.5, s * 0.35, 0.92, 0.06, 0.03).box(0.13, 0.44, 0.24, s * 0.35, 0.66, 0.02, 0.03);
    b.loft([-0.6, 0.6].map((x) => [[x, 0.42, 0.62], [x, 0.8, 0.64], [x, 0.84, 0.56], [x, 0.78, 0.46], [x, 0.6, 0.5], [x, 0.42, 0.52]] as P3[]), 30);
    b.use(S.plastic, 0x101214).box(0.29, 0.21, 0.035, -0.33, 1.02, 0.5, 0.014, 0, -0.42);
    b.bar([-0.34, 0.8, 0.54], [-0.33, 0.96, 0.51], 0.016, 6);
    b.fine(() => {
      for (let i = 0; i < 6; i++) b.use(S.plastic, i % 3 === 0 ? 0xc8281e : 0x3a3e44).box(0.04, 0.026, 0.02, 0.3 - i * 0.055, 0.815, 0.485, 0.004, -0.6);
      b.use(S.steel, K.steel);
      for (const x of [0.12, -0.02]) b.box(0.08, 0.13, 0.014, x, 0.5, 0.48, 0.004, -0.6);
    });
  });
}
function ripper(b: Mb): void {
  b.mud = { y0: -0.9, y1: 0.0, k: 0.8 };
  b.use(S.paint, ORG).box(1.5, 0.24, 0.26, 0, -0.2, -2.5, 0.03);
  b.use(S.paintMatte, K.char);
  b.both(() => {
    b.plate(rpoly([[-2.6, -0.32], [-1.62, -0.42], [-1.62, -0.28], [-2.6, -0.16]], 0.05, 3), 0.07, 0.42, 0, 0, 0.012);
    b.plate(rpoly([[-2.52, -0.02], [-1.68, 0.02], [-1.68, 0.14], [-2.52, 0.08]], 0.05, 3), 0.07, 0.34, 0, 0, 0.012);
    b.use(S.chrome, K.chrome).bar([0.2, 0.18, -2.0], [0.2, -0.06, -2.4], 0.03, 10).use(S.paintMatte, K.char).bar([0.2, 0.28, -1.8], [0.2, 0.14, -2.06], 0.055, 12);
  });
  b.use([0.45, 0.75, 0.2, 0.3], 0x5d6165).plate(rpoly([[-2.6, 0.12], [-2.4, 0.12], [-2.4, -0.42], [-2.3, -0.72], [-2.14, -0.86], [-2.2, -0.9], [-2.44, -0.8], [-2.6, -0.4]], 0.04, 4), 0.11, 0, 0, 0, 0.015);
  b.use(S.worn, 0xc0c4c8).plate(rpoly([[-2.42, -0.72], [-2.1, -0.93], [-2.06, -0.9], [-2.3, -0.62]], 0.02, 2), 0.14, 0, 0, 0, 0.012);
  b.mud = null;
}
/** seção côncava da lâmina: t 0 = fio, 1 = topo → z */
const bz = (t: number) => 0.2 * (2 * t - 1) ** 2 + (t > 0.85 ? (t - 0.85) * 0.9 : 0) - 0.05;
const BH = (t: number) => -0.6 + t * 1.24;
function bladeMesh(b: Mb): void {
  b.mud = { y0: -0.6, y1: 0.25, k: 0.8 };
  const nv = b.lo ? 5 : 16;
  const wob = (u: number) => 0.07 * Math.abs(u * 2 - 1) ** 6;
  // frente polida pela terra no meio, tinta nas pontas e em cima
  b.use([0.36, 0.5, 0.35, 0.6], ORG).surf((u, v) => [(0.5 - u) * 3.5, BH(v), bz(v) + wob(u)], b.lo ? 6 : 34, nv + 4, { crease: 40, flip: true, wear: (x, y) => Math.max(0, Math.min(1, (0.02 + 0.09 * Math.sin(x * 3.1) + 0.05 * Math.sin(x * 7.7 + 1) - y) / 0.3)) * Math.min(1, (1.78 - Math.abs(x)) / 0.35) });
  b.use(S.paint, ORG).surf((u, v) => [(0.5 - u) * 3.5, BH(v), bz(v) + wob(u) - 0.05], b.lo ? 4 : 12, nv, { crease: 40 });
  // topo, pontas em caixa
  b.box(3.5, 0.07, 0.13, 0, BH(1) + 0.01, bz(1) - 0.03, 0.02);
  const side: P2[] = [];
  for (let i = 0; i <= 8; i++) side.push([bz(i / 8) + 0.09, BH(i / 8)]);
  for (let i = 8; i >= 0; i--) side.push([bz(i / 8) - 0.1, BH(i / 8)]);
  for (const s of [1, -1]) b.plate(side, 0.045, s * 1.752, 0, 0, 0.01);
  // fio de corte em três peças e cantos, com parafusos
  b.use([0.3, 0.92, 0.1, 0.35], 0xb4b8bc);
  for (const [x, w] of [[0, 1.12], [1.14, 1.12], [-1.14, 1.12]]) b.box(w, 0.2, 0.04, x, -0.56, 0.155 + (x ? 0.012 : 0), 0.006, -0.42);
  b.use(S.iron, 0x5c6064);
  for (const s of [1, -1]) b.box(0.12, 0.3, 0.06, s * 1.74, -0.54, 0.2, 0.01, -0.42);
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (let i = 0; i < 18; i++) b.at(-1.62 + i * 0.1906, -0.53, 0.166, () => b.cyl(0.02, 0.02, 'z', 0, 0, 0.018, 6, 0.004), -0.42);
  });
  // nervuras e caixa atrás
  b.use(S.paint, ORGD);
  b.box(3.3, 0.2, 0.18, 0, -0.42, -0.1, 0.03).box(3.3, 0.16, 0.14, 0, 0.4, -0.1, 0.03);
  for (const x of [-1.45, -0.95, 0, 0.95, 1.45]) b.plate(rpoly([[-0.08, -0.5], [-0.2, -0.42], [-0.18, 0.4], [-0.08, 0.5]], 0.04, 3), 0.05, x, 0, 0, 0.01);
  b.both(() => {
    // orelhas dos pistões
    for (const x of [0.7, 0.54]) b.plate(rpoly([[-0.08, 0.05], [-0.24, 0.16], [-0.28, 0.3], [-0.16, 0.4], [-0.08, 0.42]], 0.05, 4), 0.04, x, 0, 0, 0.01);
    // braços de empuxo até o quadro da esteira, com escora
    b.use(S.paint, ORG).loft([[-0.12, 0.13, 0.12], [-0.6, 0.12, 0.13], [-2.2, 0.1, 0.12]].map(([z, w, h], i) => rpoly([[1.5 - w + (i ? -0.02 * i : 0), -0.4 - h], [1.5 + w, -0.4 - h], [1.5 + w, -0.4 + h], [1.5 - w, -0.4 + h]], 0.03, 2).map(([x, y]) => [x, y, z] as P3)), 35);
    b.use(S.paintMatte, K.char).cyl(0.12, 0.3, 'x', 1.46, -0.4, -2.24, 18, 0.02).bar([1.46, -0.28, -1.1], [1.3, 0.34, -0.16], 0.05, 10);
    b.decal('hazard', 0.6, 0.12, 1.652, -0.4, -1.1, Math.PI / 2);
  });
  b.decal('logoWide', 1.5, 0.25, 0, 0.0, -0.186, Math.PI);
}
export function buildDozer(): DozerParts {
  const bd = part(body, 34);
  addHooks(bd, [[0, -0.36, 1.86]], [[0.55, -0.2, -2.72], [-0.55, -0.2, -2.72]], 1.2);
  const track = new Track(TRK);
  bd.add(track);
  const blade = new THREE.Group();
  blade.add(part(bladeMesh, 34));
  blade.position.set(0, 0, 2.55);
  bd.add(blade);
  const rams = [new Ram(0.075, 0.85, K.char, 0, 0.8), new Ram(0.075, 0.85, K.char, 0, 0.8)];
  bd.add(...rams);
  const cockpit = new Cockpit(bd, {
    eye: [0, 1.52, CZ - 0.02],
    pitch: 0.24,
    fov: 68,
    sticks: { l: [0.35, 0.97, CZ + 0.2], r: [-0.35, 0.97, CZ + 0.2], h: 0.14 },
    screen: { at: [-0.3226, 1.02, CZ + 0.4825], w: 0.26, h: 0.18, rx: 0, ry: Math.PI - 0.42 },
  });
  return { body: bd, blade, rams, track, cockpit };
}
