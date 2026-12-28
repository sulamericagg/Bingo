/* ============================================================
 *  MODELAGEM — ACAMPAMENTO: machado, baú, barraca, cadeira, lampião e ônibus escolar.
 *  Tudo desenhado num Mb (material sólido único), chão em y = 0, frente em +z.
 * ============================================================ */
import { rnd, tone } from './build';
import { S, type Surf } from './mats';
import type { Mb, P2, P3 } from './mb';
import { lamp, mirror, steering } from './parts';

const CLOTH: Surf = [0.94, 0, 0, 0];
const OLDWOOD: Surf = [0.78, 0, 0.14, 0];

/* ------------------------------ machado ------------------------------ */
/** cabo no eixo y (0..0.63), fio em +x; `band` = cor da faixa que diz qual machado é */
export function axe(b: Mb, band: number): void {
  // cabo de nogueira: barriga no meio, "pé" virado na ponta, seção oval
  const n = b.lo ? 6 : 12;
  const rows = b.lo ? 6 : 16;
  const sec: P3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const y = -0.045 + t * 0.665;
    const cx = 0.016 * Math.sin(t * 5.2 + 0.5) - (t < 0.12 ? (0.12 - t) * 0.16 : 0);
    const rx = 0.021 + (t < 0.14 ? (0.14 - t) * 0.09 : 0) + 0.004 * Math.sin(t * 3.1);
    const rz = 0.0145 + 0.002 * Math.sin(t * 3.1);
    sec.push(Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2;
      return [cx + Math.cos(a) * rx, y, -Math.sin(a) * rz] as P3;
    }));
  }
  b.use([0.52, 0, 0.1, 0], 0xb07a45).loft(sec, 60);
  // enrolado de couro onde a mão segura
  b.fine(() => {
    for (let i = 0; i < 9; i++) {
      const y = 0.055 + i * 0.0165;
      const t = (y + 0.045) / 0.665;
      b.use(S.leather, i % 2 ? 0x4a2c1a : 0x55331f).at(0.016 * Math.sin(t * 5.2 + 0.5), y, 0, () => b.lathe([[0.0225, -0.0095], [0.0265, -0.004], [0.0265, 0.004], [0.0225, 0.0095]], 'y', 0, 0, 0, 14), 0, 0, 0.09);
    }
  });
  // cabeça forjada: do cabeço grosso ao fio, afinando e abrindo em leque
  const m = b.lo ? 4 : 10;
  const prof = (x: number, h: number, w: number, dy: number, bulge: number): P3[] => {
    const out: P3[] = [];
    for (let k = 0; k <= m; k++) {
      const v = (k / m) * 2 - 1;
      const e = 1 - Math.pow(Math.abs(v), 5) * 0.35;
      out.push([x + bulge * (1 - v * v), dy + (v * h) / 2, (w / 2) * e]);
    }
    for (let k = m; k >= 0; k--) {
      const v = (k / m) * 2 - 1;
      const e = 1 - Math.pow(Math.abs(v), 5) * 0.35;
      out.push([x + bulge * (1 - v * v), dy + (v * h) / 2, (-w / 2) * e]);
    }
    return out;
  };
  const Y = 0.565;
  const iron: Surf = [0.5, 0.72, 0.16, 0];
  b.use(iron, 0x4c5259).loft([prof(-0.088, 0.082, 0.05, Y, -0.004), prof(-0.08, 0.092, 0.062, Y, 0), prof(-0.035, 0.09, 0.064, Y, 0), prof(-0.02, 0.078, 0.07, Y, 0), prof(0.028, 0.078, 0.068, Y, 0), prof(0.055, 0.086, 0.046, Y - 0.003, 0.002), prof(0.095, 0.115, 0.031, Y - 0.01, 0.006), prof(0.125, 0.142, 0.021, Y - 0.017, 0.011)], 38);
  // chanfro afiado, claro
  b.use([0.2, 0.92, 0, 0], 0xe4eaef).loft([prof(0.1248, 0.1425, 0.0212, Y - 0.017, 0.011), prof(0.15, 0.163, 0.0085, Y - 0.021, 0.019), prof(0.1585, 0.169, 0.0006, Y - 0.022, 0.0235)], 20);
  // faixa pintada e cunha de madeira com pregos
  b.use([0.45, 0.1, 0.35, 0], band).loft([prof(-0.0755, 0.0935, 0.0655, Y, 0), prof(-0.045, 0.0925, 0.0668, Y, 0)], 38, false);
  b.fine(() => {
    b.use([0.7, 0, 0.1, 0], 0xd9b27c).box(0.03, 0.012, 0.02, 0.004, 0.612, 0, 0.003).box(0.026, 0.006, 0.0045, 0.004, 0.62, 0, 0.001);
    b.use(S.worn, 0xb9c0c6).cyl(0.0035, 0.004, 'y', -0.004, 0.623, 0.0055, 8, 0.001).cyl(0.0035, 0.004, 'y', 0.012, 0.623, -0.0055, 8, 0.001);
  });
}

