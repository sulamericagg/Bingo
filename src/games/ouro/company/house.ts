/* ============================================================
 *  OURO TRUCK — ESCRITÓRIO VISTO DE CIMA, em corte, sem telhado, com o pátio e o caminhão do jogador do lado de fora.
 *    const v = new House(renderer, truck, tier);  v.enter(co, premises);  v.sync();  v.room('copa');  v.render(W, H, dt);
 *  Metros; +z e +x são os lados virados para a câmera: ali as paredes são baixas, para nada ficar escondido.
 * ============================================================ */
import * as THREE from 'three';
import type { Tier } from '../../../core/quality';
import { S } from '../../../3d/model/mats';
import { Mb, part } from '../../../3d/model/mb';
import type { Hauler } from '../../../3d/vehicle/custom/hauler';
import { host, type Body } from '../host';
import { drawItem, leaves, workDesk } from './furniture';
import { comfort, IN, levelOf, ROOMS, type ItemId, type Premises, type RoomId } from './premises';
import { OFFICE, type Company } from './staff';

type R4 = [number, number, number, number];
/** salas: x0, z0, x1, z1 */
export const RECT: Record<RoomId, R4> = { chefe: [-8, -4.3, -3.6, 0], trabalho: [-3.6, -4.3, 3.8, 0], copa: [3.8, -4.3, 8, 0], recepcao: [-3.6, 0, 4.2, 4.2], banheiro: [4.2, 0, 8, 4.2] };
const TALL = 2.5;
const CUT = 1.12;
const T = 0.14;
/** onde fica cada móvel: x, z, rumo */
const SPOT: Record<ItemId, [number, number, number]> = {
  balcao: [0.2, 1.35, 0], sofa: [-3.5, 2.6, Math.PI / 2], bebida: [2.05, 0.08, 0], tv: [-3.53, 0.95, Math.PI / 2], planta: [3.65, 3.5, 0],
  mesa: [-6.1, -2.75, 0], estante: [-4.35, -4.23, 0], poltrona: [-7.93, -1.05, Math.PI / 2], quadro: [-6.1, -4.23, 0],
  mesas: [-0.4, -2.1, 0], arquivo: [3.05, -4.23, 0], impressora: [3.72, -2.55, -Math.PI / 2], mapa: [-1.2, -4.23, 0], ar: [1.5, -4.23, 0],
  geladeira: [7.45, -4.23, 0], fogao: [5.6, -4.23, 0], jantar: [6.1, -1.55, 0], cafe: [3.88, -2.5, Math.PI / 2],
  vaso: [7.35, 0.1, 0], pia: [5.45, 0.1, 0], chuveiro: [7.9, 3.35, -Math.PI / 2],
};
/** mesas de trabalho: a ordem em que aparecem */
const DESKS: [number, number][] = [[-0.3, -2.35], [-2.0, -2.35], [1.4, -2.35], [-2.0, -1.05], [-0.3, -1.05], [1.4, -1.05], [-2.9, -3.65], [-1.3, -3.65], [0.3, -3.65], [1.9, -3.65], [-3.0, -2.35], [2.4, -2.35]];
/** onde a gente fica: caminho entre salas (pontos ligados em linha) */
const NODE: Record<string, [number, number]> = { rec: [2.6, 2.6], recp: [-1.8, 2.4], pdT: [3.2, 0], trab: [3.0, -0.5], pdC: [3.8, -0.65], copa: [4.6, -0.6], pdB: [4.2, 3.05], ban: [5.4, 2.4], rua: [1.9, 5.4], pdR: [1.9, 4.2] };

