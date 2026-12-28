/* Pedaços de entulho: tijolo com argamassa, concreto com ferro torto, madeira lascada, metal amassado, caco e telha. */
import { rnd } from '../../../../3d/model/build';
import type { Surf } from '../../../../3d/model/mats';
import type { Mb, P2, P3 } from '../../../../3d/model/mb';
import { KS, model, S, type Model } from './mat';

export type Deb = 'brick' | 'concrete' | 'wood' | 'metal' | 'glass' | 'tile' | 'none';
const RUST: Surf = [0.8, 0.3, 0.3, 0.1];

/** placa quebrada: contorno irregular; frente pintada e miolo à mostra atrás e nas bordas */
function shard(b: Mb, seed: number, r: number, th: number, face: number | null, core: Surf, cc: number): void {
  const p: P2[] = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;
    const k = r * (0.62 + 0.55 * rnd(i + seed * 9));
    return [Math.cos(a) * k, Math.sin(a) * k * 0.8];
  });
  b.use(core, cc).face(p, th, 0, 0, 0, 0.03);
  if (face !== null) b.use([0.93, 0, 0.05, 0.1], face).face(p.map(([x, y]) => [x * 0.93, y * 0.93] as P2), 0.02, 0, 0, th / 2 + 0.008, 0.004);
}
export const DEB_MODELS: Record<Deb, () => Model[]> = {
  none: () => [],
  brick: () => [
    model('db-b0', (b) => shard(b, 1, 0.42, 0.15, 0xe2d8c6, KS.brick, 0xb4623f)),
    model('db-b1', (b) => {
      for (let i = 0; i < 5; i++) b.use([0.9, 0, 0.1, 0.1], i % 2 ? 0xb0603c : 0xc4734c).box(0.21, 0.085, 0.13, (rnd(i + 3) - 0.5) * 0.34, (i % 3) * 0.095 - 0.1, (rnd(i + 14) - 0.5) * 0.08, 0.012, 0, (rnd(i + 25) - 0.5) * 0.4);
      b.use([0.95, 0, 0, 0.1], 0xb9b2a4).box(0.26, 0.18, 0.1, 0, -0.02, 0, 0.02);
    }),
    model('db-b2', (b) => void b.use([0.9, 0, 0.1, 0.1], 0xbc6a44).box(0.21, 0.09, 0.12, 0, 0, 0, 0.014)),
  ],
  concrete: () => [
    model('db-c0', (b) => {
      shard(b, 7, 0.55, 0.22, null, KS.concrete, 0xb7b1a5);
      b.use(RUST, 0x8a5238);
      for (let i = 0; i < 3; i++) {
        const y = (rnd(i + 11) - 0.5) * 0.4;
        const e: P3 = [0.62 + rnd(i + 12) * 0.3, y + (rnd(i + 13) - 0.5) * 0.4, (rnd(i + 14) - 0.5) * 0.4];
        b.tube([[-0.2, y, 0], [0.4, y, 0], e], 0.013, b.lo ? 3 : 5, b.lo ? 1 : 3);
      }
    }),
    model('db-c1', (b) => shard(b, 9, 0.36, 0.26, null, KS.concrete, 0xa9a397)),
    model('db-c2', (b) => shard(b, 12, 0.2, 0.16, null, KS.concrete, 0x9d978b)),
  ],
  wood: () => [
    model('db-w0', (b) => void b.use(S.wood, 0xb98a55).face([[-0.55, -0.08], [0.4, -0.08], [0.62, -0.05], [0.45, -0.02], [0.7, 0.02], [0.42, 0.05], [0.5, 0.08], [-0.6, 0.08], [-0.5, 0.02]], 0.04, 0, 0, 0, 0.004)),
    model('db-w1', (b) => {
      b.use(S.wood, 0xa67848).face([[-0.3, -0.26], [0.32, -0.28], [0.22, -0.1], [0.4, 0.05], [0.25, 0.27], [-0.28, 0.25], [-0.36, 0.05]], 0.03, 0, 0, 0, 0.004);
      b.use(S.wood, 0x8a6038).box(0.07, 0.5, 0.05, -0.1, 0, 0.04, 0.006, 0, 0, 0.1);
    }),
  ],
  metal: () => [
    model('db-m0', (b) => void b.use([0.45, 0.2, 0.3, 0.1], 0xe0a52c).tube([[-0.7, 0, 0], [0.05, 0.05, 0.02], [0.6, -0.1, 0.2]], 0.028, b.lo ? 5 : 8, b.lo ? 1 : 3)),
    model('db-m1', (b) => void b.use([0.44, 0.45, 0.25, 0.1], 0xa9adab).surf((u, v) => [(u - 0.5) * 0.9, Math.sin(u * 7 + v * 2) * 0.07 + (v - 0.5) * (u - 0.4) * 0.3, (0.5 - v) * 0.6], b.lo ? 5 : 12, 2, { two: 0.008 })),
  ],
  glass: () => [
    model('db-g0', (b) => void b.glass(0xb8d4d8, 0.45).face([[-0.14, -0.1], [0.12, -0.06], [0.05, 0.16]], 0.012, 0, 0, 0, 0)),
    model('db-g1', (b) => void b.glass(0xb8d4d8, 0.45).face([[-0.08, -0.16], [0.1, 0.02], [-0.04, 0.12]], 0.012, 0, 0, 0, 0)),
  ],
  tile: () => [model('db-t0', (b) => void b.use([0.88, 0, 0.12, 0.05], 0xb4532f).surf((u, v) => [(u - 0.5) * 0.24, Math.sin(u * Math.PI) * 0.07, (0.5 - v) * 0.3 * (0.6 + 0.4 * u)], b.lo ? 3 : 7, 1, { two: 0.014 }))],
};
