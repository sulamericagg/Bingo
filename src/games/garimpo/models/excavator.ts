/* ============================================================
 *  GARIMPO — ESCAVADEIRA hidráulica de esteiras (desenho próprio, "Bloop Máquinas").
 *  Pivôs e medidas são os da física (machines.ts): casa gira em y; lança em (0, .95, 1.2);
 *  braço em z = boomL; caçamba em z = armL; ponta dos dentes em `tip`.
 *  A boca da caçamba abre para −y (é para lá que ela derrama) e o casco fica do lado +y.
 *  A caçamba é movida por balancim + tirante de verdade: ver linkBucket().
 * ============================================================ */
import * as THREE from 'three';
import { hull } from '../../../3d/model/hull';
import { mix, Mb, part, rpoly, rrect, spl, type P2, type P3 } from '../../../3d/model/mb';
import { S } from '../../../3d/model/mats';
import { addHooks } from '../../../3d/model/rig';
import { Cockpit } from './cockpit';
import { aim, beacon, heapMesh, K, lamp, louvers, mirror, mound, rail, Ram, seam, seat, Track, trackFrame, type TrackSpec } from '../../../3d/model/parts';

export interface ExcavatorParts {
  body: THREE.Object3D;
  house: THREE.Group;
  boom: THREE.Group;
  arm: THREE.Group;
  bucket: THREE.Group;
  tip: THREE.Object3D;
  heap: THREE.Object3D;
  cylBoom: Ram;
  cylArm: Ram;
  cylBucket: Ram;
  track: Track;
  /** balancim e tirante da caçamba */
  rocker: THREE.Object3D;
  link: THREE.Object3D;
  cockpit: Cockpit;
}
export const EXC = {
  boomL: 4.6,
  armL: 2.7,
  bucketL: 1.15,
  /** pinos dos pistões [y, z]: lança (casa → lança), braço (lança → braço), caçamba (braço → balancim) */
  boomPin: [[0.42, 1.72], [0.6, 1.65]],
  armPin: [[1.17, 1.72], [0.46, -0.32]],
  bucketPin: [0.47, 0.42],
  /** quatro barras: pino do balancim no braço, comprimentos, pino do tirante na caçamba */
  rock: [0.02, 2.7 - 0.46],
  rockL: 0.5,
  linkL: 0.46,
  earPin: [0.3, -0.1],
};
const TRK: TrackSpec = { gauge: 1.15, len: 3.6, y: -0.6, h: 0.84, w: 0.6, grouser: 3, color: K.charD };
const BW = 1.3;

/** posição do pino entre balancim e tirante (referencial do braço: [y, z]) */
export function linkBucket(p: ExcavatorParts, bucketA: number): [number, number] {
  const c = Math.cos(bucketA);
  const s = Math.sin(bucketA);
  const [ey, ez] = EXC.earPin;
  const by = ey * c - ez * s;
  const bz = EXC.armL + ey * s + ez * c;
  const [ry, rz] = EXC.rock;
  const dy = by - ry;
  const dz = bz - rz;
  const d = Math.max(0.06, Math.min(EXC.rockL + EXC.linkL - 0.004, Math.hypot(dy, dz)));
  const a = (EXC.rockL ** 2 - EXC.linkL ** 2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, EXC.rockL ** 2 - a * a));
  const uy = dy / d;
  const uz = dz / d;
  // das duas soluções, a do lado do pistão (+y do braço / para trás)
  const y1 = ry + uy * a + uz * h;
  const z1 = rz + uz * a - uy * h;
  aim(p.rocker, 0, ry, rz, 0, y1, z1);
  aim(p.link, 0, y1, z1, 0, by, bz);
  return [y1, z1];
}

function undercarriage(b: Mb): void {
  b.mud = { y0: -1.0, y1: 0.1, k: 0.85 };
  trackFrame(b, TRK);
  // quadro em X: miolo e quatro pernas até as longarinas
  b.use(S.paintMatte, K.char);
  b.cyl(0.72, 0.3, 'y', 0, -0.42, 0, 26, 0.05);
  b.both(() => {
    for (const s of [1, -1])
      b.loft(
        [0, 1].map((k) => {
          const x = k ? 0.98 : 0.35;
          const z = s * (k ? 1.05 : 0.4);
          const h = k ? 0.13 : 0.19;
          const w = k ? 0.3 : 0.34;
          const y = k ? -0.55 : -0.44;
          return rrect(0, 0, w * 2, h * 2, 0.05, 2).map(([a, c]) => [x, y + c, z + a] as P3);
        }),
        30,
      );
  });
  b.box(0.7, 0.24, 1.5, 0, -0.46, 0, 0.05);
  // rolamento de giro com parafusos
  b.use(S.iron, 0x55595e).cyl(0.88, 0.12, 'y', 0, -0.2, 0, 34, 0.015);
  b.use(S.worn, 0x9a9ea3).cyl(0.8, 0.1, 'y', 0, -0.1, 0, 34, 0);
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      b.cyl(0.02, 0.035, 'y', Math.cos(a) * 0.84, -0.13, Math.sin(a) * 0.84, 6, 0);
    }
  });
}

