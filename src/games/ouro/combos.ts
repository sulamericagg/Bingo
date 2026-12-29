/* ============================================================
 *  OURO TRUCK — BITREM, RODOTREM E TRITREM (medidas em docs/OURO-CONJUNTOS.md). Desenho próprio.
 *  Cada reboque é uma peça só com a traseira que o lugar dele pede:
 *    mesa    do meio: o quadro passa da caixa por cima dos eixos e leva a 5ª roda, como o final do caminhão
 *    cambao  o primeiro do rodotrem: boca de engate para o dolly
 *    fim     o último: para-choque, lanternas, placa e o adesivo de comprimento, sem engate nenhum
 *  Origem de cada peça: centro dos eixos no chão, pino-rei em z = len. `hook` = onde o próximo prende (z).
 * ============================================================ */
import * as THREE from 'three';
import { newPlate, type Region } from '../../3d/model/decals';
import { S } from '../../3d/model/mats';
import { type Mb, mix, part, type P2, type P3, rpoly, rrect } from '../../3d/model/mb';
import { heapMesh, K, pile, tailLamp } from '../../3d/model/parts';
import { cartPanel, hoseStand } from '../../3d/vehicle/kit/hoses';
import { airAxles, type Base, buildGrain, fenders, frame, kingpin, landing, rear, rolling, type TrailerParts } from '../garimpo/models/trailers';
import type { RigKind } from './freight';
import { buildTank, type TankKind } from './tanker';

export type BoxKind = 'graneleiro' | 'basculante' | 'tanque' | 'tora' | 'cana';
type Tail = 'mesa' | 'cambao' | 'fim';
export interface Piece {
  cart: TrailerParts;
  len: number;
  /** onde o próximo prende */
  hook: number;
  /** o dolly não leva carga */
  dolly?: boolean;
  /** comprimento e meio da caixa, para a carga */
  box: [number, number];
  rear: number;
  lamp: number;
}
interface Spec {
  len: number;
  /** quanto a caixa passa do pino-rei, e onde ela acaba atrás */
  over: number;
  back: number;
  tail: Tail;
  hook?: number;
  valve?: number;
  dolly?: boolean;
}
const R = 0.5;
const CH = 0x1d1f22;
const AX = [0.62, -0.62];
/** a caixa de trás gira em volta do pino: o canto dela passa a 1,30 m dele, e a da frente acaba em 1,42 */
const GAP = 1.42;
export const TRAIN: Record<RigKind, Spec[]> = {
  bitrem: [
    { len: 7.31, over: 0.55, back: GAP, tail: 'mesa', valve: 3.4 },
    { len: 5.33, over: 0.25, back: -1.3, tail: 'fim', valve: 2.35 },
  ],
  rodotrem: [
    { len: 6.57, over: 0.55, back: -1.5, tail: 'cambao', hook: -1.75 },
    { len: 2.55, over: 0, back: 0, tail: 'mesa', dolly: true },
    { len: 6.77, over: 0.25, back: -1.5, tail: 'fim' },
  ],
  tritrem: [
    { len: 7.99, over: 0.55, back: GAP, tail: 'mesa' },
    { len: 8.29, over: 0.25, back: GAP, tail: 'mesa' },
    { len: 6.53, over: 0.25, back: -1.3, tail: 'fim' },
  ],
};
/** a barriga da mangueira passa por cima da mesa e do para-lama */
export const HOSE_FLOOR = 1.22;
const SIGN: Record<RigKind, Region> = { bitrem: 'longo20', rodotrem: 'longo25', tritrem: 'longo30' };

