/* ============================================================
 *  BLOOP PINK — a rua: prédios vizinhos de verdade (janela com moldura, peitoril e sala atrás do
 *  vidro, sacada, cornija, calha, ar-condicionado), lojas com vitrine funda e toldo, banco, árvores
 *  com tufos de folha, carros, postes e mesinha de café. O céu e o sol vêm do módulo gfx (engine).
 *  Peças lisas = 1 malha; pinturas (salas, interiores, placas) = 1 textura.
 * ============================================================ */
import * as THREE from 'three';
import { gameFont } from '../../i18n/font';
import { natureMat, natureTexture, natureTree, setNatureTier, windTime, type TreeKind } from '../../3d/nature';
import { isGrocery } from './brand';
import type { Tier } from '../../core/quality';
import { relief } from './letras';
import type { Kit } from './mats';
import { Builder, rbox } from './shapes';
import { buildCarro } from './carros';

type X = CanvasRenderingContext2D;
export type Loja = 'cup' | 'book' | 'bread' | 'flower';
type Q4 = [number, number, number, number];
const SZ = 1024;
const WIN = (i: number): Q4 => [(i % 4) * 128, Math.floor(i / 4) * 160, 128, 160];
const SHOPS: Loja[] = ['cup', 'book', 'bread', 'flower'];
const SHOP = (k: Loja): Q4 => [512, SHOPS.indexOf(k) * 256, 512, 256];
const ICON = (k: Loja): Q4 => [(SHOPS.indexOf(k) % 2) * 256, 340 + Math.floor(SHOPS.indexOf(k) / 2) * 84, 256, 80];
const BANK: Q4 = [0, 520, 512, 256];
const LOBBY: Q4 = [0, 784, 256, 240];
const MENU: Q4 = [260, 784, 160, 236];

const rn = (i: number, k = 0): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function icon(x: X, k: Loja, cx: number, cy: number, s: number): void {
  x.save();
  x.translate(cx, cy);
  x.scale(s, s);
  x.lineWidth = 0.16;
  x.lineCap = 'round';
  if (k === 'cup') {
    x.beginPath();
    x.moveTo(-0.62, -0.35);
    x.lineTo(0.42, -0.35);
    x.quadraticCurveTo(0.4, 0.6, 0, 0.62);
    x.lineTo(-0.2, 0.62);
    x.quadraticCurveTo(-0.6, 0.6, -0.62, -0.35);
    x.fill();
    x.beginPath();
    x.arc(0.44, 0.0, 0.24, -1.4, 1.7);
    x.stroke();
    for (const q of [-0.36, 0, 0.3]) {
      x.beginPath();
      x.moveTo(q - 0.05, -0.5);
      x.quadraticCurveTo(q + 0.12, -0.7, q - 0.03, -0.92);
      x.stroke();
    }
  } else if (k === 'book') {
    for (const d of [-1, 1]) {
      x.beginPath();
      x.moveTo(d * 0.04, -0.42);
      x.quadraticCurveTo(d * 0.45, -0.72, d * 0.86, -0.5);
      x.lineTo(d * 0.86, 0.46);
      x.quadraticCurveTo(d * 0.45, 0.24, d * 0.04, 0.56);
      x.fill();
    }
  } else if (k === 'bread') {
    x.beginPath();
    x.ellipse(0, 0.08, 0.92, 0.5, 0, 0, 7);
    x.fill();
    x.globalCompositeOperation = 'destination-out';
    for (const q of [-0.45, 0, 0.45]) {
      x.beginPath();
      x.moveTo(q - 0.12, 0.3);
      x.lineTo(q + 0.12, -0.16);
      x.stroke();
    }
    x.globalCompositeOperation = 'source-over';
  } else {
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      x.ellipse(Math.cos(i * 1.047) * 0.5, Math.sin(i * 1.047) * 0.5, 0.34, 0.26, i * 1.047, 0, 7);
      x.fill();
    }
    x.globalCompositeOperation = 'destination-out';
    x.beginPath();
    x.arc(0, 0, 0.22, 0, 7);
    x.fill();
    x.globalCompositeOperation = 'source-over';
  }
  x.restore();
}

/** quartos atrás das janelas, interiores das lojas, saguões: uma textura só */
function sheet(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SZ;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, SZ, SZ);
  const clip = (r: Q4, f: (w: number, h: number) => void) => {
    x.save();
    x.beginPath();
    x.rect(...r);
    x.clip();
    x.translate(r[0], r[1]);
    f(r[2], r[3]);
    x.restore();
  };
  const cort = ['#f2e4cf', '#dfe8ee', '#f0c9c0', '#cfe0c4', '#efe2f2', '#f4dca0', '#d8d2ca', '#c8dcea'];
  for (let i = 0; i < 8; i++)
    clip(WIN(i), (w, h) => {
      const lit = i % 3 === 1;
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, lit ? '#e8b878' : '#4c5a66');
      g.addColorStop(1, lit ? '#a87848' : '#27323c');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      x.fillStyle = lit ? '#7a5030' : '#1c252d';
      x.fillRect(w * 0.1, h * 0.72, w * 0.8, h * 0.3);
      if (i % 2) {
        x.fillStyle = lit ? '#5a7a3a' : '#2e4a34';
        for (let j = 0; j < 7; j++) {
          x.beginPath();
          x.ellipse(w * 0.62 + Math.cos(j) * 14, h * 0.62 + Math.sin(j * 2) * 12, 13, 5, j, 0, 7);
          x.fill();
        }
      } else {
        x.fillStyle = lit ? '#fff0c0' : '#8a96a0';
        x.beginPath();
        x.moveTo(w * 0.36, h * 0.5);
        x.lineTo(w * 0.58, h * 0.5);
        x.lineTo(w * 0.64, h * 0.62);
        x.lineTo(w * 0.3, h * 0.62);
        x.fill();
      }
      // cortinas com pregas
      const cw = [0.26, 0.4, 0.18, 0.5, 0.3, 0.22, 0.44, 0.34][i] * w;
      for (const s of [0, 1])
        for (let q = 0; q < 6; q++) {
          const px = s ? w - ((q + 1) * cw) / 6 : (q * cw) / 6;
          const gx = x.createLinearGradient(px, 0, px + cw / 6, 0);
          gx.addColorStop(0, cort[i]);
          gx.addColorStop(0.55, '#ffffff');
          gx.addColorStop(1, '#a89a8c');
          x.fillStyle = gx;
          x.fillRect(px, 0, cw / 6 + 1, h);
          x.fillStyle = cort[i] + '88';
          x.fillRect(px, 0, cw / 6 + 1, h);
        }
      // reflexo do céu no vidro
      const r = x.createLinearGradient(0, h, w, 0);
      r.addColorStop(0.3, 'rgba(210,232,250,0)');
      r.addColorStop(0.5, 'rgba(222,240,255,.34)');
      r.addColorStop(0.62, 'rgba(210,232,250,.06)');
      r.addColorStop(1, 'rgba(210,232,250,.28)');
      x.fillStyle = r;
      x.fillRect(0, 0, w, h);
    });
  const room = (w: number, h: number, wall: string, floor: string) => {
    x.fillStyle = wall;
    x.fillRect(0, 0, w, h);
    x.fillStyle = floor;
    x.fillRect(0, h * 0.82, w, h * 0.18);
    // luminárias pendentes com halo
    for (let i = 0; i < 4; i++) {
      const px = w * (0.14 + i * 0.24);
      const q = x.createRadialGradient(px, h * 0.22, 2, px, h * 0.22, 70);
      q.addColorStop(0, 'rgba(255,236,190,.95)');
      q.addColorStop(1, 'rgba(255,226,170,0)');
      x.fillStyle = q;
      x.fillRect(px - 70, 0, 140, h * 0.62);
      x.fillStyle = '#2a2622';
      x.fillRect(px - 1, 0, 2, h * 0.16);
      x.beginPath();
      x.moveTo(px - 13, h * 0.215);
      x.quadraticCurveTo(px, h * 0.1, px + 13, h * 0.215);
      x.fill();
    }
  };
  clip(SHOP('cup'), (w, h) => {
    room(w, h, '#a87a54', '#5a3e2c');
    x.fillStyle = '#26302c';
    x.fillRect(w * 0.3, h * 0.24, w * 0.4, h * 0.24);
    x.fillStyle = '#f4ead4';
    for (let i = 0; i < 4; i++) x.fillRect(w * (0.33 + (i % 2) * 0.19), h * (0.29 + Math.floor(i / 2) * 0.08), w * 0.14, 5);
    for (let r = 0; r < 2; r++) {
      x.fillStyle = '#6a4630';
      x.fillRect(w * 0.03, h * (0.36 + r * 0.16), w * 0.24, 6);
      for (let i = 0; i < 9; i++) {
        x.fillStyle = ['#f4f0e8', '#d8603a', '#3a7a5a', '#e8c06a'][(i + r) % 4];
        x.beginPath();
        x.roundRect(w * 0.04 + i * 13, h * (0.36 + r * 0.16) - 17, 10, 17, 3);
        x.fill();
      }
    }
    x.fillStyle = '#5a3a26';
    x.fillRect(w * 0.26, h * 0.62, w * 0.74, h * 0.28);
    x.fillStyle = '#e8dcc8';
    x.fillRect(w * 0.25, h * 0.6, w * 0.76, h * 0.035);
    x.fillStyle = '#c0c6cc';
    x.beginPath();
    x.roundRect(w * 0.72, h * 0.44, w * 0.16, h * 0.16, 6);
    x.fill();
    x.fillStyle = '#d8402e';
    x.fillRect(w * 0.72, h * 0.44, w * 0.16, 8);
    for (let i = 0; i < 6; i++) {
      x.fillStyle = ['#d89048', '#f2c0cc', '#8a5230'][i % 3];
      x.beginPath();
      x.ellipse(w * (0.34 + i * 0.055), h * 0.575, 12, 9, 0, 0, 7);
      x.fill();
    }
  });
  clip(SHOP('book'), (w, h) => {
    room(w, h, '#6a5a88', '#4a3a34');
    const cs = ['#d8503a', '#3a7ab8', '#e8b83a', '#4a9a5a', '#8a4a9a', '#f0ece0', '#e07a9a'];
    for (let r = 0; r < 5; r++) {
      const y = h * (0.3 + r * 0.125);
      x.fillStyle = '#5a3a28';
      x.fillRect(0, y, w, 6);
      let q = 6;
      for (let i = 0; q < w - 10; i++) {
        const bw = 7 + rn(i, r) * 8;
        const bh = h * (0.075 + rn(i, r + 9) * 0.03);
        x.fillStyle = cs[Math.floor(rn(i, r + 3) * 7)];
        if (rn(i, r + 5) > 0.07) x.fillRect(q, y - bh, bw - 1, bh);
        x.fillStyle = 'rgba(255,255,255,.4)';
        x.fillRect(q + 1, y - bh * 0.7, bw - 3, 3);
        q += bw;
      }
    }
    x.fillStyle = '#3a2820';
    for (const q of [0.02, 0.34, 0.66, 0.97]) x.fillRect(w * q, h * 0.18, 8, h * 0.66);
  });
  clip(SHOP('bread'), (w, h) => {
    room(w, h, '#d8b070', '#a86a3a');
    for (let r = 0; r < 3; r++) {
      const y = h * (0.4 + r * 0.17);
      x.fillStyle = '#7a4e28';
      x.fillRect(w * 0.03, y, w * 0.94, 7);
      for (let i = 0; i < 16; i++) {
        const px = w * 0.06 + i * 29;
        const g = x.createRadialGradient(px - 3, y - 14, 1, px, y - 9, 15);
        g.addColorStop(0, '#f8d08a');
        g.addColorStop(1, ['#b8702e', '#c8843a', '#9a5a24'][r]);
        x.fillStyle = g;
        x.beginPath();
        x.ellipse(px, y - 9, r === 1 ? 13 : 11, r === 0 ? 13 : 9, 0, 0, 7);
        x.fill();
      }
    }
  });
  clip(SHOP('flower'), (w, h) => {
    room(w, h, '#7aa488', '#4e5e50');
    const fc = ['#ff6a9a', '#ffd84a', '#ffffff', '#c86ad8', '#ff8a4a', '#f03a5a'];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 9; i++) {
        const px = w * (0.07 + i * 0.108);
        const y = h * (0.62 + r * 0.26);
        x.fillStyle = '#3f7a3e';
        x.beginPath();
        x.ellipse(px, y - 34, 24, 20, 0, 0, 7);
        x.fill();
        for (let j = 0; j < 12; j++) {
          x.fillStyle = fc[(i + r * 2) % 6];
          x.beginPath();
          x.arc(px + (rn(j, i + r * 20) - 0.5) * 44, y - 42 + (rn(j, i + 40) - 0.5) * 30, 5.5, 0, 7);
          x.fill();
        }
        x.fillStyle = ['#c8ccd2', '#d8a878'][i % 2];
        x.beginPath();
        x.moveTo(px - 15, y - 22);
        x.lineTo(px + 15, y - 22);
        x.lineTo(px + 11, y + 2);
        x.lineTo(px - 11, y + 2);
        x.fill();
      }
  });
  clip(BANK, (w, h) => {
    room(w, h, '#c8b898', '#a89f92');
    x.fillStyle = '#23406a';
    x.fillRect(0, h * 0.3, w, h * 0.06);
    for (let i = 0; i < 4; i++) {
      const q = w * (0.05 + i * 0.24);
      x.fillStyle = '#6a4a30';
      x.fillRect(q, h * 0.62, w * 0.19, h * 0.24);
      x.fillStyle = '#e8e2d4';
      x.fillRect(q - 4, h * 0.6, w * 0.19 + 8, 7);
      x.fillStyle = 'rgba(200,232,250,.6)';
      x.fillRect(q + 6, h * 0.4, w * 0.19 - 12, h * 0.2);
      x.fillStyle = '#2a3a5a';
      x.beginPath();
      x.arc(q + w * 0.095, h * 0.47, 9, 0, 7);
      x.fill();
      x.fillRect(q + w * 0.095 - 15, h * 0.5, 30, h * 0.1);
    }
  });
  clip(LOBBY, (w, h) => {
    room(w, h, '#cdbba2', '#8a6a4c');
    x.fillStyle = '#8a929c';
    x.fillRect(w * 0.55, h * 0.36, w * 0.3, h * 0.46);
    x.fillStyle = '#5a626c';
    x.fillRect(w * 0.695, h * 0.36, 3, h * 0.46);
    x.fillStyle = '#3f8a4a';
    for (let j = 0; j < 9; j++) {
      x.beginPath();
      x.ellipse(w * 0.26 + Math.cos(j * 0.8) * 22, h * 0.58 + Math.sin(j * 0.8) * 22, 22, 7, j * 0.8, 0, 7);
      x.fill();
    }
    x.fillStyle = '#c86a4a';
    x.fillRect(w * 0.2, h * 0.7, w * 0.12, h * 0.13);
  });
  // cardápio de giz do café
  clip(MENU, (w, h) => {
    x.fillStyle = '#26302c';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#b98350';
    x.lineWidth = 12;
    x.strokeRect(6, 6, w - 12, h - 12);
    x.fillStyle = x.strokeStyle = '#f4ead4';
    icon(x, 'cup', w / 2, h * 0.34, 40);
    x.fillStyle = '#ffd34a';
    for (let i = 0; i < 3; i++) {
      x.beginPath();
      for (let j = 0; j < 10; j++) x.lineTo(w * (0.27 + i * 0.23) + Math.cos((j / 10) * 6.283 - 1.571) * (j % 2 ? 6 : 13), h * 0.72 + Math.sin((j / 10) * 6.283 - 1.571) * (j % 2 ? 6 : 13));
      x.fill();
    }
  });
  const bg: Record<Loja, string> = { cup: '#2f5d49', book: '#46406e', bread: '#a4552a', flower: '#a83a56' };
  for (const k of SHOPS) {
    // num canvas à parte: os furos do ícone não podem furar a textura
    const t = document.createElement('canvas');
    t.width = 256;
    t.height = 80;
    const y = t.getContext('2d')!;
    y.fillStyle = y.strokeStyle = '#fff6e2';
    icon(y, k, 128, 42, 30);
    for (const s of [-1, 1]) for (const q of [0, 1]) y.fillRect(128 + s * (62 + q * 26) - 9, 38, 18, 5);
    const r = ICON(k);
    x.fillStyle = bg[k];
    x.fillRect(...r);
    x.drawImage(t, r[0], r[1]);
  }
  return c;
}
/** plano com um pedaço da textura da rua */
function pic(r: Q4, w: number, h: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < 4; i++) uv.setXY(i, (r[0] + 1.5 + uv.getX(i) * (r[2] - 3)) / SZ, 1 - (r[1] + 1.5 + (1 - uv.getY(i)) * (r[3] - 3)) / SZ);
  return g;
}

