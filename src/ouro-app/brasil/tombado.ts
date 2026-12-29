/* ============================================================
 *  TOMBADO — `carretaTombada` (cavalo + carreta de 16,5 m em L, tapa a pista) e `tombado` (baú pequeno), deitados do lado direito: cabine e quadro do caminhão do jogo (vehicle/kit), por baixo tudo o que
 *  tem num de verdade (travessa, feixe de mola, diferencial, cardã, cuíca, mangueira, tanque, estepe) e a lataria
 *  deformada por uma conta só, igual em todos os níveis de detalhe: quina esmagada, teto vincado, lado do chão enrugado.
 *  Referencial do caminhão (y para cima, frente em +z); quem usa deita com `raiz.rotation.z` e encosta o lado −x no chão.
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat } from '../../3d/model/mats';
import { levels, Mb, type P3 } from '../../3d/model/mb';
import { PAINT } from '../../3d/vehicle/custom/paint';
import { truckWheel } from '../../3d/vehicle/custom/tyre';
import { CHASSIS, frame, tocoW } from '../../3d/vehicle/kit/chassis';
import { chapa, type Dobra } from './amassado';
import type { R } from './cenario';

/** medidas da peça que está sendo montada: chão (x), caixa (fundo, teto, traseira, frente, meia largura) e roda */
let CHAO = -1.075;
let Y0 = 1.02;
let Y1 = 3.22;
let ZB = -4.05;
let ZF = 2.36;
let W = 1.06;
let RODA = 0.42;
const EIXOS = [3.28, 0, -1.15];
const toco = () => ([CHAO, Y0, Y1, ZB, ZF, W, RODA] = [-1.075, 1.02, 3.22, -4.05, 2.36, 1.06, 0.42]);
/** carreta: origem no pino-rei */
const semi = () => ([CHAO, Y0, Y1, ZB, ZF, W, RODA] = [-1.3, 1.34, 4.0, -10.6, 0.95, 1.28, 0.52]);

/* ------------------------------ a lataria que bateu ------------------------------ */
/** baú: a quina de cima do lado do chão esmagou em plano, o teto dobrou em dois vincos e a lateral de cima levou um murro; o resto fica reto */
function bauBateu(): Dobra {
  const [y0, y1, zb, zf, w, l] = [Y0, Y1, ZB, ZF, W, ZF - ZB];
  const f1 = zb + l * 0.34;
  const f2 = zb + l * 0.72;
  return {
    chao: CHAO,
    planos: [
      // quina inteira, mais funda perto da frente; canto da frente e canto de trás
      { n: [-0.62, 0.78, 0], d: 0.62 * w + 0.78 * y1 - 0.24, k: 0.8, ruga: 0.16 },
      { n: [-0.5, 0.66, 0.56], d: 0.5 * w + 0.66 * y1 + 0.56 * zf - 0.62, k: 0.82, ruga: 0.2 },
      { n: [-0.6, 0.62, -0.5], d: 0.6 * w + 0.62 * y1 - 0.5 * zb - 0.3, k: 0.7, ruga: 0.14 },
    ],
    vales: [
      // teto: dois vincos de lado a lado, em diagonal
      { eixo: 1, p: [0, y1, f1], ao: [-0.42, 0, 0.9], larg: 0.5, fundo: 0.24, so: (q) => q.y > y1 - 0.25 },
      { eixo: 1, p: [0, y1, f2], ao: [0.3, 0, 0.95], larg: 0.36, fundo: 0.17, so: (q) => q.y > y1 - 0.25 },
      // lateral de cima: mossa em losango e dobra que desce dela
      { eixo: 0, p: [w, y0 + (y1 - y0) * 0.6, zf - l * 0.2], ao: [0, 0.6, 0.8], larg: 0.62, fundo: 0.2, so: (q) => q.x > w - 0.2, raio: 1.15 },
      // lateral do chão: rugas secas de quem deslizou
      ...[0.12, 0.3, 0.46, 0.63, 0.8, 0.92].map((k, i) => ({ eixo: 0 as const, p: [-w, y0, zb + l * k] as P3, ao: [0, i % 2 ? 0.3 : -0.22, 0.95] as P3, larg: 0.2 + (i % 3) * 0.07, fundo: -0.09 - (i % 2) * 0.05, so: (q: THREE.Vector3) => q.x < -w + 0.2 })),
    ],
    inclina: { y0, k: 0.035 },
  };
}
const cabToco: Dobra = {
  chao: -1.075,
  planos: [
    { n: [-0.6, 0.8, 0], d: 0.6 * 1.0 + 0.8 * 2.62 - 0.36, k: 0.85, ruga: 0.17 },
    { n: [-0.62, 0.1, 0.78], d: 0.62 * 1.0 + 0.1 * 1.2 + 0.78 * 4.15 - 0.36, k: 0.8, ruga: 0.15 },
  ],
  vales: [
    { eixo: 1, p: [0, 2.62, 3.12], ao: [0.35, 0, 0.94], larg: 0.34, fundo: 0.15, so: (q) => q.y > 2.35 },
    { eixo: 0, p: [-1, 1.4, 3.3], ao: [0, 0.4, 0.92], larg: 0.3, fundo: -0.1, so: (q) => q.x < -0.9 },
  ],
};
const cabTita: Dobra = {
  chao: -1.26,
  planos: [
    { n: [-0.6, 0.8, 0.06], d: 0.6 * 1.2 + 0.8 * 3.86 + 0.06 * 4.6 - 0.46, k: 0.85, ruga: 0.22 },
    { n: [-0.64, 0.16, 0.75], d: 0.64 * 1.2 + 0.16 * 1.6 + 0.75 * 5.86 - 0.42, k: 0.8, ruga: 0.18 },
  ],
  vales: [
    { eixo: 1, p: [0, 3.9, 4.3], ao: [0.38, 0, 0.92], larg: 0.42, fundo: 0.2, so: (q) => q.y > 3.4 },
    { eixo: 0, p: [-1.25, 1.8, 4.9], ao: [0, 0.45, 0.9], larg: 0.34, fundo: -0.12, so: (q) => q.x < -1.1 },
  ],
};