/** 5ª roda em cima dos eixos, igual à do cavalo */
function table(b: Mb): void {
  const f: P2[] = rpoly([[-0.52, 0.18, 0.2], [-0.46, 0.55, 0.3], [0.46, 0.55, 0.3], [0.52, 0.18, 0.2], [0.42, -0.5, 0.06], [0.2, -0.56, 0.03], [0.06, -0.02, 0.05], [-0.06, -0.02, 0.05], [-0.2, -0.56, 0.03], [-0.42, -0.5, 0.06]], 0.05, b.lo ? 1 : 4);
  b.use([0.38, 0.85, 0.2, 0.3], 0x63666a).plan(f, 0.055, 0, 1.075, 0, 0.012);
  b.use(S.iron, CH).box(1.02, 0.03, 0.9, 0, 0.98, 0, 0.004);
  b.both(() => b.plate([[-0.36, 0.97], [0.36, 0.97], [0.15, 1.06], [-0.15, 1.06]], 0.06, 0.46, 0, 0, 0.01));
  b.fine(() => b.use(S.steel, 0x9aa0a5).bar([0.3, 1.0, -0.3], [0.86, 0.98, -0.36], 0.014, 6));
}
/** longarina baixa que passa da caixa e leva a mesa */
function ledge(b: Mb, z1: number): void {
  b.use(S.paintMatte, CH);
  const L = z1 + 1.36;
  b.both(() => {
    b.plate([[-1.36, 0.8], [z1 - 0.3, 0.8], [z1, 0.97], [-1.36, 0.97]], 0.022, 0.46, 0, 0, 0.002);
    b.box(0.13, 0.02, L - 0.3, 0.46, 0.81, z1 / 2 - 0.83, 0.004).box(0.13, 0.02, L, 0.46, 0.96, z1 / 2 - 0.68, 0.004);
  });
  for (const z of [-1.28, -0.62, 0, 0.62, 1.25]) if (z < z1) b.box(0.9, 0.12, 0.07, 0, 0.885, z, 0.01);
}
function small(b: Mb, z: number): void {
  b.use(S.paintMatte, CH).box(0.98, 0.17, 0.05, 0, 0.885, z, 0.01);
  b.both(() => tailLamp(b, 0.38, 0.885, z - 0.04, 0.12, 0.1, K.red));
  b.decal('reflect', 0.5, 0.06, 0, 0.885, z - 0.0265, Math.PI);
}
function base(u: Spec, kind: RigKind, cross: number, lampY: number, panel: P3 | null, signY: number): Base {
  const front = u.len + u.over;
  const mesa = u.tail === 'mesa';
  const tail: P3 | undefined = u.tail === 'fim' ? undefined : [0, panel ? 1.7 : 1.5, u.back - 0.04];
  return {
    len: u.len, front, back: u.back, axles: AX, legs: 2.0, top: mesa ? 0.8 : 0.97, tail,
    draw(b) {
      frame(b, mesa ? u.back + 0.06 : u.back, front - 0.05, 1.3, AX, R, mesa ? 1.06 : 1.13, true, cross);
      kingpin(b, u.len, 1.14);
      // o suporte nasce no quadro: a caixa pode tombar que ele fica
      if (panel) hoseStand(b, panel, [1.24, front - 0.09], 1, 'front');
      if (tail) hoseStand(b, tail, [1.24, mesa ? u.back + 0.1 : u.back + 0.05], -1, 'tail');
      b.mud = { y0: 0.2, y1: 1.2, k: 0.62 };
      if (mesa) {
        ledge(b, u.back + 0.95);
        // mão francesa entre os dois níveis do quadro
        b.both(() => b.plate([[u.back + 0.07, 0.97], [u.back + 0.07, 1.29], [u.back - 0.16, 1.0], [u.back - 0.16, 0.97]], 0.04, 0.46, 0, 0, 0.004));
        table(b);
        small(b, -1.39);
      } else if (u.tail === 'cambao') {
        const h = u.hook!;
        b.use(S.paintMatte, CH).box(2.36, 0.15, 0.06, 0, 1.12, u.back - 0.03, 0.012);
        b.both(() => {
          tailLamp(b, 1.02, 1.12, u.back - 0.075, 0.14, 0.11, K.red);
          b.use(S.paintMatte, CH).plate([[u.back - 0.02, 0.62], [u.back + 0.5, 0.97], [u.back - 0.02, 0.97]], 0.03, 0.3, 0, 0, 0.004);
        });
        for (const s of [1, -1]) b.decal('reflect', 0.62, 0.07, s * 0.52, 1.12, u.back - 0.0615, Math.PI);
        // boca de lobo com o pino
        b.use(S.iron, 0x3a3d41).box(0.86, 0.36, 0.05, 0, 0.79, u.back - 0.02, 0.01);
        b.use(S.paint, 0xd8a01c).box(0.3, 0.05, 0.26, 0, 0.87, h + 0.1, 0.012).box(0.3, 0.05, 0.26, 0, 0.71, h + 0.1, 0.012);
        b.use(S.steel, 0xb0b5b9).cyl(0.035, 0.32, 'y', 0, 0.8, h, 12, 0.006);
      } else {
        rear(b, u.back - 0.03, lampY);
        b.use(S.steel, 0x8f959a).box(1.96, 0.4, 0.012, 0, signY, u.back - 0.058, 0.003);
        b.both(() => b.use(S.paintMatte, CH).box(0.05, 0.6, 0.03, 0.8, signY - 0.12, u.back - 0.036, 0.004));
        b.decal(SIGN[kind], 1.92, 0.36, 0, signY, u.back - 0.0655, Math.PI);
      }
      b.mud = null;
    },
  };
}
/** luz e faixa do lado, para quem não tem lateral fechada */
function flank(b: Mb, x: number, y: number, z0: number, z1: number): void {
  const n = Math.max(2, Math.round((z1 - z0) / 1.5));
  for (let i = 0; i < n; i++) {
    const z = mix(z0, z1, (i + 0.5) / n);
    b.decals2('reflect', 0.6, 0.06, x + 0.0015, y, z - 0.12);
    b.both(() => b.light(K.amber, 0.3).box(0.02, 0.035, 0.07, x + 0.004, y, z + 0.4, 0.006));
  }
}
function finish(root: THREE.Group, q: Base, o: Partial<TrailerParts> & Pick<TrailerParts, 'load' | 'setLoad' | 'bay'>, glad: P3): TrailerParts {
  const wheels = rolling(root, q.axles, R, 0.52, 0.95, 24);
  const legs = landing(q.len - q.legs, 1.3);
  const low = airAxles(q.axles, R, q.top, 0.46);
  root.add(legs, low.axle);
  return { root, wheels, legs, ...low, glad, tail: q.tail, hooks: [], ...o };
}

