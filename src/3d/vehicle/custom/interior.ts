/* ============================================================
 *  INTERIOR DE CAMINHÃO — painel em L costurado, console, portas, forro, cama e miudezas. Origem = a do
 *  caminhão (piso em y 1,3; frente em +z; motorista em +x). Cada parte é um nó com nome, trocável.
 * ============================================================ */
import * as THREE from 'three';
import { solidMat } from '../../model/mats';
import { type Mb, part, type P3 } from '../../model/mb';
import { pad, smooth, stitch } from './soft';
import { tr } from './trim';

const cl = (a: number, b: number, x: number) => Math.max(a, Math.min(b, x));
const ss = (a: number, b: number, x: number) => {
  const t = cl(0, 1, (x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const HX = 1.165;
/** centro e inclinação do quadro de instrumentos */
export const CLUSTER = { at: [0.56, 2.298, 5.322] as P3, rx: -0.36 };
/** tela do meio */
export const NAV = { at: [0.14, 2.42, 5.3] as P3, w: 0.27, h: 0.165, rx: -0.2, ry: Math.PI - 0.4 };

/** corcova sobre os instrumentos */
const hood = (x: number) => ss(0.16, 0.3, x) * (1 - ss(0.82, 0.96, x));
/** o meio do painel vira para o motorista */
const wrap = (x: number) => ss(-0.34, 0.12, x) * (1 - ss(0.24, 0.34, x));
/** pontas chegam perto da porta */
const ends = (x: number) => ss(0.75, 1.17, Math.abs(x));
/** perfil do painel em x, do vidro ao joelho: k 0..1 → [y, z] */
function dashP(x: number, k: number): [number, number] {
  const h = hood(x);
  const w = wrap(x);
  const e = ends(x);
  const P: [number, number][] = [
    [2.19, 5.93 - e * 0.18],
    [2.17 + 0.05 * h, 5.68 - e * 0.12],
    [2.19 + 0.19 * h + 0.02 * w, 5.46 - 0.03 * h - 0.03 * w],
    [2.185 + 0.235 * h + 0.02 * w, 5.345 - 0.085 * h - 0.06 * w],
    [2.165 + 0.238 * h + 0.02 * w, 5.302 - 0.082 * h - 0.075 * w],
    [2.142 + 0.232 * h + 0.02 * w, 5.292 + 0.05 * h - 0.07 * w],
    [2.12 + 0.05 * h, 5.297 + 0.09 * h - 0.055 * w],
    [2.02 + 0.13 * h, 5.285 + 0.07 * h - 0.05 * w],
    [1.95 + 0.03 * h, 5.275 - 0.02 * h - 0.045 * w],
    [1.84, 5.27 - 0.04 * w],
    [1.72, 5.33],
    [1.56, 5.43],
    [1.34, 5.47],
  ];
  const q = k * (P.length - 1);
  const i = Math.min(P.length - 2, Math.floor(q));
  const f = q - i;
  const g = (n: number) => P[cl(0, P.length - 1, n)];
  const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  return [cr(g(i - 1)[0], g(i)[0], g(i + 1)[0], g(i + 2)[0]), cr(g(i - 1)[1], g(i)[1], g(i + 1)[1], g(i + 2)[1])];
}
const L = 12;
const onDash = (x: number, k: number, lift = 0): P3 => {
  const [y, z] = dashP(x, k / L);
  const [y1, z1] = dashP(x, (k + 0.05) / L);
  const [y0, z0] = dashP(x, (k - 0.05) / L);
  const l = Math.hypot(y1 - y0, z1 - z0) || 1;
  // para fora = para cima e para trás
  return [x, y + (-(z1 - z0) / l) * lift, z + ((y1 - y0) / l) * lift];
};

/** difusor redondo tipo turbina */
function vent(b: Mb, x: number, k: number, r: number): void {
  const p = onDash(x, k, 0.002);
  b.at(p[0], p[1], p[2], () => {
    b.use(tr('liso', 'direto', 0.9), 0x050506).lathe([[r * 0.96, 0.004], [r * 0.9, -0.03], [0, -0.03]], 'z', 0, 0, 0, 40);
    b.use(tr('liso', 'direto', 0.13, 1), 0xdadfe3).lathe([[r, -0.002], [r * 1.02, 0.007], [r * 0.95, 0.01], [r * 0.88, 0.003]], 'z', 0, 0, 0, 56);
    b.use(tr('liso', 'led'), 0xffffff, 1).lathe([[r * 0.895, 0.0015], [r * 0.875, 0.0035], [r * 0.855, 0.0015]], 'z', 0, 0, 0, 48);
    b.fine(() => {
      for (let i = 0; i < 9; i++)
        b.at(0, 0, -0.008, () => b.use(tr('plastico'), 0x202327).box(r * 0.66, 0.0016, 0.022, r * 0.5, 0, 0, 0.0006, 0.6), 0, 0, (i / 9) * Math.PI * 2);
    });
    b.use(tr('escovado'), 0x9aa1a8).lathe([[r * 0.24, -0.01], [r * 0.24, 0.004], [r * 0.18, 0.008], [0, 0.009]], 'z', 0, 0, 0, 28);
  }, 0.02, Math.PI);
}
/** botão giratório com marca e anel de luz */
function knob(b: Mb, x: number, k: number, r: number, turn: number): void {
  const p = onDash(x, k, 0.001);
  b.at(p[0], p[1], p[2], () => {
    b.use(tr('liso', 'led'), 0xffffff, 1).lathe([[r * 1.3, 0], [r * 1.26, 0.0018], [r * 1.18, 0]], 'z', 0, 0, 0, 40);
    b.use(tr('plastico'), 0x17191c).lathe([[r * 1.1, 0], [r * 1.05, 0.016], [r * 0.95, 0.02]], 'z', 0, 0, 0, 40);
    b.use(tr('escovado'), 0xb6bcc2).lathe([[r * 0.97, 0.0195], [r * 0.9, 0.0215], [0, 0.0205]], 'z', 0, 0, 0, 40);
    b.fine(() => {
      b.use(tr('plastico'), 0x202327);
      for (let i = 0; i < 28; i++) b.at(0, 0, 0.009, () => b.box(0.0016, 0.0022, 0.013, r * 1.08, 0, 0, 0), 0, 0, (i / 28) * 6.2832);
      b.at(0, 0, 0, () => b.use(tr('liso', 'direto', 0.5), 0xffffff, 0.6).box(0.0022, r * 0.42, 0.001, 0, r * 0.66, 0.0215, 0), 0, 0, turn);
    });
  }, 0.12, Math.PI);
}
/** teclas com símbolo aceso; g = desenho */
type Glyph = 'risco' | 'cruz' | 'onda' | 'tri' | 'sol' | 'quad' | 'pisca' | 'diag';
function glyph(b: Mb, g: Glyph, s: number, z: number): void {
  const t = s * 0.13;
  const li = (x: number, y: number, w: number, a = 0) => b.box(w, t, 0.0006, x, y, z, 0, 0, 0, a);
  if (g === 'risco') for (const y of [-0.5, 0, 0.5]) li(0, y * s, s * 1.3);
  else if (g === 'cruz') {
    li(0, 0, s * 1.3);
    li(0, 0, s * 1.3, Math.PI / 2);
  } else if (g === 'onda') for (const x of [-0.5, 0, 0.5]) b.tube([[x * s, -s * 0.7, z], [x * s + s * 0.18, -s * 0.25, z], [x * s - s * 0.18, s * 0.25, z], [x * s, s * 0.7, z]], t * 0.45, 5, 3);
  else if (g === 'tri') for (let i = 0; i < 3; i++) b.at(0, -s * 0.1, 0, () => li(0, -s * 0.38, s * 1.4), 0, 0, (i / 3) * 6.2832);
  else if (g === 'sol') {
    b.lathe([[s * 0.34, z], [s * 0.3, z + 0.0004], [0, z + 0.0004]], 'z', 0, 0, 0, 16);
    for (let i = 0; i < 8; i++) b.at(0, 0, 0, () => li(s * 0.66, 0, s * 0.28), 0, 0, (i / 8) * 6.2832);
  } else if (g === 'quad') for (let i = 0; i < 4; i++) b.at(0, 0, 0, () => li(0, s * 0.55, s * 1.2), 0, 0, (i / 4) * 6.2832);
  else if (g === 'pisca') for (const d of [1, -1]) for (const e of [1, -1]) li(d * s * 0.62, e * s * 0.24, s * 0.72, -d * e * 0.72);
  else for (const x of [-0.4, 0.4]) li(x * s, 0, s * 1.2, 0.9);
}
function keys(b: Mb, x0: number, k: number, list: Glyph[], w = 0.034, h = 0.026): void {
  list.forEach((g, i) => {
    const p = onDash(x0 - i * (w + 0.003), k, 0.002);
    b.at(p[0], p[1], p[2], () => {
      b.use(tr('plastico'), 0x1a1c1f).box(w, h, 0.012, 0, 0, 0, 0.003);
      b.use(tr('liso', 'direto', 0.5), g === 'tri' ? 0xff3420 : 0xe9eef2, 0.55);
      glyph(b, g, h * 0.28, 0.0064);
      b.use(tr('liso', 'led'), 0xffffff, 1).box(w * 0.34, 0.0012, 0.0006, 0, -h * 0.38, 0.0063, 0);
    }, 0.06, Math.PI);
  });
}

export function dashboard(b: Mb): void {
  if (b.far) return;
  b.edge = 0;
  const X = (u: number) => HX - u * HX * 2;
  // capa de cima em couro/borracha macia, com costura na beirada
  const band = (k0: number, k1: number, nu: number) => smooth(b, (u, v) => onDash(X(v), k0 + (k1 - k0) * u), nu, 150);
  b.use(tr('couro', 'painel'), 0xffffff);
  band(0, 5, 44);
  // canto de baixo da capa volta para dentro: faz sombra na emenda
  b.use(tr('plastico', 'painel2'), 0xffffff);
  smooth(b, (u, v) => onDash(X(v), 5 + u * 0.12, -0.006 * Math.sin(u * Math.PI)), 3, 150);
  band(5.12, 12, 46);
  for (const [k, q] of [[3.28, 0.0004], [3.72, 0.0004]] as [number, number][]) {
    const l = Array.from({ length: 260 }, (_, i) => onDash(X(i / 259), k, q));
    stitch(b, l, () => [0, 0.55, -0.83]);
  }
  // friso (madeira, fibra, metal) entre dois filetes claros
  const fr = (x0: number, x1: number) => {
    b.use(tr('madeira', 'friso', 0.22), 0xffffff);
    smooth(b, (u, v) => onDash(x0 + (x1 - x0) * v, 6.05 + 0.95 * u, 0.0045 * Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) ** 0.4), 9, 60);
    for (const k of [6.02, 7.03]) b.use(tr('liso', 'direto', 0.14, 1), 0xd5dade).tube(Array.from({ length: 30 }, (_, i) => onDash(x0 + (x1 - x0) * (i / 29), k, 0.002)), 0.0021, 7, 2);
    b.use(tr('liso', 'led'), 0xffffff, 1).tube(Array.from({ length: 30 }, (_, i) => onDash(x0 + (x1 - x0) * (i / 29), 7.16, 0.0012)), 0.0013, 6, 2);
  };
  fr(-0.12, -1.13);
  fr(1.13, 0.92);
  // moldura dos instrumentos
  b.at(CLUSTER.at[0], CLUSTER.at[1], CLUSTER.at[2], () => {
    b.use(tr('plastico', 'direto', 0.7), 0x0d0e10);
    b.box(0.56, 0.022, 0.07, 0, 0.104, 0.012, 0.006).box(0.56, 0.03, 0.05, 0, -0.11, 0.008, 0.008);
    b.box(0.03, 0.22, 0.06, 0.265, 0, 0.012, 0.008).box(0.03, 0.22, 0.06, -0.265, 0, 0.012, 0.008);
    b.box(0.56, 0.24, 0.02, 0, 0, -0.014, 0.004);
  }, -CLUSTER.rx, Math.PI, 0);
  // tela do meio: moldura fina e botões de atalho
  b.at(NAV.at[0], NAV.at[1], NAV.at[2], () => {
    b.use(tr('liso', 'direto', 0.16), 0x08090b).box(NAV.w + 0.028, NAV.h + 0.024, 0.02, 0, 0, -0.0115, 0.007);
    b.use(tr('liso', 'direto', 0.14, 1), 0xc3c9ce);
    for (const s of [1, -1]) b.box(NAV.w + 0.03, 0.0022, 0.012, 0, s * (NAV.h / 2 + 0.0125), -0.006, 0.0008);
    b.use(tr('plastico', 'painel2'), 0xffffff).box(0.1, 0.09, 0.05, 0, -0.02, -0.036, 0.02).box(0.045, 0.24, 0.035, 0, -0.15, -0.045, 0.012);
  }, 0, NAV.ry, 0);
  // difusores
  vent(b, 1.03, 6.55, 0.05);
  vent(b, -1.03, 5.7, 0.05);
  vent(b, -0.3, 5.7, 0.046);
  // clima e teclas no meio
  knob(b, 0.145, 7.55, 0.021, 0.9);
  knob(b, -0.045, 7.55, 0.021, -0.7);
  keys(b, 0.088, 7.55, ['onda', 'risco'], 0.036, 0.024);
  keys(b, 0.155, 8.45, ['tri', 'sol', 'diag', 'pisca', 'quad', 'onda'], 0.036, 0.026);
  keys(b, 0.155, 9.05, ['risco', 'cruz', 'quad', 'sol', 'risco', 'diag'], 0.036, 0.026);
  keys(b, 0.93, 8.3, ['sol', 'pisca', 'risco'], 0.034, 0.026);
  // porta-luvas: rasgo e puxador
  b.fine(() => {
    const q: P3[] = [[-0.3, 7.6], [-0.3, 9.8], [-0.34, 10], [-1.0, 10], [-1.04, 9.8], [-1.04, 7.6], [-1.0, 7.45], [-0.34, 7.45], [-0.3, 7.6]].map(([x, k]) => onDash(x, k, 0.0004));
    b.use(tr('liso', 'direto', 1), 0x040404).tube(q, 0.0018, 5, 6);
    const p = onDash(-0.67, 7.8, 0.006);
    b.use(tr('escovado'), 0xb9bfc5).box(0.13, 0.014, 0.014, p[0], p[1], p[2], 0.004);
    // alça do carona
    b.use(tr('couro', 'painel'), 0xffffff).tube([onDash(-0.44, 4.6, 0.004), onDash(-0.47, 4.6, 0.04), onDash(-0.67, 4.6, 0.052), onDash(-0.87, 4.6, 0.04), onDash(-0.9, 4.6, 0.004)], 0.0125, 14, 8);
    for (const x of [-0.44, -0.9]) {
      const c = onDash(x, 4.6, 0.004);
      b.use(tr('liso', 'direto', 0.13, 1), 0xd5dade).ball(0.018, c[0], c[1], c[2], 18);
    }
  });
  // saída de ar do vidro
  b.use(tr('liso', 'direto', 1), 0x060607);
  for (const s of [0.5, -0.5]) smooth(b, (u, v) => onDash(s + (0.5 - v) * 0.86, 0.35 + u * 0.32, 0.0012), 1, 24);
  b.fine(() => {
    for (let i = 0; i < 34; i++) for (const s of [0.5, -0.5]) {
      const p = onDash(s - 0.42 + i * 0.0255, 0.51, 0.002);
      b.use(tr('plastico', 'painel2'), 0xffffff).box(0.004, 0.006, 0.07, p[0], p[1], p[2], 0);
    }
    // coluna do volante com capa, alavancas de seta e limpador
    b.use(tr('plastico', 'painel2'), 0xffffff);
    b.loft([[0, 0.062, 0.05], [0.1, 0.07, 0.056], [0.2, 0.074, 0.062]].map(([t, w, h]) => Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * 6.2832;
      const c = Math.cos(a);
      const s = Math.sin(a);
      return [0.56 + Math.sign(c) * Math.abs(c) ** 0.7 * w, 2.232 - t * 0.55 + Math.sign(s) * Math.abs(s) ** 0.7 * h, 5.122 + t + Math.sign(s) * Math.abs(s) ** 0.7 * h * 0.62] as P3;
    })), 40);
    for (const s of [1, -1]) {
      b.use(tr('plastico'), 0x17191c).tube([[0.56 + s * 0.05, 2.225, 5.14], [0.56 + s * 0.12, 2.24, 5.13], [0.56 + s * 0.185, 2.262, 5.115]], 0.0075, 12, 5);
      b.use(tr('plastico'), 0x101113).tube([[0.56 + s * 0.15, 2.25, 5.123], [0.56 + s * 0.2, 2.267, 5.111]], 0.0098, 14, 1);
      b.use(tr('liso', 'direto', 0.5), 0xe9eef2, 0.35).box(0.02, 0.0016, 0.001, 0.56 + s * 0.175, 2.2595, 5.1065, 0);
    }
    // pedais
    for (const [x, w, h] of [[0.4, 0.06, 0.09], [0.55, 0.075, 0.075], [0.7, 0.055, 0.2]] as P3[]) {
      b.use(tr('escovado'), 0xb9bfc5).box(w, h, 0.008, x, 1.46 + h * 0.2, 5.33, 0.003, -0.7);
      b.use(tr('liso', 'direto', 0.95), 0x0d0e0f);
      for (let i = 0; i < Math.round(h / 0.018); i++) b.at(x, 1.46 + h * 0.2, 5.33, () => b.box(w * 0.8, 0.007, 0.006, 0, -h * 0.42 + i * 0.018, -0.006, 0.002), -0.7);
      b.use(tr('liso', 'direto', 0.6, 0.6), 0x303338).bar([x, 1.47 + h * 0.2, 5.335], [x, 1.68, 5.5], 0.009, 10);
    }
  });
}