/** contorno em planta do contrapeso: traseira em arco */
function rearArc(hw: number, z0: number, z1: number): P2[] {
  const out: P2[] = [[hw, z0]];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    const x = -t * (hw - 0.02);
    out.push([x, z1 + Math.pow(Math.abs(t), 3.2) * 0.42]);
  }
  out.push([-hw, z0]);
  return out;
}

function cab(b: Mb): void {
  b.at(0.74, 0, 0.44, () => {
    const sil = rpoly([[-0.74, 0.16, 0.05], [0.66, 0.16, 0.1], [0.74, 0.62, 0.3], [0.73, 1.3, 0.4], [0.58, 2.33, 0.13], [-0.62, 2.37, 0.12], [-0.76, 1.1, 0.4]], 0.1, 5);
    const door: P2[] = rpoly([[-0.2, 0.98], [0.65, 0.98], [0.53, 2.2], [-0.2, 2.21]], 0.07, 4);
    const quarter: P2[] = rpoly([[-0.62, 1.12], [-0.3, 1.12], [-0.3, 2.18], [-0.56, 2.18]], 0.08, 4);
    const lower: P2[] = rpoly([[0.2, 0.42], [0.62, 0.42], [0.66, 0.88], [0.2, 0.88]], 0.07, 3);
    hull(b, {
      sil,
      hw: 0.47,
      r: 0.075,
      color: K.yellow,
      t: 0.055,
      cz: 0,
      inner: 0x6c706f,
      left: b.lo ? [door, quarter] : [door, quarter, lower],
      right: [rpoly([[-0.6, 1.02], [0.65, 1.02], [0.52, 2.2], [-0.56, 2.21]], 0.1, 4)],
      open: [
        { by: 'y', a: 1.0, b: 2.22, side: 'f', hx: 0.405 },
        { by: 'y', a: 0.36, b: 0.95, side: 'f', hx: 0.395 },
        { by: 'y', a: 1.2, b: 2.14, side: 'b', hx: 0.34 },
        { by: 'z', a: -0.35, b: 0.3, side: 't', hx: 0.28 },
      ],
    });
    // forro escuro da parte baixa da porta, piso e base
    b.use(S.rubber, 0x26282b).box(0.82, 0.04, 1.32, 0, 0.23, 0, 0.01);
    // banco com consoles e manetes
    seat(b, 0, 0.25, -0.14, { arms: true, sticks: false });
    // consoles dos manetes, um de cada lado do banco
    b.use(S.plastic, 0x2c2f34);
    for (const s of [1, -1]) {
      b.box(0.13, 0.1, 0.5, s * 0.28, 0.67, 0.1, 0.03).box(0.12, 0.07, 0.17, s * 0.28, 0.69, 0.28, 0.025);
      b.fine(() => {
        for (let i = 0; i < 4; i++) b.use(S.plastic, [0xc8281e, 0x3a3e44, 0x37b05a, 0x3a3e44][i]).box(0.018, 0.012, 0.018, s * 0.28 + ((i % 2) - 0.5) * 0.04, 0.726, 0.04 + Math.floor(i / 2) * 0.05, 0.003);
        b.use(S.plastic, 0x2c2f34);
      });
    }
    // pedais de translação
    b.fine(() => {
      b.use(S.iron, K.black);
      for (const s of [0.07, -0.07]) b.bar([s, 0.26, 0.4], [s, 0.72, 0.5], 0.012, 6).box(0.09, 0.02, 0.16, s, 0.3, 0.46, 0.006, -0.4);
    });
    // monitor na coluna da direita
    b.use(S.plastic, K.black).box(0.27, 0.2, 0.035, -0.26, 1.16, 0.5, 0.014, 0, -0.46);
    b.bar([-0.3, 0.9, 0.6], [-0.27, 1.1, 0.53], 0.016, 6);
    b.fine(() => {
      // porta: emendas, dobradiças, maçaneta; limpador; apoios de mão
      seam(b, 0.4745, 1, rpoly([[-0.24, 0.24], [0.62, 0.24], [0.7, 0.62], [0.69, 1.2], [0.54, 2.24], [-0.24, 2.26]], 0.07, 3), 0.014);
      b.use(S.iron, K.black);
      for (const y of [0.5, 1.02, 1.9]) b.cyl(0.018, 0.11, 'y', 0.482, y, -0.255, 8, 0.004);
      b.box(0.03, 0.05, 0.16, 0.488, 0.92, 0.42, 0.012);
      rail(b, [[0.47, 1.0, 0.69], [0.53, 1.02, 0.7], [0.53, 1.6, 0.62], [0.47, 1.62, 0.6]], 0.013, K.black);
      b.use(S.rubber, K.black).bar([-0.3, 1.0, 0.765], [0.16, 1.74, 0.69], 0.011, 5).bar([0.0, 1.66, 0.705], [0.3, 1.72, 0.695], 0.009, 5);
    });
    // teto: faróis e giroflex
    lamp(b, 0.3, 2.42, 0.52, 0.055);
    lamp(b, -0.3, 2.42, 0.52, 0.055);
    beacon(b, 0.18, 2.365, -0.48, 0.055);
  });
}