/* ------------------------------ basculante de tombo lateral ------------------------------ */
const TUB = { floor: 1.44, top: 2.98 };
const PIV: P2 = [-1.0, 1.38];
export function buildTub(q: Base, color = 0xb3261e): TrailerParts {
  newPlate();
  const root = new THREE.Group();
  const { front, back } = q;
  const L = front - back;
  const mid = (front + back) / 2;
  const { floor: F, top: T } = TUB;
  const dark = new THREE.Color(color).multiplyScalar(0.7).getHex();
  root.add(part((b) => {
    q.draw(b);
    b.use(S.paintMatte, CH).both(() => b.box(0.1, 0.1, L - 0.1, 0.46, 1.345, mid, 0.008));
    b.use(S.iron, 0x3a3d41);
    for (const k of [0.12, 0.37, 0.63, 0.88]) b.cyl(0.06, 0.22, 'z', PIV[0], PIV[1], mix(back, front, k), 12, 0.01).box(0.6, 0.07, 0.12, -0.74, 1.3, mix(back, front, k), 0.01);
  }, 36));
  // tudo o que tomba, preso no pino do lado direito
  const tub = new THREE.Group();
  tub.position.set(PIV[0], PIV[1], 0);
  tub.name = 'tomba';
  const body = new THREE.Group();
  body.position.set(-PIV[0], -PIV[1], 0);
  tub.add(body);
  root.add(tub);
  const n = Math.max(6, Math.round(L / 0.72));
  const zs = Array.from({ length: n + 1 }, (_, i) => mix(back + 0.06, front - 0.06, i / n));
  const wall = (b: Mb, s: number) => {
    b.use(S.paint, color).box(0.03, T - 1.85, L, s * 1.2, (T + 1.85) / 2, mid, 0.004);
    b.use([0.45, 0.5, 0.4, 0.35], 0x85898c).box(0.012, T - 1.87, L - 0.06, s * 1.18, (T + 1.85) / 2, mid, 0);
    b.use(S.paint, dark);
    for (const z of zs) b.box(0.085, T - 1.82, 0.1, s * 1.255, (T + 1.84) / 2, z, 0.016);
    b.box(0.1, 0.1, L + 0.02, s * 1.25, 1.87, mid, 0.016);
  };
  body.add(part((b) => {
    b.mud = { y0: 1.0, y1: 2.0, k: 0.35 };
    b.use([0.45, 0.5, 0.4, 0.35], 0x7d8184).box(1.86, 0.035, L - 0.02, 0, F, mid, 0.004);
    b.use(S.paint, color).both(() => b.box(0.5, 0.035, L, 1.06, 1.645, mid, 0.004, 0, 0, 0.972));
    b.use(S.paint, dark);
    for (const z of zs) {
      b.box(1.9, 0.07, 0.08, 0, F - 0.045, z, 0.01);
      b.both(() => b.box(0.52, 0.075, 0.1, 1.09, 1.61, z, 0.014, 0, 0, 0.972));
    }
    wall(b, 1);
    for (const [z, s] of [[front, 1], [back, -1]]) {
      b.use(S.paint, color).face([[-1.2, T], [-1.2, 1.85], [-0.92, F], [0.92, F], [1.2, 1.85], [1.2, T]], 0.045, 0, 0, z - s * 0.022, 0.006);
      b.use(S.paint, dark);
      for (const x of [-0.72, -0.24, 0.24, 0.72]) b.box(0.075, T - F - 0.12, 0.05, x, (T + F) / 2, z + s * 0.02, 0.012);
      b.box(2.36, 0.09, 0.055, 0, 2.3, z + s * 0.02, 0.014).box(2.52, 0.11, 0.11, 0, T, z - s * 0.03, 0.02);
    }
    b.use(S.paint, dark).both(() => b.box(0.15, 0.12, L + 0.02, 1.225, T, mid, 0.02));
    b.mud = null;
    b.decal('logoW', 0.6, 0.3, 1.2165, 2.45, zs[n >> 1] + (zs[1] - zs[0]) / 2, Math.PI / 2);
    for (let i = 0; i < n; i += 2) {
      b.decal('reflect', 0.55, 0.06, 1.3015, 1.87, zs[i] + 0.36, Math.PI / 2);
      b.light(K.amber, 0.3).box(0.02, 0.035, 0.07, 1.304, 1.87, zs[i] + 0.8, 0.006);
    }
  }, 36));
  // parede direita: tampa que abre por baixo, pendurada em cima
  const gate = new THREE.Group();
  gate.position.set(-1.225, T, 0);
  const g = part((b) => {
    b.mud = { y0: 1.0, y1: 2.0, k: 0.35 };
    wall(b, -1);
    b.mud = null;
    b.decal('logoW', 0.6, 0.3, -1.2165, 2.45, zs[n >> 1] + (zs[1] - zs[0]) / 2, -Math.PI / 2);
    for (let i = 0; i < n; i += 2) b.decal('reflect', 0.55, 0.06, -1.3015, 1.87, zs[i] + 0.36, -Math.PI / 2);
  }, 36);
  g.position.set(1.225, -T, 0);
  gate.add(g);
  body.add(gate);
  // dois pistões do quadro ao fundo da caixa
  const rams = [0.27, 0.73].map((k) => {
    const o = new THREE.Group();
    o.position.set(0.3, 1.16, mix(back, front, k));
    const cyl = part((b) => b.use(S.paint, 0xd8a01c).cyl(0.085, 0.3, 'y', 0, 0.15, 0, 14, 0.01), 26);
    const rod = part((b) => b.use(S.chrome, K.chrome).cyl(0.06, 1, 'y', 0, 0.5, 0, 14, 0), 26);
    o.add(cyl, rod);
    root.add(o);
    return { o, rod };
  });
  const hz = (L - 0.14) / 2;
  const load = heapMesh((b) => {
    const lp = rrect(0, 0, 2.32, hz * 2, 0.05, b.lo ? 1 : 3).map(([x, z]) => [x, 0, z] as P3);
    pile(b, lp, 0.42, { seed: 23, skirt: 0.4, taper: 0.8, clods: Math.round(L * 14), size: 0.09, color: 0x8a5a36 });
  }, 24, 0.2);
  body.add(load);
  const setLoad = (f: number) => {
    const k = Math.max(0, Math.min(1, f));
    load.visible = k > 0.01;
    load.scale.set(Math.min(1, 0.78 + k * 0.7), 0.35 + 0.65 * k, 1);
    load.position.set(0, F + 0.03 + (T - F - 0.34) * k, mid);
  };
  const tip = (k: number) => {
    const a = k * 0.84;
    tub.rotation.z = a;
    gate.rotation.z = -a * 1.05;
    for (const { o, rod } of rams) {
      // ponta de cima: embaixo da caixa, do lado esquerdo
      const lx = 0.62 - PIV[0];
      const ly = F - 0.05 - PIV[1];
      const dx = PIV[0] + lx * Math.cos(a) - ly * Math.sin(a) - o.position.x;
      const dy = PIV[1] + lx * Math.sin(a) + ly * Math.cos(a) - o.position.y;
      o.rotation.z = Math.atan2(-dx, dy);
      rod.scale.y = Math.hypot(dx, dy);
    }
  };
  setLoad(0);
  tip(0);
  return finish(root, q, { load, setLoad, tip, bay: { hw: 1.18, z0: back, z1: front, top: T, floor: F } }, [0, 1.75, front + 0.1]);
}

