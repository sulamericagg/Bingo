/* ============================================================
 *  BLOOP PINK — a "arte" dos móveis numa textura só: letreiros, trilho de preço, pôsteres,
 *  placas das seções, vime, xadrez, visores. Um material para tudo = uma chamada por móvel.
 * ============================================================ */
import * as THREE from 'three';
import { gameFont } from '../../i18n/font';
import { t } from '../../i18n';
import { fitLogo, isGrocery, PINK } from './brand';
import type { Kit } from './mats';
import { drawFood } from './vitrines';

type X = CanvasRenderingContext2D;
type Reg = 'head' | 'headCold' | 'rail' | 'poster' | 'poster2' | 'veg' | 'bread' | 'meat' | 'wicker' | 'gingham' | 'scale' | 'tCold' | 'tFrost' | 'tag' | 'tag2' | 'tag3' | 'chalk' | 'steel' | 'front' | 'candy';
/** região (x, y, largura, altura) em pixels de um quadro 1024×1024 */
const R: Record<Reg, [number, number, number, number]> = {
  head: [0, 0, 640, 118],
  headCold: [0, 120, 640, 92],
  rail: [0, 214, 1024, 38],
  poster: [0, 256, 280, 360],
  poster2: [284, 256, 280, 360],
  veg: [568, 256, 456, 118],
  bread: [568, 376, 456, 118],
  meat: [568, 496, 456, 118],
  wicker: [0, 620, 256, 128],
  gingham: [260, 620, 128, 128],
  scale: [392, 620, 176, 70],
  tCold: [392, 692, 86, 54],
  tFrost: [482, 692, 86, 54],
  tag: [572, 620, 146, 126],
  tag2: [722, 620, 146, 126],
  tag3: [872, 620, 146, 126],
  chalk: [0, 752, 300, 268],
  steel: [304, 752, 128, 128],
  front: [436, 752, 588, 148],
  candy: [436, 904, 588, 116],
};

function star(x: X, cx: number, cy: number, r: number): void {
  x.beginPath();
  for (let i = 0; i < 10; i++) x.lineTo(cx + Math.cos((i / 10) * 6.283 - 1.571) * (i % 2 ? r * 0.45 : r), cy + Math.sin((i / 10) * 6.283 - 1.571) * (i % 2 ? r * 0.45 : r));
  x.fill();
}
/** frasco de perfume estilizado (pôster) */
function bottle(x: X, cx: number, by: number, w: number, h: number, c: string, round: number): void {
  const g = x.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, '#ffffffcc');
  g.addColorStop(0.25, c);
  g.addColorStop(0.75, c);
  g.addColorStop(1, '#ffffff99');
  x.fillStyle = 'rgba(90,20,60,.16)';
  x.beginPath();
  x.ellipse(cx + 4, by, w * 0.62, 7, 0, 0, 7);
  x.fill();
  x.fillStyle = g;
  x.beginPath();
  x.roundRect(cx - w / 2, by - h, w, h, round);
  x.fill();
  x.fillStyle = '#e2b566';
  x.fillRect(cx - w * 0.16, by - h - 9, w * 0.32, 10);
  x.beginPath();
  x.roundRect(cx - w * 0.22, by - h - 34, w * 0.44, 26, 6);
  x.fill();
  x.fillStyle = '#fffaf4';
  x.fillRect(cx - w * 0.3, by - h * 0.62, w * 0.6, h * 0.34);
}

function banner(x: X, r: [number, number, number, number], txt: string, c0: string, c1: string, icon: (cx: number, cy: number, s: number) => void): void {
  const [rx, ry, w, h] = r;
  const g = x.createLinearGradient(0, ry, 0, ry + h);
  g.addColorStop(0, c0);
  g.addColorStop(1, c1);
  x.fillStyle = g;
  x.fillRect(rx, ry, w, h);
  x.strokeStyle = 'rgba(255,255,255,.85)';
  x.lineWidth = 5;
  x.beginPath();
  x.roundRect(rx + 8, ry + 8, w - 16, h - 16, 16);
  x.stroke();
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.arc(rx + 66, ry + h / 2, 40, 0, 7);
  x.fill();
  icon(rx + 66, ry + h / 2, 28);
  let s = 58;
  x.font = gameFont(700, s);
  const m = x.measureText(txt).width;
  if (m > w - 150) x.font = gameFont(700, (s = (s * (w - 150)) / m));
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,.22)';
  x.fillText(txt, rx + 66 + (w - 66) / 2 + 2, ry + h / 2 + 5);
  x.fillStyle = '#ffffff';
  x.fillText(txt, rx + 66 + (w - 66) / 2, ry + h / 2 + 2);
}
function lcd(x: X, r: [number, number, number, number], txt: string, c: string): void {
  x.fillStyle = '#10181c';
  x.fillRect(...r);
  x.font = gameFont(700, r[3] * 0.72);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = c;
  x.shadowColor = c;
  x.shadowBlur = 8;
  x.fillText(txt, r[0] + r[2] / 2, r[1] + r[3] * 0.54);
  x.shadowBlur = 0;
}