/* ------------------------------ por baixo ------------------------------ */
const FERRO = 0x3d4044;
const CH = 0x26282b;
/** assoalho e travessas da caixa */
function piso(b: Mb): void {
  // assoalho de madeira, travessas em U e longarina de apoio
  b.use(S.wood, 0x6a5643).surf((u, v) => [(v * 2 - 1) * (W - 0.02), Y0 - 0.005, ZB + 0.03 + u * (ZF - ZB - 0.06)], 26, 8, { flip: true });
  b.fine(() => { b.use(S.wood, 0x2e2620); for (let i = -4; i <= 4; i++) b.box(0.012, 0.006, ZF - ZB - 0.1, i * 0.225, Y0 - 0.009, (ZF + ZB) / 2, 0); });
  b.use(S.paintMatte, 0x34373b);
  for (let z = ZB + 0.12; z < ZF; z += b.far ? 0.92 : 0.46) b.box(W * 1.92, 0.018, 0.07, 0, Y0 - 0.1, z, 0.004).box(W * 1.92, 0.1, 0.014, 0, Y0 - 0.055, z, 0.003);
  b.both(() => {
    if (ZB > -5) b.box(0.09, 0.08, ZF - ZB - 0.1, 0.38, 0.86, (ZF + ZB) / 2, 0.01);
    b.box(0.05, 0.14, ZF - ZB, W - 0.02, Y0 - 0.05, (ZF + ZB) / 2, 0.012);
    // grampos que prendem a caixa ao quadro
    if (ZB > -5) b.fine(() => { b.use(S.steel, 0x8b9095); for (const z of [-3.4, -2.3, 0.9, 1.9]) b.box(0.05, 0.24, 0.09, 0.43, 0.8, z, 0.008).cyl(0.014, 0.3, 'y', 0.47, 0.78, z + 0.025, 6, 0.002).cyl(0.014, 0.3, 'y', 0.47, 0.78, z - 0.025, 6, 0.002); b.use(S.paintMatte, 0x34373b); });
  });
}
/** eixo completo em cada z (`f` = o da frente, de viga); `esc` alarga */
function eixos(b: Mb, l: { z: number; f?: boolean }[], esc = 1): void {
  const r = RODA;
  const antes = b.warp;
  if (esc !== 1) b.warp = (v) => { v.x *= esc; };
  b.mud = { y0: 0.25, y1: 1.05, k: 0.55 };
  for (const { z, f = false } of l) {
    if (f) {
      // viga em I, com a barra de direção e o braço
      b.use(S.iron, FERRO).box(1.42, 0.03, 0.1, 0, r - 0.02, z, 0.006).box(1.42, 0.03, 0.1, 0, r - 0.12, z, 0.006).box(1.42, 0.09, 0.03, 0, r - 0.07, z, 0.004);
      b.use(S.steel, 0x7d8287).bar([-0.62, r - 0.06, z - 0.3], [0.62, r - 0.06, z - 0.3], 0.022, 8).bar([0.55, r - 0.02, z - 0.28], [0.4, r + 0.2, z + 0.5], 0.02, 8);
      b.use(S.rubber, 0x141516).ball(0.04, 0.62, r - 0.06, z - 0.3, 8).ball(0.04, -0.62, r - 0.06, z - 0.3, 8);
    } else {
      // carcaça do diferencial: bojo, tampa redonda com parafusos e pinhão
      b.use(S.iron, FERRO).cyl(0.085, 1.36, 'x', 0, r, z, 14, 0.01).ball(0.225, 0, r, z, 16, 1.05, 1, 0.92).cyl(0.17, 0.09, 'z', 0, r, z - 0.2, 18, 0.03).cyl(0.105, 0.26, 'z', 0, r + 0.03, z + 0.27, 14, 0.02);
      b.fine(() => { b.use(S.steel, 0x9aa0a5); for (let i = 0; i < 12; i++) b.cyl(0.013, 0.02, 'z', Math.cos(i * 0.5236) * 0.145, r + Math.sin(i * 0.5236) * 0.145, z - 0.25, 6, 0.002); });
    }
    b.both(() => {
      const x = 0.5;
      const meio = r + (f ? 0.02 : 0.1);
      const half = f ? 0.72 : 0.54;
      // feixe de molas: folhas cada vez mais curtas, arqueadas
      b.use([0.55, 0.6, 0.2, 0.2], 0x4b4038);
      const n = b.far ? 2 : 6;
      for (let i = 0; i < n; i++) {
        const h = half * (1 - (i / n) * 0.72);
        const th = 0.016;
        b.surf((u, v) => { const t = u * 2 - 1; return [x + (v - 0.5) * 0.08, meio + 0.02 + 0.13 * t * t * (h / half) ** 2 - i * th + (f ? 0.09 : 0.1), z + t * h]; }, b.lo ? 5 : 10, 1, { two: th * 0.85 });
      }
      // jumelos e suportes, grampos em U
      b.use(S.iron, CH);
      for (const e of [1, -1]) b.box(0.05, 0.22, 0.09, x, meio + 0.3, z + e * (half - 0.01), 0.01).cyl(0.03, 0.12, 'x', x, meio + 0.245, z + e * half, 10, 0.004);
      b.fine(() => { b.use(S.steel, 0x8f959a); for (const e of [0.07, -0.07]) for (const q of [0.045, -0.045]) b.cyl(0.011, 0.26, 'y', x + q, meio + 0.03, z + e, 6, 0.002); });
      b.use(S.iron, FERRO).box(0.12, 0.035, 0.2, x, meio - 0.06, z, 0.008);
      // tambor, cuíca com haste e as mangueiras
      b.use([0.7, 0.4, 0.2, 0.2], 0x4a3b33).cyl(0.2, 0.13, 'x', 0.67, r, z, 18, 0.02);
      const cz = z - (f ? 0.24 : 0.3);
      b.use(S.paintMatte, 0x3c4247).cyl(0.085, 0.09, 'z', 0.36, r + 0.14, cz, 14, 0.02).cyl(0.075, 0.1, 'z', 0.36, r + 0.14, cz - 0.09, 14, 0.025);
      b.use(S.steel, 0xb0b5b9).cyl(0.09, 0.018, 'z', 0.36, r + 0.14, cz - 0.045, 14, 0.004).bar([0.36, r + 0.14, cz + 0.05], [0.42, r + 0.08, z - 0.05], 0.012, 6);
      b.fine(() => {
        b.use(S.rubber, 0x9c2a20).tube([[0.36, r + 0.2, cz - 0.1], [0.3, r + 0.36, cz - 0.16], [0.33, 0.78, cz - 0.02]], 0.011, 6, 6);
        b.use(S.rubber, 0x24508a).tube([[0.39, r + 0.2, cz - 0.02], [0.36, r + 0.34, cz + 0.1], [0.34, 0.74, cz + 0.16]], 0.011, 6, 6);
        // amortecedor
        b.use(S.paintMatte, 0x2d3034).bar([0.58, r - 0.02, z + 0.14], [0.5, 0.66, z + 0.26], 0.034, 10);
        b.use(S.chrome, 0xb9bfc5).bar([0.5, 0.66, z + 0.26], [0.47, 0.78, z + 0.3], 0.018, 8);
      });
    });
  }
  b.warp = antes;
  b.mud = null;
}
/** câmbio, cardã, cárter, tanque, escapamento, estepe: o que só o caminhão pequeno tem neste lugar */
function trem(b: Mb): void {
  const r = RODA;
  b.mud = { y0: 0.25, y1: 1.05, k: 0.55 };
  b.use(S.iron, 0x54585c).cyl(0.2, 0.5, 'z', 0, 0.62, 2.3, 16, 0.05, 0.15).cyl(0.24, 0.14, 'z', 0, 0.64, 2.6, 18, 0.02);
  b.use(S.iron, 0x5f6468).bar([0, 0.56, 2.04], [0, 0.55, 1.02], 0.052, 12).bar([0, 0.55, 0.9], [0, r + 0.03, 0.42], 0.05, 12).bar([0, r + 0.03, -0.24], [0, r + 0.03, -0.72], 0.045, 10);
  b.use(S.steel, 0x83898e);
  for (const [y, z] of [[0.56, 2.02], [0.55, 0.97], [r + 0.03, 0.42], [r + 0.03, -0.25], [r + 0.03, -0.73]]) b.ball(0.07, 0, y, z, 10).cyl(0.018, 0.2, 'x', 0, y, z, 8, 0.004);
  b.use(S.iron, CH).box(0.62, 0.05, 0.08, 0, 0.62, 0.97, 0.01);
  // cárter, radiador, coxins
  b.use([0.5, 0.5, 0.15, 0.3], 0x3a3f45).box(0.36, 0.2, 0.72, 0, 0.42, 3.42, 0.05).box(0.3, 0.1, 0.34, 0, 0.3, 3.3, 0.04);
  b.use(S.steel, 0x9aa0a5).cyl(0.022, 0.03, 'y', 0.05, 0.24, 3.3, 8, 0.004);
  b.use(S.paintMatte, 0x1c1e20).box(0.74, 0.1, 0.12, 0, 0.5, 3.98, 0.02);
  // escapamento: cano, abafador, saída com ferrugem
  b.use([0.75, 0.5, 0.3, 0.25], 0x6f5442).tube([[0.24, 0.5, 3.05], [0.3, 0.44, 2.7], [0.62, 0.5, 2.3], [0.66, 0.52, 2.05]], 0.045, 10, 6).cyl(0.14, 0.72, 'z', 0.68, 0.53, 1.72, 16, 0.03).tube([[0.68, 0.53, 1.36], [0.7, 0.5, 1.1], [0.96, 0.46, 0.86]], 0.042, 10, 6);
  // tanque de alumínio com cintas no lado do chão, balões de ar e bateria no de cima
  b.use([0.34, 0.85, 0.16, 0.2], 0xaeb4b8).cyl(0.25, 0.92, 'z', -0.76, 0.56, 1.45, 20, 0.03);
  b.use(S.rubber, 0x1a1b1d);
  for (const z of [1.14, 1.76]) b.pipe(0.262, 0.246, 0.055, 'z', -0.76, 0.56, z, 20);
  b.use(S.iron, 0x2a2d30);
  for (const z of [0.62, 0.86]) b.cyl(0.1, 0.5, 'x', -0.72, 0.66, z, 14, 0.03);
  b.use(S.plastic, 0x1d1f21).box(0.4, 0.3, 0.42, 0.74, 0.6, 1.02, 0.03);
  // estepe no berço, atrás dos eixos
  b.use(S.iron, CH).box(0.9, 0.04, 0.05, 0, 0.47, -2.75, 0.006).box(0.05, 0.04, 1.0, 0, 0.47, -2.75, 0.006);
  b.fine(() => b.use(S.steel, 0x8f959a).cyl(0.014, 0.36, 'y', 0, 0.62, -2.75, 6, 0.002));
  // proteção lateral e para-choque de trás com refletivo
  b.both(() => {
    b.use([0.3, 0.9, 0.08, 0.05], 0xaeb3b8);
    for (const y of [0.5, 0.74]) b.box(0.03, 0.09, 1.5, 0.98, y, -2.3, 0.01);
    b.use(S.iron, CH).box(0.05, 0.5, 0.05, 0.96, 0.75, -1.75, 0.008).box(0.05, 0.5, 0.05, 0.96, 0.75, -2.85, 0.008).box(0.06, 0.5, 0.06, 0.5, 0.66, ZB + 0.05, 0.01);
    b.use(S.rubber, 0x17181a).box(0.52, 0.5, 0.02, 0.76, 0.42, -1.72, 0.006);
  });
  b.use(S.paintMatte, 0x2a2c2f).box(1.96, 0.13, 0.09, 0, 0.46, ZB - 0.02, 0.015);
  for (let i = 0; i < 6; i++) b.use(S.refl, i % 2 ? 0xe9e6da : 0xb3261e).box(0.3, 0.09, 0.012, -0.78 + i * 0.312, 0.46, ZB - 0.07, 0);
  b.mud = null;
}