/* ------------------------------ baú ------------------------------ */
export interface ChestO {
  wood: number;
  iron: number;
  /** 0 fechado … 1 aberto */
  open: number;
  /** o que aparece dentro quando aberto */
  full?: boolean;
}
/** baú de tábuas com tampa abaulada, cintas e cantoneiras de ferro, fecho e alças de corda (1,10 × 0,68, 0,82 de altura) */
export function chest(b: Mb, o: ChestO): void {
  const W = 1.1;
  const D = 0.66;
  const H = 0.44;
  const R = D / 2;
  const T = 0.035;
  const plank = (i: number, k = 1) => b.use(OLDWOOD, tone(o.wood, (0.82 + 0.3 * rnd(i)) * k));
  const iron: Surf = [0.46, 0.7, 0.3, 0.05];
  if (b.far) {
    b.use(OLDWOOD, o.wood).box(W, H + 0.04, D, 0, (H + 0.04) / 2, 0, 0);
    b.at(0, H + 0.04, -R, () => b.lathe([[0, -W / 2], [R, -W / 2], [R, W / 2], [0, W / 2]], 'x', 0, 0, R, 10), -o.open * 1.75, 0, 0);
    b.use(iron, o.iron);
    for (const x of [-0.33, 0.33]) b.box(0.07, H + 0.04, D + 0.02, x, (H + 0.04) / 2, 0, 0);
    b.box(0.16, 0.16, 0.05, 0, H + 0.02, R + 0.01, 0);
    return;
  }
  // pés e fundo
  b.use(OLDWOOD, tone(o.wood, 0.55)).box(W - 0.06, 0.05, D - 0.06, 0, 0.055, 0, 0.004);
  for (const sx of [-1, 1]) b.box(0.09, 0.04, D - 0.02, sx * (W / 2 - 0.09), 0.02, 0, 0.006);
  // tábuas: frente, fundo e lados, com fresta e topo arredondado
  const n = b.lo ? 2 : 3;
  const h = (H - 0.02) / n;
  for (let i = 0; i < n; i++) {
    const y = 0.04 + h * (i + 0.5);
    plank(i + o.wood).box(W - 0.02, h - 0.006, T, 0, y, D / 2 - T / 2, b.lo ? 0 : 0.007);
    plank(i + 7 + o.wood).box(W - 0.02, h - 0.006, T, 0, y, -D / 2 + T / 2, b.lo ? 0 : 0.007);
    for (const s of [-1, 1]) plank(i + 13 + s + o.wood).box(T, h - 0.006, D - T * 2, s * (W / 2 - 0.01 - T / 2), y, 0, b.lo ? 0 : 0.007);
  }
  const strap = (x: number, w: number) => {
    b.use(iron, o.iron).box(w, H + 0.004, 0.012, x, 0.038 + H / 2 - 0.01, D / 2 + 0.004, b.lo ? 0 : 0.003).box(w, H + 0.004, 0.012, x, 0.038 + H / 2 - 0.01, -D / 2 - 0.004, b.lo ? 0 : 0.003).box(w, 0.012, D + 0.02, x, 0.036, 0, 0);
    b.fine(() => {
      b.use(S.worn, tone(o.iron, 1.5));
      for (const y of [0.1, 0.25, 0.4]) b.ball(0.011, x, y, D / 2 + 0.011, 8, 1, 1, 0.6);
    });
  };
  strap(-0.33, 0.055);
  strap(0.33, 0.055);
  // cantoneiras de baixo e boca de ferro
  b.use(iron, o.iron);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(0.12, 0.09, 0.012, sx * (W / 2 - 0.06), 0.085, sz * (D / 2 + 0.004), b.lo ? 0 : 0.003).box(0.012, 0.09, 0.12, sx * (W / 2 + 0.0), 0.085, sz * (D / 2 - 0.055), b.lo ? 0 : 0.003);
      b.box(0.035, H - 0.02, 0.012, sx * (W / 2 - 0.017), 0.04 + H / 2, sz * (D / 2 + 0.003), 0).box(0.012, H - 0.02, 0.035, sx * W / 2, 0.04 + H / 2, sz * (D / 2 - 0.013), 0);
    }
  }
  b.box(W + 0.012, 0.03, 0.016, 0, H + 0.018, D / 2 + 0.003, b.lo ? 0 : 0.004).box(W + 0.012, 0.03, 0.016, 0, H + 0.018, -D / 2 - 0.003, b.lo ? 0 : 0.004);
  for (const s of [-1, 1]) b.box(0.016, 0.03, D, s * (W / 2 + 0.001), H + 0.018, 0, b.lo ? 0 : 0.004);
  // alças de corda com argola
  b.fine(() => {
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.012);
      b.use(iron, o.iron).cyl(0.024, 0.014, 'x', x, 0.32, 0.11, 12, 0.004).cyl(0.024, 0.014, 'x', x, 0.32, -0.11, 12, 0.004);
      b.use([0.95, 0, 0, 0], 0xb89868).tube([[x + s * 0.008, 0.32, 0.11], [x + s * 0.045, 0.25, 0.07], [x + s * 0.052, 0.225, 0], [x + s * 0.045, 0.25, -0.07], [x + s * 0.008, 0.32, -0.11]], 0.014, 7, 5);
    }
  });
  // dentro
  if (o.open > 0.05) {
    b.use(OLDWOOD, tone(o.wood, 0.35)).box(W - 0.09, 0.02, D - 0.09, 0, 0.1, 0, 0);
    if (o.full) {
      // pano enrolado, saco de grão, corda e lata: mantimento de verdade
      b.use(CLOTH, 0x8c3a30).cyl(0.085, 0.5, 'x', -0.2, 0.29, -0.13, b.lo ? 8 : 18, 0.03);
      b.use(CLOTH, 0xd9c7a0).ball(0.15, 0.26, 0.26, -0.08, b.lo ? 7 : 16, 1.1, 0.85, 1);
      b.use(CLOTH, 0xcbb78c).cyl(0.035, 0.05, 'y', 0.26, 0.395, -0.08, b.lo ? 6 : 12, 0.01, 0.055);
      b.use([0.4, 0.6, 0.1, 0], 0xc2c8cc).cyl(0.055, 0.14, 'y', -0.33, 0.2, 0.14, b.lo ? 8 : 18, 0.006);
      b.use([0.6, 0, 0, 0], 0xb5462e).cyl(0.0565, 0.085, 'y', -0.33, 0.2, 0.14, b.lo ? 8 : 18, 0.001);
      b.fine(() => {
        b.use([0.95, 0, 0, 0], 0xb89868);
        for (let i = 0; i < 4; i++) b.tube(Array.from({ length: 13 }, (_, k) => [0.02 + Math.cos((k / 12) * 6.283) * (0.1 - i * 0.006), 0.21 + i * 0.022, 0.14 + Math.sin((k / 12) * 6.283) * (0.1 - i * 0.006)] as P3), 0.013, 6, 1, false);
      });
    }
  }
  // tampa abaulada: aduelas ao comprido, testeiras e cintas que acompanham a curva
  b.at(0, H + 0.036, -D / 2, () => {
    const k = b.lo ? 5 : 9;
    const rx = R + 0.004;
    const ry = 0.25;
    const at = (a: number, g = 0): [number, number] => [R - Math.cos(a) * (rx + g), Math.sin(a) * (ry + g)];
    for (let i = 0; i < k; i++) {
      const a0 = (i / k) * Math.PI + 0.012;
      const a1 = ((i + 1) / k) * Math.PI - 0.012;
      const q = [a0, a1].map((a) => ({ o: at(a), i: at(a, -T) }));
      const sec = (x: number): P3[] => [[x, q[0].o[1], q[0].o[0]], [x, q[1].o[1], q[1].o[0]], [x, q[1].i[1], q[1].i[0]], [x, q[0].i[1], q[0].i[0]]];
      plank(i + 31 + o.wood).loft([sec(-W / 2 + 0.012), sec(W / 2 - 0.012)], 20);
    }
    const arc: P2[] = [];
    for (let i = 0; i <= (b.lo ? 8 : 18); i++) {
      const [z, y] = at((i / (b.lo ? 8 : 18)) * Math.PI, -0.012);
      arc.push([z, y]);
    }
    for (const s of [-1, 1]) {
      const x = s * (W / 2 - 0.03);
      const sec = (xx: number): P3[] => arc.map(([z, y]) => [xx, y, z] as P3);
      plank(50 + s + o.wood, 0.9).loft([sec(x - 0.014), sec(x + 0.014)], 30);
    }
    const band = (x: number, w: number, g: number) => {
      const N = b.lo ? 7 : 20;
      const sec: P3[][] = [];
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI;
        const [z0, y0] = at(a, g);
        const [z1, y1] = at(a, -0.002);
        sec.push([[x - w / 2, y1, z1], [x - w / 2, y0, z0], [x + w / 2, y0, z0], [x + w / 2, y1, z1]]);
      }
      b.use(iron, o.iron).loft(sec, 40);
      b.fine(() => {
        b.use(S.worn, tone(o.iron, 1.5));
        for (const a of [0.45, 1.05, 1.57, 2.09, 2.69]) {
          const [z, y] = at(a, g + 0.002);
          b.ball(0.011, x, y, z, 8);
        }
      });
    };
    band(-0.33, 0.055, 0.01);
    band(0.33, 0.055, 0.01);
    band(-W / 2 + 0.018, 0.036, 0.012);
    band(W / 2 - 0.018, 0.036, 0.012);
    b.use(iron, o.iron).box(W, 0.026, 0.014, 0, 0.012, D + 0.004, b.lo ? 0 : 0.004);
    // fecho: chapa com lingueta e cadeado
    b.box(0.15, 0.13, 0.014, 0, 0.012, D + 0.012, b.lo ? 0 : 0.005);
    b.use(S.worn, tone(o.iron, 1.35)).box(0.05, 0.15, 0.012, 0, -0.045, D + 0.026, b.lo ? 0 : 0.004);
    b.fine(() => {
      b.use(S.rubber, 0x0e0c0a).cyl(0.011, 0.006, 'z', 0, -0.028, D + 0.033, 10, 0.001).box(0.008, 0.024, 0.006, 0, -0.045, D + 0.033, 0);
      b.use(S.worn, tone(o.iron, 1.5));
      for (const sx of [-1, 1]) for (const y of [-0.035, 0.06]) b.ball(0.008, sx * 0.058, y, D + 0.02, 8);
    });
    // dobradiças
    b.use(iron, o.iron);
    for (const x of [-0.33, 0.33]) b.cyl(0.016, 0.075, 'x', x, 0, -0.012, b.lo ? 6 : 12, 0.003);
  }, -o.open * 1.75, 0, 0);
}