/** console entre os bancos: porta-copos, câmbio com coifa costurada, freio de mão */
export function console_(b: Mb): void {
  if (b.far) return;
  b.edge = 0;
  const cs: [number, number, number][] = [[5.42, 1.6, 0.2], [5.2, 1.66, 0.205], [4.95, 1.7, 0.205], [4.6, 1.715, 0.2], [4.3, 1.715, 0.195], [4.24, 1.7, 0.19]];
  b.use(tr('plastico', 'painel2'), 0xffffff);
  const body = (u: number, v: number): P3 => {
    const q = u * (cs.length - 1);
    const i = Math.min(cs.length - 2, Math.floor(q));
    const f = ss(0, 1, q - i);
    const z = cs[i][0] + (cs[i + 1][0] - cs[i][0]) * (q - i);
    const y = cs[i][1] + (cs[i + 1][1] - cs[i][1]) * f;
    const w = cs[i][2] + (cs[i + 1][2] - cs[i][2]) * f;
    const a = Math.PI * v;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [Math.sign(c) * Math.abs(c) ** 0.3 * w, 1.3 + (y - 1.3) * Math.abs(s) ** 0.3, z];
  };
  smooth(b, body, 40, 60);
  smooth(b, (u, v) => { const p = body(1, v); return [p[0] * (1 - u), 1.3 + (p[1] - 1.3) * (1 - u * 0.5), p[2] - 0.012 * Math.sin(u * 1.57)]; }, 6, 60);
  // tampo com friso, bandeja de borracha e dois porta-copos
  b.use(tr('madeira', 'friso', 0.22), 0xffffff).box(0.27, 0.006, 0.62, 0, 1.7195, 4.62, 0.003);
  b.use(tr('liso', 'direto', 0.14, 1), 0xd5dade);
  for (const s of [1, -1]) b.box(0.003, 0.008, 0.62, s * 0.1365, 1.7195, 4.62, 0.001);
  for (const z of [4.42, 4.53]) {
    b.use(tr('liso', 'direto', 0.95), 0x08090a).lathe([[0.0395, 0.004], [0.036, -0.0002], [0, -0.0002]], 'y', -0.05, 1.723, z, 40);
    b.use(tr('liso', 'direto', 0.13, 1), 0xd5dade).lathe([[0.0465, 0], [0.0455, 0.004], [0.0405, 0.0045], [0.039, 0]], 'y', -0.05, 1.7225, z, 44);
  }
  // coifa de couro com costura
  b.use(tr('couro', 'painel'), 0xffffff);
  const g = (u: number, v: number): P3 => {
    const a = v * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const e = 0.45 + 0.55 * u;
    const w = (0.068 * (1 - u) ** 0.8 + 0.013) * (1 + 0.05 * Math.sin(u * 22) * (1 - u) + 0.06 * Math.cos(a * 4) * u * (1 - u) * 2);
    return [0.03 + Math.sign(c) * Math.abs(c) ** e * w, 1.722 + u * 0.12, 4.78 - Math.sign(s) * Math.abs(s) ** e * w * 1.1];
  };
  smooth(b, g, 34, 48, false, true);
  for (const v of [0.125, 0.375, 0.625, 0.875]) for (const d of [-0.012, 0.012]) stitch(b, Array.from({ length: 40 }, (_, i) => g(0.04 + 0.9 * (i / 39), v + d)), () => [Math.cos(v * 6.2832), 0.35, -Math.sin(v * 6.2832)]);
  b.use(tr('liso', 'direto', 0.13, 1), 0xd5dade).lathe([[0.088, 0], [0.087, 0.006], [0.08, 0.007], [0.078, 0]], 'y', 0.03, 1.722, 4.78, 44);
  // freio de estacionamento amarelo e botão do ar da carreta vermelho
  for (const [x, c] of [[0.105, 0xe8b21a], [0.105, 0xc62418]] as [number, number][]) {
    const z = c === 0xe8b21a ? 4.98 : 5.06;
    b.use(tr('liso', 'direto', 0.13, 1), 0xb9bfc5).cyl(0.007, 0.03, 'y', x, 1.71, z, 14, 0);
    b.use(tr('liso', 'direto', 0.32), c).box(0.034, 0.014, 0.034, x, 1.728, z, 0.005, 0, 0.78);
  }
}