function house(b: Mb): void {
  b.mud = { y0: -0.3, y1: 0.5, k: 0.4 };
  // mesa
  b.use(S.paintMatte, K.char).plan(rpoly([[1.2, 0.98], [-1.2, 0.98], [-1.2, -1.9], [1.2, -1.9]], 0.08, 3), 0.15, 0, 0.02, 0, 0.03);
  b.cyl(0.74, 0.1, 'y', 0, -0.08, 0, 28, 0);
  // contrapeso fundido, traseira em arco, friso e olhais
  b.use(S.paintMatte, K.char);
  b.plan(rearArc(1.25, -1.72, -2.46), 0.62, 0, 0.35, 0, 0.09);
  b.plan(rearArc(1.21, -1.72, -2.42), 0.36, 0, 0.82, 0, 0.1);
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (const s of [0.6, -0.6]) b.tube([[s - 0.07, 0.98, -1.98], [s - 0.05, 1.08, -1.98], [s + 0.05, 1.08, -1.98], [s + 0.07, 0.98, -1.98]], 0.016, 7, 3);
  });
  b.decal('logoWideW', 1.5, 0.25, 0, 0.84, -2.432, Math.PI);
  b.decal('reflect', 1.3, 0.09, 0, 0.18, -2.468, Math.PI);
  // casa do motor: laterais, capô com aletas, portas
  b.use(S.paint, K.yellow);
  b.box(2.4, 0.78, 1.42, 0, 0.5, -1.02, 0.07);
  b.box(2.28, 0.2, 1.36, 0, 0.96, -1.02, 0.09);
  b.box(1.5, 0.12, 0.95, -0.22, 1.08, -1.08, 0.05);
  louvers(b, 1.196, 0.56, -1.4, 0.42, 0.42, 9, K.char);
  b.at(0, 0, 0, () => louvers(b, 1.196, 0.56, 1.4, 0.42, 0.42, 9, K.char), 0, Math.PI, 0);
  b.fine(() => {
    // grade do capô
    b.use(S.plastic, 0x101113).box(0.9, 0.01, 0.5, -0.22, 1.141, -1.12, 0);
    b.use(S.paintMatte, K.char);
    for (let i = 0; i < 9; i++) b.box(0.88, 0.022, 0.03, -0.22, 1.15, -1.34 + i * 0.055, 0.004);
    for (const s of [1, -1]) {
      seam(b, s * 1.2025, s, rpoly([[-1.14, 0.2], [-0.42, 0.2], [-0.42, 0.82], [-1.14, 0.82]], 0.04, 2));
      b.use(S.iron, K.black).box(0.03, 0.05, 0.14, s * 1.206, 0.74, -0.52, 0.01);
      b.use(S.steel, K.steel);
      for (const y of [0.32, 0.7]) b.cyl(0.014, 0.09, 'y', s * 1.206, y, -1.15, 7, 0);
    }
  });
  // escapamento e pré-filtro
  b.use(S.iron, 0x3a3b3d).cyl(0.075, 0.34, 'y', -0.72, 1.26, -1.42, 14, 0.01);
  b.use(S.chrome, 0xc9ccd0).tube([[-0.72, 1.36, -1.42], [-0.72, 1.6, -1.42], [-0.72, 1.74, -1.45], [-0.72, 1.82, -1.55]], 0.05, 12, 5, false);
  b.use(S.rubber, 0x0c0c0d).cyl(0.044, 0.01, 'z', -0.72, 1.815, -1.538, 10, 0);
  b.use(S.plastic, K.black).lathe([[0.05, 0], [0.05, 0.12], [0.11, 0.14], [0.12, 0.27], [0.09, 0.31], [0, 0.33]], 'y', 0.26, 1.1, -1.42, 14);
  // lado direito: tanque e caixa de ferramentas em degraus antiderrapantes
  b.use(S.paint, K.yellow);
  b.box(0.76, 0.66, 0.62, -0.8, 0.42, -0.02, 0.06);
  b.box(0.76, 0.4, 0.66, -0.8, 0.29, 0.62, 0.06);
  b.use(S.rubber, K.charD).box(0.66, 0.02, 0.5, -0.8, 0.755, -0.02, 0.004).box(0.66, 0.02, 0.54, -0.8, 0.495, 0.62, 0.004);
  b.fine(() => {
    b.use(S.steel, K.steel);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) b.cyl(0.018, 0.012, 'y', -1.05 + i * 0.125, 0.77, -0.2 + j * 0.12, 6, 0).cyl(0.018, 0.012, 'y', -1.05 + i * 0.125, 0.51, 0.42 + j * 0.13, 6, 0);
    seam(b, -1.1825, -1, rpoly([[0.36, 0.16], [0.88, 0.16], [0.88, 0.43], [0.36, 0.43]], 0.03, 2));
    b.use(S.iron, K.black).box(0.03, 0.04, 0.12, -1.186, 0.3, 0.62, 0.01);
    b.use(S.chrome, K.chrome).cyl(0.055, 0.05, 'y', -0.62, 0.77, -0.22, 14, 0.01);
    b.decal('warn', 0.16, 0.16, -1.184, 0.58, 0.02, -Math.PI / 2);
  });
  rail(b, [[-1.13, 0.75, -0.26], [-1.15, 1.28, -0.26], [-1.15, 1.3, -0.1], [-1.15, 1.3, 0.24], [-1.15, 1.02, 0.7], [-1.15, 0.94, 0.88], [-1.13, 0.48, 0.9]], 0.02, K.charD);
  rail(b, [[-1.15, 1.3, -0.3], [-1.15, 1.42, -0.5], [-1.15, 1.44, -1.5], [-1.13, 1.05, -1.62]], 0.02, K.charD);
  b.fine(() => rail(b, [[-1.14, 1.04, -0.95], [-1.15, 1.42, -0.95]], 0.016, K.charD));
  lamp(b, -0.8, 0.62, 0.95, 0.06, { rx: 0 });
  mirror(b, [-1.12, 1.0, 0.7], [-0.14, 0.34, 0.14], 0.17, 0.27);
  mirror(b, [1.2, 1.72, 0.98], [0.15, 0.12, 0.06], 0.17, 0.28);
  // torre da lança: duas chapas com os pinos da lança e dos pistões
  b.use(S.paintMatte, K.char);
  const tower: P2[] = rpoly([[0.35, 0.05, 0.02], [1.9, 0.05, 0.06], [1.9, 0.5, 0.18], [1.55, 0.74, 0.12], [1.42, 1.1, 0.16], [1.02, 1.14, 0.16], [0.35, 0.42, 0.05]], 0.1, 4);
  for (const x of [0.25, -0.25]) b.plate(tower, 0.07, x, 0, 0, 0.016);
  b.box(0.46, 0.09, 1.25, 0, 0.12, 0.95, 0.02);
  b.box(0.46, 0.5, 0.07, 0, 0.3, 0.42, 0.02);
  b.use(S.iron, K.charD);
  b.cyl(0.115, 0.68, 'x', 0, 0.95, 1.2, 20, 0.02);
  b.cyl(0.09, 1.1, 'x', 0, EXC.boomPin[0][0], EXC.boomPin[0][1], 18, 0.015);
  b.use(S.chrome, K.steel);
  b.cyl(0.06, 0.72, 'x', 0, 0.95, 1.2, 14, 0.01).cyl(0.05, 1.14, 'x', 0, EXC.boomPin[0][0], EXC.boomPin[0][1], 14, 0.01);
  // mangueiras da casa para a lança
  b.fine(() => {
    b.use(S.rubber, K.black);
    for (let i = 0; i < 4; i++) {
      const x = -0.12 + i * 0.08;
      b.tube([[x, 0.75, 0.5], [x, 1.2, 0.62], [x, 1.42, 1.0], [x, 1.45, 1.25]], 0.021, 7, 6);
    }
  });
  cab(b);
  b.decals2('logo', 0.62, 0.31, 1.204, 0.56, -0.79);
}

