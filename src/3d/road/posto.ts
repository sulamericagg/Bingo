/* ============================================================
 *  BEIRA DE ESTRADA — loja do posto com o interior à vista, lanchonete de varanda, borracharia aberta e praça de pedágio.
 *  Origem no chão, no meio; frente em +z (para a pista). O alicerce desce 0,9 m: o pátio do posto acompanha a ladeira.
 * ============================================================ */
import * as THREE from 'three';
import { S, type Surf } from '../model/mats';
import { type Mb, part } from '../model/mb';
import { cone } from './patio';
import { css, encarde, escreve, Painel } from './painel';

const REBOCO: Surf = [0.9, 0, 0.12, 0.05];
const esc = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const rnd = (i: number) => Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
const COR = [0xc4281c, 0xf0bd1c, 0x2a5f9e, 0x2f8a3c, 0xe0721c, 0xf1ece0, 0x7a3f8a];

/** prateleira cheia: fileiras de embalagem */
function prateleira(b: Mb, x: number, y: number, z: number, w: number, n: number, k: number, passo = 0.42): void {
  for (let r = 0; r < n; r++) {
    b.use(S.steel, 0xb9bdbd).box(w, 0.04, 0.4, x, y + r * passo, z, 0);
    const m = b.far ? 1 : b.lo ? 5 : Math.round(w / 0.17);
    for (let i = 0; i < m; i++) b.use([0.45, 0, 0, 0], COR[Math.floor(rnd(i * 3 + r * 7 + k) * 7)]).box((w / m) * 0.8, 0.2 + rnd(i + r + k) * 0.12, 0.24, x - w / 2 + ((i + 0.5) * w) / m, y + r * passo + 0.16, z + 0.05, 0);
  }
}
function mesa(b: Mb, x: number, z: number, y: number, guarda: number): void {
  b.at(x, y, z, () => {
    b.use(S.plastic, guarda || 0xf1ece0).box(0.95, 0.05, 0.95, 0, 0.74, 0, 0).box(0.09, 0.74, 0.09, 0, 0.37, 0, 0).box(0.6, 0.04, 0.6, 0, 0.02, 0, 0);
    if (b.far) return;
    for (const [q, r, g] of [[0.85, 0, 0], [-0.85, 0, Math.PI], [0, 0.85, -Math.PI / 2], [0, -0.85, Math.PI / 2]] as const)
      b.at(q, 0, r, () => {
        b.use(S.plastic, guarda || 0xf1ece0).box(0.42, 0.04, 0.42, 0, 0.44, 0, 0).box(0.04, 0.45, 0.42, 0.2, 0.68, 0, 0, 0, 0, -0.1);
        if (!b.lo) for (const a of [0.17, -0.17]) for (const c of [0.17, -0.17]) b.box(0.04, 0.44, 0.04, a, 0.22, c, 0);
        else b.box(0.3, 0.42, 0.3, 0, 0.21, 0, 0);
      }, 0, g);
  });
}
/** loja de conveniência: vitrine de ponta a ponta com gôndola, geladeira acesa e caixa; banheiros na ponta */
export function conveniencia(cor: number, nome: string): THREE.Group {
  const g = part((b) => {
    b.mud = { y0: -0.1, y1: 0.7, k: 0.5 };
    b.use(S.concrete, 0xb7b1a4).box(17.4, 1.2, 10.6, 0, -0.42, 0.9, b.lo ? 0 : 0.03);
    // casco: fundo, lados, teto; a frente é vidro
    b.use(REBOCO, 0xe9e4d8).box(16, 3.6, 0.2, 0, 1.95, -3.9, 0).box(0.2, 3.6, 7.8, -7.9, 1.95, 0, 0).box(0.2, 3.6, 7.8, 4.1, 1.95, 0, 0).box(0.2, 3.6, 7.8, 7.9, 1.95, 0, 0).box(3.9, 3.6, 0.2, 6, 1.95, 3.8, 0);
    b.mud = null;
    b.use(S.concrete, 0xcfc9bb).box(16.3, 0.2, 8.2, 0, 3.8, 0, 0);
    b.use([0.35, 0, 0, 0], 0xd9d3c4).box(11.8, 0.03, 7.6, -1.9, 0.2, 0, 0);
    // geladeiras acesas no fundo
    for (let i = 0; i < 6; i++) {
      const x = -7 + i * 1.75;
      b.light(0xdff0ff, 0.6).box(1.6, 2.1, 0.05, x, 1.35, -3.6, 0);
      if (!b.far) prateleira(b, x, 0.5, -3.35, 1.45, 4, i * 11, 0.46);
      b.use(S.plastic, 0x24282b).box(0.08, 2.3, 0.5, x + 0.86, 1.35, -3.4, 0).box(1.75, 0.34, 0.55, x, 2.6, -3.4, 0);
    }
    if (!b.far) {
      // duas gôndolas e o balcão do caixa
      for (const x of [-5.4, -2.2]) {
        b.use(S.plastic, 0xd6d3ca).box(2.5, 1.4, 0.08, x, 0.95, 0.1, 0);
        prateleira(b, x, 0.35, 0.35, 2.4, 3, x * 5);
      }
      b.use(S.wood, 0x9a7446).box(2.6, 1, 0.7, 2.2, 0.72, 0.4, 0);
      b.use(S.plastic, 0x24282b).box(0.5, 0.4, 0.4, 1.7, 1.42, 0.4, 0);
      b.light(0xffe6b8, 0.8).box(0.6, 0.45, 0.5, 2.8, 1.46, 0.4, 0);
    }
    for (const x of [-5.4, -1.9, 1.6]) b.light(0xfff4dc, 0.95).box(2.4, 0.05, 0.3, x, 3.6, 0.6, 0);
    // vidro, montantes e porta
    b.glass(0xbcd6da, 0.16).box(11.8, 2.75, 0.03, -1.9, 1.6, 3.8, 0);
    b.use(S.paint, 0x2b3034);
    for (let i = 0; i <= 6; i++) b.box(0.08, 2.9, 0.12, -7.8 + i * 1.97, 1.62, 3.82, 0);
    b.box(11.9, 0.1, 0.12, -1.9, 3.02, 3.82, 0).box(11.9, 0.34, 0.12, -1.9, 0.34, 3.82, 0);
    b.use(S.steel, 0xc3c7c9).box(0.05, 0.8, 0.06, 0.25, 1.4, 3.95, 0).box(0.05, 0.8, 0.06, 0.02, 1.4, 3.95, 0);
    // testeira iluminada, marquise com luz embaixo
    b.use(S.paint, cor).box(16.3, 1.15, 0.3, 0, 3.72, 4.05, b.lo ? 0 : 0.03).box(0.3, 1.15, 8.2, -8.02, 3.72, 0, 0).box(0.3, 1.15, 8.2, 8.02, 3.72, 0, 0);
    b.use(S.paint, 0xf0bd1c).box(16.34, 0.12, 0.34, 0, 3.2, 4.05, 0);
    b.use([0.5, 0.4, 0.2, 0.1], 0xd9dbd8).box(16.2, 0.12, 1.9, 0, 3.08, 5.1, 0);
    if (!b.far) for (let i = 0; i < 5; i++) b.light(0xfff0cc, 0.85).cyl(0.12, 0.03, 'y', -6.6 + i * 3.3, 3.01, 5.2, 10, 0);
    // banheiros
    for (const [x, c] of [[5.1, 0x2a5f9e], [7, 0xb8486a]] as const) b.use(S.wood, c).box(0.9, 2.1, 0.08, x, 1.25, 3.93, b.lo ? 0 : 0.01).use(S.plastic, 0xf1ece0).box(0.3, 0.3, 0.03, x, 1.85, 3.99, 0);
    // na calçada: freezer de gelo, botijões na gaiola, banco, lixeiras e vaso
    b.use(S.paint, 0xe9f0f2).box(1.5, 1.7, 0.8, -7, 1.05, 4.7, b.lo ? 0 : 0.04);
    b.use(S.paint, 0x2a6f9e).box(1.52, 0.35, 0.82, -7, 1.75, 4.7, 0);
    if (!b.far) {
      for (let i = 0; i < 4; i++) b.use(S.paint, 0x2f6fbf).lathe([[0, 0.2], [0.17, 0.2], [0.19, 0.28], [0.19, 0.62], [0.13, 0.74], [0, 0.8]], 'y', -5.4 + (i % 2) * 0.42, 0, 4.5 + Math.floor(i / 2) * 0.42, b.lo ? 7 : 12);
      b.use(S.wood, 0x8a6238).box(1.8, 0.07, 0.42, 3.1, 0.66, 4.5, 0).box(0.08, 0.45, 0.4, 2.4, 0.42, 4.5, 0).box(0.08, 0.45, 0.4, 3.8, 0.42, 4.5, 0);
      [0x2f8a3c, 0xc4281c, 0xf0bd1c].forEach((c, i) => b.use(S.plastic, c).cyl(0.22, 0.7, 'y', 4.6 + i * 0.5, 0.55, 5.3, 10, 0.02));
    }
    b.use(S.plastic, 0x2f6fa8).lathe([[0, 3.9], [0.75, 3.9], [0.85, 4.9], [0.9, 4.94], [0.6, 5.2], [0, 5.25]], 'y', 6, 0, -1.8, b.lo ? 9 : 18);
    b.use(S.plastic, 0xcfcfc8).box(1.1, 0.8, 0.8, 1, 4.3, -1.6, 0);
  }, 60, 0.12);
  g.add(new Painel(512, 80).poe(500, 64, (x, w, h) => {
    x.fillStyle = css(cor);
    x.fillRect(0, 0, w, h);
    escreve(x, nome, w / 2, h * 0.54, 52, w - 20, '#fffaf0', 'rgba(0,0,0,.3)');
  }, [8.2, 1.05, -1.9, 3.75, 4.22]).malha(0.4));
  return g;
}
/** lanchonete de beira de estrada: cozinha no fundo, balcão, varanda de telha com mesa cheia, churrasqueira fumegando no canto */
export function lanchonete(nome: string, cor = 0xc4281c): THREE.Group {
  const g = part((b) => {
    b.mud = { y0: -0.1, y1: 0.8, k: 0.5 };
    b.use(S.concrete, 0x9c5a44).box(15, 1.1, 12, 0, -0.38, 1.2, b.lo ? 0 : 0.03);
    b.use(REBOCO, 0xf0dcae).box(14, 3.5, 0.2, 0, 1.9, -4.4, 0).box(0.2, 3.5, 5, -6.9, 1.9, -2, 0).box(0.2, 3.5, 5, 6.9, 1.9, -2, 0);
    // frente: pilares e o vão do balcão
    for (const x of [-6.6, -1.2, 6.6]) b.box(0.8, 3.5, 0.24, x, 1.9, 0.4, 0);
    b.box(14, 0.7, 0.24, 0, 3.3, 0.4, 0);
    b.use(REBOCO, cor).box(5, 1.1, 0.5, -3.8, 0.72, 0.4, 0).box(7, 1.1, 0.5, 2.7, 0.72, 0.4, 0);
    b.mud = null;
    b.use(S.wood, 0x7a5634).box(13.4, 0.08, 0.8, 0, 1.3, 0.5, b.lo ? 0 : 0.015);
    b.use([0.35, 0, 0, 0], 0xdcd6c6).box(13.6, 0.04, 4.6, 0, 0.2, -2, 0);
    if (!b.far) {
      // lá dentro: garrafas, chapa, estufa de salgado, cardápio
      for (const x of [-4.4, 1.4, 4.6]) prateleira(b, x, 1.7, -4.1, 2.6, 3, x * 3, 0.45);
      b.light(0xffd890, 0.8).box(1.1, 0.42, 0.42, 3.6, 1.56, 0.45, 0);
      b.use(S.steel, 0xb9bdbd).box(1.7, 0.95, 0.7, -4, 0.7, -3.7, 0);
      for (let i = 0; i < 6; i++) b.use(S.steel, 0xb4b8ba).cyl(0.19, 0.05, 'y', -5.6 + i * 1.15 + (i > 3 ? 1.6 : 0), 0.95, 1.35, 10, 0).use(S.iron, 0x3a3e41).cyl(0.03, 0.7, 'y', -5.6 + i * 1.15 + (i > 3 ? 1.6 : 0), 0.55, 1.35, 6, 0);
    }
    for (const x of [-4, 3]) b.light(0xffe6b8, 0.95).box(1.8, 0.05, 0.16, x, 3.35, -1.6, 0);
    // telhado: duas águas de barro sobre tudo, varanda de esteio
    const aguas = (z0: number, y0: number, z1: number, y1: number) => b.use(S.concrete, 0xa8502f).surf((u, v) => [(u * 2 - 1) * 7.9, y0 + (y1 - y0) * v + (b.lo ? 0 : Math.abs(Math.sin(u * 33 * Math.PI)) * 0.06), z0 + (z1 - z0) * v], b.lo ? 6 : 132, b.lo ? 1 : 3, { two: 0.06, crease: 50, flip: z1 > z0 });
    aguas(-0.8, 5.5, 7.4, 2.85);
    aguas(-0.8, 5.5, -5.1, 3.6);
    b.use(S.concrete, 0x96452a).cyl(0.13, 15.9, 'x', 0, 5.52, -0.8, 7, 0);
    b.use(REBOCO, 0xf0dcae).both(() => b.plate([[-4.4, 3.6], [0.5, 3.6], [0.5, 5.05], [-0.8, 5.4], [-4.4, 3.85]], 0.18, 6.85, 0, 0, 0));
    b.use(S.wood, 0x5e432c);
    for (const x of [-7.3, -3.65, 0, 3.65, 7.3]) b.box(0.18, 2.9, 0.18, x, 1.5, 6.9, 0);
    b.box(15, 0.18, 0.14, 0, 2.85, 6.9, 0);
    // luzinhas da varanda
    if (!b.far) for (let i = 0; i < 15; i++) b.light([0xffd890, 0xff9a6a, 0xa8e0ff][i % 3], 0.9).ball(0.06, -7 + i, 2.62 - Math.abs(Math.sin(i * 1.05)) * 0.16, 7.02, 5);
    for (const [x, z, c] of [[-5.4, 3.4, 0xf0bd1c], [-1.9, 4.6, 0xf0bd1c], [1.9, 3.3, 0xf1ece0], [5.4, 4.7, 0xf0bd1c]] as const) mesa(b, x, z, 0.17, c);
    // churrasqueira de tijolo com chaminé
    b.use(S.concrete, 0x9a4a32).box(1.6, 1.1, 1.1, 8.7, 0.45, 3.2, 0).box(1.6, 1.0, 0.3, 8.7, 1.4, 2.8, 0).box(0.6, 2.2, 0.6, 8.7, 2.9, 2.85, 0);
    b.light(0xff6a20, 0.8).box(1.2, 0.06, 0.6, 8.7, 1.02, 3.35, 0);
    b.use(S.plastic, 0x2f6fa8).lathe([[0, 3.7], [0.65, 3.7], [0.75, 4.6], [0.78, 4.64], [0.5, 4.86], [0, 4.9]], 'y', -8.4, 0, -3, b.lo ? 9 : 16);
    for (const [p, q] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.use(S.concrete, 0xb9b2a4).box(0.15, 4.4, 0.15, -8.4 + p, 1.5, -3 + q, 0);
    // placa em pé na cumeeira da varanda
    b.use(S.paint, esc(cor, 0.6)).box(8.6, 1.5, 0.14, 0, 4.35, 5.0, 0);
    b.use(S.iron, 0x54595d).both(() => b.box(0.1, 1.6, 0.1, 3.4, 3.7, 4.85, 0));
  }, 60, 0.12);
  g.add(new Painel(512, 256).poe(510, 84, (x, w, h) => {
    x.fillStyle = css(cor);
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#f0bd1c';
    x.lineWidth = 5;
    x.strokeRect(5, 5, w - 10, h - 10);
    escreve(x, nome, w / 2, h * 0.53, 62, w - 50, '#fff6dc', 'rgba(0,0,0,.35)');
    encarde(x, w, h, 4, 8);
  }, [8.4, 1.38, 0, 4.35, 5.08]).poe(250, 120, (x, w, h) => {
    x.fillStyle = '#22352c';
    x.fillRect(0, 0, w, h);
    ['PF do dia', 'Pastel e caldo', 'Café passado'].forEach((q, i) => escreve(x, q, w / 2, 24 + i * 36, 27, w - 24, '#f4efdc'));
  }, [2.3, 1.1, -3.9, 2.6, -4.27]).malha(0.35));
  return g;
}
/** pneu deitado ou em pé */
function pneu(b: Mb, x: number, y: number, z: number, r: number, pe = false, cor = 0x1c1c1e): void {
  const p: [number, number][] = [[r * 0.56, -0.13], [r * 0.9, -0.13], [r, -0.08], [r, 0.08], [r * 0.9, 0.13], [r * 0.56, 0.13], [r * 0.52, 0], [r * 0.56, -0.13]];
  b.use(S.rubber, cor).lathe(p, pe ? 'z' : 'y', x, y, z, b.far ? 8 : b.lo ? 10 : 20);
}
/** borracharia aberta: meia-água de zinco, parede de pneus, pilhas, compressor, macaco, tanque de achar furo e placa de mão */
export function borracharia(): THREE.Group {
  const g = part((b) => {
    b.mud = { y0: -0.1, y1: 1, k: 0.7 };
    b.use(S.concrete, 0x9a9488).box(10, 1.1, 7.4, 0, -0.45, 0.4, 0);
    b.use(REBOCO, 0x8fb0b8).box(9.4, 3.6, 0.2, 0, 1.85, -3, 0).box(0.2, 3.4, 5.4, -4.6, 1.75, -0.4, 0).box(3, 3.6, 5.4, 3.1, 1.85, -0.4, 0);
    b.use(REBOCO, 0x2f4f66).box(3.04, 0.9, 5.44, 3.1, 0.5, -0.4, 0).box(0.24, 0.9, 5.44, -4.6, 0.5, -0.4, 0);
    b.mud = null;
    b.use(S.wood, 0x6d4a30).box(0.95, 2.1, 0.08, 3.1, 1.15, 2.34, 0);
    b.use([0.5, 0.45, 0.35, 0.35], 0x9fa5a5).surf((u, v) => [-5.1 + u * 10.2, 4.0 - v * 0.75 + (b.lo ? 0 : (Math.round(u * 56) % 2) * 0.05), -3.4 + v * 7.4], b.lo ? 1 : 56, 1, { two: 0.05, crease: 30, flip: true });
    b.use(S.wood, 0x5e432c);
    for (const x of [-4.8, -1.4, 1.7, 4.8]) b.box(0.15, 3.3, 0.15, x, 1.6, 3.6, 0);
    b.box(9.9, 0.16, 0.14, 0, 3.2, 3.6, 0);
    // pneus na parede, em pilha e em roda no chão
    if (!b.far) for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) pneu(b, -4 + i * 1.12, 1.3 + j * 1.15, -2.72, 0.52, true);
    else b.use(S.rubber, 0x1c1c1e).box(5.4, 2.2, 0.3, -1.8, 1.8, -2.7, 0);
    for (const [x, z, n, r] of [[-3.9, 2.9, 6, 0.52], [-2.8, 3.1, 4, 0.5], [-5.6, 2.6, 5, 0.55], [-5.7, 1.3, 3, 0.55], [5.6, 2.4, 6, 0.55]] as const) for (let i = 0; i < n; i++) pneu(b, x + (rnd(i + x) - 0.5) * 0.07, 0.24 + i * 0.265 - (Math.abs(x) > 5 ? 0.12 : 0), z + (rnd(i + z) - 0.5) * 0.07, r);
    // pneu de trator pintado, em pé na entrada
    pneu(b, 5.5, 0.84, 4.2, 0.85, true, 0xe9e4d8);
    b.use(S.paint, 0xc4281c).lathe([[0, 0], [0.2, 0.03], [0.26, 0.12], [0.26, 1.1], [0.2, 1.2], [0, 1.22]], 'x', -1, 0.75, -1.8, b.lo ? 8 : 16);
    b.use(S.steel, 0x3a3d40).box(0.42, 0.4, 0.32, -0.4, 1.2, -1.8, 0);
    b.use(S.iron, 0x3f6f9e).box(1.3, 0.55, 0.75, -2.6, 0.42, 0.4, 0);
    b.use([0.1, 0.2, 0, 0], 0x33505a).box(1.15, 0.03, 0.6, -2.6, 0.7, 0.4, 0);
    pneu(b, 0.2, 0.26, 1.4, 0.52);
    if (!b.far) {
      b.use(S.rubber, 0xb8481c).tube([[-0.6, 0.9, -1.6], [-0.2, 0.25, -0.6], [0.5, 0.2, 0.2], [0.3, 0.24, 1.1]], 0.025, 5, 4);
      b.use(S.wood, 0x8a6a48).box(1.7, 0.08, 0.6, 0.3, 1, -2.5, 0).box(0.1, 0.9, 0.5, -0.4, 0.55, -2.5, 0).box(0.1, 0.9, 0.5, 1, 0.55, -2.5, 0);
      cone(b, 2.6, 4.2, 0.02);
    }
    b.light(0xfff0cc, 0.95).box(1.4, 0.05, 0.14, -1.6, 3.3, 0, 0);
  }, 54, 0.12);
  g.add(new Painel(512, 128).poe(500, 80, (x, w, h) => {
    x.fillStyle = '#f0bd1c';
    x.fillRect(0, 0, w, h);
    escreve(x, 'BORRACHARIA 24 H', w / 2, h * 0.54, 60, w - 30, '#16181a');
    encarde(x, w, h, 2, 16);
  }, [6.2, 1, -1.2, 3.74, 4.12]).malha(0.3));
  return g;
}

