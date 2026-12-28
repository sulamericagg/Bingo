/* ============================================================
 *  MINIJOGOS — pincéis compartilhados (Canvas 2D).
 *  Estilo do Bloop World: formas gordinhas, contorno roxo-escuro,
 *  cores vivas, brilho em cima e sombra embaixo.
 * ============================================================ */
import type { Pt, Theme } from './types';

export const INK = '#2a0b5c';
export const TAU = Math.PI * 2;
/** cores vivas e bem diferentes entre si (também para daltônicos: cada uma tem um símbolo) */
export const PAL = ['#ff4f6a', '#3a8aff', '#3ec05a', '#ffcf2e', '#b06aff', '#ff8a2a', '#2ed0c8', '#ff7ad0'];
export const SYMS = ['circle', 'star', 'heart', 'tri', 'square', 'moon', 'drop', 'diamond', 'bolt', 'leaf', 'cross', 'flower'] as const;
export type Sym = (typeof SYMS)[number];

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
export const ease = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
/** diferença de ângulo em −π..π */
export const angd = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** clareia (k>0) ou escurece (k<0) uma cor #rgb / #rrggbb */
export function shade(col: string, k: number): string {
  // aceita #rgb e #rrggbb; qualquer outra cor (rgba(), nomes) volta como veio
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(col)?.[1];
  if (!h) return col;
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  const f = (v: number) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + q, y);
  g.arcTo(x + w, y, x + w, y + h, q);
  g.arcTo(x + w, y + h, x, y + h, q);
  g.arcTo(x, y + h, x, y, q);
  g.arcTo(x, y, x + w, y, q);
  g.closePath();
}

/** peça gordinha (botão 3D): corpo com degradê, borda escura, "pé" embaixo e brilho em cima */
export function tile(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, o: { r?: number; press?: number; glow?: string; flat?: boolean } = {}): void {
  const r = o.r ?? Math.min(w, h) * 0.22;
  const d = o.flat ? 0 : Math.max(3, Math.min(w, h) * 0.09) * (1 - (o.press ?? 0));
  if (o.glow) {
    g.save();
    g.shadowColor = o.glow;
    g.shadowBlur = 26;
    g.fillStyle = o.glow;
    rr(g, x, y, w, h, r);
    g.fill();
    g.restore();
  }
  g.fillStyle = shade(col, -0.42);
  rr(g, x, y + d, w, h, r);
  g.fill();
  const gr = g.createLinearGradient(0, y - d, 0, y + h);
  gr.addColorStop(0, shade(col, 0.28));
  gr.addColorStop(1, col);
  g.fillStyle = gr;
  rr(g, x, y - (o.flat ? 0 : 0), w, h, r);
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = INK;
  rr(g, x, y, w, h + d, r);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.32)';
  rr(g, x + w * 0.12, y + h * 0.09, w * 0.76, h * 0.2, r * 0.6);
  g.fill();
}

/** bolinha brilhante */
export function ball(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, line = 3.5): void {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, shade(col, 0.55));
  gr.addColorStop(0.55, col);
  gr.addColorStop(1, shade(col, -0.3));
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,.6)';
  g.beginPath();
  g.ellipse(x - r * 0.32, y - r * 0.42, r * 0.22, r * 0.13, -0.6, 0, TAU);
  g.fill();
}