/** caixa de chapa: duas laterais recuadas + mesas de cima e de baixo que sobram para fora (como solda) */
function boxBeam(b: Mb, top: P2[], bot: P2[], w: number, color: number): void {
  b.use(S.paint, color);
  const poly = [...top, ...bot.slice().reverse()];
  b.plate(poly, w, 0, 0, 0, 0.022);
  // mesas: tiras de chapa acompanhando as curvas
  const strip = (c: P2[], up: number) => {
    const n = c.length;
    const th = 0.018;
    const hw = w / 2 + 0.026;
    const nor = c.map((_, i) => {
      const a = c[Math.max(0, i - 1)];
      const d = c[Math.min(n - 1, i + 1)];
      const l = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1;
      return [(-(d[1] - a[1]) / l) * up, ((d[0] - a[0]) / l) * up] as P2;
    });
    b.loft(
      c.map((p, i) => {
        const q = nor[i];
        const o = (k: number, x: number): P3 => [x, p[1] + q[1] * k, p[0] + q[0] * k];
        return [o(-0.004, hw), o(th, hw), o(th, -hw), o(-0.004, -hw)];
      }),
      30,
    );
  };
  strip(top, 1);
  strip(bot, -1);
}

function boomMesh(b: Mb): void {
  const L = EXC.boomL;
  b.mud = { y0: -1.6, y1: -0.6, k: 0.2 };
  const sub = b.lo ? 2 : 5;
  const top = spl([[-0.16, 0.12], [0.35, 0.47], [1.0, 0.88], [1.72, 1.06], [2.5, 0.93], [3.6, 0.5], [L + 0.12, 0.19]], sub);
  const bot = spl([[-0.12, -0.17], [0.4, 0.02], [1.0, 0.3], [1.72, 0.46], [2.5, 0.4], [3.6, 0.12], [L + 0.14, -0.17]], sub);
  boxBeam(b, top, bot, 0.38, K.yellow);
  // mancais das pontas
  b.use(S.iron, K.charD);
  b.cyl(0.2, 0.42, 'x', 0, 0, 0, 22, 0.02).cyl(0.17, 0.44, 'x', 0, 0, L, 22, 0.02);
  b.use(S.iron, K.char).cyl(0.1, 0.62, 'x', 0, 0, L, 18, 0.014);
  b.use(S.chrome, K.steel).cyl(0.055, 0.66, 'x', 0, 0, L, 14, 0.01);
  // pino dos pistões da lança (atravessa) com reforço redondo
  const [py, pz] = EXC.boomPin[1];
  b.use(S.paint, K.yellowD).cyl(0.17, 0.44, 'x', 0, py, pz, 22, 0.02);
  b.use(S.iron, K.charD).cyl(0.085, 1.0, 'x', 0, py, pz, 18, 0.012);
  // orelhas do pistão do braço, em cima
  const [ay, az] = EXC.armPin[0];
  b.use(S.paint, K.yellow);
  for (const x of [0.13, -0.13]) b.plate(rpoly([[az - 0.34, ay - 0.16, 0.02], [az + 0.36, ay - 0.18, 0.02], [az + 0.1, ay + 0.1, 0.09], [az - 0.1, ay + 0.1, 0.09]], 0.08, 4), 0.05, x, 0, 0, 0.012);
  b.use(S.iron, K.charD).cyl(0.06, 0.4, 'x', 0, ay, az, 14, 0.01);
  // garfo da ponta que abraça o braço
  b.use(S.paint, K.yellow);
  for (const x of [0.235, -0.235]) b.plate(rpoly([[L - 0.95, 0.02, 0.05], [L - 0.95, 0.3, 0.05], [L + 0.05, 0.2, 0.17], [L + 0.19, 0, 0.17], [L + 0.05, -0.19, 0.17]], 0.1, 4), 0.045, x, 0, 0, 0.012);
  b.fine(() => {
    // linhas hidráulicas de aço nas laterais, com braçadeiras, e mangueiras no pé e na ponta
    for (const s of [1, -1])
      for (let k = 0; k < 2; k++) {
        const x = s * (0.2 + k * 0.0) + s * 0.022;
        const off = 0.1 + k * 0.06;
        const pt = (i: number): P3 => {
          const p = top[Math.min(top.length - 1, i)];
          return [x, p[1] - off, p[0]];
        };
        b.use(S.steel, 0xb6babf).tube([pt(6), pt(9), pt(12), pt(15), pt(18), pt(21), pt(24), pt(27)], 0.017, 7, 2);
      }
    b.use(S.iron, K.black);
    for (const i of [8, 14, 20, 26]) for (const s of [1, -1]) b.box(0.03, 0.15, 0.05, s * 0.222, top[i][1] - 0.13, top[i][0], 0.008);
    b.use(S.rubber, K.black);
    for (const s of [1, -1]) {
      b.tube([[s * 0.222, top[27][1] - 0.1, top[27][0]], [s * 0.3, 0.42, L - 0.25], [s * 0.24, 0.52, L + 0.05], [s * 0.15, 0.4, L + 0.28]], 0.02, 7, 5);
      b.tube([[s * 0.222, top[6][1] - 0.1, top[6][0]], [s * 0.16, 0.5, 0.05], [s * 0.1, 0.5, 0.02]], 0.02, 7, 5);
    }
  });
  // farol de trabalho na lança
  lamp(b, 0.27, 0.93, 2.35, 0.06, { rx: 0.35 });
  b.use(S.iron, K.black).box(0.1, 0.03, 0.05, 0.22, 0.87, 2.3, 0.006);
  b.decals2('logoWide', 1.32, 0.22, 0.1935, 0.62, 2.78, 0);
}

