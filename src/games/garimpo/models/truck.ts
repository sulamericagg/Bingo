/* ============================================================
 *  GARIMPO — CAMINHÃO BASCULANTE 6×4 "bicudo" (desenho próprio, Bloop Máquinas).
 *  Capô e para-lamas varridos, cabine de teto redondo com para-brisa curvo e interior, tanque de
 *  alumínio, chaminé, caçamba de fundo arredondado com nervuras, tampa traseira que abre sozinha
 *  e pistão telescópico na frente. Pivôs da física em machines.ts: caçamba gira em (0, .42, −3.9).
 * ============================================================ */
import * as THREE from 'three';
import { newPlate } from '../../../3d/model/decals';
import { bonnet, bumper, wing } from '../../../3d/model/auto';
import { hull } from '../../../3d/model/hull';
import { clamp, mix, Mb, part, rpoly, rrect, type P2, type P3 } from '../../../3d/model/mb';
import { S } from '../../../3d/model/mats';
import { addHooks } from '../../../3d/model/rig';
import { Cockpit } from './cockpit';
import { aim, beacon, clod, heapMesh, K, lamp, louvers, pile, seam, seat, tailLamp } from '../../../3d/model/parts';

/** cano telescópico: a camisa fica no pino A; os estágios saem até o pino B */
export class TeleRam extends THREE.Group {
  private st: THREE.Object3D[] = [];
  constructor(r: number, private l0: number, n: number) {
    super();
    for (let i = 0; i < n; i++) {
      const q = r * (1 - (i / n) * 0.55);
      const g = part((b) => {
        if (i === 0) {
          b.use(S.paintMatte, K.char).lathe([[0, -0.05], [q, -0.05], [q, l0 - 0.06], [q * 1.12, l0 - 0.05], [q * 1.12, l0], [q * 0.8, l0]], 'y', 0, 0, 0, 20);
          b.use(S.iron, K.charD).cyl(q * 0.6, q * 3, 'x', 0, 0, 0, 14, 0.01);
        } else {
          b.use(S.chrome, K.chrome).lathe([[0, 0.02], [q, 0.02], [q, l0 - 0.03], [q * 1.07, l0 - 0.025], [q * 1.07, l0], [q * 0.7, l0]], 'y', 0, 0, 0, 18);
          if (i === n - 1) b.use(S.iron, K.charD).cyl(q * 1.1, q * 4.5, 'x', 0, l0, 0, 14, 0.008);
        }
      });
      this.st.push(g);
      this.add(g);
    }
  }
  set(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    aim(this, ax, ay, az, bx, by, bz);
    const e = Math.max(0, Math.hypot(bx - ax, by - ay, bz - az) - this.l0) / (this.st.length - 1);
    for (let i = 1; i < this.st.length; i++) this.st[i].position.y = e * i;
  }
}

export const TRUCK = {
  /** pistão: pino no chassi [y, z] e na caçamba [y, z] */
  ramA: [-0.16, -0.5],
  ramB: [0.05, 3.2],
  /** visual das rodas: dianteira simples, traseiras duplas um pouco para dentro */
  front: { w: 0.36, x: 1.07 },
  rear: { w: 0.52, x: 0.99 },
};
const CREAM = 0xf1e6cf;
const ORANGE = 0xe25a16;
const AX = [2.6, -1.35, -2.75];