/* ------------------------------ tora e cana ------------------------------ */
const DECK = 1.5;
/** cabeceira alta da frente: protege a cabine */
function head(b: Mb, z: number, top: number, col: number): void {
  b.use(S.paint, col);
  b.both(() => b.box(0.1, top - 1.3, 0.1, 1.15, (top + 1.3) / 2, z, 0.014).box(0.07, top - 1.3, 0.07, 0.4, (top + 1.3) / 2, z, 0.01));
  for (let y = 1.42; y < top; y += (top - 1.5) / 4) b.box(2.4, 0.08, 0.08, 0, y, z, 0.012);
  b.box(2.36, 0.62, 0.03, 0, 1.75, z, 0.006);
}
export function buildLogs(q: Base): TrailerParts {
  newPlate();
  const root = new THREE.Group();
  const { front, back } = q;
  const col = 0x2f7d45;
  root.add(part((b) => {
    q.draw(b);
    head(b, front - 0.06, 3.1, col);
    for (const k of [0.07, 0.36, 0.64, 0.93]) {
      const z = mix(back, front - 0.1, k);
      b.use(S.paint, col).box(2.5, 0.2, 0.17, 0, 1.4, z, 0.016);
      b.both(() => {
        b.use(S.paint, col).box(0.1, 1.72, 0.13, 1.2, 2.36, z, 0.014).plate([[z - 0.2, 1.42], [z + 0.2, 1.42], [z + 0.04, 1.95], [z - 0.04, 1.95]], 0.02, 1.2, 0, 0, 0.003);
        b.use(S.steel, 0xb9bec2).box(0.104, 0.1, 0.134, 1.2, 3.18, z, 0.01);
      });
      b.decals2('reflect', 0.17, 0.1, 1.2515, 1.4, z);
    }
    b.use(S.paintMatte, CH).both(() => b.box(0.07, 0.13, front - back - 0.1, 1.17, 1.24, (front + back) / 2, 0.01));
    flank(b, 1.205, 1.24, back + 0.2, front - 0.3);
  }, 36));
  const load = new THREE.Group();
  load.position.set(0, DECK, (front + back) / 2 - 0.06);
  root.add(load);
  return finish(root, q, { load, setLoad: () => undefined, bay: { hw: 1.2, z0: back, z1: front, top: 3.2, floor: DECK } }, [0, 1.75, front + 0.04]);
}
/** toras deitadas entre os fueiros; y = 0 no berço */
export function logPile(L: number): (b: Mb) => void {
  return (b) => {
    const r = 0.225;
    let id = 0;
    for (let row = 0; row < 4; row++) {
      const n = row % 2 ? 4 : 5;
      for (let i = 0; i < n; i++, id++) {
        const x = (i - (n - 1) / 2) * r * 2.05;
        const y = r + row * r * 1.76 + 0.01;
        const e = r * (0.88 + ((id * 7) % 5) * 0.028);
        const o = (((id * 3) % 5) - 2) * 0.05;
        const a = -L / 2 + 0.12 + o;
        const c = L / 2 - 0.12 + o;
        const g = b.far ? 30 : b.lo ? 16 : 18;
        b.use([0.95, 0, 0.15, 0.35], [0x6b4a2e, 0x8a6848, 0x523a28, 0x967352, 0x74553c][(id * 3) % 5]).lathe(Array.from({ length: b.lo ? 5 : 12 }, (_, q, m = b.lo ? 4 : 11) => [e * (q === 0 ? 1 : q === m ? 0.93 : 1.03 - (q / m) * 0.08 + Math.sin(q * 2.3 + id * 1.7) * 0.022), mix(a, c, q / m)] as P2), 'z', x, y, 0, g);
        b.use(S.wood, [0xd9ae70, 0xcf9f62, 0xe0b981][id % 3]).lathe([[e * 0.93, c], [0, c + 0.001]], 'z', x, y, 0, g).lathe([[0, a - 0.001], [e, a]], 'z', x, y, 0, g);
        b.fine(() => b.use(S.wood, 0xa87a46).lathe([[e * 0.44, a - 0.003], [e * 0.5, a - 0.002]], 'z', x, y, 0, 16).lathe([[e * 0.5, c + 0.002], [e * 0.44, c + 0.003]], 'z', x, y, 0, 16));
      }
    }
    // cintas
    const top = r * 2 + 3 * r * 1.76;
    for (const z of [-L * 0.22, L * 0.22]) {
      b.use([0.92, 0, 0, 0.05], 0xf07a1c);
      b.tube([[-1.17, -0.06, z], [-1.14, top * 0.62, z], [-0.9, top + 0.03, z], [0, top + 0.06, z], [0.9, top + 0.03, z], [1.14, top * 0.62, z], [1.17, -0.06, z]], 0.022, 5, 3);
    }
  };
}
export function buildCage(q: Base): TrailerParts {
  newPlate();
  const root = new THREE.Group();
  const { front, back } = q;
  const L = front - back;
  const mid = (front + back) / 2;
  const T = 3.62;
  const col = 0x2563a8;
  root.add(part((b) => {
    q.draw(b);
    b.mud = { y0: 1.0, y1: 2.2, k: 0.3 };
    b.use(S.paint, col).box(2.46, 0.09, L, 0, 1.35, mid, 0.01);
    const n = Math.max(6, Math.round(L / 0.95));
    const ys = [1.62, 2.1, 2.58, 3.06];
    b.both(() => {
      for (let i = 0; i <= n; i++) b.box(0.08, T - 1.36, 0.08, 1.22, (T + 1.36) / 2, mix(back + 0.05, front - 0.05, i / n), 0.012);
      b.box(0.1, 0.12, L, 1.22, T, mid, 0.014);
      for (const y of ys) b.box(0.045, 0.05, L, 1.225, y, mid, 0.006);
      b.fine(() => {
        // tela de ferro
        for (let z = back + 0.22; z < front - 0.1; z += 0.16) b.bar([1.2, 1.4, z], [1.2, T, z], 0.008, 4);
      });
      b.bar([1.24, 1.42, back + 0.1], [1.24, T - 0.1, mix(back, front, 2 / n)], 0.028, 5).bar([1.24, 1.42, front - 0.1], [1.24, T - 0.1, mix(back, front, 1 - 2 / n)], 0.028, 5);
    });
    for (const z of [back + 0.05, front - 0.05]) {
      for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) b.box(0.06, T - 1.36, 0.06, x, (T + 1.36) / 2, z, 0.01);
      for (const y of [...ys, T]) b.box(2.44, 0.06, 0.05, 0, y, z, 0.008);
    }
    b.box(2.4, 0.7, 0.03, 0, 1.76, front - 0.04, 0.006);
    b.mud = null;
    flank(b, 1.232, 1.35, back + 0.2, front - 0.3);
  }, 36));
  const load = new THREE.Group();
  load.position.set(0, 1.4, mid);
  root.add(load);
  return finish(root, q, { load, setLoad: () => undefined, bay: { hw: 1.2, z0: back, z1: front, top: T, floor: 1.4 } }, [0, 1.75, front + 0.06]);
}
/** cana picada em toletes compridos, solta na gaiola; y = 0 no assoalho */
export function canePile(L: number): (b: Mb) => void {
  return (b) => {
    const H = 2.18;
    const W = 1.12;
    const up = (x: number, z: number) => H + 0.34 * (1 - (x / W) ** 2) * (1 - (z / (L / 2)) ** 4) + 0.06 * Math.sin(z * 3.1 + x * 4) - 0.05;
    b.use([0.95, 0, 0.3, 0.3], 0x5d5526).box(W * 2 - 0.06, H - 0.12, L - 0.18, 0, H / 2 - 0.02, 0, 0.02);
    b.surf((u, v) => {
      const x = (1 - v * 2) * (W - 0.02);
      const z = (u - 0.5) * (L - 0.16);
      return [x, up(x, z) - 0.06, z];
    }, b.lo ? 10 : 26, b.lo ? 5 : 10, { crease: 50 });
    if (b.far) return;
    const C = [0x7d7836, 0x8f8442, 0x666a2e, 0x9c8a4e, 0x5e4c2e, 0x7a8440];
    let s = 91 + Math.round(L * 10);
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const k = b.lo ? 0.8 : 1;
    const stick = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => b.use([0.75, 0, 0.1, 0.25], C[Math.floor(rnd() * C.length)]).bar([x - dx, y - dy, z - dz], [x + dx, y + dy, z + dz], b.lo ? 0.03 : 0.022 + rnd() * 0.012, b.lo ? 3 : 5);
    // por cima: jogada de qualquer jeito
    for (let i = 0; i < 230 * k; i++) {
      const x = (rnd() * 2 - 1) * (W - 0.32);
      const z = (rnd() - 0.5) * (L - 1.1);
      const a = (rnd() - 0.5) * (rnd() < 0.7 ? 0.7 : 2.2);
      const l = 0.3 + rnd() * 0.32;
      stick(x, up(x, z) - 0.02 + rnd() * 0.05, z, Math.sin(a) * Math.min(l, W - 0.04 - Math.abs(x)), (rnd() - 0.5) * 0.12, Math.cos(a) * l);
    }
    // pelos lados, atrás da tela
    for (const e of [1, -1])
      for (let i = 0; i < 90 * k; i++) {
        const y = 0.08 + rnd() * (H - 0.2);
        const l = 0.35 + rnd() * 0.35;
        stick(e * (W - 0.01), y, (rnd() - 0.5) * (L - 1.3), 0, (rnd() - 0.5) * 0.24, l);
      }
    // e na traseira, de ponta
    for (const e of [1, -1]) for (let i = 0; i < 60 * k; i++) stick((rnd() * 2 - 1) * (W - 0.06), 0.06 + rnd() * (H - 0.12), e * (L / 2 - 0.1), 0, 0, 0.05 + rnd() * 0.05);
  };
}

