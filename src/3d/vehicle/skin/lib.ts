/* ============================================================
 *  ADESIVOS — BIBLIOTECA desenhada por nós: tintas, formas, faixas, degradês e texturas (os adesivos ficam em stickers.ts).
 *  Tudo em medidas relativas, então serve em qualquer resolução. Listas numeradas: só crescem no fim.
 * ============================================================ */
import { COLORS, posOf, sizeOf, type Layer } from './data';
import { STICKERS } from './stickers';

type X = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const STICKER_W: number[] = STICKERS.map((s) => s.w ?? 1);

/* ------------------------------ tintas ------------------------------ */
/** tintas especiais: de cima para baixo */
export const INKS: [number, string][][] = [
  [],
  [[0, '#fff3bd'], [0.34, '#f5bf3a'], [0.5, '#a8660c'], [0.53, '#ffe797'], [0.78, '#e3a11f'], [1, '#7d4a06']],
  [[0, '#fbfdff'], [0.4, '#b4c3cf'], [0.5, '#3b4a57'], [0.54, '#eef4f8'], [0.8, '#a7b6c2'], [1, '#5c6b78']],
  [[0, '#fff27a'], [0.45, '#ff9a1f'], [1, '#d01f10']],
  [[0, '#ffffff'], [0.5, '#9be0ff'], [1, '#1d6bd0']],
  [[0, '#ffd447'], [0.5, '#ff5e6b'], [1, '#6630b4']],
];
const mixHex = (a: string, b: string, k: number): string => {
  const q = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => Math.round(q(a, i) + (q(b, i) - q(a, i)) * k).toString(16).padStart(2, '0')).join('');
};
const clear = (c: string): string => c + '00';
/** tinta da camada num quadro w×h (centrado em 0,0; no degradê, a superfície inteira a partir do canto) */
export function shade(x: X, l: Layer, w: number, h: number): string | CanvasGradient {
  const c = COLORS[l.c];
  const d = COLORS[l.d];
  if (l.k === 'deg') {
    const px = posOf(l.x) * w;
    const py = posOf(l.y) * h;
    const a = (l.r / 256) * TAU;
    const k = sizeOf(l.s);
    const len = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) * 0.5 * k;
    const lin = () => x.createLinearGradient(px - Math.cos(a) * len, py - Math.sin(a) * len, px + Math.cos(a) * len, py + Math.sin(a) * len);
    const rad = () => x.createRadialGradient(px, py, 0, px, py, Math.max(w, h) * 0.6 * k);
    const S: [number, string][] = [
      [[0, c], [1, d]],
      [[0, c], [1, clear(c)]],
      [[0, c], [0.5, d], [1, c]],
      [[0, c], [1, d]],
      [[0, clear(c)], [0.35, clear(c)], [1, c]],
      [[0, c], [0.495, c], [0.505, d], [1, d]],
      [[0, c], [0.25, mixHex(c, d, 0.25)], [0.25, mixHex(c, d, 0.45)], [0.5, mixHex(c, d, 0.5)], [0.5, mixHex(c, d, 0.72)], [0.75, mixHex(c, d, 0.76)], [0.75, d], [1, d]],
      [[0, mixHex(c, '#ffffff', 0.55)], [0.42, c], [0.5, mixHex(c, '#000000', 0.45)], [0.55, mixHex(c, '#ffffff', 0.35)], [1, mixHex(c, '#000000', 0.25)]],
    ][l.i] as [number, string][];
    const g = l.i === 3 || l.i === 4 ? rad() : lin();
    for (const [q, z] of S) g.addColorStop(q, z);
    return g;
  }
  if (l.g === 7) {
    const g = x.createLinearGradient(-w / 2, 0, w / 2, 0);
    ['#e8322a', '#ff9322', '#ffe13a', '#3dbb55', '#2b8be0', '#7d45d6'].forEach((q, i, L) => g.addColorStop(i / (L.length - 1), q));
    return g;
  }
  if (l.g === 6) return mixHex(c, '#ffffff', 0.72);
  const S = INKS[l.g];
  if (!S?.length) return c;
  const g = x.createLinearGradient(0, -h / 2, 0, h / 2);
  for (const [q, z] of S) g.addColorStop(q, z);
  return g;
}

