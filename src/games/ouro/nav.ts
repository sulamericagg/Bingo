/* Tela do navegador: mapa inclinado de navegador (claro de dia, escuro à noite), estrada com borda e rota azul, rios e
 * ruas de verdade, radar, posto e acidente no lugar deles, faixa com a próxima curva, rodovia e limite. */
import type { P3 } from '../../3d/model/mb';
import { type Alert, icon } from './phone';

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
  /** o que há na rota: acidente, radar, posto (x, z como nas linhas) */
  pinos?: { kind: Alert['kind']; at: [number, number] }[];
  /** nome da estrada */
  name: string;
}
const DIA = { terra: '#cfe0bd', longe: '#e4ecdc', ceu: '#a9d3f0', borda: '#a5aeb4', rua: '#ffffff', rio: '#86c2ea', faixa: '#1261b8', casa: '#b9cda6' };
const NOITE = { terra: '#1c2a33', longe: '#16212a', ceu: '#0b131b', borda: '#0e161d', rua: '#50626f', rio: '#1c4d70', faixa: '#0d3d70', casa: '#24353f' };
/** o plano deitado: quem está perto fica maior. c = distância do olho (m) */
const C = 120;
export function drawNav(x: CanvasRenderingContext2D, w: number, h: number, night: boolean, pts: P3[], left: string, bend: { side: number; m: number } | null = null, limit = 0, around: Around | null = null): void {
  const q = night ? NOITE : DIA;
  const bar = h * 0.27;
  const hz = bar + h * 0.05;
  const cy = h * 0.79;
  const K = h / 150;
  const proj = (px: number, pz: number): [number, number, number] => {
    const e = C / (pz + C);
    return [w * 0.5 - px * K * e, hz + (cy - hz) * e, K * e];
  };
  const g = x.createLinearGradient(0, hz, 0, h);
  g.addColorStop(0, q.longe);
  g.addColorStop(0.35, q.terra);
  g.addColorStop(1, q.terra);
  x.fillStyle = q.ceu;
  x.fillRect(0, 0, w, hz + 1);
  x.fillStyle = g;
  x.fillRect(0, hz, w, h - hz);
  /** faixa de largura de verdade (m), deitada no chão */
  const tira = (p: [number, number][], larg: number, cor: string) => {
    const l: [number, number][] = [];
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14));
      for (let j = 0; j < n; j++) l.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
    }
    if (p.length) l.push(p[p.length - 1]);
    x.fillStyle = cor;
    let e: [number, number][] = [], d: [number, number][] = [];
    const solta = () => {
      if (e.length > 1) {
        x.beginPath();
        e.forEach((v, i) => (i ? x.lineTo(v[0], v[1]) : x.moveTo(v[0], v[1])));
        d.reverse().forEach((v) => x.lineTo(v[0], v[1]));
        x.closePath();
        x.fill();
      }
      e = [];
      d = [];
    };
    l.forEach((v, i) => {
      if (v[1] < -72) return solta();
      const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)];
      const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = ((b[1] - a[1]) / m) * larg * 0.5, nz = (-(b[0] - a[0]) / m) * larg * 0.5;
      const A = proj(v[0] + nx, Math.max(-74, v[1] + nz)), B = proj(v[0] - nx, Math.max(-74, v[1] - nz));
      e.push([A[0], A[1]]);
      d.push([B[0], B[1]]);
    });
    solta();
  };
  for (const l of around?.lines ?? []) if (l.river) tira(l.p, Math.max(14, l.w), q.rio);
  for (const l of around?.lines ?? []) if (!l.river) (tira(l.p, 13, q.borda), tira(l.p, 9.5, q.rua));
  const rota = pts.map((p) => [p[0], p[2]] as [number, number]);
  tira(rota, 24, q.borda);
  tira(rota, 20, q.rua);
  tira(rota, 12, night ? '#1d5fb0' : '#1c56b4');
  tira(rota, 9, night ? '#4aa3ff' : '#3d8bff');
  // de longe para perto: o de perto fica por cima
  for (const p of [...(around?.pinos ?? [])].sort((a, b) => b.at[1] - a.at[1])) {
    if (p.at[1] < -20) continue;
    const [px, py, k] = proj(p.at[0], p.at[1]);
    const r = h * Math.min(0.1, Math.max(0.055, 0.022 * k));
    const cor = p.kind === 'radar' ? '#e0301f' : p.kind === 'posto' ? '#17914c' : '#e8791c';
    x.fillStyle = '#ffffff';
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px - r * 0.6, py - r * 1.3);
    x.lineTo(px + r * 0.6, py - r * 1.3);
    x.fill();
    x.beginPath();
    x.arc(px, py - r * 1.9, r * 1.16, 0, 7);
    x.fill();
    icon(x, p.kind, px, py - r * 1.9, r, cor);
  }
  // onde estou
  const s = h * 0.115;
  x.save();
  x.translate(w * 0.5, cy);
  x.fillStyle = 'rgba(0,0,0,.28)';
  x.beginPath();
  x.ellipse(0, s * 0.5, s * 1.05, s * 0.5, 0, 0, 7);
  x.fill();
  x.lineJoin = 'round';
  x.lineWidth = s * 0.26;
  x.strokeStyle = '#ffffff';
  x.fillStyle = '#ff8a1c';
  x.beginPath();
  x.moveTo(0, -s);
  x.lineTo(s * 0.82, s * 0.72);
  x.lineTo(0, s * 0.34);
  x.lineTo(-s * 0.82, s * 0.72);
  x.closePath();
  x.stroke();
  x.fill();
  x.restore();
  // faixa de cima: a curva e a distância; à direita, quanto falta
  x.fillStyle = q.faixa;
  x.fillRect(0, 0, w, bar);
  turn(x, bend?.side ?? 0, bar * 0.6, bar * 0.5, bar * 0.72);
  x.fillStyle = '#ffffff';
  x.textBaseline = 'middle';
  x.textAlign = 'left';
  x.font = `700 ${bar * 0.68}px ${FONT}`;
  x.fillText(!bend ? left : bend.m >= 1000 ? `${(bend.m / 1000).toFixed(1)} km` : `${Math.max(20, Math.round(bend.m / 50) * 50)} m`, bar * 1.15, bar * 0.54);
  if (bend) {
    x.font = `600 ${bar * 0.42}px ${FONT}`;
    x.textAlign = 'right';
    x.fillStyle = '#cfe4ff';
    x.fillText(left, w - bar * 0.28, bar * 0.54);
    x.textAlign = 'left';
  }
  if (around?.name) {
    // escudo branco da rodovia
    x.font = `700 ${h * 0.095}px ${FONT}`;
    const tw = x.measureText(around.name).width;
    const [bx, by, bh] = [h * 0.045, h * 0.82, h * 0.135];
    x.fillStyle = '#ffffff';
    x.strokeStyle = '#1a1d20';
    x.lineWidth = h * 0.011;
    x.beginPath();
    x.roundRect(bx, by, tw + h * 0.08, bh, h * 0.028);
    x.fill();
    x.stroke();
    x.fillStyle = '#15181b';
    x.fillText(around.name, bx + h * 0.04, by + bh * 0.54);
  }
  if (!limit) return;
  const r = h * 0.12;
  const px = w - r * 1.35;
  const py = h - r * 1.35;
  x.beginPath();
  x.arc(px, py, r, 0, 7);
  x.fillStyle = '#ffffff';
  x.fill();
  x.lineWidth = r * 0.25;
  x.strokeStyle = '#dc2c1c';
  x.stroke();
  x.fillStyle = '#14171a';
  x.font = `700 ${r * 1.02}px ${FONT}`;
  x.textAlign = 'center';
  x.fillText(String(limit), px, py + r * 0.07);
}
