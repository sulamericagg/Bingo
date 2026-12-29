/* ============================================================
 *  BEIRA DE ESTRADA — loja do posto com o interior à vista, lanchonete de varanda, borracharia aberta e praça de pedágio.
 *  Origem no chão, no meio; frente em +z (para a pista). O alicerce desce 0,9 m: o pátio do posto acompanha a ladeira.
 * ============================================================ */
import * as THREE from 'three';
import { S, type Surf } from '../model/mats';
import { type Mb, part, rpoly } from '../model/mb';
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
/** preço por litro, em reais: vem do jogo na hora de montar o posto */
export interface Precos { s10: number; s500: number; gasolina: number; etanol: number }
/** quando ninguém diz o preço */
export const PRECO: Precos = { s10: 6.09, s500: 5.99, gasolina: 6.29, etanol: 4.39 };
const real = (v: number, casas = 2): string => v.toFixed(casas).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const PRODUTO: [keyof Precos, string, string][] = [['s10', 'DIESEL S10', '#e8a81c'], ['s500', 'DIESEL S500', '#c4281c'], ['gasolina', 'GASOLINA', '#2f7fc4'], ['etanol', 'ETANOL', '#3a9a4c']];
/** marca inventada do posto: sol nascendo na estrada */
export function marcaPosto(x: CanvasRenderingContext2D, w: number, h: number, nome: string): void {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#227a45');
  g.addColorStop(1, '#125a30');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  const r = h * 0.36;
  const cx = h * 0.56;
  const cy = h * 0.52;
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.clip();
  x.fillStyle = '#f6c22a';
  x.fillRect(0, 0, h * 1.2, h);
  x.fillStyle = '#e4731c';
  x.beginPath();
  x.arc(cx, cy + r * 0.12, r * 0.42, 0, 7);
  x.fill();
  x.fillStyle = '#17492c';
  x.fillRect(0, cy + r * 0.16, h * 1.2, h);
  x.fillStyle = '#f7f3e6';
  x.beginPath();
  x.moveTo(cx - r * 0.1, cy + r * 0.16);
  x.lineTo(cx + r * 0.1, cy + r * 0.16);
  x.lineTo(cx + r * 0.55, cy + r);
  x.lineTo(cx - r * 0.55, cy + r);
  x.fill();
  x.restore();
  const l = w - h * 1.12;
  const m = h * 1.04 + l / 2;
  escreve(x, nome, m, h * 0.37, h * 0.44, l, '#fff6dc', 'rgba(0,0,0,.35)');
  escreve(x, 'BOA CHEGADA', m, h * 0.75, h * 0.2, l, '#f6c22a');
}
/** painel luminoso do totem, frente e verso: produto e R$ por litro */
export function placaPrecos(p: Precos, nome: string): THREE.Mesh {
  const P = new Painel(1024, 900);
  P.poe(1016, 370, (x, w, h) => marcaPosto(x, w, h, nome), [2.96, 1.08, 0, 8.52, 0.262], [2.96, 1.08, 0, 8.52, -0.262, Math.PI]);
  P.poe(1016, 520, (x, w, h) => {
    x.fillStyle = '#0c0f11';
    x.fillRect(0, 0, w, h);
    PRODUTO.forEach(([k, n, cor], i) => {
      const y = i * 130;
      x.fillStyle = cor;
      x.fillRect(8, y + 8, 452, 114);
      escreve(x, n, 234, y + 68, 72, 424, '#ffffff', 'rgba(0,0,0,.4)');
      x.fillStyle = '#15191c';
      x.fillRect(468, y + 8, 540, 114);
      escreve(x, 'R$', 524, y + 74, 54, 90, '#ffd36a');
      escreve(x, real(p[k]), 790, y + 69, 122, 410, '#ffd36a');
    });
  }, [2.86, 2.9, 0, 6.2, 0.262], [2.86, 2.9, 0, 6.2, -0.262, Math.PI]);
  const m = P.malha(0.75);
  m.userData.own = true;
  return m;
}
/** visores das duas bombas de uma ilha: total, litros (último abastecimento) e preço por litro de cada bico */
export function visorBomba(p: Precos): THREE.Mesh {
  const P = new Painel(1024, 420);
  [312.4, 148.75].forEach((litros, i) => {
    const z = i ? -1.15 : 1.15;
    const q = PRODUTO[i ? 1 : 0];
    P.poe(500, 400, (x, w, h) => {
      x.fillStyle = '#101416';
      x.fillRect(0, 0, w, h);
      const linha = (t: string, v: string, y: number, a: number) => {
        x.fillStyle = '#b9cdb4';
        x.fillRect(14, y, w - 28, a);
        x.textAlign = 'left';
        x.textBaseline = 'middle';
        x.font = '700 24px Fredoka, system-ui, sans-serif';
        x.fillStyle = '#26322a';
        x.fillText(t, 24, y + 18);
        x.textAlign = 'right';
        x.font = `700 ${a * 0.66}px ui-monospace, monospace`;
        x.fillText(v, w - 26, y + a * 0.6);
      };
      linha('TOTAL A PAGAR R$', real(litros * p[q[0]]), 12, 112);
      linha('LITROS', real(litros, 3), 134, 100);
      linha('R$ POR LITRO', real(p[q[0]]), 244, 74);
      x.fillStyle = q[2];
      x.fillRect(14, 328, w - 28, 62);
      escreve(x, q[1], w / 2, 361, 46, w - 60, '#ffffff', 'rgba(0,0,0,.4)');
    }, [0.66, 0.53, 0.272, 1.47, z, Math.PI / 2], [0.66, 0.53, -0.272, 1.47, z, -Math.PI / 2]);
  });
  const m = P.malha(0.5);
  m.userData.own = true;
  return m;
}