/* ------------------------------ baú ------------------------------ */
function bau(b: Mb, cor: number, faixa: number): void {
  const L = ZF - ZB;
  const nz = Math.round(L * 5.3);
  const [f0, f1] = [Y0 + (Y1 - Y0) * 0.18, Y0 + (Y1 - Y0) * 0.38];
  const lado = (q: 1 | -1) => {
    const f = (y0: number, y1: number, nv: number) => b.surf((u, v) => [q * W, y0 + v * (y1 - y0), ZB + u * L], nz, nv, { two: 0.028, flip: q > 0 });
    b.use([0.42, 0.1, 0.07, 0.1], cor);
    f(Y0, f0, 2);
    f(f1, Y1, 8);
    b.use([0.4, 0.05, 0.07, 0.1], faixa);
    f(f0, f1, 3);
  };
  lado(1);
  lado(-1);
  b.use([0.4, 0.5, 0.08, 0.06], 0xc6c9c9).surf((u, v) => [(v * 2 - 1) * W, Y1, ZB + u * L], nz, 14, { two: 0.028, flip: false });
  b.use([0.42, 0.1, 0.07, 0.1], cor).surf((u, v) => [(v * 2 - 1) * W, Y0 + u * (Y1 - Y0), ZF], 10, 10, { two: 0.028, flip: true });
  // forro claro lá dentro e assoalho
  b.use(S.wood, 0x8b7355).surf((u, v) => [(v * 2 - 1) * (W - 0.05), Y0 + 0.02, ZB + 0.02 + u * (L - 0.1)], 14, 4);
  // cantoneiras, frisos e arrebites
  const al = () => b.use([0.32, 0.9, 0.12, 0.06], 0xb4b9bd);
  al();
  const linha = (a: P3, c: P3, r: number, n: number) => b.tube(Array.from({ length: n + 1 }, (_, i) => [a[0] + ((c[0] - a[0]) * i) / n, a[1] + ((c[1] - a[1]) * i) / n, a[2] + ((c[2] - a[2]) * i) / n] as P3), r, b.lo ? 5 : 7, 1);
  for (const x of [W, -W]) {
    linha([x, Y1, ZB], [x, Y1, ZF], 0.038, b.far ? 10 : nz);
    linha([x, Y0, ZB], [x, Y0, ZF], 0.034, b.far ? 10 : nz);
    for (const z of [ZB, ZF]) linha([x, Y0, z], [x, Y1, z], 0.042, 12);
  }
  for (const y of [Y0, Y1]) for (const z of [ZB, ZF]) linha([-W, y, z], [W, y, z], 0.038, 14);
  b.fine(() => {
    // friso em chapéu: sobe da chapa e volta, com o mesmo amassado dela
    const H = [0, 0.02, 0.02, 0];
    const nf = Math.round(L / 0.43);
    for (const [ya, yb, c, n] of [[Y0 + 0.08, f0, cor, 2], [f0, f1, faixa, 3], [f1, Y1 - 0.08, cor, 8]] as const) {
      b.use([0.42, 0.1, 0.09, 0.1], c);
      for (let i = 1; i < nf; i++) for (const q of [1, -1]) { const z = ZB + (i * L) / nf; b.surf((u, v) => [q * (W + 0.002 + H[Math.round(v * 3)]), ya + u * (yb - ya), z + (Math.round(v * 3) / 3 - 0.5) * 0.06 * q], n, 3, { crease: 30 }); }
    }
    b.use([0.4, 0.5, 0.1, 0.06], 0xbcc0c1);
    for (let i = 1; i < nf * 0.75; i++) { const z = ZB + (i * L) / Math.ceil(nf * 0.75); b.surf((u, v) => [(u * 2 - 1) * (W - 0.05), Y1 + 0.002 + H[Math.round(v * 3)] * 0.8, z + (Math.round(v * 3) / 3 - 0.5) * 0.06], 14, 3, { crease: 30 }); }
  });
  // faixa refletiva na barra de baixo
  for (let i = 0; i < L / 0.45 - 0.4; i++) for (const x of [1, -1]) b.use(S.refl, i % 2 ? 0xe9e6da : 0xb3261e).box(0.006, 0.06, 0.3, x * (W + 0.032), Y0 + 0.02, ZB + 0.3 + i * 0.45, 0);
  // chapa rasgada: buraco escuro com a borda virada para fora
  const rasgo = (P: (u: number, v: number, d: number) => P3, n: number) => {
    const Q = (i: number) => 0.32 + 0.68 * Math.abs(Math.sin(i * 2.4 + n));
    const m = 9;
    b.use(S.rubber, 0x0c0d0e).loft([Array.from({ length: m }, (_, i) => P(i / (m - 1), 0.5 + 0.5 * Q(i) * Math.sin((i / (m - 1)) * Math.PI), 0.006)), Array.from({ length: m }, (_, i) => P(i / (m - 1), 0.5 - 0.42 * Q(i + 5) * Math.sin((i / (m - 1)) * Math.PI), 0.006))], 60, false);
    b.use([0.3, 0.9, 0.3, 0], 0xc9cdd0);
    for (let i = 1; i < m - 1; i++) for (const e of [1, -1]) {
      const h = (e > 0 ? 0.5 * Q(i) : 0.42 * Q(i + 5)) * Math.sin((i / (m - 1)) * Math.PI);
      b.surf((u, v) => P((i - 0.5 + v * (1 - u * 0.75)) / (m - 1), 0.5 + e * (h - u * 0.16), 0.008 + u * (0.05 + 0.09 * Q(i * 3 + 1))), 2, 1, { two: 0.004 });
    }
  };
  rasgo((u, v, d) => [W + 0.03 + d, Y0 + 1.33 + v * 0.62, ZB + 1.15 + u * 1.7], 1);
  rasgo((u, v, d) => [-0.6 + v * 0.7, Y1 + 0.03 + d, ZF - L * 0.4 + u * 1.5], 4);
}
/** porta de trás: `vira` leva o ponto (largura a partir da dobradiça, altura, espessura) para o lugar */
function porta(b: Mb, cor: number, vira: (w: number, y: number, d: number) => P3): void {
  const H = Y1 - Y0 - 0.08;
  b.use([0.42, 0.1, 0.12, 0.12], cor).surf((u, v) => vira(v * (W - 0.04), Y0 + 0.04 + u * H, 0), 14, 7, { two: 0.03 });
  b.use([0.32, 0.9, 0.16, 0.06], 0xb4b9bd);
  const L = (a: [number, number], c: [number, number], r: number, d: number) => b.tube(Array.from({ length: 9 }, (_, i) => vira(a[0] + ((c[0] - a[0]) * i) / 8, a[1] + ((c[1] - a[1]) * i) / 8, d)), r, 7, 1);
  L([0, Y0 + 0.04], [0, Y1 - 0.04], 0.028, 0);
  L([W - 0.04, Y0 + 0.04], [W - 0.04, Y1 - 0.04], 0.024, 0);
  L([0, Y0 + 0.04], [W - 0.04, Y0 + 0.04], 0.024, 0);
  L([0, Y1 - 0.04], [W - 0.04, Y1 - 0.04], 0.024, 0);
  // varões do trinco e dobradiças
  b.use(S.chrome, 0xb9bfc5);
  for (const w of [0.4, 0.78]) L([w, Y0], [w, Y1], 0.017, -0.045);
  b.fine(() => { b.use(S.iron, 0x55595d); for (const k of [0.13, 0.4, 0.67, 0.9]) L([-0.03, Y0 + H * k], [0.2, Y0 + H * k], 0.018, -0.03); });
}
/* ------------------------------ caixas ------------------------------ */
/** caixa de papelão com o pé em y 0; `k` = quanto está amassada, `aberta` = abas para cima e coisas dentro */
export function caixote(b: Mb, w: number, h: number, l: number, k: number, r: R, aberta = false): void {
  const antes = b.warp;
  const f = r() * 6;
  if (k > 0)
    b.warp = (v) => {
      const t = Math.max(0, v.y / h);
      const n = Math.sin(v.x * 9 + f) * Math.cos(v.z * 8 + f * 2);
      v.x += k * t * (0.14 * Math.sin(f) + 0.05 * n);
      v.z += k * t * (0.12 * Math.cos(f * 1.7) - 0.05 * n);
      v.y *= 1 - k * (0.28 + 0.24 * Math.sin(v.x * 5 + f) * Math.sin(v.z * 4 + f));
    };
  const cor = [0xa57c4f, 0xb38a5a, 0x96703f, 0xbd9767][Math.floor(r() * 4)];
  const PAP = [0.92, 0, 0.02, 0.06] as const;
  b.use(PAP, cor);
  const n = b.far ? 1 : k > 0 ? 5 : 2;
  const face = (P: (u: number, v: number) => P3) => b.surf(P, n, n, { two: aberta ? 0.008 : 0, crease: 20 });
  for (const q of [1, -1]) {
    face((u, v) => [(q * w) / 2, v * h, (q > 0 ? 0.5 - u : u - 0.5) * l]);
    face((u, v) => [(q > 0 ? u - 0.5 : 0.5 - u) * w, v * h, (q * l) / 2]);
  }
  if (!aberta) {
    face((u, v) => [(v - 0.5) * w, h, (u - 0.5) * l]);
    b.use([0.35, 0, 0, 0], 0xcbb27c).surf((u, v) => [(v - 0.5) * 0.07, h + 0.003, (u - 0.5) * l], n * 2, 1);
    for (const q of [1, -1]) b.surf((u, v) => [(q > 0 ? u - 0.5 : 0.5 - u) * 0.07, h - v * 0.13, (q * l) / 2 + q * 0.003], 1, 1);
  } else {
    // abas viradas e o que ia dentro aparecendo
    for (const q of [1, -1]) {
      b.use(PAP, cor).surf((u, v) => [(q * w) / 2 + q * v * w * 0.34, h + v * 0.07 * (1 + Math.sin(f + q)), (u - 0.5) * l * 0.98], n, 2, { two: 0.008 });
      b.surf((u, v) => [(u - 0.5) * w * 0.98, h + v * 0.17, (q * l) / 2 + q * v * 0.1], n, 2, { two: 0.008 });
    }
    b.use([0.9, 0, 0, 0], 0xc9b27e).surf((u, v) => [(v - 0.5) * w * 0.96, h * 0.72 + 0.05 * Math.sin(u * 17 + f) * Math.cos(v * 13), (u - 0.5) * l * 0.96], 6, 6);
    const C = [0x3f6f86, 0xa8453a, 0xd0a53c, 0x5e7a4a];
    for (let i = 0; i < 5; i++) b.use([0.4, 0, 0, 0], C[Math.floor(r() * 4)]).box(0.1, 0.16, 0.1, (r() - 0.5) * w * 0.7, h * 0.76, (r() - 0.5) * l * 0.7, 0.02, r(), r() * 3, r());
  }
  // etiqueta branca e seta de "este lado para cima"
  if (!b.far) {
    b.use([0.7, 0, 0, 0], 0xdcd8cc).surf((u, v) => [w / 2 + 0.004, h * (0.42 + v * 0.3), l * (0.32 - u * 0.3)], 1, 1);
    b.use([0.8, 0, 0, 0], 0x4a3826).surf((u, v) => [w / 2 + 0.004, h * (0.4 + v * 0.36), -l * (0.16 + (u - 0.5) * 0.05)], 1, 1);
  }
  b.warp = antes;
}
/** o que o caminhão levava: caixas de todo tamanho, sacaria ou tambor, com um pouco de mistura */
export type Leva = 'caixas' | 'sacos' | 'tambores';
function saco(b: Mb, r: R, aberto: boolean): void {
  const c = [0xd9d2c0, 0xcfc4a6, 0xe3dfd3][Math.floor(r() * 3)];
  const [f, w, l] = [r() * 6, 0.24 + r() * 0.05, 0.4 + r() * 0.08];
  b.use([0.86, 0, 0.02, 0.1], c).surf((u, v) => {
    const a = v * Math.PI * 2;
    const t = u * 2 - 1;
    const q = Math.pow(1 - Math.abs(t) ** 5, 0.5);
    return [Math.cos(a) * w * (0.72 + 0.28 * q) * (1 + 0.05 * Math.sin(t * 9 + f)), 0.11 + Math.sin(a) * (0.02 + 0.09 * q) * (1 + 0.14 * Math.sin(t * 6 + a * 2 + f)), t * l];
  }, b.lo ? 5 : 12, b.lo ? 6 : 12, { crease: 50 });
  b.fine(() => b.use([0.7, 0, 0, 0], [0x2f6b8f, 0x8f3a30, 0x4a7040][Math.floor(f) % 3]).surf((u, v) => [(v - 0.5) * 0.24, 0.213 + 0.01 * Math.sin(u * 7), (u - 0.5) * 0.36], 4, 2));
  if (aberto) b.use([0.95, 0, 0, 0], 0xc9a558).surf((u, v) => { const a = v * Math.PI * 2; return [Math.cos(a) * u * 0.6, 0.12 * (1 - u) ** 1.4, l + 0.12 + Math.sin(a) * u * 0.5]; }, 5, 14, { flip: true });
}
function tambor(b: Mb, r: R): void {
  const c = [0x2c5a86, 0x2c5a86, 0x8a3329][Math.floor(r() * 3)];
  b.use([0.42, 0.4, 0.14, 0.15], c).cyl(0.29, 0.86, 'y', 0, 0.43, 0, b.lo ? 12 : 22, 0.02);
  b.fine(() => { for (const y of [0.29, 0.58]) b.cyl(0.302, 0.03, 'y', 0, y, 0, 22, 0.012); b.use(S.steel, 0x9da2a6).cyl(0.035, 0.02, 'y', 0.17, 0.865, 0, 10, 0.004); });
}
/** a carga: `fora` = a que já está no asfalto, senão a pilha que ficou dentro do baú */
function carga(b: Mb, r: R, fora: boolean, que: Leva = 'caixas'): void {
  const H = Y1 - Y0;
  // de pé no lado que virou chão: o +y da peça vira o +x do caminhão
  const poe = (z: number, y: number, x: number, k: number, ab = false, tomba = 0) => {
    const outro = r() < 0.16;
    const tipo: Leva = outro ? 'caixas' : que;
    const t = r();
    b.at(x, y, z, () => b.at(0, 0, 0, () => {
      if (tipo === 'sacos') return saco(b, r, ab);
      if (tipo === 'tambores') return tomba || t < 0.6 ? b.at(0, 0.3, 0, () => b.at(0, -0.43, 0, () => tambor(b, r)), Math.PI / 2) : tambor(b, r);
      // três famílias: pequena, comum e a grande comprida
      const [w, h, l] = t < 0.34 ? [0.28 + r() * 0.12, 0.2 + r() * 0.12, 0.34 + r() * 0.14] : t < 0.8 ? [0.44 + r() * 0.18, 0.36 + r() * 0.16, 0.5 + r() * 0.24] : [0.55 + r() * 0.15, 0.5 + r() * 0.3, 0.95 + r() * 0.35];
      caixote(b, w, h, l, k, r, ab);
    }, tomba, r() * 6.28, tomba * 0.7), 0, 0, -Math.PI / 2);
  };
  const P = -W + 0.05;
  // pilha que escorregou contra a lateral
  const col = Math.floor(H / 0.62);
  if (!fora) {
    const n = b.far ? 8 : col * 3 * 3;
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i / (col * 3));
      poe(ZB + 0.45 + (i % 3) * 0.7 + r() * 0.12 + a * 0.35, Y0 + 0.36 + (Math.floor(i / 3) % col) * ((H - 0.72) / Math.max(1, col - 1)) + (r() - 0.5) * 0.06, P + a * (que === 'sacos' ? 0.24 : 0.46), r() * 0.5, i > n - 4, 0);
    }
    return;
  }
  // na boca e pelo asfalto, cada vez mais solta
  const n = b.far ? 11 : 22;
  for (let i = 0; i < n; i++) {
    const q = i / n;
    const z = ZB - 0.35 - q * 4.6 - r() * 0.5;
    const y = Y0 + H / 2 + (r() - 0.5) * (H * 0.75 + q * 2.8);
    poe(z, y, CHAO + 0.005, 0.2 + r() * 0.7, i % 4 === 1);
  }
}