/* ------------------------------ texturas ------------------------------ */
const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const TEX = new Map<string, THREE.Texture>();
function tex(id: string, w: number, h: number, draw: (x: CanvasRenderingContext2D, R: () => number) => void): THREE.Texture {
  let t = TEX.get(id);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, rand(id.length * 7919 + id.charCodeAt(id.length - 1) * 131 + 3));
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  TEX.set(id, t);
  return t;
}
const blot = (x: CanvasRenderingContext2D, px: number, py: number, r: number, c: string, a: number) => {
  const g = x.createRadialGradient(px, py, 0, px, py, r);
  g.addColorStop(0, `rgba(${c},${a})`);
  g.addColorStop(1, `rgba(${c},0)`);
  x.fillStyle = g;
  x.fillRect(px - r, py - r, r * 2, r * 2);
};
const grain = (x: CanvasRenderingContext2D, R: () => number, n: number, a: number) => {
  for (let i = 0; i < n; i++) {
    x.fillStyle = R() < 0.5 ? `rgba(0,0,0,${a * R()})` : `rgba(255,255,255,${a * R()})`;
    x.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() * 2);
  }
};
/** piso: 3 m × 3 m por ladrilho de textura. 0 cimento gasto · 1 vinílico de madeira · 2 cerâmica · 3 porcelanato grande */
function floorTex(n: number, wet: boolean): THREE.Texture {
  return tex(`f${n}${wet ? 'w' : ''}`, 512, 512, (x, R) => {
    if (n === 0) {
      x.fillStyle = wet ? '#7f8583' : '#7d7a74';
      x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 26; i++) blot(x, R() * 512, R() * 512, 40 + R() * 110, R() < 0.6 ? '52,48,42' : '176,170,158', 0.1 + R() * 0.16);
      x.strokeStyle = 'rgba(40,36,32,.5)';
      for (let i = 0; i < 4; i++) {
        x.lineWidth = 0.8 + R();
        x.beginPath();
        let [px, py] = [R() * 512, R() * 512];
        x.moveTo(px, py);
        for (let k = 0; k < 14; k++) x.lineTo((px += (R() - 0.5) * 60), (py += (R() - 0.3) * 40));
        x.stroke();
      }
      grain(x, R, 5000, 0.13);
    } else if (n === 1 && !wet) {
      for (let r = 0; r < 14; r++) {
        let px = -R() * 180;
        while (px < 512) {
          const l = 150 + R() * 110;
          const k = 0.88 + R() * 0.2;
          x.fillStyle = `rgb(${158 * k},${128 * k},${92 * k})`;
          x.fillRect(px, r * 36.57, l, 36.57);
          x.strokeStyle = 'rgba(70,48,28,.13)';
          for (let q = 0; q < 6; q++) {
            const y = r * 36.57 + 4 + R() * 28;
            x.beginPath();
            x.moveTo(px, y);
            x.bezierCurveTo(px + l * 0.3, y + R() * 5 - 2.5, px + l * 0.6, y + R() * 5 - 2.5, px + l, y);
            x.stroke();
          }
          x.fillStyle = 'rgba(48,34,22,.5)';
          x.fillRect(px + l - 1, r * 36.57, 1.3, 36.57);
          px += l;
        }
        x.fillStyle = 'rgba(48,34,22,.45)';
        x.fillRect(0, r * 36.57, 512, 1.2);
      }
    } else {
      const k = n === 3 ? 4 : 8;
      const s = 512 / k;
      const B = [[0, 0, 0], [196, 198, 194], [186, 180, 168], [166, 160, 150]][n];
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
        const q = 0.965 + R() * 0.06;
        x.fillStyle = `rgb(${B[0] * q},${B[1] * q},${B[2] * q})`;
        x.fillRect(i * s, j * s, s, s);
      }
      if (n === 3) {
        // veios de pedra
        for (let i = 0; i < 16; i++) {
          x.strokeStyle = `rgba(${R() < 0.6 ? '110,98,82' : '230,226,218'},${0.06 + R() * 0.14})`;
          x.lineWidth = 0.6 + R() * 1.8;
          x.beginPath();
          const y = R() * 512;
          x.moveTo(-10, y);
          x.bezierCurveTo(160, y + R() * 160 - 80, 330, y + R() * 160 - 80, 522, y + R() * 120 - 60);
          x.stroke();
        }
      }
      for (let i = 0; i < 12; i++) blot(x, R() * 512, R() * 512, 60 + R() * 90, R() < 0.5 ? '0,0,0' : '255,255,255', 0.04);
      x.fillStyle = n === 3 ? 'rgba(96,88,78,.7)' : 'rgba(92,88,80,.6)';
      for (let i = 0; i <= k; i++) {
        x.fillRect(i * s - 1, 0, 2, 512);
        x.fillRect(0, i * s - 1, 512, 2);
      }
    }
  });
}
/** parede: 4 m × 2,5 m. 0 suja e descascada · 1 pintada · 2 duas cores com friso · 3 painel (ou azulejo no molhado) */
function wallTex(n: number, wet: boolean): THREE.Texture {
  return tex(`w${n}${wet ? 'w' : ''}`, 1024, 512, (x, R) => {
    const H = (m: number) => 512 - (m / 2.5) * 512;
    const base = ['#b9b5a8', '#d8d3c6', '#d9dad4', wet ? '#c4c9c8' : '#cfcac0'][n];
    x.fillStyle = base;
    x.fillRect(0, 0, 1024, 512);
    if (n === 0) {
      for (let i = 0; i < 30; i++) blot(x, R() * 1024, R() * 512, 40 + R() * 130, R() < 0.7 ? '96,84,62' : '225,222,210', 0.07 + R() * 0.12);
      // escorrido e umidade subindo do rodapé
      for (let i = 0; i < 24; i++) blot(x, R() * 1024, 512 - R() * 40, 40 + R() * 70, '74,70,52', 0.22);
      for (let i = 0; i < 12; i++) {
        const px = R() * 1024;
        const g = x.createLinearGradient(0, 0, 0, 200 + R() * 200);
        g.addColorStop(0, 'rgba(84,70,48,.26)');
        g.addColorStop(1, 'rgba(84,70,48,0)');
        x.fillStyle = g;
        x.fillRect(px, 0, 6 + R() * 18, 420);
      }
      // reboco à mostra, com beirada irregular
      for (let i = 0; i < 5; i++) {
        const [px, py] = [R() * 1024, 330 + R() * 170];
        const P: [number, number][] = [];
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * 6.283;
          const r = (9 + R() * 20) * (1 + 0.9 * Math.abs(Math.cos(a)));
          P.push([px + Math.cos(a) * r, py + Math.sin(a) * r * 0.7]);
        }
        const path = (d: number) => {
          x.beginPath();
          P.forEach(([a, b], k) => (k ? x.lineTo(a + d, b + d) : x.moveTo(a + d, b + d)));
          x.closePath();
        };
        path(-1.6);
        x.fillStyle = 'rgba(238,234,222,.9)';
        x.fill();
        path(0);
        x.fillStyle = ['#a2988a', '#9a9083', '#a79f90'][i % 3];
        x.fill();
      }
    } else if (n === 2 && !wet) {
      x.fillStyle = '#5f7280';
      x.fillRect(0, H(1.0), 1024, 512);
      x.fillStyle = '#efece4';
      x.fillRect(0, H(1.05), 1024, 10);
    } else if (n === 3 && !wet) {
      // ripado até 1,2 m e pintura lisa em cima
      x.fillStyle = '#4a3323';
      x.fillRect(0, H(1.25), 1024, 512);
      for (let i = 0; i < 64; i++) {
        const k = 0.9 + R() * 0.25;
        x.fillStyle = `rgb(${112 * k},${76 * k},${50 * k})`;
        x.fillRect(i * 16 + 2, H(1.22), 11, 512);
        x.fillStyle = 'rgba(255,230,200,.13)';
        x.fillRect(i * 16 + 2, H(1.22), 2, 512);
      }
      x.fillStyle = '#a98a4d';
      x.fillRect(0, H(1.26), 1024, 4);
    }
    if (wet && n) {
      const [w, h, c, g] = ([null, [51.2, 41, '#cfd6d5', '#a9b0ae'], [25.6, 51.2, '#aebfbf', '#8a9a9a'], [128, 102.4, '#a9a39a', '#837d74']] as const)[n]!;
      const top = H(n === 1 ? 1.7 : 2.5);
      for (let y = 512, r = 0; y > top; y -= h, r++)
        for (let i = -1; i < 1024 / w + 1; i++) {
          x.fillStyle = c;
          x.globalAlpha = 0.86 + R() * 0.14;
          x.fillRect(i * w + (n === 2 ? 0 : (r % 2) * w * 0.5), y - h, w - 2, h - 2);
          x.globalAlpha = 1;
          x.fillStyle = g;
          x.fillRect(i * w + (n === 2 ? 0 : (r % 2) * w * 0.5) + w - 2, y - h, 2, h);
        }
    }
    for (let i = 0; i < 2600; i++) {
      x.fillStyle = `rgba(0,0,0,${R() * 0.05})`;
      x.fillRect(R() * 1024, R() * 512, 2, 2);
    }
  });
}
/** sombra macia no pé da parede */
const shadeTex = () => tex('ao', 4, 64, (x) => {
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.5)');
  x.fillStyle = g;
  x.fillRect(0, 0, 4, 64);
});