/* ------------------------------ pedágio ------------------------------ */
/** centro das ilhas, além do eixo da pista: a faixa de rolamento (até 3,85) fica inteira livre */
export const ILHA = [5.5, 10.4] as const;
/** praça de pedágio no referencial da pista (x = lado, z = para a frente): ilhas, cabines, cobertura metálica, cancelas e barreiras */
export function pedagio(): THREE.Group {
  const A = 0x1f4f86;
  const g = part((b) => {
    for (const s of [1, -1])
      for (const [k, X] of ILHA.entries()) {
        const x = X * s;
        b.at(x, 0, 0, () => {
          // ilha com quina zebrada e proteção de tambor na ponta
          b.use(S.concrete, 0xb9b3a5).box(1.7, 0.75, 17, 0, -0.14, 0, b.lo ? 0 : 0.05);
          const n = b.lo ? 9 : 34;
          for (const e of [1, -1]) for (let i = 0; i < n; i++) b.use(S.paint, i % 2 ? 0x1d1e20 : 0xe8b21c).box(0.05, 0.2, 17 / n, e * 0.85, 0.12, -8.5 + ((i + 0.5) * 17) / n, 0);
          for (const e of [1, -1]) {
            b.use(S.plastic, 0xe8b21c).cyl(0.55, 1.15, 'y', 0, 0.8, e * 7.7, b.lo ? 10 : 20, 0.03);
            b.use(S.plastic, 0x1d1e20).cyl(0.56, 0.24, 'y', 0, 0.95, e * 7.7, b.lo ? 10 : 20, 0);
          }
          // cabine: base, vidro em volta, teto, bancada e a luz
          b.use(S.paint, 0xe9e4d8).box(1.4, 1.2, 2.5, 0, 0.82, 0, b.lo ? 0 : 0.04);
          b.use(S.paint, A).box(1.43, 0.3, 2.53, 0, 1.3, 0, 0);
          b.use(S.plastic, 0x3a3e42).box(1.0, 0.5, 1.4, 0, 1.6, 0, 0);
          b.glass(0xa8c8d0, 0.3).box(1.34, 1.05, 2.44, 0, 2, 0, 0);
          b.use(S.paint, 0x2b3034);
          for (const p of [0.68, -0.68]) for (const q of [1.2, 0, -1.2]) b.box(0.07, 1.1, 0.07, p, 2, q, 0);
          b.use(S.paint, 0xe9e4d8).box(1.75, 0.18, 2.9, 0, 2.62, 0, b.lo ? 0 : 0.04);
          b.light(0xfff0cc, 0.9).box(0.9, 0.04, 0.16, 0, 2.5, 0, 0);
          // cancela: a da faixa da pista está sempre aberta; a de fora, baixada
          const abre = k === 0;
          b.use(S.paint, 0xe8b21c).box(0.4, 1.1, 0.4, -s * 0.35, 0.8, 2.3 * -s, 0);
          b.at(-s * 0.35, 1.2, -2.3 * s - 0.25 * s, () => {
            for (let i = 0; i < 6; i++) b.use(S.paint, i % 2 ? 0xf2eee2 : 0xc4281c).box(0.55, 0.12, 0.05, -s * (0.3 + i * 0.55), 0, 0, 0);
          }, 0, 0, abre ? -s * 1.4 : 0);
          // pilares da cobertura
          b.use(S.paint, 0xd9d6cc);
          for (const e of [1, -1]) b.cyl(0.17, 5.7, 'y', 0, 3.1, e * 4.6, b.lo ? 8 : 16, 0);
          b.use(S.paint, 0xe8b21c);
          for (const e of [1, -1]) b.cyl(0.19, 0.9, 'y', 0, 0.7, e * 4.6, b.lo ? 8 : 16, 0);
        });
      }
    // cobertura: treliça à vista, telha e testeira
    const W = 14;
    b.use(S.steel, 0xaeb4b6);
    for (const z of [-4.6, 4.6]) {
      b.box(W * 2, 0.16, 0.16, 0, 6, z, 0).box(W * 2, 0.16, 0.16, 0, 7, z, 0);
      const n = b.far ? 7 : b.lo ? 14 : 28;
      for (let i = 0; i < n; i++) b.bar([-W + (i * 2 * W) / n, i % 2 ? 7 : 6, z], [-W + ((i + 1) * 2 * W) / n, i % 2 ? 6 : 7, z], 0.05, 4);
    }
    b.use([0.5, 0.4, 0.2, 0.12], 0xc9cdcc).box(W * 2 + 1.4, 0.14, 13.6, 0, 7.2, 0, 0);
    if (!b.far) for (let i = 0; i < (b.lo ? 7 : 15); i++) b.box(0.1, 0.16, 13.4, -W + (i * 2 * W) / (b.lo ? 6 : 14), 7.06, 0, 0);
    for (const z of [6.85, -6.85]) {
      b.use(S.paint, A).box(W * 2 + 1.6, 1.25, 0.2, 0, 7.35, z, b.lo ? 0 : 0.03);
      b.use(S.paint, 0xe8b21c).box(W * 2 + 1.62, 0.12, 0.22, 0, 6.76, z, 0);
    }
    b.use(S.paint, A).both(() => b.box(0.2, 1.25, 13.7, W + 0.75, 7.35, 0, 0));
    for (const x of [-8, -2.6, 2.6, 8]) for (const z of [-3, 3]) b.light(0xfff4dc, 0.95).box(1.6, 0.05, 0.5, x, 6.95, z, 0);
    // barreiras vermelhas e brancas guiando para as ilhas e fechando a beira
    const trecho = (x0: number, z0: number, x1: number, z1: number) => {
      const L = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.round(L / 2);
      const ry = Math.atan2(-(z1 - z0), x1 - x0);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        b.at(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, () => {
          b.use(S.concrete, i % 2 ? 0xe9e5da : 0xc4281c);
          if (b.lo) b.box(L / n - 0.03, 1.3, 0.34, 0, 0.18, 0, 0);
          else b.at(0, 0, 0, () => b.plate([[-0.3, -0.45], [0.3, -0.45], [0.3, 0.1], [0.12, 0.34], [0.08, 0.86], [-0.08, 0.86], [-0.12, 0.34], [-0.3, 0.1]], L / n - 0.04, 0, 0, 0, 0.015), 0, 0, 0);
        }, 0, ry);
      }
    };
    for (const s of [1, -1]) trecho(s * 14.6, -26, s * 14.6, 26), trecho(s * 14.6, 26, s * 8, 46), trecho(s * 14.6, -26, s * 8, -46);
    // postes duplos
    for (const s of [1, -1]) for (const z of [-34, 34]) {
      const x = s * 15.8;
      b.use(S.concrete, 0xaaa598).cyl(0.15, 10.4, 'y', x, 4.6, z, b.lo ? 6 : 12, 0);
      b.use(S.steel, 0x8d9296).bar([x - 2, 9.9, z], [x, 9.4, z], 0.045, 5).bar([x + 2, 9.9, z], [x, 9.4, z], 0.045, 5);
      for (const e of [2.2, -2.2]) b.box(0.7, 0.14, 0.3, x + e, 9.92, z, 0).light(0xfff0cc, 0.95).box(0.5, 0.04, 0.22, x + e, 9.83, z, 0).use(S.steel, 0x8d9296);
    }
    // prédio da administração ao lado
    b.at(-22, 0, 4, () => {
      b.mud = { y0: -0.1, y1: 0.8, k: 0.5 };
      b.use(REBOCO, 0xe9e4d8).box(7, 4.4, 13, 0, 1.6, 0, 0);
      b.mud = null;
      b.use(S.paint, A).box(7.3, 0.7, 13.3, 0, 3.85, 0, 0);
      for (let i = 0; i < 4; i++) b.use([0.08, 0.7, 0, 0], 0x3f5661).box(0.06, 1.3, 1.9, 3.52, 1.9, -4.6 + i * 2.7, 0).use(S.concrete, 0xcfc9bb).box(0.24, 0.08, 2.1, 3.6, 1.2, -4.6 + i * 2.7, 0);
      b.use(S.wood, 0x35607a).box(0.08, 2.1, 1, 3.53, 1.05, 5.6, 0);
    });
  }, 80, 0.1);
  const p = new Painel(1024, 256);
  p.poe(700, 70, (x, w, h) => {
    x.fillStyle = '#1f4f86';
    x.fillRect(0, 0, w, h);
    escreve(x, 'PRAÇA DE PEDÁGIO', w / 2, h * 0.54, 58, w - 30, '#fffaf0');
  }, [11.4, 1.14, 0, 7.36, 6.97], [11.4, 1.14, 0, 7.36, -6.97, Math.PI]);
  const luz = (t: string, c: string): Parameters<Painel['poe']>[2] => (x, w, h) => {
    x.fillStyle = '#101214';
    x.fillRect(0, 0, w, h);
    escreve(x, t, w / 2, h * 0.54, 44, w - 14, c);
  };
  // por cima de cada faixa: aberta (seta) nas duas da pista, fechada nas de fora. Quem vem vê o lado de trás
  p.poe(150, 60, luz('↓ LIVRE', '#4ee07a'), [2.4, 0.96, -2, 5.3, -5, Math.PI], [2.4, 0.96, 2, 5.3, 5]);
  p.poe(150, 60, luz('✕', '#ff4a3a'), [2.4, 0.96, 2, 5.3, -5, Math.PI], [2.4, 0.96, -2, 5.3, 5]);
  p.poe(200, 60, luz('FECHADA', '#ff4a3a'), [2.6, 0.78, -7.9, 5.4, -5, Math.PI], [2.6, 0.78, 7.9, 5.4, 5], [2.6, 0.78, 7.9, 5.4, -5, Math.PI], [2.6, 0.78, -7.9, 5.4, 5]);
  g.add(p.malha(0.55));
  return g;
}
