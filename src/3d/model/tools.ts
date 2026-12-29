/* ============================================================
 *  MODELAGEM — FERRAMENTAS DE MÃO: um modelo por ferramenta, para todos os jogos.
 *  O nível (madeira, pedra, cobre, ferro…) só troca a cabeça (`Head`) e a faixa. O machado é o de camp.ts.
 *  Cabo no eixo y, mão em y ≈ 0,12, cabeça para cima. Fio e bico em +x.
 * ============================================================ */
import { axe, FORGED, haft, type Head } from './camp';
import { S } from './mats';
import type { Mb, P2, P3 } from './mb';

export type ToolModel = 'axe' | 'pick' | 'shovel' | 'hoe' | 'sword' | 'hammer';

/** anel de `n` pontos em volta do eixo x (meia-altura h, meia-largura w); e = quão quadrado (1 redondo … 0,3 quase caixa) */
const ringX = (n: number, x: number, y: number, h: number, w: number, e = 0.5): P3[] =>
  Array.from({ length: n }, (_, k) => {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [x, y + Math.sign(c) * Math.abs(c) ** e * h, Math.sign(s) * Math.abs(s) ** e * w];
  });
/** anel em volta do eixo y */
const ringY = (n: number, y: number, x: number, z: number, rx: number, rz: number, e = 0.5): P3[] =>
  ringX(n, y, 0, rx, rz, e).map(([, a, c]) => [x + a, y, z + c]);

const crease = (h: Head, soft: number) => (h.facet ? 12 : soft);
/** cinta pintada que abraça o cabo: diz de quem/que nível é */
const strap = (b: Mb, color: number, y: number, h = 0.022, r = 0.027) => b.use([0.45, 0.1, 0.35, 0], color).lathe([[r - 0.004, -h / 2], [r, -h / 2 + 0.003], [r, h / 2 - 0.003], [r - 0.004, h / 2]], 'y', 0.004, y, 0, 14);
const wedge = (b: Mb, y: number) => b.fine(() => b.use([0.7, 0, 0.1, 0], 0xd9b27c).box(0.03, 0.01, 0.018, 0.004, y, 0, 0.003));

function pick(b: Mb, band: number, h: Head): void {
  haft(b);
  const n = b.lo ? 6 : 12;
  const Y = 0.57;
  // arco forjado: olho grosso no meio, bico de um lado e talhadeira do outro
  const at = (x: number, k: number, w: number, e = 0.55) => ringX(n, x, Y - 1.05 * x * x, 0.034 * k, w, e);
  b.use(h.surf, h.color, h.glow).loft([at(-0.235, 0.5, 0.017), at(-0.17, 0.68, 0.019), at(-0.1, 0.86, 0.024), at(-0.045, 1.05, 0.033), at(-0.035, 1.18, 0.038), at(0.035, 1.18, 0.038), at(0.045, 1.05, 0.033), at(0.1, 0.84, 0.024), at(0.17, 0.62, 0.019), at(0.225, 0.42, 0.014)], crease(h, 40));
  b.use(h.edge, h.edgeColor, h.glow)
    .loft([at(0.2245, 0.43, 0.0143), at(0.262, 0.23, 0.0085), at(0.292, 0.03, 0.001)], crease(h, 30))
    .loft([at(-0.2345, 0.51, 0.0173), at(-0.262, 0.32, 0.024), at(-0.283, 0.06, 0.029)], crease(h, 20));
  strap(b, band, Y - 0.062);
  wedge(b, Y + 0.044);
}

function shovel(b: Mb, band: number, h: Head): void {
  haft(b, 0.93);
  const n = b.lo ? 6 : 12;
  // luva que recebe o cabo, com dois rebites
  b.use(h.surf, h.color, h.glow).loft([ringY(n, 0.485, 0.002, 0, 0.026, 0.024, 1), ringY(n, 0.58, 0, 0, 0.025, 0.021, 1), ringY(n, 0.625, 0, 0.002, 0.03, 0.012, 0.9)], crease(h, 40));
  b.fine(() => b.use(S.worn, 0xc3cad0).cyl(0.004, 0.054, 'z', 0, 0.51, 0, 8, 0.001).cyl(0.004, 0.052, 'z', 0, 0.55, 0, 8, 0.001));
  // lâmina côncava em gota, com pisadas em cima
  const wAt = (v: number) => (v < 0.08 ? 0.066 + v * 0.36 : 0.095 * Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.42) / 0.58) ** 2.2)));
  const blade = (v0: number, v1: number, th: number, nv: number) => b.surf((u, v) => {
    const q = v0 + (v1 - v0) * v;
    const s = 2 * u - 1;
    return [s * wAt(q), 0.6 + q * 0.27, 0.004 + 0.022 * s * s + 0.016 * Math.sin(q * 3)];
  }, b.lo ? 4 : 12, nv, { two: th, crease: crease(h, 60) });
  blade(0, 0.9, 0.006, b.lo ? 4 : 14);
  b.use(h.edge, h.edgeColor, h.glow);
  blade(0.895, 0.998, 0.0045, 4);
  // nervura do meio
  b.fine(() => b.use(h.surf, h.color, h.glow).tube([[0, 0.61, 0.011], [0, 0.68, 0.013], [0, 0.75, 0.014]], 0.006, 8, 4));
  strap(b, band, 0.462);
}

