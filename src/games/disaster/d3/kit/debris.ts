/* Pedaços de entulho: tijolo com argamassa, concreto com ferro torto, madeira lascada, metal amassado, caco e telha. */
import { model, rnd, type Gb, type Model, type V3 } from './geo';

export type Deb = 'brick' | 'concrete' | 'wood' | 'metal' | 'glass' | 'tile' | 'none';

/** placa quebrada: contorno irregular, frente pintada e miolo à mostra nas bordas */
function shard(g: Gb, seed: number, r: number, th: number, face: 'plaster' | 'concrete' | 'roof', core: 'brick' | 'concrete' | 'roof', col: string): void {
  const n = 7;
  const poly: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = r * (0.62 + 0.55 * rnd(i, seed));
    poly.push([Math.cos(a) * k, Math.sin(a) * k * 0.8]);
  }
  g.use(face, col).plate(poly, -th / 2, th / 2, [], [core, '#ffffff']);
}
function rebar(g: Gb, seed: number, r: number): void {
  g.use('rust', '#b08060');
  for (let i = 0; i < 3; i++) {
    const y = (rnd(i, seed) - 0.5) * r;
    const e: V3 = [r * (1.1 + rnd(i, seed + 1) * 0.6), y + (rnd(i, seed + 2) - 0.5) * 0.4, (rnd(i, seed + 3) - 0.5) * 0.4];
    g.rod([-r * 0.4, y, 0], [r * 0.8, y, 0], 0.014, 5).rod([r * 0.8, y, 0], e, 0.014, 5);
  }
}
export const DEB_MODELS: Record<Deb, () => Model[]> = {
  none: () => [],
  brick: () => [
    model('db-b0', (g) => {
      g.ao.k = 0;
      shard(g, 1, 0.42, 0.17, 'plaster', 'brick', '#d8cfc0');
    }),
    model('db-b1', (g) => {
      g.ao.k = 0;
      // meia dúzia de tijolos ainda colados
      for (let i = 0; i < 5; i++) g.use('brick', i % 2 ? '#ffffff' : '#e8d8cc').box((rnd(i, 3) - 0.5) * 0.34, (i % 3) * 0.1 - 0.1, (rnd(i, 4) - 0.5) * 0.08, 0.2, 0.09, 0.14, { ry: (rnd(i, 5) - 0.5) * 0.4, b: 0.014 });
      g.use('concrete', '#c8c2b6').box(0, -0.02, 0, 0.26, 0.2, 0.1, { b: 0.02 });
    }),
    model('db-b2', (g) => {
      g.ao.k = 0;
      g.use('brick').box(0, 0, 0, 0.2, 0.09, 0.12, { b: 0.014 });
    }),
  ],
  concrete: () => [
    model('db-c0', (g) => {
      g.ao.k = 0;
      shard(g, 7, 0.55, 0.22, 'concrete', 'concrete', '#c9c4ba');
      rebar(g, 11, 0.5);
    }),
    model('db-c1', (g) => {
      g.ao.k = 0;
      shard(g, 9, 0.36, 0.26, 'concrete', 'concrete', '#b8b3a9');
    }),
    model('db-c2', (g) => {
      g.ao.k = 0;
      shard(g, 12, 0.2, 0.16, 'concrete', 'concrete', '#aaa59b');
    }),
  ],
  wood: () => [
    model('db-w0', (g) => {
      g.ao.k = 0;
      // tábua com a ponta lascada
      g.use('wood').plate([[-0.55, -0.08], [0.4, -0.08], [0.62, -0.05], [0.45, -0.02], [0.7, 0.02], [0.42, 0.05], [0.5, 0.08], [-0.6, 0.08], [-0.5, 0.02]], -0.02, 0.02);
    }),
    model('db-w1', (g) => {
      g.ao.k = 0;
      g.use('planks').plate([[-0.3, -0.26], [0.32, -0.28], [0.22, -0.1], [0.4, 0.05], [0.25, 0.27], [-0.28, 0.25], [-0.36, 0.05]], -0.025, 0.025);
    }),
  ],
  metal: () => [
    model('db-m0', (g) => {
      g.ao.k = 0;
      g.use('paint', '#c9a23a').rod([-0.7, 0, 0], [0.05, 0.05, 0.02], 0.028, 6).rod([0.05, 0.05, 0.02], [0.6, -0.1, 0.2], 0.028, 6);
    }),
    model('db-m1', (g) => {
      g.ao.k = 0;
      g.use('steel', '#aab0b8').surf((u, v) => [(u - 0.5) * 0.9, Math.sin(u * 7 + v * 2) * 0.07 + (v - 0.5) * (u - 0.4) * 0.3, (0.5 - v) * 0.6], 8, 3);
      g.surf((u, v) => [(0.5 - u) * 0.9, Math.sin((1 - u) * 7 + v * 2) * 0.07 + (v - 0.5) * (0.6 - u) * 0.3 - 0.01, (0.5 - v) * 0.6], 8, 3);
    }),
  ],
  glass: () => [
    model('db-g0', (g) => {
      g.ao.k = 0;
      g.use('glass').plate([[-0.14, -0.1], [0.12, -0.06], [0.05, 0.16]], -0.006, 0.006);
    }),
    model('db-g1', (g) => {
      g.ao.k = 0;
      g.use('glass').plate([[-0.08, -0.16], [0.1, 0.02], [-0.04, 0.12]], -0.006, 0.006);
    }),
  ],
  tile: () => [
    model('db-t0', (g) => {
      g.ao.k = 0;
      g.use('roof', '#c06848').surf((u, v) => [(u - 0.5) * 0.24, Math.sin(u * Math.PI) * 0.07, (0.5 - v) * 0.3 * (0.6 + 0.4 * u)], 5, 1);
      g.surf((u, v) => [(0.5 - u) * 0.24, Math.sin(u * Math.PI) * 0.07 - 0.015, (0.5 - v) * 0.3 * (0.6 + 0.4 * u)], 5, 1);
    }),
  ],
};