interface Predio {
  x0: number;
  x1: number;
  h: number;
  cor: string;
  loja?: Loja;
  /** onde começa/termina a vitrine (padrão: o prédio todo) */
  v0?: number;
  v1?: number;
  toldo?: string;
  seed: number;
  andares: number;
  veneziana?: string;
  sacada?: boolean;
  tijolo?: boolean;
}

/** a rua reta vai de −LADO a LADO: à esquerda ela abre numa praça redonda, à direita dá numa avenida */
const LADO = 38;
/** asfalto gasto de sol: cinza médio, nem preto nem azul */
function asfalto(k: Kit): THREE.MeshStandardMaterial {
  const m = k.surf('asphalt', 'asphalt', { rough: 1, envK: 0.35 });
  m.color.setRGB(2.5, 2.35, 2.2);
  return m;
}
/** remendo do asfalto: mancha de contorno irregular, borda gasta que some no asfalto velho e trincas em volta */
function remendo(k: Kit): THREE.Material {
  let c = null as never as HTMLCanvasElement;
  if (!k.has('remendo')) {
    const n = 256;
    c = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d')!;
    const im = x.createImageData(n, n);
    const lat = (u: number, v: number, f: number, s: number) => {
      const X = u * f;
      const Y = v * f;
      const i = Math.floor(X);
      const j = Math.floor(Y);
      const a = X - i;
      const e = Y - j;
      const h = (p: number, q: number) => rn(p * 57 + q * 131, s);
      const sm = (t: number) => t * t * (3 - 2 * t);
      return mix2(mix2(h(i, j), h(i + 1, j), sm(a)), mix2(h(i, j + 1), h(i + 1, j + 1), sm(a)), sm(e));
    };
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const v = j / n;
        const f = lat(u, v, 5, 1) * 0.5 + lat(u, v, 13, 2) * 0.3 + lat(u, v, 41, 3) * 0.2;
        // distância até um retângulo bem arredondado, torta pelo ruído
        const dx = Math.max(0, Math.abs(u - 0.5) * 2 - 0.42);
        const dy = Math.max(0, Math.abs(v - 0.5) * 2 - 0.36);
        const d = 0.4 - Math.hypot(dx, dy) + (f - 0.5) * 0.42;
        const grao = rn(i * 7 + j * 263, 5);
        const cobre = Math.max(0, Math.min(1, d / 0.13 + (grao - 0.5) * 0.7));
        // trinca fina que acompanha a beirada
        const tr = Math.max(0, 1 - Math.abs(d + 0.035 + (lat(u, v, 23, 7) - 0.5) * 0.05) / 0.012) * (lat(u, v, 7, 9) > 0.42 ? 1 : 0);
        const o = (j * n + i) * 4;
        const t = 48 + grao * 26 + f * 18;
        im.data[o] = t;
        im.data[o + 1] = t * 0.97;
        im.data[o + 2] = t * 0.95;
        im.data[o + 3] = Math.max(cobre * 150, tr * 130);
      }
    x.putImageData(im, 0, 0);
  }
  const m = k.canvasMat('remendo', c, { rough: 1, transparent: true });
  m.depthWrite = false;
  return m;
}
const mix2 = (a: number, b: number, t: number) => a + (b - a) * t;
/** centro da praça */
const PX = -LADO - 14;
const PZ = 7.8;

const LIXO: [number, number][] = [[-7.2, 3.4], [6.4, 12.4]];

export class Rua {
  readonly root = new THREE.Group();
  private arte: THREE.MeshStandardMaterial;
  private luz: THREE.MeshStandardMaterial;
  constructor(
    private k: Kit,
    apt: { x: number },
  ) {
    const had = k.has('rua');
    this.arte = k.canvasMat('rua', had ? (null as never) : sheet(), { rough: 0.16, emissive: 0.22 }) as THREE.MeshStandardMaterial;
    this.arte.envMapIntensity = 0.4;
    this.luz = k.plain('ruaLuz', '#fff6e0', 0.5, 0, { emissive: '#ffe6b0', ei: 1.4 });
    const b = new Builder();
    this.chao(b);
    // quadra da loja: livraria e café à esquerda; à direita o prédio do dono, com floricultura
    this.predio(b, { x0: -15, x1: -9.2, h: 7.6, cor: '#efe0c8', loja: 'book', toldo: '#5a4a9a', seed: 3, andares: 1, veneziana: '#4a6a5a' }, 0, 1);
    this.predio(b, { x0: -21.5, x1: -15, h: 10.4, cor: '#c9735a', loja: 'cup', toldo: '#2f7a58', seed: 8, andares: 2, tijolo: true }, 0, 1);
    this.predio(b, { x0: 9.2, x1: 21.5, h: 10.6, cor: '#dfe6e4', loja: 'flower', v0: 13, v1: 20.6, toldo: '#d8607a', seed: 5, andares: 2, sacada: true }, 0, 1);
    this.portaria(b, apt.x);
    // outro lado
    this.predio(b, { x0: -22.4, x1: -13.6, h: 9.6, cor: '#e9cfae', loja: 'bread', toldo: '#c8703a', seed: 11, andares: 2, veneziana: '#7a4a34' }, 15.4, -1);
    this.predio(b, { x0: -13.4, x1: -4.6, h: 8.4, cor: '#b9cfd8', loja: 'flower', toldo: '#b84a68', seed: 21, andares: 1, sacada: true }, 15.4, -1);
    this.predio(b, { x0: 4.6, x1: 13.4, h: 9.2, cor: '#b8654e', loja: 'book', toldo: '#46589a', seed: 31, andares: 2, tijolo: true }, 15.4, -1);
    this.predio(b, { x0: 13.6, x1: 22.4, h: 10.4, cor: '#dccde2', loja: 'cup', toldo: '#3a7a5a', seed: 41, andares: 2, veneziana: '#5a5a7a' }, 15.4, -1);
    this.banco(b);
    this.beco(b);
    this.mobilia(b);
    const g = b.build({ receive: true, shadow: k.tier >= 3 });
    this.root.add(g);
    this.root.add(buildCarro(k.tier, -12, 10.15, 0x3f86bd), buildCarro(k.tier, 13, 10.15, 0xe6e1d6));
    this.sombras();
    this.pontas();
    this.arvores();
    this.longe();
  }

