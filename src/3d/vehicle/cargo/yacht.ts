/* ============================================================
 *  CARGAS — iate de passeio (desenho próprio) no berço de aço: casco em V com proa lançada, faixa dourada,
 *  vigias, cabine de vidro corrido, praça de popa com sofá, teca, guarda-mancebo, arco com radar,
 *  hélices e lemes à mostra. Popa em −z, proa em +z; y = 0 no piso da prancha.
 * ============================================================ */
import { hull } from '../../model/hull';
import { S } from '../../model/mats';
import { clamp, mix, rpoly, type Mb, type P2, type P3 } from '../../model/mb';
import { lamp, seat, steering } from '../../model/parts';
import { strap, wide } from './tie';

const L = 11.4;
const Z0 = -5.5;
const Y0 = 0.34;
const WHITE = 0xf6f5f0;
const NAVY = 0x16345f;
const GOLD = 0xd9a520;
const TEAK = 0xa8713e;
const CREAM = 0xe9dfcb;
const keel = (u: number) => (u < 0.6 ? 0 : 1.08 * ((u - 0.6) / 0.4) ** 2.2);
const sheer = (u: number) => 1.5 + 0.52 * u * u;
const half = (u: number) => (u < 0.45 ? 1.62 + 0.09 * Math.sin((u / 0.45) * 1.57) : 1.71 * (1 - ((u - 0.45) / 0.55) ** 2.5)) + 0.015;
const chX = (u: number) => half(u) * (0.9 - 0.42 * u * u);
const chY = (u: number) => keel(u) + 0.4 - 0.08 * u;
const zAt = (u: number, y: number) => Z0 + L * u * (0.885 + 0.115 * clamp(y / 1.9, 0, 1));
/** costado: v 0 (quina) a 1 (borda), abrindo para fora perto da proa */
const top = (u: number, v: number, o = 0): P3 => {
  const y = mix(chY(u), sheer(u), v);
  o *= OUT;
  return [mix(chX(u), half(u), v ** (0.75 + 1.1 * u * u)) + o, y, zAt(u, y)];
};
/** de longe as faixas saem mais do casco (senão brigam com ele) */
let OUT = 1;
const X = (u: number) => half(u) - 0.1;

function prop(b: Mb, x: number, y: number, z: number): void {
  b.use([0.25, 0.9, 0.05, 0], 0xc79a3c).lathe([[0, -0.1], [0.05, -0.07], [0.06, 0.05], [0.045, 0.09]], 'z', x, y, z, 12);
  for (let i = 0; i < 4; i++)
    b.at(x, y, z, () => {
      b.surf((u, v) => {
        const r = 0.05 + u * 0.2;
        const w = 0.1 * Math.sin(0.35 + u * 2.6);
        const a = (v - 0.5) * 2;
        return [a * w, r - a * a * 0.02, a * w * (0.75 - u * 0.3)];
      }, 5, 3, { two: 0.008 });
    }, 0, 0, (i * Math.PI) / 2);
}

