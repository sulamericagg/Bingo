/* GARIMPO — pá de bico: cabo de madeira com punho em D, encabadouro de aço, lâmina côncava com
 * nervuras, fio polido e barro. Cabo ao longo de +z: punho em z = −0.2, bico em z ≈ 1.27. */
import type * as THREE from 'three';
import { S } from '../../../3d/model/mats';
import { type Mb, part, type P2, type P3 } from '../../../3d/model/mb';

function shovel(b: Mb, grip: boolean): void {
  const wood = 0xb98246;
  const q = b.lo ? 7 : 12;
  b.use(S.wood, wood).loft(
    [-0.13, 0, 0.35, 0.62, 0.78].map((z, i) => {
      const r = [0.0165, 0.0185, 0.0205, 0.019, 0.0165][i];
      const y = 0.012 * Math.sin((z + 0.13) * 3.2);
      return Array.from({ length: q }, (_, k) => [Math.cos((k / q) * 6.2832) * r, y + Math.sin((k / q) * 6.2832) * r, z] as P3);
    }),
    70,
  );
  if (grip) {
    // punho em D: garfo de aço e travessa de madeira
    b.use(S.steel, 0x8d9297).both(() => b.tube([[0.008, 0.002, -0.09], [0.028, 0.002, -0.125], [0.058, 0.002, -0.165], [0.06, 0.002, -0.205]], 0.0085, b.lo ? 5 : 8, b.lo ? 1 : 4));
    b.lathe([[0.0195, -0.13], [0.022, -0.128], [0.022, -0.055], [0.0195, -0.05]], 'z', 0, 0, 0, q);
    b.use(S.wood, 0x9c6a36).lathe([[0, -0.062], [0.013, -0.062], [0.0175, -0.045], [0.0185, 0], [0.0175, 0.045], [0.013, 0.062], [0, 0.062]], 'x', 0, 0.002, -0.2, q);
  }
  // lâmina: côncava, ombros com pisadeira, bico; frente e verso
  const W = (v: number): number => (v < 0.62 ? 0.118 + 0.012 * v : 0.1255 * Math.sqrt(Math.max(0, 1 - ((v - 0.62) / 0.39) ** 2)));
  const pt = (off: number) => (u: number, v: number): P3 => {
    const x = (u * 2 - 1) * W(v);
    const cup = 0.03 * (Math.abs(u * 2 - 1) ** 2.2);
    const rib = b.lo ? 0 : -0.009 * Math.exp(-(((u - 0.5) * 9) ** 2)) * Math.max(0, 1 - v * 1.7);
    return [x, -0.052 + cup + rib + 0.045 * (1 - v) ** 2 + 0.018 * v * v + off, 0.86 + v * 0.41];
  };
  const nu = b.lo ? 6 : 18;
  const nv = b.lo ? 5 : 18;
  b.use([0.38, 0.85, 0.25, 0.35], 0x6d747a);
  b.surf(pt(0.0025), nu, nv, { crease: 50 });
  b.surf(pt(-0.0025), nu, nv, { crease: 50, flip: true });
  // pisadeira dobrada e encabadouro
  b.use([0.4, 0.8, 0.2, 0.3], 0x5f666c).both(() => b.tube([[0.03, 0.0, 0.862], [0.075, 0.012, 0.86], [0.117, 0.026, 0.862]], 0.0062, b.lo ? 5 : 8, 2));
  const n = b.lo ? 7 : 12;
  b.loft(
    ([[0.66, 0.021, 0.021, 0.008], [0.78, 0.0225, 0.0225, 0.003], [0.87, 0.026, 0.02, -0.012], [0.96, 0.02, 0.01, -0.038], [1.05, 0.006, 0.003, -0.05]] as [number, number, number, number][]).map(([z, rx, ry, y]) => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * 6.2832) * rx, y + Math.sin((k / n) * 6.2832) * ry, z] as P3)),
    60,
  );
  b.fine(() => {
    b.use(S.steel, 0xb8bdc2).cyl(0.0055, 0.05, 'x', 0, 0.006, 0.72, 8, 0.002).cyl(0.0055, 0.05, 'x', 0, 0.004, 0.77, 8, 0.002);
    // barro seco grudado
    b.use([0.95, 0, 0, 0.1], 0x7a4a2c);
    for (const [x, z, r] of [[0.05, 1.12, 0.02], [-0.06, 1.05, 0.016], [0.015, 1.18, 0.024], [-0.03, 1.0, 0.012]]) b.ball(r, x, -0.046, z, 7, 1.3, 0.28, 1.1);
  });
  // fio polido
  if (b.lo) return;
  const edge: P2[] = [];
  for (let i = 0; i <= (b.lo ? 6 : 20); i++) edge.push([i / (b.lo ? 6 : 20), 0]);
  b.use([0.22, 0.95, 0.05, 0.05], 0xcfd5da).tube(edge.map(([k]) => {
    const a = (k * 2 - 1) * 1.45;
    const v = 0.62 + 0.385 * Math.cos(a);
    return pt(0)(Math.sin(a) > 0 ? 1 : 0, Math.min(0.9999, v));
  }), 0.0028, 5, 1);
}
export function buildShovel(grip = true): THREE.Group {
  return part((b) => shovel(b, grip), 9, 0.012) as THREE.Group;
}