/* ------------------------------ formas ------------------------------ */
const star = (n: number, k: number, turn = -Math.PI / 2) => (x: X) => {
  for (let i = 0; i < n * 2; i++) x.lineTo(Math.cos(turn + (i / n) * Math.PI) * (i % 2 ? k : 1), Math.sin(turn + (i / n) * Math.PI) * (i % 2 ? k : 1));
  x.closePath();
};
const poly = (n: number, turn = -Math.PI / 2) => (x: X) => {
  for (let i = 0; i < n; i++) x.lineTo(Math.cos(turn + (i / n) * TAU), Math.sin(turn + (i / n) * TAU));
  x.closePath();
};
const pts = (...p: number[]) => (x: X) => {
  for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]);
  x.closePath();
};
/** quadro de −1 a 1 */
const FIGS: ((x: X) => void)[] = [
  (x) => x.rect(-1, -1, 2, 2),
  (x) => x.roundRect(-1, -1, 2, 2, 0.38),
  (x) => x.arc(0, 0, 1, 0, TAU),
  poly(3),
  poly(4),
  poly(6, 0),
  star(5, 0.42),
  star(4, 0.24),
  star(12, 0.76),
  (x) => {
    x.moveTo(0, 0.95);
    x.bezierCurveTo(-0.5, 0.5, -1, 0.15, -1, -0.38);
    x.bezierCurveTo(-1, -1.02, -0.2, -1.05, 0, -0.45);
    x.bezierCurveTo(0.2, -1.05, 1, -1.02, 1, -0.38);
    x.bezierCurveTo(1, 0.15, 0.5, 0.5, 0, 0.95);
  },
  pts(0.18, -1, -0.62, 0.14, -0.08, 0.14, -0.22, 1, 0.62, -0.22, 0.08, -0.22),
  pts(-1, -0.36, 0.2, -0.36, 0.2, -0.84, 1, 0, 0.2, 0.84, 0.2, 0.36, -1, 0.36),
  pts(-1, -0.9, -0.35, -0.9, 0.35, 0, -0.35, 0.9, -1, 0.9, -0.3, 0),
  (x) => {
    x.moveTo(-0.85, -0.78);
    x.quadraticCurveTo(-0.4, -0.7, 0, -1);
    x.quadraticCurveTo(0.4, -0.7, 0.85, -0.78);
    x.bezierCurveTo(1, 0.1, 0.6, 0.72, 0, 1);
    x.bezierCurveTo(-0.6, 0.72, -1, 0.1, -0.85, -0.78);
  },
  (x) => {
    x.moveTo(0, -1);
    x.bezierCurveTo(0.2, -0.45, 0.7, -0.1, 0.7, 0.3);
    x.arc(0, 0.3, 0.7, 0, Math.PI);
    x.bezierCurveTo(-0.7, -0.1, -0.2, -0.45, 0, -1);
    x.closePath();
  },
  (x) => {
    x.arc(0, 0, 1, 0, TAU);
    x.moveTo(0.68, 0);
    x.arc(0, 0, 0.68, 0, TAU, true);
  },
  (x) => {
    x.arc(0, 0, 1, 0.6, TAU - 0.6);
    x.arc(0.42, 0, 0.695, -0.949, 0.949, true);
    x.closePath();
  },
  // fita com pontas
  pts(-1, -0.42, 1, -0.42, 0.78, 0, 1, 0.42, -1, 0.42, -0.78, 0),
  // placa de estrada
  (x) => {
    x.moveTo(-0.7, -0.95);
    x.lineTo(0.7, -0.95);
    x.quadraticCurveTo(0.72, -0.7, 0.92, -0.62);
    x.bezierCurveTo(0.6, 0.0, 1.05, 0.62, 0, 1);
    x.bezierCurveTo(-1.05, 0.62, -0.6, 0.0, -0.92, -0.62);
    x.quadraticCurveTo(-0.72, -0.7, -0.7, -0.95);
  },
  // chama
  (x) => {
    x.moveTo(-0.05, 1);
    x.bezierCurveTo(-0.75, 0.95, -0.86, 0.3, -0.5, -0.12);
    x.bezierCurveTo(-0.44, 0.12, -0.34, 0.2, -0.2, 0.24);
    x.bezierCurveTo(-0.42, -0.3, 0.02, -0.55, 0.0, -1);
    x.bezierCurveTo(0.45, -0.7, 0.42, -0.3, 0.44, -0.08);
    x.bezierCurveTo(0.54, -0.14, 0.58, -0.24, 0.58, -0.36);
    x.bezierCurveTo(0.95, 0.2, 0.86, 0.95, -0.05, 1);
  },
];
export const FIG_N = FIGS.length;
export function figure(x: X, l: Layer, h: number): void {
  const k = h / 2;
  x.save();
  x.scale(k, k);
  x.beginPath();
  FIGS[l.i]?.(x);
  x.closePath();
  x.restore();
  if (l.e) {
    x.strokeStyle = COLORS[l.d];
    x.lineWidth = l.e * 0.05 * h;
    x.lineJoin = 'round';
    x.stroke();
  }
  x.fillStyle = shade(x, l, h, h);
  if (l.g === 6) glow(x, COLORS[l.c], h);
  x.fill('evenodd');
}
const glow = (x: X, c: string, h: number) => {
  x.shadowColor = c;
  x.shadowBlur = h * 0.18;
};

