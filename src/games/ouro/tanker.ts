/* ============================================================
 *  OURO TRUCK — CARRETA-TANQUE de três eixos, desenho próprio. Combustível: alumínio polido com cintas, bocas de visita,
 *  caixa de válvulas e placas de risco. Leite: inox liso com faixa azul.
 *  Mesma origem das outras carretas: centro dos eixos no chão, pino-rei em z = len, frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { newPlate } from '../../3d/model/decals';
import { S } from '../../3d/model/mats';
import { type Mb, mix, part, type P2, type P3 } from '../../3d/model/mb';
import { K } from '../../3d/model/parts';
import { cartPanel } from '../../3d/vehicle/kit/hoses';
import { airAxles, type Base, frame, kingpin, landing, rear, rolling, type TrailerParts } from '../garimpo/models/trailers';

export type TankKind = 'combustivel' | 'leite';
/** tanque: meia-largura, meia-altura, altura do meio, fim de trás */
const RX = 1.24;
const RY = 0.93;
const CY = 2.4;
/** fim de trás, do lado de dentro da tampa: muda no bitrem */
let Z0 = -1.86;
/** do lado direito da carreta, onde a mangueira engata */
export const VALVE: P3 = [-1.2, 0.98, 4.6];
/** tanque curto, de bitrem: menos bocas, sem mangote, placas nos vãos que sobram */
let short: { valve: number; side: [number, number]; last: boolean } | null = null;
/** alto do tanque, na boca do meio */
export const HATCH = CY + RY;
const P = 0.9;
const ALU: [number, number, number, number] = [0.42, 0.85, 0.06, 0.08];
const sq = (v: number) => Math.sign(v) * Math.abs(v) ** P;
/** ponto da casca: ângulo e escala */
const at = (a: number, k = 1): P2 => [sq(Math.cos(a)) * RX * k, CY + sq(Math.sin(a)) * RY * k];

