/* ============================================================
 *  MARCOS — uma coisa que lembra cada cidade, na nossa versão simples, perto do trevo dela. Peças comuns
 *  (estátua, torre, locomotiva…) com medidas de tabela; nada de marca nem cópia de obra ao pé da letra.
 * ============================================================ */
import * as THREE from 'three';
import { geom, type Mb } from '../../3d/model/mb';
import { S, solidMat } from '../../3d/model/mats';

export interface Marco {
  /** letreiro: letras coloridas em base baixa · muro claro com letra de cor · letra clara em base de pedra */
  letra: 'cor' | 'muro' | 'pedra';
  cor: number;
  /** raio que o marco ocupa (m) */
  r: number;
  faz: (b: Mb) => void;
}
const PEDRA = 0xb8b1a2;
const BRONZE = 0x5d5240;
const base = (b: Mb, w: number, h: number, cor = PEDRA) => b.use(S.concrete, cor).box(w + 1.6, 0.4, w + 1.6, 0, 0.2, 0, 0.05).box(w, h, w, 0, 0.4 + h / 2, 0, 0.06);
/** gente de bronze ou de cimento: altura `h`, com o pé em y */
function gente(b: Mb, y: number, h: number, cor: number, o: { chapeu?: boolean; braco?: number; manto?: boolean; laco?: boolean; facao?: boolean } = {}): void {
  const k = h / 1.8;
  const V = (x: number, Y: number, z = 0): [number, number, number] => [x * k, y + Y * k, z * k];
  b.use([0.6, 0.35, 0.2, 0.15], cor);
  if (o.manto) b.lathe([[0.42 * k, y], [0.34 * k, y + 0.8 * k], [0.24 * k, y + 1.42 * k], [0.1 * k, y + 1.5 * k]], 'y', 0, 0, 0, 14);
  else {
    b.bar(V(0.13, 0.05), V(0.09, 0.85), 0.1 * k, 8).bar(V(-0.13, 0.05), V(-0.09, 0.85), 0.1 * k, 8);
    b.lathe([[0.2 * k, y + 0.8 * k], [0.23 * k, y + 1.3 * k], [0.1 * k, y + 1.48 * k]], 'y', 0, 0, 0, 12);
  }
  b.ball(0.125 * k, 0, y + 1.63 * k, 0, 12, 0.9, 1.1, 1);
  const a = o.braco ?? 0;
  b.bar(V(0.22, 1.38), V(0.36, 1.05 + a * 0.5, 0.12), 0.06 * k, 7).bar(V(0.36, 1.05 + a * 0.5, 0.12), V(0.4, 0.85 + a * 1.1, 0.2), 0.05 * k, 7);
  b.bar(V(-0.22, 1.38), V(-0.34, 1.05, 0.08), 0.06 * k, 7).bar(V(-0.34, 1.05, 0.08), V(-0.26, 0.85, 0.2), 0.05 * k, 7);
  if (o.chapeu) b.cyl(0.27 * k, 0.03 * k, 'y', 0, y + 1.72 * k, 0, 16, 0).cyl(0.13 * k, 0.15 * k, 'y', 0, y + 1.8 * k, 0, 12, 0.02 * k);
  if (o.laco) b.tube(Array.from({ length: 13 }, (_, i) => V(-0.3 + Math.cos(i * 0.5236) * 0.17, 0.72 + Math.sin(i * 0.5236) * 0.2, 0.2)), 0.022 * k, 6, 1, false);
  if (o.facao) b.bar(V(0.4, 0.85 + a * 1.1, 0.2), V(0.44, 1.5 + a * 1.1, 0.24), 0.02 * k, 5);
}
const locomotiva = (b: Mb) => {
  b.use(S.concrete, PEDRA).box(4, 0.5, 14, 0, 0.25, 0, 0.05);
  b.use(S.steel, 0x5e4a3c).box(0.1, 0.15, 13, 0.55, 0.57, 0, 0).box(0.1, 0.15, 13, -0.55, 0.57, 0, 0);
  b.use([0.45, 0.6, 0.2, 0.12], 0x26282a).cyl(0.85, 6, 'z', 0, 2.35, 1.3, 20, 0.04).box(2.2, 0.25, 9, 0, 1.45, 0, 0.03).cyl(0.2, 1.1, 'y', 0, 3.6, 3.6, 12, 0.02, 0.32).cyl(0.34, 0.6, 'y', 0, 3.4, 1.4, 12, 0.05).box(2.3, 2.2, 2.2, 0, 2.7, -2.9, 0.04);
  b.use([0.5, 0.3, 0.15, 0.1], 0x8f2f28).box(2.6, 0.12, 2.7, 0, 3.86, -2.9, 0.03).box(2.1, 0.5, 0.2, 0, 1.2, 4.6, 0.02);
  b.use([0.4, 0.7, 0.2, 0.1], 0x3a3d40);
  for (const x of [0.75, -0.75]) for (const z of [-3, -1.2, 0.6]) b.cyl(0.62, 0.14, 'x', x, 1.25, z, 18, 0.02);
  for (const x of [0.75, -0.75]) for (const z of [2.6, 3.8]) b.cyl(0.36, 0.14, 'x', x, 1, z, 14, 0.02);
};
const catedral = (b: Mb, cor: number, telha: number, torre: number, duas: boolean) => {
  b.use([0.85, 0, 0.1, 0.12], cor).box(9, 8, 18, 0, 4, -4, 0.05);
  b.use([0.7, 0.1, 0.1, 0.1], telha).at(0, 8, -4, () => b.plate([[-5, 0], [5, 0], [0, 4]], 18.4, 0, 0, -9.2));
  for (const x of duas ? [-3.6, 3.6] : [0]) {
    b.use([0.85, 0, 0.1, 0.12], cor).box(3.2, torre, 3.2, x, torre / 2, 5.6, 0.05);
    b.use([0.7, 0.1, 0.1, 0.1], telha).lathe([[2.3, torre], [0.12, torre + torre * 0.5], [0, torre * 1.52]], 'y', x, 0, 5.6, 4);
    b.use([0.6, 0.1, 0.05, 0.05], 0x2c3236).box(0.9, 2.2, 0.1, x, torre * 0.8, 7.22, 0);
    b.use(S.steel, 0xc9b26a).box(0.1, 1.4, 0.1, x, torre * 1.52 + 0.6, 5.6, 0).box(0.7, 0.1, 0.1, x, torre * 1.52 + 0.8, 5.6, 0);
  }
  b.use([0.6, 0.1, 0.1, 0.1], 0x5a3b28).box(1.9, 3.4, 0.2, 0, 1.7, duas ? 5.05 : 7.25, 0.02);
  b.use([0.5, 0.2, 0.05, 0.05], 0x4a6a86).cyl(1.1, 0.12, 'z', 0, 6.4, duas ? 5.05 : 7.25, 18, 0);
};
const catavento = (b: Mb) => {
  for (const [x, z, h, a] of [[0, 0, 42, 0.3], [-9, -9, 36, 1.2]]) {
    b.use([0.4, 0.1, 0.05, 0.05], 0xdfe1df).cyl(1.05, h, 'y', x, h / 2, z, 16, 0.02, 0.55).box(1.3, 1.4, 3.6, x, h + 0.4, z, 0.2).ball(0.8, x, h + 0.4, z + 2.1, 12);
    for (let i = 0; i < 3; i++) {
      const g = a + i * 2.0944;
      b.at(x, h + 0.4, z + 2.2, () => b.box(1.1, 16, 0.16, 0, 8.4, 0, 0.06), 0, 0, g);
    }
  }
};
const guindaste = (b: Mb) => {
  b.use([0.5, 0.4, 0.2, 0.12], 0x2c5fa3);
  for (const x of [-4, 4]) for (const z of [-3, 3]) b.box(0.7, 16, 0.7, x, 8, z, 0.03);
  for (const z of [-3, 3]) b.box(9, 0.8, 0.7, 0, 8, z, 0.03).box(9, 0.9, 0.8, 0, 16, z, 0.03);
  b.box(0.8, 0.8, 7, -4, 16.2, 0, 0.03).box(0.8, 0.8, 7, 4, 16.2, 0, 0.03).box(24, 1, 1.6, 5, 17, 0, 0.04).box(0.6, 8, 0.6, -1, 21, 0, 0.03).bar([-1, 25, 0], [16, 17.5, 0], 0.1, 6).bar([-1, 25, 0], [-7, 17.5, 0], 0.1, 6);
  [[0xa83a30, -2, 0, 0], [0x2f8a48, 1, 0, 0], [0xd4702a, -0.5, 1, 0], [0xd9d6cb, 12, 0, 1], [0x2c5fa3, 12, 1, 1]].forEach(([c, x, y, z]) => b.use([0.55, 0.3, 0.2, 0.12], c).box(2.4, 2.5, 6.1, x, 1.3 + y * 2.55, z * 2, 0.03));
};
const moinho = (b: Mb) => {
  b.use([0.85, 0, 0.1, 0.1], 0xe3ddcd).lathe([[4.2, 0], [3, 9], [2.7, 11]], 'y', 0, 0, 0, 8);
  b.use([0.7, 0.1, 0.1, 0.1], 0x7a4a38).lathe([[3.3, 11], [1.6, 13.4], [0, 14]], 'y', 0, 0, 0, 8);
  b.use(S.wood, 0x5a3b28);
  for (const x of [-1.6, 0, 1.6]) b.box(0.2, 7.5, 0.1, x * 0.9, 5, 3.42 - Math.abs(x) * 0.25, 0, -0.13);
  for (let i = 0; i < 4; i++) b.at(0, 10.4, 3.7, () => b.box(0.22, 7.6, 0.16, 0, 3.8, 0, 0).box(1.5, 5.6, 0.06, 0.8, 4.6, 0, 0), 0, 0, 0.4 + (i * Math.PI) / 2);
};
const pensil = (b: Mb) => {
  b.use([0.5, 0.5, 0.18, 0.1], 0x8d9496);
  for (const x of [-10, 10]) {
    for (const z of [-1.4, 1.4]) b.box(0.6, 19, 0.6, x, 9.5, z, 0.03);
    for (const y of [6, 11, 15, 18.7]) b.box(0.5, 0.5, 3, x, y, 0, 0.02);
    b.use(S.concrete, PEDRA).box(2.4, 2.4, 5, x, 1, 0, 0.05).use([0.5, 0.5, 0.18, 0.1], 0x8d9496);
  }
  b.box(38, 0.6, 3, 0, 6, 0, 0.03);
  const Y = (x: number) => (Math.abs(x) <= 10 ? 8.4 + (x / 10) ** 2 * 10.4 : 18.8 - (Math.abs(x) - 10) * 1.35);
  for (const z of [-1.4, 1.4]) {
    b.tube(Array.from({ length: 19 }, (_, i) => [-19 + i * 2.11, Y(-19 + i * 2.11), z]), 0.14, 6, 1);
    for (let x = -18; x <= 18; x += 2) if (Y(x) > 7) b.box(0.07, Y(x) - 6, 0.07, x, 6 + (Y(x) - 6) / 2, z, 0);
  }
};
const estufa = (b: Mb) => {
  b.use(S.concrete, PEDRA).box(20, 0.8, 9, 0, 0.4, 0, 0.05);
  for (const [x, r, h] of [[0, 3.8, 7.5], [-7, 2.7, 5], [7, 2.7, 5]] as const) {
    b.use([0.2, 0.4, 0.05, 0.05], 0xa9c4bd).lathe([[r, 0.8], [r, h - r * 0.7], [r * 0.78, h - r * 0.15], [r * 0.4, h + r * 0.22], [0, h + r * 0.34]], 'y', x, 0, 0, 16);
    b.use([0.4, 0.2, 0.05, 0.05], 0xe9e7df);
    for (let i = 0; i < 12; i++) b.at(x, 0, 0, () => b.bar([r + 0.04, 0.8, 0], [r + 0.04, h - r * 0.7, 0], 0.06, 5).bar([r + 0.04, h - r * 0.7, 0], [r * 0.4, h + r * 0.24, 0], 0.06, 5), 0, (i * Math.PI) / 6, 0);
  }
};
const taca = (b: Mb) => {
  b.use([0.95, 0, 0.1, 0.2], 0xa9714a).lathe([[3.4, 0], [2.2, 1.6], [1.25, 4], [1.1, 6], [1.7, 7.6], [3.3, 9], [3.9, 10.4], [3.6, 12.2], [2.4, 13.2], [0, 13.6]], 'y', 0, 0, 0, 11, 0.4);
  b.use([0.95, 0, 0.1, 0.2], 0x94603f).lathe([[2.4, 0], [1.9, 2.4], [1.3, 3.4], [0, 3.8]], 'y', -5, 0, 1, 8, 0.4);
};
const cruz = (b: Mb) => {
  base(b, 3, 1.4);
  b.use(S.wood, 0x6b4a30).box(0.9, 13, 0.9, 0, 8, 0, 0.05).box(6.4, 0.9, 0.9, 0, 11, 0, 0.05);
};
const cuia = (b: Mb) => {
  base(b, 3.4, 1.2);
  b.use([0.6, 0.1, 0.15, 0.1], 0x6b3f22).lathe([[0, 1.7], [1.5, 2], [2.4, 3.4], [2.3, 4.8], [1.5, 6.1], [1.35, 6.8], [1.6, 7.3]], 'y', 0, 0, 0, 22);
  b.use(S.steel, 0xc4c7c6).cyl(1.62, 0.35, 'y', 0, 7.3, 0, 22, 0.04).bar([0.3, 7, 0.2], [1.5, 10.4, 0.6], 0.12, 8);
  b.use([0.9, 0, 0, 0], 0x4f7a35).ball(1.4, -0.2, 7.3, 0, 14, 1, 0.45, 1);
};
const obelisco = (b: Mb, h: number, cor = 0xcac3b4) => {
  base(b, 3.2, 1.5);
  b.use(S.concrete, cor).lathe([[1.25, 1.9], [0.7, h], [0, h + 1.3]], 'y', 0, 0, 0, 4);
};
const canhoes = (b: Mb) => {
  obelisco(b, 10);
  for (const x of [-4.2, 4.2]) {
    b.use(S.wood, 0x5a3b28).box(0.5, 0.4, 2.4, x, 0.9, -0.4, 0.03);
    for (const e of [-0.6, 0.6]) b.cyl(0.75, 0.12, 'x', x + e, 0.75, 0, 16, 0.02);
    b.use([0.45, 0.6, 0.2, 0.1], 0x33373a).at(x, 1.35, 0, () => b.cyl(0.25, 3, 'z', 0, 0, 0.8, 14, 0.03, 0.17), -0.12);
  }
};
const cacau = (b: Mb) => {
  base(b, 3, 1.1);
  b.use([0.6, 0, 0.12, 0.1], 0xc98a24).lathe([[0, 1.6], [1.2, 2.3], [1.75, 4], [1.6, 5.8], [0.8, 7.4], [0.2, 8.1]], 'y', 0, 0, 0, 10);
  b.use(S.wood, 0x5a3b28).bar([0, 8, 0], [0.5, 9.1, 0], 0.18, 7);
  b.use([0.6, 0, 0.12, 0.1], 0x9b3d24).at(2.7, 0.4, 1.1, () => b.lathe([[0, 0], [0.7, 0.5], [0.95, 1.5], [0.5, 2.7], [0, 3.1]], 'y', 0, 0, 0, 10), 0, 0, -0.3);
};
const tronco = (b: Mb) => {
  b.use(S.concrete, PEDRA).cyl(4.4, 0.5, 'y', 0, 0.25, 0, 24, 0.04);
  b.use(S.wood, 0x6d5238).lathe([[2.9, 0.5], [2, 1.4], [1.75, 3], [1.8, 3.6]], 'y', 0, 0, 0, 13, 0.4);
  b.use(S.wood, 0xb08a5a).cyl(1.78, 0.08, 'y', 0, 3.6, 0, 13, 0);
  b.use([0.5, 0.6, 0.1, 0.1], 0x8a6a3a).box(1.6, 1, 0.1, 0, 2, 2, 0.02);
};
const peixe = (b: Mb, cor: number) => {
  base(b, 3, 1.2);
  b.use([0.45, 0.1, 0.1, 0.08], cor).at(0, 4.2, 0, () => {
    b.ball(1.5, 0, 0, 0, 18, 2.2, 0.95, 0.5);
    b.plate([[0, 0], [1.7, 1.5], [1.2, 0], [1.7, -1.5]], 0.2, 2.9, 0, -0.1).plate([[-1.2, 0], [1, 0], [0.4, 1.1]], 0.15, 0.2, 1.2, -0.07);
    b.use([0.4, 0.1, 0, 0], 0x1c1c1c).ball(0.17, -2.3, 0.35, 0.55, 8);
    b.use([0.5, 0, 0.1, 0.1], 0x2a2a22);
    for (const x of [-0.9, 0.2, 1.3]) b.box(0.28, 1.5, 0.1, x, 0.2, 0.68, 0.03);
  }, 0, 0, 0.35);
};
const jacare = (b: Mb) => {
  base(b, 3, 0.7);
  b.use([0.8, 0, 0.12, 0.1], 0x4f6135).at(0, 1.9, 0, () => {
    b.ball(1, 0, 0, 0, 14, 2.6, 0.7, 0.95).box(2.4, 0.35, 1, -3.2, 0.15, 0, 0.12).box(2.3, 0.25, 0.95, -3.1, -0.25, 0, 0.1).bar([2.2, 0, 0], [5.4, -0.5, 0.8], 0.42, 9);
    for (const x of [-1.4, 1.4]) for (const z of [-0.9, 0.9]) b.bar([x, -0.2, z], [x - 0.3, -0.95, z * 1.5], 0.24, 7);
    b.use([0.8, 0, 0.12, 0.1], 0x3f4d2b);
    for (let x = -1.8; x < 4; x += 0.55) b.box(0.26, 0.3, 0.4, x, 0.72 - Math.max(0, x - 1) * 0.27, Math.max(0, x - 2) * 0.25, 0.05, 0, 0, 0.7);
  });
};
const arco = (b: Mb, cor: number, telha: number) => {
  for (const x of [-6.5, 6.5]) {
    b.use([0.85, 0, 0.1, 0.1], cor).box(3, 7, 3, x, 3.5, 0, 0.05);
    b.use([0.7, 0.1, 0.1, 0.1], telha).lathe([[2.5, 7], [0.1, 10.4], [0, 10.5]], 'y', x, 0, 0, 4);
    b.use(S.wood, 0x5a3b28).box(3.1, 0.22, 3.1, x, 4.4, 0, 0).at(x, 5.7, 1.53, () => b.box(0.2, 3.2, 0.06, 0, 0, 0, 0), 0, 0, 0.8).at(x, 5.7, 1.53, () => b.box(0.2, 3.2, 0.06, 0, 0, 0, 0), 0, 0, -0.8);
  }
  b.use([0.85, 0, 0.1, 0.1], cor).box(10.2, 1.3, 1.6, 0, 6, 0, 0.05);
  b.use([0.7, 0.1, 0.1, 0.1], telha).box(10.4, 0.3, 2.3, 0, 6.8, 0, 0.04);
};
const estatua = (h: number, ped: number, cor: number, o: Parameters<typeof gente>[4]) => (b: Mb) => (base(b, h * 0.42, ped), gente(b, ped + 0.4, h, cor, o));