/* ------------------------------ faixas ------------------------------ */
type Band = (x: X, W: number, h: number, l: Layer) => void;
const bar = (x: X, W: number, y: number, h: number) => x.rect(-W / 2, y - h / 2, W, h);
const each = (W: number, step: number, fn: (cx: number, i: number) => void) => {
  const n = Math.max(1, Math.round(W / step));
  for (let i = 0; i < n; i++) fn(-W / 2 + ((i + 0.5) / n) * W, i);
};
/** cada uma desenha o traçado; a cor vem depois. As que usam a segunda cor pintam sozinhas */
const BANDS: Band[] = [
  (x, W, h) => bar(x, W, 0, h),
  (x, W, h) => (bar(x, W, -h * 0.14, h * 0.72), bar(x, W, h * 0.42, h * 0.14)),
  (x, W, h) => (bar(x, W, -h * 0.4, h * 0.2), bar(x, W, 0, h * 0.34), bar(x, W, h * 0.4, h * 0.2)),
  (x, W, h) => each(W, h / 3, (cx, i) => {
    const w = W / Math.max(1, Math.round(W / (h / 3)));
    for (let j = 0; j < 3; j++) if ((i + j) % 2) x.rect(cx - w / 2, -h / 2 + (j * h) / 3, w * 1.01, h / 3);
  }),
  (x, W, h) => each(W, h, (cx) => {
    const w = W / Math.max(1, Math.round(W / h));
    x.moveTo(cx - w / 2, h / 2);
    x.lineTo(cx, h / 2);
    x.lineTo(cx + w / 2, -h / 2);
    x.lineTo(cx, -h / 2);
    x.closePath();
  }),
  // onda
  (x, W, h) => {
    const n = Math.max(1, Math.round(W / (h * 3)));
    const y = (t: number, s: number) => Math.sin(t * n * TAU) * h * 0.22 + s * h * 0.26 * (0.65 + 0.35 * Math.cos(t * n * TAU + 0.6));
    for (let i = 0; i <= 120; i++) x.lineTo(-W / 2 + (i / 120) * W, y(i / 120, -1));
    for (let i = 120; i >= 0; i--) x.lineTo(-W / 2 + (i / 120) * W, y(i / 120, 1));
    x.closePath();
  },
  // chamas correndo para trás: línguas longas e curtas, deitadas pelo vento
  (x, W, h) => {
    const r = rng(77);
    const n = Math.max(4, Math.round(W / (h * 0.8)) & ~1);
    const s = W / n;
    x.moveTo(-W / 2, h / 2);
    x.lineTo(-W / 2, h * 0.16);
    for (let i = 0; i < n; i++) {
      const a = -W / 2 + i * s;
      const top = i % 2 ? -0.16 - r() * 0.1 : -0.42 - r() * 0.08;
      const lean = i % 2 ? 1.05 : 1.75;
      // sobe curvando e termina em ponta, volta por baixo até o vão
      x.bezierCurveTo(a + s * 0.12, h * -0.08, a + s * 0.5, h * (top + 0.1), a + s * lean, h * top);
      x.bezierCurveTo(a + s * (lean - 0.42), h * (top + 0.16), a + s * 0.74, h * 0.06, a + s, h * (0.2 + r() * 0.08));
    }
    x.lineTo(W / 2, h / 2);
    x.closePath();
  },
  // pincelada
  (x, W, h) => {
    const r = rng(31);
    const top: number[][] = [];
    const bot: number[][] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const e = Math.min(1, t * 9, (1 - t) * 5);
      top.push([-W / 2 + t * W, (-0.34 - 0.1 * r()) * h * e - (1 - e) * r() * h * 0.2]);
      bot.push([-W / 2 + t * W, (0.34 + 0.1 * r()) * h * e + (1 - e) * r() * h * 0.2]);
    }
    for (const [a, b] of [...top, ...bot.reverse()]) x.lineTo(a, b);
    x.closePath();
    for (let i = 0; i < 9; i++) {
      const a = -W / 2 + W * (0.45 + r() * 0.4);
      const b = (r() - 0.5) * h * 0.62;
      const w = W * (0.08 + r() * 0.16);
      x.moveTo(a, b);
      x.quadraticCurveTo(a + w / 2, b + h * 0.035, a + w, b);
      x.quadraticCurveTo(a + w / 2, b - h * 0.02, a, b);
    }
  },
  // dentes
  (x, W, h) => {
    x.moveTo(-W / 2, -h / 2);
    x.lineTo(W / 2, -h / 2);
    x.lineTo(W / 2, 0);
    const n = Math.max(2, Math.round(W / (h * 0.6)));
    for (let i = n - 1; i >= 0; i--) {
      x.lineTo(-W / 2 + ((i + 0.5) / n) * W, h / 2);
      x.lineTo(-W / 2 + (i / n) * W, 0);
    }
    x.closePath();
  },
  // corda
  (x, W, h) => each(W, h * 0.62, (cx) => {
    const w = W / Math.max(1, Math.round(W / (h * 0.62)));
    x.moveTo(cx - w * 0.62, h * 0.42);
    x.bezierCurveTo(cx - w * 0.1, h * 0.5, cx + w * 0.0, -h * 0.5, cx + w * 0.62, -h * 0.42);
    x.bezierCurveTo(cx + w * 0.72, h * 0.1, cx + w * 0.3, h * 0.46, cx - w * 0.62, h * 0.42);
  }),
  // filete de carroceria: volutas em par com gota no meio
  (x, W, h) => each(W, h * 2.6, (cx, i) => {
    const w = (W / Math.max(1, Math.round(W / (h * 2.6)))) * 0.5;
    for (const s of [1, -1]) {
      x.moveTo(cx, h * 0.3);
      x.bezierCurveTo(cx + s * w * 0.3, h * 0.52, cx + s * w * 0.95, h * 0.3, cx + s * w * 0.92, -h * 0.12);
      x.bezierCurveTo(cx + s * w * 0.9, -h * 0.46, cx + s * w * 0.5, -h * 0.44, cx + s * w * 0.5, -h * 0.14);
      x.bezierCurveTo(cx + s * w * 0.5, h * 0.04, cx + s * w * 0.72, h * 0.04, cx + s * w * 0.72, -h * 0.1);
      x.bezierCurveTo(cx + s * w * 0.66, -h * 0.02, cx + s * w * 0.58, -h * 0.06, cx + s * w * 0.6, -h * 0.16);
      x.bezierCurveTo(cx + s * w * 0.62, -h * 0.32, cx + s * w * 0.82, -h * 0.3, cx + s * w * 0.82, -h * 0.08);
      x.bezierCurveTo(cx + s * w * 0.8, h * 0.2, cx + s * w * 0.3, h * 0.36, cx, h * 0.18);
      x.closePath();
      // folha
      x.moveTo(cx + s * w * 0.12, h * 0.12);
      x.bezierCurveTo(cx + s * w * 0.14, -h * 0.12, cx + s * w * 0.3, -h * 0.2, cx + s * w * 0.4, -h * 0.4);
      x.bezierCurveTo(cx + s * w * 0.44, -h * 0.1, cx + s * w * 0.34, h * 0.1, cx + s * w * 0.12, h * 0.12);
    }
    x.moveTo(cx, -h * 0.46);
    x.bezierCurveTo(cx + w * 0.12, -h * 0.2, cx + w * 0.1, 0, cx, h * 0.06);
    x.bezierCurveTo(cx - w * 0.1, 0, cx - w * 0.12, -h * 0.2, cx, -h * 0.46);
    void i;
  }),
  (x, W, h) => each(W, h * 1.25, (cx) => {
    x.save();
    x.translate(cx, h * 0.03);
    x.scale(h * 0.5, h * 0.5);
    x.moveTo(0, -1);
    star(5, 0.42)(x);
    x.restore();
  }),
  // segmentos
  (x, W, h) => {
    const n = Math.max(3, Math.round(W / (h * 3)) | 1);
    for (let i = 0; i < n; i += 2) x.rect(-W / 2 + (i / n) * W, -h / 2, W / n, h);
  },
  // marca de pneu
  (x, W, h) => {
    for (const y of [-0.36, 0.36]) each(W, h * 0.3, (cx) => {
      const w = (W / Math.max(1, Math.round(W / (h * 0.3)))) * 0.62;
      x.moveTo(cx - w * 0.5, y * h - h * 0.13);
      x.lineTo(cx + w * 0.5, y * h - h * 0.13);
      x.lineTo(cx + w * 0.9, y * h + h * 0.13);
      x.lineTo(cx - w * 0.1, y * h + h * 0.13);
      x.closePath();
    });
    each(W, h * 0.36, (cx) => {
      const w = (W / Math.max(1, Math.round(W / (h * 0.36)))) * 0.6;
      x.moveTo(cx - w * 0.7, h * 0.17);
      x.lineTo(cx, -h * 0.17);
      x.lineTo(cx + w * 0.7, h * 0.17);
      x.lineTo(cx + w * 0.34, h * 0.17);
      x.lineTo(cx, 0);
      x.lineTo(cx - w * 0.34, h * 0.17);
      x.closePath();
    });
  },
  // serra ao longe
  (x, W, h) => {
    const r = rng(9);
    x.moveTo(-W / 2, h / 2);
    let y = -0.05;
    const n = Math.max(6, Math.round(W / (h * 0.42)));
    for (let i = 0; i <= n; i++) {
      x.lineTo(-W / 2 + (i / n) * W, h * y);
      y = i % 2 ? 0.02 + r() * 0.24 : -0.5 + r() * 0.34;
    }
    x.lineTo(W / 2, h / 2);
    x.closePath();
  },
  // tinta escorrendo
  (x, W, h) => {
    const r = rng(45);
    x.moveTo(-W / 2, -h / 2);
    x.lineTo(W / 2, -h / 2);
    const n = Math.max(3, Math.round(W / (h * 0.42)));
    const s = W / n;
    x.lineTo(W / 2, -h * 0.2);
    for (let i = n - 1; i >= 0; i--) {
      const a = -W / 2 + i * s;
      const d = h * (0.0 + r() * 0.42);
      const w = s * (0.2 + r() * 0.12);
      const m = a + s * 0.5;
      x.bezierCurveTo(m + w * 1.5, -h * 0.2, m + w, -h * 0.16, m + w, d - w);
      x.bezierCurveTo(m + w * 1.1, d + w * 0.7, m - w * 1.1, d + w * 0.7, m - w, d - w);
      x.bezierCurveTo(m - w, -h * 0.16, m - w * 1.5, -h * 0.2, a, -h * 0.2);
    }
    x.closePath();
  },
];
export const BAND_N = BANDS.length;
/** com fundo da segunda cor (quadriculada, zebrada, segmentos) */
const FULL = new Set([3, 4, 12]);
export function band(x: X, l: Layer, W: number, h: number): void {
  if (FULL.has(l.i)) {
    x.fillStyle = COLORS[l.d];
    x.fillRect(-W / 2, -h / 2, W, h);
  }
  x.beginPath();
  BANDS[l.i]?.(x, W, h, l);
  if (l.e && !FULL.has(l.i)) {
    x.strokeStyle = COLORS[l.d];
    x.lineWidth = l.e * 0.05 * h;
    x.lineJoin = 'round';
    x.stroke();
  }
  x.fillStyle = shade(x, l, W, h);
  if (l.g === 6) glow(x, COLORS[l.c], h);
  x.fill();
}