/* ------------------------------ cabine ------------------------------ */
/** vidro trincado em teia a partir de onde bateu; `vidro` leva (x, y) para a face do vidro */
function trinca(b: Mb, vidro: (x: number, y: number) => P3, c: [number, number], hw: number, ya: number, yb: number): void {
  b.use([0.25, 0, 0, 0], 0xe4eef0);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.283 + Math.sin(i * 5) * 0.16;
    let R = 0.3 + 0.75 * Math.abs(Math.sin(i * 2.7 + 1));
    const px = (t: number) => c[0] + Math.cos(a + Math.sin(t * 7 + i) * 0.1) * R * t;
    const py = (t: number) => c[1] + Math.sin(a + Math.sin(t * 7 + i) * 0.1) * R * t;
    while (R > 0.05 && (Math.abs(px(1)) > hw || py(1) > yb || py(1) < ya)) R *= 0.9;
    b.tube([0, 0.3, 0.65, 1].map((t) => vidro(px(t), py(t))), 0.0045, 4, 1, false);
  }
  for (const R of [0.1, 0.19, 0.3]) for (let i = 0; i < 12; i++) if ((i * 7 + Math.round(R * 50)) % 5) {
    const p = (k: number) => { const a = ((i + k) / 12) * 6.283; const q = R * (1 + 0.16 * Math.sin((i + k) * 3.3)); return vidro(c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q); };
    b.tube([p(0), p(1)], 0.004, 4, 1, false);
  }
}
function estragos(b: Mb, torto: Mb['warp'], _k: number): void {
  b.warp = torto;
  trinca(b, (x, y) => [x, y, 4.135 - (y - 1.5) * 0.37 + 0.012], [-0.42, 1.98], 0.86, 1.57, 2.33);
  b.warp = null;
  // farol do lado do chão: soquete vazio com caco
  b.use(S.rubber, 0x0b0c0d).cyl(0.13, 0.05, 'z', -0.6, 1.0, 4.2, 14, 0.01);
  b.use([0.1, 0.2, 0, 0], 0xcfdadd);
  for (let i = 0; i < 5; i++) b.at(-0.6 + Math.cos(i * 1.3) * 0.1, 1 + Math.sin(i * 1.3) * 0.1, 4.235, () => b.box(0.05, 0.06, 0.006, 0, 0, 0, 0), 0, 0, i * 1.3);
}
/** para-choque arrancado, torto no asfalto à frente da cabine */
function parachoque(b: Mb, k = 1): void {
  const P = (u: number, v: number, d: number): P3 => [CHAO + 0.03 + d + 0.09 * Math.sin(u * 3.1) + 0.05 * v + 0.02 * Math.sin(u * 17), 0.35 + u * 1.95 * k + 0.05 * Math.sin(u * 8), 4.75 + v * 0.3 + u * u * 0.7 + 0.12 * (1 - (u * 2 - 1) ** 2)];
  b.use([0.5, 0.05, 0.4, 0.15], 0x2b2e31).surf((u, v) => P(u, v, 0), 18, 4, { two: 0.025 });
  b.use([0.4, 0.6, 0.3, 0], 0x9da2a6).tube(Array.from({ length: 10 }, (_, i) => P(i / 9, 0.1, 0.03)), 0.018, 6, 1);
}