function shell(b: Mb, z1: number, milk: boolean): void {
  const n = b.far ? 14 : b.lo ? 24 : 52;
  const el = (k: number, z: number): P3[] => Array.from({ length: n }, (_, i) => [...at((i / n) * Math.PI * 2, k), z] as P3);
  const caps: P2[] = b.far ? [[0.8, 0.14], [1, 0]] : [[0.02, 0.27], [0.35, 0.255], [0.62, 0.215], [0.82, 0.15], [0.94, 0.075], [0.985, 0.03], [1, 0]];
  const skin: [number, number, number, number] = milk ? [0.17, 0.95, 0.03, 0.02] : [0.13, 0.95, 0.03, 0.03];
  const base = new THREE.Color(milk ? 0xe9ebea : 0xdde2e6);
  b.mud = { y0: 1.2, y1: 2.0, k: 0.22 };
  // chapas soldadas: cada uma reflete um tico diferente
  const N = b.far ? 1 : short ? 3 : 5;
  for (let i = 0; i < N; i++) {
    const a = mix(Z0, z1, i / N);
    const c = mix(Z0, z1, (i + 1) / N);
    b.use(skin, base.clone().multiplyScalar(b.far ? 0.97 : 0.965 + ((i * 3) % 4) * 0.011).getHex());
    const sec = [el(1, a), el(1, c)];
    if (!i) sec.unshift(...caps.slice(0, -1).map(([k, d]) => el(k, Z0 - d)));
    if (i === N - 1) sec.push(...caps.slice(0, -1).reverse().map(([k, d]) => el(k, z1 + d)));
    b.loft(sec, 40, b.far || !i || i === N - 1);
  }
  b.mud = null;
  if (b.far) return;
  const ring = (z: number, w: number, h: number) => b.loft([[1, z - w], [1 + h, z - w * 0.8], [1 + h, z + w * 0.8], [1, z + w]].map(([k, q]) => el(k, q)), 30, false);
  if (milk) {
    // cordão de solda fino e a faixa azul que sobe em onda
    b.use([0.3, 0.9, 0.05, 0], 0xc3c8cb);
    for (let i = 1; i < N; i++) ring(mix(Z0, z1, i / N), 0.012, 0.004);
    for (const [y0, h, col] of [[-0.3, 0.34, 0x1b62b8], [0.02, 0.07, 0x5fb4e8]] as const)
      for (const s of [1, -1])
        b.use(S.paint, col).surf((u, v) => {
          const [x, y] = at(y0 + Math.sin(u * 6.283 * 1.5) * 0.1 + v * h, 1.004);
          return [s * x, y, mix(Z0 + 0.02, z1 - 0.02, u)];
        }, b.lo ? 20 : 48, 3, { flip: s > 0 });
  } else {
    b.use([0.22, 0.9, 0.05, 0.04], 0xc4cace);
    const q = short ? 6 : 10;
    for (let i = 0; i <= q; i++) ring(mix(Z0 + 0.06, z1 - 0.06, i / q), 0.035, 0.022);
  }
  // emenda da tampa
  b.use([0.25, 0.9, 0.05, 0], 0xb4babe);
  ring(Z0, 0.03, 0.014);
  ring(z1, 0.03, 0.014);
}
/** berço, longarina de apoio e bandeja */
function cradle(b: Mb, z1: number): void {
  b.use(S.paintMatte, 0x2a2d31);
  const n = b.lo || short ? 5 : 8;
  const a0 = Math.PI * 1.5;
  for (let i = 0; i < n; i++) {
    const z = mix(Z0 + 0.25, z1 - 0.3, i / (n - 1));
    b.both(() => {
      const c: P2[] = [];
      for (let k = 0; k <= 6; k++) c.push(at(a0 + 0.12 + (k / 6) * 0.78, 1.012));
      const e = c[c.length - 1];
      b.face([...c, [e[0] + 0.02, e[1] - 0.09], [0.56, 1.29], [c[0][0], 1.29]].reverse() as P2[], 0.05, 0, 0, z, 0.004);
    });
  }
  b.use(ALU, 0xaab0b4).both(() => b.box(0.12, 0.16, z1 - Z0 - 0.3, 0.46, 1.37, (z1 + Z0) / 2, 0.012));
}
function top(b: Mb, z1: number, milk: boolean): void {
  const y = CY + RY;
  const L = z1 - Z0;
  const mid = (z1 + Z0) / 2;
  // passarela de grade entre as abas que protegem as bocas
  b.use([0.55, 0.75, 0.12, 0.15], 0x979da2).box(0.5, 0.025, L - 0.5, -0.42, y + 0.045, mid, 0.004);
  b.fine(() => {
    b.use([0.6, 0.6, 0.2, 0.1], 0x6d7378);
    for (let z = Z0 + 0.4; z < z1 - 0.35; z += 0.16) b.box(0.48, 0.008, 0.02, -0.42, y + 0.06, z, 0);
  });
  b.use(ALU, 0xbfc5c9);
  for (const x of [-0.7, 0.42]) b.box(0.025, 0.2, L - 0.36, x, y + 0.05, mid, 0.006);
  for (const z of [Z0 + 0.19, z1 - 0.19]) b.box(1.14, 0.2, 0.025, -0.14, y + 0.05, z, 0.006);
  // corrimão
  const zz = [0, 1, 2, 3, 4].map((i) => mix(Z0 + 0.3, z1 - 0.3, i / 4));
  b.use(S.paint, 0xf2b20f);
  b.bar([-0.72, y + 0.46, zz[0] + 0.09], [-0.72, y + 0.46, zz[4] - 0.09], 0.018, b.lo ? 5 : 8);
  for (const [z, s] of [[zz[0], 1], [zz[4], -1]]) b.tube([[-0.7, y + 0.1, z], [-0.72, y + 0.37, z], [-0.72, y + 0.44, z + s * 0.025], [-0.72, y + 0.46, z + s * 0.1]], 0.018, b.lo ? 5 : 8, 3);
  for (const z of zz.slice(1, 4)) b.bar([-0.7, y + 0.1, z], [-0.72, y + 0.46, z], 0.014, 6);
  b.fine(() => b.bar([-0.71, y + 0.28, zz[0]], [-0.71, y + 0.28, zz[4]], 0.011, 6));
  // bocas de visita: colar, tampa abaulada, dobradiça e travas
  const m = short ? (milk ? 1 : 3) : milk ? 2 : 5;
  const seg = b.lo ? 14 : 30;
  for (let i = 0; i < m; i++) {
    const z = mix(Z0, z1, (i + 0.5) / m);
    const x = 0.08;
    b.use([0.3, 0.9, 0.06, 0.05], 0xb6bcc0).lathe([[0.25, -0.05], [0.25, 0.09], [0.285, 0.095], [0.285, 0.12], [0.26, 0.13], [0.2, 0.16], [0, 0.175]], 'y', x, y, z, seg);
    b.use(S.steel, 0x8c9297).box(0.1, 0.035, 0.12, x + 0.29, y + 0.11, z, 0.006);
    b.fine(() => {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.283 + 0.5;
        b.use(S.steel, 0x7d8388).box(0.05, 0.03, 0.035, x + Math.cos(a) * 0.285, y + 0.135, z + Math.sin(a) * 0.285, 0.004, 0, -a);
      }
      b.use(S.paint, milk ? 0x1b62b8 : 0xc3281c).cyl(0.05, 0.05, 'y', x, y + 0.195, z, 14, 0.01);
    });
  }
  // tubo que recolhe o vapor
  if (!milk) b.use(ALU, 0xb9bfc3).tube([[0.3, y + 0.02, Z0 + 0.4], [0.3, y + 0.06, Z0 + 0.6], [0.3, y + 0.06, z1 - 0.6], [0.3, y + 0.02, z1 - 0.4]], 0.035, 8, 3);
}
function ladder(b: Mb): void {
  const y = CY + RY;
  const z = Z0 - 0.33;
  b.use(ALU, 0xc3c9cd);
  for (const x of [-0.72, -0.34]) b.tube([[x, 0.86, z], [x, 2.7, z], [x, y - 0.02, z + 0.04], [x, y + 0.4, z + 0.12], [x, y + 0.46, z + 0.3], [x, y + 0.36, z + 0.55], [x, y + 0.04, z + 0.58]], 0.02, b.lo ? 5 : 9, 3);
  for (let q = 0.98; q < y; q += 0.29) b.bar([-0.72, q, z], [-0.34, q, z], 0.016, 6);
  for (const q of [1.5, 2.55]) for (const x of [-0.72, -0.34]) b.bar([x, q, z], [x, q, z + 0.3], 0.014, 6);
}
/** caixa de válvulas do lado direito: uma por compartimento, com tampa de cor e alavanca */
function valves(b: Mb, milk: boolean): void {
  const [x, y] = VALVE;
  const z = short?.valve ?? VALVE[2];
  const n = milk ? 1 : short ? 3 : 5;
  const w = milk ? 0.7 : n * 0.31 + 0.07;
  b.use(S.paintMatte, 0x24272a).box(0.03, 0.5, w, x + 0.34, y, z, 0.004);
  b.use(ALU, 0xc3c9cd);
  for (const q of [0.265, -0.265]) b.box(0.36, 0.03, w + 0.06, x + 0.17, y + q, z, 0.006);
  for (const q of [w / 2 + 0.015, -w / 2 - 0.015]) b.box(0.36, 0.56, 0.03, x + 0.17, y, z + q, 0.006);
  for (let i = 0; i < n; i++) {
    const q = z + (i - (n - 1) / 2) * 0.31;
    const c = milk ? 0x1b62b8 : [0xc3281c, 0xe8b01c, 0x2f8f43, 0xc3281c, 0x1b62b8][i];
    b.use(S.chrome, 0xc9ced2).cyl(0.062, 0.26, 'x', x + 0.2, y - 0.05, q, b.lo ? 10 : 20, 0.008).cyl(0.085, 0.05, 'x', x + 0.1, y - 0.05, q, b.lo ? 10 : 20, 0.008);
    b.use(S.paint, c).cyl(0.075, 0.045, 'x', x + 0.045, y - 0.05, q, b.lo ? 10 : 20, 0.012);
    b.fine(() => {
      b.use(S.paint, c).bar([x + 0.1, y + 0.06, q], [x + 0.06, y + 0.2, q + 0.05], 0.012, 6).ball(0.022, x + 0.06, y + 0.2, q + 0.05, 8);
      for (const k of [1, -1]) b.use(S.steel, 0x9aa0a5).bar([x + 0.05, y - 0.05, q + k * 0.085], [x + 0.12, y - 0.05, q + k * 0.105], 0.009, 5);
    });
    // descida do compartimento
    b.use(ALU, 0xaab0b4).tube([[x + 0.34, y - 0.05, q], [x + 0.5, y, q], [x + 0.56, y + 0.2, q], [x + 0.58, 1.6, q]], 0.05, b.lo ? 6 : 10, 3);
  }
}
/** mangote na calha do lado esquerdo, com engate cromado nas pontas */
function hose(b: Mb, len: number): void {
  const x = 1.06;
  const y = 1.0;
  const a = 2.9;
  const c = len - 3.2;
  b.use(ALU, 0xb9bfc3).box(0.26, 0.02, c - a, x, y - 0.1, (a + c) / 2, 0.004).box(0.02, 0.12, c - a, x + 0.125, y - 0.05, (a + c) / 2, 0.004);
  for (let i = 0; i < 4; i++) b.bar([x - 0.1, y - 0.1, mix(a + 0.2, c - 0.2, i / 3)], [0.5, 1.28, mix(a + 0.2, c - 0.2, i / 3)], 0.016, 6);
  b.use(S.rubber, 0x1c1d20).cyl(0.062, c - a - 0.35, 'z', x, y - 0.015, (a + c) / 2, b.lo ? 8 : 16, 0.01);
  b.fine(() => {
    for (let z = a + 0.26; z < c - 0.25; z += 0.11) b.lathe([[0.061, -0.016], [0.069, 0], [0.061, 0.016]], 'z', x, y - 0.015, z, 14);
  });
  b.use(S.chrome, 0xd0d5d9);
  for (const z of [a + 0.1, c - 0.1]) b.cyl(0.075, 0.12, 'z', x, y - 0.015, z, b.lo ? 8 : 18, 0.01);
}
/** barras de proteção do lado, extintor e luzinhas */
function sides(b: Mb, len: number): void {
  const [a, c] = short?.side ?? [2.35, len - 2.4];
  const nr = Math.max(1, Math.round((c - a) / 1.4));
  for (let i = 0; i < nr; i++) b.decals2('reflect', 1.0, 0.075, 1.2465, 0.66, mix(a, c, (i + 0.5) / nr));
  b.both(() => {
    b.use(ALU, 0xc3c9cd);
    for (const y of [0.42, 0.66]) b.box(0.03, 0.11, c - a, 1.23, y, (a + c) / 2, 0.01);
    for (let i = 0; i < 5; i++) {
      const z = mix(a + 0.3, c - 0.3, i / 4);
      b.use(S.paintMatte, 0x2a2d31).box(0.05, 0.4, 0.05, 1.19, 0.54, z, 0.006).bar([1.19, 0.72, z], [0.5, 1.14, z], 0.022, 6);
    }
    for (let i = 0; i < 5; i++) b.light(0xffa21a, 0.35).box(0.025, 0.035, 0.09, 1.243, 0.42, mix(a + 0.2, c - 0.2, i / 4), 0.004);
    // extintor na caixa
    if (short) return;
    b.use(S.paint, 0xc3201a).box(0.24, 0.56, 0.24, 1.08, 0.98, len - 2.72, 0.05);
    b.use(S.paint, 0xf4f1ea).box(0.006, 0.12, 0.16, 1.203, 1.05, len - 2.72, 0);
  });
}
/** losango de inflamável e painel laranja com os números, nos dois lados e atrás */
function placards(b: Mb): void {
  const d = 0.36;
  const plate = (x: number, y: number, z: number, ry: number) => {
    b.at(x, y, z, () => {
      b.use(S.steel, 0xb9bec2).box(d * 0.7, d * 0.7, 0.012, -0.27, 0, 0, 0.003, 0, 0, Math.PI / 4).box(0.44, 0.33, 0.012, 0.22, 0, 0, 0.004);
      b.decal('risco', d, d, -0.27, 0, 0.0075).decal('onu', 0.42, 0.31, 0.22, 0, 0.0075);
    }, 0, ry);
  };
  const [l, q] = short ? [short.valve, short.valve + 1.05] : [2.62, 2.9];
  plate(1.262, 0.98, l, Math.PI / 2);
  plate(-1.225, 0.98, q, -Math.PI / 2);
  b.use(S.paintMatte, 0x2a2d31);
  for (const [s, z] of [[1, l - 0.22], [1, l + 0.28], [-1, q - 0.25], [-1, q + 0.25]]) b.bar([s * (s > 0 ? 1.24 : 1.2), 0.98, z], [s * 0.55, 1.2, z], 0.014, 6);
  if (short && !short.last) return;
  plate(0.3, 1.98, Z0 - 0.3, Math.PI);
  b.use(S.paintMatte, 0x2a2d31);
  for (const x of [0.08, 0.57]) b.bar([x, 1.94, Z0 - 0.29], [x, 1.94, Z0 - 0.05], 0.014, 6);
}