/* ------------------------------ planta ------------------------------ */
interface Wall {
  /** eixo ao longo do qual a parede corre */
  ax: 'x' | 'z';
  at: number;
  a: number;
  b: number;
  h: number;
  /** salas do lado de trás (−) e da frente (+); nulo = rua */
  n: RoomId | null;
  p: RoomId | null;
  /** vãos: posição, largura, porta ou janela */
  gap?: [number, number, 'porta' | 'janela'][];
}
const WALLS: Wall[] = [
  { ax: 'x', at: -4.3, a: -8, b: -3.6, h: TALL, n: null, p: 'chefe' },
  { ax: 'x', at: -4.3, a: -3.6, b: 3.8, h: TALL, n: null, p: 'trabalho' },
  { ax: 'x', at: -4.3, a: 3.8, b: 8, h: TALL, n: null, p: 'copa' },
  { ax: 'z', at: -8, a: -4.3, b: 0, h: TALL, n: null, p: 'chefe', gap: [[-2.7, 1.5, 'janela']] },
  { ax: 'z', at: -3.6, a: 0, b: 4.2, h: TALL, n: null, p: 'recepcao', gap: [[2.6, 1.5, 'janela']] },
  { ax: 'z', at: -3.6, a: -4.3, b: 0, h: CUT, n: 'chefe', p: 'trabalho', gap: [[-0.62, 0.95, 'porta']] },
  { ax: 'z', at: 3.8, a: -4.3, b: 0, h: CUT, n: 'trabalho', p: 'copa', gap: [[-0.65, 0.95, 'porta']] },
  { ax: 'x', at: 0, a: -8, b: -3.6, h: CUT, n: 'chefe', p: null, gap: [[-5.9, 1.7, 'janela']] },
  { ax: 'x', at: 0, a: -3.6, b: 4.2, h: CUT, n: 'trabalho', p: 'recepcao', gap: [[3.2, 1.0, 'porta']] },
  { ax: 'x', at: 0, a: 4.2, b: 8, h: CUT, n: 'copa', p: 'banheiro' },
  { ax: 'z', at: 4.2, a: 0, b: 4.2, h: CUT, n: 'recepcao', p: 'banheiro', gap: [[3.05, 0.95, 'porta']] },
  { ax: 'x', at: 4.2, a: -3.6, b: 4.2, h: CUT, n: 'recepcao', p: null, gap: [[1.9, 1.5, 'porta'], [-1.5, 1.8, 'janela']] },
  { ax: 'x', at: 4.2, a: 4.2, b: 8, h: CUT, n: 'banheiro', p: null },
  { ax: 'z', at: 8, a: -4.3, b: 0, h: CUT, n: 'copa', p: null, gap: [[-1.9, 1.5, 'janela']] },
  { ax: 'z', at: 8, a: 0, b: 4.2, h: CUT, n: 'banheiro', p: null },
];
/** pedaços cheios de uma parede: a, b, y0, y1 */
function solids(w: Wall): R4[] {
  const out: R4[] = [];
  let a = w.a;
  for (const [c, l, k] of [...(w.gap ?? [])].sort((p, q) => p[0] - q[0])) {
    out.push([a, c - l / 2, 0, w.h]);
    if (k === 'janela') {
      out.push([c - l / 2, c + l / 2, 0, w.h > CUT ? 0.95 : 0.55]);
      if (w.h > CUT) out.push([c - l / 2, c + l / 2, 1.95, w.h]);
    } else if (w.h > CUT) out.push([c - l / 2, c + l / 2, 2.05, w.h]);
    a = c + l / 2;
  }
  out.push([a, w.b, 0, w.h]);
  return out;
}
/** miolo das paredes, batentes, vidros e a chapa de fora */
function shell(b: Mb, grade: number): void {
  b.edge = 0;
  const CAP = [0xb8b4aa, 0xd9d7d0, 0xe4e3de][grade];
  const SIDE = [0x7e7566, 0x5f7079, 0x363d42][grade];
  const BELT = [0x4d6678, 0x3c5162, 0xa98a4d][grade];
  b.use(S.concrete, 0x6d6a65).box(16.5, 0.24, 4.6, 0, -0.13, -2.15, 0.02).box(12, 0.24, 4.6, 2.2, -0.13, 2.15, 0.02);
  for (const w of WALLS) {
    const X = w.ax === 'x';
    const put = (a: number, c: number, y0: number, y1: number, d: number, off: number, r = 0) => (X ? b.box(c - a, y1 - y0, d, (a + c) / 2, (y0 + y1) / 2, w.at + off, r) : b.box(d, y1 - y0, c - a, w.at + off, (y0 + y1) / 2, (a + c) / 2, r));
    for (const [a, c, y0, y1] of solids(w)) {
      if (c - a < 0.01) continue;
      const e = T / 2;
      b.use(S.paintMatte, CAP);
      put(a - (a === w.a ? e : 0), c + (c === w.b ? e : 0), y0, y1, T - 0.02, 0);
      if (y1 === w.h) put(a - (a === w.a ? e : 0), c + (c === w.b ? e : 0), y1 - 0.001, y1 + 0.035, T + 0.03, 0, 0.008);
      // chapa ondulada do lado da rua
      const out = w.p === null ? 1 : w.n === null ? -1 : 0;
      if (out) {
        const n = Math.max(1, Math.round((c - a) / 0.13));
        b.use(grade ? S.paintMatte : [0.75, 0.1, 0.55, 0.2], SIDE);
        for (let i = 0; i < n; i++) put(a + (i + 0.12) * ((c - a) / n), a + (i + 0.88) * ((c - a) / n), y0, y1 - 0.02, 0.035, out * (T / 2 + 0.012), 0.008);
        if (y0 === 0) {
          b.use(grade ? S.paintMatte : [0.75, 0.1, 0.6, 0.2], BELT);
          put(a, c, grade === 2 ? 0.5 : 0.02, grade === 2 ? 0.56 : 0.38, 0.05, out * (T / 2 + 0.016), 0.006);
        }
      }
    }
    for (const [c, l, k] of w.gap ?? []) {
      const y1 = w.h > CUT ? (k === 'porta' ? 2.05 : 1.95) : w.h;
      const y0 = k === 'porta' ? 0 : w.h > CUT ? 0.95 : 0.55;
      b.use(S.paintMatte, [0x6a6257, 0x8b8f90, 0x2b3034][grade]);
      for (const s of [-1, 1]) put(c + s * (l / 2) - 0.03, c + s * (l / 2) + 0.03, y0, y1, T + 0.05, 0, 0.006);
      if (k === 'janela') {
        put(c - l / 2, c + l / 2, y0 - 0.02, y0 + 0.03, T + 0.09, 0, 0.006);
        put(c - 0.02, c + 0.02, y0, y1, 0.05, 0);
        if (w.h > CUT) put(c - l / 2, c + l / 2, y1 - 0.03, y1 + 0.03, T + 0.05, 0, 0.006);
        b.glass(0x9fc6cf, 0.22);
        put(c - l / 2 + 0.03, c + l / 2 - 0.03, y0 + 0.03, y1 - 0.02, 0.012, 0);
      } else {
        // folha aberta, encostada para dentro
        const lw = l > 1.2 ? l / 2 : l;
        for (const s of l > 1.2 ? [-1, 1] : [-1]) {
          const px = c + s * (l / 2 - 0.02);
          const deep = w.p === null ? -1 : 1;
          if (w.p === null && grade) b.glass(0x9fc6cf, 0.3);
          else b.use(S.paintMatte, [0x7b6a52, 0x9c8a70, 0x4c2f1d][grade]);
          b.at(X ? px : w.at, 0, X ? w.at : px, () => b.box(0.04, y1 - 0.02, lw - 0.04, 0, y1 / 2, (deep * lw) / 2, 0.006), 0, (X ? 0 : -Math.PI / 2 * deep * s * -1) + (X ? s * deep * 0.12 : 0.1));
        }
      }
    }
  }
}
/** pátio, calçada, rua e tralha: o que está em volta melhora junto com o conforto */
function yard(b: Mb, grade: number): void {
  b.edge = 0;
  const curb = 0x9b9a94;
  // meio-fio do canteiro do fundo e da esquerda
  b.use(S.concrete, curb).box(40, 0.16, 0.18, 2, 0.04, -7.2, 0.02).box(0.18, 0.16, 30, 11.6, 0.04, 3.4, 0.02).box(0.18, 0.16, 30, 13.3, 0.04, 3.4, 0.02);
  // calçada e rampa da porta
  b.use(S.concrete, 0x8d8b85).box(2.6, 0.14, 1.5, 1.9, 0.0, 5.0, 0.02).box(2.2, 0.07, 0.7, 1.9, -0.02, 6.0, 0.02);
  if (grade) b.use([0.9, 0, 0, 0], grade === 2 ? 0x2d3336 : 0x54463a).box(1.3, 0.02, 0.8, 1.9, 0.08, 4.85, 0.004);
  b.use(S.steel, grade ? 0x8f979c : 0x7a7f80);
  for (const s of [-1, 1]) b.tube([[1.9 + s * 1.2, 0, 4.4], [1.9 + s * 1.2, 0.9, 4.4], [1.9 + s * 1.2, 0.9, 5.6], [1.9 + s * 1.2, 0, 5.7]], 0.022, 8, 4);
  // condensador do ar na parede de fora
  b.use(S.paintMatte, 0xb7bab7).box(0.75, 0.55, 0.3, 6.1, 0.45, 4.5, 0.02);
  b.use(S.plastic, 0x3b4145).cyl(0.2, 0.02, 'z', 6.0, 0.45, 4.66, 20);
  if (grade === 0) {
    // pneus velhos, caixotes e tambor
    b.use([0.95, 0, 0.3, 0.45], 0x24262a);
    const tyre = (x: number, y: number, z: number, rx = 0) => b.at(x, y, z, () => b.lathe([[0.26, -0.12], [0.42, -0.13], [0.5, -0.08], [0.5, 0.08], [0.42, 0.13], [0.26, 0.12], [0.26, -0.12]], 'y', 0, 0, 0, 26), rx);
    tyre(-2.3, 0.13, 5.0);
    tyre(-2.35, 0.39, 5.02);
    tyre(-1.35, 0.13, 5.2);
    tyre(8.75, 0.13, 0.9);
    tyre(8.72, 0.46, 1.75, 1.25);
    b.use([0.9, 0, 0.4, 0.3], 0x7b6446);
    for (let i = 0; i < 5; i++) b.box(0.9, 0.025, 0.13, -0.3, 0.52, 4.9 + i * 0.16, 0.004).box(0.9, 0.09, 0.02, -0.3, 0.1 + (i % 3) * 0.16, i % 2 ? 4.84 : 5.6, 0.004);
    b.use([0.8, 0.2, 0.7, 0.3], 0x5f6d73).cyl(0.29, 0.85, 'y', 9.0, 0.42, -1.2, 22, 0.02);
    b.use([0.9, 0, 0.3, 0.3], 0x8a7a5e).box(0.6, 0.4, 0.5, 8.9, 0.2, -2.3, 0.01, 0, 0.3);
  } else {
    // banco e vasos na frente
    b.use(S.concrete, grade === 2 ? 0x474c50 : 0x8f8a80);
    for (const x of [0.2, 3.7]) b.box(0.5, 0.45, 0.5, x, 0.2, 4.75, 0.03);
    b.use(S.wood, grade === 2 ? 0x5a3a24 : 0x8a6238);
    for (let i = 0; i < 4; i++) b.box(1.7, 0.035, 0.09, -1.5, 0.45, 4.75 + i * 0.11, 0.008);
    b.use(S.paintMatte, 0x2f3539);
    for (const x of [-2.2, -0.8]) b.box(0.05, 0.44, 0.42, x, 0.22, 4.9, 0.006);
  }
  // placa da empresa: dois postes
  b.use(S.steel, 0x5d656a);
  for (const x of [5.1, 7.9]) b.cyl(0.05, 2.5, 'y', x, 1.22, 5.75, 12);
  b.use(S.paintMatte, [0x5e5a52, 0x2f4656, 0x1f262b][grade]).box(3.2, 0.95, 0.1, 6.5, 2.05, 5.75, 0.02);
}
function shrubs(b: Mb, grade: number): void {
  const R = rand(91);
  const G = [0x55703f, 0x476138, 0x64804a, 0x3d5533];
  const bush = (x: number, z: number, s: number) => {
    b.at(x, 0, z, () => {
      leaves(b, 0, 0, 0, 16, s, s * 0.15, G);
      leaves(b, s * 0.35, 0, s * 0.2, 10, s * 0.7, s * 0.13, G);
    }, 0, R() * 6);
  };
  for (let i = 0; i < 9; i++) bush(-13 + i * 3.4 + R() * 1.2, -8.7 - R() * 1.5, 0.7 + R() * 0.5);
  for (let i = 0; i < 6; i++) bush(12.45, -6 + i * 3.6 + R(), 0.45 + R() * 0.2);
  if (grade) for (const x of [0.2, 3.7]) b.at(0, 0.42, 0, () => bush(x, 4.75, 0.5));
}

