/* MIUDEZAS DA CABINE — caneca, óculos, dados, chaveiro, rádio e fio de luz do painel. Cada uma tem lugar próprio, então
 * todas podem ficar juntas. Medidas em metros, origem = a do caminhão; o chaveiro usa a da chave (switches.ts). */
import type { Mb, P2, P3 } from '../../model/mb';
import { onDash } from './interior';
import { smooth } from './soft';
import { tr } from './trim';

export const MUGS = ['esmalte', 'preta', 'termica', 'copo'] as const;
export const GLASSES = ['aviador', 'quadrado', 'redondo'] as const;
export const DICE = ['vermelho', 'preto', 'branco'] as const;
export const FOBS = ['couro', 'engrenagem', 'dado', 'ferradura'] as const;
export const RADIOS = ['preto', 'cromado'] as const;
export const STRIPS = ['linha', 'dupla'] as const;
const TAU = Math.PI * 2;
const W = 0xffffff;
const steel = (b: Mb, r = 0.2): Mb => b.use(tr('liso', 'direto', r, 1), 0xc9cfd4);
/** apoia a peça no painel, já com a inclinação dele */
const onTop = (b: Mb, x: number, k: number, ry: number, fn: () => void): void => {
  const p = onDash(x, k, 0.0005);
  const q = onDash(x, k - 0.2, 0.0005);
  b.at(p[0], p[1], p[2], fn, Math.atan2(p[1] - q[1], q[2] - p[2]), ry);
};
export function mug(b: Mb, k: string): void {
  if (b.far) return;
  b.edge = 0;
  onTop(b, -0.37, 2.5, 0.7, () => {
    // descanso de borracha: a peça não escorrega
    b.use(tr('plastico', 'direto', 0.9), 0x141517).lathe([[0.05, 0], [0.05, 0.004], [0.046, 0.006], [0, 0.006]], 'y', 0, 0, 0, 32);
    b.at(0, 0.006, 0, () => {
      if (k === 'copo') {
        b.use(tr('tecido', 'direto', 0.85), 0xe9e2d4).lathe([[0, 0.002], [0.027, 0], [0.0365, 0.098], [0.0385, 0.1]], 'y', 0, 0, 0, 34);
        b.use(tr('couro', 'direto', 0.8), 0x7a4a28).lathe([[0.031, 0.036], [0.0322, 0.036], [0.0352, 0.07], [0.034, 0.07]], 'y', 0, 0, 0, 34);
        b.use(tr('plastico', 'direto', 0.5), 0x1a1b1d).lathe([[0.0395, 0.096], [0.0405, 0.099], [0.0395, 0.104], [0.036, 0.106], [0.0345, 0.113], [0.031, 0.114], [0.03, 0.108], [0, 0.108]], 'y', 0, 0, 0, 34);
        b.use(tr('liso', 'direto', 0.9), 0x050506).box(0.012, 0.001, 0.005, 0, 0.1086, -0.022, 0);
        return;
      }
      if (k === 'termica') {
        b.use(tr('escovado', 'direto', 0.35, 1), 0xb9c0c6).lathe([[0, 0], [0.03, 0], [0.033, 0.004], [0.034, 0.03], [0.038, 0.05], [0.038, 0.118], [0.036, 0.122]], 'y', 0, 0, 0, 36);
        b.use(tr('plastico', 'direto', 0.7), 0x17191b).lathe([[0.0352, 0.03], [0.0362, 0.032], [0.0392, 0.052], [0.0392, 0.084], [0.038, 0.086]], 'y', 0, 0, 0, 36);
        b.lathe([[0.038, 0.12], [0.038, 0.13], [0.034, 0.134], [0, 0.135]], 'y', 0, 0, 0, 36).box(0.016, 0.01, 0.03, 0, 0.139, -0.008, 0.004);
        return;
      }
      const e = k === 'esmalte';
      b.use(tr('liso', 'direto', e ? 0.14 : 0.3), e ? 0xeef0ec : 0x191a1c);
      b.lathe([[0, 0.001], [0.036, 0], [0.0395, 0.004], [0.04, 0.084], [0.0415, 0.0855], [0.0398, 0.087], [0.0372, 0.084], [0.0365, 0.008], [0, 0.007]], 'y', 0, 0, 0, 40);
      b.tube([[0.039, 0.07, 0], [0.056, 0.071, 0], [0.066, 0.056, 0], [0.064, 0.034, 0], [0.052, 0.022, 0], [0.039, 0.021, 0]], 0.0046, 10, 5);
      // café
      b.use(tr('liso', 'direto', 0.08), 0x2a1609).lathe([[0.0368, 0.069], [0.034, 0.0705], [0, 0.0705]], 'y', 0, 0, 0, 32);
      if (e) b.use(tr('liso', 'direto', 0.16), 0x1f3f86).lathe([[0.04, 0.083], [0.0422, 0.0855], [0.04, 0.088], [0.0378, 0.0855], [0.04, 0.083]], 'y', 0, 0, 0, 40).lathe([[0.0398, 0.003], [0.0405, 0.005], [0.0402, 0.008]], 'y', 0, 0, 0, 40);
      else {
        // engrenagem em relevo, virada para o motorista
        b.use(tr('liso', 'direto', 0.45), 0xe8a01c);
        b.at(0, 0.045, 0, () => {
          b.lathe([[0.0125, 0], [0.0125, 0.0014], [0.0085, 0.0014], [0.0085, 0]].reverse() as P2[], 'z', 0, 0, 0.0394, 28);
          for (let i = 0; i < 8; i++) b.at(0, 0, 0.0398, () => b.box(0.0042, 0.0052, 0.0016, 0, 0.0142, 0, 0.0004), 0, 0, (i / 8) * TAU);
        }, 0, 2.6);
      }
    });
  });
}
export function glasses(b: Mb, k: string): void {
  if (b.far) return;
  b.edge = 0;
  onTop(b, -0.66, 2.7, 0.5, () => b.at(0, 0.021, 0, () => {
    const metal = k !== 'quadrado';
    const frame = () => (metal ? b.use(tr('liso', 'direto', 0.18, 1), k === 'aviador' ? 0xd8b05a : 0x2a2c2f) : b.use(tr('liso', 'direto', 0.2), 0x121314));
    const R = (a: number): P2 => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      if (k === 'redondo') return [c * 0.0235, s * 0.0235];
      if (k === 'quadrado') return [Math.sign(c) * Math.abs(c) ** 0.5 * 0.0265, Math.sign(s) * Math.abs(s) ** 0.5 * 0.0195];
      // gota: larga em cima, caída para fora
      return [c * 0.0275 + (s < 0 ? s * -0.004 : 0), s > 0 ? s * 0.019 : s * 0.0265];
    };
    b.both(() => {
      const N = 32;
      const ring: P3[] = Array.from({ length: N + 1 }, (_, i) => { const [x, y] = R((i / N) * TAU); return [0.0335 + x, y, 0.0002 - 6 * (0.0335 + x) ** 2 * 0.12] as P3; });
      frame().tube(ring, metal ? 0.0011 : 0.0024, 7, 1);
      // lente escura espelhada
      b.use(tr('liso', 'direto', 0.05, 0.6), k === 'aviador' ? 0x2b2a1c : 0x15181d);
      b.surf((u, v) => { const [x, y] = R(v * TAU); return [0.0335 + x * u, y * u, -6 * (0.0335 + x * u) ** 2 * 0.12]; }, 5, N, { two: 0.0006 });
      // haste dobrada para trás, com ponteira
      frame().tube([[0.061, 0.009, -0.002], [0.0655, 0.009, -0.008], [0.067, 0.008, -0.06], [0.067, 0.006, -0.105]], metal ? 0.001 : 0.0019, 7, 3);
      b.use(tr('plastico', 'direto', 0.6), 0x1a1614).tube([[0.067, 0.0062, -0.098], [0.067, 0.002, -0.12], [0.066, -0.012, -0.132]], 0.0024, 8, 3);
      if (metal) b.use(tr('plastico', 'direto', 0.4), 0xd9cdb8).ball(0.0028, 0.0085, -0.006, -0.004, 8, 0.6, 1.3, 1);
    });
    frame().tube([[-0.009, 0.005, 0], [0, 0.0085, 0.001], [0.009, 0.005, 0]], metal ? 0.0011 : 0.0026, 7, 3);
    if (k === 'aviador') b.tube([[-0.02, 0.0165, 0], [0, 0.0175, 0.001], [0.02, 0.0165, 0]], 0.001, 7, 3);
  }, -0.05));
}
/** dados de pelúcia pendurados no alto do vidro */
export function dice(b: Mb, k: string): void {
  if (b.far) return;
  b.edge = 0;
  const [cor, ponto] = k === 'preto' ? [0x17181a, 0xf0ece0] : k === 'branco' ? [0xe9e6dc, 0x17181a] : [0xb3201a, 0xf4efe2];
  const top: P3 = [-0.5, 3.22, 5.5];
  const one = (x: number, y: number, z: number, ry: number, rz: number) => {
    b.use(tr('tecido', 'direto', 0.9), 0xd8d2c2).tube([top, [(top[0] + x) / 2, (top[1] + y) / 2 + 0.01, (top[2] + z) / 2], [x, y + 0.032, z]], 0.0013, 5, 3);
    b.at(x, y, z, () => {
      const h = 0.033;
      b.use(tr('feltro', 'direto', 0.95), cor);
      // cubo fofo: a face estufa e a quina é macia
      b.lo ? b.box(h * 2, h * 2, h * 2, 0, 0, 0, 0.012) : [0, 1, 2, 3, 4, 5].forEach((f) => smooth(b, (u, v) => {
        const s = u * 2 - 1;
        const t = v * 2 - 1;
        const n = (Math.abs(s) ** 5 + Math.abs(t) ** 5 + 1) ** 0.2;
        const q: P3 = [(s / n) * h, (t / n) * h, (1 / n) * h * (1 + 0.05 * (1 - s * s) * (1 - t * t))];
        return f === 0 ? [q[0], q[1], q[2]] : f === 1 ? [-q[0], q[1], -q[2]] : f === 2 ? [q[2], q[1], -q[0]] : f === 3 ? [-q[2], q[1], q[0]] : f === 4 ? [q[0], q[2], -q[1]] : [q[0], -q[2], q[1]];
      }, 9, 9, true));
      b.use(tr('feltro', 'direto', 0.95), ponto);
      const D: [number, number, number, P2[]][] = [[0, 0, 0, [[0, 0]]], [0, Math.PI, 0, [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1], [0, 0]]], [0, Math.PI / 2, 0, [[-1, -1], [0, 0], [1, 1]]], [0, -Math.PI / 2, 0, [[-1, -1], [1, -1], [-1, 1], [1, 1]]], [Math.PI / 2, 0, 0, [[-1, -1], [1, 1]]], [-Math.PI / 2, 0, 0, [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]]];
      for (const [rx, ry2, rz2, ps] of D) b.at(0, 0, 0, () => { for (const [px, py] of ps) b.lathe([[0, 0.0012], [0.0055, 0.0008], [0.0066, -0.002]].reverse() as P2[], 'z', px * 0.0155, py * 0.0155, h * (ps.length > 1 && (px || py) ? 1.022 : 1.05), 12); }, rx, ry2, rz2);
    }, 0, ry, rz);
  };
  one(-0.525, 3.075, 5.47, 0.6, 0.12);
  one(-0.47, 3.0, 5.46, -0.5, -0.16);
}
/** pingente da chave: argola em y −0,023, peça pendurada embaixo */
export function fob(b: Mb, k: string): void {
  if (b.far) return;
  b.edge = 0;
  const z = 0.036;
  steel(b, 0.16).tube(Array.from({ length: 13 }, (_, i): P3 => [Math.sin((i / 12) * TAU) * 0.007, -0.023 + Math.cos((i / 12) * TAU) * 0.007, z]), 0.0013, 6, 1);
  if (k === 'couro') b.use(tr('couro'), 0xb8622a).box(0.015, 0.028, 0.004, 0, -0.044, z, 0.003);
  else if (k === 'dado') {
    b.use(tr('liso', 'direto', 0.2), 0xe9e6dc).box(0.017, 0.017, 0.017, 0, -0.041, z, 0.004, 0.2, 0.5, 0.2);
    b.use(tr('liso', 'direto', 0.4), 0x17181a);
    b.at(0, -0.041, z, () => { for (const e of [-1, 0, 1]) b.ball(0.0014, e * 0.0045, e * 0.0045, 0.0085, 8); }, 0.2, 0.5, 0.2);
  } else if (k === 'engrenagem') {
    b.use(tr('liso', 'direto', 0.22, 1), 0xe0a838);
    b.lathe([[0.0115, -0.002], [0.0115, 0.002], [0.006, 0.002], [0.006, -0.002], [0.0115, -0.002]], 'z', 0, -0.044, z, 28);
    for (let i = 0; i < 8; i++) b.at(0, -0.044, z, () => b.box(0.0045, 0.004, 0.0038, 0, 0.0126, 0, 0.0006), 0, 0, (i / 8) * TAU);
  } else {
    b.use(tr('escovado', 'direto', 0.35, 1), 0xaeb4ba);
    const U: P3[] = Array.from({ length: 15 }, (_, i) => { const a = -0.75 + (i / 14) * (Math.PI + 1.5); return [Math.cos(a) * 0.0115 * (1 - 0.12 * Math.max(0, -Math.sin(a))), -0.043 + Math.sin(a) * 0.0135, z] as P3; });
    b.tube(U, 0.0026, 8, 1);
  }
}
/** rádio de caminhoneiro sob a prateleira, com microfone no gancho e fio em mola */
export function px(b: Mb, k: string): void {
  if (b.far) return;
  b.edge = 0;
  const c = k === 'cromado';
  b.at(0.03, 3.262, 5.12, () => {
    steel(b, 0.3).box(0.21, 0.004, 0.05, 0, 0.056, 0, 0.001);
    b.both(() => b.box(0.004, 0.05, 0.04, 0.103, 0.034, 0, 0.001).cyl(0.011, 0.012, 'x', 0.11, 0.022, 0, 18, 0.002));
    if (c) steel(b, 0.1);
    else b.use(tr('plastico', 'direto', 0.6), 0x1b1d20);
    b.box(0.19, 0.058, 0.17, 0, 0.018, 0.02, 0.005);
    // frente (para trás, −z): mostrador aceso, botões, alto-falante
    b.at(0, 0.018, -0.066, () => {
      b.use(tr('liso', 'direto', 0.3), 0x0b0c0e).box(0.182, 0.05, 0.004, 0, 0, 0, 0.002);
      b.use(tr('liso', 'direto', 0.4), 0x1d0f04).box(0.05, 0.022, 0.003, 0.0, 0.008, 0.0028, 0.001);
      b.use(tr('liso', 'direto', 0.5), 0xff9a2c, 1);
      // canal 19
      for (const [x, y, w, h] of [[-0.009, 0.0115, 0.0016, 0.006], [-0.009, 0.0045, 0.0016, 0.006], [0.004, 0.0145, 0.007, 0.0016], [0.004, 0.008, 0.007, 0.0016], [0.004, 0.0015, 0.007, 0.0016], [0.0004, 0.0112, 0.0016, 0.006], [0.0076, 0.0112, 0.0016, 0.006], [0.0076, 0.0047, 0.0016, 0.006]] as [number, number, number, number][]) b.box(w, h, 0.0008, x, y, 0.0046, 0);
      for (let i = 0; i < 6; i++) b.use(tr('liso', 'direto', 0.5), i > 4 ? 0xff3a22 : 0x4ee07a, 0.9).box(0.0045, 0.003, 0.0008, -0.0165 + i * 0.0066, -0.0085, 0.0036, 0);
      for (const [x, r] of [[-0.068, 0.0125], [0.068, 0.0125], [0.042, 0.0075], [-0.042, 0.0075]]) {
        b.use(tr('plastico', 'direto', 0.6), 0x26292d).lathe([[r, 0], [r * 0.94, 0.012], [r * 0.85, 0.014], [0, 0.014]].reverse() as P2[], 'z', x, 0.004, 0.002, 26);
        steel(b, 0.2).lathe([[r * 1.12, 0], [r * 1.1, 0.003], [r, 0.003]].reverse() as P2[], 'z', x, 0.004, 0.002, 26);
        b.use(tr('liso', 'direto', 0.5), 0xf2f4f6, 0.4).box(0.0012, r * 0.7, 0.0008, x, 0.004 + r * 0.5, 0.0163, 0);
      }
      for (let i = 0; i < 5; i++) b.use(tr('plastico', 'direto', 0.7), 0x33373c).box(0.01, 0.005, 0.005, -0.028 + i * 0.014, -0.0175, 0.003, 0.0015);
    }, 0, Math.PI);
    // microfone no gancho lateral
    b.at(-0.142, -0.01, -0.03, () => {
      b.use(tr('plastico', 'direto', 0.65), 0x141517);
      b.loft([[-0.038, 0.012, 0.009], [-0.02, 0.018, 0.012], [0.008, 0.027, 0.014], [0.026, 0.027, 0.013], [0.034, 0.018, 0.009]].map(([y, w, d]) => Array.from({ length: 14 }, (_, i): P3 => { const a = (i / 14) * TAU; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * w, y, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6 * d]; })), 50);
      b.use(tr('grade', 'direto', 0.6, 0.5), 0x5a6067).lathe([[0.0165, 0], [0.015, 0.003], [0, 0.004]].reverse() as P2[], 'z', 0, 0.012, -0.0135, 24);
      b.use(tr('plastico', 'direto', 0.6), 0x8e1c16).box(0.008, 0.03, 0.014, -0.026, -0.002, 0, 0.003, 0, 0, 0.25);
      steel(b, 0.25).box(0.034, 0.02, 0.003, 0.03, 0.012, 0.0, 0.001);
    });
    // fio em mola: desce do microfone e volta ao aparelho
    b.use(tr('plastico', 'direto', 0.55), 0x101113);
    const P: P3[] = [];
    const N = b.lo ? 60 : 230;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const a = u * TAU * 19;
      const r = 0.0075 * Math.min(1, 12 * u, 12 * (1 - u));
      const y = -0.05 - 0.17 * Math.sin(u * Math.PI) + 0.035 * u;
      P.push([-0.142 + 0.075 * u + Math.cos(a) * r, y, -0.03 + Math.sin(a) * r]);
    }
    b.tube(P, 0.0017, 5, 1);
  });
}
/** fio de luz na emenda do painel, na cor `led` */
export function strip(b: Mb, k: string): void {
  if (b.far) return;
  b.edge = 0;
  const run = (at: number, x0: number, x1: number, r: number) => {
    const n = b.lo ? 26 : 70;
    b.use(tr('plastico', 'direto', 0.8), 0x0e0f11).tube(Array.from({ length: n + 1 }, (_, i) => onDash(x0 + ((x1 - x0) * i) / n, at, 0.0005)), r * 1.7, 6, 1);
    b.use(tr('liso', 'led'), W, 1).tube(Array.from({ length: n + 1 }, (_, i) => onDash(x0 + ((x1 - x0) * i) / n, at, r * 1.5)), r, 6, 1);
  };
  run(9.35, -1.1, 1.1, 0.0026);
  if (k === 'dupla') run(5.35, -1.1, -0.36, 0.0022);
}
