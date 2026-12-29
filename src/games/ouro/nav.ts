/* Tela do navegador: fundo escuro e limpo, rota laranja grossa com contorno, seta clara, uma linha em cima com a
 * próxima curva e a distância, e a placa do limite pequena no canto. */
import type { P3 } from '../../3d/model/mb';

const FONT = "'Fredoka',system-ui,sans-serif";
/** seta da próxima manobra (reta ou para um lado) num quadrado de lado `r` com centro em x, y */
function turn(x: CanvasRenderingContext2D, side: number, px: number, py: number, r: number): void {
  x.save();
  x.translate(px, py);
  if (side) x.scale(-side, 1);
  x.strokeStyle = x.fillStyle = '#ffffff';
  x.lineWidth = r * 0.17;
  x.lineJoin = x.lineCap = 'round';
  x.beginPath();
  if (side) {
    x.moveTo(-r * 0.26, r * 0.42);
    x.lineTo(-r * 0.26, r * 0.04);
    x.quadraticCurveTo(-r * 0.26, -r * 0.18, -r * 0.04, -r * 0.18);
    x.lineTo(r * 0.36, -r * 0.18);
    x.moveTo(r * 0.14, -r * 0.42);
    x.lineTo(r * 0.38, -r * 0.18);
    x.lineTo(r * 0.14, r * 0.06);
  } else {
    x.moveTo(0, r * 0.42);
    x.lineTo(0, -r * 0.38);
    x.moveTo(-r * 0.25, -r * 0.14);
    x.lineTo(0, -r * 0.4);
    x.lineTo(r * 0.25, -r * 0.14);
  }
  x.stroke();
  x.restore();
}
/** o que há em volta da rota, já na base da tela (x para a esquerda, z para a frente, em metros) */
export interface Around {
  lines: { river: boolean; w: number; p: [number, number][] }[];
  /** acidente ou obra na rota (x, z como nas linhas) */
  marcas?: [number, number][];
  /** nome da estrada */
  name: string;
}
export function drawNav(x: CanvasRenderingContext2D, w: number, h: number, night: boolean, pts: P3[], left: string, bend: { side: number; m: number } | null = null, limit = 0, around: Around | null = null): void {
  x.fillStyle = night ? '#0b1015' : '#141b22';
  x.fillRect(0, 0, w, h);
  const k = h / 420;
  const cy = h * 0.8;
  const line = (lw: number, c: string) => {
    x.strokeStyle = c;
    x.lineWidth = lw;
    x.lineJoin = x.lineCap = 'round';
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(w * 0.5 - p[0] * k, cy - p[2] * k) : x.moveTo(w * 0.5 - p[0] * k, cy - p[2] * k)));
    x.stroke();
  };
  // rios e ruas de leve, embaixo da rota
  for (const l of around?.lines ?? []) {
    x.strokeStyle = l.river ? (night ? '#143a52' : '#1f506f') : night ? '#2c3946' : '#465563';
    x.lineWidth = Math.max(h * 0.032, l.w * k);
    x.lineJoin = x.lineCap = 'round';
    x.beginPath();
    l.p.forEach((q, i) => (i ? x.lineTo(w * 0.5 - q[0] * k, cy - q[1] * k) : x.moveTo(w * 0.5 - q[0] * k, cy - q[1] * k)));
    x.stroke();
  }
  line(h * 0.19, night ? '#1c252d' : '#2b3742');
  line(h * 0.125, '#7a3a00');
  line(h * 0.09, '#ff8f1f');
  for (const [a, b] of around?.marcas ?? []) {
    const px = w * 0.5 - a * k;
    const py = cy - b * k;
    const r = h * 0.09;
    x.fillStyle = '#e02a1c';
    x.strokeStyle = '#ffffff';
    x.lineWidth = h * 0.02;
    x.beginPath();
    x.moveTo(px, py - r);
    x.lineTo(px + r, py + r * 0.8);
    x.lineTo(px - r, py + r * 0.8);
    x.closePath();
    x.fill();
    x.stroke();
    x.fillStyle = '#ffffff';
    x.fillRect(px - r * 0.12, py - r * 0.4, r * 0.24, r * 0.55);
    x.fillRect(px - r * 0.12, py + r * 0.32, r * 0.24, r * 0.24);
  }
  // onde estou
  x.fillStyle = '#f4f7fa';
  x.strokeStyle = night ? '#0b1015' : '#141b22';
  x.lineWidth = h * 0.02;
  x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(w * 0.5, cy - h * 0.13);
  x.lineTo(w * 0.5 - h * 0.1, cy + h * 0.12);
  x.lineTo(w * 0.5, cy + h * 0.06);
  x.lineTo(w * 0.5 + h * 0.1, cy + h * 0.12);
  x.closePath();
  x.fill();
  x.stroke();
  // linha de cima: próxima curva e a distância (na reta até o fim, quanto falta)
  const bar = h * 0.3;
  x.fillStyle = night ? '#121a21' : '#1f2a34';
  x.fillRect(0, 0, w, bar);
  turn(x, bend?.side ?? 0, bar * 0.72, bar * 0.52, bar * 0.72);
  x.fillStyle = '#ffffff';
  x.textBaseline = 'middle';
  x.textAlign = 'left';
  x.font = `700 ${bar * 0.8}px ${FONT}`;
  x.fillText(!bend ? left : bend.m >= 1000 ? `${(bend.m / 1000).toFixed(1)} km` : `${Math.max(20, Math.round(bend.m / 50) * 50)} m`, bar * 1.32, bar * 0.55);
  if (around?.name) {
    x.font = `700 ${h * 0.12}px ${FONT}`;
    const tw = x.measureText(around.name).width;
    x.fillStyle = night ? '#15202a' : '#22303c';
    x.beginPath();
    x.roundRect(w * 0.075, h * 0.8, tw + h * 0.08, h * 0.15, h * 0.03);
    x.fill();
    x.fillStyle = '#c3ced8';
    x.fillText(around.name, w * 0.075 + h * 0.04, h * 0.88);
  }
  if (!limit) return;
  const r = h * 0.15;
  const px = w - r * 1.45;
  const py = h - r * 1.45;
  x.beginPath();
  x.arc(px, py, r, 0, 7);
  x.fillStyle = '#ffffff';
  x.fill();
  x.lineWidth = r * 0.24;
  x.strokeStyle = '#dc2c1c';
  x.stroke();
  x.fillStyle = '#14171a';
  x.font = `700 ${r * 1.1}px ${FONT}`;
  x.textAlign = 'center';
  x.fillText(String(limit), px, py + r * 0.06);
}