/** a carga vai um pouco à frente: a plataforma de banho não encosta nas rampas */
export const yacht = (b: Mb): void => void b.at(0, 0, 0.55, () => boat(b));
function boat(b: Mb): void {
  OUT = b.far ? 4 : 1;
  b.at(0, Y0, 0, () => {
    const nu = b.lo ? 14 : 38;
    const nv = b.lo ? 4 : 9;
    b.both(() => {
      // fundo (azul-escuro) com friso de quina
      b.use(S.paintMatte, NAVY).surf((u, v) => {
        const y = mix(keel(u), chY(u), v ** 1.15);
        return [chX(u) * v, y, zAt(u, y)];
      }, nu, b.lo ? 3 : 6, { flip: true, crease: 50 });
      b.use(S.paint, WHITE).surf((u, v) => top(u, v), nu, nv, { flip: true, crease: 50 });
      b.use(S.paint, GOLD).surf((u, v) => top(u, 0.02 + v * 0.07, 0.006), nu, 1, { flip: true, crease: 50 });
      b.use(S.paint, NAVY).surf((u, v) => top(u, 0.8 + v * 0.09, 0.005), nu, 1, { flip: true, crease: 50 });
      // vigias: vidro escuro corrido no costado
      b.use([0.06, 0.4, 0, 0], 0x14202b).surf((u, v) => top(mix(0.45, 0.74, u) + (v - 0.5) * 0.02, 0.42 + v * 0.26 * Math.sin(Math.min(1, u * 5) * 1.57) * Math.sin(Math.min(1, (1 - u) * 3) * 1.57), 0.007), b.lo ? 12 : 16, 2, { flip: true, crease: 50 });
      // verdugo e tubo do guarda-mancebo
      const nt = b.lo ? 9 : 20;
      b.use(S.rubber, 0x22252a).tube(Array.from({ length: nt }, (_, i) => top((i / (nt - 1)) * 0.995, 0.955, 0.012)), 0.028, b.lo ? 4 : 7, b.lo ? 1 : 2);
      b.use(S.chrome, 0xdfe4e8);
      const h = (u: number) => 0.52 * Math.min(1, (u - 0.44) * 9);
      const rl = (u: number, k: number): P3 => [Math.max(0.02, X(u) - 0.02), sheer(u) + h(u) * k, zAt(u, sheer(u)) - 0.12];
      b.tube(Array.from({ length: 9 }, (_, i) => rl(0.44 + (i / 8) * 0.54, 1)), 0.016, 6, b.lo ? 1 : 3);
      b.fine(() => b.tube(Array.from({ length: 9 }, (_, i) => rl(0.5 + (i / 8) * 0.48, 0.5)), 0.008, 5, 2));
      for (const u of [0.54, 0.64, 0.74, 0.84, 0.93]) b.bar(rl(u, 0), rl(u, 1), 0.012, 6);
      // cunhos
      for (const u of [0.04, 0.5, 0.88]) b.at(X(u) - 0.03, sheer(u) + 0.05, zAt(u, 1.6), () => b.cyl(0.014, 0.2, 'z', 0, 0.02, 0, 6, 0.004).box(0.03, 0.05, 0.08, 0, -0.01, 0, 0.008));
      // eixo, hélice e leme
      b.use(S.chrome, 0xb9bec4).bar([0.62, 0.22, -3.2], [0.62, -0.02, -4.75], 0.022, 7).bar([0.62, 0.0, -4.6], [0.62, 0.34, -4.55], 0.02, 5);
      prop(b, 0.62, -0.03, -4.86);
      b.use(S.paintMatte, NAVY).plate(rpoly([[-5.34, -0.16], [-5.12, -0.16], [-5.06, 0.32], [-5.42, 0.32]], 0.03), 0.04, 0.62, 0, 0, 0.012);
      // flape do estabilizador
      b.use(S.chrome, 0xb9bec4).box(0.5, 0.015, 0.26, 1.05, 0.3, -5.6, 0.004, 0.12);
    });
    // espelho de popa e plataforma de banho em teca
    const tr: P2[] = [[0, 0], [chX(0), chY(0)], [half(0), sheer(0)], [-half(0), sheer(0)], [-chX(0), chY(0)]];
    b.use(S.paint, WHITE).face(tr, 0.05, 0, 0, Z0 + 0.01, 0.006);
    b.use(S.paint, WHITE).plan(rpoly([[-1.5, 0.05], [1.5, 0.05], [1.42, -0.72], [-1.42, -0.72]], 0.16), 0.11, 0, 0.56, Z0, 0.03);
    const deck = (w: number, z0: number, z1: number, y: number) => {
      b.use([0.75, 0, 0.1, 0.1], TEAK).box(w, 0.018, z1 - z0, 0, y, (z0 + z1) / 2, 0.004);
      b.fine(() => {
        b.use(S.rubber, 0x2a211a);
        for (let x = -w / 2 + 0.1; x < w / 2 - 0.04; x += 0.1) b.box(0.007, 0.004, z1 - z0 - 0.06, x, y + 0.0095, (z0 + z1) / 2, 0);
      });
    };
    deck(2.6, Z0 - 0.62, Z0 - 0.05, 0.623);
    // convés: proa abaulada, laterais e praça de popa rebaixada
    const uc = 0.31; // onde a praça acaba
    b.use([0.55, 0, 0.04, 0], 0xefece3).surf((u, v) => {
      const q = mix(uc, 0.995, u);
      const s = v * 2 - 1;
      return [s * half(q), sheer(q) + 0.05 * (1 - s * s) * (1 - u), zAt(q, sheer(q))];
    }, b.lo ? 8 : 20, b.lo ? 4 : 10, { crease: 50 });
    b.both(() => {
      b.use(S.paint, WHITE).surf((u, v) => {
        const q = u * uc;
        return [mix(half(q) - 0.24, half(q), v), sheer(q), zAt(q, sheer(q))];
      }, 6, 1, { crease: 50 });
      b.use([0.6, 0, 0.05, 0], 0xe6e2d6).surf((u, v) => {
        const q = u * uc;
        return [half(q) - 0.24, mix(0.98, sheer(q), v), zAt(q, sheer(q))];
      }, 6, 1, { crease: 50 });
    });
    const zc = zAt(uc, 1.5);
    deck(2.86, Z0 + 0.05, zc, 0.98);
    b.use(S.paint, WHITE).box(3.2, 0.54, 0.07, 0, 1.24, Z0 + 0.06, 0.02);
    // sofá em U, mesa
    b.use([0.72, 0, 0.05, 0], CREAM);
    b.box(2.5, 0.3, 0.62, 0, 1.14, Z0 + 0.45, 0.06).box(2.5, 0.42, 0.16, 0, 1.46, Z0 + 0.2, 0.06, -0.1);
    b.both(() => b.box(0.52, 0.3, 1.1, 1.1, 1.14, Z0 + 1.3, 0.06).box(0.14, 0.38, 1.6, 1.33, 1.44, Z0 + 1.05, 0.05));
    b.fine(() => {
      b.use(S.leather, NAVY);
      for (const x of [-0.83, 0, 0.83]) b.box(0.42, 0.34, 0.12, x, 1.48, Z0 + 0.34, 0.05, -0.2);
    });
    b.use(S.wood, 0x8a5a30).box(0.9, 0.04, 0.7, 0, 1.42, Z0 + 1.35, 0.018);
    b.use(S.chrome, 0xdfe4e8).cyl(0.04, 0.42, 'y', 0, 1.2, Z0 + 1.35, 10, 0.004);
    // cabine: vidro corrido nas laterais, para-brisa deitado e teto que avança sobre a praça
    const zb = zc;
    const zf = 2.75;
    const yT = 2.62;
    b.warp = (v) => {
      const k = clamp((v.y - 1.6) / 1, 0, 1);
      const f = clamp((v.z - 0.2) / 2.6, 0, 1);
      v.x *= 1 - 0.1 * k - 0.34 * f * f;
      const q = Math.min(1, Math.abs(v.x) / 1.2);
      if (v.z > 0.8) v.z -= 0.42 * q * q * f;
      if (v.y > yT - 0.12) v.y -= 0.06 * q * q;
    };
    hull(b, {
      sil: rpoly([[zb, 1.5], [zf, 1.56], [zf - 0.12, 1.74, 0.1], [0.72, yT - 0.04, 0.4], [-0.9, yT + 0.04, 0.6], [zb, yT, 0.03]], 0.05, b.lo ? 3 : 7),
      hw: 1.24, r: 0.1, t: 0.05, color: WHITE, inner: 0xcfc4ae, innerK: 0.2, cz: 0, glass: 0x4c6f86, glassA: 0.5,
      left: [rpoly([[zb + 0.22, 1.83], [-0.42, 1.83], [-0.42, 2.45], [zb + 0.22, 2.45]], 0.09, 5), rpoly([[-0.3, 1.83], [1.92, 1.86], [0.72, 2.44], [-0.3, 2.45]], 0.09, 5)],
      right: [rpoly([[zb + 0.22, 1.83], [-0.42, 1.83], [-0.42, 2.45], [zb + 0.22, 2.45]], 0.09, 5), rpoly([[-0.3, 1.83], [1.92, 1.86], [0.72, 2.44], [-0.3, 2.45]], 0.09, 5)],
      open: [{ by: 'y', a: 1.84, b: 2.44, side: 'f', hx: 1.08 }, { by: 'y', a: 1.6, b: 2.46, side: 'b', hx: 0.62 }],
    });
    b.warp = null;
    b.use(S.paint, WHITE).plan(rpoly([[-1.14, zb - 1.15], [1.14, zb - 1.15], [1.16, 0.4], [-1.16, 0.4]], 0.24, b.lo ? 3 : 6), 0.07, 0, yT + 0.035, 0, 0.028);
    b.use(S.paint, GOLD).plan(rpoly([[-1.15, zb - 1.16], [1.15, zb - 1.16], [1.165, 0.0], [-1.165, 0.0]], 0.24, b.lo ? 3 : 6), 0.018, 0, yT + 0.03, 0, 0);
    b.both(() => b.use(S.chrome, 0xdfe4e8).bar([1.05, 1.5, zb - 0.95], [1.02, yT, zb - 0.8], 0.022, 8));
    // posto de comando
    if (!b.lo) {
      b.use([0.6, 0, 0.05, 0], 0x33383e).box(1.9, 0.5, 0.7, 0, 1.62, 1.35, 0.1);
      steering(b, 0.45, 1.98, 0.92, 0.17, -0.7);
      for (const x of [0.45, -0.45]) seat(b, x, 1.45, 0.35, { color: CREAM, base: 0.22 });
      b.use([0.72, 0, 0.05, 0], CREAM).box(0.55, 0.3, 1.5, -0.8, 1.6, -1.1, 0.08);
      b.use(S.wood, 0x8a5a30).box(0.5, 0.42, 1.4, 0.85, 1.7, -1.15, 0.03);
    }
    // arco rebatido com radar, antena e lanternas
    b.use(S.paint, WHITE);
    b.both(() => b.plate(rpoly([[-1.55, yT + 0.04], [-1.0, yT + 0.04], [-1.3, yT + 0.36], [-1.62, yT + 0.4]], 0.05), 0.07, 0.86, 0, 0, 0.02));
    b.box(1.78, 0.07, 0.36, 0, yT + 0.4, -1.47, 0.03, 0.1);
    b.lathe([[0, 0], [0.26, 0.01], [0.29, 0.06], [0.27, 0.14], [0.12, 0.19], [0, 0.195]], 'y', 0, yT + 0.45, -1.45, b.lo ? 12 : 26);
    b.use(S.rubber, 0x2a2d31).bar([0.7, yT + 0.42, -1.5], [0.72, yT + 0.5, -3.0], 0.009, 5).bar([-0.7, yT + 0.42, -1.5], [-0.72, yT + 0.5, -2.6], 0.009, 5);
    b.light(0xfff6dc, 0.2).cyl(0.03, 0.06, 'y', 0.5, yT + 0.48, -1.45, 10, 0.006);
    // proa: escotilha, solário, farolete, guincho e âncora
    b.use([0.72, 0, 0.05, 0], CREAM);
    for (const x of [0.36, -0.36]) b.box(0.68, 0.1, 1.15, x, 1.82, 3.35, 0.045, -0.06);
    b.use([0.06, 0.4, 0, 0], 0x14202b).box(0.5, 0.05, 0.5, 0, 1.9, 4.3, 0.05, -0.08);
    b.use(S.chrome, 0xdfe4e8).cyl(0.09, 0.12, 'x', 0, 2.03, 5.05, 14, 0.02).box(0.12, 0.05, 0.62, 0, 2.03, 5.62, 0.012, -0.06);
    b.use(S.steel, 0xc3c8cd).bar([0, 2.0, 5.55], [0, 1.72, 6.02], 0.022, 7).plate(rpoly([[5.98, 1.78], [6.08, 1.74], [5.92, 1.44], [5.74, 1.5]], 0.03), 0.2, 0, 0, 0, 0.02);
    lamp(b, 0, 2.3, 4.72, 0.05, { ry: 0 });
    b.use(S.chrome, 0xdfe4e8).cyl(0.015, 0.3, 'y', 0, 2.12, 4.7, 6, 0);
    b.both((q) => q.light(0x39d06a, 0.2).box(0.05, 0.05, 0.1, 0.62, 2.06, 4.2, 0.014));
    b.light(0xff3a2a, 0.3).box(0.055, 0.055, 0.105, -0.62, 2.06, 4.2, 0.014);
  });
  // berço de aço: longarinas, cavernas em V e sapatas de borracha
  b.use(S.paintMatte, 0x30536f);
  b.both(() => b.box(0.1, 0.16, 8.2, 0.95, 0.08, -0.7, 0.012));
  for (const [z, u] of [[-4.5, 0.09], [-1.7, 0.36], [1.1, 0.62], [2.9, 0.78]]) {
    b.use(S.paintMatte, 0x30536f).box(2.5, 0.14, 0.12, 0, 0.1, z, 0.012);
    b.both(() => {
      const x = Math.max(0.5, chX(u) - 0.12);
      const y = Y0 + mix(keel(u), chY(u), 0.86);
      b.use(S.paintMatte, 0x30536f).bar([x, 0.12, z], [x, y - 0.08, z], 0.045, b.lo ? 6 : 10).bar([0.25, 0.14, z], [x, y - 0.14, z], 0.03, 6);
      b.use(S.rubber, 0x1d1e21).box(0.34, 0.07, 0.26, x - 0.03, y - 0.035, z, 0.02, 0, 0, Math.atan2(chY(u) - keel(u), chX(u)));
    });
    b.use(S.rubber, 0x1d1e21).box(0.3, Math.max(0.05, Y0 + keel(u) - 0.17), 0.2, 0, 0.17 + Math.max(0.05, Y0 + keel(u) - 0.17) / 2, z, 0.02);
  }
  // cintas: abraçam o casco por cima da borda
  for (const [z, u] of [[-4.95, 0.05], [3.0, 0.8]]) {
    const a: P2 = [chX(u) + 0.02, Y0 + chY(u)];
    const m = top(u, 0.55, 0.012);
    const c: P2 = [half(u) + 0.03, Y0 + sheer(u) + 0.01];
    const d: P2 = [half(u) - 0.1, Y0 + sheer(u) + 0.03 + (z > 0 ? 0.02 : 0)];
    const r: P2[] = [a, [m[0], Y0 + m[1]], c, d];
    const e: P2[] = z > 0 ? [[0.6, d[1] + 0.03], [-0.6, d[1] + 0.03]] : [];
    strap(b, z, [...r.map(([x, y]) => [-x, y] as P2), ...e.reverse(), ...r.reverse()]);
  }
  wide(b, 1.66, 0.5, -5.0, 3.3);
}
