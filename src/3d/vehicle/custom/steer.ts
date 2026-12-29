/* VOLANTES: dez modelos nossos. Cores pela paleta: aro ('volante'), metal dos raios ('raio'), friso, costura, vivo e luz.
 *   classico de caminhão: couro grosso, buzina em relevo, botões nos raios · esporte base reta · madeira raios furados · antigo aro fino e meia-lua da buzina
 *   luxo almofada larga e muitos botões · trabalho borracha grossa e parafusos · corrida camurça e raios vazados
 *   futuro manche com tela · corda couro enrolado e pomo · corrente elos cromados */
import * as THREE from 'three';
import { MARCA } from '../../model/marca';
import { type Mb, part, type P3 } from '../../model/mb';
import { smooth, soft, stitch, torus } from './soft';
import { type Layer, tr } from './trim';

export const STEERS = ['classico', 'esporte', 'madeira', 'antigo', 'luxo', 'trabalho', 'corrida', 'futuro', 'corda', 'corrente'] as const;
export type SteerModel = (typeof STEERS)[number];
const TAU = Math.PI * 2;
/** diferença de ângulo −π..π */
const da = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));

/** emblema: engrenagem com a letra da marca em relevo (B no Bloop World, R no aplicativo próprio) */
function badge(b: Mb, z: number, r: number): void {
  b.use(tr('liso', 'direto', 0.14, 1), 0xe3c06a);
  b.lathe([[r * 0.74, z], [r * 0.78, z + r * 0.12], [r * 0.94, z + r * 0.12], [r, z]].reverse() as [number, number][], 'z', 0, 0, 0, 40);
  b.fine(() => {
    for (let i = 0; i < 12; i++) b.at(0, 0, 0, () => b.box(r * 0.13, r * 0.17, r * 0.12, r * 1.02, 0, z + r * 0.05, r * 0.03), 0, 0, (i / 12) * TAU);
    const y = r * 0.42;
    const x = -r * 0.2;
    b.tube([[x, -y, z + r * 0.06], [x, y, z + r * 0.06]], r * 0.075, 8, 1);
    const R = MARCA.letra === 'R';
    if (R) b.tube([[x + r * 0.2, 0, z + r * 0.06], [x + r * 0.5, -y, z + r * 0.06]], r * 0.075, 8, 1);
    for (const s of R ? [1] : [1, -1]) b.tube([[x, s > 0 ? y : 0, z + r * 0.06], [x + r * 0.34, s > 0 ? y : 0, z + r * 0.06], [x + r * 0.5, s * y * 0.5, z + r * 0.06], [x + r * 0.34, s > 0 ? 0 : -y, z + r * 0.06], [x, s > 0 ? 0 : -y, z + r * 0.06]], r * 0.072, 8, 5);
  });
}
/** comandos no raio: base brilhante com 4 botões e rolete */
function pods(b: Mb, x: number, y: number, z: number, rz: number): void {
  b.at(x, y, z, () => {
    b.use(tr('liso', 'direto', 0.18), 0x0c0d0f).box(0.05, 0.058, 0.012, 0, 0, 0, 0.005);
    for (const [i, c] of [[-1, 0xd8dde2], [1, 0xd8dde2]] as [number, number][]) {
      b.use(tr('plastico'), 0x23262a).box(0.04, 0.015, 0.007, 0, i * 0.0185, 0.007, 0.0025);
      b.use(tr('liso', 'direto', 0.5), c, 0.35);
      if (i > 0) b.box(0.007, 0.0016, 0.001, -0.009, i * 0.0185, 0.0109, 0).box(0.007, 0.0016, 0.001, 0.009, i * 0.0185, 0.0109, 0).box(0.0016, 0.007, 0.001, 0.009, i * 0.0185, 0.0109, 0);
      else b.box(0.0014, 0.006, 0.001, -0.01, i * 0.0185, 0.0109, 0).box(0.0014, 0.006, 0.001, -0.006, i * 0.0185, 0.0109, 0).box(0.008, 0.0016, 0.001, 0.009, i * 0.0185, 0.0109, 0);
    }
    b.use(tr('escovado'), 0xaeb4ba).cyl(0.0085, 0.016, 'x', 0, 0, 0.0055, 18, 0.002);
  }, 0, 0, rz);
}
/** placa de raio: contorno [x, y] com barriga; do cubo ao aro */
function spoke(b: Mb, a: number, r0: number, r1: number, w0: number, w1: number, z0: number, z1: number, layer: Layer, col: number, holes = 0): void {
  b.at(0, 0, 0, () => {
    b.use(tr(layer, 'raio', holes ? 0.12 : 0.3, 1), col);
    const W = (u: number) => (w0 + (w1 - w0) * u) * (1 - 0.18 * Math.sin(u * Math.PI));
    for (const f of [1, -1])
      smooth(b, (u, v) => {
        const s = v * 2 - 1;
        return [r0 + (r1 - r0) * u, s * W(u), z0 + (z1 - z0) * u * u + f * 0.0042 * Math.sqrt(Math.max(0, 1 - s ** 4))];
      }, 22, 12, f < 0);
    b.fine(() => {
      for (let i = 0; i < holes; i++) {
        const u = (i + 0.7) / (holes + 0.4);
        const q = W(u) * (0.62 - 0.08 * i);
        b.use(tr('liso', 'direto', 0.9), 0x050506).cyl(q, 0.0004, 'z', r0 + (r1 - r0) * u, 0, z0 + (z1 - z0) * u * u + 0.0044, 26, 0);
        b.use(tr('liso', 'direto', 0.1, 1), 0xe6e9ec).lathe([[q, 0.004], [q + 0.0012, 0.0056], [q + 0.0026, 0.0042]].reverse() as [number, number][], 'z', r0 + (r1 - r0) * u, 0, z0 + (z1 - z0) * u * u, 26);
      }
    });
  }, 0, 0, a);
}

