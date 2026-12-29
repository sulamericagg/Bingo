/* ============================================================
 *  PÁTIO DE CARGA — galpão de docas em módulos de 12 m, escritório, guarita, muro, paletes, carreta parada e o piso.
 *  Tudo pelas ferramentas de src/3d/model: três níveis de distância, uma ou duas chamadas de desenho por peça.
 *  Origem no chão; frente em +z (para a pista). No galpão, z = 0 é a parede e a plataforma vai até z = PLAT.
 * ============================================================ */
import * as THREE from 'three';
import { S, type Surf } from '../model/mats';
import { mix, type Mb, part } from '../model/mb';
import { css, encarde, escreve, Painel } from './painel';
import type { Sign } from './buildings';

/** largura do módulo, fundo do galpão, avanço e altura da plataforma, altura do beiral */
export const MOD = 12;
export const FUNDO = 15;
export const PLAT = 2.6;
const PY = 1.22;
const BEIRAL = 7.7;
const ARCO = 2.7;
const CHAPA: Surf = [0.5, 0.35, 0.3, 0.2];
const REBOCO: Surf = [0.9, 0, 0.12, 0.05];
const esc = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const rnd = (i: number) => Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;

/** telha trapezoidal em pé, virada para +z */
export function chapa(b: Mb, x0: number, x1: number, y0: number, y1: number, z: number, cor: number, topo?: (x: number) => number): void {
  const w = x1 - x0;
  const n = b.far ? 1 : Math.max(1, Math.round(w / (b.lo ? 0.75 : 0.38)));
  b.use(CHAPA, cor).surf((u, v) => {
    const x = mix(x0, x1, u);
    const i = Math.round(u * n * 4) % 4;
    return [x, mix(y0, topo ? topo(x) : y1, v), z + (!b.far && (i === 1 || i === 2) ? 0.05 : 0)];
  }, topo && b.far ? 12 : n * 4, 1, { crease: 20 });
}
/** porta de enrolar: lâminas deitadas; aberta = quanto subiu (0..1) */
function enrolar(b: Mb, x: number, y: number, w: number, h: number, z: number, cor: number, aberta: number): void {
  const y0 = y + h * aberta;
  if (aberta < 0.95) {
    const n = b.far ? 1 : Math.round(((h - (y0 - y)) / 0.2) * (b.lo ? 0.5 : 1));
    b.use([0.5, 0.35, 0.3, 0.12], cor).surf((u, v) => {
      const i = Math.round(v * n * 2) % 2;
      return [x + (u - 0.5) * w, mix(y0, y + h, v), z + (i ? 0.035 : 0)];
    }, 1, Math.max(1, n * 2), { crease: 25 });
    b.use(S.steel, 0x55595c).box(w, 0.09, 0.07, x, y0 + 0.04, z + 0.03, 0);
  }
  b.use([0.45, 0.4, 0.2, 0.15], 0x6c747a).box(w + 0.3, 0.42, 0.42, x, y + h + 0.16, z + 0.16, 0.04);
}
/** carga em cima do palete: caixas filmadas, sacaria, tambor ou palete vazio empilhado */
export function palete(b: Mb, x: number, y: number, z: number, tipo: number, ry = 0): void {
  b.at(x, y, z, () => {
    const base = (h: number) => {
      b.use(S.wood, 0x9a7446);
      if (b.lo) return void b.box(1.2, 0.13, 1, 0, h + 0.07, 0, 0);
      for (let i = 0; i < 5; i++) b.box(1.2, 0.022, 0.14, 0, h + 0.13, -0.42 + i * 0.21, 0);
      for (const q of [-0.5, 0, 0.5]) b.box(0.1, 0.1, 1, q, h + 0.06, 0, 0);
    };
    if (tipo === 3) {
      const n = 8;
      if (b.lo) b.use(S.wood, 0x8f6b42).box(1.2, n * 0.145, 1, 0, n * 0.0725, 0, 0);
      else for (let i = 0; i < n; i++) b.at(rnd(i) * 0.05, 0, rnd(i + 9) * 0.05, () => base(i * 0.145), 0, (rnd(i + 3) - 0.5) * 0.06);
      return;
    }
    base(0);
    if (tipo === 0) {
      const c = [0xb98f5e, 0xc79c68, 0xa9814f];
      if (b.far) b.use(S.concrete, c[0]).box(1.15, 1.3, 0.95, 0, 0.8, 0, 0);
      else for (let k = 0; k < 4; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) b.use(S.concrete, c[(k + i * 2 + j) % 3]).box(0.565, 0.31, 0.465, -0.29 + i * 0.58, 0.3 + k * 0.32, -0.24 + j * 0.48, 0);
      b.fine(() => b.use(S.plastic, 0xd8c79c).box(1.16, 1.28, 0.05, 0, 0.78, 0.0, 0).box(0.05, 1.28, 0.97, 0, 0.78, 0, 0));
    } else if (tipo === 1) {
      for (let k = 0; k < (b.far ? 1 : 5); k++) for (const q of [-0.26, 0.26]) b.use(S.plastic, [0xe6dcc2, 0xd4c8a6, 0xddd2b2][(k + (q > 0 ? 1 : 0)) % 3]).box(k % 2 ? 1.05 : 1.12, b.far ? 1.05 : 0.23, 0.5, 0, b.far ? 0.66 : 0.26 + k * 0.215, q, b.far ? 0 : 0.1);
    } else for (const [q, r, c] of [[-0.3, -0.24, 0x2a5f9e], [0.3, -0.24, 0x2a5f9e], [-0.3, 0.25, 0xb23a2a], [0.3, 0.25, 0x2a5f9e]] as const) b.use(S.paint, c).lathe([[0, 0.14], [0.28, 0.14], [0.29, 0.43], [0.305, 0.45], [0.29, 0.47], [0.29, 0.72], [0.305, 0.74], [0.29, 0.76], [0.29, 1.02], [0.25, 1.02], [0, 1.0]], 'y', q, 0, r, b.lo ? 20 : 16);
  }, 0, ry);
}

