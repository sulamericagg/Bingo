/* ============================================================
 *  TOMBADO — caminhão baú deitado do lado direito: cabine e quadro do caminhão do jogo (vehicle/kit), por baixo tudo o que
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
import type { R } from './cenario';

/** onde fica o chão (x) e a caixa: fundo, teto, traseira e frente */
export const CHAO = -1.075;
const Y0 = 1.02;
const Y1 = 3.22;
const ZB = -4.05;
const ZF = 2.36;
const W = 1.06;
const RODA = 0.42;
const EIXOS = [3.28, 0, -1.15];
const sat = (x: number) => Math.max(0, Math.min(1, x));
const ss = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** dobra de chapa: crista viva, não onda de mar */
const crista = (x: number) => 1 - 2 * Math.abs(x - Math.floor(x) - 0.5) * 2;
const morro = (x: number, y: number, z: number) => Math.sin(x * 3.1 + z * 1.7) * 0.5 + Math.sin(y * 4.3 - z * 2.9 + 1) * 0.35 + Math.sin(z * 7.1 + y * 3.7) * 0.25;

/** a deformação do tombo: devolve quanto o ponto andou (vira lasca na tinta) */
function amassa(p: THREE.Vector3): number {
  const { x, y, z } = p;
  if (y < 0.9 && z < 2.45) return 0;
  const n = morro(x, y, z);
  let dx = 0;
  let dy = 0;
  let dz = 0;
  if (z < 2.45) {
    // ---- baú ----
    const alto = ss(Y0 + 0.15, Y1, y);
    // quina de cima do lado do chão: bateu primeiro, dobra para dentro e para baixo
    const q = Math.exp(-(((x + W) / 0.75) ** 2) - ((y - Y1) / 0.7) ** 2);
    const forca = 0.45 + 0.55 * ss(-3.6, 1.9, z);
    dx += q * forca * (0.1 + 0.12 * crista(z * 1.35 + 0.2) + 0.08 * n);
    dy -= q * forca * (0.44 + 0.16 * crista(z * 1.1 + y));
    // a caixa entorta: o teto desce para o lado do chão
    dx -= 0.16 * alto * ss(-1, 1, x) * (0.6 + 0.4 * Math.sin(z * 0.7));
    // teto vincado de lado a lado em dois lugares
    if (y > Y1 - 0.35) {
      const v = Math.max(0, 1 - Math.abs(z + 1.1 + x * 0.45) / 0.42);
      const v2 = Math.max(0, 1 - Math.abs(z - 1.25 - x * 0.3) / 0.3);
      dy -= (0.3 * v + 0.17 * v2) * ss(1.25, 0.2, Math.abs(x)) + 0.05 * crista(z * 2.1 + x * 1.3) * (0.4 + 0.6 * ss(0.9, -0.9, x));
    }
    // lateral que raspou no chão: enrugada
    if (x < -0.95) dx += 0.055 * (crista(z * 1.9 + y * 0.7) + 0.5 * n + 0.6);
    // a de cima estufa e afunda em mancha grande, com dobra na diagonal
    if (x > 0.95) dx += 0.055 * n - 0.17 * Math.exp(-(((z - 0.4) / 1.1) ** 2) - ((y - 2.35) / 0.65) ** 2) - 0.05 * Math.max(0, crista(z * 0.8 + y * 1.1)) * alto;
    // frente do baú contra a cabine e canto de trás aberto
    if (z > ZF - 0.12) dz -= 0.18 * alto * (0.6 + 0.4 * n) * ss(0.6, -1, x);
    if (z < ZB + 0.5) dy += 0.09 * n * alto, (dx += 0.07 * alto * Math.sin(y * 5));
  } else {
    // ---- cabine ----
    const alto = ss(1.35, 2.55, y);
    const chao = ss(0.9, -1, x);
    dy -= alto * (0.2 + 0.34 * chao + 0.07 * crista(z * 2.3 + x * 1.1));
    dx += alto * (0.05 * ss(0.2, -1, x) - 0.1 * ss(-0.2, 1, x)) + 0.05 * n * ss(0.8, 1, Math.abs(x)) * ss(0.8, 1.2, y);
    // canto da frente que bateu: entra e enruga
    const c = Math.exp(-(((x + 1) / 0.75) ** 2) - ((z - 4.15) / 0.7) ** 2) * ss(0.4, 0.9, y);
    dz -= c * (0.42 + 0.14 * crista(y * 2.3 + x)) + 0.1 * alto * ss(3.4, 4.1, z);
    dx += c * 0.16;
  }
  p.set(Math.max(CHAO, x + dx), y + dy, z + dz);
  return Math.hypot(dx, dy, dz);
}
const _p = new THREE.Vector3();
function torce(o: THREE.Object3D): void {
  const g = (o as THREE.Mesh).geometry;
  const P = g.attributes.position as THREE.BufferAttribute;
  const m = g.attributes.aM as THREE.BufferAttribute | undefined;
  for (let i = 0; i < P.count; i++) {
    _p.fromBufferAttribute(P, i);
    const d = amassa(_p);
    P.setXYZ(i, _p.x, _p.y, _p.z);
    if (m && d > 0.03) {
      // onde a chapa dobrou a tinta lasca; do lado do chão o asfalto lixou
      if (m.getX(i) < 0.97) m.setZ(i, Math.min(1, m.getZ(i) + Math.min(0.34, d * 0.62) + (_p.x < -0.98 ? 0.16 : 0)));
    }
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

/* ------------------------------ por baixo ------------------------------ */
const FERRO = 0x3d4044;
const CH = 0x26282b;
function porBaixo(b: Mb): void {
  const r = RODA;
  // assoalho de madeira, travessas em U e longarina de apoio
  b.use(S.wood, 0x6a5643).surf((u, v) => [(v * 2 - 1) * (W - 0.02), Y0 - 0.005, ZB + 0.03 + u * (ZF - ZB - 0.06)], 26, 8, { flip: true });
  b.fine(() => { b.use(S.wood, 0x2e2620); for (let i = -4; i <= 4; i++) b.box(0.012, 0.006, ZF - ZB - 0.1, i * 0.225, Y0 - 0.009, (ZF + ZB) / 2, 0); });
  b.use(S.paintMatte, 0x34373b);
  for (let z = ZB + 0.12; z < ZF; z += b.far ? 0.92 : 0.46) b.box(2.04, 0.018, 0.07, 0, Y0 - 0.1, z, 0.004).box(2.04, 0.1, 0.014, 0, Y0 - 0.055, z, 0.003);
  b.both(() => {
    b.box(0.09, 0.08, ZF - ZB - 0.1, 0.38, 0.86, (ZF + ZB) / 2, 0.01);
    b.box(0.05, 0.14, ZF - ZB, W - 0.02, Y0 - 0.05, (ZF + ZB) / 2, 0.012);
    // grampos que prendem a caixa ao quadro
    b.fine(() => { b.use(S.steel, 0x8b9095); for (const z of [-3.4, -2.3, 0.9, 1.9]) b.box(0.05, 0.24, 0.09, 0.43, 0.8, z, 0.008).cyl(0.014, 0.3, 'y', 0.47, 0.78, z + 0.025, 6, 0.002).cyl(0.014, 0.3, 'y', 0.47, 0.78, z - 0.025, 6, 0.002); b.use(S.paintMatte, 0x34373b); });
  });
  b.mud = { y0: 0.25, y1: 1.05, k: 0.55 };
  // ---- eixos ----
  for (const z of EIXOS) {
    const f = z > 3;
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
  // ---- transmissão: câmbio, cardã com cruzeta e mancal ----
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
  const lado = (q: 1 | -1) => {
    const f = (y0: number, y1: number, nv: number) => b.surf((u, v) => [q * W, y0 + v * (y1 - y0), ZB + u * L], 34, nv, { two: 0.028, flip: q > 0 });
    b.use([0.42, 0.1, 0.07, 0.1], cor);
    f(Y0, 1.42, 2);
    f(1.86, Y1, 8);
    b.use([0.4, 0.05, 0.07, 0.1], faixa);
    f(1.42, 1.86, 3);
  };
  lado(1);
  lado(-1);
  b.use([0.4, 0.5, 0.08, 0.06], 0xc6c9c9).surf((u, v) => [(v * 2 - 1) * W, Y1, ZB + u * L], 34, 14, { two: 0.028, flip: false });
  b.use([0.42, 0.1, 0.07, 0.1], cor).surf((u, v) => [(v * 2 - 1) * W, Y0 + u * (Y1 - Y0), ZF], 10, 10, { two: 0.028, flip: true });
  // forro claro lá dentro e assoalho
  b.use(S.wood, 0x8b7355).surf((u, v) => [(v * 2 - 1) * (W - 0.05), Y0 + 0.02, ZB + 0.02 + u * (L - 0.1)], 14, 4);
  // cantoneiras, frisos e arrebites
  const al = () => b.use([0.32, 0.9, 0.12, 0.06], 0xb4b9bd);
  al();
  const linha = (a: P3, c: P3, r: number, n: number) => b.tube(Array.from({ length: n + 1 }, (_, i) => [a[0] + ((c[0] - a[0]) * i) / n, a[1] + ((c[1] - a[1]) * i) / n, a[2] + ((c[2] - a[2]) * i) / n] as P3), r, b.lo ? 5 : 7, 1);
  for (const x of [W, -W]) {
    linha([x, Y1, ZB], [x, Y1, ZF], 0.038, b.far ? 10 : 30);
    linha([x, Y0, ZB], [x, Y0, ZF], 0.034, b.far ? 10 : 30);
    for (const z of [ZB, ZF]) linha([x, Y0, z], [x, Y1, z], 0.042, 12);
  }
  for (const y of [Y0, Y1]) for (const z of [ZB, ZF]) linha([-W, y, z], [W, y, z], 0.038, 14);
  b.fine(() => {
    // friso em chapéu: sobe da chapa e volta, com o mesmo amassado dela
    const H = [0, 0.02, 0.02, 0];
    b.use([0.42, 0.1, 0.09, 0.1], cor);
    for (let i = 1; i < 15; i++) for (const q of [1, -1]) { const z = ZB + (i * L) / 15; b.surf((u, v) => [q * (W + 0.002 + H[Math.round(v * 3)]), Y0 + 0.08 + u * (Y1 - Y0 - 0.16), z + (Math.round(v * 3) / 3 - 0.5) * 0.06 * q], 10, 3, { crease: 30 }); }
    b.use([0.4, 0.5, 0.1, 0.06], 0xbcc0c1);
    for (let i = 1; i < 11; i++) { const z = ZB + (i * L) / 11; b.surf((u, v) => [(u * 2 - 1) * (W - 0.05), Y1 + 0.002 + H[Math.round(v * 3)] * 0.8, z + (Math.round(v * 3) / 3 - 0.5) * 0.06], 14, 3, { crease: 30 }); }
  });
  // faixa refletiva na barra de baixo
  for (let i = 0; i < 14; i++) for (const x of [1, -1]) b.use(S.refl, i % 2 ? 0xe9e6da : 0xb3261e).box(0.006, 0.06, 0.3, x * (W + 0.032), Y0 + 0.02, ZB + 0.3 + i * 0.45, 0);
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
  rasgo((u, v, d) => [W + 0.03 + d, 2.35 + v * 0.62, -2.9 + u * 1.7], 1);
  rasgo((u, v, d) => [-0.6 + v * 0.7, Y1 + 0.03 + d, -0.2 + u * 1.5], 4);
}
/** porta de trás: `vira` leva o ponto (largura a partir da dobradiça, altura, espessura) para o lugar */
function porta(b: Mb, cor: number, vira: (w: number, y: number, d: number) => P3): void {
  const H = Y1 - Y0 - 0.08;
  b.use([0.42, 0.1, 0.12, 0.12], cor).surf((u, v) => vira(v * 1.02, Y0 + 0.04 + u * H, 0), 14, 7, { two: 0.03 });
  b.use([0.32, 0.9, 0.16, 0.06], 0xb4b9bd);
  const L = (a: [number, number], c: [number, number], r: number, d: number) => b.tube(Array.from({ length: 9 }, (_, i) => vira(a[0] + ((c[0] - a[0]) * i) / 8, a[1] + ((c[1] - a[1]) * i) / 8, d)), r, 7, 1);
  L([0, Y0 + 0.04], [0, Y1 - 0.04], 0.028, 0);
  L([1.02, Y0 + 0.04], [1.02, Y1 - 0.04], 0.024, 0);
  L([0, Y0 + 0.04], [1.02, Y0 + 0.04], 0.024, 0);
  L([0, Y1 - 0.04], [1.02, Y1 - 0.04], 0.024, 0);
  // varões do trinco e dobradiças
  b.use(S.chrome, 0xb9bfc5);
  for (const w of [0.4, 0.78]) L([w, Y0], [w, Y1], 0.017, -0.045);
  b.fine(() => { b.use(S.iron, 0x55595d); for (const y of [1.3, 1.9, 2.5, 3.0]) L([-0.03, y], [0.2, y], 0.018, -0.03); });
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
/** a carga: `fora` = a que já está no asfalto, senão a pilha que ficou dentro do baú */
function carga(b: Mb, r: R, fora: boolean): void {
  // de pé no lado que virou chão: o +y da caixa vira o +x do caminhão
  const poe = (z: number, y: number, x: number, k: number, ab = false, tomba = 0, t = 1) =>
    b.at(x, y, z, () => b.at(0, 0, 0, () => caixote(b, (0.5 + r() * 0.22) * t, (0.4 + r() * 0.16) * t, (0.56 + r() * 0.24) * t, k, r, ab), tomba, r() * 6.28, tomba * 0.7), 0, 0, -Math.PI / 2);
  const P = -W + 0.05;
  // pilha que escorregou contra a lateral
  if (!fora) for (let i = 0; i < (b.far ? 8 : 22); i++) {
    const a = Math.floor(i / 9);
    poe(ZB + 0.45 + (i % 3) * 0.7 + r() * 0.12 + a * 0.35, Y0 + 0.36 + (Math.floor(i / 3) % 3) * 0.52 + r() * 0.06, P + a * 0.44, r() * 0.5, i > 17, a ? (r() - 0.5) * 0.5 : 0);
  }
  // na boca e pelo asfalto, cada vez mais solta
  if (!fora) return;
  const n = b.far ? 9 : 17;
  for (let i = 0; i < n; i++) {
    const q = i / n;
    const z = ZB - 0.25 - q * 4.4 - r() * 0.5;
    const y = 2.1 + (r() - 0.5) * (1.7 + q * 2.6);
    poe(z, y, CHAO + (i < 3 ? 0.06 : 0) + (i % 6 === 5 ? 0.08 : 0), 0.25 + r() * 0.75, i % 4 === 1, i % 6 === 5 ? 1.1 : 0, 0.85 + r() * 0.2);
  }
}

/* ------------------------------ cabine ------------------------------ */
function estragos(b: Mb): void {
  // para-brisa trincado: teia a partir do canto que bateu
  b.warp = tocoW;
  const vidro = (x: number, y: number): P3 => [x, y, 4.135 - (y - 1.5) * 0.37 + 0.012];
  b.use([0.25, 0, 0, 0], 0xe4eef0);
  const c: [number, number] = [-0.42, 1.98];
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.283 + Math.sin(i * 5) * 0.16;
    let R = 0.3 + 0.75 * Math.abs(Math.sin(i * 2.7 + 1));
    const px = (t: number) => c[0] + Math.cos(a + Math.sin(t * 7 + i) * 0.1) * R * t;
    const py = (t: number) => c[1] + Math.sin(a + Math.sin(t * 7 + i) * 0.1) * R * t;
    while (R > 0.05 && (Math.abs(px(1)) > 0.86 || py(1) > 2.33 || py(1) < 1.57)) R *= 0.9;
    b.tube([0, 0.3, 0.65, 1].map((t) => vidro(px(t), py(t))), 0.0045, 4, 1, false);
  }
  for (const R of [0.1, 0.19, 0.3]) for (let i = 0; i < 12; i++) if ((i * 7 + Math.round(R * 50)) % 5) {
    const p = (k: number) => { const a = ((i + k) / 12) * 6.283; const q = R * (1 + 0.16 * Math.sin((i + k) * 3.3)); return vidro(c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q); };
    b.tube([p(0), p(1)], 0.004, 4, 1, false);
  }
  b.warp = null;
  // farol do lado do chão: soquete vazio com caco
  b.use(S.rubber, 0x0b0c0d).cyl(0.13, 0.05, 'z', -0.6, 1.0, 4.2, 14, 0.01);
  b.use([0.1, 0.2, 0, 0], 0xcfdadd);
  for (let i = 0; i < 5; i++) b.at(-0.6 + Math.cos(i * 1.3) * 0.1, 1 + Math.sin(i * 1.3) * 0.1, 4.235, () => b.box(0.05, 0.06, 0.006, 0, 0, 0, 0), 0, 0, i * 1.3);
}
/** para-choque arrancado, torto no asfalto à frente da cabine */
function parachoque(b: Mb): void {
  const P = (u: number, v: number, d: number): P3 => [CHAO + 0.03 + d + 0.09 * Math.sin(u * 3.1) + 0.05 * v + 0.02 * Math.sin(u * 17), 0.35 + u * 1.95 + 0.05 * Math.sin(u * 8), 4.75 + v * 0.3 + u * u * 0.7 + 0.12 * (1 - (u * 2 - 1) ** 2)];
  b.use([0.5, 0.05, 0.4, 0.15], 0x2b2e31).surf((u, v) => P(u, v, 0), 18, 4, { two: 0.025 });
  b.use([0.4, 0.6, 0.3, 0], 0x9da2a6).tube(Array.from({ length: 10 }, (_, i) => P(i / 9, 0.1, 0.03)), 0.018, 6, 1);
}

/** roda do caminhão do jogo com aro de aço claro (a original sai na cor-chave da pintura da oficina) */
const rodas = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
function roda(dupla: boolean): THREE.Group {
  const m = truckWheel('misto', 'aco', dupla, solidMat(), RODA);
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
  return m;
}
export interface Tombado {
  /** o que se põe na estrada: pé no asfalto em y 0, frente em +z, deitado para o lado −x */
  raiz: THREE.Group;
  /** o caminhão inteiro (cabine, quadro, baú, rodas): gira na linha dos pneus do lado que caiu */
  corpo: THREE.Group;
  /** o que já saiu e fica no asfalto quando ele levanta: caixas espalhadas, para-choque, retrovisor */
  solto: THREE.Group;
  /** a pilha dentro do baú, filha do `corpo`: escorrega para o piso quando ele levanta */
  dentro: THREE.Object3D;
  /** inclinação em rad: π/2 deitado … 0 em pé nas rodas */
  pose(rad: number): void;
  /** onde o cabo engata, no referencial do `corpo` (quadro do lado de cima, na frente, no meio e atrás; e no teto) */
  engates: { frente: THREE.Vector3; meio: THREE.Vector3; tras: THREE.Vector3; teto: THREE.Vector3 };
  /** roda que ainda gira devagar */
  gira(dt: number): void;
}
/** `cor` = cabine e faixa do baú */
export function tombado(cor: number, r: R, semente: number): Tombado {
  const raiz = new THREE.Group();
  const corpo = new THREE.Group();
  const solto = new THREE.Group();
  raiz.add(corpo, solto);
  const semear = (): R => { let h = semente * 7919 + 3; return () => (h = (h * 16807) % 2147483647) / 2147483647; };
  corpo.add(
    levels((n) => {
      const b = new Mb(n, 0.16);
      const c = { body: cor, trim: 0xe4e1d8, lamps: null, skins: null, bed: true };
      frame(b, { ...CHASSIS.toco.run, z0: ZB, bedZ: ZB + 0.1, rear: [0, -1.15] }, c);
      porBaixo(b);
      bau(b, 0xe2dfd6, cor);
      CHASSIS.toco.cab(b, c);
      if (!b.far) CHASSIS.toco.inside(b);
      estragos(b);
      const l = b.build();
      l.forEach(torce);
      // o que não se deforma junto: portas, carga e para-choque já nascem no lugar final
      const d = new Mb(n, 0.12);
      porta(d, 0xe2dfd6, (w, y, e) => [Math.max(CHAO + 0.02, -W + 0.02 + 0.05 * Math.max(0, Math.sin(w * 5 + y * 3)) - e * 0.6), y + w * 0.09, ZB - 0.05 - w * 0.985]);
      porta(d, 0xe2dfd6, (w, y, e) => { const a = 0.92 + (y - 2.1) * 0.3 + w * 0.22 + 0.06 * Math.sin(y * 6 + w * 4); return [W - 0.02 - w * Math.cos(a) - e * Math.sin(a), y - 0.1 * w + 0.03 * Math.sin(w * 7), ZB - 0.05 - w * Math.sin(a) + e * Math.cos(a)]; });
      return [...l, ...d.build()];
    }, 42),
  );
  const dentro = levels((n) => { const d = new Mb(n, 0.12); carga(d, semear(), false); return d.build(); }, 42);
  corpo.add(dentro);
  // fica no chão: o mesmo referencial, já deitado
  solto.add(
    levels((n) => {
      const d = new Mb(n, 0.12);
      carga(d, semear(), true);
      parachoque(d);
      // retrovisor arrancado, no chão
      d.use(S.plastic, 0x17191b).at(CHAO + 0.06, 1.9, 5.1, (q) => q.box(0.08, 0.44, 0.24, 0, 0, 0, 0.03).use([0.06, 1, 0, 0], 0xb9c8d0).box(0.006, 0.36, 0.18, 0.043, 0, 0, 0.004).use(S.iron, 0x2a2c2f).bar([0, 0.2, 0], [0.02, 0.5, 0.2], 0.014, 6), 0.4, 0.2);
      return d.build();
    }, 42),
  );
  raiz.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  // rodas: as do lado do chão entortadas, a da frente de cima ainda rodando
  let viva: THREE.Object3D | null = null;
  for (const z of EIXOS)
    for (const q of [1, -1]) {
      const f = z > 3;
      const m = roda(!f);
      const g = new THREE.Group();
      g.position.set(q * (f ? 0.84 : 0.78), RODA, z);
      if (q < 0) m.rotation.y = Math.PI;
      if (f) g.rotation.y = 0.38;
      if (q < 0) g.rotation.z = f ? 0.2 : 0.05;
      if (f && q < 0) g.position.x += 0.07;
      const eixo = new THREE.Group();
      eixo.add(m);
      g.add(eixo);
      corpo.add(g);
      if (q > 0 && z === 0) viva = eixo;
    }
  const e = roda(false);
  e.rotation.z = Math.PI / 2;
  e.position.set(0, 0.6, -2.75);
  corpo.add(e);
  solto.rotation.z = Math.PI / 2;
  solto.position.y = -CHAO;
  // gira em volta da quina de fora dos pneus de baixo; deitado, quem encosta é a lateral do baú
  const pose = (a: number) => {
    corpo.rotation.z = a;
    corpo.position.set(CHAO * (1 - Math.cos(a)), -CHAO * Math.sin(a), 0);
  };
  pose(Math.PI / 2);
  solto.position.x = corpo.position.x;
  let v = 2.6 + r();
  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  return { raiz, corpo, solto, dentro, pose, engates: { frente: v3(0.4, 0.72, 3.75), meio: v3(0.4, 0.72, 1.0), tras: v3(0.4, 0.72, -3.7), teto: v3(1.02, Y1 - 0.12, -1) }, gira: (dt) => { if (viva && v > 0.02) (viva.rotation.x += v * dt), (v = Math.max(0.22, v - dt * 0.05)); } };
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
