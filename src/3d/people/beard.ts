/* ============================================================
 *  GENTE — BARBA E BIGODE: mechas de verdade plantadas na pele do rosto. A raiz de cada mecha é um ponto da
 *  malha, então ela acompanha a boca quando a pessoa fala ou ri.
 *  As regiões são marcadas no desenho do rosto (igual para todo mundo): x desce da testa ao queixo, t = distância do meio.
 * ============================================================ */
import type { Look } from './look';
import { KIND, type Part } from './shape';

const W = 744;
const H = 1392;
const MID = 695.5;
const st = (a: number, b: number, v: number): number => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
export type Zone = 'mous' | 'chin' | 'side';
/** quanto de pelo nasce num ponto do rosto (0..1); também pinta a barba rala na pele */
export function zone(z: Zone, x: number, t: number): number {
  if (z === 'mous') {
    // do nariz ao lábio, descendo um pouco no canto da boca
    const top = 518 + st(16, 60, t) * 40;
    const bot = 551 + st(8, 56, t) * 34;
    return st(top - 5, top + 5, x) * (1 - st(bot - 4, bot + 7, x)) * (1 - st(41, 55, t));
  }
  if (z === 'chin') return st(596, 610, x) * (1 - st(664, 690, x)) * (1 - st(70, 104, t)) + st(570, 584, x) * (1 - st(600, 620, x)) * st(66, 76, t) * (1 - st(92, 106, t));
  // da costeleta ao queixo
  const edge = 545 - st(90, 235, t) * 125;
  return st(edge - 6, edge + 22, x) * (1 - st(650, 684, x + (t - 90) * 0.32)) * st(84, 104, t) * (1 - st(246, 262, t));
}

