/* ============================================================
 *  CARROCERIAS do caminhão que não puxa carreta. Origem no topo do assoalho, na frente, meio da largura; vai para −z (len).
 *   madeira / amarrada = tábuas, cabeceira de grade alta; vazia ou com sacaria presa por corda
 *   cacamba / cheia    = aço com costelas, aba na frente, tampa basculante; vazia ou com brita
 *   bau                = alumínio frisado, cantoneiras, porta dupla com varões (adesivo: bauE, bauD, bauT)
 *   graneleiro / lonada = guarda alta, arcos e lona preta ou laranja amarrada
 *   prancha / trator   = assoalho reforçado e rampas em pé; vazia ou com trator de lavoura
 * ============================================================ */
import { type Mb, rpoly, type P2, type P3 } from '../../model/mb';
import { S, type Surf } from '../../model/mats';
import { K } from '../../model/parts';
import type { Ctx, Draw, Socket } from './parts';
import { wrecker, wreckerMoves } from './wrecker';
import type { Finish } from './spec';

const HW = 1.28;
const RAMP = 2.3;
const TAU = Math.PI * 2;
const BOARD = [0x8a5f38, 0x7c5431, 0x946841, 0x84593a];
const ALU: Surf = [0.3, 0.9, 0.04, 0.05];
const ROPE = 0xcdb98c;
const LONA: Surf = [0.82, 0, 0.16, 0.12];
/** cor da peça sem depender de parts.ts (que importa este arquivo) */
function tint(b: Mb, f: Finish, c: Ctx): Mb {
  if (f === 'pintado') return b.use(S.paint, c.body);
  if (f === 'detalhe') return b.use(S.paint, c.trim);
  if (f === 'aco') return b.use(ALU, 0xb9bec3);
  return b.use([0.42, 0, 0.05, 0.05], 0x1c1e21);
}
/** caixa, tampa (ou rampas) e carga saem em malhas separadas no caminhão, para bascular, abrir e esvaziar; soltas, vêm juntas */
const on = (c: Ctx, l: NonNullable<Ctx['layer']>) => !c.layer || c.layer === l;
/** a tampa é desenhada no próprio eixo de giro; sozinha, fica na origem */
const hinge = (b: Mb, c: Ctx, p: P3, fn: () => void) => { if (on(c, 'tampa')) c.layer ? fn() : b.at(...p, fn); };
const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** o que toda carroceria tem embaixo: longarina de apoio, travessas, viga da borda com refletivo, luzes e para-choque de trás */
function base(b: Mb, L: number, f: Finish, c: Ctx, wood = true): void {
  b.mud = { y0: -1.1, y1: 0.1, k: 0.4 };
  b.both(() => {
    b.use(wood ? S.wood : S.paintMatte, wood ? 0x5e4128 : 0x1d1f22).box(0.09, 0.17, L - 0.06, 0.42, -0.235, -L / 2, 0.01);
    tint(b, f, c).box(0.05, 0.13, L, HW - 0.01, -0.075, -L / 2, 0.012);
    const n = Math.floor((L - 0.3) / 1.28);
    for (let i = 0; i < n; i++) {
      const z = -0.62 - i * 1.28;
      if (z > -L + 0.5) b.decal('reflect', 0.62, 0.052, HW + 0.0165, -0.075, z, Math.PI / 2);
      b.use(S.plastic, 0x111214).box(0.03, 0.05, 0.12, HW - 0.02, -0.175, z - 0.62, 0.008);
      b.light(K.amber, 0.5).box(0.014, 0.034, 0.095, HW + 0.002, -0.175, z - 0.62, 0.005);
      c.lamps?.push({ kind: 'marca', p: b.mark(HW + 0.05, -0.175, z - 0.62), d: b.mark(1, 0, 0, 0), r: 0.03, color: K.amber });
    }
    // suporte do para-choque de trás
    b.use(S.paintMatte, 0x1d1f22).box(0.06, 0.62, 0.05, 0.62, -0.5, -L + 0.12, 0.008);
  });
  b.use(S.paintMatte, 0x25272a);
  for (let z = -0.12; z > -L; z -= b.lo ? 1.2 : 0.52) b.box(HW * 2 - 0.06, 0.09, 0.075, 0, -0.085, z, 0.01);
  b.use(S.paintMatte, 0x1d1f22).box(2.36, 0.13, 0.07, 0, -0.84, -L + 0.09, 0.014);
  b.decal('reflect', 1.1, 0.085, 0.58, -0.84, -L + 0.053, Math.PI);
  b.decal('reflect', 1.1, 0.085, -0.58, -0.84, -L + 0.053, Math.PI);
}
function planks(b: Mb, L: number): void {
  if (b.lo) { b.use(S.wood, BOARD[0]).box(HW * 2 - 0.05, 0.036, L, 0, -0.018, -L / 2, 0.004); return; }
  const n = 11;
  const w = (HW * 2 - 0.05) / n;
  for (let i = 0; i < n; i++) b.use(S.wood, BOARD[(i * 7) % 4]).box(w - 0.006, 0.036, L, -HW + 0.025 + w * (i + 0.5), -0.018 - 0.002 * rnd(i), -L / 2, 0.004);
}
/** guarda lateral de tábuas com moldura pintada, dobradiças e trancas, em painéis */
function sides(b: Mb, L: number, h: number, rows: number, f: Finish, c: Ctx, wood = true): void {
  const n = 3;
  const pl = L / n;
  const H = h / rows;
  const board = (i: number) => (wood ? b.use(S.wood, BOARD[i % 4]) : b.use(S.paint, c.body));
  b.both(() => {
    for (let k = 0; k < n; k++) {
      const z = -pl * (k + 0.5);
      for (let i = 0; i < rows; i++) board(k + i * 3).box(0.032, H - 0.028, pl - 0.09, HW - 0.03, H * (i + 0.5) + 0.01, z, 0.006);
      tint(b, f, c).box(0.022, 0.03, pl - 0.08, HW - 0.008, h + 0.006, z, 0.006);
      for (const e of [-0.36, 0, 0.36]) b.box(0.02, h, 0.05, HW - 0.008, h / 2, z + e * pl, 0.005);
      // filete pintado nas tábuas do meio
      b.fine(() => {
        for (const e of [-0.18, 0.18]) for (const [y, t] of [[H * 0.5, H * 0.3]] as P2[]) b.box(0.004, 0.012, pl * 0.26, HW - 0.0125, y + t, z + e * pl, 0.001).box(0.004, 0.012, pl * 0.26, HW - 0.0125, y - t + 0.02, z + e * pl, 0.001);
        b.use(S.steel, 0x8f959a);
        for (const e of [-0.36, 0.36]) b.cyl(0.013, 0.09, 'z', HW + 0.008, 0.005, z + e * pl, 10, 0.003).box(0.012, 0.09, 0.028, HW + 0.006, 0.05, z + e * pl, 0.003);
        for (let q = 0; q < 6; q++) for (const e of [-0.36, 0, 0.36]) b.ball(0.007, HW + 0.003, 0.05 + (q / 5) * (h - 0.09), z + e * pl, 6);
      });
    }
    // fueiros entre os painéis, com tranca
    for (let k = 0; k <= n; k++) {
      const z = Math.max(-L + 0.03, Math.min(-0.03, -pl * k));
      tint(b, f === 'preto' ? 'aco' : 'preto', c).box(0.055, h + 0.12, 0.055, HW - 0.018, (h - 0.04) / 2, z, 0.008);
      b.fine(() => b.use(S.steel, 0xa8adb2).box(0.02, 0.1, 0.03, HW + 0.018, h * 0.7, z, 0.005).cyl(0.008, 0.07, 'x', HW + 0.02, h * 0.7 + 0.05, z, 8, 0.002));
    }
    // ganchos da corda
    b.fine(() => { b.use(S.iron, 0x3a3d41); for (let z = -0.35; z > -L; z -= 0.62) b.tube([[HW - 0.02, -0.15, z], [HW + 0.018, -0.17, z], [HW + 0.03, -0.145, z]], 0.007, 6, 3); });
  });
  // tampa de trás
  for (let i = 0; i < rows; i++) board(i * 5 + 1).box(HW * 2 - 0.1, H - 0.028, 0.032, 0, H * (i + 0.5) + 0.01, -L + 0.03, 0.006);
  tint(b, f, c).box(HW * 2 - 0.08, 0.03, 0.022, 0, h + 0.006, -L + 0.012, 0.006);
  for (const x of [-0.8, 0, 0.8]) b.box(0.05, h, 0.02, x, h / 2, -L + 0.01, 0.005);
}
/** cabeceira: grade alta de ripas atrás da cabine */
function rack(b: Mb, h: number, low: number, f: Finish, c: Ctx): void {
  b.use(S.wood, BOARD[1]).box(HW * 2 - 0.05, low, 0.035, 0, low / 2, -0.03, 0.006);
  tint(b, f, c);
  for (const x of [-1.22, -0.62, 0, 0.62, 1.22]) b.box(0.06, h, 0.045, x, h / 2, 0.012, 0.01);
  const n = Math.round((h - low) / 0.17);
  for (let i = 0; i < n; i++) b.box(HW * 2 - 0.02, 0.075, 0.026, 0, low + 0.1 + (i * (h - low - 0.12)) / (n - 1), -0.022, 0.008);
  b.fine(() => { b.use(S.steel, 0xb4b9be); for (const x of [-1.22, -0.62, 0, 0.62, 1.22]) for (let i = 0; i < n; i++) b.ball(0.011, x, low + 0.1 + (i * (h - low - 0.12)) / (n - 1), -0.036, 6); });
}
/** corda por cima da carga: do gancho, sobe, atravessa e desce; `y(x)` = altura do topo */
function ropes(b: Mb, zs: number[], y: (x: number, z: number) => number, w: number): void {
  if (b.far) return;
  const seg = (a: number, d: number, r = 0.011) => {
    const P: P3[] = [[HW + 0.022, -0.16, a]];
    const n = b.lo ? 6 : 14;
    for (let i = 0; i <= n; i++) { const t = i / n; const x = w * (1 - 2 * t); P.push([x, y(x, a + (d - a) * t) + 0.012, a + (d - a) * t]); }
    P.push([-HW - 0.022, -0.16, d]);
    b.use(S.rubber, ROPE).tube(P, r, b.lo ? 4 : 6, 2);
  };
  zs.forEach((z, i) => { seg(z, z); if (i && !b.lo) seg(zs[i - 1], z, 0.008); });
}
const madeira = (load: boolean): Draw => (b, k, _z, f, c) => {
  const L = k.len ?? 5.2;
  const h = 0.56;
  if (on(c, 'caixa')) {
    base(b, L, f, c);
    planks(b, L);
    sides(b, L, h, 3, f, c);
    rack(b, 1.72, h, f, c);
  }
  if (!load || !on(c, 'carga')) return;
  // sacaria: fiadas cruzadas, cada saco com a sua barriga
  const top = (x: number) => 1.225 - 0.13 * Math.abs(x / 1.1) ** 3;
  if (b.far) { b.use(LONA, 0xb79a68).box(2.4, 1.24, L - 0.5, 0, 0.64, -L / 2 - 0.02, 0.1); return; }
  const sack = (x: number, y: number, z: number, w: number, d: number, i: number) => {
    const H = 0.105;
    b.use(LONA, [0xbfa273, 0xb59765, 0xc7ab7d, 0xad8f60][Math.floor(rnd(i) * 4)]);
    const n = b.lo ? 8 : 16;
    const m = b.lo ? 3 : 6;
    b.at(x, y, z, () => b.surf((u, v) => {
      // almofada: superelipse em planta, bico costurado nas pontas
      const a = v * TAU;
      const e = -Math.PI / 2 + u * Math.PI;
      const ce = Math.max(0, Math.cos(e)) ** 0.55;
      const s = Math.sign(Math.sin(e)) * Math.abs(Math.sin(e)) ** 0.8;
      const q = 1 / Math.pow(Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4, 0.25);
      return [(q * Math.cos(a) * ce * w) / 2, s * H * (1 - 0.12 * Math.cos(a * 2) ** 2), (-q * Math.sin(a) * ce * d) / 2];
    }, m, n, { crease: 80 }), 0.03 * (rnd(i + 9) - 0.5), 0.05 * (rnd(i + 5) - 0.5));
  };
  let id = 0;
  const lay = 6;
  for (let r = 0; r < lay; r++) {
    const y = 0.105 + r * 0.2;
    const cross = r % 2 === 1;
    const nz = Math.floor((L - 0.24) / (cross ? 0.86 : 0.58));
    const nx = cross ? 4 : 3;
    const inner = r < 3;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      // o miolo coberto não aparece
      if (r < lay - 1 && i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
      if (inner && r < 2) continue;
      const W = (2.4 - (r === lay - 1 ? 0.3 : 0)) / nx;
      const D = (L - 0.24) / nz;
      sack((i - (nx - 1) / 2) * W, y, -0.12 - D * (j + 0.5), W * 1.04, D * 1.04, id++);
    }
  }
  b.use(LONA, 0x8d744c).box(1.7, 0.96, L - 0.9, 0, 0.5, -L / 2, 0.03);
  ropes(b, [-0.7, -1.62, -2.6, -3.6, -4.5].filter((z) => z > -L + 0.3), top, 1.2);
};
/** monte de brita ou grão dentro de uma caixa */
function heap(b: Mb, w: number, z0: number, z1: number, y: number, up: number, col: number): void {
  b.use([0.96, 0, 0.35, 0.2], col);
  const nx = b.lo ? 8 : 22;
  const nz = b.lo ? 10 : 40;
  b.surf((u, v) => {
    const s = 1 - v * 2;
    const t = u;
    const n = rnd(Math.round(u * nz) * 57 + Math.round(v * nx)) - 0.5;
    const e = (1 - Math.abs(s) ** 2.4) * (1 - Math.abs(t * 2 - 1) ** 3.2);
    return [s * w, y + up * e * (0.8 + 0.2 * Math.sin(t * 9 + s * 2)) + n * 0.05 * (e > 0.02 ? 1 : 0), z1 + (z0 - z1) * t];
  }, nz, nx, { crease: 20 });
}
/** tampa basculante com nervuras, pendurada pelo pino de cima */
function gate(b: Mb, h: number, f: Finish, c: Ctx): void {
  tint(b, f, c);
  b.both(() => b.box(0.06, 0.22, 0.09, HW - 0.13, -0.06, -0.025, 0.014));
  b.at(0, 0.03 - h, -0.01, () => {
    b.box(HW * 2 - 0.2, h - 0.05, 0.04, 0, h / 2 - 0.01, 0, 0.01);
    for (const x of [-0.72, 0, 0.72]) b.box(0.09, h - 0.12, 0.05, x, h / 2, -0.03, 0.016);
    for (const y of [0.09, h - 0.12]) b.box(HW * 2 - 0.24, 0.1, 0.055, 0, y, -0.034, 0.018);
  });
}
const cacamba = (load: boolean): Draw => (b, k, _z, f, c) => {
  const L = k.len ?? 5.2;
  const h = 1.12;
  const G = -L + 0.05;
  hinge(b, c, [0, h - 0.03, G - 0.02], () => gate(b, h, f, c));
  if (load && on(c, 'carga')) heap(b, HW - 0.08, G + 0.12, -0.08, h - 0.14, 0.5, 0x8d8a84);
  if (!on(c, 'caixa')) return;
  base(b, L, f, c, false);
  b.use(S.steel, 0x5b5f63).box(HW * 2 - 0.1, 0.02, L - 0.06, 0, -0.012, -L / 2, 0.004);
  b.both(() => {
    tint(b, f, c).plate(rpoly([[-0.03, 0], [-0.03, h + 0.06], [G + 0.1, h], [G - 0.05, 0]], 0.02, 2), 0.045, HW - 0.05, 0, 0, 0.006);
    // costelas em V invertido, viga de cima e de baixo
    const n = 8;
    for (let i = 0; i <= n; i++) { const z = -0.1 - (i / n) * (L - 0.32); b.box(0.055, h - 0.06, i % 4 ? 0.075 : 0.12, HW - 0.004, h / 2, z, 0.018); }
    b.box(0.1, 0.1, L - 0.1, HW - 0.022, h + 0.02, -L / 2 + 0.03, 0.022, 0.011).box(0.075, 0.12, L - 0.04, HW - 0.01, 0.05, -L / 2, 0.02);
    b.fine(() => {
      // degraus de subir e olhal de içar
      b.use(S.steel, 0x9da3a8);
      for (const y of [0.3, 0.6, 0.9]) b.tube([[HW + 0.02, y, -0.24], [HW + 0.075, y, -0.24], [HW + 0.075, y, -0.5], [HW + 0.02, y, -0.5]], 0.011, 7, 3);
      for (let i = 0; i < 16; i++) b.ball(0.009, HW + 0.03, 0.05, -0.2 - i * ((L - 0.4) / 15), 6);
    });
    // pino da tampa
    b.use(S.steel, 0x7d8388).cyl(0.036, 0.11, 'x', HW - 0.03, h - 0.03, G - 0.02, 18, 0.006);
  });
  // frente alta com aba que protege a cabine
  tint(b, f, c).box(HW * 2 - 0.06, h + 0.42, 0.05, 0, (h + 0.42) / 2, -0.03, 0.01);
  b.at(0, h + 0.42, -0.02, () => b.box(HW * 2 - 0.02, 0.045, 0.62, 0, 0.055, 0.24, 0.014, -0.2));
  for (const x of [-0.9, -0.3, 0.3, 0.9]) b.box(0.08, h + 0.36, 0.05, x, (h + 0.36) / 2, 0.006, 0.014);
  // fundo sujo e pistão
  b.use([0.9, 0.2, 0.3, 0.4], 0x4b4540).box(HW * 2 - 0.16, 0.02, L - 0.2, 0, 0.01, -L / 2, 0);
  b.use(S.paintMatte, 0x1d1f22).cyl(0.1, 0.5, 'y', 0, -0.3, -0.55, 18, 0.01);
};
const bau: Draw = (b, k, _z, f, c) => {
  const L = k.len ?? 5.2;
  const H = 2.34;
  if (!on(c, 'caixa')) return;
  base(b, L, f === 'aco' ? 'preto' : f, c, false);
  const W = HW - 0.02;
  b.use(ALU, 0xd4d8db).box(W * 2 - 0.02, H - 0.02, L - 0.04, 0, H / 2, -L / 2, 0.01);
  // chapa frisada: o friso corre deitado
  const ribs = b.far ? 0 : b.lo ? 9 : 26;
  if (ribs) {
    b.use([0.34, 0.75, 0.03, 0.05], 0xdfe2e4);
    const wave = (u: number) => { const q = Math.round(u * ribs * 4) % 4; return q === 1 || q === 2 ? 0.014 : 0; };
    b.both(() => b.surf((u, v) => [W + wave(u), 0.09 + (H - 0.18) * (1 - u), -0.06 - v * (L - 0.12)], ribs * 4, 1, { crease: 20 }));
    b.surf((u, v) => [(v * 2 - 1) * (W - 0.07), 0.09 + (H - 0.18) * (1 - u), wave(u) - 0.008], ribs * 4, 1, { crease: 20 });
  }
  // cantoneiras e perfis
  tint(b, f, c);
  b.both(() => { for (const z of [-0.03, -L + 0.03]) b.box(0.085, H, 0.085, W - 0.02, H / 2, z, 0.022); });
  b.use(ALU, 0xb7bdc2);
  b.both(() => b.box(0.06, 0.1, L - 0.1, W, H - 0.04, -L / 2, 0.02).box(0.06, 0.1, L - 0.1, W, 0.045, -L / 2, 0.016));
  b.box(W * 2 - 0.1, 0.1, 0.06, 0, H - 0.04, -0.012, 0.02).box(W * 2 - 0.1, 0.1, 0.06, 0, 0.045, -0.012, 0.016);
  b.fine(() => b.both(() => { b.use(ALU, 0xe6e9eb); for (let i = 0; i < 26; i++) for (const y of [0.05, H - 0.045]) b.ball(0.0085, W + 0.031, y, -0.12 - (i * (L - 0.24)) / 25, 6); }));
  // porta dupla: folhas, borracha, varões com came, puxadores, dobradiças
  const zb = -L - 0.004;
  b.use([0.36, 0.6, 0.03, 0.05], 0xd9dcde);
  b.both(() => b.box(W - 0.075, H - 0.2, 0.035, W / 2 - 0.028, H / 2, zb, 0.012));
  b.use(S.rubber, 0x141517).box(0.016, H - 0.2, 0.03, 0, H / 2, zb - 0.01, 0.005);
  b.use(ALU, 0xb7bdc2).box(W * 2, 0.1, 0.07, 0, H - 0.045, zb, 0.018).box(W * 2, 0.1, 0.07, 0, 0.045, zb, 0.018);
  b.both(() => {
    b.use(S.steel, 0xc4c9cd);
    for (const x of [0.2, 0.86]) {
      b.cyl(0.017, H - 0.12, 'y', x, H / 2, zb - 0.045, 12, 0.004);
      b.fine(() => { for (const y of [0.1, 0.62, 1.5, H - 0.1]) b.box(0.075, 0.045, 0.05, x, y, zb - 0.032, 0.01); });
      b.box(0.02, 0.028, 0.02, x, 0.95, zb - 0.06, 0.004).bar([x, 0.95, zb - 0.066], [x - 0.24 * (x > 0.5 ? 1 : -1), 0.93, zb - 0.066], 0.011, 8);
    }
    b.fine(() => { for (const y of [0.24, 0.86, 1.48, 2.1]) b.box(0.12, 0.07, 0.03, W - 0.06, y, zb - 0.026, 0.008).cyl(0.014, 0.09, 'y', W - 0.004, y, zb - 0.026, 10, 0.003); });
    b.light(K.red, 0.35).box(0.1, 0.045, 0.02, W - 0.12, H - 0.045, zb - 0.042, 0.008);
    b.light(K.amber, 0.45).box(0.1, 0.045, 0.02, W - 0.14, H - 0.04, 0.026, 0.008);
    c.lamps?.push({ kind: 'marca', p: b.mark(W - 0.14, H - 0.04, 0.07), d: [0, 0, 1], r: 0.035, color: K.amber });
  });
  const tag = (surf: 'bauE' | 'bauD' | 'bauT', w: number, h: number, x: number, z: number, ry: number) => c.skins && b.at(x, H / 2, z, () => c.skins!.push({ surf, p: b.mark(0, 0, 0), up: b.mark(0, 1, 0, 0), out: b.mark(0, 0, 1, 0), w, h, deep: 0, cab: false }), 0, ry);
  tag('bauE', L - 0.22, H - 0.22, W + 0.018, -L / 2, Math.PI / 2);
  tag('bauD', L - 0.22, H - 0.22, -W - 0.018, -L / 2, -Math.PI / 2);
  tag('bauT', W * 2 - 0.24, H - 0.24, 0, zb - 0.064, Math.PI);
};
const graneleiro = (cor: number): Draw => (b, k, _z, f, c) => {
  const L = k.len ?? 5.2;
  const h = 1.02;
  if (!on(c, 'caixa')) return;
  base(b, L, f, c);
  planks(b, L);
  sides(b, L, h, 5, f, c, false);
  b.use(S.paint, c.body).box(HW * 2 - 0.05, h, 0.035, 0, h / 2, -0.03, 0.006);
  tint(b, f, c);
  for (const x of [-1.22, -0.41, 0.41, 1.22]) b.box(0.06, h + 0.1, 0.045, x, (h + 0.1) / 2, 0.012, 0.01);
  // lona sobre arcos: cede entre eles e franze na borda
  const bows = Math.round(L / 0.86);
  const sag = (z: number) => Math.sin((-z / L) * Math.PI * bows) ** 2;
  const roof = (x: number, z: number) => h + 0.62 * (1 - Math.abs(x / (HW + 0.03)) ** 2.7) - 0.045 * sag(z) * (1 - (x / HW) ** 2);
  const skirt = 0.24;
  const nz = b.far ? 4 : b.lo ? bows * 3 : bows * 8;
  const nx = b.far ? 8 : b.lo ? 14 : 30;
  b.use(LONA, cor);
  b.surf((u, v) => {
    const z = 0.02 - u * (L + 0.03);
    // v: aba, teto, aba
    const e = v * 2 - 1;
    const a = Math.abs(e);
    if (a > 0.86) { const t = (a - 0.86) / 0.14; return [-Math.sign(e) * (HW + 0.03 + 0.012 * t + 0.008 * Math.sin(z * 21) * t), h - skirt * t - 0.018 * Math.sin(z * 13 + 1) * t, z]; }
    const x = (-e / 0.86) * (HW + 0.03);
    return [x, roof(x, z), z];
  }, nz, nx, { two: 0.008, crease: 60, flip: true });
  // fechos da frente e de trás, com dobras
  for (const s of [1, -1]) {
    const z = s > 0 ? 0.045 : -L - 0.035;
    b.surf((u, v) => { const x = (v * 2 - 1) * (HW + 0.028) * s; const y1 = roof(x, z > 0 ? 0 : -L); return [x, y1 + (h - skirt - y1) * u, z + s * 0.012 * Math.sin(x * 9) * u]; }, b.lo ? 3 : 8, b.lo ? 10 : 26, { two: 0.006, crease: 60 });
  }
  ropes(b, Array.from({ length: bows }, (_, i) => -((i + 0.5) * L) / bows), roof, HW + 0.035);
  // emenda reforçada da borda e ilhoses
  b.fine(() => b.both(() => { b.use(S.steel, 0xb9bec3); for (let z = -0.2; z > -L; z -= 0.31) b.lathe([[0.016, 0], [0.012, 0.005], [0.007, 0.002]], 'x', HW + 0.048, h - skirt + 0.04, z, 10); }));
};
/** trator de lavoura, uns 3,3 m; z = 0 no meio dos eixos, frente em +z */
function tractor(b: Mb): void {
  const G = 0x2f7a34;
  const Y = 0xe2b62a;
  const wheel = (x: number, z: number, r: number, w: number) => b.at(x, r, z, () => {
    b.use(S.rubber, 0x151618).lathe([[r * 0.58, -w * 0.42], [r * 0.8, -w * 0.5], [r * 0.95, -w * 0.46], [r * 0.955, w * 0.46], [r * 0.8, w * 0.5], [r * 0.58, w * 0.42]], 'x', 0, 0, 0, b.lo ? 16 : 36);
    // garras em V
    const n = b.lo ? 0 : 18;
    for (let i = 0; i < n; i++) for (const s of [1, -1]) b.at(0, 0, 0, () => b.box(w * 0.54, r * 0.06, r * 0.075, s * w * 0.235, r * 0.965, 0, 0.008, 0, s * 0.62), ((i + (s > 0 ? 0 : 0.5)) / n) * TAU);
    b.use(S.paint, Y).lathe([[0, w * 0.1], [r * 0.2, w * 0.1], [r * 0.3, w * 0.02], [r * 0.5, w * 0.06], [r * 0.58, w * 0.4], [r * 0.62, w * 0.41]].reverse() as P2[], 'x', 0, 0, 0, b.lo ? 14 : 32);
    b.fine(() => { b.use(S.steel, 0x9da3a8); for (let i = 0; i < 8; i++) b.at(0, 0, 0, () => b.cyl(0.016, 0.03, 'x', w * 0.1, r * 0.15, 0, 6, 0.003), (i / 8) * TAU); });
  });
  b.both(() => { wheel(0.78, -0.72, 0.74, 0.42); wheel(0.74, 1.12, 0.46, 0.28); });
  b.use(S.iron, 0x2b2e31).box(0.36, 0.34, 1.9, 0, 0.68, 0.45, 0.04).cyl(0.09, 1.3, 'x', 0, 0.74, -0.72, 14, 0.01).cyl(0.055, 1.24, 'x', 0, 0.46, 1.12, 12, 0.01).box(0.7, 0.36, 0.5, 0, 0.8, -0.72, 0.05);
  // capô em seções, grade e faróis
  b.use(S.paint, G).loft([[0.0, 0.3, 1.42], [0.6, 0.3, 1.4], [1.1, 0.28, 1.34], [1.42, 0.25, 1.24], [1.52, 0.2, 1.12]].map(([z, w, t]) => rpoly([[-w, 0.86], [w, 0.86], [w, t, 0.12], [-w, t, 0.12]], 0.02, b.lo ? 2 : 6).map(([x, y]) => [x, y, z] as P3)), 34);
  b.use(S.plastic, 0x101214).box(0.3, 0.3, 0.03, 0, 0.98, 1.515, 0.02);
  b.both(() => { b.light(0xfff3d8, 0.45).box(0.09, 0.07, 0.02, 0.1, 1.08, 1.533, 0.01); b.use(S.plastic, 0x141618).box(0.006, 0.2, 0.62, 0.297, 1.1, 0.75, 0.002); });
  b.use(S.paintMatte, 0x17191b).cyl(0.035, 0.75, 'y', 0.2, 1.72, 0.72, 14, 0.006).cyl(0.055, 0.34, 'y', 0.2, 1.62, 0.72, 14, 0.02);
  // para-lama traseiro
  b.both(() => b.use(S.paint, G).surf((u, v) => { const a = 0.35 + u * 2.1; const R = 0.82 + (v < 0.01 ? -0.05 : 0); return [0.5 + 0.46 * v, 0.74 + Math.sin(a) * R, -0.72 + Math.cos(a) * R]; }, b.lo ? 6 : 16, 3, { two: 0.02, crease: 50, flip: true }));
  // cabine: colunas, vidro, teto amarelo, banco e volante
  const y0 = 1.02;
  const y1 = 2.42;
  b.use(S.plastic, 0x1a1c1f).box(0.96, 0.06, 1.1, 0, y0, -0.56, 0.02);
  b.both(() => { for (const [z, q] of [[-0.02, 0.05], [-0.55, 0.02], [-1.08, 0.06]] as P2[]) b.bar([0.5, y0, z], [0.47, y1, z + (z > -0.3 ? -q : q)], 0.026, 8); });
  if (!b.far) {
    b.glass(0x9fb8c4, 0.24);
    b.both(() => b.surf((u, v) => [0.5 - 0.03 * u, y0 + (y1 - y0) * u, -0.02 - v * 1.06], 1, 1, { flip: true }));
    b.surf((u, v) => [(v * 2 - 1) * 0.48, y1 + (y0 - y1) * u, -0.07 + 0.05 * u], 1, 1);
    b.surf((u, v) => [(1 - v * 2) * 0.48, y1 + (y0 - y1) * u, -1.02 - 0.06 * u], 1, 1);
    b.use(S.leather, 0x202225).box(0.46, 0.12, 0.44, 0, 1.36, -0.72, 0.04).box(0.44, 0.5, 0.1, 0, 1.66, -0.94, 0.04, -0.12);
    b.use(S.plastic, 0x141618).bar([0, 1.1, -0.1], [0, 1.52, -0.28], 0.03, 8);
    b.at(0, 1.54, -0.3, () => b.lathe([[0.17, -0.012], [0.182, 0], [0.17, 0.012], [0.158, 0], [0.17, -0.012]], 'y', 0, 0, 0, 22), -0.7);
  }
  b.use(S.paint, G).box(1.12, 0.12, 1.3, 0, y1 + 0.05, -0.55, 0.05);
  b.both(() => b.light(0xfff3d8, 0.3).box(0.11, 0.06, 0.03, 0.4, y1 + 0.03, 0.105, 0.01));
  // contrapesos na frente
  b.use(S.iron, 0x24272a);
  for (let i = -3; i <= 3; i++) b.box(0.05, 0.28, 0.2, i * 0.06, 0.66, 1.62, 0.014);
}
/** rampa em pé: duas longarinas e degraus de cantoneira; deita girando no pino de baixo */
function ramp(b: Mb, f: Finish, c: Ctx): void {
  tint(b, f, c);
  for (const s of [1, -1]) b.box(0.05, RAMP, 0.1, s * 0.27, RAMP / 2, 0, 0.01);
  for (let i = 0; i < 12; i++) b.box(0.5, 0.04, 0.07, 0, 0.12 + i * 0.186, 0, 0.008);
  b.use(S.steel, 0x8f959a).cyl(0.03, 0.62, 'x', 0, 0, 0.02, 14, 0.006);
}
const prancha = (load: boolean): Draw => (b, k, _z, f, c) => {
  const L = k.len ?? 5.2;
  hinge(b, c, [0, 0.02, -L + 0.03], () => b.both(() => b.at(0.72, 0, 0, () => ramp(b, f, c), c.layer ? 0 : -0.1)));
  if (load && on(c, 'carga')) tied(b, L);
  if (!on(c, 'caixa')) return;
  base(b, L, f, c, false);
  planks(b, L);
  b.both(() => {
    // bolsos de fueiro e argolas na borda
    tint(b, f, c);
    for (let z = -0.45; z > -L + 0.2; z -= 0.86) b.box(0.03, 0.12, 0.1, HW + 0.018, -0.07, z, 0.01);
    b.fine(() => { b.use(S.steel, 0xa2a8ad); for (let z = -0.88; z > -L + 0.2; z -= 0.86) b.tube(Array.from({ length: 9 }, (_, i) => [HW - 0.09, 0.008 + 0.035 * Math.sin((i / 8) * Math.PI), z + 0.045 * Math.cos((i / 8) * Math.PI)] as P3), 0.009, 7, 2); });
  });
  // painel da frente e guincho
  tint(b, f, c).box(HW * 2 - 0.05, 0.42, 0.06, 0, 0.21, -0.03, 0.016);
  b.use(S.iron, 0x3a3d41).box(0.5, 0.2, 0.26, 0, 0.12, -0.24, 0.03).cyl(0.075, 0.34, 'x', 0, 0.24, -0.24, 18, 0.01);
  b.fine(() => { b.use(S.steel, 0x9da3a8); for (let i = -6; i <= 6; i++) b.cyl(0.081, 0.02, 'x', i * 0.024, 0.24, -0.24, 18, 0.006); });
};
/** trator em cima da prancha, com calço e corrente */
function tied(b: Mb, L: number): void {
  const zc = -L / 2 - 0.22;
  b.at(0, 0, zc, () => tractor(b));
  // calços e correntes
  b.both(() => {
    b.use(S.paintMatte, 0xd9a21c);
    for (const [z, x] of [[zc - 0.72 - 0.62, 0.78], [zc - 0.72 + 0.62, 0.78], [zc + 1.12 + 0.4, 0.74]] as P2[]) b.box(0.32, 0.12, 0.16, x, 0.06, z, 0.02);
    b.fine(() => { b.use(S.steel, 0x8c9297); for (const [a, d] of [[[1.19, 0.03, zc + 1.95], [0.3, 0.52, zc + 1.2]], [[1.19, 0.03, zc - 1.75], [0.4, 0.66, zc - 0.95]]] as [P3, P3][]) { const n = 22; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; b.box(i % 2 ? 0.012 : 0.03, i % 2 ? 0.03 : 0.012, 0.05, a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t, a[2] + (d[2] - a[2]) * t, 0.004, -Math.atan2(d[1] - a[1], Math.hypot(d[0] - a[0], d[2] - a[2])), Math.atan2(d[0] - a[0], d[2] - a[2])); } } });
  });
}
export const BEDS: Record<string, (b: Mb, k: Socket, z: number, f: Finish, c: Ctx) => void> = {
  madeira: madeira(false), amarrada: madeira(true), cacamba: cacamba(false), cheia: cacamba(true), bau,
  graneleiro: graneleiro(0x24272b), lonada: graneleiro(0xc65a1e), prancha: prancha(false), trator: prancha(true), guincho: wrecker,
};

/** peças que se mexem: eixo da tampa no referencial da carroceria e ângulo com ela fechada e aberta */
export function bedMoves(id: string, len: number, deck: number): { hinge: P3; shut: number; open: number; tip: number } {
  if (id === 'guincho') return wreckerMoves;
  if (id === 'cacamba' || id === 'cheia') return { hinge: [0, 1.09, -len + 0.03], shut: 0, open: 0.25, tip: 0.84 };
  return { hinge: [0, 0.02, -len + 0.03], shut: -0.1, open: -Math.PI / 2 - Math.asin(Math.min(0.95, (deck + 0.02) / RAMP)), tip: 0 };
}