/** módulo de doca: `v` escolhe as portas e o que está em cima da plataforma */
export const modulo = (v: number, cor: number, cor2: number, parede = 0xd8d4c8): THREE.Group =>
  part((b) => {
    const m = MOD / 2;
    b.mud = { y0: -0.1, y1: 1.4, k: 0.5 };
    // plataforma, quina de aço zebrada, batentes
    b.use(S.concrete, 0xb3ada0).box(MOD, PY + 0.3, PLAT, 0, PY / 2 - 0.15, PLAT / 2, 0);
    b.use(S.concrete, 0x8f897d).box(MOD, 0.5, 0.05, 0, 0.1, PLAT + 0.01, 0);
    b.mud = null;
    const z = b.lo ? 6 : 24;
    for (let i = 0; i < z; i++) b.use([0.5, 0.2, 0.3, 0.15], i % 2 && !b.lo ? 0x1d1e20 : 0xe0ab20).box(MOD / z, 0.16, 0.07, -m + ((i + 0.5) * MOD) / z, PY - 0.06, PLAT + 0.02, 0);
    const portas: [number, number, number][] = [[[-3, 0, cor2], [3, 1, cor]], [[-3, 1, cor], [3, 0.45, cor2]], [[-3, 0, cor], [3, 0, cor2]]][v % 3] as [number, number, number][];
    const W = 3.3;
    const HP = 3.35;
    // paredes: chapa entre as portas e por cima delas
    for (const [a, c] of [[-m, -3 - W / 2], [-3 + W / 2, 3 - W / 2], [3 + W / 2, m]]) chapa(b, a, c, PY, PY + HP, 0, parede);
    chapa(b, -m, m, PY + HP, BEIRAL, 0, parede);
    // barra pintada na altura do para-choque da empilhadeira
    for (const [a, c] of [[-m, -3 - W / 2], [-3 + W / 2, 3 - W / 2], [3 + W / 2, m]]) b.use(S.paint, esc(cor, 0.8)).box(c - a, 0.55, 0.07, (a + c) / 2, PY + 0.28, 0.05, 0);
    for (const [x, ab, c] of portas) {
      if (ab > 0) {
        // vão aberto com o depósito aceso lá dentro
        b.use(S.concrete, 0x6f6a5e).box(W + 1.2, HP, 0.06, x, PY + HP / 2, -4, 0).box(W + 1.2, 0.06, 4, x, PY - 0.02, -2, 0);
        for (const s of [1, -1]) b.use(S.concrete, 0x5a564c).box(0.06, HP, 4, x + s * (W / 2 + 0.6), PY + HP / 2, -2, 0);
        b.use(S.concrete, 0x4a463e).box(W + 1.2, 0.05, 4, x, PY + HP + 0.02, -2, 0);
        b.light(0xfff0cc, 0.95).box(0.16, 0.05, 2.6, x, PY + HP - 0.12, -2, 0);
        if (!b.far) {
          // porta-paletes
          b.use(S.paint, 0xd9641c);
          for (const y of [1.45, 2.6]) b.box(W + 0.9, 0.1, 0.08, x, PY + y, -2.75, 0);
          b.use(S.paint, 0x2f5f8a);
          for (const q of [-1.75, 0, 1.75]) b.box(0.09, HP - 0.2, 0.09, x + q, PY + HP / 2 - 0.1, -2.75, 0);
          for (let i = 0; i < 4; i++) palete(b, x - 1.25 + (i % 2) * 2.4, PY + (i > 1 ? 1.5 : 0), -3.3, (i + v) % 3 ? 0 : 1);
          palete(b, x + 0.7, PY, -1.3, (v + 1) % 3);
        }
      }
      enrolar(b, x, PY, W, HP, -0.05, c, ab);
      // batente de espuma, moldura e borracha de encosto
      b.use(S.rubber, 0x1a1b1d);
      for (const s of [1, -1]) b.box(0.32, HP + 0.1, 0.42, x + s * (W / 2 + 0.14), PY + HP / 2, 0.2, b.lo ? 0 : 0.05);
      b.box(W + 0.6, 0.36, 0.46, x, PY + HP + 0.2, 0.2, b.lo ? 0 : 0.05);
      for (const s of [1, -1]) b.box(0.34, 0.62, 0.2, x + s * 1.05, PY - 0.42, PLAT + 0.1, b.lo ? 0 : 0.04);
      b.fine(() => {
        // faixas brancas de alinhar na espuma, botoeira e semáforo de doca
        b.use(S.paint, 0xe6d9a0);
        for (const s of [1, -1]) b.box(0.05, 1.5, 0.01, x + s * (W / 2 + 0.14), PY + 1.5, 0.415, 0);
        b.use(S.plastic, 0xc9ccc8).box(0.24, 0.36, 0.12, x + 2.3, PY + 1.45, 0.1, 0.02);
        b.light(ab ? 0x38c060 : 0xe03a2a, 0.9).cyl(0.07, 0.06, 'z', x + 2.3, PY + 2.15, 0.12, 12, 0.01);
      });
    }
    // marquise em balanço: telha, testeira na cor da empresa, mãos-francesas, luz embaixo
    const my = PY + HP + 0.75;
    b.use(CHAPA, 0xb9bdbc).surf((u, w) => [mix(-m, m, u), my + 0.2 - w * 0.12 + (b.lo ? 0 : (Math.round(u * 48) % 2) * 0.045), 0.05 + w * (PLAT + 0.6)], b.lo ? 1 : 48, 1, { two: 0.05, flip: true, crease: 30 });
    b.use(S.paint, 0xe9e4d6).box(MOD, 0.62, 0.1, 0, my + 0.05, PLAT + 0.7, 0);
    b.use(S.paint, cor).box(MOD, 0.16, 0.12, 0, my - 0.18, PLAT + 0.7, 0);
    b.use(S.iron, 0x4f565b);
    for (const x of [-m + 0.15, 0, m - 0.15]) {
      b.bar([x, my - 1.15, 0.12], [x, my - 0.05, PLAT + 0.2], 0.05, b.lo ? 4 : 6);
      b.box(0.1, 0.12, PLAT + 0.5, x, my, PLAT / 2 + 0.3, 0);
    }
    if (!b.far) for (const x of [-3, 3]) b.light(0xfff0cc, 0.85).box(1.5, 0.05, 0.18, x, my - 0.12, 1.6, 0);
    // testeira alta, onde vai o nome; calha e condutor
    b.use(S.paint, cor).box(MOD, 0.85, 0.1, 0, BEIRAL - 0.62, 0.16, 0);
    b.use(S.paint, cor2).box(MOD, 0.16, 0.12, 0, BEIRAL - 1.2, 0.16, 0);
    b.use([0.45, 0.55, 0.2, 0.15], 0xaeb3b3).box(MOD, 0.24, 0.3, 0, BEIRAL + 0.02, 0.85, b.lo ? 0 : 0.03);
    if (!b.far) b.use(S.plastic, 0xd9d6cc).tube([[m - 0.35, BEIRAL - 0.05, 0.85], [m - 0.35, BEIRAL - 0.35, 0.4], [m - 0.35, BEIRAL - 0.6, 0.28], [m - 0.35, PY + 0.02, 0.28]], 0.075, b.lo ? 5 : 8, 1);
    // cobertura em arco: telha ondulada de verdade, duas telhas de luz e o exaustor que gira com o vento
    const zF = 1.0;
    const zB = -FUNDO - 0.5;
    const teto = (a: number, c: number, k: number, cr: number, up = 0) => b.use(CHAPA, cr).surf((u, t) => [mix(a, c, u), BEIRAL + 0.1 + up + ARCO * (1 - (2 * t - 1) ** 2) + (b.far ? 0 : (Math.round(u * k * 2) % 2) * 0.06), mix(zF, zB, t)], b.far ? 1 : k * 2, b.far ? 6 : b.lo ? 7 : 12, { two: 0.05, crease: 24 });
    teto(-m, m, b.lo ? 10 : 26, 0xa9b0b2);
    if (!b.far) for (const x of [-3, 3]) teto(x - 0.45, x + 0.45, 2, 0xdfe6de, 0.035);
    if (v % 2 === 0) {
      const y = BEIRAL + ARCO + 0.08;
      b.use(S.steel, 0xb8bdc0).lathe([[0.42, -0.1], [0.42, 0.25], [0.5, 0.28], [0.62, 0.55], [0.5, 0.86], [0.12, 0.98], [0, 0.98]], 'y', 0, y, -7, b.lo ? 18 : 16);
      b.fine(() => {
        b.use(S.steel, 0x7f868a);
        for (let i = 0; i < 14; i++) b.box(0.03, 0.5, 0.05, Math.cos(i * 0.449) * 0.6, y + 0.56, -7 + Math.sin(i * 0.449) * 0.6, 0, 0, -i * 0.449);
      });
    }
    // fundo
    b.at(0, 0, -FUNDO, () => chapa(b, -m, m, 0, BEIRAL + 0.1, 0, esc(parede, 0.9)), 0, Math.PI);
    // o que está em cima da plataforma
    if (v % 3 === 0) palete(b, -0.2, PY, 0.95, 0), palete(b, -5.2, PY, 0.95, 3);
    if (v % 3 === 1) palete(b, 0.3, PY, 0.9, 1), palete(b, 5.3, PY, 0.9, 2);
    if (v % 3 === 2) palete(b, 0, PY, 0.9, 3), palete(b, -1.25, PY, 0.95, 0, 0.12);
  }, 74, 0.14);