/** base reta: corta embaixo com quina macia */
function flatR(a: number, r: number): number {
  const c = -Math.sin(a);
  if (c < 0.55) return r;
  const cut = (r * 0.82) / c;
  const k = 14;
  return -Math.log(Math.exp(-k * (r / 0.05)) + Math.exp(-k * (cut / 0.05))) * (0.05 / k);
}
/** manche quadrado */
const squareR = (a: number, r: number): number => 1 / Math.pow((Math.abs(Math.cos(a)) / (r * 1.02)) ** 3.6 + (Math.abs(Math.sin(a)) / (r * 0.74)) ** 3.6, 1 / 3.6);
/** aro de cada modelo: distância do centro (vezes r) e grossura do tubo onde a mão pega */
const RIM: Record<SteerModel, [k: number, tube: number]> = { classico: [1, 0.0185], esporte: [1, 0.0165], madeira: [1, 0.0145], antigo: [1.05, 0.0112], luxo: [1, 0.0168], trabalho: [1, 0.0205], corrida: [1, 0.0168], futuro: [1, 0.0185], corda: [1.07, 0.0148], corrente: [1, 0.0157] };
/** onde a mão segura: no referencial de userData.spin, `ang` 0 = 3 h, π/2 = 12 h. `dir` corre pelo aro no sentido de `ang` */
export function gripAt(m: SteerModel, ang: number, r = 0.225): { at: P3; dir: P3; r: number } {
  const R = (a: number) => (m === 'esporte' ? flatR(a, r) : m === 'futuro' ? squareR(a, r) : r * RIM[m][0]);
  const P = (a: number): P3 => [Math.cos(a) * R(a), Math.sin(a) * R(a), 0];
  const p = P(ang - 0.01);
  const q = P(ang + 0.01);
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return { at: P(ang), dir: [(q[0] - p[0]) / L, (q[1] - p[1]) / L, 0], r: m === 'futuro' ? 0.0185 - 0.0078 * Math.max(0, Math.min(1, (Math.abs(Math.sin(ang)) - 0.62) / 0.2)) : RIM[m][1] };
}

