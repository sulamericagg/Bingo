/* ============================================================
 *  BLOOP PINK — paredes do salão: lambri embaixo, painéis iluminados com moldura em cima das
 *  prateleiras, sanca com luz e trilho de spots. Lisos entram na malha da casca; painéis = 1 textura.
 * ============================================================ */
import * as THREE from 'three';
import { bottle, star } from './arte';
import { fitLogo, isGrocery } from './brand';
import { LAY } from './store3d';
import type { Kit } from './mats';
import { Builder, rbox } from './shapes';
import { drawFood } from './vitrines';

type X = CanvasRenderingContext2D;
const PW = 512;
const PH = 212;
/** fundo em degradê com bolinhas de luz desfocadas */
function fundo(x: X, a: string, b: string, seed: number): void {
  const g = x.createLinearGradient(0, 0, PW, PH);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, PW, PH);
  for (let i = 0; i < 16; i++) {
    const px = (Math.sin(i * 12.9 + seed) * 0.5 + 0.5) * PW;
    const py = (Math.sin(i * 7.7 + seed * 3) * 0.5 + 0.5) * PH;
    const r = 14 + (i % 5) * 11;
    const q = x.createRadialGradient(px, py, 0, px, py, r);
    q.addColorStop(0, 'rgba(255,255,255,.34)');
    q.addColorStop(0.8, 'rgba(255,255,255,.14)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = q;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
}
function flor(x: X, cx: number, cy: number, r: number, c: string): void {
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 7 - k; i++) {
      const a = (i / (7 - k)) * 6.283 + k * 0.5;
      const q = r * (0.62 - k * 0.2);
      const g = x.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35 + k * 0.1, c);
      g.addColorStop(1, c);
      x.fillStyle = g;
      x.beginPath();
      x.ellipse(cx + Math.cos(a) * q, cy + Math.sin(a) * q, r * (0.46 - k * 0.09), r * (0.36 - k * 0.07), a, 0, 7);
      x.fill();
      x.strokeStyle = 'rgba(120,20,60,.16)';
      x.lineWidth = 1.5;
      x.stroke();
    }
  x.fillStyle = '#ffd86a';
  x.beginPath();
  x.arc(cx, cy, r * 0.13, 0, 7);
  x.fill();
}
/** batom: estojo dourado e bala chanfrada */
function batom(x: X, cx: number, by: number, h: number, c: string): void {
  const w = h * 0.2;
  const gd = x.createLinearGradient(cx - w, 0, cx + w, 0);
  gd.addColorStop(0, '#a8742a');
  gd.addColorStop(0.35, '#ffe9b8');
  gd.addColorStop(1, '#b98535');
  x.fillStyle = '#2a1420';
  x.fillRect(cx - w, by - h * 0.42, w * 2, h * 0.42);
  x.fillStyle = gd;
  x.fillRect(cx - w * 0.82, by - h * 0.6, w * 1.64, h * 0.19);
  const g = x.createLinearGradient(cx - w, 0, cx + w, 0);
  g.addColorStop(0, c);
  g.addColorStop(0.3, '#ffffff');
  g.addColorStop(0.45, c);
  g.addColorStop(1, c);
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(cx - w * 0.66, by - h * 0.6);
  x.lineTo(cx - w * 0.66, by - h * 0.86);
  x.quadraticCurveTo(cx - w * 0.2, by - h * 1.04, cx + w * 0.66, by - h * 0.98);
  x.lineTo(cx + w * 0.66, by - h * 0.6);
  x.fill();
}
function esmalte(x: X, cx: number, by: number, h: number, c: string): void {
  x.fillStyle = '#241820';
  x.beginPath();
  x.roundRect(cx - h * 0.11, by - h, h * 0.22, h * 0.52, h * 0.05);
  x.fill();
  const g = x.createLinearGradient(cx - h * 0.24, 0, cx + h * 0.24, 0);
  g.addColorStop(0, c);
  g.addColorStop(0.28, '#ffffff');
  g.addColorStop(0.4, c);
  g.addColorStop(1, c);
  x.fillStyle = g;
  x.beginPath();
  x.roundRect(cx - h * 0.24, by - h * 0.5, h * 0.48, h * 0.5, h * 0.1);
  x.fill();
}
function sheet(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = PW * 2;
  c.height = PH * 3;
  const x = c.getContext('2d')!;
  const cell = (i: number, f: () => void) => {
    x.save();
    x.translate((i % 2) * PW, Math.floor(i / 2) * PH);
    x.beginPath();
    x.rect(0, 0, PW, PH);
    x.clip();
    f();
    x.restore();
  };
  if (isGrocery()) {
    cell(0, () => {
      fundo(x, '#ffe9a0', '#ff9a4a', 1);
      drawFood(x, 'pine', 90, 112, 62);
      drawFood(x, 'orange', 200, 142, 46);
      drawFood(x, 'apple', 282, 122, 52);
      drawFood(x, 'banana', 372, 122, 54);
      drawFood(x, 'melon', 454, 132, 54);
    });
    cell(1, () => {
      fundo(x, '#e6f6ff', '#8cc8ee', 2);
      drawFood(x, 'milk', 110, 112, 66);
      drawFood(x, 'bread', 236, 138, 60);
      drawFood(x, 'milk', 366, 118, 56);
      drawFood(x, 'bread', 456, 146, 44);
    });
    cell(2, () => {
      fundo(x, '#dff2b8', '#5fae4a', 3);
      drawFood(x, 'carrot', 78, 116, 60);
      drawFood(x, 'tomato', 180, 134, 50);
      drawFood(x, 'corn', 282, 114, 58);
      drawFood(x, 'tomato', 380, 142, 42);
      drawFood(x, 'carrot', 456, 118, 54);
    });
    cell(3, () => {
      // a rocinha: sol, morros em camadas, canteiros
      const g = x.createLinearGradient(0, 0, 0, PH);
      g.addColorStop(0, '#7cc4ee');
      g.addColorStop(0.55, '#ffeec0');
      x.fillStyle = g;
      x.fillRect(0, 0, PW, PH);
      x.fillStyle = '#fff6c8';
      x.beginPath();
      x.arc(396, 62, 30, 0, 7);
      x.fill();
      for (const [y, a, q] of [[108, 18, '#9ccb74'], [130, 14, '#74b257'], [152, 10, '#4f9444']] as const) {
        x.fillStyle = q;
        x.beginPath();
        x.moveTo(0, PH);
        for (let i = 0; i <= 32; i++) x.lineTo(i * 16, y + Math.sin(i * 0.32 + y) * a);
        x.lineTo(PW, PH);
        x.fill();
      }
      x.strokeStyle = '#7a5230';
      x.lineWidth = 7;
      for (let i = -6; i < 14; i++) {
        x.beginPath();
        x.moveTo(256 + (i - 4) * 26, 164);
        x.lineTo(256 + (i - 4) * 74, PH + 8);
        x.stroke();
      }
      drawFood(x, 'carrot', 96, 164, 40);
      drawFood(x, 'corn', 428, 158, 42);
    });
  } else {
    cell(0, () => {
      fundo(x, '#ffd9e8', '#e08ab8', 1);
      bottle(x, 92, 186, 74, 96, '#f5a8c8', 12);
      bottle(x, 188, 186, 54, 124, '#ffd08a', 8);
      bottle(x, 282, 186, 86, 82, '#c8a6f0', 40);
      bottle(x, 376, 186, 58, 112, '#9fd8e8', 20);
      bottle(x, 456, 186, 60, 78, '#ffb0a0', 28);
    });
    cell(1, () => {
      fundo(x, '#fff0e4', '#f2a48c', 2);
      ['#d81f4a', '#ff6a8a', '#b03a6a', '#ff8a5a', '#8a1f3a', '#ff4f8a'].forEach((q, i) => batom(x, 62 + i * 78, 198, 132 + (i % 2) * 32, q));
    });
    cell(2, () => {
      fundo(x, '#f3e6ff', '#b590e0', 3);
      [[70, 120, 58, '#ff8cb8'], [178, 92, 48, '#ffffff'], [268, 138, 62, '#ff5f98'], [372, 86, 50, '#ffc2a0'], [452, 142, 58, '#e87ad0']].forEach(([a, b, r, q]) => flor(x, a as number, b as number, r as number, q as string));
    });
    cell(3, () => {
      fundo(x, '#e2f6f4', '#7fc8c8', 4);
      ['#ff3f8e', '#ffb52a', '#5ac8a0', '#4a9ae0', '#a86ae0', '#ff7a5a', '#d82a4a'].forEach((q, i) => esmalte(x, 50 + i * 69, 188, 118 + (i % 3) * 14, q));
    });
  }
  cell(4, () => {
    fundo(x, isGrocery() ? '#fbfff2' : '#fff8fa', isGrocery() ? '#d8efc0' : '#ffd2e2', 5);
    fitLogo(x, PW / 2, PH / 2, 96, PW * 0.86);
    x.fillStyle = isGrocery() ? '#8fd16a' : '#ffb0cf';
    for (let i = 0; i < 9; i++) star(x, 30 + i * 56, i % 2 ? 26 : PH - 26, 9);
  });
  return c;
}
export interface Salao {
  x0: number;
  x1: number;
  zB: number;
  /** vão da parede do fundo (passagem para o estoque) */
  gap: [number, number] | null;
  left: boolean;
  right: boolean;
  back: boolean;
  /** trecho da parede do fundo ocupado pelo letreiro */
  logo: [number, number];
  light: number;
}
export function decorar(k: Kit, b: Builder, s: Salao): void {
  const gro = isGrocery();
  const H = LAY.H;
  const had = k.has('paineis');
  const arte = k.canvasMat('paineis', had ? (null as never) : sheet(), { rough: 0.4, emissive: 0.42 });
  const mold = k.plain('pMold', gro ? '#f4f6ee' : '#fdf4f1', 0.45, 0, { envK: 0.5 });
  const lamb = k.plain('pLamb', gro ? '#dfe9d6' : '#f3dde2', 0.5, 0, { envK: 0.45 });
  const fila = k.plain('pFila', gro ? '#5aa84a' : '#e58cae', 0.45, 0, { envK: 0.6 });
  const metal = gro ? k.plain('mSteel', '#c4cad2', 0.32, 0.85, { envK: 1.1 }) : k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
  const led = k.plain(gro ? 'sancaF' : 'sancaQ', '#ffffff', 0.5, 0, { emissive: gro ? '#e6f1ff' : '#ffd2a0', ei: 1.25 });
  const preto = k.plain('trilho', '#2b2830', 0.4, 0.3);
  /** trecho de parede: origem, comprimento, giro (a frente do trecho é +z local) */
  const trecho = (cx: number, cz: number, len: number, ry: number, paineis: boolean, seed: number, pula?: [number, number]) => {
    const g = new Builder();
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, u: number, y: number, z: number) => b.add(geo, m, cx + u * cos + z * sin, y, cz - u * sin + z * cos, 0, ry, 0);
    void g;
    // lambri com almofadas + cordão
    put(new THREE.BoxGeometry(len, 0.94, 0.02), lamb, 0, 0.47, 0.03);
    const n = Math.max(1, Math.round(len / 0.95));
    for (let i = 0; i < n; i++) put(rbox(len / n - 0.16, 0.66, 0.022, 0.01, 1), mold, -len / 2 + ((i + 0.5) * len) / n, 0.5, 0.045);
    put(rbox(len, 0.055, 0.06, 0.015, 1), mold, 0, 0.965, 0.05);
    put(new THREE.BoxGeometry(len, 0.035, 0.012), fila, 0, 1.03, 0.028);
    // sanca com fita de luz
    put(rbox(len, 0.14, 0.12, 0.03, 1), mold, 0, H - 0.07, 0.06);
    put(rbox(len, 0.05, 0.17, 0.015, 1), mold, 0, H - 0.17, 0.085);
    if (s.light >= 1) put(new THREE.BoxGeometry(len, 0.012, 0.03), led, 0, H - 0.2, 0.14);
    if (!paineis) return;
    const w = 1.62;
    const h = (w * PH) / PW;
    const np = Math.floor((len - 0.5) / 2.3);
    for (let i = 0; i < np; i++) {
      const u = -len / 2 + ((i + 0.5) * len) / np;
      if (pula && u + w / 2 > pula[0] && u - w / 2 < pula[1]) continue;
      const id = (i + seed) % 5;
      const y = 2.72;
      put(rbox(w + 0.1, h + 0.1, 0.05, 0.015, 1), mold, u, y, 0.045);
      const p = new THREE.PlaneGeometry(w, h);
      const uv = p.getAttribute('uv') as THREE.BufferAttribute;
      for (let q = 0; q < 4; q++) uv.setXY(q, ((id % 2) + 0.004 + uv.getX(q) * 0.992) / 2, 1 - (Math.floor(id / 2) + 0.008 + (1 - uv.getY(q)) * 0.984) / 3);
      put(p, arte, u, y, 0.0715);
      for (const e of [-1, 1]) {
        put(rbox(w + 0.1, 0.03, 0.03, 0.01, 1), metal, u, y + e * (h / 2 + 0.035), 0.075);
        put(rbox(0.03, h + 0.1, 0.03, 0.01, 1), metal, u + e * (w / 2 + 0.035), y, 0.075);
      }
    }
  };
  const len = -s.zB;
  if (s.left) trecho(s.x0 + 0.02, s.zB / 2, len, Math.PI / 2, true, 0);
  if (s.right) trecho(s.x1 - 0.02, s.zB / 2, len, -Math.PI / 2, true, 2);
  if (s.back) {
    const a = s.x0;
    const e = s.gap ? s.gap[0] : s.x1;
    const c = (a + e) / 2;
    trecho(c, s.zB + (s.gap ? -0.01 : 0.02), e - a, 0, true, 3, [s.logo[0] - c, s.logo[1] - c]);
  }
  // trilhos eletrificados com spots virados para as prateleiras
  if (s.light >= 2)
    for (const e of [-1, 1]) {
      const X0 = e < 0 ? s.x0 + 1.35 : s.x1 - 1.35;
      b.add(rbox(0.045, 0.03, len - 1, 0.008, 1), preto, X0, H - 0.05, s.zB / 2);
      for (let z = -1.2; z > s.zB + 0.6; z -= 1.2) {
        b.add(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), preto, X0, H - 0.1, z);
        b.add(new THREE.CylinderGeometry(0.042, 0.05, 0.15, 14), preto, X0 + e * 0.03, H - 0.19, z, 0, 0, e * 0.7);
        b.add(new THREE.CylinderGeometry(0.038, 0.038, 0.01, 14), led, X0 + e * 0.079, H - 0.248, z, 0, 0, e * 0.7);
      }
    }
}