/** ponta do galpão (lado = +1 fecha em +x): empena, porta de gente, escada da plataforma, janelas altas */
export const ponta = (lado: 1 | -1, cor: number, parede = 0xd8d4c8): THREE.Group =>
  part((b) => {
    const casca = () => {
      const topo = (x: number) => {
        // x local corre para o fundo
        const t = (x + 1) / (FUNDO + 1.5);
        return BEIRAL + 0.08 + ARCO * (1 - (2 * t - 1) ** 2);
      };
      b.at(0, 0, 0, () => {
        b.mud = { y0: -0.1, y1: 1.4, k: 0.5 };
        b.use(REBOCO, 0xb8b2a4).box(FUNDO, 1.9, 0.2, FUNDO / 2, 0.75, 0, 0);
        b.mud = null;
        chapa(b, 0, FUNDO, 1.7, BEIRAL, 0.02, parede, topo);
        b.use(S.paint, cor).box(FUNDO, 0.5, 0.06, FUNDO / 2, 1.95, 0.08, 0);
        for (let i = 0; i < 4; i++) {
          b.use(S.plastic, 0x232a2e).box(1.7, 0.95, 0.06, 5.2 + i * 2.5, 5.6, 0.08, 0);
          if (!b.far) b.use(S.paint, 0xe9e4d8).box(1.8, 0.07, 0.12, 5.2 + i * 2.5, 6.1, 0.09, 0).box(1.8, 0.07, 0.16, 5.2 + i * 2.5, 5.1, 0.1, 0).box(0.06, 0.95, 0.1, 5.2 + i * 2.5, 5.6, 0.09, 0);
        }
        b.use(S.wood, 0x35607a).box(1.05, 2.15, 0.08, 2.2, 1.1, 0.13, b.lo ? 0 : 0.01);
        b.use(S.paint, 0xb3271e).box(0.5, 0.75, 0.2, 4, 1.35, 0.15, b.lo ? 0 : 0.03);
      }, 0, Math.PI / 2);
    };
    if (lado > 0) casca();
    else espelha(b, casca);
    const s = lado;
    // escada e guarda-corpo da plataforma
    b.use(S.concrete, 0xa8a294);
    for (let i = 0; i < 5; i++) b.box(0.32, PY - i * 0.24, PLAT - 0.4, s * (0.16 + i * 0.32), (PY - i * 0.24) / 2 - 0.02, PLAT / 2, 0);
    b.use(S.paint, 0xe0ab20);
    for (const z of [0.25, PLAT - 0.25]) b.bar([s * 0.05, PY, z], [s * 0.05, PY + 1, z], 0.03, 5).bar([s * 1.6, 0.1, z], [s * 1.6, 1.1, z], 0.03, 5).bar([s * 0.05, PY + 1, z], [s * 1.6, 1.1, z], 0.03, 5);
  }, 74, 0.14);
/** roda fn espelhado em x */
function espelha(b: Mb, fn: () => void): void {
  let i = 0;
  b.both(() => (i++ ? fn() : undefined));
}
/** letreiros do galpão: nome da empresa na testeira e número de cada doca (n módulos, centro em x = 0) */
export function placasDoca(n: number, s: Sign, cidade: string): THREE.Group {
  const p = new Painel(1024, 512);
  const claro = s.color === 0xf2b20f || new THREE.Color(s.color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.62;
  const tinta = claro ? '#1d1a14' : '#fffaf0';
  // painel grande em pé na beira do telhado, com estrutura de ferro atrás
  const L = 21;
  const H = 3.1;
  const Y = BEIRAL + 0.5 + H / 2;
  const g = part((b) => {
    b.use(S.paint, esc(s.color, 0.55)).box(L + 0.3, H + 0.3, 0.16, 0, Y, 0.9, b.lo ? 0 : 0.03);
    b.use(S.iron, 0x54595d);
    for (let i = 0; i < 6; i++) {
      const x = -L / 2 + 1 + (i * (L - 2)) / 5;
      b.box(0.14, H + 0.9, 0.14, x, Y - 0.5, 0.74, 0);
      if (!b.far) b.bar([x, Y + H / 2 - 0.3, 0.7], [x, BEIRAL + 0.9, -1.3], 0.05, 4);
    }
    b.fine(() => {
      // refletores de braço por baixo
      for (let i = 0; i < 5; i++) b.use(S.iron, 0x2f3336).bar([-8 + i * 4, Y - H / 2, 0.95], [-8 + i * 4, Y - H / 2 - 0.15, 2], 0.03, 5).box(0.5, 0.16, 0.26, -8 + i * 4, Y - H / 2 - 0.1, 2.05, 0.03);
    });
  }, 90, 0.1);
  p.poe(1020, 150, (x, w, h) => {
    x.fillStyle = css(s.color);
    x.fillRect(0, 0, w, h);
    x.strokeStyle = tinta;
    x.lineWidth = 5;
    x.strokeRect(9, 9, w - 18, h - 18);
    const m = escreve(x, s.name, w / 2 + (s.mark ? h * 0.45 : 0), h * 0.45, h * 0.62, w * (s.mark ? 0.76 : 0.9), tinta, 'rgba(0,0,0,.3)');
    s.mark?.(x, w / 2 - m / 2 - h * 0.1, h / 2, h * 0.36);
    escreve(x, cidade, w / 2 + (s.mark ? h * 0.45 : 0), h * 0.84, h * 0.17, w * 0.8, tinta);
    encarde(x, w, h, 3, 14);
  }, [L, H, 0, Y, 0.99]);
  const d = n * 2;
  for (let i = 0; i < d; i++)
    p.poe(64, 56, (x, w, h) => {
      x.fillStyle = '#f4efe2';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#1b1c1f';
      x.fillRect(3, 3, w - 6, h - 6);
      escreve(x, String(i + 1).padStart(2, '0'), w / 2, h * 0.55, 44, w - 12, '#ffd23c');
    }, [1.05, 0.92, n * 6 - 3 - i * 6, PY + 4.14, PLAT + 0.79]);
  p.poe(360, 56, (x, w, h) => {
    x.fillStyle = '#f1ece0';
    x.fillRect(0, 0, w, h);
    escreve(x, cidade, w / 2, h * 0.54, 40, w - 20, css(esc(s.color, 0.6)));
    encarde(x, w, h, 5, 6);
  }, [5.2, 0.8, n * 6 + 0.07, 4.05, -9, Math.PI / 2], [5.2, 0.8, -n * 6 - 0.07, 4.05, -9, -Math.PI / 2]);
  g.add(p.malha());
  return g;
}
/** escritório de dois andares: janela em fita, brise, marquise, ar-condicionado, caixa d'água */
export const escritorio = (cor: number): THREE.Group =>
  part((b) => {
    b.mud = { y0: -0.1, y1: 0.9, k: 0.5 };
    b.use(S.concrete, 0xb7b1a4).box(13.4, 0.34, 11, 0, 0.02, 0.8, b.lo ? 0 : 0.03);
    b.use(REBOCO, 0xe9e4d8).box(12, 6.6, 8, 0, 3.4, 0, 0);
    b.mud = null;
    b.use(REBOCO, cor).box(3.2, 7.6, 8.4, -4.6, 3.9, 0.1, 0);
    const jan = (x: number, y: number, w: number, h: number, z: number) => {
      b.use([0.08, 0.7, 0, 0], 0x3f5661).box(w, h, 0.05, x, y, z + 0.02, 0);
      b.use(S.paint, 0x2b3034);
      if (!b.far) for (let i = 0; i <= Math.round(w / 1.2); i++) b.box(0.05, h, 0.09, x - w / 2 + (i * w) / Math.round(w / 1.2), y, z + 0.05, 0);
      b.use(S.concrete, 0xcfc9bb).box(w + 0.2, 0.1, 0.34, x, y + h / 2 + 0.05, z + 0.12, 0).box(w + 0.2, 0.08, 0.2, x, y - h / 2 - 0.04, z + 0.08, 0);
    };
    jan(1.5, 5, 8, 1.4, 4);
    jan(3.4, 1.8, 4.4, 1.4, 4);
    for (const s of [1, -1]) b.at(0, 0, 0, () => (jan(-1.2, 5, 3.6, 1.2, 6), jan(-1.2, 1.8, 3.6, 1.2, 6)), 0, (s * Math.PI) / 2);
    // porta de vidro com gente entrando na luz
    b.use(S.plastic, 0x2a2620).box(2, 2.5, 0.06, -0.6, 1.4, 4.0, 0);
    b.light(0xffe6b8, 0.55).box(1.8, 1.0, 0.02, -0.6, 2.0, 4.04, 0);
    b.use(S.paint, 0x2b3034).box(0.07, 2.5, 0.1, -0.6, 1.4, 4.06, 0).box(2.1, 0.08, 0.1, -0.6, 2.66, 4.06, 0);
    b.use(S.paint, cor).box(5, 0.22, 2.4, -0.6, 3.05, 5, b.lo ? 0 : 0.03);
    b.use(S.steel, 0x9aa0a4);
    for (const x of [-2.8, 1.6]) b.cyl(0.07, 2.9, 'y', x, 1.55, 5.9, b.lo ? 16 : 10, 0);
    if (!b.far) {
      b.use(S.paint, esc(cor, 0.8));
      for (let i = 0; i < 9; i++) b.box(0.1, 1.9, 0.5, -2.2 + i * 0.95, 5, 4.35, 0);
      for (const x of [2, 5]) b.use(S.plastic, 0xd9d8d0).box(0.85, 0.6, 0.35, x, 3.35, 4.2, 0.03).use(S.plastic, 0x3a3e40).cyl(0.22, 0.03, 'z', x - 0.1, 3.35, 4.39, 12, 0);
    }
    b.use(S.concrete, 0xcfc9bb).box(8.9, 0.5, 8.3, 1.55, 6.75, 0, 0);
    b.use(S.concrete, 0x8d877b).box(8.4, 0.06, 7.8, 1.55, 6.82, 0, 0);
    b.use(S.plastic, 0x2f6fa8).lathe([[0, 6.85], [0.75, 6.85], [0.85, 7.9], [0.9, 7.94], [0.6, 8.2], [0, 8.25]], 'y', 3.6, 0, -1.8, b.lo ? 22 : 18);
    b.use(S.steel, 0x9aa0a4).cyl(0.05, 5, 'y', -5.2, 9.8, 0, 6, 0);
  }, 64, 0.12);
/** guarita com cancela levantada, zebrado e cones */
export const guarita = (cor: number): THREE.Group =>
  part((b) => {
    b.mud = { y0: -0.05, y1: 0.6, k: 0.5 };
    b.use(S.concrete, 0xb4aea1).box(3, 0.26, 6.4, 0, 0.09, 0, b.lo ? 0 : 0.05);
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) b.use(S.paint, i % 2 ? 0x1d1e20 : 0xe0ab20).box(0.5, 0.16, 0.06, -1.25 + i * 0.5, 0.1, s * 3.2, 0);
    b.use(REBOCO, 0xece7db).box(2.2, 1.15, 2.6, 0, 0.78, 0, b.lo ? 0 : 0.02);
    b.mud = null;
    b.use(S.paint, cor).box(2.24, 0.22, 2.64, 0, 1.3, 0, 0);
    b.glass(0x9fc4cc, 0.32).box(2.1, 1.15, 2.5, 0, 1.96, 0, 0);
    b.use(S.paint, 0x2b3034);
    for (const x of [1.06, -1.06]) for (const z of [1.26, 0, -1.26]) b.box(0.08, 1.2, 0.08, x, 1.96, z, 0);
    b.use(S.concrete, 0xd6d0c2).box(3.1, 0.2, 3.5, 0, 2.66, 0, b.lo ? 0 : 0.04);
    b.use(S.paint, cor).box(3.14, 0.3, 3.54, 0, 2.86, 0, b.lo ? 0 : 0.03);
    if (!b.far) {
      b.use(S.wood, 0x6d5138).box(0.5, 0.06, 2.2, 0.7, 1.42, 0, 0);
      b.use(S.plastic, 0x24282b).box(0.08, 0.36, 0.5, 0.75, 1.65, 0.3, 0).box(0.45, 0.5, 0.45, -0.3, 1.5, -0.2, 0.05);
      b.light(0xfff0cc, 0.9).box(0.9, 0.04, 0.16, 0, 2.54, 0, 0);
      for (const [x, z] of [[1.9, 3.6], [1.9, 2.4], [-1.9, 3.6]]) cone(b, x, z);
    }
    // cancela: caixa, contrapeso e a haste para cima
    b.use(S.paint, 0xe0ab20).box(0.42, 1.05, 0.42, 1.1, 0.7, 2.4, b.lo ? 0 : 0.03);
    b.at(1.1, 1.12, 2.65, () => {
      for (let i = 0; i < 8; i++) b.use(S.paint, i % 2 ? 0xf2eee2 : 0xc4281c).box(0.62, 0.12, 0.05, 0.4 + i * 0.62, 0, 0, 0);
      b.use(S.iron, 0x2f3336).box(0.6, 0.26, 0.12, -0.35, 0, 0, 0);
    }, 0, 0, 1.32);
  }, 50, 0.1);
