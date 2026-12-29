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
/** varal com roupa, horta em canteiros e caixa d'água na torre: o que faz a casa ser de alguém */
function varal(b: Mb, x: number, z: number, L = 4.2, ry = 0): void {
  b.at(x, 0, z, () => {
    for (const s of [1, -1]) b.use(S.wood, 0x6d5640).box(0.09, 2.7, 0.09, (s * L) / 2, 0.65, 0, 0);
    const C = [0xe9e4d8, 0xb8483a, 0x4f7396, 0xe0b85a, 0xe9e4d8, 0x5f8a6a, 0xd98a9a];
    for (let i = 0; i < 7; i++) {
      const h = [0.75, 0.55, 0.95, 0.6, 1.15, 0.5, 0.7][i];
      b.use([0.95, 0, 0, 0], C[i]).box(L / 9.5, h, 0.025, -L / 2 + ((i + 0.7) * L) / 7.4, 1.86 - h / 2, 0, 0, i % 2 ? 0.07 : -0.05);
    }
    if (!b.far) b.use(S.iron, 0x8b8f90).bar([-L / 2, 1.88, 0], [L / 2, 1.88, 0], 0.012, 3);
  }, 0, ry);
}
function horta(b: Mb, x: number, z: number): void {
  for (let i = 0; i < 3; i++) {
    b.use(S.soil, 0x5b412c).box(0.8, 0.8, 3.4, x + i * 1.15, -0.22, z, 0);
    if (b.far) b.use(S.soil, 0x4f7a35).box(0.6, 0.3, 3.2, x + i * 1.15, 0.26, z, 0);
    else for (let k = 0; k < 7; k++) b.use([0.85, 0, 0, 0], [0x4f7a35, 0x6b8f3f, 0x7da04a][(i + k) % 3]).ball(0.24, x + i * 1.15 + (k % 2 ? 0.1 : -0.1), 0.24, z - 1.4 + k * 0.47, b.lo ? 5 : 7, 1, 0.75, 1);
  }
}
function torreAgua(b: Mb, x: number, z: number): void {
  for (const [p, q] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) b.use(S.concrete, 0xb9b2a4).box(0.16, 4.2, 0.16, x + p, 1.3, z + q, 0);
  b.box(1.5, 0.14, 1.5, x, 3.42, z, 0);
  caixaDagua(b, x, 3.48, z);
}
/** cerca do terreno: frente em z = zf com porteira aberta em x = gx, fundos em z = zf − d; mourão fincado fundo, vale em ladeira */
function terreno(b: Mb, w: number, zf: number, d: number, gx: number, cor: number, tipo: 'ripa' | 'tabua' | 'muro'): void {
  const lado = (x0: number, z0: number, x1: number, z1: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.3) return;
    b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, () => {
      const n = Math.max(1, Math.round(L / 2.4));
      if (tipo === 'muro') return void b.use(REBOCO, cor).box(L, 2.6, 0.15, 0, 0.35, 0, 0).use(S.concrete, 0xa9a294).box(L + 0.05, 0.08, 0.24, 0, 1.68, 0, 0);
      b.use(S.wood, tipo === 'ripa' ? cor : 0x6a5743);
      for (let i = 0; i <= n; i++) b.box(0.13, 2.3, 0.13, -L / 2 + (i * L) / n, 0.2, 0, 0);
      b.use(S.wood, cor);
      for (const y of tipo === 'ripa' ? [0.35, 0.95] : [0.4, 0.8, 1.2]) b.box(L, tipo === 'ripa' ? 0.07 : 0.15, 0.04, 0, y, 0.05, 0);
      if (tipo === 'ripa') {
        if (b.far) b.box(L, 0.7, 0.03, 0, 0.62, 0.08, 0);
        else for (let i = 1, k = Math.round(L / (b.lo ? 0.42 : 0.2)); i < k; i++) b.box(b.lo ? 0.2 : 0.1, 1.25, 0.025, -L / 2 + (i * L) / k, 0.55, 0.085, 0);
      }
    }, 0, Math.atan2(-(z1 - z0), x1 - x0));
  };
  const h = w / 2;
  lado(-h, zf, gx - 1.5, zf), lado(gx + 1.5, zf, h, zf), lado(h, zf, h, zf - d), lado(-h, zf - d, -h, zf), lado(h, zf - d, -h, zf - d);
  // porteira aberta para dentro e o caminho batido até a pista
  b.use(S.wood, 0x5f4a36).box(0.22, 3, 0.22, gx - 1.5, 0.4, zf, 0).box(0.22, 3, 0.22, gx + 1.5, 0.4, zf, 0);
  b.at(gx + 1.5, 0, zf, () => {
    b.use(S.wood, tipo === 'muro' ? 0x3f5a63 : 0x8a6a48);
    for (const y of b.far ? [0.7] : [0.25, 0.6, 0.95, 1.25]) b.box(2.7, b.far ? 1.1 : 0.13, 0.05, -1.35, y, 0, 0);
    b.box(0.1, 1.2, 0.07, -2.65, 0.7, 0, 0).bar([-0.1, 0.2, 0.04], [-2.6, 1.25, 0.04], 0.035, 4);
  }, 0, 1.2);
  b.use(S.soil, 0x8d6f4e).box(2.6, 0.5, 7, gx, -0.21, zf + 3, 0);
}
const terrea = (cor: number, barra: number, t: number): Casa => (b) => {
  corpo(b, 8.6, 3.1, 7, cor, barra);
  duasAguas(b, 8.6, 7, 3, 1.5, TELHA[t], cor);
  vaos(b, [-2.7, 2.7], 1.55, 3.5, 1.5, 1.15, 0xf2efe6);
  porta(b, 0.1, 3.5, 0.95, 2.15, 0x6b4630);
  // varanda
  b.use(REBOCO, 0xe9e4d8);
  b.fine(() => b.both(() => b.box(0.2, 2.6, 0.2, 4, 1.2, 5.1, 0.02)));
  tiles(b, 4.5, 3.4, 2.95, 5.5, 2.5, TELHA[t], 0.42, 0.04);
  muro(b, 11.4, 7.2, barra);
  // muro dos lados e do fundo, caminho, tanque e varal no quintal
  b.use(REBOCO, cor).both(() => b.box(0.15, 1.5, 14.6, 5.65, 0.55, 0, 0)).box(11.4, 1.5, 0.15, 0, 0.55, -7.3, 0);
  b.use(S.concrete, 0xb9b1a0).box(1.3, 0.12, 3.6, 0, 0.0, 5.4, 0);
  torreAgua(b, -4.4, -5.4);
  varal(b, 1.8, -5.6, 5);
  if (!b.far) b.use([0.85, 0, 0, 0], 0x4f7a35).ball(0.55, -3.6, 0.35, 6, b.lo ? 6 : 9, 1.4, 0.8, 0.9).ball(0.5, 3.4, 0.32, 6.1, b.lo ? 6 : 9, 1.7, 0.75, 0.8);
};
/** casa de beira de estrada com o terreno inteiro: cerca, porteira, caminho até a pista, varanda, caixa d'água, horta e varal */
const sitio = (cor: number, barra: number, t: number, tipo: 'ripa' | 'tabua' | 'muro', cerca: number): Casa => (b) => {
  corpo(b, 10, 3.1, 7.4, cor, barra);
  duasAguas(b, 10, 7.4, 3, 1.7, TELHA[t], cor);
  vaos(b, [-3.3, 3.2], 1.6, 3.7, 1.5, 1.15, 0xf2efe6);
  porta(b, 0, 3.7, 1, 2.15, 0x5c6f4a);
  for (const s of [1, -1]) b.at(0, 0, 0, () => vaos(b, [-0.6], 1.6, 5, 1.3, 1.05, 0xf2efe6), 0, (s * Math.PI) / 2);
  // varanda de ponta a ponta: piso, esteios, guarda-corpo, banco e rede
  b.use(S.concrete, 0x9c5a44).box(10.4, 0.5, 2.7, 0, -0.08, 5, 0.02);
  tiles(b, 5.35, 3.6, 2.98, 6.6, 2.42, TELHA[t], 0.42, 0.04);
  for (const x of [-4.9, -1.7, 1.7, 4.9]) b.use(S.wood, 0x6d5138).box(0.16, 2.4, 0.16, x, 1.3, 6.2, 0);
  for (const x of [-3.3, 3.3]) {
    b.use(S.wood, 0xe9e4d8).box(3.1, 0.07, 0.07, x, 1.0, 6.2, 0);
    if (!b.far) for (let i = 0; i < 9; i++) b.box(0.05, 0.75, 0.05, x - 1.4 + i * 0.35, 0.62, 6.2, 0);
  }
  b.use(S.wood, 0x7a5a3c).box(1.7, 0.08, 0.45, -3.2, 0.62, 4.3, 0).box(0.08, 0.45, 0.4, -3.9, 0.4, 4.3, 0).box(0.08, 0.45, 0.4, -2.5, 0.4, 4.3, 0);
  if (!b.far) b.use([0.95, 0, 0, 0], 0xb8483a).surf((u, v) => [1.75 + u * 3.1, 1.75 - Math.sin(u * 3.1416) * 0.85 + Math.abs(v - 0.5) * 0.35, 5 + (v - 0.5) * 0.9], 8, 4, { two: 0.02, crease: 60 });
  b.use(S.concrete, 0x8d5b48).box(0.7, 2.6, 0.7, 3.4, 4.5, -1.8, 0);
  b.use(S.concrete, 0xb9b1a0).box(1.3, 0.3, 3.8, 0, -0.1, 8.1, 0);
  // puxado de zinco com lenha
  b.at(-6.6, 0, -1.4, () => {
    for (const z of [-2, 2]) b.use(S.wood, 0x6d5640).box(0.12, 2.7, 0.12, -1.2, 1, z, 0);
    b.use([0.5, 0.45, 0.3, 0.3], 0xa3a8a6).box(3, 0.06, 4.8, 0.1, 2.5, 0, 0, 0, 0, 0.14);
    if (!b.far) for (let i = 0; i < 18; i++) b.use(S.wood, i % 3 ? 0x8a6a48 : 0x73563a).cyl(0.12, 1, 'x', 0.8, 0.1 + Math.floor(i / 6) * 0.23, -1.6 + (i % 6) * 0.26, b.lo ? 5 : 7, 0);
  });
  torreAgua(b, 7.2, -5.2);
  varal(b, -5, 9, 3.6, 0.2);
  horta(b, 5.4, 8.6);
  if (!b.far) b.use([0.85, 0, 0, 0], 0x5c8a3c).ball(0.5, -2.2, 0.3, 7.1, 7, 1.3, 0.8, 0.8).ball(0.5, 2.2, 0.3, 7.1, 7, 1.3, 0.8, 0.8);
  terreno(b, 19, 11.4, 21, 0, cerca, tipo);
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
/* ---------- casas de roça, uma família por região ---------- */
/** parede de tábua em pé com mata-junta */
function tabuado(b: Mb, w: number, h: number, d: number, y: number, cor: number, passo = 0.42): void {
  b.use([0.85, 0, 0.2, 0.1], cor).box(w, h, d, 0, y + h / 2, 0, 0.015);
  if (b.far) return;
  b.use([0.88, 0, 0.25, 0.1], (cor & 0xfefefe) >> 1 | 0x202020);
  b.fine(() => {
    for (let x = -w / 2 + passo / 2; x < w / 2; x += passo) for (const s of [1, -1]) b.box(0.05, h - 0.05, 0.03, x, y + h / 2, (s * d) / 2 + s * 0.01, 0);
    for (let z = -d / 2 + passo / 2; z < d / 2; z += passo) for (const s of [1, -1]) b.box(0.03, h - 0.05, 0.05, (s * w) / 2 + s * 0.01, y + h / 2, z, 0);
  });
}
/** cobertura de palha: grossa, com a beirada desfiada caindo */
function palha(b: Mb, w: number, d: number, h: number, sobe: number, cor = 0x8f7a4c): void {
  for (const s of [1, -1]) {
    b.use([0.98, 0, 0.2, 0], cor);
    const L = d / 2 + 0.7;
    b.surf((u, v) => [(u - 0.5) * (w + 1.2), h + sobe - v * (sobe + 0.35) + (b.lo ? 0 : Math.sin(u * 61 + v * 9) * 0.03), s * v * L], b.lo ? 2 : 26, b.lo ? 1 : 5, { two: 0.2, crease: 40, flip: s > 0 });
    b.fine(() => {
      for (let i = 0; i < 46; i++) {
        const x = (i / 45 - 0.5) * (w + 1.2);
        b.use([0.98, 0, 0.2, 0], i % 3 ? cor : 0x7a673e).box(0.13, 0.34 + (i % 5) * 0.05, 0.03, x, h - 0.42 - (i % 5) * 0.02, s * (L + 0.02), 0, s * 0.25, 0, (i % 7) * 0.05 - 0.15);
      }
    });
  }
  b.use([0.98, 0, 0.2, 0], 0x7a673e).cyl(0.2, w + 1.3, 'x', 0, h + sobe, 0, b.lo ? 5 : 9, 0.05);
}
function poste(b: Mb, x: number, z: number, y0: number, y1: number, r = 0.09, cor = 0x6d5640): void {
  b.use(S.wood, cor).cyl(r, y1 - y0, 'y', x, (y0 + y1) / 2, z, b.lo ? 5 : 8, 0.01);
}
/** Pampa: casa branca comprida, varanda em arco de madeira e galpão de tábua ao lado */
const estancia: Casa = (b) => {
  corpo(b, 17, 3.6, 8, 0xe2ddcf, 0x6f7f86);
  duasAguas(b, 17, 8, 3.5, 1.9, TELHA[1], 0xe2ddcf);
  vaos(b, [-6.6, -3.6, 3.6, 6.6], 1.75, 4, 1.1, 1.7, 0x3f5f56);
  porta(b, 0, 4, 1.3, 2.5, 0x3f5f56);
  tiles(b, 8.7, 3.9, 3.35, 6.6, 2.7, TELHA[1], 0.42, 0.04);
  for (let i = 0; i < 7; i++) poste(b, -8.2 + i * 2.73, 6.3, 0, 2.7, 0.1, 0xd8d2c3);
  b.use(S.concrete, 0x9c5a44).box(17.6, 0.24, 3, 0, 0, 5.5, 0.02);
  b.use(S.concrete, 0xb9a896).box(1.1, 2.4, 1.1, -5.4, 5.2, -1.4, 0.04);
  b.at(16.5, 0, -2, () => {
    tabuado(b, 8, 3.4, 9, 0, 0x6e5a48);
    duasAguas(b, 8, 9, 3.4, 1.7, 0x8b8f8c, 0x6e5a48);
    b.use(S.plastic, 0x1f1b17).box(3, 2.7, 0.06, 0, 1.35, 4.52, 0);
  });
  varal(b, -5, -6.5, 5);
  terreno(b, 28, 10.5, 21, 0, 0xd8d2c3, 'tabua');
};
/** Sul de colono: casa de madeira pintada, telhado bem inclinado, chaminé e lenha empilhada */
const colono = (cor: number, det: number): Casa => (b) => {
  b.use(S.concrete, 0x7f7b74).box(9.2, 0.9, 8, 0, 0.2, 0, 0.03);
  b.at(0, 0.6, 0, () => {
    tabuado(b, 9, 2.9, 7.8, 0, cor);
    tiles(b, 5.1, 0, 6.6, 4.6, 2.55, 0x7e4634, 0.42, 0.045);
    tiles(b, 5.1, 0, 6.6, -4.6, 2.55, 0x7e4634, 0.42, 0.045);
    b.use([0.85, 0, 0.2, 0.05], cor);
    b.both(() => b.plate([[-3.9, 2.8], [3.9, 2.8], [0, 6.3]], 0.16, 4.4, 0, 0, 0));
    vaos(b, [-2.8, 2.8], 1.6, 3.9, 1.2, 1.25, det);
    b.at(0, 0, 0, () => vaos(b, [0], 4.1, 4.42, 0.9, 1, det), 0, Math.PI / 2, 0);
    porta(b, 0, 3.9, 1, 2.1, det);
    b.use([0.85, 0, 0.15, 0], det).box(9.1, 0.14, 0.1, 0, 2.84, 3.95, 0.01);
    b.use(S.concrete, 0x8d5b48).box(0.8, 3, 0.8, 2.9, 6, -1.6, 0.03);
  });
  b.use(S.wood, 0x6d5640).box(2.2, 0.7, 1.6, 0, 0.2, 4.7, 0.02);
  b.fine(() => {
    for (let i = 0; i < 40; i++) b.use(S.wood, i % 3 ? 0x8a6a48 : 0x73563a).cyl(0.11, 0.9, 'z', -7.2 + (i % 10) * 0.24, 0.15 + Math.floor(i / 10) * 0.23, 0.4, 7, 0.01);
  });
  torreAgua(b, 6.3, -4.6);
  varal(b, -5.6, -5.4, 3.4, 1.2);
  horta(b, 4.6, 7.6);
  terreno(b, 17, 10.6, 18, 0, 0xe4dfd0, 'ripa');
};
/** fazenda colonial: porão de pedra, escadaria, fileira de janelas azuis */
const fazenda: Casa = (b) => {
  b.use(S.concrete, 0x7d756a).box(18, 2.2, 10, 0, 0.7, 0, 0.05);
  b.use(REBOCO, 0xe6e1d4).box(18, 4, 10, 0, 3.8, 0, 0.02);
  b.at(0, 0, 0, () => {
    tiles(b, 9.9, 0, 8.1, 6, 5.6, TELHA[0], 0.42, 0.045);
    tiles(b, 9.9, 0, 8.1, -6, 5.6, TELHA[0], 0.42, 0.045);
    b.use(REBOCO, 0xe6e1d4);
    b.both(() => b.plate([[-5, 5.7], [5, 5.7], [0, 7.95]], 0.16, 8.9, 0, 0, 0));
  });
  vaos(b, [-7.4, -4.9, -2.5, 2.5, 4.9, 7.4], 3.9, 5, 1.1, 1.9, 0x35597a);
  b.use(S.wood, 0x35597a).box(1.4, 2.7, 0.1, 0, 3.2, 5.03, 0.01);
  for (const x of [-9, 9]) b.use(S.wood, 0x35597a).box(0.28, 4, 0.28, x * 0.995, 3.8, 5, 0.01);
  b.use(S.concrete, 0x8d857a);
  for (let i = 0; i < 9; i++) b.box(2.6, 0.22, 0.4, 0, 1.7 - i * 0.21, 5.3 + i * 0.36, 0.01);
  terreno(b, 25, 12.4, 22, 0, 0xe6e1d4, 'tabua');
  torreAgua(b, 11, -5.5);
};
/** agronegócio: três silos, elevador de grão e barracão */
const silos: Casa = (b) => {
  for (const x of [-9.5, -1.6, 6.3]) {
    b.use([0.4, 0.7, 0.2, 0.15], 0xb2b7ba).lathe([[3.6, 0], [3.6, 9.6], [1, 12.1], [0.5, 12.5], [0, 12.6]], 'y', x, 0, -3, b.lo ? 12 : 28);
    b.fine(() => {
      for (let i = 0; i < 12; i++) b.lathe([[3.6, 0.6 + i * 0.75], [3.66, 0.7 + i * 0.75], [3.6, 0.8 + i * 0.75]], 'y', x, 0, -3, 28);
      b.use(S.iron, 0x6b7276).bar([x + 0.4, 0, 0.72], [x + 0.4, 9.7, 0.72], 0.04, 5).bar([x - 0.1, 0, 0.72], [x - 0.1, 9.7, 0.72], 0.04, 5);
    });
  }
  b.use([0.5, 0.5, 0.2, 0.1], 0x8f979b).box(1.3, 17, 1.3, 11.4, 8.5, -3, 0.03).bar([11.4, 16.2, -3], [-1.6, 12.6, -3], 0.22, 6).bar([11.4, 16.6, -3], [-9.5, 12.6, -3], 0.18, 6);
  b.at(-1, 0, 11, () => {
    b.use([0.6, 0.4, 0.2, 0.12], 0x9fa5a5).box(24, 5.6, 10, 0, 2.7, 0, 0.03);
    duasAguas(b, 24, 10, 5.5, 1.9, 0xa9aeac, 0x9fa5a5);
    for (const x of [-7, 0, 7]) b.use(S.plastic, 0x22241f).box(4.4, 4.2, 0.08, x, 2.1, 5.03, 0);
  });
};
/** beira de rio: casa de tábua em pernas de pau, varanda na frente, telhado de zinco ou palha */
const palafita = (cor: number, deZinco: boolean): Casa => (b) => {
  for (const x of [-3.6, -1.2, 1.2, 3.6]) for (const z of [-3, 0, 3, 5]) poste(b, x, z, -0.6, z > 4 ? 4.1 : 1.6);
  b.use(S.wood, 0x7a6248).box(8, 0.14, 8.6, 0, 1.6, 0.9, 0.01);
  b.at(0, 1.6, 0, () => {
    tabuado(b, 7.6, 2.6, 6.2, 0.05, cor);
    if (deZinco) duasAguas(b, 7.8, 9.4, 2.6, 1.5, 0x9a9f9f, cor, 0, 0.9);
    else palha(b, 7.8, 9.4, 2.75, 1.9);
    vaos(b, [-2.3, 2.3], 1.45, 3.1, 1, 1, 0xd9d2bf);
    porta(b, 0, 3.1, 0.9, 2, 0x4f6f7d);
    b.use(S.wood, 0x7a6248).box(3, 0.08, 0.08, -2.3, 0.9, 5, 0).box(3, 0.08, 0.08, 2.3, 0.9, 5, 0);
  });
  b.fine(() => {
    for (let i = 0; i < 7; i++) b.use(S.wood, 0x6d5640).box(1.1, 0.07, 0.24, 0, 1.45 - i * 0.24, 5.4 + i * 0.22, 0);
  });
};
/** sertão: taipa com o barro caindo, telha torta e a cisterna branca de placa */
const taipa = (dePalha: boolean): Casa => (b) => {
  const c = dePalha ? 0xa07a55 : 0xb58a62;
  corpo(b, 8, 2.7, 6, c, 0x8a6546);
  b.fine(() => {
    // vara à mostra onde o reboco caiu
    for (const [x, y] of [[-3, 0.9], [2.9, 1.9]]) {
      b.use(S.wood, 0x5f4a36).box(1, 0.8, 0.03, x, y, 3.03, 0);
      for (let i = 0; i < 5; i++) b.use(REBOCO, 0x8f6a48).box(0.12, 0.76, 0.05, x - 0.4 + i * 0.2, y, 3.05, 0);
    }
  });
  if (dePalha) palha(b, 8, 6.4, 2.8, 1.9);
  else duasAguas(b, 8, 6, 2.6, 1.2, TELHA[0], c);
  b.use(S.wood, 0x4f6f63).box(0.9, 2, 0.06, 0.2, 1, 3.03, 0).box(0.8, 0.8, 0.06, -1.8, 1.5, 3.03, 0);
  b.at(0, 0, 0, () => {
    tiles(b, 4.2, 3, 2.55, 5.3, 2.1, dePalha ? 0x8f7a4c : TELHA[2], 0.42, 0.04);
    for (const x of [-3.9, 0, 3.9]) poste(b, x, 5.1, -0.2, 2.15, 0.07);
  });
  if (!dePalha) b.use(REBOCO, 0xe4dfd2).lathe([[1.75, -0.4], [1.75, 1.3], [1.5, 1.6], [0.8, 1.95], [0, 2.05]], 'y', 7, 0, -0.6, b.lo ? 10 : 22);
  varal(b, -5.2, 1, 3.4, 1.45);
  terreno(b, 19, 8.6, 15, 0.2, 0x8a7358, 'tabua');
};
/** lavrado: casa redonda de barro com cone de palha de buriti */
const maloca: Casa = (b) => {
  b.use(REBOCO, 0xa98058).lathe([[4.6, -0.4], [4.6, 2.1], [4.4, 2.1]], 'y', 0, 0, 0, b.lo ? 12 : 26);
  b.use(S.plastic, 0x1f1913).box(1.2, 1.8, 0.12, 0, 0.9, 4.55, 0);
  b.use([0.98, 0, 0.2, 0], 0x8a7750).lathe([[5.9, 1.75], [5.8, 2.05], [3.2, 5], [0.5, 7.7], [0, 7.9]], 'y', 0, 0, 0, b.lo ? 12 : 30);
  b.fine(() => {
    for (let i = 0; i < 74; i++) {
      const a = (i / 74) * 6.283;
      b.use([0.98, 0, 0.2, 0], i % 3 ? 0x8a7750 : 0x72613c).box(0.36, 0.5, 0.05, Math.sin(a) * 5.86, 1.68 - (i % 4) * 0.05, Math.cos(a) * 5.86, 0, 0.3, a, 0);
    }
    b.lathe([[4.42, 3.62], [4.5, 3.6], [4.36, 3.74]], 'y', 0, 0, 0, 30).lathe([[3, 5.2], [3.08, 5.2], [2.9, 5.36]], 'y', 0, 0, 0, 30);
  });
};
/** curral de tábua com brete e embarcadouro */
const curral: Casa = (b) => {
  const lado = (x0: number, z0: number, x1: number, z1: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(L / 2.6));
    for (let i = 0; i <= n; i++) poste(b, x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, -0.6, 1.85, 0.11, 0x6a5743);
    for (const y of b.far ? [0.6, 1.4] : [0.35, 0.8, 1.25, 1.68]) b.use(S.wood, 0x7d674f).box(L, b.far ? 0.3 : 0.17, 0.05, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, 0, Math.atan2(-(z1 - z0), x1 - x0), 0);
  };
  lado(-11, -8, 11, -8);
  lado(-11, 8, 5, 8);
  lado(-11, -8, -11, 8);
  lado(11, -8, 11, 5);
  lado(0, -8, 0, 4);
  lado(5, 8, 5, 14);
  lado(7, 8, 7, 14);
  b.use(S.wood, 0x7d674f).box(2, 0.1, 5, 6, 0.75, 14.4, 0.01, -0.24, 0, 0);
  b.at(-14.5, 0, 0, () => {
    for (const x of [-2.4, 2.4]) for (const z of [-4, 0, 4]) poste(b, x, z, -0.5, 3.1, 0.12);
    b.at(0, 0, 0, () => duasAguas(b, 8.4, 5, 3, 1.1, TELHA[1], 0x7d674f), 0, Math.PI / 2, 0);
  });
};
/** beira-mar: casinha de pescador colorida e o quiosque de palha */
const pescador: Casa = (b) => {
  corpo(b, 7, 2.9, 6.4, 0x7ba0a4, 0xd9d2c0);
  duasAguas(b, 7, 6.4, 2.8, 1.3, TELHA[0], 0x7ba0a4);
  vaos(b, [-2.1, 2.1], 1.5, 3.2, 1.2, 1.1, 0xece6d8);
  porta(b, 0, 3.2, 0.95, 2.1, 0xc9a85c);
  b.at(10, 0, 1.5, () => {
    for (const x of [-2, 2]) for (const z of [-1.6, 1.6]) poste(b, x, z, -0.5, 2.6);
    palha(b, 4.4, 4, 2.6, 1.7);
    b.use(S.wood, 0x8a6a48).box(4, 1, 0.5, 0, 0.5, 1.6, 0.02);
  });
  // jangada puxada para a areia
  b.at(2, 0, 9, () => {
    b.use(S.wood, 0xa98a62);
    for (let i = 0; i < 5; i++) b.cyl(0.17, 5.4 - Math.abs(i - 2) * 0.4, 'x', 0, 0.16, (i - 2) * 0.32, 7, 0.06);
    b.use(S.wood, 0x8a6a48).bar([0.6, 0.2, 0], [0.4, 4.6, 0], 0.05, 6);
  });
  varal(b, -5.2, -1, 3.6, 1.5);
};
/** capelinha de beira de estrada */
const capela: Casa = (b) => {
  corpo(b, 5.4, 4, 8.4, 0xe6e1d4, 0x5f86a0);
  b.at(0, 0, 0, () => duasAguas(b, 8.6, 5.4, 3.9, 1.9, TELHA[0], 0xe6e1d4), 0, Math.PI / 2, 0);
  b.use(REBOCO, 0xe6e1d4);
  b.at(0, 0, 4.2, () => b.plate([[-2.75, 3.8], [2.75, 3.8], [0.55, 6], [0.55, 7.2], [-0.55, 7.2], [-0.55, 6]], 0.3, 0, 0, 0, 0), 0, Math.PI / 2, 0);
  b.use(S.wood, 0x5f86a0).box(1.3, 2.4, 0.08, 0, 1.2, 4.38, 0.01);
  b.use(S.iron, 0x3a3d3f).box(0.08, 1, 0.08, 0, 7.6, 4.2, 0).box(0.55, 0.08, 0.08, 0, 7.75, 4.2, 0);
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
  { id: 'estancia', f: estancia, meia: 21 },
  { id: 'colono1', f: colono(0x8fa39a, 0xd9d2c0), meia: 8 },
  { id: 'colono2', f: colono(0xb59a72, 0x6b4a38), meia: 8 },
  { id: 'fazenda', f: fazenda, meia: 11 },
  { id: 'silos', f: silos, meia: 15 },
  { id: 'palafita1', f: palafita(0x7f9a94, true), meia: 6 },
  { id: 'palafita2', f: palafita(0x8d7355, false), meia: 6 },
  { id: 'taipa1', f: taipa(false), meia: 9 },
  { id: 'taipa2', f: taipa(true), meia: 7 },
  { id: 'maloca', f: maloca, meia: 7 },
  { id: 'curral', f: curral, meia: 18 },
  { id: 'pescador', f: pescador, meia: 13 },
  { id: 'capela', f: capela, meia: 5 },
  { id: 'sitio1', f: sitio(0xd9c48e, 0x7f5a3c, 0, 'ripa', 0xe9e4d8), meia: 11 },
  { id: 'sitio2', f: sitio(0x9fbcc0, 0x4f6f7d, 2, 'tabua', 0x8a6a48), meia: 11 },
  { id: 'sitio3', f: sitio(0xe2b8a0, 0x8a4f3c, 1, 'muro', 0xd2c6ae), meia: 11 },
];
export const malhaCasa = (i: number, nivel: 0 | 1 | 2): THREE.BufferGeometry => geom(CASAS[i].f, nivel);