/** triângulo do rosto com o passo do desenho em 3D */
export function cards(head: Part, b: NonNullable<Look['beard']>): Part[] {
  const len = b.len ?? 0.014;
  const zs = (['mous', 'chin', 'side'] as Zone[]).filter((z) => (b[z] ?? 0) > 0.02);
  if (!zs.length) return [];
  let s = 4711;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const { pos, nor, uv } = head;
  const ix = head.ix[0];
  const P: number[] = [], N: number[] = [], U: number[] = [], A: number[] = [], C: number[] = [], I: number[] = [], I1: number[] = [];
  const mo: (number[] | null)[] = (head.morph ?? []).map((m) => (m ? [] : null));
  let count = 0;
  const v3 = (a: Float32Array, i: number): [number, number, number] => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
  for (let i = 0; i < ix.length; i += 3) {
    const [a, q, c] = [ix[i], ix[i + 1], ix[i + 2]];
    const ux = uv[a * 2] * W;
    if (ux < 400) continue;
    const pa = v3(pos, a), pb = v3(pos, q), pc = v3(pos, c);
    const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const du1 = (uv[q * 2] - uv[a * 2]) * W, dv1 = (uv[q * 2 + 1] - uv[a * 2 + 1]) * H;
    const du2 = (uv[c * 2] - uv[a * 2]) * W, dv2 = (uv[c * 2 + 1] - uv[a * 2 + 1]) * H;
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-6) continue;
    const tu = [0, 1, 2].map((k) => (e1[k] * dv2 - e2[k] * dv1) / det); // para baixo no rosto
    const tv = [0, 1, 2].map((k) => (e2[k] * du1 - e1[k] * du2) / det); // para o lado
    const ar = 0.5 * Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]);
    for (const z of zs) {
      const dens = (z === 'mous' ? 1150000 : 420000) * ar;
      let n = Math.floor(dens) + (rnd() < dens % 1 ? 1 : 0);
      while (n-- > 0) {
        let r1 = rnd(), r2 = rnd();
        if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const r0 = 1 - r1 - r2;
        const x = ux + du1 * r1 + du2 * r2;
        const y = uv[a * 2 + 1] * H + dv1 * r1 + dv2 * r2;
        const t = Math.abs(y - MID);
        const d = zone(z, x, t) * (b[z] ?? 0);
        if (d < 0.3 || rnd() > d) continue; // fio solto na borda parece lasca: ali fica só a barba rala da pele
        const side = y > MID ? 1 : -1;
        const g = (m: Float32Array): number[] => [0, 1, 2].map((k) => m[a * 3 + k] * r0 + m[q * 3 + k] * r1 + m[c * 3 + k] * r2);
        const root = g(pos), nn = g(nor);
        // sentido do pelo
        const out = z === 'mous' ? 0.03 + st(10, 55, t) * 0.22 : z === 'side' ? -0.15 : 0.12;
        const dn = z === 'mous' ? 1.0 - st(0, 60, t) * 0.25 : 1;
        const jit = (rnd() - 0.5) * (z === 'mous' ? 0.2 : 0.5);
        let f = [0, 1, 2].map((k) => tu[k] * (dn + jit * 0.3) + tv[k] * side * (out + jit));
        const fl = Math.hypot(f[0], f[1], f[2]) || 1;
        f = f.map((v) => v / fl);
        const L = len * (z === 'mous' ? (1 - 0.35 * st(30, 54, t)) * (0.62 + 0.38 * st(560, 525, x)) : 1) * (z === 'mous' ? 0.8 + rnd() * 0.4 : 0.75 + rnd() * 0.45) * (0.5 + 0.5 * d);
        const lift = z === 'mous' ? 0.24 : 0.42;
        const wd = (z === 'mous' ? 0.55 : 0.5) * (0.003 + rnd() * 0.0016) * (0.7 + len * 22);
        const tw = (rnd() - 0.5) * 0.5;
        let sx = f[1] * nn[2] - f[2] * nn[1] + nn[0] * tw, sy = f[2] * nn[0] - f[0] * nn[2] + nn[1] * tw, sz = f[0] * nn[1] - f[1] * nn[0] + nn[2] * tw;
        const sl = Math.hypot(sx, sy, sz) || 1;
        sx /= sl; sy /= sl; sz /= sl;
        const col = Math.floor(rnd() * 4);
        const o = P.length / 3;
        const grey = rnd() < (b.grey ?? 0) ? 0.42 + rnd() * 0.12 : (0.3 + rnd() * 0.1) * Math.min(1, (b.grey ?? 0) * 1.7);
        const shade = 0.92 + rnd() * 0.14;
        for (let j = 0; j < (z === 'mous' ? 3 : 4); j++) {
          const h = j / (z === 'mous' ? 2 : 3);
          const up = lift * h * (1 - 0.62 * h);
          const gr = 0.16 * h * h;
          for (const e of [-1, 1]) {
            const w = (e * wd * (1 - 0.35 * h)) / 2;
            P.push(root[0] + (f[0] * h + nn[0] * up) * L + sx * w - nn[0] * 0.0004, root[1] + (f[1] * h + nn[1] * up - gr) * L + sy * w - nn[1] * 0.0004, root[2] + (f[2] * h + nn[2] * up) * L + sz * w - nn[2] * 0.0004);
            // sombreia quase como a pele por baixo: sem cara de papel
            const nx = nn[0] + f[0] * (h - 0.4) * 0.7 + sx * e * 0.35, ny = nn[1] + f[1] * (h - 0.4) * 0.7 + sy * e * 0.35, nz = nn[2] + f[2] * (h - 0.4) * 0.7 + sz * e * 0.35;
            const nl = Math.hypot(nx, ny, nz) || 1;
            N.push(nx / nl, ny / nl, nz / nl);
            U.push((col + (e + 1) / 2) / 4, h);
            A.push((z === 'mous' ? 0.72 : 0.55) + (z === 'mous' ? 0.28 : 0.45) * h);
            C.push(grey, shade, 0);
          }
          if (j) {
            const v = o + j * 2;
            const T = [v - 2, v - 1, v, v, v - 1, v + 1];
            I.push(...T);
            if (count % 3 === 0) I1.push(...T);
          }
        }
        mo.forEach((m, k) => { if (m) { const e = g(head.morph![k]!); for (let j = 0; j < (z === 'mous' ? 6 : 8); j++) m.push(e[0], e[1], e[2]); } });
        count++;
      }
    }
  }
  const n = P.length / 3;
  const si = new Uint8Array(n * 4);
  const sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = 6; sw[i * 4] = 255; }
  return [{
    id: 'beard', tile: 'mecha', hair: true, kind: KIND.hair, rough: 0.55, pos: Float32Array.from(P), nor: Float32Array.from(N), uv: Float32Array.from(U), si, sw,
    ix: [Uint16Array.from(I), Uint16Array.from(I1), new Uint16Array(0)], ao: Float32Array.from(A), tint: Float32Array.from(C), morph: mo.map((m) => (m ? Float32Array.from(m) : null)),
  }];
}