/** caminho de um símbolo centrado em (0,0) com "raio" r */
export function symPath(g: CanvasRenderingContext2D, k: Sym, r: number): void {
  g.beginPath();
  switch (k) {
    case 'circle':
      g.arc(0, 0, r * 0.92, 0, TAU);
      break;
    case 'square':
      rr(g, -r * 0.82, -r * 0.82, r * 1.64, r * 1.64, r * 0.22);
      break;
    case 'tri':
      g.moveTo(0, -r);
      g.lineTo(r * 0.98, r * 0.78);
      g.lineTo(-r * 0.98, r * 0.78);
      g.closePath();
      break;
    case 'diamond':
      g.moveTo(0, -r * 1.05);
      g.lineTo(r * 0.8, 0);
      g.lineTo(0, r * 1.05);
      g.lineTo(-r * 0.8, 0);
      g.closePath();
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const q = i % 2 ? r * 0.48 : r * 1.05;
        g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      g.closePath();
      break;
    case 'heart':
      g.moveTo(0, r * 0.95);
      g.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.75, -r * 1.15, 0, -r * 0.42);
      g.bezierCurveTo(r * 0.75, -r * 1.15, r * 1.5, -r * 0.1, 0, r * 0.95);
      break;
    case 'moon':
      g.arc(0, 0, r * 0.95, 0.55, TAU - 0.55);
      g.quadraticCurveTo(r * 0.1, 0, Math.cos(0.55) * r * 0.95, Math.sin(0.55) * r * 0.95);
      g.closePath();
      break;
    case 'drop':
      g.moveTo(0, -r * 1.05);
      g.bezierCurveTo(r * 0.3, -r * 0.4, r * 0.85, 0, r * 0.85, r * 0.32);
      g.arc(0, r * 0.32, r * 0.85, 0, Math.PI);
      g.bezierCurveTo(-r * 0.85, 0, -r * 0.3, -r * 0.4, 0, -r * 1.05);
      break;
    case 'bolt':
      g.moveTo(r * 0.25, -r * 1.05);
      g.lineTo(-r * 0.7, r * 0.15);
      g.lineTo(-r * 0.05, r * 0.15);
      g.lineTo(-r * 0.3, r * 1.05);
      g.lineTo(r * 0.7, -r * 0.2);
      g.lineTo(r * 0.05, -r * 0.2);
      g.closePath();
      break;
    case 'leaf':
      g.moveTo(-r * 0.85, r * 0.85);
      g.quadraticCurveTo(-r * 0.95, -r * 0.85, r * 0.9, -r * 0.9);
      g.quadraticCurveTo(r * 0.85, r * 0.95, -r * 0.85, r * 0.85);
      break;
    case 'cross':
      rr(g, -r * 0.32, -r, r * 0.64, r * 2, r * 0.2);
      rr(g, -r, -r * 0.32, r * 2, r * 0.64, r * 0.2);
      break;
    case 'flower':
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        g.moveTo(Math.cos(a) * r * 0.55 + r * 0.42, Math.sin(a) * r * 0.55);
        g.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.42, 0, TAU);
      }
      break;
  }
}
/** símbolo cheio com contorno */
export function sym(g: CanvasRenderingContext2D, k: Sym, x: number, y: number, r: number, col: string, o: { line?: number; rot?: number; hole?: boolean } = {}): void {
  g.save();
  g.translate(x, y);
  if (o.rot) g.rotate(o.rot);
  g.lineJoin = 'round';
  if (o.hole) {
    // buraco: sombra interna (para "encaixe aqui")
    symPath(g, k, r);
    g.fillStyle = 'rgba(20,6,50,.55)';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.setLineDash([7, 6]);
    g.stroke();
    g.restore();
    return;
  }
  symPath(g, k, r);
  const gr = g.createLinearGradient(0, -r, 0, r);
  gr.addColorStop(0, shade(col, 0.35));
  gr.addColorStop(1, shade(col, -0.12));
  g.fillStyle = gr;
  g.fill();
  if (o.line !== 0) {
    g.lineWidth = o.line ?? Math.max(2.5, r * 0.13);
    g.strokeStyle = INK;
    g.stroke();
  }
  if (k === 'flower') {
    g.beginPath();
    g.arc(0, 0, r * 0.34, 0, TAU);
    g.fillStyle = '#fff36b';
    g.fill();
    g.lineWidth = 2;
    g.stroke();
  }
  g.restore();
}

/** número/texto gordinho com contorno */
export function label(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, col = '#fff', o: { stroke?: string; align?: CanvasTextAlign; w?: number } = {}): void {
  g.font = `700 ${size}px Fredoka, "Baloo 2", system-ui, sans-serif`;
  g.textAlign = o.align ?? 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (o.stroke !== '') {
    g.lineWidth = o.w ?? Math.max(3, size * 0.16);
    g.strokeStyle = o.stroke ?? INK;
    g.strokeText(s, x, y + size * 0.04);
  }
  g.fillStyle = col;
  g.fillText(s, x, y + size * 0.04);
}