function rim(b: Mb, r: number, m: SteerModel): void {
  const flat = m === 'esporte';
  const R = (a: number): number => (flat ? flatR(a, r) : r);
  const t0 = m === 'madeira' ? 0.0138 : 0.0158;
  const tube = (a: number, t: number): number => {
    let q = t0;
    if (m === 'madeira') q += 0.0012 * Math.max(0, Math.cos(t * 1 + Math.PI)) * Math.abs(Math.sin(a * 14));
    if (m === 'classico') q += 0.0016 * Math.max(0, -Math.sin(t)) * Math.sin(a * 22) ** 2;
    if (flat) for (const s of [0.42, Math.PI - 0.42]) q += 0.0045 * bump(da(a, s), 0.16) * (0.4 + 0.6 * Math.max(0, Math.cos(t + Math.PI)));
    return q;
  };
  const arc = (a0: number, a1: number, l: Layer, slot: 'volante' | 'friso' | 'direto', col = 0xffffff, n = 40) => {
    b.use(tr(l, slot), col);
    torus(b, R, tube, a0, a1, n, 18);
  };
  if (m === 'madeira') {
    b.use(tr('madeira', 'friso', 0.2), 0xffffff);
    torus(b, R, tube, 0, TAU, 130, 18);
    b.use(tr('liso', 'direto', 0.12, 1), 0xe6e9ec);
    // filete de metal incrustado na frente
    torus(b, (a) => R(a), () => 0.0022, 0, TAU, 110, 8, t0 + 0.0006);
  } else if (flat) {
    const q = 0.72;
    arc(-0.95, q, 'furado', 'volante');
    arc(Math.PI - q, Math.PI + 0.95, 'furado', 'volante');
    arc(q, Math.PI - q, 'fibra', 'friso');
    arc(Math.PI + 0.95, TAU - 0.95, 'fibra', 'friso');
    // marca do meio
    b.use(tr('couro', 'vivo'), 0xffffff);
    torus(b, R, () => t0 + 0.0006, Math.PI / 2 - 0.035, Math.PI / 2 + 0.035, 4, 18);
    b.use(tr('liso', 'direto', 0.7), 0x060607);
    for (const a of [q, Math.PI - q, Math.PI + 0.95, TAU - 0.95]) torus(b, R, () => tube(a, 0) + 0.0003, a - 0.006, a + 0.006, 2, 18);
  } else {
    arc(0, TAU, 'couro', 'volante', 0xffffff, 150);
  }
  if (m !== 'madeira') {
    // costura por dentro do aro, em ponto cruzado
    const N = 170;
    const zig: P3[] = [];
    const nn: P3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      if (flat && ((a > 0.72 && a < Math.PI - 0.72) || (a > Math.PI + 0.95 && a < TAU - 0.95))) continue;
      const a2 = ((i + 0.72) / N) * TAU;
      const s = i % 2 ? 1 : -1;
      const P = (w: number, f: number): P3 => {
        const t = Math.PI + f * 0.26;
        const k = R(w) + Math.cos(t) * (tube(w, t) + 0.0002);
        return [Math.cos(w) * k, Math.sin(w) * k, Math.sin(t) * (tube(w, t) + 0.0002)];
      };
      zig.length = 0;
      zig.push(P(a, s), P(a2, -s));
      nn[0] = [-Math.cos(a), -Math.sin(a), 0];
      const L = Math.hypot(zig[1][0] - zig[0][0], zig[1][1] - zig[0][1], zig[1][2] - zig[0][2]);
      stitch(b, zig, () => nn[0], L * 0.99, 1, 0.0009);
    }
  }
}
function hub(b: Mb, r: number, m: SteerModel): void {
  const zh = -0.024;
  if (m === 'madeira') {
    for (const a of [Math.PI / 2 + Math.PI, 0.26, Math.PI - 0.26]) spoke(b, a, 0.03, r - 0.006, 0.026, 0.017, zh + 0.006, 0, 'liso', 0xffffff, 3);
    b.use(tr('liso', 'direto', 0.1, 1), 0xe6e9ec).lathe([[0, 0.02], [0.03, 0.018], [0.045, 0.008], [0.05, -0.008], [0.05, -0.03]].reverse() as [number, number][], 'z', 0, 0, zh, 48);
    b.use(tr('liso', 'direto', 0.12), 0x101113).lathe([[0, 0.0245], [0.026, 0.0225], [0.031, 0.0175]].reverse() as [number, number][], 'z', 0, 0, zh, 40);
    b.at(0, 0, zh + 0.024, () => badge(b, 0, 0.02));
    return;
  }
  const S = m === 'esporte' ? [0.12, Math.PI - 0.12, -Math.PI / 2] : [0.2, Math.PI - 0.2, -0.95, Math.PI + 0.95];
  for (const a of S) spoke(b, a, 0.05, m === 'esporte' && a < 0 ? r * 0.82 - 0.008 : r - 0.005, m === 'esporte' ? 0.026 : 0.021, m === 'esporte' ? 0.017 : 0.015, zh + 0.004, 0, 'escovado', m === 'esporte' ? 0xb4b9be : 0xffffff, 0);
  // almofada da buzina: superelipse abaulada em couro com costura em volta
  const hx = m === 'esporte' ? 0.074 : 0.092;
  const hy = m === 'esporte' ? 0.066 : 0.071;
  const P = 3.4;
  const at = (q: number, a: number): P3 => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = q / Math.pow(Math.abs(c) ** P + Math.abs(s) ** P, 1 / P);
    // embaixo mais estreito
    const y = k * s * hy;
    return [k * c * hx * (1 + (y / hy) * 0.1), y, zh + 0.012 + 0.022 * Math.sqrt(Math.max(0, 1 - q ** 5)) + 0.004 * (1 - q * q)];
  };
  b.use(tr('couro', 'volante'), 0xffffff);
  smooth(b, (u, v) => at(Math.sin(u * Math.PI * 0.5), v * TAU), 20, 64, false, true);
  b.use(tr('plastico'), 0x111214);
  smooth(b, (u, v) => {
    const p = at(1, v * TAU);
    return [p[0] * (1 - 0.2 * u), p[1] * (1 - 0.2 * u), zh + 0.012 - u * 0.04];
  }, 4, 64, false, true);
  const ring: P3[] = Array.from({ length: 121 }, (_, i) => at(0.86, (i / 120) * TAU));
  stitch(b, ring.map(([x, y, z]) => [x, y, z + 0.0003]), () => [0, 0, 1]);
  b.at(0, 0, zh + 0.0375, () => badge(b, 0, 0.022));
  b.fine(() => {
    pods(b, 0.131, 0.024, zh + 0.021, 0.16);
    pods(b, -0.131, 0.024, zh + 0.021, -0.16);
    if (m === 'esporte') {
      // borboletas de marcha atrás do aro
      b.use(tr('fibra', 'direto', 0.4), 0x1b1d20);
      for (const s of [1, -1]) b.at(s * 0.15, 0.06, zh - 0.018, () => b.box(0.052, 0.09, 0.004, 0, 0, 0, 0.002), 0, 0, s * -0.3);
    }
  });
}
/** cor inteira da paleta */
const W = 0xffffff;
const arcPts = (r: number, a0: number, a1: number, z: number, n = 40): P3[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n;
  return [Math.cos(a) * r, Math.sin(a) * r, z];
});
/** costura em cruz por dentro do aro */
function lace(b: Mb, R: (a: number) => number, t: number, N: number, skip: (a: number) => boolean = () => false): void {
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    if (skip(a)) continue;
    const s = i % 2 ? 1 : -1;
    const P = (w: number, f: number): P3 => {
      const q = Math.PI + f * 0.26;
      const k = R(w) + Math.cos(q) * (t + 0.0002);
      return [Math.cos(w) * k, Math.sin(w) * k, Math.sin(q) * (t + 0.0002)];
    };
    const z: P3[] = [P(a, s), P(((i + 0.72) / N) * TAU, -s)];
    stitch(b, z, () => [-Math.cos(a), -Math.sin(a), 0], Math.hypot(z[1][0] - z[0][0], z[1][1] - z[0][1], z[1][2] - z[0][2]) * 0.99, 1, 0.0009);
  }
}
/** parafusos de cabeça sextavada em roda */
function bolts(b: Mb, r: number, n: number, z: number, q = 0.0042, a0 = 0): void {
  b.use(tr('liso', 'direto', 0.22, 1), 0xc3c9ce);
  for (let i = 0; i < n; i++) b.cyl(q, 0.005, 'z', Math.cos(a0 + (i / n) * TAU) * r, Math.sin(a0 + (i / n) * TAU) * r, z, 6, 0.0008);
}
/** almofada redonda ou superelíptica abaulada, com costura opcional */
function puff(b: Mb, hx: number, hy: number, P: number, z: number, h: number, layer: Layer, slot: 'volante' | 'vivo' | 'friso', sew = 0.86): void {
  const at = (q: number, a: number): P3 => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = q / Math.pow(Math.abs(c) ** P + Math.abs(s) ** P, 1 / P);
    return [k * c * hx, k * s * hy, z + h * Math.sqrt(Math.max(0, 1 - q ** 5)) + 0.003 * (1 - q * q)];
  };
  b.use(tr(layer, slot), W);
  smooth(b, (u, v) => at(Math.sin(u * Math.PI * 0.5), v * TAU), 16, 56, false, true);
  b.use(tr('plastico'), 0x111214);
  smooth(b, (u, v) => {
    const p = at(1, v * TAU);
    return [p[0] * (1 - 0.2 * u), p[1] * (1 - 0.2 * u), z - u * 0.03];
  }, 3, 56, false, true);
  if (sew) stitch(b, Array.from({ length: 121 }, (_, i) => { const p = at(sew, (i / 120) * TAU); return [p[0], p[1], p[2] + 0.0003] as P3; }), () => [0, 0, 1]);
}
/** faixa em anel de um contorno superelíptico: perfil [q, z][] de fora para dentro (subindo pela borda); quina viva entre faixas */
interface Pad { hx: number; hy: number; y: number; P: number; tap: number }
const padAt = (p: Pad, q: number, a: number, z: number): P3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = q / Math.pow(Math.abs(c) ** p.P + Math.abs(s) ** p.P, 1 / p.P);
  return [k * c * p.hx * (1 + k * s * p.tap), p.y + k * s * p.hy, z];
};
function relief(b: Mb, p: Pad, prof: [number, number][], n: number, seg = 72): void {
  smooth(b, (u, v) => {
    const f = u * (prof.length - 1);
    const i = Math.min(prof.length - 2, Math.floor(f));
    const t = f - i;
    return padAt(p, prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, v * TAU, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t);
  }, n, seg, true, true);
}
type Mark = 'mais' | 'menos' | 'esq' | 'dir' | 'liga' | 'desliga' | 'som' | 'alvo';
/** desenho aceso da tecla, no plano z */
function mark(b: Mb, k: Mark, s: number, z: number): void {
  const t = s * 0.2;
  const li = (x: number, y: number, w: number, a = 0) => b.box(w, t, 0.0004, x, y, z, 0, 0, 0, a);
  if (k === 'mais' || k === 'menos') li(0, 0, s * 1.5);
  if (k === 'mais') li(0, 0, s * 1.5, Math.PI / 2);
  if (k === 'esq' || k === 'dir') for (const e of [1, -1]) li(0, e * s * 0.34, s, e * (k === 'dir' ? -0.8 : 0.8));
  if (k === 'liga' || k === 'desliga') b.tube([[-s * 0.8, s * 0.4, z], [-s * 0.4, s * 0.4, z], [-s * 0.2, k === 'liga' ? 0 : s * 0.4, z], [s * 0.8, k === 'liga' ? 0 : s * 0.4, z]], t * 0.45, 5, 1);
  if (k === 'desliga') li(0, -s * 0.3, s * 1.4, 0.9);
  if (k === 'som') for (const q of [0.35, 0.75]) b.tube([[q * s, -q * s, z], [q * s * 1.45, 0, z], [q * s, q * s, z]], t * 0.45, 5, 2);
  if (k === 'som') b.box(s * 0.5, s * 0.7, 0.0004, -s * 0.35, 0, z, 0);
  if (k === 'alvo') b.lathe([[s * 0.72, z], [s * 0.72, z + 0.0003], [s * 0.5, z + 0.0003], [s * 0.5, z]].reverse() as [number, number][], 'z', 0, 0, 0, 16);
}
/** corneta em relevo */
function bugle(b: Mb, x: number, y: number, z: number, s: number): void {
  b.at(x, y, z, () => b.tube([[-s, 0, 0], [s * 0.15, 0, 0]], s * 0.13, 6, 1).tube([[s * 0.15, s * 0.12, 0], [s, s * 0.62, 0], [s, -s * 0.62, 0], [s * 0.15, -s * 0.12, 0]], s * 0.13, 6, 1).tube([[-s * 0.7, 0, 0], [-s * 0.6, -s * 0.5, 0], [0, -s * 0.5, 0], [s * 0.05, 0, 0]], s * 0.11, 6, 2), 0, 0, 0.25);
}
/** volante de caminhão de fábrica */
function truck(b: Mb, r: number): void {
  const zh = -0.03;
  const G = 0.34; // centro da pegada (rad, a partir da horizontal)
  const grip = (a: number) => Math.max(bump(da(a, G), 0.4), bump(da(a, Math.PI - G), 0.4));
  // aro grosso, mais fundo que largo, com ondas de dedo atrás e apoio de polegar
  const tube = (a: number, t: number): number => {
    const back = Math.max(0, -Math.sin(t));
    const inn = Math.max(0, Math.cos(t + Math.PI));
    return 0.0178 + 0.0013 * Math.sin(t) ** 2 + 0.0014 * back * grip(a) * Math.sin(a * 26) ** 2 + 0.003 * inn * (bump(da(a, 0.6), 0.13) + bump(da(a, Math.PI - 0.6), 0.13));
  };
  const cut = [-0.12, 0.86];
  const seg = (a0: number, a1: number, l: Layer, n: number) => {
    b.use(tr(l, 'volante', l === 'furado' ? 0.72 : 0.6), W);
    torus(b, () => r, tube, a0, a1, n, 20);
  };
  seg(cut[0], cut[1], 'furado', 34);
  seg(Math.PI - cut[1], Math.PI - cut[0], 'furado', 34);
  seg(cut[1], Math.PI - cut[1], 'couro', 46);
  seg(Math.PI - cut[0], TAU + cut[0], 'couro', 88);
  // emendas entre os couros: sulco escuro
  b.use(tr('liso', 'direto', 0.95), 0x050506);
  for (const a of [cut[0], cut[1], Math.PI - cut[1], Math.PI - cut[0]]) torus(b, () => r, (w, t) => tube(w, t) + 0.0003, a - 0.0045, a + 0.0045, 1, 20);
  // costura cruzada virada para o motorista, em cima de um rasgo
  const T = Math.PI - 0.62;
  const edge = (a: number, f: number, up = 0.0003): P3 => {
    const t = T + f * 0.16;
    const q = tube(a, t) + up;
    const k = r + Math.cos(t) * q;
    return [Math.cos(a) * k, Math.sin(a) * k, Math.sin(t) * q];
  };
  b.use(tr('liso', 'direto', 0.95), 0x050506);
  smooth(b, (u, v) => edge(u * TAU, (0.5 - v) * 0.5, 0.0002), 150, 2);
  const N = 150;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const w = ((i + 0.8) / N) * TAU;
    const n: P3 = [Math.cos(a) * Math.cos(T), Math.sin(a) * Math.cos(T), Math.sin(T)];
    const s = i % 2 ? 1 : -1;
    const p = edge(a, s);
    const q = edge(w, -s);
    stitch(b, [p, q], () => n, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * 0.99, 1, 0.0012);
  }
  // raios de baixo: preto fosco com alma acetinada
  for (const a of [-1.02, Math.PI + 1.02]) b.at(0, 0, 0, () => {
    const Z = (u: number) => zh + 0.006 + (0.002 - zh - 0.006) * u ** 1.6;
    const Q = (u: number) => 0.0185 - 0.005 * Math.sin(u * 1.5);
    b.use(tr('plastico', 'painel', 0.68), W);
    for (const f of [1, -1]) smooth(b, (u, v) => {
      const s = v * 2 - 1;
      return [0.055 + (r - 0.062) * u, s * Q(u), Z(u) + f * 0.007 * Math.sqrt(Math.max(0, 1 - s ** 6))];
    }, 14, 12, f < 0);
    b.use(tr('escovado', 'raio', 0.5, 0.75), W);
    smooth(b, (u, v) => {
      const s = v * 2 - 1;
      const k = 0.2 + 0.72 * u;
      return [0.055 + (r - 0.062) * k, s * Q(k) * 0.42 * Math.min(1, 9 * Math.min(u, 1 - u) + 0.35), Z(k) + 0.0074 + 0.0008 * (1 - s * s)];
    }, 12, 6);
  }, 0, 0, a);
  // raios dos lados: braço largo que nasce no miolo, com o painel de botões embutido
  for (const s of [1, -1]) {
    const x0 = 0.062;
    const L = r - 0.008 - x0;
    const Z = (u: number) => zh + 0.02 + (0.001 - zh - 0.02) * u ** 1.7;
    const yc = (u: number) => 0.012 + 0.006 * u;
    const Q = (u: number) => 0.037 - 0.0165 * u ** 1.3;
    b.use(tr('plastico', 'painel', 0.68), W);
    for (const f of [1, -1]) smooth(b, (u, v) => {
      const e = v * 2 - 1;
      return [s * (x0 + L * u), yc(u) + e * Q(u), Z(u) + f * (f > 0 ? 0.007 : 0.012) * Math.sqrt(Math.max(0, 1 - Math.abs(e) ** 7))];
    }, 20, 16, s * f < 0);
    // fio acetinado que contorna o braço por baixo
    b.use(tr('escovado', 'raio', 0.42, 0.85), W).tube(Array.from({ length: 12 }, (_, i) => { const u = 0.1 + (i / 11) * 0.84; return [s * (x0 + L * u), yc(u) - Q(u) * 0.93, Z(u) + 0.0052] as P3; }), 0.0017, 7, 1);
    // painel e teclas: seguem a inclinação do braço
    const u = 0.46;
    b.at(s * (x0 + L * u), yc(u), Z(u) + 0.0066, () => {
      b.use(tr('liso', 'direto', 0.26), 0x090a0c).box(0.07, 0.056, 0.004, 0, 0, 0, 0.0018);
      const K: Mark[] = s > 0 ? ['mais', 'liga', 'menos', 'desliga', 'alvo', 'dir'] : ['som', 'mais', 'esq', 'dir', 'alvo', 'menos'];
      for (let i = 0; i < 6; i++) {
        const c = i % 2;
        const w = Math.floor(i / 2);
        const x = (c - 0.5) * 0.0335;
        const y = (1 - w) * 0.0176;
        b.use(tr('plastico', 'direto', 0.75), 0x33363a).box(0.0312, 0.0156, 0.0055, x, y, 0.0028, 0.002);
        b.use(tr('liso', 'direto', 0.6), 0xf4f2ec, 0.75);
        b.at(x, y, 0, () => mark(b, K[i], 0.0058, 0.0059));
      }
    }, 0, s * 0.2, 0);
  }
  // miolo: ombro, sulco e tampa da buzina em relevo
  const p: Pad = { hx: 0.088, hy: 0.068, y: -0.001, P: 3.3, tap: 0.09 };
  const z = zh + 0.016;
  b.use(tr('plastico', 'painel', 0.68), W);
  relief(b, p, [[0.86, z - 0.034], [1, z - 0.026], [1, z + 0.004]], 3);
  b.use(tr('couro', 'volante', 0.62), W);
  relief(b, p, [[1, z + 0.004], [0.99, z + 0.0095], [0.955, z + 0.0145], [0.9, z + 0.0175], [0.82, z + 0.019], [0.775, z + 0.0188]], 8);
  b.use(tr('liso', 'direto', 0.95), 0x050506);
  relief(b, p, [[0.775, z + 0.0188], [0.768, z + 0.0145], [0.752, z + 0.0145], [0.745, z + 0.019]], 3);
  b.use(tr('couro', 'volante', 0.62), W);
  relief(b, p, [[0.745, z + 0.019], [0.73, z + 0.0212], [0.69, z + 0.0225], [0.56, z + 0.0238], [0.3, z + 0.0252], [0.001, z + 0.0258]], 12);
  stitch(b, Array.from({ length: 121 }, (_, i) => padAt(p, 0.875, (i / 120) * TAU, z + 0.0184)), () => [0, 0, 1], 0.0062, 0.003, 0.0012);
  // emblema fosco e cornetas da buzina
  b.at(0, 0.004, z + 0.0252, () => {
    b.use(tr('liso', 'direto', 0.5), 0x0c0d0f).lathe([[0, 0.0012], [0.0225, 0.001], [0.0245, 0]].reverse() as [number, number][], 'z', 0, 0, 0, 40);
    badge(b, 0.0008, 0.0195);
  });
  b.use(tr('liso', 'direto', 0.7), 0xb9b7b2);
  for (const s of [1, -1]) bugle(b, s * 0.044, 0.004, z + 0.0246, 0.0066);
}
const NEW: Partial<Record<SteerModel, (b: Mb, r: number) => void>> = {
  classico: truck,
  antigo(b, r0) {
    const r = r0 * 1.05;
    const zh = -0.03;
    b.use(tr('liso', 'volante', 0.16), W);
    torus(b, () => r, (a, t) => 0.0108 + 0.0011 * Math.max(0, -Math.sin(t)) * Math.sin(a * 24) ** 2, 0, TAU, 150, 14);
    for (const s of [1, -1]) {
      // quatro arames por lado, em leque, presos numa luva no aro
      b.use(tr('liso', 'raio', 0.1, 1), W);
      for (const y of [-0.03, -0.01, 0.01, 0.03]) b.tube([[s * 0.03, y * 0.5, zh + 0.004], [s * 0.12, y * 0.82, zh + 0.012], [s * (Math.sqrt(r * r - y * y) - 0.003), y, 0]], 0.0026, 10, 6);
      b.use(tr('liso', 'volante', 0.16), W);
      torus(b, () => r, () => 0.0136, (s > 0 ? 0 : Math.PI) - 0.17, (s > 0 ? 0 : Math.PI) + 0.17, 12, 14);
      b.use(tr('liso', 'raio', 0.1, 1), W);
      for (const d of [-0.17, 0.17]) torus(b, () => r, () => 0.0142, (s > 0 ? 0 : Math.PI) + d - 0.012, (s > 0 ? 0 : Math.PI) + d + 0.012, 2, 14);
    }
    // meia-lua da buzina
    b.use(tr('liso', 'raio', 0.1, 1), W).tube(arcPts(0.112, Math.PI + 0.12, TAU - 0.12, 0.0), 0.0042, 12, 2);
    for (const a of [Math.PI + 0.12, TAU - 0.12, -Math.PI / 2]) b.tube([[Math.cos(a) * 0.112, Math.sin(a) * 0.112, 0], [Math.cos(a) * 0.075, Math.sin(a) * 0.075, zh + 0.026], [Math.cos(a) * 0.03, Math.sin(a) * 0.03, zh + 0.014]], 0.0032, 10, 5);
    b.lathe([[0, 0.026], [0.022, 0.024], [0.036, 0.016], [0.043, 0], [0.043, -0.03]].reverse() as [number, number][], 'z', 0, 0, zh, 44);
    b.use(tr('liso', 'volante', 0.16), W).lathe([[0, 0.031], [0.018, 0.029], [0.025, 0.0225]].reverse() as [number, number][], 'z', 0, 0, zh, 36);
    b.at(0, 0, zh + 0.0295, () => badge(b, 0, 0.0145));
  },
  luxo(b, r) {
    const zh = -0.022;
    const t0 = 0.0162;
    const wood = (a: number) => Math.abs(da(a, Math.PI / 2)) < 0.62 || Math.abs(da(a, -Math.PI / 2)) < 0.5;
    const seg = (a0: number, a1: number, l: Layer, slot: 'volante' | 'friso', n: number) => {
      b.use(slot === 'friso' ? tr(l, slot, 0.16) : tr(l, slot), W);
      torus(b, () => r, (a, t) => t0 + (slot === 'volante' ? 0.0022 * Math.max(0, Math.cos(t + Math.PI)) * (bump(da(a, 0.45), 0.2) + bump(da(a, Math.PI - 0.45), 0.2)) : 0), a0, a1, n, 18);
    };
    seg(Math.PI / 2 - 0.62, Math.PI / 2 + 0.62, 'madeira', 'friso', 34);
    seg(-Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5, 'madeira', 'friso', 28);
    seg(-Math.PI / 2 + 0.5, Math.PI / 2 - 0.62, 'couro', 'volante', 50);
    seg(Math.PI / 2 + 0.62, 1.5 * Math.PI - 0.5, 'couro', 'volante', 50);
    b.use(tr('liso', 'raio', 0.1, 1), W);
    for (const a of [Math.PI / 2 - 0.62, Math.PI / 2 + 0.62, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5]) torus(b, () => r, () => t0 + 0.0007, a - 0.011, a + 0.011, 2, 18);
    lace(b, () => r, t0, 170, wood);
    // asas de preto brilhante com teclas, e V cromado embaixo
    for (const s of [1, -1]) {
      b.use(tr('liso', 'direto', 0.12), 0x0b0c0e);
      for (const f of [1, -1]) smooth(b, (u, v) => {
        const x = 0.06 + (r - 0.066) * u;
        const w = 0.036 - 0.012 * Math.sin(u * Math.PI);
        return [s * x, 0.012 + (v * 2 - 1) * w, zh + 0.016 + (0.006 - zh * 0.6) * u * u * 0.6 + f * 0.005 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 6))];
      }, 18, 10, s * f < 0);
      b.use(tr('liso', 'raio', 0.1, 1), W);
      for (const e of [1, -1]) b.tube(Array.from({ length: 10 }, (_, i) => { const u = i / 9; return [s * (0.075 + (r - 0.09) * u), 0.012 + e * (0.036 - 0.012 * Math.sin(u * Math.PI)), zh + 0.018 + (0.006 - zh * 0.6) * u * u * 0.6] as P3; }), 0.0016, 8, 2);
      b.tube([[s * 0.03, -0.045, zh + 0.012], [s * 0.05, -0.12, zh + 0.016], [s * 0.075, -Math.sqrt(r * r - 0.075 * 0.075) + 0.006, 0]], 0.0058, 12, 6);
      b.fine(() => {
        // oito teclas e um rolete por lado
        for (let i = 0; i < 4; i++) for (const e of [1, -1]) {
          const x = s * (0.112 + (i % 2) * 0.021 + (i > 1 ? 0.044 : 0));
          const y = 0.012 + e * 0.0105 + (i > 1 ? e * 0.0008 : 0);
          b.use(tr('plastico'), 0x2a2d31).box(0.018, 0.0155, 0.006, x, y, zh + 0.024 + (i > 1 ? 0.002 : 0), 0.0024);
          b.use(tr('liso', 'direto', 0.5), 0xe4e9ee, 0.4).box(i % 2 ? 0.007 : 0.0018, 0.0018, 0.0008, x, y, zh + 0.0272 + (i > 1 ? 0.002 : 0), 0);
        }
        b.use(tr('escovado', 'raio'), W).cyl(0.0078, 0.02, 'x', s * 0.1535 * 0.94, 0.012, zh + 0.0235, 18, 0.002);
      });
    }
    puff(b, 0.092, 0.056, 3, zh + 0.012, 0.022, 'couro', 'volante');
    b.use(tr('liso', 'led'), W, 1).tube(arcPts(0.0275, 0, TAU, zh + 0.0372, 60), 0.0011, 7, 1);
    b.at(0, 0, zh + 0.0365, () => badge(b, 0, 0.02));
  },
  trabalho(b, r) {
    const zh = -0.034;
    b.use(tr('plastico', 'volante', 0.8), W);
    torus(b, () => r, (a, t) => 0.0186 + 0.0034 * Math.max(0, Math.cos(t + Math.PI)) * (Math.sin(a * 18) ** 2) - 0.0012 * Math.sin(a * 18) ** 8, 0, TAU, 190, 16);
    // aletas de borracha na frente, só nas pegadas das mãos
    b.fine(() => {
      for (const c of [0.2, Math.PI - 0.2]) for (let i = -6; i <= 6; i++) torus(b, () => r, () => 0.0205, c + i * 0.06 - 0.009, c + i * 0.06 + 0.009, 1, 14);
    });
    for (const a of [0.28, Math.PI - 0.28, -Math.PI / 2]) {
      b.at(0, 0, 0, () => {
        b.use(tr('liso', 'raio', 0.4, 0.6), W);
        const L = Math.hypot(r - 0.05, -zh);
        b.at((r + 0.04) / 2, 0, zh / 2, () => {
          b.box(L + 0.012, 0.036, 0.0065, 0, 0, 0, 0.0014);
          for (const s of [1, -1]) b.box(L, 0.005, 0.011, 0, s * 0.0165, -0.004, 0.0012);
        }, 0, -Math.atan2(-zh, r - 0.05), 0);
        b.use(tr('liso', 'direto', 0.22, 1), 0xc3c9ce);
        for (const y of [-0.009, 0.009]) b.cyl(0.0048, 0.006, 'z', 0.071, y, zh + 0.0125, 6, 0.0008);
        b.use(tr('plastico', 'volante', 0.8), W).box(0.026, 0.046, 0.026, r - 0.016, 0, -0.003, 0.007);
      }, 0, 0, a);
    }
    b.use(tr('liso', 'raio', 0.4, 0.6), W).lathe([[0, 0.012], [0.05, 0.012], [0.056, 0.007], [0.056, -0.02]].reverse() as [number, number][], 'z', 0, 0, zh, 40);
    b.use(tr('liso', 'vivo', 0.5), W).lathe([[0, 0.027], [0.022, 0.0255], [0.03, 0.02], [0.031, 0.011]].reverse() as [number, number][], 'z', 0, 0, zh, 36);
    bolts(b, 0.042, 6, zh + 0.0135, 0.0044, 0.5);
    b.fine(() => b.at(0, 0, zh + 0.0268, () => {
      // corneta em relevo no botão
      b.use(tr('liso', 'direto', 0.6), 0x15171a).tube([[-0.011, 0, 0], [0.002, 0, 0], [0.011, 0.007, 0]], 0.0013, 6, 3).tube([[0.002, 0, 0], [0.011, -0.007, 0]], 0.0013, 6, 2).tube([[0.011, 0.007, 0], [0.011, -0.007, 0]], 0.0013, 6, 1);
    }));
  },
  corrida(b, r) {
    const zh = -0.05;
    const t0 = 0.0162;
    const tube = (a: number, t: number) => t0 + 0.0042 * (bump(da(a, 0.5), 0.17) + bump(da(a, Math.PI - 0.5), 0.17)) * (0.35 + 0.65 * Math.max(0, Math.cos(t + Math.PI)));
    b.use(tr('camurca', 'volante'), W);
    torus(b, () => r, tube, Math.PI / 2 + 0.085, Math.PI / 2 - 0.085 + TAU, 140, 18);
    b.use(tr('camurca', 'vivo'), W);
    torus(b, () => r, () => t0 + 0.0004, Math.PI / 2 - 0.085, Math.PI / 2 + 0.085, 8, 18);
    lace(b, () => r, t0, 150, (a) => Math.abs(da(a, Math.PI / 2)) < 0.09);
    // raios: duas longarinas com travessas, vazados de verdade
    for (const a of [0.05, Math.PI - 0.05, -Math.PI / 2]) b.at(0, 0, 0, () => {
      b.use(tr('liso', 'raio', 0.34, 0.8), W);
      const y = (u: number) => 0.024 - 0.007 * u;
      const zz = (u: number) => zh + 0.006 - zh * u ** 1.7 - 0.006 * u;
      for (const s of [1, -1]) smooth(b, (u, v) => { const q = v * TAU; return [0.045 + (r - 0.05) * u, s * y(u) + Math.cos(q) * 0.0056, zz(u) + Math.sin(q) * 0.0034]; }, 14, 14, s > 0 ? false : false, true);
      for (const u of [0.1, 0.42, 0.74]) b.box(0.012, y(u) * 2, 0.0056, 0.045 + (r - 0.05) * u, 0, zz(u), 0.0014, 0, -0.18);
    }, 0, 0, a);
    b.use(tr('liso', 'raio', 0.34, 0.8), W).lathe([[0.03, 0.01], [0.054, 0.01], [0.058, 0.006], [0.058, -0.008]].reverse() as [number, number][], 'z', 0, 0, zh, 44);
    bolts(b, 0.0465, 6, zh + 0.0115, 0.0038);
    b.use(tr('liso', 'direto', 0.4), 0x131417).lathe([[0, 0.022], [0.02, 0.021], [0.029, 0.016], [0.032, 0.006]].reverse() as [number, number][], 'z', 0, 0, zh, 40);
    b.use(tr('liso', 'vivo', 0.3), W).lathe([[0.0255, 0.0192], [0.0275, 0.0195], [0.0295, 0.0165]].reverse() as [number, number][], 'z', 0, 0, zh, 40);
    b.at(0, 0, zh + 0.0205, () => badge(b, 0, 0.015));
    b.fine(() => {
      for (const [x, c] of [[0.088, 0xd8281c], [-0.088, 0x1f6fe0]] as [number, number][]) {
        b.use(tr('liso', 'direto', 0.13, 1), 0x9aa1a8).lathe([[0.0098, 0], [0.0098, 0.007], [0.0078, 0.0075]].reverse() as [number, number][], 'z', x, 0.002, zh + 0.017, 24);
        b.use(tr('liso', 'direto', 0.28), c, 0.12).lathe([[0, 0.012], [0.005, 0.0115], [0.0076, 0.0085], [0.0076, 0]].reverse() as [number, number][], 'z', x, 0.002, zh + 0.017, 22);
      }
    });
  },
  futuro(b, r) {
    const hx = r * 1.02;
    const R = (a: number) => squareR(a, r);
    // laterais grossas de pegar, travessas finas em cima e embaixo
    const slim = (a: number) => Math.max(0, Math.min(1, (Math.abs(Math.sin(a)) - 0.62) / 0.2));
    const tube = (a: number, t: number) => 0.0172 - 0.0078 * slim(a) + 0.003 * (1 - slim(a)) * Math.max(0, Math.cos(t + Math.PI)) * Math.cos(a * 2) ** 4;
    const q = 0.86;
    for (const [a0, a1, l, sl] of [[-q, q, 'couro', 'volante'], [Math.PI - q, Math.PI + q, 'couro', 'volante'], [q, Math.PI - q, 'fibra', 'friso'], [Math.PI + q, TAU - q, 'fibra', 'friso']] as [number, number, Layer, 'volante' | 'friso'][]) {
      b.use(tr(l, sl), W);
      torus(b, R, tube, a0, a1, 44, 18);
    }
    b.use(tr('liso', 'raio', 0.12, 1), W);
    for (const a of [q, Math.PI - q, Math.PI + q, TAU - q]) torus(b, R, (w, t) => tube(w, t) + 0.0008, a - 0.012, a + 0.012, 2, 18);
    // fio de luz por cima
    b.use(tr('liso', 'led'), W, 1).tube(Array.from({ length: 31 }, (_, i) => { const a = q + 0.1 + ((Math.PI - 2 * q - 0.2) * i) / 30; return [Math.cos(a) * R(a), Math.sin(a) * R(a), 0.0098] as P3; }), 0.0016, 8, 1);
    // asa única de lado a lado e tela no meio
    const zh = -0.018;
    b.use(tr('escovado', 'raio'), W);
    for (const f of [1, -1]) smooth(b, (u, v) => {
      const x = (u * 2 - 1) * (hx - 0.004);
      const k = Math.abs(x) / hx;
      const s = v * 2 - 1;
      return [x, -0.012 + s * (0.044 - 0.022 * k * k), zh * (1 - k * k) + f * 0.0055 * Math.sqrt(Math.max(0, 1 - s ** 6))];
    }, 32, 10, f < 0);
    b.use(tr('liso', 'direto', 0.1), 0x07090c).box(0.15, 0.084, 0.012, 0, -0.012, zh + 0.0085, 0.0055);
    b.use(tr('liso', 'raio', 0.12, 1), W);
    for (const s of [1, -1]) b.box(0.14, 0.0016, 0.004, 0, -0.012 + s * 0.0425, zh + 0.012, 0.0006);
    b.fine(() => {
      const Z = zh + 0.0149;
      b.use(tr('liso', 'led'), W, 1).tube(arcPts(0.027, -0.5, Math.PI + 0.5, Z, 30).map(([x, y, z]) => [x, y - 0.016, z] as P3), 0.0013, 6, 1);
      b.use(tr('liso', 'direto', 0.5), 0xdfe7ee, 0.7);
      for (let i = 0; i < 9; i++) { const a = -0.3 + (i / 8) * (Math.PI + 0.6); b.at(Math.cos(a) * 0.0225, Math.sin(a) * 0.0225 - 0.016, Z, () => b.box(0.0036, 0.0011, 0.0006, 0, 0, 0, 0), 0, 0, a); }
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) b.box(0.017 - i * 0.004, 0.0022, 0.0006, s * 0.052, 0.006 - i * 0.012, Z, 0);
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
        const y = 0.006 - i * 0.018;
        b.use(tr('liso', 'direto', 0.3), 0x15181c).lathe([[0, 0.004], [0.006, 0.0036], [0.0072, 0]].reverse() as [number, number][], 'z', s * 0.101, y, zh * 0.8 + 0.006, 20);
        b.use(tr('liso', 'led'), W, 1).lathe([[0.0072, 0.0014], [0.0082, 0.0018], [0.0086, 0]].reverse() as [number, number][], 'z', s * 0.101, y, zh * 0.8 + 0.006, 20);
      }
    });
    b.at(0, -0.015, zh + 0.0143, () => badge(b, 0, 0.012));
  },
  corda(b, r0) {
    const r = r0 * 1.07;
    const zh = -0.03;
    const N = 84;
    // tira de couro enrolada em espiral no aro inteiro
    b.use(tr('couro', 'volante'), W);
    torus(b, () => r, (a, t) => 0.0132 + 0.0019 * Math.abs(Math.sin((a * N + t) / 2)) ** 0.6, 0, TAU, 300, 14);
    b.use(tr('liso', 'costura', 0.8), W);
    for (const c of [0.24, Math.PI - 0.24, -Math.PI / 2 - 0.3, -Math.PI / 2 + 0.3]) for (const d of [-0.03, 0, 0.03]) torus(b, () => r, () => 0.0164, c + d - 0.01, c + d + 0.01, 2, 14);
    // dois pares de raios em V, de barra redonda
    b.use(tr('liso', 'raio', 0.12, 1), W);
    for (const a of [0.24, Math.PI - 0.24, -Math.PI / 2 - 0.3, -Math.PI / 2 + 0.3]) b.tube([[Math.cos(a) * 0.035, Math.sin(a) * 0.035, zh], [Math.cos(a) * 0.12, Math.sin(a) * 0.12, zh + 0.006], [Math.cos(a) * (r - 0.004), Math.sin(a) * (r - 0.004), 0]], 0.0062, 14, 7);
    b.lathe([[0.03, 0.012], [0.058, 0.01], [0.064, 0.002], [0.062, -0.022]].reverse() as [number, number][], 'z', 0, 0, zh, 48);
    puff(b, 0.054, 0.054, 2, zh + 0.008, 0.018, 'couro', 'volante', 0.8);
    b.at(0, 0, zh + 0.0285, () => badge(b, 0, 0.019));
    // pomo de girar com uma mão, preso por abraçadeira
    b.at(Math.cos(2.35) * r, Math.sin(2.35) * r, 0, () => {
      b.use(tr('liso', 'raio', 0.12, 1), W).box(0.026, 0.04, 0.012, 0, 0, 0.011, 0.003, 0, 0, 2.35).cyl(0.0052, 0.03, 'z', 0, 0, 0.03, 14, 0.001);
      b.lathe([[0.012, 0.036], [0.013, 0.04], [0.011, 0.043]].reverse() as [number, number][], 'z', 0, 0, 0, 24);
      b.use(tr('liso', 'vivo', 0.14), W).lathe([[0, 0.079], [0.01, 0.0775], [0.0185, 0.07], [0.0215, 0.059], [0.018, 0.049], [0.01, 0.043]].reverse() as [number, number][], 'z', 0, 0, 0, 30);
      b.fine(() => b.use(tr('liso', 'raio', 0.12, 1), W).lathe([[0, 0.0797], [0.0068, 0.0792], [0.0078, 0.0778]].reverse() as [number, number][], 'z', 0, 0, 0, 24));
    });
  },
  corrente(b, r) {
    const zh = -0.026;
    const N = 28;
    const p = (r * TAU) / N;
    b.use(tr('liso', 'raio', 0.14, 1), W);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      b.at(Math.cos(a) * r, Math.sin(a) * r, 0, () => b.at(0, 0, 0, () => {
        // elo: dois lados retos e pontas redondas
        const L = p * 0.5 + 0.0052 - 0.0105;
        const pts: P3[] = [];
        for (let k = 0; k <= 16; k++) {
          const q = (k / 16) * TAU;
          pts.push([Math.cos(q) * 0.0105, Math.sin(q) * 0.0105 + Math.sign(Math.sin(q) + 1e-6) * Math.min(1, Math.abs(Math.sin(q)) * 4) * L, 0]);
        }
        b.tube(pts, 0.0052, 8, 2);
      }, 0, i % 2 ? Math.PI / 2 : 0, 0), 0, 0, a);
    }
    // alma de couro por dentro dos elos: dá o que segurar
    b.use(tr('couro', 'volante'), W);
    torus(b, () => r, () => 0.0066, 0, TAU, 120, 10);
    // cinco raios de barra quadrada torcida
    for (const a of [0.06, Math.PI - 0.06, -0.8, Math.PI + 0.8, -Math.PI / 2]) b.at(0, 0, 0, () => {
      b.use(tr('liso', 'raio', 0.14, 1), W);
      smooth(b, (u, v) => {
        const q = v * TAU + u * 7;
        const k = (0.0088 - 0.0022 * u) / Math.pow(Math.abs(Math.cos(v * TAU)) ** 4 + Math.abs(Math.sin(v * TAU)) ** 4, 0.25);
        return [0.04 + (r - 0.046) * u, Math.cos(q) * k, zh * (1 - u * u) + Math.sin(q) * k];
      }, 40, 16, false, true);
      b.lathe([[0.0125, r - 0.03], [0.014, r - 0.022], [0.0125, r - 0.014]], 'x', 0, 0, -0.003, 18);
    }, 0, 0, a);
    b.use(tr('couro', 'volante'), W).lathe([[0, 0.014], [0.05, 0.012], [0.057, 0.004], [0.057, -0.02]].reverse() as [number, number][], 'z', 0, 0, zh, 44);
    b.at(0, 0, zh + 0.0135, () => badge(b, 0, 0.043));
  },
};
/** volante no lugar: userData.spin gira em z (interface do Cockpit) */
export function steerWheel(m: SteerModel, r = 0.225, rx = 0.62, mat?: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.rotation.set(rx, 0, 0);
  const spin = part((b) => {
    if (b.far) return;
    b.edge = 0;
    soft.lo = 0.66;
    soft.sew = true;
    try {
      const make = NEW[m];
      if (make) make(b, r);
      else {
        rim(b, r, m);
        hub(b, r, m);
      }
    } finally {
      soft.lo = 0.42;
      soft.sew = false;
    }
  }, 14, 0.02);
  if (mat) spin.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material = mat) : 0));
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI;
  turn.add(spin);
  g.add(turn);
  g.userData.spin = spin;
  g.userData.modelo = m;
  return g;
}
