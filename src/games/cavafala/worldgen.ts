/* ============================================================
 *  CAVA & FALA — mapa da ARENA: ilha flutuante sobre o vazio.
 *  (o mundo da vila mora em mundo.ts)
 * ============================================================ */
import { M } from './data';
import { fbm2, noise3, smooth } from './noise';
import { Terrain } from './terrain';

/** ilha flutuante da arena */
export function genArena(vs: number, detail: boolean, seed: number): { T: Terrain; topY: number; R: number } {
  const n = Math.round(44 / vs / 16) * 16;
  const ny = Math.round(28 / vs / 16) * 16;
  const size = n * vs;
  const T = new Terrain({ nx: n, ny, nz: n, vs, ox: -size / 2, oy: 0, oz: -size / 2 }, null, detail);
  const topY = 18;
  const R = Math.min(17, size / 2 - 3);
  const D = T.d;
  const Mm = T.m;
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++) {
      const x = T.ox + i * vs,
        z = T.oz + k * vs;
      const ang = Math.atan2(z, x);
      const rEdge = R * (0.86 + fbm2(Math.cos(ang) * 2 + 5, Math.sin(ang) * 2 + 5, seed, 3) * 0.28);
      const r = Math.hypot(x, z);
      const top = topY + (fbm2(x * 0.08, z * 0.08, seed + 1, 3) - 0.5) * 2.4 + smooth(rEdge * 0.2, 0, r) * 1.2;
      for (let j = 0; j < ny; j++) {
        const y = j * vs;
        const q = (k * ny + j) * n + i;
        // perfil: topo achatado, fundo em cone (pinga para baixo)
        const below = top - y;
        const depthK = Math.max(0, below) / 13;
        const rAt = rEdge * Math.max(0, 1 - depthK * depthK * 0.95);
        let d = Math.min(top - y, rAt - r);
        d = Math.max(-3, Math.min(3, d));
        if (y < 2.5) d = Math.min(d, -1);
        let m: number;
        if (below < 0.7) m = r > rEdge - 1.6 ? M.Areia : M.Grama;
        else if (below < 2.6) m = M.Terra;
        else {
          const v = noise3(x * 0.25, y * 0.25, z * 0.25, seed + 3);
          m = v > 0.8 ? M.Cristal : v < 0.13 ? M.Ouro : v > 0.6 ? M.Argila : below > 6 ? M.Pedra : M.Terra;
        }
        D[q] = d;
        Mm[q] = m;
      }
    }
  T.recount();
  T.markAllDirty();
  return { T, topY, R };
}
