/* ============================================================
 *  PEÇAS DOS ACONTECIMENTOS — máquinas, barracas, sinalização e coisas de beira de estrada, todas desenhadas aqui.
 *  Cada função devolve uma malha (uma chamada de desenho) com o pé no chão e a frente em +z.
 * ============================================================ */
import * as THREE from 'three';
import { S, solidMat, type Surf } from '../../3d/model/mats';
import { geom, type Mb, mix, type P3 } from '../../3d/model/mb';
import { alguem, type Gente, pessoa } from './gente';

export type R = () => number;
export const sorteio = (n: number): R => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
export function peca(fn: (b: Mb) => void, nivel: 0 | 1 | 2 = 0): THREE.Mesh {
  const m = new THREE.Mesh(geom(fn, nivel), solidMat());
  m.userData.own = true;
  return m;
}
const PANO: Surf = [0.9, 0, 0.05, 0.08];
export const cone = (b: Mb, x: number, z: number): void => {
  b.use(S.rubber, 0x26282a).box(0.38, 0.05, 0.38, x, 0.025, z, 0.02);
  b.use(S.plastic, 0xc4552a).lathe([[0.15, 0.05], [0.035, 0.72], [0, 0.73]], 'y', x, 0, z, b.lo ? 8 : 14);
  b.use([0.4, 0, 0, 0], 0xdcd9cc).lathe([[0.112, 0.28], [0.082, 0.44]], 'y', x, 0, z, b.lo ? 8 : 14).lathe([[0.068, 0.53], [0.052, 0.61]], 'y', x, 0, z, b.lo ? 8 : 14);
};
export function cavalete(b: Mb, x: number, z: number, ry = 0): void {
  b.at(x, 0, z, () => {
    for (const s of [1, -1]) b.use(S.wood, 0x8f8a80).bar([s * 0.8, 0, 0.3], [s * 0.8, 1.15, 0], 0.03, 5).bar([s * 0.8, 0, -0.3], [s * 0.8, 1.15, 0], 0.03, 5);
    for (const y of [0.62, 1.02]) {
      b.use([0.4, 0, 0, 0], 0xdcd9cc).box(2, 0.22, 0.04, 0, y, 0.03, 0.01);
      for (let i = 0; i < 5; i++) b.use([0.4, 0, 0, 0], 0xc4552a).box(0.2, 0.225, 0.045, -0.8 + i * 0.4, y, 0.031, 0, 0, 0, 0.5);
    }
  }, 0, ry, 0);
}
/** roda agrícola com garras */
function rodao(b: Mb, x: number, y: number, z: number, r: number, w: number): void {
  b.use(S.rubber, 0x25272a).cyl(r, w, 'x', x, y, z, b.lo ? 44 : 30, 0.06);
  b.use(S.paint, 0xb99a45).cyl(r * 0.56, w + 0.03, 'x', x, y, z, b.lo ? 36 : 24, 0.03);
  b.fine(() => {
    b.use(S.rubber, 0x25272a);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283;
      b.at(x, y + Math.sin(a) * (r + 0.02), z + Math.cos(a) * (r + 0.02), () => b.box(w * 0.95, 0.1, 0.07, 0, 0, 0, 0.01, 0, 0.35), -a + Math.PI / 2, 0, 0);
    }
  });
}
/** colheitadeira trabalhando: plataforma larga na frente, tanque de grão em cima */
export const colheitadeira = (cor: number) => (b: Mb): void => {
  b.use([0.45, 0, 0.12, 0.25], cor).loft([
    quadro(-3.7, 1.25, 1.2, 2.6), quadro(-3.2, 1.5, 1.0, 3.1), quadro(0.2, 1.55, 0.95, 3.25), quadro(1.4, 1.5, 1.0, 3.1),
  ]);
  b.use([0.5, 0.1, 0.12, 0.1], 0x8d8878).box(2.7, 0.75, 2.6, 0, 3.5, -1.4, 0.06);
  b.use([0.95, 0, 0, 0], 0xb48f4e).box(2.4, 0.3, 2.3, 0, 3.82, -1.4, 0.12);
  // cabine
  b.use(S.plastic, 0x1f2427).box(1.75, 0.2, 1.6, 0, 1.9, 2.1, 0.04);
  b.use([0.08, 0.7, 0, 0], 0x4c616b).box(1.7, 1.45, 1.55, 0, 2.72, 2.1, 0.08);
  b.use(S.paint, cor).box(1.95, 0.16, 1.9, 0, 3.52, 2.15, 0.06);
  b.both(() => {
    rodao(b, 1.75, 0.95, 1.6, 0.95, 0.72);
    rodao(b, 1.35, 0.6, -2.7, 0.6, 0.4);
  });
  // tubo de descarga recolhido
  b.use([0.45, 0, 0.1, 0.1], cor).bar([1.6, 3.2, 0.4], [1.75, 3.35, -4.6], 0.17, 8);
  // plataforma: caracol, molinete e dedos
  b.use([0.5, 0.1, 0.2, 0.3], 0x9b8a4c).box(8.4, 0.9, 0.12, 0, 0.75, 3.5, 0.02).box(8.4, 0.08, 1.2, 0, 0.28, 4, 0.01);
  b.both(() => b.box(0.1, 0.95, 1.7, 4.2, 0.7, 4.1, 0.03));
  b.use(S.steel, 0x8b8f90).cyl(0.26, 8.2, 'x', 0, 0.6, 3.95, 10, 0.02).bar([0, 0.8, 3.3], [0, 1.2, 1.6], 0.42, 6);
  b.use([0.5, 0.1, 0.1, 0.2], 0xb99a45);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.3;
    b.box(8.1, 0.05, 0.1, 0, 1.12 + Math.sin(a) * 0.5, 4.6 + Math.cos(a) * 0.5, 0.01);
    for (const x of [-4, -1.4, 1.4, 4]) b.bar([x, 1.12, 4.6], [x, 1.12 + Math.sin(a) * 0.5, 4.6 + Math.cos(a) * 0.5], 0.025, 4);
  }
};
const quadro = (z: number, w: number, y0: number, y1: number): P3[] => [[-w, y0, z], [w, y0, z], [w + 0.05, mix(y0, y1, 0.5), z], [w - 0.1, y1, z], [-w + 0.1, y1, z], [-w - 0.05, mix(y0, y1, 0.5), z]];
export const trator = (cor: number) => (b: Mb): void => {
  b.use([0.4, 0, 0.12, 0.2], cor).loft([quadro(0.2, 0.42, 0.75, 1.55), quadro(1.4, 0.4, 0.75, 1.5), quadro(2.05, 0.34, 0.75, 1.35)]);
  b.use(S.iron, 0x33373a).box(0.7, 0.5, 2.6, 0, 0.7, 0.2, 0.05).cyl(0.045, 1.1, 'y', 0.25, 1.95, 1.3, 8, 0.01);
  b.both(() => (rodao(b, 0.85, 0.85, -0.5, 0.85, 0.45), rodao(b, 0.72, 0.48, 1.55, 0.48, 0.26)));
  b.both(() => b.use([0.4, 0, 0.12, 0.2], cor).box(0.5, 0.08, 1.4, 0.8, 1.78, -0.5, 0.04));
  b.use([0.08, 0.7, 0, 0], 0x4c616b).box(1.15, 1.15, 1.25, 0, 2.05, -0.55, 0.06);
  b.use([0.4, 0, 0.12, 0.1], cor).box(1.35, 0.12, 1.5, 0, 2.7, -0.55, 0.05);
};
/** rolo compactador: tambor liso na frente, junta no meio, posto com operador e motor atrás */
export function rolo(b: Mb): void {
  const am: Surf = [0.42, 0, 0.12, 0.18], c = 0xd09a22, pt = 0x202326, n = b.lo ? 62 : 48;
  // tambor de aço gasto, com a chapa da ponta para dentro e o cubo
  b.use([0.3, 0.75, 0.1, 0.12], 0x8e9294).lathe([[0.6, -1], [0.7, -1], [0.72, -0.98], [0.72, 0.98], [0.7, 1], [0.6, 1]], 'x', 0, 0.72, 1.75, n);
  b.both(() => {
    b.use(S.iron, 0x55595c).lathe([[0, 0.93], [0.2, 0.93], [0.61, 0.9]], 'x', 0, 0.72, 1.75, n);
    b.use(S.steel, 0x3a3d40).cyl(0.17, 0.12, 'x', 0.98, 0.72, 1.75, b.lo ? 30 : 20, 0.02);
    // garfo do tambor: braço dobrado e a travessa
    b.use(am, c).box(0.12, 0.34, 2.0, 1.1, 0.9, 1.45, 0.05).box(0.1, 0.5, 0.42, 1.09, 0.72, 1.75, 0.06);
    // pneu de trás, para-lama e degrau
    rodao(b, 0.86, 0.76, -1.45, 0.76, 0.5);
    b.use(am, c).box(0.56, 0.06, 1.05, 0.86, 1.6, -1.45, 0.025).box(0.56, 0.3, 0.06, 0.86, 1.46, -0.94, 0.02);
    b.use(S.iron, pt).box(0.34, 0.04, 0.3, 0.95, 0.55, -0.3, 0.01).box(0.34, 0.04, 0.3, 0.95, 0.9, -0.3, 0.01).bar([1.1, 0.5, -0.3], [1.1, 1.2, -0.3], 0.022, 6);
    // corrimão, farol e lanterna
    b.tube([[0.86, 1.2, 0.42], [0.86, 1.95, 0.4], [0.86, 1.95, -0.25], [0.86, 1.6, -0.5]], 0.022, 7);
    b.use(S.plastic, pt).cyl(0.085, 0.09, 'z', 0.62, 1.3, 2.47, b.lo ? 26 : 16, 0.012);
    b.use([0.15, 0, 0, 0], 0xe9e6da).cyl(0.066, 0.02, 'z', 0.62, 1.3, 2.52, b.lo ? 26 : 16, 0.004);
    b.use([0.3, 0, 0, 0], 0xa3271d).box(0.14, 0.09, 0.03, 0.62, 1.2, -2.72, 0.01);
  });
  b.use(am, c).box(2.32, 0.34, 0.18, 0, 0.92, 2.5, 0.05).box(2.32, 0.4, 0.3, 0, 0.92, 0.55, 0.05);
  b.use(S.iron, pt).box(1.96, 0.1, 0.05, 0, 0.98, 2.42, 0.01).cyl(0.16, 0.62, 'y', 0, 0.86, 0.3, b.lo ? 30 : 18, 0.02);
  // chassi, capô com quina chanfrada e grade do radiador
  b.use(S.iron, 0x2b2e31).box(1.2, 0.42, 2.9, 0, 0.78, -1.15, 0.05);
  b.use(am, c).loft([quadro(-2.68, 0.6, 0.85, 1.55), quadro(-2.5, 0.68, 0.8, 1.72), quadro(-1.2, 0.7, 0.8, 1.78), quadro(-1.02, 0.68, 0.8, 1.74)]);
  b.use(S.iron, 0x17191b).box(0.96, 0.5, 0.03, 0, 1.24, -2.68, 0.01);
  b.both(() => { for (let i = 0; i < 5; i++) b.box(0.02, 0.035, 0.75, 0.685, 1.12 + i * 0.085, -1.85, 0.004); });
  b.use(S.steel, 0x4b4e50).tube([[0.36, 1.7, -1.5], [0.36, 2.2, -1.5], [0.36, 2.3, -1.62]], 0.045, 10);
  // piso, banco, coluna e volante
  b.use(S.iron, 0x33373a).box(1.7, 0.06, 1.6, 0, 1.17, -0.25, 0.01);
  b.use([0.75, 0, 0, 0.05], 0x1b1c1e).box(0.52, 0.13, 0.5, 0, 1.6, -0.62, 0.05).box(0.5, 0.52, 0.12, 0, 1.9, -0.9, 0.05, -0.12).box(0.3, 0.4, 0.3, 0, 1.36, -0.62, 0.03);
  b.use(S.plastic, pt).box(0.62, 0.5, 0.22, 0, 1.44, 0.36, 0.05).bar([0, 1.6, 0.3], [0, 1.95, 0.06], 0.035, 8);
  b.at(0, 1.97, 0.05, () => b.lathe([[0.185, 0], [0.2, 0.014], [0.215, 0], [0.2, -0.014], [0.185, 0]], 'y', 0, 0, 0, b.lo ? 40 : 26), 0.6, 0, 0);
  // capota de quatro colunas com calha e giroflex
  b.use(S.iron, pt);
  b.both(() => b.bar([0.78, 1.2, 0.42], [0.74, 2.95, 0.34], 0.036, 8).bar([0.72, 1.7, -1.05], [0.74, 2.95, -0.98], 0.036, 8));
  b.use(am, c).box(1.72, 0.07, 1.72, 0, 2.98, -0.3, 0.03).box(1.5, 0.05, 1.5, 0, 3.03, -0.3, 0.025);
  b.use([0.2, 0, 0, 0], 0xe08a1c).cyl(0.07, 0.13, 'y', 0.5, 3.12, -0.8, b.lo ? 26 : 16, 0.02);
  // quem opera: gente de verdade, sentada, com as mãos no volante
  b.at(0, 0.73, -0.62, () => pessoa(b, { camisa: 0x33507a, calca: 0x3a4152, pele: 0xa8734f, chapeu: 'capacete', colete: true, sentado: true, maoE: [0.17, 1.24, 0.6], maoD: [-0.17, 1.24, 0.6] }));
}
/** fruta e legume em monte: cor por região */
export const FEIRA: Record<string, { cor: number[]; r: number; placa: string }[]> = {
  pampa: [{ cor: [0x3f5f35, 0x4a6b3c], r: 0.17, placa: 'melancia' }, { cor: [0x5b3150, 0x4a2a48], r: 0.05, placa: 'uva' }, { cor: [0xc98b3c], r: 0.07, placa: 'laranja' }],
  araucaria: [{ cor: [0x7a4326, 0x6a3a22], r: 0.045, placa: 'pinhao' }, { cor: [0xa33b30, 0x8f352e], r: 0.065, placa: 'maca' }, { cor: [0xb98a4a], r: 0.06, placa: 'queijo' }],
  mata: [{ cor: [0xc9a83c, 0xb59a3e], r: 0.07, placa: 'banana' }, { cor: [0xc98b3c], r: 0.07, placa: 'laranja' }, { cor: [0x71813f], r: 0.1, placa: 'abacate' }],
  cerrado: [{ cor: [0xb8892f, 0xa6872f], r: 0.1, placa: 'abacaxi' }, { cor: [0xb59f3c], r: 0.045, placa: 'pequi' }, { cor: [0x3f5f35], r: 0.17, placa: 'melancia' }],
  pantanal: [{ cor: [0xc98b3c], r: 0.07, placa: 'laranja' }, { cor: [0x71813f], r: 0.09, placa: 'manga' }, { cor: [0x8a5b38], r: 0.08, placa: 'coco' }],
  caatinga: [{ cor: [0xb84f2e, 0xc79a3a], r: 0.05, placa: 'caju' }, { cor: [0x5d7a45], r: 0.12, placa: 'coco' }, { cor: [0xc07f38, 0x9a8a3c], r: 0.075, placa: 'manga' }],
  cocais: [{ cor: [0x7d5534], r: 0.06, placa: 'babacu' }, { cor: [0x8f8a4c], r: 0.09, placa: 'cupuacu' }, { cor: [0xc9a83c], r: 0.07, placa: 'banana' }],
  amazonia: [{ cor: [0x3b2733, 0x46303c], r: 0.035, placa: 'acai' }, { cor: [0x7d6a44], r: 0.09, placa: 'cupuacu' }, { cor: [0xb06a35], r: 0.045, placa: 'pupunha' }],
  lavrado: [{ cor: [0x3f5f35], r: 0.17, placa: 'melancia' }, { cor: [0xc9a83c], r: 0.07, placa: 'banana' }, { cor: [0xb8892f], r: 0.1, placa: 'abacaxi' }],
  restinga: [{ cor: [0x5d7a45, 0x6d8a4c], r: 0.12, placa: 'coco' }, { cor: [0xc9a83c], r: 0.07, placa: 'banana' }, { cor: [0xb84f2e], r: 0.05, placa: 'caju' }],
};
/** caixa de madeira cheia, inclinada para o freguês */
export function caixote(b: Mb, x: number, y: number, z: number, q: { cor: number[]; r: number }, rnd: R): void {
  b.at(x, y, z, () => {
    b.use(S.wood, 0x9a7c55).box(0.62, 0.04, 0.44, 0, 0, 0, 0);
    for (const s of [1, -1]) b.box(0.62, 0.2, 0.025, 0, 0.1, s * 0.22, 0).box(0.025, 0.2, 0.44, s * 0.31, 0.1, 0, 0);
    if (b.lo) return void b.use([0.7, 0, 0, 0], q.cor[0]).box(0.56, 0.16, 0.38, 0, 0.14, 0, 0.05);
    const nx = Math.max(2, Math.floor(0.56 / (q.r * 2)));
    const nz = Math.max(1, Math.floor(0.4 / (q.r * 2)));
    for (let i = 0; i < Math.min(nx, 7); i++) for (let j = 0; j < Math.min(nz, 5); j++) b.use([0.55, 0, 0, 0], q.cor[Math.floor(rnd() * q.cor.length)]).ball(q.r * 1.05, ((i + 0.5) / Math.min(nx, 7) - 0.5) * 0.54, 0.14 + q.r * 0.6 + rnd() * 0.03, ((j + 0.5) / Math.min(nz, 5) - 0.5) * 0.36, 6, 1, 0.92, 1);
  }, 0.22);
}
/** barraca de feira: quatro paus, lona e banca em degraus com a fruta da região; o feirante atrás */
export function barraca(b: Mb, x: number, z: number, lona: number, bio: string, rnd: R, ry = 0): void {
  b.at(x, 0, z, () => {
    b.use(S.wood, 0x6d5640);
    for (const sx of [1.7, -1.7]) for (const sz of [1.1, -1.1]) b.cyl(0.045, 2.5, 'y', sx, 1.2, sz, 6, 0.01);
    // lona com barriga e saia
    b.use(PANO, lona).surf((u, v) => [(u - 0.5) * 4, 2.75 - Math.abs(v - 0.5) * 0.9 - Math.sin(u * 9.42) ** 2 * 0.05, (v - 0.5) * 3], b.lo ? 2 : 9, b.lo ? 2 : 6, { two: 0.015, crease: 50 });
    b.box(4, 0.24, 0.015, 0, 2.2, 1.5, 0);
    b.use(S.wood, 0x8a6a48).box(3.3, 0.05, 1.2, 0, 0.74, 0.3, 0.01);
    b.use(PANO, 0xa39a86).box(3.3, 0.7, 0.03, 0, 0.36, 0.9, 0);
    const f = FEIRA[bio] ?? FEIRA.mata;
    for (let i = 0; i < 5; i++) for (const [y, zz] of [[0.8, 0.62], [0.98, 0.1]]) caixote(b, -1.3 + i * 0.66, y, zz, f[Math.floor(rnd() * f.length)], rnd);
    b.at(rnd() * 2 - 1, 0, -0.75, () => pessoa(b, alguem(rnd, { maoD: [-0.2, 1.02, 0.42] })));
  }, 0, ry, 0);
}
/** varal de rede do sertão */
export function redes(b: Mb, rnd: R): void {
  for (const x of [-3, 0, 3]) b.use(S.wood, 0x6d5640).cyl(0.06, 2.4, 'y', x, 1.1, 0, 6, 0.01);
  b.use(S.wood, 0x6d5640).bar([-3.2, 2.2, 0], [3.2, 2.2, 0], 0.04, 6);
  const C = [0x9a4a3a, 0xc2a45a, 0x4f6f86, 0x5f7a55, 0xcfc6b4, 0x8a5570, 0xb87a45];
  for (let i = 0; i < 9; i++) {
    const c = C[Math.floor(rnd() * C.length)];
    b.use(PANO, c).surf((u, v) => [-2.85 + i * 0.7 + (u - 0.5) * 0.5 + Math.sin(v * 5 + i) * 0.03, 2.2 - v * 1.35, Math.sin(u * 6.28) * 0.05 + 0.06], b.lo ? 1 : 5, b.lo ? 1 : 6, { two: 0.02, crease: 60 });
    b.use(PANO, 0xdcd6c6).box(0.5, 0.1, 0.03, -2.85 + i * 0.7, 0.86, 0.07, 0);
  }
}
/** montinho de terra de obra */
export function monte(b: Mb, x: number, z: number, r: number, cor: number, rnd: R): void {
  const f = rnd() * 6;
  b.use(S.soil, cor).surf((u, v) => {
    const a = u * 6.2832;
    const k = r * (0.12 + v) * (1 + 0.14 * Math.sin(a * 3 + f) + 0.07 * Math.sin(a * 7 + f * 2));
    return [x + Math.cos(a) * k, r * 0.62 * (1 - v) ** 1.25 + Math.sin(a * 5 + v * 7) * 0.03 * r * (1 - v) - 0.05, z - Math.sin(a) * k];
  }, b.lo ? 10 : 22, b.lo ? 3 : 7, { crease: 70 });
}
/** buggy de praia: carroceria aberta de fibra, santantônio e roda larga */
export const buggy = (cor: number) => (b: Mb): void => {
  b.use(S.paint, cor).loft([quadro(-1.6, 0.62, 0.42, 0.8), quadro(-1, 0.72, 0.32, 0.88), quadro(0.5, 0.72, 0.3, 0.74), quadro(1.3, 0.6, 0.36, 0.72), quadro(1.75, 0.42, 0.42, 0.6)]);
  b.use(S.plastic, 0x24221f).box(1.15, 0.3, 1.2, 0, 0.82, -0.35, 0.05);
  b.use([0.08, 0.7, 0, 0], 0x6f858c).box(1.2, 0.42, 0.03, 0, 1.05, 0.5, 0.01, -0.35);
  b.use(S.steel, 0xb8bcbd).tube([[-0.62, 0.7, -0.9], [-0.6, 1.5, -0.85], [0.6, 1.5, -0.85], [0.62, 0.7, -0.9]], 0.035, 6);
  b.both(() => {
    b.use(S.paint, cor).box(0.34, 0.07, 0.85, 0.8, 0.78, 1.1, 0.03).box(0.4, 0.07, 0.95, 0.82, 0.82, -1.15, 0.03);
    for (const [z, r, w] of [[1.1, 0.31, 0.24], [-1.15, 0.36, 0.34]]) b.use(S.rubber, 0x222426).cyl(r, w, 'x', 0.8, r, z, b.lo ? 10 : 20, 0.05).use(S.steel, 0xb8bcbd).cyl(r * 0.55, w + 0.03, 'x', 0.8, r, z, 10, 0.02);
    b.use([0.1, 0.4, 0, 0], 0xdedcd0).ball(0.1, 0.42, 0.66, 1.55, 8);
  });
  for (const x of [0.33, -0.33]) b.at(x, 0.32, -0.35, () => pessoa(b, { camisa: x > 0 ? 0xc7bda6 : 0x5f7f86, calca: 0x4a5560, montado: false, chapeu: x > 0 ? 'bone' : undefined, maoE: x > 0 ? [0.15, 0.95, 0.42] : undefined, maoD: x > 0 ? [-0.15, 0.95, 0.42] : undefined, alt: 0.72 }));
};
/** balsa de rio: chapa, rampas, rebocador do lado */
export function balsa(b: Mb): void {
  b.use([0.6, 0.3, 0.5, 0.2], 0x6f5a48).loft([quadro(-13, 4.6, -0.5, 0.7), quadro(-11, 5, -0.9, 0.7), quadro(11, 5, -0.9, 0.7), quadro(13, 4.6, -0.5, 0.7)]);
  b.use([0.7, 0.3, 0.4, 0.2], 0x827a6c).box(9.4, 0.06, 24, 0, 0.74, 0, 0.01);
  b.use([0.5, 0.2, 0.3, 0.1], 0xb5a14c);
  b.both(() => {
    for (let i = 0; i < 9; i++) b.cyl(0.05, 1, 'y', 4.8, 1.2, -11 + i * 2.75, 6, 0.01);
    b.box(0.06, 0.06, 22, 4.8, 1.68, 0, 0).box(0.06, 0.06, 22, 4.8, 1.25, 0, 0);
  });
  for (const s of [1, -1]) b.use([0.6, 0.3, 0.5, 0.2], 0x77695a).box(7, 0.12, 4, 0, 0.95, s * 14.4, 0.02, s * -0.18);
  b.at(7.6, 0, -2, () => {
    b.use([0.5, 0, 0.3, 0.1], 0x39556b).loft([quadro(-4.5, 1.5, -0.7, 0.8), quadro(2.5, 1.6, -0.8, 0.8), quadro(5.2, 0.5, -0.4, 1.2)]);
    b.use(S.paint, 0xd8d3c6).box(2.3, 2.1, 3.2, 0, 1.85, -1.4, 0.06).box(1.9, 1.7, 1.9, 0, 3.6, -0.8, 0.06);
    b.use([0.08, 0.7, 0, 0], 0x4c616b).box(1.95, 0.7, 1.95, 0, 3.8, -0.8, 0.02);
    b.use(S.paint, 0x8f4a3e).cyl(0.22, 1.6, 'y', 0, 3.4, -2.5, 10, 0.02);
  });
}
/** draga e caixa de lavagem de garimpo */
export function draga(b: Mb): void {
  for (const x of [-1.6, 1.6]) b.use([0.6, 0.2, 0.4, 0.3], 0x4f6a74).cyl(0.55, 7, 'z', x, 0.25, 0, 12, 0.08);
  b.use(S.wood, 0x7a6248).box(4.4, 0.1, 6, 0, 0.8, 0, 0.01);
  b.use([0.5, 0.2, 0.3, 0.3], 0x9a5a3a).box(1.4, 1, 1.9, 0, 1.4, 0.8, 0.06);
  b.use(S.iron, 0x3b3f42).cyl(0.07, 1.2, 'y', 0.4, 2.4, 0.4, 7, 0.01);
  b.use(S.wood, 0x6d5640);
  for (const x of [-1.9, 1.9]) for (const z of [-2.6, 2.6]) b.cyl(0.05, 2.4, 'y', x, 2, z, 6, 0.01);
  b.use(PANO, 0x4a6b86).surf((u, v) => [(u - 0.5) * 4.6, 3.25 - Math.sin(u * 3.14) * -0.35 - Math.sin(v * 9) * 0.04, (v - 0.5) * 6.4], 6, 6, { two: 0.015, crease: 60 });
  // calha inclinada até a margem e a mangueira
  b.use(S.wood, 0x8a6a48).box(1.1, 0.07, 6.5, 3.6, 1.5, 0.4, 0, 0.18).box(0.07, 0.4, 6.5, 4.15, 1.65, 0.4, 0, 0.18).box(0.07, 0.4, 6.5, 3.05, 1.65, 0.4, 0, 0.18);
  b.use(S.rubber, 0x2b2d2f).tube([[0.4, 1.2, 1.8], [1.4, 0.5, 4.6], [-0.6, 0.1, 7.5], [1.5, 0.3, 11]], 0.11, 7);
}
/** ponta de mastro com bandeirola: arraial e romaria */
export function estandarte(b: Mb, g: Gente): void {
  pessoa(b, g);
  b.use(S.wood, 0x8a6a48).cyl(0.022, 3, 'y', 0, 1.9, 0.36, 6, 0.005).box(1, 0.03, 0.03, 0, 3.1, 0.36, 0);
  b.use(PANO, 0x5f86a0).surf((u, v) => [(u - 0.5) * 0.95, 3.08 - v * 1.25 + (v > 0.99 ? Math.abs(u - 0.5) * 0.3 : 0), 0.37 + Math.sin(v * 4 + u * 2) * 0.05], 4, 5, { two: 0.01, crease: 60 });
  b.use(PANO, 0xcdb98a).box(0.1, 0.6, 0.02, 0, 2.5, 0.44, 0).box(0.36, 0.1, 0.02, 0, 2.62, 0.44, 0);
}
