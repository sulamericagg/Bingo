/* NOITE — desenhos em papel, placa e parede (canvas → folha única do lugar). Tudo criação nossa. */
import type { Atlas } from './lugar';
import { t } from '../../../i18n';

type X = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const F = "'Fredoka',system-ui,sans-serif";
/** desgaste: come a tinta em manchinhas (parede pintada velha) */
export function gasta(x: X, w: number, h: number, n: number, seed = 1): void {
  let s = seed * 9301 + 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.save();
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    x.globalAlpha = 0.15 + r() * 0.75;
    const cx = r() * w,
      cy = r() * h,
      q = 1 + r() * r() * 14;
    x.beginPath();
    for (let k = 0; k <= 7; k++) x.lineTo(cx + Math.cos((k / 7) * TAU) * q * (0.5 + r() * 0.8), cy + Math.sin((k / 7) * TAU) * q * (0.5 + r() * 0.8));
    x.fill();
  }
  x.restore();
}
export function papel(x: X, w: number, h: number, c = '#e9e2cf'): void {
  x.fillStyle = c;
  x.fillRect(0, 0, w, h);
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(255,255,255,.12)');
  g.addColorStop(0.55, 'rgba(120,90,40,.06)');
  g.addColorStop(1, 'rgba(70,45,15,.28)');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(60,50,40,.55)';
  for (const [a, b] of [[8, 8], [w - 8, 8]]) (x.beginPath(), x.arc(a, b, 3.5, 0, TAU), x.fill());
}
const el = (x: X, a: number, b: number, rx: number, ry: number, c: string, rot = 0) => {
  x.fillStyle = c;
  x.beginPath();
  x.ellipse(a, b, rx, ry, rot, 0, TAU);
  x.fill();
};
export type Cara = 'normal' | 'olhos' | 'sorriso' | 'vazio';
/** olhos e boca; as versões erradas olham para você, sorriem demais ou somem */
function face(x: X, cx: number, cy: number, s: number, k: Cara, sleep = false): void {
  if (k === 'vazio') return;
  for (const q of [-1, 1]) {
    const a = cx + q * s * 0.34;
    if (k === 'normal' && sleep) {
      x.strokeStyle = '#2b2622';
      x.lineWidth = s * 0.055;
      x.lineCap = 'round';
      x.beginPath();
      x.arc(a, cy - s * 0.04, s * 0.13, 0.15 * Math.PI, 0.85 * Math.PI);
      x.stroke();
    } else if (k === 'normal') el(x, a, cy, s * 0.075, s * 0.09, '#2b2622');
    else {
      el(x, a, cy, s * 0.23, s * 0.25, '#0d0b0c');
      el(x, a, cy, s * 0.05, s * 0.05, '#f5efdc');
    }
  }
  x.strokeStyle = '#2b2622';
  x.lineCap = 'round';
  x.lineWidth = s * 0.05;
  x.beginPath();
  if (k === 'sorriso') {
    x.fillStyle = '#120d0e';
    x.moveTo(cx - s * 0.62, cy + s * 0.32);
    x.quadraticCurveTo(cx, cy + s * 1.12, cx + s * 0.62, cy + s * 0.32);
    x.quadraticCurveTo(cx, cy + s * 0.72, cx - s * 0.62, cy + s * 0.32);
    x.fill();
    x.strokeStyle = '#e9e0c8';
    x.lineWidth = s * 0.02;
    for (let i = -5; i <= 5; i++) (x.beginPath(), x.moveTo(cx + i * s * 0.095, cy + s * (0.42 + (0.15 * (25 - i * i)) / 25)), x.lineTo(cx + i * s * 0.095, cy + s * (0.5 + (0.3 * (25 - i * i)) / 25)), x.stroke());
  } else {
    x.arc(cx, cy + s * 0.24, s * 0.16, 0.2 * Math.PI, 0.8 * Math.PI);
    x.stroke();
  }
}
export function bichoUrso(x: X, cx: number, cy: number, s: number, k: Cara = 'normal'): void {
  for (const q of [-1, 1]) (el(x, cx + q * s * 0.68, cy - s * 0.72, s * 0.32, s * 0.32, '#8a5a3a'), el(x, cx + q * s * 0.68, cy - s * 0.72, s * 0.17, s * 0.17, '#d6a67a'));
  el(x, cx, cy, s, s * 0.92, '#9c6a45');
  el(x, cx, cy + s * 0.34, s * 0.44, s * 0.34, '#dcb088');
  if (k !== 'vazio') el(x, cx, cy + s * 0.18, s * 0.13, s * 0.09, '#2b2622');
  face(x, cx, cy - s * 0.12, s, k);
}
export function bichoCoruja(x: X, cx: number, cy: number, s: number, k: Cara = 'normal'): void {
  el(x, cx, cy + s * 0.4, s * 0.95, s * 1.25, '#5d7494');
  x.fillStyle = '#5d7494';
  for (const q of [-1, 1]) (x.beginPath(), x.moveTo(cx + q * s * 0.2, cy - s * 0.7), x.lineTo(cx + q * s * 0.95, cy - s * 1.25), x.lineTo(cx + q * s * 0.9, cy - s * 0.2), x.fill());
  el(x, cx, cy + s * 0.8, s * 0.6, s * 0.75, '#c3cfdc');
  x.strokeStyle = '#8ea1b8';
  x.lineWidth = s * 0.05;
  for (let r = 0; r < 4; r++) for (let i = -2; i <= 2; i++) (x.beginPath(), x.arc(cx + i * s * 0.2 + (r % 2) * s * 0.1, cy + s * (0.45 + r * 0.24), s * 0.09, 0, Math.PI), x.stroke());
  for (const q of [-1, 1]) {
    el(x, cx + q * s * 0.4, cy - s * 0.12, s * 0.42, s * 0.42, '#eef0e6');
    if (k === 'normal') {
      el(x, cx + q * s * 0.4, cy - s * 0.12, s * 0.42, s * 0.42, '#7d92ad');
      x.strokeStyle = '#26303d';
      x.lineWidth = s * 0.06;
      x.beginPath();
      x.arc(cx + q * s * 0.4, cy - s * 0.18, s * 0.26, 0.12 * Math.PI, 0.88 * Math.PI);
      x.stroke();
    } else if (k !== 'vazio') (el(x, cx + q * s * 0.4, cy - s * 0.12, s * 0.36, s * 0.36, '#0c0c10'), el(x, cx + q * s * 0.4, cy - s * 0.12, s * 0.07, s * 0.07, '#ffd98a'));
  }
  x.fillStyle = '#d8a04a';
  x.beginPath();
  x.moveTo(cx - s * 0.13, cy + s * 0.12);
  x.lineTo(cx + s * 0.13, cy + s * 0.12);
  x.lineTo(cx, cy + s * 0.4);
  x.fill();
}
export function bichoCoelho(x: X, cx: number, cy: number, s: number, k: Cara = 'normal'): void {
  for (const q of [-1, 1]) (el(x, cx + q * s * 0.36, cy - s * 1.35, s * 0.24, s * 0.85, '#d8d0c4', q * 0.12), el(x, cx + q * s * 0.36, cy - s * 1.3, s * 0.12, s * 0.62, '#e0a8a4', q * 0.12));
  el(x, cx, cy, s * 0.9, s * 0.85, '#e4ddd2');
  if (k !== 'vazio') el(x, cx, cy + s * 0.15, s * 0.09, s * 0.07, '#d07f7f');
  face(x, cx, cy - s * 0.1, s, k);
}
export function lua(x: X, cx: number, cy: number, r: number, k: Cara): void {
  const g = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#fff3c9');
  g.addColorStop(1, '#d9b865');
  x.fillStyle = g;
  x.beginPath();
  x.arc(cx, cy, r, 0, TAU);
  x.fill();
  for (const [a, b, c] of [[-0.5, 0.5, 0.13], [0.55, -0.5, 0.16], [0.1, -0.75, 0.08], [0.62, 0.3, 0.09]]) el(x, cx + a * r, cy + b * r, c * r, c * r, 'rgba(160,120,50,.35)');
  face(x, cx, cy, r * 0.8, k, true);
}
function estrela(x: X, cx: number, cy: number, r: number, c: string): void {
  x.fillStyle = c;
  x.beginPath();
  for (let i = 0; i < 10; i++) x.lineTo(cx + Math.cos((i / 10) * TAU - 1.57) * (i % 2 ? r * 0.45 : r), cy + Math.sin((i / 10) * TAU - 1.57) * (i % 2 ? r * 0.45 : r));
  x.fill();
}
export function mural(x: X, w: number, h: number, k: Cara): void {
  // lua dormindo sobre morros, estrelas penduradas por fio
  const cy = h * 0.42;
  x.fillStyle = 'rgba(38,62,92,.92)';
  x.beginPath();
  x.moveTo(0, h * 0.9);
  x.bezierCurveTo(w * 0.02, h * 0.1, w * 0.15, 0, w * 0.5, h * 0.03);
  x.bezierCurveTo(w * 0.85, 0, w * 0.98, h * 0.1, w, h * 0.9);
  x.closePath();
  x.fill();
  x.save();
  x.globalCompositeOperation = 'source-atop';
  for (const [c, y, a] of [['#3b5f6b', 0.62, 0.12], ['#35564f', 0.74, 0.09]] as const) {
    x.fillStyle = c;
    x.beginPath();
    x.moveTo(0, h);
    for (let i = 0; i <= 24; i++) x.lineTo((i / 24) * w, h * (y + Math.sin(i * 0.55 + y * 20) * a * 0.6));
    x.lineTo(w, h);
    x.fill();
  }
  for (let i = 0; i < 9; i++) {
    const a = w * (0.1 + i * 0.1),
      b = h * (0.12 + ((i * 37) % 10) * 0.03);
    if (Math.abs(a - w * 0.5) < h * 0.36) continue;
    x.strokeStyle = 'rgba(240,220,160,.5)';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(a, 0);
    x.lineTo(a, b);
    x.stroke();
    estrela(x, a, b + 12, 15, '#f0d78c');
  }
  x.restore();
  lua(x, w * 0.5, cy, h * 0.3, k);
  bichoCoelho(x, w * 0.2, h * 0.78, h * 0.1, k === 'normal' ? 'normal' : k);
  bichoUrso(x, w * 0.8, h * 0.78, h * 0.12, k === 'normal' ? 'normal' : k);
  gasta(x, w, h, 420, 5);
}
export function placa(x: X, w: number, h: number, txt: string, bg: string, draw?: (x: X) => void): void {
  x.fillStyle = bg;
  x.beginPath();
  x.roundRect(2, 2, w - 4, h - 4, 14);
  x.fill();
  x.strokeStyle = 'rgba(255,255,255,.75)';
  x.lineWidth = 4;
  x.beginPath();
  x.roundRect(9, 9, w - 18, h - 18, 9);
  x.stroke();
  draw?.(x);
  if (txt) {
    x.fillStyle = '#f4f1e6';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    let s = h * 0.34;
    do x.font = `700 ${s}px ${F}`;
    while (x.measureText(txt).width > w * 0.84 && (s -= 2) > 8);
    x.fillText(txt, w / 2, draw ? h * 0.83 : h / 2);
  }
  gasta(x, w, h, 40, 3);
}
export function relogio(x: X, s: number, k: 'normal' | 'sem' | 'torto'): void {
  el(x, s / 2, s / 2, s * 0.49, s * 0.49, '#26292b');
  el(x, s / 2, s / 2, s * 0.44, s * 0.44, '#ece8da');
  x.fillStyle = '#1d1d1f';
  x.font = `700 ${s * 0.13}px ${F}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2;
    x.fillText(k === 'torto' ? '13' : String(i), s / 2 + Math.cos(a) * s * 0.35, s / 2 + Math.sin(a) * s * 0.35);
  }
  if (k === 'sem') return;
  x.strokeStyle = '#1d1d1f';
  x.lineCap = 'round';
  for (const [a, l, w] of [[-1.57 + 0.02, 0.2, 0.034], [-1.57 + 0.35, 0.29, 0.022]]) (x.lineWidth = s * w), x.beginPath(), x.moveTo(s / 2, s / 2), x.lineTo(s / 2 + Math.cos(a) * s * l, s / 2 + Math.sin(a) * s * l), x.stroke();
}
/** chapa de raio-x: esqueleto simples; a errada tem braço que não acaba e acena */
export function chapa(x: X, w: number, h: number, kind: 'peito' | 'mao' | 'errada'): void {
  const g = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, h * 0.7);
  g.addColorStop(0, '#2c4456');
  g.addColorStop(1, '#070d13');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(214,236,246,.85)';
  x.lineCap = 'round';
  const L = (pts: number[][], lw: number) => {
    x.lineWidth = lw;
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p[0] * w, p[1] * h) : x.moveTo(p[0] * w, p[1] * h)));
    x.stroke();
  };
  if (kind === 'mao') {
    for (let i = 0; i < 5; i++) {
      const a = -1.57 + (i - 2) * 0.3 + (i === 0 ? -0.35 : 0);
      let px = 0.5 + (i - 2) * 0.07,
        py = 0.66;
      for (const s of i === 0 ? [0.12, 0.09, 0.07] : [0.17, 0.11, 0.08, 0.05]) {
        const nx = px + Math.cos(a) * s * 0.9,
          ny = py + Math.sin(a) * s;
        L([[px, py], [nx, ny]], 9);
        px = nx + Math.cos(a) * 0.02;
        py = ny + Math.sin(a) * 0.025;
      }
    }
    L([[0.44, 0.74], [0.42, 0.98]], 12);
    L([[0.56, 0.74], [0.57, 0.98]], 12);
    return;
  }
  const bad = kind === 'errada';
  for (let i = 0; i < 9; i++) L([[0.5, 0.2 + i * 0.085], [0.5, 0.25 + i * 0.085]], 13);
  for (let i = 0; i < 7; i++)
    for (const s of [-1, 1]) {
      x.lineWidth = 6;
      x.beginPath();
      x.ellipse((0.5 + s * 0.15) * w, (0.3 + i * 0.075) * h, w * (0.13 + i * 0.012), h * 0.05, s * 0.35, s > 0 ? -1.7 : 1.4, s > 0 ? 1.4 : 4.9);
      x.stroke();
    }
  L([[0.2, 0.22], [0.5, 0.2], [0.8, 0.22]], 10);
  if (!bad) {
    L([[0.2, 0.22], [0.1, 0.7]], 14);
    L([[0.8, 0.22], [0.9, 0.7]], 14);
    return;
  }
  // a errada: cabeça comprida com dois pontinhos e mão erguida
  x.fillStyle = 'rgba(214,236,246,.8)';
  x.beginPath();
  x.ellipse(w * 0.5, h * 0.09, w * 0.085, h * 0.095, 0, 0, TAU);
  x.fill();
  el(x, w * 0.465, h * 0.08, 5, 7, '#04080c');
  el(x, w * 0.535, h * 0.08, 5, 7, '#04080c');
  L([[0.2, 0.22], [0.05, 0.62], [0.12, 0.99]], 11);
  L([[0.8, 0.22], [0.96, 0.5], [0.86, 0.14]], 11);
  for (let i = 0; i < 5; i++) L([[0.86, 0.14], [0.78 + i * 0.045, 0.015]], 5);
}
/** janela: noite de chuva, árvores; `quem` = alguém lá fora */
export function janela(x: X, w: number, h: number, quem: boolean): void {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#152132');
  g.addColorStop(0.65, '#2a3c50');
  g.addColorStop(1, '#0c1218');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#080d13';
  for (let i = 0; i < 7; i++) {
    const cx = w * (0.04 + i * 0.16),
      b = h * (0.75 + (i % 2) * 0.06);
    x.fillRect(cx - 3, b - h * 0.5, 6 + (i % 3) * 3, h * 0.6);
    x.lineWidth = 3;
    x.strokeStyle = '#080d13';
    for (let k = 0; k < 9; k++) {
      const y = b - h * (0.12 + k * 0.05),
        s = k % 2 ? 1 : -1;
      x.beginPath();
      x.moveTo(cx, y);
      x.quadraticCurveTo(cx + s * w * 0.04, y - 8, cx + s * w * (0.05 + ((k * 7 + i) % 5) * 0.012), y - 26);
      x.stroke();
    }
  }
  x.fillRect(0, h * 0.8, w, h);
  if (quem) {
    x.fillStyle = '#030507';
    x.beginPath();
    x.ellipse(w * 0.6, h * 0.3, w * 0.062, h * 0.115, 0.12, 0, TAU);
    x.fill();
    x.beginPath();
    x.moveTo(w * 0.57, h * 0.38);
    x.lineTo(w * 0.45, h * 0.5);
    x.lineTo(w * 0.43, h * 0.98);
    x.lineTo(w * 0.48, h * 0.98);
    x.lineTo(w * 0.53, h * 0.62);
    x.lineTo(w * 0.53, h);
    x.lineTo(w * 0.68, h);
    x.lineTo(w * 0.67, h * 0.62);
    x.lineTo(w * 0.73, h * 0.98);
    x.lineTo(w * 0.78, h * 0.98);
    x.lineTo(w * 0.75, h * 0.5);
    x.lineTo(w * 0.63, h * 0.38);
    x.fill();
    el(x, w * 0.578, h * 0.285, 4, 5, '#f1ead0');
    el(x, w * 0.622, h * 0.292, 4, 5, '#f1ead0');
  }
  x.strokeStyle = 'rgba(190,215,235,.28)';
  x.lineWidth = 1.4;
  for (let i = 0; i < 90; i++) {
    const a = (i * 97.3) % w,
      b = (i * 53.7) % h;
    x.beginPath();
    x.moveTo(a, b);
    x.lineTo(a - 3, b + 10 + (i % 5) * 4);
    x.stroke();
  }
}
export function desenhoCrianca(x: X, w: number, h: number, k: number): void {
  papel(x, w, h, ['#efe9d8', '#e6ead9', '#f0e4dc'][k % 3]);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const L = (c: string, lw: number, p: number[][]) => {
    x.strokeStyle = c;
    x.lineWidth = lw;
    for (let r = 0; r < 2; r++) {
      x.beginPath();
      p.forEach((q, i) => {
        const a = q[0] * w + Math.sin(i * 5 + r * 3) * 1.8,
          b = q[1] * h + Math.cos(i * 7 + r) * 1.8;
        i ? x.lineTo(a, b) : x.moveTo(a, b);
      });
      x.stroke();
    }
  };
  if (k === 0) {
    L('#c24b3a', 4, [[0.2, 0.75], [0.2, 0.45], [0.4, 0.25], [0.6, 0.45], [0.6, 0.75], [0.2, 0.75]]);
    L('#4a7c3a', 4, [[0.05, 0.78], [0.95, 0.76]]);
    L('#e0a020', 4, [[0.8, 0.15], [0.9, 0.2], [0.85, 0.3], [0.75, 0.27], [0.74, 0.18], [0.8, 0.15]]);
  } else if (k === 1) {
    for (const [a, s, c] of [[0.3, 1, '#3a5fa0'], [0.55, 0.8, '#a03a6a'], [0.75, 0.6, '#3a8a5a']] as const) {
      L(c, 4, [[a, 0.8 - 0.25 * s], [a, 0.8 - 0.5 * s]]);
      L(c, 4, [[a - 0.08 * s, 0.85], [a, 0.8 - 0.25 * s], [a + 0.08 * s, 0.85]]);
      L(c, 4, [[a - 0.1 * s, 0.8 - 0.35 * s], [a, 0.8 - 0.45 * s], [a + 0.1 * s, 0.8 - 0.35 * s]]);
      x.beginPath();
      x.arc(a * w, (0.8 - 0.6 * s) * h, 0.08 * s * w, 0, TAU);
      x.stroke();
    }
  } else {
    // o comprido: a criança já tinha visto
    L('#1e1c22', 6, [[0.55, 0.24], [0.55, 0.6], [0.48, 0.92]]);
    L('#1e1c22', 6, [[0.55, 0.6], [0.63, 0.92]]);
    L('#1e1c22', 5, [[0.55, 0.32], [0.38, 0.55], [0.36, 0.9]]);
    L('#1e1c22', 5, [[0.55, 0.32], [0.72, 0.55], [0.75, 0.9]]);
    el(x, w * 0.55, h * 0.17, w * 0.07, h * 0.095, '#1e1c22');
    el(x, w * 0.53, h * 0.16, 3, 4, '#fff');
    el(x, w * 0.575, h * 0.16, 3, 4, '#fff');
    L('#3a5fa0', 3, [[0.18, 0.7], [0.18, 0.85]]);
    x.beginPath();
    x.arc(0.18 * w, 0.64 * h, 9, 0, TAU);
    x.stroke();
  }
}
/** cartaz com desenho e quase sem texto */
export function cartaz(x: X, w: number, h: number, k: 'silencio' | 'maos' | 'corre'): void {
  papel(x, w, h, k === 'silencio' ? '#cfdcd8' : '#e8dcc0');
  if (k === 'silencio') {
    bichoCoelho(x, w * 0.5, h * 0.52, w * 0.27);
    x.strokeStyle = '#e4c4a6';
    x.lineWidth = w * 0.07;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(w * 0.62, h * 0.95);
    x.lineTo(w * 0.51, h * 0.6);
    x.stroke();
    x.fillStyle = '#31505a';
    x.textAlign = 'center';
    x.font = `700 ${h * 0.1}px ${F}`;
    x.fillText(t('ano3.d.shh', 'Shhh…'), w / 2, h * 0.14);
  } else {
    for (let i = 0; i < 4; i++) {
      const a = w * (0.28 + (i % 2) * 0.44),
        b = h * (0.33 + Math.floor(i / 2) * 0.38);
      el(x, a, b, w * 0.17, w * 0.17, '#4b8fa8');
      el(x, a, b, w * 0.1, w * 0.13, '#edc9a8');
      for (let q = 0; q < 4; q++) el(x, a + (q - 1.5) * w * 0.045, b - w * 0.12, w * 0.018, w * 0.055, '#edc9a8');
    }
    x.fillStyle = '#31505a';
    x.textAlign = 'center';
    x.font = `700 ${h * 0.085}px ${F}`;
    x.fillText(t('ano3.d.maos', 'Lave as mãos'), w / 2, h * 0.12);
  }
}
export function mao(x: X, w: number, h: number, c: string): void {
  el(x, w * 0.5, h * 0.72, w * 0.2, h * 0.17, c);
  x.strokeStyle = c;
  x.lineCap = 'round';
  x.lineWidth = w * 0.075;
  for (let i = 0; i < 5; i++) {
    const a = -1.57 + (i - 2.2) * 0.3;
    x.beginPath();
    x.moveTo(w * 0.5 + Math.cos(a) * w * 0.15, h * 0.68 + Math.sin(a) * h * 0.1);
    x.lineTo(w * 0.5 + Math.cos(a) * w * 0.42, h * 0.68 + Math.sin(a) * h * (i === 0 ? 0.34 : 0.62));
    x.stroke();
  }
}
export function base(A: Atlas): void {
  A.add('sombra', 128, 128, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,.8)');
    g.addColorStop(0.55, 'rgba(0,0,0,.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, w);
  });
}