  /** calçadas, asfalto, faixa, bueiros, manchas */
  private chao(b: Builder): void {
    const k = this.k;
    const side = k.surf('sidewalk', 'sidewalk', { rough: 1, envK: 0.3 });
    const asph = asfalto(k);
    const curb = k.surf('curb', 'concrete', { rough: 1, color: '#d8d4ce' });
    b.addW(new THREE.BoxGeometry(LADO * 2, 0.15, 4.2), side, 0, -0.075, 2.1);
    b.addW(new THREE.BoxGeometry(LADO * 2, 0.15, 4), side, 0, -0.075, 13.4);
    for (const z of [4.2, 11.4]) {
      b.addW(rbox(LADO * 2, 0.18, 0.24, 0.05, 2), curb, 0, -0.06, z);
      b.addW(new THREE.BoxGeometry(LADO * 2, 0.01, 0.34), curb, 0, -0.147, z + (z < 8 ? 0.28 : -0.28));
    }
    b.addW(new THREE.BoxGeometry(LADO * 2, 0.1, 7.2), asph, 0, -0.2, 7.8);
    const tinta = k.plain('roadLine', '#e9e5d8', 0.85);
    for (let i = -15; i <= 15; i++) if (Math.abs(i * 2.4 + 0.2) > 2.8) b.add(new THREE.BoxGeometry(1.5, 0.006, 0.13), tinta, i * 2.4, -0.147, 7.8);
    // faixa de pedestres bem na frente da loja, até o banco
    for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.42, 0.006, 6.3), tinta, -2 + i * 0.8, -0.147, 7.8);
    for (const x of [-15, -9.3, 10.2, 15.8]) b.add(new THREE.BoxGeometry(0.1, 0.006, 2), tinta, x, -0.147, 10.2);
    const fer = k.plain('ferro', '#54565c', 0.55, 0.7);
    const esc = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
    // tampa de bueiro e bocas de lobo
    b.add(new THREE.CylinderGeometry(0.36, 0.36, 0.012, 24), esc, 5.2, -0.147, 6.4);
    b.add(new THREE.CylinderGeometry(0.33, 0.33, 0.014, 24), fer, 5.2, -0.146, 6.4);
    for (let i = 0; i < 5; i++) b.add(new THREE.BoxGeometry(0.5 - Math.abs(i - 2) * 0.1, 0.016, 0.03), esc, 5.2, -0.1445, 6.2 + i * 0.1);
    for (const [x, z] of [[-6, 4.5], [8, 4.5], [6, 11.1]]) {
      b.add(rbox(0.7, 0.012, 0.3, 0.004, 1), esc, x, -0.146, z);
      for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.03, 0.016, 0.28), fer, x - 0.28 + i * 0.112, -0.143, z);
    }
    // remendos: o asfalto não é novo
    const rem = remendo(k);
    for (const [x, z, w, d, r] of [[-7.6, 6.4, 3.1, 1.5, 0.12], [11.8, 6.5, 2.3, 1.7, 1.9], [-22, 8.6, 3.4, 1.6, 0.3]]) b.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), rem, x, -0.1475, z, 0, r, 0);
  }

  /** janela: moldura, montante, peitoril com pingadeira, sala atrás do vidro */
  private janela(b: Builder, x: number, y: number, w: number, h: number, i: number, mol: THREE.Material, ven?: THREE.Material): void {
    const t = 0.075;
    b.add(pic(WIN(i % 8), w, h), this.arte, x, y, 0.012);
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(t, h + t * 2, 0.1), mol, x + s * (w / 2 + t / 2 - 0.01), y, 0.05);
      b.add(new THREE.BoxGeometry(w, t, 0.1), mol, x, y + s * (h / 2 + t / 2 - 0.01), 0.05);
    }
    b.add(new THREE.BoxGeometry(0.04, h, 0.05), mol, x, y, 0.035);
    b.add(new THREE.BoxGeometry(w, 0.04, 0.045), mol, x, y + h * 0.16, 0.033);
    b.add(rbox(w + 0.32, 0.07, 0.24, 0.015, 1), mol, x, y - h / 2 - 0.1, 0.1);
    b.add(rbox(w + 0.26, 0.1, 0.12, 0.015, 1), mol, x, y + h / 2 + 0.11, 0.05);
    if (ven)
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(w * 0.46, h, 0.045), ven, x + s * (w * 0.73 + 0.09), y, 0.03);
        for (let q = 0; q < 9; q++) b.add(new THREE.BoxGeometry(w * 0.36, 0.05, 0.03), ven, x + s * (w * 0.73 + 0.09), y - h / 2 + 0.14 + q * ((h - 0.24) / 8), 0.062, -0.5);
      }
  }

  private predio(out: Builder, p: Predio, zf: number, dir: 1 | -1): void {
    const k = this.k;
    const b = new Builder();
    // no próprio espaço do prédio a frente é +z e x cresce para a direita de quem olha
    const flip = (x: number) => (dir > 0 ? x : -x);
    const a = Math.min(flip(p.x0), flip(p.x1));
    const e = Math.max(flip(p.x0), flip(p.x1));
    const w = e - a;
    const cx = (a + e) / 2;
    const par = p.tijolo ? k.surf('ruaTij', 'brick', { color: '#ffffff', rough: 1, envK: 0.2 }) : k.surf('ruaP' + p.seed, 'plaster', { color: p.cor, rough: 1, envK: 0.2 });
    const mol = k.plain('ruaMol', '#f3eee4', 0.6, 0, { envK: 0.4 });
    const ped = k.surf('ruaPed', 'concrete', { color: '#cdc7bd', rough: 1, envK: 0.25 });
    const fe = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
    const gold = k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
    const madeira = k.plain('ruaMad', '#3a2c28', 0.42, 0.05, { envK: 0.8 });
    const D = 0.55; // fundo da vitrine
    const v0 = p.v0 === undefined ? a + 0.6 : Math.min(flip(p.v0), flip(p.v1!));
    const v1 = p.v1 === undefined ? e - 0.6 : Math.max(flip(p.v0!), flip(p.v1));
    const VH = 2.75;
    const wl = (x0: number, x1: number, y0: number, y1: number) => x1 > x0 && b.addW(new THREE.BoxGeometry(x1 - x0, y1 - y0, D), par, (x0 + x1) / 2, (y0 + y1) / 2, -D / 2);
    wl(a, e, VH, p.h);
    wl(a, v0, 0, VH);
    wl(v1, e, 0, VH);
    b.addW(new THREE.BoxGeometry(w, p.h - 0.02, dir > 0 ? 15.5 : 6), par, cx, p.h / 2, -D - (dir > 0 ? 7.75 : 3));
    // embasamento de pedra, faixa entre andares, cornija com dentes e platibanda
    for (const [x0, x1] of [[a, v0], [v1, e]]) if (x1 - x0 > 0.05) b.addW(rbox(x1 - x0 + 0.02, 0.6, 0.1, 0.02, 1), ped, (x0 + x1) / 2, 0.3, 0.03);
    b.add(rbox(w + 0.04, 0.16, 0.2, 0.03, 1), mol, cx, 3.62, 0.06);
    b.add(rbox(w + 0.3, 0.14, 0.5, 0.03, 1), mol, cx, p.h - 0.12, 0.12);
    b.add(rbox(w + 0.16, 0.12, 0.34, 0.03, 1), mol, cx, p.h - 0.25, 0.08);
    const nd = Math.round(w / 0.42);
    for (let i = 0; i < nd; i++) b.add(new THREE.BoxGeometry(0.16, 0.13, 0.18), mol, a + ((i + 0.5) * w) / nd, p.h - 0.37, 0.08);
    b.addW(new THREE.BoxGeometry(w, 0.5, 0.25), par, cx, p.h + 0.2, -0.14);
    b.add(rbox(w + 0.12, 0.08, 0.36, 0.02, 1), mol, cx, p.h + 0.48, -0.14);
    // calha descendo na divisa
    const gx = dir > 0 ? a + 0.16 : e - 0.16;
    b.add(new THREE.CylinderGeometry(0.05, 0.05, p.h - 0.6, 8), fe, gx, p.h / 2, 0.1);
    for (const y of [1.2, 3.4, p.h - 1]) b.add(new THREE.BoxGeometry(0.16, 0.04, 0.12), fe, gx, y, 0.06);
    // andares
    const nw = Math.max(2, Math.floor((w - 0.8) / 1.95));
    const ven = p.veneziana ? k.plain('ruaV' + p.veneziana, p.veneziana, 0.6, 0, { envK: 0.4 }) : undefined;
    const fh = (p.h - 4.1) / p.andares;
    for (let f = 0; f < p.andares; f++)
      for (let i = 0; i < nw; i++) {
        const x = a + ((i + 0.5) * w) / nw;
        const y = 3.7 + fh * (f + 0.5) + 0.05;
        const h = Math.min(1.7, fh - 1.05);
        this.janela(b, x, y, ven ? 0.84 : 1.12, h, Math.floor(rn(p.seed + i, f) * 8), mol, ven);
        if (p.sacada && (i + f) % 2 === 0) {
          // sacadinha com guarda-corpo e vaso
          const yb = y - h / 2 - 0.2;
          b.add(rbox(1.62, 0.1, 0.62, 0.02, 1), mol, x, yb, 0.32);
          b.add(rbox(1.6, 0.035, 0.035, 0.01, 1), fe, x, yb + 0.78, 0.6);
          for (const s of [-1, 1]) b.add(rbox(0.035, 0.035, 0.58, 0.01, 1), fe, x + s * 0.785, yb + 0.78, 0.32);
          for (let q = 0; q < 11; q++) b.add(new THREE.BoxGeometry(0.018, 0.74, 0.018), fe, x - 0.78 + q * 0.156, yb + 0.41, 0.6);
          for (const s of [-1, 1]) for (let q = 1; q < 4; q++) b.add(new THREE.BoxGeometry(0.018, 0.74, 0.018), fe, x + s * 0.785, yb + 0.41, 0.6 - q * 0.15);
          this.vaso(b, x + 0.5, yb + 0.05, 0.42, p.seed + i);
        } else if (!p.sacada && rn(p.seed + i, f + 7) > 0.62) {
          // ar-condicionado com grade
          const yy = y - h / 2 - 0.46;
          b.add(rbox(0.72, 0.46, 0.3, 0.03, 1), k.plain('ruaAr', '#dcdcd6', 0.5, 0.1), x + 0.1, yy, 0.17);
          b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 18).rotateX(Math.PI / 2), fe, x, yy, 0.325);
          b.add(new THREE.BoxGeometry(0.66, 0.03, 0.34), fe, x + 0.1, yy - 0.25, 0.18);
        } else if (!p.sacada && rn(p.seed + i, f + 3) > 0.5) this.floreira(b, x, y - h / 2 - 0.02, ven ? 0.8 : 1.05, p.seed + i);
      }
    if (p.loja) {
      const vw = v1 - v0;
      const vc = (v0 + v1) / 2;
      // caixa da vitrine: fundo pintado, piso, lados, luz
      b.add(pic(SHOP(p.loja), vw - 0.04, VH - 0.36), this.arte, vc, 0.36 + (VH - 0.36) / 2, -D + 0.012);
      const inM = k.plain('ruaIn' + p.loja, { cup: '#7a563a', book: '#50466c', bread: '#b0844e', flower: '#668c74' }[p.loja], 0.8);
      for (const x of [v0, v1]) b.add(new THREE.BoxGeometry(0.02, VH, D), inM, x + (x < vc ? 0.012 : -0.012), VH / 2, -D / 2);
      b.add(new THREE.BoxGeometry(vw, 0.02, D), inM, vc, 0.37, -D / 2);
      b.add(new THREE.BoxGeometry(vw - 0.3, 0.03, 0.05), this.luz, vc, VH - 0.03, -0.12);
      // porta de um lado, vitrines do outro, soco de madeira almofadado
      const dw = 1.05;
      const dx = dir > 0 ? v1 - dw / 2 - 0.12 : v0 + dw / 2 + 0.12;
      const g0 = dir > 0 ? v0 : v0 + dw + 0.24;
      const g1 = dir > 0 ? v1 - dw - 0.24 : v1;
      const gc = (g0 + g1) / 2;
      b.add(rbox(g1 - g0, 0.42, 0.12, 0.015, 1), madeira, gc, 0.21, -0.02);
      const np = Math.max(2, Math.round((g1 - g0) / 1.5));
      for (let i = 0; i <= np; i++) b.add(rbox(0.075, VH - 0.4, 0.11, 0.015, 1), madeira, g0 + 0.035 + ((g1 - g0 - 0.07) * i) / np, 0.4 + (VH - 0.4) / 2, 0);
      for (let i = 0; i < np; i++) b.add(rbox((g1 - g0) / np - 0.22, 0.24, 0.03, 0.02, 1), k.plain('ruaMadL', '#54413a', 0.45, 0.05, { envK: 0.8 }), g0 + ((g1 - g0) * (i + 0.5)) / np, 0.21, 0.05);
      b.add(rbox(vw, 0.09, 0.13, 0.015, 1), madeira, vc, VH - 0.04, 0);
      b.add(rbox(g1 - g0, 0.05, 0.09, 0.01, 1), madeira, gc, 2.2, 0);
      // porta com almofada embaixo, vidro, puxador e degrau
      for (const s of [-1, 1]) b.add(rbox(0.1, VH, 0.14, 0.015, 1), madeira, dx + s * (dw / 2 + 0.05), VH / 2, 0);
      b.add(rbox(dw - 0.02, 0.62, 0.06, 0.02, 1), madeira, dx, 0.37, -0.02);
      for (const s of [-1, 1]) b.add(rbox(0.11, 1.52, 0.06, 0.015, 1), madeira, dx + s * (dw / 2 - 0.06), 1.44, -0.02);
      b.add(rbox(dw, 0.12, 0.06, 0.015, 1), madeira, dx, 2.2, -0.02);
      b.add(rbox(0.03, 0.42, 0.05, 0.012, 1), gold, dx - 0.42, 1.12, 0.05);
      b.add(rbox(dw + 0.3, 0.07, 0.4, 0.02, 1), mol, dx, 0.035, 0.16);
      b.add(new THREE.PlaneGeometry(vw - 0.06, VH - 0.5), k.glass('ruaVid', '#dff0fa', 0.13), vc, 0.42 + (VH - 0.5) / 2, 0.03);
      // letreiro de madeira com moldura e ícone
      b.add(rbox(vw, 0.62, 0.14, 0.03, 1), madeira, vc, 3.16, 0.07);
      for (const y of [3.42, 2.9]) b.add(rbox(vw - 0.08, 0.05, 0.05, 0.015, 1), gold, vc, y, 0.14);
      b.add(rbox(1.52, 0.5, 0.05, 0.02, 1), mol, vc, 3.16, 0.15);
      b.add(pic(ICON(p.loja), 1.42, 0.443), this.arte, vc, 3.16, 0.1785);
      if (p.toldo) this.toldo(b, v0 + 0.05, v1 - 0.05, 2.86, p.toldo);
      if (p.loja === 'flower' && dir > 0) for (let i = 0; i < 5; i++) this.vaso(b, g0 + 0.5 + i * 1.1, 0, 0.62 + (i % 2) * 0.2, i * 3 + 1);
    }
    const g = b.build();
    g.position.z = zf;
    if (dir < 0) g.rotation.y = Math.PI;
    g.updateMatrixWorld(true);
    despeja(out, g);
  }

  /** toldo listrado: gomos de lona com caimento e babado recortado */
  private toldo(b: Builder, x0: number, x1: number, y: number, cor: string): void {
    toldoListrado(this.k, b, x0, x1, y, 1.05, 0.5, cor, '#f8f3e8');
  }
  private vaso(b: Builder, x: number, y: number, h: number, seed: number): void {
    const k = this.k;
    const pot = k.plain(seed % 2 ? 'ruaPotA' : 'ruaPotB', seed % 2 ? '#b8623e' : '#cfc8bc', 0.75);
    b.add(new THREE.CylinderGeometry(h * 0.26, h * 0.18, h * 0.42, 12), pot, x, y + h * 0.21, 0.42);
    b.add(new THREE.CylinderGeometry(h * 0.29, h * 0.29, h * 0.07, 12), pot, x, y + h * 0.42, 0.42);
    const lf = [k.plain('ruaF1', '#4f8f42', 0.7, 0, { envK: 0.4 }), k.plain('ruaF2', '#6fae52', 0.7, 0, { envK: 0.4 })];
    const fl = k.plain('ruaFl' + (seed % 4), ['#ff6a9a', '#ffd24a', '#ffffff', '#e0564a'][seed % 4], 0.6, 0, { envK: 0.4 });
    for (let i = 0; i < 16; i++) {
      const t = 0.35 + (i % 4) * 0.24;
      folha(b, lf[i % 2], x, y + h * 0.44, 0.42, i * 2.4, t, h * (0.5 - t * 0.12), h * 0.13);
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1 + seed;
      const r = h * (0.1 + (i % 3) * 0.1);
      b.add(new THREE.IcosahedronGeometry(h * 0.062, 0), fl, x + Math.cos(a) * r, y + h * (0.86 - (i % 3) * 0.09), 0.42 + Math.sin(a) * r, i, i, 0, 1, 0.7, 1);
    }
  }
  private floreira(b: Builder, x: number, y: number, w: number, seed: number): void {
    const k = this.k;
    b.add(rbox(w, 0.18, 0.2, 0.02, 1), k.plain('ruaPotA', '#b8623e', 0.75), x, y + 0.02, 0.2);
    const lf = k.plain('ruaF1', '#4f8f42', 0.7, 0, { envK: 0.4 });
    const fl = k.plain('ruaFl' + (seed % 4), ['#ff6a9a', '#ffd24a', '#ffffff', '#e0564a'][seed % 4], 0.6, 0, { envK: 0.4 });
    for (let i = 0; i < 12; i++) {
      const px = x - w / 2 + 0.06 + (i * (w - 0.12)) / 11;
      folha(b, lf, px, y + 0.1, 0.2, i * 2.4, 0.5 + (i % 3) * 0.3, 0.2, 0.06);
      if (i % 2) b.add(new THREE.IcosahedronGeometry(0.045, 0), fl, px, y + 0.22 + (i % 3) * 0.03, 0.22 + (i % 2) * 0.03, i, i, 0, 1, 0.75, 1);
    }
  }

  /** portaria do prédio onde o dono mora: porta de madeira e vidro, marquise, número, interfone */
  private portaria(b: Builder, dx: number): void {
    const k = this.k;
    const mad = k.plain('aptFrame', '#5a3c28', 0.4, 0, { envK: 0.8 });
    const gold = k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
    const ped = k.surf('ruaPed', 'concrete', { color: '#cdc7bd', rough: 1, envK: 0.25 });
    b.addW(rbox(1.9, 2.9, 0.12, 0.02, 1), ped, dx, 1.45, 0.03);
    b.add(pic(LOBBY, 1.24, 2.36), this.arte, dx, 1.2, 0.095);
    for (const s of [-1, 1]) {
      b.add(rbox(0.1, 2.5, 0.12, 0.02, 1), mad, dx + s * 0.67, 1.25, 0.12);
      b.add(rbox(0.09, 2.3, 0.07, 0.015, 1), mad, dx + s * 0.06, 1.17, 0.12);
      b.add(rbox(0.5, 0.5, 0.06, 0.03, 1), mad, dx + s * 0.34, 0.3, 0.12);
      b.add(rbox(0.5, 0.08, 0.06, 0.015, 1), mad, dx + s * 0.34, 2.3, 0.12);
      b.add(rbox(0.03, 0.46, 0.05, 0.012, 1), gold, dx + s * 0.13, 1.15, 0.19);
      b.add(new THREE.CylinderGeometry(0.09, 0.06, 0.2, 12), this.luz, dx + s * 1.02, 2.05, 0.17);
      b.add(rbox(0.05, 0.26, 0.1, 0.015, 1), k.plain('ferroE', '#2a2b30', 0.7, 0.5), dx + s * 1.02, 2.05, 0.08);
    }
    b.add(rbox(1.44, 0.1, 0.12, 0.02, 1), mad, dx, 2.5, 0.12);
    b.add(rbox(2.3, 0.14, 1.0, 0.04, 2), k.plain('aptCanopy', '#2c2a30', 0.4, 0.4), dx, 2.98, 0.5);
    b.addW(rbox(1.7, 0.08, 0.5, 0.02, 1), ped, dx, 0.04, 0.25);
    b.add(rbox(1.1, 0.02, 0.6, 0.008, 1), k.plain('capacho', '#7a3a34', 0.95), dx, 0.012, 0.85);
    const r = relief((x) => {
      x.font = gameFont(700, 78);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('42', 64, 52);
    }, 128, 96, 0.5, 0.035);
    for (const g of [r.front, r.side]) b.add(g, gold, dx, 3.3, 0.03);
    b.add(rbox(0.18, 0.32, 0.05, 0.02, 1), k.plain('intercom', '#c8ccd4', 0.35, 0.6), dx + 1.02, 1.35, 0.03);
    for (let i = 0; i < 6; i++) b.add(rbox(0.035, 0.03, 0.02, 0.006, 1), gold, dx + 0.985 + (i % 2) * 0.07, 1.27 + Math.floor(i / 2) * 0.06, 0.055);
    this.vaso(b, dx - 1.3, 0, 0.9, 6);
  }

  /** BANCO: templo com colunas caneladas, frontão, escada, caixa eletrônico e letreiro em relevo */
  private banco(out: Builder): void {
    const k = this.k;
    const b = new Builder();
    const ped = k.surf('bankStone', 'concrete', { color: '#f1ebdf', rough: 1, envK: 0.3 });
    const mar = k.surf('bankMarble', 'marble', { rough: 0.6, envK: 1 });
    const col = k.plain('bankCol', '#f3eee3', 0.42, 0, { envK: 0.7 });
    const azul = k.plain('bankDark', '#22355c', 0.38, 0.25, { envK: 0.9 });
    const ouro = k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
    const preto = k.plain('black', '#2a2530', 0.45, 0.1);
    const mol = k.plain('ruaMol', '#f3eee4', 0.6, 0, { envK: 0.4 });
    const W = 8.8;
    b.addW(new THREE.BoxGeometry(W, 8.6, 6), ped, 0, 4.3, -3.02);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.addW(rbox(0.5, 0.42, 0.06, 0.02, 1), ped, s * 4.15, 0.6 + i * 0.95, 0.02);
    // saguão atrás das portas de vidro
    b.add(pic(BANK, 3.4, 2.75), this.arte, 0, 1.72, 0.03);
    for (const x of [-1.72, -0.86, 0, 0.86, 1.72]) b.add(rbox(0.07, 2.8, 0.1, 0.015, 1), azul, x, 1.7, 0.08);
    for (const y of [0.36, 2.45, 3.12]) b.add(rbox(3.5, 0.08, 0.1, 0.015, 1), azul, 0, y, 0.08);
    for (const s of [-1, 1]) b.add(rbox(0.035, 0.6, 0.06, 0.015, 1), ouro, s * 0.12, 1.45, 0.16);
    // escada e colunas caneladas com base e capitel
    for (let i = 0; i < 2; i++) b.addW(rbox(W - 0.6 - i * 0.3, 0.14, 1.5 - i * 0.4, 0.02, 1), mar, 0, 0.07 + i * 0.13, 0.75 - i * 0.2);
    for (const x of [-3.5, -2.1, 2.1, 3.5]) {
      const g = new THREE.CylinderGeometry(0.21, 0.26, 3.2, 28, 1);
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) > 0.1 && i % 2) p.setXYZ(i, p.getX(i) * 0.93, p.getY(i), p.getZ(i) * 0.93);
      g.computeVertexNormals();
      b.add(g, col, x, 2.05, 0.95);
      b.add(rbox(0.66, 0.12, 0.66, 0.02, 1), col, x, 0.33, 0.95);
      b.add(new THREE.CylinderGeometry(0.3, 0.32, 0.1, 20), col, x, 0.43, 0.95);
      b.add(new THREE.CylinderGeometry(0.32, 0.22, 0.14, 20), col, x, 3.68, 0.95);
      b.add(rbox(0.68, 0.12, 0.68, 0.02, 1), col, x, 3.8, 0.95);
    }
    // arquitrave azul com letras douradas, cornija e frontão
    b.add(rbox(W + 0.1, 0.86, 1.35, 0.04, 1), azul, 0, 4.28, 0.68);
    b.add(rbox(W + 0.4, 0.14, 1.65, 0.03, 1), col, 0, 4.78, 0.72);
    for (let i = 0; i < 20; i++) b.add(new THREE.BoxGeometry(0.2, 0.1, 0.12), col, -4.2 + i * 0.442, 4.66, 1.42);
    const fr = new THREE.Shape([new THREE.Vector2(-4.55, 0), new THREE.Vector2(4.55, 0), new THREE.Vector2(0, 1.35)]);
    b.addW(new THREE.ExtrudeGeometry(fr, { depth: 1.1, bevelEnabled: false }), ped, 0, 4.85, 0.2);
    for (const s of [-1, 1]) b.add(rbox(4.9, 0.14, 1.5, 0.03, 1), col, s * 2.32, 5.56, 0.78, 0, 0, -s * Math.atan2(1.35, 4.55));
    const txt = (s: string, w: number, h: number, px: number) => (x: X) => {
      x.font = gameFont(700, px);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(s, w / 2, h * 0.52);
    };
    b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 28).rotateX(Math.PI / 2), ouro, 0, 5.32, 1.33);
    const cif = relief(txt('B$', 128, 128, 74), 128, 128, 0.72, 0.05);
    for (const g of [cif.front, cif.side]) b.add(g, azul, 0, 5.32, 1.36);
    const nome = relief(txt('BANCO BLOOP', 800, 120, 92), 800, 120, 5.2, 0.06);
    for (const g of [nome.front, nome.side]) b.add(g, ouro, 0, 4.26, 1.355);
    for (let i = 0; i < 4; i++) this.janela(b, -3 + i * 2, 7.3, 1.05, 1.35, i * 2 + 1, mol);
    b.add(rbox(W + 0.3, 0.16, 0.5, 0.03, 1), mol, 0, 8.55, 0.1);
    // caixa eletrônico
    const ax = -2.8;
    b.add(rbox(1.0, 1.95, 0.42, 0.05, 2), azul, ax, 1.22, 0.24);
    b.add(rbox(0.86, 0.3, 0.05, 0.02, 1), ouro, ax, 1.98, 0.46);
    b.add(rbox(0.72, 0.5, 0.04, 0.02, 1), preto, ax, 1.5, 0.46);
    b.add(new THREE.PlaneGeometry(0.6, 0.38), k.plain('atmScr', '#7fe6d4', 0.3, 0, { emissive: '#3ec9b4', ei: 0.7 }), ax, 1.5, 0.485);
    b.add(rbox(0.76, 0.05, 0.3, 0.02, 1), k.plain('atm', '#d8dce4', 0.35, 0.5, { envK: 1 }), ax, 1.14, 0.55, 0.25);
    for (let i = 0; i < 12; i++) b.add(rbox(0.05, 0.02, 0.04, 0.006, 1), i === 11 ? k.plain('ruaVerde', '#3fae5a', 0.4) : preto, ax - 0.08 + (i % 3) * 0.075, 1.18 - Math.floor(i / 3) * 0.014, 0.5 + Math.floor(i / 3) * 0.055, 0.25);
    b.add(rbox(0.34, 0.03, 0.04, 0.01, 1), preto, ax, 0.86, 0.46);
    const g = b.build();
    g.position.set(0, 0, 15.4);
    g.rotation.y = Math.PI;
    g.updateMatrixWorld(true);
    despeja(out, g);
  }

  /** beco dos fundos: asfalto, muro com pingadeira, caçamba e paletes */
  private beco(b: Builder): void {
    const k = this.k;
    const asph = asfalto(k);
    const brick = k.surf('brick', 'brick', { rough: 1, envK: 0.2 });
    b.addW(new THREE.BoxGeometry(30, 0.1, 11), asph, 0, -0.05, -21.6);
    b.addW(new THREE.BoxGeometry(30, 3, 0.3), brick, 0, 1.5, -27);
    b.addW(rbox(30, 0.1, 0.5, 0.02, 1), k.surf('curb', 'concrete', { rough: 1, color: '#d8d4ce' }), 0, 3.04, -27);
    const ver = k.plain('cacamba', '#2f6b52', 0.55, 0.3);
    const esc = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
    b.add(rbox(2, 1.0, 1.05, 0.05, 1), ver, -10.6, 0.68, -26.1);
    for (let i = 0; i < 5; i++) b.add(rbox(0.07, 0.9, 0.05, 0.01, 1), ver, -11.4 + i * 0.4, 0.68, -25.55);
    for (const s of [-1, 1]) b.add(rbox(0.96, 0.06, 1.1, 0.02, 1), esc, -10.6 + s * 0.5, 1.24, -26.08, 0.12);
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12).rotateZ(Math.PI / 2), esc, -10.6 + s * 0.85, 0.09, -25.75);
    const pal = k.plain('paleteR', '#b98a58', 0.9);
    for (let q = 0; q < 4; q++) {
      const y = 0.07 + q * 0.15;
      for (let i = 0; i < 6; i++) b.add(rbox(1.2, 0.022, 0.11, 0.004, 1), pal, 11 + (q % 2) * 0.05, y + 0.06, -26.4 + i * 0.17);
      for (const s of [-1, 0, 1]) b.add(new THREE.BoxGeometry(0.09, 0.09, 1), pal, 11 + s * 0.5 + (q % 2) * 0.05, y, -25.98);
    }
    for (const x of [-6, 6]) {
      b.add(rbox(0.3, 0.12, 0.35, 0.03, 1), esc, x, 2.8, -26.7);
      b.add(rbox(0.24, 0.02, 0.26, 0.006, 1), this.luz, x, 2.73, -26.67);
    }
  }

  /** postes, bancos, lixeiras, hidrante, balizadores, mesinhas do café */
  private mobilia(b: Builder): void {
    const k = this.k;
    const pole = k.plain('pole', '#33363d', 0.45, 0.6);
    const luz = k.plain('streetLamp', '#fff6e0', 0.4, 0, { emissive: '#ffe8b0', ei: 0.4 });
    const tab = k.plain('ripa', '#a8703e', 0.6, 0, { envK: 0.4 });
    for (const [x, z, s] of [[-13.4, 3.75, 1], [13.6, 3.75, 1], [-9, 11.9, -1], [9, 11.9, -1]] as const) {
      b.add(new THREE.CylinderGeometry(0.12, 0.17, 0.5, 14), pole, x, 0.25, z);
      b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 14), pole, x, 0.52, z);
      b.add(new THREE.CylinderGeometry(0.045, 0.075, 4.2, 10), pole, x, 2.6, z);
      const c = new THREE.CatmullRomCurve3([[4.6, 0], [5.15, 0.12], [5.35, 0.6], [5.2, 1.0]].map(([y, q]) => new THREE.Vector3(0, y, s * q)));
      b.add(new THREE.TubeGeometry(c, 12, 0.035, 8), pole, x, 0, z);
      b.add(new THREE.CylinderGeometry(0.06, 0.24, 0.18, 16), pole, x, 5.12, z + s * 1.02);
      b.add(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), luz, x, 5.03, z + s * 1.02);
    }
    const banco = (x: number, z: number, d: number) => {
      for (let i = 0; i < 4; i++) b.add(rbox(1.7, 0.035, 0.095, 0.01, 1), tab, x, 0.45, z - d * 0.17 + d * i * 0.115);
      for (let i = 0; i < 3; i++) b.add(rbox(1.7, 0.095, 0.03, 0.01, 1), tab, x, 0.6 + i * 0.125, z + d * (0.26 + i * 0.02), d * 0.16);
      for (const s of [-1, 1]) {
        b.add(rbox(0.05, 0.44, 0.05, 0.01, 1), pole, x + s * 0.7, 0.22, z - d * 0.14);
        b.add(rbox(0.05, 0.95, 0.05, 0.01, 1), pole, x + s * 0.7, 0.46, z + d * 0.29, d * 0.1);
        b.add(rbox(0.05, 0.04, 0.5, 0.01, 1), pole, x + s * 0.7, 0.42, z + d * 0.05);
        b.add(rbox(0.06, 0.035, 0.42, 0.012, 1), pole, x + s * 0.78, 0.66, z + d * 0.04);
      }
    };
    banco(-11.5, 3.3, 1);
    banco(-7, 12.5, -1);
    for (const [x, z] of LIXO) {
      b.add(new THREE.CylinderGeometry(0.24, 0.2, 0.78, 18), k.plain('lixo', '#3f7a5c', 0.5, 0.1), x, 0.44, z);
      for (let i = 0; i < 12; i++) b.add(new THREE.BoxGeometry(0.03, 0.72, 0.02), k.plain('lixoE', '#336650', 0.5, 0.1), x + Math.sin(i * 0.5236) * 0.235, 0.44, z + Math.cos(i * 0.5236) * 0.235, 0, i * 0.5236, 0);
      b.add(new THREE.CylinderGeometry(0.1, 0.27, 0.12, 18), pole, x, 0.9, z);
    }
    // hidrante
    const r = k.plain('hidr', '#d8382e', 0.4, 0.1, { envK: 0.8 });
    const hx = 12.1;
    const hz = 3.6;
    b.add(new THREE.CylinderGeometry(0.17, 0.18, 0.07, 16), r, hx, 0.035, hz);
    b.add(new THREE.CylinderGeometry(0.115, 0.125, 0.5, 16), r, hx, 0.3, hz);
    b.add(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 16), r, hx, 0.55, hz);
    b.add(new THREE.SphereGeometry(0.125, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), r, hx, 0.57, hz);
    b.add(new THREE.CylinderGeometry(0.03, 0.04, 0.06, 6), r, hx, 0.71, hz);
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 12).rotateZ(Math.PI / 2), r, hx + s * 0.15, 0.4, hz);
    b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 12).rotateX(Math.PI / 2), r, hx, 0.36, hz + 0.15);
    // balizadores protegendo a faixa
    for (const z of [3.95, 11.65])
      for (const x of [-3, 3]) {
        b.add(new THREE.CylinderGeometry(0.055, 0.065, 0.8, 12), pole, x, 0.4, z);
        b.add(new THREE.SphereGeometry(0.07, 12, 8), k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 }), x, 0.83, z);
      }
    // mesinhas do café com guarda-sol e cardápio de giz
    const cr = k.plain('mWhite', '#ffffff', 0.38, 0, { envK: 0.6 });
    const vd = k.plain('ruaT#2f7a58', '#2f7a58', 0.85, 0, { envK: 0.3 });
    for (const x of [-20, -17.8]) {
      const z = 2.3;
      b.add(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 22), cr, x, 0.74, z);
      b.add(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8), pole, x, 1.15, z);
      b.add(new THREE.CylinderGeometry(0.2, 0.24, 0.05, 14), pole, x, 0.03, z);
      for (let i = 0; i < 8; i++) {
        const g = new THREE.BufferGeometry();
        const a0 = (i / 8) * Math.PI * 2;
        const a1 = ((i + 1) / 8) * Math.PI * 2;
        const v = [0, 0.42, 0, Math.sin(a0) * 1.05, 0, Math.cos(a0) * 1.05, Math.sin(a1) * 1.05, 0, Math.cos(a1) * 1.05];
        g.setAttribute('position', new THREE.Float32BufferAttribute([...v, ...v.slice(0, 3), ...v.slice(6, 9), ...v.slice(3, 6)], 3));
        g.computeVertexNormals();
        b.add(g, i % 2 ? cr : vd, x, 2.1, z);
      }
      for (const s of [-1, 1]) {
        b.add(rbox(0.38, 0.04, 0.38, 0.015, 1), tab, x + s * 0.66, 0.45, z);
        b.add(rbox(0.04, 0.42, 0.36, 0.015, 1), tab, x + s * 0.84, 0.72, z, 0, 0, -s * 0.12);
        for (const q of [-1, 1]) for (const w of [-1, 1]) b.add(new THREE.CylinderGeometry(0.014, 0.014, 0.45, 6), pole, x + s * 0.66 + q * 0.16, 0.22, z + w * 0.16);
      }
      b.add(new THREE.CylinderGeometry(0.045, 0.03, 0.07, 12), vd, x + 0.12, 0.79, z + 0.1);
    }
    for (const s of [-1, 1]) b.add(rbox(0.66, 0.96, 0.03, 0.01, 1), tab, -15.8, 0.5, 1.65 + s * 0.12, -s * 0.2);
    b.add(pic(MENU, 0.58, 0.86), this.arte, -15.8, 0.504, 1.788, -0.2);
  }

  /** sombra macia onde cada coisa encosta no chão (uma chamada para a rua toda) */
  private sombras(): void {
    const b = new Builder();
    const m = this.k.contactMat();
    const s = (x: number, z: number, w: number, d: number, y = 0.008) => b.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, x, y, z);
    for (const [x, z, r] of [[-12, 10.15, 0], [13, 10.15, 0], [LADO + 7.2, 24, 1], [LADO + 1.4, -13, 1]]) {
      // duas camadas: penumbra larga e o escuro entre as rodas
      s(x, z, r ? 2.5 : 4.9, r ? 4.9 : 2.5, -0.1435);
      s(x, z, r ? 1.7 : 3.9, r ? 3.9 : 1.7, -0.142);
    }
    for (const [x, z] of [[-13.4, 3.75], [13.6, 3.75], [-9, 11.9], [9, 11.9]]) s(x, z, 0.85, 0.85);
    for (const [x, z] of [[-11.5, 3.35], [-7, 12.45]]) s(x, z, 2.1, 0.95);
    for (const [x, z] of LIXO) s(x, z, 0.95, 0.95);
    s(12.1, 3.6, 0.7, 0.7);
    for (const z of [3.95, 11.65]) for (const x of [-3, 3]) s(x, z, 0.42, 0.42);
    for (const x of [-20, -17.8]) s(x, 2.3, 2.3, 1.1);
    s(-15.8, 1.65, 0.95, 0.6);
    const g = b.build();
    g.renderOrder = -1;
    this.root.add(g);
  }

  /** as duas pontas da rua: praça com fonte de um lado, avenida atravessando do outro */
  private pontas(): void {
    const k = this.k;
    const b = new Builder();
    const side = k.surf('sidewalk', 'sidewalk', { rough: 1, envK: 0.3 });
    const asph = asfalto(k);
    const curb = k.surf('curb', 'concrete', { rough: 1, color: '#d8d4ce' });
    const tinta = k.plain('roadLine', '#e9e5d8', 0.85);
    // chão da cidade por baixo de tudo: nenhuma fresta mostra o vazio
    b.addW(new THREE.PlaneGeometry(200, 130).rotateX(-Math.PI / 2), k.surf('chaoCidade', 'concrete', { rough: 1, envK: 0.2, color: '#c8c2b8' }), 0, -0.27, 8);
    // ---- praça: rua em anel, ilha com grama, fonte
    const seg = k.tier >= 2 ? 56 : 32;
    const anel = (r0: number, r1: number, y: number, m: THREE.Material, a0 = 0, a1 = Math.PI * 2) => b.addW(new THREE.RingGeometry(r0, r1, seg, 1, a0, a1).rotateX(-Math.PI / 2), m, PX, y, PZ);
    anel(8.6, 15.2, -0.15, asph);
    // calçada em volta, com a abertura da rua
    const ab = 0.27;
    anel(15, 20.5, 0, side, ab, Math.PI * 2 - ab * 2);
    const meio = (r: number, y0: number, y1: number, a0: number, a1: number) => b.addW(new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, true, a0, a1).scale(1, 1, 1), curb, PX, (y0 + y1) / 2, PZ);
    // a face de dentro do meio-fio de fora aparece: anel largo no topo dá a espessura
    anel(14.9, 15.15, 0.005, curb, ab, Math.PI * 2 - ab * 2);
    const dentro = new THREE.CylinderGeometry(14.92, 14.92, 0.2, seg, 1, true, Math.PI / 2 + ab, Math.PI * 2 - ab * 2);
    const ix = dentro.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const t = ix.getX(i);
      ix.setX(i, ix.getX(i + 1));
      ix.setX(i + 1, t);
    }
    dentro.computeVertexNormals();
    b.addW(dentro, curb, PX, -0.09, PZ);
    meio(8.75, -0.2, 0.06, 0, Math.PI * 2);
    anel(8.4, 8.75, 0.06, curb);
    anel(4.1, 5.3, 0.055, side);
    for (let i = 0; i < 4; i++) b.addW(new THREE.PlaneGeometry(1.5, 3.6).rotateX(-Math.PI / 2), side, PX + Math.sin(i * 1.571 + 0.785) * 6.8, 0.052, PZ + Math.cos(i * 1.571 + 0.785) * 6.8, i * 1.571 + 0.785);
    // faixas onde a rua chega na praça
    for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(2.4, 0.006, 0.42), tinta, -LADO + 0.6, -0.147, 5 + i * 1.12);
    // fonte: tanque, água, dois pratos e jatos
    const pedra = k.surf('ruaPed', 'concrete', { color: '#e4dccf', rough: 0.9, envK: 0.35 });
    const lathe = (p: [number, number][], n = 32) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
    b.addW(lathe([[2.9, 0], [2.9, 0.5], [3.05, 0.56], [3.05, 0.68], [2.7, 0.68], [2.62, 0.6], [2.62, 0.1]]), pedra, PX, 0.04, PZ);
    b.addW(lathe([[0.5, 0], [0.42, 0.3], [0.2, 0.6], [0.17, 1.2], [0.3, 1.35], [1.15, 1.62], [1.22, 1.74], [1.1, 1.74], [0.3, 1.52], [0.12, 1.6], [0.1, 2.1], [0.18, 2.2], [0.55, 2.36], [0.58, 2.44], [0.1, 2.36], [0.06, 2.7], [0, 2.78]]), pedra, PX, 0.04, PZ);
    const agua = k.plain('fonteAgua', '#7fc4d8', 0.06, 0.1, { envK: 1.3 });
    b.add(new THREE.CircleGeometry(2.63, 32).rotateX(-Math.PI / 2), agua, PX, 0.56, PZ);
    const jato = k.plain('fonteJato', '#eaf8ff', 0.2, 0, { envK: 0.9, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(1.16, 1.76, 0), new THREE.Vector3(1.75, 1.95, 0), new THREE.Vector3(1.95, 0.56, 0));
      b.add(new THREE.TubeGeometry(c, 7, 0.035, 5), jato, PX, 0, PZ, 0, a, 0);
    }
    // ---- avenida do outro lado
    const ax = LADO + 4.2;
    b.addW(new THREE.BoxGeometry(8.4, 0.1, 100), asph, ax, -0.2, 8);
    b.addW(new THREE.BoxGeometry(4.4, 0.15, 100), side, LADO + 10.6, -0.075, 8);
    b.addW(rbox(0.24, 0.18, 100, 0.05, 1), curb, LADO + 8.4, -0.06, 8);
    for (const z of [-21, 37.3]) b.addW(rbox(0.24, 0.18, 43.8, 0.05, 1), curb, LADO, -0.06, z);
    for (let i = -17; i <= 17; i++) b.add(new THREE.BoxGeometry(0.13, 0.006, 1.5), tinta, ax, -0.147, 8 + i * 2.8);
    for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(2.4, 0.006, 0.42), tinta, LADO - 1.6, -0.147, 5 + i * 1.12);
    // postes e carros parados fazem a escala
    const pole = k.plain('pole', '#33363d', 0.45, 0.6);
    for (const [x, z] of [[LADO + 8.9, -6], [LADO + 8.9, 21], [PX + 14, PZ + 9.6], [PX + 14, PZ - 9.6], [PX - 6, PZ + 15.8], [PX - 6, PZ - 15.8]]) {
      b.add(new THREE.CylinderGeometry(0.05, 0.1, 4.6, 8), pole, x, 2.3, z);
      b.add(new THREE.SphereGeometry(0.24, 12, 8), k.plain('streetLamp', '#fff6e0', 0.4, 0, { emissive: '#ffe8b0', ei: 0.4 }), x, 4.8, z);
    }
    this.root.add(buildCarro(k.tier, LADO + 7.2, 24, 0xc98a1e, Math.PI / 2), buildCarro(k.tier, LADO + 1.4, -13, 0x7d8d9a, -Math.PI / 2));
    this.root.add(b.build({ receive: true }));
    const gr = natureTexture('grass');
    const gm = k.track(new THREE.MeshLambertMaterial({ map: gr, color: '#d8e6b8' }));
    const ilha = new THREE.CircleGeometry(8.45, 40).rotateX(-Math.PI / 2);
    const u = ilha.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 7, u.getY(i) * 7);
    const im = new THREE.Mesh(ilha, gm);
    im.position.set(PX, 0.045, PZ);
    im.receiveShadow = true;
    this.root.add(im);
  }

  /** árvores do módulo de natureza: as da calçada com casca e galhos; as das pontas, simples */
  private arvores(): void {
    const k = this.k;
    const flor: TreeKind = isGrocery() ? 'ipe' : 'cherry';
    setNatureTier(k.tier as Tier);
    const mat = k.track(natureMat({ amp: 0.0012, y0: 1.5, rustle: 0.03, wrap: 0.35 }));
    const perto: [number, number, number, TreeKind][] = [[-9.4, 3.35, 4.3, flor], [9.4, 3.35, 4.5, flor], [-16.6, 12.6, 6.4, 'oak'], [15.4, 12.6, 6.8, 'oak'], [18.6, 3.3, 6.2, 'oak'], [-26, 3.3, 6.2, 'oak'], [27, 12.6, 6.4, flor], [-31, 12.6, 6, flor]];
    const longe: [number, number, number, TreeKind][] = [];
    for (let i = 0; i < 8; i++) longe.push([PX + Math.sin(i * 0.785 + 0.39) * 6.9, PZ + Math.cos(i * 0.785 + 0.39) * 6.9, 6 + rn(i, 60) * 1.6, i % 2 ? 'ipe' : 'oak']);
    for (let i = 0; i < 7; i++) longe.push([PX + Math.sin(i * 0.7 + 2.62) * 17.6, PZ + Math.cos(i * 0.7 + 2.62) * 17.6, 6.4 + rn(i, 61) * 1.4, 'oak']);
    for (let i = 0; i < 7; i++) longe.push([LADO + 10.8, PZ + (i < 3 ? -11 - (2 - i) * 7 : 11 + (i - 3) * 7), 6.6 + rn(i, 62) * 1.4, i % 3 === 1 ? 'ipe' : 'oak']);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const put = (l: typeof perto, detail: 0 | 1 | 2, shadow: boolean) => {
      for (const kind of new Set(l.map((t) => t[3]))) {
        const li = l.filter((t) => t[3] === kind);
        const im = new THREE.InstancedMesh(natureTree({ kind, h: 6, seed: 7, detail }), mat, li.length);
        li.forEach(([x, z, h], i) => {
          const s = h / 6;
          im.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, rn(i, h * 10) * 6.28), new THREE.Vector3(s, s * (0.95 + rn(i, 63) * 0.12), s)));
          im.setColorAt(i, new THREE.Color().setScalar(0.88 + rn(i, 64) * 0.2));
        });
        im.castShadow = shadow;
        im.receiveShadow = shadow;
        im.computeBoundingSphere();
        this.root.add(im);
      }
    };
    put(perto, k.tier >= 3 ? 0 : 1, k.tier >= 3);
    put(longe, k.tier >= 3 ? 1 : 2, false);
    const b = new Builder();
    const terra = k.plain('terra', '#5a4030', 0.95);
    const fe = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
    const verde = k.plain('ruaF2', '#6fae52', 0.7, 0, { envK: 0.4 });
    perto.forEach(([x, z], s) => {
      // canteiro com guarda de ferro
      b.addW(rbox(1.24, 0.05, 1.24, 0.015, 1), k.surf('curb', 'concrete', { rough: 1, color: '#d8d4ce' }), x, 0.02, z);
      b.add(rbox(1.0, 0.02, 1.0, 0.008, 1), terra, x, 0.045, z);
      for (const q of [-1, 1]) {
        b.add(rbox(1.16, 0.022, 0.022, 0.006, 1), fe, x, 0.3, z + q * 0.57);
        b.add(rbox(0.022, 0.022, 1.16, 0.006, 1), fe, x + q * 0.57, 0.3, z);
        for (const r of [-1, 0, 1]) b.add(rbox(0.022, 0.28, 0.022, 0.006, 1), fe, x + r * 0.57, 0.16, z + q * 0.57);
        b.add(rbox(0.022, 0.28, 0.022, 0.006, 1), fe, x + q * 0.57, 0.16, z);
      }
      for (let i = 0; i < 12; i++) folha(b, verde, x + (rn(i, s) - 0.5) * 0.8, 0.05, z + (rn(i, s + 3) - 0.5) * 0.8, i * 2.4, 0.4, 0.2, 0.05);
    });
    this.root.add(b.build({ receive: true }));
  }

  /** o resto da cidade: rua que continua e prédios na névoa (caixas com janelas pintadas) */
  private longe(): void {
    const k = this.k;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        x.fillStyle = '#d8d2c8';
        x.fillRect(i * 64 + 12, j * 64 + 8, 40, 46);
        const g = x.createLinearGradient(0, j * 64 + 10, 0, j * 64 + 52);
        g.addColorStop(0, '#9fc0d8');
        g.addColorStop(1, '#4e6478');
        x.fillStyle = g;
        x.fillRect(i * 64 + 15, j * 64 + 11, 16, 38);
        x.fillRect(i * 64 + 33, j * 64 + 11, 16, 38);
        x.fillStyle = 'rgba(0,0,0,.18)';
        x.fillRect(i * 64 + 10, j * 64 + 54, 44, 4);
      }
    const cs = ['#dccbb4', '#c4ced2', '#c9a594', '#d3cdd6', '#c9cfc0', '#e0d8c8'];
    const telha = ['#a8705a', '#8f8a88', '#9c7a62'];
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const cc = new THREE.Color();
    const mt = new THREE.Matrix4();
    const nmt = new THREE.Matrix3();
    const v = new THREE.Vector3();
    /** junta uma peça já no lugar; `liso` = sem janela (textura branca) */
    const peca = (g0: THREE.BufferGeometry, cor: string, liso: boolean, h: number) => {
      const g = g0.index ? g0.toNonIndexed() : g0;
      const p = g.getAttribute('position');
      const n = g.getAttribute('normal');
      cc.set(cor);
      for (let q = 0; q < p.count; q++) {
        const px = p.getX(q);
        const py = p.getY(q);
        const pz = p.getZ(q);
        const top = liso || Math.abs(n.getY(q)) > 0.5;
        uv.push(top ? 0.02 : (Math.abs(n.getX(q)) > 0.5 ? pz : px) / 3.6, top ? 0.02 : (py + h / 2) / 5.8);
        v.set(px, py, pz).applyMatrix4(mt);
        pos.push(v.x, v.y, v.z);
        v.set(n.getX(q), n.getY(q), n.getZ(q)).applyMatrix3(nmt);
        nor.push(v.x, v.y, v.z);
        col.push(cc.r, cc.g, cc.b);
      }
      g.dispose();
      g0.dispose();
    };
    /** prédio de longe: paredes com janelas, rodapé, faixa, cornija e telhado de quatro águas */
    const caixa = (cx: number, cz: number, w: number, h: number, d: number, i: number, ry = 0) => {
      const at = (y: number) => {
        mt.makeRotationY(ry).setPosition(cx, y, cz);
        nmt.setFromMatrix4(mt);
      };
      at(h / 2 - 0.1);
      peca(new THREE.BoxGeometry(w, h, d), cs[i % cs.length], false, h);
      at(0.4);
      peca(new THREE.BoxGeometry(w + 0.12, 1, d + 0.12), '#a39c92', true, h);
      at(2.95);
      peca(new THREE.BoxGeometry(w + 0.16, 0.2, d + 0.16), '#e9e4da', true, h);
      at(h - 0.05);
      peca(new THREE.BoxGeometry(w + 0.7, 0.28, d + 0.7), '#eae5dc', true, h);
      if (i % 3 !== 1) {
        const R0 = Math.SQRT1_2;
        const g = new THREE.CylinderGeometry(R0 * 0.3, R0, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed();
        const rh = 1.3 + rn(i, 40) * 1.2;
        g.scale(w + 0.5, rh, d + 0.5);
        g.computeVertexNormals();
        at(h + rh / 2 + 0.08);
        peca(g, telha[i % 3], true, h);
      } else {
        // laje: platibanda e casa de máquinas
        at(h + 0.35);
        peca(new THREE.BoxGeometry(w + 0.1, 0.6, d + 0.1), cs[(i + 2) % cs.length], true, h);
        at(h + 1.1);
        peca(new THREE.BoxGeometry(w * 0.3, 1.6, d * 0.3), '#cfc8bd', true, h);
      }
    };
    for (let i = 0; i < 2; i++)
      for (const s of [-1, 1]) {
        caixa(s * (25.8 + i * 8.2), -6, 8, 7.5 + rn(i, s + 2) * 4, 12, i + (s > 0 ? 2 : 0));
        caixa(s * (26.6 + i * 7.6), 20.4, 7.5, 7.5 + rn(i, s + 5) * 4, 10, i + (s > 0 ? 4 : 1));
      }
    // segunda linha atrás do banco e atrás do beco
    for (let i = 0; i < 7; i++) caixa(-30 + i * 10, 34, 9, 12 + rn(i, 11) * 7, 8, i);
    for (let i = 0; i < 5; i++) caixa(-24 + i * 12, -36, 10, 8 + rn(i, 17) * 6, 8, i + 2);
    // quem fecha a praça: prédios em roda; e a fila da avenida
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + 0.62 + (i * (Math.PI * 2 - 1.24)) / 8;
      caixa(PX + Math.sin(a) * 25.5, PZ + Math.cos(a) * 25.5, 14, 9 + rn(i, 23) * 6, 9, i + 1, a);
    }
    for (let i = 0; i < 8; i++) {
      const z = i < 4 ? PZ - 16.4 - (3 - i) * 10.2 : PZ + 16.4 + (i - 4) * 10.2;
      caixa(LADO + 17.4, z, 10, 9.5 + rn(i, 29) * 6.5, 9.4, i, 0);
    }
    // torre do relógio no eixo da praça: a rua sempre termina em alguma coisa para olhar
    for (const [x, z, ry] of [[PX - 22, PZ, Math.PI / 2]] as const) {
      const at = (y: number, dx = 0) => {
        mt.makeRotationY(ry).setPosition(x + dx * Math.sin(ry), y, z);
        nmt.setFromMatrix4(mt);
      };
      at(8);
      peca(new THREE.BoxGeometry(4.6, 16, 4.6), '#d9cbb6', false, 16);
      for (const y of [0.6, 3.4, 11.6, 16]) {
        at(y);
        peca(new THREE.BoxGeometry(5.1, y < 1 ? 1.4 : 0.34, 5.1), '#efe9de', true, 1);
      }
      at(13.9);
      peca(new THREE.BoxGeometry(4.75, 3.4, 4.75), '#e6dccb', true, 1);
      at(13.9, 2.42);
      peca(new THREE.CylinderGeometry(1.3, 1.3, 0.14, 28).rotateX(Math.PI / 2), '#6a5038', true, 1);
      at(13.9, 2.5);
      peca(new THREE.CylinderGeometry(1.14, 1.14, 0.14, 28).rotateX(Math.PI / 2), '#fbf8ee', true, 1);
      at(14.2, 2.59);
      peca(new THREE.BoxGeometry(0.1, 0.8, 0.04), '#2c2a30', true, 1);
      at(13.75, 2.59);
      peca(new THREE.BoxGeometry(0.62, 0.1, 0.04).translate(0.26, 0.1, 0), '#2c2a30', true, 1);
      at(18.3);
      const cone = new THREE.ConeGeometry(3.5, 4.4, 4).rotateY(Math.PI / 4).toNonIndexed();
      cone.computeVertexNormals();
      peca(cone, '#7f5a4c', true, 1);
    }
    // na avenida, um teatro: arcada, janelão em arco, frontão curvo e cúpula de cobre
    {
      const fx = LADO + 13.2; // fachada, virada para a rua (−x)
      const at = (x: number, y: number, z: number, ry = 0) => {
        mt.makeRotationY(ry).setPosition(x, y, z);
        nmt.setFromMatrix4(mt);
      };
      const pedra = '#e3d3b8';
      const claro = '#f3ecdd';
      const vidro = '#51718a';
      const cobre = '#6fae9c';
      const cx = (x: number, y: number, z: number, w: number, h: number, d: number, cor: string) => {
        at(x, y, PZ + z);
        peca(new THREE.BoxGeometry(w, h, d), cor, true, 1);
      };
      // corpo, alas e degraus
      cx(fx + 6, 4.6, 0, 12, 9.4, 13, pedra);
      for (const s of [-1, 1]) {
        cx(fx + 6.4, 3.7, s * 8.6, 11, 7.6, 4.4, '#d9c6a8');
        cx(fx + 6.4, 7.6, s * 8.6, 11.5, 0.3, 4.9, claro);
        for (const y of [2, 5.2]) {
          cx(fx + 0.88, y, s * 8.6, 0.12, 2, 1.5, claro);
          cx(fx + 0.82, y, s * 8.6, 0.12, 1.7, 1.2, vidro);
          cx(fx + 0.74, y, s * 8.6, 0.08, 1.7, 0.08, claro);
        }
      }
      for (let i = 0; i < 3; i++) cx(fx - 0.5 - i * 0.4, 0.38 - i * 0.14, 0, 0.8 + i * 0.1, 0.14, 11.4 + i * 0.7, claro);
      // meia-lua (contorno em z,y; espessura para a rua)
      const arco = (r: number, reto: number, fundo: number, x: number, y: number, z: number, cor: string) => {
        const f = new THREE.Shape();
        f.moveTo(-r, 0);
        f.lineTo(r, 0);
        f.lineTo(r, reto);
        f.absarc(0, reto, r, 0, Math.PI, false);
        at(x, y, PZ + z, -Math.PI / 2);
        const e = new THREE.ExtrudeGeometry(f, { depth: fundo, bevelEnabled: false, curveSegments: 14 });
        peca(e, cor, true, 1);
      };
      // três portas em arco embaixo e o janelão em cima
      for (const z of [-3.6, 0, 3.6]) {
        arco(1.32, 1.9, 0.2, fx, 0.45, z, claro);
        arco(1.08, 1.86, 0.24, fx, 0.45, z, '#6b4632');
        cx(fx - 0.27, 1.75, z, 0.06, 2.6, 0.08, '#3f281c');
        arco(0.86, 0.02, 0.29, fx, 2.42, z, vidro);
      }
      cx(fx - 0.2, 4.15, 0, 0.7, 0.28, 13.3, claro);
      arco(3.0, 1.1, 0.22, fx, 4.55, 0, claro);
      arco(2.66, 1.05, 0.27, fx, 4.6, 0, vidro);
      for (const z of [-1.3, 0, 1.3]) cx(fx - 0.32, 6.1, z, 0.08, z ? 3 : 3.6, 0.12, claro);
      cx(fx - 0.32, 5.7, 0, 0.08, 0.12, 5.3, claro);
      // colunas dos lados, cornija e frontão curvo
      for (const z of [-5.9, -4.3, 4.3, 5.9]) {
        at(fx - 0.35, 6.45, PZ + z);
        peca(new THREE.CylinderGeometry(0.26, 0.3, 4.1, 12), claro, true, 1);
        cx(fx - 0.35, 4.45, z, 0.8, 0.3, 0.8, claro);
        cx(fx - 0.35, 8.6, z, 0.8, 0.24, 0.8, claro);
      }
      cx(fx + 0.1, 9.0, 0, 1.6, 0.5, 13.6, claro);
      const fr = new THREE.Shape();
      fr.moveTo(-5.4, 0);
      fr.lineTo(5.4, 0);
      fr.quadraticCurveTo(2.7, 2.5, 0, 2.5);
      fr.quadraticCurveTo(-2.7, 2.5, -5.4, 0);
      at(fx + 0.5, 9.2, PZ, -Math.PI / 2);
      peca(new THREE.ExtrudeGeometry(fr, { depth: 0.7, bevelEnabled: false, curveSegments: 10 }), pedra, true, 1);
      at(fx - 0.24, 10.35, PZ);
      peca(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 24).rotateZ(Math.PI / 2), '#d8ab55', true, 1);
      // tambor e cúpula com lanterna
      at(fx + 6, 10.3, PZ);
      peca(new THREE.CylinderGeometry(4, 4.2, 2.6, 24), claro, true, 1);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.26;
        at(fx + 6 + Math.sin(a) * 4.06, 10.5, PZ + Math.cos(a) * 4.06, a);
        peca(new THREE.BoxGeometry(0.9, 1.5, 0.2), vidro, true, 1);
      }
      at(fx + 6, 11.6, PZ);
      peca(new THREE.CylinderGeometry(4.5, 4.4, 0.3, 24), claro, true, 1);
      peca(new THREE.SphereGeometry(4.15, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.92, 1), cobre, true, 1);
      for (let i = 0; i < 12; i++) {
        at(fx + 6, 11.6, PZ, (i / 12) * Math.PI * 2);
        peca(new THREE.TorusGeometry(4.17, 0.07, 4, 10, Math.PI / 2).scale(1, 0.92, 1), '#5a9584', true, 1);
      }
      at(fx + 6, 15.9, PZ);
      peca(new THREE.CylinderGeometry(0.75, 0.85, 1.3, 12), claro, true, 1);
      at(fx + 6, 16.5, PZ);
      peca(new THREE.SphereGeometry(0.95, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), cobre, true, 1);
      at(fx + 6, 17.9, PZ);
      peca(new THREE.CylinderGeometry(0.03, 0.09, 1.4, 6), '#d8ab55', true, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = k.canvasMat('longe', c, { rough: 0.9 }) as THREE.MeshStandardMaterial;
    m.vertexColors = true;
    if (m.map) m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
    this.root.add(new THREE.Mesh(g, m));
  }

  /** janelas e luminárias acendem com a noite */
  setNight(n: number): void {
    this.arte.emissiveIntensity = 0.22 + n * 0.75;
    this.k.plain('streetLamp', '#fff6e0', 0.4).emissiveIntensity = 0.4 + n * 2.4;
  }
  update(time: number): void {
    windTime.value = time;
  }
}