export const MARCOS: Record<string, Marco> = {
  // Parque Internacional: o obelisco entre as duas bandeiras; e o tradicionalista de bronze da avenida de entrada
  livramento: { letra: 'muro', cor: 0x2f6b41, r: 6, faz: (b) => {
    obelisco(b, 13);
    b.at(0, 0, 5.4, () => estatua(2.6, 1.3, BRONZE, { chapeu: true })(b));
    for (const [x, c, d] of [[4.3, 0x2f6b41, 0xcfa83a], [-4.3, 0xe6e2d6, 0x4a6fa5]]) {
      b.use(S.steel, 0x9aa0a4).cyl(0.06, 9, 'y', x, 4.6, 0, 8, 0.01);
      b.use([0.8, 0, 0, 0], c).box(2.4, 1.6, 0.03, x + 1.25, 8.1, 0, 0).use([0.8, 0, 0, 0], d);
      if (d === 0xcfa83a) b.at(x + 1.25, 8.1, 0, () => b.box(0.85, 0.85, 0.05, 0, 0, 0, 0), 0, 0, 0.785);
      else for (const y of [-0.5, -0.1, 0.3, 0.66]) b.box(2.4, 0.18, 0.05, x + 1.25, 8.1 + y, 0, 0);
    }
  } },
  rosario: { letra: 'cor', cor: 0x2f7a45, r: 4, faz: estatua(4, 1.6, BRONZE, { chapeu: true }) },
  santamaria: { letra: 'muro', cor: 0x2c5fa3, r: 7, faz: locomotiva },
  poa: { letra: 'pedra', cor: 0xa83a30, r: 5, faz: estatua(5.2, 2.4, BRONZE, { chapeu: true, laco: true }) },
  saogabriel: { letra: 'pedra', cor: 0x2f6b41, r: 6, faz: canhoes },
  santacruz: { letra: 'muro', cor: 0xa83a30, r: 12, faz: (b) => catedral(b, 0xb7ada0, 0x5d5a55, 17, true) },
  cruzalta: { letra: 'cor', cor: 0x8a3b30, r: 4, faz: cruz },
  passofundo: { letra: 'muro', cor: 0x2f6b41, r: 4, faz: cuia },
  erechim: { letra: 'muro', cor: 0x7a4a38, r: 9, faz: (b) => arco(b, 0xd8c7a0, 0x7a4a38) },
  osorio: { letra: 'cor', cor: 0x2c5fa3, r: 13, faz: catavento },
  tubarao: { letra: 'cor', cor: 0x2c5fa3, r: 7, faz: locomotiva },
  floripa: { letra: 'cor', cor: 0x2c5fa3, r: 18, faz: pensil },
  itajai: { letra: 'cor', cor: 0x2c5fa3, r: 13, faz: guindaste },
  joinville: { letra: 'muro', cor: 0x2f6b41, r: 8, faz: moinho },
  chapeco: { letra: 'cor', cor: 0x2f7a45, r: 5, faz: estatua(8, 2.4, 0x8f8a80, { chapeu: true, braco: 0.6, facao: true }) },
  portouniao: { letra: 'muro', cor: 0x7a4a38, r: 7, faz: locomotiva },
  curitiba: { letra: 'cor', cor: 0x2f7a45, r: 11, faz: estufa },
  pontagrossa: { letra: 'pedra', cor: 0xa9714a, r: 7, faz: taca },
  irati: { letra: 'muro', cor: 0x34568c, r: 6, faz: estatua(13, 3.4, 0xd9d6cb, { manto: true }) },
  beltrao: { letra: 'cor', cor: 0xa83a30, r: 5, faz: estatua(9, 3, 0xd9d6cb, { manto: true, braco: 0.35 }) },
  cascavel: { letra: 'cor', cor: 0x2f7a45, r: 12, faz: (b) => catedral(b, 0xd9d6cb, 0x6f6a63, 20, false) },
  platina: { letra: 'muro', cor: 0x34568c, r: 6, faz: (b) => (b.at(-3.4, 0, -1.5, () => cruz(b)), b.at(2.6, 0, 0.5, () => estatua(6, 2, 0xd9d6cb, { manto: true, braco: 0.35 })(b))) },
  altamira: { letra: 'cor', cor: 0x2f7a45, r: 5, faz: tronco },
  medicilandia: { letra: 'cor', cor: 0x7a4a24, r: 5, faz: cacau },
  uruara: { letra: 'muro', cor: 0x2f6b41, r: 5, faz: tronco },
  ruropolis: { letra: 'muro', cor: 0xa83a30, r: 4, faz: (b) => obelisco(b, 9) },
  itaituba: { letra: 'cor', cor: 0xc9932a, r: 5, faz: estatua(5, 1.6, 0xb8892e, { chapeu: true, braco: 0.1 }) },
  jacareacanga: { letra: 'cor', cor: 0x2f7a45, r: 6, faz: jacare },
  pacaja: { letra: 'muro', cor: 0x2f6b41, r: 4, faz: cruz },
  novorep: { letra: 'cor', cor: 0x2c5fa3, r: 5, faz: (b) => peixe(b, 0xb59a3a) },
  maraba: { letra: 'cor', cor: 0xa83a30, r: 5, faz: estatua(6, 2, BRONZE, { chapeu: true }) },
};
const feitos = new Map<string, THREE.BufferGeometry>();
export function marco3d(id: string, tier: number): THREE.Mesh | null {
  const q = MARCOS[id];
  if (!q) return null;
  let g = feitos.get(id);
  if (!g) feitos.set(id, (g = geom(q.faz, tier >= 2 ? 0 : 1)));
  return new THREE.Mesh(g, solidMat());
}