/** porta, colunas, forro, piso e cama */
/** nada de dentro passa da lataria: frente inclinada e teto que afunila (semi.ts) */
const tuck = (v: { x: number; y: number; z: number }): void => {
  if (v.y < 2.3) return;
  const k = Math.min(1, Math.abs(v.x) / 1.215);
  v.z = Math.min(v.z, (v.y < 3.28 ? 5.93 - (v.y - 2.2) * 0.213 : 5.7 - (v.y - 3.28) * 0.76) - 0.2 * k ** 3 - 0.1);
  const hx = 1.215 * (1 - 0.028 * (v.y - 2.3) ** 1.3) - 0.07;
  v.x = Math.max(-hx, Math.min(hx, v.x));
};
export function shell(b: Mb): void {
  if (b.far) return;
  b.edge = 0;
  b.warp = tuck;
  // piso de borracha com bordo
  b.use(tr('tapete', 'piso'), 0xffffff).box(2.34, 0.03, 1.5, 0, 1.3, 4.9, 0.006);
  b.use(tr('liso', 'direto', 0.13, 1), 0xb9bfc5);
  for (const s of [1, -1]) b.box(0.05, 0.004, 0.9, s * 1.135, 1.318, 4.86, 0.001);
  b.both(() => {
    // porta: miolo costurado, apoio de braço, maçaneta, alto-falante, bolso
    const D = (u: number, v: number): P3 => {
      const y = 1.36 + u * 0.87;
      const z = 4.32 + v * (1.32 - 0.02 * u);
      const arm = Math.exp(-(((y - 1.86) / 0.07) ** 2)) * ss(4.42, 4.6, z) * (1 - ss(5.3, 5.5, z));
      const low = ss(1.62, 1.5, y) * 0.035;
      return [HX + 0.02 - 0.012 - 0.075 * arm - low - 0.02 * ss(2.12, 2.22, y), y, z];
    };
    b.use(tr('plastico', 'painel2'), 0xffffff);
    smooth(b, D, 60, 64, true);
    b.use(tr('couro', 'miolo'), 0xffffff);
    const I = (u: number, v: number): P3 => {
      const p = D(0.655 + u * 0.27, 0.12 + v * 0.62);
      const e = Math.min(1, 8 * Math.min(u, 1 - u, v * 1.8, (1 - v) * 1.8));
      return [p[0] - 0.009 * Math.sqrt(Math.max(0, e)), p[1], p[2]];
    };
    smooth(b, I, 22, 40, true);
    const rg: P3[] = [];
    for (let i = 0; i <= 200; i++) {
      const t = (i / 200) * 4;
      const s = Math.floor(t) % 4;
      const f = t - Math.floor(t);
      const m = 0.08;
      const n = 0.045;
      const uv = s === 0 ? [m, n + f * (1 - 2 * n)] : s === 1 ? [m + f * (1 - 2 * m), 1 - n] : s === 2 ? [1 - m, 1 - n - f * (1 - 2 * n)] : [1 - m - f * (1 - 2 * m), n];
      const p = I(uv[0], uv[1]);
      rg.push([p[0] - 0.0004, p[1], p[2]]);
    }
    stitch(b, rg, () => [-1, 0, 0]);
    b.use(tr('couro', 'painel'), 0xffffff);
    pad(b, { line: [[4.6, 1.905], [4.85, 1.912], [5.12, 1.912], [5.3, 1.895]], w: () => 0.034, t: 0.018, back: 0.02, split: 0.7, quilt: 'liso', core: 'couro', coreSlot: 'banco', mat: 'couro', end: 8 });
    b.fine(() => {
      b.use(tr('liso', 'direto', 0.13, 1), 0xd5dade).tube([[1.13, 2.03, 5.42], [1.108, 2.035, 5.4], [1.104, 2.035, 5.32], [1.118, 2.03, 5.28]], 0.0065, 12, 6);
      b.use(tr('liso', 'direto', 0.4), 0x0b0c0e).box(0.01, 0.045, 0.17, 1.147, 2.03, 5.35, 0.004);
      const p = D(0.2, 0.78);
      b.at(p[0] - 0.003, p[1], p[2], () => {
        b.use(tr('grade', 'direto', 0.6, 0.4), 0x5a6067).lathe([[0.085, 0], [0.08, 0.006], [0, 0.012]], 'z', 0, 0, 0, 40);
        b.use(tr('liso', 'direto', 0.13, 1), 0xc3c9ce).lathe([[0.094, -0.002], [0.092, 0.006], [0.085, 0.007], [0.083, 0.001]], 'z', 0, 0, 0, 48);
      }, 0, -Math.PI / 2);
      for (let i = 0; i < 4; i++) b.use(tr('plastico'), 0x1c1f22).box(0.03, 0.01, 0.034, 1.098, 1.935, 5.2 - i * 0.04, 0.003);
      b.use(tr('liso', 'led'), 0xffffff, 1).tube([[1.146, 1.79, 4.55], [1.146, 1.79, 5.0], [1.146, 1.79, 5.5]], 0.0016, 6, 1);
    });
    // lateral atrás da porta, com emenda costurada
    b.use(tr('couro', 'painel2'), 0xffffff).box(0.03, 0.98, 0.86, HX - 0.004, 1.8, 3.9, 0.012);
    stitch(b, Array.from({ length: 60 }, (_, i): P3 => [HX - 0.0195, 1.36 + (i / 59) * 0.9, 4.29]), () => [-1, 0, 0]);
    // coluna da frente: capa e alça de subir
    b.use(tr('feltro', 'forro'), 0xffffff);
    b.loft([[2.2, 5.62], [2.7, 5.5], [3.2, 5.42]].map(([y, z], i) => [[1.2 - i * 0.012, y, z + 0.08], [1.1 - i * 0.012, y, z + 0.13], [1.085 - i * 0.012, y, z + 0.06], [1.11 - i * 0.012, y, z - 0.02], [1.2 - i * 0.012, y, z - 0.05]] as P3[]), 50);
    b.use(tr('couro', 'painel'), 0xffffff).tube([[1.09, 2.48, 5.58], [1.05, 2.5, 5.54], [1.035, 2.7, 5.49], [1.05, 2.9, 5.45], [1.085, 2.92, 5.46]], 0.0135, 14, 6);
    // parede do leito em couro matelassê e janela lateral escura de cortina
    b.use(tr('feltro', 'forro'), 0xffffff).box(0.02, 1.5, 0.86, HX - 0.002, 3.0, 3.88, 0.006);
    b.box(0.02, 0.5, 1.34, HX - 0.03, 3.5, 4.98, 0.02);
    b.use(tr('tecido', 'cortina'), 0xffffff);
    smooth(b, (u, v) => [1.12 + 0.022 * Math.sin(v * 44) * (0.6 + 0.4 * u), 2.14 + u * 1.2, 4.2 + v * 0.17], 10, 60, true);
    // luz de leitura do leito
    b.use(tr('liso', 'direto', 0.13, 1), 0xd5dade).tube([[1.15, 2.72, 3.7], [1.1, 2.76, 3.74], [1.04, 2.74, 3.82]], 0.006, 10, 5);
    b.use(tr('liso', 'direto', 0.4), 0xffd9a0, 0.6).ball(0.018, 1.03, 2.73, 3.835, 14);
  });
  // fundo e teto
  b.use(tr('feltro', 'forro'), 0xffffff).box(2.32, 2.2, 0.02, 0, 3.0, 3.49, 0.006);
  smooth(b, (u, v) => {
    const s = v * 2 - 1;
    return [-s * 1.17, 3.93 - 0.2 * Math.abs(s) ** 4 - 0.25 * ss(0.62, 1, u) - 0.05 * ss(0.3, 0, u), 3.5 + u * 1.9];
  }, 26, 40, false);
  b.fine(() => {
    // gomos do forro
    for (const z of [3.95, 4.4, 4.85]) stitch(b, Array.from({ length: 140 }, (_, i) => { const s = (i / 139) * 2 - 1; const u = (z - 3.5) / 1.9; return [s * 1.15, 3.929 - 0.2 * Math.abs(s) ** 4 - 0.25 * ss(0.62, 1, u) - 0.05 * ss(0.3, 0, u), z] as P3; }), () => [0, -1, 0], 0.012, 0.006, 0.002);
  });
  // prateleira de cima: gavetas, rádio e luzes de teto
  b.use(tr('plastico', 'painel2'), 0xffffff);
  b.loft([[1.12, 0], [0, 0.015], [-1.12, 0]].map(([x, d]) => [[x, 3.72, 5.42], [x, 3.72, 5.02 - d], [x, 3.47, 4.99 - d], [x, 3.37, 5.03 - d], [x, 3.34, 5.2], [x, 3.33, 5.58]] as P3[]), 28);
  b.fine(() => {
    for (const x of [0.78, 0.26, -0.26, -0.78]) {
      b.use(tr('liso', 'direto', 1), 0x050505).tube([[x - 0.22, 3.49, 4.976], [x + 0.22, 3.49, 4.976], [x + 0.225, 3.68, 4.998], [x - 0.225, 3.68, 4.998], [x - 0.22, 3.49, 4.976]], 0.0016, 5, 1);
      b.use(tr('escovado'), 0xb9bfc5).box(0.08, 0.01, 0.012, x, 3.515, 4.974, 0.003);
    }
    for (const x of [0.56, -0.56]) {
      b.use(tr('liso', 'direto', 0.3), 0xfff0d0, 0.75).box(0.12, 0.008, 0.05, x, 3.352, 5.12, 0.003);
      // para-sol em couro com costura
      b.at(x, 3.33, 5.52, () => {
        b.use(tr('couro', 'painel'), 0xffffff).box(0.62, 0.016, 0.2, 0, 0, -0.1, 0.007);
        stitch(b, [[-0.295, -0.0084, -0.185], [0.295, -0.0084, -0.185], [0.295, -0.0084, -0.015], [-0.295, -0.0084, -0.015], [-0.295, -0.0084, -0.185]], () => [0, -1, 0]);
      }, 0.32);
    }
  });
  // leito: base com gavetas, colchão matelassê, travesseiro e manta
  b.use(tr('plastico', 'painel2'), 0xffffff).box(2.3, 0.56, 0.7, 0, 1.58, 3.86, 0.02);
  b.at(0, 0, 0, () => {
    b.at(0, 1.93, 3.86, () => pad(b, { line: [[-1.12, 0], [-0.5, 0.004], [0.5, 0.004], [1.12, 0]], w: () => 0.34, t: 0.07, back: 0.06, split: 0.82, side: 0.004, quilt: 'losango', n: 14, mat: 'tecido', core: 'tecido', coreSlot: 'miolo', slot: 'banco', end: 26 }), 0, Math.PI / 2);
    b.at(-0.86, 2.045, 3.86, () => pad(b, { line: [[-0.17, 0], [0, 0.02], [0.17, 0]], w: () => 0.25, t: 0.055, back: 0.045, split: 0.86, quilt: 'liso', mat: 'tecido', core: 'tecido', coreSlot: 'cortina', slot: 'cortina', end: 3.2 }), 0, 0.12);
  });
  b.warp = null;
}
/** ENFEITES do painel, um nó por peça */
export type Trinket = 'nenhum' | 'pepita' | 'pinheiro' | 'boneco' | 'bandeirolas';
export function trinket(b: Mb, k: Trinket): void {
  if (b.far || k === 'nenhum') return;
  b.edge = 0;
  if (k === 'pepita') {
    const p = onDash(-0.28, 2.3, 0);
    b.at(p[0], p[1], p[2], () => {
      b.use(tr('madeira', 'direto', 0.3), 0x4a2a16).lathe([[0.045, 0], [0.045, 0.012], [0.038, 0.018], [0, 0.018]], 'y', 0, 0, 0, 36);
      b.use(tr('liso', 'direto', 0.2, 1), 0xf0b63a);
      smooth(b, (u, v) => {
        const t = u * Math.PI;
        const a = v * Math.PI * 2;
        const n = 1 + 0.16 * Math.sin(a * 3 + t * 4) * Math.sin(t * 2.6) + 0.1 * Math.sin(a * 5 - t * 7) + 0.06 * Math.sin(a * 11 + t * 9);
        const r = 0.034 * n * Math.sin(t);
        return [Math.cos(a) * r * 1.2, 0.047 + -Math.cos(t) * 0.028 * n, -Math.sin(a) * r];
      }, 34, 44, false, true);
    });
  } else if (k === 'boneco') {
    const p = onDash(-0.28, 2.3, 0);
    b.at(p[0], p[1], p[2], () => {
      b.use(tr('plastico'), 0x1a1c1f).lathe([[0.038, 0], [0.036, 0.01], [0, 0.012]], 'y', 0, 0, 0, 30);
      b.use(tr('liso', 'direto', 0.25), 0xff9a2a).ball(0.034, 0, 0.045, 0, 26, 1.05, 0.95, 1.0).ball(0.028, 0, 0.092, 0, 26);
      b.use(tr('liso', 'direto', 0.2), 0x101113).ball(0.0055, 0.011, 0.097, -0.0245, 12).ball(0.0055, -0.011, 0.097, -0.0245, 12);
      b.use(tr('liso', 'direto', 0.2), 0xf5c23a).lathe([[0.03, 0], [0.031, 0.003], [0.024, 0.006], [0.021, 0.018], [0.012, 0.026], [0, 0.028]], 'y', 0, 0.106, 0, 28);
    }, 0, Math.PI - 0.6 - Math.PI);
  } else if (k === 'pinheiro') {
    b.at(0.0, 3.17, 5.52, () => {
      b.use(tr('tecido'), 0xd8d2c2).bar([0, 0.16, 0.04], [0, 0, 0], 0.0011, 5);
      b.use(tr('feltro'), 0x2f9a4a).face([[0, 0], [0.028, -0.034], [0.016, -0.034], [0.038, -0.066], [0.02, -0.066], [0.046, -0.1], [0.008, -0.1], [0.008, -0.12], [-0.008, -0.12], [-0.008, -0.1], [-0.046, -0.1], [-0.02, -0.066], [-0.038, -0.066], [-0.016, -0.034], [-0.028, -0.034]], 0.003, 0, 0, 0, 0.0008);
    }, 0, 0.4);
  } else {
    b.use(tr('tecido'), 0xc8b89a);
    const y = (x: number) => 3.27 - 0.05 * (1 - (x / 1.0) ** 2);
    b.tube(Array.from({ length: 13 }, (_, i) => [-1 + i / 6, y(-1 + i / 6), 5.56] as P3), 0.0016, 5, 2);
    for (let i = 0; i < 12; i++) {
      const x = -0.92 + i * 0.167;
      b.use(tr('tecido'), [0xf0b63a, 0xc8281e, 0x2f8ae0, 0x2f9a4a][i % 4]).at(x, y(x), 5.558, () => b.face([[-0.045, 0], [0.045, 0], [0, -0.085]], 0.002, 0, 0, 0, 0));
    }
  }
}
export const interiorPart = (fn: (b: Mb) => void, mat: THREE.Material, far = 28): THREE.Group => {
  const g = part(fn, far, 0.02);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material === solidMat()) m.material = mat;
  });
  return g;
};