/** toldo listrado de gomos (lona com caimento, babado redondo e ferragem). Encosta em z = 0,12. */
export function toldoListrado(k: Kit, b: Builder, x0: number, x1: number, y: number, Z: number, dy: number, corA: string, corB: string): void {
  const c = k.plain('ruaT' + corA, corA, 0.85, 0, { envK: 0.3 });
  const w = k.plain('ruaT' + corB, corB, 0.85, 0, { envK: 0.3 });
  const fe = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
  const n = Math.max(4, Math.round((x1 - x0) / 0.34)) | 1; // ímpar: as duas pontas da mesma cor
  const s = (x1 - x0) / n;
  const L = Math.hypot(Z, dy);
  const ang = Math.atan2(dy, Z);
  for (let i = 0; i < n; i++) {
    const m = i % 2 ? w : c;
    const x = x0 + (i + 0.5) * s;
    b.add(new THREE.BoxGeometry(s + 0.001, 0.014, L), m, x, y - dy / 2, 0.12 + Z / 2, ang);
    b.add(new THREE.BoxGeometry(s + 0.001, 0.13, 0.014), m, x, y - dy - 0.06, 0.12 + Z);
    b.add(new THREE.CylinderGeometry(s / 2, s / 2, 0.014, 10, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), m, x, y - dy - 0.125, 0.12 + Z);
  }
  b.add(new THREE.CylinderGeometry(0.018, 0.018, x1 - x0, 8).rotateZ(Math.PI / 2), fe, (x0 + x1) / 2, y - dy - 0.01, 0.1 + Z);
  for (const x of [x0 + 0.04, x1 - 0.04]) b.add(new THREE.CylinderGeometry(0.015, 0.015, Z, 6).rotateX(Math.PI / 2), fe, x, y - dy - 0.01, 0.12 + Z / 2);
}
/** folha fina curvada (duas faces) */
export function folha(b: Builder, m: THREE.Material, x: number, y: number, z: number, ry: number, tilt: number, h: number, w: number): void {
  const s = Math.sin(tilt);
  const c = Math.cos(tilt);
  const P = [[0, 0, 0], [-w / 2, h * 0.5 * c, h * 0.5 * s], [w / 2, h * 0.5 * c, h * 0.5 * s], [0, h * 0.92 * c, h * (s * 0.95 + 0.08)]];
  const g = new THREE.BufferGeometry();
  const f = [0, 2, 1, 1, 2, 3, 0, 1, 2, 1, 3, 2];
  g.setAttribute('position', new THREE.Float32BufferAttribute(f.flatMap((i) => P[i]), 3));
  g.computeVertexNormals();
  b.add(g, m, x, y, z, 0, ry, 0);
}
/** despeja um grupo já posicionado dentro de outro Builder */
export function despeja(b: Builder, g: THREE.Object3D): void {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.applyMatrix4(m.matrixWorld);
    b.raw(m.geometry, m.material as THREE.Material);
  });
}