const ASPH = {
  vertexShader: /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vW;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
}`,
  fragmentShader: /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vW; uniform float uNew;
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float ln(float d, float w) { float a = fwidth(d) + 1e-4; return smoothstep(w + a, w - a, abs(d)); }
void main() {
  vec2 p = vW.xz; float n = ns(p * 0.35) * 0.5 + ns(p * 1.3) * 0.3 + ns(p * 5.0) * 0.2; float g = ns(p * 38.0);
  vec3 c = mix(vec3(0.115, 0.115, 0.118), vec3(0.19, 0.186, 0.18), n) * (0.86 + 0.28 * g);
  // remendo escuro, rachaduras e óleo do asfalto velho
  float old = 1.0 - uNew;
  c = mix(c, vec3(0.075), old * 0.75 * smoothstep(0.62, 0.7, ns(p * 0.42 + 9.0)));
  float cr = abs(ns(p * 1.1 + ns(p * 3.0)) - 0.5); c *= 1.0 - old * 0.5 * smoothstep(0.022, 0.0, cr) * step(0.45, ns(p * 0.3 + 4.0));
  c *= 1.0 - (0.12 + 0.18 * old) * smoothstep(0.6, 0.9, ns(p * 0.9 + 21.0));
  float wear = mix(0.35 + 0.5 * smoothstep(0.3, 0.6, ns(p * 2.2)), 0.93, uNew);
  // vaga do caminhão
  vec2 b = abs(p - vec2(-6.2, 6.0)) - vec2(1.85, 4.6); float box = max(b.x, b.y);
  c = mix(c, vec3(0.62, 0.45, 0.12), ln(box, 0.055) * wear);
  // vagas de carro na rua de baixo
  float sx = abs(fract((p.x - 0.6) / 2.6) - 0.5) * 2.6;
  if (p.x > 0.6 && p.x < 11.0 && p.y > 8.4 && p.y < 12.6) c = mix(c, vec3(0.6), ln(sx - 1.3, 0.05) * wear * 0.8);
  // faixa de pedestre
  vec2 z = p - vec2(-13.4, 3.5); if (abs(z.x) < 1.5 && abs(z.y) < 6.0) c = mix(c, vec3(0.62), step(0.5, fract(z.y * 0.9)) * wear * 0.85);
  // canteiros
  float gr = max(step(p.y, -7.25), step(11.65, p.x) * step(p.x, 13.25)); vec3 gc = mix(vec3(0.085, 0.12, 0.04), vec3(0.17, 0.2, 0.075), ns(p * 2.4) * 0.6 + ns(p * 17.0) * 0.4);
  gc = mix(gc, vec3(0.22, 0.17, 0.1), old * smoothstep(0.55, 0.75, ns(p * 0.8 + 3.0)) * 0.7); c = mix(c, gc, gr);
  // sombra de contato do prédio e do caminhão
  vec2 q1 = max(abs(p - vec2(0.0, -2.15)) - vec2(8.1, 2.2), 0.0); vec2 q2 = max(abs(p - vec2(2.2, 2.1)) - vec2(5.9, 2.2), 0.0); vec2 q3 = max(abs(p - vec2(-6.2, 6.0)) - vec2(0.9, 3.0), 0.0);
  c *= 1.0 - 0.45 * exp(-min(dot(q1, q1), dot(q2, q2)) * 5.0); c *= 1.0 - 0.6 * exp(-dot(q3, q3) * 3.0);
  float sh = getShadowMask(); c *= mix(0.42, 1.0, sh) * vec3(1.0, 0.985, 0.95) * 1.7;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};

const _v = new THREE.Vector3();
const _c = new THREE.Color();
const YAW = 0.6;
interface Walker {
  body: Body;
  path: [number, number][];
  wait: number;
  seat: [number, number] | null;
}
export class House {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(20, 16 / 9, 4, 120);
  private sun = new THREE.DirectionalLight(0xfff0d8, 2.7);
  private ground: THREE.Mesh;
  private world = new THREE.Group();
  private rooms = new Map<RoomId, THREE.Group>();
  private items = new Map<ItemId, { g: THREE.Group; l: number }>();
  private desks = new THREE.Group();
  private sign: THREE.Mesh;
  private ghost: THREE.Group | null = null;
  private ghostM = new THREE.MeshBasicMaterial({ color: 0x5fe08a, transparent: true, opacity: 0.45, depthWrite: false });
  private grade = -1;
  private sig = '';
  private aim = new THREE.Vector3(0.4, 0, 1.2);
  private zoom = 1;
  private to = { x: 0.4, z: 1.2, zoom: 1 };
  private at: RoomId | null = null;
  private time = 0;
  private pop: { g: THREE.Object3D; t: number } | null = null;
  private env: THREE.Texture | null = null;
  private people: Walker[] = [];
  private crowd = '';
  private co: Company | null = null;
  private p: Premises | null = null;
  on = false;
  readonly free = [0, 0, 0, 0];

  constructor(
    private r: THREE.WebGLRenderer,
    private truck: Hauler,
    private tier: Tier,
  ) {
    const { scene, sun } = this;
    scene.background = new THREE.Color(0x23272b);
    sun.position.set(7, 19, 13);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(tier >= 2 ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 13, bottom: -13, near: 4, far: 46 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
    const back = new THREE.DirectionalLight(0xbcd4ff, 0.6);
    back.position.set(-8, 9, -4);
    scene.add(sun, back, new THREE.HemisphereLight(0xdfe9f5, 0x8a7f70, tier >= 2 ? 1.9 : 1.2), this.world, this.desks);
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 60),
      new THREE.ShaderMaterial({ lights: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uNew: { value: 0 } }]), vertexShader: ASPH.vertexShader, fragmentShader: ASPH.fragmentShader }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.04;
    this.ground.receiveShadow = true;
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(3.06, 0.82), new THREE.MeshStandardMaterial({ roughness: 0.6 }));
    this.sign.position.set(6.5, 2.05, 5.806);
    scene.add(this.ground, this.sign);
  }
  /** caminhão para a vaga, casa do jeito que está */
  enter(co: Company, p: Premises, name: string): void {
    this.on = true;
    this.co = co;
    this.label(name);
    const t = this.truck;
    for (const o of [t.root, t.body, t.cab]) {
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
    }
    t.root.position.set(-6.2, -0.04, 3.9);
    for (const w of t.wheels) w.o.rotation.set(0, 0, 0);
    const { def, wheels } = t.kit();
    wheels.forEach((w, i) => w.o.position.set((w.o.userData.s as number) * (w.steer ? def.xf : def.xr), def.r, [def.front, ...def.rear][i >> 1]));
    this.scene.add(t.root);
    t.cockpit.show(false);
    t.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // facho de farol e vidro não fazem sombra
      const q = m.material as THREE.Material;
      m.castShadow = !q.transparent && q.blending === THREE.NormalBlending;
      m.receiveShadow = true;
    });
    t.kit().night(0);
    this.r.shadowMap.autoUpdate = false;
    this.open(p);
  }
  leave(): void {
    if (!this.on) return;
    this.on = false;
    this.ghosted(null);
    this.truck.root.position.set(0, 0, 0);
    this.r.shadowMap.autoUpdate = true;
  }
  /** outro escritório */
  open(p: Premises): void {
    this.p = p;
    this.sync();
    void this.staffed();
  }
  private label(name: string): void {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 206;
    const x = c.getContext('2d')!;
    x.fillStyle = '#23313b';
    x.fillRect(0, 0, 768, 206);
    x.fillStyle = '#b7924c';
    x.fillRect(0, 184, 768, 6);
    x.fillStyle = '#e9e4d6';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    let s = 96;
    do x.font = `800 ${s}px Fredoka, sans-serif`;
    while (x.measureText(name).width > 700 && (s -= 4) > 30);
    x.fillText(name, 384, 98);
    const m = this.sign.material as THREE.MeshStandardMaterial;
    m.map?.dispose();
    m.map = new THREE.CanvasTexture(c);
    m.map.colorSpace = THREE.SRGBColorSpace;
    m.map.anisotropy = 4;
    m.needsUpdate = true;
  }
  /** refaz só o que mudou */
  sync(pop: ItemId | null = null): void {
    const { co, p } = this;
    if (!co || !p) return;
    const k = comfort(co, p);
    const grade = k < 0.22 ? 0 : k < 0.62 ? 1 : 2;
    if (grade !== this.grade) {
      this.grade = grade;
      drop(this.world);
      this.world.clear();
      this.world.add(part((b) => shell(b, grade), 400, 0.03), part((b) => yard(b, grade), 400, 0.05), part((b) => shrubs(b, grade), 400, 0.02));
      (this.ground.material as THREE.ShaderMaterial).uniforms.uNew.value = [0, 0.6, 1][grade];
    }
    for (const r of ROOMS) {
      const f = p.floor[r] ?? 0;
      const w = p.wall[r] ?? 0;
      const was = this.rooms.get(r);
      if (was?.userData.k !== `${f}${w}`) {
        if (was) {
          this.scene.remove(was);
          drop(was);
        }
        const g = skin(r, f, w);
        g.userData.k = `${f}${w}`;
        this.rooms.set(r, g);
        this.scene.add(g);
      }
      for (const i of IN[r]) {
        const l = levelOf(co, p, i);
        const had = this.items.get(i);
        if (had?.l === l) continue;
        if (had) {
          this.scene.remove(had.g);
          drop(had.g);
        }
        const g = i === 'mesas' ? deskSet(l) : place(i, l);
        this.items.set(i, { g, l });
        this.scene.add(g);
        if (pop === i) this.pop = { g, t: 0 };
      }
    }
    this.shade();
  }
  private shade(): void {
    this.r.shadowMap.needsUpdate = true;
  }
  /** fantasma verde do móvel que a pessoa está olhando para comprar */
  ghosted(i: ItemId | null, l = 1): void {
    const s = i ? `${i}${l}` : '';
    if (s === this.sig) return;
    this.sig = s;
    if (this.ghost) {
      this.scene.remove(this.ghost);
      drop(this.ghost);
      const was = this.ghost.userData.i as ItemId;
      const g = this.items.get(was);
      if (g) g.g.visible = true;
      this.ghost = null;
    }
    if (!i) return this.shade();
    const g = i === 'mesas' ? deskSet(l, OFFICE[l - 1]?.slots ?? 0) : place(i, l);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.material = this.ghostM;
      Object.defineProperty(m, 'castShadow', { get: () => false, set: () => undefined, configurable: true });
    });
    g.userData.i = i;
    this.ghost = g;
    this.scene.add(g);
    const old = this.items.get(i);
    if (old) old.g.visible = i === 'mesas';
    this.shade();
  }
  /** câmera numa sala; nulo = o prédio inteiro */
  room(r: RoomId | null): void {
    this.at = r;
    if (!r) return void Object.assign(this.to, { x: 0.2, z: 0.9, zoom: 1 });
    const [a, b, c, d] = RECT[r];
    Object.assign(this.to, { x: (a + c) / 2, z: (b + d) / 2, zoom: r === 'trabalho' || r === 'recepcao' ? 0.5 : 0.38 });
  }
  drag(dx: number, dy: number, H: number): void {
    // um dedo arrasta o chão
    const k = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.distanceTo(this.aim)) / H;
    const [s, c] = [Math.sin(YAW), Math.cos(YAW)];
    const f = (dy * k) / Math.sin(0.82);
    this.to.x = Math.max(-9, Math.min(9, this.to.x - dx * k * c - f * s));
    this.to.z = Math.max(-5, Math.min(8, this.to.z + dx * k * s - f * c));
  }
  pinch(k: number): void {
    this.to.zoom = Math.max(0.32, Math.min(1.2, this.to.zoom * k));
  }
  /** centro de uma sala na tela, em pontos */
  spot(r: RoomId, W: number, H: number): [number, number] {
    const [a, b, c, d] = RECT[r];
    _v.set((a + c) / 2, 0.4, (b + d) / 2).project(this.camera);
    return [((_v.x + 1) / 2) * W, ((1 - _v.y) / 2) * H];
  }
  /** sala debaixo do dedo */
  pick(x: number, y: number): RoomId | null {
    _v.set(x, y, 0.5).unproject(this.camera).sub(this.camera.position);
    const k = -this.camera.position.y / _v.y;
    const px = this.camera.position.x + _v.x * k;
    const pz = this.camera.position.z + _v.z * k;
    return ROOMS.find((r) => px > RECT[r][0] && px < RECT[r][2] && pz > RECT[r][1] && pz < RECT[r][3]) ?? null;
  }
  render(W: number, H: number, dt: number): void {
    this.time += dt;
    const { camera: cam, to } = this;
    const e = 1 - Math.exp(-dt * 6);
    this.aim.x += (to.x - this.aim.x) * e;
    this.aim.z += (to.z - this.aim.z) * e;
    this.zoom += (to.zoom - this.zoom) * e;
    if (this.pop) {
      const q = (this.pop.t += dt * 2.6);
      const s = q >= 1 ? 1 : 1 + Math.sin(q * Math.PI * 2.2) * 0.16 * (1 - q) - (1 - q) ** 3 * 0.7;
      this.pop.g.scale.setScalar(s);
      this.shade();
      if (q >= 1) this.pop = null;
    }
    this.ghostM.opacity = 0.42 + 0.16 * Math.sin(this.time * 5);
    this.walk(dt);
    const [l, t, r, b] = this.free;
    const w = Math.max(80, W - l - r);
    const h = Math.max(80, H - t - b);
    cam.aspect = W / H;
    cam.fov = 20;
    // 17,5 m de largura e 10,5 m de altura do prédio na área livre
    const v = Math.max((13.4 * H) / h, (19.2 * H) / w) * this.zoom;
    const d = v / (2 * Math.tan((10 * Math.PI) / 180));
    const P = 0.82;
    cam.position.set(this.aim.x + Math.sin(YAW) * Math.cos(P) * d, Math.sin(P) * d, this.aim.z + Math.cos(YAW) * Math.cos(P) * d);
    cam.near = Math.max(1, d * 0.4);
    cam.far = d * 2 + 30;
    cam.lookAt(this.aim);
    cam.setViewOffset(W, H, (r - l) / 2, (b - t) / 2, W, H);
    cam.updateProjectionMatrix();
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.05;
    this.r.setRenderTarget(null);
    this.r.render(this.scene, cam);
  }

  /* ------------------------------ gente ------------------------------ */
  /** quem está de folga anda pelo escritório; sem corpo no elenco, ninguém aparece */
  folks(): void {
    if (this.on) void this.staffed();
  }
  private async staffed(): Promise<void> {
    const make = host().cast.body;
    const { co } = this;
    if (!make || !co) return;
    const who: (number | 'secretaria' | 'mecanico' | 'contador')[] = [...(co.aux ?? []).map((a) => (a.role === 'contador' ? ('contador' as const) : ('secretaria' as const))), ...co.staff.filter((d) => !d.run).map((d) => d.face)].slice(0, 8);
    const sig = who.join();
    if (sig === this.crowd) return;
    this.crowd = sig;
    for (const w of this.people) {
      this.scene.remove(w.body.root);
      w.body.dispose();
    }
    this.people = [];
    for (const [k, id] of who.entries()) {
      const body = await make(id);
      if (!body) continue;
      if (this.crowd !== sig) return body.dispose();
      const desk = typeof id === 'string';
      const s: [number, number] = id === 'secretaria' ? [-0.15, 1.0] : DESKS[k % DESKS.length];
      const [x, z] = desk ? [s[0], s[1] - (id === 'secretaria' ? 0 : 0.22)] : NODE.rec;
      body.root.position.set(x + (desk ? 0 : k * 0.5 - 1), 0, z);
      body.act(desk ? 'digitar' : 'parado');
      this.scene.add(body.root);
      this.people.push({ body, path: [], wait: 1 + k * 2, seat: desk ? [x, z] : null });
    }
  }
  private walk(dt: number): void {
    if (!this.people.length) return;
    for (const w of this.people) {
      w.body.tick(dt);
      if (w.seat) continue;
      const o = w.body.root;
      if (!w.path.length) {
        if ((w.wait -= dt) > 0) continue;
        // da recepção para a copa ou o trabalho, e de volta
        const far = o.position.z < 0;
        const N = NODE;
        const trip = far ? [N.trab, N.pdT, N.rec, Math.random() < 0.5 ? N.recp : N.rec] : Math.random() < 0.5 ? [N.rec, N.pdT, N.trab, N.pdC, N.copa] : [N.rec, N.recp];
        w.path = trip.map(([x, z]) => [x + (Math.random() - 0.5) * 0.3, z] as [number, number]);
        w.body.act('andar');
      }
      const [x, z] = w.path[0];
      const [dx, dz] = [x - o.position.x, z - o.position.z];
      const d = Math.hypot(dx, dz);
      if (d < 0.08) {
        w.path.shift();
        if (!w.path.length) {
          w.wait = 3 + Math.random() * 6;
          w.body.act(Math.random() < 0.4 ? 'falar' : 'parado');
        }
        continue;
      }
      const s = Math.min(d, 1.05 * dt);
      o.position.x += (dx / d) * s;
      o.position.z += (dz / d) * s;
      const a = Math.atan2(dx, dz) - o.rotation.y;
      o.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 8);
    }
    this.shade();
  }
  dispose(): void {
    this.leave();
    this.scene.remove(this.truck.root);
    for (const w of this.people) w.body.dispose();
    this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.sun.shadow.map?.dispose();
    (this.sign.material as THREE.MeshStandardMaterial).map?.dispose();
    for (const t of TEX.values()) t.dispose();
    TEX.clear();
    MATS.clear();
    void _c;
    void this.env;
    void this.tier;
    void this.at;
  }
}
const drop = (o: THREE.Object3D): void => o.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
function place(i: ItemId, l: number): THREE.Group {
  const g = part((b) => {
    b.edge = 0;
    drawItem(b, i, l);
  }, 400, 0.02);
  const [x, z, a] = SPOT[i];
  g.position.set(x, 0.005, z);
  g.rotation.y = a;
  return g;
}
/** mesas da sala de trabalho: uma por vaga; a madeira melhora junto */
function deskSet(l: number, from = 0): THREE.Group {
  const n = OFFICE[l].slots;
  return part((b) => {
    b.edge = 0;
    for (let i = from; i < n; i++) workDesk(b, DESKS[i][0], DESKS[i][1], [0, 1, 1, 2, 3][l], i);
  }, 400, 0.02);
}
const MATS = new Map<string, THREE.MeshStandardMaterial>();
function mat(kind: 'f' | 'w', n: number, wet: boolean): THREE.MeshStandardMaterial {
  const k = `${kind}${n}${wet}`;
  let m = MATS.get(k);
  if (!m) MATS.set(k, (m = new THREE.MeshStandardMaterial({ map: kind === 'f' ? floorTex(n, wet) : wallTex(n, wet), roughness: kind === 'f' ? [0.95, 0.6, 0.45, 0.3][n] : 0.9 })));
  return m;
}
const SW = new Map<string, string>();
/** amostra pequena do piso ou da parede, para os botões */
export function swatch(k: 'floor' | 'wall', n: number, wet: boolean): string {
  const id = `${k}${n}${wet}`;
  let u = SW.get(id);
  if (!u) {
    const src = (k === 'floor' ? floorTex(n, wet) : wallTex(n, wet)).image as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    c.getContext('2d')!.drawImage(src, 0, k === 'floor' ? 0 : 30, k === 'floor' ? 340 : 482, k === 'floor' ? 340 : 482, 0, 0, 96, 96);
    SW.set(id, (u = c.toDataURL('image/jpeg', 0.85)));
  }
  return u;
}
let aoM: THREE.MeshBasicMaterial | null = null;
/** piso e paredes por dentro de uma sala */
function skin(r: RoomId, f: number, w: number): THREE.Group {
  const g = new THREE.Group();
  const [x0, z0, x1, z1] = RECT[r];
  const wet = r === 'banheiro' || r === 'copa';
  const quads = (L: { o: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; uv: R4 }[], m: THREE.Material, shadow: boolean) => {
    const p: number[] = [];
    const n: number[] = [];
    const t: number[] = [];
    const ix: number[] = [];
    for (const { o, u, v, uv } of L) {
      const i = p.length / 3;
      const nn = new THREE.Vector3().crossVectors(u, v).normalize();
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        p.push(o.x + u.x * a + v.x * b, o.y + u.y * a + v.y * b, o.z + u.z * a + v.z * b);
        n.push(nn.x, nn.y, nn.z);
        t.push(uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * b);
      }
      ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    q.setIndex(ix);
    const mesh = new THREE.Mesh(q, m);
    mesh.receiveShadow = shadow;
    g.add(mesh);
    return mesh;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  quads([{ o: V(x0, 0, z1), u: V(x1 - x0, 0, 0), v: V(0, 0, z0 - z1), uv: [x0 / 3, -z1 / 3, x1 / 3, -z0 / 3] }], mat('f', f, wet), true);
  const W4: Parameters<typeof quads>[0] = [];
  const AO: Parameters<typeof quads>[0] = [];
  for (const q of WALLS) {
    const s = q.p === r ? 1 : q.n === r ? -1 : 0;
    if (!s) continue;
    const c = q.at + s * (T / 2 + 0.004);
    for (const [a, b, y0, y1] of solids(q)) {
      const uv: R4 = [a / 4, y0 / 2.5, b / 4, y1 / 2.5];
      // virada para dentro da sala
      if (q.ax === 'x') W4.push(s > 0 ? { o: V(a, y0, c), u: V(b - a, 0, 0), v: V(0, y1 - y0, 0), uv } : { o: V(b, y0, c), u: V(a - b, 0, 0), v: V(0, y1 - y0, 0), uv: [uv[2], uv[1], uv[0], uv[3]] });
      else W4.push(s > 0 ? { o: V(c, y0, b), u: V(0, 0, a - b), v: V(0, y1 - y0, 0), uv: [uv[2], uv[1], uv[0], uv[3]] } : { o: V(c, y0, a), u: V(0, 0, b - a), v: V(0, y1 - y0, 0), uv });
      if (y0) continue;
      const D = 0.55;
      const y = 0.004;
      if (q.ax === 'x') AO.push(s > 0 ? { o: V(a, y, c + D), u: V(b - a, 0, 0), v: V(0, 0, -D), uv: [0, 1, 1, 0] } : { o: V(b, y, c - D), u: V(a - b, 0, 0), v: V(0, 0, D), uv: [0, 1, 1, 0] });
      else AO.push(s > 0 ? { o: V(c + D, y, b), u: V(0, 0, a - b), v: V(-D, 0, 0), uv: [0, 1, 1, 0] } : { o: V(c - D, y, a), u: V(0, 0, b - a), v: V(D, 0, 0), uv: [0, 1, 1, 0] });
    }
  }
  quads(W4, mat('w', w, wet), true);
  aoM ??= new THREE.MeshBasicMaterial({ map: shadeTex(), transparent: true, depthWrite: false });
  if (!aoM.map || !TEX.has('ao')) aoM.map = shadeTex();
  quads(AO, aoM, false).renderOrder = 1;
  // rodapé
  if (w) {
    const m = new Mb(1, 0.01);
    m.edge = 0;
    m.use(S.paintMatte, [0, 0xe9e6dc, 0xe9e6dc, 0x33251b][w]);
    for (const q of WALLS) {
      const s = q.p === r ? 1 : q.n === r ? -1 : 0;
      if (s) for (const [a, b, y0] of solids(q)) if (!y0 && b - a > 0.05) (q.ax === 'x' ? m.box(b - a, 0.09, 0.02, (a + b) / 2, 0.045, q.at + s * (T / 2 + 0.012), 0) : m.box(0.02, 0.09, b - a, q.at + s * (T / 2 + 0.012), 0.045, (a + b) / 2, 0));
    }
    g.add(...m.build());
  }
  return g;
}