function hoe(b: Mb, band: number, h: Head): void {
  haft(b);
  const n = b.lo ? 6 : 12;
  b.use(h.surf, h.color, h.glow).loft([ringY(n, 0.535, 0.004, 0, 0.03, 0.027, 0.8), ringY(n, 0.6, 0.004, 0, 0.03, 0.027, 0.8)], crease(h, 40)).tube([[0.02, 0.572, 0], [0.085, 0.588, 0], [0.135, 0.556, 0]], 0.0125, 8, 5);
  // chapa em leque, virada para baixo
  const blade = (v0: number, v1: number, th: number) => b.surf((u, v) => {
    const q = v0 + (v1 - v0) * v;
    const s = 2 * u - 1;
    return [0.13 + 0.022 * Math.sin(q * 1.6) - 0.006 * s * s, 0.572 - q * 0.135, s * (0.052 + 0.03 * q)];
  }, b.lo ? 2 : 8, b.lo ? 2 : 6, { two: th, crease: crease(h, 50) });
  blade(0, 0.86, 0.007);
  b.use(h.edge, h.edgeColor, h.glow);
  blade(0.855, 1, 0.004);
  strap(b, band, 0.515);
  wedge(b, 0.606);
}

function sword(b: Mb, band: number, h: Head): void {
  const n = b.lo ? 6 : 12;
  // punho de couro trançado, pomo e guarda
  b.use(S.leather, 0x4a2c1a).loft([ringY(n, 0.03, 0, 0, 0.017, 0.014, 1), ringY(n, 0.1, 0, 0, 0.0195, 0.0155, 1), ringY(n, 0.19, 0, 0, 0.0165, 0.0135, 1)], 60);
  b.fine(() => {
    for (let i = 0; i < 8; i++) b.use(S.leather, i % 2 ? 0x6a4228 : 0x55331f).at(0, 0.043 + i * 0.0185, 0, () => b.lathe([[0.0165, -0.005], [0.0205, 0], [0.0165, 0.005]], 'y', 0, 0, 0, 14), 0, 0, 0.14);
  });
  b.use(h.surf, h.color, h.glow).ball(0.026, 0, 0.012, 0, 14, 1, 0.85, 0.8);
  b.use([0.4, 0.1, 0.1, 0], band).cyl(0.0125, 0.046, 'z', 0, 0.012, 0, 12, 0.003);
  b.use(h.surf, h.color, h.glow).loft([-0.112, -0.098, -0.05, 0, 0.05, 0.098, 0.112].map((x) => ringX(n, x, 0.205 + x * x * 1.3, Math.abs(x) > 0.1 ? 0.009 : 0.0145 + Math.abs(x) * 0.04, Math.abs(x) > 0.1 ? 0.008 : 0.0155, 0.7)), crease(h, 40));
  // lâmina: corpo com vinco no meio e dois fios claros
  const W = (y: number) => (y < 0.62 ? 0.031 - (y - 0.21) * 0.014 : 0.0253 * Math.sqrt(Math.max(0, 1 - ((y - 0.62) / 0.13) ** 1.6)));
  const ys = b.lo ? [0.212, 0.62, 0.69, 0.735] : [0.212, 0.32, 0.45, 0.56, 0.62, 0.65, 0.68, 0.705, 0.725, 0.738];
  b.loft(ys.map((y) => { const w = W(y) * 0.62; const t = 0.0075 - (y - 0.21) * 0.0045; return [[w, y, 0.0035], [w * 0.28, y, t], [0, y, t * 0.62], [-w * 0.28, y, t], [-w, y, 0.0035], [-w, y, -0.0035], [-w * 0.28, y, -t], [0, y, -t * 0.62], [w * 0.28, y, -t], [w, y, -0.0035]] as P3[]; }), crease(h, 18));
  b.use(h.edge, h.edgeColor, h.glow);
  for (const s of [1, -1]) b.loft(ys.map((y) => { const w = W(y); return [[s * w * 0.61, y, 0.0036], [s * w, y, 0.0004], [s * w, y, -0.0004], [s * w * 0.61, y, -0.0036]] as P3[]; }), 14);
  b.loft([[0.735, W(0.735)], [0.744, W(0.744)], [0.75, 0.0008]].map(([y, w]) => [[w, y, 0], [0, y, 0.003], [-w, y, 0], [0, y, -0.003]] as P3[]), 14);
}

function hammer(b: Mb, band: number, h: Head): void {
  haft(b, 0.86);
  const n = b.lo ? 8 : 16;
  const Y = 0.485;
  const at = (x: number, r: number, e = 0.42) => ringX(n, x, Y, r, r, e);
  // marreta de obra: corpo quadrado, pescoço e duas faces de bater
  b.use(h.surf, h.color, h.glow).loft([at(-0.07, 0.03), at(-0.055, 0.037), at(-0.035, 0.041), at(0.035, 0.041), at(0.055, 0.037), at(0.07, 0.03)], crease(h, 30));
  b.use(h.edge, h.edgeColor, h.glow);
  for (const s of [1, -1]) b.loft([at(s * 0.0695, 0.0295, 0.7), at(s * 0.077, 0.039, 0.8), at(s * 0.1, 0.039, 0.8), at(s * 0.106, 0.034, 0.8)], crease(h, 30));
  strap(b, band, Y - 0.056);
  wedge(b, Y + 0.043);
}

const MAKE: Record<ToolModel, (b: Mb, band: number, h: Head) => void> = { axe, pick, shovel, hoe, sword, hammer };
export function tool(b: Mb, k: ToolModel, band: number, head: Head = FORGED): void {
  MAKE[k](b, band, head);
}
/** contorno do que a ferramenta acerta (dica para quem anima): ponto do fio, no referencial do modelo */
export const TOOL_TIP: Record<ToolModel, P2> = { axe: [0.16, 0.545], pick: [0.29, 0.48], shovel: [0, 0.87], hoe: [0.15, 0.44], sword: [0, 0.75], hammer: [0.106, 0.485] };