/* ------------------------------ barraca ------------------------------ */
/** barraca canadense de lona (2,3 × 2,5 m, 1,6 de altura): pano que cede entre as varas, abas abertas, cordas e estacas */
export function tent(b: Mb, cloth: number, trim: number, o: { shut?: boolean } = {}): void {
  const W = 1.15;
  const L = 1.25;
  const H = 1.6;
  const n = b.lo ? 4 : 14;
  const m = b.lo ? 3 : 10;
  /** ponto do pano: u ao comprido (0 frente), v da cumeeira à barra */
  const skin = (s: number) => (u: number, v: number): P3 => {
    const z = L - u * 2 * L;
    // a cumeeira cede no meio e o pano faz barriga entre a vara e as estacas
    const ry = H - 0.07 * Math.sin(u * Math.PI);
    const belly = Math.sin(v * Math.PI) * (0.055 + 0.035 * Math.sin(u * Math.PI));
    const hem = Math.abs(Math.sin(u * Math.PI * 3)) * 0.05 * v * v;
    const fold = 0.008 * Math.sin(u * 47 + v * 5) * v;
    return [s * (v * W - belly * 0.8 + fold), ry * (1 - v) + 0.03 * v - belly * 0.55 + hem, z * (1 + 0.03 * v)];
  };
  const dye = (x: number, y: number, z: number, c: { multiplyScalar(k: number): unknown }) => {
    // costuras escuras, barra molhada de orvalho e pano desbotado em cima
    const seam = Math.exp(-(((((z + L) / 0.833) % 1) - 0.5) ** 2) * 900);
    c.multiplyScalar((1 - 0.35 * seam) * (0.72 + 0.3 * Math.min(1, y / 0.5)) * (0.95 + 0.07 * Math.sin(x * 9 + z * 5)));
  };
  const old = b.tint;
  b.tint = dye;
  for (const s of [1, -1]) b.use(CLOTH, cloth).surf(skin(s), n, m, { two: 0.006, crease: 60, flip: s < 0 });
  // fundo fechado
  b.use(CLOTH, tone(cloth, 0.86)).surf((u, v) => {
    const h = (H - 0.02) * (1 - v) + 0.03 * v;
    return [(u * 2 - 1) * W * v * 0.985, h, -L * (1 + 0.03 * v) - 0.05 * Math.sin(v * 3.1) * Math.sin(u * 3.1)];
  }, b.lo ? 4 : 10, b.lo ? 3 : 8, { two: 0.006 });
  // abas da frente: presas para os lados (ou fechadas) com pregas
  for (const s of [1, -1])
    b.use(CLOTH, tone(cloth, 0.93)).surf((u, v) => {
      const out = s * W * v; // beira de fora
      const inn = s * (o.shut ? 0.02 : 0.05 + 0.62 * Math.pow(v, 0.8) * (0.55 + 0.45 * Math.sin(v * 2.4)));
      const k = 1 - u;
      const x = out * u + (Math.abs(inn) < Math.abs(out) ? inn : out) * k;
      return [x, (H - 0.02) * (1 - v) + 0.03 * v, L * (1 + 0.03 * v) + 0.03 + (o.shut ? 0.012 : 0.07 * k * v) * Math.sin(u * 15 + v * 2)];
    }, b.lo ? 4 : 14, b.lo ? 3 : 10, { two: 0.005 });
  b.tint = old;
  // viés colorido na boca e na cumeeira
  b.use(CLOTH, trim);
  for (const s of [1, -1]) b.tube([[0, H + 0.005, L + 0.045], [s * W * 0.5, H * 0.5, L + 0.065], [s * W, 0.04, L + 0.08]], 0.019, 6, b.lo ? 2 : 6);
  b.tube(Array.from({ length: 7 }, (_, i) => [0, H + 0.012 - 0.07 * Math.sin((i / 6) * Math.PI), L - (i / 6) * 2 * L] as P3), 0.022, 6, 2);
  // chão de lona, colchonete e travesseiro
  b.use(CLOTH, 0x3e4a3c).box(W * 1.9, 0.02, L * 1.95, 0, 0.012, 0, 0);
  b.use(CLOTH, 0x35507a).box(0.62, 0.07, 1.75, -0.45, 0.055, -0.15, 0.03).box(0.62, 0.05, 1.1, -0.45, 0.1, 0.18, 0.022);
  b.use(CLOTH, 0xe9dfc6).box(0.44, 0.1, 0.26, -0.45, 0.13, -0.82, 0.045);
  // varas de madeira, cordas e estacas
  for (const z of [L + 0.02, -L - 0.02]) b.use(OLDWOOD, 0x8a6338).bar([0, 0, z], [0, H + 0.11, z], 0.022, b.lo ? 5 : 9);
  b.fine(() => {
    const rope = (x0: number, y0: number, z0: number, x1: number, z1: number) => {
      b.use([0.95, 0, 0, 0], 0xd8c59a).tube([[x0, y0, z0], [(x0 + x1) / 2, y0 * 0.48 + 0.02, (z0 + z1) / 2], [x1, 0.09, z1]], 0.0055, 5, 4);
      b.use(OLDWOOD, 0x6b4a2a).bar([x1 + (x1 - x0) * 0.03, 0.15, z1 + (z1 - z0) * 0.03], [x1 - (x1 - x0) * 0.03, -0.05, z1 - (z1 - z0) * 0.03], 0.013, 7);
    };
    rope(0, H + 0.06, L + 0.03, 0.35, L + 1.05);
    rope(0, H + 0.06, -L - 0.03, 0, -L - 1.05);
    for (const s of [1, -1]) for (const z of [-0.8, 0, 0.8]) rope(s * W * 0.99, 0.12, z, s * (W + 0.42), z * 1.12);
  });
}