function sheet(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d')!;
  const gro = isGrocery();
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 1024, 1024);
  // letreiro das prateleiras
  {
    const [a, b, w, h] = R.head;
    const g = x.createLinearGradient(0, b, 0, b + h);
    g.addColorStop(0, gro ? '#f4fbe9' : '#fff8fb');
    g.addColorStop(1, gro ? '#dff1c8' : '#ffe0ee');
    x.fillStyle = g;
    x.fillRect(a, b, w, h);
    x.fillStyle = gro ? '#57b052' : PINK.rose;
    x.fillRect(a, b + h - 9, w, 9);
    fitLogo(x, a + w / 2, b + h / 2 - 3, 84, w - 40);
  }
  {
    const [a, b, w, h] = R.headCold;
    const g = x.createLinearGradient(0, b, 0, b + h);
    g.addColorStop(0, '#2f9fe0');
    g.addColorStop(1, '#1f6fc0');
    x.fillStyle = g;
    x.fillRect(a, b, w, h);
    x.strokeStyle = '#ffffffcc';
    x.lineWidth = 6;
    x.lineCap = 'round';
    for (const sx of [70, w - 70])
      for (let i = 0; i < 3; i++) {
        const an = (i / 3) * Math.PI;
        x.beginPath();
        x.moveTo(sx - Math.cos(an) * 26, b + h / 2 - Math.sin(an) * 26);
        x.lineTo(sx + Math.cos(an) * 26, b + h / 2 + Math.sin(an) * 26);
        x.stroke();
      }
    x.font = gameFont(700, 52);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(t('pink.s.cold', 'Geladinhos'), a + w / 2, b + h / 2 + 3, w - 220);
  }
  // trilho de preço
  {
    const [a, b, w, h] = R.rail;
    x.fillStyle = gro ? '#e9f3df' : '#ffeaf3';
    x.fillRect(a, b, w, h);
    x.fillStyle = 'rgba(0,0,0,.12)';
    x.fillRect(a, b + h - 3, w, 3);
    x.fillStyle = 'rgba(255,255,255,.9)';
    x.fillRect(a, b, w, 3);
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    const pr = ['4,90', '9,90', '12,50', '3,20', '19,90', '7,40', '5,90', '29,90'];
    for (let i = 0; i < 8; i++) {
      const cx = a + (i + 0.5) * (w / 8);
      const promo = i % 4 === 2;
      x.fillStyle = promo ? '#ffd83a' : '#ffffff';
      x.beginPath();
      x.roundRect(cx - 42, b + 4, 84, h - 9, 4);
      x.fill();
      x.strokeStyle = 'rgba(0,0,0,.14)';
      x.lineWidth = 1.5;
      x.stroke();
      x.fillStyle = promo ? '#d8281e' : '#4a3a42';
      x.font = gameFont(700, 23);
      x.fillText(pr[i], cx + 9, b + h / 2 + 1);
      x.fillRect(cx - 37, b + 10, 2, h - 21);
      x.fillRect(cx - 33, b + 10, 4, h - 21);
      x.fillRect(cx - 27, b + 10, 2, h - 21);
      x.fillRect(cx - 24, b + 10, 1.5, h - 21);
    }
  }
  // pôsteres das cabeceiras
  for (const [k, reg] of [[0, R.poster], [1, R.poster2]] as const) {
    const [a, b, w, h] = reg;
    x.save();
    x.beginPath();
    x.rect(a, b, w, h);
    x.clip();
    const g = x.createLinearGradient(0, b, 0, b + h);
    if (gro) {
      g.addColorStop(0, k ? '#ffe27a' : '#a8e07a');
      g.addColorStop(1, k ? '#ff9a4a' : '#3fa34a');
    } else {
      g.addColorStop(0, k ? '#efe0ff' : '#ffe3ef');
      g.addColorStop(1, k ? '#b48cff' : '#ff8cc0');
    }
    x.fillStyle = g;
    x.fillRect(a, b, w, h);
    x.fillStyle = 'rgba(255,255,255,.16)';
    for (let i = 0; i < 14; i += 2) {
      x.beginPath();
      x.moveTo(a + w / 2, b + h * 0.62);
      x.arc(a + w / 2, b + h * 0.62, 420, (i / 14) * 6.283, ((i + 1) / 14) * 6.283);
      x.fill();
    }
    if (gro) {
      x.fillStyle = 'rgba(0,0,0,.14)';
      x.beginPath();
      x.ellipse(a + w / 2, b + h * 0.86, 116, 16, 0, 0, 7);
      x.fill();
      if (!k) {
        drawFood(x, 'pine', a + 140, b + 176, 50);
        drawFood(x, 'melon', a + 82, b + 254, 52);
        drawFood(x, 'banana', a + 198, b + 232, 46);
        drawFood(x, 'orange', a + 150, b + 276, 33);
        drawFood(x, 'apple', a + 210, b + 288, 34);
      } else {
        drawFood(x, 'milk', a + 86, b + 226, 58);
        drawFood(x, 'bread', a + 186, b + 236, 58);
        drawFood(x, 'tomato', a + 146, b + 286, 32);
        drawFood(x, 'carrot', a + 214, b + 288, 34);
      }
    } else if (!k) {
      bottle(x, a + 66, b + 312, 62, 112, '#ffd3e6', 26);
      bottle(x, a + 216, b + 312, 58, 96, '#c3a6ff', 12);
      bottle(x, a + 142, b + 322, 78, 148, '#ff9ac4', 20);
    } else {
      bottle(x, a + 70, b + 316, 60, 130, '#ffe08a', 10);
      bottle(x, a + 206, b + 316, 84, 96, '#8fdcff', 42);
    }
    x.fillStyle = '#ffffffee';
    x.beginPath();
    x.roundRect(a + 14, b + 16, w - 28, 74, 20);
    x.fill();
    fitLogo(x, a + w / 2, b + 53, 50, w - 48);
    x.fillStyle = '#ffd83a';
    star(x, a + w - 34, b + 116, 26);
    x.fillStyle = '#fff';
    star(x, a + 28, b + 130, 11);
    star(x, a + w - 26, b + h - 34, 12);
    x.restore();
  }
  banner(x, R.veg, t('pink.s.veg', 'Hortifruti'), '#6fc24a', '#3a8f3a', (cx, cy, s) => drawFood(x, 'carrot', cx, cy, s));
  banner(x, R.bread, t('pink.s.bread', 'Padaria'), '#f0a848', '#c8742a', (cx, cy, s) => drawFood(x, 'bread', cx, cy, s));
  banner(x, R.meat, t('pink.s.meat', 'Açougue'), '#e8504a', '#b8242e', (cx, cy, s) => {
    x.fillStyle = '#d8323a';
    x.beginPath();
    x.ellipse(cx, cy, s, s * 0.74, -0.3, 0, 7);
    x.fill();
    x.lineWidth = 5;
    x.strokeStyle = '#ffe3d8';
    x.stroke();
    x.fillStyle = '#fff6ee';
    x.beginPath();
    x.arc(cx - s * 0.3, cy + s * 0.08, s * 0.24, 0, 7);
    x.fill();
  });
  // vime trançado
  {
    const [a, b, w, h] = R.wicker;
    x.fillStyle = '#a8713a';
    x.fillRect(a, b, w, h);
    const n = 16;
    const m = 8;
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        const px = a + (i * w) / n;
        const py = b + (j * h) / m;
        const g = x.createLinearGradient(px, py, px, py + h / m);
        const over = (i + j) % 2;
        g.addColorStop(0, over ? '#e8b878' : '#c08a4c');
        g.addColorStop(0.5, over ? '#d8a05c' : '#a8743c');
        g.addColorStop(1, over ? '#a06a34' : '#7a4e26');
        x.fillStyle = g;
        x.beginPath();
        x.roundRect(px + (over ? -1 : 2), py + 1.5, w / n + (over ? 2 : -4), h / m - 3, 5);
        x.fill();
      }
  }
  // pano xadrez
  {
    const [a, b, w, h] = R.gingham;
    x.fillStyle = '#ffffff';
    x.fillRect(a, b, w, h);
    x.fillStyle = gro ? 'rgba(216,50,50,.5)' : 'rgba(255,95,162,.45)';
    for (let i = 0; i < 8; i += 2) {
      x.fillRect(a + (i * w) / 8, b, w / 8, h);
      x.fillRect(a, b + (i * h) / 8, w, h / 8);
    }
  }
  lcd(x, R.scale, '0,000', '#7dffb0');
  lcd(x, R.tCold, '4°', '#7fe0ff');
  lcd(x, R.tFrost, '-18°', '#7fe0ff');
  // plaquinhas de preço espetadas
  for (const [reg, p, col] of [[R.tag, '3,99', '#ffd83a'], [R.tag2, '7,50', '#ffffff'], [R.tag3, '1,99', '#ff6a5a']] as const) {
    const [a, b, w, h] = reg;
    x.fillStyle = col;
    x.fillRect(a, b, w, h);
    x.strokeStyle = 'rgba(0,0,0,.25)';
    x.lineWidth = 5;
    x.strokeRect(a + 6, b + 6, w - 12, h - 12);
    x.fillStyle = col === '#ff6a5a' ? '#ffffff' : '#c8221e';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = gameFont(700, 58);
    x.fillText(p, a + w / 2, b + h / 2 + 12, w - 22);
    x.font = gameFont(700, 24);
    x.fillText('B$', a + 32, b + 30);
  }
  // lousa
  {
    const [a, b, w, h] = R.chalk;
    x.fillStyle = '#26332c';
    x.fillRect(a, b, w, h);
    x.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 30; i++) x.fillRect(a + ((i * 47) % w), b + ((i * 31) % h), 60, 3);
    x.strokeStyle = '#f6f2e4';
    x.lineWidth = 4;
    x.setLineDash([10, 7]);
    x.strokeRect(a + 12, b + 12, w - 24, h - 24);
    x.setLineDash([]);
    drawFood(x, 'carrot', a + 74, b + 86, 32);
    drawFood(x, 'tomato', a + 74, b + 190, 30);
    x.fillStyle = '#fff8e0';
    x.font = gameFont(700, 58);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('2,99', a + 198, b + 88);
    x.fillStyle = '#ffd83a';
    x.fillText('3,49', a + 198, b + 192);
  }
  // aço escovado
  {
    const [a, b, w, h] = R.steel;
    x.fillStyle = '#ccd2d8';
    x.fillRect(a, b, w, h);
    for (let i = 0; i < 260; i++) {
      x.fillStyle = i % 2 ? 'rgba(255,255,255,.16)' : 'rgba(70,84,98,.1)';
      x.fillRect(a, b + ((i * 53) % h), w, 1);
    }
  }
  // frente do balcão do caixa
  {
    const [a, b, w, h] = R.front;
    const g = x.createLinearGradient(a, 0, a + w, 0);
    g.addColorStop(0, gro ? '#7cc85e' : '#ff9ac4');
    g.addColorStop(0.5, gro ? '#57b052' : '#ff74b0');
    g.addColorStop(1, gro ? '#3a8f3a' : '#e85a9a');
    x.fillStyle = g;
    x.fillRect(a, b, w, h);
    x.fillStyle = 'rgba(255,255,255,.14)';
    for (let i = 0; i < 7; i++) {
      x.beginPath();
      x.arc(a + 40 + i * 90, b + (i % 2 ? 24 : 130), 26 + (i % 3) * 10, 0, 7);
      x.fill();
    }
    fitLogo(x, a + w / 2, b + h / 2, 84, w - 50, { light: true, color: gro ? '#8fd16a' : '#ff5fa2' });
  }
  // docinhos do caixa
  {
    const [a, b, w, h] = R.candy;
    x.fillStyle = '#fff4e0';
    x.fillRect(a, b, w, h);
    const cs = ['#ff5a6a', '#ffb52a', '#6ac84a', '#4ab8e8', '#b06ae0', '#ff8cc0'];
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 12; i++) {
        x.fillStyle = cs[(i + j * 2) % 6];
        x.beginPath();
        x.roundRect(a + 5 + i * 48.6, b + 6 + j * 56, 43, 48, 9);
        x.fill();
        x.fillStyle = 'rgba(255,255,255,.75)';
        star(x, a + 26 + i * 48.6, b + 30 + j * 56, 11);
      }
  }
  return c;
}