/* ------------------------------ texturas ------------------------------ */
const T = 512;
type Tile = (x: X, c: string, d: string, r: () => number) => void;
/** desenha também nas bordas opostas: o ladrilho nunca mostra emenda */
const wrap = (x: X, px: number, py: number, m: number, fn: () => void) => {
  for (const a of [-T, 0, T]) for (const b of [-T, 0, T]) {
    if (px + a < -m || px + a > T + m || py + b < -m || py + b > T + m) continue;
    x.save();
    x.translate(px + a, py + b);
    fn();
    x.restore();
  }
};
const blob = (x: X, r: () => number, R: number, n = 9, v = 0.3) => {
  const k = Array.from({ length: n }, () => 1 - v + r() * v * 2);
  x.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = (j: number) => {
      const a = (j / n) * TAU;
      return [Math.cos(a) * R * k[j % n], Math.sin(a) * R * k[j % n] * 0.72];
    };
    const [ax, ay] = p(i);
    const [bx, by] = p(i + 1);
    if (!i) x.moveTo((ax + bx) / 2, (ay + by) / 2);
    else x.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
  }
};
const noise = (x: X, r: () => number, n: number, col: string, a: number, s = 2) => {
  x.fillStyle = col;
  for (let i = 0; i < n; i++) {
    x.globalAlpha = a * r();
    x.fillRect(r() * T, r() * T, s, s);
  }
  x.globalAlpha = 1;
};
const TILES: Tile[] = [
  () => {},
  (x, _c, d) => {
    x.fillStyle = d;
    for (let i = -4; i < 4; i++) {
      x.beginPath();
      pts(i * 128, T, i * 128 + 64, T, i * 128 + 64 + T, 0, i * 128 + T, 0)(x);
      x.fill();
    }
  },
  (x, _c, d) => {
    x.fillStyle = d;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) x.fillRect(i * 128, j * 128, 128, 128);
  },
  // fibra trançada
  (x, c, d) => {
    const q = 32;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
      const up = ((i + j) & 3) < 2;
      const g = up ? x.createLinearGradient(0, j * q, 0, j * q + q) : x.createLinearGradient(i * q, 0, i * q + q, 0);
      g.addColorStop(0, mixHex(c, '#000000', 0.3));
      g.addColorStop(0.5, up ? mixHex(c, d, 0.5) : mixHex(c, d, 0.18));
      g.addColorStop(1, mixHex(c, '#000000', 0.3));
      x.fillStyle = g;
      x.fillRect(i * q, j * q, q, q);
    }
  },
  // tábuas de carroceria
  (x, c, d, r) => {
    for (let j = 0; j < 4; j++) {
      x.save();
      x.beginPath();
      x.rect(0, j * 128, T, 128);
      x.clip();
      x.fillStyle = mixHex(c, d, r() * 0.25);
      x.fillRect(0, j * 128, T, 128);
      for (let i = 0; i < 26; i++) {
        const y = j * 128 + r() * 128;
        const a = 3 + r() * 7;
        const p = r() * TAU;
        x.strokeStyle = mixHex(c, d, 0.35 + r() * 0.5);
        x.globalAlpha = 0.25 + r() * 0.4;
        x.lineWidth = 1 + r() * 2.5;
        x.beginPath();
        for (let k = 0; k <= 32; k++) x.lineTo((k / 32) * T, y + Math.sin((k / 32) * TAU + p) * a + Math.sin((k / 32) * TAU * 3 + p) * a * 0.3);
        x.stroke();
      }
      x.globalAlpha = 1;
      const kx = 60 + r() * 390;
      const ky = j * 128 + 40 + r() * 48;
      for (let k = 4; k > 0; k--) {
        x.fillStyle = mixHex(c, d, k % 2 ? 0.95 : 0.55);
        x.beginPath();
        x.ellipse(kx, ky, k * 5.5, k * 3.6, 0, 0, TAU);
        x.fill();
      }
      x.fillStyle = 'rgba(0,0,0,.5)';
      x.fillRect(0, j * 128, T, 5);
      x.fillStyle = 'rgba(255,255,255,.16)';
      x.fillRect(0, j * 128 + 5, T, 3);
      x.restore();
    }
  },
  // chapa antiderrapante
  (x, c) => {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      x.save();
      x.translate(i * 64 + 32, j * 64 + 32);
      x.rotate((i + j) % 2 ? 0.785 : -0.785);
      for (const [o, q] of [[3, mixHex(c, '#000000', 0.5)], [-2, mixHex(c, '#ffffff', 0.55)], [0, mixHex(c, '#ffffff', 0.16)]] as const) {
        x.fillStyle = q;
        x.beginPath();
        x.ellipse(o * 0.7, o, 27, 7, 0, 0, TAU);
        x.fill();
      }
      x.restore();
    }
  },
  // camuflagem
  (x, c, d, r) => {
    for (const [q, n, R] of [[mixHex(c, d, 0.5), 9, 74], [d, 8, 62], [mixHex(d, '#000000', 0.35), 7, 44], [mixHex(c, '#ffffff', 0.18), 6, 36]] as const)
      for (let i = 0; i < n; i++) {
        const s = Math.floor(r() * 1e6) + 1;
        const a = r() * 3;
        x.fillStyle = q;
        wrap(x, r() * T, r() * T, 120, () => {
          x.rotate(a);
          blob(x, rng(s), R, 8, 0.42);
          x.fill();
        });
      }
  },
  // lona com costura e dobras
  (x, _c, d, r) => {
    for (let i = 0; i < 256; i++) {
      x.globalAlpha = 0.1;
      x.fillStyle = i % 2 ? '#000' : '#fff';
      x.fillRect(i * 2, 0, 1, T);
      x.fillRect(0, i * 2, T, 1);
    }
    for (let i = 0; i < 7; i++) {
      const p = r() * T;
      const g = x.createLinearGradient(p - 40, 0, p + 40, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.45, 'rgba(0,0,0,.9)');
      g.addColorStop(0.55, 'rgba(255,255,255,.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.globalAlpha = 0.16;
      x.fillStyle = g;
      x.fillRect(p - 40, 0, 80, T);
    }
    x.globalAlpha = 1;
    x.fillStyle = 'rgba(0,0,0,.22)';
    x.fillRect(0, 246, T, 20);
    x.strokeStyle = d;
    x.lineWidth = 3;
    x.setLineDash([11, 5]);
    for (const y of [251, 261]) {
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(T, y);
      x.stroke();
    }
    x.setLineDash([]);
  },
  // colmeia
  (x, c, d) => {
    const R = T / 8 / Math.sqrt(3) * 2;
    void c;
    x.strokeStyle = d;
    x.lineWidth = 9;
    const hy = T / 10;
    for (let j = -1; j < 11; j++) for (let i = -1; i < 9; i++) {
      x.save();
      x.translate(i * (T / 8) + (j & 1 ? T / 16 : 0), j * hy);
      x.beginPath();
      for (let k = 0; k < 6; k++) x.lineTo(Math.sin((k / 6) * TAU) * R * 0.5, Math.cos((k / 6) * TAU) * hy * 0.667);
      x.closePath();
      x.stroke();
      x.restore();
    }
  },
  // escamas
  (x, c, d) => {
    for (let j = -1; j <= 8; j++) for (let i = -1; i <= 4; i++) {
      const cx = i * 128 + (j & 1 ? 64 : 0);
      const cy = j * 64;
      const g = x.createRadialGradient(cx, cy - 20, 6, cx, cy, 72);
      g.addColorStop(0, mixHex(c, d, 0.05));
      g.addColorStop(0.8, mixHex(c, d, 0.7));
      g.addColorStop(0.88, mixHex(d, '#000000', 0.4));
      g.addColorStop(1, mixHex(d, '#000000', 0.4));
      x.fillStyle = g;
      x.beginPath();
      x.arc(cx, cy, 68, 0, Math.PI);
      x.fill();
    }
  },
  // metal escovado
  (x, c, _d, r) => {
    for (let i = 0; i < 1500; i++) {
      x.globalAlpha = 0.05 + r() * 0.1;
      x.fillStyle = r() < 0.5 ? '#000' : '#fff';
      const y = Math.floor(r() * T);
      const a = r() * T;
      const w = 60 + r() * 300;
      x.fillRect(a, y, w, 1.3);
      if (a + w > T) x.fillRect(a - T, y, w, 1.3);
    }
    x.globalAlpha = 1;
    void c;
  },
  // barro espirrado
  (x, _c, d, r) => {
    for (let i = 0; i < 150; i++) {
      const R = 2 + r() ** 5 * 42;
      const s = Math.floor(r() * 1e6) + 1;
      x.fillStyle = mixHex(d, '#000000', r() * 0.3);
      x.globalAlpha = 0.75 + r() * 0.25;
      wrap(x, r() * T, r() * T, 60, () => {
        blob(x, rng(s), R, 9, 0.22);
        x.fill();
      });
    }
    noise(x, r, 1400, d, 0.8, 2.4);
  },
  // ladrilho hidráulico
  (x, c, d) => {
    for (const [px, py] of [[128, 128], [384, 128], [128, 384], [384, 384]]) {
      x.save();
      x.translate(px, py);
      for (let k = 0; k < 4; k++) {
        x.rotate(Math.PI / 2);
        x.fillStyle = d;
        x.beginPath();
        x.moveTo(0, 0);
        x.bezierCurveTo(60, -26, 78, -78, 128, -128);
        x.bezierCurveTo(78, -78, 26, -60, 0, 0);
        x.fill();
        x.beginPath();
        x.moveTo(128, -40);
        x.quadraticCurveTo(76, 0, 128, 40);
        x.closePath();
        x.fill();
        x.strokeStyle = mixHex(c, d, 0.55);
        x.lineWidth = 7;
        x.beginPath();
        x.arc(128, -128, 74, Math.PI / 2, Math.PI);
        x.stroke();
      }
      x.fillStyle = mixHex(c, d, 0.55);
      x.beginPath();
      x.arc(0, 0, 20, 0, TAU);
      x.fill();
      x.fillStyle = c;
      x.beginPath();
      x.arc(0, 0, 9, 0, TAU);
      x.fill();
      x.restore();
    }
    x.strokeStyle = 'rgba(0,0,0,.28)';
    x.lineWidth = 3;
    for (const p of [0, 256, 512]) {
      x.strokeRect(p, -2, 0, T + 4);
      x.strokeRect(-2, p, T + 4, 0);
    }
  },
  // curvas de nível
  (x, _c, d) => {
    x.strokeStyle = d;
    x.lineWidth = 3.5;
    const f = (u: number, v: number) => Math.sin(u * TAU + Math.sin(v * TAU) * 1.4) + Math.cos(v * TAU * 2 + Math.sin(u * TAU) * 1.2) * 0.7 + Math.sin((u + v) * TAU * 2) * 0.35;
    const n = 64;
    const q = T / n;
    x.beginPath();
    for (let lv = -1.6; lv <= 1.7; lv += 0.27)
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = [f(i / n, j / n), f((i + 1) / n, j / n), f((i + 1) / n, (j + 1) / n), f(i / n, (j + 1) / n)].map((k) => k - lv);
        const e: number[][] = [];
        const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        for (let k = 0; k < 4; k++) {
          const b = (k + 1) & 3;
          if (v[k] * v[b] < 0) {
            const t = v[k] / (v[k] - v[b]);
            e.push([(P[k][0] + (P[b][0] - P[k][0]) * t) * q, (P[k][1] + (P[b][1] - P[k][1]) * t) * q]);
          }
        }
        for (let k = 0; k + 1 < e.length; k += 2) {
          x.moveTo(e[k][0], e[k][1]);
          x.lineTo(e[k + 1][0], e[k + 1][1]);
        }
      }
    x.stroke();
  },
  // estrelas
  (x, _c, d) => {
    x.fillStyle = d;
    for (const [px, py, s] of [[128, 128, 62], [384, 384, 62], [384, 128, 30], [128, 384, 30]]) {
      x.save();
      x.translate(px, py);
      x.scale(s, s);
      x.beginPath();
      star(5, 0.42)(x);
      x.fill();
      x.restore();
    }
  },
  // ferrugem
  (x, c, d, r) => {
    for (const [q, n, R] of [[mixHex(c, d, 0.6), 16, 70], [d, 22, 40], [mixHex(d, '#000000', 0.4), 40, 16], [mixHex(d, '#ffb060', 0.35), 40, 11]] as const)
      for (let i = 0; i < n; i++) {
        const s = Math.floor(r() * 1e6) + 1;
        x.globalAlpha = 0.45 + r() * 0.4;
        x.fillStyle = q;
        const k = R * (0.4 + r() * 0.8);
        wrap(x, r() * T, r() * T, 110, () => {
          blob(x, rng(s), k, 11, 0.3);
          x.fill();
        });
      }
    noise(x, r, 5000, mixHex(d, '#000000', 0.5), 0.6, 2.2);
    noise(x, r, 2500, mixHex(d, '#ffc080', 0.5), 0.6, 2);
  },
];
export const TILE_N = TILES.length;
const tiles = new Map<string, HTMLCanvasElement>();
/** as que deixam ver o que está embaixo (só a segunda cor é pintada) */
const OVER = new Set([11, 14]);
export function texture(x: X, l: Layer, W: number, H: number): void {
  const c = COLORS[l.c];
  if (!l.i) {
    x.fillStyle = c;
    x.fillRect(0, 0, W, H);
    return;
  }
  const key = `${l.i}|${l.c}|${l.d}`;
  let q = tiles.get(key);
  if (!q) {
    q = document.createElement('canvas');
    q.width = q.height = T;
    const y = q.getContext('2d')!;
    if (!OVER.has(l.i)) {
      y.fillStyle = c;
      y.fillRect(0, 0, T, T);
    }
    TILES[l.i]?.(y, c, COLORS[l.d], rng(1234 + l.i * 77));
    if (tiles.size > 10) tiles.delete(tiles.keys().next().value!);
    tiles.set(key, q);
  }
  const p = x.createPattern(q, 'repeat')!;
  const k = (sizeOf(l.s) * H) / T;
  p.setTransform(new DOMMatrix().translate(posOf(l.x) * W, posOf(l.y) * H).rotate((l.r / 256) * 360).scale(l.m & 1 ? -k : k, k));
  x.fillStyle = p;
  x.fillRect(0, 0, W, H);
}
export const dropTiles = (): void => tiles.clear();