export function buildTank(len: number, kind: TankKind, base: Base | null = null, valve = 0): TrailerParts {
  newPlate();
  const root = new THREE.Group();
  const milk = kind === 'leite';
  const r = 0.5;
  const axles = base?.axles ?? [1.3, 0, -1.3];
  Z0 = base ? base.back + 0.28 : -1.86;
  short = base ? { valve, side: [1.75, len - 2.25], last: !base.tail } : null;
  const z1 = base ? base.front - 0.13 : len + 0.42;
  const glad: P3 = [0, 1.46, z1 + 0.3];
  root.add(
    part((b) => {
      if (base) base.draw(b);
      else {
        frame(b, -2.02, len + 0.5, 1.3, axles, r, 1.13, true, 1.3);
        kingpin(b, len, 1.14);
        rear(b, -2.12, 0.98);
      }
      cartPanel(b, glad);
      b.use(S.paintMatte, 0x2a2d31).both(() => b.bar([0.22, 1.42, z1 + 0.26], [0.4, 1.22, z1 + 0.04], 0.02, 6));
      shell(b, z1, milk);
      cradle(b, z1);
      sides(b, len);
      valves(b, milk);
    }, 36),
    part((b) => {
      top(b, z1, milk);
      if (!base?.tail) ladder(b);
      if (!base) hose(b, len);
      if (!milk) placards(b);
      // lanternas do alto
      b.both(() => b.light(K.red, 0.4).cyl(0.035, 0.03, 'z', 0.85, 3.0, Z0 - 0.1, 10, 0.006));
    }, 30, 0.06),
  );
  const wheels = rolling(root, axles, r, 0.52, 0.95, 24);
  const legs = landing(len - (base?.legs ?? 1.7), 1.3);
  root.add(legs);
  const low = airAxles(axles, r, base?.top ?? 0.97, 0.46);
  root.add(low.axle);
  root.userData.valve = short?.valve ?? VALVE[2];
  const load = new THREE.Group();
  root.add(load);
  return { root, load, wheels, legs, ...low, glad, tail: base?.tail, setLoad: () => undefined, bay: { hw: RX, z0: Z0, z1, top: HATCH, floor: HATCH }, hooks: [] };
}