/** roda do caminhão do jogo com aro de aço claro (a original sai na cor-chave da pintura da oficina) */
const rodas = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
/** roda de aço na cor de aço: a tinta de roda do kit vem na cor-chave */
export function rodaDeAco(m: THREE.Object3D): void {
  const c = new THREE.Color(PAINT.roda);
  const [r, g, b] = [c.r, c.g, c.b].map((v) => Math.round(v * 65535));
  c.setHex(0xb4b8ba);
  const n = [c.r, c.g, c.b].map((v) => Math.round(v * 65535));
  m.traverse((o) => {
    const q = o as THREE.Mesh;
    if (!q.isMesh) return;
    let k = rodas.get(q.geometry);
    if (!k) {
      k = q.geometry.clone();
      const a = (k.attributes.color as THREE.BufferAttribute | undefined)?.array as Uint16Array | undefined;
      if (a) for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - r) < 2 && Math.abs(a[i + 1] - g) < 2 && Math.abs(a[i + 2] - b) < 2) a.set(n, i);
      rodas.set(q.geometry, k);
    }
    q.geometry = k;
  });
}
function roda(dupla: boolean): THREE.Group {
  const m = truckWheel('misto', 'aco', dupla, solidMat(), RODA);
  rodaDeAco(m);
  return m;
}
type V3 = THREE.Vector3;
export interface Engates { frente: V3; meio: V3; tras: V3; teto: V3 }
export interface Tombado {
  /** o que se põe na estrada: pé no asfalto em y 0, frente em +z, deitado para o lado −x */
  raiz: THREE.Group;
  /** o veículo inteiro (sem o que ficou solto) */
  corpo: THREE.Group;
  /** cada peça gira na linha dos pneus do lado dela que caiu; no caminhão pequeno as duas são a mesma */
  cavalo: THREE.Group;
  carreta: THREE.Group;
  /** o que já saiu e fica no asfalto quando ele levanta: caixas espalhadas, para-choque, retrovisor */
  solto: THREE.Group;
  /** a pilha dentro do baú, filha do `corpo`: escorrega para o piso quando ele levanta */
  dentro: THREE.Object3D;
  /** inclinação em rad: π/2 deitado … 0 em pé nas rodas */
  pose(rad: number): void;
  /** ângulo do cavalo na carreta (rad), no pino. No caminhão pequeno não faz nada */
  articula(rad: number): void;
  /** onde o cabo engata, no referencial de `carreta` e de `cavalo` (quadro do lado de cima; e no teto) */
  engates: Engates;
  engatesCavalo: Engates;
  /** comprimento deitado: da ponta de trás (z) à da frente */
  z: [number, number];
  /** roda que ainda gira devagar */
  gira(dt: number): void;
}
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** construtor sem o letreiro do kit */
function mudo(n: 0 | 1 | 2, cut = 0.16): Mb {
  const b = new Mb(n, cut);
  const d = b.decal.bind(b);
  b.decal = ((nome: string, ...r: never[]) => (/logo|gear/.test(nome) ? b : (d as (...a: unknown[]) => Mb)(nome, ...r))) as typeof b.decal;
  return b;
}
const dado = (semente: number) => (): R => { let h = semente * 7919 + 3; return () => (h = (h * 16807) % 2147483647) / 2147483647; };
const LEVA: Leva[] = ['caixas', 'sacos', 'caixas', 'tambores'];
const CORTE = [0.13, 0.3, 0];
function portas(d: Mb, cor: number): void {
  const [C, w0, zb, ym] = [CHAO, W, ZB, (Y0 + Y1) / 2];
  // a de baixo caiu aberta no asfalto; a de cima pende torta na dobradiça
  porta(d, cor, (w, y, e) => [Math.max(C + 0.02, -w0 + 0.02 + 0.05 * Math.max(0, Math.sin(w * 5 + y * 3)) - e * 0.6), y + w * 0.09, zb - 0.05 - w * 0.985]);
  porta(d, cor, (w, y, e) => { const a = 0.92 + (y - ym) * 0.3 + w * 0.22 + (w > 0.55 ? (w - 0.55) * 0.7 : 0); return [w0 - 0.02 - w * Math.cos(a) - e * Math.sin(a), y - 0.1 * w, zb - 0.05 - w * Math.sin(a) + e * Math.cos(a)]; });
}
/** rodas de um lado e do outro; as do chão entortam. Devolve a de cima do primeiro eixo de trás, que ainda gira */
function poeRodas(g: THREE.Group, l: { z: number; f?: boolean }[], xf: number, xr: number, esterco: number): THREE.Object3D | null {
  let viva: THREE.Object3D | null = null;
  for (const { z, f = false } of l)
    for (const q of [1, -1]) {
      const m = roda(!f);
      const p = new THREE.Group();
      p.position.set(q * (f ? xf : xr), RODA, z);
      if (q < 0) m.rotation.y = Math.PI;
      if (f) p.rotation.y = esterco;
      if (q < 0) p.rotation.z = f ? 0.2 : 0.05;
      if (f && q < 0) p.position.x += 0.07;
      const eixo = new THREE.Group();
      eixo.add(m);
      p.add(eixo);
      g.add(p);
      if (q > 0 && !f) viva ??= eixo;
    }
  return viva;
}
const sombra = (o: THREE.Object3D) => o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; });
const girador = (viva: THREE.Object3D | null, r: R) => { let v = 2.6 + r(); return (dt: number) => { if (viva && v > 0.02) (viva.rotation.x += v * dt), (v = Math.max(0.22, v - dt * 0.05)); }; };
/** peças arrancadas à frente da cabine, no referencial dela já deitado */
function arrancado(d: Mb, y: number, z: number, k: number): void {
  d.at(0, y - 1.3 * k, z - 4.75, () => parachoque(d, k));
  d.use(S.plastic, 0x17191b).at(CHAO + 0.06, y + 0.5, z + 0.6, (q) => q.box(0.08, 0.44 * k, 0.24, 0, 0, 0, 0.03).use([0.06, 1, 0, 0], 0xb9c8d0).box(0.006, 0.36 * k, 0.18, 0.043, 0, 0, 0.004).use(S.iron, 0x2a2c2f).bar([0, 0.2, 0], [0.02, 0.5, 0.2], 0.014, 6), 0.4, 0.2);
}