/** cadeira dobrável de lona */
export function chair(b: Mb, cloth: number): void {
  b.use(S.steel, 0x8d959c);
  for (const s of [1, -1]) {
    b.bar([s * 0.27, 0.01, 0.24], [s * 0.27, 0.45, -0.22], 0.012, 8).bar([s * 0.27, 0.01, -0.26], [s * 0.27, 0.62, 0.24], 0.012, 8).bar([s * 0.27, 0.42, -0.2], [s * 0.27, 0.9, -0.36], 0.012, 8);
    b.use(OLDWOOD, 0x9a6b3c).box(0.05, 0.022, 0.5, s * 0.27, 0.635, 0.02, 0.008);
    b.use(S.steel, 0x8d959c);
  }
  b.use(CLOTH, cloth).surf((u, v) => [(u * 2 - 1) * 0.265, 0.43 - 0.055 * Math.sin(u * Math.PI) + 0.03 * v, -0.2 + v * 0.44], b.lo ? 4 : 10, 3, { two: 0.008, flip: true });
  b.surf((u, v) => [(u * 2 - 1) * 0.265, 0.55 + v * 0.34, -0.25 - v * 0.11 - 0.04 * Math.sin(u * Math.PI)], b.lo ? 4 : 10, 3, { two: 0.008 });
}

