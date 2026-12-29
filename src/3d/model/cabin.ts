/* Interior simples de carro de passeio, visto de perto pelo vidro: bancos, painel, volante e motorista
 * sentado na altura certa. De média distância em diante não existe (o vidro fica escuro). */
import { type Mb, type P3 } from './mb';
import { S } from './mats';
import { seat, steering } from './parts';

export interface CabinOpts {
  /** meia largura por dentro */
  hw: number;
  floor: number;
  /** topo do assento do motorista */
  hip: number;
  x: number;
  z: number;
  /** painel: altura do topo e z da face de trás */
  dash: [number, number];
  /** fundo e frente do habitáculo */
  z0: number;
  z1: number;
  /** altura da forração das portas */
  belt: number;
  /** banco de trás em z (sem = divisória de carga) */
  bench?: number;
  seed?: number;
}
const SHIRT = [0x2f5f8a, 0x8a3a2a, 0x3d6b4a, 0xd8c9a0, 0x5a4a78, 0xb4652a];
const SKIN = [0x9a6a48, 0xe0b18c, 0x6e4730, 0xc98f68];
const HAIR = [0x231a14, 0x4a2e1a, 0x8a8580, 0x15120f];

export function cabin(b: Mb, o: CabinOpts): void {
  if (b.lo) return;
  const mz = (o.z0 + o.z1) / 2;
  const L = o.z1 - o.z0;
  b.use(S.rubber, 0x26272a).box(o.hw * 2, 0.04, L, 0, o.floor, mz, 0);
  const h = o.belt - o.floor;
  b.use(S.plastic, 0x3c3b3a);
  b.both(() => b.box(0.03, h, L, o.hw - 0.01, o.floor + h / 2, mz, 0.008).use(S.plastic, 0x55514c).box(0.05, 0.05, 0.5, o.hw - 0.04, o.belt - 0.16, o.z + 0.12, 0.02).use(S.plastic, 0x3c3b3a));
  b.box(o.hw * 2, h, 0.03, 0, o.floor + h / 2, o.z1, 0).box(o.hw * 2, h, 0.03, 0, o.floor + h / 2, o.z0, 0);
  // painel com capelinha dos mostradores e console
  const [dy, dz] = o.dash;
  b.use(S.plastic, 0x232427).box(o.hw * 1.94, 0.18, o.z1 - dz, 0, dy - 0.09, (dz + o.z1) / 2, 0.05);
  b.box(0.34, 0.08, 0.16, o.x, dy + 0.015, dz + 0.1, 0.035).box(0.2, 0.3, 0.2, 0, dy - 0.26, dz + 0.08, 0.03);
  b.use(S.plastic, 0x4b4e54).box(0.2, 0.1, 0.012, 0, dy - 0.1, dz - 0.002, 0.004);
  b.light(0x9fd8ff, 0.25).box(0.24, 0.045, 0.006, o.x, dy + 0.012, dz + 0.018, 0.002);
  steering(b, o.x, dy + 0.01, dz - 0.1, 0.17);
  // bancos
  const c = 0x4a4c52;
  const base = o.hip - o.floor - 0.115;
  for (const s of [1, -1]) seat(b, s * o.x, o.floor, o.z, { color: c, base, trim: 0x5d6068 });
  if (o.bench !== undefined) {
    b.use(S.leather, c).box(o.hw * 1.8, 0.16, 0.46, 0, o.hip - 0.07, o.bench, 0.06).box(o.hw * 1.8, 0.5, 0.14, 0, o.hip + 0.2, o.bench - 0.27, 0.06, -0.2);
    b.both(() => b.box(0.24, 0.13, 0.08, o.x, o.hip + 0.5, o.bench! - 0.34, 0.035, -0.12));
    // tampão do porta-malas
    b.use(S.plastic, 0x2c2c2e).box(o.hw * 1.96, 0.03, Math.max(0.1, o.bench - 0.36 - o.z0), 0, o.belt - 0.1, (o.bench - 0.36 + o.z0) / 2, 0.006);
  }
  // semente negativa = ninguém no volante
  if ((o.seed ?? 0) >= 0) driver(b, o.x, o.hip, o.z, [o.x, dy + 0.01, dz - 0.1], o.seed ?? 0);
}

/** pessoa sentada: (x, topo do assento, z do meio do assento), mãos no volante */
export function driver(b: Mb, x: number, y: number, z: number, wheel: P3, seed = 0): void {
  const shirt = SHIRT[(seed * 5 + 1) % SHIRT.length];
  const skin = SKIN[(seed * 3) % SKIN.length];
  const hair = HAIR[(seed * 7) % HAIR.length];
  const Z = z - 0.05;
  const ring = (hy: number, w: number, d: number, dz: number): P3[] =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return [x + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.75 * w, y + hy, Z + dz + Math.sin(a) * d] as P3;
    });
  b.use(S.leather, shirt).loft([ring(0, 0.15, 0.11, 0), ring(0.14, 0.15, 0.115, -0.01), ring(0.32, 0.175, 0.115, -0.03), ring(0.43, 0.175, 0.095, -0.045), ring(0.49, 0.12, 0.07, -0.05), ring(0.515, 0.055, 0.055, -0.045)], 60);
  // pernas até o assoalho
  b.use(S.leather, 0x33415c);
  for (const s of [1, -1]) b.tube([[x + s * 0.08, y + 0.06, Z + 0.02], [x + s * 0.1, y + 0.09, Z + 0.32], [x + s * 0.09, y - 0.18, Z + 0.52]], 0.062, 8, 4);
  // braços
  for (const s of [1, -1]) {
    const h: P3 = [x + s * 0.15, wheel[1] + 0.04, wheel[2] - 0.02];
    const e: P3 = [x + s * 0.24, y + 0.2, Z + 0.12];
    b.use(S.leather, shirt).tube([[x + s * 0.17, y + 0.44, Z - 0.045], [x + s * 0.215, y + 0.32, Z + 0.02], e], 0.046, 8, 3);
    b.use(S.leather, skin).tube([e, [(e[0] + h[0]) / 2, (e[1] + h[1]) / 2 - 0.01, (e[2] + h[2]) / 2], h], 0.034, 8, 3).ball(0.042, ...h, 8);
  }
  // pescoço, cabeça, orelhas, cabelo ou boné
  const H = y + 0.665;
  const Zh = Z - 0.02;
  b.use(S.leather, skin).cyl(0.045, 0.12, 'y', x, y + 0.54, Z - 0.04, 10, 0);
  b.ball(0.1, x, H, Zh, 16, 0.86, 1.16, 1).ball(0.022, x, H - 0.012, Zh + 0.1, 8, 0.8, 1, 1);
  for (const s of [1, -1]) {
    b.use(S.leather, skin).ball(0.024, x + s * 0.087, H - 0.005, Zh - 0.005, 8, 0.5, 1.2, 0.9);
    b.use(S.plastic, 0x17130f).ball(0.0115, x + s * 0.034, H + 0.02, Zh + 0.09, 8, 1, 1.25, 0.6);
  }
  if (seed % 3 === 2) b.use(S.leather, 0xc4402c).lathe([[0.096, 0.03], [0.1, 0.05], [0.092, 0.1], [0.05, 0.135], [0, 0.142]], 'y', x, H, Zh, 16).box(0.13, 0.012, 0.1, x, H + 0.045, Zh + 0.125, 0.005, 0.12);
  else b.use(S.leather, hair).ball(0.103, x, H + 0.036, Zh - 0.022, 16, 0.92, 1.02, 1);
}
