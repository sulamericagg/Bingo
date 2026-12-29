/* Tela do navegador preso no painel: mapa claro de dia, escuro à noite, rota grossa e quanto falta em letra grande. */
import type { P3 } from '../../3d/model/mb';

const FONT = "'Fredoka',system-ui,sans-serif";
export function drawNav(x: CanvasRenderingContext2D, w: number, h: number, night: boolean, pts: P3[], label: string, left: string): void {
  const C = night ? { land: '#22303c', park: '#29443a', edge: '#0f161d', road: '#5b6c7c', bar: '#10181f', txt: '#ffffff' } : { land: '#e9efe2', park: '#c6e2b4', edge: '#a9b4b8', road: '#ffffff', bar: '#1673d6', txt: '#ffffff' };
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
  x.fillStyle = C.bar;
  x.fillRect(0, 0, w, h * 0.24);
  x.fillStyle = C.txt;
  x.textBaseline = 'middle';
  x.font = `700 ${h * 0.125}px ${FONT}`;
  x.textAlign = 'right';
  x.fillText(left, w * 0.97, h * 0.128);
  const room = w * 0.92 - x.measureText(left).width;
  x.textAlign = 'left';
  x.fillText(label, w * 0.03, h * 0.128, room);
}