/** folha de correr da porta: abre sozinha quando alguém chega perto (liga depois de clonar: `portas`) */
function folhas(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'porta';
  for (const s of [1, -1]) {
    const m = part((b) => {
      b.use(S.paint, 0x23282b);
      for (const q of [0.46, -0.46]) b.box(0.07, 2.42, 0.05, q, 1.4, 0, 0);
      b.box(0.92, 0.07, 0.05, 0, 2.58, 0, 0).box(0.92, 0.16, 0.05, 0, 0.27, 0, 0);
      b.glass(0xbcd6da, 0.2).box(0.86, 2.2, 0.014, 0, 1.44, 0, 0);
      if (!b.far) b.use(S.chrome, 0xd0d4d6).cyl(0.018, 0.8, 'y', -s * 0.36, 1.35, 0.06, 7, 0).light(0xf0bd1c, 0.3).box(0.6, 0.07, 0.006, 0, 1.62, 0.012, 0);
    }, 60, 0.12);
    m.position.set(-1.9 + s * 0.5, 0, 3.72);
    m.userData.lado = s;
    g.add(m);
  }
  return g;
}
const PO = new THREE.Vector3();
/** liga as portas automáticas de um prédio já posto no lugar */
export function portas(o: THREE.Object3D): void {
  o.traverse((g) => {
    if (g.name !== 'porta') return;
    let k = 0;
    let t = 0;
    const passo = (_r: unknown, _s: unknown, cam: THREE.Camera) => {
      const agora = performance.now();
      if (agora - t < 8) return;
      const dt = Math.min(0.1, (agora - t) / 1000);
      t = agora;
      g.getWorldPosition(PO);
      const alvo = PO.distanceTo(cam.getWorldPosition(PO2)) < 11 ? 1 : 0;
      k += (alvo - k) * Math.min(1, dt * 3.5);
      for (const f of g.children) f.position.x = -1.9 + (f.userData.lado as number) * (0.5 + k * 0.9);
    };
    g.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.onBeforeRender = passo; });
  });
}
const PO2 = new THREE.Vector3();