function armMesh(b: Mb): void {
  const A = EXC.armL;
  const [ly, lz] = EXC.armPin[1];
  b.mud = { y0: -0.6, y1: -0.05, k: 0.25 };
  const top: P2[] = [[lz - 0.1, ly + 0.05], [lz + 0.06, ly + 0.12], [-0.05, 0.5], ...spl([[0.2, 0.44], [0.9, 0.34], [1.8, 0.24], [A + 0.02, 0.135]], b.lo ? 1 : 3)];
  const bot: P2[] = [[lz - 0.12, ly - 0.08], [-0.24, 0.0], [-0.16, -0.18], ...spl([[0.1, -0.24], [0.9, -0.2], [1.8, -0.16], [A + 0.03, -0.13]], b.lo ? 1 : 3)];
  boxBeam(b, top, bot, 0.31, K.yellow);
  b.use(S.iron, K.charD);
  b.cyl(0.15, 0.35, 'x', 0, 0, 0, 20, 0.015).cyl(0.135, 0.34, 'x', 0, 0, A, 20, 0.015);
  b.cyl(0.1, 0.4, 'x', 0, ly, lz, 16, 0.012);
  b.use(S.chrome, K.steel).cyl(0.05, 0.44, 'x', 0, ly, lz, 12, 0.008).cyl(0.05, 0.62, 'x', 0, 0, A, 14, 0.008);
  // mancal do balancim
  b.use(S.iron, K.charD).cyl(0.1, 0.46, 'x', 0, EXC.rock[0], EXC.rock[1], 16, 0.012);
  // orelhas do pistão da caçamba
  const [cy, cz] = EXC.bucketPin;
  b.use(S.paint, K.yellow);
  for (const x of [0.1, -0.1]) b.plate(rpoly([[cz - 0.26, cy - 0.12, 0.02], [cz + 0.28, cy - 0.16, 0.02], [cz + 0.09, cy + 0.08, 0.08], [cz - 0.09, cy + 0.08, 0.08]], 0.08, 4), 0.045, x, 0, 0, 0.01);
  b.use(S.iron, K.charD).cyl(0.05, 0.32, 'x', 0, cy, cz, 14, 0.008);
  b.fine(() => {
    b.use(S.steel, 0xb6babf);
    for (const s of [1, -1]) b.tube([[s * 0.1, 0.52, -0.05], [s * 0.17, 0.3, 0.12], [s * 0.176, 0.14, 0.4], [s * 0.176, 0.1, 1.2], [s * 0.176, 0.06, 1.75]], 0.016, 7, 4);
    b.use(S.iron, K.black);
    for (const z of [0.6, 1.4]) for (const s of [1, -1]) b.box(0.025, 0.07, 0.05, s * 0.178, 0.1, z, 0.006);
    b.use(S.steel, K.steel);
    for (const z of [0, A]) for (const s of [1, -1]) for (let i = 0; i < 4; i++) b.cyl(0.012, 0.02, 'x', s * 0.18, Math.cos(i * 1.57 + 0.78) * 0.1, z + Math.sin(i * 1.57 + 0.78) * 0.1, 6, 0);
  });
  b.decals2('hazard', 0.5, 0.0625, 0.158, -0.02, 2.05);
}

