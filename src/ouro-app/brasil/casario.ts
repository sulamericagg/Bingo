/* ============================================================
 *  CASARIO — casas de cidade brasileira feitas por regra, em três níveis: vão no campo das árvores
 *  (uma chamada de desenho para todas as iguais). Frente em +z, origem no chão, no meio.
 * ============================================================ */
import type * as THREE from 'three';
import { geom, type Mb, type P2 } from '../../3d/model/mb';
import { S, type Surf } from '../../3d/model/mats';
import { door, tiles, window as janela } from '../../3d/road/buildings';

const REBOCO: Surf = [0.9, 0, 0.12, 0.05];
const TELHA = [0xa8583a, 0x9a4e34, 0xb4654a];
/** caixa de parede com barra pintada e sujeira que sobe do chão */
function corpo(b: Mb, w: number, h: number, d: number, cor: number, barra: number, x = 0, z = 0, y = 0): void {
  b.use(REBOCO, cor).box(w, h, d, x, y + h / 2 - 0.2, z, 0.02);
  if (!y) b.use(REBOCO, barra).box(w + 0.03, 0.75, d + 0.03, x, 0.3, z, 0.01);
}
/** duas águas com empena */
function duasAguas(b: Mb, w: number, d: number, h: number, sobe: number, telha: number, parede: number, x = 0, z = 0): void {
  b.at(x, 0, z, () => {
    tiles(b, w / 2 + 0.35, 0, h + sobe, d / 2 + 0.55, h - 0.12, telha, 0.42, 0.045);
    tiles(b, w / 2 + 0.35, 0, h + sobe, -d / 2 - 0.55, h - 0.12, telha, 0.42, 0.045);
    b.use(REBOCO, parede);
    const e: P2[] = [[-d / 2, h - 0.3], [d / 2, h - 0.3], [0, h + sobe - 0.12]];
    b.both(() => b.plate(e, 0.16, w / 2 - 0.1, 0, 0, 0));
    b.fine(() => b.use(S.concrete, telha).cyl(0.11, w + 0.7, 'x', 0, h + sobe + 0.02, 0, 7, 0.01));
  });
}
function vaos(b: Mb, xs: number[], y: number, z: number, w: number, h: number, cor: number): void {
  for (const x of xs) {
    if (b.far) b.use([0.3, 0.3, 0, 0], 0x3d4a52).box(w, h, 0.05, x, y, z + 0.02, 0);
    else {
      b.at(0, 0, 0.12, () => janela(b, x, y, z, w, h, cor));
      b.use(REBOCO, 0xe9e4d8).box(w + 0.26, 0.1, 0.14, x, y + h / 2 + 0.08, z + 0.05, 0.01);
    }
  }
}
function porta(b: Mb, x: number, z: number, w: number, h: number, cor: number): void {
  if (b.far) b.use(S.wood, cor).box(w, h, 0.06, x, h / 2, z + 0.02, 0);
  else b.at(0, 0, 0.12, () => door(b, x, z, w, h, cor));
}
/** muro baixo de frente com portão e calçada */
function muro(b: Mb, w: number, z: number, cor: number): void {
  b.use(S.concrete, 0xaea698).box(w + 2, 0.2, 2, 0, -0.02, z + 1, 0.02);
  if (b.far) return;
  b.use(REBOCO, cor);
  for (const s of [1, -1]) b.box(w / 2 - 1.4, 1.15, 0.16, s * (w / 4 + 0.7), 0.5, z, 0.02);
  b.use(S.iron, 0x2f3438);
  for (let i = 0; i < 9; i++) b.bar([-1.2 + i * 0.3, 0.05, z], [-1.2 + i * 0.3, 1.2, z], 0.014, 4);
  b.box(2.6, 0.04, 0.03, 0, 1.18, z, 0).box(2.6, 0.04, 0.03, 0, 0.15, z, 0);
}
function caixaDagua(b: Mb, x: number, y: number, z: number): void {
  b.use(S.plastic, 0x2f6fa8).lathe([[0, 0], [0.55, 0], [0.62, 0.72], [0.66, 0.74], [0.5, 0.9], [0, 0.95]], 'y', x, y, z, 14);
}
type Casa = (b: Mb) => void;
const terrea = (cor: number, barra: number, t: number): Casa => (b) => {
  corpo(b, 8.6, 3.1, 7, cor, barra);
  duasAguas(b, 8.6, 7, 3, 1.5, TELHA[t], cor);
  vaos(b, [-2.7, 2.7], 1.55, 3.5, 1.5, 1.15, 0xf2efe6);
  porta(b, 0.1, 3.5, 0.95, 2.15, 0x6b4630);
  // varanda
  b.use(REBOCO, 0xe9e4d8);
  b.fine(() => b.both(() => b.box(0.2, 2.6, 0.2, 4, 1.2, 5.1, 0.02)));
  tiles(b, 4.5, 3.4, 2.95, 5.5, 2.5, TELHA[t], 0.42, 0.04);
  muro(b, 9.4, 7.2, barra);
};
/** casa antiga da fronteira: porta e janelas altas direto na calçada, platibanda com friso */
const platibanda = (cor: number, friso: number): Casa => (b) => {
  corpo(b, 10, 5, 9, cor, 0x8d8578);
  b.use(REBOCO, friso).box(10.4, 0.22, 9.4, 0, 4.72, 0, 0.03).box(10.3, 0.16, 9.3, 0, 3.95, 0, 0.03);
  b.box(10.1, 0.7, 0.3, 0, 5.05, 4.4, 0.03);
  for (const x of [-4.95, 0, 4.95]) b.box(0.36, 4.9, 0.18, x, 2.3, 4.5, 0.02);
  if (!b.lo) for (const x of [-4.9, -2.45, 0, 2.45, 4.9]) b.lathe([[0.12, 5.4], [0.2, 5.5], [0.13, 5.62], [0.2, 5.8], [0, 6]], 'y', x, 0, 4.4, 10);
  vaos(b, [-3.6, -1.6, 3.6], 2.05, 4.5, 1.05, 2.3, 0xe9e4d8);
  porta(b, 1.6, 4.5, 1.25, 3.1, 0x3d5a48);
  b.use(S.concrete, 0x9a9184).box(9.4, 0.1, 8.4, 0, 4.86, -0.2, 0);
  b.use(S.concrete, 0xaea698).box(11, 0.2, 2.2, 0, -0.02, 5.6, 0.02);
};
const sobrado = (cor: number, barra: number, t: number): Casa => (b) => {
  corpo(b, 7.6, 6, 7.4, cor, barra);
  duasAguas(b, 7.6, 7.4, 5.9, 1.35, TELHA[t], cor);
  vaos(b, [-2.1, 2.1], 4.4, 3.7, 1.5, 1.2, 0xf2efe6);
  vaos(b, [-2.1], 1.5, 3.7, 1.6, 1.2, 0xf2efe6);
  // garagem e sacada
  b.use([0.5, 0.3, 0.2, 0.1], 0xb9bdbd).box(2.7, 2.3, 0.08, 1.9, 1.15, 3.72, 0);
  b.use(REBOCO, 0xe9e4d8).box(7.8, 0.18, 1.2, 0, 3.05, 4.2, 0.02);
  b.fine(() => {
    b.use(S.iron, 0x2f3438).box(7.6, 0.05, 0.05, 0, 4.05, 4.75, 0);
    for (let i = 0; i < 26; i++) b.bar([-3.75 + i * 0.3, 3.15, 4.75], [-3.75 + i * 0.3, 4.05, 4.75], 0.012, 4);
  });
  muro(b, 8.4, 7.4, barra);
};
const loja = (cor: number, faixa: number): Casa => (b) => {
  corpo(b, 11, 4.4, 10, cor, 0x7d766a);
  b.use([0.5, 0.1, 0.05, 0.1], faixa).box(11.1, 1.1, 0.25, 0, 3.75, 5.05, 0.04);
  // porta de enrolar aberta e fechada, marquise
  b.use(S.plastic, 0x171a1c).box(3.6, 2.7, 0.06, -3, 1.35, 5.01, 0);
  b.use([0.5, 0.5, 0.2, 0.2], 0x9aa1a4).box(3.6, 0.6, 0.12, -3, 2.6, 5.06, 0.02).box(3.6, 2.7, 0.08, 2.6, 1.35, 5.03, 0);
  b.fine(() => {
    for (let i = 0; i < 13; i++) b.box(3.6, 0.04, 0.05, 2.6, 0.15 + i * 0.2, 5.08, 0.01);
  });
  b.use(S.concrete, 0xb9b2a4).box(11.6, 0.16, 1.7, 0, 3.05, 5.8, 0.03).box(12, 0.2, 3, 0, -0.02, 6.4, 0.02);
  b.use(S.concrete, 0x8f887c).box(10.4, 0.1, 9.4, 0, 4.22, 0, 0);
  caixaDagua(b, 3, 4.2, -2);
};
const predio = (cor: number, det: number, andares: number, w: number): Casa => (b) => {
  const h = 3.4 + andares * 2.95;
  const d = w * 0.82;
  corpo(b, w, h, d, cor, 0x7d766a);
  const n = Math.max(3, Math.round(w / 3.1));
  for (const [ry, L, D] of [[0, w, d], [Math.PI, w, d], [Math.PI / 2, d, w], [-Math.PI / 2, d, w]])
    b.at(0, 0, 0, () => {
      const m = Math.max(2, Math.round((n * L) / w));
      for (let a = 0; a < andares; a++) {
        const y = 4.6 + a * 2.95;
        if (b.lo) b.use([0.18, 0.4, 0, 0], 0x4c5d68).box(L - 1.6, 1.15, 0.05, 0, y, D / 2 + 0.01, 0);
        else
          for (let i = 0; i < m; i++) {
            const x = ((i + 0.5) / m - 0.5) * (L - 0.8);
            b.use([0.12, 0.6, 0, 0], (i * 7 + a * 3) % 5 ? 0x4c5d68 : 0x8a8a78).box(1.5, 1.2, 0.05, x, y, D / 2 + 0.01, 0);
            b.use(S.concrete, det).box(1.75, 0.08, 0.2, x, y - 0.65, D / 2 + 0.05, 0);
          }
        b.use(S.concrete, det).box(L + 0.12, 0.16, 0.14, 0, y - 1.5, D / 2, 0);
      }
    }, 0, ry, 0);
  b.use(S.concrete, det).box(w + 0.2, 0.9, d + 0.2, 0, h - 0.1, 0, 0.03);
  b.box(w * 0.36, 2.8, d * 0.4, w * 0.1, h + 1.4, 0, 0.03);
  b.use(S.plastic, 0x1b1f22).box(w * 0.55, 2.4, 0.08, -w * 0.12, 1.3, d / 2 + 0.02, 0);
  b.use(S.concrete, 0xaea698).box(w + 3, 0.2, d + 3.4, 0, -0.02, 0, 0.02);
};
/** galpão de beira de estrada: chapa ondulada, portão de correr, arco ou duas águas */
const galpao = (cor: number, telha: number, arco: boolean): Casa => (b) => {
  const w = 15;
  const d = 19;
  const h = 5.4;
  corpo(b, w, h, d, cor, 0x857d70);
  b.use([0.6, 0.4, 0.25, 0.16], telha);
  const n = arco ? (b.far ? 5 : 10) : 2;
  const pt = (i: number): P2 => (arco ? [-Math.cos((i / n) * Math.PI) * (w / 2 + 0.4), h - 0.3 + Math.sin((i / n) * Math.PI) * 2.7] : [(i - 1) * (w / 2 + 0.4), i === 1 ? h + 1.9 : h - 0.15]);
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pt(i);
    const [x1, y1] = pt(i + 1);
    b.box(Math.hypot(x1 - x0, y1 - y0) + 0.06, 0.1, d + 0.9, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, 0, Math.atan2(y1 - y0, x1 - x0));
  }
  b.use(REBOCO, cor);
  const e: P2[] = Array.from({ length: n + 1 }, (_, i) => [pt(i)[0] * 0.95, pt(i)[1] - 0.1]);
  for (const s of [1, -1]) b.at(0, 0, (s * d) / 2 - s * 0.12, () => b.plate(e, 0.16, 0, 0, 0), 0, Math.PI / 2, 0);
  b.use(S.plastic, 0x24231f).box(5.4, 4.2, 0.08, -2.6, 2.1, d / 2 + 0.01, 0);
  b.use([0.5, 0.5, 0.25, 0.2], 0x8b8f8c).box(2.9, 4.3, 0.12, 1.9, 2.15, d / 2 + 0.08, 0.02);
  b.fine(() => {
    for (let i = 0; i < 9; i++) b.box(0.05, 4.2, 0.05, 0.6 + i * 0.32, 2.15, d / 2 + 0.16, 0);
    b.use(S.steel, 0x6f7472).box(9.6, 0.14, 0.16, -0.7, 4.45, d / 2 + 0.12, 0.02);
  });
  b.use(S.concrete, 0x9c9486).box(w + 1.5, 0.2, 6, 0, -0.03, d / 2 + 3, 0.02);
};
/** torre de igreja matriz: a do lugar inteiro, vista de longe por cima dos telhados */
export const igreja = (cor: number, det: number, torres: 1 | 2): Casa => (b) => {
  corpo(b, 13, 9, 26, cor, det, 0, -8);
  duasAguas(b, 13, 26.4, 8.8, 4.2, TELHA[1], cor, 0, -8);
  // a cumeeira da nave corre para o fundo: gira a cobertura
  const T = (x: number) => {
    corpo(b, 4.4, 17, 4.4, cor, det, x, 5.6);
    b.use(REBOCO, det).box(4.8, 0.3, 4.8, x, 9.6, 5.6, 0.04).box(4.8, 0.3, 4.8, x, 13.6, 5.6, 0.04).box(4.9, 0.4, 4.9, x, 16.8, 5.6, 0.04);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) b.at(x, 0, 5.6, () => b.use(S.plastic, 0x24211e).box(1.3, 2.4, 0.1, 0, 15, 2.18, 0), 0, ry, 0);
    b.use(S.concrete, 0x6f4a3a).lathe([[2.9, 17], [2.1, 18.4], [0.9, 21.6], [0.12, 24.4], [0, 24.5]], 'y', x, 0, 5.6, 8);
    b.use(S.iron, 0x2b2d2f).box(0.12, 1.7, 0.12, x, 25.1, 5.6, 0).box(0.9, 0.12, 0.12, x, 25.3, 5.6, 0);
  };
  if (torres === 2) (T(-5.2), T(5.2));
  else T(0);
  b.use(S.wood, 0x4a3222).box(2.4, 4.2, 0.2, 0, 2, torres === 2 ? 5.12 : 7.85, 0.02);
  if (torres === 2) {
    corpo(b, 7, 11, 1, cor, det, 0, 4.7);
    b.use([0.15, 0.4, 0, 0], 0x3f5a78).lathe([[0, 0], [1.25, 0], [1.25, 0.08], [0, 0.08]], 'z', 0, 7.6, 5.2, 20);
  }
  b.use(S.concrete, 0xaea698).box(20, 0.3, 40, 0, -0.05, -2, 0.02);
};
export const caixaAlta: Casa = (b) => {
  // reservatório da cidade: taça de concreto
  b.use(S.concrete, 0xc2bbad).lathe([[1.9, -0.4], [1.35, 6], [1.3, 18], [4.6, 22.5], [5.1, 24], [5.1, 27.6], [4.4, 28.5], [0, 29]], 'y', 0, 0, 0, b.lo ? 12 : 26);
  b.use(REBOCO, 0x2f6fa8).lathe([[5.13, 25.1], [5.13, 26.4]], 'y', 0, 0, 0, b.lo ? 12 : 26);
  b.fine(() => b.use(S.iron, 0x55585a).bar([1.6, 0, 0.3], [1.36, 18, 0.3], 0.03, 5).bar([1.6, 0, -0.3], [1.36, 18, -0.3], 0.03, 5));
};
/** as que o jogo usa, na ordem dos números de `Peca` */
export const CASAS: { id: string; f: Casa; meia: number }[] = [
  { id: 'terrea1', f: terrea(0xcdb58a, 0x7d5c46, 0), meia: 6 },
  { id: 'terrea2', f: terrea(0xa3b5ae, 0x66777a, 2), meia: 6 },
  { id: 'terrea3', f: terrea(0xdcd5c4, 0x8a5a48, 1), meia: 6 },
  { id: 'plati1', f: platibanda(0xb98d74, 0xdcd3c2), meia: 6 },
  { id: 'plati2', f: platibanda(0xcfc39c, 0xddd7c8), meia: 6 },
  { id: 'sobrado1', f: sobrado(0xc4a293, 0x7c6055, 0), meia: 5.5 },
  { id: 'sobrado2', f: sobrado(0xadb59c, 0x6b745f, 1), meia: 5.5 },
  { id: 'loja1', f: loja(0xd6cfc0, 0x8f4a3e), meia: 7 },
  { id: 'loja2', f: loja(0xc8ccc8, 0x506a80), meia: 7 },
  { id: 'predio4', f: predio(0xc6b99e, 0xd8d0c0, 4, 13), meia: 9 },
  { id: 'predio3', f: predio(0xb7aca0, 0xcfc8ba, 3, 11), meia: 8 },
  { id: 'predio6', f: predio(0xa9b0ac, 0xc9cbc4, 6, 12), meia: 8 },
  { id: 'predio9', f: predio(0xbfc3c1, 0xd2cfc7, 9, 15), meia: 10 },
  { id: 'predio14', f: predio(0xaa9a87, 0xcdc5b6, 14, 17), meia: 11 },
  { id: 'igreja1', f: igreja(0xe0dac9, 0xb99f6a, 1), meia: 9 },
  { id: 'igreja2', f: igreja(0xd8cfba, 0x9c8a78, 2), meia: 10 },
  { id: 'caixa', f: caixaAlta, meia: 6 },
  { id: 'galpao1', f: galpao(0xd6cebd, 0xa9aeac, true), meia: 9 },
  { id: 'galpao2', f: galpao(0xcac3b2, 0xa67d64, false), meia: 9 },
];
export const malhaCasa = (i: number, nivel: 0 | 1 | 2): THREE.BufferGeometry => geom(CASAS[i].f, nivel);
