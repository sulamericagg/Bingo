/* ============================================================
 *  BLOOP PINK — ilha de perfumaria, penteadeira, mesa de unhas, mesas de exposição, escritório e
 *  decoração. Mesmo esquema do moveis.ts: peças lisas viram uma malha, frente = +z, chão em y = 0.
 *  Os frascos, batons e esmaltes de prova são produtos de verdade (ver `displayItems`), desenhados
 *  junto com o estoque: não custam chamada de desenho.
 * ============================================================ */
import * as THREE from 'three';
import { t } from '../../i18n';
import { gameFont } from '../../i18n/font';
import { bottle } from './arte';
import { fitLogo, isGrocery } from './brand';
import { PRODUCTS, type Product } from './catalog';
import type { FurnKind } from './data';
import type { Shape } from './catalog';
import { geoQuality } from './geo';
import type { Kit } from './mats';
import { Builder, rbox } from './shapes';

const TAU = Math.PI * 2;
const cyl = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, geoQuality() < 1 ? Math.max(6, Math.round(seg * 0.6)) : seg, 1);
const tor = (r: number, q: number, seg = 40, a = TAU) => new THREE.TorusGeometry(r, q, geoQuality() < 1 ? 5 : 8, geoQuality() < 1 ? Math.round(seg * 0.6) : seg, a);
const lathe = (p: [number, number][], seg = 24) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), geoQuality() < 1 ? Math.round(seg * 0.6) : seg);
const tube = (p: [number, number, number][], r: number, steps = 12, seg = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v))), geoQuality() < 1 ? Math.ceil(steps / 2) : steps, r, geoQuality() < 1 ? 4 : seg);

/** tampo ou corpo de pontas redondas (retângulo de cantos `r`), com quina chanfrada. Base em y = 0. */
function stad(w: number, d: number, h: number, r: number, bev = 0.008): THREE.BufferGeometry {
  const q = Math.min(bev, h * 0.45);
  const W = w / 2 - q;
  const D = d / 2 - q;
  const R = Math.max(0.001, Math.min(r - q, W - 0.0005, D - 0.0005));
  const s = new THREE.Shape();
  s.moveTo(-W + R, -D);
  s.lineTo(W - R, -D);
  s.absarc(W - R, -D + R, R, -Math.PI / 2, 0, false);
  s.lineTo(W, D - R);
  s.absarc(W - R, D - R, R, 0, Math.PI / 2, false);
  s.lineTo(-W + R, D);
  s.absarc(-W + R, D - R, R, Math.PI / 2, Math.PI, false);
  s.lineTo(-W, -D + R);
  s.absarc(-W + R, -D + R, R, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - q * 2, bevelEnabled: q > 0, bevelSize: q, bevelThickness: q, bevelSegments: geoQuality() < 1 ? 1 : 2, curveSegments: geoQuality() < 1 ? 5 : 10 });
  g.translate(0, 0, q);
  g.rotateX(-Math.PI / 2);
  return g;
}
/** pontos no contorno do retângulo redondo (para canelar o corpo) */
function around(w: number, d: number, r: number, n: number): { x: number; z: number; a: number }[] {
  const sx = w - 2 * r;
  const sz = d - 2 * r;
  const arc = (Math.PI / 2) * r;
  const L = 2 * (sx + sz) + 4 * arc;
  const out: { x: number; z: number; a: number }[] = [];
  for (let i = 0; i < n; i++) {
    let q = ((i + 0.5) / n) * L;
    const seg = [sx, arc, sz, arc, sx, arc, sz, arc];
    let k = 0;
    while (k < 7 && q > seg[k]) q -= seg[k++];
    const cx = [0, 1, 0, 1, 0, -1, 0, -1][k] * (sx / 2);
    const cz = [0, 1, 0, -1, 0, -1, 0, 1][k] * (sz / 2);
    if (k === 0) out.push({ x: -sx / 2 + q, z: d / 2, a: 0 });
    else if (k === 2) out.push({ x: w / 2, z: sz / 2 - q, a: Math.PI / 2 });
    else if (k === 4) out.push({ x: sx / 2 - q, z: -d / 2, a: Math.PI });
    else if (k === 6) out.push({ x: -w / 2, z: -sz / 2 + q, a: -Math.PI / 2 });
    else {
      const a = [0, 0, 0, Math.PI / 2, 0, Math.PI, 0, -Math.PI / 2][k] + q / r;
      out.push({ x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r, a });
    }
  }
  return out;
}
/** folha curvada com nervura (duas faces) */
function leafG(len: number, w: number, bend: number, n = 5): THREE.BufferGeometry {
  const pos: number[] = [];
  const m = geoQuality() < 1 ? 3 : n;
  const P = (i: number, s: number): number[] => {
    const u = i / m;
    const half = Math.sin(Math.pow(u, 0.75) * Math.PI) * w * 0.5 * (i === 0 || i === m ? 0 : 1);
    const a = u * bend;
    const y = (Math.sin(a) / Math.max(0.01, bend)) * len;
    const z = ((1 - Math.cos(a)) / Math.max(0.01, bend)) * len;
    return [s * half, y + Math.abs(s) * half * 0.16, z + Math.abs(s) * half * 0.3];
  };
  for (let i = 0; i < m; i++)
    for (const s of [-1, 1]) {
      const a = P(i, 0);
      const b = P(i, s);
      const c = P(i + 1, s);
      const d = P(i + 1, 0);
      for (const f of s > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) pos.push(...f);
      for (const f of s > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) pos.push(...f);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** rosa: três voltas de pétalas em concha */
function rose(b: Builder, m: THREE.Material, x: number, y: number, z: number, r: number, seed = 0): void {
  b.add(new THREE.SphereGeometry(r * 0.42, 8, 6), m, x, y + r * 0.3, z, 0, 0, 0, 1, 1.25, 1);
  const hi = geoQuality() > 0;
  for (let k = 0; k < (hi ? 3 : 2); k++) {
    const n = 3 + k;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + k * 0.7 + seed;
      const g = new THREE.SphereGeometry(r * (0.5 + k * 0.1), 7, 5, 0, Math.PI, 0, Math.PI * 0.62);
      b.add(g, m, x + Math.sin(a) * r * (0.12 + k * 0.17), y + r * (0.34 - k * 0.14), z + Math.cos(a) * r * (0.12 + k * 0.17), -0.16 - k * 0.34, a, 0, 1, 1, 0.42);
    }
  }
}
/* ------------------------------ pinturas ------------------------------ */
/** reflexo desfocado de uma loja iluminada (espelhos) */
function mirrorCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const x = c.getContext('2d')!;
  const gro = isGrocery();
  const g = x.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, '#f3f1f4');
  g.addColorStop(0.3, gro ? '#d9dfda' : '#e6c8d2');
  g.addColorStop(0.68, gro ? '#c3cbc6' : '#d3aebb');
  g.addColorStop(0.72, '#ddd6d4');
  g.addColorStop(1, '#b9b2b2');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 192);
  x.filter = 'blur(5px)';
  const cs = gro ? ['#6fb85a', '#e8b84a', '#d85a4a', '#5a9ad8'] : ['#e88ab0', '#d8a860', '#a88ad8', '#f0c0d0'];
  for (let i = 0; i < 18; i++) {
    x.fillStyle = cs[i % 4];
    x.globalAlpha = 0.5;
    x.fillRect((i % 6) * 22, 72 + Math.floor(i / 6) * 18, 16, 11);
  }
  x.globalAlpha = 1;
  x.fillStyle = '#fff';
  for (const [a, b, r] of [[24, 20, 9], [66, 12, 7], [104, 26, 8]]) {
    x.beginPath();
    x.arc(a, b, r, 0, 7);
    x.fill();
  }
  x.filter = 'none';
  const s = x.createLinearGradient(0, 192, 128, 0);
  s.addColorStop(0.42, 'rgba(255,255,255,0)');
  s.addColorStop(0.5, 'rgba(255,255,255,.34)');
  s.addColorStop(0.56, 'rgba(255,255,255,.05)');
  s.addColorStop(0.6, 'rgba(255,255,255,.2)');
  s.addColorStop(0.64, 'rgba(255,255,255,0)');
  x.fillStyle = s;
  x.fillRect(0, 0, 128, 192);
  return c;
}
/** plaquinha preta com letras douradas */
function plateCanvas(txt: string, icon: (x: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  const bg = x.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#4a1230');
  bg.addColorStop(1, '#2e0a1e');
  x.fillStyle = bg;
  x.fillRect(0, 0, 512, 128);
  const g = x.createLinearGradient(0, 20, 0, 108);
  g.addColorStop(0, '#ffeec0');
  g.addColorStop(0.5, '#e2b768');
  g.addColorStop(1, '#fbe2a8');
  x.strokeStyle = x.fillStyle = g;
  x.lineWidth = 4;
  x.strokeRect(9, 9, 494, 110);
  icon(x);
  let s = 66;
  x.font = gameFont(700, s);
  while (x.measureText(txt).width > 360 && s > 20) x.font = gameFont(700, (s -= 2));
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(txt, 296, 67);
  return c;
}
function glowCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,226,196,.85)');
  g.addColorStop(0.45, 'rgba(255,214,190,.32)');
  g.addColorStop(1, 'rgba(255,210,190,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return c;
}
function screenCanvas(kind: 'self' | 'desk'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 200;
  const x = c.getContext('2d')!;
  const gro = isGrocery();
  const A = gro ? '#4faa4a' : '#ff5fa2';
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 320, 200);
  x.fillStyle = gro ? '#eaf7e2' : '#ffeaf3';
  x.fillRect(0, 0, 320, 40);
  fitLogo(x, 80, 21, 26, 140);
  if (kind === 'self') {
    for (let i = 0; i < 3; i++) {
      x.fillStyle = [gro ? '#d8f0c0' : '#ffd3e6', '#ffe2a8', '#cfe8ff'][i];
      x.beginPath();
      x.roundRect(14, 52 + i * 36, 28, 28, 7);
      x.fill();
      x.fillStyle = '#c9c2c8';
      x.fillRect(52, 58 + i * 36, 92 - i * 14, 7);
      x.fillStyle = '#e2dce0';
      x.fillRect(52, 70 + i * 36, 60, 6);
    }
    x.fillStyle = '#35b26a';
    x.beginPath();
    x.roundRect(184, 120, 122, 62, 14);
    x.fill();
    x.strokeStyle = '#fff';
    x.lineWidth = 10;
    x.lineCap = x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(224, 152);
    x.lineTo(240, 167);
    x.lineTo(268, 136);
    x.stroke();
    x.fillStyle = '#3a2230';
    x.font = gameFont(700, 34);
    x.textAlign = 'center';
    x.fillText('B$', 245, 92);
  } else {
    const v = [40, 62, 50, 80, 72, 96, 118];
    v.forEach((h, i) => {
      x.fillStyle = i % 2 ? A : A + '88';
      x.beginPath();
      x.roundRect(22 + i * 30, 184 - h, 20, h, 5);
      x.fill();
    });
    x.strokeStyle = '#2fa35a';
    x.lineWidth = 5;
    x.lineJoin = 'round';
    x.beginPath();
    v.forEach((h, i) => x.lineTo(32 + i * 30, 164 - h * 0.8));
    x.stroke();
    x.fillStyle = '#ffd34a';
    x.beginPath();
    x.arc(272, 100, 26, 0, 7);
    x.fill();
    x.fillStyle = A;
    x.beginPath();
    x.moveTo(272, 100);
    x.arc(272, 100, 26, -1.57, 0.9);
    x.fill();
  }
  return c;
}
function quadroCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fbf6ee';
  x.fillRect(0, 0, 256, 256);
  // aquarela: lavadas translúcidas + ramo
  for (let i = 0; i < 26; i++) {
    x.fillStyle = ['#f6b6cc', '#f9d8b8', '#c9b8ea', '#b6dcd2'][i % 4];
    x.globalAlpha = 0.13;
    x.beginPath();
    x.ellipse(128 + Math.sin(i * 2.4) * 58, 120 + Math.cos(i * 1.7) * 52, 34 + (i % 5) * 10, 26 + (i % 4) * 10, i, 0, 7);
    x.fill();
  }
  x.globalAlpha = 1;
  x.strokeStyle = '#4f7a4e';
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(122, 236);
  x.bezierCurveTo(130, 170, 112, 120, 142, 46);
  x.stroke();
  for (let i = 0; i < 9; i++) {
    const y = 216 - i * 18;
    const s = i % 2 ? 1 : -1;
    x.fillStyle = i % 3 ? '#6a9a62' : '#8ab57a';
    x.beginPath();
    x.ellipse(125 + s * 24 + i * 1.2, y - 8, 25, 9, s * -0.6, 0, 7);
    x.fill();
  }
  for (const [a, b, r, q] of [[142, 44, 26, '#ef7aa4'], [92, 78, 19, '#f6a86a'], [178, 92, 20, '#c98ae0']] as const) {
    for (let k = 0; k < 7; k++) {
      x.fillStyle = q;
      x.globalAlpha = 0.72;
      x.beginPath();
      x.ellipse(a + Math.cos(k * 0.898) * r * 0.62, b + Math.sin(k * 0.898) * r * 0.62, r * 0.55, r * 0.36, k * 0.898, 0, 7);
      x.fill();
    }
    x.globalAlpha = 1;
    x.fillStyle = '#ffd86a';
    x.beginPath();
    x.arc(a, b, r * 0.22, 0, 7);
    x.fill();
  }
  return c;
}
/* ------------------------------ produtos de prova em cima dos móveis ------------------------------ */
export interface ShowItem {
  p: Product;
  shape?: Shape;
  m: THREE.Matrix4;
}
const by = (s: Shape, k = 0): Product | undefined => {
  const l = PRODUCTS.filter((p) => p.shape === s);
  return l[k % Math.max(1, l.length)];
};
const memo = new Map<string, ShowItem[]>();
/** frascos, batons, paletas e esmaltes de prova (não são estoque) */
export function displayItems(kind: FurnKind): ShowItem[] {
  const key = kind + isGrocery();
  let l = memo.get(key);
  if (l) return l;
  l = [];
  const put = (s: Shape, k: number, x: number, y: number, z: number, ry = 0, sc = 1, rx = 0) => {
    const p = by(s, k);
    if (p) l!.push({ p, shape: s, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(sc, sc, sc)) });
  };
  if (kind === 'testPerfume') {
    put('pfGem', 1, 0, 1.108, 0, 0.3, 2.1);
    put('pfHeart', 0, -0.2, 1.008, 0.06, 0.25, 1.15);
    put('pfDrop', 0, 0.2, 1.008, 0.06, -0.25, 1.15);
    const f: [Shape, number][] = [['pfRound', 1], ['pfMoon', 1], ['pfStar', 0], ['pfTall', 2]];
    const g: [Shape, number][] = [['pfFlower', 0], ['perfume', 1], ['pfRound', 0], ['pfDrop', 1]];
    [-0.47, -0.26, 0.26, 0.47].forEach((x, i) => {
      put(f[i][0], f[i][1], x, 0.914, Math.abs(x) > 0.4 ? 0.13 : 0.25, -x * 0.5, 1.12);
      put(g[i][0], g[i][1], x, 0.914, Math.abs(x) > 0.4 ? -0.13 : -0.25, Math.PI + x * 0.5, 1.12);
    });
  } else if (kind === 'testMakeup') {
    put('palette', 0, -0.26, 0.845, 0.08, 0.2, 1.1);
    put('compact', 1, 0.0, 0.845, 0.1, -0.15, 1.1);
    for (let i = 0; i < 4; i++) put('lipstick', i * 2, -0.4 + i * 0.055, 0.845, -0.1, 0, 1);
    put('mascara', 0, 0.17, 0.845, -0.06, 0, 1);
    put('gloss', 1, 0.22, 0.845, -0.08, 0, 1);
  } else if (kind === 'testNails') {
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) put('polish', r * 6 + i, -0.44 + i * 0.062, 0.815 + r * 0.05, -0.16 - r * 0.062, 0, 0.92);
    put('polish', 3, 0.02, 0.788, 0.02, 0.3, 1);
    put('polish', 8, 0.09, 0.788, 0.05, -0.2, 1);
  }
  memo.set(key, l);
  return l;
}