/** perfil do casco (referencial da caçamba, [z, y]): da boca de cima, por trás, até a lâmina */
const SHELL: P2[] = [[0.26, -0.4], [0.17, -0.2], [0.16, 0.0], [0.27, 0.18], [0.48, 0.29], [0.72, 0.28], [0.92, 0.16], [1.06, -0.02], [1.18, -0.21]];
function bucketMesh(b: Mb): void {
  const steel = [0.46, 0.6, 0.1, 0.08] as const;
  const pol = [0.27, 0.92, 0, 0] as const;
  const c = spl(SHELL, b.lo ? 1 : 3);
  const N = c.length - 1;
  b.edge = 0.7;
  const hw = BW / 2;
  // largura: um pouco mais estreita atrás
  const wAt = (k: number) => hw * mix(0.94, 1, k);
  const at = (u: number): P2 => {
    const f = u * N;
    const i = Math.min(N - 1, Math.floor(f));
    return [mix(c[i][0], c[i + 1][0], f - i), mix(c[i][1], c[i + 1][1], f - i)];
  };
  b.use(steel, K.bucket);
  // o polimento sobe da lâmina para dentro (onde a terra raspa)
  b.surf(
    (u, v) => {
      const p = at(u);
      return [(v * 2 - 1) * wAt(u), p[1], p[0]];
    },
    N,
    b.lo ? 1 : 4,
    { two: 0.034, flip: false, crease: 40, wear: (_x, y, z) => (z > 0.95 ? 0.32 : y > 0.24 ? 0.16 : 0) },
  );
  // forro de dentro, escuro de terra: de cima a concha se lê funda, e não como uma bandeja
  b.use([0.8, 0.2, 0.1, 0.25], 0x3a3634).surf((u, v) => {
    const p = at(0.04 + u * 0.82);
    const m: P2 = [0.66, -0.06];
    const l = Math.hypot(m[0] - p[0], m[1] - p[1]) || 1;
    return [(v * 2 - 1) * (hw - 0.05), p[1] + ((m[1] - p[1]) / l) * 0.05, p[0] + ((m[0] - p[0]) / l) * 0.05];
  }, N, 1, { crease: 50, two: 0.004 });
  // laterais fechadas com a borda da boca reforçada
  const mouth: P2[] = [[1.13, -0.235], [0.9, -0.235], [0.6, -0.3], [0.36, -0.4]];
  const side = [...c, ...mouth];
  b.both(() => {
    b.use(steel, K.bucket).plate(side, 0.04, hw * 0.985, 0, 0, 0.01);
    // reforço da borda e placa lateral de corte com dentinho
    b.use(steel, 0x85898e).plate([[0.27, -0.42], [0.36, -0.42], [0.62, -0.32], [0.91, -0.255], [1.15, -0.255], [1.13, -0.15], [0.9, -0.15], [0.62, -0.21], [0.34, -0.3], [0.22, -0.31]], 0.035, hw + 0.012, 0, 0, 0.01);
    b.use(pol, 0xa9adb1).plate(rpoly([[1.0, -0.06], [1.2, -0.24], [1.2, -0.32], [0.98, -0.28], [0.84, -0.2]], 0.02, 2), 0.045, hw + 0.03, 0, 0, 0.012);
    b.fine(() => {
      b.use(S.iron, K.charD);
      for (const [z, y] of [[0.95, -0.2], [1.05, -0.21], [1.02, -0.13]] as P2[]) b.cyl(0.022, 0.03, 'x', hw + 0.062, y, z, 6, 0);
    });
  });
  // tiras de desgaste em volta do casco
  b.use(steel, 0x7e8287);
  for (const x of b.lo ? [0] : [-0.42, -0.14, 0.14, 0.42]) {
    const q = 9;
    b.loft(
      Array.from({ length: q + 1 }, (_, i) => {
        const u = 0.36 + (i / q) * 0.56;
        const p = at(u);
        const p2 = at(u + 0.01);
        const l = Math.hypot(p2[0] - p[0], p2[1] - p[1]);
        const nz = -(p2[1] - p[1]) / l;
        const ny = (p2[0] - p[0]) / l;
        const e = i === 0 || i === q ? 0.002 : 0.024;
        return ([[0.034, -0.01], [0.026, e], [-0.026, e], [-0.034, -0.01]] as P2[]).map(([dx, h]) => [x + dx, p[1] + ny * h, p[0] + nz * h] as P3);
      }),
      40,
    );
  }
  // lâmina de corte grossa e polida
  b.at(0, -0.205, 1.176, () => {
    b.use(pol, 0xb4b8bc).box(BW + 0.05, 0.045, 0.24, 0, 0, 0.0, 0.012);
    // porta-dentes e dentes
    const nt = 5;
    for (let i = 0; i < nt; i++) {
      const x = -hw + 0.12 + (i * (BW - 0.24)) / (nt - 1);
      b.use(steel, 0x54575b);
      b.loft([[-0.12, 0.052, 0.05], [0.02, 0.066, 0.062], [0.1, 0.056, 0.05]].map(([z, w, h]) => rrect(0, 0, w * 2, h * 2, 0.018, 2).map(([p, q]) => [x + p, q, z] as P3)), 40);
      b.use(pol, 0xc4c7ca);
      b.loft([[0.07, 0.058, 0.052], [0.13, 0.055, 0.045], [0.235, 0.036, 0.012]].map(([z, w, h]) => rrect(0, 0, w * 2, h * 2, 0.01, 2).map(([p, q]) => [x + p, q - (z - 0.07) * 0.05, z] as P3)), 40);
    }
  }, 1.0);
  // orelhas do engate com os dois pinos, tubo de reforço na boca de cima
  b.use(steel, 0x6d7176);
  const [ey, ez] = EXC.earPin;
  b.both(() => b.plate(rpoly([[-0.12, -0.02, 0.1], [ez - 0.1, ey + 0.02, 0.09], [ez + 0.06, ey + 0.11, 0.09], [0.3, 0.32, 0.08], [0.56, 0.31, 0.02], [0.3, 0.16, 0.02], [0.2, -0.14, 0.03], [0.02, -0.12, 0.1]], 0.05, 4), 0.055, 0.205, 0, 0, 0.012));
  b.use(S.iron, K.charD).cyl(0.085, 0.56, 'x', 0, 0, 0, 18, 0.012).cyl(0.07, 0.54, 'x', 0, ey, ez, 16, 0.012);
  b.use(S.chrome, K.steel).cyl(0.045, 0.6, 'x', 0, 0, 0, 12, 0.008).cyl(0.04, 0.58, 'x', 0, ey, ez, 12, 0.008);
  b.use(steel, 0x666a6f).cyl(0.045, BW * 0.93, 'x', 0, -0.4, 0.262, 12, 0.01);
  b.fine(() => b.use(steel, 0x5b5f64).tube([[-0.06, 0.3, 0.6], [-0.05, 0.38, 0.6], [0.05, 0.38, 0.6], [0.06, 0.3, 0.6]], 0.018, 7, 3));
  b.edge = 0.42;
}