export function cone(b: Mb, x: number, z: number, y = 0): void {
  b.use(S.plastic, 0x2a2a2a).box(0.38, 0.04, 0.38, x, y + 0.02, z, 0);
  b.use(S.plastic, 0xe0581c).lathe([[0.15, y + 0.04], [0.03, y + 0.7], [0, y + 0.7]], 'y', x, 0, z, b.lo ? 16 : 12);
  b.use(S.plastic, 0xf2eee2).lathe([[0.115, y + 0.26], [0.09, y + 0.4]], 'y', x, 0, z, b.lo ? 16 : 12);
}
/** muro de placa com pilar, chapim e arame no alto: pedaços [x0, z0, x1, z1] numa peça só; `grade` = gradil baixo de ferro */
export const cerco = (l: [number, number, number, number, 'muro' | 'grade'][], cor: number): THREE.Group =>
  part((b) => {
    for (const [x0, z0, x1, z1, tipo] of l) {
      const L = Math.hypot(x1 - x0, z1 - z0);
      b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, () => {
        const n = Math.max(1, Math.round(L / 3));
        b.mud = { y0: -0.2, y1: 0.8, k: 0.55 };
        if (tipo === 'muro') {
          b.use(REBOCO, 0xcac3b2).box(L, 2.5, 0.14, 0, 1.05, 0, 0);
          b.use(REBOCO, cor).box(L, 0.7, 0.17, 0, 0.25, 0, 0);
          b.use(S.concrete, 0xaaa496);
          for (let i = 0; i <= n; i++) b.box(0.26, 2.7, 0.26, -L / 2 + (i * L) / n, 1.12, 0, 0);
          b.box(L, 0.1, 0.24, 0, 2.34, 0, 0);
          if (!b.far) {
            b.use(S.iron, 0x7b7f80);
            for (let i = 0; i <= n; i++) b.bar([-L / 2 + (i * L) / n, 2.4, 0], [-L / 2 + (i * L) / n, 2.95, 0.22], 0.025, 4);
            for (const [y, z] of [[2.62, 0.09], [2.78, 0.15], [2.93, 0.21]]) b.bar([-L / 2, y, z], [L / 2, y, z], 0.012, 3);
          }
        } else {
          b.use(REBOCO, 0xcac3b2).box(L, 0.75, 0.2, 0, 0.18, 0, 0);
          b.mud = null;
          b.use(S.iron, 0x2f4a44);
          for (const y of [0.75, 1.75]) b.box(L, 0.06, 0.05, 0, y, 0, 0);
          for (let i = 0; i <= n; i++) b.box(0.1, 1.9, 0.1, -L / 2 + (i * L) / n, 1, 0, 0);
          b.fine(() => {
            const k = Math.round(L / 0.16);
            for (let i = 1; i < k; i++) b.box(0.022, 1.2, 0.022, -L / 2 + (i * L) / k, 1.2, 0, 0);
          });
          if (b.lo && !b.far) for (let i = 1; i < L / 0.45; i++) b.box(0.035, 1.15, 0.02, -L / 2 + i * 0.45, 1.2, 0, 0);
        }
        b.mud = null;
      }, 0, Math.atan2(-(z1 - z0), x1 - x0));
    }
  }, 90, 0.05);
/** canto de paletes: pilhas de vazio, carga esperando, caçamba de entulho e cones */
export const estoque = (v: number): THREE.Group =>
  part((b) => {
    const T = v ? [0, 1, 0, 3, 3, 2] : [3, 3, 3, 0, 1, 2];
    T.forEach((q, i) => palete(b, (i % 3) * 1.55 - 1.5, 0, Math.floor(i / 3) * 1.4 - 0.7, q, (rnd(i + v) - 0.5) * 0.16));
    palete(b, -1.5, v ? 1.62 : 1.16, -0.7, v ? 0 : 3, 0.08);
    if (v) {
      // caçamba de entulho
      b.use([0.5, 0.2, 0.4, 0.35], 0xb8862a).loft([[-1.5, 0.9, 0.1], [-1.9, 1.05, 1.25]].map(([z, w, y]) => [[-w, y, z], [w, y, z], [w, y, -z], [-w, y, -z]] as [number, number, number][]), 20);
      b.use(S.soil, 0x7a6a58).box(1.9, 0.2, 3.4, 0, 1.2, 0, 0);
    }
    cone(b, 2.5, 1.2), cone(b, -2.6, 1.1);
  }, 46, 0.12);
