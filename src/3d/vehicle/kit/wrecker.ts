/* ============================================================
 *  GUINCHO PESADO (carroceria 'guincho'): armários dos dois lados, lança com dois cabos, garfo de levantar pela frente e
 *  sapatas. A lança é a parte 'tampa' (kit.gate 0 deitada … 1 erguida). Mesma origem das outras carrocerias (bed.ts).
 * ============================================================ */
import { type Mb, rpoly, type P3 } from '../../model/mb';
import { S, type Surf } from '../../model/mats';
import { K } from '../../model/parts';
import type { Ctx, Socket } from './parts';
import type { Finish } from './spec';

const HW = 1.28;
const PLATE: Surf = [0.36, 0.85, 0.06, 0.08];
/** pé da lança */
export const BOOM: P3 = [0, 0.82, -1.05];
const LEN = 3.7;

/** lança: caixa que afina, trecho que estica, duas roldanas, cabos até o gancho */
function boom(b: Mb, c: Ctx): void {
  b.use(S.iron, 0x34373b).cyl(0.11, 0.86, 'x', 0, 0, 0, 22, 0.012);
  b.use(S.paint, c.body);
  const box = (z: number, w: number, y0: number, y1: number): P3[] => rpoly([[-w, y0], [w, y0], [w, y1], [-w, y1]], 0.03, b.lo ? 1 : 4).map(([x, y]) => [x, y, z] as P3);
  b.loft([box(0.2, 0.24, -0.16, 0.2), box(-0.5, 0.24, -0.17, 0.24), box(-LEN + 0.9, 0.19, -0.06, 0.25)], 30);
  b.use(PLATE, 0xc3c8cc).loft([box(-LEN + 0.95, 0.15, -0.025, 0.215), box(-LEN + 0.05, 0.15, -0.01, 0.2)], 30);
  b.both(() => {
    // faixas de advertência ao longo da lança
    b.decal('reflect', 1.3, 0.07, 0.232, 0.08, -1.3, Math.PI / 2);
    // cabeça: chapas e roldana
    b.use(S.paint, c.body).plate(rpoly([[-LEN + 0.18, -0.06], [-LEN + 0.18, 0.26], [-LEN - 0.12, 0.3], [-LEN - 0.24, 0.12], [-LEN - 0.1, -0.08]], 0.05, 5), 0.02, 0.24, 0, 0, 0.004);
    b.plate(rpoly([[-LEN + 0.18, -0.06], [-LEN + 0.18, 0.26], [-LEN - 0.12, 0.3], [-LEN - 0.24, 0.12], [-LEN - 0.1, -0.08]], 0.05, 5), 0.02, 0.1, 0, 0, 0.004);
    b.use(S.steel, 0xa9afb4).lathe([[0.05, -0.05], [0.14, -0.05], [0.115, -0.015], [0.115, 0.015], [0.14, 0.05], [0.05, 0.05]], 'x', 0.17, 0.12, -LEN - 0.08, b.lo ? 12 : 28);
    // cabo: guincho, ao longo da lança, roldana, gancho
    b.use(S.steel, 0x6f757a).tube([[0.17, 0.32, 0.1], [0.17, 0.3, -1.6], [0.17, 0.262, -LEN - 0.02], [0.17, 0.2, -LEN - 0.19], [0.17, 0.1, -LEN - 0.222], [0.17, -0.42, -LEN - 0.225]], 0.009, 6, 3);
    b.use(S.paintMatte, 0xd9a21c).cyl(0.055, 0.17, 'y', 0.17, -0.48, -LEN - 0.225, 16, 0.02);
    b.use(S.iron, 0x3a3d41).tube([[0.17, -0.55, -LEN - 0.225], [0.17, -0.63, -LEN - 0.225], [0.17, -0.72, -LEN - 0.17], [0.17, -0.8, -LEN - 0.22], [0.17, -0.76, -LEN - 0.31], [0.17, -0.69, -LEN - 0.315]], 0.021, 8, 4);
    // holofote virado para trás
    b.use(S.plastic, 0x15171a).box(0.12, 0.1, 0.06, 0.32, 0.3, -LEN + 0.45, 0.012);
    b.light(0xfff3dc, 0.7).box(0.1, 0.08, 0.01, 0.32, 0.3, -LEN + 0.418, 0.006);
  });
}
export function wrecker(b: Mb, k: Socket, _z: number, f: Finish, c: Ctx): void {
  const L = k.len ?? 5.2;
  if (!c.layer || c.layer === 'tampa') c.layer ? boom(b, c) : b.at(...BOOM, () => boom(b, c));
  if (c.layer && c.layer !== 'caixa') return;
  b.mud = { y0: -1.1, y1: 0.2, k: 0.4 };
  const trim = () => (f === 'aco' || f === 'cromado' ? b.use(PLATE, 0xc3c8cc) : b.use(S.paint, c.trim));
  b.use(PLATE, 0x9aa0a5).box(HW * 2, 0.03, L, 0, -0.015, -L / 2, 0.004);
  b.use(S.paintMatte, 0x1d1f22);
  for (let z = -0.15; z > -L; z -= b.lo ? 1.3 : 0.62) b.box(HW * 2 - 0.1, 0.1, 0.08, 0, -0.08, z, 0.01);
  b.both(() => {
    b.use(S.paintMatte, 0x1d1f22).box(0.1, 0.2, L - 0.1, 0.42, -0.22, -L / 2, 0.01);
    // armários: corpo pintado, três portas de enrolar, puxador e fecho
    const h = 0.78;
    b.use(S.paint, c.body).box(0.5, h, L - 0.5, HW - 0.25, h / 2, -L / 2 + 0.18, 0.045);
    trim().box(0.012, 0.09, L - 0.56, HW + 0.004, h - 0.075, -L / 2 + 0.18, 0.004);
    const w = (L - 0.72) / 3;
    for (let i = 0; i < 3; i++) {
      const z = -0.2 - w * (i + 0.5);
      b.use(S.rubber, 0x141517).box(0.012, h - 0.22, w - 0.08, HW + 0.001, h / 2 - 0.055, z, 0.004);
      b.use(PLATE, 0xc9cdd1).surf((u, v) => [HW + 0.01 + 0.006 * Math.abs(Math.sin(u * Math.PI * 12)), h - 0.165 - (h - 0.25) * u, z + (w / 2 - 0.06) * (1 - 2 * v)], b.lo ? 2 : 36, 1, { crease: 25, flip: true });
      b.fine(() => b.use(S.steel, 0x8f959a).tube([[HW + 0.018, 0.12, z - 0.14], [HW + 0.045, 0.12, z - 0.14], [HW + 0.045, 0.12, z + 0.14], [HW + 0.018, 0.12, z + 0.14]], 0.008, 7, 3));
    }
    // corrimão e correntes penduradas atrás dos armários
    b.use(S.steel, 0xb4babf).tube([[HW - 0.06, h, -0.35], [HW - 0.06, h + 0.16, -0.38], [HW - 0.06, h + 0.16, -L + 0.75], [HW - 0.06, h, -L + 0.72]], 0.016, 8, 3);
    b.fine(() => {
      b.use(S.steel, 0x868c91);
      for (const z of [-L + 0.36, -L + 0.28]) for (let i = 0; i < 12; i++) b.box(i % 2 ? 0.012 : 0.032, 0.05, i % 2 ? 0.032 : 0.012, HW - 0.16, 0.52 - i * 0.042, z, 0.004);
    });
    // sapata traseira estendida até perto do chão
    b.use(S.paint, c.body).box(0.2, 0.75, 0.2, HW - 0.12, -0.02, -L + 0.14, 0.02);
    b.use(S.chrome, 0xc9ced2).cyl(0.05, 0.42, 'y', HW - 0.12, -0.52, -L + 0.14, 16, 0.006);
    b.use(S.iron, 0x2b2e31).box(0.3, 0.05, 0.3, HW - 0.12, -0.74, -L + 0.14, 0.012);
    for (let i = 0; i < 3; i++) b.decal('reflect', 0.62, 0.052, HW + 0.006, -0.075, -0.8 - i * 1.5, Math.PI / 2);
    // lanternas de trás
    b.light(K.red, 0.5).box(0.12, 0.11, 0.02, HW - 0.3, 0.12, -L + 0.028, 0.01);
    b.light(K.amber, 0.5).box(0.12, 0.05, 0.02, HW - 0.3, 0.21, -L + 0.028, 0.008);
    c.lamps?.push({ kind: 'freio', p: b.mark(HW - 0.3, 0.12, -L - 0.02), d: [0, 0, -1], r: 0.06, color: K.red });
  });
  if (c.skins) for (const s of [1, -1]) b.at(s * (HW + 0.02), 0.39, -L / 2 + 0.18, () => c.skins!.push({ surf: s > 0 ? 'bauE' : 'bauD', p: b.mark(0, 0, 0), up: b.mark(0, 1, 0, 0), out: b.mark(0, 0, 1, 0), w: L - 0.8, h: 0.5, deep: 0.05, cab: false }), 0, (s * Math.PI) / 2);
  // torre da lança: chapas laterais, dois tambores com cabo, pistões
  b.both(() => {
    b.use(S.paint, c.body).plate(rpoly([[-0.45, 0], [-0.62, 0.72], [-0.86, 1.0], [-1.24, 1.0], [-1.42, 0.72], [-1.95, 0]], 0.09, b.lo ? 2 : 6), 0.05, 0.4, 0, 0, 0.012);
    b.use(S.steel, 0x7d8388).cyl(0.13, 0.22, 'x', 0.17, 1.1, -0.72, 24, 0.004);
    b.fine(() => { b.use(S.steel, 0x5f656a); for (let i = -4; i <= 4; i++) b.cyl(0.138, 0.016, 'x', 0.17 + i * 0.023, 1.1, -0.72, 24, 0.005); });
    b.use(S.paint, c.trim).cyl(0.19, 0.022, 'x', 0.3, 1.1, -0.72, 26, 0.005).cyl(0.19, 0.022, 'x', 0.045, 1.1, -0.72, 26, 0.005);
    b.use(S.iron, 0x34373b).bar([0.28, 0.12, -1.95], [0.28, 0.42, -2.2], 0.065, 14);
    b.use(S.chrome, 0xd3d7da).bar([0.28, 0.42, -2.2], [0.28, 0.66, -2.4], 0.042, 14);
  });
  b.use(S.paintMatte, 0x24272a).box(0.86, 0.1, 0.5, 0, 0.93, -0.72, 0.02).box(0.76, 0.12, 1.5, 0, 0.06, -1.2, 0.02);
  // descanso da lança
  b.use(S.paint, c.body).box(0.5, 0.09, 0.12, 0, 0.7, -L + 0.75, 0.02);
  b.both(() => b.bar([0.2, 0.68, -L + 0.75], [0.36, 0.02, -L + 0.75], 0.04, 10));
  // barra de luz âmbar no arco atrás da cabine
  b.both(() => { b.use(S.paint, c.body).bar([1.18, 0.75, -0.14], [1.12, 1.92, -0.12], 0.045, 12); });
  b.box(2.3, 0.09, 0.1, 0, 1.94, -0.12, 0.03);
  b.use(S.plastic, 0x17191c).box(1.7, 0.05, 0.26, 0, 2.01, -0.12, 0.015);
  for (const x of [-0.68, -0.34, 0.34, 0.68]) {
    b.light(0xff9a1a, 0.6).box(0.3, 0.12, 0.22, x, 2.09, -0.12, 0.045);
    c.lamps?.push({ kind: 'marca', p: b.mark(x, 2.1, -0.26), d: [0, 0, -1], r: 0.09, color: 0xff9a1a });
  }
  b.use(S.plastic, 0xe4e8eb).box(0.3, 0.1, 0.2, 0, 2.08, -0.12, 0.03);
  // garfo de levantar: braço, travessa e forquilhas, recolhido
  b.use(S.paint, c.body).box(0.26, 0.24, 1.1, 0, -0.42, -L + 0.3, 0.025).box(0.19, 0.17, 0.8, 0, -0.42, -L - 0.42, 0.02);
  b.use(S.iron, 0x2b2e31).box(1.7, 0.13, 0.15, 0, -0.42, -L - 0.82, 0.02);
  b.both(() => {
    b.box(0.09, 0.09, 0.42, 0.72, -0.42, -L - 1.05, 0.016).box(0.13, 0.2, 0.05, 0.72, -0.34, -L - 1.26, 0.012);
    b.decal('reflect', 0.7, 0.06, 0.42, -0.42, -L - 0.898, Math.PI);
  });
}
export const wreckerMoves = { hinge: BOOM, shut: 0, open: 0.5, tip: 0 };