/** loja de conveniência: casco de quina redonda, vitrine com moldura, geladeiras e gôndolas acesas, toldo, porta de correr; banheiros na ponta */
export function conveniencia(cor: number, nome: string): THREE.Group {
  const LAJ = 0.18;
  const g = part((b) => {
    const n = b.far ? 1 : b.lo ? 4 : 8;
    // calçada: alicerce, guia mais clara com quina, piso tátil até a porta
    b.mud = { y0: -0.3, y1: 0.3, k: 0.3 };
    b.use(S.concrete, 0xb3ada0).plan(rpoly([[-8.5, -4.3], [8.5, -4.3], [8.5, 6.05], [-8.5, 6.05]], 0.5, n), 1.16, 0, LAJ - 0.6, 0, 0.02);
    b.use(S.concrete, 0xd8d2c4).plan(rpoly([[-8.7, -4.5], [8.7, -4.5], [8.7, 6.25], [-8.7, 6.25]], 0.7, n), 1.18, 0, LAJ - 0.59, 0, 0.03, [rpoly([[-8.5, -4.3], [8.5, -4.3], [8.5, 6.05], [-8.5, 6.05]], 0.5, n)]);
    if (!b.far) {
      b.use(S.concrete, 0x9f998c);
      for (let i = 1; i < 9; i++) b.box(0.018, 0.006, 2.2, -8.5 + i * 1.89, LAJ, 4.95, 0);
      b.use(S.plastic, 0xe6b21c).box(1.9, 0.012, 0.45, -1.9, LAJ + 0.004, 4.3, 0).box(0.3, 0.012, 1.5, -1.9, LAJ + 0.004, 5.25, 0);
    }
    // casco em U com o bloco dos banheiros: reboco em cima, azulejo escuro no pé, sujeira de chuva no rodapé
    const casco = (d: number): [number, number][] => [...rpoly([[-8 - d, 3.9 + d, 0.02], [-8 - d, -4 - d, 0.4], [8 + d, -4 - d, 0.4], [8 + d, 3.9 + d, 0.4], [4 - d, 3.9 + d, 0.06]], 0.3, n), [4 - d, -3.75], [-7.75, -3.75], [-7.75, 3.9 + d]];
    b.mud = { y0: 0.15, y1: 1.5, k: 0.85 };
    b.use(REBOCO, 0xe9e2d2).plan(casco(0), 3.5, 0, 1.9, 0, 0);
    b.use([0.35, 0, 0.2, 0.1], 0x2f6b4c).plan(casco(0.025), 0.86, 0, LAJ + 0.43, 0, 0);
    b.use(S.paint, 0xf0bd1c).plan(casco(0.035), 0.07, 0, LAJ + 0.9, 0, 0);
    b.mud = null;
    // laje e platibanda de quina redonda na cor do posto, filete amarelo e pingadeira
    const roda = (d: number) => rpoly([[-8.15 - d, -4.15 - d], [8.15 + d, -4.15 - d], [8.15 + d, 4.2 + d], [-8.15 - d, 4.2 + d]], 0.6, n);
    b.use(S.paint, cor).plan(roda(0), 1.1, 0, 4.12, 0, b.lo ? 0 : 0.05);
    b.use(S.paint, 0xf0bd1c).plan(roda(0.03), 0.12, 0, 3.62, 0, 0);
    b.use(S.concrete, 0xcfc9bb).plan(roda(0.05), 0.07, 0, 4.7, 0, 0);
    b.light(0xfff0c4, 0.75).box(15.4, 0.04, 0.05, 0, 3.54, 4.24, 0);
    // salão
    b.use([0.3, 0, 0, 0], 0xd9d3c4).box(11.8, 0.03, 7.6, -1.9, LAJ + 0.02, 0, 0);
    b.use(S.paintMatte, 0xf1eee6).box(11.8, 0.05, 7.6, -1.9, 3.5, 0, 0);
    for (let i = 0; i < 6; i++) {
      const x = -6.75 + i * 1.75;
      b.light(0xe4f2ff, 0.75).box(1.6, 2.1, 0.05, x, 1.35, -3.6, 0);
      if (!b.far) prateleira(b, x, 0.5, -3.35, 1.45, 4, i * 11, 0.46);
      b.use(S.plastic, 0x24282b).box(0.08, 2.3, 0.5, x + 0.86, 1.35, -3.35, 0).box(1.75, 0.34, 0.55, x, 2.6, -3.38, 0).box(1.75, 0.2, 0.55, x, 0.3, -3.38, 0);
      if (!b.far) b.light([0x2f8fd0, 0xe0721c, 0x3a9a4c][i % 3], 0.7).box(1.5, 0.2, 0.02, x, 2.6, -3.1, 0).use(S.chrome, 0xd0d4d6).box(0.03, 0.8, 0.03, x + 0.74, 1.4, -3.07, 0);
    }
    if (!b.far) {
      for (const [x, z] of [[-5.6, -0.9], [-5.6, 1.5], [0.9, -0.9]]) {
        b.use(S.plastic, 0xd6d3ca).box(2.5, 1.4, 0.06, x, 0.95, z, 0);
        prateleira(b, x, 0.35, z + 0.24, 2.4, 3, x * 5 + z);
        b.use(S.plastic, cor).box(2.5, 0.16, 0.1, x, 1.7, z, 0);
      }
      b.use(S.wood, 0x9a7446).box(2.5, 1, 0.7, 2.4, 0.72, 1.9, b.lo ? 0 : 0.03).use(S.plastic, 0xf1ece0).box(2.6, 0.06, 0.8, 2.4, 1.25, 1.9, 0);
      b.use(S.plastic, 0x24282b).box(0.4, 0.34, 0.08, 1.7, 1.5, 1.9, 0, 0.2).box(0.5, 0.42, 0.44, 3.1, 1.49, 1.9, 0);
      b.light(0xffc46a, 0.9).box(0.42, 0.3, 0.02, 3.1, 1.5, 2.13, 0);
    }
    for (const x of [-5.6, -1.9, 1.8]) for (const z of [-1.4, 1.4]) b.light(0xfff4dc, 0.95).box(2.2, 0.04, 0.26, x, 3.46, z, 0);
    // vitrine: mureta, moldura funda, vidro em panos; vão da porta no meio
    b.use([0.35, 0, 0.2, 0.1], 0x2f6b4c);
    for (const [x, w] of [[-5.32, 4.86], [1.52, 4.84]]) {
      b.use([0.35, 0, 0.2, 0.1], 0x2f6b4c).box(w, 0.42, 0.16, x, LAJ + 0.21, 3.82, 0);
      b.glass(0xbcd6da, 0.16).box(w, 2.2, 0.02, x, 1.74, 3.82, 0);
      b.use(S.paint, 0x23282b).box(w, 0.08, 0.18, x, 0.63, 3.83, 0).box(w, 0.08, 0.16, x, 2.82, 3.83, 0);
      for (let i = 0; i <= 3; i++) b.box(0.075, 2.2, 0.16, x - w / 2 + 0.04 + (i * (w - 0.08)) / 3, 1.73, 3.83, 0);
    }
    b.use(S.paint, 0x23282b).box(11.8, 0.72, 0.14, -1.9, 3.2, 3.82, 0).box(2.1, 0.14, 0.24, -1.9, 2.72, 3.82, 0);
    b.use(S.plastic, 0x17191a).box(0.3, 0.09, 0.08, -1.9, 2.86, 3.93, 0);
    // toldo listrado em curva, com babado e hastes
    const N = b.far ? 1 : 16;
    for (let i = 0; i < N; i++) {
      const x0 = -7.9 + (i * 11.8) / N;
      const x1 = x0 + 11.8 / N;
      b.use([0.85, 0, 0.1, 0], i % 2 ? 0xf3eddc : cor).surf((u, v) => { const a = (v * Math.PI) / 2.3; return [x0 + (x1 - x0) * u, 2.62 + Math.cos(a) * 0.86 - 0.02, 3.92 + Math.sin(a) * 1.5]; }, 1, b.far ? 2 : b.lo ? 5 : 9, { flip: true, two: 0.02 });
      if (!b.far) b.box(x1 - x0, 0.2, 0.016, (x0 + x1) / 2, 2.71, 5.4, 0);
    }
    if (!b.far) for (const x of [-7.85, -3.0, -0.8, 3.85]) b.use(S.steel, 0xb4b9bc).bar([x, 2.72, 5.36], [x, 2.98, 3.92], 0.018, 5);
    // banheiros: porta com batente, almofada, maçaneta, soleira e respiro
    for (const [x, c] of [[5.0, 0x2a5f9e], [6.9, 0xa8406a]] as const) {
      b.use(S.wood, 0xf1ece0).box(1.12, 2.24, 0.1, x, 1.3, 3.9, 0);
      b.use(S.wood, c).box(0.92, 2.12, 0.1, x, 1.24, 3.935, b.lo ? 0 : 0.012);
      if (b.far) continue;
      b.use(S.wood, esc(c, 0.8)).box(0.66, 0.6, 0.02, x, 0.78, 3.99, 0).box(0.66, 0.5, 0.02, x, 1.42, 3.99, 0);
      b.use(S.chrome, 0xd6dadc).cyl(0.045, 0.02, 'z', x - 0.36, 1.2, 3.995, 10, 0).bar([x - 0.36, 1.2, 4.04], [x - 0.23, 1.2, 4.04], 0.014, 6).bar([x - 0.36, 1.2, 3.99], [x - 0.36, 1.2, 4.04], 0.014, 6);
      b.use(S.concrete, 0xc9c3b5).box(1.1, 0.05, 0.4, x, LAJ + 0.02, 4.08, 0);
      b.use(S.plastic, 0x24282b).box(0.7, 0.34, 0.03, x, 2.86, 3.91, 0).use(S.plastic, 0xd6d3ca);
      for (let i = 0; i < 4; i++) b.box(0.62, 0.05, 0.03, x, 2.74 + i * 0.08, 3.935, 0, 0.5);
    }
    // ar-condicionado na parede de fora: grelha redonda, suporte, cano; outro na laje
    const ar = (x: number, y: number, z: number, ry: number) => b.at(x, y, z, () => {
      b.use(S.plastic, 0xe4e2da).box(1.0, 0.76, 0.42, 0, 0, 0, b.lo ? 0 : 0.03);
      b.use(S.plastic, 0x1d2022).cyl(0.29, 0.02, 'z', -0.14, 0, 0.215, b.lo ? 27 : 20, 0);
      b.use(S.plastic, 0xc2c0b8).cyl(0.07, 0.03, 'z', -0.14, 0, 0.225, 8, 0);
      if (!b.far) for (let i = 0; i < 5; i++) b.box(0.56, 0.012, 0.012, -0.14, -0.2 + i * 0.1, 0.232, 0);
    }, 0, ry);
    ar(8.24, 2.5, -1.2, Math.PI / 2);
    ar(8.24, 2.5, 0.6, Math.PI / 2);
    ar(1.2, 5.06, -1.6, 0);
    if (!b.far) b.use(S.plastic, 0xe4e2da).box(0.07, 1.6, 0.09, 8.05, 1.35, -0.3, 0).use(S.iron, 0x3a3e42).box(0.36, 0.04, 2.9, 8.2, 2.1, -0.3, 0);
    // na calçada: freezer de gelo, botijões na gaiola, banco, lixeiras, vaso
    b.use(S.paint, 0xe9f0f2).box(1.5, 1.6, 0.74, -7.0, 0.98 + 0.02, 4.42, b.lo ? 0 : 0.05).use(S.paint, 0x2a6f9e).box(1.52, 0.34, 0.76, -7.0, 1.64, 4.42, 0);
    if (!b.far) {
      b.use(S.chrome, 0xd0d4d6).box(0.04, 0.5, 0.04, -6.95, 1.05, 4.81, 0).box(0.04, 0.5, 0.04, -7.1, 1.05, 4.81, 0);
      for (let i = 0; i < 4; i++) b.use(S.paint, 0x2f6fbf).lathe([[0, 0.2], [0.17, 0.2], [0.19, 0.28], [0.19, 0.62], [0.13, 0.74], [0.07, 0.76], [0.07, 0.86], [0, 0.86]], 'y', -5.6 + (i % 2) * 0.42, 0, 4.24 + Math.floor(i / 2) * 0.42, b.lo ? 20 : 14);
      b.use(S.steel, 0x9aa0a2);
      for (let i = 0; i < 6; i++) b.box(0.02, 1.1, 0.02, -5.86 + i * 0.19, 0.74, 4.92, 0);
      b.box(1.0, 0.03, 0.03, -5.4, 1.28, 4.92, 0).box(1.0, 0.03, 0.9, -5.4, 1.3, 4.48, 0);
      b.use(S.wood, 0x8a6238);
      for (let i = 0; i < 3; i++) b.box(1.8, 0.05, 0.12, 2.4, 0.64, 4.32 + i * 0.14, 0);
      b.box(1.8, 0.12, 0.04, 2.4, 0.9, 4.2, 0).use(S.iron, 0x2b2f33).box(0.06, 0.46, 0.42, 1.7, 0.41, 4.45, 0).box(0.06, 0.46, 0.42, 3.1, 0.41, 4.45, 0);
      [0x2f8a3c, 0xc4281c, 0xf0bd1c].forEach((c, i) => b.use(S.plastic, c).lathe([[0, 0.2], [0.17, 0.2], [0.21, 0.82], [0.23, 0.84], [0.2, 0.92], [0.08, 1.0], [0, 1.0]], 'y', 3.75 + i * 0.5, 0, 5.75, b.lo ? 20 : 16));
      b.use(S.plastic, 0x8a4a30).lathe([[0, 0.18], [0.2, 0.18], [0.3, 0.62], [0.26, 0.62], [0, 0.56]], 'y', 5.95, 0, 4.3, b.lo ? 20 : 16);
      for (let i = 0; i < 7; i++) { const a = i * 0.9; b.use([0.8, 0, 0.1, 0], i % 2 ? 0x3f7a35 : 0x2f6430).tube([[5.95, 0.6, 4.3], [5.95 + Math.cos(a) * 0.16, 1.0, 4.3 + Math.sin(a) * 0.16], [5.95 + Math.cos(a) * 0.42, 1.15, 4.3 + Math.sin(a) * 0.42]], 0.03, 4, 3); }
    }
    b.use(S.plastic, 0x2f6fa8).lathe([[0, 4.7], [0.75, 4.7], [0.85, 5.7], [0.9, 5.74], [0.6, 6.0], [0, 6.05]], 'y', 6, 0, -1.8, b.lo ? 27 : 22);
  }, 60, 0.12);
  // letreiro, cartazes na vitrine e placas dos banheiros numa folha só
  const P = new Painel(1024, 512);
  P.poe(1000, 128, (x, w, h) => { x.fillStyle = css(cor); x.fillRect(0, 0, w, h); escreve(x, nome, w / 2, h * 0.54, 104, w - 40, '#fffaf0', 'rgba(0,0,0,.35)'); }, [7.2, 0.9, -1.9, 4.18, 4.265]);
  const cartaz = (t: string[], fundo: string, tinta: string, x0: number, y0: number, w: number) => P.poe(190, 260, (x, W, H) => {
    x.fillStyle = fundo;
    x.fillRect(0, 0, W, H);
    x.strokeStyle = tinta;
    x.lineWidth = 6;
    x.strokeRect(8, 8, W - 16, H - 16);
    t.forEach((l, i) => escreve(x, l, W / 2, 46 + (i * (H - 70)) / Math.max(1, t.length - 1), i === 1 ? 62 : 40, W - 36, tinta));
    encarde(x, W, H, x0, 4);
  }, [w, w * 1.37, x0, y0, 3.86]);
  cartaz(['CAFÉ', 'R$ 4', 'PASSADO', 'NA HORA'], '#f4c838', '#7a1c14', -6.95, 1.55, 0.62);
  cartaz(['PÃO DE', 'QUEIJO', 'QUENTE'], '#c4281c', '#fff6dc', -4.6, 1.5, 0.62);
  cartaz(['GELO', '5 kg', 'R$ 12'], '#1f6fae', '#ffffff', 0.65, 1.5, 0.6);
  cartaz(['ABERTO', '24 h', 'TODO DIA'], '#f7f3e6', '#1f6b48', 3.2, 1.6, 0.6);
  for (const [i, t] of ['HOMENS', 'MULHERES'].entries()) P.poe(190, 200, (x, W, H) => {
    x.fillStyle = i ? '#a8406a' : '#2a5f9e';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(W / 2, 40, 18, 0, 7);
    x.fill();
    x.beginPath();
    if (i) x.moveTo(W / 2, 58), x.lineTo(W / 2 + 40, 128), x.lineTo(W / 2 - 40, 128);
    else x.rect(W / 2 - 24, 62, 48, 68);
    x.fill();
    escreve(x, t, W / 2, 166, 38, W - 20, '#fff');
  }, [0.42, 0.44, i ? 6.9 : 5.0, 1.98, 3.998]);
  P.poe(400, 60, (x, W, H) => { x.fillStyle = '#23282b'; x.fillRect(0, 0, W, H); escreve(x, 'PORTA AUTOMÁTICA', W / 2, H * 0.54, 40, W - 20, '#f2efe6'); }, [1.5, 0.2, -1.9, 3.1, 3.9]);
  g.add(P.malha(0.4));
  g.add(folhas());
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
    b.use(S.plastic, 0x2f6fa8).lathe([[0, 3.7], [0.65, 3.7], [0.75, 4.6], [0.78, 4.64], [0.5, 4.86], [0, 4.9]], 'y', -8.4, 0, -3, b.lo ? 20 : 16);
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
    b.use(S.paint, 0xc4281c).lathe([[0, 0], [0.2, 0.03], [0.26, 0.12], [0.26, 1.1], [0.2, 1.2], [0, 1.22]], 'x', -1, 0.75, -1.8, b.lo ? 18 : 16);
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
            b.use(S.plastic, 0xe8b21c).cyl(0.55, 1.15, 'y', 0, 0.8, e * 7.7, b.lo ? 22 : 20, 0.03);
            b.use(S.plastic, 0x1d1e20).cyl(0.56, 0.24, 'y', 0, 0.95, e * 7.7, b.lo ? 22 : 20, 0);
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
          for (const e of [1, -1]) b.cyl(0.17, 5.7, 'y', 0, 3.1, e * 4.6, b.lo ? 18 : 16, 0);
          b.use(S.paint, 0xe8b21c);
          for (const e of [1, -1]) b.cyl(0.19, 0.9, 'y', 0, 0.7, e * 4.6, b.lo ? 18 : 16, 0);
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
      b.use(S.concrete, 0xaaa598).cyl(0.15, 10.4, 'y', x, 4.6, z, b.lo ? 16 : 12, 0);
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