/** true = desenhou o móvel */
export function buildMovel2(k: Kit, kind: FurnKind, W: number, D: number, H: number, b: Builder): boolean {
  const gro = isGrocery();
  const hi = k.tier >= 2;
  const lac = k.plain('lacq', '#f7f1ef', 0.32, 0, { envK: 0.7 });
  const blush = k.plain('m2Blush', gro ? '#b9d8a4' : '#f0b6ca', 0.36, 0, { envK: 0.75 });
  const acc = k.plain('mAcc', gro ? '#66b84e' : '#f08cb4', 0.34, 0, { envK: 0.8 });
  const gold = k.plain('gold', '#d6ad6a', 0.26, 1, { envK: 1.2 });
  const chrome = k.plain('chrome', '#e9e9ef', 0.12, 1, { envK: 1.4 });
  const steel = k.plain('mSteel', '#c4cad2', 0.32, 0.85, { envK: 1.1 });
  const dark = k.plain('black', '#2a2530', 0.45, 0.1);
  const white = k.plain('mWhite', '#ffffff', 0.38, 0, { envK: 0.6 });
  const quente = k.plain('m2Led', '#fff2dc', 0.5, 0, { emissive: '#ffd9a4', ei: 1.7 });
  const mar = k.surf('marbleTop', 'marble', { rough: 0.6, envK: 1.1 });
  const wood = k.surf('woodLightF', 'woodLight', { rough: 0.9, envK: 0.5 });
  const paper = k.plain('paper', '#ffffff', 0.8);
  const nogal = k.plain('m2Nog', '#7a4e32', 0.5, 0, { envK: 0.6 });
  const mirr = () => k.canvasMat('m2Mir', k.has('m2Mir') ? (null as never) : mirrorCanvas(), { emissive: 0.42, rough: 0.05 });
  const canela = (w: number, d: number, r: number, y: number, h: number, n: number, q: number, m: THREE.Material) => {
    for (const p of around(w, d, r, hi ? n : Math.round(n * 0.6))) b.add(new THREE.CylinderGeometry(hi ? q : q * 1.6, hi ? q : q * 1.6, h, hi ? 7 : 5, 1, true, p.a - Math.PI / 2, Math.PI), m, p.x, y + h / 2, p.z);
  };
  const banquinho = (x: number, z: number, h: number) => {
    b.add(cyl(0.155, 0.16, 0.07, 22), k.surf('fabricPink', 'fabric', { color: gro ? '#bfe0a8' : '#f7c3d6' }), x, h, z);
    b.add(tor(0.158, 0.008, 28).rotateX(Math.PI / 2), gold, x, h - 0.03, z);
    b.add(cyl(0.018, 0.018, h - 0.05, 10), chrome, x, h / 2, z);
    b.add(cyl(0.05, 0.15, 0.03, 22), chrome, x, 0.015, z);
    b.add(tor(0.1, 0.008, 22).rotateX(Math.PI / 2), chrome, x, h * 0.42, z);
  };

  switch (kind) {
    case 'testPerfume': {
      const vinho = k.plain('m2Vinho', gro ? '#4f7f56' : '#cf7f9f', 0.32, 0.05, { envK: 0.95 });
      // corpo canelado sobre base dourada
      b.add(stad(1.1, 0.62, 0.07, 0.3, 0.006), dark, 0, 0, 0);
      b.add(stad(1.16, 0.68, 0.014, 0.33, 0.004), gold, 0, 0.068, 0);
      b.add(stad(1.08, 0.6, 0.74, 0.29, 0.004), vinho, 0, 0.08, 0);
      canela(1.09, 0.61, 0.295, 0.084, 0.73, 74, 0.0175, vinho);
      b.add(stad(1.18, 0.7, 0.014, 0.34, 0.004), gold, 0, 0.82, 0);
      b.add(stad(1.16, 0.68, 0.012, 0.33, 0.003), quente, 0, 0.834, 0);
      b.addW(stad(W, D, 0.05, 0.39, 0.012), mar, 0, 0.85, 0);
      b.add(stad(W + 0.012, D + 0.012, 0.012, 0.395, 0.004), gold, 0, 0.862, 0);
      // bandeja espelhada com borda dourada e o degrau do frasco gigante
      const esp = k.plain('m2Esp', '#dfe3ee', 0.04, 1, { envK: 1.9 });
      b.add(stad(1.12, 0.64, 0.01, 0.3, 0.003), gold, 0, 0.9, 0);
      b.add(stad(1.09, 0.61, 0.004, 0.29, 0.001), esp, 0, 0.909, 0);
      b.add(stad(0.6, 0.3, 0.09, 0.14, 0.006), lac, 0, 0.912, 0);
      b.add(stad(0.61, 0.31, 0.008, 0.145, 0.002), gold, 0, 0.93, 0);
      b.add(stad(0.57, 0.27, 0.005, 0.125, 0.001), esp, 0, 1.001, 0);
      b.add(cyl(0.12, 0.128, 0.1, 30), vinho, 0, 1.055, 0);
      b.add(cyl(0.13, 0.13, 0.008, 30), gold, 0, 1.012, 0);
      b.add(cyl(0.123, 0.123, 0.006, 30), quente, 0, 1.104, 0);
      // arco dourado com luz própria e plaquinha
      const R = 0.35;
      b.add(tor(R, 0.013, 56), gold, 0, 1.37, 0);
      b.add(tor(R - 0.0135, 0.0055, 56), quente, 0, 1.37, 0);
      for (const s of [-1, 1]) b.add(cyl(0.012, 0.012, 0.14, 10), gold, s * 0.24, 1.07, 0, 0, 0, s * 0.42);
      b.add(rbox(0.46, 0.125, 0.022, 0.01, 2), gold, 0, 1.8, 0);
      const pm = k.canvasMat('m2Perf', k.has('m2Perf') ? (null as never) : plateCanvas(t('pink.cat.perfume', 'Perfumes'), (x) => bottle(x, 66, 104, 46, 62, '#ffb0cf', 12)), { rough: 0.35, emissive: 0.5 });
      b.add(new THREE.PlaneGeometry(0.436, 0.109), pm, 0, 1.8, 0.0115);
      b.add(new THREE.PlaneGeometry(0.436, 0.109), pm, 0, 1.8, -0.0115, 0, Math.PI, 0);
      // luz das lâmpadas na bandeja
      const gl = k.canvasMat('m2Glow', k.has('m2Glow') ? (null as never) : glowCanvas(), { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
      gl.blending = THREE.AdditiveBlending;
      gl.depthWrite = false;
      gl.opacity = 0.55;
      b.add(new THREE.PlaneGeometry(1.0, 0.6).rotateX(-Math.PI / 2), gl, 0, 0.916, 0);
      // fitas de prova em leque, dos dois lados
      const tips = ['#ff9ac4', '#ffb45a', '#8fd6ff', '#c79aff', '#9ad890'];
      for (const s of [-1, 1]) {
        b.add(cyl(0.032, 0.026, 0.055, 16), gold, 0, 0.942, s * 0.235);
        for (let i = 0; i < 7; i++) {
          const a = (i - 3) * 0.17;
          b.add(new THREE.BoxGeometry(0.015, 0.12, 0.0015), paper, Math.sin(a) * 0.075, 0.955 + Math.cos(a) * 0.07, s * (0.235 + (i % 2) * 0.004), 0, 0, -a);
          b.add(new THREE.BoxGeometry(0.0155, 0.02, 0.002), k.plain('m2Tip' + (i % 5), tips[i % 5], 0.7), Math.sin(a) * 0.125, 0.955 + Math.cos(a) * 0.12, s * (0.235 + (i % 2) * 0.004), 0, 0, -a);
        }
        // potinho de grãos de café (para limpar o nariz) e pétalas
        const cx = s * 0.12;
        b.add(lathe([[0.001, 0], [0.026, 0.002], [0.04, 0.022], [0.043, 0.03], [0.038, 0.03], [0.026, 0.01], [0.001, 0.008]], 18), white, cx, 0.914, s * 0.25);
        const cafe = k.plain('m2Cafe', '#4a2a1a', 0.55);
        for (let i = 0; i < 16; i++) b.add(new THREE.SphereGeometry(0.0085, 6, 4), cafe, cx + Math.sin(i * 2.4) * 0.008 * Math.sqrt(i), 0.938 + (i < 6 ? 0.006 : 0), s * 0.25 + Math.cos(i * 2.4) * 0.008 * Math.sqrt(i), 0, i * 1.3, 0, 1.3, 0.7, 0.85);
        const pet = [k.plain('fl1', '#ff9ac4', 0.6), k.plain('fl2', '#ffffff', 0.6)];
        for (let i = 0; i < 9; i++) b.add(new THREE.SphereGeometry(0.014, 6, 3, 0, TAU, 0, 1.2), pet[i % 2], s * (0.33 + Math.sin(i * 1.9) * 0.2), 0.908, s * (-0.2 + Math.cos(i * 2.7) * 0.05) , 0.2, i, 0, 1, 0.35, 0.7);
      }
      // porta-frasco dourado debaixo de cada provador
      for (const it of displayItems('testPerfume').slice(1)) {
        const e = it.m.elements;
        b.add(cyl(0.05, 0.053, 0.005, 20), gold, e[12], e[13] - 0.002, e[14], 0, 0, 0, 1.2, 1, 0.85);
      }
      return true;
    }
    case 'testMakeup': {
      // penteadeira: dois gaveteiros, vão para os joelhos, tampo de mármore
      for (const s of [-1, 1]) {
        b.add(rbox(0.31, 0.7, D - 0.06, 0.02, 2), lac, s * (W / 2 - 0.165), 0.43, 0);
        for (let i = 0; i < 3; i++) {
          const y = 0.2 + i * 0.225;
          b.add(rbox(0.27, 0.2, 0.02, 0.012, 2), blush, s * (W / 2 - 0.165), y, D / 2 - 0.025);
          b.add(rbox(0.2, 0.13, 0.006, 0.004, 1), lac, s * (W / 2 - 0.165), y, D / 2 - 0.0135);
          b.add(new THREE.SphereGeometry(0.014, 12, 8), gold, s * (W / 2 - 0.165), y, D / 2 + 0.002);
        }
        for (const z of [-1, 1]) for (const q of [-1, 1]) b.add(cyl(0.016, 0.01, 0.09, 10), gold, s * (W / 2 - 0.165) + q * 0.12, 0.045, z * (D / 2 - 0.08));
      }
      b.add(rbox(W - 0.6, 0.11, D - 0.1, 0.01, 1), lac, 0, 0.735, -0.02);
      b.add(rbox(W - 0.64, 0.085, 0.016, 0.006, 1), blush, 0, 0.735, D / 2 - 0.075);
      b.add(rbox(0.12, 0.012, 0.014, 0.004, 1), gold, 0, 0.735, D / 2 - 0.062);
      b.addW(rbox(W + 0.03, 0.045, D + 0.03, 0.018, 3), mar, 0, 0.822, 0);
      b.add(rbox(W + 0.005, 0.01, D + 0.005, 0.003, 1), gold, 0, 0.796, 0);
      // espelho de camarim: moldura redonda, lâmpadas em soquete
      const mw = W - 0.08;
      const mh = 0.98;
      const y0 = 0.86;
      const z = -D / 2 + 0.07;
      const up = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
      b.add(up(stad(mw, mh, 0.045, 0.14, 0.01)), blush, 0, y0 + mh / 2, z - 0.03);
      b.add(up(stad(mw - 0.2, mh - 0.2, 0.012, 0.09, 0.004)), gold, 0, y0 + mh / 2, z + 0.012);
      const mg = up(stad(mw - 0.225, mh - 0.225, 0.002, 0.08, 0));
      const uv = mg.getAttribute('uv') as THREE.BufferAttribute;
      const ps = mg.getAttribute('position');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / (mw - 0.225) + 0.5, ps.getY(i) / (mh - 0.225) + 0.5);
      b.add(mg, mirr(), 0, y0 + mh / 2, z + 0.025);
      const bulb = k.plain('bulb', '#ffffff', 0.3, 0, { emissive: '#ffe9c8', ei: 2.2 });
      for (const p of around(mw - 0.1, mh - 0.1, 0.1, 16)) {
        const py = y0 + mh / 2 + p.z;
        b.add(cyl(0.02, 0.024, 0.016, 12).rotateX(Math.PI / 2), gold, p.x, py, z + 0.02);
        b.add(new THREE.SphereGeometry(0.025, 12, 8), bulb, p.x, py, z + 0.043);
      }
      // copo de pincéis, algodão, flor
      b.add(lathe([[0.001, 0], [0.038, 0], [0.042, 0.1], [0.038, 0.1], [0.034, 0.006]], 18), gold, 0.37, 0.845, -0.02);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05;
        const rx = Math.cos(a) * 0.2;
        const rz = -Math.sin(a) * 0.2;
        const g = [cyl(0.0042, 0.006, 0.15, 7), cyl(0.0065, 0.0058, 0.022, 8), lathe([[0.001, 0], [0.007, 0], [0.012 + (i % 3) * 0.003, 0.018], [0.009, 0.034], [0.001, 0.04]], 10)];
        const len = [0.1, 0.186, 0.196];
        g.forEach((v, j) => {
          v.translate(0, len[j], 0);
          b.add(v, [k.plain('m2Cab', '#6a3a5a', 0.3), gold, k.plain('m2Cer' + (i % 2), i % 2 ? '#3a2a2c' : '#e8b8a8', 0.9)][j], 0.37, 0.85, -0.02, rx, 0, rz);
        });
      }
      b.add(lathe([[0.001, 0], [0.04, 0], [0.045, 0.06], [0.04, 0.07]], 18), k.glass('m2Pote', '#ffffff', 0.35), 0.3, 0.845, 0.14);
      for (let i = 0; i < 8; i++) b.add(new THREE.IcosahedronGeometry(0.017, 1), paper, 0.3 + Math.sin(i * 2.4) * 0.02, 0.862 + (i > 4 ? 0.026 : 0), 0.14 + Math.cos(i * 2.4) * 0.02);
      banquinho(0, D / 2 - 0.02, 0.5);
      return true;
    }
    case 'testNails': {
      b.addW(stad(W, D, 0.035, 0.12, 0.01), mar, 0, 0.75, 0);
      b.add(stad(W + 0.008, D + 0.008, 0.01, 0.124, 0.003), gold, 0, 0.758, 0);
      b.add(rbox(W - 0.14, 0.09, D - 0.14, 0.02, 2), lac, 0, 0.705, 0);
      for (const s of [-1, 1]) {
        // pés em arco dourado
        b.add(tube([[s * (W / 2 - 0.12), 0.68, D / 2 - 0.1], [s * (W / 2 - 0.09), 0.3, D / 2 - 0.09], [s * (W / 2 - 0.1), 0.014, D / 2 - 0.1], [s * (W / 2 - 0.1), 0.014, -D / 2 + 0.1], [s * (W / 2 - 0.09), 0.3, -D / 2 + 0.09], [s * (W / 2 - 0.12), 0.68, -D / 2 + 0.1]], 0.013, 26, 8), gold, 0, 0, 0);
        b.add(rbox(0.3, 0.065, 0.014, 0.006, 1), blush, s * 0.2, 0.705, D / 2 - 0.066);
        b.add(new THREE.SphereGeometry(0.01, 10, 6), gold, s * 0.2, 0.705, D / 2 - 0.054);
      }
      // escadinha de acrílico dos esmaltes
      const acr = k.glass('m2Acr', '#ffffff', 0.4);
      for (let r = 0; r < 3; r++) b.add(rbox(0.4, 0.026 + r * 0.05, 0.062, 0.003, 1), acr, -0.285, 0.788 + (0.026 + r * 0.05) / 2, -0.16 - r * 0.062);
      // luminária articulada com aro de luz
      const lx = 0.44;
      b.add(cyl(0.055, 0.062, 0.018, 22), gold, lx, 0.795, -0.24);
      b.add(tube([[lx, 0.8, -0.24], [lx + 0.015, 1.0, -0.26], [lx - 0.02, 1.13, -0.22]], 0.007, 10), gold, 0, 0, 0);
      b.add(new THREE.SphereGeometry(0.013, 10, 8), gold, lx - 0.02, 1.13, -0.22);
      b.add(tube([[lx - 0.02, 1.13, -0.22], [lx - 0.12, 1.21, -0.14], [lx - 0.2, 1.17, -0.08]], 0.007, 10), gold, 0, 0, 0);
      b.add(tor(0.08, 0.012, 30).rotateX(Math.PI / 2), white, lx - 0.26, 1.15, -0.04, 0.35);
      b.add(tor(0.08, 0.007, 30).rotateX(Math.PI / 2), quente, lx - 0.26, 1.142, -0.043, 0.35);
      // cabine de luz lilás para secar
      const cx = 0.36;
      b.add(rbox(0.24, 0.035, 0.22, 0.014, 2), white, cx, 0.803, 0.03);
      b.add(rbox(0.24, 0.05, 0.22, 0.024, 3), white, cx, 0.9, 0.03);
      for (const s of [-1, 1]) b.add(rbox(0.026, 0.09, 0.2, 0.01, 1), white, cx + s * 0.105, 0.855, 0.03);
      b.add(rbox(0.19, 0.08, 0.02, 0.004, 1), k.plain('m2Uv', '#d8c0ff', 0.5, 0, { emissive: '#9a5cff', ei: 1.5 }), cx, 0.855, -0.06);
      b.add(rbox(0.17, 0.004, 0.17, 0.001, 1), k.plain('m2Uv', '#d8c0ff', 0.5, 0, { emissive: '#9a5cff', ei: 1.5 }), cx, 0.8225, 0.03);
      b.add(cyl(0.016, 0.016, 0.006, 14), acc, cx, 0.927, 0.09);
      // almofada de mão com toalha dobrada, leque de cores, lixa e potinho
      const fab = k.surf('fabricPink', 'fabric', { color: gro ? '#bfe0a8' : '#f7c3d6' });
      b.add(rbox(0.26, 0.045, 0.13, 0.022, 3), fab, -0.02, 0.812, 0.2);
      b.add(rbox(0.16, 0.012, 0.15, 0.005, 1), white, -0.02, 0.838, 0.2);
      const cs = ['#ff5fa2', '#e8336f', '#b48cff', '#7fd1c7', '#ffd34a', '#ff8a3a', '#6aa8ff', '#c4124a', '#ffb3cf'];
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.24;
        b.add(new THREE.BoxGeometry(0.012, 0.003, 0.07), white, -0.38 + Math.sin(a) * 0.045, 0.79 + i * 0.0007, 0.22 - Math.cos(a) * 0.045, 0, -a, 0);
        b.add(new THREE.SphereGeometry(0.011, 8, 5, 0, TAU, 0, Math.PI / 2), k.plain('m2N' + i, cs[i], 0.14, 0, { envK: 1.2 }), -0.38 + Math.sin(a) * 0.086, 0.79 + i * 0.0007, 0.22 - Math.cos(a) * 0.086, 0, -a, 0, 0.85, 0.5, 1.5);
      }
      b.add(cyl(0.009, 0.009, 0.006, 10), gold, -0.38, 0.798, 0.22);
      b.add(rbox(0.13, 0.004, 0.018, 0.002, 1), k.plain('m2Lixa', '#e88aa8', 0.95), 0.15, 0.789, 0.28, 0, 0.3, 0);
      banquinho(0, D / 2 + 0.16, 0.46);
      banquinho(0, -D / 2 - 0.12, 0.46);
      return true;
    }
    case 'table': {
      // mesa de exposição: tábuas, saia, pés torneados e prateleira de ripas embaixo
      for (let i = 0; i < 4; i++) b.addW(rbox(W, 0.04, D / 4 - 0.004, 0.008, 1), wood, 0, 0.8, -D / 2 + (D / 8) * (2 * i + 1));
      b.add(rbox(W - 0.1, 0.09, D - 0.1, 0.01, 1), lac, 0, 0.735, 0);
      for (const s of [-1, 1]) b.add(rbox(W - 0.24, 0.05, 0.012, 0.004, 1), acc, 0, 0.735, s * (D / 2 - 0.046));
      const leg: [number, number][] = [[0.001, 0], [0.022, 0], [0.026, 0.05], [0.017, 0.1], [0.03, 0.2], [0.034, 0.36], [0.022, 0.5], [0.034, 0.54], [0.034, 0.69], [0.001, 0.69]];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(lathe(leg, 14), lac, sx * (W / 2 - 0.1), 0, sz * (D / 2 - 0.1));
      for (let i = 0; i < 6; i++) b.add(rbox(W - 0.16, 0.018, 0.075, 0.004, 1), nogal, 0, 0.2, -D / 2 + 0.13 + i * ((D - 0.26) / 5));
      // caixas de presente na prateleira de baixo
      const cx: [number, number, number, number, THREE.Material][] = [[-0.42, 0.3, 0.2, 0.3, blush], [-0.05, 0.34, 0.15, 0.34, white], [0.38, 0.28, 0.24, 0.28, acc]];
      for (const [x, w, h, d, m] of cx) {
        b.add(rbox(w, h, d, 0.008, 1), m, x, 0.21 + h / 2, 0);
        b.add(rbox(w + 0.012, 0.045, d + 0.012, 0.006, 1), m, x, 0.21 + h - 0.015, 0);
        b.add(rbox(0.03, h + 0.012, d + 0.016, 0.002, 1), gold, x, 0.21 + h / 2 + 0.002, 0);
        for (const s of [-1, 1]) b.add(tor(0.035, 0.008, 14), gold, x + s * 0.034, 0.21 + h + 0.03, 0, 0, 0.3, s * 0.5, 1, 0.7, 1);
      }
      return true;
    }
    case 'tableRound': {
      b.add(cyl(0.47, 0.49, 0.05, 40), dark, 0, 0.025, 0);
      b.add(cyl(0.5, 0.5, 0.014, 40), gold, 0, 0.055, 0);
      b.add(cyl(0.44, 0.44, 0.74, 40), blush, 0, 0.43, 0);
      const n = hi ? 60 : 34;
      for (let i = 0; i < n; i++) b.add(new THREE.CylinderGeometry(0.021, 0.021, 0.74, 6, 1, true, (i / n) * TAU - Math.PI / 2, Math.PI), blush, Math.sin((i / n) * TAU) * 0.442, 0.43, Math.cos((i / n) * TAU) * 0.442);
      b.add(cyl(0.5, 0.47, 0.03, 40), gold, 0, 0.81, 0);
      b.add(cyl(0.56, 0.56, 0.008, 44), quente, 0, 0.829, 0);
      b.addW(lathe([[0.001, 0], [0.62, 0], [0.645, 0.014], [0.645, 0.036], [0.63, 0.05], [0.001, 0.05]], 48), mar, 0, 0.835, 0);
      b.add(cyl(0.25, 0.26, 0.24, 36), lac, 0, 1.0, 0);
      b.add(tor(0.258, 0.007, 40).rotateX(Math.PI / 2), gold, 0, 0.893, 0);
      b.add(cyl(0.262, 0.262, 0.008, 36), quente, 0, 1.118, 0);
      b.addW(lathe([[0.001, 0], [0.275, 0], [0.285, 0.01], [0.285, 0.026], [0.275, 0.034], [0.001, 0.034]], 36), mar, 0, 1.124, 0);
      b.add(tor(0.286, 0.005, 40).rotateX(Math.PI / 2), gold, 0, 1.13, 0);
      return true;
    }
    case 'selfcheck': {
      b.add(rbox(W, 0.86, D, 0.06, 3), lac, 0, 0.46, 0);
      b.add(rbox(W - 0.1, 0.7, 0.03, 0.03, 2), acc, 0, 0.47, D / 2 - 0.008);
      b.add(rbox(W - 0.04, 0.08, D - 0.06, 0.01, 1), dark, 0, 0.05, 0);
      b.addW(rbox(W + 0.03, 0.04, D + 0.03, 0.016, 2), mar, 0, 0.905, 0);
      const bag = (x: number) => {
        b.add(rbox(0.26, 0.012, 0.36, 0.004, 1), steel, x, 0.932, 0.06);
        for (let i = 0; i < 3; i++) b.add(rbox(0.012, 0.2, 0.14, 0.005, 1), i ? white : acc, x + 0.12 + i * 0.013, 1.03, -0.1);
      };
      bag(0.24);
      b.add(rbox(0.2, 0.014, 0.26, 0.005, 1), steel, -0.14, 0.932, 0.1);
      b.add(new THREE.PlaneGeometry(0.16, 0.21).rotateX(-Math.PI / 2), k.plain('scanGl', '#2a1418', 0.08, 0.2, { emissive: '#ff3030', ei: 0.12 }), -0.14, 0.94, 0.1);
      b.add(rbox(0.13, 0.002, 0.004, 0, 1), k.plain('laser', '#ff2a2a', 0.5, 0, { emissive: '#ff2020', ei: 2 }), -0.14, 0.9415, 0.1);
      // totem: coluna, tela com moldura, leitor de cartão, saída do recibo, luz de ajuda
      b.add(rbox(0.12, 0.42, 0.07, 0.024, 2), steel, -0.1, 1.12, -0.22);
      b.add(rbox(0.56, 0.38, 0.05, 0.026, 3), dark, -0.1, 1.36, -0.16, -0.24);
      b.add(new THREE.PlaneGeometry(0.51, 0.32), k.canvasMat('selfScreen', k.has('selfScreen') ? (null as never) : screenCanvas('self'), { emissive: 0.95 }), -0.1, 1.366, -0.133, -0.24);
      b.add(rbox(0.1, 0.17, 0.045, 0.014, 2), dark, 0.28, 1.2, -0.2, -0.3);
      b.add(rbox(0.07, 0.05, 0.004, 0.002, 1), k.plain('cardScr', '#9fe8ff', 0.3, 0, { emissive: '#7fd0ff', ei: 0.6 }), 0.28, 1.235, -0.187, -0.3);
      for (let i = 0; i < 9; i++) b.add(rbox(0.016, 0.012, 0.006, 0.002, 1), white, 0.258 + (i % 3) * 0.022, 1.19 - Math.floor(i / 3) * 0.019, -0.172 + Math.floor(i / 3) * 0.006, -0.3);
      b.add(rbox(0.12, 0.09, 0.09, 0.016, 2), dark, -0.36, 0.97, -0.2);
      b.add(rbox(0.07, 0.07, 0.002, 0, 1), paper, -0.36, 1.035, -0.17, -0.3);
      b.add(cyl(0.011, 0.011, 0.42, 8), chrome, 0.36, 1.13, -0.28);
      b.add(cyl(0.028, 0.028, 0.08, 16), k.plain('ruaVerdeL', '#7af0a0', 0.4, 0, { emissive: '#3ae07a', ei: 1 }), 0.36, 1.38, -0.28);
      return true;
    }
    case 'plant': {
      // vaso canelado no suporte de madeira, folhas grandes arqueadas
      const pot = k.plain('pot', '#efe9e4', 0.55, 0, { envK: 0.6 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.78;
        b.add(rbox(0.03, 0.34, 0.03, 0.006, 1), nogal, Math.sin(a) * 0.18, 0.17, Math.cos(a) * 0.18);
      }
      for (const r of [0, 1]) b.add(rbox(0.34, 0.03, 0.03, 0.005, 1), nogal, 0, 0.13, 0, 0, 0.78 + r * Math.PI * 0.5, 0);
      b.add(lathe([[0.001, 0], [0.12, 0], [0.15, 0.03], [0.175, 0.2], [0.18, 0.28], [0.19, 0.29], [0.19, 0.32], [0.17, 0.32], [0.165, 0.27]], 26), pot, 0, 0.145, 0);
      const nr = hi ? 26 : 0;
      for (let i = 0; i < nr; i++) b.add(cyl(0.008, 0.008, 0.22, 5), pot, Math.sin((i / nr) * TAU) * 0.166, 0.295, Math.cos((i / nr) * TAU) * 0.166, Math.cos((i / nr) * TAU) * 0.11, 0, -Math.sin((i / nr) * TAU) * 0.11);
      b.add(cyl(0.166, 0.166, 0.012, 22), k.plain('soil', '#3a2a20', 0.95), 0, 0.425, 0);
      const cs = ['#2f7a3c', '#3f9148', '#57a85a'].map((c, i) => k.plain('m2F' + i, c, 0.42, 0, { envK: 0.6 }));
      const st = k.plain('stem', '#4f8a3a', 0.6);
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4;
        const q = i / 17;
        const h = 0.16 + q * 0.5;
        const out = 0.24 - q * 0.17;
        const x = Math.sin(a) * out;
        const z = Math.cos(a) * out;
        b.add(tube([[Math.sin(a) * 0.03, 0.42, Math.cos(a) * 0.03], [x * 0.45, 0.42 + h * 0.65, z * 0.45], [x, 0.42 + h, z]], 0.006, 5, 5), st, 0, 0, 0);
        const g = leafG(0.33 - q * 0.08, 0.17 - q * 0.04, 1.35);
        g.rotateX(0.55 - q * 0.45);
        b.add(g, cs[i % 3], x, 0.42 + h, z, 0, a, 0);
      }
      return true;
    }
    case 'pouf': {
      const fab = k.surf('fabricPink', 'fabric', { color: gro ? '#bfe0a8' : '#f7c3d6' });
      b.add(lathe([[0.001, 0.05], [0.24, 0.05], [0.285, 0.09], [0.3, 0.2], [0.292, 0.32], [0.25, 0.39], [0.12, 0.415], [0.001, 0.4]], 36), fab, 0, 0, 0);
      for (const y of [0.09, 0.345]) b.add(tor(y < 0.2 ? 0.288 : 0.283, 0.008, 40).rotateX(Math.PI / 2), acc, 0, y, 0);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        b.add(tube([[Math.sin(a) * 0.286, 0.35, Math.cos(a) * 0.286], [Math.sin(a) * 0.15, 0.416, Math.cos(a) * 0.15], [0, 0.402, 0]], 0.0035, 6, 4), acc, 0, 0, 0);
      }
      b.add(new THREE.SphereGeometry(0.02, 12, 6), gold, 0, 0.402, 0, 0, 0, 0, 1, 0.5, 1);
      for (let i = 0; i < 4; i++) b.add(cyl(0.016, 0.011, 0.055, 10), gold, Math.sin(i * 1.571 + 0.78) * 0.2, 0.027, Math.cos(i * 1.571 + 0.78) * 0.2);
      return true;
    }
    case 'flowers': {
      b.add(lathe([[0.001, 0.002], [0.09, 0.002], [0.12, 0.05], [0.13, 0.16], [0.1, 0.3], [0.085, 0.36], [0.115, 0.42]], 28), k.glass('vase', '#e6f4ff', 0.34), 0, 0, 0);
      b.add(lathe([[0.001, 0.008], [0.084, 0.008], [0.112, 0.05], [0.121, 0.16], [0.105, 0.24], [0.001, 0.24]], 24), k.glass('m2Agua', '#bfe6f4', 0.42), 0, 0, 0);
      b.add(tor(0.116, 0.005, 28).rotateX(Math.PI / 2), gold, 0, 0.42, 0);
      const st = k.plain('stem', '#4f8a3a', 0.6);
      const lf = [k.plain('m2F1', '#3f9148', 0.42, 0, { envK: 0.6 }), k.plain('m2F2', '#57a85a', 0.42, 0, { envK: 0.6 })];
      const fl = [k.plain('m2R0', '#f58ab4', 0.62), k.plain('m2R1', '#fff4f2', 0.62), k.plain('m2R2', '#e2447e', 0.62), k.plain('m2R3', '#ffc79a', 0.62)];
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4;
        const r = 0.055 * Math.sqrt(i);
        const y = 0.76 - r * r * 2.6 + (i % 3) * 0.02;
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r;
        b.add(tube([[-x * 0.3, 0.05, -z * 0.3], [x * 0.3, 0.4, z * 0.3], [x, y, z]], 0.005, 6, 5), st, 0, 0, 0);
        rose(b, fl[i % 4], x, y - 0.01, z, 0.062, i);
      }
      for (let i = 0; i < 12; i++) {
        const g = leafG(0.2, 0.075, 1.0, 4);
        g.rotateX(0.95);
        b.add(g, lf[i % 2], Math.sin(i * 2.4 + 1) * 0.06, 0.45 + (i % 4) * 0.05, Math.cos(i * 2.4 + 1) * 0.06, 0, i * 2.4 + 1, 0);
      }
      return true;
    }
    case 'mirror': {
      const arco = (w: number, h: number, d: number, q: number) => {
        const s = new THREE.Shape();
        s.moveTo(-w / 2, 0);
        s.lineTo(w / 2, 0);
        s.lineTo(w / 2, h - w / 2);
        s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
        s.lineTo(-w / 2, 0);
        return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: q > 0, bevelSize: q, bevelThickness: q, bevelSegments: 2, curveSegments: 18 });
      };
      const T = -0.07;
      b.add(arco(W - 0.03, H - 0.06, 0.03, 0.012), gold, 0, 0.05, 0.02, T);
      const g = arco(W - 0.11, H - 0.14, 0.001, 0);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      const ps = g.getAttribute('position');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / (W - 0.11) + 0.5, ps.getY(i) / (H - 0.14));
      b.add(g, mirr(), 0, 0.09, 0.0635, T);
      for (const s of [-1, 1]) {
        b.add(rbox(0.05, 0.05, 0.32, 0.012, 2), gold, s * (W / 2 - 0.1), 0.025, -0.04);
        b.add(tube([[s * (W / 2 - 0.1), 0.05, -0.17], [s * (W / 2 - 0.12), 0.7, -0.075]], 0.01, 4), gold, 0, 0, 0);
      }
      return true;
    }
    case 'lamp': {
      const mg = gold;
      b.add(lathe([[0.001, 0], [0.17, 0], [0.175, 0.012], [0.16, 0.026], [0.03, 0.036], [0.014, 0.06], [0.001, 0.06]], 32), mg, 0, 0, 0);
      b.add(cyl(0.011, 0.011, 1.4, 10), mg, 0, 0.74, 0);
      for (const y of [0.42, 0.9]) b.add(new THREE.SphereGeometry(0.02, 12, 8), mg, 0, y, 0);
      const sh = k.plain('shade', '#fff3f6', 0.8, 0, { emissive: '#ffe2c8', ei: 0.7, side: THREE.DoubleSide });
      const n = hi ? 72 : 36;
      const g = new THREE.CylinderGeometry(0.13, 0.215, 0.27, n, 1, true);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const q = i % 2 ? 0.965 : 1;
        p.setX(i, p.getX(i) * q);
        p.setZ(i, p.getZ(i) * q);
      }
      g.computeVertexNormals();
      b.add(g, sh, 0, 1.5, 0);
      b.add(tor(0.215, 0.006, 40).rotateX(Math.PI / 2), acc, 0, 1.367, 0);
      b.add(tor(0.13, 0.006, 30).rotateX(Math.PI / 2), acc, 0, 1.635, 0);
      b.add(new THREE.SphereGeometry(0.05, 14, 10), quente, 0, 1.47, 0);
      b.add(new THREE.SphereGeometry(0.018, 10, 8), mg, 0, 1.65, 0);
      b.add(cyl(0.0025, 0.0025, 0.16, 5), mg, 0.07, 1.3, 0);
      b.add(new THREE.SphereGeometry(0.009, 8, 6), mg, 0.07, 1.215, 0);
      return true;
    }
    case 'desk': {
      b.addW(rbox(W, 0.045, D, 0.014, 2), wood, 0, 0.74, 0);
      // gaveteiro de um lado, pés de aço do outro
      b.add(rbox(0.38, 0.62, D - 0.1, 0.015, 2), lac, -W / 2 + 0.24, 0.4, 0);
      for (let i = 0; i < 3; i++) {
        b.add(rbox(0.34, 0.18, 0.016, 0.008, 1), i ? lac : blush, -W / 2 + 0.24, 0.2 + i * 0.2, D / 2 - 0.045);
        b.add(rbox(0.13, 0.012, 0.018, 0.004, 1), steel, -W / 2 + 0.24, 0.25 + i * 0.2, D / 2 - 0.03);
      }
      for (const s of [-1, 1]) for (const q of [-1, 1]) b.add(cyl(0.02, 0.02, 0.07, 10), dark, -W / 2 + 0.24 + q * 0.15, 0.05, s * (D / 2 - 0.12));
      for (const s of [-1, 1]) b.add(tube([[W / 2 - 0.07, 0.72, s * (D / 2 - 0.07)], [W / 2 - 0.05, 0.36, s * (D / 2 - 0.06)], [W / 2 - 0.07, 0.01, s * (D / 2 - 0.07)]], 0.016, 8, 8), steel, 0, 0, 0);
      b.add(rbox(0.03, 0.03, D - 0.16, 0.008, 1), steel, W / 2 - 0.06, 0.3, 0);
      // monitor, teclado com teclas, mouse, luminária, caneca, bandeja de papel
      b.add(rbox(0.66, 0.41, 0.03, 0.014, 2), dark, 0.05, 1.08, -0.2);
      b.add(rbox(0.3, 0.2, 0.03, 0.014, 2), dark, 0.05, 1.08, -0.225);
      b.add(new THREE.PlaneGeometry(0.625, 0.375), k.canvasMat('deskScr', k.has('deskScr') ? (null as never) : screenCanvas('desk'), { emissive: 0.7 }), 0.05, 1.085, -0.184);
      b.add(rbox(0.05, 0.2, 0.025, 0.01, 1), steel, 0.05, 0.86, -0.235);
      b.add(stad(0.24, 0.16, 0.012, 0.05, 0.004), steel, 0.05, 0.763, -0.22);
      b.add(rbox(0.42, 0.014, 0.14, 0.006, 1), white, 0.02, 0.772, 0.06, 0.04);
      if (hi) for (let i = 0; i < 44; i++) b.add(rbox(0.03, 0.008, 0.024, 0.003, 1), i % 11 === 10 ? acc : lac, -0.167 + (i % 11) * 0.0365, 0.783 + (1.5 - Math.floor(i / 11)) * 0.0011, 0.015 + Math.floor(i / 11) * 0.03, 0.04);
      b.add(new THREE.SphereGeometry(0.032, 14, 8, 0, TAU, 0, Math.PI / 2), white, 0.32, 0.763, 0.08, 0, 0, 0, 0.8, 0.8, 1.25);
      b.add(lathe([[0.001, 0], [0.034, 0], [0.036, 0.085], [0.031, 0.085], [0.03, 0.008]], 20), acc, 0.5, 0.763, -0.12);
      b.add(tor(0.024, 0.006, 16), acc, 0.542, 0.806, -0.12);
      for (let i = 0; i < 3; i++) b.add(rbox(0.25, 0.008, 0.33, 0.003, 1), i === 1 ? k.plain('m2Pasta', '#ffd98a', 0.8) : paper, -0.5, 0.768 + i * 0.009, 0.05, 0, 0.1 * i - 0.08, 0);
      b.add(cyl(0.05, 0.055, 0.016, 20), acc, -0.5, 0.77, -0.26);
      b.add(tube([[-0.5, 0.78, -0.26], [-0.53, 0.98, -0.27], [-0.42, 1.12, -0.2]], 0.007, 10), steel, 0, 0, 0);
      b.add(new THREE.CylinderGeometry(0.02, 0.062, 0.075, 18, 1, true), acc, -0.38, 1.1, -0.17, -0.35, 0, 0.6);
      b.add(new THREE.SphereGeometry(0.026, 12, 8), quente, -0.375, 1.085, -0.165);
      // cadeira de rodinhas
      const cad = k.plain('chair', gro ? '#6fb85a' : '#ff8cc0', 0.6);
      const z = 0.62;
      b.add(stad(0.46, 0.44, 0.075, 0.1, 0.03), cad, 0, 0.44, z);
      b.add(stad(0.44, 0.5, 0.06, 0.12, 0.026).rotateX(Math.PI / 2), cad, 0, 0.83, z + 0.2, 0.12);
      b.add(tube([[0, 0.42, z + 0.1], [0, 0.46, z + 0.27], [0, 0.72, z + 0.27]], 0.016, 8, 6), dark, 0, 0, 0);
      b.add(cyl(0.024, 0.03, 0.32, 12), chrome, 0, 0.27, z);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        b.add(rbox(0.035, 0.028, 0.24, 0.01, 1), dark, Math.sin(a) * 0.13, 0.095, z + Math.cos(a) * 0.13, 0.1, a, 0);
        b.add(cyl(0.028, 0.028, 0.035, 12).rotateZ(Math.PI / 2), dark, Math.sin(a) * 0.25, 0.03, z + Math.cos(a) * 0.25, 0, a, 0);
      }
      return true;
    }
    case 'rack': {
      const up = k.plain('rackUp', '#3a6ab8', 0.5, 0.5);
      const beam = k.plain('rackBeam', '#f28a2a', 0.5, 0.4);
      const furo = k.plain('ferroE', '#2a2b30', 0.7, 0.5);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.add(rbox(0.07, H, 0.06, 0.008, 1), up, sx * (W / 2 - 0.04), H / 2, sz * (D / 2 - 0.04));
          b.add(rbox(0.13, 0.012, 0.12, 0.004, 1), steel, sx * (W / 2 - 0.04), 0.006, sz * (D / 2 - 0.04));
          if (hi) for (let i = 0; i < 20; i++) b.add(new THREE.BoxGeometry(0.018, 0.034, 0.003), furo, sx * (W / 2 - 0.04), 0.2 + i * 0.11, sz * (D / 2 - 0.0095));
        }
        for (let i = 0; i < 4; i++) {
          const y = 0.35 + i * 0.52;
          b.add(rbox(0.026, 0.026, Math.hypot(D - 0.12, 0.46), 0.004, 1), up, sx * (W / 2 - 0.04), y + 0.1, 0, (i % 2 ? 1 : -1) * Math.atan2(0.46, D - 0.12));
        }
      }
      const pal = k.surf('pallet', 'wood', { rough: 1, color: '#c8a070' });
      const card = k.surf('cardboard', 'cardboard', { rough: 1, envK: 0.2, uvMeters: false });
      const fita = k.plain('m2Fita', '#c89a5a', 0.35);
      const eti = k.plain('m2Eti', '#f6f2ea', 0.8);
      const faixa = k.plain('m2Cx', gro ? '#4faa4a' : '#f06fa4', 0.7);
      for (const y of [0.12, 1.2]) {
        for (const sz of [-1, 1]) {
          b.add(rbox(W - 0.1, 0.1, 0.045, 0.008, 1), beam, 0, y, sz * (D / 2 - 0.04));
          for (const sx of [-1, 1]) b.add(rbox(0.05, 0.16, 0.06, 0.006, 1), beam, sx * (W / 2 - 0.09), y, sz * (D / 2 - 0.034));
        }
        for (const s of [-1, 1]) {
          for (let i = 0; i < 5; i++) b.addW(rbox(0.88, 0.02, 0.105, 0.003, 1), pal, s * 0.46, y + 0.15, -D / 2 + 0.12 + i * ((D - 0.24) / 4));
          for (const q of [-1, 0, 1]) b.addW(rbox(0.09, 0.08, D - 0.12, 0.004, 1), pal, s * 0.46 + q * 0.38, y + 0.1, 0);
        }
        const L: [number, number, number, number][] = [[-0.68, 0.42, 0.36, 0.5], [-0.24, 0.38, 0.28, 0.46], [0.26, 0.44, 0.4, 0.52], [0.7, 0.36, 0.3, 0.44], [-0.66, 0.34, 0.24, 0.4]];
        L.forEach(([x, w, h, d], i) => {
          const yy = y + 0.16 + (i === 4 ? 0.36 : 0) + h / 2;
          const ry = Math.sin(i * 7 + y * 5) * 0.05;
          b.add(rbox(w, h, d, 0.008, 1), card, x, yy, 0, 0, ry, 0);
          b.add(rbox(w * 0.13, 0.002, d + 0.002, 0, 1), fita, x, yy + h / 2, 0, 0, ry, 0);
          b.add(rbox(w * 0.13, h * 0.26, 0.002, 0, 1), fita, x, yy + h * 0.37, d / 2 + 0.001, 0, ry, 0);
          b.add(rbox(w * 0.36, h * 0.3, 0.002, 0, 1), eti, x - w * 0.22, yy - h * 0.14, d / 2 + 0.0015, 0, ry, 0);
          b.add(rbox(w * 0.3, h * 0.07, 0.003, 0, 1), faixa, x - w * 0.22, yy - h * 0.06, d / 2 + 0.002, 0, ry, 0);
          for (let q = 0; q < 5; q++) b.add(new THREE.BoxGeometry(w * 0.02 * (1 + (q % 2)), h * 0.1, 0.003), dark, x - w * 0.33 + q * w * 0.05, yy - h * 0.2, d / 2 + 0.002, 0, ry, 0);
        });
      }
      for (const sz of [-1, 1]) b.add(rbox(W - 0.1, 0.1, 0.045, 0.008, 1), beam, 0, 2.3, sz * (D / 2 - 0.04));
      return true;
    }
    case 'safe': {
      const st = k.plain('safeBody', '#5a6070', 0.42, 0.6, { envK: 1 });
      const po = k.plain('safeDoor', '#6e7689', 0.32, 0.75, { envK: 1.2 });
      b.add(rbox(W, H - 0.06, D, 0.04, 3), st, 0, H / 2 + 0.03, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(cyl(0.045, 0.055, 0.06, 16), dark, sx * (W / 2 - 0.09), 0.03, sz * (D / 2 - 0.09));
      const z = D / 2;
      b.add(rbox(W - 0.09, H - 0.17, 0.012, 0.004, 1), dark, 0, H / 2 + 0.03, z);
      b.add(rbox(W - 0.11, H - 0.19, 0.05, 0.022, 3), po, 0, H / 2 + 0.03, z + 0.012);
      b.add(rbox(W - 0.22, H - 0.3, 0.012, 0.004, 1), st, 0, H / 2 + 0.03, z + 0.035);
      for (const s of [-1, 1]) {
        b.add(cyl(0.022, 0.022, 0.14, 14), chrome, -W / 2 + 0.05, H / 2 + 0.03 + s * 0.27, z + 0.03);
        b.add(new THREE.SphereGeometry(0.022, 12, 8), chrome, -W / 2 + 0.05, H / 2 + 0.1 + s * 0.27, z + 0.03);
      }
      // segredo com risquinhos e volante de três raios
      const fr = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
      const dy = H / 2 + 0.2;
      b.add(fr(cyl(0.085, 0.09, 0.02, 32)), chrome, -0.02, dy, z + 0.05);
      b.add(fr(cyl(0.07, 0.07, 0.012, 32)), dark, -0.02, dy, z + 0.062);
      for (let i = 0; i < 20; i++) b.add(new THREE.BoxGeometry(0.003, i % 5 ? 0.009 : 0.016, 0.002), white, -0.02 + Math.sin((i / 20) * TAU) * 0.058, dy + Math.cos((i / 20) * TAU) * 0.058, z + 0.069, 0, 0, (-i / 20) * TAU);
      b.add(fr(cyl(0.028, 0.034, 0.035, 20)), chrome, -0.02, dy, z + 0.08);
      const wy = H / 2 - 0.12;
      b.add(tor(0.095, 0.011, 30), gold, -0.02, wy, z + 0.09);
      for (let i = 0; i < 3; i++) b.add(rbox(0.018, 0.19, 0.014, 0.006, 1), gold, -0.02, wy, z + 0.088, 0, 0, (i / 3) * Math.PI);
      b.add(fr(cyl(0.024, 0.028, 0.07, 18)), gold, -0.02, wy, z + 0.07);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.add(new THREE.SphereGeometry(0.012, 10, 6), chrome, sx * (W / 2 - 0.145), H / 2 + 0.03 + sy * (H / 2 - 0.19), z + 0.04, 0, 0, 0, 1, 1, 0.6);
      return true;
    }
    case 'sofa': {
      const fab = k.surf('fabricPink', 'fabric', { color: gro ? '#bfe0a8' : '#f7c3d6' });
      const pp = acc;
      b.addW(rbox(W - 0.02, 0.2, D - 0.06, 0.04, 3), fab, 0, 0.24, 0);
      for (const s of [-1, 1]) {
        // assento e encosto em almofadas separadas, com vivo
        b.addW(stad(W / 2 - 0.155, D - 0.2, 0.15, 0.06, 0.045), fab, s * (W / 4 - 0.078), 0.335, 0.07);
        b.addW(stad(W / 2 - 0.155, 0.42, 0.16, 0.07, 0.055).rotateX(Math.PI / 2), fab, s * (W / 4 - 0.078), 0.68, -D / 2 + 0.13, -0.14);
        b.add(rbox(W / 2 - 0.2, 0.008, 0.008, 0.003, 1), pp, s * (W / 4 - 0.078), 0.41, D / 2 - 0.032);
        // braço em rolo
        b.addW(rbox(0.15, 0.36, D - 0.02, 0.05, 3), fab, s * (W / 2 - 0.075), 0.36, 0);
        b.add(cyl(0.088, 0.088, D - 0.01, 20).rotateX(Math.PI / 2), fab, s * (W / 2 - 0.08), 0.55, 0);
        b.add(tor(0.07, 0.006, 24), pp, s * (W / 2 - 0.08), 0.55, D / 2 - 0.003);
        b.add(cyl(0.02, 0.02, 0.012, 14).rotateX(Math.PI / 2), gold, s * (W / 2 - 0.08), 0.55, D / 2);
      }
      b.addW(rbox(W - 0.1, 0.62, 0.12, 0.05, 3), fab, 0, 0.53, -D / 2 + 0.05);
      // almofadinhas soltas
      b.add(stad(0.36, 0.36, 0.13, 0.05, 0.06).rotateX(Math.PI / 2), acc, -0.48, 0.66, -0.06, -0.32, 0.25, 0.12);
      b.add(stad(0.32, 0.32, 0.12, 0.05, 0.055).rotateX(Math.PI / 2), white, 0.52, 0.64, -0.05, -0.32, -0.3, -0.1);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(cyl(0.024, 0.015, 0.14, 12), gold, sx * (W / 2 - 0.12), 0.07, sz * (D / 2 - 0.11), sz * 0.1, 0, -sx * 0.1);
      return true;
    }
    case 'neon': {
      const z = -D / 2 + 0.02;
      const y = 1.9;
      b.add(rbox(W, H, 0.012, 0.004, 1), k.glass('acrylic', '#ffffff', 0.16), 0, y, z + 0.03);
      const h = (s: number) => {
        const p: [number, number, number][] = [];
        for (let i = 0; i <= 40; i++) {
          const q = (i / 40) * TAU;
          p.push([(16 * Math.pow(Math.sin(q), 3) * s) / 17, ((13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * s) / 17, 0]);
        }
        return tube(p, 0.013, 80, 8);
      };
      b.add(h(0.4), k.plain('neonPink', '#ff7ab8', 0.3, 0, { emissive: '#ff4fa0', ei: 2.6 }), 0, y + 0.03, z + 0.055);
      b.add(h(0.29), k.plain('m2NeonB', '#fff0f6', 0.3, 0, { emissive: '#ffd6ea', ei: 2.2 }), 0, y + 0.03, z + 0.055);
      const gl = k.canvasMat('m2NeoG', k.has('m2NeoG') ? (null as never) : glowCanvas(), { basic: true, transparent: true }) as THREE.MeshBasicMaterial;
      gl.blending = THREE.AdditiveBlending;
      gl.depthWrite = false;
      gl.color.set('#ff5fa8');
      gl.opacity = 0.7;
      b.add(new THREE.PlaneGeometry(1.7, 1.6), gl, 0, y, z + 0.012);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.add(cyl(0.014, 0.014, 0.05, 14).rotateX(Math.PI / 2), chrome, sx * (W / 2 - 0.06), y + sy * (H / 2 - 0.06), z + 0.025);
      b.add(tube([[0.1, y - H / 2 + 0.05, z + 0.03], [0.16, y - H / 2 - 0.12, z + 0.02], [0.12, y - H / 2 - 0.3, z + 0.01]], 0.004, 8, 5), dark, 0, 0, 0);
      return true;
    }
    case 'balloons': {
      const cs = [['bl1', '#ff9ac4', 0], ['bl2', '#ffffff', 0], ['bl3', '#e8b86a', 0.75], ['bl4', '#ff5fa2', 0], ['bl5', '#ffd3e2', 0]].map(([n, c, m]) => k.plain(n as string, c as string, m ? 0.18 : 0.22, m as number, { envK: 1.3 }));
      const bal = (r: number, m: THREE.Material, x: number, y: number, z: number, a: number, tilt: number) => {
        b.add(lathe([[0.001, -1.16], [0.1, -1.12], [0.42, -0.86], [0.8, -0.42], [0.97, 0.02], [0.93, 0.42], [0.66, 0.8], [0.3, 0.97], [0.001, 1.01]].map(([p, q]) => [p * r, q * r] as [number, number]), 16), m, x, y, z, tilt, 0, a);
      };
      const n = 24;
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1);
        const a = Math.PI * q;
        const cx = -Math.cos(a) * (W / 2 - 0.14);
        const cy = 0.2 + Math.sin(a) * (H - 0.42);
        // cada ponto do arco: um grande, um médio e um pequenininho em volta
        bal(0.125 + (i % 3) * 0.022, cs[i % 5], cx, cy, ((i % 3) - 1) * 0.07, i * 1.7, i);
        bal(0.085, cs[(i + 2) % 5], cx + Math.sin(i * 2.4) * 0.13, cy + Math.cos(i * 2.4) * 0.13, ((i + 1) % 3 - 1) * 0.13, i, i * 2);
        if (i % 2) bal(0.045, cs[(i + 3) % 5], cx + Math.sin(i * 1.3) * 0.17, cy + Math.cos(i * 1.3) * 0.15, 0.13, i, i);
      }
      for (const s of [-1, 1]) {
        b.add(cyl(0.16, 0.18, 0.05, 24), gold, s * (W / 2 - 0.14), 0.025, 0);
        b.add(cyl(0.016, 0.016, 0.3, 8), gold, s * (W / 2 - 0.14), 0.16, 0);
      }
      return true;
    }
    case 'art': {
      const z = -D / 2 + 0.03;
      const h = H * 0.8;
      const y = 1.75;
      for (const s of [-1, 1]) {
        b.add(rbox(W, 0.05, 0.045, 0.014, 2), gold, 0, y + s * (h / 2 - 0.025), z);
        b.add(rbox(0.05, h, 0.045, 0.014, 2), gold, s * (W / 2 - 0.025), y, z);
      }
      b.add(rbox(W - 0.09, h - 0.09, 0.012, 0.002, 1), paper, 0, y, z - 0.006);
      b.add(new THREE.PlaneGeometry(W - 0.26, h - 0.22), k.canvasMat('artPic', k.has('artPic') ? (null as never) : quadroCanvas(), { rough: 0.5 }), 0, y, z + 0.0012);
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(W - 0.25, 0.008, 0.004), k.plain('m2Pp', '#d9cfc2', 0.8), 0, y + s * (h / 2 - 0.107), z + 0.001);
        b.add(new THREE.BoxGeometry(0.008, h - 0.21, 0.004), k.plain('m2Pp', '#d9cfc2', 0.8), s * (W / 2 - 0.127), y, z + 0.001);
      }
      return true;
    }
    case 'bin': {
      const az = k.plain('binBlue', '#2f6fc8', 0.5, 0, { envK: 0.6 });
      const esc = k.plain('binLid', '#24569c', 0.5, 0, { envK: 0.6 });
      const h = H - 0.14;
      // corpo afunilado com frisos, boca aberta com papelão, rodinhas, alça
      const g = rbox(W, h, D, 0.05, 3);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const q = 0.86 + ((p.getY(i) + h / 2) / h) * 0.14;
        p.setX(i, p.getX(i) * q);
        p.setZ(i, p.getZ(i) * q);
      }
      g.computeVertexNormals();
      b.add(g, az, 0, h / 2 + 0.06, 0);
      for (const s of [-1, 1]) for (const q of [-1, 0, 1]) b.add(rbox(0.05, h * 0.7, 0.02, 0.008, 1), esc, q * 0.22, h * 0.48, s * (D / 2 - 0.025), s * 0.055);
      b.add(rbox(W + 0.04, 0.06, D + 0.04, 0.02, 2), esc, 0, h + 0.05, 0);
      b.add(rbox(W - 0.08, 0.012, D - 0.08, 0.004, 1), dark, 0, h + 0.078, 0);
      const card = k.surf('cardboard', 'cardboard', { rough: 1, envK: 0.2, uvMeters: false });
      for (const [x, z, a, c] of [[-0.12, 0.05, 0.3, 0.42], [0.1, -0.08, -0.22, 0.36], [0.02, 0.14, 0.1, 0.28]]) b.add(rbox(0.34, c, 0.02, 0.003, 1), card, x, h + 0.1, z, a, a * 2, a);
      b.add(cyl(0.014, 0.014, W - 0.1, 8).rotateZ(Math.PI / 2), dark, 0, h - 0.02, -D / 2 - 0.05);
      for (const s of [-1, 1]) b.add(cyl(0.075, 0.075, 0.05, 20).rotateZ(Math.PI / 2), dark, s * (W / 2 - 0.12), 0.075, -D / 2 + 0.1);
      const ic = document.createElement('canvas');
      if (!k.has('recycle')) {
        ic.width = ic.height = 128;
        const x = ic.getContext('2d')!;
        x.fillStyle = '#2f6fc8';
        x.fillRect(0, 0, 128, 128);
        x.strokeStyle = x.fillStyle = '#fff';
        x.lineWidth = 13;
        for (let i = 0; i < 3; i++) {
          const a = (i * TAU) / 3 - 0.9;
          x.beginPath();
          x.arc(64, 64, 36, a, a + 1.35);
          x.stroke();
          const q = a + 1.5;
          x.save();
          x.translate(64 + Math.cos(q) * 36, 64 + Math.sin(q) * 36);
          x.rotate(q + Math.PI / 2);
          x.beginPath();
          x.moveTo(-6, -17);
          x.lineTo(20, 0);
          x.lineTo(-6, 17);
          x.fill();
          x.restore();
        }
      }
      b.add(new THREE.PlaneGeometry(0.34, 0.34), k.canvasMat('recycle', ic), 0, h * 0.55, D / 2 + 0.002, -0.055);
      return true;
    }
    default:
      return false;
  }
}