/* ------------------------------ dolly ------------------------------ */
/** engates do dolly: a linha do reboque da frente chega nele, e dele sai a do de trás */
const DOLLY: { glad: P3; tail: P3 } = { glad: [0, 1.6, 1.5], tail: [0, 1.6, 1.38] };
function buildDolly(len: number): TrailerParts {
  const root = new THREE.Group();
  root.add(part((b) => {
    b.mud = { y0: 0.2, y1: 1.2, k: 0.6 };
    ledge(b, 1.36);
    table(b);
    fenders(b, AX, R, 1.06);
    // cambão em A até o olhal
    b.use(S.paint, 0xd8a01c);
    b.both(() => b.loft([[0.46, 1.1, 0.075], [0.1, len - 0.22, 0.05]].map(([x, z, h]) => [[x - 0.05, 0.885 - h, z], [x + 0.05, 0.885 - h, z], [x + 0.05, 0.885 + h, z], [x - 0.05, 0.885 + h, z]].map(([p, q, w]) => [p, q - (z > 2 ? 0.09 : 0), w] as P3)), 20));
    b.box(0.7, 0.1, 0.09, 0, 0.86, 1.62, 0.012).box(0.3, 0.12, 0.2, 0, 0.795, len - 0.2, 0.02);
    b.use(S.steel, 0xa9aeb2).lathe([[0.05, -0.04], [0.1, -0.04], [0.1, 0.04], [0.05, 0.04], [0.05, -0.04]], 'y', 0, 0.79, len, b.lo ? 10 : 20);
    b.use(S.iron, 0x4a4d52).box(0.09, 0.5, 0.09, 0.2, 0.62, 1.75, 0.01).box(0.22, 0.03, 0.22, 0.2, 0.36, 1.75, 0.006);
    small(b, -1.39);
    hoseStand(b, DOLLY.glad, [0.95, 1.34], 1, 'front');
    hoseStand(b, DOLLY.tail, [0.95, 1.34], -1, 'tail');
    b.mud = null;
    b.both(() => b.light(K.amber, 0.3).box(0.02, 0.035, 0.07, 0.535, 0.885, 0.0, 0.004));
  }, 36));
  const wheels = rolling(root, AX, R, 0.52, 0.95, 24);
  const legs = new THREE.Group();
  const low = airAxles(AX, R, 0.8, 0.46);
  const load = new THREE.Group();
  root.add(legs, low.axle, load);
  return { root, load, wheels, legs, ...low, glad: DOLLY.glad, tail: DOLLY.tail, hooks: [], setLoad: () => undefined, bay: { hw: 1, z0: -1, z1: 1, top: 1.1, floor: 1.1 } };
}

