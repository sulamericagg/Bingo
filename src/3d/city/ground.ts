/* ============================================================
 *  CIDADE — chão: asfalto contínuo (nenhuma guia atravessa a rua), quarteirões com calçada de quina
 *  arredondada, guia, sarjeta, rebaixo com piso tátil, faixa de pedestre, linha de retenção, linha central,
 *  bueiros, bocas de lobo, remendos. Tudo numa malha só, com o material furável de src/3d/break.
 * ============================================================ */
import { KS, S } from '../break/mat';
import { rnd, tone } from '../model/build';
import { Mb, type P2 } from '../model/mb';

/** altura da calçada */
export const CALC = 0.14;
export interface Quadra {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** desenho da calçada: 0 placas · 1 pedra portuguesa */
  piso?: number;
  /** sem detalhe (longe) */
  longe?: boolean;
}
const RAIO = 2.3;
/** contorno com quinas em arco, sentido anti-horário visto de cima */
function arred(q: { x0: number; z0: number; x1: number; z1: number }, r: number, n: number): P2[] {
  const o: P2[] = [];
  for (const [cx, cz, a0] of [[q.x1 - r, q.z1 - r, 0], [q.x0 + r, q.z1 - r, 1], [q.x0 + r, q.z0 + r, 2], [q.x1 - r, q.z0 + r, 3]] as const) for (let i = 0; i <= n; i++) o.push([cx + Math.cos((a0 + i / n) * Math.PI * 0.5) * r, cz + Math.sin((a0 + i / n) * Math.PI * 0.5) * r]);
  return o;
}
/** polígono convexo deitado, virado para cima */
export function lajota(b: Mb, p: P2[], y: number): void {
  let cx = 0;
  let cz = 0;
  for (const [x, z] of p) (cx += x / p.length), (cz += z / p.length);
  const c = b.vert(cx, y, cz, 0, 1, 0);
  const v = p.map(([x, z]) => b.vert(x, y, z, 0, 1, 0));
  for (let i = 0; i < p.length; i++) b.tri(c, v[(i + 1) % p.length], v[i]);
}
export const ret = (b: Mb, x0: number, z0: number, x1: number, z1: number, y: number): void => lajota(b, [[x1, z1], [x0, z1], [x0, z0], [x1, z0]], y);

export interface Ruas {
  /** eixos das ruas (iguais em x e z) e meia-largura */
  eixos: number[];
  hw: number;
  /** até onde vai o detalhe */
  perto: number;
  /** tamanho do asfalto */
  R: number;
}
/** marca de tinta */
const T = 0.012;

