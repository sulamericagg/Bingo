/* OURO TRUCK — registro no hub. Leve: só a vitrine; o jogo (three.js) vem sob demanda. */
import { registerGame } from '../../hub/registry';
import { t } from '../../i18n';
import { registerPartyGame } from '../../party/contract';

export function registerOuro(): void {
  registerGame({
    id: 'ouro',
    name: 'Ouro Truck',
    get tagline() {
      return t('ouro.tagline', 'Pegue a carga, caia na estrada e fique rico!');
    },
    icon: 'car',
    theme: { bg: ['#ffb84a', '#7a3a10'], accent: '#ffb020', accent2: '#ffe07a', title: ['#fff6d6', '#ffc93f'] },
    drawShowcase,
    async launch(root, exit) {
      const [m, h, b] = await Promise.all([import('./game'), import('./host'), import('./host-bloop')]);
      h.useHost(b.bloop);
      return m.launch(root, exit);
    },
  });
  // GRUPO: o líder escolhe o frete e todos rodam a mesma estrada (convoy.ts)
  registerPartyGame('ouro', { mode: 'room' });
}

const TAU = Math.PI * 2;
/** Vitrine: caminhão dourado de lado na estrada, fim de tarde, serra e capim passando. */
export function drawShowcase(x: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  const g = x.createLinearGradient(0, 0, 0, h * 0.7);
  g.addColorStop(0, '#3f6fb8');
  g.addColorStop(0.55, '#f3a65a');
  g.addColorStop(1, '#ffe2a0');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  const sun = x.createRadialGradient(w * 0.74, h * 0.5, 0, w * 0.74, h * 0.5, h * 0.5);
  sun.addColorStop(0, 'rgba(255,250,214,1)');
  sun.addColorStop(0.16, 'rgba(255,232,150,.9)');
  sun.addColorStop(1, 'rgba(255,200,110,0)');
  x.fillStyle = sun;
  x.fillRect(0, 0, w, h * 0.75);
  for (const [k, c, y, a] of [[6, '#8a6a8c', 0.56, 0.07], [16, '#5f5a5e', 0.61, 0.05], [44, '#4e6a34', 0.67, 0.03]] as [number, string, number, number][]) {
    x.fillStyle = c;
    x.beginPath();
    x.moveTo(0, h);
    for (let i = 0; i <= 40; i++) {
      const q = (i / 40) * w + time * k;
      x.lineTo((i / 40) * w, h * (y + Math.sin(q * 0.011) * a + Math.sin(q * 0.027 + 2) * a * 0.4));
    }
    x.lineTo(w, h);
    x.fill();
  }
  const ry = h * 0.8;
  x.fillStyle = '#3d3f43';
  x.fillRect(0, ry - h * 0.02, w, h * 0.22);
  x.fillStyle = '#f0ede2';
  x.fillRect(0, ry - h * 0.008, w, h * 0.007);
  x.fillStyle = '#ffc93f';
  for (let i = 0; i < 7; i++) x.fillRect(((((i * w) / 5 - time * w * 0.5) % (w * 1.4)) + w * 1.4) % (w * 1.4) - w * 0.2, h * 0.93, w * 0.1, h * 0.014);
  // caminhão
  const u = Math.min(w / 15, h / 7.4);
  x.save();
  x.translate(w * 0.5 - u * 0.4, ry + u * 0.35 + Math.sin(time * 9) * u * 0.014);
  x.fillStyle = 'rgba(0,0,0,.35)';
  x.beginPath();
  x.ellipse(-0.3 * u, 0.05 * u, 6.4 * u, 0.28 * u, 0, 0, TAU);
  x.fill();
  const box = (X: number, Y: number, W: number, H: number, r: number, c: string | CanvasGradient) => {
    x.fillStyle = c;
    x.beginPath();
    x.roundRect(X * u, Y * u, W * u, H * u, r * u);
    x.fill();
  };
  const metal = (y0: number, y1: number, a: string, b: string, c: string) => {
    const q = x.createLinearGradient(0, y0 * u, 0, y1 * u);
    q.addColorStop(0, a);
    q.addColorStop(0.42, b);
    q.addColorStop(0.5, a);
    q.addColorStop(1, c);
    return q;
  };
  const gold = metal(-4, -0.8, '#ffe9a0', '#f0a51c', '#a8640a');
  // carreta
  box(-6.4, -1.25, 8.4, 0.28, 0.06, '#26282c');
  box(-6.5, -3.05, 8.6, 1.85, 0.08, gold);
  x.fillStyle = 'rgba(90,50,5,.35)';
  for (let i = 1; i < 10; i++) x.fillRect((-6.5 + i * 0.86) * u, -3 * u, 0.07 * u, 1.75 * u);
  box(-6.5, -3.1, 8.6, 0.12, 0.04, '#fff2c4');
  x.fillStyle = '#d9a441';
  x.beginPath();
  x.moveTo(-6.3 * u, -3.05 * u);
  x.quadraticCurveTo(-2.2 * u, -4 * u, 1.9 * u, -3.05 * u);
  x.fill();
  // cavalo
  box(1.6, -1.1, 4.2, 0.35, 0.1, '#1c1d20');
  x.fillStyle = gold;
  x.beginPath();
  x.moveTo(2.75 * u, -0.8 * u);
  x.lineTo(2.75 * u, -3.75 * u);
  x.quadraticCurveTo(2.85 * u, -4.35 * u, 3.4 * u, -4.4 * u);
  x.lineTo(4.9 * u, -4.05 * u);
  x.quadraticCurveTo(5.45 * u, -3.7 * u, 5.6 * u, -2.5 * u);
  x.lineTo(5.72 * u, -0.95 * u);
  x.quadraticCurveTo(5.72 * u, -0.62 * u, 5.4 * u, -0.6 * u);
  x.fill();
  const glass = x.createLinearGradient(4 * u, -3.7 * u, 5.3 * u, -2.3 * u);
  glass.addColorStop(0, '#26384a');
  glass.addColorStop(0.5, '#8fb4cc');
  glass.addColorStop(0.56, '#33495c');
  glass.addColorStop(1, '#17222e');
  x.fillStyle = glass;
  x.beginPath();
  x.moveTo(4.0 * u, -3.55 * u);
  x.lineTo(4.95 * u, -3.5 * u);
  x.quadraticCurveTo(5.25 * u, -3.1 * u, 5.36 * u, -2.42 * u);
  x.lineTo(4.0 * u, -2.42 * u);
  x.fill();
  box(3.92, -2.2, 0.05, 1.4, 0, 'rgba(80,45,5,.5)');
  box(4.2, -1.95, 0.42, 0.09, 0.04, '#fff6dc');
  box(2.5, -4.3, 0.17, 3.3, 0.08, metal(-4, -1, '#ffffff', '#a9b0b6', '#5a6066'));
  box(5.2, -1.45, 0.55, 0.28, 0.1, '#fffbe6');
  box(4.8, -0.86, 1.02, 0.36, 0.12, metal(-0.9, -0.5, '#ffffff', '#b9bfc4', '#5a6066'));
  // brilho do farol
  const fl = x.createRadialGradient(5.75 * u, -1.3 * u, 0, 5.75 * u, -1.3 * u, 1.5 * u);
  fl.addColorStop(0, 'rgba(255,250,214,.85)');
  fl.addColorStop(1, 'rgba(255,230,150,0)');
  x.fillStyle = fl;
  x.fillRect(4 * u, -3 * u, 4 * u, 3.4 * u);
  const wheel = (cx: number) => {
    x.save();
    x.translate(cx * u, -0.5 * u);
    x.fillStyle = '#141517';
    x.beginPath();
    x.arc(0, 0, 0.55 * u, 0, TAU);
    x.fill();
    x.fillStyle = metal(-0.4, 0.4, '#ffffff', '#aab0b5', '#6c7277');
    x.beginPath();
    x.arc(0, 0, 0.33 * u, 0, TAU);
    x.fill();
    x.rotate(time * 7);
    x.fillStyle = '#2a2c30';
    for (let i = 0; i < 8; i++) {
      x.rotate(TAU / 8);
      x.beginPath();
      x.arc(0.22 * u, 0, 0.045 * u, 0, TAU);
      x.fill();
    }
    x.restore();
  };
  for (const c of [-5.6, -4.4, -3.2, 2, 3.1, 4.95]) wheel(c);
  x.restore();
}
