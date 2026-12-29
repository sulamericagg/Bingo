/* ============================================================
 *  MODELAGEM — ACAMPAMENTO: machado, baú, barraca, cadeira, lampião e ônibus escolar.
 *  Tudo desenhado num Mb (material sólido único), chão em y = 0, frente em +z.
 * ============================================================ */
import { rnd, tone } from './build';
import { S, type Surf } from './mats';
import type { Mb, P2, P3 } from './mb';
import { K } from './parts';

const CLOTH: Surf = [0.94, 0, 0, 0];
const OLDWOOD: Surf = [0.78, 0, 0.14, 0];

/* ------------------------------ machado ------------------------------ */
/** material da cabeça de uma ferramenta: corpo, fio e brilho próprio (cristal) */
export interface Head {
  surf: Surf;
  color: number;
  edge: Surf;
  edgeColor: number;
  glow?: number;
  /** quina viva (pedra lascada, cristal): ângulo de vinco menor */
  facet?: boolean;
}
export const FORGED: Head = { surf: [0.5, 0.72, 0.16, 0], color: 0x4c5259, edge: [0.2, 0.92, 0, 0], edgeColor: 0xe4eaef };

/** cabo comum das ferramentas: no eixo y, de -0,045 até 0,62 × `len`, com enrolado de couro onde a mão segura */
export function haft(b: Mb, len = 1): void {
  // cabo de nogueira: barriga no meio, "pé" virado na ponta, seção oval
  const n = b.lo ? 6 : 12;
  const rows = b.lo ? 6 : 16;
  const sec: P3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const y = -0.045 + t * 0.665 * len;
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
      const t = (y + 0.045) / (0.665 * len);
      b.use(S.leather, i % 2 ? 0x4a2c1a : 0x55331f).at(0.016 * Math.sin(t * 5.2 + 0.5), y, 0, () => b.lathe([[0.0225, -0.0095], [0.0265, -0.004], [0.0265, 0.004], [0.0225, 0.0095]], 'y', 0, 0, 0, 14), 0, 0, 0.09);
    }
  });
}
/** cabo no eixo y (0..0.63), fio em +x; `band` = cor da faixa que diz qual machado é; `head` = material da cabeça */
export function axe(b: Mb, band: number, head: Head = FORGED): void {
  haft(b);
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
  b.use(head.surf, head.color, head.glow).loft([prof(-0.088, 0.082, 0.05, Y, -0.004), prof(-0.08, 0.092, 0.062, Y, 0), prof(-0.035, 0.09, 0.064, Y, 0), prof(-0.02, 0.078, 0.07, Y, 0), prof(0.028, 0.078, 0.068, Y, 0), prof(0.055, 0.086, 0.046, Y - 0.003, 0.002), prof(0.095, 0.115, 0.031, Y - 0.01, 0.006), prof(0.125, 0.142, 0.021, Y - 0.017, 0.011)], head.facet ? 12 : 38);
  // chanfro afiado, claro
  b.use(head.edge, head.edgeColor, head.glow).loft([prof(0.1248, 0.1425, 0.0212, Y - 0.017, 0.011), prof(0.15, 0.163, 0.0085, Y - 0.021, 0.019), prof(0.1585, 0.169, 0.0006, Y - 0.022, 0.0235)], 20);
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
void K;
