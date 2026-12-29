/* ============================================================
 *  DESASTRES 3 — as casas dos mapas de vila: sobrados com escada por dentro e telhado que dá para usar de
 *  refúgio, mirante de concreto e carros, tudo com apoio de verdade (src/3d/break). A planta vem de town.ts.
 * ============================================================ */
import { type Kit } from '../../../3d/break';
import { type Cidade, carro, CORES, sobrado, torre } from './cidade';
import { Nav } from './nav';
import type { TownPlan } from './town';

const hex = (c: string) => parseInt(c.slice(1), 16);
/** paredes dos mapas são cores de bala: puxa para a tinta de parede de verdade */
const tinta = (c: string) => {
  const v = hex(c);
  const [r, g, b] = [v >> 16, (v >> 8) & 255, v & 255];
  const m = (r + g + b) / 3;
  const f = (q: number) => Math.round(Math.min(235, (q * 0.72 + m * 0.28) * 0.9));
  return (f(r) << 16) | (f(g) << 8) | f(b);
};
export function buildVila(kit: Kit, plan: TownPlan, estilo: 'plaster' | 'wood' | 'brick' | 'metal', plano: boolean): Cidade {
  const c: Cidade = { houses: [], high: [], open: [], trees: [], beds: [], nav: new Nav((p) => kit.partOk(p)), climbs: [], muros: [] };
  plan.lots.forEach((L, i) => {
    const { w, d } = L;
    const zf = L.z - L.d / 2; // porta para −z
    const [cx, cz] = [L.x, zf + d / 2];
    const [n0, h0, g0, k0] = [c.nav.n.length, c.houses.length, c.high.length, c.climbs.length];
    kit.turn = { x: cx, z: cz };
    sobrado(kit, c, cx - w / 2, cz + d / 2, w, d, { cor: tinta(L.wall), telha: plano || i % 3 === 2 ? undefined : tinta(L.roof), out: estilo === 'wood' ? 'board' : estilo === 'brick' ? 'brick' : 'plaster', venez: tinta(L.roof), piso: true });
    kit.turn = null;
    const vira = (p: { x: number; z: number }) => {
      p.x = cx * 2 - p.x;
      p.z = cz * 2 - p.z;
    };
    c.nav.n.slice(n0).forEach(vira);
    c.houses.slice(h0).forEach((h) => {
      vira(h);
      const q = h.inner;
      [q.x0, q.x1, q.z0, q.z1] = [cx * 2 - q.x1, cx * 2 - q.x0, cz * 2 - q.z1, cz * 2 - q.z0];
    });
    c.high.slice(g0).forEach(vira);
    c.climbs.slice(k0).forEach((k) => {
      k.name += ' ' + (i + 1);
      k.path.forEach(vira);
    });
    // porta: fora e dentro
    c.nav.add(cx - w / 4, 0, zf - 1.1);
    c.nav.add(cx - w / 4, 0.14, zf + 1.2);
  });
  const { x, z } = plan.hill;
  torre(kit, c, { xRua: x + 3.8, sx: 1, zF: z + 3.8, sz: -1, T: 7.6, D: 7.6, N: 3, nome: 'mirante', tom: 0, aberta: true, piso: true });
  c.nav.add(x, 0, z + 5);
  const b = kit.block('rua', [], 1);
  plan.parking.forEach((p, i) => {
    if (i % 3 === 2) return;
    // vagas deitadas no eixo x
    carro(kit, b, p.x, 0, p.z, p.ry + (i % 2 ? Math.PI : 0), CORES[(i * 3) % CORES.length]);
  });
  return c;
}
