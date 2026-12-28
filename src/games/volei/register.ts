/* ============================================================
 *  VÔLEI BLOOP — registro no hub (leve: só a vitrine; o jogo carrega sob demanda).
 * ============================================================ */
import { registerGame } from '../../hub/registry';
import { t } from '../../i18n';

export function registerVolei(): void {
  registerGame({
    id: 'volei',
    get name() {
      return t('volei.name', 'Vôlei Bloop');
    },
    get tagline() {
      return t('volei.tagline', 'Saque, levante e corte: da várzea à Grande Final!');
    },
    icon: 'ball',
    theme: { bg: ['#5ab8ff', '#2a5ae0'], accent: '#ff7a4a', accent2: '#ffd34a', title: ['#ffffff', '#ffe9a8'] },
    drawShowcase,
    async launch(root, exit) {
      const m = await import('./game');
      return m.launch(root, exit);
    },
  });
}

const TAU = Math.PI * 2;
/** vitrine: praia, rede balançando, dois Bloops trocando a bola */
export function drawShowcase(x: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3a9aff');
  g.addColorStop(0.55, '#bfeaff');
  g.addColorStop(0.56, '#2a9ad8');
  g.addColorStop(0.66, '#5ad0e8');
  g.addColorStop(0.67, '#f6dfa8');
  g.addColorStop(1, '#e8c078');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  // sol
  x.fillStyle = '#fff6c0';
  x.beginPath();
  x.arc(w * 0.8, h * 0.2, h * 0.09, 0, TAU);
  x.fill();
  const u = Math.min(w, h);
  const gy = h * 0.86;
  // rede
  const nx = w / 2;
  const top = h * 0.4;
  x.lineWidth = u * 0.022;
  x.lineCap = 'round';
  x.strokeStyle = '#2a1650';
  x.beginPath();
  x.moveTo(nx, top - u * 0.03);
  x.lineTo(nx, gy);
  x.stroke();
  const sway = Math.sin(time * 2) * u * 0.008;
  x.strokeStyle = 'rgba(42,22,80,.7)';
  x.lineWidth = 1.4;
  for (let i = 0; i <= 6; i++) {
    const y = top + (i / 6) * u * 0.22;
    x.beginPath();
    x.moveTo(nx - u * 0.09, y + u * 0.05);
    x.quadraticCurveTo(nx + sway * (i / 3), y + u * 0.02, nx + u * 0.09, y - u * 0.05);
    x.stroke();
  }
  x.strokeStyle = '#fff';
  x.lineWidth = u * 0.022;
  x.beginPath();
  x.moveTo(nx - u * 0.09, top + u * 0.05);
  x.lineTo(nx + u * 0.09, top - u * 0.05);
  x.stroke();
  // bola indo e voltando
  const T = 1.5;
  const k = (time % (T * 2)) / T;
  const f = k < 1 ? k : 2 - k;
  const L = w * 0.2;
  const R = w * 0.8;
  const bx = L + (R - L) * f;
  const by = h * 0.56 - Math.sin(f * Math.PI) * h * 0.38;
  const hit = (s: number) => Math.max(0, 1 - Math.abs(s - f) * 7);
  const bloop = (cx: number, col: string, shirt: string, dir: number, p: number) => {
    const rr = u * 0.085;
    const y = gy - u * 0.24 - p * u * 0.05;
    x.fillStyle = 'rgba(80,40,20,.22)';
    x.beginPath();
    x.ellipse(cx, gy, rr * 0.95, rr * 0.22, 0, 0, TAU);
    x.fill();
    const O = '#2a1650';
    const limb = (x0: number, y0: number, x1: number, y1: number, c: string) => {
      for (const [lw, cc] of [[u * 0.04, O], [u * 0.024, c]] as const) {
        x.strokeStyle = cc;
        x.lineWidth = lw;
        x.beginPath();
        x.moveTo(x0, y0);
        x.lineTo(x1, y1);
        x.stroke();
      }
    };
    const st = Math.sin(time * 6 + cx) * u * 0.012;
    limb(cx - rr * 0.35, y + rr * 1.6, cx - rr * 0.5, gy - p * u * 0.03 + st * 0.3, col);
    limb(cx + rr * 0.35, y + rr * 1.6, cx + rr * 0.5, gy - p * u * 0.05, col);
    x.fillStyle = shirt;
    x.strokeStyle = O;
    x.lineWidth = u * 0.012;
    x.beginPath();
    x.roundRect(cx - rr * 0.6, y + rr * 0.6, rr * 1.2, rr * 1.3, rr * 0.3);
    x.fill();
    x.stroke();
    limb(cx + dir * rr * 0.4, y + rr * 0.95, cx + dir * rr * 1.35, y + rr * (0.7 - p * 1.4), col);
    limb(cx + dir * rr * 0.1, y + rr * 1.1, cx + dir * rr * 1.25, y + rr * (0.9 - p * 1.4), col);
    x.fillStyle = col;
    x.beginPath();
    x.arc(cx, y, rr, 0, TAU);
    x.fill();
    x.stroke();
    for (const e of [0.1, 0.55]) {
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(cx + dir * rr * e, y - rr * 0.1, rr * 0.25, 0, TAU);
      x.fill();
      x.fillStyle = O;
      x.beginPath();
      x.arc(cx + dir * rr * (e + 0.07), y - rr * 0.12, rr * 0.13, 0, TAU);
      x.fill();
    }
  };
  bloop(w * 0.17, '#ff8fd8', '#ff5a4a', 1, hit(0));
  bloop(w * 0.83, '#8ae06a', '#3a7ae0', -1, hit(1));
  // rastro + bola
  for (let i = 5; i > 0; i--) {
    const q = Math.max(0, Math.min(1, f - (k < 1 ? 1 : -1) * i * 0.03));
    x.globalAlpha = 0.3 - i * 0.05;
    x.fillStyle = '#fff2b0';
    x.beginPath();
    x.arc(L + (R - L) * q, h * 0.56 - Math.sin(q * Math.PI) * h * 0.38, u * 0.05 * (1 - i * 0.12), 0, TAU);
    x.fill();
  }
  x.globalAlpha = 1;
  x.save();
  x.translate(bx, by);
  x.rotate(time * 5);
  x.fillStyle = '#ffd34a';
  x.strokeStyle = '#2a1650';
  x.lineWidth = u * 0.012;
  x.beginPath();
  x.arc(0, 0, u * 0.055, 0, TAU);
  x.fill();
  x.stroke();
  x.fillStyle = '#3a7ae0';
  x.beginPath();
  x.ellipse(0, 0, u * 0.055, u * 0.018, 0.4, 0, TAU);
  x.fill();
  x.restore();
}