/* ------------------------------ chassi ------------------------------ */
function chassis(b: Mb): void {
  b.mud = { y0: -0.75, y1: 0.35, k: 0.7 };
  b.use(S.paintMatte, K.charD);
  // longarinas em perfil U
  b.both(() => {
    b.box(0.03, 0.3, 7.5, 0.44, -0.27, -0.28, 0.006).box(0.11, 0.025, 7.5, 0.39, -0.125, -0.28, 0.006).box(0.11, 0.025, 7.5, 0.39, -0.415, -0.28, 0.006);
    // quadro auxiliar da caçamba e mancal da báscula
    b.box(0.09, 0.2, 3.5, 0.42, 0.0, -2.2, 0.012);
    b.plate(rpoly([[-4.05, -0.12, 0.02], [-3.62, -0.12, 0.02], [-3.76, 0.46, 0.09], [-4.02, 0.46, 0.09]], 0.05, 4), 0.05, 0.53, 0, 0, 0.01);
    b.fine(() => {
      b.use(S.steel, K.steel);
      for (let i = 0; i < 12; i++) b.cyl(0.018, 0.02, 'x', 0.462, i % 2 ? -0.2 : -0.34, -3.7 + i * 0.55, 6, 0.002);
      b.use(S.paintMatte, K.charD);
    });
  });
  for (const z of [-3.9, -3.1, -2.05, -0.75, 0.5, 1.7, 3.3]) b.box(0.86, 0.2, 0.1, 0, -0.27, z, 0.012);
  b.use(S.iron, K.steel).cyl(0.055, 1.25, 'x', 0, 0.42, -3.9, 16, 0.01);
  // eixos, diferenciais, cardã, molas
  for (const z of AX) {
    b.use(S.paintMatte, K.charD).cyl(z > 0 ? 0.06 : 0.1, 1.5, 'x', 0, -0.71, z, 14, 0.01);
    if (z < 0) b.ball(0.24, 0, -0.71, z, 16, 1, 1, 1.05).cyl(0.13, 0.3, 'z', 0, -0.69, z + 0.28, 14, 0.02);
    b.both(() => {
      // feixe de molas
      const n = b.lo ? 2 : 5;
      b.use(S.iron, 0x3a3c40);
      for (let i = 0; i < n; i++) {
        const L = 0.62 - i * 0.09;
        const y = -0.5 - i * 0.026;
        b.loft([-1, -0.5, 0, 0.5, 1].map((t) => rrect(0.62, y + 0.1 * t * t, 0.085, 0.022, 0.004, 1).map(([p, q]) => [p, q, z + t * L] as P3)));
      }
      b.use(S.steel, K.steel);
      b.fine(() => {
        for (const d of [-0.07, 0.07]) b.tube([[0.57, -0.72, z + d], [0.57, -0.46, z + d], [0.67, -0.46, z + d], [0.67, -0.72, z + d]], 0.011, 6, 2);
      });
    });
  }
  b.use(S.iron, 0x55585c).bar([0, -0.66, -0.95], [0, -0.42, 1.2], 0.05, 12).bar([0, -0.69, -2.35], [0, -0.69, -1.6], 0.045, 12);
  // motor aparecendo por baixo do capô
  b.use(S.iron, 0x4a4d50).box(0.6, 0.6, 1.2, 0, -0.1, 2.75, 0.05).box(0.42, 0.18, 0.9, 0, -0.48, 2.7, 0.05);
  // tanque de alumínio com cintas e degraus (lado do motorista)
  b.use([0.24, 0.95, 0, 0.05], 0xc8ccd0).cyl(0.31, 1.18, 'z', 0.86, -0.36, 0.86, 28, 0.03);
  b.use(S.iron, K.black);
  for (const z of [0.5, 1.2]) b.lathe([[0.312, -0.03], [0.325, -0.03], [0.325, 0.03], [0.312, 0.03]], 'z', 0.86, -0.36, z, 28);
  b.use(S.chrome, K.chrome).cyl(0.06, 0.05, 'y', 0.92, -0.045, 0.62, 16, 0.01);
  for (const [y, x] of [[-0.02, 1.02], [-0.42, 1.2]] as P2[]) stepPlate(b, x, y, 0.95, 0.24, 0.62);
  // lado direito: caixa de bateria xadrez e cilindros de ar
  b.use([0.36, 0.85, 0.1, 0.1], 0xb4b8bc).box(0.56, 0.52, 0.66, -0.88, -0.32, 1.12, 0.03);
  b.use(S.iron, K.black).box(0.02, 0.05, 0.2, -1.165, -0.2, 1.12, 0.006);
  stepPlate(b, -0.98, -0.04, 1.12, 0.36, 0.62);
  b.use(S.paintMatte, K.char).cyl(0.13, 0.72, 'z', -0.8, -0.24, 0.32, 18, 0.05).cyl(0.13, 0.72, 'z', -1.02, -0.44, 0.32, 18, 0.05);
  // para-lamas das rodas traseiras com apoio, e lameiras
  b.both(() => {
    b.use(S.paintMatte, K.char);
    wing(b, [[-0.6, -0.42], [-0.66, -0.12], [-0.86, 0.08], [-1.35, 0.14], [-2.05, 0.145], [-2.75, 0.14], [-3.22, 0.08], [-3.44, -0.12], [-3.52, -0.4]], [[0.7, 0], [0.95, 0.004], [1.18, 0], [1.24, -0.012], [1.26, -0.045]], { sub: 3, two: 0.012 });
    b.box(0.3, 0.04, 0.06, 0.58, 0.06, -1.35, 0.008).box(0.3, 0.04, 0.06, 0.58, 0.06, -2.75, 0.008);
    b.use(S.rubber, 0x1a1b1d).box(0.5, 0.52, 0.02, 0.99, -0.66, -3.55, 0.006, 0.05);
    b.decal('gearW', 0.22, 0.22, 0.99, -0.66, -3.567, Math.PI, 0.05);
  });
  // traseira: travessa, lanternas, para-choque baixo, placa
  b.use(S.paintMatte, K.charD).box(2.3, 0.2, 0.09, 0, -0.27, -4.05, 0.015);
  b.use(S.paint, CREAM).box(2.24, 0.12, 0.08, 0, -0.68, -4.02, 0.02);
  b.use(S.paintMatte, K.charD);
  b.both(() => {
    b.bar([0.7, -0.66, -4.0], [0.7, -0.3, -3.98], 0.03, 8);
    tailLamp(b, 0.94, -0.27, -4.11, 0.13, 0.12, K.red);
    tailLamp(b, 0.79, -0.27, -4.11, 0.1, 0.12, K.amber, 0.25);
    tailLamp(b, 0.67, -0.27, -4.11, 0.08, 0.12, 0xffffff, 0.15);
    b.decal('reflect', 0.95, 0.075, 0.6, -0.68, -4.061, Math.PI);
  });
  b.decal('plate', 0.46, 0.17, 0, -0.27, -4.097, Math.PI);
}
/** degrau de chapa xadrez */
function stepPlate(b: Mb, x: number, y: number, z: number, w: number, d: number): void {
  b.use([0.4, 0.8, 0.12, 0.2], 0xa4a8ac).box(w, 0.025, d, x, y, z, 0.006);
  b.fine(() => {
    const nx = Math.max(2, Math.round(w / 0.075));
    const nz = Math.round(d / 0.075);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.box(0.046, 0.005, 0.011, x - w / 2 + ((i + 0.5) * w) / nx, y + 0.0145, z - d / 2 + ((j + 0.5) * d) / nz, 0, 0, (i + j) % 2 ? 0.78 : -0.78);
  });
}