/** caminhão pequeno (8,4 m), uma peça só. `cor` = cabine e faixa do baú */
export function tombado(cor: number, r: R, semente: number): Tombado {
  toco();
  const C0 = CHAO;
  const raiz = new THREE.Group();
  const corpo = new THREE.Group();
  const solto = new THREE.Group();
  raiz.add(corpo, solto);
  const semear = dado(semente);
  const que = LEVA[semente % 4];
  const l = [{ z: EIXOS[0], f: true }, { z: 0 }, { z: -1.15 }];
  corpo.add(
    levels((n) => {
      const b = mudo(n);
      const c = { body: cor, trim: 0xe4e1d8, lamps: null, skins: null, bed: true };
      frame(b, { ...CHASSIS.toco.run, z0: ZB, bedZ: ZB + 0.1, rear: [0, -1.15] }, c);
      piso(b);
      eixos(b, l);
      trem(b);
      const q = new Mb(n, 0.16);
      bau(q, 0xe2dfd6, cor);
      const k = mudo(n);
      CHASSIS.toco.cab(k, c);
      if (!k.far) CHASSIS.toco.inside(k);
      estragos(k, tocoW, 1);
      const [L1, L2] = [q.build(), k.build()];
      L1.forEach((o) => chapa(o, bauBateu(), CORTE[n] * 1.3));
      L2.forEach((o) => chapa(o, cabToco, CORTE[n]));
      // o que não se deforma junto: portas e carga já nascem no lugar final
      const d = new Mb(n, 0.12);
      portas(d, 0xe2dfd6);
      return [...b.build(), ...L1, ...L2, ...d.build()];
    }, 42),
  );
  const dentro = levels((n) => { const d = new Mb(n, 0.12); carga(d, semear(), false, que); return d.build(); }, 42);
  corpo.add(dentro);
  solto.add(
    levels((n) => {
      const d = new Mb(n, 0.12);
      carga(d, semear(), true, que);
      arrancado(d, 1.65, 4.75, 1);
      return d.build();
    }, 42),
  );
  sombra(raiz);
  const viva = poeRodas(corpo, l, 0.84, 0.78, 0.38);
  const e = roda(false);
  e.rotation.z = Math.PI / 2;
  e.position.set(0, 0.6, -2.75);
  corpo.add(e);
  solto.rotation.z = Math.PI / 2;
  solto.position.set(C0, -C0, 0);
  // gira em volta da quina de fora dos pneus de baixo; deitado, quem encosta é a lateral do baú
  const pose = (a: number) => {
    corpo.rotation.z = a;
    corpo.position.set(C0 * (1 - Math.cos(a)), -C0 * Math.sin(a), 0);
  };
  pose(Math.PI / 2);
  const engates = { frente: v3(0.4, 0.72, 3.75), meio: v3(0.4, 0.72, 1.0), tras: v3(0.4, 0.72, -3.7), teto: v3(1.02, Y1 - 0.12, -1) };
  return { raiz, corpo, cavalo: corpo, carreta: corpo, solto, dentro, pose, articula: () => undefined, engates, engatesCavalo: engates, z: [ZB, 4.3], gira: girador(viva, r) };
}