/* ------------------------------ conjunto ------------------------------ */
export function buildBox(q: Base, box: BoxKind, tank: TankKind = 'combustivel', valve = 0): TrailerParts {
  if (box === 'tanque') return buildTank(q.len, tank, q, valve);
  if (box === 'basculante') return buildTub(q);
  if (box === 'tora') return buildLogs(q);
  if (box === 'cana') return buildCage(q);
  return buildGrain(q.len, false, 3, true, q);
}
export function buildTrain(kind: RigKind, box: BoxKind, tank: TankKind = 'combustivel'): Piece[] {
  return TRAIN[kind].map((u): Piece => {
    if (u.dolly) return { cart: buildDolly(u.len), len: u.len, hook: 0, dolly: true, box: [0, 0], rear: -1.45, lamp: 0.885 };
    const t = box === 'tanque';
    const lamp = t ? 0.98 : 1.12;
    const front = u.len + u.over;
    const q = base(u, kind, t ? 1.3 : 2.3, lamp, t ? null : [0, 1.75, front + 0.1], t ? 1.42 : 1.6);
    return { cart: buildBox(q, box, tank, u.valve), len: u.len, hook: u.hook ?? 0, box: [front - u.back, (front + u.back) / 2], rear: u.tail === 'mesa' ? -1.46 : u.back - 0.12, lamp: u.tail === 'mesa' ? 0.885 : lamp };
  });
}
/** gaiola de cana sozinha, de três eixos */
export function buildCaneSemi(len: number): TrailerParts {
  const front = len + 0.55;
  return buildCage({
    len, front, back: -1.6, axles: [1.3, 0, -1.3], legs: 1.7, top: 0.97,
    draw(b) {
      frame(b, -1.6, front - 0.05, 1.3, [1.3, 0, -1.3], R, 1.13, true);
      kingpin(b, len, 1.14);
      cartPanel(b, [0, 1.75, front + 0.06]);
      rear(b, -1.63, 1.12);
    },
  });
}