/* ------------------------------ frente ------------------------------ */
/** capô, para-lamas e faróis */
export function hood(b: Mb, color: number): void {
  b.mud = { y0: -0.7, y1: 0.15, k: 0.42 };
  b.use(S.paint, color);
  // capô: ombro largo na cabine, afina e desce até o nariz
  bonnet(b, {
    k: [
      [1.98, 0.86, 0.0, 1.13, 0.2, 0.05],
      [2.4, 0.81, 0.02, 1.1, 0.2, 0.055],
      [3.0, 0.7, 0.03, 1.02, 0.19, 0.055],
      [3.45, 0.61, 0.0, 0.92, 0.18, 0.05],
      [3.64, 0.575, -0.03, 0.85, 0.17, 0.045],
      [3.7, 0.55, -0.02, 0.8, 0.16, 0.04],
    ],
    bulge: [0.27, 0.045],
    lean: 0.05,
    n: 18,
    nose: 0.05,
  });
  // para-lamas dianteiros: um arco só, da frente até o degrau
  b.both(() => {
    b.use(S.paint, color);
    wing(
      b,
      [[3.43, -0.6], [3.485, -0.32], [3.42, -0.02], [3.18, 0.2], [2.78, 0.285], [2.4, 0.245], [2.05, 0.08], [1.85, -0.18], [1.77, -0.42], [1.75, -0.58]],
      b.lo ? [[0.5, 0.06], [1.0, 0.03], [1.27, -0.06], [1.28, -0.2]] : [[0.46, 0.05], [0.62, 0.052], [0.8, 0.045], [0.98, 0.028], [1.1, 0.004], [1.19, -0.032], [1.245, -0.08], [1.268, -0.135], [1.272, -0.19], [1.255, -0.205]],
      { two: 0.02, sub: 5 },
    );
    // farol grande em concha cromada no para-lama
    b.use(S.chrome, K.chrome).lathe([[0, -0.34], [0.05, -0.33], [0.1, -0.26], [0.14, -0.13], [0.155, 0.0], [0.15, 0.03]], 'z', 0.86, 0.12, 3.52, 24);
    lamp(b, 0.86, 0.12, 3.545, 0.135, { body: 0xcfd3d6 });
    lamp(b, 1.12, 0.03, 3.42, 0.05, { color: K.amber, k: 0.3, body: 0x333639 });
    // grade de ar e trinco do capô
    b.at(0, 0, 0, () => louvers(b, 0.765, 0.6, 2.62, 0.5, 0.24, 6, K.charD), 0, -0.165, 0);
    b.fine(() => {
      b.use(S.rubber, K.black).box(0.03, 0.11, 0.045, 0.855, 0.42, 2.18, 0.012);
      b.use(S.chrome, K.chrome).box(0.035, 0.03, 0.05, 0.86, 0.38, 2.18, 0.008);
    });
  });
}
function front(b: Mb): void {
  hood(b, ORANGE);
  // grade cromada em V com lâminas verticais
  const g: P2[] = rpoly([[-0.44, 0.0, 0.05], [0.44, 0.0, 0.05], [0.47, 0.6, 0.14], [-0.47, 0.6, 0.14]], 0.1, b.lo ? 2 : 6);
  b.at(0, 0, 3.735, () => {
    b.use(S.plastic, 0x0e0f10).face(g, 0.03, 0, 0, 0, 0);
    b.use(S.chrome, K.chrome);
    const o: P2[] = rpoly([[-0.5, -0.05, 0.07], [0.5, -0.05, 0.07], [0.53, 0.66, 0.18], [-0.53, 0.66, 0.18]], 0.1, b.lo ? 2 : 6);
    b.face(o, 0.07, 0, 0, 0.005, 0.012, [g.slice().reverse()]);
    const n = b.lo ? 6 : 13;
    for (let i = 0; i < n; i++) {
      const x = -0.4 + (i / (n - 1)) * 0.8;
      b.box(0.022, 0.56, 0.035, x, 0.3, 0.012 + 0.02 * (1 - (x / 0.45) ** 2), 0.007);
    }
    b.box(0.92, 0.035, 0.03, 0, 0.3, 0.036, 0.008);
    b.use(S.paint, ORANGE).cyl(0.105, 0.03, 'z', 0, 0.3, 0.055, 24, 0.008);
    b.use(S.chrome, K.chrome).lathe([[0.105, 0.0], [0.118, 0.0], [0.118, 0.022], [0.105, 0.028]], 'z', 0, 0.3, 0.05, 24);
    b.decal('gearW', 0.17, 0.17, 0, 0.3, 0.0715);
  });
  // para-choque de aço que abraça a frente
  b.use([0.2, 0.95, 0.12, 0.1], 0xd3d7da);
  bumper(b, 3.86, 1.25, [[-0.66, -0.03], [-0.64, 0.012], [-0.5, 0.03], [-0.38, 0.035], [-0.28, 0.028], [-0.245, 0.0], [-0.24, -0.04]], { bow: 0.07, wrap: 0.34 });
  b.both(() => {
    lamp(b, 0.72, -0.44, 3.885, 0.07, { sq: 1.5 });
  });
  b.use(S.paintMatte, K.charD).box(1.5, 0.16, 0.05, 0, -0.18, 3.7, 0.01);
  b.decal('plate', 0.42, 0.155, 0, -0.46, 3.9);
}