/** material único com toda a arte dos móveis */
export function arteMat(kit: Kit): THREE.MeshStandardMaterial {
  const had = kit.has('arte');
  const m = kit.canvasMat('arte', had ? (null as never) : sheet(), { emissive: 0.16, rough: 0.48 }) as THREE.MeshStandardMaterial;
  if (!had && m.map) {
    m.map.anisotropy = kit.tier >= 2 ? 8 : 4;
    m.map.wrapS = m.map.wrapT = THREE.ClampToEdgeWrapping;
  }
  return m;
}
/** ajusta o UV (0..1) de uma geometria para a região */
export function arteUv(g: THREE.BufferGeometry, reg: Reg, u0 = 0, u1 = 1, v0 = 0, v1 = 1): THREE.BufferGeometry {
  const [a, b, w, h] = R[reg];
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const u = u0 + (u1 - u0) * uv.getX(i);
    const v = v0 + (v1 - v0) * uv.getY(i);
    uv.setXY(i, (a + 1 + u * (w - 2)) / 1024, 1 - (b + 1 + (1 - v) * (h - 2)) / 1024);
  }
  return g;
}
export const artePlane = (reg: Reg, w: number, h: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1): THREE.BufferGeometry => arteUv(new THREE.PlaneGeometry(w, h), reg, u0, u1, v0, v1);