/** linha grossa com contorno (fios, canos, cordas) */
export function cable(g: CanvasRenderingContext2D, pts: Pt[], w: number, col: string, o: { curve?: boolean; glow?: boolean } = {}): void {
  if (pts.length < 2) return;
  const path = () => {
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    if (o.curve && pts.length === 2) {
      const mx = (pts[0].x + pts[1].x) / 2;
      g.bezierCurveTo(mx, pts[0].y, mx, pts[1].y, pts[1].x, pts[1].y);
    } else for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (o.glow) {
    g.save();
    g.shadowColor = col;
    g.shadowBlur = 18;
  }
  path();
  g.lineWidth = w + 7;
  g.strokeStyle = INK;
  g.stroke();
  if (o.glow) g.restore();
  path();
  g.lineWidth = w;
  g.strokeStyle = col;
  g.stroke();
  path();
  g.lineWidth = w * 0.3;
  g.strokeStyle = 'rgba(255,255,255,.4)';
  g.stroke();
}

/** placa/painel onde o quebra-cabeça fica (madeira, pedra, metal, mágico) */
export const THEMES: Record<Theme, { a: string; b: string; frame: string; frame2: string; dot: string }> = {
  wood: { a: '#7a4a26', b: '#5a3418', frame: '#c08a52', frame2: '#8a5a30', dot: '#ffd9a0' },
  stone: { a: '#59607a', b: '#3d4258', frame: '#a8b0c8', frame2: '#6a7290', dot: '#e8ecff' },
  metal: { a: '#2f4a72', b: '#1d2f4e', frame: '#8ab4e8', frame2: '#4a6ea0', dot: '#dff0ff' },
  magic: { a: '#4a2a8a', b: '#2a1458', frame: '#c9a3ff', frame2: '#7a4ad0', dot: '#fff3c4' },
};
export function backdrop(g: CanvasRenderingContext2D, W: number, H: number, th: Theme, t: number): void {
  const T = THEMES[th];
  const gr = g.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H / 2, W * 0.75);
  gr.addColorStop(0, T.a);
  gr.addColorStop(1, T.b);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // textura leve: veios (madeira), blocos (pedra), rebites (metal), estrelinhas (mágico)
  g.save();
  g.globalAlpha = 0.11;
  g.strokeStyle = '#000';
  g.fillStyle = T.dot;
  g.lineWidth = 3;
  if (th === 'wood') {
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      const y = 30 + i * 68;
      g.moveTo(0, y);
      g.bezierCurveTo(W * 0.3, y + 16, W * 0.6, y - 18, W, y + 6);
      g.stroke();
    }
  } else if (th === 'stone') {
    for (let j = 0; j < 5; j++)
      for (let i = -1; i < 6; i++) {
        rr(g, i * 200 + (j % 2) * 100 + 6, j * 120 + 6, 188, 108, 14);
        g.stroke();
      }
  } else if (th === 'metal') {
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.arc(60 + i * 147, 50 + j * 167, 7, 0, TAU);
        g.fill();
      }
  } else {
    g.globalAlpha = 0.3;
    for (let i = 0; i < 26; i++) {
      const x = (i * 197.3) % W;
      const y = (i * 113.7) % H;
      const s = 2 + ((i * 7) % 4) + Math.sin(t * 2 + i) * 1.5;
      g.beginPath();
      g.arc(x, y, Math.max(0.5, s), 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

/** mãozinha (cursor do teclado/controle e dica) */
export function hand(g: CanvasRenderingContext2D, x: number, y: number, press: number, alpha = 1): void {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  const s = 1 - press * 0.12;
  g.scale(s, s);
  if (press > 0) {
    g.beginPath();
    g.arc(0, 0, 20 + press * 12, 0, TAU);
    g.strokeStyle = `rgba(255,255,255,${0.75 * press})`;
    g.lineWidth = 5;
    g.stroke();
  }
  g.rotate(-0.35);
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.strokeStyle = INK;
  g.fillStyle = '#fff';
  // dedo indicador + punho
  g.beginPath();
  g.moveTo(-9, 4);
  g.lineTo(-9, 30);
  g.quadraticCurveTo(-22, 26, -24, 40);
  g.quadraticCurveTo(-16, 66, 4, 70);
  g.lineTo(26, 70);
  g.quadraticCurveTo(38, 60, 36, 40);
  g.quadraticCurveTo(36, 30, 26, 30);
  g.lineTo(9, 28);
  g.lineTo(9, 4);
  g.quadraticCurveTo(0, -8, -9, 4);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(9, 30);
  g.lineTo(9, 42);
  g.moveTo(22, 32);
  g.lineTo(22, 44);
  g.lineWidth = 2.5;
  g.stroke();
  g.restore();
}

/** seta gordinha de a→b */
export function arrow(g: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, w: number, col: string): void {
  const a = Math.atan2(by - ay, bx - ax);
  const L = Math.hypot(bx - ax, by - ay);
  g.save();
  g.translate(ax, ay);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, -w / 2);
  g.lineTo(L - w * 1.3, -w / 2);
  g.lineTo(L - w * 1.3, -w * 1.15);
  g.lineTo(L, 0);
  g.lineTo(L - w * 1.3, w * 1.15);
  g.lineTo(L - w * 1.3, w / 2);
  g.lineTo(0, w / 2);
  g.closePath();
  g.fillStyle = col;
  g.fill();
  g.lineWidth = 3.5;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
}

/** chave (cabeça + haste + dentes dados por alturas 0..1) */
export function keyShape(g: CanvasRenderingContext2D, x: number, y: number, s: number, teeth: number[], col: string, o: { hole?: boolean } = {}): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineJoin = 'round';
  g.beginPath();
  g.arc(-52, 0, 26, 0.35, TAU - 0.35);
  g.lineTo(-26, -9);
  g.lineTo(70, -9);
  g.lineTo(78, 0);
  g.lineTo(70, 9);
  // dentes (embaixo da haste)
  const n = teeth.length;
  for (let i = n - 1; i >= 0; i--) {
    const x1 = 2 + ((i + 1) * 64) / n;
    const x0 = 2 + (i * 64) / n;
    const h = 9 + teeth[i] * 26;
    g.lineTo(x1, h);
    g.lineTo(x0 + 3, h);
    g.lineTo(x0 + 3, 9);
  }
  g.lineTo(-26, 9);
  g.closePath();
  if (o.hole) {
    g.fillStyle = 'rgba(12,4,34,.78)';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,.3)';
    g.stroke();
  } else {
    const gr = g.createLinearGradient(0, -26, 0, 36);
    gr.addColorStop(0, shade(col, 0.4));
    gr.addColorStop(1, shade(col, -0.15));
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.stroke();
    g.beginPath();
    g.arc(-56, 0, 9, 0, TAU);
    g.fillStyle = 'rgba(20,6,50,.55)';
    g.fill();
    g.lineWidth = 3;
    g.stroke();
  }
  g.restore();
}

