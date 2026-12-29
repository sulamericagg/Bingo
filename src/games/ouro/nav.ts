/* Tela do navegador preso no painel: fundo escuro, rota grossa e quanto falta em letra grande. */
import type { P3 } from '../../3d/model/mb';

const FONT = "'Fredoka',system-ui,sans-serif";
export function drawNav(x: CanvasRenderingContext2D, w: number, h: number, night: boolean, pts: P3[], label: string, left: string, bend: { side: number; m: number } | null = null, limit = 0): void {
  // tela acesa: fundo escuro de dia e de noite, para a rota laranja saltar
  const C = night ? { land: '#131c25', park: '#183026', edge: '#0a0f14', road: '#4d5e6e', bar: '#0b3f86', txt: '#ffffff' } : { land: '#22303d', park: '#26493a', edge: '#121a22', road: '#8094a6', bar: '#0f62c4', txt: '#ffffff' };
  x.fillStyle = C.land;
  x.fillRect(0, 0, w, h);
  x.fillStyle = C.park;
  for (let i = 0; i < 7; i++) x.fillRect(((i * 97) % 11) * w * 0.09, h * 0.2 + ((i * 53) % 7) * h * 0.12, w * 0.15, h * 0.12);
  const k = h / 420;
  const line = (lw: number, c: string) => {
    x.strokeStyle = c;
    x.lineWidth = lw;
    x.lineJoin = x.lineCap = 'round';
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(w * 0.5 - p[0] * k, h * 0.8 - p[2] * k) : x.moveTo(w * 0.5 - p[0] * k, h * 0.8 - p[2] * k)));
    x.stroke();
  };
  line(h * 0.17, C.edge);
  line(h * 0.145, C.road);
  line(h * 0.085, '#ff8a1c');
  x.fillStyle = '#1673d6';
  x.strokeStyle = '#ffffff';
  x.lineWidth = h * 0.022;
  x.beginPath();
  x.moveTo(w * 0.5, h * 0.62);
  x.lineTo(w * 0.5 - h * 0.11, h * 0.9);
  x.lineTo(w * 0.5, h * 0.83);
  x.lineTo(w * 0.5 + h * 0.11, h * 0.9);
  x.closePath();
  x.fill();
  x.stroke();
  // faixa de cima: quanto falta, em letra grande, e o destino
  x.fillStyle = C.bar;
  x.fillRect(0, 0, w, h * 0.32);
  x.fillStyle = C.txt;
  x.textBaseline = 'middle';
  x.font = `800 ${h * 0.265}px ${FONT}`;
  x.textAlign = 'right';
  x.fillText(left, w * 0.975, h * 0.17);
  const room = w * 0.93 - x.measureText(left).width;
  x.font = `700 ${h * 0.16}px ${FONT}`;
  x.textAlign = 'left';
  x.fillText(label, w * 0.03, h * 0.17, room);
  if (limit) {
    // placa do limite, embaixo à direita
    const r = h * 0.18;
    const px = w - r - w * 0.035;
    const py = h - r - h * 0.05;
    x.beginPath();
    x.arc(px, py, r, 0, 7);
    x.fillStyle = '#ffffff';
    x.fill();
    x.lineWidth = r * 0.24;
    x.strokeStyle = '#e0301f';
    x.stroke();
    x.fillStyle = '#16100b';
    x.font = `800 ${r * 0.95}px ${FONT}`;
    x.textAlign = 'center';
    x.fillText(String(limit), px, py + r * 0.06);
  }
  if (!bend) return;
  // próxima curva: seta e distância
  const bw = w * 0.41;
  const by = h * 0.37;
  const bh = h * 0.33;
  x.fillStyle = night ? 'rgba(16,24,31,.92)' : 'rgba(10,20,30,.92)';
  x.beginPath();
  x.roundRect(w * 0.03, by, bw, bh, h * 0.05);
  x.fill();
  x.save();
  x.translate(w * 0.03 + bh * 0.52, by + bh * 0.5);
  x.scale(-bend.side, 1);
  x.strokeStyle = x.fillStyle = '#ffffff';
  x.lineWidth = bh * 0.13;
  x.lineCap = 'butt';
  x.beginPath();
  x.moveTo(-bh * 0.18, bh * 0.34);
  x.lineTo(-bh * 0.18, 0);
  x.quadraticCurveTo(-bh * 0.18, -bh * 0.16, 0, -bh * 0.16);
  x.lineTo(bh * 0.1, -bh * 0.16);
  x.stroke();
  x.beginPath();
  x.moveTo(bh * 0.36, -bh * 0.16);
  x.lineTo(bh * 0.08, -bh * 0.38);
  x.lineTo(bh * 0.08, bh * 0.06);
  x.fill();
  x.restore();
  x.fillStyle = '#ffffff';
  x.font = `800 ${h * 0.21}px ${FONT}`;
  x.textAlign = 'center';
  x.fillText(bend.m >= 1000 ? `${(bend.m / 1000).toFixed(1)} km` : `${Math.max(20, Math.round(bend.m / 50) * 50)} m`, w * 0.03 + bh * 0.9 + (bw - bh) * 0.5, by + bh * 0.52, bw - bh * 0.95);
}