/* ------------------------------ cabine ------------------------------ */
const roofW = (v: THREE.Vector3) => {
  const k = Math.min(1, Math.abs(v.x) / 1.06);
  const y = v.y;
  // para-brisa e frente em arco; traseira levemente redonda; teto abaulado; vidros laterais inclinados
  if (v.z > 1.2) v.z -= 0.15 * k * k * k * Math.min(1, (v.z - 1.2) / 0.35);
  if (v.z < 0.55) v.z += 0.05 * k * k * k;
  if (y > 1.75) v.y -= 0.075 * k * k * Math.min(1, (y - 1.75) / 0.2);
  if (y > 1.05) v.x *= 1 - 0.085 * (y - 1.05) ** 1.15;
};
/** casca da cabine: portas, dobradiças, calhas e vidro */
export function snub(b: Mb, color: number): void {
  b.mud = { y0: -0.6, y1: 0.3, k: 0.5 };
  b.warp = roofW;
  const wy = 1.12;
  const door: P2[] = rpoly([[0.66, wy, 0.05], [1.83, wy, 0.06], [1.55, 1.85, 0.07], [0.66, 1.87, 0.08]], 0.07, 4);
  hull(b, {
    sil: rpoly([[0.32, -0.04, 0.06], [1.94, -0.04, 0.1], [2.03, 0.4, 0.4], [2.02, 1.1, 0.06], [1.62, 2.0, 0.16], [0.52, 2.07, 0.2], [0.3, 1.2, 0.5]], 0.1, b.lo ? 2 : 5),
    hw: 1.06,
    r: 0.13,
    t: 0.055,
    color: color,
    inner: 0x84786a,
    cz: 1.1,
    left: [door],
    right: [door],
    open: [
      { by: 'y', a: 1.17, b: 1.9, side: 'f', hx: 0.945 },
      { by: 'y', a: 1.18, b: 1.82, side: 'b', hx: 0.56 },
    ],
  });
  b.warp = null;
  b.both(() => {
    b.fine(() => {
      // emenda e dobradiças da porta, quebra-vento, maçaneta, calha
      b.warp = roofW;
      seam(b, 1.0635, 1, rpoly([[0.58, 0.06, 0.05], [1.88, 0.06, 0.12], [1.93, 0.5, 0.3], [1.83, 1.06, 0.06], [1.5, 1.92, 0.08], [0.58, 1.94, 0.08]], 0.07, 4), 0.016);
      b.use(S.rubber, K.black).bar([1.055, 1.14, 1.42], [1.055, 1.85, 1.37], 0.012, 6);
      b.warp = null;
      b.use(S.chrome, K.chrome);
      for (const y of [0.35, 0.86]) b.cyl(0.018, 0.1, 'y', 1.075, y, 1.905, 8, 0.004);
      b.box(0.03, 0.035, 0.17, 1.085, 0.98, 0.76, 0.012).box(0.012, 0.055, 0.2, 1.066, 0.98, 0.76, 0.005);
    });
  });
}
/** piso, painel, coluna e bancos */
export function snubInside(b: Mb): void {
  // interior: piso, painel, volante, bancos, câmbio
  b.use(S.rubber, 0x26282b).box(1.92, 0.05, 1.5, 0, 0.22, 1.12, 0.01);
  b.use(S.plastic, 0x2e2a28).box(1.9, 0.3, 0.32, 0, 0.98, 1.78, 0.09).box(1.86, 0.6, 0.12, 0, 0.6, 1.88, 0.03);
  // alça e alto-falante nas colunas
  b.both(() => {
    b.use(S.rubber, 0x1c1d1f).tube([[0.965, 1.3, 1.74], [0.93, 1.34, 1.7], [0.9, 1.6, 1.55], [0.925, 1.64, 1.56]], 0.013, 8, 3);
    b.fine(() => b.use(S.plastic, 0x2a2826).cyl(0.045, 0.012, 'z', 0.93, 1.13, 1.7, 18, 0.004));
  });
  // capela do painel (os mostradores são a tela viva do cockpit)
  b.use(S.plastic, 0x17181a).loft([[0.12, 1.1], [0.18, 1.19], [0.66, 1.19], [0.72, 1.1]].map(([x, y]) => [[x, 0.98, 1.62], [x, y, 1.66], [x, y - 0.02, 1.84], [x, 0.98, 1.84]] as P3[]), 30);
  b.use(S.plastic, 0x101214).box(0.3, 0.22, 0.04, -0.12, 1.22, 1.62, 0.018, 0.08, -0.3);
  b.bar([-0.12, 1.06, 1.68], [-0.12, 1.2, 1.64], 0.018, 8);
  b.use(S.plastic, 0x17181a).bar([0.42, 0.66, 1.74], [0.42, 1.04, 1.47], 0.035, 10);
  b.fine(() => {
    b.use(S.plastic, 0x0f1012);
    for (const x of [-0.44, -0.78, 0.84]) b.lathe([[0.03, 0], [0.055, 0.0], [0.058, 0.012], [0.048, 0.016], [0.044, 0.004], [0, 0.004]], 'z', x, 1.04, 1.61, 18);
    for (let i = 0; i < 5; i++) b.use(S.plastic, i % 2 ? 0xc8281e : 0x2e3136).box(0.035, 0.026, 0.02, -0.02 - i * 0.05, 0.93, 1.615, 0.004);
    b.use(S.steel, K.steel);
    for (const x of [0.28, 0.44, 0.58]) b.box(0.07, 0.12, 0.014, x, 0.42, 1.68, 0.004, -0.6);
  });
  seat(b, 0.42, 0.26, 0.78, { color: 0x6a3f26, w: 0.54 });
  seat(b, -0.42, 0.26, 0.78, { color: 0x6a3f26, w: 0.54 });
}
function cab(b: Mb): void {
  snub(b, ORANGE);
  b.both(() => {
    // alça comprida, degrau da porta e soleira
    b.use(S.chrome, K.chrome).tube([[1.065, 0.42, 0.45], [1.13, 0.45, 0.45], [1.13, 1.3, 0.44], [1.05, 1.34, 0.44]], 0.016, 8, 4);
    b.use(S.paint, CREAM).box(0.022, 0.09, 1.5, 1.066, 0.62, 1.16, 0.008);
    // espelho grande de braço duplo
    b.use(S.chrome, K.chrome);
    b.tube([[1.05, 1.66, 1.62], [1.3, 1.72, 1.86], [1.36, 1.7, 1.9]], 0.013, 7, 4).tube([[1.08, 1.08, 1.72], [1.32, 1.14, 1.88], [1.36, 1.2, 1.9]], 0.013, 7, 4);
    b.box(0.2, 0.46, 0.06, 1.36, 1.45, 1.92, 0.028);
    b.use([0.05, 1, 0, 0], 0xbfd4e2).box(0.17, 0.42, 0.006, 1.36, 1.45, 1.889, 0);
  });
  b.decals2('logo', 0.78, 0.39, 1.0625, 0.34, 1.2);
  // pala, luzes de teto, buzinas a ar, giroflex
  b.use(S.paint, CREAM);
  const nv = b.lo ? 5 : 14;
  b.surf(
    (u, v) => {
      const x = (u * 2 - 1) * 0.92;
      const k = Math.abs(x) / 1.06;
      return [x, 1.985 - 0.075 * k * k - v * 0.07, 1.69 - 0.15 * k * k * k + v * 0.2];
    },
    nv,
    3,
    { two: 0.018, crease: 50 },
  );
  for (let i = 0; i < 5; i++) {
    const x = -0.72 + i * 0.36;
    b.use(S.plastic, K.black).box(0.13, 0.035, 0.09, x, 2.055 - 0.07 * (x / 1.06) ** 2, 1.36, 0.012);
    b.light(K.amber, 0.35).box(0.1, 0.05, 0.05, x, 2.08 - 0.07 * (x / 1.06) ** 2, 1.375, 0.018);
  }
  b.fine(() => {
    b.use(S.chrome, K.chrome);
    for (const x of [0.2, -0.2]) b.lathe([[0, -0.3], [0.02, -0.3], [0.022, 0.05], [0.035, 0.14], [0.065, 0.2], [0.07, 0.21], [0.03, 0.12], [0, 0.1]], 'z', x, 2.12, 0.98, 14);
  });
  beacon(b, 0.62, 2.03, 0.72, 0.075);
  snubInside(b);
  // limpadores
  b.fine(() => {
    b.use(S.rubber, K.black);
    for (const x of [0.5, -0.28]) b.bar([x, 1.15, 2.055 - 0.02 * x * x], [x - 0.42, 1.36, 1.965 - 0.1 * Math.abs(x - 0.42) ** 3], 0.01, 5).bar([x, 1.12, 2.06], [x - 0.2, 1.255, 2.03], 0.013, 5);
  });
  // chaminé com protetor furado
  b.use(S.iron, 0x33363a).bar([-0.6, -0.4, 0.6], [-1.02, -0.3, 0.14], 0.055, 12).cyl(0.06, 0.5, 'y', -1.02, 0.0, 0.14, 16, 0);
  b.use(S.chrome, 0xd0d3d6).cyl(0.105, 1.25, 'y', -1.02, 0.85, 0.14, 22, 0.03);
  b.tube([[-1.02, 1.46, 0.14], [-1.02, 2.1, 0.14], [-1.02, 2.3, 0.12], [-1.02, 2.46, 0.0]], 0.055, 16, 5, false);
  b.use(S.rubber, 0x0b0b0c).cyl(0.05, 0.012, 'z', -1.02, 2.425, 0.035, 12, 0);
  b.fine(() => {
    b.use(S.rubber, 0x17181a);
    for (let i = 0; i < 9; i++) for (let j = -1; j < 2; j++) b.at(-1.02, 0.36 + i * 0.115, 0.14, () => b.box(0.045, 0.07, 0.008, 0, 0, 0.103, 0.003), 0, -Math.PI / 2 + j * 0.62);
  });
  // filtro de ar do lado do motorista
  b.use(S.chrome, 0xd0d3d6).cyl(0.15, 0.62, 'y', 1.0, 0.62, 0.13, 24, 0.03);
  b.use(S.plastic, K.black).lathe([[0.1, 0], [0.1, 0.1], [0.17, 0.12], [0.18, 0.2], [0.12, 0.27], [0, 0.28]], 'y', 1.0, 0.92, 0.13, 20);
}