/* ------------------------------ Ceasa ------------------------------ */
/** [nome do box, cor da testeira, cor da fruta] — inventados */
export const BOXES: [string, number, number][] = [
  ['Banana do Nonô', 0xf0bd1c, 0xe8c832], ['Tomate Cru & Cia', 0xc4281c, 0xd23a24], ['Rei do Chuchu', 0x2f8a3c, 0x9cc85a],
  ['Abacaxi Resolvido', 0x1f4f86, 0xd9962a], ['Dona Mexerica', 0xe0721c, 0xe87a1c], ['Alface Zen', 0xf1ece0, 0x6fb03c],
  ['Melancia do Juca', 0x1f6b48, 0x3f7a3a], ['Batata Quente', 0xf0bd1c, 0xb98a52], ['Cebola sem Choro', 0x7a3a6a, 0xc98a5a],
  ['Mamão com Açúcar', 0xe0721c, 0xe89a3a], ['Pepino Nenhum', 0xf1ece0, 0x3f7a3a], ['Uva Passa Lá', 0x5a3a78, 0x5a2f62],
  ['Laranja Madura', 0x2f8a3c, 0xe8861c], ['Zé da Mandioca', 0xc4281c, 0x9a7050], ['Milho Verde Mar', 0x1f4f86, 0xe0c03a],
  ['Manga Curta', 0xf0bd1c, 0xd9702a], ['Quiabo Liso', 0x2c6f7d, 0x5a8f3a], ['Coco Loco', 0x6a4a30, 0x5f8a3f],
  ['Limão Sorriso', 0x3f8a2c, 0xa8c83a], ['Beterraba & Filhas', 0x8a2348, 0x7a2348], ['Caju Amigo', 0xe0721c, 0xd9602a],
];
/** caixa de feira cheia: ripas e fruta com volume */
function caixa(b: Mb, x: number, y: number, z: number, cor: number, k: number, ry = 0): void {
  b.at(x, y, z, () => {
    const c = k % 3 ? 0xa98456 : [0x2f7a4a, 0x2a5f9e, 0xc4502a][k % 9 === 0 ? 0 : k % 2 ? 1 : 2];
    if (b.lo) return void b.use(S.wood, c).box(0.62, 0.3, 0.44, 0, 0.15, 0, 0).use([0.6, 0, 0, 0], cor).box(0.54, 0.08, 0.37, 0, 0.32, 0, 0);
    b.use(S.wood, c);
    for (const s of [1, -1]) b.box(0.62, 0.11, 0.02, 0, 0.08, s * 0.21, 0).box(0.62, 0.09, 0.02, 0, 0.22, s * 0.21, 0).box(0.02, 0.27, 0.42, s * 0.3, 0.135, 0, 0);
    b.use([0.55, 0, 0, 0], cor);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.ball(0.085, -0.21 + i * 0.14, 0.25 + rnd(i * 3 + j + k) * 0.05, -0.13 + j * 0.13, 5, 1, 0.95, 1);
  }, 0, ry);
}
export const PC = 1.05;
/** módulo do Ceasa: três boxes de 4 m debaixo de um arco inteiro, com a casca do telhado passando por cima da plataforma */
export const boxe = (v: number): THREE.Group =>
  part((b) => {
    const m = MOD / 2;
    const P = 3.4;
    b.mud = { y0: -0.1, y1: 1.3, k: 0.5 };
    b.use(S.concrete, 0xb5aea0).box(MOD, PC + 0.3, P, 0, PC / 2 - 0.15, P / 2, 0);
    b.use(S.rubber, 0x1c1c1e);
    for (let i = 0; i < 6; i++) b.box(0.3, 0.4, 0.14, -5 + i * 2, PC - 0.35, P + 0.06, 0);
    b.mud = null;
    const z = b.lo ? 6 : 24;
    for (let i = 0; i < z; i++) b.use([0.5, 0.2, 0.3, 0.15], i % 2 && !b.lo ? 0x1d1e20 : 0xe0ab20).box(MOD / z, 0.14, 0.06, -m + ((i + 0.5) * MOD) / z, PC - 0.06, P + 0.02, 0);
    // arco: a parede da frente recuada, pintada, e a casca grossa de telha
    const HB = 6.2;
    const R = 3.5;
    const arco = (x: number) => HB + R * (1 - (x / m) ** 2);
    chapa(b, -m, m, HB - 0.05, HB, 0.0, 0xdcd6c6, (x) => Math.max(HB, arco(x) - 0.1));
    const nz = b.far ? 1 : b.lo ? 14 : 34;
    const na = b.far ? 6 : b.lo ? 9 : 16;
    b.use([0.8, 0.1, 0.35, 0.3], 0xa9a69c).surf((u, w) => {
      const x = mix(-m, m, w);
      return [x, arco(x) + (b.far ? 0 : (Math.round(u * nz * 2) % 2) * 0.09), mix(P + 1.5, -FUNDO - 0.5, u)];
    }, nz * 2, na, { crease: 26, two: 0.12, flip: true });
    // beirada da casca: anel claro que desenha o arco
    b.use(S.concrete, 0xd6d1c4);
    for (let i = 0; i < na; i++) {
      const a = mix(-m, m, i / na);
      const c = mix(-m, m, (i + 1) / na);
      b.box(Math.hypot(c - a, arco(c) - arco(a)) + 0.04, 0.34, 0.22, (a + c) / 2, (arco(a) + arco(c)) / 2 - 0.05, P + 1.5, 0, 0, 0, Math.atan2(arco(c) - arco(a), c - a));
    }
    // calha entre arcos e coluna em Y na beira da plataforma
    b.use(S.concrete, 0xb9b3a5).box(0.5, 0.35, FUNDO + P + 2, m, HB - 0.05, (P + 1.5 - FUNDO) / 2, 0).box(0.42, HB - PC, 0.42, m, (HB + PC) / 2, P - 0.4, 0);
    if (!b.far) for (const s of [1, -1]) b.bar([m, HB - 1.6, P - 0.4], [m + s * 1.1, HB + 0.9, P - 0.4], 0.13, 6);
    // laje das testeiras
    b.use(S.concrete, 0xc6c0b2).box(MOD, 0.16, 1.3, 0, HB - 1.95 + 0.0, 0.6, 0);
    for (let i = 0; i < 3; i++) {
      const q = v * 3 + i;
      const [, cor, fr] = BOXES[q % BOXES.length];
      const x = -4 + i * 4;
      const H = HB - 2.05 - PC;
      // pilares na cor do box, testeira do letreiro
      b.use(REBOCO, cor);
      for (const s of [1, -1]) b.box(0.36, H, 0.5, x + s * 1.82, PC + H / 2, 0.1, 0);
      b.use(S.paint, cor).box(3.94, 1.7, 0.16, x, HB - 0.98, 0.62, 0);
      const ab = [1, 0.35, 1, 0, 1, 1, 0.6][q % 7];
      if (ab > 0) {
        b.use(REBOCO, 0xb8b2a2).box(3.3, H, 0.06, x, PC + H / 2, -4.4, 0);
        for (const s of [1, -1]) b.use(REBOCO, 0x9f998a).box(0.06, H, 4.4, x + s * 1.64, PC + H / 2, -2.2, 0);
        b.use(S.concrete, 0x837c6e).box(3.3, 0.05, 4.4, x, PC + 0.0, -2.2, 0).box(3.3, 0.05, 4.4, x, PC + H, -2.2, 0);
        b.light(0xfff0cc, 0.95).box(1.8, 0.05, 0.14, x, PC + H - 0.1, -1.4, 0);
        // parede de caixas no fundo e balcão
        if (b.far) b.use([0.6, 0, 0, 0], fr).box(2.9, 1.4, 0.6, x, PC + 0.7, -3.4, 0);
        else {
          for (let k = 0; k < 4; k++) for (let j = 0; j < 4 - (q + k) % 2; j++) caixa(b, x - 1.1 + k * 0.72, PC + j * 0.33, -3.3, j % 2 ? fr : BOXES[(q + 4) % 21][2], q + k + j);
          b.use(S.wood, 0x8a6a48).box(1.5, 0.95, 0.5, x + 0.75, PC + 0.47, -1.5, 0);
          b.use(S.steel, 0xb9bfc2).box(0.4, 0.28, 0.4, x + 0.5, PC + 1.08, -1.5, 0);
        }
      }
      enrolar(b, x, PC, 3.28, H, -0.12, [0x2f7a4a, 0xc7402c, 0x2a5f9e, 0xd9d6cc][q % 4], ab);
      // pilhas na boca do box: três fileiras em escada
      if (q % 7 !== 3) for (let k = 0; k < (b.far ? 1 : 4); k++) {
        if (b.far) b.use([0.6, 0, 0, 0], fr).box(1.4, 0.9, 0.9, x - 0.9, PC + 0.45, 1.2, 0);
        else for (let j = 0; j < 4 - (k > 1 ? 1 : 0) - (q % 2); j++) caixa(b, x - 1.25 + (k % 2) * 0.68, PC + j * 0.33, 1.0 + (k > 1 ? 0.52 : 0), fr, q * 5 + k + j, (rnd(q + k + j) - 0.5) * 0.12);
      }
      if (!b.far && q % 3 === 1) {
        // carrinho de mão de feirante
        b.use(S.wood, 0x8a6a48).box(0.8, 0.07, 1.6, x + 1.1, PC + 0.45, 1.9, 0, 0.1);
        b.use(S.rubber, 0x1c1c1e).cyl(0.22, 0.08, 'x', x + 0.66, PC + 0.22, 1.5, 10, 0).cyl(0.22, 0.08, 'x', x + 1.54, PC + 0.22, 1.5, 10, 0);
        b.use(S.wood, 0x73563a).box(0.05, 0.05, 1, x + 0.78, PC + 0.62, 3.0, 0, -0.25).box(0.05, 0.05, 1, x + 1.42, PC + 0.62, 3.0, 0, -0.25);
        for (let j = 0; j < 2; j++) caixa(b, x + 1.1, PC + 0.5 + j * 0.33, 1.7, fr, q + j);
      }
    }
    b.at(0, 0, -FUNDO, () => chapa(b, -m, m, 0, HB, 0, 0xc9c2b2, (x) => arco(x) - 0.05), 0, Math.PI);
  }, 74, 0.14);