export function buildExcavator(): ExcavatorParts {
  const body = part(undercarriage);
  addHooks(body, [[0, -0.5, 0.86]], [[0, -0.5, -0.86]], 1.2);
  const track = new Track(TRK);
  body.add(track);
  const hs = part(house, 34);
  body.add(hs);
  const boom = part(boomMesh, 34);
  boom.position.set(0, 0.95, 1.2);
  hs.add(boom);
  const arm = part(armMesh, 34);
  arm.position.set(0, 0, EXC.boomL);
  boom.add(arm);
  const bucket = part(bucketMesh, 34);
  bucket.position.set(0, 0, EXC.armL);
  arm.add(bucket);
  // terra dentro da concha: nasce no fundo e, cheia, passa da boca
  const heap = heapMesh((b) => b.at(0, 0, 0, () => mound(b, 0.545, 0.36, 0.22, { seed: 4, skirt: 0.26, taper: 0.62, round: 0.35, clods: 26 }), Math.PI + 0.06));
  heap.position.set(0, -0.08, 0.66);
  bucket.add(heap);
  const tip = new THREE.Object3D();
  tip.position.set(0, -0.36, EXC.bucketL * 1.12);
  bucket.add(tip);
  // balancim (dois braços) e tirante em H
  const rocker = part((b) => {
    b.use(S.paintMatte, K.char);
    for (const s of [1, -1]) b.plate([[-0.06, 0], [-0.05, EXC.rockL], [0.05, EXC.rockL], [0.06, 0]].map(([z, y]) => [z, y] as P2), 0.04, s * 0.2, 0, 0, 0.01).cyl(0.075, 0.05, 'x', s * 0.2, 0, 0, 14, 0.01).cyl(0.07, 0.05, 'x', s * 0.2, EXC.rockL, 0, 14, 0.01);
    b.use(S.iron, K.charD).cyl(0.05, 0.5, 'x', 0, EXC.rockL, 0, 14, 0.008);
  });
  const link = part((b) => {
    const L = EXC.linkL;
    b.use(S.paintMatte, K.charD).box(0.2, L * 0.72, 0.1, 0, L / 2, 0, 0.03);
    b.cyl(0.075, 0.3, 'x', 0, 0, 0, 16, 0.012).cyl(0.075, 0.3, 'x', 0, L, 0, 16, 0.012);
  });
  arm.add(rocker, link);
  const cylBoom = new Ram(0.095, 1.12, K.char, 0.36, 1.12);
  const cylArm = new Ram(0.1, 1.98, K.char, 0, 1.75);
  const cylBucket = new Ram(0.08, 1.2, K.char, 0, 1.1);
  hs.add(cylBoom);
  boom.add(cylArm);
  arm.add(cylBucket);
  const cockpit = new Cockpit(hs, {
    eye: [0.74, 1.5, 0.34],
    pitch: 0.33,
    yaw: -0.1,
    fov: 70,
    sticks: { l: [1.02, 0.97, 0.72], r: [0.46, 0.97, 0.72], h: 0.14 },
    screen: { at: [0.74 - 0.2512, 1.16, 0.44 + 0.4825], w: 0.24, h: 0.17, rx: 0, ry: Math.PI - 0.46 },
  });
  const p: ExcavatorParts = { body, house: hs, boom, arm, bucket, tip, heap, cylBoom, cylArm, cylBucket, track, rocker, link, cockpit };
  return p;
}