export function chao(b: Mb, qs: Quadra[], ru: Ruas): void {
  const { hw, perto } = ru;
  // asfalto: uma placa só, inteira
  b.use(KS.asphalt, 0x4b4a48);
  ret(b, -ru.R, -ru.R, ru.R, ru.R, 0);
  for (const q of qs) {
    const n = q.longe ? 2 : b.lo ? 5 : 10;
    const r = Math.min(RAIO, (q.x1 - q.x0) * 0.3);
    const fora = arred(q, r, n);
    const g = 0.17;
    const dentro = arred({ x0: q.x0 + g, z0: q.z0 + g, x1: q.x1 - g, z1: q.z1 - g }, Math.max(0.05, r - g), n);
    // guia: face vertical, quina chanfrada e topo
    b.use(S.concrete, 0xb3ada1);
    const N = fora.length;
    const bev = 0.035;
    const mid = arred({ x0: q.x0 + bev, z0: q.z0 + bev, x1: q.x1 - bev, z1: q.z1 - bev }, Math.max(0.05, r - bev), n);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const [ax, az] = fora[i];
      const [bx, bz] = fora[j];
      if (Math.hypot(bx - ax, bz - az) < 1e-4) continue;
      const l = Math.hypot(bz - az, bx - ax);
      const nx = (bz - az) / l;
      const nz = -(bx - ax) / l;
      const face = (p: P2, y0: number, q2: P2, y1: number, r2: P2, s2: P2, ny: number, w = 0) => {
        const k = 1 / Math.hypot(1, ny);
        const a = b.vert(p[0], y0, p[1], nx * k, ny * k, nz * k, w);
        const c = b.vert(q2[0], y0, q2[1], nx * k, ny * k, nz * k, w);
        const d = b.vert(r2[0], y1, r2[1], nx * k, ny * k, nz * k, w);
        const e = b.vert(s2[0], y1, s2[1], nx * k, ny * k, nz * k, w);
        b.quad(a, e, d, c);
      };
      face(fora[i], -0.05, fora[j], CALC - bev, fora[j], fora[i], 0);
      face(fora[i], CALC - bev, fora[j], CALC, mid[j], mid[i], 1, 0.1);
      const up = (p: P2) => b.vert(p[0], CALC, p[1], 0, 1, 0);
      b.quad(up(mid[i]), up(dentro[i]), up(dentro[j]), up(mid[j]));
      // sarjeta: faixa de concreto rente ao asfalto
      if (!q.longe) {
        b.use(S.concrete, 0x8b877f);
        const s0 = b.vert(ax, 0.008, az, 0, 1, 0);
        const s1 = b.vert(bx, 0.008, bz, 0, 1, 0);
        const s2 = b.vert(bx + nx * 0.3, 0.006, bz + nz * 0.3, 0, 1, 0);
        const s3 = b.vert(ax + nx * 0.3, 0.006, az + nz * 0.3, 0, 1, 0);
        b.quad(s0, s1, s2, s3);
        b.use(S.concrete, 0xb3ada1);
      }
    }
    // juntas da guia
    if (!q.longe && !b.lo) {
      b.use(S.concrete, 0x98928a);
      for (let x = q.x0 + r; x < q.x1 - r; x += 1) for (const z of [q.z0, q.z1]) b.box(0.012, CALC + 0.004, 0.19, x, CALC / 2, z + (z === q.z0 ? 0.085 : -0.085), 0);
      for (let z = q.z0 + r; z < q.z1 - r; z += 1) for (const x of [q.x0, q.x1]) b.box(0.19, CALC + 0.004, 0.012, x + (x === q.x0 ? 0.085 : -0.085), CALC / 2, z, 0);
    }
    b.use(KS.paving(q.piso ?? 0), 0xaaa498);
    lajota(b, dentro, CALC);
  }
  if (b.far) return;
  // tinta e ferragens
  const br = 0xe6e2d6;
  const am = 0xd9a62e;
  for (const e of ru.eixos)
    for (const eixo of ['x', 'z'] as const) {
      // u corre ao longo da rua, w atravessa
      const P = (u0: number, w0: number, u1: number, w1: number, c: number) => {
        b.use(KS.road, c);
        if (eixo === 'x') ret(b, u0, e + w0, u1, e + w1, T);
        else ret(b, e + w0, u0, e + w1, u1, T);
      };
      const cr = [...ru.eixos].sort((a, c) => a - c);
      const lim = [-ru.R, ...cr, ru.R];
      for (let k = 0; k < lim.length - 1; k++) {
        const a = k === 0 ? lim[0] : lim[k] + hw;
        const c = k === lim.length - 2 ? lim[lim.length - 1] : lim[k + 1] - hw;
        // recuo: faixa de pedestre e retenção de cada lado do cruzamento
        const ra = k === 0 ? 0 : 4.6;
        const rc = k === lim.length - 2 ? 0 : 4.6;
        if (Math.abs(e) > perto + 40) continue;
        // dupla contínua amarela no miolo da quadra
        for (const s of [-1, 1]) P(a + ra, s * 0.12 - 0.045, c - rc, s * 0.12 + 0.045, am);
        const det = (u: number) => Math.hypot(u, e) < perto;
        for (const [on, u, s] of [[k > 0, a, 1], [k < lim.length - 2, c, -1]] as const) {
          if (!on || !det(u)) continue;
          // faixa: listras no sentido da rua
          const nl = Math.floor((hw * 2 - 0.7) / 0.9);
          for (let i = 0; i < nl; i++) {
            const w0 = -hw + 0.55 + i * 0.9;
            P(Math.min(u + s * 1.0, u + s * 3.4), w0, Math.max(u + s * 1.0, u + s * 3.4), w0 + 0.46, br);
          }
          // retenção só na mão que chega
          const lado = (eixo === 'x' ? 1 : -1) * s;
          P(Math.min(u + s * 4.0, u + s * 4.35), lado > 0 ? 0.25 : -hw + 0.4, Math.max(u + s * 4.0, u + s * 4.35), lado > 0 ? hw - 0.4 : -0.25, br);
        }
        // remendos do asfalto
        if (!b.lo)
          for (let i = 0; i < (rnd(k * 31 + e * 1.7 + (eixo === 'x' ? 4 : 9)) > 0.55 ? 1 : 0); i++) {
            const u = a + 5 + rnd(i * 7 + k * 13 + e * 2.3 + (eixo === 'x' ? 0 : 57)) * Math.max(1, c - a - 10);
            if (!det(u)) continue;
            const w = (rnd(i + k * 5 + e * 3) - 0.5) * hw * 1.2;
            b.use(KS.asphalt, tone(0x4b4a48, 0.87));
            const p: P2[] = [];
            for (let j = 0; j < 10; j++) {
              const an = (j / 10) * Math.PI * 2;
              const rr = (0.5 + 0.35 * rnd(j + k * 11 + e * 3.1)) * (1 + 0.4 * Math.abs(Math.cos(an)));
              const uu = u + Math.cos(an) * rr * 1.5;
              const ww = w + Math.sin(an) * rr;
              p.push(eixo === 'x' ? [uu, e + ww] : [e - ww, uu]);
            }
            lajota(b, p, 0.007);
          }
      }
    }
  // bueiros redondos no asfalto e bocas de lobo na guia
  for (const [x, z] of ru.eixos.flatMap((e) => [[e + 1.5, 3.2], [e - 1.4, -4.1], [2.6, e - 1.4], [-5.1, e + 1.5]] as P2[])) {
    b.use(S.iron, 0x3a3835).cyl(0.4, 0.02, 'y', x, 0.004, z, 20, 0);
    b.use([0.5, 0.6, 0.2, 0.15], 0x6a6762).cyl(0.35, 0.02, 'y', x, 0.009, z, 20, 0);
    b.fine(() => {
      for (let i = -3; i <= 3; i++) b.box(0.56 - Math.abs(i) * 0.1, 0.006, 0.035, x, 0.021, z + i * 0.085, 0);
    });
  }
  for (const q of qs)
    if (!q.longe)
      for (const s of [-1, 1]) {
        const x = (q.x0 + q.x1) / 2 + s * 3.1;
        for (const z of [q.z0, q.z1]) {
          const d = z === q.z0 ? -1 : 1;
          b.use(S.iron, 0x1c1c1b).box(0.8, 0.012, 0.34, x, 0.008, z + d * 0.18, 0);
          b.use([0.5, 0.6, 0.2, 0.15], 0x66625c);
          for (let i = 0; i < (b.lo ? 5 : 9); i++) b.box(0.035, 0.02, 0.34, x - 0.36 + (0.72 * i) / (b.lo ? 4 : 8), 0.013, z + d * 0.18, 0);
          b.use(S.iron, 0x161615).box(0.7, 0.085, 0.02, x, 0.06, z + d * 0.004, 0);
        }
      }
  // rebaixo e piso tátil em cada ponta de faixa
  for (const q of qs) {
    if (q.longe) continue;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const)
      for (const eixo of ['x', 'z'] as const) {
        const ex = sx > 0 ? q.x1 : q.x0;
        const ez = sz > 0 ? q.z1 : q.z0;
        // só onde há rua com faixa
        if (Math.min(...ru.eixos.map((e) => Math.abs(Math.abs(ex) - Math.abs(e)))) > hw + 0.1 || Math.hypot(ex, ez) > perto) continue;
        const u = 2.2;
        const at = (a: number, c: number): P2 => (eixo === 'x' ? [ex - sx * (u + 1.0 + a), ez - sz * c] : [ex - sx * c, ez - sz * (u + 1.0 + a)]);
        void at;
        const [mx, mz] = eixo === 'x' ? [ex - sx * u, ez - sz * 0.62] : [ex - sx * 0.62, ez - sz * u];
        b.use(KS.paving(0.5), 0xc9932b);
        const L = eixo === 'x' ? [1.1, 0.25] : [0.25, 1.1];
        ret(b, mx - L[0] / 1, mz - L[1], mx + L[0] / 1, mz + L[1], CALC + 0.006);
        // rampinha de concreto que mata o degrau da guia
        b.use(S.concrete, 0xa39d92);
        const w = 1.05;
        const [ox, oz] = eixo === 'x' ? [0, sz] : [sx, 0];
        const [px, pz] = eixo === 'x' ? [1, 0] : [0, 1];
        const bx = eixo === 'x' ? mx : ex;
        const bz = eixo === 'x' ? ez : mz;
        const nn = 1 / Math.hypot(1, 0.4);
        const v = [[-w, 0, CALC + 0.004], [w, 0, CALC + 0.004], [w * 0.92, 0.36, 0.012], [-w * 0.92, 0.36, 0.012]].map(([a, o, y]) => b.vert(bx + px * a + ox * o, y, bz + pz * a + oz * o, ox * 0.4 * nn, nn, oz * 0.4 * nn));
        const flip = (eixo === 'x' ? -oz : ox) > 0;
        if (flip) b.quad(v[0], v[1], v[2], v[3]);
        else b.quad(v[0], v[3], v[2], v[1]);
      }
  }
}