/** fechamento lateral do Ceasa: parede pintada até a calha */
export const boxePonta = (lado: 1 | -1): THREE.Group =>
  part((b) => {
    b.mud = { y0: -0.1, y1: 1.2, k: 0.5 };
    b.use(REBOCO, 0xe0d9c6).box(0.3, 6.2, FUNDO, lado * 0.1, 3.1, -FUNDO / 2, 0);
    b.use(REBOCO, 0x2f7a4a).box(0.34, 1.3, FUNDO + 0.02, lado * 0.1, 0.65, -FUNDO / 2, 0);
    b.mud = null;
    b.use(S.concrete, 0xb9b3a5).box(0.42, 5.2, 0.42, lado * 0.1, 3.6, 3, 0);
    for (let i = 0; i < 5; i++) b.use(S.concrete, 0xa8a294).box(0.32, PC - i * 0.21, 2.6, lado * (0.16 + i * 0.32), (PC - i * 0.21) / 2 - 0.02, 1.6, 0);
    for (let i = 0; i < 4; i++) b.use(S.plastic, 0x2a3034).box(0.08, 0.8, 1.6, lado * 0.27, 4.8, -2.5 - i * 3.3, 0);
  }, 74, 0.14);
/** letreiros dos boxes, número de cada um e o painel do pavilhão */
export function placasCeasa(n: number, cidade: string): THREE.Group {
  const g = new THREE.Group();
  const p = new Painel(1024, 1024);
  for (let i = 0; i < n * 3; i++) {
    const [nome, cor, fr] = BOXES[i % BOXES.length];
    const m = Math.floor(i / 3);
    // o módulo m fica em x = (n − 1) / 2 · 12 − 12 m; o box k dele em −4 + 4 k
    const x0 = ((n - 1) / 2 - m) * MOD - 4 + (i % 3) * 4;
    const claro = new THREE.Color(cor).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
    const tinta = claro ? '#1d1a14' : '#fffaf0';
    p.poe(252, 108, (x, w, h) => {
      x.fillStyle = css(cor);
      x.fillRect(0, 0, w, h);
      // fruta desenhada: bola com brilho e folha
      const r = h * 0.27;
      const fx = i % 2 ? w - r - 12 : r + 12;
      const f = x.createRadialGradient(fx - r * 0.3, h * 0.42 - r * 0.3, r * 0.1, fx, h * 0.42, r);
      f.addColorStop(0, '#fff6d8');
      f.addColorStop(0.3, css(fr));
      f.addColorStop(1, css(esc(fr, 0.55)));
      x.fillStyle = f;
      x.beginPath();
      x.arc(fx, h * 0.42, r, 0, 7);
      x.fill();
      x.fillStyle = '#2f7a34';
      x.beginPath();
      x.ellipse(fx + r * 0.4, h * 0.42 - r * 1.02, r * 0.5, r * 0.2, -0.5, 0, 7);
      x.fill();
      const pal = nome.split(' ');
      const meio = Math.ceil(pal.length / 2);
      const cx = i % 2 ? (w - r * 2 - 16) / 2 : w / 2 + r + 8;
      escreve(x, pal.slice(0, meio).join(' '), cx, h * 0.27, 44, w - r * 2 - 30, tinta, 'rgba(0,0,0,.22)');
      escreve(x, pal.slice(meio).join(' '), cx, h * 0.62, 44, w - r * 2 - 30, tinta, 'rgba(0,0,0,.22)');
      x.fillStyle = 'rgba(0,0,0,.28)';
      x.fillRect(0, h * 0.83, w, h * 0.17);
      escreve(x, `BOX ${101 + i}`, w / 2, h * 0.925, 16, w, '#fff6dc');
      encarde(x, w, h, i, 5);
    }, [3.8, 1.62, x0, 5.22, 0.71]);
  }
  p.poe(1020, 130, (x, w, h) => {
    x.fillStyle = '#1f6b48';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#f0bd1c';
    x.lineWidth = 6;
    x.strokeRect(8, 8, w - 16, h - 16);
    escreve(x, `CEASA · ${cidade}`, w / 2, h * 0.54, 84, w * 0.9, '#fff6dc', 'rgba(0,0,0,.3)');
    encarde(x, w, h, 9, 12);
  }, [17, 2.17, 0, 11.6, 3.4]);
  g.add(part((b) => {
    b.use(S.paint, 0x174f35).box(17.3, 2.45, 0.16, 0, 11.6, 3.3, 0);
    b.use(S.iron, 0x54595d);
    for (let i = 0; i < 5; i++) b.box(0.14, 3.2, 0.14, -7 + i * 3.5, 11, 3.15, 0).bar([-7 + i * 3.5, 12.4, 3.1], [-7 + i * 3.5, 8.6, 0.6], 0.05, 4);
  }, 90, 0.1), p.malha());
  return g;
}
/** semirreboque parado: 13 m, baú de alumínio frisado ou lona de correr. Pino-rei em z = 0, para-choque traseiro em z = −12 */
export function semi(b: Mb, cor: number, lona: boolean): void {
  const z0 = -12;
  const z1 = 1.15;
  const L = z1 - z0;
  const zc = (z0 + z1) / 2;
  b.mud = { y0: 0.3, y1: 2, k: 0.4 };
  b.use(lona ? [0.75, 0, 0.12, 0.05] : [0.42, 0.35, 0.12, 0.05], cor).box(2.54, 2.72, L, 0, 2.62, zc, b.lo ? 0 : 0.03);
  if (!b.far) {
    const n = b.lo ? 20 : 40;
    if (lona) {
      // sider: a lona faz barriga entre as fitas de amarrar
      b.use([0.75, 0, 0.12, 0.05], cor).both(() => b.surf((u, v) => [1.275 + 0.035 * Math.abs(Math.sin(u * Math.PI * 14)) * Math.sin(v * Math.PI), 1.42 + v * 2.42, z0 + 0.06 + u * (L - 0.12)], b.lo ? 42 : 112, b.lo ? 2 : 5, { flip: true }));
      b.use(S.plastic, 0x1d2022).both(() => { for (let i = 0; i <= 14; i++) b.box(0.014, 2.5, 0.05, 1.285, 2.6, z0 + 0.06 + (i * (L - 0.12)) / 14, 0).box(0.03, 0.12, 0.07, 1.3, 1.42, z0 + 0.06 + (i * (L - 0.12)) / 14, 0); });
    } else b.use([0.42, 0.45, 0.1, 0.05], esc(cor, 0.93)).both(() => { for (let i = 0; i <= n; i++) b.box(0.036, 2.5, 0.1, 1.28, 2.62, z0 + 0.1 + (i * (L - 0.2)) / n, 0); });
    b.mud = null;
    // traseira: batente, duas portas, quatro varões com punho e trinco, dobradiças, luzes de cima
    b.use([0.45, 0.6, 0.15, 0.05], 0xbfc4c6).box(2.6, 0.14, 0.08, 0, 3.98, z0 - 0.02, 0).box(2.6, 0.16, 0.1, 0, 1.26, z0 - 0.02, 0).both(() => b.box(0.1, 2.8, 0.08, 1.25, 2.62, z0 - 0.02, 0));
    b.use(S.rubber, 0x17191a).box(0.03, 2.56, 0.012, 0, 2.62, z0 - 0.008, 0);
    b.both(() => {
      b.use([0.4, 0.85, 0.12, 0], 0xb9bfc2);
      for (const x of [0.28, 0.86]) {
        b.cyl(0.02, 2.62, 'y', x, 2.62, z0 - 0.05, b.lo ? 16 : 10, 0).box(0.34, 0.045, 0.03, x - 0.13, 1.95, z0 - 0.075, 0).box(0.07, 0.11, 0.05, x - 0.28, 1.95, z0 - 0.05, 0);
        for (const y of [1.4, 3.84]) b.box(0.09, 0.08, 0.05, x, y, z0 - 0.05, 0);
      }
      for (const y of [1.55, 2.25, 2.95, 3.65]) b.box(0.15, 0.09, 0.04, 1.17, y, z0 - 0.04, 0);
      b.light(0xc4281c, 0.4).box(0.14, 0.07, 0.03, 1.12, 3.98, z0 - 0.07, 0);
      // faixa refletiva na lateral e atrás
      for (let i = 0; i < 16; i++) b.light(i % 2 ? 0xf2efe6 : 0xc4281c, 0.22).box(0.012, 0.055, 0.3, 1.335, 1.32, z0 + 0.6 + i * 0.8, 0);
      for (let i = 0; i < 4; i++) b.light(i % 2 ? 0xf2efe6 : 0xc4281c, 0.22).box(0.3, 0.055, 0.012, 0.15 + i * 0.31, 1.26, z0 - 0.076, 0);
      // proteção lateral
      b.use(S.steel, 0xb4b9bc).box(0.04, 0.1, 3.6, 1.2, 0.98, -4.6, 0).box(0.04, 0.1, 3.6, 1.2, 0.68, -4.6, 0);
    });
    b.use(S.plastic, 0xf0eee6).box(0.42, 0.13, 0.012, 0, 0.92, z0 - 0.03, 0).decal('plate', 0.4, 0.13, 0, 0.92, z0 - 0.038, Math.PI);
  }
  b.mud = null;
  b.use([0.45, 0.5, 0.2, 0.1], 0xc9cccb).both(() => b.box(0.08, 0.16, L, 1.29, 3.96, zc, 0).box(0.08, 0.2, L, 1.29, 1.3, zc, 0));
  b.use(S.iron, 0x2b2e31).both(() => b.box(0.14, 0.34, L - 1, 0.5, 1.05, zc - 0.4, 0));
  b.box(2.4, 0.16, 0.12, 0, 0.62, z0 + 0.1, 0);
  // caixa de ferramenta, estepe e patola
  b.use(S.plastic, 0x25282a).both(() => b.box(0.35, 0.5, 1, 1.0, 0.86, -5, b.lo ? 0 : 0.03).box(0.12, 0.95, 0.12, 0.8, 0.52, -2.2, 0).box(0.3, 0.05, 0.3, 0.8, 0.03, -2.2, 0));
  for (const z of [-8, -9.25, -10.5]) {
    const r = 0.52;
    b.both(() => {
      b.use(S.rubber, 0x1a1b1c).lathe([[0.28, -0.29], [r - 0.05, -0.29], [r, -0.24], [r, 0.24], [r - 0.05, 0.29], [0.28, 0.29]], 'x', 0.98, r, z, b.lo ? 27 : 22);
      b.use(S.steel, 0xb4b8ba).lathe([[0.29, 0.27], [0.24, 0.12], [0.1, 0.14], [0.09, 0.24], [0, 0.24]], 'x', 0.98, r, z, b.lo ? 22 : 18);
    });
    b.use(S.iron, 0x2b2e31).cyl(0.07, 1.7, 'x', 0, r, z, 7, 0);
  }
  b.use(S.plastic, 0x1f2123).both(() => b.box(0.6, 0.5, 0.03, 0.95, 0.62, -11.35, 0));
  if (!b.far) for (const s of [1, -1]) b.use(S.plastic, 0x17191a).box(0.52, 0.18, 0.05, s * 0.93, 0.9, z0 + 0.0, 0).light(0xc4281c, 0.35).box(0.26, 0.13, 0.03, s * 1.03, 0.9, z0 - 0.03, 0).light(0xf0941c, 0.35).box(0.1, 0.13, 0.03, s * 0.82, 0.9, z0 - 0.03, 0);
}