/* ------------------------------ adesivos ------------------------------ */
export function sticker(x: X, l: Layer, h: number): void {
  const s = STICKERS[l.i];
  if (!s) return;
  const k = h / 100;
  x.scale(k, k);
  x.lineJoin = x.lineCap = 'round';
  const P = (s.ops as { c: string; p: string | Path2D; w?: number }[]).map((o) => ({ ...o, p: typeof o.p === 'string' ? (o.p = new Path2D(o.p)) : o.p }));
  if (l.e) {
    x.strokeStyle = x.fillStyle = COLORS[l.d];
    for (const o of P) {
      x.lineWidth = (o.w ?? 0) + l.e * 2.6;
      x.stroke(o.p);
    }
  }
  const main = l.g ? shade(x, l, 100 * (s.w ?? 1), 100) : COLORS[l.c];
  for (const o of P) {
    const q = o.c === 'c' ? main : o.c === 'c-' ? mixHex(COLORS[l.c], '#000000', 0.35) : o.c === 'c+' ? mixHex(COLORS[l.c], '#ffffff', 0.4) : o.c;
    if (o.w) {
      x.strokeStyle = q;
      x.lineWidth = o.w;
      x.stroke(o.p);
    } else {
      x.fillStyle = q;
      x.fill(o.p, 'evenodd');
    }
  }
}