/** engrenagem */
export function gear(g: CanvasRenderingContext2D, x: number, y: number, r: number, teeth: number, rot: number, col: string, o: { ghost?: boolean } = {}): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * TAU;
    const da = TAU / teeth;
    g.lineTo(Math.cos(a0) * (r - 7), Math.sin(a0) * (r - 7));
    g.lineTo(Math.cos(a0 + da * 0.18) * (r + 7), Math.sin(a0 + da * 0.18) * (r + 7));
    g.lineTo(Math.cos(a0 + da * 0.5) * (r + 7), Math.sin(a0 + da * 0.5) * (r + 7));
    g.lineTo(Math.cos(a0 + da * 0.68) * (r - 7), Math.sin(a0 + da * 0.68) * (r - 7));
  }
  g.closePath();
  g.lineJoin = 'round';
  if (o.ghost) {
    g.fillStyle = 'rgba(20,6,50,.4)';
    g.fill();
    g.setLineDash([8, 7]);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,.4)';
    g.stroke();
  } else {
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r + 8);
    gr.addColorStop(0, shade(col, 0.45));
    gr.addColorStop(1, shade(col, -0.2));
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.stroke();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      g.beginPath();
      g.arc(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.15, 0, TAU);
      g.fillStyle = 'rgba(20,6,50,.4)';
      g.fill();
    }
  }
  g.beginPath();
  g.arc(0, 0, Math.max(5, r * 0.16), 0, TAU);
  g.fillStyle = o.ghost ? 'rgba(255,255,255,.45)' : '#fff3c4';
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.setLineDash([]);
  g.stroke();
  g.restore();
}

/** lâmpada/luz redonda (acesa ou apagada) */
export function lamp(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, on: number): void {
  if (on > 0.02) {
    g.save();
    g.globalAlpha = 0.55 * on;
    const gl = g.createRadialGradient(x, y, r * 0.4, x, y, r * 2.1);
    gl.addColorStop(0, col);
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.arc(x, y, r * 2.1, 0, TAU);
    g.fill();
    g.restore();
  }
  ball(g, x, y, r, on > 0.5 ? shade(col, 0.15) : shade(col, -0.62));
}