/* ------------------------------ piso ------------------------------ */
let grao: THREE.Texture | null = null;
let blocos: THREE.Texture | null = null;
let manchas: THREE.Texture | null = null;
const tela = (n: number, f: (x: CanvasRenderingContext2D) => void, rep = true): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
/** asfalto velho: brita à mostra e rachadura fina, sem emenda */
const texAsfalto = () => (grao ??= tela(512, (x) => {
  x.fillStyle = '#8a8987';
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(96 + rnd(i) * 90);
    x.fillStyle = `rgba(${v},${v},${v - 4},.55)`;
    x.fillRect(rnd(i + 0.3) * 512, rnd(i + 0.7) * 512, 1 + rnd(i + 0.1) * 2, 1 + rnd(i + 0.2) * 2);
  }
  x.strokeStyle = 'rgba(52,50,48,.32)';
  for (let i = 0; i < 5; i++) {
    x.lineWidth = 0.7 + rnd(i) * 1.2;
    x.beginPath();
    let px = 60 + rnd(i + 5) * 390;
    let py = 60 + rnd(i + 6) * 390;
    x.moveTo(px, py);
    for (let k = 0; k < 9; k++) x.lineTo((px = Math.max(4, Math.min(508, px + (rnd(i * 9 + k) - 0.5) * 60))), (py = Math.max(4, Math.min(508, py + (rnd(i * 7 + k + 0.5) - 0.4) * 50))));
    x.stroke();
  }
}));
/** bloquete sextavado */
const texBloquete = () => (blocos ??= tela(512, (x) => {
  x.fillStyle = '#4e4a45';
  x.fillRect(0, 0, 512, 512);
  const r = 512 / 12;
  const h = 512 / 14;
  for (let j = -1; j < 15; j++)
    for (let i = -1; i < 13; i++) {
      const cx = (i + (j & 1 ? 0.5 : 0)) * r + r / 2;
      const cy = j * h + h / 2;
      const v = 0.86 + rnd(((i + 12) % 12) * 31 + ((j + 14) % 14)) * 0.26;
      x.fillStyle = `rgb(${Math.round(146 * v)},${Math.round(140 * v)},${Math.round(132 * v)})`;
      x.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        x.lineTo(cx + Math.cos(a) * r * 0.54, cy + Math.sin(a) * h * 0.63);
      }
      x.fill();
    }
  for (let i = 0; i < 2500; i++) (x.fillStyle = `rgba(40,34,28,${rnd(i) * 0.25})`), x.fillRect(rnd(i + 0.3) * 512, rnd(i + 0.7) * 512, 2, 2);
}));
/** 2×2: óleo pingado · freada · remendo · poça seca de terra */
const texMancha = () => (manchas ??= tela(512, (x) => {
  const bolha = (cx: number, cy: number, r: number, c: string, a: number) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${c},${a})`);
    g.addColorStop(0.6, `rgba(${c},${a * 0.7})`);
    g.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  for (let i = 0; i < 26; i++) bolha(128 + (rnd(i) - 0.5) * 130, 128 + (rnd(i + 0.4) - 0.5) * 130, 12 + rnd(i + 0.8) * 40, '30,27,25', 0.17);
  for (const q of [330, 408]) for (let i = 0; i < 9; i++) {
    x.strokeStyle = `rgba(20,19,19,${0.12 + rnd(i) * 0.2})`;
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(q + i * 3.4 - 14, 14 + rnd(i) * 40);
    x.quadraticCurveTo(q + i * 3.4, 128, q + i * 3.4 + 16, 242 - rnd(i + 3) * 40);
    x.stroke();
  }
  // remendo: retângulo torto de asfalto novo com piche na emenda
  x.fillStyle = 'rgba(34,33,34,.5)';
  x.beginPath();
  for (const [a, b] of [[36, 316], [120, 308], [222, 320], [216, 390], [224, 446], [130, 458], [34, 450], [42, 380]]) x.lineTo(a, b);
  x.closePath();
  x.fill();
  x.strokeStyle = 'rgba(16,15,15,.55)';
  x.lineWidth = 4;
  x.stroke();
  for (let i = 0; i < 22; i++) bolha(384 + (rnd(i + 2) - 0.5) * 140, 384 + (rnd(i + 2.4) - 0.5) * 140, 16 + rnd(i + 2.8) * 46, '120,92,62', 0.32);
  // quadradinho branco: a pintura de chão usa esta mesma textura, tingida por vértice
  x.clearRect(480, 0, 32, 32);
  x.fillStyle = '#fff';
  x.fillRect(480, 0, 32, 32);
}, false));
const PISO = new Map<string, THREE.Material>();
const mat = (k: string, f: () => THREE.Material) => PISO.get(k) ?? (PISO.set(k, f()), PISO.get(k)!);
export type Tira = [s0: number, l0: number, s1: number, l1: number, larg: number, cor: number];
/** piso do pátio colado no terreno: `p(s, lat)` devolve o ponto do chão. Uma malha opaca (chão e pintura) e uma de manchas */
/** vira para cima todo triângulo que ficou de costas (o lado da pista decide o sentido) */
function paraCima(P: number[], I: number[]): void {
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
    if ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]) < 0) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  }
}
export function piso(p: (s: number, l: number) => [number, number, number], o: { s0: number; s1: number; l0: number; l1: number; bloquete: boolean; /** o chão já é o do lugar: só pintura e manchas */ soTinta?: boolean; tiras: Tira[]; manchas: [number, number, number, number, number][]; /** sombra de contato do que está parado: centro, meia-largura em s e em lat, borda */ sombras?: [number, number, number, number, number][] }): THREE.Mesh[] {
  const P: number[] = [];
  const C: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  const v = (s: number, l: number, up: number, cor: THREE.Color, k: number, tex: number) => {
    const q = p(s, l);
    P.push(q[0], q[1] + up, q[2]);
    C.push(cor.r * k, cor.g * k, cor.b * k);
    U.push((s - o.s0) * tex, l * tex);
    return P.length / 3 - 1;
  };
  const tex = o.bloquete ? 0.3 : 0.17;
  const nS = Math.round((o.s1 - o.s0) / 3.5);
  const nL = Math.max(1, Math.round(Math.abs(o.l1 - o.l0) / 3));
  const base = new THREE.Color(o.bloquete ? 0xf4ece2 : 0xd6d4d0);
  for (let i = 0; i <= nS; i++)
    for (let j = 0; j <= nL; j++) {
      const s = mix(o.s0, o.s1, i / nS);
      const l = mix(o.l0, o.l1, j / nL);
      // manchas largas de uso: clareia e escurece devagar
      const k = 0.86 + 0.2 * Math.sin(s * 0.13 + Math.sin(l * 0.21) * 1.7) * Math.sin(l * 0.17 + 1.3) + (rnd(i * 31 + j) - 0.5) * 0.1;
      v(s, l, 0.012, base, k, tex);
    }
  const quad = (a: number, b: number, d: number, e: number) => I.push(a, b, d, a, d, e);
  for (let i = 0; i < nS; i++) for (let j = 0; j < nL; j++) quad(i * (nL + 1) + j, i * (nL + 1) + j + 1, (i + 1) * (nL + 1) + j + 1, (i + 1) * (nL + 1) + j);
  paraCima(P, I);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(I);
  const chao = new THREE.Mesh(g, mat(o.bloquete ? 'b' : 'a', () => new THREE.MeshLambertMaterial({ map: o.bloquete ? texBloquete() : texAsfalto(), vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })));
  chao.receiveShadow = true;
  // manchas
  const MP: number[] = [];
  const MU: number[] = [];
  const MI: number[] = [];
  const MC: number[] = [];
  const c = new THREE.Color();
  const depois = (): void => {
    for (const [s, l, a, b, borda] of o.sombras ?? []) {
      const j = MP.length / 3;
      for (const e of [0, borda]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = p(s + x * (a + e), l + y * (b + e));
        MP.push(q[0], q[1] + 0.045, q[2]);
        MU.push(496 / 512, 1 - 16 / 512);
        MC.push(0, 0, 0, e ? 0 : 0.6);
      }
      MI.push(j, j + 1, j + 2, j, j + 2, j + 3);
      for (let k = 0; k < 4; k++) MI.push(j + k, j + 4 + k, j + 4 + ((k + 1) % 4), j + k, j + 4 + ((k + 1) % 4), j + ((k + 1) % 4));
    }
  };
  o.manchas.forEach(([s, l, r, tipo, giro], i) => {
    const x = Math.cos(giro);
    const y = Math.sin(giro);
    const u0 = tipo % 2 ? 0.5 : 0;
    const v0 = tipo > 1 ? 0 : 0.5;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const q = p(s + (a * x - b * y) * r, l + (a * y + b * x) * r);
      MP.push(q[0], q[1] + 0.034 + (i % 4) * 0.002, q[2]);
      // o canto de cima do segundo quadro é o branco da pintura: a mancha não chega nele
      const e = tipo === 1 ? 0.17 : 0.25;
      MU.push(u0 + 0.25 + a * e, v0 + 0.25 + b * e);
      MC.push(1, 1, 1, 1);
    }
    MI.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  for (const [s0, l0, s1, l1, w, cor] of o.tiras) {
    c.setHex(cor);
    const d = Math.hypot(s1 - s0, l1 - l0) || 1;
    const nx = (-(l1 - l0) / d) * w * 0.5;
    const nz = ((s1 - s0) / d) * w * 0.5;
    const n = Math.max(1, Math.round(d / 7));
    for (let i = 0; i <= n; i++) {
      const s = mix(s0, s1, i / n);
      const l = mix(l0, l1, i / n);
      const k = 0.72 + rnd(i * 3 + s0 + l0) * 0.25;
      for (const e of [-1, 1]) {
        const q = p(s + nx * e, l + nz * e);
        MP.push(q[0], q[1] + 0.03, q[2]);
        MU.push(496 / 512, 1 - 16 / 512);
        MC.push(c.r * k, c.g * k, c.b * k, 1);
      }
      const j = MP.length / 3;
      if (i) MI.push(j - 4, j - 3, j - 1, j - 4, j - 1, j - 2);
    }
  }
  depois();
  paraCima(MP, MI);
  const h = new THREE.BufferGeometry();
  h.setAttribute('color', new THREE.Float32BufferAttribute(MC, 4));
  h.setAttribute('position', new THREE.Float32BufferAttribute(MP, 3));
  h.setAttribute('uv', new THREE.Float32BufferAttribute(MU, 2));
  h.setAttribute('normal', new THREE.Float32BufferAttribute(MP.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  h.setIndex(MI);
  const suja = new THREE.Mesh(h, mat('m', () => new THREE.MeshLambertMaterial({ map: texMancha(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -60 })));
  suja.receiveShadow = true;
  for (const m of [chao, suja]) m.userData.own = true;
  if (o.soTinta) return g.dispose(), [suja];
  return [chao, suja];
}