/* ------------------------------ cavalo e carreta ------------------------------ */
const EIXOS_CARRETA = [{ z: -6.3 }, { z: -7.6 }, { z: -8.9 }];
const EIXOS_CAVALO = [{ z: 4.36, f: true }, { z: 0.65 }, { z: -0.65 }];
/** quinta roda do cavalo (z no referencial dele) e altura do pino */
const PINO = 0.3;
const ALTO = 1.28;
/** deitados, o cavalo soltou do pino e parou este tanto à frente */
const SOLTOU = 1.75;
function chassiCarreta(b: Mb): void {
  const [za, zd] = [ZB + 0.1, 0.55];
  // longarinas em I que afinam na frente, travessas, mesa do pino
  b.use(S.paintMatte, 0x7a2b25);
  b.both(() => {
    const perfil = [[za, 0.42], [-4.6, 0.42], [-3.4, 0.16], [zd, 0.14]] as const;
    b.surf((u, v) => { const t = u * 3; const i = Math.min(2, Math.floor(t)); const f = t - i; const z = perfil[i][0] + (perfil[i + 1][0] - perfil[i][0]) * f; const h = perfil[i][1] + (perfil[i + 1][1] - perfil[i][1]) * f; return [0.5, Y0 - 0.1 - h * v, z]; }, 24, 1, { two: 0.02 });
    b.surf((u, v) => { const t = u * 3; const i = Math.min(2, Math.floor(t)); const f = t - i; const z = perfil[i][0] + (perfil[i + 1][0] - perfil[i][0]) * f; const h = perfil[i][1] + (perfil[i + 1][1] - perfil[i][1]) * f; return [0.42 + v * 0.16, Y0 - 0.1 - h, z]; }, 24, 1, { two: 0.02 });
    // pé de apoio com sapata, manivela
    b.use(S.paintMatte, 0x2e3134).box(0.13, 0.62, 0.13, 0.78, 0.9, -2.3, 0.015).use(S.steel, 0x8f959a).box(0.09, 0.3, 0.09, 0.78, 0.5, -2.3, 0.01).use(S.iron, 0x3a3d40).box(0.3, 0.03, 0.26, 0.78, 0.36, -2.3, 0.01);
    // proteção lateral
    b.use([0.3, 0.9, 0.08, 0.05], 0xaeb3b8);
    for (const y of [0.55, 0.85]) b.box(0.03, 0.1, 2.5, 1.2, y, -4.1, 0.01);
    b.use(S.iron, CH);
    for (const z of [-5.2, -4.1, -3.0]) b.box(0.05, 0.7, 0.05, 1.17, 0.9, z, 0.008);
    b.use(S.rubber, 0x17181a).box(0.56, 0.56, 0.02, 0.92, 0.5, ZB + 0.8, 0.006);
    b.use(S.iron, CH).box(0.07, 0.6, 0.07, 0.6, 0.85, ZB + 0.08, 0.01);
  });
  b.use(S.iron, 0x3a3d40).box(1.5, 0.05, 0.08, 0, 0.78, -2.3, 0.01).bar([-0.7, 0.55, -2.3], [0.7, 1.1, -2.3], 0.02, 6);
  b.use([0.36, 0.85, 0.2, 0.2], 0x6b6e72).box(1.7, 0.02, 1.5, 0, Y0 - 0.12, 0.1, 0.006).use(S.steel, 0xa8adb0).cyl(0.045, 0.11, 'y', 0, Y0 - 0.17, 0, 16, 0.008).cyl(0.065, 0.02, 'y', 0, Y0 - 0.22, 0, 16, 0.004);
  // balões de ar, estepe no berço, caixa de ferramenta
  b.use(S.iron, 0x2a2d30);
  for (const z of [-5.5, -5.15]) b.cyl(0.13, 0.7, 'x', 0, 0.92, z, 16, 0.04);
  b.use(S.iron, CH).box(1.1, 0.04, 0.05, 0, 0.6, -3.6, 0.006).box(0.05, 0.04, 1.1, 0, 0.6, -3.6, 0.006);
  b.use(S.plastic, 0x1d1f21).box(0.34, 0.42, 0.8, 0.86, 0.95, -1.4, 0.03);
  b.fine(() => {
    b.use(S.rubber, 0x9c2a20).tube([[0.2, 1.1, 0.4], [0.26, 1.02, -2.5], [0.22, 0.95, -5.2], [0.3, 0.9, -8.9]], 0.012, 6, 6);
    b.use(S.rubber, 0x24508a).tube([[-0.2, 1.1, 0.4], [-0.26, 1.02, -2.5], [-0.22, 0.95, -5.2], [-0.3, 0.9, -8.9]], 0.012, 6, 6);
  });
  // para-choque de trás: barra, faixa refletiva, lanternas
  b.use(S.paintMatte, 0x2a2c2f).box(2.4, 0.15, 0.1, 0, 0.56, ZB - 0.02, 0.015);
  for (let i = 0; i < 8; i++) b.use(S.refl, i % 2 ? 0xe9e6da : 0xb3261e).box(0.28, 0.1, 0.012, -0.98 + i * 0.28, 0.56, ZB - 0.075, 0);
  b.use(S.paintMatte, 0x2a2c2f).box(2.4, 0.2, 0.06, 0, 1.18, ZB - 0.02, 0.012);
  b.both(() => b.light(0x8f1d15, 0.4).box(0.3, 0.11, 0.03, 0.92, 1.18, ZB - 0.06, 0.012).light(0xa8641a, 0.35).box(0.16, 0.11, 0.03, 0.64, 1.18, ZB - 0.06, 0.012));
  b.decal('plate', 0.4, 0.14, 0, 1.18, ZB - 0.055, Math.PI);
}
/** por baixo do cavalo: motor, câmbio, cardã, tanques, escapamento */
function porBaixoCavalo(b: Mb): void {
  const r = 0.52;
  b.mud = { y0: 0.3, y1: 1.2, k: 0.5 };
  b.use(S.iron, 0x54585c).cyl(0.27, 0.6, 'z', 0, 0.78, 3.25, 18, 0.05, 0.19).cyl(0.31, 0.16, 'z', 0, 0.8, 3.6, 20, 0.02);
  b.use(S.iron, 0x5f6468).bar([0, 0.74, 2.94], [0, 0.7, 1.95], 0.06, 14).bar([0, 0.7, 1.83], [0, r + 0.03, 1.1], 0.058, 14).bar([0, r + 0.03, 0.4], [0, r + 0.03, -0.2], 0.05, 12);
  b.use(S.steel, 0x83898e);
  for (const [y, z] of [[0.74, 2.92], [0.7, 1.89], [r + 0.03, 1.09], [r + 0.03, 0.39], [r + 0.03, -0.22]]) b.ball(0.08, 0, y, z, 10).cyl(0.02, 0.23, 'x', 0, y, z, 8, 0.004);
  b.use(S.iron, CH).box(0.8, 0.06, 0.1, 0, 0.78, 1.89, 0.01);
  b.use([0.5, 0.5, 0.15, 0.3], 0x3a3f45).box(0.46, 0.26, 1.0, 0, 0.56, 4.42, 0.05).box(0.36, 0.12, 0.44, 0, 0.4, 4.2, 0.04);
  b.use(S.steel, 0x9aa0a5).cyl(0.024, 0.03, 'y', 0.05, 0.33, 4.2, 8, 0.004);
  b.use(S.paintMatte, 0x1c1e20).box(0.9, 0.14, 0.14, 0, 0.62, 5.3, 0.02).box(1.7, 0.4, 0.06, 0, 0.8, 5.62, 0.02);
  // tanques cilíndricos com cinta e degrau; abafador e cano
  b.both(() => {
    b.use([0.34, 0.85, 0.16, 0.2], 0xaeb4b8).cyl(0.33, 1.35, 'z', 0.87, 0.74, 2.3, 24, 0.04);
    b.use(S.rubber, 0x1a1b1d);
    for (const z of [1.85, 2.75]) b.pipe(0.345, 0.326, 0.06, 'z', 0.87, 0.74, z, 24);
  });
  b.use([0.75, 0.5, 0.3, 0.25], 0x6f5442).tube([[0.3, 0.66, 4.0], [0.4, 0.56, 3.5], [0.62, 0.6, 3.1], [0.6, 0.66, 1.5]], 0.055, 12, 6);
  b.use(S.iron, 0x2a2d30);
  for (const z of [1.35, 1.62]) b.cyl(0.12, 0.6, 'x', -0.1, 0.9, z, 14, 0.03);
  b.mud = null;
}
/** cavalo e carreta (16,5 m esticados) tombados em L: `raiz` fica embaixo do pino, a carreta para trás (−z) e o cavalo dobrado para +x */
export function carretaTombada(cor: number, r: R, semente: number, dobra0 = 1.3): Tombado {
  const raiz = new THREE.Group();
  const corpo = new THREE.Group();
  const solto = new THREE.Group();
  const carreta = new THREE.Group();
  const cavalo = new THREE.Group();
  const giro = new THREE.Group();
  giro.add(cavalo);
  corpo.add(carreta, giro);
  raiz.add(corpo, solto);
  const semear = dado(semente);
  const que = LEVA[semente % 4];
  const BAU = [0xe2dfd6, 0xd8d3c4, 0xdedfe0][semente % 3];
  semi();
  const [C1, z1] = [CHAO, ZB];
  carreta.add(
    levels((n) => {
      semi();
      const b = mudo(n);
      piso(b);
      chassiCarreta(b);
      eixos(b, EIXOS_CARRETA, 1.2);
      const q = new Mb(n, 0.16);
      bau(q, BAU, cor);
      const L1 = q.build();
      L1.forEach((o) => chapa(o, bauBateu(), CORTE[n] * 1.5));
      const d = new Mb(n, 0.12);
      portas(d, BAU);
      return [...b.build(), ...L1, ...d.build()];
    }, 48),
  );
  const dentro = levels((n) => { semi(); const d = new Mb(n, 0.12); carga(d, semear(), false, que); return d.build(); }, 48);
  carreta.add(dentro);
  const viva = poeRodas(carreta, EIXOS_CARRETA, 1, 0.98, 0);
  const e = roda(false);
  e.rotation.z = Math.PI / 2;
  e.position.set(0, 0.74, -3.6);
  carreta.add(e);
  const C2 = cabTita.chao;
  const T = CHASSIS.tita;
  const noCavalo = () => { semi(); CHAO = C2; };
  cavalo.add(
    levels((n) => {
      noCavalo();
      const b = mudo(n);
      const c = { body: cor, trim: 0xe4e1d8, lamps: null, skins: null, bed: false };
      T.frame(b, c);
      porBaixoCavalo(b);
      eixos(b, EIXOS_CAVALO, 1.2);
      const k = mudo(n);
      T.cab(k, c);
      if (!k.far) T.inside(k);
      const L2 = k.build();
      L2.forEach((o) => chapa(o, cabTita, CORTE[n] * 1.2));
      const t = new Mb(n, 0.1);
      trinca(t, (x, y) => [x, y, 5.985 - Math.max(0, y - 2.2) * 0.12 - 0.17 * Math.abs(x) ** 3 + 0.012], [-0.55, 2.9], 1.02, 2.38, 3.1);
      return [...b.build(), ...L2, ...t.build()];
    }, 48),
  );
  poeRodas(cavalo, EIXOS_CAVALO, 1.05, 0.93, 0.42);
  // o que ficou no asfalto: a carga atrás da carreta e as peças à frente da cabine
  const soltoCav = new THREE.Group();
  solto.add(
    levels((n) => { semi(); const d = new Mb(n, 0.12); carga(d, semear(), true, que); return d.build(); }, 48),
    soltoCav,
  );
  soltoCav.add(levels((n) => { noCavalo(); const d = new Mb(n, 0.12); arrancado(d, 2.2, 6.7, 1.25); return d.build(); }, 48));
  sombra(raiz);
  solto.children[0].rotation.z = Math.PI / 2;
  solto.children[0].position.set(C1, -C1, 0);
  let [ang, dob] = [Math.PI / 2, dobra0];
  const rola = (o: THREE.Object3D, C: number, a: number) => { o.rotation.z = a; o.position.set(C * (1 - Math.cos(a)), -C * Math.sin(a), 0); };
  const arruma = () => {
    rola(carreta, C1, ang);
    // o pino da carreta e a quinta roda no chão, vistos de cima
    const pinoX = C1 * (1 - Math.cos(ang)) - ALTO * Math.sin(ang);
    rola(cavalo, C2, ang);
    const qx = C2 * (1 - Math.cos(ang)) - ALTO * Math.sin(ang);
    giro.rotation.y = dob;
    const s = Math.sin(ang) * SOLTOU * Math.min(1, Math.abs(dob) / 0.6);
    giro.position.set(pinoX - (qx * Math.cos(dob) + PINO * Math.sin(dob)) + s * 0.25, 0, -(-qx * Math.sin(dob) + PINO * Math.cos(dob)) + s);
  };
  arruma();
  soltoCav.position.copy(giro.position);
  soltoCav.rotation.y = dob;
  const deita = soltoCav.children[0];
  deita.rotation.z = Math.PI / 2;
  deita.position.set(C2, -C2, 0);
  return {
    raiz, corpo, cavalo, carreta, solto, dentro,
    pose: (a) => ((ang = a), arruma()),
    articula: (a) => ((dob = a), arruma()),
    engates: { frente: v3(0.5, 1.05, -2.6), meio: v3(0.5, 0.85, -5.6), tras: v3(0.5, 0.85, ZB + 0.3), teto: v3(1.24, 3.88, -5) },
    engatesCavalo: { frente: v3(0.42, 0.7, 5.6), meio: v3(0.43, 0.9, 1.9), tras: v3(0.4, 0.9, -1.2), teto: v3(1.2, 3.7, 3.4) },
    z: [z1, 1],
    gira: girador(viva, r),
  };
}