/* ------------------------------ ônibus da colônia ------------------------------ */
export const BUS = { wheelR: 0.47, wheelW: 0.27, front: 2.95, back: -2.15, track: 0.98, floor: 0.86 };
/** ônibus escolar de capô (2,3 × 8 m), frente +z, porta do lado +x. Rodas à parte (BUS + wheelMesh). */
export function bus(b: Mb, paint = 0xf0a51a): void {
  const X = 1.15;
  const Z0 = -3.95;
  const Z1 = 2.05;
  const yF = 0.62;
  const yW = 2.42;
  const Y: Surf = S.paint;
  const BLK = 0x17181b;
  const arch = (z: number, r: number, y: number, k: number): P2[] => Array.from({ length: k + 1 }, (_, i) => {
    const a = Math.PI - (i / k) * Math.PI;
    return [z + Math.cos(a) * r, y + Math.sin(a) * r] as P2;
  });
  // laterais inteiriças com janelas recortadas e caixa de roda
  const wins = 6;
  const wz = (i: number) => Z0 + 0.42 + i * 0.86;
  const hole = (z0: number, z1: number, y0: number, y1: number): P2[] => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
  for (const s of [1, -1]) {
    const out: P2[] = [[Z0, yF], ...arch(BUS.back, 0.62, yF, b.lo ? 6 : 16), [Z1, yF], [Z1, yW], [Z0, yW]];
    const holes = Array.from({ length: wins }, (_, i) => hole(wz(i), wz(i) + 0.72, 1.62, 2.26));
    if (s > 0) holes.push(hole(1.28, 1.92, 0.7, 2.28));
    else holes.push(hole(1.26, 1.86, 1.62, 2.26));
    b.use(Y, paint).plate(out, 0.05, s * (X - 0.025), 0, 0, 0.01, holes);
    // frisos pretos, para-lama e tampa do tanque
    b.use(S.rubber, BLK);
    for (const y of [0.98, 1.26, 1.52]) b.box(0.028, 0.05, (s > 0 ? 1.24 : Z1) - Z0, s * (X + 0.012), y, (Z0 + (s > 0 ? 1.24 : Z1)) / 2, 0.01);
    b.tube(arch(BUS.back, 0.63, yF, 10).map(([z, y]) => [s * (X + 0.008), y, z] as P3), 0.03, 6, 2);
    // caixilhos e vidros de correr
    for (let i = 0; i < wins; i++) {
      const z = wz(i) + 0.36;
      b.use(S.steel, 0x9ba3aa).box(0.03, 0.028, 0.72, s * (X - 0.005), 1.63, z, 0.004).box(0.026, 0.026, 0.72, s * (X - 0.02), 1.96, z, 0.004);
      b.fine(() => b.box(0.03, 0.64, 0.022, s * (X - 0.005), 1.94, z - 0.35, 0.004).box(0.03, 0.64, 0.022, s * (X - 0.005), 1.94, z + 0.35, 0.004).box(0.03, 0.022, 0.72, s * (X - 0.005), 2.25, z, 0.004));
      b.glass(0x9fc4cc, 0.13).box(0.008, 0.62, 0.7, s * (X - 0.03), 1.94, z, 0);
    }
    // emblema da colônia: barraca e pinheiro num círculo
    b.use(S.paint, 0xf6efdc).cyl(0.2, 0.012, 'x', s * (X + 0.012), 1.25, -0.55, 28, 0.003);
    b.use(S.paint, 0x2f7a46).plate([[-0.15, 1.13], [0.15, 1.13], [0, 1.4]], 0.012, s * (X + 0.02), 0, -0.55, 0.002);
    b.use(S.paint, 0xd8472f).plate([[-0.13, 1.13], [0.05, 1.13], [-0.04, 1.29]], 0.012, s * (X + 0.026), 0, -0.55, 0.002);
  }
  // teto: arco com nervuras, viseira na frente
  const rs = b.lo ? 8 : 20;
  const roof = (z: number, g = 0): P3[] => {
    const p: P3[] = [];
    for (let i = 0; i <= rs; i++) {
      const a = (i / rs) * Math.PI;
      p.push([Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.55) * (X + 0.012 + g), yW - 0.02 + Math.pow(Math.sin(a), 0.75) * (0.44 + g), z]);
    }
    p.push([-X + 0.06, yW - 0.03, z], [X - 0.06, yW - 0.03, z]);
    return p;
  };
  b.use(Y, tone(paint, 1.04)).loft([roof(Z0 - 0.02, -0.03), roof(Z0 + 0.04), roof(Z1 + 0.02), roof(Z1 + 0.14, -0.02), roof(Z1 + 0.17, -0.06)], 40);
  b.fine(() => {
    for (let i = 0; i <= wins; i++) b.use(Y, tone(paint, 0.93)).loft([roof(wz(i) - 0.09, 0.0), roof(wz(i) - 0.08, 0.014), roof(wz(i) - 0.05, 0.014), roof(wz(i) - 0.04, 0.0)], 50, false);
  });
  // traseira com porta de emergência
  b.use(Y, paint).face([[-X, yF], [X, yF], [X, yW + 0.12], [0.8, yW + 0.36], [-0.8, yW + 0.36], [-X, yW + 0.12]], 0.05, 0, 0, Z0 + 0.02, 0.01, [[[-0.98, 1.6], [-0.48, 1.6], [-0.48, 2.25], [-0.98, 2.25]], [[-0.36, 1.45], [0.36, 1.45], [0.36, 2.3], [-0.36, 2.3]], [[0.48, 1.6], [0.98, 1.6], [0.98, 2.25], [0.48, 2.25]]]);
  b.glass(0x9fc4cc, 0.16).box(1.98, 0.86, 0.008, 0, 1.88, Z0 + 0.02, 0);
  b.use(S.rubber, BLK).box(2.36, 0.2, 0.12, 0, 0.58, Z0 - 0.06, 0.03).box(0.02, 1.6, 0.012, -0.43, 1.55, Z0 - 0.01, 0).box(0.02, 1.6, 0.012, 0.43, 1.55, Z0 - 0.01, 0);
  for (const s of [1, -1]) {
    b.use(S.plastic, 0xb8201c, 0.25).box(0.16, 0.16, 0.05, s * 0.9, 1.2, Z0 - 0.02, 0.03);
    b.use(S.plastic, 0xf0a020, 0.2).box(0.16, 0.1, 0.05, s * 0.9, 1.02, Z0 - 0.02, 0.02);
  }
  // frente: moldura do para-brisa em duas folhas, capô, para-lamas, grade
  b.use(Y, paint).face([[-X, 1.25], [X, 1.25], [X, yW + 0.1], [0.8, yW + 0.34], [-0.8, yW + 0.34], [-X, yW + 0.1]], 0.05, 0, 0, Z1, 0.01, [[[-1.02, 1.56], [-0.04, 1.56], [-0.04, 2.33], [-1.02, 2.33]], [[0.04, 1.56], [1.02, 1.56], [1.02, 2.33], [0.04, 2.33]]]);
  b.glass(0xaaccd2, 0.13).box(2.04, 0.76, 0.008, 0, 1.945, Z1, 0);
  b.use(S.rubber, BLK).box(2.06, 0.03, 0.02, 0, 1.56, Z1 + 0.03, 0.006).box(0.06, 0.8, 0.02, 0, 1.94, Z1 + 0.03, 0.006);
  b.fine(() => {
    for (const x of [-0.6, 0.45]) b.bar([x, 1.55, Z1 + 0.05], [x + 0.32, 1.98, Z1 + 0.045], 0.008, 6);
  });
  const hood = (z: number, w: number, y0: number, y1: number): P3[] => {
    const k = b.lo ? 8 : 18;
    const p: P3[] = [[w, y0, z]];
    for (let i = 0; i <= k; i++) {
      const a = (i / k) * Math.PI;
      p.push([Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.4) * w, y1 - 0.22 + Math.pow(Math.sin(a), 0.6) * 0.22, z]);
    }
    p.push([-w, y0, z]);
    return p;
  };
  b.use(Y, paint).loft([hood(Z1 - 0.02, 0.99, 0.7, 1.52), hood(Z1 + 0.5, 0.95, 0.7, 1.47), hood(3.45, 0.84, 0.7, 1.38), hood(3.66, 0.79, 0.72, 1.33), hood(3.72, 0.72, 0.78, 1.26)], 34);
  b.use(S.rubber, BLK).box(0.02, 0.012, 1.45, 0, 1.49, 2.78, 0, -0.085).box(1.16, 0.44, 0.03, 0, 1.0, 3.72, 0.03);
  b.use(S.chrome, 0xd6dce0);
  for (let i = 0; i < (b.lo ? 4 : 8); i++) b.box(1.1, 0.018, 0.03, 0, 0.82 + (i * 0.36) / (b.lo ? 3 : 7), 3.745, 0.006);
  for (const s of [1, -1]) {
    // para-lama dianteiro abaulado
    const N = b.lo ? 6 : 16;
    const sec = Array.from({ length: N + 1 }, (_, i) => {
      const a = Math.PI * 1.03 - (i / N) * Math.PI * 1.06;
      const p = (r: number, x: number): P3 => [s * x, 0.52 + Math.sin(a) * r, BUS.front + Math.cos(a) * r * 1.06];
      const q = [p(0.58, 0.78), p(0.64, 0.8), p(0.69, 0.9), p(0.68, 1.06), p(0.63, 1.16), p(0.57, 1.16)];
      return s > 0 ? q : q.reverse();
    });
    b.use(Y, tone(paint, 0.98)).loft(sec, 34);
    lamp(b, s * 0.86, 1.14, 3.6, 0.125, { k: 0.9 });
    b.use(S.plastic, 0xf08a1c, 0.3).ball(0.05, s * 0.98, 1.26, 3.3, 10, 1, 0.8, 1.3);
    mirror(b, [s * 1.0, 1.75, Z1 + 0.02], [s * 0.36, 0.1, 0.4], 0.2, 0.32);
  }
  b.use(S.steel, 0x2a2c30).box(2.24, 0.24, 0.1, 0, 0.55, 3.86, 0.03).box(0.1, 0.12, 0.3, 0.6, 0.55, 3.7, 0).box(0.1, 0.12, 0.3, -0.6, 0.55, 3.7, 0);
  // luzes do teto
  for (const x of [-0.75, -0.55, 0.55, 0.75]) b.use(S.plastic, Math.abs(x) > 0.6 ? 0xc22018 : 0xf0a020, 0.35).ball(0.07, x, yW + 0.24, Z1 + 0.16, 12, 1, 1, 0.5);
  // porta de fole aberta (duas folhas com vidro) e degraus
  for (const k of [0, 1]) b.at(X + 0.02, 1.49, k ? 1.92 : 1.28, () => {
    b.use(Y, paint).plate([[-0.012, -0.78], [0.3, -0.78], [0.3, 0.78], [-0.012, 0.78]], 0.03, 0, 0, 0, 0.006, [[[0.03, -0.1], [0.26, -0.1], [0.26, 0.7], [0.03, 0.7]]]);
    b.glass(0x9fc4cc, 0.15).box(0.008, 0.8, 0.23, 0, 0.3, 0.145, 0);
  }, 0, k ? Math.PI - 1.75 : 1.75, 0);
  b.use(S.steel, 0x565b60).box(0.42, 0.04, 0.62, 0.92, 0.42, 1.6, 0.008).box(0.4, 0.04, 0.62, 0.72, 0.64, 1.6, 0.008);
  // assoalho, chassi, bancos e volante
  b.use(S.rubber, 0x34363a).box(2.2, 0.05, Z1 - Z0 - 0.7, 0, BUS.floor, (Z0 + Z1) / 2 - 0.35, 0).box(1.3, 0.05, 0.75, -0.45, BUS.floor, 1.65, 0);
  b.use(S.iron, 0x2b2d30).box(0.12, 0.2, 7.2, 0.45, 0.6, -0.15, 0).box(0.12, 0.2, 7.2, -0.45, 0.6, -0.15, 0).cyl(0.1, 1.9, 'x', 0, BUS.wheelR, BUS.back, 10, 0.01).cyl(0.07, 1.9, 'x', 0, BUS.wheelR, BUS.front, 10, 0.01);
  for (let i = 0; i < wins; i++) for (const s of [1, -1]) {
    const z = wz(i) + 0.2;
    b.use(S.leather, 0x2f6a55).box(0.8, 0.14, 0.4, s * 0.66, 1.2, z + 0.16, 0.05).box(0.8, 0.52, 0.1, s * 0.66, 1.42, z - 0.08, 0.045, -0.12);
  }
  steering(b, -0.5, 1.52, 1.55, 0.24, -0.9);
  b.use(S.leather, 0x33363c).box(0.5, 0.12, 0.45, -0.5, 1.16, 1.02, 0.04).box(0.5, 0.6, 0.1, -0.5, 1.45, 0.8, 0.04);
  // bagageiro do teto: grade, malas, colchonetes e a canoa da colônia
  const ry = yW + 0.47;
  b.use(S.steel, 0x3a3d42);
  for (const s of [1, -1]) b.tube([[s * 0.72, ry + 0.1, Z0 + 0.5], [s * 0.72, ry + 0.1, 0.9]], 0.018, 6, 1).tube([[s * 0.72, ry + 0.02, Z0 + 0.5], [s * 0.72, ry + 0.02, 0.9]], 0.014, 6, 1);
  for (let i = 0; i < 6; i++) b.bar([-0.72, ry + 0.02, Z0 + 0.5 + i * 0.87], [0.72, ry + 0.02, Z0 + 0.5 + i * 0.87], 0.014, 6);
  const bags: [number, number, number, number, number, number, number][] = [[-0.4, -2.9, 0.52, 0.3, 0.62, 0x9c3f32, 0.1], [0.32, -2.95, 0.6, 0.24, 0.5, 0x3a6ea5, -0.15], [-0.35, -2.1, 0.6, 0.34, 0.44, 0x4d7a3c, 0.2], [0.35, -2.2, 0.46, 0.3, 0.6, 0x7a4f2c, 0]];
  for (const [x, z, w, h, d, c, r] of bags) {
    b.use(CLOTH, c).box(w, h, d, x, ry + 0.03 + h / 2, z, 0.075, 0, r, 0);
    b.fine(() => b.use(S.leather, 0x3b2616).box(0.035, h + 0.012, d + 0.012, x - w * 0.2, ry + 0.03 + h / 2, z, 0.006, 0, r, 0).box(0.035, h + 0.012, d + 0.012, x + w * 0.2, ry + 0.03 + h / 2, z, 0.006, 0, r, 0));
  }
  [0xe0a030, 0x3f8f8a, 0xc2574a].forEach((c, i) => {
    b.use(CLOTH, c).cyl(0.11, 1.15, 'x', 0, ry + 0.13 + (i === 2 ? 0.17 : 0), -1.55 + (i === 2 ? 0.11 : i * 0.23), 16, 0.02);
    b.fine(() => b.use(CLOTH, 0xefe4c8).cyl(0.113, 0.03, 'x', -0.3, ry + 0.13 + (i === 2 ? 0.17 : 0), -1.55 + (i === 2 ? 0.11 : i * 0.23), 16, 0).cyl(0.113, 0.03, 'x', 0.3, ry + 0.13 + (i === 2 ? 0.17 : 0), -1.55 + (i === 2 ? 0.11 : i * 0.23), 16, 0));
  });
  // canoa emborcada
  const cn = b.lo ? 6 : 16;
  b.use([0.4, 0, 0.15, 0], 0xb5382a).loft(Array.from({ length: cn + 1 }, (_, i) => {
    const t = (i / cn) * 2 - 1;
    const w = 0.36 * Math.pow(Math.max(0, 1 - t * t), 0.6) + 0.012;
    const k = b.lo ? 6 : 12;
    return Array.from({ length: k + 1 }, (_, j) => {
      const a = (j / k) * Math.PI;
      return [Math.cos(a) * w, ry + 0.05 + t * t * -0.02 + Math.pow(Math.sin(a), 0.7) * 0.3 * (0.82 + 0.18 * Math.min(1, w * 5)), 0.02 + t * 0.98] as P3;
    });
  }), 50);
}