/* ------------------------------ caçamba ------------------------------ */
const BL = 3.55;
const BH = 1.24;
const BWI = 1.2;
const BR = 0.46;
/** contorno em U (de +x em cima, pelo fundo, até −x); d = afastado para fora */
function uPath(d: number, n: number, top = BH): P2[] {
  const h: P2[] = [[BWI + d, top], [BWI + d, 0.95], [BWI + d, 0.06 + BR]];
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * Math.PI * 0.5;
    h.push([BWI - BR + Math.cos(a) * (BR + d), 0.06 + BR - Math.sin(a) * (BR + d)]);
  }
  h.push([0, 0.06 - d]);
  return [...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y] as P2)];
}
function bedMesh(b: Mb): void {
  const n = b.lo ? 2 : 6;
  b.mud = { y0: -0.05, y1: 0.7, k: 0.5 };
  const steel = [0.44, 0.55, 0.2, 0.34] as const;
  const shell = (d: number, flip: boolean, nz: number, wear?: (x: number, y: number, z: number) => number) => {
    const u = uPath(d, n);
    b.surf((p, q) => {
      const k = u[Math.round(p * (u.length - 1))];
      return [k[0], k[1], mix(0, BL, q)];
    }, u.length - 1, nz, { flip, crease: 40, wear });
  };
  b.use(S.paint, ORANGE);
  shell(0.03, true, b.lo ? 1 : 6, () => 0.12);
  b.mud = null;
  // por dentro: aço raspado
  b.use(steel, 0x8c8a86);
  shell(-0.02, false, b.lo ? 2 : 10);
  // nervuras em volta
  b.mud = { y0: -0.05, y1: 0.7, k: 0.5 };
  const rib = (z: number, w: number, h: number) => {
    const a = uPath(0.028, n, BH - 0.05);
    const o = uPath(0.028 + h, n, BH - 0.05);
    b.loft(a.map((p, i) => [[p[0], p[1], z - w], [o[i][0], o[i][1], z - w * 0.72], [o[i][0], o[i][1], z + w * 0.72], [p[0], p[1], z + w]] as P3[]), 40);
  };
  b.use(S.paint, ORANGE);
  for (const z of b.lo ? [0.1, 0.77, 1.42, 2.8, 3.45] : [0.1, 0.77, 1.42, 2.8, 3.45]) rib(z, 0.07, 0.065);
  // longarinas de baixo
  for (const s of [1, -1]) b.use(S.paintMatte, K.charD).box(0.1, 0.24, BL, s * 0.42, -0.1, BL / 2, 0.012);
  b.cyl(0.09, 1.05, 'x', 0, 0, 0, 16, 0.012);
  // borda de cima em tubo quadrado, com o alumínio raspado
  b.edge = 0.75;
  b.use([0.36, 0, 0.2, 0], ORANGE);
  for (const s of [1, -1]) b.box(0.13, 0.11, BL + 0.04, s * (BWI + 0.015), BH + 0.02, BL / 2, 0.022);
  b.edge = 0.42;
  // cabeceira: chapa com reforços e aba por cima da cabine
  const u = uPath(0.03, n);
  const hb: P2[] = [...u.slice().reverse(), [BWI + 0.03, 1.4], [0.98, 1.78], [-0.98, 1.78], [-BWI - 0.03, 1.4]];
  b.use(S.paint, ORANGE).face(hb, 0.05, 0, 0, BL, 0.01);
  b.use(steel, 0x8c8a86).face(hb.map(([x, y]) => [x * 0.96, y * 0.96 + 0.04] as P2), 0.012, 0, 0, BL - 0.034, 0);
  b.use(S.paint, ORANGE);
  for (const x of [-0.7, -0.24, 0.24, 0.7]) b.box(0.09, 1.55, 0.07, x, 0.95, BL + 0.05, 0.016);
  b.box(2.2, 0.09, 0.075, 0, 1.3, BL + 0.052, 0.018);
  // aba
  b.loft([[BL - 0.02, 1.78, 0.98], [BL + 0.35, 1.83, 0.93], [BL + 0.78, 1.86, 0.86]].map(([z, y, w]) => [[w, y - 0.022, z], [w, y + 0.022, z], [0, y + 0.05, z], [-w, y + 0.022, z], [-w, y - 0.022, z], [0, y + 0.006, z]] as P3[]), 30);
  b.box(1.76, 0.07, 0.05, 0, 1.87, BL + 0.78, 0.014);
  for (const x of [-0.7, 0, 0.7]) b.box(0.05, 0.05, 0.74, x, 1.875, BL + 0.38, 0.01, -0.09);
  // letreiro e faixas
  b.mud = null;
  for (const s of [1, -1]) b.decal('logoWideW', 1.24, 0.207, s * (BWI + 0.0315), 0.86, 2.11, (s * Math.PI) / 2).decal('num1', 0.42, 0.42, s * (BWI + 0.0315), 0.82, 0.435, (s * Math.PI) / 2);
  for (const s of [1, -1]) for (const z of [0.435, 1.105, 1.9, 2.4, 3.115]) b.decal('reflect', 0.42, 0.045, s * (BWI + 0.0815), BH + 0.02, z, (s * Math.PI) / 2);
  // terra seca nos cantos do fundo
  b.fine(() => {
    b.use(S.soil, K.soil);
    let q = 5;
    const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) clod(b, (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.35), 0.1 + r() * 0.03, 0.3 + r() * 3.1, 0.02 + r() * 0.035, r() * 9);
  });
}
function gateMesh(b: Mb): void {
  // origem = dobradiça de cima
  const n = b.lo ? 2 : 6;
  const u = uPath(0.025, n).map(([x, y]) => [x, y - BH] as P2);
  b.mud = { y0: -1.2, y1: -0.5, k: 0.5 };
  b.use(S.paint, ORANGE).face(u.slice().reverse(), 0.05, 0, 0, -0.045, 0.012);
  for (const x of [-0.78, -0.26, 0.26, 0.78]) b.box(0.08, 1.0, 0.06, x, -0.6, -0.09, 0.016);
  b.box(2.36, 0.1, 0.08, 0, -0.08, -0.09, 0.02).box(1.7, 0.09, 0.07, 0, -1.08, -0.09, 0.018);
  b.both(() => {
    b.use(S.iron, K.charD).plate(rpoly([[-0.13, -0.12, 0.02], [0.05, -0.12, 0.02], [0.05, 0.07, 0.05], [-0.06, 0.09, 0.05]], 0.03, 3), 0.05, 1.12, 0, 0, 0.008);
    b.use(S.steel, K.steel).cyl(0.032, 0.3, 'x', 1.18, 0.035, 0, 14, 0.006);
    b.use(S.iron, K.red).tube([[0.92, -1.1, -0.1], [0.92, -1.2, -0.1], [0.92, -1.23, -0.03]], 0.022, 8, 3);
  });
  b.mud = null;
  b.decal('hazard', 1.6, 0.075, 0, -1.08, -0.1265, Math.PI);
}
const HT = 0.94;
const HL = 1.66;
export function buildTruck(): { body: THREE.Group; bed: THREE.Group; gate: THREE.Object3D; heap: THREE.Object3D; ram: TeleRam; cockpit: Cockpit } {
  newPlate();
  const body = new THREE.Group();
  body.add(part(chassis, 34), part((b) => (front(b), cab(b)), 34));
  const bed = new THREE.Group();
  bed.position.set(0, 0.42, -3.9);
  bed.add(part(bedMesh, 34));
  const gate = part(gateMesh, 34);
  gate.position.set(0, BH, 0);
  bed.add(gate);
  const heap = heapMesh((b) => {
    const lp = rrect(0, 0, (BWI - 0.03) * 2, HL * 2, 0.16, b.lo ? 2 : 5).map(([x, z]) => [x, 0, z] as P3);
    pile(b, lp, 0.62, { seed: 3, skirt: 0.3, taper: 0.9, clods: 150, size: 0.1 });
  });
  bed.add(heap);
  body.add(bed);
  addHooks(body, [[0.36, -0.44, 3.97], [-0.36, -0.44, 3.97]], [[0.3, -0.36, -4.16], [-0.3, -0.36, -4.16]], 1.15);
  const ram = new TeleRam(0.13, 0.66, 6);
  body.add(ram);
  const cockpit = new Cockpit(body, {
    eye: [0.42, 1.52, 0.9],
    pitch: 0.2,
    yaw: -0.02,
    mirror: { at: [1.35, 1.45, 1.865], w: 0.15, h: 0.385, ry: Math.PI + 0.3, from: [1.62, 1.52, 1.75], out: -0.1, fov: 46 },
    wheel: { at: [0.42, 1.1, 1.42], r: 0.23, rx: 0.72, turn: 5 },
    lever: { at: [0.02, 0.5, 1.28], h: 0.44, color: 0xb3261a },
    dash: { at: [0.42, 1.09, 1.638], w: 0.46, h: 0.17, rx: -0.2 },
    screen: { at: [-0.113, 1.222, 1.5975], w: 0.265, h: 0.185, rx: -0.08, ry: Math.PI - 0.3 },
  });
  return { body, bed, gate, heap, ram, cockpit };
}
/** carga da caçamba: o nível sobe pelas paredes redondas; pouca terra vira um montinho junto da cabeceira */
export function poseTruckHeap(heap: THREE.Object3D, f: number): void {
  heap.visible = f > 0.004;
  const k = Math.sqrt(clamp(f, 0, 1.08));
  const L = 0.1 + (HT - 0.1) * k;
  const c = 0.06 + BR;
  const hw = L >= c ? BWI : BWI - BR + Math.sqrt(Math.max(0, BR * BR - (c - L) ** 2));
  const hz = HL * (0.5 + 0.5 * k);
  heap.scale.set((hw - 0.02) / (BWI - 0.03), 0.45 + 0.55 * k, hz / HL);
  heap.position.set(0, L, BL - 0.06 - hz);
}