/** um volume solto por vez, em pé no chão, para quem carrega a carga da pista */
export function soltos(n: number, semente: number): THREE.Object3D[] {
  const r = dado(semente)();
  const que = LEVA[semente % 4];
  return Array.from({ length: n }, (_, i) => {
    const b = new Mb(0, 0.12);
    const t = r();
    if (que === 'sacos' && t < 0.8) saco(b, r, i % 5 === 1);
    else if (que === 'tambores' && t < 0.6) tambor(b, r);
    else caixote(b, 0.4 + r() * 0.26, 0.32 + r() * 0.26, 0.44 + r() * 0.4, 0.15 + r() * 0.6, r, i % 4 === 1);
    const g = new THREE.Group();
    g.add(...b.build());
    sombra(g);
    return g;
  });
}
/* ------------------------------ marcas no asfalto ------------------------------ */
/** tiras [s, lat][] com largura, cor e força, e manchas redondas: uma malha só, que some em rampa nas bordas */
export interface Marca {
  p: [number, number][];
  w: number;
  cor: number;
  k: number;
}
let mm: THREE.MeshLambertMaterial | null = null;
export function marcas(tiras: Marca[], manchas: { s: number; lat: number; r: number; cor: number; k: number; sw?: number }[], at: (s: number, lat: number) => [number, number, number]): THREE.Mesh {
  const P: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const c = new THREE.Color();
  const v = (s: number, lat: number, a: number) => { P.push(...at(s, lat)); C.push(c.r, c.g, c.b, a); return P.length / 3 - 1; };
  for (const t of tiras) {
    c.setHex(t.cor);
    const n = t.p.length;
    for (let i = 0; i < n; i++) {
      const a = t.k * Math.min(1, i / 3, (n - 1 - i) / 1.5) * (0.75 + 0.25 * Math.sin(i * 2.3));
      const [s, l] = t.p[i];
      const q = [v(s, l - t.w * 0.75, 0), v(s, l - t.w * 0.35, a), v(s, l + t.w * 0.35, a), v(s, l + t.w * 0.75, 0)];
      if (i) for (let j = 0; j < 3; j++) I.push(q[j] - 4, q[j + 1] - 4, q[j], q[j], q[j + 1] - 4, q[j + 1]);
    }
  }
  for (const m of manchas) {
    c.setHex(m.cor);
    const o = v(m.s, m.lat, m.k);
    const N = 22;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const R = m.r * (0.75 + 0.25 * Math.sin(a * 3 + m.s) + 0.12 * Math.sin(a * 7 + m.lat * 5));
      v(m.s + Math.sin(a) * R * 0.62 * (m.sw ?? 1), m.lat + Math.cos(a) * R * 0.62, m.k * 0.92);
      v(m.s + Math.sin(a) * R * (m.sw ?? 1), m.lat + Math.cos(a) * R, 0);
    }
    for (let i = 0; i < N; i++) {
      const [a, b, d, e] = [o + 1 + i * 2, o + 2 + i * 2, o + 1 + ((i + 1) % N) * 2, o + 2 + ((i + 1) % N) * 2];
      I.push(o, a, d, a, b, d, d, b, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(I);
  mm ??= new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const m = new THREE.Mesh(g, mm);
  m.userData.own = true;
  m.receiveShadow = true;
  return m;
}
